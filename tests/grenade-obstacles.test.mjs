// SPDX-License-Identifier: GPL-3.0-only
// Structural grenade blasts against DP-rated fixed-obstacle Regions (issue #18).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {polygonDistance,fixedObstacleBlastReach} from "../module/rules/grenade-obstacles.mjs";
import {blastFixedObstacles,recordedBlastRoll,recordedBlastPosition} from "../module/services/grenade-obstacles.mjs";
import {resolveGrenades} from "../module/services/grenades.mjs";
import {configureTerrainRegion,terrainTagRecord,TERRAIN_CHANGED} from "../module/services/terrain-regions.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,gm,RegionDocument,Collection,mergePath,gmNotices} from "./support/gameplay-fixture.mjs";

const square=(x,y,size=0.25)=>[{x,y},{x:x+size,y},{x:x+size,y:y+size},{x,y:y+size}];
const obstacleRegion=(id,dp,x,y,size)=>({id,name:id,kind:"fixedObstacle",dp,points:square(x,y,size)});

test("a polygon's distance is zero inside it and measured to its nearest edge outside",()=>{
  assert.deepEqual(polygonDistance({x:0.1,y:0.1},square(0,0)),{distance:0,nearest:{x:0.1,y:0.1}});
  const outside=polygonDistance({x:0.5,y:0.1},square(0,0));
  assert.ok(Math.abs(outside.distance-0.25)<1e-12);assert.deepEqual(outside.nearest,{x:0.25,y:0.1});
  assert.throws(()=>polygonDistance({x:0,y:0},[{x:0,y:0}]),/at least 3 points/);
});

test("a structural blast reaches fixed obstacles with DP within half an inch, unless shielded",()=>{
  const regions=[obstacleRegion("near",10,0.3,0,0.25),obstacleRegion("far",10,0.6,0,0.25),obstacleRegion("spent",0,0,0.3,0.25),{id:"crate",name:"crate",kind:"obstacle",points:square(-0.3,0)},obstacleRegion("under",5,-0.1,-0.1,0.3)];
  const point={x:0,y:0.1};
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",point,regions).map(target=>[target.id,Number(target.distance.toFixed(3))]),[["under",0],["near",0.3]]);
  for(const payload of ["thermal","smokeFire"])assert.deepEqual(fixedObstacleBlastReach(payload,point,regions).map(target=>target.id),["under","near"]);
  // Flechettes do no structural damage.
  assert.deepEqual(fixedObstacleBlastReach("needles",point,regions),[]);
  // A wall between the blast and the obstacle's nearest point shields it; the obstacle the blast sits in is always reached.
  const wall={id:"w",a:{x:0.15,y:-1},b:{x:0.15,y:1}};
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",point,regions,{segments:[wall]}).map(target=>target.id),["under"]);
  assert.throws(()=>fixedObstacleBlastReach("concussion",point,regions),/grenade payload/);
});

// Command path. The fixture scene has 100 px per tabletop inch and every die rolls 3.
beforeEach(()=>resetGameplay());
const rect=(x,y,width,height)=>({type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false});
function obstacle(name,dp,shape) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  Object.assign(region.source,{name,shapes:[shape],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp}}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
const flagsOf=region=>region.source.flags["ballistic-asphalt"]??{};
// An impact-fused grenade thrown at (1.25, 3.75) bursts on landing; the block covers its landing area.
async function thrown(preset,dp,shape=rect(100,350,75,75),blasts=null) {
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p);token(p,100,300,0);canvas.scene=scene;
  const block=obstacle("Concrete block",dp,shape);if(blasts)flagsOf(block).grenadeBlasts=blasts;
  await command("setupPersonal",p,{preset,impactFuse:true});
  if(["thermalGrenade","smokeFireGrenade"].includes(preset)){await command("setupPersonal",p,{preset:"fireSuit"});await command("wearFireSuit",p,{itemId:p.items.at(-1).id});}
  await command("start");
  const item=p.items.find(entry=>entry.system.kind==="personalGrenade");
  const report=await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});
  return {p,block,report};
}

for(const [preset,damage] of [["blastGrenade",3],["thermalGrenade",3],["smokeFireGrenade",1]])test(`a ${preset} blast lowers a fixed obstacle's DP by its structural damage`,async()=>{
  const {block,report}=await thrown(preset,10);
  assert.match(report,new RegExp(`Concrete block: ${damage} structural damage, DP 10 to ${10-damage}`));
  assert.deepEqual(flagsOf(block).terrain,{kind:"fixedObstacle",dp:10-damage});
  assert.equal(flagsOf(block).grenadeBlasts.length,1);
});

test("a blast that brings a fixed obstacle to 0 DP destroys it and removes its tag",async()=>{
  const {block,report}=await thrown("blastGrenade",2);
  assert.match(report,/Concrete block: destroyed by 3 structural damage; its fixed-obstacle tag is removed/);
  assert.equal(flagsOf(block).terrain,undefined);assert.equal(flagsOf(block).grenadeBlasts.length,1);
});

test("flechettes and obstacles out of reach are left as they were",async()=>{
  const needles=await thrown("needleGrenade",10);
  assert.deepEqual(flagsOf(needles.block).terrain,{kind:"fixedObstacle",dp:10});assert.doesNotMatch(needles.report,/Concrete block/);
  resetGameplay();
  const far=await thrown("blastGrenade",10,rect(400,350,25,25));
  assert.deepEqual(flagsOf(far.block).terrain,{kind:"fixedObstacle",dp:10});assert.doesNotMatch(far.report,/Concrete block/);
});

test("a blast resolved again (a phase end retried) is applied to an obstacle only once",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}};
  assert.deepEqual(await blastFixedObstacles(grenade,scene,4,{scale:100}),["Wall: 4 structural damage, DP 10 to 6"]);
  assert.deepEqual(await blastFixedObstacles(grenade,scene,4,{scale:100}),["Wall: 4 structural damage, DP 10 to 6 (this blast was already applied)"]);
  assert.equal(flagsOf(block).terrain.dp,6);
  // Another grenade still counts.
  assert.deepEqual(await blastFixedObstacles({...grenade,id:"g2"},scene,4,{scale:100}),["Wall: 4 structural damage, DP 6 to 2"]);
  assert.deepEqual(flagsOf(block).grenadeBlasts,[{id:"g1",total:4,dice:[4],result:"4 structural damage, DP 10 to 6",position:{x:1.25,y:1.25},targets:[{id:block.id,name:"Wall",distance:0,shapes:[rect(100,100,50,50)]}]},{id:"g2",total:4,dice:[4],result:"4 structural damage, DP 6 to 2",position:{x:1.25,y:1.25},targets:[{id:block.id,name:"Wall",distance:0,shapes:[rect(100,100,50,50)]}]}]);
  assert.deepEqual(recordedBlastRoll(scene,grenade),{total:4,dice:[4]});assert.equal(recordedBlastRoll(scene,{...grenade,id:"g3"}),null);
  // Needles never look for a recorded roll.
  assert.equal(recordedBlastRoll(scene,{...grenade,type:"needles"}),null);
});

test("a failed obstacle write is reported generically, with the reason for the GM",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  block.update=async()=>{throw new Error("socket lost");};
  const gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  let reports;try{reports=await blastFixedObstacles({id:"g1",type:"thermal",position:{x:1.25,y:1.25}},scene,6,{scale:100});}finally{console.warn=warn;}
  assert.deepEqual(reports,["Wall: 6 structural damage, DP 10 to 4, but this could not be confirmed saved (the GM has the reason); the GM checks its DP"]);
  assert.ok(gm.some(text=>text.startsWith("Wall: the grenade blast's damage could not be confirmed saved: socket lost")),gm.join("\n"));
  assert.equal(flagsOf(block).terrain.dp,10);
});

test("a non-GM client changes no obstacle",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  const warn=console.warn;console.warn=()=>{};gmNotices();
  let reports;try{reports=await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100,user:{isGM:false}});}finally{console.warn=warn;}
  assert.match(reports[0],/could not be confirmed saved \(the GM has the reason\)/);assert.equal(flagsOf(block).terrain.dp,10);
});

test("an obstacle edited while an earlier obstacle's blast damage saves keeps the edit",async()=>{
  canvas.scene=scene;const first=obstacle("First",10,rect(100,100,20,20)),second=obstacle("Second",10,rect(130,100,20,20));
  const update=first.update;
  // The GM removes the second obstacle's tag while the first write is in flight.
  first.update=async data=>{delete second.source.flags["ballistic-asphalt"].terrain;return update(data);};
  const reports=await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.1}},scene,4,{scale:100});
  assert.deepEqual(reports,["First: 4 structural damage, DP 10 to 6","Second: no longer a fixed obstacle with DP, so the blast leaves it alone"]);
  assert.equal(flagsOf(second).terrain,undefined);assert.equal(flagsOf(second).grenadeBlasts,undefined);
});

test("blast records keep only the encounter's unresolved grenades, so a retry never outgrows them",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",100,rect(100,100,50,50));
  const ids=Array.from({length:25},(_,index)=>`g${index}`),live=new Set(ids);
  for(const id of ids)await blastFixedObstacles({id,type:"fragmentation",position:{x:1.25,y:1.25}},scene,1,{scale:100,live});
  assert.equal(flagsOf(block).terrain.dp,75);assert.equal(flagsOf(block).grenadeBlasts.length,25);
  // The same phase resolved again: every blast is recognised, however many there were.
  for(const id of ids)assert.deepEqual(await blastFixedObstacles({id,type:"fragmentation",position:{x:1.25,y:1.25}},scene,1,{scale:100,live}),[`Wall: 1 structural damage, DP ${100-ids.indexOf(id)} to ${99-ids.indexOf(id)} (this blast was already applied)`]);
  assert.equal(flagsOf(block).terrain.dp,75);
  // Once those grenades are resolved and saved, the next blast drops their ids.
  await blastFixedObstacles({id:"next",type:"fragmentation",position:{x:1.25,y:1.25}},scene,1,{scale:100,live:new Set(["next"])});
  assert.deepEqual(flagsOf(block).grenadeBlasts.map(entry=>entry.id),["next"]);
});

test("the gameplay blast records only grenades still unresolved in the encounter",async()=>{
  const {block}=await thrown("blastGrenade",10,undefined,[{id:"long-resolved",total:2,dice:[2]}]);
  assert.equal(flagsOf(block).terrain.dp,7);
  assert.equal(flagsOf(block).grenadeBlasts.length,1);assert.notEqual(flagsOf(block).grenadeBlasts[0].id,"long-resolved");
});

test("a detonation resolved again after a failed save reuses the recorded roll for every target",async()=>{
  await thrown("blastGrenade",10);
  // The saved encounter as it stood before the failed save: the grenade still unresolved.
  const {completedAt,...grenade}=structuredClone(saved.grenadeHistory.at(-1));
  scene.tokens.length=0;let rolled=0;
  const reports=await resolveGrenades({...structuredClone(saved),grenades:[grenade],pending:[]},{roll:async()=>{rolled++;return {total:6,dice:[6]};},tokenPose:()=>{throw new Error("no counters");}});
  assert.equal(rolled,0);assert.match(reports.join(" "),/1d6 \[3\] = 3; Concrete block: 3 structural damage, DP 10 to 7 \(this blast was already applied\)/);
});

test("needle grenades never read obstacle terrain",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));block.source.shapes=[{type:"bogus"}];
  const gm=gmNotices();
  assert.deepEqual(await blastFixedObstacles({id:"g1",type:"needles",position:{x:1.25,y:1.25}},scene,6,{scale:100}),[]);
  assert.deepEqual(gm,[]);
});

test("a malformed recorded blast roll is never reused",()=>{
  canvas.scene=scene;
  // A complete record, with only its roll varied.
  const base={id:"g1",result:"5 structural damage, DP 10 to 5",position:{x:1.25,y:1.25},targets:[]};
  for(const roll of [{total:99,dice:[]},{total:5,dice:[4]},{total:7,dice:[7]},{total:"3",dice:["3"]},{total:3,dice:[3,3]}]) {
    const record={...base,...roll};
    resetGameplay();const block=obstacle("Wall",10,rect(100,100,50,50));flagsOf(block).grenadeBlasts=[record];
    assert.equal(recordedBlastRoll(scene,{id:"g1",type:"fragmentation"}),null,JSON.stringify(record));
  }
  resetGameplay();const block=obstacle("Wall",10,rect(100,100,50,50));flagsOf(block).grenadeBlasts=[{id:"g1",total:5,dice:[5],result:"5 structural damage, DP 10 to 5",position:{x:1.25,y:1.25},targets:[]}];
  assert.deepEqual(recordedBlastRoll(scene,{id:"g1",type:"fragmentation"}),{total:5,dice:[5]});
});

test("a GM edit and a blast on the same obstacle are queued, and the blast damages the edited DP",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  const update=block.update;let release;const held=new Promise(resolve=>release=resolve);
  // The GM's form write is slow to reach the server.
  block.update=async(...args)=>{if(!flagsOf(block).grenadeBlasts)await held;return update(...args);};
  const edit=configureTerrainRegion(block,{kind:"fixedObstacle",dp:20,heightFeet:6},gm,{snapshot:terrainTagRecord(block)});
  const blast=blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100});
  release();await edit;
  assert.deepEqual(await blast,["Wall: 3 structural damage, DP 20 to 17"]);
  assert.equal(flagsOf(block).terrain.dp,17);
  assert.equal(flagsOf(block).terrain.heightFeet,6);
});

test("a GM edit decided before a queued blast saved is refused rather than overwriting it",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  const formView=terrainTagRecord(block);
  const blast=blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100});
  const edit=configureTerrainRegion(block,{kind:"fixedObstacle",dp:20,heightFeet:6},gm,{snapshot:formView});
  assert.deepEqual(await blast,["Wall: 3 structural damage, DP 10 to 7"]);
  await assert.rejects(edit,{message:TERRAIN_CHANGED});
  assert.equal(flagsOf(block).terrain.dp,7);
});

for(const kind of ["heavy","low"])test(`a retry keeps pre-breach ${kind} wall cover after the Region saves but the encounter fails`,async()=>{
  const p=driver("Grenadier"),target=driver("Sheltered");
  for(const person of [p,target]){person.system.pedestrian={pace:"stationary"};game.actors.push(person);}
  p.system.bodyArmor={value:100,max:100};target.system.pedestrian.prone=kind==="low";
  token(p,100,300,0);token(target,112.5,440,0);canvas.scene=scene;
  const wall=obstacle("Shield",3,rect(0,400,400,20));flagsOf(wall).terrain.wall=kind;
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});await command("start");
  const item=p.items.find(entry=>entry.system.kind==="personalGrenade");
  const set=game.settings.set;let failed=false;
  game.settings.set=async(scope,key,value)=>{if(!failed&&value?.grenadeHistory?.length){failed=true;throw new Error("save lost");}return set(scope,key,value);};
  const warn=console.warn;console.warn=()=>{};
  try{await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});}catch{}finally{console.warn=warn;game.settings.set=set;}
  assert.ok(failed);
  assert.equal(flagsOf(wall).terrain.breaches.length,1);
  const report=await command("next");
  assert.match(report,/Grenadier: 3 personal damage queued/);
  assert.doesNotMatch(report,/Sheltered: 3 personal damage queued/);
  assert.equal(flagsOf(wall).terrain.breaches.length,1);
});

test("a blast retried through the real command path after a failed save applies once and shares its roll",async()=>{
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p);token(p,100,300,0);canvas.scene=scene;
  const surviving=obstacle("Concrete block",10,rect(100,350,30,75)),destroyed=obstacle("Crate",2,rect(140,350,30,75));
  flagsOf(surviving).grenadeBlasts=[{id:"long-resolved",total:2,dice:[2],result:"2 structural damage, DP 12 to 10"}];
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});await command("start");
  const item=p.items.find(entry=>entry.system.kind==="personalGrenade");
  // The encounter save after the blast fails, leaving the grenade unresolved in the saved encounter.
  const set=game.settings.set;let failed=false;
  game.settings.set=async(scope,key,value)=>{if(!failed&&key!=="carriedObstacles"&&key!=="phaseDebris"&&value?.grenadeHistory?.length){failed=true;throw new Error("save lost");}return set(scope,key,value);};
  const warn=console.warn;console.warn=()=>{};
  try{await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});}catch{}finally{console.warn=warn;}
  assert.ok(failed);assert.equal(saved.grenades.length,1);
  assert.equal(flagsOf(surviving).terrain.dp,7);assert.equal(flagsOf(destroyed).terrain,undefined);
  // A fresh roll would now come up 6.
  const Roll=globalThis.Roll;globalThis.Roll=class extends Roll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=6;this.dice=[{results:[{result:6,active:true}]}];}return this;}};
  const report=await command("next");globalThis.Roll=Roll;
  assert.match(report,/fragmentation grenade: 1d6 \[3\] = 3/);
  assert.match(report,/Grenadier: 3 personal damage queued/);
  assert.match(report,/Concrete block: 3 structural damage, DP 10 to 7 \(this blast was already applied\)/);
  assert.match(report,/Crate: destroyed by 3 structural damage; its fixed-obstacle tag is removed \(this blast was already applied\)/);
  assert.equal(flagsOf(surviving).terrain.dp,7);assert.equal(saved.grenades.length,0);
  // The long-resolved grenade's record was dropped; this blast's remains.
  assert.deepEqual(flagsOf(surviving).grenadeBlasts.map(entry=>entry.id),[saved.grenadeHistory.at(-1).id]);
});

test("a thrown grenade resolved again after a failed save bursts where its recorded blast did, without a new landing roll",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(280,80,40,40));
  const first={id:"g1",type:"fragmentation",position:{x:3,y:1},coverOrigin:{x:2.999,y:1}};
  assert.deepEqual(await blastFixedObstacles(first,scene,3,{scale:100}),["Wall: 3 structural damage, DP 10 to 7"]);
  assert.deepEqual(recordedBlastPosition(scene,first),{position:{x:3,y:1},coverOrigin:{x:2.999,y:1}});
  // The saved encounter still holds the grenade in flight, aimed elsewhere.
  const grenade={id:"g1",actor:"Actor.none",scene:scene.id,type:"fragmentation",fuse:"impact",origin:{x:1,y:1},target:{x:1,y:3},placed:false,modifiers:{},landsAt:0,detonatesAt:0,activatedAt:0,status:"flying"};
  const reports=await resolveGrenades({active:true,id:"e",turn:1,phase:1,pending:[],participants:[],grenades:[grenade]},{roll:async formula=>{if(formula==="1d6")return {total:3,dice:[3]};throw new Error(`no new ${formula} roll`);},tokenPose:()=>{throw new Error("no counters");}});
  assert.match(reports[0],/landing restored from its recorded blast; landed \(3\.000, 1\.000\)/);
  assert.match(reports[1],/Wall: 3 structural damage, DP 10 to 7 \(this blast was already applied\)/);
  assert.equal(flagsOf(block).terrain.dp,7);
});

test("a fixed obstacle whose shape cannot be checked is reported for the GM, not skipped",async()=>{
  canvas.scene=scene;const block=obstacle("Leaning pillar",10,{...rect(100,100,50,50),rotation:30});
  const gm=gmNotices();
  const reports=await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100});
  assert.deepEqual(reports,["some fixed obstacles could not be checked against the blast (the GM has the details)"]);
  assert.ok(gm.some(text=>text.startsWith("Leaning pillar: a fragmentation grenade blast could not check this fixed obstacle, so decide")),gm.join("\n"));
  assert.equal(flagsOf(block).terrain.dp,10);
});

test("an unconvertible obstacle far away, perhaps unseen by players, is never named in the public report",async()=>{
  canvas.scene=scene;obstacle("Hidden bunker",10,{...rect(2000,2000,50,50),rotation:45});obstacle("Wall",10,rect(100,100,50,50));
  const gm=gmNotices();
  const reports=await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100});
  assert.deepEqual(reports,["some fixed obstacles could not be checked against the blast (the GM has the details)","Wall: 3 structural damage, DP 10 to 7"]);
  assert.ok(reports.every(line=>!line.includes("Hidden bunker")));assert.ok(gm.some(text=>text.startsWith("Hidden bunker:")));
});

test("an incomplete blast record found on retry is reported to the GM",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));flagsOf(block).grenadeBlasts=[{id:"g1"}];
  const gm=gmNotices();
  assert.deepEqual(await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}},scene,3,{scale:100}),["Wall: this blast was already applied"]);
  assert.ok(gm.some(text=>text.startsWith("Wall: the recorded fragmentation grenade blast on this obstacle is incomplete")),gm.join("\n"));
  assert.equal(flagsOf(block).terrain.dp,10);
});

test("reach includes exactly half an inch, and cover is judged from the cover origin",()=>{
  const at=(x)=>[obstacleRegion("edge",10,x,0,0.25)];
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",{x:0,y:0.1},at(0.5)).map(target=>target.id),["edge"]);
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",{x:0,y:0.1},at(0.5001)),[]);
  // An impact on a wall: the burst point sits on the wall, the cover origin on the thrower's side.
  const wall={id:"w",a:{x:0,y:-1},b:{x:0,y:1}},beyond=[obstacleRegion("beyond",10,0.2,0,0.25)];
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",{x:0,y:0.1},beyond,{segments:[wall],origin:{x:-1e-6,y:0.1}}),[]);
  assert.deepEqual(fixedObstacleBlastReach("fragmentation",{x:0,y:0.1},beyond,{segments:[wall],origin:{x:1e-6,y:0.1}}).map(target=>target.id),["beyond"]);
});

test("a vehicle counter between the blast and an obstacle shields it",async()=>{
  const p=driver("Grenadier"),car=vehicle("Parked car",p);p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p,car);token(p,100,300,0);token(car,100,400,0);canvas.scene=scene;
  // Just past the car's near edge, inside reach but behind its counter.
  const block=obstacle("Bollard",10,rect(120,410,10,10));
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});await command("start");
  const item=p.items.find(entry=>entry.system.kind==="personalGrenade");
  const report=await command("throwGrenade",p,{itemId:item.id,x:1.25,y:3.75});
  assert.match(report,/Parked car/);assert.doesNotMatch(report,/Bollard/);
  assert.deepEqual(flagsOf(block).terrain,{kind:"fixedObstacle",dp:10});
});

const shieldWall={id:"w",a:{x:1.5,y:0},b:{x:1.5,y:3}};
test("a retry damages only the obstacles the first attempt reached, even after a shield moves",async()=>{
  canvas.scene=scene;const open=obstacle("Open",10,rect(100,100,20,20)),shielded=obstacle("Shielded",10,rect(160,100,20,20));
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:1.1}};
  assert.deepEqual(await blastFixedObstacles(grenade,scene,3,{scale:100,segments:[shieldWall]}),["Open: 3 structural damage, DP 10 to 7"]);
  // The shield (a vehicle counter) has moved away before the retry.
  assert.deepEqual(await blastFixedObstacles(grenade,scene,3,{scale:100,segments:[]}),["Open: 3 structural damage, DP 10 to 7 (this blast was already applied)"]);
  assert.equal(flagsOf(shielded).terrain.dp,10);assert.equal(flagsOf(open).terrain.dp,7);
});

test("a retry still damages a first-attempt target whose write failed, even if it is now shielded",async()=>{
  canvas.scene=scene;const first=obstacle("First",10,rect(100,100,20,20)),second=obstacle("Second",10,rect(130,100,20,20));
  const update=second.update;second.update=async()=>{throw new Error("socket lost");};
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:1.1}},warn=console.warn;console.warn=()=>{};gmNotices();
  try{await blastFixedObstacles(grenade,scene,3,{scale:100});}finally{console.warn=warn;}
  assert.equal(flagsOf(second).terrain.dp,10);second.update=update;
  const reports=await blastFixedObstacles(grenade,scene,3,{scale:100,segments:[{id:"w",a:{x:1.27,y:0},b:{x:1.27,y:3}}]});
  assert.deepEqual(reports,["First: 3 structural damage, DP 10 to 7 (this blast was already applied)","Second: 3 structural damage, DP 10 to 7"]);
  assert.equal(flagsOf(first).terrain.dp,7);
});

test("a record without a usable burst position is incomplete: the GM is warned and nothing is restored from it",async()=>{
  canvas.scene=scene;const block=obstacle("Wall",10,rect(100,100,50,50));
  flagsOf(block).grenadeBlasts=[{id:"g1",total:3,dice:[3],result:"3 structural damage, DP 13 to 10",targets:[]}];
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:1.25}};
  assert.equal(recordedBlastPosition(scene,grenade),null);assert.equal(recordedBlastRoll(scene,grenade),null);
  const gm=gmNotices();await blastFixedObstacles(grenade,scene,3,{scale:100});
  assert.ok(gm.some(text=>text.startsWith("Wall: the recorded fragmentation grenade blast on this obstacle is incomplete")),gm.join("\n"));
});

test("an obstacle whose shape changes before its blast write keeps the reason GM-only",async()=>{
  canvas.scene=scene;const first=obstacle("First",10,rect(100,100,20,20)),second=obstacle("Second",10,rect(130,100,20,20));
  const update=first.update;first.update=async data=>{second.source.shapes=[rect(130,100,30,30)];return update(data);};
  const gm=gmNotices();
  const reports=await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:1.25,y:1.1}},scene,3,{scale:100});
  assert.deepEqual(reports,["First: 3 structural damage, DP 10 to 7","Second: not damaged (the GM has the reason); the GM applies the blast's structural damage to it"]);
  assert.ok(gm.some(text=>text.startsWith("Second: not damaged by the fragmentation grenade blast: its shape changed")),gm.join("\n"));
  assert.equal(flagsOf(second).terrain.dp,10);
});

test("an obstacle measured a hair over half an inch is both reached and damaged",async()=>{
  // Floating-point measurement puts this rectangle at 0.5000000000000001 inches.
  canvas.scene=scene;const block=obstacle("Kerb",10,rect(110,100,20,20));
  assert.deepEqual(await blastFixedObstacles({id:"g1",type:"fragmentation",position:{x:0.6,y:1.1}},scene,4,{scale:100}),["Kerb: 4 structural damage, DP 10 to 6"]);
  assert.equal(flagsOf(block).terrain.dp,6);
});

test("a target whose shape changed before its write stays the GM's on a retry",async()=>{
  canvas.scene=scene;const first=obstacle("First",10,rect(100,100,20,20)),second=obstacle("Second",10,rect(130,100,20,20));
  const update=first.update;first.update=async data=>{second.source.shapes=[rect(400,100,20,20)];return update(data);};
  const grenade={id:"g1",type:"fragmentation",position:{x:1.25,y:1.1}};gmNotices();
  await blastFixedObstacles(grenade,scene,3,{scale:100});first.update=update;
  // The encounter save failed; the phase is resolved again with the moved obstacle.
  const gm=gmNotices(),reports=await blastFixedObstacles(grenade,scene,3,{scale:100});
  assert.deepEqual(reports,["First: 3 structural damage, DP 10 to 7 (this blast was already applied)","Second: not damaged (the GM has the reason); the GM applies the blast's structural damage to it"]);
  assert.ok(gm.some(text=>text.startsWith("Second: not damaged by the fragmentation grenade blast: its shape changed")),gm.join("\n"));
  assert.equal(flagsOf(second).terrain.dp,10);
});
