// SPDX-License-Identifier: GPL-3.0-only
// Radar-proof armor (Compendium, second edition, 1990, p. 50) and the one-hit radar coat (p. 87), issue #27. Numbers
// were read from the page images. The fixture's dice show 3 unless a test sets them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,saved} from "./support/gameplay-fixture.mjs";
import {designFor,encounter} from "../module/services/gameplay.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {ARMOR,offeredArmorTypes} from "../module/rules/armor-types.mjs";
import {construction} from "../module/rules/construction.mjs";
import {coatErrors,coatHides,contactKey,exposedToRadar,keepContacts,openLocations,radarContact,radarProofed,radarSearchHides,recordContact,surfacesSeen} from "../module/rules/radar-hiding.mjs";
import {interceptCoat} from "../module/services/radar-coat.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const side=(value,extra={})=>({value,max:value,metal:0,metalMax:0,...extra});
const armor=(value=5)=>Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,side(value)]));
// The same for the construction rules, which take the points alone.
const points=(value=5)=>Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,value]));
const coat=(mount,extra={})=>({id:`coat-${mount}`,type:"component",system:{...structuredClone(PRESETS.radarCoatFront.system),location:"equipment",mount,...extra}});
const SIX=["front","rear","left","right","top","underbody"];
// Every one-die roll shows `value` while `work` runs.
async function die(value,work) {
  const Base=globalThis.Roll;
  globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=value;return this;}};
  try{return await work();}finally{globalThis.Roll=Base;}
}
async function pair({target={},preset="radar",inches=10}={}) {
  allow();
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("Guard",p),b=vehicle("Shade",q);game.actors.push(p,q,a,b);
  Object.assign(b.system.design,target);
  const source=token(a,400,3000,0),mark=token(b,400,3000-inches*100,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);weapon.system.mount="front";
  const scan=()=>command("scanRadar",a,{tokenUuid:source.uuid});
  const fit=async keys=>{for(const key of keys)await command("preset",b,{preset:key});};
  const build=async()=>{await command("build",a);await command("build",b);};
  const fire=()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:mark.uuid,person:p.id,side:"rear"});
  return {p,q,a,b,source,mark,weapon,scan,fit,build,fire};
}
const coats=["Front","Rear","Left","Right","Top","Underbody"].map(face=>"radarCoat"+face);

test("radar-proof armor costs twice its plain or fireproof match and weighs the same, only where its book is allowed",async()=>{
  assert.deepEqual([ARMOR.radarproof,ARMOR.fireproofRadarproof],[[2,1],[4,1]]);
  const price=armorType=>{const {cost,weight}=construction({body:"luxury",armorType,armor:points(10)});return {cost,weight};};
  const bare=construction({body:"luxury"}).cost,plain=price("plastic"),proof=price("radarproof"),both=price("fireproofRadarproof"),fire=price("fireproof");
  assert.deepEqual([proof.cost-bare,both.cost-bare],[2*(plain.cost-bare),2*(fire.cost-bare)]);
  assert.deepEqual([proof.weight,both.weight],[plain.weight,plain.weight]);
  assert.equal(offeredArmorTypes("plastic",false).includes("radarproof"),false);
  assert.equal(offeredArmorTypes("radarproof",false).includes("radarproof"),true);
  assert.equal(offeredArmorTypes("plastic",true).includes("fireproofRadarproof"),true);
  const p=driver("Pilot"),car=vehicle("Shade",p);game.actors.push(p,car);car.system.design.armorType="radarproof";
  await assert.rejects(command("build",car),/not allowed|publication|Compendium/i);
  allow();
  await command("build",car);
  assert.equal(car.system.design.armorType,"radarproof");
});

test("a vehicle is radar-proof only while all its outside armor is, and each bare location helps the search",()=>{
  const system={design:{body:"luxury",armorType:"radarproof"},armor:armor()};
  assert.equal(radarProofed(system),true);
  assert.equal(radarProofed({...system,design:{...system.design,armorType:"fireproof"}}),false);
  assert.equal(radarProofed({...system,armor:{...armor(),left:side(5,{metal:2,metalMax:2})}}),false,"metal on one side");
  assert.equal(radarProofed({...system,armor:armor(0)}),false,"no armor at all");
  const skirts=metal=>radarProofed({design:{body:"hoverLarge",armorType:"radarproof",skirtGuards:[{plastic:0,metal}]},armor:armor()});
  assert.deepEqual([skirts(0),skirts(2)],[true,false],"a hovercraft's metal skirt guards");
  const guard=armorType=>({type:"component",system:{kind:"wheelguard",location:"equipment",armorType,guardArmor:{value:5,max:5},durability:{value:1,max:1}}});
  assert.equal(radarProofed(system,[guard("radarproof")]),true);
  assert.equal(radarProofed(system,[guard("plastic")]),false);
  assert.equal(openLocations(system),0);
  assert.equal(openLocations({...system,armor:{...armor(),left:{value:0,max:5},top:{value:0,max:0}}}),2);
  assert.deepEqual([[5,0],[6,0],[4,1],[5,1],[3,3]].map(([roll,open])=>radarSearchHides(roll,open)),[true,false,true,false,false]);
});

test("a search is made once in ten turns, and a vehicle once found stays found until the contact breaks",()=>{
  assert.equal(radarContact(undefined,"a","b",1),"search");
  const missed=recordContact({},"a","b",3,false),found=recordContact({},"a","b",3,true);
  assert.deepEqual([4,12,13].map(turn=>radarContact(missed,"a","b",turn)),["hidden","hidden","search"]);
  assert.equal(radarContact(found,"a","b",40),"found");
  assert.equal(radarContact(found,"b","a",4),"search","each searcher has its own");
  assert.equal(keepContacts(found,()=>true)[contactKey("a","b")].lost,undefined);
  const lost=keepContacts(found,()=>false);
  assert.deepEqual([radarContact(lost,"a","b",12),radarContact(lost,"a","b",13)],["hidden","search"]);
});

test("a coat hides a vehicle from radar that sees only coated sides",()=>{
  const system={design:{body:"luxury"},armor:armor()},from=(ahead,across,extra={})=>({ahead,across,length:1,width:.5,...extra});
  assert.deepEqual([surfacesSeen(from(10,0)),surfacesSeen(from(-10,5)),surfacesSeen(from(10,0,{above:true})),surfacesSeen(from(0,0))],[["front"],["rear","right"],["front","top"],["top"]]);
  const front=[coat("front")];
  assert.equal(coatHides(system,front,from(10,0)),true);
  assert.equal(coatHides(system,front,from(10,5)),false,"the bare side shows");
  assert.equal(coatHides(system,front,from(10,0,{above:true})),false,"the bare roof shows from above");
  assert.equal(coatHides(system,[...front,{type:"component",system:{kind:"turret",location:"equipment",durability:{value:1,max:1}}}],from(10,0)),false,"a turret shows the roof");
  assert.equal(coatHides(system,[coat("front",{durability:{value:0,max:1}})],from(10,0)),false,"one shot away");
  assert.equal(coatHides(system,[],from(10,0)),false);
  const truck=design=>({design:{body:"cabLongHood",...design},armor:armor()});
  assert.equal(coatHides(truck({}),front,from(-10,0)),false,"a cab with no bed shows its bare back");
  assert.equal(coatHides(truck({}),front,from(10,0)),true);
  assert.equal(coatHides(truck({bed:"box"}),[coat("rear")],from(-10,0)),true,"behind a bed only the bed shows");
  const rack={type:"component",system:{kind:"cargoRack",location:"equipment",durability:{value:1,max:1}}};
  assert.equal(exposedToRadar(system,[rack]),true);
  assert.equal(coatHides(system,[...front,rack],from(10,0)),false,"a rack stands outside the armor");
});

test("a coat costs ten points of plastic armor and weighs one, whatever the vehicle wears",()=>{
  for(const armorType of ["plastic","reflectiveFireproof"]) {
    const bare=construction({body:"luxury",armorType,armor:points()}),coated=construction({body:"luxury",armorType,armor:points(),items:[coat("front")]});
    const point=construction({body:"luxury",armorType:"plastic",armor:{...points(0),front:1}}),none=construction({body:"luxury",armorType:"plastic"});
    assert.deepEqual([coated.cost-bare.cost,coated.weight-bare.weight,coated.spaces-bare.spaces],[10*(point.cost-none.cost),point.weight-none.weight,0]);
  }
  const gone=construction({body:"luxury",items:[coat("front",{durability:{value:0,max:1}})]});
  assert.equal(gone.weight,construction({body:"luxury"}).weight,"one shot away weighs nothing");
  assert.deepEqual(coatErrors({body:"luxury"},SIX.map(face=>coat(face))),[]);
  assert.match(coatErrors({body:"luxury"},[coat("front"),coat("front")])[0],/one radar coat to each/);
  assert.match(coatErrors({body:"cycleHeavy"},[coat("front")])[0],/wind shell/);
  assert.deepEqual(coatErrors({body:"cycleHeavy",windShell:true},[coat("front")]),[]);
  assert.match(coatErrors({body:"heliOneMan"},[coat("front")]).join(),/helicopter/i);
  assert.match(construction({body:"heliOneMan",items:[coat("front")]}).errors.join(),/helicopter cannot have a radar coat/i);
  assert.doesNotMatch(construction({body:"heliOneMan",items:[coat("front",{location:"cargo"})]}).errors.join(),/coat/,"one carried as cargo is not fitted");
  // A truck has its own armor rates, and with no bed no bed locations.
  const body="cabLongHood",heavy=extra=>construction({body,bed:"box",items:[coat("topBack",extra)]}).weight,empty=construction({body,bed:"box"}).weight;
  assert.ok(heavy({})>empty);
  assert.equal(heavy({durability:{value:0,max:1}}),empty);
  assert.match(coatErrors({body},[coat("topBack")])[0],/armor locations/);
  assert.deepEqual(coatErrors({body,bed:"box"},[coat("topBack")]),[]);
});

test("in play a radar sweep searches once for a radar-proof car, keeps hold of it, and loses it behind its own jammer",async()=>{
  const f=await pair({target:{armorType:"radarproof"}});
  await command("preset",f.a,{preset:"radarJammer"});
  await f.build();await command("start");
  assert.match(String(await f.scan()),/No blips/);
  const key=contactKey(f.a.uuid,f.b.uuid);
  assert.deepEqual(encounter().radarContacts[key],{turn:1,found:false});
  await phases(1);
  await die(6,async()=>assert.match(String(await f.scan()),/No blips/,"no second search so soon"));
  await phases(50);
  await die(6,async()=>assert.match(String(await f.scan()),/10 inches/));
  await phases(1);
  assert.match(String(await f.scan()),/10 inches/,"no die once found");
  await command("switchJammer",f.a,{person:f.p.id,on:true});
  await phases(1);
  assert.equal(encounter().radarContacts[key].lost,true);
});

test("in play a contact is lost when the searcher's only radar is destroyed",async()=>{
  const f=await pair({target:{armorType:"radarproof"}});
  await f.build();await command("start");
  await die(6,f.scan);await phases(1);
  const key=contactKey(f.a.uuid,f.b.uuid);
  assert.equal(encounter().radarContacts[key].lost,undefined);
  // Without a power plant the set is dead too.
  const plant=f.a.items.contents.find(item=>item.system.kind==="plant");
  assert.ok(plant);plant.system.durability.value=0;await phases(1);
  assert.equal(encounter().radarContacts[key].lost,true);
});

test("in play a shot at a tire leaves the coat on that side alone",async()=>{
  const f=await pair();
  await f.fit(coats);await f.build();await command("start");
  const whole=()=>f.b.items.contents.filter(item=>item.system.kind==="radarCoat"&&item.system.durability.value>0).length;
  const worn=()=>[0,1,2,3].map(index=>f.b.system.tires[index]?.value??f.b.system.tires[index]),before=JSON.stringify(worn());
  await command("damage",f.b,{side:"left",weapon:true,amount:2,tire:0});
  assert.notEqual(JSON.stringify(worn()),before,"the tire was hit");
  assert.equal(whole(),6);
});

test("in play a missile's radar that fails its search leaves the missile on the launcher and uses the action",async()=>{
  const f=await pair({target:{armorType:"radarproof"},preset:"radarMissile",inches:25});
  await f.build();await command("start");
  const report=String(await f.fire());
  assert.match(report,/radar search 1d6 3: its radar-proof armor hides it/);
  assert.equal(f.weapon.system.ammunition.value,1);
  assert.equal((encounter().missiles??[]).length,0);
  await assert.rejects(f.fire(),/already|acted|fired|action/i);
  await phases(5);
  await assert.rejects(f.fire(),/radar/i);
  assert.equal(f.weapon.system.ammunition.value,1);
});

test("in play a missile's radar that finds a radar-proof car launches, and remembers it",async()=>{
  const f=await pair({target:{armorType:"radarproof"},preset:"radarMissile",inches:25});
  await f.build();await command("start");
  const report=String(await die(6,f.fire));
  assert.match(report,/its radar-proof armor is found/);
  assert.equal(encounter().missiles.length,1);
  assert.equal(encounter().radarContacts[contactKey(f.a.uuid,f.b.uuid)].found,true);
});

test("in play coats on every side stop a sweep and a missile's lock until the side facing the radar is hit",async()=>{
  const f=await pair({preset:"radarMissile",inches:25});
  await command("preset",f.a,{preset:"radar"});
  await f.fit(coats);await f.build();await command("start");
  assert.match(String(await f.scan()),/No blips/);
  await assert.rejects(f.fire(),/radar coat covers every side/);
  assert.equal(f.weapon.system.ammunition.value,1);
  const before=f.b.system.armor.rear.value;
  const report=String(await command("damage",f.b,{side:"rear",weapon:true,amount:3}));
  assert.match(report,/radar coat takes 1 and is gone/);
  assert.equal(f.b.system.armor.rear.value,before-2,"the coat stopped one point");
  await command("damage",f.b,{side:"rear",weapon:true,amount:3});
  assert.equal(f.b.system.armor.rear.value,before-5,"and only once");
  assert.equal(f.b.items.contents.filter(item=>item.system.kind==="radarCoat"&&item.system.durability.value>0).length,5);
  await phases(1);
  assert.match(String(await f.scan()),/25 inches/);
  assert.match(String(await f.fire()),/the missile is away/);
});

test("in play a one-point hit takes only the coat, and a vehicle fire takes every one",async()=>{
  const f=await pair();
  await f.fit(coats);await f.build();await command("start");
  const before=f.b.system.armor.left.value;
  await command("damage",f.b,{side:"left",weapon:true,amount:1});
  assert.equal(f.b.system.armor.left.value,before);
  f.b.system.burning=true;
  const [left,front]=["left","front"].map(face=>f.b.system.armor[face].value);
  await phases(5);
  assert.deepEqual(["left","front"].map(face=>f.b.system.armor[face].value),[left-1,front],"the fire's point went no further than the coat");
  assert.equal(f.b.items.contents.filter(item=>item.system.kind==="radarCoat"&&item.system.durability.value>0).length,0);
});

test("a cycle's coat is over its wind shell",async()=>{
  allow();
  const p=driver("Rider"),cycle=vehicle("Cycle",p);game.actors.push(p,cycle);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",wheels:2,armorType:"plastic",windShell:true,windShellArmor:4};
  for(const face of Object.values(cycle.system.armor))face.value=face.max=0;
  token(cycle,600,600,0);canvas.scene=scene;
  await command("preset",cycle,{preset:"radarCoatLeft"});const fitted=cycle.items.at(-1);
  await command("build",cycle);await command("start");
  assert.equal(await interceptCoat(cycle,{side:"right",amount:2,weapon:true},encounter(),null),null);
  assert.equal(await interceptCoat(cycle,{side:"left",amount:2,weapon:true,tire:0},encounter(),null),null,"a tire is not under it");
  const report=String(await command("damage",cycle,{side:"left",weapon:true,amount:1,tire:null}));
  assert.match(report,/left radar coat took 1 and is gone/);
  assert.equal(fitted.system.durability.value,0);
  assert.equal(cycle.system.design.windShellState?.damage??0,0,"the shell was not reached");
  assert.equal(await interceptCoat(cycle,{side:"left",amount:2,weapon:true},encounter(),null),null);
});

test("a coat cannot be repaired",async()=>{
  const f=await pair();
  await f.fit(["radarCoatFront"]);await f.build();
  const fitted=f.b.items.contents.find(item=>item.system.kind==="radarCoat");
  f.q.system.mechanic=3;f.b.system.service={fundsBase:100000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  fitted.system.durability.value=0;
  await assert.rejects(command("service",f.b,{operation:"repair",target:fitted.id,person:f.q.id,tools:"garage",tire:0}),/coat/i);
  assert.equal(fitted.system.durability.value,0);
});

test("in play automatic targeting by radar passes over a coated car and has one search for a radar-proof one",async()=>{
  for(const proof of [false,true]) {
    resetGameplay();
    const f=await pair({preset:"atadRadar",inches:20,target:proof?{armorType:"radarproof"}:{}});
    await gun(f.a);const weapon=f.a.items.at(-1);
    if(!proof)await f.fit(coats);
    await command("connectAtad",f.a,{itemId:weapon.id,connected:true,range:6});
    await f.build();await command("start");
    const rounds=weapon.system.ammunition.value;
    await phases(1);
    f.mark.y=2500;
    const report=String(await phases(1));
    assert.equal(weapon.system.ammunition.value,rounds,report);
    if(proof)assert.match(report,/radar search 1d6 3/);
    await phases(1);
    assert.equal(weapon.system.ammunition.value,rounds);
    if(!proof) {
      f.b.items.contents.find(item=>item.system.mount==="rear"&&item.system.kind==="radarCoat").system.durability.value=0;
      await phases(1);
      assert.equal(weapon.system.ammunition.value,rounds-1,"it enters the radar's sight once the coat is gone");
    }
  }
});

// The next write of the vehicle that takes a coat saves, then its answer is lost.
function loseAnswer(actor) {
  const update=actor.update;let armed=true;
  actor.update=async function(patch,...rest) {
    const result=await update.call(this,patch,...rest);
    if(armed&&patch.items?.some(item=>actor.items.get(item._id)?.system.kind==="radarCoat")){armed=false;throw new Error("answer lost");}
    return result;
  };
}
test("a queued hit whose answer is lost takes the coat's point once on the retry",async()=>{
  const f=await pair();
  await f.fit(["radarCoatRear"]);await f.build();await command("start");
  const before=f.b.system.armor.rear.value;
  saved.pending.push({actorUuid:f.b.uuid,weapon:true,side:"rear",amount:4,travelHeading:0});
  loseAnswer(f.b);
  await assert.rejects(command("next"),/answer lost/);
  await command("next");
  assert.equal(f.b.system.armor.rear.value,before-3);
  assert.equal(saved.pending.length,0);
});
test("a cycle's queued hit goes on to the shell once after a lost answer",async()=>{
  allow();
  const p=driver("Rider"),cycle=vehicle("Cycle",p);game.actors.push(p,cycle);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",wheels:2,armorType:"plastic",windShell:true,windShellArmor:4};
  for(const face of Object.values(cycle.system.armor))face.value=face.max=0;
  token(cycle,600,600,0);canvas.scene=scene;
  await command("preset",cycle,{preset:"radarCoatLeft"});
  await command("build",cycle);await command("start");
  saved.pending.push({actorUuid:cycle.uuid,weapon:true,side:"left",amount:3,travelHeading:0});
  loseAnswer(cycle);
  await assert.rejects(command("next"),/answer lost/);
  await command("next");
  assert.equal(cycle.system.design.windShellState.damage,2,"three less the coat's one");
  assert.equal(saved.pending.length,0);
});

// A coated cycle in play: its rider, its left coat and what its next hit reports.
async function coatedCycle() {
  allow();
  const p=driver("Rider"),cycle=vehicle("Cycle",p);game.actors.push(p,cycle);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",wheels:2,armorType:"plastic",windShell:true,windShellArmor:4};
  for(const face of Object.values(cycle.system.armor))face.value=face.max=0;
  const counter=token(cycle,600,600,0);canvas.scene=scene;
  await command("preset",cycle,{preset:"radarCoatLeft"});const fitted=cycle.items.at(-1);
  await command("build",cycle);await command("start");
  return {p,cycle,counter,fitted};
}
test("a fire weapon's hit that a cycle's coat stops still counts toward a fire",async()=>{
  const {cycle}=await coatedCycle();
  await command("damage",cycle,{side:"left",weapon:true,amount:1,fireModifier:2,burnDuration:3});
  assert.deepEqual(cycle.system.turnState.fireEffects.map(effect=>[effect.modifier,effect.expires]),[[2,encounter().turn+3]]);
  assert.equal(cycle.system.design.windShellState?.damage??0,0);
});
test("a cycle's coats cover nothing while its wind shell is open, and go with it",async()=>{
  const {cycle,fitted}=await coatedCycle(),view={ahead:0,across:-10,length:1,width:.5};
  const hides=()=>coatHides(cycle.system,cycle.items.contents,view,encounter());
  assert.equal(hides(),true);
  cycle.system.design.windShellState={open:true};
  assert.equal(hides(),false);
  assert.equal(await interceptCoat(cycle,{side:"left",amount:2,weapon:true},encounter(),null),null);
  cycle.system.design.windShellState={open:false};
  // Enough on the right to destroy the shell: two points and its four of lining.
  await command("damage",cycle,{side:"right",weapon:true,amount:6});
  assert.equal(cycle.system.design.windShellState.lost,true);
  assert.deepEqual([fitted.system.durability.value,hides()],[0,false]);
});
test("the point a coat takes does not wear an airfoil on that side",async()=>{
  const f=await pair();
  await command("preset",f.b,{preset:"spoiler"});const spoiler=f.b.items.at(-1);
  await f.fit(["radarCoatRear"]);await f.build();await command("start");
  const hit=amount=>command("damage",f.b,{side:"rear",weapon:true,amount});
  await hit(1);
  assert.equal(spoiler.system.impactDamage??0,0);
  await hit(1);
  assert.equal(spoiler.system.impactDamage,1,"the coat is gone");
});
test("a car that has lost its coats has the performance of its lighter design",async()=>{
  const f=await pair();
  Object.assign(f.b.system.design,{body:"midsize",plant:"car3"});
  for(const face of SIX)Object.assign(f.b.system.armor[face],{value:2,max:2});
  await f.fit(coats);await f.build();await command("start");
  const before=f.b.system.topSpeed;
  for(const side of SIX)await command("damage",f.b,{side,weapon:true,amount:1});
  assert.equal(f.b.system.topSpeed,designFor(f.b).topSpeed);
  assert.ok(f.b.system.topSpeed>before);
});

test("radar missiles linked at one radar-proof car share one search",async()=>{
  for(const [face,found] of [[6,true],[3,false]]) {
    resetGameplay();
    const f=await pair({target:{armorType:"radarproof"},preset:"radarMissile",inches:25});
    await command("preset",f.a,{preset:"radarMissile"});const second=f.a.items.at(-1);second.system.mount="front";
    await command("preset",f.a,{preset:"weaponLink"});const link=f.a.items.at(-1);
    await command("configureLink",f.a,{itemId:link.id,members:[f.weapon.id,second.id]});
    await f.build();await command("start");
    // The search shows `face` the first time and its opposite after that.
    const Base=globalThis.Roll;let dice=0;
    globalThis.Roll=class extends Base {async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=dice++?7-face:face;return this;}};
    let report;
    try{report=String(await command("attack",f.a,{itemId:link.id,tokenUuid:f.source.uuid,targetUuid:f.mark.uuid,person:f.p.id,side:"rear"}));}finally{globalThis.Roll=Base;}
    assert.equal(dice,1);
    assert.equal((encounter().missiles??[]).length,found?2:0,report);
    assert.equal(encounter().radarContacts[contactKey(f.a.uuid,f.b.uuid)].found,found);
    assert.doesNotMatch(report,/could not be recorded/);
  }
});

test("automatic targeting that finds a radar-proof car aims with the vehicle's radar as at any other",async()=>{
  const shots=[];
  for(const [armorType,radar] of [["plastic",true],["radarproof",true],["plastic",false]]) {
    resetGameplay();
    const f=await pair({preset:"atadRadar",inches:20,target:{armorType}});
    if(radar)await command("preset",f.a,{preset:"radar"});
    await gun(f.a);const weapon=f.a.items.at(-1);
    await command("connectAtad",f.a,{itemId:weapon.id,connected:true,range:6});
    await f.build();await command("setNightCombat",null,{enabled:true});await command("start");
    await phases(1);
    f.mark.y=2500;
    const report=String(await die(6,()=>phases(1)));
    assert.equal(/radar-proof armor is found/.test(report),armorType==="radarproof",report);
    shots.push(report.match(/Automatic targeting: [^]*/)?.[0]);
  }
  assert.ok(shots[0]);
  assert.equal(shots[1],shots[0]);
  assert.notEqual(shots[2],shots[0],"in the dark the radar makes a difference");
});
