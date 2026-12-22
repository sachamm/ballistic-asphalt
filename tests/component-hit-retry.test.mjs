// SPDX-License-Identifier: GPL-3.0-only
// Phase-end component hits (light, tire, turret) write their damage, then run
// the damage hazard. A failure after the damage saved must not apply it twice.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,migrateLegacyHitCutoff,registerGameplay} from "../module/services/gameplay.mjs";
import {planHit} from "../module/services/component-hits.mjs";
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
const seed=(actor,key,part,value,status="planned")=>seedRaw(actor,key,part,{actor:actor.uuid,key,part,status,marker:{key,...value}});
const MALFORMED=name=>new RegExp(`progress record for ${name} is malformed; nothing was applied`);
// The next command refuses the target car's malformed record.
const malformedNext=()=>assert.rejects(command("next"),MALFORMED("Target car"));
// A saved change whose write was never confirmed holds for the GM.
const HELD=what=>new RegExp(`${what} already shows this hit's damage, but its write was never confirmed`);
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
  assert.deepEqual([marker(lamp).from,marker(lamp).to],[{durability:5},{durability:2}]);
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
  lamp.flags={[FLAG]:{componentHit:"garbage"}};
  await assert.rejects(command("next"),/progress marker on Armored vehicle spotlight is malformed; nothing was applied/);
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  // A marker for this hit with a missing field is malformed too.
  lamp.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`}}};
  await assert.rejects(command("next"),/is malformed/);assert.equal(lamp.system.durability.value,5);
  // Another hit's marker is ignored, but a malformed counter stops first.
  lamp.flags={[FLAG]:{componentHit:{key:"older:7",value:5}}};
  saved.resolvedHits=-1;
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);
  saved.resolvedHits=0;await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,0);
});

test("the tire and turret paths stop on a malformed marker for their hit",async()=>{
  const {b,weapon}=await setup({turret:true});queue(tireHit(b));
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,value:"x"}}};
  await assert.rejects(command("next"),/progress marker on Target car is malformed/);assert.equal(b.system.tires[0].value,9);
  b.flags={};await command("next");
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
  assert.equal(lamp.system.durability.value,2);assert.deepEqual(marker(lamp).to,{durability:2});
  assert.equal(baseLamp.system.durability.value,5);assert.equal(marker(baseLamp),undefined);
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

test("a turret hit on bare armor is planned in the encounter before any write and damages the weapon once",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=0;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true,planned;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;planned=structuredClone(hp.v);throw new Error("item write failed");}return original(type,updates);};
  await assert.rejects(command("next"),/item write failed/);
  // The armor write is recorded as confirmed before the item write.
  assert.equal(Object.values(planned)[0].status,"applied");assert.equal(weapon.system.durability.value,3);
  await command("next");
  assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,0);
});

test("a destroyed tire's loss events are recorded with the hit and replayed on retry without changing HC again",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));failControlOnce(b);
  await assert.rejects(command("next"),/control hook failed/);
  const handlingClass=b.system.handlingClass,recorded=marker(b);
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
  delete saved.resolvedHits;guard.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,amount:"x"}}};
  await assert.rejects(command("next"),/progress marker on .* is malformed/);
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

test("a partly saved rocket pod update holds for the GM, then writes its damage once after it is restored",async()=>{
  const {b,weapon}=await setup({turret:true});Object.assign(weapon.system,{rocketPod:true,rockets:10});
  b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>original(type,armed?(armed=false,updates.map(({"system.rockets":dropped,...rest})=>rest)):updates);
  await assert.rejects(command("next"),/turret weapon damage not recorded \(Test gun rockets still 10, expected 6\)/);
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.rockets,10);
  await assert.rejects(command("next"),HELD("Test gun"));
  weapon.system.durability.value=3;
  await command("next");
  // 2 DP lost, so 4 rockets lost, once.
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.rockets,6);assert.equal(saved.pending.length,0);
});

test("a null marker or one naming another component or a non-turret item is malformed",async()=>{
  const {b,lamp,weapon}=await setup({light:true,turret:true});queue(lightHit(b,lamp));
  lamp.flags={[FLAG]:{componentHit:null}};
  await assert.rejects(command("next"),/progress marker on Armored vehicle spotlight is malformed/);
  lamp.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,light:"other",from:{durability:5},to:{durability:2}}}};
  await assert.rejects(command("next"),/progress marker on Armored vehicle spotlight is malformed/);
  assert.equal(lamp.system.durability.value,5);
  lamp.flags={};await command("next");
  queue(turretHit(b));const real=await realArmor(b);
  tamper(real,m=>{m.items=[{id:lamp.id,from:{durability:5},to:{durability:4}}];});
  await malformedNext();
  tamper(real,m=>{m.items=[{id:weapon.id,mount:"front",from:{durability:3},to:{durability:2}}];});
  await malformedNext();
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
  assert.deepEqual(recorded.items.map(record=>weapon.id===record.id?weapon.system.durability.value:null),recorded.items.map(record=>record.to.durability));
  assert.equal(saved.pending.length,0);
});

test("a wheelguard saved with only one armor field is completed from the marker without a new roll",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.armor.front={value:20,max:20,metal:1,metalMax:1};
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:1});
  await command("start");queue({...tireHit(b),amount:6,dice:[6]});dropField(guard,"system.guardMetal.value");
  await assert.rejects(command("next"),/damage not recorded \(saved 0\/1\/0, expected 0\/0\/0\)/);
  const recorded=marker(guard);assert.notDeepEqual([guard.system.guardArmor.value,guard.system.guardMetal.value],[recorded.to.plastic,recorded.to.metal]);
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

test("HC saved without the tire write is not applied again on retry",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));dropFields(b,["system.tires"]);
  await assert.rejects(command("next"),/tire 1 damage not recorded/);
  assert.equal(b.system.handlingClass,0);assert.equal(b.system.tires[0].value,3);
  await command("next");
  assert.equal(b.system.handlingClass,0,"HC drops once, 3 to 0");assert.equal(b.system.tires[0].value,0);assert.equal(b.system.tires[0].wheelLost,true);assert.equal(saved.pending.length,0);
});

test("a tire write saved without its HC and handling fields completes them on retry",async()=>{
  const {b}=await setup();b.system.tires[0].value=3;queue(tireHit(b));dropFields(b,["system.handlingClass","system.handling"]);
  await assert.rejects(command("next"),/tire 1 damage not recorded/);
  assert.equal(b.system.tires[0].value,0);assert.equal(b.system.handlingClass,3);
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
  const {b,lamp,weapon}=await setup({light:true,turret:true});
  Object.assign(weapon.system,{rocketPod:true,rockets:10});b.system.armor.top.value=1;b.system.tires[0].value=3;
  const actorWrites=capture(b),lampWrites=capture(lamp),itemWrites=[];
  const embedded=b.updateEmbeddedDocuments.bind(b);b.updateEmbeddedDocuments=async(type,updates)=>{itemWrites.push(...updates);return embedded(type,updates);};
  queue(lightHit(b,lamp));await command("next");
  assertCovered(lampWrites,marker(lamp),{"system.durability.value":"durability"});
  queue(tireHit(b));await command("next");
  assertCovered(actorWrites,marker(b),{"system.tires":["durability","wheelLost","missing"],"system.handlingClass":"handlingClass","system.handling":"handling"});
  assert.ok(Object.hasOwn(marker(b).to,"handling"),"a lost wheel's handling is recorded");
  actorWrites.length=0;
  queue({...turretHit(b),fireModifier:1,burnDuration:1});await command("next");
  const turret=markerOf(b,"armor");
  assertRecorded(actorWrites,turret,{"system.armor.top.value":"plastic","system.armor.top.metal":"metal","system.turnState.fireEffects":"fire"});
  const paths={"system.durability.value":"durability","system.rockets":"rockets"};
  assert.ok(itemWrites.length>0);
  for(const update of itemWrites){const record=turret.items.find(entry=>entry.id===update._id);assert.ok(record);for(const path of Object.keys(update).filter(path=>path!=="_id"))assert.ok(Object.hasOwn(record.to,paths[path]),`${path} is recorded`);}
});

test("every field of a wheelguard damage write is recorded in its marker",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  const writes=capture(guard);await command("next");
  assertCovered(writes,marker(guard),{"system.guardArmor.value":"plastic","system.guardMetal.value":"metal","system.durability.value":"durability"});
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
  lamp.system.durability.value=2;lamp.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,light:lamp.id,from:{durability:2},to:{durability:5}}}};
  await assert.rejects(command("next"),/progress marker on Armored vehicle spotlight is malformed/);assert.equal(lamp.system.durability.value,2);
  saved.pending.length=0;queue(tireHit(b));
  const fields={durability:9,wheelLost:1,missing:false,handlingClass:3};
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:fields,to:{...fields,durability:6},amount:3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]}}}};
  await assert.rejects(command("next"),/progress marker on Target car is malformed/);assert.equal(b.system.tires[0].value,9);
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
  assert.ok(stale.items.every(item=>item.from.durability===3),"the stale plan was made against the old weapon");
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
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:fields,to:{...fields,durability:12},amount:0,summary:"",events}}};
  await assert.rejects(command("next"),/progress marker on Target car is malformed/);assert.equal(b.system.tires[0].value,9);
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:{...fields,wheelLost:true},to:fields,amount:0,summary:"",events}}};
  await assert.rejects(command("next"),/progress marker on Target car is malformed/);
  saved.pending.length=0;queue(turretHit(b));
  b.flags={};const real=await realArmor(b);
  tamper(real,m=>{m.to={plastic:25,metal:0};});
  await malformedNext();
  tamper(real,m=>{m.items=[{id:weapon.id,mount:"turret",from:{durability:1},to:{durability:3}}];});
  await malformedNext();
  assert.equal(b.system.armor.top.value,20);assert.equal(weapon.system.durability.value,3);
});

test("a wheelguard marker that would raise its armor is malformed",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:5});
  guard.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,guard:guard.id,amount:0,summary:"",from:{plastic:2,metal:0,durability:1},to:{plastic:5,metal:0,durability:1}}}};
  await assert.rejects(command("next"),/progress marker on .* is malformed/);assert.equal(guard.system.guardArmor.value,2);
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
  const recorded=marker(b);assert.deepEqual([recorded.from.handling,recorded.to.handling],[-8,-6]);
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

test("crew injuries interrupted after they started are not repeated; the hit holds until the GM discards it",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const update=p.update.bind(p);let armed=true;
  // It saves, then a hook changes the person and the write throws.
  p.update=async changes=>{const result=await update(changes);if(armed){armed=false;p.system.health.value-=1;throw new Error("socket lost");}return result;};
  await assert.rejects(command("next"),/socket lost/);
  p.update=update;
  const health=p.system.health.value,armor=structuredClone(b.system.armor),held=/Target car: the crew injuries from this hit were interrupted and are not repeated\. Apply what is missing by hand, then discard the hit/;
  await assert.rejects(command("next"),held);await assert.rejects(command("next"),held);
  assert.equal(p.system.health.value,health);assert.deepEqual(b.system.armor,armor);assert.equal(saved.pending.length,1);
  assert.match(await execute({action:"discardPendingHit",payload:{key:`${saved.id}:0`}},gm),/Discarded hit/);
  assert.equal(saved.pending.length,0);assert.equal(p.system.health.value,health);assert.deepEqual(b.system.armor,armor);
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

test("a light or tire hit queued before the upgrade keeps its flag marker and is not held",async()=>{
  const {b}=await setup();queue(tireHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();
  await command("next");
  assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);assert.deepEqual(saved.reconcile??[],[]);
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

// Another write changes the turret weapon before or while its item write is issued.
const ISSUED=value=>entries(value).some(entry=>entry.steps?.includes("start:items"));
for(const [label,when,change,error,retry=error] of [
  ["lowered to this hit's result before its issue","armor",weapon=>{weapon.system.durability.value=1;},/Test gun was changed by another write before this hit's damage was written/],
  ["lowered to this hit's result while its issue saves","issue",weapon=>{weapon.system.durability.value=1;},/Test gun was changed by another write before this hit's damage was written/],
  ["damaged to another value while its issue saves","issue",weapon=>{weapon.system.durability.value=2;},/Test gun durability is 2, neither its value before this hit \(3\) nor after it \(1\); nothing more was applied/],
  ["remounted while its issue saves","issue",weapon=>{weapon.system.mount="front";},/Test gun changed \(remounted or reconfigured\) since this hit struck; nothing more was applied/]
])test(`a turret weapon ${label} is kept, and the retry does not take the change as this hit's`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  let armed=true;const fire=()=>{if(armed){armed=false;change(weapon);}};
  if(when==="armor"){const original=b.update.bind(b);b.update=async update=>{const result=await original(update);if("system.armor.top.value" in update)fire();return result;};}
  else hookSaves(async(value,write)=>{const result=await write(value);if(ISSUED(value))fire();return result;});
  await assert.rejects(command("next"),error);const kept=structuredClone(weapon.system);
  assert.ok(!ISSUED({hitProgress:hp.v}),"no issue mark stands for a write never sent");
  await assert.rejects(command("next"),retry);
  assert.deepEqual(weapon.system,kept);assert.equal(saved.pending.length,1);
});

for(const [label,change,durability] of [["a repair",weapon=>{weapon.system.durability.value=3;},3],["a remount",weapon=>{weapon.system.mount="front";},1]])test(`a done item step is neither repeated nor rechecked after ${label}`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry.part==="armor"&&entry.status==="written")){armed=false;throw new Error("settings unavailable");}return write(value);});
  await assert.rejects(command("next"),/settings unavailable/);
  assert.equal(weapon.system.durability.value,1);change(weapon);
  await command("next");assert.equal(weapon.system.durability.value,durability);assert.equal(saved.pending.length,0);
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
  ["a turret record naming a weapon no longer in the turret",async({b,weapon})=>{b.system.armor.top.value=1;queue(turretHit(b));const real=await realArmor(b);tamper(real,()=>{},"applied");b.system.armor.top.value=real.entry.marker.to.plastic;weapon.system.mount="front";}],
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

for(const [label,change] of [["remounted",weapon=>{weapon.system.mount="rear";}],["moved to cargo",weapon=>{weapon.system.location="cargo";}]])test(`a body-mounted weapon ${label} after the plan saves is not damaged as struck`,async()=>{
  const {b}=await setup();await gun(b);const weapon=b.items.find(item=>item.type==="weapon");b.system.armor.front.value=1;queue(frontHit(b,6));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.armor.front.value" in update){armed=false;change(weapon);}return result;};
  await assert.rejects(command("next"),/Test gun changed \(remounted or reconfigured\) since this hit struck/);
  assert.equal(weapon.system.durability.value,3);
});

test("a door that closes while a keyed hit's door roll is made stops the hit before any plan",async()=>{
  const {b}=await setup();b.system.doors={front:true};queue(frontHit(b,6));const Base=Roll;let armed=true;
  globalThis.Roll=class extends Base{async evaluate(){const result=await super.evaluate();if(armed){armed=false;b.system.doors.front=false;}return result;}};
  try{await assert.rejects(command("next"),/changed while this hit's damage was being prepared; nothing was applied/);}finally{globalThis.Roll=Base;}
  assert.equal(b.system.armor.front.value,20);assert.equal(Object.keys(hp.v??{}).length,0);
  await command("next");assert.equal(b.system.armor.front.value,14,"the retry reads the closed door");assert.equal(saved.pending.length,0);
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

test("a door that closes while a keyed hit's plan saves withdraws the plan; the retry reads the closed door",async()=>{
  const {b}=await setup();b.system.doors={front:true};queue(frontHit(b,6));
  afterSave(value=>entries(value).some(entry=>entry?.status==="planned"),()=>{b.system.doors.front=false;});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded; nothing was applied/);
  assert.equal(b.system.armor.front.value,20);assert.deepEqual(openRecords(b),[]);
  await command("next");assert.equal(b.system.armor.front.value,14);assert.equal(saved.pending.length,0);
});

// A hook that edits the outgoing fire effect in place.
function editFireInPlace(actor) {
  const original=actor.update.bind(actor);let armed=true;
  actor.update=async update=>{const effects=update["system.turnState.fireEffects"];if(armed&&effects){armed=false;effects.at(-1).modifier=5;}return original(update);};
}
for(const retry of [false,true])test(`a fire effect a hook edits in place on the ${retry?"retry's":"first"} write does not change what is expected`,async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));
  if(retry){dropField(b,"system.turnState.fireEffects");await assert.rejects(command("next"));assert.deepEqual(fireOf(b,`${saved.id}:0`),[]);b.system.armor.top.value=20;}
  editFireInPlace(b);
  await assert.rejects(command("next"),/the fire effect saved for this hit differs from the one recorded \(modifier 1,/);
  assert.equal(markerOf(b,"armor").fire.modifier,1);assert.equal(saved.pending.length,1);
});

test("an upgrade with a malformed hit count saves no cutoff until the count is repaired, so the head still waits",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;saved.resolvedHits=-1;
  await migrateLegacyHitCutoff();assert.equal(saved.legacyHitsBefore,undefined);
  await assert.rejects(command("next"),/pending-hit progress record is malformed/);assert.equal(saved.legacyHitsBefore,undefined);
  saved.resolvedHits=0;
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(saved.legacyHitsBefore,1);assert.equal(b.system.armor.top.value,20);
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

test("a refused item write whose issue mark cannot be withdrawn holds the hit for the GM",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const restore=refuseAfter(ISSUED,()=>{weapon.system.durability.value=1;},1);
  await assert.rejects(command("next"),/Test gun was changed by another write.*could not be withdrawn \(.*\), so the hit is held for the GM/);restore();
  assert.ok(ISSUED({hitProgress:hp.v}),"the issue mark is still saved");assert.ok(conflictNote());
  await assert.rejects(command("next"),/undo any part of the hit already applied, then acknowledge this note/);
  assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,1);
});

test("a refused item write whose issue withdrawal and hold both fail stops for the GM, never taking the change as this hit's",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const restore=refuseAfter(ISSUED,()=>{weapon.system.durability.value=1;},3);
  await assert.rejects(command("next"),/nor the hit held/);restore();
  assert.ok(ISSUED({hitProgress:hp.v}));
  await assert.rejects(command("next"),HELD("Test gun"));
  assert.equal(weapon.system.durability.value,1);assert.equal(b.system.armor.top.value,0);assert.equal(saved.pending.length,1);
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

test("a tire flag marker claiming to be written is not taken as applied",async()=>{
  const {b}=await setup();queue(tireHit(b));
  const fields={durability:9,wheelLost:false,missing:false,handlingClass:3};
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0,from:fields,to:{...fields,durability:6},amount:3,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:false,hazards:[]},written:true}}};
  await command("next");
  assert.equal(b.system.tires[0].value,6,"the recorded damage is written once");assert.equal(saved.pending.length,0);
});

test("a recorded crew member removed before the injuries run stops the hit, never marking the injuries done",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=failInjuryOnce(p);
  await assert.rejects(command("next"),/socket lost/);restore();
  game.actors.splice(game.actors.indexOf(p),1);
  await assert.rejects(command("next"),new RegExp(`a crew member this hit injures \\(${p.id}, \\d+ damage\\) no longer exists; nothing more was applied`));
  assert.ok(!stepsSaved(b).includes("done:injuries"));assert.equal(saved.pending.length,1);
  assert.ok(saved.reconcile.some(note=>note.id===`stop:${saved.id}:0`),"the GM can discard it");
});

test("a bare-armor hit whose applied and written marks each fail once damages its weapon once",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=0;queue(turretHit(b));
  failRecordSave("applied");
  await assert.rejects(command("next"),/damage applied\) was not saved/);
  assert.equal(weapon.system.durability.value,3);
  failRecordSave("written");
  await assert.rejects(command("next"),/damage written\) was not saved/);
  const damaged=weapon.system.durability.value;assert.ok(damaged<3);
  await command("next");
  assert.equal(weapon.system.durability.value,damaged,"the weapon is damaged once");assert.equal(saved.pending.length,0);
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

test("a crew member removed while the injuries' start saves stops the hit without marking them done",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  afterSave(value=>entries(value).some(entry=>entry.steps?.includes("start:injuries")),()=>{game.actors.splice(game.actors.indexOf(p),1);});
  await assert.rejects(command("next"),new RegExp(`crew member ${p.id} this hit injures \\(\\d+ damage\\) no longer exists`));
  assert.ok(!stepsSaved(b).includes("done:injuries"));assert.equal(saved.pending.length,1);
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

test("a fire effect saved without its hit id is held for the GM, never added a second time",async()=>{
  const {b}=await setup({turret:true});b.system.armor.top.value=0;queue(fireHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.turnState.fireEffects" in update){armed=false;update={...update,"system.turnState.fireEffects":update["system.turnState.fireEffects"].map(({hit:_,...rest})=>rest)};}return original(update);};
  await assert.rejects(command("next"),/fire effect not recorded/);
  await assert.rejects(command("next"),HELD("Target car: the fire effects"));
  assert.equal(b.system.turnState.fireEffects.length,1);assert.equal(saved.pending.length,1);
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
  ["a weapon destroyed though the armor absorbed the hit",({b})=>queue(turretHit(b)),(m,{weapon})=>{m.items=[{id:weapon.id,mount:"turret",from:{durability:3},to:{durability:0}}];}],
  ["a far face damaged by penetration the interior spent",({b})=>queue(frontHit(b,25)),m=>{m.far={side:"rear",from:{plastic:20,metal:0},to:{plastic:17,metal:0}};}],
  ["a closed door's armor bypassed",({b})=>queue(frontHit(b,6)),m=>{Object.assign(m,{absorbed:0,remaining:6,to:m.from});}],
  ["an ordinary component given airfoil impact damage",({b})=>queue(turretHit(b)),(m,{item})=>{m.items=[{id:item.id,from:{durability:3,impactDamage:0},to:{durability:0,impactDamage:0}}];}],
  ["a rocket pod losing rockets but no DP",({b,weapon})=>{weapon.system.rocketPod=true;weapon.system.rockets=6;b.system.armor.top.value=1;queue(turretHit(b));},m=>{m.items[0].to={durability:3,rockets:0};}],
  // #175 Codex r5007490721: an item damaged without its placement fails closed.
  ["a damaged weapon with no recorded placement",({b})=>{b.system.armor.top.value=1;queue(turretHit(b));},m=>{for(const entry of m.items)delete entry.at;for(const info of Object.values(m.inputs.items))delete info.at;}],
  ["a fire effect with another modifier",({b})=>queue(fireHit(b)),m=>{m.fire.modifier+=1;}],
  ["a fire effect with another expiry",({b})=>queue(fireHit(b)),m=>{m.fire.expires+=1;}],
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

test("an applied armor record whose item write is done settles without writing again",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const key=`${saved.id}:0`;
  const record=await realArmor(b);tamper(record,()=>{},"applied");
  const marker=record.entry.marker;b.system.armor.top.value=marker.to.plastic;weapon.system.durability.value=marker.items[0].to.durability;
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:items","done:items"]};
  await command("next");
  assert.equal(weapon.system.durability.value,marker.items[0].to.durability);assert.equal(saved.pending.length,0);
});

test("an armor record whose open door's roll let the hit past the armor resumes",async()=>{
  const {b}=await setup();b.system.doors={front:true};queue(frontHit(b,6));
  const record=await realArmor(b);
  await command("next");
  assert.equal(b.system.armor.front.value,record.entry.marker.to.plastic);assert.equal(saved.pending.length,0);
});

for(const during of [false,true])test(`a crew member whose protection changes ${during?"while the injuries' start saves":"before the retry"} is not injured against the new protection`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value,armor=()=>{p.system.bodyArmor={value:4,max:4};};
  if(during)afterSave(value=>entries(value).some(entry=>entry.steps?.includes("start:injuries")),armor);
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

// #175 pre-review.
for(const flip of [false,true])test(`an airfoil's impact damage ${flip?"is not written once its metal setting changed":"is written once after its item write first fails"}`,async()=>{
  const {b}=await setup();await b.createEmbeddedDocuments("Item",[{name:"Airdam",type:"equipment",system:{kind:"airdam",durability:{value:4,max:4},impactDamage:0}}]);
  const dam=b.items.at(-1),original=b.updateEmbeddedDocuments.bind(b);let armed=true;queue(frontHit(b,6));
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed){armed=false;throw new Error("item write failed");}return original(type,updates);};
  await assert.rejects(command("next"),/item write failed/);assert.equal(dam.system.impactDamage,0);
  if(flip){dam.system.aeroMetal=true;await assert.rejects(command("next"),/Airdam changed \(remounted or reconfigured\)/);assert.equal(dam.system.impactDamage,0);return;}
  await command("next");assert.equal(dam.system.impactDamage,6);assert.equal(saved.pending.length,0);
});

// An item write that saves and then throws is read back and confirmed at once.
for(const airfoil of [false,true])test(`${airfoil?"an airfoil":"a bare-armor turret weapon"} write that saves and then throws is confirmed at once and applied once`,async()=>{
  const {b,weapon}=await setup({turret:!airfoil}),dam=airfoil&&await airdam(b);if(!airfoil)b.system.armor.top.value=0;queue(airfoil?frontHit(b,6):turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let calls=0;
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(!calls++)throw new Error("socket lost");return result;};
  await command("next");assert.equal(calls,1);assert.equal(saved.pending.length,0);
  if(airfoil)assert.equal(dam.system.impactDamage,6);else assert.equal(weapon.system.durability.value,0);
});

// #175 Codex r5007490721.
test("an airdam moved to cargo during the armor write is not destroyed as struck",async()=>{
  const {b}=await setup();await b.createEmbeddedDocuments("Item",[{name:"Airdam",type:"equipment",system:{kind:"airdam",durability:{value:4,max:4},impactDamage:0}}]);
  const dam=b.items.at(-1),original=b.update.bind(b);let armed=true;b.system.armor.front.value=1;queue(frontHit(b,6));
  b.update=async update=>{const result=await original(update);if(armed&&"system.armor.front.value" in update){armed=false;dam.system.location="cargo";}return result;};
  await assert.rejects(command("next"),/Airdam changed \(remounted or reconfigured\)/);
  assert.equal(dam.system.durability.value,4);assert.equal(saved.pending.length,1);
});

// #164 agent-review 7925689557.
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

test("a crew member whose health and armor trade places before the retry is not injured against the new values",async()=>{
  const {p,b}=await setup();p.system.health.value=3;p.system.bodyArmor={value:2,max:4};queue(frontHit(b,25));
  const restore=failInjuryOnce(p);await assert.rejects(command("next"),/socket lost/);restore();
  p.system.health.value=2;p.system.bodyArmor={value:3,max:4};
  await assert.rejects(command("next"),/the protection of a crew member this hit injures changed since it struck/);
  assert.equal(p.system.health.value,2);assert.equal(saved.pending.length,1);
});

// Fire effects are among a record's inputs here: one added while the plan
// saves withdraws it, and the retry keeps both.
test("a fire effect added while the plan saves is kept, and one edited in place by a hook is not taken as saved",async()=>{
  const {b}=await setup({turret:true});queue(fireHit(b));const other={modifier:2,expires:9};
  afterSave(PLANNED,()=>{b.system.turnState.fireEffects=[...(b.system.turnState.fireEffects??[]),other];});
  await assert.rejects(command("next"),/changed while this hit's damage was being recorded/);await command("next");assert.deepEqual(b.system.turnState.fireEffects[0],other);assert.equal(b.system.turnState.fireEffects.length,2);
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
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="applied"),()=>{weapon.system.durability.value=1;});
  // Twice: the item write was never issued.
  for(let attempt=0;attempt<2;attempt++)await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.equal(saved.pending.length,1);
});

for(const swap of [true,false])test(`a worn armor ${swap?"swapped":"taken off"} during the injury write is not updated in its place`,async()=>{
  const {p}=await setup();await p.createEmbeddedDocuments("Item",[{name:"Vest",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}},{name:"Spare",type:"equipment",system:{kind:"personalArmor",durability:{value:4,max:4}}}]);
  const [vest,spare]=p.items.contents.slice(-2);p.system.wornArmor=vest.id;p.system.bodyArmor={value:4,max:4};
  const original=p.update.bind(p);p.update=async update=>{const result=await original(update);p.system.wornArmor=swap?spare.id:"";return result;};
  await assert.rejects(command("injurePerson",p,{amount:2}),/Driver: the worn armor changed while the injury was saved; Vest was not updated/);
  assert.equal(spare.system.durability.value,4);
});

test("an acknowledged upgraded queue head whose target is gone still waits for the GM",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();await assert.rejects(command("next"),/queued before an upgrade/);
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  const back=lookupOf(b,()=>null);
  try{await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);assert.equal(saved.pending.length,1);}finally{back();}
});

// #175 agent-review 7925888606: the item read-back checks the item's identity too.
for(const retry of [false,true])test(`a turret weapon remounted by a hook during the ${retry?"retry's":"first"} item write is not confirmed as damaged`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  if(retry){b.updateEmbeddedDocuments=async()=>{throw new Error("item write failed");};await assert.rejects(command("next"),/item write failed/);}
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(armed){armed=false;weapon.system.mount="front";}return result;};
  await assert.rejects(command("next"),/Test gun changed \(remounted or reconfigured\) since this hit struck/);
  assert.equal(saved.pending.length,1);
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
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="applied"),()=>{weapon.system.durability.value=1;});
  await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written/);
  assert.equal(saved.pending.length,1);
});

test("injuries that stop on retry leave the airfoil damage written once",async()=>{
  const {p,b}=await setup();const dam=await airdam(b);queue(frontHit(b,25));
  const restore=failInjuryOnce(p);await assert.rejects(command("next"),/socket lost/);restore();
  const damage=dam.system.impactDamage;assert.ok(damage>0);p.system.bodyArmor={value:4,max:4};
  await assert.rejects(command("next"),/the protection of a crew member this hit injures changed since it struck/);
  assert.equal(dam.system.impactDamage,damage);assert.ok(!stepsSaved(b).some(step=>step.endsWith(":aero")));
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

// #164 agent-review 7928414754 and Codex r5008721933/r5008721944.
test("a record for an unknown part of the hit is malformed, never releasing a legacy hold",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await migrateLegacyHitCutoff();const key=`${saved.id}:0`;
  hp.v={[recordId(b,key,"bogus")]:{actor:b.uuid,key,part:"bogus",status:"written",marker:{key}}};
  await assert.rejects(command("next"),MALFORMED("Target car"));assert.equal(b.system.armor.top.value,20);
});

test("a written hit whose steps skip its item step is malformed",async()=>{
  const {b}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const record=await realArmor(b),key=`${saved.id}:0`;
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
  await assert.rejects(command("injurePerson",p,{amount:2}),/Driver: Vest changed while the injury was saved; it was not updated/);
  assert.equal(vest.system.durability.value,1);
});

test("an airfoil write cancelled by a hook is not marked done, and the retry applies it",async()=>{
  const {b}=await setup();const dam=await airdam(b);queue(frontHit(b,6));
  const original=b.updateEmbeddedDocuments.bind(b);let armed=true;
  b.updateEmbeddedDocuments=async(type,updates)=>{if(armed&&updates.some(update=>"system.impactDamage" in update)){armed=false;return [];}return original(type,updates);};
  await assert.rejects(command("next"),/component damage not recorded \(Airdam impactDamage still 0/);
  assert.equal(dam.system.impactDamage,0);assert.ok(!stepsSaved(b).includes("done:items"));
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

test("every field of a light or tire damage write is recorded in its marker",async()=>{
  const {b,lamp}=await setup({light:true});b.system.tires[0].value=3;
  const actorWrites=capture(b),lampWrites=capture(lamp);
  queue(lightHit(b,lamp));await command("next");
  assertCovered(lampWrites,marker(lamp),{"system.durability.value":"durability"});
  queue(tireHit(b));await command("next");
  assertCovered(actorWrites,marker(b),{"system.tires":["durability","wheelLost","missing"],"system.handlingClass":"handlingClass","system.handling":"handling"});
  assert.ok(Object.hasOwn(marker(b).to,"handling"),"a lost wheel's handling is recorded");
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
  await assert.rejects(command("next"),/Airdam durability\/impactDamage is 4\/1, neither its value before this hit/);assert.equal(saved.pending.length,1);
});

test("a store repair that fails after a discard is retried before the next hit",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(turretHit(b));const key=`${saved.id}:0`;
  hp.v=null;await assert.rejects(command("next"),MALFORMED("Target car"));
  const create=JournalEntry.create;JournalEntry.create=async()=>{throw new Error("journal unavailable");};
  try{await execute({action:"discardPendingHit",payload:{key}},gm);}finally{JournalEntry.create=create;}
  assert.equal(saved.hitStoreRepair,true);
  await command("next");assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,0);assert.equal(saved.hitStoreRepair,undefined);
});

// #175 agent-review on 4a30d52 (P3s) and on db6cda2.
test("a written turret hit whose item write is only started is malformed",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b),key=`${saved.id}:0`;
  b.system.armor.top.value=0;hp.v[id]={...entry,status:"written"};
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:items"]};
  await malformedNext();assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
});

test("a malformed item record is refused even once its item step is done",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b),key=`${saved.id}:0`;
  b.system.armor.top.value=0;weapon.system.durability.value=1;
  // Placement invalid in the item record and its inputs alike, so the record
  // still matches its recomputed plan and only the structure check refuses it.
  const copy=structuredClone(entry);copy.status="written";copy.marker.items[0].at=7;copy.marker.inputs.items[weapon.id].at=7;hp.v[id]=copy;
  hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps:["start:items","done:items"]};
  await malformedNext();assert.equal(saved.pending.length,1);
});

test("an applied record of a hit with no item damage is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,6));const record=await realArmor(b);
  tamper(record,()=>{},"applied");
  await malformedNext();assert.equal(saved.pending.length,1);
  tamper(record,()=>{},"bogus");
  await malformedNext();assert.equal(saved.pending.length,1);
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

test("a weapon with no mount carried as cargo is damaged by a keyed hit",async()=>{
  const {b}=await setup();await gun(b);const weapon=b.items.at(-1);
  delete weapon.system.mount;weapon.system.location="cargo";b.system.armor.front.value=0;b.system.crew=[];
  queue(frontHit(b,6));await command("next");
  assert.equal(saved.pending.length,0);assert.ok(weapon.system.durability.value<3);
});

test("a rocket pod saved without a rocket count is read as empty, not as a conflict",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;Object.assign(weapon.system,{rocketPod:true,rockets:0});queue(turretHit(b));
  await realArmor(b);delete weapon.system.rockets;
  await command("next");assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,0);
});

for(const steps of [undefined,[]])test(`a written turret hit with item damage and ${steps?"an empty":"no"} steps record is malformed`,async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));const {id,entry}=await realArmor(b),key=`${saved.id}:0`;
  b.system.armor.top.value=0;hp.v[id]={...entry,status:"written"};
  if(steps)hp.v[recordId(b,key,"steps")]={actor:b.uuid,key,part:"steps",steps};
  await malformedNext();assert.equal(weapon.system.durability.value,3);assert.equal(saved.pending.length,1);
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

// #175 Codex r5010025816: an item record that changes nothing has no item step.
test("a turret hit on a destroyed weapon whose hazard is interrupted settles on retry, not malformed",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;weapon.system.durability.value=0;queue(turretHit(b));
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry.steps?.includes("done:hazard"))){armed=false;throw new Error("mark lost");}return write(value);});
  await assert.rejects(command("next"),/mark lost/);
  assert.deepEqual(stepsSaved(b),["start:hazard"]);assert.equal(b.system.armor.top.value,0);
  await command("next");
  assert.equal(saved.pending.length,0);assert.equal(weapon.system.durability.value,0);assert.equal(b.system.armor.top.value,0);
  assert.ok(saved.reconcile.some(note=>/the damage hazard from hit \S+ was interrupted/.test(note.text)));
});

// #175 gemini 7932092306: one mount rule for inputs, plans, records and checks.
test("a weapon with an empty mount is damaged by a keyed hit as one with none",async()=>{
  const {b}=await setup();await gun(b);const weapon=b.items.at(-1);
  weapon.system.mount="";weapon.system.location="cargo";b.system.armor.front.value=0;b.system.crew=[];
  queue(frontHit(b,6));await command("next");
  assert.equal(saved.pending.length,0);assert.ok(weapon.system.durability.value<3);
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

// #175 agent-review 7933106107: no await between the final item check and the write.
test("an edit queued just after the final item check lands after the item write, never under it",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  let issued=false,armed=true,value=weapon.system.durability.value;
  hookSaves(async(saving,write)=>{const result=await write(saving);if(entries(saving).some(entry=>entry.steps?.includes("start:items")))issued=true;return result;});
  // The first read once the write is issued is the final check: it queues another write's edit.
  Object.defineProperty(weapon.system.durability,"value",{configurable:true,enumerable:true,get(){if(issued&&armed){armed=false;Promise.resolve().then(()=>{value=0;});}return value;},set(next){value=next;}});
  await assert.rejects(command("next"),/Test gun/);
  assert.equal(weapon.system.durability.value,0,"the other write's edit is kept, not overwritten");
  assert.equal(saved.pending.length,1);
});

// #175 Codex r5010576129: the record format released on main before #164 is
// the encounter with no hitRecords mark, whose turret progress sat in the
// actor's flag marker (written in main's exact shape here, by hand) and whose
// body armor hits kept none. No release separates #164, #177 and #175, so
// that is the only earlier format a world can hold.
for(const [label,turretHit_,flag] of [["turret hit with main's flag marker",true,true],["body armor hit main kept no record of",false,false]])test(`a ${label}, interrupted before the upgrade, waits for the GM and then applies once on this version`,async()=>{
  const {b}=await setup({turret:turretHit_});
  queue(turretHit_?turretHit(b):{actorUuid:b.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  // The encounter as main saved it: no hitRecords mark or cutoffs, no GM-only store.
  for(const field of ["hitRecords","legacyHitsBefore","legacyTiresBefore","legacyLightsBefore","hitStore","hitProgress"])delete saved[field];
  saved.resolvedHits=0;
  const side=turretHit_?"top":"front",full=b.system.armor[side].value;
  // Main wrote the armor, then failed later in the hit.
  b.system.armor[side].value=full-3;
  if(flag)b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,side:"top",amount:3,absorbed:3,remaining:0,from:{plastic:full,metal:0},to:{plastic:full-3,metal:0},items:[],fire:null}}};
  await migrateLegacyHitCutoff();assert.equal(saved.legacyHitsBefore,1);
  await assert.rejects(command("next"),/was queued before an upgrade and may be partly applied/);
  assert.equal(b.system.armor[side].value,full-3,"nothing more is applied while it waits");
  // The GM undoes main's partial write and acknowledges; the hit applies in full, once.
  b.system.armor[side].value=full;
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile.find(note=>/before an upgrade/.test(note.text)).id}},gm);
  await command("next");
  assert.equal(b.system.armor[side].value,full-3);assert.equal(saved.pending.length,0);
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
  // The armor confirmed (status "applied" here), before the item write.
  afterSave(value=>entries(value).some(entry=>entry?.part==="armor"&&entry.status==="applied"),()=>{weapon.system.durability.value=1;});
  for(let retry=0;retry<3;retry++)await assert.rejects(command("next"),/Test gun was changed by another write before this hit's damage was written|is held for the GM|already shows this hit's damage/);
  assert.equal(saved.pending.length,1);assert.ok(!stepsSaved(b).includes("done:items"));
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
  await assert.rejects(command("next"),/Target car: the tire damage hazard was not saved/);assert.equal(saved.pending.length,1);
});

// On this branch airfoils are item records, confirmed with the item damage.
test("a second airfoil write that undoes the first stops the airfoil step",async()=>{
  const {b}=await setup();const dam=await airdam(b),rear=await spoiler(b);
  b.system.armor.front.value=0;b.system.armor.rear.value=0;b.system.crew=[];queue(frontHit(b,12));
  const original=b.updateEmbeddedDocuments.bind(b);
  b.updateEmbeddedDocuments=async(type,updates)=>{const result=await original(type,updates);if(updates.some(update=>update._id===rear.id))dam.system.durability.value=4;return result;};
  await assert.rejects(command("next"),/Target car: (the airfoil damage was not saved|component damage not recorded \(Airdam durability still 4, expected 0\))/);assert.equal(saved.pending.length,1);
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

// #175 agent-review 7935003161 P3: the applied status (an item write
// outstanding) is saved only when an item record changes something.
test("a hit whose item records change nothing saves no applied status",async()=>{
  const {b,weapon}=await setup({turret:true});weapon.system.durability.value=0;b.system.armor.top.value=1;queue(turretHit(b));
  const statuses=[];hookSaves((value,write)=>{for(const entry of entries(value))if(entry?.part==="armor")statuses.push(entry.status);return write(value);});
  await command("next");
  assert.equal(saved.pending.length,0);assert.ok(!statuses.includes("applied"),`statuses: ${statuses.join(",")}`);assert.ok(statuses.includes("written"));
});

test("a control write that throws without changing anything is not taken as saved",async()=>{
  const {b}=await setup({turret:true});b.system.armor.top.value=1;b.system.handling=-6;queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async(update,options)=>{if(armed&&"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)&&b.system.handling===update["system.handling"]){armed=false;throw new Error("control hook failed");}return original(update,options);};
  await assert.rejects(command("next"),/control hook failed/);
});

// #178 review 7935493304 on 10e7bff and its pre-review.
for(const cancel of [false,"cancelled","handed over"])test(`an acknowledged write-conflict hold on a tire hit ${cancel?`whose marker clearance is ${cancel} stays acknowledged`:"clears its marker, so the hit applies in full"}`,async()=>{
  const {b}=await setup();queue(tireHit(b));registerGameplay();const before=b.system.tires[0].value,original=b.update.bind(b);let armed=true,cancelling=cancel;
  b.update=async(update,options)=>{
    if(armed&&Object.keys(update).some(path=>path.startsWith("system.tires"))){armed=false;await deferred();hooks.updateActor(b,{name:"Renamed"},{},"other-user");}
    if(cancelling&&cancel==="cancelled"&&Object.values(update).some(value=>value instanceof foundry.data.operators.ForcedDeletion))return b;
    const result=await original(update,options);hooks.updateActor(b,update,options,game.user.id);return result;
  };
  await assert.rejects(command("next"),/another edit landed while this hit's write was being saved.*The hit is held for the GM/);
  const lost=before-b.system.tires[0].value,note=conflictNote().id;b.system.tires[0].value=before-1;
  await execute({action:"acknowledgeReconciliation",payload:{id:note}},gm);
  if(cancel==="handed over")afterSave(value=>!ids(value).length,()=>{game.users.activeGM=owner;});
  if(cancel){await assert.rejects(command("next"),/the acknowledged hold on hit .* could not be cleared/);game.users.activeGM=gm;assert.ok(marker(b));assert.ok(saved.holdAcks.includes(note));cancelling=false;}
  await command("next");
  assert.equal(saved.pending.length,0);assert.equal(b.system.tires[0].value,before-1-lost);assert.equal(marker(b).from.durability,before-1);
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

// #175 review 7935513619 on 856bbb5: an unkeyed body hit's airfoil writes
// are verified and both sides read back again once both are written.
for(const cancel of [false,true])test(`an unkeyed hit whose ${cancel?"airfoil write is cancelled":"second airfoil write undoes the first"} reports the airfoil damage unsaved`,async()=>{
  const {b}=await setup();const dam=await airdam(b),rear=await spoiler(b);
  b.system.armor.front.value=0;b.system.armor.rear.value=0;b.system.crew=[];
  const original=b.updateEmbeddedDocuments.bind(b);
  b.updateEmbeddedDocuments=async(type,updates,options)=>{if(cancel&&updates.some(update=>update._id===dam.id))return [];const result=await original(type,updates,options);if(updates.some(update=>update._id===rear.id))dam.system.durability.value=4;return result;};
  await assert.rejects(command("damage",b,{side:"front",amount:12}),error=>/Target car: the airfoil damage was not saved\.$/.test(error.message));
});
// A turret record names a turret mount whatever its inputs say, even once its item step is done.
test("a turret record whose item and inputs both name another mount is malformed after its item step",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=1;queue(turretHit(b));
  let armed=true;
  hookSaves((value,write)=>{if(armed&&entries(value).some(entry=>entry.part==="armor"&&entry.status==="written")){armed=false;throw new Error("settings unavailable");}return write(value);});
  await assert.rejects(command("next"),/settings unavailable/);
  const id=Object.keys(hp.v).find(id=>id.endsWith("|armor")),entry=structuredClone(hp.v[id]);
  entry.marker.items[0].mount="front";entry.marker.inputs.items[weapon.id].mount="front";hp.v[id]=entry;
  await malformedNext();assert.equal(saved.pending.length,1);
});
