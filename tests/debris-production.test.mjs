// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) pp. 22-23 debris and obstacle production (#13): at the end
// of a phase, a vehicle that took 10 or more points of damage gets a debris
// Region beside the point hit; 20 or more points, a lost wheel or lost metal
// armor give an obstacle Region instead. Recorded in docs/rules-sources.md.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {phaseDamageTaken,producedCounterCorners} from "../module/rules/terrain.mjs";
import {carriedRegionLoss} from "../module/rules/obstacle-carrying.mjs";
import {execute,registerGameplay} from "../module/services/gameplay.mjs";
import {owner,resetGameplay,driver,vehicle,token,command,scene,saved,gun,Collection,RegionDocument,gmNotices} from "./support/gameplay-fixture.mjs";
import {terrainRegionSources} from "../module/services/terrain-regions.mjs";
import {producedRegionId,phaseEndRecoveryControls} from "../module/services/debris-production.mjs";

beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const record=(overrides={})=>({armor:Object.fromEntries(["front","rear","left","right","top","underbody"].map(side=>[side,{plastic:10,metal:0}])),sidecarArmor:{},components:{plant:10},tires:{0:{corner:"front-left",value:5,wheelLost:false}},...overrides});
const sides=(changes)=>{const base=record().armor;return Object.fromEntries(Object.entries(base).map(([side,value])=>[side,{...value,...changes[side]}]));};
// B faces south (rotation 180) with its counter centred at (0.25, 0.5) in, so
// its front edge is at y = 1 in; A sits 4 in further south, facing B.
async function duel({frontArmor=20}={}) {
  const p=driver("A"),q=driver("B"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  b.system.armor.front={value:frontArmor,max:frontArmor,metal:0,metalMax:0};
  const ta=token(a,0,400,0),tb=token(b,0,0,180),weapon=await gun(a);canvas.scene=scene;
  await command("start");
  const fire=async damage=>{await weapon.update({"system.damage":damage});return command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:p.id,side:"front",modifier:1});};
  return {a,b,weapon,fire,ta,tb};
}
const produced=()=>[...scene.regions].filter(region=>region.toObject().flags?.[ID]?.producedBy);
const bounds=region=>{const points=region.toObject().shapes[0].points,xs=points.filter((_,i)=>i%2===0),ys=points.filter((_,i)=>i%2===1);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(value=>Math.round(value*1000)/1000+0);};

test("the rules: phase damage counts armor, metal, components and tires, and names the side that lost most",()=>{
  const before=record(),after=record({armor:sides({front:{plastic:4},left:{plastic:9}}),components:{plant:7},tires:{0:{corner:"front-left",value:5,wheelLost:false}}});
  assert.deepEqual(phaseDamageTaken(before,after),{phaseDamage:10,metalArmorLost:0,wholeWheelLost:false,hitLocation:"front",located:true});
  const metal=phaseDamageTaken(record({armor:sides({rear:{metal:3}})}),record({armor:sides({rear:{metal:1}})}));
  assert.deepEqual([metal.phaseDamage,metal.metalArmorLost,metal.hitLocation],[2,2,"rear"]);
  // Top and underbody damage counts as behind; repairs never offset a loss.
  const top=phaseDamageTaken(before,record({armor:sides({top:{plastic:0},front:{plastic:12}})}));
  assert.deepEqual([top.phaseDamage,top.hitLocation],[10,"rear"]);
  const wheel=phaseDamageTaken(before,record({tires:{0:{corner:"front-left",value:0,wheelLost:true}}}));
  assert.deepEqual([wheel.phaseDamage,wheel.wholeWheelLost,wheel.hitLocation],[5,true,"left"]);
  // A wheel lost when its tire was already at 0 DP still names its side.
  const bare=phaseDamageTaken(record({tires:{0:{corner:"front-right",value:0,wheelLost:false}}}),record({tires:{0:{corner:"front-right",value:0,wheelLost:true}}}));
  assert.deepEqual([bare.phaseDamage,bare.wholeWheelLost,bare.hitLocation,bare.located],[0,true,"right",true]);
  // Component damage alone, or a tie between sides, leaves the point unclear.
  assert.deepEqual(phaseDamageTaken(before,record({components:{plant:0}})),{phaseDamage:10,metalArmorLost:0,wholeWheelLost:false,hitLocation:"rear",located:false});
  assert.equal(phaseDamageTaken(before,record({armor:sides({front:{plastic:5},rear:{plastic:5}})})).located,false);
  // Sidecar armor counts at the vehicle's matching side.
  const sidecar=phaseDamageTaken(record({sidecarArmor:sides({})}),record({sidecarArmor:sides({right:{plastic:0}}),armor:sides({front:{plastic:9}})}));
  assert.deepEqual([sidecar.phaseDamage,sidecar.hitLocation,sidecar.located],[11,"right",true]);
  // A tire at another corner in the same position is not the same tire.
  assert.equal(phaseDamageTaken(before,record({tires:{0:{corner:"rear-left",value:0,wheelLost:true}}})).phaseDamage,0);
  // A reordered list is matched by corner, so it neither adds nor hides damage.
  const pair=(left,right)=>({tires:{0:{corner:"front-left",...left},1:{corner:"front-right",...right}}});
  const swapped=(left,right)=>({tires:{0:{corner:"front-right",...right},1:{corner:"front-left",...left}}});
  const fresh={value:5,wheelLost:false};
  const worn={value:2,wheelLost:false};
  assert.equal(phaseDamageTaken(record(pair(fresh,worn)),record(swapped(fresh,worn))).phaseDamage,0);
  const lost=phaseDamageTaken(record(pair(fresh,fresh)),record(swapped({value:0,wheelLost:true},fresh)));
  assert.deepEqual([lost.phaseDamage,lost.wholeWheelLost,lost.hitLocation],[5,true,"left"]);
  // A part added during the phase, or one removed, adds nothing.
  assert.equal(phaseDamageTaken(before,record({components:{other:0}})).phaseDamage,0);
  assert.throws(()=>phaseDamageTaken(null,after),/Earlier damage record/);
});

test("the rules: the counter touches the middle of the side hit, across the car at front and rear",()=>{
  const round=points=>points.map(({x,y})=>[Math.round(x*1000)/1000,Math.round(y*1000)/1000]).sort();
  const pose={x:1,y:1,rotation:0};
  assert.deepEqual(round(producedCounterCorners(pose,"front")),[[0.75,0.25],[0.75,0.5],[1.25,0.25],[1.25,0.5]]);
  assert.deepEqual(round(producedCounterCorners(pose,"rear")),[[0.75,1.5],[0.75,1.75],[1.25,1.5],[1.25,1.75]]);
  assert.deepEqual(round(producedCounterCorners(pose,"right")),[[1.25,0.75],[1.25,1.25],[1.5,0.75],[1.5,1.25]]);
  assert.deepEqual(round(producedCounterCorners({...pose,rotation:90},"left")),[[0.75,0.5],[0.75,0.75],[1.25,0.5],[1.25,0.75]]);
  assert.throws(()=>producedCounterCorners(pose,"top"),/counter placement/);
});

test("12 points on the front in a phase leave a debris Region in front of the car at the phase end",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  assert.equal(produced().length,0,"nothing is produced before the phase ends");
  const report=await command("next");
  assert.equal(b.system.armor.front.value,8);
  assert.match(report,/B produced debris \(12 damage this phase\), placed in front of it/);
  const [region]=produced();
  assert.deepEqual(region.toObject().flags[ID].terrain,{kind:"debris"});
  assert.equal(region.name,"Debris from B (turn 1, phase 1)");
  assert.deepEqual(bounds(region),[0,100,50,125],"1/2 in across the car, 1/4 in deep, touching its front edge");
  // The next phase starts from the new damage, so nothing more is placed.
  assert.doesNotMatch(await command("next"),/produced/);
  assert.equal(produced().length,1);
});

test("9 points in a phase leave nothing, and damage does not carry over into the next phase",async()=>{
  const {b,fire}=await duel();
  await fire("3d6");
  assert.doesNotMatch(await command("next"),/produced/);
  // Another 3 points in the next phase make 12 in two phases, not in one.
  await b.update({"system.armor.front.value":b.system.armor.front.value-3});
  assert.doesNotMatch(await command("next"),/produced/);
  assert.equal(produced().length,0);
});

test("21 points, or any lost metal armor, leave an obstacle instead",async()=>{
  // Armor thick enough that all 21 points stay in the armor.
  const {b,fire}=await duel({frontArmor:30});
  await fire("7d6");
  assert.match(await command("next"),/B produced an obstacle \(21 damage this phase\), placed in front of it/);
  assert.deepEqual(produced().map(region=>({...region.toObject().flags[ID].terrain})),[{kind:"obstacle"}]);
  assert.equal(carriedRegionLoss(produced()[0].toObject()),null,"a pedestrian can carry a produced obstacle");
  assert.deepEqual(bounds(produced()[0]),[0,100,50,150],"Sacha (2026-12-24): an obstacle is 1/2 in by 1/2 in, touching the car's front edge");
  // Metal added during a phase is no loss; losing 3 of it in the next phase is.
  await b.update({"system.armor.front":{value:9,max:30,metal:5,metalMax:5}});
  assert.doesNotMatch(await command("next"),/produced/);
  await b.update({"system.armor.front.metal":2});
  assert.match(await command("next"),/B produced an obstacle \(3 damage this phase, 3 metal armor lost\), placed in front of it/);
  assert.equal(produced().length,2);
});

test("top damage goes behind the car, a lost wheel goes at its side, and an unclear point is said so",async()=>{
  const {b}=await duel();
  await b.update({"system.armor.top.value":8});
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed behind it\b(?! \()/);
  assert.deepEqual(bounds(produced()[0]),[0,-25,50,0],"behind a south-facing car is north of it");
  await b.update({"system.tires":[{label:"Tire 1",corner:"front-left",value:0,max:9,wheelLost:true,missing:true}]});
  assert.match(await command("next"),/B produced an obstacle \(9 damage this phase, a wheel lost\), placed on the left of it/);
  assert.deepEqual(bounds(produced()[1]),[50,25,100,75],"the car's left is east when it faces south; an obstacle is 1/2 in square");
  await b.update({"system.armor.front.value":14,"system.armor.rear.value":14});
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed behind it \(the point hit is unclear, so the GM may move it\)/);
});

test("a retried phase end does not place the counter twice",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  assert.equal(saved.phase,1);
  assert.equal(produced().length,1);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), already placed in front of it/);
  assert.equal(produced().length,1);
});

test("a failed placement and a failed record save give no by-hand instruction, and the retry places exactly one counter",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const create=scene.createEmbeddedDocuments,set=game.settings.set;
  scene.createEmbeddedDocuments=async()=>{throw new Error("lost Region write");};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.baseline)throw new Error("lost debris record");return set.apply(this,args);};
  let message="";const gm=gmNotices();
  try{await command("next");}catch(error){message=error.message;}
  finally{scene.createEmbeddedDocuments=create;game.settings.set=set;}
  // The save's own failure goes to the GM's notice, not the message (issue #190).
  assert.ok(gm.includes("The debris record could not be saved: lost debris record."),gm.join("\n"));assert.doesNotMatch(message,/lost debris record/);
  assert.match(message,/The debris record for this phase end could not be saved \(the GM has the reason\), so the phase was not advanced\. Don't place any debris or obstacle by hand yet: advance the phase again/);
  assert.doesNotMatch(message,/by hand if|place debris/);
  assert.equal(saved.phase,1);
  assert.equal(produced().length,0);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed in front of it/);
  assert.equal(produced().length,1);
  assert.equal(saved.phase,2);
});

test("damage after the debris step (a next-phase grenade) counts toward the next phase when the advance is retried",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  // The advance save fails after a step past the debris (such as a grenade
  // resolved at the next phase's start) has damaged B again.
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.phase===2){failed=true;await b.update({"system.armor.front.value":0});throw new Error("lost phase save");}return set.apply(this,args);};
  await assert.rejects(command("next"),/lost phase save/);
  game.settings.set=set;
  assert.equal(saved.phase,1);
  // The retry repeats the saved report: debris for the 12 points, no obstacle
  // for the 8 that came after.
  const report=await command("next");
  assert.match(report,/B produced debris \(12 damage this phase\), placed in front of it/);
  assert.doesNotMatch(report,/obstacle/);
  assert.equal(saved.phase,2);
  assert.equal(produced().length,1);
  // The 8 points count toward phase 2: two more make 10, and debris.
  await b.update({"system.armor.left.value":b.system.armor.left.value-2});
  assert.match(await command("next"),/B produced debris \(10 damage this phase\), placed in front of it/);
  assert.equal(produced().length,2);
});

const failAdvance=(b,damage)=>{const set=game.settings.set;let failed=false;game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.phase===2){failed=true;if(damage)await b.update(damage);throw new Error("lost phase save");}return set.apply(this,args);};return ()=>{game.settings.set=set;};};

test("a damaged debris record stops the advance until the GM discards it, even with damage dealt after the debris step",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  // A next-phase step deals 8 more before the advance save fails.
  const restore=failAdvance(b,{"system.armor.front.value":0});
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  const ledger=game.settings.get(ID,"phaseDebris");delete ledger.baseline[b.uuid];await game.settings.set(ID,"phaseDebris",ledger);
  await assert.rejects(command("next"),/The debris record saved for this phase end is damaged or unreadable \(its check failed\), so the phase was not advanced[^]*use "Discard and re-run" and advance again/);
  assert.equal(saved.phase,1);
  assert.equal(produced().length,1);
  assert.deepEqual(produced().map(region=>region.toObject().flags[ID].terrain.kind),["debris"],"the debris is not turned into an obstacle");
  // The GM checks the table and discards the record; the advance then works
  // the phase end out again from its start, as the GM was told.
  assert.match(await command("discardPhaseDebris"),/Debris record discarded/);
  assert.match(await command("next"),/B produced an obstacle \(20 damage this phase\), but the Region already placed for this phase is debris in front of it/);
  assert.equal(saved.phase,2);
  await assert.rejects(command("discardPhaseDebris"),/not damaged or unconfirmed; nothing was discarded/);
});

test("only the GM can discard a damaged debris record",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  await game.settings.set(ID,"phaseDebris",{stamp:`${saved.id}:1:1`,baseline:{},summaries:[],placements:[],digest:"forged"});
  const damaged=JSON.stringify(game.settings.get(ID,"phaseDebris"));
  await assert.rejects(execute({action:"discardPhaseDebris",payload:{}},owner),/Only the GM/);
  assert.equal(JSON.stringify(game.settings.get(ID,"phaseDebris")),damaged);
  await assert.rejects(command("next"),/damaged or unreadable/);
});

test("an unreadable debris record stops the advance before any phase-end effect, however often it is tried",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const before=JSON.stringify([b.system,saved.pending]);
  const get=game.settings.get;
  game.settings.get=function(...args){if(args[1]==="phaseDebris")throw new Error("storage fault");return get.apply(this,args);};
  try{for(let attempt=0;attempt<2;attempt++)await assert.rejects(command("next"),error=>/damaged or unreadable \(it could not be read: storage fault\)/.test(error.message)&&/damaged or unreadable \(it could not be read\)/.test(error.publicMessage));}
  finally{game.settings.get=get;}
  assert.equal(saved.phase,1);
  assert.equal(produced().length,0,"nothing placed");
  assert.equal(JSON.stringify([b.system,saved.pending]),before,"pending damage still pending, the vehicle untouched");
  assert.ok(saved.pending.length>0);
});

test("a record whose phase mark was changed or removed fails its check; a whole earlier-phase record does not block",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  const whole=game.settings.get(ID,"phaseDebris");
  for(const stamp of ["","x:1:1",`${saved.id}:1:2`,7]) {
    await game.settings.set(ID,"phaseDebris",{...whole,stamp});
    await assert.rejects(command("next"),/damaged or unreadable \(its check failed\)/,String(stamp));
  }
  await game.settings.set(ID,"phaseDebris",whole);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed in front of it/);
  // Phase 2 ends with phase 1's whole record still saved: not this phase's, so
  // it is not used and does not block.
  assert.doesNotMatch(await command("next"),/damaged|produced/);
  assert.equal(saved.phase,3);
});

test("a repeated report checks the Region found under another id by its record",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  // The first attempt's record save fails, so the retry searches the scene.
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  const [region]=produced();region.id="SomeOtherRegion1";region.source._id=region.id;
  // The second attempt finds it by its record, then its advance fails.
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), already placed in front of it/);
});

test("a repeated report checks its Region is still there, and asks the GM to check one that was removed",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  const [region]=produced();scene.regions.delete?scene.regions.delete(region.id):scene.regions.splice(scene.regions.indexOf(region),1);
  assert.equal(produced().length,0);
  const report=await command("next");
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region placed for this phase could not be found as placed when this report was repeated; check it and make sure it is debris in front of it/);
  assert.doesNotMatch(report,/placed in front of it[.;]/);
  assert.equal(saved.phase,2);
});

test("a retry checks a found Region whose saved shape cannot be read and asks the GM to verify it",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  const [region]=produced();region.source.levels=5; // not a list: checking it throws
  assert.match(await command("next"),/a Region was already placed for this phase, but its position, floor or record could not be confirmed; check it and make sure it is debris in front of it/);
  assert.equal(saved.phase,2);
});

test("a retry that now calls for an obstacle, or a scene that cannot be read, is reported and the phase ends",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  await b.update({"system.armor.front.value":0});
  assert.match(await command("next"),/B produced an obstacle \(20 damage this phase\), but the Region already placed for this phase is debris in front of it; change it to an obstacle in front of it by hand/);
  assert.equal(produced().length,1);
  await b.update({"system.armor.rear.value":8});
  // An earlier phase's Region is not a candidate, so even unreadable it is
  // never read and does not block this phase's counter.
  const [region]=produced();region.toObject=()=>{throw new Error("unreadable Region");};
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed behind it/);
  assert.equal(saved.phase,3);
  assert.equal(scene.regions.length,2);
});

test("a retry whose damage now points at another side asks the GM to move the Region",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  await b.update({"system.armor.left.value":7});
  assert.match(await command("next"),/B produced an obstacle \(25 damage this phase\), but the Region already placed for this phase is debris in front of it; change it to an obstacle on the left of it by hand/);
  assert.equal(produced().length,1);
});

test("a retry whose damage was lowered below 10 reports the Region already placed",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  await b.update({"system.armor.front.value":11});
  assert.match(await command("next"),/B's damage this phase \(9\) no longer produces a counter, but debris was already placed in front of it for this phase; remove it by hand/);
  assert.equal(produced().length,1);
});

test("a Region created but not read back asks the GM to check before placing one",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const regions=await create(...args);for(const region of regions)region.toObject=()=>{throw new Error("unreadable");};return regions;};
  const report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved; check the scene and place debris in front of it by hand if it is missing/);
  assert.equal(saved.phase,2);
});

test("an unclear point hit is said in a by-hand report too",async()=>{
  const {b,tb}=await duel();
  await b.update({"system.armor.front.value":14,"system.armor.rear.value":14});
  scene.tokens.splice(scene.tokens.indexOf(tb),1);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), but its counter could not be found on any scene; place debris behind it \(the point hit is unclear, so the GM may move it\) by hand/);
  assert.equal(produced().length,0);
});

// Fails the save that would move the encounter to phase 2, once.
function failPhaseSave() {
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  return ()=>{game.settings.set=set;};
}
const otherScene=()=>({id:"other",grid:scene.grid,levels:scene.levels,tokens:new Collection(),drawings:new Collection(),regions:new Collection()});

test("a retry after the GM views another scene finds the Region on the counter's scene",async()=>{
  const {b,fire}=await duel();
  const other=otherScene();game.scenes={contents:[other,scene]};
  await fire("4d6");
  const restore=failPhaseSave();
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  restore();
  canvas.scene=other;
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), already placed in front of it/);
  assert.equal(produced().length,1);
  assert.equal(other.regions.length,0,"nothing is placed on the viewed scene");
  assert.equal(saved.damageBaseline[b.uuid].sceneId,"scene","the record names the counter's scene");
});

test("an unreadable Region makes the check for earlier counters say it is inconclusive, once",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const restore=failPhaseSave();
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  restore();
  const [region]=produced();region.toObject=()=>{throw new Error("bad Region");};
  await b.update({"system.armor.front.value":11});
  const report=await command("next");
  assert.match(report,/Some Regions could not be read while checking for debris or obstacles placed by an earlier attempt at this phase end \(the GM has the reason\); check the scenes for any that no longer apply/);
  assert.equal(report.match(/could not be read/g).length,1);
  assert.doesNotMatch(report,/no longer produces/);
});

test("a retry after all the damage was restored still reports the Region already placed",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const restore=failPhaseSave();
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  restore();
  await b.update({"system.armor.front.value":20});
  assert.match(await command("next"),/B's damage this phase \(0\) no longer produces a counter, but debris was already placed in front of it for this phase; remove it by hand/);
});

test("a read-back whose shape or floor changed is not confirmed",async()=>{
  for(const change of [data=>{data.shapes[0].points[0]+=10;},data=>{data.elevation.bottom=5;},data=>{data.elevation.topInclusive=false;},data=>{data.shapes[0].hole=true;}]) {
    resetGameplay();
    const {fire}=await duel();
    await fire("4d6");
    const create=scene.createEmbeddedDocuments;
    scene.createEmbeddedDocuments=async(...args)=>{const regions=await create(...args);for(const region of regions)change(region.source);return regions;};
    const report=await command("next");
    scene.createEmbeddedDocuments=create;
    assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved/);
  }
});

test("produced Region ids are derived from the source: 16 letters and digits, stable and distinct",()=>{
  const id=producedRegionId("duel:1:1:Actor.b");
  assert.match(id,/^[A-Za-z0-9]{16}$/);
  assert.equal(producedRegionId("duel:1:1:Actor.b"),id);
  assert.notEqual(producedRegionId("duel:1:2:Actor.b"),id);
  assert.notEqual(producedRegionId("duel:1:1:Actor.AAAAAAAAAAAA2947"),producedRegionId("duel:1:1:Actor.AAAAAAAAAAA10220"));
  const ids=new Set(Array.from({length:50000},(_,index)=>producedRegionId(`duel:${index%7}:${index%5+1}:Actor.${index}`)));
  assert.equal(ids.size,50000);
  // The four blocks are not repeats of one another.
  assert.equal(new Set(id.match(/.{4}/g)).size,4);
});

test("a Region with the derived id but another vehicle's record is not taken for this one",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const other=new RegionDocument();other.id=producedRegionId(`${saved.id}:1:1:${b.uuid}`);other.documentName="Region";
  Object.assign(other.source,{name:"Someone else's",flags:{"ballistic-asphalt":{terrain:{kind:"debris"},producedBy:{source:"elsewhere:1:1:Actor.x",placement:"rear"}}}});
  scene.regions.push(other);
  // Foundry refuses a second Region with that id; the GM is told to check.
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>{if(type==="Region"&&records.some(record=>scene.regions.get(record._id)))throw new Error("duplicate id");return create(type,records,options);};
  const gm=gmNotices(),report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.doesNotMatch(report,/duplicate id/);assert.ok(gm.includes("B: debris could not be placed: duplicate id."),gm.join("\n"));
  assert.match(report,/B produced debris \(12 damage this phase\), but it could not be placed \(the GM has the reason\); check the scene and place debris in front of it by hand if it is missing/);
  assert.doesNotMatch(report,/already placed/);
});

test("a scene whose Regions cannot be read gives a warning and the phase still ends",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const regions=scene.regions;
  Object.defineProperty(scene,"regions",{configurable:true,get(){throw new Error("no Regions");}});
  let report;
  try{report=await command("next");}finally{Object.defineProperty(scene,"regions",{configurable:true,writable:true,value:regions});}
  assert.match(report,/B produced debris \(12 damage this phase\), but the scenes' Regions could not all be checked \(the GM has the reason\)/);
  assert.doesNotMatch(report,/no Regions/);
  assert.equal(saved.phase,2);
});

test("a counter with no level expects a Region with no levels",async()=>{
  const {tb,fire}=await duel();
  tb.level=null;
  await fire("4d6");
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const regions=await create(...args);for(const region of regions)region.source.levels=["upstairs"];return regions;};
  const report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved/);
});

test("a retry checks the Region it finds like a fresh one, and finds it by id when its record was lost",async()=>{
  const cases=[
    [data=>{data.shapes[0].points[1]+=30;},/B produced debris \(12 damage this phase\), and a Region was already placed for this phase, but its position, floor or record could not be confirmed; check it and make sure it is debris in front of it/],
    [data=>{delete data.flags["ballistic-asphalt"].producedBy;},/B produced debris \(12 damage this phase\), but the Region already placed for this phase is debris beside it; change it to debris in front of it by hand/]
  ];
  for(const [change,expected] of cases) {
    resetGameplay();
    const {fire}=await duel();
    await fire("4d6");
    const restore=failPhaseSave();
    await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
    restore();
    assert.equal(scene.regions.length,1);
    change(scene.regions[0].source);
    const report=await command("next");
    assert.match(report,expected);
    assert.equal(scene.regions.length,1,"no second Region is created");
  }
});

test("a read-back whose placement was changed is not confirmed",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const regions=await create(...args);for(const region of regions)region.source.flags["ballistic-asphalt"].producedBy.placement="left";return regions;};
  const report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved/);
});

test("a produced Region covers only the counter's level and elevation",async()=>{
  const {tb,ta,fire}=await duel();
  // Raised after the shot: firing up would take the p. 37 height penalty and miss.
  await fire("4d6");
  tb.elevation=20;
  await command("next");
  const [region]=produced(),data=region.toObject();
  assert.deepEqual(data.elevation,{bottom:20,top:20,topInclusive:true});
  assert.deepEqual(data.levels,["defaultLevel0000"]);
  const seen=at=>terrainRegionSources(scene,at).some(source=>source.id===region.id);
  assert.equal(seen(ta),false,"a vehicle on the road below does not meet it");
  ta.elevation=20;
  assert.equal(seen(ta),true,"a vehicle on the same floor does");
});

test("a Region that is not read back is reported for the GM, and the phase still ends",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>type==="Region"?[]:create(type,records,options);
  const report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved; check the scene and place debris in front of it by hand if it is missing/);
  assert.equal(saved.phase,2);
});

test("an encounter saved without damage records starts them at the next phase end",async()=>{
  const {b,fire}=await duel({frontArmor:30});
  delete saved.damageBaseline;
  await fire("4d6");
  assert.doesNotMatch(await command("next"),/produced/);
  assert.equal(saved.damageBaseline[b.uuid].armor.front.plastic,18);
  await b.update({"system.armor.front.value":6});
  assert.match(await command("next"),/B produced debris/);
});

test("an exploding car tells the GM to drop five debris counters",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{
    const report=await command("next");
    assert.match(report,/B exploded: its five debris counters were scattered around the wreck/);
  }finally{globalThis.Roll=Fixed;}
});

test("the explosion reminder survives a failed phase save and clears with the advance",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;let failed=false;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.turn===2){failed=true;throw new Error("lost phase save");}return set.apply(this,args);};
  try{await assert.rejects(command("next"),/lost phase save/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  assert.deepEqual({...saved.explosionReminders},{[b.uuid]:"B"},"saved before the advance");
  // The retry rolls ordinary dice, so nothing explodes again.
  assert.match(await command("next"),/B exploded: its five debris counters were scattered/);
  assert.deepEqual({...saved.explosionReminders},{});
  assert.equal(saved.turn,2);
  assert.equal(saved.exploded[b.uuid],true,"recorded with the reminder, before the advance");
  assert.doesNotMatch(await command("next"),/exploded/);
  // The wreck rolls another explosion next turn: still one instruction.
  for(let phase=2;phase<5;phase++)await command("next");
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{assert.doesNotMatch(await command("next"),/exploded/);}
  finally{globalThis.Roll=Fixed;}
  assert.equal(saved.turn,3);
});

test("a failed reminder save stops the phase end before the explosion changes anything",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="encounter"&&args[2]?.explosionPending?.[b.uuid])throw new Error("lost reminder save");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/lost reminder save/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  assert.equal(bGun.system.durability.value,3,"the explosion has not destroyed anything yet");
  assert.equal(b.system.destroyed,false);
});

test("the first placement uses the counter's own scene, even while the GM views another with a different grid",async()=>{
  const {b,fire}=await duel();
  const other={...otherScene(),grid:{size:50,distance:5}};game.scenes={contents:[other,scene]};
  // The shot is resolved on the encounter's scene (#158); the GM then views the other scene for the phase end.
  await fire("4d6");canvas.scene=other;
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed in front of it/);
  assert.equal(other.regions.length,0);
  assert.deepEqual(bounds(produced()[0]),[0,100,50,125],"in the counter's scene's own pixels");
  assert.equal(saved.damageBaseline[b.uuid].sceneId,"scene");
});

test("a read failure with no message still blocks placement",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  // A Region with this phase's derived id is a candidate, so it is read.
  scene.regions.unshift({id:producedRegionId(`${saved.id}:1:1:${b.uuid}`),toObject(){throw new Error("");}});
  const gm=gmNotices(),report=await command("next");
  assert.match(report,/could not be read while checking for debris or obstacles placed by an earlier attempt at this phase end \(the GM has the reason\)/);
  assert.ok(gm.includes("A Region could not be read while checking for debris: Error."),gm.join("\n"));
  assert.match(report,/B produced debris \(12 damage this phase\), but the scenes' Regions could not all be checked \(the GM has the reason\)/);
  assert.equal(scene.regions.length,1,"only the unreadable Region; nothing was created");
});

test("an unrelated unreadable Region is not read and does not block a counter",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  let reads=0;scene.regions.unshift({id:"junk",toObject(){reads++;throw new Error("bad");}});
  const report=await command("next");
  assert.match(report,/B produced debris \(12 damage this phase\), placed in front of it/);
  assert.doesNotMatch(report,/could not/);
  assert.equal(reads,0);
});

test("an explosion whose vehicle update fails leaves a check-this-vehicle note, which a discard and a clean re-run clear",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,update=b.update;let failed=false;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  b.update=async function(data){if(!failed&&data["system.destroyed"]===true){failed=true;throw new Error("lost wreck update");}return update.call(this,data);};
  try{await assert.rejects(command("next"),/lost wreck update/);}
  finally{b.update=update;globalThis.Roll=Fixed;}
  assert.deepEqual({...saved.explosionPending},{[b.uuid]:"B"});
  assert.deepEqual({...(saved.explosionReminders??{})},{});
  await assert.rejects(command("next"),/An earlier attempt at this phase end began the end-of-turn effects \(fire, speed losses, deceleration and the rest\) but did not confirm them/);
  // Confirming would keep the note for the GM: the explosion was rolled.
  // Here the GM finds the effects not applied and re-runs them; the
  // pending-only explosion is part of what is discarded.
  await command("discardPhaseDebris");
  assert.deepEqual({...saved.explosionPending},{});
  const report=await command("next");
  assert.doesNotMatch(report,/Possible incomplete explosion|exploded|five debris counters/);
  assert.deepEqual({...saved.explosionPending},{});
  assert.equal(saved.turn,2);
});

test("one explosion gives exactly one instruction across two turn ends, even if the wreck rolls another",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  const Fixed=globalThis.Roll;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  const reports=[];
  try{for(let phase=0;phase<10;phase++)reports.push(await command("next"));}
  finally{globalThis.Roll=Fixed;}
  assert.equal(saved.turn,3);
  assert.equal(reports.join(" ").match(/B exploded: its five debris counters were scattered/g).length,1);
});

test("a lost save after the explosion destroyed the vehicle is completed by the retry from the vehicle's mark",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;let failed=false;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"&&args[2]?.explosionReminders?.[b.uuid]){failed=true;throw new Error("lost confirmation save");}return set.apply(this,args);};
  try{await assert.rejects(command("next"),/lost confirmation save/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  assert.equal(b.system.destroyed,true);
  assert.deepEqual({...saved.explosionPending},{[b.uuid]:"B"});
  await assert.rejects(command("next"),/An earlier attempt at this phase end began the end-of-turn effects \(fire, speed losses, deceleration and the rest\) but did not confirm them/);
  // The GM confirms the effects were applied; the vehicle's mark completes
  // the explosion record without rolling anything again.
  assert.match(await command("confirmPhaseEnd"),/Phase end confirmed applied/);
  const report=await command("next");
  assert.match(report,/B exploded: its five debris counters were scattered/);
  assert.doesNotMatch(report,/Possible incomplete explosion/);
  assert.equal(saved.exploded[b.uuid],true);
  // Another explosion roll on the wreck next turn gives no second instruction.
  for(let phase=1;phase<5;phase++)await command("next");
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{assert.doesNotMatch(await command("next"),/exploded/);}
  finally{globalThis.Roll=Fixed;}
});

test("a Region whose flags cannot be read makes the earlier-counter check inconclusive",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  scene.regions.unshift({id:"junk",get flags(){throw new Error("bad flags");},toObject(){throw new Error("bad");}});
  const report=await command("next");
  assert.match(report,/could not be read while checking for debris or obstacles placed by an earlier attempt at this phase end \(the GM has the reason\)/);
  assert.doesNotMatch(report,/bad flags/);
  assert.match(report,/could not all be checked/);
});

test("end-of-turn fire is applied once when the debris save fails and the phase end is retried",async()=>{
  const {b}=await duel();
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const start=JSON.stringify(b.system.armor);
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  try{await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);}
  finally{game.settings.set=set;}
  const afterFire=JSON.stringify(b.system.armor);
  assert.notEqual(afterFire,start,"the fire burned the armor");
  const lost=Object.values(b.system.armor).reduce((sum,side)=>sum+side.value,0);
  const report=await command("next");
  assert.equal(JSON.stringify(b.system.armor),afterFire,"the retry does not burn it again");
  assert.equal(Object.values(b.system.armor).reduce((sum,side)=>sum+side.value,0),lost);
  assert.equal(saved.turn,2);
  // The debris counts the one fire: 6 armor points plus component DP.
  const counted=report.match(/B produced \w+ \((\d+) damage this phase/);
  assert.ok(!counted||Number(counted[1])<12,report);
});

test("after a failed advance, the old phase cannot be played until the phase is advanced",async()=>{
  const {a,weapon,ta,tb,fire}=await duel();
  await fire("4d6");
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  await assert.rejects(command("attack",a,{tokenUuid:ta.uuid,targetUuid:tb.uuid,itemId:weapon.id,person:a.system.crew?.[0]?.actorId,side:"front"}),/Finish advancing the phase first/);
  await assert.rejects(command("damage",a,{amount:5}),/Finish advancing the phase first/);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed in front of it/);
  assert.equal(saved.phase,2);
  await command("damage",a,{side:"front",amount:1});
});

test("an unreadable record after a failed advance refuses play too, and changes nothing",async()=>{
  const {a,b,fire}=await duel();
  await fire("4d6");
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  const before=JSON.stringify([a.system,b.system,saved]);
  const get=game.settings.get;
  game.settings.get=function(...args){if(args[1]==="phaseDebris")throw new Error("storage fault");return get.apply(this,args);};
  try{
    await assert.rejects(command("damage",b,{side:"front",amount:5}),/Finish advancing the phase first/);
    await assert.rejects(fire("4d6"),/Finish advancing the phase first/);
  }finally{game.settings.get=get;}
  assert.equal(JSON.stringify([a.system,b.system,saved]),before);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\), placed in front of it/);
});

test("discarding a damaged phase-5 record warns that the fire will be applied again",async()=>{
  const {b}=await duel();
  for(let phase=1;phase<5;phase++)await command("next");
  await game.settings.set(ID,"phaseDebris",{stamp:`${saved.id}:1:5`,fire:{summaries:[]},digest:"forged"});
  await assert.rejects(command("next"),/At the end of phase 5, the end-of-turn effects \(fire, speed losses, deceleration and the rest, and handling recovery if an earlier system version began them\) are then applied again too/);
  assert.match(await command("discardPhaseDebris"),/the end-of-turn effects \(fire, speed losses, deceleration and the rest, and handling recovery if an earlier system version began them\) are then applied again too: undo by hand any that were already applied/);
  assert.equal(b.system.destroyed,false);
});

test("several Regions recording a counter no longer due are all to be removed",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  const [region]=produced(),copy=new RegionDocument();copy.source={...structuredClone(region.source),_id:copy.id};scene.regions.push(copy);
  await b.update({"system.armor.front.value":20});
  const report=await command("next");
  assert.match(report,/2 Regions record B's counter for this phase end, but its damage this phase \(0\) no longer produces one; remove them all by hand/);
  assert.doesNotMatch(report,/keep one/);
});

test("several Regions recording the same counter are reported, not silently ignored",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  const [region]=produced(),copy=new RegionDocument();copy.source={...structuredClone(region.source),_id:copy.id};scene.regions.push(copy);
  const report=await command("next");
  assert.match(report,/2 Regions record B's counter for this phase end, which should have one; keep one and remove the others by hand/);
  assert.match(report,/already placed in front of it/);
});

test("a DP gain never offsets damage: losses are summed value by value, and magazine hardware cannot be added mid-encounter",async()=>{
  const {b}=await duel();
  await command("end");
  const bGun=await gun(b);
  await command("start");
  // 9 armor lost at the front and 1 DP lost on the weapon, while the rear
  // armor and the plant gain DP: the gains offset nothing.
  await b.update({"system.armor.front.value":b.system.armor.front.value-9,"system.armor.rear.value":b.system.armor.rear.value+5});
  await bGun.update({"system.durability.value":bGun.system.durability.value-1});
  assert.match(await command("next"),/B produced debris \(10 damage this phase\), placed in front of it/);
  // The one command that adds weapon DP (a magazine) is refused in play, so
  // no command raises a value and hides later damage within a phase.
  await assert.rejects(command("magazine",b,{itemId:bGun.id,operation:"add"}),/between encounters/);
});

test("a vehicle whose wheel is disabled loses 30 mph once when the end-of-turn record cannot be saved",async()=>{
  const {b}=await duel();
  for(let phase=1;phase<5;phase++)await command("next");
  b.system.speed=50;
  b.system.tires=[{label:"Tire 1",corner:"front-left",value:0,max:9,wheelLost:true},{label:"Tire 2",corner:"front-right",value:0,max:9,wheelLost:true}];
  await command("skipMovement",b);
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.fire){failed=true;throw new Error("lost end-of-turn record");}return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied, but its record could not be saved/);}
  finally{game.settings.set=set;}
  assert.equal(b.system.speed,20);
  await assert.rejects(command("next"),/did not confirm them/);
  assert.equal(b.system.speed,20,"not slowed again");
  await assert.rejects(command("damage",b,{side:"front",amount:1}),/Finish advancing the phase first/);
  await command("confirmPhaseEnd");
  await command("next");
  assert.equal(saved.turn,2);
  assert.equal(b.system.speed,20);
});

test("a debris step that stops part-way refuses play (picking up its counter) until the phase is advanced",async()=>{
  const {a,fire}=await duel();
  await fire("4d6");
  const set=game.settings.set;let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="phaseDebris"&&args[2]?.baseline){failed=true;throw new Error("lost debris record");}return set.apply(this,args);};
  await assert.rejects(command("next"),/could not be saved \(the GM has the reason\)/);
  game.settings.set=set;
  assert.equal(produced().length,1);
  await assert.rejects(command("pickUpObstacle",a,{regionUuid:produced()[0].uuid}),/Finish advancing the phase first/);
  assert.match(await command("next"),/already placed in front of it/);
  assert.equal(produced().length,1);
});

test("discarding and re-running a phase end drops its own explosion, so a later real one is still instructed",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied, but its record could not be saved/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  assert.equal(saved.exploded[b.uuid],true);
  // The GM undoes the explosion by hand and re-runs the end of the turn.
  await b.update({"system.destroyed":false,"system.burning":false});
  assert.match(await command("discardPhaseDebris"),/applied again too/);
  assert.equal(saved.exploded?.[b.uuid],undefined);
  assert.equal(b.system.turnState.explosion,null);
  assert.doesNotMatch(await command("next"),/exploded/);
  assert.equal(saved.turn,2);
  // A real explosion next turn is instructed.
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  try{assert.match(await command("next"),/B exploded: its five debris counters were scattered/);}
  finally{globalThis.Roll=Fixed;}
});

test("after a discard, play stays refused until the phase is advanced",async()=>{
  const {a,b,fire}=await duel();
  await fire("4d6");
  await game.settings.set(ID,"phaseDebris",{stamp:`${saved.id}:1:1`,digest:"forged"});
  await command("discardPhaseDebris");
  await assert.rejects(command("damage",b,{side:"front",amount:5}),/Finish advancing the phase first/);
  await assert.rejects(command("pickUpObstacle",a,{regionUuid:"none"}),/Finish advancing the phase first/);
  assert.match(await command("next"),/B produced debris \(12 damage this phase\)/);
  await command("damage",b,{side:"front",amount:1});
});

test("an encounter whose old record cannot be cleared does not start, and its vehicles are not reset",async()=>{
  const p=driver("P"),car=vehicle("Car",p);game.actors.push(p,car);token(car,0,400,0);canvas.scene=scene;
  car.system.handling=1;
  await game.settings.set(ID,"phaseDebris",{stamp:"old:1:1",fire:{summaries:[]},digest:"x"});
  const set=game.settings.set;
  game.settings.set=async function(...args){if(args[1]==="phaseDebris")throw new Error("storage fault");return set.apply(this,args);};
  try{await assert.rejects(command("start"),/could not be cleared \(the GM has the reason\)/);}
  finally{game.settings.set=set;}
  assert.equal(saved.active,false);
  assert.equal(car.system.handling,1);
});

test("a running pedestrian moved on by a failed advance does not block the retry",async()=>{
  const p=driver("Runner");p.system.pedestrian={pace:"run",speed:12.5};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("start");
  await command("movePedestrian",p,{dx:1,dy:0});
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  assert.equal(saved.phase,1);
  assert.equal(p.system.pedestrian.phase,`${saved.id}:1:2`,"the pedestrian record was moved on to phase 2");
  await assert.rejects(command("finishPedestrianMove",p),/Finish advancing the phase first/);
  // The record is then damaged and discarded: the pedestrian still counts
  // as moved, and cannot move again in the old phase.
  await game.settings.set(ID,"phaseDebris",{...game.settings.get(ID,"phaseDebris"),digest:"forged"});
  await command("discardPhaseDebris");
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/already moved on to the next phase/);
  await command("next");
  assert.equal(saved.phase,2);
  await command("movePedestrian",p,{dx:1,dy:0});
});

test("after a failed advance and debris discard, an already-advanced running pedestrian does not block a slower vehicle's movement order",async()=>{
  const runner=driver("Runner"),pilot=driver("Pilot"),car=vehicle("Slow Car",pilot);
  runner.system.pedestrian={pace:"run",speed:12.5};
  pilot.system.onFoot=false;pilot.system.seatedVehicle=car.uuid;
  game.actors.push(runner,pilot,car);
  token(runner,0,400,0);
  const carToken=token(car,400,400,0);
  canvas.scene=scene;
  await command("start");
  car.system.speed=10; // slower than 12.5 mph runner (phase-1 allowance 0.5")
  await command("movePedestrian",runner,{dx:1,dy:0});
  await command("skipMovement",car);
  const restore=failAdvance();
  await assert.rejects(command("next"),/lost phase save/);
  restore();
  assert.equal(saved.phase,1);
  assert.equal(runner.system.pedestrian.phase,`${saved.id}:1:2`,"runner moved on to phase 2");
  await game.settings.set(ID,"phaseDebris",{...game.settings.get(ID,"phaseDebris"),digest:"forged"});
  await command("discardPhaseDebris");
  // Restore car's phase-1 spent to 0 so it still owes phase-1 movement; the already-advanced runner
  // must NOT falsely block the slower car in movementOrderEntry / movementLeft.
  car.system.turnState.spent=0;
  await assert.rejects(command("movePedestrian",runner,{dx:1,dy:0}),/already moved on to the next phase/);
  const moved=await command("move",car,{tokenUuid:carToken.uuid,kind:"straight",distance:1});
  assert.match(moved,/Slow Car/);
  await command("next");
  assert.equal(saved.phase,2);
  await command("movePedestrian",runner,{dx:1,dy:0});
});

test("stowed tripod gear is not vehicle damage: a cargo tripod losing 3 DP with 9 armor leaves nothing",async()=>{
  const {b}=await duel();
  await command("end");
  const tripod=await b.createEmbeddedDocuments("Item",[{name:"Cargo tripod",type:"weapon",system:{kind:"tripodWeapon",personal:true,location:"cargo",durability:{value:4,max:4}}}]).then(([item])=>item);
  await command("start");
  await tripod.update({"system.durability.value":1});
  await b.update({"system.armor.front.value":b.system.armor.front.value-9});
  assert.doesNotMatch(await command("next"),/produced/);
});

test("an interrupted phase-5 discard is finished from its saved list, not the cleared vehicle marks",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  await b.update({"system.destroyed":false,"system.burning":false});
  // The discard's encounter write fails after its list is saved.
  let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"){failed=true;throw new Error("lost discard save");}return set.apply(this,args);};
  try{await assert.rejects(command("discardPhaseDebris"),/lost discard save/);}
  finally{game.settings.set=set;}
  assert.equal(saved.exploded[b.uuid],true,"not yet dropped");
  await assert.rejects(command("next"),/A discard of this phase end was interrupted/);
  assert.deepEqual(phaseEndRecoveryControls(saved,game.user),{debrisRecordDamaged:true,phaseEndUnconfirmed:false},"the GM sheet offers the discard again");
  assert.deepEqual(phaseEndRecoveryControls(saved,owner),{debrisRecordDamaged:false,phaseEndUnconfirmed:false});
  await assert.rejects(command("damage",b,{side:"front",amount:1}),/Finish advancing the phase first/);
  assert.match(await command("discardPhaseDebris"),/Debris record discarded/);
  assert.equal(saved.exploded?.[b.uuid],undefined);
  assert.equal(saved.explosionReminders?.[b.uuid],undefined);
  assert.equal(b.system.turnState.explosion,null);
  assert.doesNotMatch(await command("next"),/exploded/);
});

test("an interrupted discard record that carries a scatter fails its check, even with a matching digest",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  let failed=false;
  game.settings.set=async function(...args){if(!failed&&args[1]==="encounter"){failed=true;throw new Error("lost discard save");}return set.apply(this,args);};
  try{await assert.rejects(command("discardPhaseDebris"),/lost discard save/);}
  finally{game.settings.set=set;}
  const pending=game.settings.get(ID,"phaseDebris");
  // The record's digest, worked out as the service does (with and without a scatter).
  const digest=record=>producedRegionId(`ledger:${JSON.stringify([record.stamp,record.step,record.fire,record.baseline,record.summaries,record.placements,record.vehicles,...(record.scatter===undefined?[]:[record.scatter])])}`);
  assert.equal(pending.step,"discard");assert.equal(digest(pending),pending.digest);
  const scattered={...pending,scatter:{}};scattered.digest=digest(scattered);
  await game.settings.set(ID,"phaseDebris",scattered);
  await assert.rejects(command("next"),/damaged or unreadable \(its check failed\)/);
  await game.settings.set(ID,"phaseDebris",pending);
  await assert.rejects(command("next"),/A discard of this phase end was interrupted/);
});

test("a damaged record leaves movement and casualty selection possible, so the phase can still be advanced",async()=>{
  const {b}=await duel();
  await command("next");
  b.system.speed=60;b.system.turnState.turnStartSpeed=60;
  await game.settings.set(ID,"phaseDebris",{stamp:"x",digest:"forged"});
  await assert.rejects(command("damage",b,{side:"front",amount:1}),/Finish advancing the phase first/);
  await command("discardPhaseDebris");
  // Phase 2: B must still move; the move is allowed, other play is not.
  await assert.rejects(command("next"),/still has movement/);
  await command("skipMovement",b);
  await assert.rejects(command("damage",b,{side:"front",amount:1}),/Finish advancing the phase first/);
  await command("next");
  assert.equal(saved.phase,3);
  await command("damage",b,{side:"front",amount:1});
});

test("a discard covers a vehicle the GM fully restored before discarding",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  await b.update({"system.destroyed":false,"system.burning":false,"system.turnState.explosion":null});
  await command("discardPhaseDebris");
  assert.equal(saved.exploded?.[b.uuid],undefined);
  assert.equal(saved.explosionReminders?.[b.uuid],undefined);
  assert.doesNotMatch(await command("next"),/exploded/);
});

test("a refused mark update leaves the discard to be finished",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,set=game.settings.set;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");return set.apply(this,args);};
  try{await assert.rejects(command("next"),/End-of-turn fire was applied/);}
  finally{globalThis.Roll=Fixed;game.settings.set=set;}
  // A Foundry hook refuses the mark update without an error.
  const update=b.update;b.update=async function(data){if(Object.hasOwn(data,"system.turnState.explosion"))return this;return update.call(this,data);};
  try{await assert.rejects(command("discardPhaseDebris"),/explosion mark could not be cleared/);}
  finally{b.update=update;}
  assert.equal(saved.exploded?.[b.uuid],undefined,"the encounter records went first");
  // The GM restores the vehicle completely, mark included, then finishes.
  await b.update({"system.destroyed":false,"system.burning":false,"system.turnState.explosion":null});
  assert.match(await command("discardPhaseDebris"),/Debris record discarded/);
  assert.equal(saved.explosionReminders?.[b.uuid],undefined);
  assert.doesNotMatch(await command("next"),/exploded/);
});

test("a driver's pedestrian record from an earlier encounter does not count as moved on in a new one",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"run",speed:12.5};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("start");
  // An earlier encounter left the record at a later turn and phase.
  await p.update({"system.pedestrian":{...p.system.pedestrian,encounter:"earlier",phase:"earlier:4:3",stamp:18,spent:0}});
  // The new encounter's id differs from the earlier one.
  await game.settings.set(ID,"encounter",{...saved,id:"fresh"});
  await command("movePedestrian",p,{dx:1,dy:0});
  await command("finishPedestrianMove",p);
  await command("next");
  assert.equal(saved.phase,2);
});

test("a read-back point that is not a number does not pass as 0",async()=>{
  const {fire}=await duel();
  await fire("4d6");
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(...args)=>{const regions=await create(...args);for(const region of regions){const points=region.source.shapes[0].points;const at=points.findIndex(value=>Math.abs(value)<=1);assert.ok(at>=0,"a vertex at 0");points[at]=null;}return regions;};
  const report=await command("next");
  scene.createEmbeddedDocuments=create;
  assert.match(report,/B produced debris \(12 damage this phase\), but the Region was not confirmed saved/);
});

test("an explosion whose wreck update is refused without an error stops the phase end for the GM",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,update=b.update;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  b.update=async function(data){if(data["system.destroyed"]===true)return this;return update.call(this,data);};
  try{await assert.rejects(command("next"),/B exploded, but the update destroying it was not saved/);}
  finally{b.update=update;globalThis.Roll=Fixed;}
  assert.equal(saved.phase,5);
  assert.equal(saved.exploded?.[b.uuid],undefined);
  await assert.rejects(command("next"),/did not confirm them/);
});

test("a phase-start record that cannot be read is reported and does not stop the phase end",async()=>{
  const {b,fire}=await duel();
  await fire("4d6");
  await game.settings.set(ID,"encounter",{...saved,damageBaseline:{...saved.damageBaseline,[b.uuid]:{armor:"broken"}}});
  const report=await command("next");
  assert.match(report,/B's damage record from the phase start could not be read/);
  assert.equal(saved.phase,2);
  assert.ok(saved.damageBaseline[b.uuid].armor.front,"replaced by a fresh record");
});

test("a change to the phase-end record re-renders open sheets, so the GM's recovery buttons appear",async()=>{
  const registered={},register=game.settings.register;
  game.settings.register=(scope,key,options)=>{registered[key]=options;};
  try{registerGameplay();}finally{game.settings.register=register;}
  const {b}=await duel();
  let renders=0;b.apps={sheet:{rendered:true,render(){renders++;}}};
  for(let phase=1;phase<5;phase++)await command("next");
  b.system.speed=50;await command("skipMovement",b);
  const set=game.settings.set;
  // Foundry calls a setting's onChange after each saved change.
  game.settings.set=async function(...args){if(args[1]==="phaseDebris"&&args[2]?.fire)throw new Error("lost end-of-turn record");const result=await set.apply(this,args);if(args[1]==="phaseDebris")registered.phaseDebris.onChange?.(args[2]);return result;};
  renders=0;
  try{await assert.rejects(command("next"),/End-of-turn fire was applied/);}
  finally{game.settings.set=set;}
  assert.ok(renders>0,"the open sheet re-rendered");
  assert.deepEqual(phaseEndRecoveryControls(saved,game.user),{debrisRecordDamaged:true,phaseEndUnconfirmed:true});
});

test("wheelguard armor counts: a reflective guard losing 3 plastic and its 1 metal leaves an obstacle at its wheel",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  a.system.design.armorType="reflective";a.system.armor.front.metalMax=1;
  await command("preset",a,{preset:"wheelguard"});const guard=a.items[0];
  await command("configureWheelguard",a,{itemId:guard.id,corner:"front-left",plastic:4,metal:1});await command("build",a);
  await command("start");
  await command("damage",a,{tire:0,amount:8,wheelDamage:true,laser:true,dice:[6,2]});
  assert.deepEqual([guard.system.guardArmor.value,guard.system.guardMetal.value,guard.system.durability.value],[1,0,1],"the guard's DP marker is unchanged");
  assert.match(await command("next"),/Car produced an obstacle \(4 damage this phase, 1 metal armor lost\), placed on the left of it/);
  assert.deepEqual(produced().map(region=>({...region.toObject().flags[ID].terrain})),[{kind:"obstacle"}]);
});

test("an explosion interrupted before it destroys the vehicle does not hide a later one",async()=>{
  const {b}=await duel();
  const bGun=await gun(b);
  await bGun.update({"system.explosive":true});
  await b.update({"system.burning":true});
  for(let phase=1;phase<5;phase++)await command("next");
  const Fixed=globalThis.Roll,update=b.update;let failed=false;
  globalThis.Roll=class extends Fixed{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=1;this.dice=[{results:[{result:1,active:true}]}];}return this;}};
  b.update=async function(data){if(!failed&&data["system.destroyed"]===true){failed=true;throw new Error("lost wreck update");}return update.call(this,data);};
  try{await assert.rejects(command("next"),/lost wreck update/);}
  finally{b.update=update;}
  assert.equal(b.system.destroyed,false);
  assert.equal(saved.exploded?.[b.uuid],undefined,"not recorded as exploded");
  await assert.rejects(command("next"),/An earlier attempt at this phase end began the end-of-turn effects \(fire, speed losses, deceleration and the rest\) but did not confirm them/);
  await command("discardPhaseDebris");
  // The re-run explodes again: one reminder, and now the wreck is recorded.
  try{assert.equal((await command("next")).match(/B exploded: its five debris counters were scattered/g).length,1);}
  finally{globalThis.Roll=Fixed;}
  assert.equal(b.system.destroyed,true);
  assert.equal(saved.exploded[b.uuid],true);
});

// The fixture's Region creation keeps only the data given; Foundry fills in
// these defaults, which native movement checks.
const nativeDefaults=()=>{for(const region of scene.regions)region.source={behaviors:[],attachment:{token:null},restriction:{enabled:false},_shapeConstraints:null,...region.source};};

test("produced debris is hit by driving through it, not by driving away from it",async()=>{
  const {b,tb}=await duel();
  await b.update({"system.armor.front.value":8});
  await command("next");
  assert.equal(produced().length,1,"debris in front of B");
  nativeDefaults();b.system.speed=60;b.system.turnState.turnStartSpeed=60;
  // B starts touching the debris and drives straight through it.
  assert.match(await command("move",b,{tokenUuid:tb.uuid,kind:"straight",distance:1}),/debris/i);
});

test("debris behind the car is not hit when it drives forward",async()=>{
  const {b,tb}=await duel();
  await b.update({"system.armor.top.value":8});
  await command("next");
  nativeDefaults();b.system.speed=60;b.system.turnState.turnStartSpeed=60;
  assert.doesNotMatch(await command("move",b,{tokenUuid:tb.uuid,kind:"straight",distance:1}),/debris/i);
});
