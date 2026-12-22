// SPDX-License-Identifier: GPL-3.0-only
// Phase-end component hits (light, tire, turret) write their damage, then run
// the damage hazard. A failure after the damage saved must not apply it twice.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {injurePerson} from "../module/services/medical.mjs";
import {execute,migrateLegacyHitCutoff,tireOptions,registerGameplay} from "../module/services/gameplay.mjs";
import {planHit,tireTarget,targetText} from "../module/services/component-hits.mjs";
import {strikeGuard} from "../module/services/wheelguards.mjs";
import {ensureHitStore} from "../module/services/hit-store.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,documents,scene,gm,owner,JournalDocument,ForcedReplacement,hooks} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// Encounter and store saves run through these hooks, newest first (a store
// save shows as the encounter with its hitProgress).
let saveHooks=[];
const hookSaves=hook=>{saveHooks.push(hook);return ()=>{saveHooks=saveHooks.filter(entry=>entry!==hook);};};
const through=(value,write,index=saveHooks.length-1)=>index<0?write(value):saveHooks[index](value,next=>through(next,write,index-1));
const STORE_PATH="flags.ballistic-asphalt.hitProgress",storeUpdate=JournalDocument.prototype.update;
JournalDocument.prototype.update=function(update){
  if(!(STORE_PATH in update))return storeUpdate.call(this,update);
  return through({...saved,hitProgress:update[STORE_PATH].value},next=>storeUpdate.call(this,{...update,[STORE_PATH]:new ForcedReplacement(next.hitProgress)}));
};
beforeEach(()=>{saveHooks=[];const set=game.settings.set;game.settings.set=(scope,key,value)=>["carriedObstacles","phaseDebris"].includes(key)?set(scope,key,value):through(value,next=>set(scope,key,next));});
// The GM-only store's records, live; setting them creates the store.
const storeEntry=()=>game.journal.get(saved.hitStore);
const hp={
  get v(){return storeEntry()?.flags["ballistic-asphalt"].hitProgress;},
  set v(value){let entry=storeEntry();if(!entry){entry=new JournalDocument({name:"Hit progress",ownership:{default:0},flags:{"ballistic-asphalt":{hitStore:true}}});game.journal.push(entry);saved.hitStore=entry.id;}entry.flags["ballistic-asphalt"].hitProgress=value===undefined?{}:value;}
};

const FLAG="ballistic-asphalt";
const marker=document=>document.flags?.[FLAG]?.componentHit;

async function setup({light=false,turret=false}={}) {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  if(light)await command("preset",b,{preset:"armoredSearchlight"});
  if(turret){await gun(b);b.items.at(-1).system.mount="turret";}
  await command("start");
  return {p,b,lamp:light?b.items.find(item=>item.system.kind==="searchlight"):null,weapon:turret?b.items.find(item=>item.system.mount==="turret"):null};
}
const queue=hit=>saved.pending.push(hit);
const lightHit=(actor,lamp)=>({actorUuid:actor.uuid,weapon:true,side:"front",searchlight:lamp.id,amount:3,travelHeading:0});
const tireHit=actor=>({actorUuid:actor.uuid,weapon:true,side:"front",tire:0,wheelDamage:true,amount:3,travelHeading:0});
const turretHit=actor=>({actorUuid:actor.uuid,weapon:true,side:"top",turret:true,amount:3,travelHeading:0});

// Every hit-progress record saved to the encounter, by id, last value
// first: kept after the hit settles and its records are cleared.
let history;
beforeEach(()=>{
  history=new Map();
  hookSaves((value,write)=>{for(const [id,entry] of Object.entries(value?.hitProgress??{})){history.delete(id);history.set(id,structuredClone(entry));}return write(value);});
});
// Turret and armor hits keep their progress in the GM's encounter state, not
// in flags. The latest damage marker saved for this part of the actor's hits.
const markerOf=(actor,part)=>[...history].reverse().find(([id])=>id.startsWith(`${actor.uuid}|`)&&id.endsWith(`|${part}`))?.[1].marker;
const recordId=(actor,key,part)=>`${actor.uuid}|${key}|${part}`;
// Seeds a raw progress record, or a damage marker wrapped in a record.
const seedRaw=(actor,key,part,raw)=>{hp.v={[recordId(actor,key,part)]:raw};};
const seed=(actor,key,part,value,status="planned")=>seedRaw(actor,key,part,{actor:actor.uuid,key,part,status,marker:{key,...(part==="tire"&&value.tires===""?tireFixture(actor,key,value):value)}});
// A tire record's tire bag (the tires before it, its tire at its "from") and
// its target (tire 0), so only what a test changes is wrong.
const tireFixture=(actor,key,value)=>{
  const tires=actor.system.tires.map((tire,index)=>index===0?{...tire,value:value.from.durability,wheelLost:value.from.wheelLost,missing:value.from.missing}:tire);
  return {...value,options:tireOptions(actor),tires:tires.map(tire=>JSON.stringify([tire.corner,tire.label??"",tire.max??null,tire.value,Boolean(tire.wheelLost),Boolean(tire.missing)])).sort().join(),target:targetText(struckTarget(actor,0,key))};
};
// A tire's target as a keyed hit saves it on striking: with its guard.
const struckTarget=(actor,index,key)=>({...tireTarget(actor,index,key),guard:strikeGuard(actor,actor.system.tires[index].corner)});
// Seeds the struck tire's identity record beside a seeded record, as a
// keyed tire hit saves it before any tire or guard plan.
const seedTarget=(actor,key)=>{const {same,...marker}=struckTarget(actor,0,key);hp.v[recordId(actor,key,"target")]={actor:actor.uuid,key,part:"target",status:"written",marker};};
// The saved target as guard records name it.
const targetOf=(actor,key)=>{const m=hp.v?.[recordId(actor,key,"target")]?.marker;return m&&targetText(m);};
const MALFORMED=name=>new RegExp(`progress record for ${name} is malformed; nothing was applied`);
// The next command refuses the target car's malformed record.
const malformedNext=()=>assert.rejects(command("next"),MALFORMED("Target car"));
// A saved change whose write was never confirmed holds for the GM.
const HELD=what=>new RegExp(`${what}\\S* already shows this hit's damage, but its write was never confirmed`);
// A real planned armor record for the queue head, its armor write refused
// once; tamper changes exactly one thing in a copy of it.
async function realArmor(b) {
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&Object.keys(update).some(path=>path.startsWith("system.armor."))){armed=false;throw new Error("socket lost");}return original(update);};
  try{await assert.rejects(command("next"),/socket lost/);}finally{b.update=original;}
  const id=Object.keys(hp.v).find(id=>id.endsWith("|armor"));return {id,entry:structuredClone(hp.v[id])};
}
const tamper=({id,entry},change=()=>{},status=entry.status)=>{const copy=structuredClone(entry);change(copy.marker);copy.status=status;hp.v[id]=copy;};
// A saved encounter's progress records and their ids.
const entries=value=>Object.values(value?.hitProgress??{}),ids=value=>Object.keys(value?.hitProgress??{});
// Runs action once, after the first encounter save matching cond lands.
function afterSave(cond,action) {
  let armed=true;
  hookSaves(async(value,write)=>{const result=await write(value);if(armed&&cond(value)){armed=false;await action();}return result;});
}

// The control check's own write: the hazard step, after the damage saved.
function failControlOnce(actor) {
  const original=actor.update.bind(actor);let armed=true;
  actor.update=async update=>{
    if(armed&&"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)){armed=false;throw new Error("control hook failed");}
    return original(update);
  };
}

test("a light hit whose control check throws after the damage saved applies the damage once on retry",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,1);assert.equal(saved.phase,1);assert.equal(b.system.handling,3);
  const report=await command("next");
  assert.match(report,/Armored vehicle spotlight damage was already recorded \(DP 2\)/);
  assert.equal(lamp.system.durability.value,2,"the light is not damaged a second time");
  assert.equal(b.system.handling,2,"the D1 hazard still applies, once");
  assert.equal(saved.pending.length,0);assert.equal(saved.phase,2);assert.equal(saved.resolvedHits,1);
});

test("a tire hit whose control check throws after the damage saved applies the damage once on retry",async()=>{
  const {b}=await setup();queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/tire 1 damage was already recorded \(3 damage, DP 6\)/);
  assert.equal(b.system.tires[0].value,6);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a turret hit whose control check throws after the damage saved applies the damage once on retry",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/3 damage to top was already recorded; armor absorbed 3; 0 penetrated/);
  assert.equal(b.system.armor.top.value,17,"the turret armor is not damaged a second time");
  assert.equal(weapon.system.durability.value,3);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("turret weapon damage saved before a failure is not repeated, and a missed item write is completed on retry",async()=>{
  const {b,weapon}=await setup({turret:true});
  b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;throw new Error("item write failed");}return original(type,updates);};
  await assert.rejects(command("next"),/item write failed/);
  assert.equal(b.system.armor.top.value,0);assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
  await command("next");
  // 4 damage: 2 to armor, 2 penetrate to the 3-DP turret weapon, once.
  assert.equal(b.system.armor.top.value,0);assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,0);
});

test("a cancelled damage write is not treated as applied and is written on retry",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;return undefined;}return original(update);};
  await assert.rejects(command("next"),/Target car: tire 1 damage not recorded .*the hit stays pending/);
  assert.equal(b.system.tires[0].value,9);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  await command("next");
  assert.equal(b.system.tires[0].value,6);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a light damage write adjusted by a hook is not applied or overwritten, and waits for GM review",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  const original=lamp.update.bind(lamp);
  lamp.update=async update=>{await original(update);lamp.system.durability.value=4;return lamp;};
  await assert.rejects(command("next"),/saved DP is 4, expected 2/);
  assert.equal(b.system.handling,3,"no hazard for unrecorded damage");assert.equal(saved.pending.length,1);
  assert.deepEqual([markerOf(b,"light").from,markerOf(b,"light").to],[{durability:5},{durability:2}]);
  // DP 4 is neither the value before (5) nor after (2) the hit: the retry stops and keeps it.
  lamp.update=original;
  await assert.rejects(command("next"),/Lamp|spotlight DP is 4, neither its value before this hit \(5\) nor after it \(2\); nothing more was applied/);
  assert.equal(lamp.system.durability.value,4);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  // Once the GM restores the value before the hit, the retry writes it.
  lamp.system.durability.value=5;await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,0);
});

test("an adjusted turret armor write is not treated as applied",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.armor.top.value" in update){armed=false;b.system.armor.top.value=19;}return result;};
  await assert.rejects(command("next"),/Target car: top armor damage not recorded \(saved 19\/0, expected 17\/0\); the hit stays pending/);
  assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  await assert.rejects(command("next"),/top armor is 19\/0, neither its value before this hit \(20\/0\) nor after it \(17\/0\)/);
  assert.equal(b.system.armor.top.value,19);assert.equal(saved.pending.length,1);
  // The GM setting the expected value does not confirm this hit's write.
  b.system.armor.top.value=17;
  await assert.rejects(command("next"),HELD("top armor"));
  // Restored to its value before the hit, the hit applies once.
  b.system.armor.top.value=20;
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("a malformed progress marker or counter stops before any effect",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  const key=`${saved.id}:0`;seedRaw(b,key,"light","garbage");
  await malformedNext();
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  // A marker for this hit with a missing field is malformed too, as is a
  // record filed under another actor, key or part.
  seed(b,key,"light",{});
  await assert.rejects(command("next"),/is malformed/);assert.equal(lamp.system.durability.value,5);
  seedRaw(b,key,"light",{actor:"Actor.other",key,part:"light",status:"planned",marker:{key,light:lamp.id,from:{durability:5},to:{durability:2}}});
  await assert.rejects(command("next"),/is malformed/);
  seedRaw(b,key,"light",{actor:b.uuid,key,part:"tire",status:"planned",marker:{key,light:lamp.id,from:{durability:5},to:{durability:2}}});
  await assert.rejects(command("next"),/is malformed/);
  seedRaw(b,key,"light",{actor:b.uuid,key,part:"light",status:"done",marker:{key,light:lamp.id,from:{durability:5},to:{durability:2}}});
  await assert.rejects(command("next"),/is malformed/);assert.equal(lamp.system.durability.value,5);
  // Another hit's record is ignored, but a malformed counter stops first.
  seedRaw(b,"older:7","light",{key:"older:7",value:5});
  saved.resolvedHits=-1;
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);
  saved.resolvedHits=0;await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,0);
});

test("the tire and turret paths stop on a malformed marker for their hit",async()=>{
  const {b,weapon}=await setup({turret:true});queue(tireHit(b));
  seed(b,`${saved.id}:0`,"tire",{tire:0,value:"x"});
  await malformedNext();assert.equal(b.system.tires[0].value,9);
  hp.v=undefined;await command("next");
  assert.equal(b.system.tires[0].value,6);
  queue(turretHit(b));seed(b,`${saved.id}:1`,"armor",{side:"top",amount:3,items:"x"});
  await malformedNext();
  assert.equal(b.system.armor.top.value,20);assert.equal(weapon.system.durability.value,3);
});

test("an unlinked token's hit is written to the token's actor copy and retried there",async()=>{
  const p=driver("Driver"),base=vehicle("Base car",p);game.actors.push(p,base);
  await command("preset",base,{preset:"armoredSearchlight"});
  const copy=vehicle("Token car",p),placed=token(copy,0,0,0);
  documents.delete(copy.uuid);copy.uuid=`${placed.uuid}.Actor.${copy.id}`;documents.set(copy.uuid,copy);
  await command("preset",copy,{preset:"armoredSearchlight"});
  const baseLamp=base.items.at(-1),lamp=copy.items.at(-1);
  await command("start");
  queue(lightHit(copy,lamp));failControlOnce(copy);
  await assert.rejects(command("next"),/control hook failed/);
  await command("next");
  assert.equal(lamp.system.durability.value,2);assert.deepEqual(markerOf(copy,"light").to,{durability:2});
  assert.equal(baseLamp.system.durability.value,5);assert.equal(markerOf(base,"light"),undefined);
  assert.equal(copy.system.handling,2);assert.equal(base.system.handling,3);
});

test("a light with nothing left to absorb and a direct GM damage command write no marker",async()=>{
  const {b,lamp}=await setup({light:true});
  await command("damage",b,{side:"front",amount:3});
  assert.equal(marker(b),undefined);
  lamp.system.durability.value=0;queue(lightHit(b,lamp));
  assert.match(await command("next"),/took 0 of 3 damage/);assert.equal(marker(lamp),undefined);
});

test("a wheelguard interception saved before the tire write failed is reused, not rolled and applied again",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("tire write failed");}return original(update);};
  await assert.rejects(command("next"),/tire write failed/);
  assert.equal(guard.system.guardArmor.value,0);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/tire 1 took 3 damage; shroud intercepted \(3\), absorbed 2/);
  // Without the marker the destroyed guard is skipped and all 5 reach the tire.
  assert.equal(guard.system.guardArmor.value,0);assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("a hand weapon's light hit uses the same marker, so a control failure does not damage the light twice",async()=>{
  const p=driver("Walker"),q=driver("Lamp driver"),b=vehicle("Lamp car",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  token(p,0,400,0);const target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"antiVehicleRifle"});const weapon=p.items.at(-1);
  await command("preset",b,{preset:"armoredSearchlight"});const lamp=b.items.at(-1);
  await command("start");
  await command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"searchlight",modifier:10});
  assert.equal(saved.pending[0].searchlight,lamp.id);failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.match(await command("next"),/damage was already recorded \(DP 2\)/);
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a penetrating turret hit whose control check throws does not damage the turret weapon twice",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.armor.top.value,0);assert.equal(weapon.system.durability.value,1);
  assert.match(await command("next"),/3 damage to top was already recorded; armor absorbed 1; 2 penetrated/);
  assert.equal(weapon.system.durability.value,1);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a destroyed tire's loss events are recorded with the hit and replayed on retry without changing HC again",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  const handlingClass=b.system.handlingClass,recorded=markerOf(b,"tire");
  assert.equal(b.system.tires[0].value,0);assert.equal(b.system.tires[0].wheelLost,true);
  assert.ok(recorded.events.hazards.length>0||recorded.events.forcedCrash,"the tire loss has a follow-up step");
  const report=await command("next");
  assert.match(report,/tire 1 damage was already recorded \(3 damage, DP 0\)/);
  // The recorded wheel-loss hazard still runs on retry.
  assert.match(report,/Target car, front-left: handling -6/);
  assert.equal(b.system.handlingClass,handlingClass);assert.equal(saved.pending.length,0);
});

test("a null resolved-hit count and a malformed wheelguard marker stop before any effect",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue(tireHit(b));
  saved.resolvedHits=null;
  await assert.rejects(command("next"),/pending-hit progress record is malformed/);
  delete saved.resolvedHits;seed(b,`${saved.id}:0`,`guard:${guard.id}`,{amount:"x"});seedTarget(b,`${saved.id}:0`);
  await malformedNext();
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

// A hook that saves the damage but drops the marker key from the update.
function stripMarker(document,when) {
  const original=document.update.bind(document);let armed=true;
  document.update=async update=>{if(armed&&when(update)){armed=false;const {[`flags.${FLAG}.componentHit`]:dropped,...rest}=update;return original(rest);}return original(update);};
}

test("turret armor saved without its marker counts as applied, so it is not applied twice",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  stripMarker(b,update=>"system.armor.top.value" in update);
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(marker(b),undefined);assert.equal(saved.pending.length,0);
});

test("wheelguard armor saved without its marker counts as applied, so it is not applied twice",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});
  await command("start");queue(tireHit(b));
  stripMarker(guard,update=>"system.guardArmor.value" in update);
  await command("next");
  assert.equal(guard.system.guardArmor.value,2);assert.equal(marker(guard),undefined);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,0);
});

test("a turret weapon a hook drops to 0 DP is not restored on retry; the hit stops for GM review",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);
  b.updateEmbeddedDocuments=async(type,updates)=>{await original(type,updates);weapon.system.durability.value=0;};
  await assert.rejects(command("next"),/Test gun durability is 0, neither its value before this hit \(3\) nor after it \(1\)/);
  b.updateEmbeddedDocuments=original;
  await assert.rejects(command("next"),/Test gun durability is 0, neither/);
  assert.equal(weapon.system.durability.value,0,"the destroyed weapon is kept");assert.equal(b.system.armor.top.value,0);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
});

test("a partly saved rocket pod update writes only the missing rockets on retry",async()=>{
  const {b,weapon}=await setup({turret:true});Object.assign(weapon.system,{rocketPod:true,rockets:10});
  b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>original(type,armed?(armed=false,updates.map(({"system.rockets":dropped,...rest})=>rest)):updates);
  await assert.rejects(command("next"),/turret weapon damage not recorded \(Test gun rockets still 10, expected 6\)/);
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.rockets,10);
  await command("next");
  // 2 DP lost, so 4 rockets lost, once.
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.rockets,6);assert.equal(saved.pending.length,0);
});

test("a null marker or one naming another component or a non-turret item is malformed",async()=>{
  const {b,lamp,weapon}=await setup({light:true,turret:true});queue(lightHit(b,lamp));
  seedRaw(b,`${saved.id}:0`,"light",null);
  await malformedNext();
  seed(b,`${saved.id}:0`,"light",{light:"other",from:{durability:5},to:{durability:2}});
  await malformedNext();
  assert.equal(lamp.system.durability.value,5);
  hp.v=undefined;await command("next");
  queue(turretHit(b));const real=await realArmor(b);
  assert.equal(b.system.armor.top.value,20);assert.equal(weapon.system.durability.value,3);
});

// Drops one field from the first matching update, keeping the marker.
function dropField(document,field) {
  const original=document.update.bind(document);let armed=true;
  document.update=async update=>{if(armed&&field in update){armed=false;const {[field]:dropped,...rest}=update;return original(rest);}return original(update);};
}

test("turret armor saved with only one of plastic and metal holds for the GM, then completes from the marker, not recomputed",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top={value:20,max:20,metal:2,metalMax:2};
  queue({...turretHit(b),amount:6,dice:[6]});dropField(b,"system.armor.top.metal");
  await assert.rejects(command("next"),/top armor damage not recorded \(saved 16\/2, expected 16\/1\)/);
  assert.deepEqual([b.system.armor.top.value,b.system.armor.top.metal],[16,2]);
  const recorded=markerOf(b,"armor");
  await assert.rejects(command("next"),HELD("top armor"));
  assert.deepEqual([b.system.armor.top.value,b.system.armor.top.metal],[16,2]);
  b.system.armor.top.value=20;
  assert.match(await command("next"),/6 damage to top was already recorded/);
  assert.deepEqual([b.system.armor.top.value,b.system.armor.top.metal],[16,1]);
  assert.equal(saved.pending.length,0);
});

test("a wheelguard saved with only one armor field holds for the GM, then completes from the marker without a new roll",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.armor.front={value:20,max:20,metal:1,metalMax:1};
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:1});
  await command("start");queue({...tireHit(b),amount:6,dice:[6]});dropField(guard,"system.guardMetal.value");
  await assert.rejects(command("next"),/damage not recorded \(saved 0\/1\/0, expected 0\/0\/0\)/);
  const recorded=markerOf(b,`guard:${guard.id}`);assert.notDeepEqual([guard.system.guardArmor.value,guard.system.guardMetal.value],[recorded.to.plastic,recorded.to.metal]);
  await assert.rejects(command("next"),HELD("Wheel armor shroud armor"));
  Object.assign(guard.system,{guardArmor:{...guard.system.guardArmor,value:2},guardMetal:{...guard.system.guardMetal,value:1},durability:{...guard.system.durability,value:1}});
  const BaseRoll=Roll,formulas=[];globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  try {await command("next");} finally {globalThis.Roll=BaseRoll;}
  assert.ok(!formulas.includes("1d6"),"no new interception roll");
  assert.deepEqual([guard.system.guardArmor.value,guard.system.guardMetal.value],[recorded.to.plastic,recorded.to.metal]);
  assert.equal(guard.system.durability.value,recorded.to.plastic+recorded.to.metal>0?1:0);
  assert.equal(b.system.tires[0].value,9-recorded.amount);assert.equal(saved.pending.length,0);
});

test("a turret weapon removed during its damage write fails with the unconfirmed-write error",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  b.updateEmbeddedDocuments=async()=>{await b.deleteEmbeddedDocuments("Item",[weapon.id]);};
  await assert.rejects(command("next"),/turret weapon damage not recorded \(weapon .* is no longer installed\); the hit stays pending/);
});

// Drops the given fields from the first update that sets the first of them, keeping the marker.
function dropFields(document,fields) {
  const original=document.update.bind(document);let armed=true;
  document.update=async update=>{if(armed&&fields[0] in update){armed=false;return original(Object.fromEntries(Object.entries(update).filter(([field])=>!fields.includes(field))));}return original(update);};
}

test("HC saved without the tire write holds for the GM and is applied once after it is restored",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));dropFields(b,["system.tires"]);
  await assert.rejects(command("next"),/tire 1 damage not recorded/);
  assert.equal(b.system.handlingClass,0);assert.equal(b.system.tires[0].value,3);
  await assert.rejects(command("next"),HELD("tire 1 durability"));
  assert.equal(b.system.handlingClass,0);
  b.system.handlingClass=3;b.system.handling=3;
  await command("next");
  assert.equal(b.system.handlingClass,0,"HC drops once, 3 to 0");assert.equal(b.system.tires[0].value,0);assert.equal(b.system.tires[0].wheelLost,true);assert.equal(saved.pending.length,0);
});

test("a tire write saved without its HC and handling fields holds for the GM, then completes once restored",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));dropFields(b,["system.handlingClass","system.handling"]);
  await assert.rejects(command("next"),/tire 1 damage not recorded/);
  assert.equal(b.system.tires[0].value,0);assert.equal(b.system.handlingClass,3);
  await assert.rejects(command("next"),HELD("tire 1 durability"));
  Object.assign(b.system.tires[0],{value:3,wheelLost:false,missing:false});
  await command("next");
  assert.equal(b.system.handlingClass,0);assert.equal(b.system.tires[0].value,0);assert.equal(saved.pending.length,0);
});

// Every field each damage write sets must be recorded in its marker, so none can escape the retry rule.
function capture(document) {
  const payloads=[],original=document.update.bind(document);
  document.update=async update=>{payloads.push(update);return original(update);};
  return payloads;
}
const MARKER=`flags.${FLAG}.componentHit`;
function assertCovered(payloads,marked,paths) {
  const writes=payloads.filter(update=>MARKER in update);
  assert.ok(writes.length>0,"the damage write carries a marker");
  for(const update of writes)for(const path of Object.keys(update).filter(path=>path!==MARKER)) {
    assert.ok(path in paths,`${path} is mapped to a marker field`);
    for(const field of [paths[path]].flat())assert.ok(field==="fire"?marked.fire:Object.hasOwn(marked.to,field)&&Object.hasOwn(marked.from,field),`${path} is recorded as ${field}`);
  }
}
// A turret hit's damage writes are the updates that set the first mapped
// path; its marker is the GM's record, not a flag on the write.
function assertRecorded(payloads,marked,paths) {
  const writes=payloads.filter(update=>Object.keys(paths)[0] in update);
  assert.ok(writes.length>0&&marked,"the damage write has a record");
  for(const update of writes)for(const path of Object.keys(update)) {
    assert.ok(path in paths,`${path} is mapped to a marker field`);
    for(const field of [paths[path]].flat())assert.ok(field==="fire"?marked.fire:Object.hasOwn(marked.to,field)&&Object.hasOwn(marked.from,field),`${path} is recorded as ${field}`);
  }
}

test("every field of each component damage write is recorded in its marker",async()=>{
  const {b,lamp}=await setup({light:true,turret:true});b.system.tires[0].value=3;
  const actorWrites=capture(b),lampWrites=capture(lamp);
  queue(lightHit(b,lamp));await command("next");
  assertRecorded(lampWrites,markerOf(b,"light"),{"system.durability.value":"durability"});
  queue(tireHit(b));await command("next");
  assertRecorded(actorWrites,markerOf(b,"tire"),{"system.tires":["durability","wheelLost","missing"],"system.handlingClass":"handlingClass","system.handling":"handling"});
  assert.ok(Object.hasOwn(markerOf(b,"tire").to,"handling"),"a lost wheel's handling is recorded");
  actorWrites.length=0;
  queue({...turretHit(b),fireModifier:1,burnDuration:1});await command("next");
  assertRecorded(actorWrites,markerOf(b,"armor"),{"system.armor.top.value":"plastic","system.armor.top.metal":"metal","system.turnState.fireEffects":"fire"});
});

test("every field of a wheelguard damage write is recorded in its marker",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  const writes=capture(guard);await command("next");
  assertRecorded(writes,markerOf(b,`guard:${guard.id}`),{"system.guardArmor.value":"plastic","system.guardMetal.value":"metal","system.durability.value":"durability"});
});

const fireHit=actor=>({...turretHit(actor),fireModifier:1,burnDuration:1});
const fireOf=(actor,key)=>(actor.system.turnState.fireEffects??[]).filter(effect=>effect.hit===key);

test("an identical earlier fire effect does not stand in for this hit's missing one",async()=>{
  const {b}=await setup({turret:true});b.system.turnState.fireEffects=[{modifier:1,expires:2}];
  queue(fireHit(b));dropFields(b,["system.turnState.fireEffects"]);
  await assert.rejects(command("next"),/Target car: fire effect not recorded; the hit stays pending/);
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.turnState.fireEffects.length,1);
  await assert.rejects(command("next"),HELD("top armor"));
  b.system.armor.top.value=20;
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.turnState.fireEffects.length,2);
  assert.equal(fireOf(b,`${saved.id}:0`).length,1);assert.equal(saved.pending.length,0);
});

test("a damage write whose fire effect was dropped holds for the GM, and applies each once after the armor is restored",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));dropFields(b,["system.turnState.fireEffects"]);
  await assert.rejects(command("next"),/fire effect not recorded/);
  await assert.rejects(command("next"),HELD("top armor"));
  assert.equal(b.system.armor.top.value,17);assert.equal((b.system.turnState.fireEffects??[]).length,0);
  b.system.armor.top.value=20;
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.turnState.fireEffects.length,1);assert.equal(fireOf(b,`${saved.id}:0`).length,1);assert.equal(saved.pending.length,0);
});

test("a failure after both writes adds neither the damage nor the fire effect again",async()=>{
  const {b}=await setup({turret:true});b.system.turnState.fireEffects=[{modifier:1,expires:2}];queue(fireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.turnState.fireEffects.length,2);
  assert.match(await command("next"),/already recorded/);
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.turnState.fireEffects.length,2);assert.equal(fireOf(b,`${saved.id}:0`).length,1);assert.equal(saved.pending.length,0);
});

test("a light marker that would raise DP and a tire marker with mistyped flags are malformed",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  lamp.system.durability.value=2;seed(b,`${saved.id}:0`,"light",{light:lamp.id,from:{durability:2},to:{durability:5}});
  await malformedNext();assert.equal(lamp.system.durability.value,2);
  // The light record is cleared and the tire target is valid, so the mistyped
  // flag is the only fault: the same record with a boolean flag applies.
  saved.pending.length=0;hp.v={};queue(tireHit(b));
  const tire=wheelLost=>{const fields={durability:9,wheelLost,missing:false,handlingClass:3};seed(b,`${saved.id}:0`,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:6},amount:3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}});seedTarget(b,`${saved.id}:0`);};
  tire(1);await malformedNext();assert.equal(b.system.tires[0].value,9);
  tire(false);await command("next");assert.equal(b.system.tires[0].value,6);
});

test("a retry after a damaged turret weapon was removed says so instead of calling the marker malformed",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);b.updateEmbeddedDocuments=async()=>{await b.deleteEmbeddedDocuments("Item",[weapon.id]);};
  await assert.rejects(command("next"),/no longer installed/);
  b.updateEmbeddedDocuments=original;
  await assert.rejects(command("next"),/a turret weapon this hit damaged \(.*\) is no longer installed; nothing more was applied/);
  assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,1);
});

test("a bare-armor fire hit whose marker is stripped counts its saved fire effect and adds no second copy",async()=>{
  const {b}=await setup({turret:true});b.system.armor.top.value=0;queue(fireHit(b));
  stripMarker(b,update=>"system.armor.top.value" in update);failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(marker(b),undefined);assert.equal(fireOf(b,`${saved.id}:0`).length,1);
  await command("next");
  assert.equal(b.system.turnState.fireEffects.length,1,"the fire effect is not added twice");assert.equal(saved.pending.length,0);
});

test("a plan none of whose writes saved is recomputed once the vehicle changed, never resumed stale",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(fireHit(b));
  dropFields(b,["system.armor.top.value","system.turnState.fireEffects"]);
  await assert.rejects(command("next"),/top armor damage not recorded/);
  const stale=markerOf(b,"armor");weapon.system.durability.value=2;
  await command("next");
  assert.equal(stale.inputs.near[0].value,3,"the stale plan was made against the old weapon");
  assert.equal(b.system.armor.top.value,0);assert.equal(b.system.turnState.fireEffects.length,1);
  assert.ok(weapon.system.durability.value<2,"the weapon as it now is takes the hit");assert.equal(saved.pending.length,0);
});

test("a fire effect a hook changes while keeping this hit's id is a conflict, not a confirmation",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.turnState.fireEffects" in update){armed=false;b.system.turnState.fireEffects.at(-1).modifier=4;}return result;};
  await assert.rejects(command("next"),/fire effect saved for this hit differs from the one recorded \(modifier 1, expires 2\)/);
  await assert.rejects(command("next"),HELD("top armor"));
  assert.equal(b.system.turnState.fireEffects.length,1);assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
});

test("a turret weapon a hook changes during the retry's armor write is not overwritten",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  dropFields(b,["system.armor.top.value"]);
  await assert.rejects(command("next"),/top armor damage not recorded/);
  assert.equal(weapon.system.durability.value,3);
  const original=b.update.bind(b);
  b.update=async update=>{const result=await original(update);if("system.armor.top.value" in update)weapon.system.durability.value=0;return result;};
  await assert.rejects(command("next"),/Test gun durability is 0, neither its value before this hit \(3\) nor after it \(1\)/);
  assert.equal(weapon.system.durability.value,0,"the hook's value is kept");assert.equal(b.system.armor.top.value,0);
});

test("markers that would raise a value or clear a loss flag are malformed",async()=>{
  const {b,weapon}=await setup({turret:true});queue(tireHit(b));
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3},events={classChange:0,handlingLost:false,forcedCrash:false,hazards:[]};
  seed(b,`${saved.id}:0`,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:12},amount:0,summary:"",events});seedTarget(b,`${saved.id}:0`);
  await malformedNext();assert.equal(b.system.tires[0].value,9);
  // Damage and DP match the hit, so clearing the flag is the only fault.
  seed(b,`${saved.id}:0`,"tire",{tire:0,tires:"",from:{...fields,wheelLost:true},to:{...fields,durability:6},amount:3,summary:"",events});seedTarget(b,`${saved.id}:0`);
  await malformedNext();assert.equal(b.system.tires[0].value,9);
  saved.pending.length=0;hp.v={};queue(turretHit(b));
  b.flags={};const real=await realArmor(b);
  tamper(real,m=>{m.to={plastic:25,metal:0};});
  await malformedNext();
  assert.equal(b.system.armor.top.value,20);assert.equal(weapon.system.durability.value,3);
});

test("a wheelguard marker that would raise its armor is malformed",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  const record=validGuard(b,guard,`${saved.id}:0`,5);record.to.plastic=5;
  seed(b,`${saved.id}:0`,`guard:${guard.id}`,record,"written");seedTarget(b,`${saved.id}:0`);
  await malformedNext();assert.equal(guard.system.guardArmor.value,2);
});

test("two identical hits on the same light are both applied; a retry of the second applies it once",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));queue(lightHit(b,lamp));
  // Fail the second hit's control check only.
  const original=b.update.bind(b);let controls=0;
  b.update=async update=>{if("system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)&&++controls===2)throw new Error("control hook failed");return original(update);};
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(lamp.system.durability.value,0,"both hits applied: 5, then 2, then 0");assert.equal(saved.pending.length,1);assert.equal(saved.resolvedHits,1);
  assert.match(await command("next"),/damage was already recorded \(DP 0\)/);
  assert.equal(lamp.system.durability.value,0);assert.equal(saved.pending.length,0);assert.equal(saved.resolvedHits,2);
});

test("a turret weapon a hook changes during the first armor write is not overwritten",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.update.bind(b);
  b.update=async update=>{const result=await original(update);if("system.armor.top.value" in update)weapon.system.durability.value=0;return result;};
  await assert.rejects(command("next"),/Test gun durability is 0, neither its value before this hit \(3\) nor after it \(1\)/);
  assert.equal(weapon.system.durability.value,0,"the hook's value is kept");assert.equal(saved.pending.length,1);
});

test("a turret weapon removed during the retry's armor write stops with the no-longer-installed error",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  dropFields(b,["system.armor.top.value"]);
  await assert.rejects(command("next"),/top armor damage not recorded/);
  const original=b.update.bind(b);
  b.update=async update=>{const result=await original(update);if("system.armor.top.value" in update)await b.deleteEmbeddedDocuments("Item",[weapon.id]);return result;};
  await assert.rejects(command("next"),/a turret weapon this hit damaged \(.*\) is no longer installed; nothing more was applied/);
  assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,1);
});

test("a tire loss that sets handling to -6 from below -6 is retried from its own marker",async()=>{
  const {b}=await setup();b.system.handling=-8;b.system.tires[0].value=3;queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  const recorded=markerOf(b,"tire");assert.deepEqual([recorded.from.handling,recorded.to.handling],[-8,-6]);
  assert.match(await command("next"),/tire 1 damage was already recorded \(3 damage, DP 0\)/);
  assert.equal(b.system.tires[0].value,0);assert.equal(saved.pending.length,0);
});

// Hit-progress records in the GM's encounter state.

test("a malformed progress record or counter stops before any effect",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));
  const key=`${saved.id}:0`,top={key,side:"top",amount:3,absorbed:3,remaining:0,from:{plastic:20,metal:0},to:{plastic:17,metal:0},items:[],fire:null};
  seedRaw(b,key,"armor","garbage");
  await malformedNext();
  assert.equal(b.system.armor.top.value,20);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  // A marker for this hit with a missing field is malformed too, as is a
  // record filed under another actor, key or part, or with an unknown status.
  seed(b,key,"armor",{});
  await assert.rejects(command("next"),/is malformed/);
  seedRaw(b,key,"armor",{actor:"Actor.other",key,part:"armor",status:"planned",marker:top});
  await assert.rejects(command("next"),/is malformed/);
  seedRaw(b,key,"armor",{actor:b.uuid,key,part:"steps",status:"planned",marker:top});
  await assert.rejects(command("next"),/is malformed/);
  seedRaw(b,key,"armor",{actor:b.uuid,key,part:"armor",status:"done",marker:top});
  await assert.rejects(command("next"),/is malformed/);assert.equal(b.system.armor.top.value,20);
  // Another hit's record is ignored, but a malformed counter stops first.
  seedRaw(b,"older:7","armor",{key:"older:7",value:5});
  saved.resolvedHits=-1;
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(b.system.armor.top.value,20);assert.equal(b.system.handling,3);
  saved.resolvedHits=0;hp.v=undefined;await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,0);
});

test("a direct GM damage command keeps no record",async()=>{
  const {b}=await setup({light:true});
  await command("damage",b,{side:"front",amount:3});
  assert.equal(history.size,0);
});

// Fails the first encounter save that sets a progress record to this status.
function failRecordSave(status) {
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry?.status===status&&entry.part!=="target")){armed=false;throw new Error("record save failed");}return write(value);});
}

test("a hit whose planned record cannot be saved applies nothing, and the retry applies it once",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));failRecordSave("planned");
  await assert.rejects(command("next"),/the progress of this hit \(planned damage\) was not saved \(record save failed\); the hit stays pending/);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,1);
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("turret armor saved before its written mark failed holds for the GM, so it is never applied twice",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));failRecordSave("written");
  await assert.rejects(command("next"),/damage written\) was not saved/);
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
  await assert.rejects(command("next"),HELD("top armor"));
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
  b.system.armor.top.value=20;
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

// This hit's progress records for the actor still in the encounter.
const openRecords=actor=>Object.keys(hp.v??{}).filter(id=>id.startsWith(`${actor.uuid}|`));
const stepsSaved=actor=>[...history].reverse().find(([id])=>id.startsWith(`${actor.uuid}|`)&&id.endsWith("|steps"))?.[1].steps??[];
const frontHit=(actor,amount)=>({actorUuid:actor.uuid,weapon:true,side:"front",amount,travelHeading:0});
// Saves the armor damage, then throws as if the acknowledgment were lost.
function loseArmorAck(actor) {
  const original=actor.update.bind(actor);let armed=true;
  actor.update=async update=>{const result=await original(update);if(armed&&"system.armor.front.value" in update){armed=false;throw new Error("lost acknowledgment");}return result;};
  return ()=>{actor.update=original;};
}

// The person's first injury write fails before saving.
function failInjuryOnce(person) {
  const original=person.update.bind(person);let armed=true;
  person.update=async update=>{if(armed&&"system.health.value" in update){armed=false;throw new Error("socket lost");}return original(update);};
  return ()=>{person.update=original;};
}

test("a keyed armor write that saves but throws is read back and the hit completes once",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=loseArmorAck(b),health=p.system.health.value;
  assert.match(await command("next"),/Target car: 25 damage to front; armor absorbed 20/);restore();
  assert.equal(b.system.armor.front.value,0);assert.ok(p.system.health.value<health);assert.equal(saved.pending.length,0);
});

test("a keyed armor hit whose crew injury failed resumes the injury from the record, never its damage",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=failInjuryOnce(p),health=p.system.health.value;
  await assert.rejects(command("next"),/socket lost/);restore();
  const armor=structuredClone(b.system.armor),record=markerOf(b,"armor");
  assert.equal(armor.front.value,0);assert.deepEqual(record.crew.map(entry=>entry.id),[p.id]);
  assert.equal(p.system.health.value,health,"the injury had not run");
  const report=await command("next");
  assert.match(report,/Target car: 25 damage to front was already recorded/);
  assert.deepEqual(b.system.armor,armor,"neither face is damaged a second time");
  assert.ok(p.system.health.value<health,"the recorded injury resumes");
  assert.doesNotMatch(report,/may or may not have applied/);
  assert.equal(saved.pending.length,0);assert.deepEqual(openRecords(b),[],"the records are cleared once the hit settles");
});

test("an injury interrupted after it started is not repeated and goes to the GM",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const update=p.update.bind(p);let armed=true;
  // It saves, then a hook changes the person and the write throws.
  p.update=async changes=>{const result=await update(changes);if(armed){armed=false;p.system.health.value-=1;throw new Error("socket lost");}return result;};
  await assert.rejects(command("next"),/socket lost/);
  p.update=update;
  const health=p.system.health.value;
  const report=await command("next");
  assert.match(report,/Driver's injury from this hit was interrupted and may or may not have applied; it is not repeated, and the GM reconciles it/);
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,0);
});

test("an injury write that saves but throws is read back and confirmed",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed){armed=false;throw new Error("socket lost");}return result;};
  assert.match(await command("next"),/Driver: 0 body armor absorbed; -2 DP, dead/);
  assert.equal(p.system.health.value,-2);assert.equal(saved.pending.length,0);
});

test("crew injuries that failed before anything changed run on retry",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed){armed=false;throw new Error("socket lost");}return update(changes);};
  const health=p.system.health.value;
  await assert.rejects(command("next"),/socket lost/);assert.equal(p.system.health.value,health);
  const armor=structuredClone(b.system.armor);
  await command("next");
  assert.ok(p.system.health.value<health,"the injuries apply once");assert.deepEqual(b.system.armor,armor);assert.equal(saved.pending.length,0);
});

// Codex r5006329846: a cancelled injury update is not marked done.
test("a crew injury update cancelled without saving is retried, not skipped (with the hazard failing once)",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const person=p.update.bind(p),car=b.update.bind(b);let cancel=true,fail=true;
  p.update=async changes=>{if(cancel&&"system.health.value" in changes){cancel=false;return p;}return person(changes);};
  b.update=async changes=>{if(fail&&"system.handling" in changes){fail=false;throw new Error("hazard lost");}return car(changes);};
  const health=p.system.health.value;
  await assert.rejects(command("next"),/the injury was not saved/);
  assert.equal(p.system.health.value,health);assert.ok(!stepsSaved(b).some(step=>step.endsWith(":injuries")));
  // The retry applies the recorded 5-point injury (3 to -2 DP); the bug left
  // the driver at 3 after the hazard, which this fixture fails once, threw.
  assert.match(await command("next"),/Driver: 0 body armor absorbed; -2 DP, dead/);
  assert.equal(p.system.health.value,health-5);assert.equal(saved.pending.length,0);
});

test("a keyed armor hit whose hazard ran repeats neither it nor its damage when the queue save fails",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const write=game.settings.set;let armed=true;
  game.settings.set=async(...args)=>{if(armed&&args[2]?.resolvedHits===1){armed=false;throw new Error("settings unavailable");}return write(...args);};
  try{await assert.rejects(command("next"),/settings unavailable/);}finally{game.settings.set=write;}
  assert.equal(b.system.armor.front.value,14);assert.ok(stepsSaved(b).includes("done:hazard"));
  const handling=b.system.handling;
  const report=await command("next");
  assert.match(report,/the damage hazard already applied/);
  assert.equal(b.system.armor.front.value,14);assert.equal(b.system.handling,handling);
});

test("progress lives in the GM's encounter state: owner-edited actor flags cannot redirect an injury",async()=>{
  const {p,b}=await setup();const q=driver("Bystander");game.actors.push(q);queue(frontHit(b,25));
  const restore=failInjuryOnce(p);
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.deepEqual(Object.keys(b.flags?.["ballistic-asphalt"]??{}),[],"no progress is written to the actor");
  // The owner plants a marker for this hit in the actor's flags naming
  // someone else and a far larger injury, in the old and the new flag names.
  const key=`${saved.id}:0`,forged={key,side:"front",amount:99,absorbed:0,remaining:99,from:{plastic:20,metal:0},to:{plastic:0,metal:0},items:[],fire:null,crew:[{id:q.id,received:99,kit:6,vest:6}]};
  b.flags={"ballistic-asphalt":{componentHit:forged,hitProgress:{[`${b.uuid}|${key}|armor`]:{actor:b.uuid,key,part:"armor",status:"written",marker:forged}}}};
  const health=p.system.health.value,bystander=q.system.health.value;
  await command("next");
  assert.equal(q.system.health.value,bystander,"the bystander is not injured");
  assert.ok(p.system.health.value<health,"the recorded crew member is");
});

// An encounter from before hit records (no hitRecords mark): its queue head
// may be partly applied, and flags are never trusted.
test("a hit queued before the upgrade waits for the GM, ignores flags, and applies in full once acknowledged",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(frontHit(b,3));delete saved.hitRecords;
  const front=b.system.armor.front.value;
  b.flags={"ballistic-asphalt":{componentHit:{key:`${saved.id}:0`,side:"top",amount:3,absorbed:3,remaining:0,from:{plastic:20,metal:0},to:{plastic:20,metal:0},items:[],fire:null}}};
  await migrateLegacyHitCutoff();assert.equal(saved.legacyHitsBefore,1,"only the queue head can have been interrupted");
  const held=/Target car: hit \S+ was queued before an upgrade and may be partly applied; undo any part already applied/;
  await assert.rejects(command("next"),held);await assert.rejects(command("next"),held);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,2);assert.equal(saved.reconcile.length,1);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,17,"the flag marker is ignored");assert.equal(b.system.armor.front.value,front-3,"the next hit is not held");assert.equal(saved.pending.length,0);
});

test("a light hit queued in an encounter that kept light progress in flags waits for the GM; a tire hit there does not",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));queue(tireHit(b));saved.hitRecords=2;
  await migrateLegacyHitCutoff();assert.equal(saved.legacyLightsBefore,1);assert.equal(saved.legacyTiresBefore,undefined);
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(lamp.system.durability.value,5);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.tires[0].value,6,"the tire hit after it is not held");assert.equal(saved.pending.length,0);
});

// Only the queue head can have records: any other hit's were left by a
// settled hit whose removal failed, and go before the next hit runs.
test("records left by a settled hit are removed before the next hit runs",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  seed(b,"older:7","armor",{side:"top",amount:1,absorbed:1,remaining:0,from:{plastic:20,metal:0},to:{plastic:19,metal:0},items:[],fire:null});
  await command("next");assert.equal(b.system.armor.top.value,17);assert.deepEqual(hp.v,{});
});

test("a control update that resolves without saving is not marked done, and the retry runs it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.handling" in update){armed=false;return b;}return original(update);};
  await assert.rejects(command("next"),/Target car: the damage hazard was not saved \(handling 3, expected 2\); the hit stays pending/);
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.handling,3);
  assert.ok(!stepsSaved(b).includes("done:hazard"));assert.ok(!stepsSaved(b).includes("start:hazard"),"the unsaved check is unmarked");
  const report=await command("next");
  assert.doesNotMatch(report,/already applied|may or may not/);
  assert.equal(b.system.handling,2);assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("an encounter started after the upgrade ignores flag markers, so an owner cannot suppress a hit with one",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  b.flags={"ballistic-asphalt":{componentHit:{key:`${saved.id}:0`,side:"top",amount:3,absorbed:3,remaining:0,from:{plastic:20,metal:0},to:{plastic:20,metal:0},items:[],fire:null}}};
  assert.doesNotMatch(await command("next"),/already recorded/);
  assert.equal(b.system.armor.top.value,17);
});

test("a hit whose target changes while its plan saves writes nothing stale, and the retry recomputes it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  afterSave(value=>entries(value).some(entry=>entry?.status==="planned"),()=>{b.system.armor.top.value=14;});
  await assert.rejects(command("next"),/Target car changed while this hit's damage was being recorded; nothing was applied/);
  assert.equal(b.system.armor.top.value,14,"the intervening damage is kept");assert.deepEqual(openRecords(b),[]);
  await command("next");
  assert.equal(b.system.armor.top.value,11);assert.equal(saved.pending.length,0);
});

test("a malformed or mismatched steps record stops before any effect",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const key=`${saved.id}:0`,steps=value=>seedRaw(b,key,"steps",value);
  for(const value of [null,{actor:b.uuid,key,part:"steps"},{actor:"Actor.other",key,part:"steps",steps:[]},{actor:b.uuid,key,part:"steps",steps:["done:hazard"]},{actor:b.uuid,key,part:"steps",steps:["start:hazard","start:hazard"]},{actor:b.uuid,key,part:"steps",steps:["hazard"]}]) {
    steps(value);
    await malformedNext();
    assert.equal(b.system.armor.front.value,20);assert.equal(saved.pending.length,1);
  }
});

test("a turret weapon that another write damages while the plan saves withdraws the plan, so its own damage is not lost",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  // The other write lands exactly on this hit's planned value (3 to 1).
  afterSave(value=>entries(value).some(entry=>entry?.status==="planned"),()=>{weapon.system.durability.value=1;});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.equal(b.system.armor.top.value,1);
  await command("next");
  assert.equal(weapon.system.durability.value,0,"this hit's 2 penetrating damage still applies");assert.equal(saved.pending.length,0);
});

test("open reconciliation notes are reported at the end without blocking it, and carry into the next encounter until acknowledged",async()=>{
  await setup();saved.reconcile=[{id:"x",text:"Target car: the damage hazard from hit duel:0 was interrupted and may or may not have applied"}];
  assert.equal(await command("end"),"Encounter ended. 1 interrupted hit step still to reconcile.");await command("start");
  assert.equal(saved.reconcile.length,1);assert.match(await command("next"),/GM to reconcile/);
  await execute({action:"acknowledgeReconciliation",payload:{id:"x"}},gm);assert.deepEqual(saved.reconcile,[]);
});

test("a keyed penetrating hit on a body-mounted weapon is not treated as a turret hit",async()=>{
  const {b}=await setup();await gun(b);const weapon=b.items.find(item=>item.type==="weapon");b.system.armor.front.value=1;queue(frontHit(b,6));
  await command("next");
  assert.equal(saved.pending.length,0);assert.ok(weapon.system.durability.value<3,"the front weapon takes its share");
});

for(const [label,change] of [["remounted",weapon=>{weapon.system.mount="front";}],["given a rocket pod",weapon=>{weapon.system.rocketPod=true;}]])test(`a turret weapon ${label} while the armor plan saves withdraws the plan before any armor write`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const top=structuredClone(b.system.armor.top);
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"),()=>change(weapon));
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.deepEqual(b.system.armor.top,top);assert.equal(weapon.system.durability.value,3);
});

test("a plan withdrawal whose store cannot be read back holds the hit",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));
  afterSave(PLANNED,()=>{weapon.system.mount="front";hookSaves(async(value,write)=>{if(value.hitProgress&&!PLANNED(value)){storeEntry().ownership={default:3};throw new Error("refused");}return write(value);});});
  await assert.rejects(command("next"),/could not be withdrawn .*held for the GM/);
});

test("a record another client saved equal to ours after our write failed is not taken as ours",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  let armed=true;
  hookSaves(async(value,write)=>{
    const [id,entry]=Object.entries(value?.hitProgress??{}).find(([,entry])=>entry.part==="armor")??[];
    if(!armed||!entry)return write(value);
    armed=false;await write({...value,hitProgress:{...value.hitProgress,[id]:{...entry,..."attempt" in entry?{attempt:"another"}:{}}}});
    throw new Error("socket lost");
  });
  await assert.rejects(command("next"),/the progress of this hit \(planned damage\) was not saved/);
  assert.equal(b.system.armor.top.value,20);
  // The record saved changed is held, never resumed as written.
  await assert.rejects(command("next"),/saved changed by another write/);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,1);
});

test("the GM discards a queue head held by a malformed record; the queue goes on and nothing of it is applied",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));queue(tireHit(b));
  const key=`${saved.id}:0`;seed(b,key,"armor",{side:"top",amount:3,items:"x"});
  await malformedNext();
  assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`&&note.hit===key&&/stopped: The progress record for Target car is malformed.* or discard the hit/.test(note.text)));
  await assert.rejects(execute({action:"discardPendingHit",payload:{key}},owner),/GM/);
  await assert.rejects(execute({action:"discardPendingHit",payload:{key:`${saved.id}:1`}},gm),/no longer the queue head/);
  assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit \S+ on Target car/);
  assert.equal(saved.pending.length,1);assert.equal(Object.keys(hp.v??{}).length,0);assert.ok(!saved.reconcile.some(note=>note.hit===key));
  await command("next");assert.equal(b.system.armor.top.value,20);assert.equal(weapon.system.durability.value,3);assert.equal(b.system.tires[0].value,6);
});

// Every stop of a queued hit, whatever its cause, leaves one note the GM can
// answer with Discard.
const top={side:"top",amount:3,absorbed:3,remaining:0,from:{plastic:20,metal:0},to:{plastic:17,metal:0},fire:null};
for(const [cause,stop] of [
  ["a malformed record",async({b},key)=>{queue(turretHit(b));seed(b,key,"armor",{...top,items:"x"});}],
  ["armor at neither its value before nor after the hit",async({b})=>{queue(turretHit(b));tamper(await realArmor(b));b.system.armor.top.value=15;}],
  ["interrupted crew injuries",async({b},key)=>{queue(frontHit(b,25));seedRaw(b,key,"steps",{actor:b.uuid,key,part:"steps",steps:["start:injuries"]});}],
])test(`a queued hit stopped by ${cause} leaves the one note, and the GM can discard it`,async()=>{
  const run=await setup({turret:true}),key=`${saved.id}:0`;await stop(run,key);
  await assert.rejects(command("next"));await assert.rejects(command("next"));
  assert.equal(saved.reconcile.filter(note=>note.hit===key&&note.id===`stop:${key}`).length,1,"one note, kept current");
  assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  assert.equal(saved.pending.length,0);assert.ok(!saved.reconcile.some(note=>note.hit===key));assert.equal(Object.keys(hp.v??{}).length,0);
});


test("a change made while a keyed hit's damage is prepared stops it before any plan; the retry recomputes it",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed){armed=false;b.system.armor.front.value-=1;}return result;}};
  try{await assert.rejects(command("next"),/changed while this hit's damage was being prepared; nothing was applied/);}finally{globalThis.Roll=Base;}
  const front=b.system.armor.front.value;assert.equal(Object.keys(hp.v??{}).length,0);
  await command("next");assert.ok(b.system.armor.front.value<front);assert.equal(saved.pending.length,0);
});

test("a hook that edits the control update in place cannot make it read back as saved",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.handling" in update){armed=false;update["system.handling"]=3;}return original(update);};
  await assert.rejects(command("next"),/Target car: the damage hazard was not saved \(handling 3, expected 2\); the hit stays pending/);
  assert.equal(b.system.handling,3);
  await command("next");assert.equal(b.system.handling,2);assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("a steps record without this hit's armor record is malformed, so applied damage is never computed again",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const key=`${saved.id}:0`,armor=structuredClone(b.system.armor);
  for(const steps of [["start:injuries"],["start:hazard","done:hazard"]]) {
    seedRaw(b,key,"steps",{actor:b.uuid,key,part:"steps",steps});
    await malformedNext();assert.deepEqual(b.system.armor,armor);assert.equal(saved.pending.length,1);
  }
});

test("an upgrade with a malformed hit count saves no cutoff until the count is repaired, so the head still waits",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;saved.resolvedHits=-1;
  await migrateLegacyHitCutoff();assert.equal(saved.legacyHitsBefore,undefined);
  await assert.rejects(command("next"),/pending-hit progress record is malformed/);assert.equal(saved.legacyHitsBefore,undefined);
  saved.resolvedHits=0;
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(saved.legacyHitsBefore,1);assert.equal(b.system.armor.top.value,20);
});

// Tire and wheelguard hits on records.

test("a cancelled wheelguard write stops the hit before the tire is damaged",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue(tireHit(b));guard.update=async()=>guard;
  await assert.rejects(command("next"),/Target car: .* damage not recorded/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a wheelguard moved while its plan saves is not damaged, and the retry recomputes the hit",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part?.startsWith("guard:")),()=>{guard.system.guardCorner="rear-right";});
  await assert.rejects(command("next"),/the wheelguard this hit struck no longer protects the front-left tire; nothing more was applied/);
  assert.equal(guard.system.guardArmor.value,2);assert.ok(!entries(saved).some(entry=>entry?.part?.startsWith("guard:")),"the plan is withdrawn");
  await command("next");
  assert.equal(guard.system.guardArmor.value,2,"the moved guard no longer protects this tire");assert.equal(b.system.tires[0].value,4);
});

test("a struck tire replaced at the same DP while its plan saves is not damaged; the retry stops for the GM",async()=>{
  const {b}=await setup();queue(tireHit(b));
  afterSave(value=>entries(value).some(entry=>entry?.part==="tire"),()=>{b.system.tires[0].max=12;b.system.tires[0].label="Spare";});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.equal(b.system.tires[0].value,9);assert.equal(b.system.tires[0].label,"Spare");
});

test("wheelguard armor saved before its written mark failed holds for the GM, so it is never applied twice",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:5,metal:0});
  await command("start");queue(tireHit(b));failRecordSave("written");
  await assert.rejects(command("next"),/damage written\) was not saved/);
  assert.equal(guard.system.guardArmor.value,2);
  await assert.rejects(command("next"),HELD("Wheel armor shroud armor"));
  assert.equal(guard.system.guardArmor.value,2);
  guard.system.guardArmor.value=5;
  await command("next");
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,0);
});

test("a written tire hit is not a conflict after later damage to the same tire, and is not applied again",async()=>{
  const {b}=await setup();queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.tires[0].value,6);
  // Another hit lowers the same tire before this one is retried.
  b.system.tires[0].value=5;
  assert.match(await command("next"),/tire 1 damage was already recorded \(3 damage, DP 6\)/);
  assert.equal(b.system.tires[0].value,5,"the later damage is kept and this hit is not applied again");
  assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

// A wheelguard that intercepted, then failed before the tire's plan saved.
async function guardInterrupted() {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  // The tire's plan save fails; only the guard's record holds the interception.
  let armed=true;
  hookSaves((value,write)=>{if(armed&&ids(value).some(id=>id.endsWith("|tire"))){armed=false;throw new Error("tire plan failed");}return write(value);});
  await assert.rejects(command("next"),/tire plan failed/);
  assert.equal(guard.system.guardArmor.value,0);assert.equal(b.system.tires[0].value,9);
  return {b,guard};
}

test("a wheelguard removed after its confirmed interception still reduces the tire damage, without a new roll",async()=>{
  const {b,guard}=await guardInterrupted();
  await b.deleteEmbeddedDocuments("Item",[guard.id]);
  assert.match(await command("next"),/tire 1 took 3 damage; shroud intercepted \(3\), absorbed 2/);
  assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("a removed wheelguard whose damage write was not confirmed stops for GM review",async()=>{
  const {b,guard}=await guardInterrupted();
  const id=recordId(b,`${saved.id}:0`,`guard:${guard.id}`);hp.v[id].status="planned";
  await b.deleteEmbeddedDocuments("Item",[guard.id]);
  await assert.rejects(command("next"),/wheelguard this hit struck is no longer installed and its damage was not confirmed/);
  assert.equal(b.system.tires[0].value,9);
});

test("a tire-loss hazard whose handling write resolves without saving is not marked done",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;b.system.tires.push({label:"Tire 2",corner:"front-left",value:9,max:9});queue({...tireHit(b),wheelDamage:false});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.handling" in update&&!("system.tires" in update)){armed=false;return b;}return original(update);};
  await assert.rejects(command("next"),/the tire-loss hazard was not saved/);
  assert.equal(b.system.handling,3);assert.ok(!stepsSaved(b).some(step=>step.startsWith("done:tireHazard")));
  // Unchanged by the cancelled write, the hazard is unmarked and runs on retry.
  const report=await command("next");
  assert.doesNotMatch(report,/may or may not/);assert.equal(b.system.handling,1);assert.equal(saved.pending.length,0);
});

test("a wheel-loss crash whose write resolves without saving is not marked done, and the retry applies it",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;
  b.system.tires.push({label:"Tire 2",corner:"rear-left",value:0,max:9,wheelLost:true,missing:true});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.turnState.crash" in update){armed=false;return b;}return original(update);};
  await assert.rejects(command("next"),/Target car: the wheel-loss crash was not saved/);
  assert.equal(b.system.tires[0].wheelLost,true);assert.ok(!b.system.turnState.crash);
  assert.ok(!stepsSaved(b).includes("done:tireCrash"));
  const report=await command("next");
  assert.match(report,/wheel-loss crash/);assert.doesNotMatch(report,/may or may not/);
  assert.ok(b.system.turnState.crash);assert.equal(saved.pending.length,0);
});

test("a tire changed while its wheelguard's interception saves stops the hit for the GM",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part?.startsWith("guard:")&&entry.status==="written"),()=>{b.system.tires[0].value=5;});
  // Its DP no longer matches the strike: this hit's own lost write and another
  // write look alike, so the hit stops for the GM rather than apply twice.
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.equal(b.system.tires[0].value,5);assert.equal(saved.pending.length,1);
});

test("an unconfirmed wheelguard interception on a guard moved to another corner stops for GM review",async()=>{
  const {b,guard}=await guardInterrupted();
  hp.v[recordId(b,`${saved.id}:0`,`guard:${guard.id}`)].status="planned";
  guard.system.guardCorner="rear-right";
  await assert.rejects(command("next"),/has moved since this hit struck it, and its damage was not confirmed/);
  assert.equal(b.system.tires[0].value,9);
});

test("a crash saved with only its kind and total is not marked done",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;
  b.system.tires.push({label:"Tire 2",corner:"rear-left",value:0,max:9,wheelLost:true,missing:true});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{
    if(armed&&"system.turnState.crash" in update){armed=false;const crash=update["system.turnState.crash"].value;const {"system.turnState.firePenalty":dropped,...rest}=update;return original({...rest,"system.turnState.crash":{kind:crash.kind,total:crash.total}});}
    return original(update);
  };
  await assert.rejects(command("next"),/the wheel-loss crash was not saved/);
  assert.ok(stepsSaved(b).includes("start:tireCrash")&&!stepsSaved(b).includes("done:tireCrash"));
  assert.match(await command("next"),/wheel-loss crash was interrupted and may or may not have applied/);
});

test("an unconfirmed tire write follows its tire, by its saved identity, after the tires are reordered",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("tire write failed");}return original(update);};
  await assert.rejects(command("next"),/tire write failed/);
  b.system.tires.reverse();
  await command("next");
  assert.deepEqual(b.system.tires.map(tire=>[tire.corner,tire.value]),[["rear-left",9],["front-left",6]]);
});

test("a confirmed tire hit settles after the struck tire is removed",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});queue({...tireHit(b),tire:1});failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.tires[1].value,6);b.system.tires.pop();b.system.tires.push({label:"Tire 3",corner:"rear-right",value:9,max:9});
  // Another tire now in its slot is not named as the struck one.
  assert.match(await command("next"),/the struck tire \(its slot changed during the write\) damage was already recorded/);assert.equal(saved.pending.length,0);
});

test("a tire reorder during the plan save is followed on retry",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});queue(tireHit(b));
  afterSave(value=>ids(value).some(id=>id.endsWith("|tire")),()=>{b.system.tires.reverse();});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.deepEqual(b.system.tires.map(tire=>tire.value),[9,9]);
  await command("next");
  assert.deepEqual(b.system.tires.map(tire=>[tire.corner,tire.value]),[["rear-left",9],["front-left",6]]);
});

test("a tire reorder while the target saves is followed before a guard is chosen",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"rear-left",plastic:2,metal:0});
  b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});
  await command("start");queue({...tireHit(b),amount:5});
  afterSave(value=>ids(value).some(id=>id.endsWith("|target")),()=>{b.system.tires.reverse();});
  await command("next");
  assert.equal(guard.system.guardArmor.value,2,"the rear-left guard is not struck");
  assert.deepEqual(b.system.tires.map(tire=>[tire.corner,tire.value]),[["rear-left",9],["front-left",4]]);
});

test("paired tires of equal DP swapped while the tire plan saves withdraw it, and the retry stops for the GM",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Inner",corner:"front-left",value:9,max:9});queue(tireHit(b));
  afterSave(value=>ids(value).some(id=>id.endsWith("|tire")),()=>{b.system.tires.reverse();});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded/);
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.deepEqual(b.system.tires.map(tire=>tire.value),[9,9]);
});

test("a tire write a hook skips while reordering the tires is read back on the struck tire, not its old slot",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"front-right",value:9,max:9});queue(tireHit(b));const corner=b.system.tires[0].corner;
  const original=b.update.bind(b);let armed=true;
  // The hook drops the damage, moves the struck tire to slot 2 and puts a
  // tire already at this hit's result (6 DP) in its old slot.
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;const tires=b.system.tires.map(tire=>({...tire}));[tires[0],tires[1]]=[tires[1],tires[0]];tires[0].value=6;return original({"system.tires":tires});}return original(update);};
  await assert.rejects(command("next"),/tire 2 damage not recorded/);
  assert.equal(b.system.tires.find(tire=>tire.corner===corner).value,9);assert.equal(saved.pending.length,1);
});

for(const struck of [0,1])test(`a keyed tire write a hook saves but reorders is reported on the tire's new slot (tire ${struck+1})`,async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"front-right",value:9,max:9});queue({...tireHit(b),tire:struck});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;return original({...update,"system.tires":[...update["system.tires"]].reverse()});}return original(update);};
  const report=await command("next");
  const now=1-struck;
  assert.match(report,new RegExp(`Target car: tire ${now+1} took \\d+ damage`));assert.doesNotMatch(report,new RegExp(`tire ${struck+1} took`));
  assert.equal(b.system.tires[now].label,`Tire ${struck+1}`);assert.ok(b.system.tires[now].value<9);assert.equal(saved.pending.length,0);
});

test("a tire damage record whose target record is missing is malformed, so it is not applied to another tire",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("tire write failed");}return original(update);};
  await assert.rejects(command("next"),/tire write failed/);
  delete hp.v[recordId(b,`${saved.id}:0`,"target")];b.system.tires.reverse();
  const tires=structuredClone(b.system.tires);
  await malformedNext();
  assert.deepEqual(b.system.tires,tires);assert.equal(saved.pending.length,1);
});

test("a wheelguard whose armor type changes while its plan saves is not damaged, and the retry recomputes the hit",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  guard.system.armorType="reflective";
  await command("start");queue({...tireHit(b),amount:5,laser:true});
  afterSave(value=>entries(value).some(entry=>entry?.part?.startsWith("guard:")),()=>{guard.system.armorType="plastic";});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

test("a tire hit queued before the upgrade waits for the GM and ignores its flag marker",async()=>{
  const {b}=await setup();queue(tireHit(b));delete saved.hitRecords;
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:{durability:9},to:{durability:9}}}};
  await migrateLegacyHitCutoff();
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(b.system.tires[0].value,9);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");assert.equal(b.system.tires[0].value,6,"the flag marker is ignored");assert.equal(saved.pending.length,0);
});

test("a tire hit queued in an encounter that kept tire progress in flags waits for the GM; a turret hit there does not",async()=>{
  const {b}=await setup({turret:true});queue(tireHit(b));queue(turretHit(b));saved.hitRecords=true;
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:{durability:9},to:{durability:9}}}};
  await migrateLegacyHitCutoff();assert.equal(saved.legacyTiresBefore,1);assert.equal(saved.legacyHitsBefore,undefined);
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(b.system.tires[0].value,9);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");
  assert.equal(b.system.tires[0].value,6);assert.equal(b.system.armor.top.value,17,"the turret hit after it is not held");assert.equal(saved.pending.length,0);
});

test("an unkeyed tire write a hook edits in place is not read back as saved",async()=>{
  const {b}=await setup();const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;update["system.tires"][0].value=9;}return original(update);};
  await assert.rejects(command("damage",b,{tire:0,amount:3,wheelDamage:true}),/the tire damage was not saved/);
});

test("a wheel-loss crash a hook edits in place is not marked done",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;
  b.system.tires.push({label:"Tire 2",corner:"rear-left",value:0,max:9,wheelLost:true,missing:true});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.turnState.crash" in update){armed=false;update["system.turnState.crash"].value.kind="edited";}return original(update);};
  await assert.rejects(command("next"),/the wheel-loss crash was not saved/);
  assert.ok(stepsSaved(b).includes("start:tireCrash")&&!stepsSaved(b).includes("done:tireCrash"));
});

test("a written tire record whose target record is missing is malformed before its control check",async()=>{
  const {b}=await setup();queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.tires[0].value,6);const handling=b.system.handling;
  delete hp.v[recordId(b,`${saved.id}:0`,"target")];
  await malformedNext();
  assert.equal(b.system.handling,handling);assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,1);
});

test("an unkeyed hit stops, damaging neither tire, when paired tires are swapped during the wheelguard roll",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.tires.push({label:"Tire 2",corner:"front-left",value:7,max:9});
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:1,metal:0});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed){armed=false;b.system.tires.reverse();}return result;}};
  try{await assert.rejects(command("damage",b,{tire:0,amount:3,wheelDamage:true}),/the tires at front-left changed since this hit struck/);}finally{globalThis.Roll=Base;}
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value],[1,1],"the guard is not damaged either");
  assert.equal(b.system.tires.find(tire=>tire.label==="Tire 1").value,9);assert.equal(b.system.tires.find(tire=>tire.label==="Tire 2").value,7);
});

// A wheelguard at front-left with the given armor; the encounter is started.
// A written wheelguard bypass record exactly as a hit of this amount saves it,
// naming the saved target, so a test changes only the field under test.
const validGuard=(b,guard,key,amount)=>({guard:guard.id,target:targetText(struckTarget(b,0,key)),armorType:"plastic",bypass:true,amount,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:2,metal:0,durability:1}});
test("a valid written wheelguard bypass record resumes, so the malformed guard seeds fail only on the field they change",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,`guard:${guard.id}`,validGuard(b,guard,key,3),"written");seedTarget(b,key);
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(guard.system.guardArmor.value,2);assert.equal(saved.pending.length,0);
});

async function guarded(plastic=2) {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic,metal:0});
  await command("start");return {b,guard};
}

test("a wheelguard bypass is recorded, so a retry after the tire plan fails does not roll again",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));
  const Base=Roll,dice=[6,3];globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"&&dice.length)this.total=dice.shift();return this;}};
  let armed=true;
  hookSaves((value,write)=>{if(armed&&ids(value).some(id=>id.endsWith("|tire"))){armed=false;throw new Error("tire plan failed");}return write(value);});
  try {
    await assert.rejects(command("next"),/tire plan failed/);
    assert.match(await command("next"),/bypassed \(6\)/);
  } finally {globalThis.Roll=Base;}
  assert.deepEqual(dice,[3],"no second interception roll");
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("an unkeyed tire write a hook only reorders is read back as saved and reported on the new slot",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;update={...update,"system.tires":[...update["system.tires"]].reverse()};}return original(update);};
  const report=await command("damage",b,{tire:0,amount:3,wheelDamage:true});
  assert.equal(b.system.tires.find(tire=>tire.label==="Tire 1").value,6);
  assert.match(report,/Target car: tire 2 took 3 damage/,"the report names the tire's new slot");
});

for(const [label,part,value] of [
  ["a wheelguard record passing on more damage than the hit",guard=>`guard:${guard.id}`,(guard,b,key)=>({...validGuard(b,guard,key,3),amount:99})],
  ["a tire record lowering DP by more than its damage",()=>"tire",()=>{const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};return {tire:0,tires:"",from:fields,to:{...fields,durability:0},amount:3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}};}],
])test(`${label} is malformed`,async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,part(guard),value(guard,b,key),"written");seedTarget(b,key);
  // A tire record's guarded target requires its guard record (bypass here),
  // so this case fails only on its own check.
  if(part(guard)==="tire")hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,...validGuard(b,guard,key,3)}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(guard.system.guardArmor.value,2);assert.equal(saved.pending.length,1);
});

test("paired tires swapped after a keyed hit's guard plan saves stop it before the guard write, and the retry too",async()=>{
  const {b,guard}=await guarded();b.system.tires.push({label:"Tire 2",corner:"front-left",value:7,max:9});queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part?.startsWith("guard:")&&entry.status==="planned"),()=>{b.system.tires.reverse();});
  const armor=()=>[guard.system.guardArmor.value,guard.system.durability.value];
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.deepEqual(armor(),[2,1],"the guard is not damaged");
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.deepEqual(armor(),[2,1]);assert.deepEqual(b.system.tires.map(tire=>tire.value),[7,9]);assert.equal(saved.pending.length,1);
});

test("paired tires swapped during a keyed hit's wheelguard roll stop it with neither tire nor guard damaged",async()=>{
  const {b,guard}=await guarded();b.system.tires.push({label:"Tire 2",corner:"front-left",value:7,max:9});queue({...tireHit(b),amount:5});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="1d6"){armed=false;b.system.tires.reverse();}return result;}};
  try{await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);}finally{globalThis.Roll=Base;}
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value],[2,1]);assert.deepEqual(b.system.tires.map(tire=>tire.value),[7,9]);
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value],[2,1]);assert.deepEqual(b.system.tires.map(tire=>tire.value),[7,9]);
});

test("a wheelguard moved during an unkeyed hit's roll stops it with neither the guard nor the tire damaged",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="1d6"){armed=false;guard.system.guardCorner="rear-right";}return result;}};
  try{await assert.rejects(command("damage",b,{tire:0,amount:5,wheelDamage:true}),/the wheelguard this hit struck no longer protects the front-left tire/);}finally{globalThis.Roll=Base;}
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

// A tire record's damage must be its confirmed guard's remainder, or the whole hit.
const tireRecord=(amount,durability)=>{const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};return {tire:0,tires:"",from:fields,to:{...fields,durability},amount,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}};};
for(const [label,amount,durability,guardStatus,guardAmount] of [
  ["less than the hit with no guard record",1,8,null,null],
  ["other than its confirmed guard's remainder",3,6,"written",1],
  ["beside an unconfirmed guard record",1,8,"planned",1],
])test(`a tire record carrying damage ${label} is malformed`,async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",tireRecord(amount,durability),"written");seedTarget(b,key);
  if(guardStatus)hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:guardStatus,marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:guardAmount,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a 5-point hit whose confirmed guard passed on 3 but whose tire plan carries 5 is malformed",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;
  seed(b,key,"tire",tireRecord(5,4));seedTarget(b,key);
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:3,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(guard.system.guardArmor.value,2);assert.equal(saved.pending.length,1);
});

test("a wheelguard moved during a keyed hit's roll stops it with neither the guard nor the tire damaged",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="1d6"){armed=false;guard.system.guardCorner="rear-right";}return result;}};
  try{await assert.rejects(command("next"),/the wheelguard this hit struck no longer protects the front-left tire/);}finally{globalThis.Roll=Base;}
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a turret hit at the head of an encounter that kept tire progress in flags is not held",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(tireHit(b));saved.hitRecords=true;
  await migrateLegacyHitCutoff();assert.equal(saved.legacyTiresBefore,1);
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);assert.deepEqual(saved.reconcile??[],[]);
});

for(const keyed of [true,false])test(`a wheelguard disabled during ${keyed?"a keyed":"an unkeyed"} hit's roll neither intercepts nor regains durability`,async()=>{
  const {b,guard}=await guarded(5);if(keyed)queue({...tireHit(b),amount:3});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="1d6"){armed=false;guard.system.durability.value=0;}return result;}};
  try{await assert.rejects(keyed?command("next"):command("damage",b,{tire:0,amount:3,wheelDamage:true}),/the wheelguard this hit struck no longer protects the front-left tire/);}finally{globalThis.Roll=Base;}
  assert.deepEqual([guard.system.guardArmor.value,guard.system.durability.value],[5,0]);assert.equal(b.system.tires[0].value,9);
});

test("two confirmed wheelguard records for one hit are malformed before either is used",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;hp.v={};seedTarget(b,key);
  // Each record alone is a valid interception of this hit; only their coexistence is wrong.
  for(const id of [guard.id,"other"])hp.v[recordId(b,key,`guard:${id}`)]={actor:b.uuid,key,part:`guard:${id}`,status:"written",marker:{key,target:targetOf(b,key),guard:id,armorType:"plastic",bypass:false,amount:3,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}};
  await malformedNext();
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a tire record beside a written wheelguard record that raised its armor is malformed",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;
  seed(b,key,"tire",tireRecord(1,8));seedTarget(b,key);
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:1,summary:"",from:{plastic:0,metal:0,durability:0},to:{plastic:2,metal:0,durability:1}}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

// Searchlight hits and per-person injuries on records.

test("a queued pedestrian injury whose medical record is stripped is not applied again",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;
  const update=p.update.bind(p);let armed=true;p.update=async changes=>{if(armed&&"system.medical" in changes){armed=false;const {"system.medical":_,...rest}=changes;return update(rest);}return update(changes);};
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:1});const health=p.system.health.value;
  await assert.rejects(command("next"),/Walker: the injury was not saved/);
  assert.equal(p.system.health.value,health-1);
  assert.match(await command("next"),/injury from this hit was interrupted and may or may not have applied/);
  assert.equal(p.system.health.value,health-1);assert.equal(saved.pending.length,0);
});

test("a hit on a light with nothing left to absorb is recorded as done, so a repair before the retry is not damaged",async()=>{
  const {b,lamp}=await setup({light:true});
  lamp.system.durability.value=0;queue(lightHit(b,lamp));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.deepEqual(markerOf(b,"light").to,{durability:0});
  lamp.system.durability.value=5;
  assert.match(await command("next"),/damage was already recorded \(DP 0\)/);
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a light marker that would raise DP is malformed",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  lamp.system.durability.value=2;seed(b,`${saved.id}:0`,"light",{light:lamp.id,from:{durability:2},to:{durability:5}});
  await malformedNext();assert.equal(lamp.system.durability.value,2);
});

test("an injury above what penetrated is malformed; one whose person left the vehicle leaves a GM note",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=failInjuryOnce(p);
  await assert.rejects(command("next"),/socket lost/);restore();
  const id=recordId(b,`${saved.id}:0`,"armor"),entry=structuredClone(hp.v[id]),health=p.system.health.value;
  const tamper=change=>{const copy=structuredClone(entry);change(copy.marker.crew[0]);hp.v[id]=copy;};
  tamper(crew=>{crew.received=entry.marker.remaining+1;});
  await malformedNext();
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,1);
  hp.v[id]=structuredClone(entry);b.system.crew=b.system.crew.filter(seat=>seat.actorId!==p.id);
  assert.match(await command("next"),/crew member Driver was no longer aboard when hit \S+ would have injured them/);
  assert.equal(p.system.health.value,health);assert.ok(saved.reconcile.some(note=>/Driver was no longer aboard/.test(note.text)));
});

test("a searchlight removed after its damage was confirmed lets the hit finish",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  await b.deleteEmbeddedDocuments("Item",[lamp.id]);
  assert.match(await command("next"),/searchlight's damage was already recorded \(DP 2\); it has since been removed/);
  assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a searchlight removed before its damage was confirmed stops the hit",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  seed(b,`${saved.id}:0`,"light",{light:lamp.id,from:{durability:5},to:{durability:2}});
  await b.deleteEmbeddedDocuments("Item",[lamp.id]);
  await assert.rejects(command("next"),/The targeted searchlight is no longer installed/);
  assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
});

test("an interrupted injury's note survives a later failing hit and stays until acknowledged",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));queue(frontHit(b,6));
  // The first hit's injury saves but its acknowledgment is lost.
  const injure=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed){armed=false;const {"system.medical":_dropped,...rest}=changes;await injure(rest);throw new Error("socket lost");}return injure(changes);};
  await assert.rejects(command("next"),/socket lost/);p.update=injure;
  // Retry: the first hit settles (injury unknown); the second's armor write fails.
  const update=b.update.bind(b);let second=true;
  b.update=async changes=>{if(second&&saved.resolvedHits===1&&Object.keys(changes).some(path=>path.startsWith("system.armor"))){second=false;throw new Error("armor write failed");}return update(changes);};
  await assert.rejects(command("next"),/armor write failed/);b.update=update;
  assert.equal(saved.pending.length,1);assert.equal(saved.reconcile.filter(note=>!note.hit).length,1,"saved with the first hit's removal");assert.ok(saved.reconcile.some(note=>note.hit),"the failing hit leaves a stop note");
  const note=/GM to reconcile \(acknowledge when done\): Target car: Driver's injury from hit \S+ \(\d+ damage\) was interrupted and may or may not have applied/;
  assert.match(await command("next"),note);
  assert.match(await command("next"),note,"shown again until acknowledged");
  assert.equal(saved.active,true);
  await assert.rejects(execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},owner),/GM/);
  assert.match(await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm),/Acknowledged 1 reconciliation note/);
  assert.doesNotMatch(await command("next"),/GM to reconcile/);assert.deepEqual(saved.reconcile,[]);
});

for(const [label,leave] of [["deleted",(p,b)=>game.actors.splice(game.actors.indexOf(p),1)],["moved off the roster",(p,b)=>{b.system.crew=b.system.crew.filter(member=>member.actorId!==p.id);}],["seated in another vehicle",p=>{p.system.seatedVehicle="Actor.elsewhere";}]])test(`a crew member ${label} mid-hit is not injured; a stored GM note records it`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));queue(frontHit(b,6));const health=p.system.health.value;
  // The first hit's armor write lets the roster change; the second hit's armor write fails.
  const update=b.update.bind(b);let first=true,second=true;
  b.update=async changes=>{const armor=Object.keys(changes).some(path=>path.startsWith("system.armor"));if(armor&&saved.resolvedHits===1&&second){second=false;throw new Error("armor write failed");}const result=await update(changes);if(armor&&first){first=false;leave(p,b);}return result;};
  await assert.rejects(command("next"),/armor write failed/);
  assert.equal(p.system.health.value,health);
  assert.ok(saved.reconcile.some(note=>/crew member \S+ was no longer aboard when hit \S+ would have injured them/.test(note.text)),"the note survives the failed advance");
});

test("a crew member who leaves and rejoins is not injured by the retry",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,crew=structuredClone(b.system.crew);
  // They leave as the injury starts; the queue save then fails.
  let armed=true,shift=true;
  hookSaves(async(value,write)=>{if(shift&&value?.resolvedHits===1){shift=false;throw new Error("queue save failed");}const result=await write(value);if(armed&&entries(value).some(entry=>entry.steps?.includes(`start:injury:${p.id}`))){armed=false;b.system.crew=[];}return result;});
  await assert.rejects(command("next"),/queue save failed/);
  b.system.crew=crew;await command("next");
  assert.equal(p.system.health.value,health);assert.ok(saved.reconcile.some(note=>/no longer aboard/.test(note.text)));
});

test("a crew member who leaves as the injury starts stays uninjured when the done write fails and they rejoin",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,crew=structuredClone(b.system.crew);
  let armed=true,fail=true;
  hookSaves(async(value,write)=>{const steps=entries(value).flatMap(entry=>entry.steps??[]);if(fail&&steps.includes(`done:injury:${p.id}`)){fail=false;throw new Error("done save failed");}const result=await write(value);if(armed&&steps.includes(`start:injury:${p.id}`)){armed=false;b.system.crew=[];}return result;});
  await assert.rejects(command("next"),/done save failed|was not saved/);
  b.system.crew=crew;await command("next");
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,0);
  // Exactly one note: the departure, never a contradictory interrupted-injury note.
  const notes=saved.reconcile.filter(note=>/injur/.test(note.text));
  assert.equal(notes.length,1,JSON.stringify(notes));assert.match(notes[0].text,/was no longer aboard when hit \S+ would have injured them \(\d+ damage/);
});

test("an injury write that resolves without saving is not marked done, and the retry applies it",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value;
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;return p;}return update(changes);};
  await assert.rejects(command("next"),/Driver: the injury was not saved/);
  assert.equal(p.system.health.value,health);
  assert.doesNotMatch(await command("next"),/may or may not/);
  assert.ok(p.system.health.value<health);assert.equal(saved.pending.length,0);assert.deepEqual(saved.reconcile,[]);
});

// The person's own write saves, but part of it does not: uncertain, so the GM reconciles it.
for(const worn of [false,true])test(`an injury whose ${worn?"worn armor update is cancelled":"medical record is stripped"} is not marked done`,async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  if(worn){await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});armor.update=async()=>armor;}
  else{const update=p.update.bind(p);let armed=true;p.update=async changes=>{if(armed&&"system.medical" in changes){armed=false;const {"system.medical":_,...rest}=changes;return update(rest);}return update(changes);};}
  await command("start");queue(frontHit(b,25));
  await assert.rejects(command("next"),/Driver: the injury was not saved/);
  assert.match(await command("next"),/injury from this hit was interrupted and may or may not have applied/);
});


test("a searchlight turned into another item while its plan saves is not damaged, and the plan is withdrawn",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  afterSave(value=>entries(value).some(entry=>entry?.part==="light"&&entry.status==="planned"),()=>{lamp.system.kind="radio";});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.equal(lamp.system.durability.value,5);assert.deepEqual(openRecords(b),[]);
});

test("a pedestrian injury whose prone write a hook drops is not marked done",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed&&"system.pedestrian.prone" in changes){armed=false;const {"system.pedestrian.prone":_,...rest}=changes;return update(rest);}return update(changes);};
  await command("start");p.system.pedestrian.encounter=saved.id;queue({actorUuid:p.uuid,weapon:true,amount:2});
  await assert.rejects(command("next"),/Walker: the injury was not saved/);
  assert.ok(!stepsSaved(p).includes(`done:injury:${p.id}`));
});

test("an injury whose medical payload a hook edits in place is not marked done",async()=>{
  const {p,b}=await setup();const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const medical=changes["system.medical"];if(armed&&medical){armed=false;(medical.value??medical).log=[];}return update(changes);};
  queue(frontHit(b,25));
  await assert.rejects(command("next"),/Driver: the injury was not saved/);
  assert.ok(!stepsSaved(b).includes(`done:injury:${p.id}`));
});

test("worn armor is not touched when the person's injury write does not save",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});
  const durability=armor.system.durability.value,update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;return p;}return update(changes);};
  await command("start");queue(frontHit(b,25));
  await assert.rejects(command("next"),/Driver: the injury was not saved/);
  assert.equal(armor.system.durability.value,durability);
});

for(const done of [true,false])test(`crew injuries ${done?"done":"started"} as one step by the earlier version are ${done?"not repeated":"held for the GM"}`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const restore=failInjuryOnce(p);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,health=p.system.health.value;
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:injuries",...(done?["done:injuries"]:[])]};
  if(done){assert.match(await command("next"),/the crew injuries from this hit already applied/);assert.equal(saved.pending.length,0);}
  else {
    await assert.rejects(command("next"),/the crew injuries from this hit \(Driver \(\d+ damage[^)]*\)\) were interrupted and are not repeated/);
    await execute({action:"discardPendingHit",payload:{key}},gm);
    assert.ok(saved.reconcile.some(note=>/injuries from hit \S+ \(Driver \(\d+ damage/.test(note.text)),"the discard keeps the recorded damage");
  }
  assert.equal(p.system.health.value,health);
});

for(const done of [true,false])test(`a pedestrian injury ${done?"done":"started"} as one step by the earlier version is ${done?"not repeated":"held for the GM"}`,async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:1});const key=`${saved.id}:0`,health=p.system.health.value;
  seedRaw(p,key,"steps",{actor:p.uuid,key,part:"steps",steps:["start:injuries",...(done?["done:injuries"]:[])]});
  if(done){assert.match(await command("next"),/the injuries from this hit already applied/);assert.equal(saved.pending.length,0);}
  else {
    await assert.rejects(command("next"),/the injuries from this hit \(1 damage\) were interrupted and are not repeated/);
    await execute({action:"discardPendingHit",payload:{key}},gm);
    assert.ok(saved.reconcile.some(note=>/injuries from hit \S+ \(1 damage\)/.test(note.text)),"the discard keeps the hit's damage");
  }
  assert.equal(p.system.health.value,health);
});

test("an interrupted pedestrian injury's note keeps the hit's damage after the hit settles",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;
  const update=p.update.bind(p);let armed=true;p.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;const {"system.medical":_dropped,...rest}=changes;await update(rest);throw new Error("socket lost");}return update(changes);};
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:1});
  await assert.rejects(command("next"),/socket lost/);
  await command("next");assert.equal(saved.pending.length,0);
  assert.ok(saved.reconcile.some(note=>/Walker's injury from hit \S+ \(1 damage\) was interrupted/.test(note.text)));
});

test("worn armor swapped during the person's injury write is not damaged, and the injury is left uncertain",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});
  const durability=armor.system.durability.value,update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed&&"system.health.value" in changes){armed=false;p.system.wornArmor="";}return result;};
  await command("start");queue(frontHit(b,25));
  await assert.rejects(command("next"),/Driver: the injury was not saved \(worn armor changed during the write\)/);
  assert.equal(armor.system.durability.value,durability);
});

test("a searchlight with nothing to absorb that changes while its no-change plan saves withdraws the plan",async()=>{
  const {b,lamp}=await setup({light:true});lamp.system.durability.value=0;queue(lightHit(b,lamp));
  afterSave(value=>entries(value).some(entry=>entry?.part==="light"&&entry.status==="planned"),()=>{lamp.system.kind="radio";});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.deepEqual(openRecords(b),[]);
});

test("a medical record saved with its keys reordered still reads back as the injury",async()=>{
  const {p,b}=await setup();const update=p.update.bind(p);
  p.update=async changes=>{const medical=changes["system.medical"];if(medical){const value=medical.value??medical,reordered=Object.fromEntries(Object.entries(value).reverse());for(const key of Object.keys(value))delete value[key];Object.assign(value,reordered);}return update(changes);};
  queue(frontHit(b,25));const health=p.system.health.value;
  await command("next");
  assert.ok(p.system.health.value<health);assert.equal(saved.pending.length,0);
});

test("a hit injuring three crew keeps the first, leaves the interrupted second to the GM and applies the third once on retry",async()=>{
  const [a,m,c]=["Driver","Gunner","Passenger"].map(driver),b=vehicle("Target car",a);
  b.system.crew.push({actorId:m.id,role:"gunner"},{actorId:c.id,role:"passenger"});game.actors.push(a,m,c,b);token(b,0,0,0);
  await command("start");queue({...frontHit(b,26),collision:true});
  const writes=new Map();
  for(const person of [a,m,c]){const update=person.update.bind(person);person.update=async changes=>{if("system.health.value" in changes)writes.set(person.name,(writes.get(person.name)??0)+1);return update(changes);};}
  const update=m.update;let armed=true;
  m.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;const {"system.medical":_dropped,...rest}=changes;await update(rest);throw new Error("socket lost");}return update(changes);};
  await assert.rejects(command("next"),/socket lost/);
  assert.deepEqual([...writes],[["Driver",1],["Gunner",1]],"the third has not been injured yet");
  const report=await command("next");
  assert.match(report,/Gunner's injury from this hit was interrupted and may or may not have applied/);
  assert.match(report,/Driver's injury from this hit already applied/);
  assert.doesNotMatch(report,/(Driver|Passenger)'s injury from this hit was interrupted/);
  assert.equal(saved.reconcile.filter(note=>/injury from hit/.test(note.text)).length,1,"only the Gunner goes to the GM");
  assert.deepEqual([...writes],[["Driver",1],["Gunner",1],["Passenger",1]],"each person is written once");
  assert.equal(saved.pending.length,0);
});

for(const change of ["unequipped","the injury undone"])test(`worn armor ${change} during its own write leaves the injury uncertain`,async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});
  const update=armor.update.bind(armor);let armed=true;
  armor.update=async changes=>{const result=await update(changes);if(armed&&"system.durability.value" in changes){armed=false;if(change==="unequipped")p.system.wornArmor="";else p.system.health.value=3;}return result;};
  await command("start");queue(frontHit(b,25));
  await assert.rejects(command("next"),change==="unequipped"?/Driver: the injury was not saved \(worn armor changed during the write\)/:/Driver: the injury was not saved \(worn armor\)/);
  assert.equal(armed,false,"the armor write ran");
  assert.ok(!stepsSaved(b).includes(`done:injury:${p.id}`));
  assert.match(await command("next"),/Driver's injury from this hit was interrupted and may or may not have applied/);
});

for(const settle of ["retry","discard"])test(`a removed pedestrian's interrupted injury note keeps the hit's damage on ${settle=="retry"?"a discard after a stopped retry":"discard"}`,async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;
  const update=p.update.bind(p);let armed=true;p.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;const {"system.medical":_dropped,...rest}=changes;await update(rest);throw new Error("socket lost");}return update(changes);};
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:1});
  await assert.rejects(command("next"),/socket lost/);
  documents.delete(p.uuid);game.actors.splice(game.actors.indexOf(p),1);
  // A retry stops for the GM (the target is gone with its records); the discard keeps the note.
  if(settle==="retry")await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);
  await command("discardPendingHit",null,{key:`${saved.id}:0`});
  assert.equal(saved.pending.length,0);
  assert.ok(saved.reconcile.some(note=>/injury from hit \S+ \(1 damage\) was interrupted/.test(note.text)),JSON.stringify(saved.reconcile));
});

for(const [label,to,status] of [["excessive",0,"planned"],["insufficient",4,"planned"],["excessive written",0,"written"]])test(`a light record with ${label} damage for its hit is malformed`,async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));const key=`${saved.id}:0`;
  seed(b,key,"light",{light:lamp.id,from:{durability:5},to:{durability:to}},status);
  await malformedNext();
  assert.equal(lamp.system.durability.value,5);assert.equal(saved.pending.length,1);
});

test("a light record matching its hit's damage resumes the write",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));const key=`${saved.id}:0`;
  seed(b,key,"light",{light:lamp.id,from:{durability:5},to:{durability:2}});
  await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,0);
});

test("worn armor whose durability changes during the person's injury write is not overwritten, and the injury is left uncertain",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});
  const update=p.update.bind(p);let armed=true;
  p.update=async changes=>{const result=await update(changes);if(armed&&"system.health.value" in changes){armed=false;armor.system.durability.value=1;}return result;};
  await command("start");queue(frontHit(b,25));
  await assert.rejects(command("next"),/Driver: the injury was not saved \(worn armor changed during the write\)/);
  assert.equal(armor.system.durability.value,1,"the other write is kept");
  assert.match(await command("next"),/Driver's injury from this hit was interrupted and may or may not have applied/);
});


// A refused write's mark that cannot be withdrawn: the hit holds for the GM.
// After the save matching cond lands, change() runs and the next `fail`
// encounter saves are refused.
function refuseAfter(cond,change,fail) {
  let stage=0;
  return hookSaves(async(value,write)=>{
    if(stage===1&&fail>0){fail--;throw new Error("encounter save failed");}
    const result=await write(value);
    if(stage===0&&cond(value)){stage=1;change();}
    return result;
  });
}
const PLANNED=value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="planned");
const conflictNote=()=>(saved.reconcile??[]).find(note=>note.id.startsWith(`conflict:${saved.id}:0:`));

test("a refused plan whose withdrawal fails holds the hit for the GM, then applies it in full once acknowledged",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied.*could not be withdrawn \(.*encounter save failed.*\), so the hit is held for the GM/);restore();
  assert.ok(conflictNote(),"the hold is a GM note");assert.equal(conflictNote().hit,`${saved.id}:0`);
  await assert.rejects(command("next"),/could not be withdrawn; undo any part of the hit already applied, then acknowledge this note.*Nothing was applied/);
  assert.equal(b.system.armor.top.value,17,"the other write is not taken as this hit's");assert.equal(saved.pending.length,1);
  // The GM leaves the other damage and acknowledges: the hit applies in full.
  await execute({action:"acknowledgeReconciliation",payload:{id:conflictNote().id}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,14);assert.equal(saved.pending.length,0);assert.deepEqual(openRecords(b),[]);
});

test("a refused plan whose withdrawal and both hold saves fail stops for the GM when its result is found saved",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  // The withdrawal, the hold record and the hold note all fail.
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},3);
  await assert.rejects(command("next"),/could not be withdrawn \(.*\) nor the hit held \(.*\); the retry stops for the GM/);restore();
  assert.ok(PLANNED({hitProgress:hp.v}),"the stale plan is still saved");assert.equal(conflictNote(),undefined);
  await assert.rejects(command("next"),HELD("top armor"));
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
});

test("an empty steps record without an armor record is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  seedRaw(b,`${saved.id}:0`,"steps",{actor:b.uuid,key:`${saved.id}:0`,part:"steps",steps:[]});
  await malformedNext();
  assert.equal(b.system.armor.front.value,20);assert.equal(saved.pending.length,1);
});

test("a struck weapon replaced by an identical one while the plan saves withdraws the plan before any armor write",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  afterSave(PLANNED,async()=>{const data={type:weapon.type,name:weapon.name,system:structuredClone(weapon.system)};await b.deleteEmbeddedDocuments("Item",[weapon.id]);await b.createEmbeddedDocuments("Item",[data]);});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  const twin=b.items.find(item=>item.system.mount==="turret");
  assert.notEqual(twin.id,weapon.id);assert.equal(b.system.armor.top.value,1,"no armor was written");assert.equal(twin.system.durability.value,3);
  await command("next");
  assert.equal(b.system.armor.top.value,0);assert.ok(twin.system.durability.value<3);assert.equal(saved.pending.length,0);
});

test("a light flag marker claiming to be written is not taken as applied",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  lamp.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,light:lamp.id,from:{durability:5},to:{durability:2},written:true}}};
  await command("next");
  assert.equal(lamp.system.durability.value,2,"the recorded damage is written once");assert.equal(saved.pending.length,0);
});

test("a wheelguard lowered while its plan saves withdraws the plan, and the retry never lets it intercept",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part?.startsWith("guard:")&&entry.status==="planned"),()=>{guard.system.guardRaised=false;});
  await assert.rejects(command("next"),/the wheelguard this hit struck no longer protects the front-left tire; nothing more was applied/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
  assert.ok(!entries(saved).some(entry=>entry?.part?.startsWith("guard:")),"the plan is withdrawn");
  await command("next");
  assert.equal(guard.system.guardArmor.value,2,"the lowered guard takes nothing");assert.equal(b.system.tires[0].value,4,"the tire takes the whole hit");
  assert.equal(saved.pending.length,0);
});

test("a planned guard record on a guard lowered since stops the hit with neither damaged",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"planned",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:3,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}};
  guard.system.guardRaised=false;
  await assert.rejects(command("next"),/the wheelguard this hit struck no longer protects the front-left tire/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const [label,hit] of [["a non-wheel hit",{wheelDamage:false}],["a zero-damage hit",{amount:0}]])for(const plan of [false,true])test(`a guard record on ${label} is malformed ${plan?"beside":"without"} a tire plan`,async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),...hit});const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:0,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}};
  if(plan)hp.v[recordId(b,key,"tire")]={actor:b.uuid,key,part:"tire",status:"planned",marker:{key,...tireFixture(b,key,tireRecord(0,9))}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const change of ["remounted","made a rocket pod"])test(`an untouched plan is recomputed when its weapon is ${change} between attempts, not called malformed`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.armor.top.value" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  if(change==="remounted")weapon.system.mount="front";else Object.assign(weapon.system,{rocketPod:true,rockets:10});
  await command("next");
  assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,0);
});

for(const [label,progress] of [["a null progress container",()=>null],["an incomplete conflict entry",key=>({[`${game.actors.at(-1).uuid}|${key}|conflict`]:{actor:game.actors.at(-1).uuid,key,part:"conflict"}})]])test(`${label} stops the hit with a note the GM can discard it from`,async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  hp.v=progress(key);
  await assert.rejects(command("next"),MALFORMED("Target car"));
  assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`&&note.hit===key));
  assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  assert.equal(saved.pending.length,0);assert.equal(b.system.armor.top.value,20);
});

test("an incomplete conflict entry beside a written armor record never clears it, so the damage is not applied again",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  tamper(await realArmor(b),()=>{},"written");
  b.system.armor.top.value=17;
  for(const conflict of [{actor:b.uuid,key,part:"conflict"},{actor:b.uuid,key,part:"conflict",status:"planned",marker:{key}},{actor:b.uuid,key,part:"conflict",status:"written",marker:{key:"other"}}]) {
    hp.v[recordId(b,key,"conflict")]=conflict;
    await malformedNext();
    assert.equal(b.system.armor.top.value,17);assert.ok(hp.v[recordId(b,key,"armor")],"the written record stays");
  }
});

test("a conflict hold whose note a partial write dropped stays held until the GM acknowledges it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  assert.equal(saved.reconcile.filter(note=>note.hit===`${saved.id}:0`).length,1,"one note for the hit");
  saved.reconcile=[];
  await assert.rejects(command("next"),/is held because a refused write's mark could not be withdrawn/);
  assert.equal(b.system.armor.top.value,17);assert.ok(conflictNote(),"the note is saved again");
  await execute({action:"acknowledgeReconciliation",payload:{id:conflictNote().id}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,14);assert.equal(saved.pending.length,0);
});

test("a legacy hold whose note a partial write dropped stays held until the GM acknowledges it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();
  const held=/was queued before an upgrade and may be partly applied/;
  await assert.rejects(command("next"),held);
  saved.reconcile=[];
  await assert.rejects(command("next"),held);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.reconcile.length,1,"the note is saved again");
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("discarding a hit stopped by a null progress container repairs it, so the next hit resolves",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;
  hp.v=null;
  await assert.rejects(command("next"),MALFORMED("Target car"));
  await execute({action:"discardPendingHit",payload:{key}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,17,"only the second hit applies");assert.equal(saved.pending.length,0);
});

for(const when of ["while the plan saves","between attempts"])test(`a crew member's protective gear changed ${when} withdraws the untouched plan`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const gear=()=>{p.system.bodyArmor={value:4,max:4};};
  if(when==="while the plan saves") {
    afterSave(PLANNED,gear);
    await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  } else {
    const original=b.update.bind(b);let armed=true;
    b.update=async update=>{if(armed&&"system.armor.front.value" in update){armed=false;throw new Error("socket lost");}return original(update);};
    await assert.rejects(command("next"),/socket lost/);gear();
  }
  assert.equal(b.system.armor.front.value,20);const stale=markerOf(b,"armor").inputs;
  await command("next");
  assert.equal(b.system.armor.front.value,0);assert.equal(saved.pending.length,0);
  assert.notDeepEqual(markerOf(b,"armor").inputs,stale,"the hit was planned again against the changed gear");
});

test("an outstanding tire write stops when another wheel was lost since its loss events were computed",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  Object.assign(b.system.tires[1],{value:0,wheelLost:true,missing:true});
  await assert.rejects(command("next"),/the vehicle's tires or their handling options \(body family, active suspension\) changed since this hit's tire damage was planned/);
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("an outstanding tire write still completes after the other tires were only reordered",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  b.system.tires.reverse();
  await command("next");
  assert.equal(b.system.tires.find(tire=>tire.label==="Tire 1").value,6);assert.equal(saved.pending.length,0);
});

for(const [from,to] of [["reflective","plastic"],["plastic","reflective"]])test(`an outstanding wheelguard write stops when its armor type changed from ${from} to ${to}`,async()=>{
  const {b,guard}=await guarded();guard.system.armorType=from;queue({...tireHit(b),amount:5,laser:true});
  const update=guard.update.bind(guard);let armed=true;guard.update=async changes=>{if(armed){armed=false;return guard;}return update(changes);};
  await assert.rejects(command("next"),/damage not recorded/);
  guard.system.armorType=to;
  await assert.rejects(command("next"),/armor type changed since this hit struck it, and its damage was not confirmed/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

for(const [label,marker] of [
  ["absorbing more than its armor can",{bypass:false,amount:0,from:{plastic:2,metal:0,durability:1},to:{plastic:0,metal:0,durability:0}}],
  ["a bypass that reduces the damage",{bypass:true,amount:3,from:{plastic:2,metal:0,durability:1},to:{plastic:2,metal:0,durability:1}}],
])test(`a guard record ${label} is malformed`,async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",summary:"",...marker}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const [label,hit,to] of [["a wheel lost with DP left",{},{durability:6,wheelLost:true,missing:true}],["a wheel lost on a non-wheel hit",{wheelDamage:false,amount:9},{durability:0,wheelLost:true,missing:true}],["HC moved without a loss event",{},{durability:6,handlingClass:2}]])test(`a tire record with ${label} is malformed`,async()=>{
  const {b}=await setup();queue({...tireHit(b),...hit});const key=`${saved.id}:0`;
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};
  seed(b,key,"tire",{tire:0,tires:"",from:fields,to:{...fields,...to},amount:hit.amount??3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}});seedTarget(b,key);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a written tire hit retried after a failed control check reports the slot its tire now has",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"front-right",value:9,max:9});queue({...tireHit(b),amount:9,controlAmount:9});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;return original({...update,"system.tires":[...update["system.tires"]].reverse()});}return original(update);};
  failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.match(await command("next"),/Target car: tire 2 damage was already recorded/);
});

// #172 pre-review round 7.
const twoTires=b=>b.system.tires.push({label:"Tire 2",corner:"rear-left",value:9,max:9});
const loseOtherWheel=(b,when)=>{const original=b.update.bind(b);let armed=true;b.update=async update=>{if(armed&&when(update)){armed=false;const result=await original(update);Object.assign(b.system.tires[1],{value:0,wheelLost:true,missing:true});return result;}return original(update);};};
test("another wheel lost during a keyed tire write stops the hit before its loss effects run",async()=>{
  const {b}=await setup();twoTires(b);queue({...tireHit(b),amount:9});
  loseOtherWheel(b,update=>"system.tires" in update);
  await assert.rejects(command("next"),/tires changed during this hit's tire write/);
  await assert.rejects(command("next"),HELD("Target car: tire 1 durability/wheelLost/missing/handlingClass/handling"));
  assert.equal(saved.pending.length,1);assert.equal(b.system.turnState.crash??null,null);
});

test("another wheel lost during a retried tire write stops the hit before its loss effects run",async()=>{
  const {b}=await setup();twoTires(b);queue({...tireHit(b),amount:9});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  loseOtherWheel(b,update=>"system.tires" in update);
  await assert.rejects(command("next"),/tires changed during this hit's tire write/);
  assert.equal(saved.pending.length,1);assert.equal(b.system.turnState.crash??null,null);
});

test("a tire record carrying loss events for a hit that loses no tire is malformed",async()=>{
  const {b}=await setup();queue(tireHit(b));const key=`${saved.id}:0`;
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3,handling:3};
  seed(b,key,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:6,handlingClass:1,handling:-6},amount:3,summary:"",events:{classChange:-2,handlingLost:true,forcedCrash:true,hazards:[{corner:"front-left",difficulty:6}]}});seedTarget(b,key);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(b.system.handlingClass,3);assert.equal(saved.pending.length,1);
});

test("a tire record whose target record names another, equally healthy tire is malformed",async()=>{
  const {b}=await setup();twoTires(b);queue(tireHit(b));const key=`${saved.id}:0`;
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};
  seed(b,key,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:6},amount:3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}});
  const {same,...other}=struckTarget(b,1,key);hp.v[recordId(b,key,"target")]={actor:b.uuid,key,part:"target",status:"written",marker:other};
  await malformedNext();
  assert.deepEqual(b.system.tires.map(tire=>tire.value),[9,9]);assert.equal(saved.pending.length,1);
});

test("an unkeyed tire hit whose paired tires are swapped during the write reports no slot",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 1b",corner:"front-left",value:9,max:9});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;return original({...update,"system.tires":[...update["system.tires"]].reverse()});}return original(update);};
  assert.match(await command("damage",b,{tire:0,amount:3,wheelDamage:true}),/the struck tire \(its slot changed during the write\) took 3 damage/);
});

test("an acknowledgment is consumed by the release, so a later hold on the same hit stays held",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  let restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  await execute({action:"acknowledgeReconciliation",payload:{id:conflictNote().id}},gm);
  restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=16;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  saved.reconcile=[];
  await assert.rejects(command("next"),/is held because a refused write's mark could not be withdrawn/);
  assert.equal(b.system.armor.top.value,16);assert.equal(saved.pending.length,1);assert.ok(conflictNote());
});

test("a queue save that fails after a hit settles leaves the stop note while the hit is still at the head",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  const set=game.settings.set;let armed=true;
  game.settings.set=async(scope,name,value)=>{if(armed&&Array.isArray(value?.pending)&&value.pending.length===0&&value.resolvedHits===1){armed=false;throw new Error("queue save failed");}return set(scope,name,value);};
  try{await assert.rejects(command("next"),/queue save failed/);}finally{game.settings.set=set;}
  assert.equal(saved.pending.length,1);assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`),"the stop note is saved");
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

const lookupOf=(b,result)=>{const lookup=globalThis.fromUuid;globalThis.fromUuid=async uuid=>uuid===b.uuid?result():lookup(uuid);return ()=>{globalThis.fromUuid=lookup;};};
test("a held hit whose target is gone stays held until the GM discards it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  const back=lookupOf(b,()=>null);
  try{
    await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);
    assert.equal(saved.pending.length,1);assert.ok(conflictNote());assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`));
    assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  }finally{back();}
  assert.equal(saved.pending.length,0);
});

test("a legacy hold whose target is gone stays held until the GM discards it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;const key=`${saved.id}:0`;
  await migrateLegacyHitCutoff();
  await assert.rejects(command("next"),/was queued before an upgrade/);
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

test("a participant lookup that fails leaves the stop note, and the GM can still acknowledge and discard the hit",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  assert.ok(saved.participants.includes(b.uuid));
  const back=lookupOf(b,()=>{throw new Error("lookup failed");});
  try{
    await assert.rejects(command("next"),/cannot be read \(lookup failed\)/);
    assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`));
    await execute({action:"acknowledgeReconciliation",payload:{}},gm);
    assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit .* on a removed actor/);
  }finally{back();}
  assert.equal(saved.pending.length,0);
});

test("a failed withdrawal does not hold a hit that another resolution already took out of the queue",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;saved.pending.length=0;saved.resolvedHits=1;},1);
  // The plan save finds the hit gone, so nothing follows.
  await assert.rejects(command("next"),/hit \S+ is no longer this encounter's queue head; nothing more was saved or applied/);restore();
  assert.equal(conflictNote(),undefined);assert.ok(!ids({hitProgress:hp.v}).some(id=>id.endsWith("|conflict")));
});

test("a vehicle removed while its hit's injuries are outstanding stops for the GM to discard",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));failInjuryOnce(p);
  await assert.rejects(command("next"));
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

test("a replayed acknowledgment of an earlier hold does not release a later one",async t=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const randomID=foundry.utils.randomID;let n=0;foundry.utils.randomID=()=>`id${n++}`;t.after(()=>{foundry.utils.randomID=randomID;});
  let restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  const first=conflictNote().id;
  await execute({action:"acknowledgeReconciliation",payload:{id:first}},gm);
  restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=16;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  assert.notEqual(conflictNote().id,first);
  await assert.rejects(execute({action:"acknowledgeReconciliation",payload:{id:first}},gm),/no longer open/);
  await assert.rejects(command("next"),/could not be withdrawn; undo any part/);
  assert.equal(b.system.armor.top.value,16);assert.equal(saved.pending.length,1);
});


// #164 agent-review on 8075c7d: a record is exactly the plan its inputs and
// rolls give, so any one change to a real record is malformed.
const box=async b=>{await b.createEmbeddedDocuments("Item",[{name:"Box",type:"component",system:{kind:"box",location:"equipment",weight:0,cost:0,spaces:0,durability:{value:3,max:3}}}]);return b.items.at(-1);};
for(const [label,prepare,change] of [
  ["near-face armor reduced past its absorbed damage",({b})=>queue(turretHit(b)),m=>{m.to={plastic:0,metal:0};}],
  ["a far face damaged by penetration the interior spent",({b})=>queue(frontHit(b,25)),m=>{m.far={side:"rear",from:{plastic:20,metal:0},to:{plastic:17,metal:0}};}],
  ["a total other than the queued hit's",({b})=>queue(turretHit(b)),m=>{m.amount=99;}],
  ["another face",({b})=>queue(turretHit(b)),m=>{m.side="front";}],
])test(`a real armor record changed to show ${label} is malformed`,async()=>{
  const run=await setup({turret:true});run.item=await box(run.b);prepare(run);
  const record=await realArmor(run.b),before=structuredClone(run.b.system.armor),dp=run.weapon.system.durability.value;
  tamper(record,m=>change(m,run));
  await malformedNext();
  assert.deepEqual(run.b.system.armor,before);assert.equal(run.weapon.system.durability.value,dp);assert.equal(saved.pending.length,1);
  tamper(record);await command("next");assert.equal(saved.pending.length,0,"the real record resumes");
});

test("a planned armor record whose inputs differ from the vehicle is withdrawn and the hit recomputed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b);
  // A self-consistent plan made against another turn: never applied as saved.
  tamper(record,m=>{m.inputs.turn+=1;});
  await command("next");
  assert.equal(b.system.armor.front.value,14);assert.notEqual(markerOf(b,"armor").inputs.turn,record.entry.marker.inputs.turn+1,"planned again");assert.equal(saved.pending.length,0);
});

test("a planned armor record with item steps is malformed, so the item damage is never skipped",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const key=`${saved.id}:0`;
  const record=await realArmor(b);tamper(record);
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:items","done:items"]};
  await malformedNext();
  assert.equal(b.system.armor.top.value,1);assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
});


for(const during of [false,true])test(`a crew member whose protection changes ${during?"while the injuries' start saves":"before the retry"} is not injured against the new protection`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,armor=()=>{p.system.bodyArmor={value:4,max:4};};
  if(during)afterSave(value=>entries(value).some(entry=>entry.steps?.some(step=>step.startsWith("start:injury:"))),armor);
  else{const restore=failInjuryOnce(p);await assert.rejects(command("next"),/socket lost/);restore();armor();}
  await assert.rejects(command("next"),/the protection of a crew member this hit injures changed since it struck/);
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,1);
});

test("a worn armor write a hook cancels leaves the injury unsaved",async()=>{
  const {p}=await setup();await p.createEmbeddedDocuments("Item",[{name:"Vest",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const vest=p.items.at(-1);p.system.wornArmor=vest.id;p.system.bodyArmor={value:4,max:4};vest.update=async()=>vest;
  await assert.rejects(command("injurePerson",p,{amount:2}),/Driver: the injury was not saved \(Vest\)/);
  assert.equal(vest.system.durability.value,4);
});

test("an acknowledgment of every note leaves a conflict hold held",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const restore=refuseAfter(PLANNED,()=>{b.system.armor.top.value=17;},1);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  await execute({action:"acknowledgeReconciliation",payload:{}},gm);
  assert.ok(conflictNote());await assert.rejects(command("next"),/then acknowledge this note, and the hit applies in full/);
});

test("an upgraded queue head whose target is already gone waits for the GM",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

// #172 agent-review on 1231728.
test("a written interception by a guard with no durability at its recorded start is malformed",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",tireRecord(1,8));seedTarget(b,key);
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:false,amount:1,summary:"",from:{plastic:2,metal:0,durability:0},to:{plastic:0,metal:0,durability:0}}};
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const [label,events] of [["a tire-loss hazard",{classChange:0,handlingLost:false,forcedCrash:false,hazards:[{corner:"front-left",difficulty:2}]}],["a forced crash",{classChange:0,handlingLost:false,forcedCrash:true,hazards:[]}]])test(`a tire record carrying ${label} for a hit that destroys no tire is malformed`,async()=>{
  const {b}=await setup();queue(tireHit(b));const key=`${saved.id}:0`;
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};
  seed(b,key,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:6},amount:3,summary:"",events});seedTarget(b,key);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(b.system.turnState.crash??null,null);assert.equal(saved.pending.length,1);
});

// #172 agent-review 7923165146, pre-review round 8 and Codex r5006363726/r5006363741.
test("a confirmed tire loss is checked against the suspension it was computed with, not the current one",async()=>{
  const {b}=await setup();await b.createEmbeddedDocuments("Item",[{name:"Active suspension",type:"equipment",system:{kind:"activeSuspension",durability:{value:1,max:1}}}]);
  queue({...tireHit(b),amount:9});failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  b.items.at(-1).system.durability.value=0;
  await command("next");assert.equal(saved.pending.length,0);
});

test("a keyed tire write that saves but throws is read back and confirmed",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.tires" in update){armed=false;throw new Error("lost acknowledgment");}return result;};
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("a guard record whose hit's target was replaced by another tire's is malformed",async()=>{
  const {b,guard}=await guardInterrupted();const key=`${saved.id}:0`;b.system.tires.push({label:"Tire 2",corner:"front-left",value:9,max:9});
  const {same,...other}=struckTarget(b,1,key);hp.v[recordId(b,key,"target")].marker=other;
  await malformedNext();
  assert.deepEqual(b.system.tires.map(tire=>tire.value),[9,9]);assert.equal(guard.system.guardArmor.value,0);
});

test("a written interception by a guard with no durability is malformed once the guard is removed",async()=>{
  const {b,guard}=await guardInterrupted();const entry=hp.v[recordId(b,`${saved.id}:0`,`guard:${guard.id}`)];
  entry.marker.from.durability=0;entry.marker.to.durability=0;
  await b.deleteEmbeddedDocuments("Item",[guard.id]);
  await malformedNext();assert.equal(b.system.tires[0].value,9);
});

for(const during of ["roll","plan"])test(`a struck wheel lost during the wheelguard ${during==="roll"?"roll":"plan save"} leaves the guard undamaged`,async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const lose=()=>Object.assign(b.system.tires[0],{wheelLost:true,missing:true});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=3;if(armed&&during==="roll"){armed=false;lose();}}return this;}};
  if(during==="plan")afterSave(value=>ids(value).some(id=>id.includes("|guard:")),lose);
  try{await assert.rejects(command("next"),/the tires at front-left changed since this hit struck|changed while this hit's damage was being recorded/);}finally{globalThis.Roll=Base;}
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

test("a bare-armor turret hit whose item write saves and then throws is confirmed at once and damages its weapon once",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=0;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let calls=0;
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(!calls++)throw new Error("socket lost");return result;};
  await command("next");assert.equal(calls,1);assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,0);
});

test("a cancelled item write leaves the hit pending, and the retry writes it once",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;return [];}return original(type,updates);};
  await assert.rejects(command("next"),/turret weapon damage not recorded \(Test gun durability still 3, expected 1\)/);
  assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
  await command("next");assert.equal(weapon.system.durability.value,1);assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,0);
});

const airdam=async b=>{await b.createEmbeddedDocuments("Item",[{name:"Airdam",type:"equipment",system:{kind:"airdam",durability:{value:4,max:4},impactDamage:0}}]);return b.items.at(-1);};
test("a body hit resumed after its armor write failed settles its airfoil damage once",async()=>{
  const {b}=await setup();const dam=await airdam(b);queue(frontHit(b,6));
  await realArmor(b);assert.equal(dam.system.impactDamage,0);
  await command("next");assert.equal(dam.system.impactDamage,6);assert.equal(saved.pending.length,0);
});

test("airfoil damage interrupted after it saved is not repeated on retry",async()=>{
  const {b}=await setup();const dam=await airdam(b);queue(frontHit(b,6));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(armed&&updates.some(update=>"system.impactDamage" in update)){armed=false;throw new Error("socket lost");}return result;};
  await assert.rejects(command("next"),/socket lost/);assert.equal(dam.system.impactDamage,6);
  assert.match(await command("next"),/the airfoil damage from hit \S+ was interrupted and may or may not have applied/);
  assert.equal(dam.system.impactDamage,6);assert.equal(saved.pending.length,0);
});

test("a crew member whose health and armor trade places before the retry is not injured against the new values",async()=>{
  const {p,b}=await setup();p.system.health.value=3;p.system.bodyArmor={value:2,max:4};queue(frontHit(b,25));
  const restore=failInjuryOnce(p);await assert.rejects(command("next"),/socket lost/);restore();
  p.system.health.value=2;p.system.bodyArmor={value:3,max:4};
  await assert.rejects(command("next"),/the protection of a crew member this hit injures changed since it struck/);
  assert.equal(p.system.health.value,2);assert.equal(saved.pending.length,1);
});

test("a planned armor record relabelled with a status this version never writes is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b),before=structuredClone(b.system.armor);
  tamper(record,()=>{},"applied");
  await malformedNext();assert.deepEqual(b.system.armor,before);assert.equal(saved.pending.length,1);
  tamper(record);await command("next");assert.equal(saved.pending.length,0);
});

test("a fire effect added while the plan saves is kept, and one edited in place by a hook is not taken as saved",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));const other={modifier:2,expires:9};
  afterSave(PLANNED,()=>{b.system.turnState.fireEffects=[...(b.system.turnState.fireEffects??[]),other];});
  await command("next");assert.deepEqual(b.system.turnState.fireEffects[0],other);assert.equal(b.system.turnState.fireEffects.length,2);
  queue(fireHit(b));const original=b.update.bind(b);
  b.update=async update=>{const effects=update["system.turnState.fireEffects"];if(effects)effects.at(-1).modifier+=5;return original(update);};
  await assert.rejects(command("next"),/fire effect/);assert.equal(saved.pending.length,1);
});

test("a turret weapon remounted during the armor write is not damaged as a turret weapon",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed){armed=false;weapon.system.mount="front";}return result;};
  await assert.rejects(command("next"),/Test gun changed \(remounted or reconfigured\) since this hit struck/);
  assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
});

test("a weapon another write damages to this hit's result while the written mark saves is not taken as this hit's",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{weapon.system.durability.value=1;});
  // Twice: the item write was never issued.
  for(let attempt=0;attempt<2;attempt++)await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.equal(saved.pending.length,1);
});

for(const swap of [true,false])test(`a worn armor ${swap?"swapped":"taken off"} during the injury write is not updated in its place`,async()=>{
  const {p}=await setup();await p.createEmbeddedDocuments("Item",[{name:"Vest",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}},{name:"Spare",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const [vest,spare]=p.items.contents.slice(-2);p.system.wornArmor=vest.id;p.system.bodyArmor={value:4,max:4};
  const original=p.update.bind(p);p.update=async update=>{const result=await original(update);p.system.wornArmor=swap?spare.id:"";return result;};
  await assert.rejects(command("injurePerson",p,{amount:2}),/Driver: the injury was not saved \(worn armor changed during the write\)/);
  assert.equal(spare.system.durability.value,4);
});

test("an acknowledged upgraded queue head whose target is gone still waits for the GM",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();await assert.rejects(command("next"),/queued before an upgrade/);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

// #172 pre-review round 9.
const suspension=async b=>{await b.createEmbeddedDocuments("Item",[{name:"Active suspension",type:"equipment",system:{kind:"activeSuspension",durability:{value:1,max:1}}}]);return b.items.at(-1);};
test("an outstanding tire write stops when the active suspension failed since it was planned",async()=>{
  const {b}=await setup();const part=await suspension(b);queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  part.system.durability.value=0;
  await assert.rejects(command("next"),/tires or their handling options \(body family, active suspension\) changed since this hit's tire damage was planned/);
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a tire plan whose active suspension fails while it saves is withdrawn before any write",async()=>{
  const {b}=await setup();const part=await suspension(b);queue(tireHit(b));
  afterSave(value=>ids(value).some(id=>id.endsWith("|tire")),()=>{part.system.durability.value=0;});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded/);
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a seeded tire record left unchanged resumes, so the malformed seeds fail only on the field they change",async()=>{
  const {b}=await setup();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",tireRecord(3,6));seedTarget(b,key);
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("a direct tire damage command that stops says nothing is pending",async()=>{
  const {b}=await setup();
  await assert.rejects(command("damage",b,{tire:5,amount:3}),/is not on the vehicle; nothing was applied\. Nothing is pending for a retry/);
});

test("a planned light record whose damage is already saved without confirmation holds for the GM",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  seed(b,`${saved.id}:0`,"light",{light:lamp.id,from:{durability:5},to:{durability:2}});lamp.system.durability.value=2;
  await assert.rejects(command("next"),HELD("Target car: Armored vehicle spotlight DP"));
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,1);
});

// #173 pre-review round 3.
test("worn armor deleted during an awaited protection roll leaves the injury uncertain",async()=>{
  const {p}=await setup();await p.createEmbeddedDocuments("Item",[{name:"Vest",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const vest=p.items.at(-1);Object.assign(p.system,{wornArmor:vest.id,bodyArmor:{value:4,max:4},bodyArmorType:"improved"});
  const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();await p.deleteEmbeddedDocuments("Item",[vest.id]);return this;}};
  try{await assert.rejects(injurePerson(p,2,saved,{vehicleFire:true}),/Driver: the injury was not saved \(worn armor changed during the write\)/);}finally{globalThis.Roll=Base;}
});

test("a malformed light cutoff stops the queue head instead of applying it",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));Object.assign(saved,{hitRecords:2,legacyLightsBefore:null});
  await assert.rejects(command("next"),/pending-hit progress record is malformed/);
  assert.equal(lamp.system.durability.value,5);assert.equal(saved.pending.length,1);
});

// One step runner for the first attempt and the retry.
test("a fire effect a hook edits in place on the retry's write is not taken as saved",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));await realArmor(b);
  const original=b.update.bind(b);
  b.update=async update=>{const effects=update["system.turnState.fireEffects"];if(effects)effects.at(-1).modifier+=5;return original(update);};
  await assert.rejects(command("next"),/fire effect/);assert.equal(saved.pending.length,1);
});

test("a weapon another write damages to this hit's result before the retry's first item write is not taken as this hit's",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));await realArmor(b);
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{weapon.system.durability.value=1;});
  await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.equal(saved.pending.length,1);
});

test("injuries that stop on retry leave the airfoils and dependents untouched",async()=>{
  const {p,b}=await setup();const dam=await airdam(b);queue(frontHit(b,25));
  const restore=failInjuryOnce(p);await assert.rejects(command("next"),/socket lost/);restore();
  p.system.bodyArmor={value:4,max:4};
  await assert.rejects(command("next"),/the protection of a crew member this hit injures changed since it struck/);
  assert.equal(dam.system.impactDamage,0);assert.ok(!stepsSaved(b).some(step=>step.endsWith(":aero")));
});

test("a record naming another facing than its hit, in both its side and its inputs, is malformed",async()=>{
  const {b}=await setup();queue({...frontHit(b,6),side:"rear"});await realArmor(b);
  saved.pending[0]={...saved.pending[0],side:"front"};const before=structuredClone(b.system.armor);
  await malformedNext();assert.deepEqual(b.system.armor,before);
});

test("a record with a negative face value is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b);
  tamper(record,m=>{m.inputs.faces.rear.plastic=-1;});await malformedNext();
});

test("a gone target with an unreadable progress store waits for the GM",async()=>{
  const {b}=await setup();queue(frontHit(b,6));hp.v=null;
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

// #172 agent-review 7928140349.
test("a direct tire command whose guard write is unconfirmed says nothing is pending",async()=>{
  const {b,guard}=await guarded();guard.update=async()=>guard;
  const error=await command("damage",b,{tire:0,amount:5,wheelDamage:true}).then(()=>null,error=>error);
  assert.match(error?.message??"",/damage not recorded .*Nothing is pending for a retry/);assert.doesNotMatch(error.message,/stays pending/i);
});

test("a retried tire write that is dropped is reported unsaved, not as the tires moving",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);let calls=0;
  b.update=async update=>{if("system.tires" in update&&calls++<2){if(calls===1)throw new Error("socket lost");return b;}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  await assert.rejects(command("next"),/tire 1 damage not recorded/);
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("a guard bypass recorded for a guard with no durability is malformed",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);
  const armor={plastic:2,metal:0,durability:0};
  hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status:"written",marker:{key,target:targetOf(b,key),guard:guard.id,armorType:"plastic",bypass:true,amount:3,summary:"",from:armor,to:armor}};
  await malformedNext();assert.equal(b.system.tires[0].value,9);
});

test("an outstanding tire write whose corner has no tire left stops for the GM",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  b.system.tires=b.system.tires.filter(tire=>tire.corner!=="front-left");
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck; nothing more was applied\. The hit stays pending/);
  assert.equal(saved.pending.length,1);
});

// #164 agent-review 7928414754 and Codex r5008721933/r5008721944.
test("a record for an unknown part of the hit is malformed, never releasing a legacy hold",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();const key=`${saved.id}:0`;
  hp.v={[recordId(b,key,"bogus")]:{actor:b.uuid,key,part:"bogus",status:"written",marker:{key}}};
  await assert.rejects(command("next"),MALFORMED("Target car"));assert.equal(b.system.armor.top.value,20);
});

test("a written body hit whose steps skip its airfoil step is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b),key=`${saved.id}:0`;
  tamper(record,()=>{},"written");seedRaw(b,key,"steps",{actor:b.uuid,key,part:"steps",steps:["start:hazard","done:hazard"]});
  hp.v[record.id]=structuredClone(record.entry);hp.v[record.id].status="written";
  await malformedNext();
});

test("a fire effect saved without its armor holds the hit rather than being withdrawn with a stale plan",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.turnState.fireEffects" in update){armed=false;update=Object.fromEntries(Object.entries(update).filter(([path])=>!path.startsWith("system.armor.")));}return original(update);};
  await assert.rejects(command("next"),/armor damage not recorded/);
  b.system.armor.underbody.value-=1;
  await assert.rejects(command("next"),HELD("Target car: the fire effect"));
  assert.equal(b.system.turnState.fireEffects.length,1);assert.equal(saved.pending.length,1);
});

test("worn armor another write damages during the injury write is not repaired",async()=>{
  const {p}=await setup();await p.createEmbeddedDocuments("Item",[{name:"Vest",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const vest=p.items.at(-1);p.system.wornArmor=vest.id;p.system.bodyArmor={value:4,max:4};
  const original=p.update.bind(p);p.update=async update=>{const result=await original(update);vest.system.durability.value=1;return result;};
  await assert.rejects(command("injurePerson",p,{amount:2}),/Driver: the injury was not saved \(worn armor changed during the write\)/);
  assert.equal(vest.system.durability.value,1);
});

test("an airfoil write cancelled by a hook is not marked done, and the retry applies it",async()=>{
  const {b}=await setup();const dam=await airdam(b);queue(frontHit(b,6));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed&&updates.some(update=>"system.impactDamage" in update)){armed=false;return [];}return original(type,updates);};
  await assert.rejects(command("next"),/the airfoil damage was not saved/);
  assert.equal(dam.system.impactDamage,0);assert.ok(!stepsSaved(b).includes("done:aero"));
  await command("next");assert.equal(dam.system.impactDamage,6);assert.equal(saved.pending.length,0);
});

test("a turret weapon made a rocket pod before its item write is retried stops for the GM",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;return [];}return original(type,updates);};
  await assert.rejects(command("next"),/turret weapon damage not recorded/);
  Object.assign(weapon.system,{rocketPod:true,rockets:10});
  await assert.rejects(command("next"),/Test gun changed \(remounted or reconfigured\)/);
  assert.equal(weapon.system.durability.value,3);assert.equal(weapon.system.rockets,10);
});

// Hit-progress records are GM-only (Sacha, 2026-12-21).
test("hit-progress records never enter the player-readable encounter setting",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));await realArmor(b);
  assert.equal(saved.hitProgress,undefined);assert.doesNotMatch(JSON.stringify(saved),/"inputs"|"rolls"/);
  const entry=storeEntry();assert.ok(Object.values(hp.v).some(record=>record.marker?.inputs));
  assert.equal(entry.ownership.default,0);assert.equal(entry.testUserPermission(owner,"LIMITED"),false);assert.equal(entry.testUserPermission(gm,"LIMITED"),true);
});

test("records an earlier version kept in the encounter setting move to GM-only storage, and the retry uses them",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const {id,entry}=await realArmor(b);
  hp.v=undefined;saved.hitProgress={[id]:entry};
  await migrateLegacyHitCutoff();
  // A planned record moves unchanged.
  assert.equal(saved.hitProgress,undefined);assert.deepEqual(hp.v,{[id]:entry});
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

// Pre-review of the GM-only store.
test("a migration whose store write is cancelled keeps the records in the encounter",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const {id,entry}=await realArmor(b);
  hp.v={};saved.hitProgress={[id]:entry};
  hookSaves((value,write)=>value.hitProgress&&value.hitProgress[id]?undefined:write(value));
  await assert.rejects(migrateLegacyHitCutoff(),/could not be moved to GM-only storage/);
  assert.deepEqual(saved.hitProgress,{[id]:entry});assert.equal(b.system.armor.top.value,20);
});

test("a flagged journal a player owns is never used as the store",async()=>{
  const fake=new JournalDocument({name:"Fake",ownership:{default:0,owner:3},flags:{"ballistic-asphalt":{hitStore:true}}});game.journal.push(fake);
  const {b}=await setup({turret:true});queue(turretHit(b));await realArmor(b);
  assert.equal(fake.flags["ballistic-asphalt"].hitProgress,undefined);assert.notEqual(saved.hitStore,fake.id);
  storeEntry().ownership.owner=1;
  await assert.rejects(command("next"),/hit-progress store is missing or no longer GM-only/);assert.equal(b.system.armor.top.value,20);
});

test("a store deleted while a hit is recorded stops the hit, and the GM's discard replaces it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;await realArmor(b);
  game.journal.splice(game.journal.indexOf(storeEntry()),1);
  await assert.rejects(command("next"),/hit-progress store is missing/);assert.equal(b.system.armor.top.value,20);
  await execute({action:"discardPendingHit",payload:{key}},gm);
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("a record save for a hit that is no longer the queue head is refused",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`,state=structuredClone(saved);
  saved.pending=[];
  await assert.rejects(planHit(state,b,key,"armor",{key}),/is no longer this encounter's queue head; nothing more was saved/);
});

for(const interrupted of [false,true])test(`a migrated written turret hit ${interrupted?"interrupted in its hazard keeps its item damage as done":"interrupted before its item write writes it once"}`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b),key=`${saved.id}:0`;
  b.system.armor.top.value=0;if(interrupted)weapon.system.durability.value=1;
  const moved={[id]:{...entry,status:"written"},...(interrupted?{[recordId(b,key,"steps")]:{actor:b.uuid,key,part:"steps",steps:["start:hazard"]}}:{})};
  hp.v=undefined;saved.hitProgress=moved;
  await command("next");
  assert.equal(weapon.system.durability.value,1);assert.equal(saved.hitProgress,undefined);assert.equal(saved.pending.length,0);
  assert.equal(saved.reconcile.some(note=>/the damage hazard from hit \S+ was interrupted/.test(note.text)),interrupted);
});

test("an item changed while the item write's mark saves is held on every retry",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  afterSave(value=>entries(value).some(entry=>entry.steps?.includes("start:items")),()=>{weapon.system.durability.value=1;});
  for(let attempt=0;attempt<2;attempt++)await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.ok(!stepsSaved(b).includes("start:items")||stepsSaved(b).length===0);assert.equal(saved.pending.length,1);
});

test("airfoil damage a hook edits in place is not read back as saved",async()=>{
  const {b}=await setup();const dam=await airdam(b);queue(frontHit(b,6));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed&&updates.some(update=>"system.impactDamage" in update)){armed=false;for(const update of updates)update["system.impactDamage"]=1;}return original(type,updates);};
  await assert.rejects(command("next"),/the airfoil damage was not saved/);
});

test("a store repair that fails after a discard is retried before the next hit",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;
  hp.v=null;await assert.rejects(command("next"),MALFORMED("Target car"));
  const create=JournalEntry.create;JournalEntry.create=async()=>{throw new Error("journal unavailable");};
  try{await execute({action:"discardPendingHit",payload:{key}},gm);}finally{JournalEntry.create=create;}
  assert.equal(saved.hitStoreRepair,true);
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);assert.equal(saved.hitStoreRepair,undefined);
});

// #172 agent-review on 719fb4b and f3a1d58.
for(const retry of [false,true])test(`active suspension failing during ${retry?"a retried":"the first"} tire write stops the hit before its loss effects run`,async()=>{
  const {b}=await setup();const unit=await suspension(b);queue({...tireHit(b),amount:9});
  const original=b.update.bind(b);let lose=retry;
  b.update=async update=>{
    if("system.tires" in update&&lose){lose=false;throw new Error("socket lost");}
    const result=await original(update);if("system.tires" in update)unit.system.durability.value=0;return result;
  };
  if(retry)await assert.rejects(command("next"),/socket lost/);
  await assert.rejects(command("next"),/tire handling options \(body family, active suspension\) changed during this hit's tire write/);
  assert.equal(saved.pending.length,1);assert.equal(b.system.turnState.crash??null,null);
});

for(const [label,change] of [["wheel lost",tire=>{tire.wheelLost=true;}],["marked missing",tire=>{tire.missing=true;}]])test(`a paired tire ${label} after the target saves stops the hit before the guard is damaged`,async()=>{
  const {b,guard}=await guarded();b.system.tires.push({label:"Tire 2",corner:"front-left",value:7,max:9});queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part==="target"),()=>{change(b.system.tires[1]);});
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

test("a guard record whose hit's saved target has other loss flags for the struck tire is malformed",async()=>{
  const {b,guard}=await guardInterrupted();const key=`${saved.id}:0`;
  hp.v[recordId(b,key,"target")].marker.flags=[true,true];
  await malformedNext();assert.equal(b.system.tires[0].value,9);assert.equal(guard.system.guardArmor.value,0);
});

test("steps left without their tire record are malformed, and the tire is not damaged again",async()=>{
  const {b}=await setup();queue(tireHit(b));const key=`${saved.id}:0`;
  b.system.tires[0].value=6;hp.v={};seedTarget(b,key);
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:hazard","done:hazard"]};
  await malformedNext();assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,1);
});

test("a tire hit's target record never releases a turret hit's legacy hold",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);
  await assert.rejects(command("next"),MALFORMED("Target car"));assert.equal(b.system.armor.top.value,20);
});

// #172 pre-review on 7e4a66f.
test("a tire record lost after its write stops the retry rather than damage the tire again",async()=>{
  const {b}=await setup();queue({...tireHit(b),amount:3});const key=`${saved.id}:0`;
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry?.part==="tire"&&entry.status==="written")){armed=false;throw new Error("mark lost");}return write(value);});
  await assert.rejects(command("next"),/mark lost/);const after=b.system.tires[0].value;assert.ok(after<9);
  delete hp.v[recordId(b,key,"tire")];
  await assert.rejects(command("next"),/the tires at front-left changed since this hit struck/);
  assert.equal(b.system.tires[0].value,after);assert.equal(saved.pending.length,1);
});

test("a guard record lost after its write stops the retry rather than roll and damage the guard again",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});const key=`${saved.id}:0`;
  const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=1;return this;}};
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry?.part?.startsWith("guard:")&&entry.status==="written")){armed=false;throw new Error("mark lost");}return write(value);});
  try {
    await assert.rejects(command("next"),/mark lost/);assert.equal(guard.system.guardArmor.value,0);
    delete hp.v[recordId(b,key,`guard:${guard.id}`)];
    await assert.rejects(command("next"),/the wheelguard at the front-left tire changed since this hit struck and the hit has no record of its damage/);
  } finally {globalThis.Roll=Base;}
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const steps of [["start:hazard"],["start:hazard","done:hazard"]])test(`a planned tire record beside steps ${steps.join(", ")} is malformed`,async()=>{
  const {b}=await setup();queue({...tireHit(b),amount:3});const key=`${saved.id}:0`;
  // A real planned record: its tire write was lost before it was sent.
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);assert.equal(hp.v[recordId(b,key,"tire")].status,"planned");
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps};
  await malformedNext();assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

for(const retry of [false,true])for(const [label,change] of [["changes its armor type",guard=>{guard.system.armorType="metal";}],["moves to another corner",guard=>{guard.system.guardCorner="rear-right";}]])test(`a wheelguard that ${label} during ${retry?"a retried":"its first"} damage write stops the hit`,async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});
  const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=1;return this;}};
  const original=guard.update.bind(guard);let lose=retry;
  guard.update=async update=>{if(lose){lose=false;throw new Error("socket lost");}const result=await original(update);change(guard);return result;};
  try {
    if(retry)await assert.rejects(command("next"),/socket lost/);
    await assert.rejects(command("next"),/was moved, removed, lowered or changed its armor type during its damage write/);
  } finally {globalThis.Roll=Base;}
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

test("an unkeyed tire write stops when the active suspension fails during it",async()=>{
  const {b}=await setup();const unit=await suspension(b);
  const original=b.update.bind(b);
  b.update=async update=>{const result=await original(update);if("system.tires" in update)unit.system.durability.value=0;return result;};
  await assert.rejects(command("wheel",b,{tire:0,present:false}),/tire handling options \(body family, active suspension\) changed during this hit's tire write/);
});

// #177 agent-review 7931887526 and Codex r5010010675-r5010010699.
test("a store that lost its records stops the hit for the GM, never applying it again",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;throw new Error("socket lost");}return original(type,updates);};
  await assert.rejects(command("next"),/socket lost/);assert.equal(b.system.armor.top.value,0);
  delete storeEntry().flags["ballistic-asphalt"].hitProgress;
  await assert.rejects(command("next"),/hit-progress store is missing/);
  assert.equal(weapon.system.durability.value,3);assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,1);
});

for(const [label,legacy] of [["malformed",()=>[]],["null",()=>null],["conflicting",(b,key,id)=>({[id]:{actor:b.uuid,key,part:"armor",status:"planned",marker:{key}}})]])test(`discarding a hit over ${label} records an earlier version left in the encounter clears them, and the next hit resolves`,async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;const {id}=await realArmor(b);
  saved.hitProgress=legacy(b,key,id);
  await assert.rejects(command("next"),/could not be moved to GM-only storage/);
  await execute({action:"discardPendingHit",payload:{key}},gm);
  assert.equal(saved.hitProgress,undefined);assert.ok(saved.reconcile.some(note=>note.id===`legacy-records:${key}`));
  await command("next");assert.equal(saved.pending.length,0);assert.equal(b.system.armor.top.value,17);
});

test("a planned record moved from the encounter does not take an item already at its result as this hit's",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b);
  hp.v=undefined;saved.hitProgress={[id]:entry};
  // Another write sets the weapon to this hit's result.
  const original=b.update.bind(b);b.update=async update=>{const result=await original(update);if("system.armor.top.value" in update)weapon.system.durability.value=1;return result;};
  await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,1);
});

test("a migrated written turret hit whose item write fails once writes it on retry",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b);
  b.system.armor.top.value=0;hp.v=undefined;saved.hitProgress={[id]:{...entry,status:"written"}};
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;throw new Error("socket lost");}return original(type,updates);};
  await assert.rejects(command("next"),/socket lost/);assert.equal(weapon.system.durability.value,3);
  await command("next");assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,0);
});

test("an acknowledged conflict hold moved from the encounter is released",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`,hold="h1";
  hp.v=undefined;saved.hitProgress={[recordId(b,key,"conflict")]:{actor:b.uuid,key,part:"conflict",status:"written",marker:{key,hold}}};
  saved.holdAcks=[`conflict:${key}:${hold}`];
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("a hit settled by another resolution during its record save stops before any effect",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  hookSaves(async(value,write)=>{const result=await write(value);if(entries(value).some(entry=>entry?.status==="planned"))saved.pending=[];return result;});
  await assert.rejects(command("next"),/is no longer this encounter's queue head; nothing more was saved or applied/);
  assert.equal(b.system.armor.top.value,20);
});

test("a GM handover during a record save stops the former resolver before any effect",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  hookSaves(async(value,write)=>{if(entries(value).some(entry=>entry?.status==="planned"))game.users.activeGM=owner;return write(value);});
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{game.users.activeGM=gm;}
  assert.equal(b.system.armor.top.value,20);
});

test("a body hit whose airfoil step was left uncertain runs its hazard and settles on a later retry",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b),key=`${saved.id}:0`;
  b.system.armor.front.value=14;tamper(record,()=>{},"written");
  seedRaw(b,key,"steps",{actor:b.uuid,key,part:"steps",steps:["start:aero","start:hazard","done:hazard"]});
  hp.v[record.id]={...structuredClone(record.entry),status:"written"};
  await command("next");assert.equal(saved.pending.length,0);
  assert.ok(saved.reconcile.some(note=>/the airfoil damage from hit \S+ was interrupted/.test(note.text)));
});

test("a phase-end grenade's hits are saved to the queue before they are resolved",async()=>{
  const p=driver("Grenadier"),q=driver("Bystander");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};q.system.bodyArmor={value:10,max:10};game.actors.push(p,q);token(p,100,300,0);token(q,0,350,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"needleGrenade"});await command("start");
  await command("throwGrenade",p,{itemId:p.items[0].id,x:1.25,y:3.75});
  for(let i=0;i<12&&saved.grenades.length;i++)await command("next");
  assert.equal(saved.grenades.length,0);assert.equal(q.system.bodyArmor.value,7);assert.equal(saved.pending.length,0);
});

test("a refused item mark whose withdrawal and hold record fail is still held by its note, so another write's result is never taken as this hit's",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  // Another write sets the weapon to this hit's result as its item mark saves;
  // only the hold note saves.
  const restore=refuseAfter(value=>entries(value).some(entry=>entry.steps?.includes("start:items")),()=>{weapon.system.durability.value=1;},2);
  await assert.rejects(command("next"),/so the hit is held for the GM/);restore();
  assert.ok(stepsSaved(b).includes("start:items"),"the mark could not be withdrawn");assert.ok(conflictNote());
  await assert.rejects(command("next"),/undo any part of the hit already applied/);
  assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,1);
  // The GM undoes it and acknowledges: the hit applies in full.
  b.system.armor.top.value=1;weapon.system.durability.value=3;
  await execute({action:"acknowledgeReconciliation",payload:{id:conflictNote().id}},gm);
  await command("next");assert.equal(weapon.system.durability.value,1);assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,0);
});

test("a resumed planned hit stops before its armor write when the GM hands over first",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));await realArmor(b);
  const lookup=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{game.users.activeGM=owner;return lookup(uuid);};
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{globalThis.fromUuid=lookup;game.users.activeGM=gm;}
  assert.equal(b.system.armor.top.value,20);
});

test("overlapping store creation keeps one named store and the records saved to it",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitStore;
  const [first,second]=await Promise.all([ensureHitStore(),ensureHitStore()]);
  assert.deepEqual([first,second],[true,false]);
  assert.equal(game.journal.filter(entry=>entry.flags?.["ballistic-asphalt"]?.hitStore).length,1);
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

// #177's resolver check, before the resumed writes no save precedes.
test("a resumed tire write stops before writing when the GM hands over first",async()=>{
  const {b}=await setup();queue({...tireHit(b),amount:3});
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.tires" in update){armed=false;throw new Error("socket lost");}return original(update);};
  await assert.rejects(command("next"),/socket lost/);
  const lookup=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{game.users.activeGM=owner;return lookup(uuid);};
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{globalThis.fromUuid=lookup;game.users.activeGM=gm;}
  assert.equal(b.system.tires[0].value,9);
});

test("a resumed wheelguard write stops before writing when the GM hands over first",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});
  const Base=Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6")this.total=1;return this;}};
  const original=guard.update.bind(guard);let armed=true;
  guard.update=async update=>{if(armed){armed=false;throw new Error("socket lost");}return original(update);};
  const lookup=globalThis.fromUuid;
  try {
    await assert.rejects(command("next"),/socket lost/);
    globalThis.fromUuid=async uuid=>{game.users.activeGM=owner;return lookup(uuid);};
    await assert.rejects(command("next"),/Only the active GM/);
  } finally {globalThis.Roll=Base;globalThis.fromUuid=lookup;game.users.activeGM=gm;}
  assert.equal(guard.system.guardArmor.value,2);assert.equal(b.system.tires[0].value,9);
});

// #173 Codex r5010093048: the record check accepts whatever the runner
// saved. Each hit type is resolved with one save refused, at every save in
// turn; every retry after it settles the hit or holds it for the GM, never
// reading the runner's own records as malformed. Every error is the refused
// save itself or a recognized GM hold (BOUNDARY_HOLDS), and a hit still queued
// at the end waits on that hold with its note for the GM.
const BOUNDARY_HOLDS=[
  // A change saved without its confirmation (recordedMissing).
  /already shows this hit's damage, but its write was never confirmed, so it may be this hit's or another write's; nothing more was applied/,
  // A hold record and note (holdHit).
  /The hit is held for the GM\./,
  // An injury the GM finishes by hand.
  /then discard the hit\.$/
];
const BOUNDARY_HITS={
  "three-crew collision":async()=>{
    const [a,m,c]=["Driver","Gunner","Passenger"].map(driver),b=vehicle("Target car",a);
    b.system.crew.push({actorId:m.id,role:"gunner"},{actorId:c.id,role:"passenger"});game.actors.push(a,m,c,b);token(b,0,0,0);
    await command("start");queue({...frontHit(b,26),collision:true});
  },
  "body weapon hit with crew":async()=>{const {b}=await setup();queue(frontHit(b,25));},
  "turret hit":async()=>{const {b}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));},
  "wheel-losing tire hit":async()=>{const {b}=await setup();queue({...tireHit(b),amount:9});},
  "searchlight hit":async()=>{const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));},
  // One write interrupted first (its step left uncertain), then each save of
  // the retry refused in turn.
  "three-crew collision whose gunner's injury was interrupted":async()=>{
    const [a,m,c]=["Driver","Gunner","Passenger"].map(driver),b=vehicle("Target car",a);
    b.system.crew.push({actorId:m.id,role:"gunner"},{actorId:c.id,role:"passenger"});game.actors.push(a,m,c,b);token(b,0,0,0);
    await command("start");queue({...frontHit(b,26),collision:true});
    const update=m.update.bind(m);let armed=true;
    m.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;const {"system.medical":_dropped,...rest}=changes;await update(rest);throw new Error("socket lost");}return update(changes);};
    await assert.rejects(command("next"),/socket lost/);
  },
  "body hit whose hazard was interrupted":async()=>{
    const {b}=await setup();queue(frontHit(b,6));
    const car=b.update.bind(b);let fail=true;
    b.update=async changes=>{if(fail&&"system.handling" in changes){fail=false;throw new Error("hazard lost");}return car(changes);};
    await assert.rejects(command("next"),/hazard lost/);
  },
  "turret hit whose item write was interrupted":async()=>{
    const {b}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
    const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
    b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;throw new Error("socket lost");}return original(type,updates);};
    await assert.rejects(command("next"),/socket lost/);
  },
  "tire hit through a wheelguard":async()=>{const {b}=await guarded();queue({...tireHit(b),amount:5});},
  "searchlight hit whose write was interrupted":async()=>{
    const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
    const update=lamp.update.bind(lamp);let armed=true;
    lamp.update=async changes=>{if(armed){armed=false;throw new Error("socket lost");}return update(changes);};
    await assert.rejects(command("next"),/socket lost/);
  },
  // #173 Codex r5011034061: the driver leaves during the armor write, the
  // departure note's save is refused, and they rejoin before the retry.
  "body weapon hit whose departure note save was interrupted, crew member rejoined":async()=>{
    const {p,b}=await setup();queue(frontHit(b,25));const crew=structuredClone(b.system.crew),health=p.system.health.value;
    const update=b.update.bind(b);let leave=true;
    b.update=async changes=>{const result=await update(changes);if(leave&&Object.keys(changes).some(path=>path.startsWith("system.armor"))){leave=false;b.system.crew=[];}return result;};
    let refuse=true;const restore=hookSaves(async(value,write)=>{if(refuse&&(value?.reconcile??[]).some(note=>/\|aboard:/.test(note?.id??""))){refuse=false;throw new Error("note save refused");}return write(value);});
    await assert.rejects(command("next"),/note save refused|was not saved/);
    restore();b.system.crew=crew;
    // Whatever save is then refused, the departure stands: never automatic damage.
    return ()=>assert.equal(p.system.health.value,health,"the departed driver is never injured");
  },
  // The same, the driver leaving after the armor record is written, before their step starts.
  "body weapon hit whose crew member left before their step, departure note save interrupted, then rejoined":async()=>{
    const {p,b}=await setup();queue(frontHit(b,25));const crew=structuredClone(b.system.crew),health=p.system.health.value;
    afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{b.system.crew=[];});
    let refuse=true;const restore=hookSaves(async(value,write)=>{if(refuse&&(value?.reconcile??[]).some(note=>/\|aboard:/.test(note?.id??""))){refuse=false;throw new Error("note save refused");}return write(value);});
    await assert.rejects(command("next"),/note save refused|was not saved/);
    restore();b.system.crew=crew;
    return ()=>assert.equal(p.system.health.value,health,"the departed driver is never injured");
  },
  "pedestrian hit":async()=>{const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;await command("start");queue({actorUuid:p.uuid,weapon:true,amount:2});}
};
// Each uninterrupted hit runs again from an encounter saved before hit
// records: held as a legacy hit, acknowledged by the GM, then resolved.
const asLegacy=async()=>{
  for(const field of ["hitRecords","legacyHitsBefore","legacyTiresBefore","legacyLightsBefore"])delete saved[field];
  await migrateLegacyHitCutoff();
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile.find(note=>note.id.startsWith("legacy:")).id}},gm);
};
for(const [label,start] of Object.entries(BOUNDARY_HITS))for(const legacy of label.includes("interrupted")?[false]:[false,true])for(let refused=1;refused<=24;refused++)test(`a ${label}${legacy?" after an acknowledged legacy hold":""} with save ${refused} refused is never read as malformed on retry`,async()=>{
  // A case may return a check of its own, run once the retries are done.
  const check=await start();
  if(legacy)await asLegacy();
  let count=0;const restore=hookSaves(async(value,write)=>{if(++count===refused)throw new Error("save refused");return write(value);});
  const errors=[];
  try{await command("next");}catch(error){errors.push(error.message);}
  restore();
  const key=`${saved.id}:${saved.resolvedHits??0}`;
  for(let attempt=0;attempt<4&&saved.pending.length;attempt++){try{await command("next");}catch(error){errors.push(error.message);}}
  const unrecognized=errors.filter(message=>!/save refused/.test(message)&&!BOUNDARY_HOLDS.some(hold=>hold.test(message)));
  assert.deepEqual(unrecognized,[],errors.join("\n"));
  if(saved.pending.length) {
    assert.ok(BOUNDARY_HOLDS.some(hold=>hold.test(errors.at(-1))),`still queued without a recognized hold: ${errors.at(-1)}`);
    assert.ok((saved.reconcile??[]).some(note=>note?.hit===key),"the hold leaves its note for the GM");
  }
  if(typeof check==="function")check();
});

// #173 agent-review 7932185629: hazard progress needs a written light record.
for(const steps of [["start:hazard"],["start:hazard","done:hazard"]])test(`a planned light record beside steps ${steps.join(", ")} is malformed`,async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));const key=`${saved.id}:0`;
  const update=lamp.update.bind(lamp);let armed=true;
  lamp.update=async changes=>{if(armed){armed=false;throw new Error("socket lost");}return update(changes);};
  await assert.rejects(command("next"),/socket lost/);assert.equal(hp.v[recordId(b,key,"light")].status,"planned");
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps};
  await malformedNext();assert.equal(lamp.system.durability.value,5);assert.equal(saved.pending.length,1);
});

test("hazard steps without a light record are malformed",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));const key=`${saved.id}:0`;
  hp.v={};hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:hazard","done:hazard"]};
  await malformedNext();assert.equal(lamp.system.durability.value,5);assert.equal(saved.pending.length,1);
});

test("a crew member's protection changed partway through a three-person hit holds with every outstanding injury, kept through a discard",async()=>{
  const [a,m,c]=["Driver","Gunner","Passenger"].map(driver),b=vehicle("Target car",a);
  b.system.crew.push({actorId:m.id,role:"gunner"},{actorId:c.id,role:"passenger"});game.actors.push(a,m,c,b);token(b,0,0,0);
  await command("start");queue({...frontHit(b,26),collision:true});const key=`${saved.id}:0`;
  // Once the driver's injury is done, the gunner's protection changes.
  afterSave(value=>entries(value).some(entry=>entry.steps?.includes(`done:injury:${a.id}`)),()=>{m.system.health.value-=1;});
  const error=await command("next").then(()=>null,error=>error);
  assert.match(error?.message??"",/protection of a crew member this hit injures changed/);
  assert.match(error.message,/Gunner \(\d+ damage[^)]*\)/);assert.match(error.message,/Passenger \(\d+ damage[^)]*\)/);
  assert.doesNotMatch(error.message,/Driver \(/,"the driver's injury is done");
  await execute({action:"discardPendingHit",payload:{key}},gm);
  const texts=saved.reconcile.map(note=>note.text).join("\n");
  assert.match(texts,/Gunner's injury from hit \S+ \(\d+ damage[^)]*\) was not applied/);assert.match(texts,/Passenger's injury from hit \S+ \(\d+ damage[^)]*\) was not applied/);
  assert.doesNotMatch(texts,/Driver's injury/,texts);
});

// #177 agent-review 7932925071.
const spoiler=async b=>{await b.createEmbeddedDocuments("Item",[{name:"Spoiler",type:"equipment",system:{kind:"spoiler",durability:{value:4,max:4},impactDamage:0}}]);return b.items.at(-1);};

test("records moved from the encounter are kept there when a hook edits the store payload in place",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const {id,entry}=await realArmor(b);
  b.system.armor.top.value=17;hp.v=undefined;saved.hitProgress={[id]:{...entry,status:"written"}};
  // The hook removes the moved record from the store write's payload.
  const restore=hookSaves(async(value,write)=>{if(value?.hitProgress?.[id]?.migrated===true)delete value.hitProgress[id];return write(value);});
  await assert.rejects(command("next"),/could not be moved to GM-only storage/);restore();
  assert.ok(saved.hitProgress?.[id],"the encounter still holds the record");assert.equal(b.system.armor.top.value,17);
});

test("a record save whose payload a hook edits in place is not taken as saved",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  hookSaves(async(value,write)=>{for(const entry of entries(value))if(entry?.status==="planned")entry.status="written";return write(value);});
  await assert.rejects(command("next"),/the progress of this hit \(planned damage\) was not saved/);
  assert.equal(b.system.armor.top.value,20);
  // The record saved changed is held, never resumed as written.
  await assert.rejects(command("next"),/saved changed by another write/);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,1);
});

test("a GM handover between the two airfoil writes stops before the second",async()=>{
  const {b}=await setup();const dam=await airdam(b),rear=await spoiler(b);
  b.system.armor.front.value=0;b.system.armor.rear.value=0;b.system.crew=[];queue(frontHit(b,12));
  const original=b.updateEmbeddedDocuments.bind(b);
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(updates.some(update=>update._id===dam.id))game.users.activeGM=owner;return result;};
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{game.users.activeGM=gm;}
  assert.equal(dam.system.durability.value,0);assert.equal(rear.system.durability.value,4,"the second airfoil is not damaged");
});

test("an acknowledged hold whose clearance is cancelled silently keeps its acknowledgment",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`,hold="h1";
  hp.v={[recordId(b,key,"conflict")]:{actor:b.uuid,key,part:"conflict",status:"written",marker:{key,hold}}};
  saved.holdAcks=[`conflict:${key}:${hold}`];
  // The store write is dropped without an error.
  const restore=hookSaves(async(value,write)=>value?.hitProgress&&!Object.keys(value.hitProgress).length?undefined:write(value));
  await assert.rejects(command("next"),/could not be cleared/);restore();
  assert.deepEqual(saved.holdAcks,[`conflict:${key}:${hold}`]);
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);
});

test("records an earlier version left that cannot move stop the queue head with a note the GM discards it from",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;
  saved.hitProgress=[];
  await assert.rejects(command("next"),/could not be moved to GM-only storage/);
  const note=saved.reconcile.find(note=>note.id===`stop:${key}`);assert.ok(note,JSON.stringify(saved.reconcile));assert.match(note.text,/discard the hit/);
  await execute({action:"discardPendingHit",payload:{key:note.hit}},gm);
  await command("next");assert.equal(saved.pending.length,0);assert.equal(b.system.armor.top.value,17);
});
// #177 pre-review on 081b238.
test("a GM handover during a person's injury write stops before their worn armor is written",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"bodyArmor"});const armor=p.items.at(-1);await command("wearPersonalArmor",p,{itemId:armor.id});
  const durability=armor.system.durability.value,update=p.update.bind(p);
  p.update=async changes=>{const result=await update(changes);if("system.health.value" in changes)game.users.activeGM=owner;return result;};
  await command("start");queue(frontHit(b,25));
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{game.users.activeGM=gm;}
  assert.equal(armor.system.durability.value,durability);
});

test("records added to the encounter while they move to GM-only storage stay there",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const {id,entry}=await realArmor(b),other=`${b.uuid}|other:9|steps`;
  b.system.armor.top.value=17;hp.v=undefined;saved.hitProgress={[id]:{...entry,status:"written"}};
  const restore=hookSaves(async(value,write)=>{const result=await write(value);if(value?.hitProgress?.[id]?.migrated===true&&saved.hitProgress&&!saved.hitProgress[other])saved.hitProgress={...saved.hitProgress,[other]:{actor:b.uuid,key:"other:9",part:"steps",steps:[]}};return result;});
  await assert.rejects(command("next"),/changed while they were moved to GM-only storage/);restore();
  assert.ok(saved.hitProgress?.[other],"the newer record stays in the encounter");
});

test("a readiness change while the store is made stops the advance",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitStore;
  const create=JournalEntry.create;JournalEntry.create=async(...args)=>{saved.pendingSweeps=[{id:"sweep"}];return create(...args);};
  try{await assert.rejects(command("next"),/Resolve pending area-sweep casualty selection/);}finally{JournalEntry.create=create;}
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,1);
});

test("a handling refresh a hook cancels keeps the hit pending",async()=>{
  const {b}=await setup();b.system.equipmentHandling=1;queue(frontHit(b,6));
  const original=b.update.bind(b);b.update=async changes=>"system.equipmentHandling" in changes?b:original(changes);
  await assert.rejects(command("next"),/the handling refresh was not saved/);assert.equal(saved.pending.length,1);
});

test("a dependent equipment destruction a hook cancels keeps the hit pending",async()=>{
  const {b}=await setup();await b.createEmbeddedDocuments("Item",[{name:"Spikes",type:"equipment",system:{kind:"bumperSpikes",mount:"front",durability:{value:1,max:1}}}]);const spikes=b.items.at(-1);
  b.system.armor.front.value=0;b.system.crew=[];queue(frontHit(b,6));
  const original=b.updateEmbeddedDocuments.bind(b);b.updateEmbeddedDocuments=async(type,updates)=>updates.some(update=>update._id===spikes.id)?[]:original(type,updates);
  await assert.rejects(command("next"),/the dependent equipment's destruction was not saved/);assert.equal(saved.pending.length,1);
});

// #172 agent-review: a written tire hit's steps are checked against what its
// runner emits (the wheel-loss crash before the damage hazard).
const crashHit=async()=>{
  const {b}=await setup();b.system.tires[0].value=3;
  b.system.tires.push({label:"Tire 2",corner:"rear-left",value:0,max:9,wheelLost:true,missing:true});queue(tireHit(b));
  return b;
};
test("a written tire hit whose damage hazard is done but whose wheel-loss crash step is missing is malformed, so the crash is not replayed",async()=>{
  const b=await crashHit(),key=`${saved.id}:0`;
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.turnState.crash" in update){armed=false;throw new Error("crash failed");}return original(update);};
  await assert.rejects(command("next"),/crash failed/);
  assert.equal(b.system.tires[0].wheelLost,true);assert.ok(!b.system.turnState.crash);
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:hazard","done:hazard"]};
  await malformedNext();
  assert.ok(!b.system.turnState.crash,"the crash is not run again");assert.equal(saved.pending.length,1);
});
test("a written tire hit whose crash and damage hazard ran in the runner's order settles without repeating either",async()=>{
  const b=await crashHit(),key=`${saved.id}:0`;
  failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  assert.deepEqual(stepsSaved(b),["start:tireCrash","done:tireCrash"]);
  const crash=structuredClone(b.system.turnState.crash);
  assert.match(await command("next"),/wheel-loss crash already applied/);
  assert.deepEqual(b.system.turnState.crash,crash);assert.equal(saved.pending.length,0);
});

// A wheelguard record must name the guard saved with the hit's target.
test("a wheelguard record naming another guard than the saved target's is malformed",async()=>{
  const {b,guard}=await guardInterrupted(),key=`${saved.id}:0`,id=recordId(b,key,`guard:${guard.id}`);
  const record=structuredClone(hp.v[id]);delete hp.v[id];
  record.part="guard:Other0000000001";record.marker.guard="Other0000000001";hp.v[recordId(b,key,record.part)]=record;
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});
test("a wheelguard record on a hit whose saved target had no guard is malformed",async()=>{
  const {b,guard}=await guardInterrupted(),key=`${saved.id}:0`,target=hp.v[recordId(b,key,"target")];
  target.marker.guard=null;hp.v[recordId(b,key,`guard:${guard.id}`)].marker.target=targetText(target.marker);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

// A tire record starts from the struck tire the saved target names.
const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};
const noLoss={classChange:0,handlingLost:false,forcedCrash:false,hazards:[]};
test("a tire record whose starting DP is not the saved target's is malformed",async()=>{
  const {b}=await setup();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",{tire:0,tires:"",from:{...fields,durability:6},to:{...fields,durability:3},amount:3,summary:"",events:noLoss},"written");seedTarget(b,key);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});
test("a tire record whose tires at the struck corner are not the saved target's is malformed",async()=>{
  const {b}=await setup();b.system.tires.push({label:"Tire 2",corner:"front-left",value:9,max:9});queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",{tire:0,tires:"",from:fields,to:{...fields,durability:6},amount:3,summary:"",events:noLoss});seedTarget(b,key);
  // The recorded tires leave out the second tire at the struck corner.
  const id=recordId(b,key,"tire");hp.v[id].marker.tires=hp.v[id].marker.tires.split(",[").filter(text=>!text.includes("Tire 2")).join(",[");
  assert.ok(!hp.v[id].marker.tires.includes("Tire 2"));
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});

// The wheel-loss crash is written only while this client still resolves the hit.
test("a GM handover during the wheel-loss crash roll stops the former resolver before the crash is written",async()=>{
  const b=await crashHit();
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="2d6"){armed=false;game.users.activeGM=owner;}return result;}};
  try{await assert.rejects(command("next"),/Only the active GM/);}finally{globalThis.Roll=Base;game.users.activeGM=gm;}
  assert.equal(b.system.tires[0].wheelLost,true);assert.ok(!b.system.turnState.crash,"the crash is not written");
  assert.equal(saved.pending.length,1);
});

// #172 pre-review on eec674b.
test("a wheelguard record whose starting armor is not the armor saved with the target is malformed",async()=>{
  const {b,guard}=await guardInterrupted(),key=`${saved.id}:0`,target=hp.v[recordId(b,key,"target")];
  target.marker.guard={...target.marker.guard,plastic:5};hp.v[recordId(b,key,`guard:${guard.id}`)].marker.target=targetText(target.marker);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
});
test("a wheelguard whose armor changes during a keyed hit's interception roll is not damaged; the hit stops for the GM",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed&&this.formula==="1d6"){armed=false;guard.system.guardArmor.value=3;}return result;}};
  try{await assert.rejects(command("next"),/wheelguard at the front-left tire changed during this hit's interception roll/);}finally{globalThis.Roll=Base;}
  assert.equal(guard.system.guardArmor.value,3);assert.equal(b.system.tires[0].value,9);
  assert.ok(!ids({hitProgress:hp.v}).some(id=>id.includes("|guard:")),"no guard record is planned");
});
for(const cutoff of [null,-1,0.5])test(`a malformed tire cutoff (${cutoff}) stops a tire hit with a flag marker as malformed, applying nothing`,async()=>{
  const {b}=await setup();queue(tireHit(b));saved.hitRecords=true;saved.legacyTiresBefore=cutoff;
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:{durability:9},to:{durability:9}}}};
  await migrateLegacyHitCutoff();
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(b.system.tires[0].value,9);assert.equal(saved.pending.length,1);
  // The GM discards it; the next tire hit is not held by the cutoff.
  queue(tireHit(b));assert.match(await execute({action:"discardPendingHit",payload:{key:`${saved.id}:0`}},gm),/Discarded hit/);
  assert.equal(saved.legacyTiresBefore,1);await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});
test("a done tire-loss hazard is not repeated when the hit's settlement save fails",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;b.system.tires.push({label:"Tire 2",corner:"front-left",value:9,max:9});queue({...tireHit(b),wheelDamage:false});
  let armed=true;
  hookSaves((value,write)=>{if(armed&&Array.isArray(value?.pending)&&value.pending.length===0){armed=false;throw new Error("settlement failed");}return write(value);});
  await assert.rejects(command("next"),/settlement failed/);
  assert.deepEqual(stepsSaved(b),["start:tireHazard:0","done:tireHazard:0"]);
  const handling=b.system.handling;assert.equal(handling,1);
  assert.match(await command("next"),/tire-loss hazard already applied/);
  assert.equal(b.system.handling,handling,"the hazard is not applied twice");assert.equal(saved.pending.length,0);
});

// #173 agent-review on fd02cb6.
test("a discard over an unreadable step history notes a done injury as uncertain, never as not applied",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const key=`${saved.id}:0`;
  let shift=true;hookSaves((value,write)=>{if(shift&&value?.resolvedHits===1){shift=false;throw new Error("queue save failed");}return write(value);});
  await assert.rejects(command("next"),/queue save failed/);
  assert.ok(stepsSaved(b).includes(`done:injury:${p.id}`));const health=p.system.health.value;
  hp.v[recordId(b,key,"steps")].steps="corrupted";
  assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  const notes=saved.reconcile.filter(note=>/injur/.test(note.text));
  assert.ok(!notes.some(note=>/was not applied/.test(note.text)),JSON.stringify(notes));
  assert.ok(notes.some(note=>/Driver's injury from hit \S+ \(\d+ damage.*may or may not have been applied/.test(note.text)),JSON.stringify(notes));
  assert.equal(p.system.health.value,health);
});
for(const end of ["retry","discard"])test(`a departure the GM acknowledged before the hit's ${end} leaves no interrupted-injury note`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const key=`${saved.id}:0`,health=p.system.health.value,crew=structuredClone(b.system.crew);
  let armed=true,fail=true;
  hookSaves(async(value,write)=>{const steps=entries(value).flatMap(entry=>entry.steps??[]);if(fail&&steps.includes(`done:injury:${p.id}`)){fail=false;throw new Error("done save failed");}const result=await write(value);if(armed&&steps.includes(`start:injury:${p.id}`)){armed=false;b.system.crew=[];}return result;});
  await assert.rejects(command("next"),/done save failed|was not saved/);
  b.system.crew=crew;
  const departure=saved.reconcile.find(note=>/no longer aboard/.test(note.text));assert.ok(departure);
  await execute({action:"acknowledgeReconciliation",payload:{id:departure.id}},gm);
  if(end==="retry")await command("next");else await execute({action:"discardPendingHit",payload:{key}},gm);
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,0);
  assert.ok(!(saved.reconcile??[]).some(note=>/injur/.test(note.text)),JSON.stringify(saved.reconcile));
});

// #164 re-review on 0fed546 (issuecomment-7934290036).
for(const cutoff of [null,-1,0.5,"1"])test(`a malformed legacy cutoff (${JSON.stringify(cutoff)}) stops the queue head before any damage`,async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;saved.legacyHitsBefore=cutoff;
  // The earlier version wrote the armor, then failed later in the hit.
  b.system.armor.top.value=17;
  await migrateLegacyHitCutoff();
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(b.system.armor.top.value,17,"the hit is not applied again");assert.equal(saved.pending.length,1);
  // The GM discards it; the next hit is not held by the cutoff.
  queue(turretHit(b));
  assert.match(await execute({action:"discardPendingHit",payload:{key:`${saved.id}:0`}},gm),/Discarded hit/);
  assert.equal(saved.legacyHitsBefore,1);
  await command("next");assert.equal(b.system.armor.top.value,14);assert.equal(saved.pending.length,0);
});
for(const [label,records] of [
  ["a steps record alone",(b,key)=>({[recordId(b,key,"steps")]:{actor:b.uuid,key,part:"steps",steps:["start:hazard"]}})],
  ["an armor record that is not a record",(b,key)=>({[recordId(b,key,"armor")]:null})]
])test(`${label} never releases a legacy hold`,async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();const key=`${saved.id}:0`;
  b.system.armor.top.value=17;hp.v=records(b,key);
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied|is malformed/);
  assert.equal(b.system.armor.top.value,17,"no fresh damage is computed");assert.equal(saved.pending.length,1);
});
test("a weapon another write damages to this hit's result before the first item write is never taken as this hit's, on any retry",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));await realArmor(b);
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{weapon.system.durability.value=1;});
  for(let retry=0;retry<3;retry++)await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written|is held for the GM|already shows this hit's damage/);
  assert.equal(saved.pending.length,1);assert.ok(!stepsSaved(b).includes("done:items"));
});

// #173 Codex r5010930849 / r5010930855 on 1869405.
test("a departure whose note save is refused still leaves the departure note when the hit settles",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,crew=structuredClone(b.system.crew);
  let armed=true,refuse=true;
  hookSaves(async(value,write)=>{
    if(refuse&&(value?.reconcile??[]).some(note=>/\|aboard:/.test(note?.id??""))){refuse=false;throw new Error("note save refused");}
    const steps=entries(value).flatMap(entry=>entry.steps??[]),result=await write(value);
    if(armed&&steps.includes(`start:injury:${p.id}`)){armed=false;b.system.crew=[];}
    return result;
  });
  await assert.rejects(command("next"),/note save refused|was not saved/);
  b.system.crew=crew;await command("next");
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,0);
  const notes=(saved.reconcile??[]).filter(note=>/Driver/.test(note.text)&&/injur/.test(note.text));
  assert.equal(notes.length,1,JSON.stringify(saved.reconcile));assert.match(notes[0].text,/was no longer aboard when hit \S+ would have injured them \(\d+ damage/);
});
test("a pedestrian hit whose legacy hold is acknowledged and whose injury update then fails retries the injury",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;await command("start");queue({actorUuid:p.uuid,weapon:true,amount:2});
  await asLegacy();
  const health=p.system.health.value,update=p.update.bind(p);let armed=true;
  p.update=async changes=>{if(armed&&"system.health.value" in changes){armed=false;throw new Error("socket lost");}return update(changes);};
  await assert.rejects(command("next"),/socket lost/);assert.equal(p.system.health.value,health);
  await command("next");
  assert.ok(p.system.health.value<health,"the injury applies once on retry");assert.equal(saved.pending.length,0);
});

// #173 Codex r5011034061 on 0d48dfa: a saved departure is honoured before any injury.
test("a crew member who leaves during the armor write, whose departure note is refused, is not injured when they rejoin",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,crew=structuredClone(b.system.crew);
  const update=b.update.bind(b);let leave=true;
  b.update=async changes=>{const result=await update(changes);if(leave&&Object.keys(changes).some(path=>path.startsWith("system.armor"))){leave=false;b.system.crew=[];}return result;};
  let refuse=true;
  hookSaves(async(value,write)=>{if(refuse&&(value?.reconcile??[]).some(note=>/\|aboard:/.test(note?.id??""))){refuse=false;throw new Error("note save refused");}return write(value);});
  await assert.rejects(command("next"),/note save refused|was not saved/);
  b.system.crew=crew;await command("next");
  assert.equal(p.system.health.value,health,"the departure stands: the GM's note, never automatic damage");assert.equal(saved.pending.length,0);
  const notes=(saved.reconcile??[]).filter(note=>/Driver/.test(note.text)&&/injur/.test(note.text));
  assert.equal(notes.length,1,JSON.stringify(saved.reconcile));assert.match(notes[0].text,/was no longer aboard when hit \S+ would have injured them \(25 damage|was no longer aboard when hit \S+ would have injured them \(\d+ damage/);
});

// #173 agent-review 7935037004 on 0d48dfa.
test("a crew member who leaves before their injury step starts, whose departure note is refused, is not injured when they rejoin",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,crew=structuredClone(b.system.crew);
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{b.system.crew=[];});
  let refuse=true;
  hookSaves(async(value,write)=>{if(refuse&&(value?.reconcile??[]).some(note=>/\|aboard:/.test(note?.id??""))){refuse=false;throw new Error("note save refused");}return write(value);});
  await assert.rejects(command("next"),/note save refused|was not saved/);
  b.system.crew=crew;await command("next");
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,0);
  const notes=(saved.reconcile??[]).filter(note=>/Driver/.test(note.text)&&/injur/.test(note.text));
  assert.equal(notes.length,1,JSON.stringify(saved.reconcile));assert.match(notes[0].text,/was no longer aboard when hit \S+ would have injured them \(\d+ damage/);
});

for(const end of ["retry","discard"])test(`a departure note the GM acknowledged after its noted mark failed is never recreated on ${end}`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const key=`${saved.id}:0`,health=p.system.health.value;
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{b.system.crew=[];});
  let refuse=true;
  hookSaves(async(value,write)=>{if(refuse&&entries(value).some(entry=>/^aboard:/.test(entry?.part??"")&&entry.marker?.noted===true)){refuse=false;throw new Error("noted mark refused");}return write(value);});
  await assert.rejects(command("next"),/noted mark refused|was not saved/);
  const id=`${b.uuid}|${key}|aboard:${p.id}`;assert.ok(saved.reconcile.some(note=>note.id===id),"the note saved");
  await execute({action:"acknowledgeReconciliation",payload:{id}},gm);
  if(end==="retry")await command("next");
  else assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  assert.equal(saved.pending.length,0);assert.equal(p.system.health.value,health);
  assert.ok(!(saved.reconcile??[]).some(note=>/no longer aboard/.test(note.text)),JSON.stringify(saved.reconcile));
});

test("a discard over a pedestrian's unreadable step history keeps the injury's damage in an uncertain note",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,0,0);canvas.scene=scene;await command("start");
  queue({actorUuid:p.uuid,weapon:true,amount:2});const key=`${saved.id}:0`;
  hp.v={[recordId(p,key,"steps")]:{actor:p.uuid,key,part:"steps",steps:"corrupted"}};
  await assert.rejects(command("next"),MALFORMED("Walker"));
  assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);
  const notes=saved.reconcile.filter(note=>/injur/.test(note.text));
  assert.ok(notes.some(note=>/Walker's injury from hit \S+ \(2 damage\) may or may not have been applied/.test(note.text)),JSON.stringify(saved.reconcile));
});

// #178 agent-review 7934940661.
test("a handling refresh a hook drops the handling field from keeps the hit pending",async()=>{
  const {b}=await setup();b.system.equipmentHandling=1;queue(frontHit(b,6));
  const original=b.update.bind(b);b.update=async changes=>{if("system.equipmentHandling" in changes)delete changes["system.handling"];return original(changes);};
  await assert.rejects(command("next"),/the handling refresh was not saved/);assert.equal(saved.pending.length,1);
});

test("an armor record a hook drops as it is marked written holds the hit, never applying it twice",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  let armed=true;
  hookSaves(async(value,write)=>{
    const [id,entry]=Object.entries(value?.hitProgress??{}).find(([,entry])=>entry.part==="armor"&&entry.status==="written")??[];
    if(!armed||!entry)return write(value);
    armed=false;const kept={...value.hitProgress};delete kept[id];return write({...value,hitProgress:kept});
  });
  await assert.rejects(command("next"),/the progress of this hit \(damage written\) was not saved.*The hit is held for the GM/);
  assert.equal(b.system.armor.top.value,17);
  for(let retry=0;retry<2;retry++)await assert.rejects(command("next"),/held|saved changed by another write/);
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
});

test("a store repair still owed when the encounter ends is made before the next encounter's first hit",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  hp.v=null;await assert.rejects(command("next"),MALFORMED("Target car"));
  const create=JournalEntry.create;JournalEntry.create=async()=>{throw new Error("journal unavailable");};
  try{await execute({action:"discardPendingHit",payload:{key}},gm);}finally{JournalEntry.create=create;}
  assert.equal(saved.hitStoreRepair,true);
  await command("end");await command("start");
  assert.equal(saved.hitStoreRepair,true);
  queue(turretHit(b));await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);assert.equal(saved.hitStoreRepair,undefined);
});

// #178 pre-review on c75ebd5.
test("a keyed tire hit's hazard write a hook cancels keeps the hit pending",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const original=b.update.bind(b);b.update=async update=>"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)?b:original(update);
  // On this branch a tire hit's damage hazard is its own step (controlStep).
  await assert.rejects(command("next"),/Target car: the (tire )?damage hazard was not saved/);assert.equal(saved.pending.length,1);
});

test("a second airfoil write that undoes the first stops the airfoil step",async()=>{
  const {b}=await setup();const dam=await airdam(b),rear=await spoiler(b);
  b.system.armor.front.value=0;b.system.armor.rear.value=0;b.system.crew=[];queue(frontHit(b,12));
  const original=b.updateEmbeddedDocuments.bind(b);
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(updates.some(update=>update._id===rear.id))dam.system.durability.value=4;return result;};
  await assert.rejects(command("next"),/Target car: the airfoil damage was not saved/);assert.equal(saved.pending.length,1);
});

// #175 agent-review 7935003161: another client's edit landing during a hit's
// write. The stubs pass their write options to update hooks, as Foundry does.
const deferred=()=>new Promise(resolve=>setTimeout(resolve,0));
test("an item edit another client saves while a hit's item write is in flight holds the hit",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));registerGameplay();
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates,options)=>{
    if(armed&&updates.some(update=>update._id===weapon.id)){armed=false;await deferred();weapon.system.durability.value=2;hooks.updateItem(weapon,{system:{durability:{value:2}}},{},"other-user");}
    const result=await original(type,updates,options);
    for(const update of updates)hooks.updateItem(b.items.get(update._id),update,options,game.user.id);
    return result;
  };
  await assert.rejects(command("next"),/Test gun: another edit landed while this hit's write was being saved, so it may have been written over.*The hit is held for the GM/);
  assert.equal(saved.pending.length,1);
  await assert.rejects(command("next"),/another edit landed.*Nothing was applied/);assert.equal(saved.pending.length,1);
});

test("a vehicle edit another client saves while a hit's armor write is in flight holds the hit; the hit's own writes never do",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));registerGameplay();
  const original=b.update.bind(b);let armed=true;
  b.update=async(update,options)=>{
    if(armed&&Object.keys(update).some(path=>path.startsWith("system.armor"))){armed=false;await deferred();hooks.updateActor(b,{name:"Renamed"},{},"other-user");}
    const result=await original(update,options);hooks.updateActor(b,update,options,game.user.id);return result;
  };
  await assert.rejects(command("next"),/Target car: another edit landed while this hit's write was being saved.*The hit is held for the GM/);
  assert.equal(saved.pending.length,1);
});

test("a hit whose own writes are the only updates seen resolves",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));registerGameplay();
  const update=b.update.bind(b),items=b.updateEmbeddedDocuments.bind(b);
  b.update=async(data,options)=>{const result=await update(data,options);hooks.updateActor(b,data,options,game.user.id);return result;};
  b.updateEmbeddedDocuments=async(type,rows,options)=>{const result=await items(type,rows,options);for(const row of rows)hooks.updateItem(b.items.get(row._id),row,options,game.user.id);return result;};
  await command("next");assert.equal(saved.pending.length,0);assert.ok(weapon.system.durability.value<3);
});

test("a control write that throws without changing anything is not taken as saved",async()=>{
  const {b}=await setup({turret:true});b.system.armor.top.value=1;b.system.handling=-6;queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async(update,options)=>{if(armed&&"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)&&b.system.handling===update["system.handling"]){armed=false;throw new Error("control hook failed");}return original(update,options);};
  await assert.rejects(command("next"),/control hook failed/);
});

// #178 review 7935493304 on 10e7bff and its pre-review. On this branch a
// tire hit keeps GM-only records, never a flag marker, so releasing its
// hold clears the records alone.
test("an acknowledged write-conflict hold on a tire hit applies the hit in full",async()=>{
  const {b}=await setup();queue(tireHit(b));registerGameplay();const before=b.system.tires[0].value,original=b.update.bind(b);let armed=true;
  b.update=async(update,options)=>{
    if(armed&&Object.keys(update).some(path=>path.startsWith("system.tires"))){armed=false;await deferred();hooks.updateActor(b,{name:"Renamed"},{},"other-user");}
    const result=await original(update,options);hooks.updateActor(b,update,options,game.user.id);return result;
  };
  await assert.rejects(command("next"),/another edit landed while this hit's write was being saved.*The hit is held for the GM/);
  const lost=before-b.system.tires[0].value;b.system.tires[0].value=before-1;
  await execute({action:"acknowledgeReconciliation",payload:{id:conflictNote().id}},gm);
  await command("next");
  assert.equal(saved.pending.length,0);assert.equal(b.system.tires[0].value,before-1-lost);assert.equal(marker(b),undefined);
});

test("a progress save whose store cannot be read back leaves the hit pending, not held",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const top=b.system.armor.top.value;let ownership;
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="written"),()=>{ownership=storeEntry().ownership;storeEntry().ownership={default:3};});
  await assert.rejects(command("next"),error=>/the progress of this hit \(.*\) was not saved/.test(error.message)&&!/held for the GM/.test(error.message));
  assert.equal(conflictNote(),undefined);storeEntry().ownership=ownership;const damaged=b.system.armor.top.value;assert.ok(damaged<top);
  await command("next");assert.equal(saved.pending.length,0);assert.equal(b.system.armor.top.value,damaged);
});

const stores=()=>game.journal.filter(entry=>entry.flags?.["ballistic-asphalt"]?.hitStore).length;
for(const fail of ["not active GM","save"])test(`no hit-progress store is left when ${fail==="save"?"the encounter save fails to name it":"the caller is not the active GM"}`,async()=>{
  await setup({turret:true});delete saved.hitStore;const before=stores();
  const restore=fail==="save"?hookSaves(async()=>{throw new Error("encounter save failed");}):(game.users.activeGM=owner,()=>{game.users.activeGM=gm;});
  try{await assert.rejects(ensureHitStore(),fail==="save"?/encounter save failed/:/Only the active GM/);}finally{restore();}
  assert.equal(stores(),before);assert.equal(saved.hitStore,undefined);
});

for(const acknowledged of [false,true])test(`a note-only conflict hold${acknowledged?" the GM acknowledged":""} whose target is gone waits for the GM`,async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`,note=`conflict:${key}:lost`;
  if(acknowledged)saved.holdAcks=[note];else saved.reconcile=[...(saved.reconcile??[]),{id:note,text:"held",hit:key}];
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.match(await execute({action:"discardPendingHit",payload:{key}},gm),/Discarded hit/);}finally{back();}
});

// #172 agent-review 7935116463 on baa4107.
// A valid tire record for a guarded vehicle (its HC), and its bypass guard record.
const guardedTire=(b,amount,durability)=>{const record=tireRecord(amount,durability);for(const side of ["from","to"])record[side].handlingClass=b.system.handlingClass;return record;};
const seedBypass=(b,guard,key,status="written")=>{hp.v[recordId(b,key,`guard:${guard.id}`)]={actor:b.uuid,key,part:`guard:${guard.id}`,status,marker:{key,...validGuard(b,guard,key,3)}};};
test("a tire record without the guard record its guarded target requires is malformed",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",guardedTire(b,3,6),"written");seedTarget(b,key);
  await malformedNext();
  assert.equal(b.system.tires[0].value,9);assert.equal(guard.system.guardArmor.value,2);assert.equal(saved.pending.length,1);
});

test("a written tire record with its guarded target's bypass record resumes",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  seed(b,key,"tire",guardedTire(b,3,6),"planned");seedTarget(b,key);seedBypass(b,guard,key);
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

for(const tire of [0,5])test(`an orphan steps record with no target record writes nothing${tire?" (tire not on the vehicle)":""}`,async()=>{
  const {b}=await setup();queue({...tireHit(b),tire});const key=`${saved.id}:0`;
  hp.v={[recordId(b,key,"steps")]:{actor:b.uuid,key,part:"steps",steps:["start:hazard","done:hazard"]}};
  const before=JSON.stringify(hp.v);
  await malformedNext();
  assert.equal(JSON.stringify(hp.v),before,"no target record is written");assert.equal(b.system.tires[0].value,9);
});

test("a struck tire changed after its target saves stops before the wheelguard roll",async()=>{
  const {b,guard}=await guarded();queue({...tireHit(b),amount:5});
  afterSave(value=>entries(value).some(entry=>entry?.part==="target"),()=>{b.system.tires[0].value=8;});
  const Base=Roll;let rolled=0;
  globalThis.Roll=class extends Base{async evaluate(){if(this.formula==="1d6")rolled++;return super.evaluate();}};
  try{await assert.rejects(command("next"),/changed since this hit struck/);}finally{globalThis.Roll=Base;}
  assert.equal(rolled,0,"no interception roll");assert.equal(guard.system.guardArmor.value,2);
});

test("a planned guard bypass whose tire changed since is not marked written",async()=>{
  const {b,guard}=await guarded();queue(tireHit(b));const key=`${saved.id}:0`;
  hp.v={};seedTarget(b,key);
  seedBypass(b,guard,key,"planned");
  b.system.tires[0].value=8;
  await assert.rejects(command("next"),/changed since this hit struck/);
  assert.equal(hp.v[recordId(b,key,`guard:${guard.id}`)].status,"planned");
});
