// SPDX-License-Identifier: GPL-3.0-only
// Queued (phase-end) hits: each effect step is one document update carrying
// the step's marker, and the hit's record (hitId, inputs, rolls) lives in a
// GM-only journal entry. A failed, cancelled or interrupted step leaves the hit
// pending; a retry skips the steps whose markers saved and applies the rest.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execute,migrateLegacyHitCutoff,registerGameplay,phaseKey,encounter} from "../module/services/gameplay.mjs";
import {clearHitRecords,saveStopDetail,stopDetails,saveHitRecord} from "../module/services/hit-store.mjs";
import {stepUpdate,itemChange} from "../module/services/component-hits.mjs";
import {injurePerson} from "../module/services/medical.mjs";
import {resetGameplay,driver,vehicle,token,command,gun,saved,setSaved,gm,owner,documents,scene,hooks,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const FLAG="ballistic-asphalt";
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
const frontHit=(actor,amount)=>({actorUuid:actor.uuid,weapon:true,side:"front",amount,travelHeading:0});
const store=()=>game.journal.find(entry=>entry.flags?.[FLAG]?.hitStore);
const records=()=>store()?.flags[FLAG].hits;
const markers=document=>document.flags?.[FLAG]?.hits??{};
const discard=key=>execute({action:"discardPendingHit",payload:{key}},gm);
// Makes the next matching update of a document throw (before saving, or after
// with `saved`) or resolve undefined without saving (`cancel`).
function fault(document,match,mode="throw",message="socket lost") {
  const original=document.update.bind(document);let armed=true;
  document.update=async update=>{
    if(!armed||!match(update))return original(update);
    armed=false;
    if(mode==="cancel")return undefined;
    if(mode==="saved")await original(update);
    throw new Error(message);
  };
  return ()=>{document.update=original;};
}
const control=update=>"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update);

test("a light hit whose control check throws after the damage saved applies the damage and hazard once on retry",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));fault(b,control,"throw","control hook failed");
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,1);assert.equal(saved.phase,1);assert.equal(b.system.handling,3);
  assert.match(await command("next"),/Armored vehicle spotlight damage was already recorded \(DP 2\)/);
  assert.equal(lamp.system.durability.value,2,"the light is not damaged a second time");
  assert.equal(b.system.handling,2,"the D1 hazard applies once");
  assert.equal(saved.pending.length,0);assert.equal(saved.phase,2);assert.equal(saved.resolvedHits,1);
});

test("a tire hit whose control check throws after the damage saved applies the damage once on retry",async()=>{
  const {b}=await setup();queue(tireHit(b));fault(b,control,"throw","control hook failed");
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/tire 1 damage was already recorded \(3 damage\)/);
  assert.equal(b.system.tires[0].value,6);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a turret hit whose control check throws after the damage saved applies the damage once on retry",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));fault(b,control,"throw","control hook failed");
  await assert.rejects(command("next"),/control hook failed/);
  assert.equal(b.system.armor.top.value,17);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/3 damage to top was already recorded; armor absorbed 3; 0 penetrated/);
  assert.equal(b.system.armor.top.value,17,"the turret armor is not damaged a second time");
  assert.equal(weapon.system.durability.value,3);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a penetrating turret hit saves its armor and weapon damage in one update, once",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const restore=fault(b,update=>Array.isArray(update.items));
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(b.system.armor.top.value,2,"the armor is not saved without the weapon");assert.equal(weapon.system.durability.value,3);
  await command("next");
  // 4 damage: 2 to armor, 2 penetrate to the 3-DP turret weapon, once.
  assert.equal(b.system.armor.top.value,0);assert.equal(weapon.system.durability.value,1);assert.equal(saved.pending.length,0);
});

for(const step of ["damage","injury"])test(`a cancelled ${step} update keeps the hit pending with a GM note, and the retry applies it once`,async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const key=`${saved.id}:0`;
  const health=p.system.health.value;
  const restore=step==="injury"?fault(p,update=>"system.health.value" in update,"cancel"):fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/was cancelled before it saved .*The hit stays pending: advance again to retry, or discard the hit/);restore();
  assert.equal(saved.pending.length,1);assert.equal(saved.phase,1);
  assert.ok(saved.reconcile.some(note=>note.id===`stop:${key}`&&note.hit===key),"the GM gets a note");
  assert.match(store().flags[FLAG].stops[key],/was cancelled before it saved/,"the reason is kept in the GM-only store");
  if(step==="damage"){assert.equal(b.system.armor.front.value,20);assert.equal(p.system.health.value,health);}
  await command("next");
  assert.equal(b.system.armor.front.value,0,"the armor damage applies once");
  assert.equal(p.system.health.value,health-5,"the 5 penetrating points injure once");
  assert.equal(saved.pending.length,0);assert.ok(!saved.reconcile.some(note=>note.hit===key),"the note leaves with the hit");
});

test("a cancelled hazard update keeps the hit pending, and the retry runs it once without repeating the damage",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const restore=fault(b,control,"cancel");
  await assert.rejects(command("next"),/Target car: the control check was cancelled before it saved/);restore();
  assert.equal(b.system.armor.front.value,14);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
  assert.match(await command("next"),/6 damage to front was already recorded/);
  assert.equal(b.system.armor.front.value,14);assert.equal(b.system.handling,1,"the D2 hazard applies once");assert.equal(saved.pending.length,0);
});

test("an injury whose update saved but threw is not applied again",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update,"saved");
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(p.system.health.value,-2);
  assert.match(await command("next"),/Target car: 25 damage to front was already recorded.*Driver: the injury from this hit was already applied/);
  assert.equal(p.system.health.value,-2);assert.equal(b.system.armor.front.value,0);assert.equal(saved.pending.length,0);
});

test("a worn vest's interception and the injury are one update of the person",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});await command("start");queue(frontHit(b,25));
  const vest=p.items.at(-1),before=vest.system.durability.value,writes=[];const original=p.update.bind(p);
  let within=false;p.update=async update=>{writes.push(update);within=true;try{return await original(update);}finally{within=false;}};
  const write=vest.update.bind(vest);vest.update=async update=>{if(!within)throw new Error("the vest is written apart from its person");return write(update);};
  await command("next");
  assert.ok(vest.system.durability.value<before,"the vest intercepted some of the hit");
  assert.equal(writes.length,1,"one update of the person");assert.ok(Object.hasOwn(writes[0],`flags.${FLAG}.hits`),"with the step's marker");
  assert.equal(saved.pending.length,0);
});

// Refuses, cancels or interrupts each save of a resolution in turn: every
// update of the vehicle and its driver, of the hit store, and the encounter
// save that settles each hit. However it is interrupted, the hits end applied
// exactly as in an uninterrupted run once the GM advances again.
// amount: each hit's damage (default: each hit's own) for damage-only hits,
// with no damage hazard (a driver under 2 DP, no wheel damage).
async function boundaryRun(amount) {
  const run=await setup({light:true,turret:true}),sized=hit=>amount===undefined?hit:{...hit,amount,wheelDamage:false};
  if(amount!==undefined)run.p.system.health.value=1;
  queue(sized(frontHit(run.b,25)));queue(sized(turretHit(run.b)));queue(sized(tireHit(run.b)));queue(sized(lightHit(run.b,run.lamp)));
  return run;
}
const outcome=({p,b})=>JSON.stringify({vehicle:b.system,driver:p.system,items:b.items.map(item=>item.system)});
function instrument({p,b},onSave) {
  let count=0;
  const wrap=document=>{const original=document.update.bind(document);document.update=async update=>onSave(count++,()=>original(update));};
  wrap(b);wrap(p);
  const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data);wrap(entry);return entry;};
  if(store())wrap(store());
  const set=game.settings.set;
  game.settings.set=async(scope,key,value)=>value?.pending&&value.pending.length<saved.pending.length?onSave(count++,()=>set(scope,key,value)):set(scope,key,value);
  return ()=>count;
}
async function boundary(amount,least) {
  const clean=await boundaryRun(amount);const total=instrument(clean,(index,save)=>save());
  await command("next");assert.equal(saved.pending.length,0);
  const expected=outcome(clean),saves=total();
  assert.ok(saves>=least,`the four hits make several saves (${saves})`);
  for(let index=0;index<saves;index++)for(const mode of ["refuse","cancel","saved"]) {
    resetGameplay();const run=await boundaryRun(amount);
    instrument(run,async(at,save)=>{
      if(at!==index)return save();
      if(mode==="cancel")return undefined;
      if(mode==="saved")await save();
      throw new Error(`save ${index} ${mode}`);
    });
    await command("next").catch(()=>{});
    for(let attempt=0;saved.pending.length&&attempt<3;attempt++)await command("next");
    assert.equal(saved.pending.length,0,`save ${index} ${mode}: every hit settles`);
    assert.equal(outcome(run),expected,`save ${index} ${mode}: applied exactly once`);
  }
}
// 2 damage each: no injury, hazard or tire loss, so each hit is its damage step alone.
test("boundary: each save of four damage-only hits refused, cancelled or interrupted in turn leaves each applied exactly once",async()=>{
  await boundary(2,6);
});
test("boundary: each save refused, cancelled or interrupted in turn leaves every hit applied exactly once",async()=>{
  await boundary(undefined,8);
});

test("an unlinked token's hit is written to the token's actor copy and retried there",async()=>{
  const p=driver("Driver"),base=vehicle("Base car",p);game.actors.push(p,base);
  await command("preset",base,{preset:"armoredSearchlight"});
  const copy=vehicle("Token car",p),placed=token(copy,0,0,0);
  documents.delete(copy.uuid);copy.uuid=`${placed.uuid}.Actor.${copy.id}`;documents.set(copy.uuid,copy);
  await command("preset",copy,{preset:"armoredSearchlight"});
  const baseLamp=base.items.at(-1),lamp=copy.items.at(-1);
  await command("start");
  queue(lightHit(copy,lamp));const restore=fault(copy,control,"throw","control hook failed");
  await assert.rejects(command("next"),/control hook failed/);restore();
  await command("next");
  assert.equal(lamp.system.durability.value,2);assert.equal(Object.keys(markers(copy)).length,2,"the light and hazard steps are marked on the copy");
  assert.equal(baseLamp.system.durability.value,5);assert.deepEqual(markers(base),{});
  assert.equal(copy.system.handling,2);assert.equal(base.system.handling,3);
});

test("the hit's record is in a GM-only journal entry, saved with its rolls before the first effect",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const entry=store(),[key]=Object.keys(records()),record=records()[key];
  assert.deepEqual(entry.ownership,{default:0},"no player sees or edits it in the UI (Foundry still sends it to every client)");assert.equal(saved.hitStore,entry.id);
  assert.equal(key,`${saved.id}:0`);assert.equal(record.actor,b.uuid);assert.ok(record.hitId);
  assert.ok(record.inputs&&record.rolls,"the inputs and rolls are saved before the armor write");
  assert.deepEqual(Object.keys(b.flags?.[FLAG]??{}),[],"nothing was written to the vehicle");
  for(const field of ["hitProgress","inputs","rolls"])assert.ok(!JSON.stringify(saved).includes(`"${field}"`),`the encounter every client reads holds no ${field}`);
  await command("next");
  assert.ok(markers(b)[record.steps.damage]&&markers(p)[record.steps[`injury-${p.id}`]],"each step's marker is its own stored token");
  assert.ok(!JSON.stringify(b.flags).includes(record.hitId),"the hit id is never written to a document");
  assert.deepEqual(records(),{},"the record leaves once the hit settles");
});

test("a store a player can read, or one that is gone, stops the hit; discarding it makes a new one",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));
  await command("next");queue(turretHit(b));queue(turretHit(b));
  const entry=store();entry.ownership={default:2};
  const stopped=/GM-only hit store is missing or no longer GM-only; nothing was applied/;
  await assert.rejects(command("next"),stopped);
  const top=b.system.armor.top.value;
  entry.ownership={default:0};game.journal.splice(game.journal.indexOf(entry),1);
  await assert.rejects(command("next"),stopped);assert.equal(b.system.armor.top.value,top);
  const head=`${saved.id}:${saved.resolvedHits??0}`;
  assert.ok(saved.reconcile.some(note=>note.id===`stop:${head}`&&note.hit===head&&/GM-only hit store/.test(note.text)),"the head's note offers the GM's discard");
  await discard(`${saved.id}:${saved.resolvedHits??0}`);
  await command("next");
  assert.notEqual(saved.hitStore,entry.id,"a new store replaces the lost one");assert.equal(b.system.armor.top.value,top-3);assert.equal(weapon.system.durability.value,3);
});

test("markers under any key but this hit's step tokens are ignored, so an owner's or a settled hit's marker skips nothing",async()=>{
  const {p,b}=await setup();queue(frontHit(b,6));
  await command("next");
  const first=Object.keys(markers(b));assert.ok(first.length>0,"the settled hit's markers stay until a later step writes");
  // The owner plants markers for every step under another id.
  b.flags[FLAG].hits.forged={damage:true,aero:true,hazard:true};p.flags={[FLAG]:{hits:{forged:{injury:true}}}};
  const health=p.system.health.value;queue(frontHit(b,25));
  await command("next");
  assert.equal(b.system.armor.front.value,0,"the second hit's damage applies");assert.equal(p.system.health.value,health-11,"and its injury");
  assert.ok(!("forged" in markers(b))&&!first.some(token=>token in markers(b)),"other keys drop off as this hit's steps write");
});

test("a crew member removed before the injury stops the hit for the GM",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  game.actors.splice(game.actors.indexOf(p),1);
  await assert.rejects(command("next"),new RegExp(`crew member ${p.id} this hit injures \\(5 damage\\) no longer exists; nothing more was applied\\. Apply the injuries by hand, then discard the hit`));
  assert.equal(b.system.armor.front.value,0);
  await discard(`${saved.id}:0`);assert.equal(saved.pending.length,0);
});

test("a gone target with a stored record waits for the GM to discard it",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  game.actors.splice(game.actors.indexOf(b),1);globalThis.fromUuid=async()=>null;
  await assert.rejects(command("next"),/its target is gone while the hit is recorded or held/);
  await discard(`${saved.id}:0`);assert.equal(saved.pending.length,0);
});

test("a malformed hit count, store record or legacy cutoff stops before any effect",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  setSaved({...saved,resolvedHits:null});
  await assert.rejects(command("next"),/pending-hit progress record is malformed; no damage was applied/);
  assert.equal(b.system.armor.top.value,20);
  // A record without its hitId, then a cutoff that cannot be read.
  resetGameplay();const run=await setup({turret:true});queue(turretHit(run.b));
  await command("next");queue(turretHit(run.b));
  store().flags[FLAG].hits={[`${saved.id}:1`]:{actor:run.b.uuid}};
  await assert.rejects(command("next"),/hit store's record for this hit is malformed; nothing was applied/);
  assert.equal(run.b.system.armor.top.value,17);
  store().flags[FLAG].hits={};delete saved.hitRecords;saved.legacyHitsBefore=null;
  await assert.rejects(command("next"),/pending-hit progress record is malformed/);assert.equal(run.b.system.armor.top.value,17);
});

test("a stored armor record its plan cannot be worked out from is malformed",async()=>{
  const {b}=await setup();queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,record=records()[key];
  for(const change of [r=>{r.inputs.side="rear";},r=>{r.inputs.faces.front.plastic=-1;},r=>{r.rolls=null;}]) {
    const copy=structuredClone(record);change(copy);store().flags[FLAG].hits={[key]:copy};
    await assert.rejects(command("next"),/progress record for Target car is malformed; nothing was applied/);
    assert.equal(b.system.armor.front.value,20);
  }
});

test("a stored record that lost a step token it was made with is malformed, so a saved step is never repeated",async()=>{
  const {p,b}=await setup();p.system.health={value:10,max:10};b.system.armor.front.value=0;queue({...frontHit(b,3),fireModifier:1,burnDuration:1});
  const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,record=records()[key];
  assert.equal(b.system.turnState.fireEffects.length,1,"the damage step saved its fire effect");
  const copy=structuredClone(record);delete copy.steps.damage;store().flags[FLAG].hits={[key]:copy};
  const fires=b.system.turnState.fireEffects.length;
  await assert.rejects(command("next"),/record for this hit is malformed; nothing was applied/);
  assert.equal(b.system.turnState.fireEffects.length,fires,"no second fire effect");
});

test("a record made by the damage-only version stops for the GM instead of repeating its later effects",async()=>{
  const {p,b}=await setup();queue(frontHit(b,6));
  const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,record=records()[key];
  store().flags[FLAG].hits={[key]:{...record,steps:{damage:record.steps.damage}}};
  await assert.rejects(command("next"),/record for this hit is malformed; nothing was applied/);
  assert.equal(b.system.armor.front.value,14);assert.equal(b.system.handling,3);
});

test("a turret weapon destroyed since a failed damage step is not restored",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const restore=fault(b,update=>Array.isArray(update.items));
  await assert.rejects(command("next"),/socket lost/);restore();
  weapon.system.durability.value=0;
  await assert.rejects(command("next"),/Test gun this hit damages changed since it struck or is gone; nothing was applied/);
  assert.equal(weapon.system.durability.value,0);assert.equal(b.system.armor.top.value,2);
  // The equipment's name stays out of what every client reads.
  assert.ok(!JSON.stringify(saved).includes("Test gun"),"the shared note names no equipment");
  assert.match(store().flags[FLAG].stops[`${saved.id}:0`],/Test gun this hit damages changed/);
});

test("a crew member's id and injury stay out of the shared stop note",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  game.actors.splice(game.actors.indexOf(p),1);
  await assert.rejects(command("next"),/no longer exists/);
  const shared=JSON.stringify(saved.reconcile);
  assert.ok(!shared.includes(p.id)&&!shared.includes("5 damage"),"the shared note names no crew or damage");
  assert.match(store().flags[FLAG].stops[`${saved.id}:0`],new RegExp(`crew member ${p.id} this hit injures \\(5 damage\\)`));
});

test("a store another GM session names while this one is made is kept, and the new one removed",async()=>{
  const {b}=await setup();queue(frontHit(b,3));
  const create=JournalEntry.create;let made,other;
  JournalEntry.create=async data=>{made=await create(data);other=await create(data);setSaved({...saved,hitStore:other.id});return made;};
  await command("next");JournalEntry.create=create;
  assert.equal(saved.hitStore,other.id,"the newer binding stands");
  assert.ok(!game.journal.includes(made),"the orphan is deleted");
  assert.equal(b.system.armor.front.value,17);
});

test("stored rolls missing a die the inputs call for stop the hit with no writes",async()=>{
  const {p,b}=await setup();
  b.system.doors={front:true};
  queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,record=records()[key];
  const corrupt=[r=>{r.rolls.selections.pop();},r=>{r.rolls.location=99;},r=>{r.rolls.selections[0]=-1;},r=>{r.rolls.personal={[p.id]:{kit:7,vest:2}};}];
  if(record.inputs.open)corrupt.push(r=>{r.rolls.door=null;});
  for(const change of corrupt) {
    const copy=structuredClone(record);change(copy);store().flags[FLAG].hits={[key]:copy};
    await assert.rejects(command("next"),/progress record for Target car is malformed; nothing was applied/);
    assert.equal(b.system.armor.front.value,20);assert.equal(p.system.health.value,3);
  }
});

test("stored rolls missing a struck crew member's interception dice stop the hit with no writes",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});await command("start");queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const key=`${saved.id}:0`,record=records()[key];
  assert.ok(record.rolls.personal[p.id],"the vest's interception was rolled");
  const copy=structuredClone(record);copy.rolls.personal={};store().flags[FLAG].hits={[key]:copy};
  await assert.rejects(command("next"),/progress record for Target car is malformed; nothing was applied/);
  assert.equal(b.system.armor.front.value,20);assert.equal(p.system.health.value,3);
});

test("a store lost between encounters is replaced by the next encounter's first hit",async()=>{
  for(const lose of [()=>{game.journal.splice(game.journal.indexOf(store()),1);},()=>{store().ownership={default:2};}]) {
    resetGameplay();const run=await setup();
    queue(frontHit(run.b,3));await command("next");const kept=saved.hitStore;assert.ok(kept);
    lose();await command("end");await command("start");
    assert.notEqual(saved.hitStore,kept,"the lost store is not carried over");
    queue(frontHit(run.b,3));await command("next");
    assert.equal(saved.pending.length,0);assert.equal(run.b.system.armor.front.value,14);
  }
});

test("a rocket pod's DP and rockets are one write, and rockets reloaded since the hit stop its damage step",async()=>{
  const {b,weapon}=await setup({turret:true});Object.assign(weapon.system,{rocketPod:true,rockets:10});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const restore=fault(b,update=>Array.isArray(update.items));
  await assert.rejects(command("next"),/socket lost/);restore();
  weapon.system.rockets=8;
  await assert.rejects(command("next"),/Test gun this hit damages changed since it struck or is gone; nothing was applied/);
  assert.equal(weapon.system.durability.value,3);assert.equal(weapon.system.rockets,8);
  weapon.system.rockets=10;
  const writes=[];const original=b.update.bind(b);b.update=async update=>{writes.push(update);return original(update);};
  await command("next");
  // 2 penetrate the 3-DP pod: DP 1, and 2 rockets lost per point, in one update.
  assert.equal(weapon.system.durability.value,1);assert.equal(weapon.system.rockets,6);assert.equal(b.system.armor.top.value,0);
  const combined=writes.find(update=>Array.isArray(update.items));
  assert.deepEqual(combined.items[0].system,{durability:{value:1},rockets:6});
});

// An encounter from before hit records (no hitRecords mark): its queue head
// may be partly applied, and flags are never trusted.
test("an upgrade hold's shared note names no target, and a settled hit's stop reason leaves the store",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  await assert.rejects(command("next"),/queued before an upgrade/);
  assert.ok(!JSON.stringify(saved.reconcile).includes("Target car"),"the shared note names no target");
  await execute({action:"acknowledgeReconciliation",payload:{id:`legacy:${saved.id}:0`}},gm);
  store().flags[FLAG].stops={[`${saved.id}:0`]:"Target car: a reason"};
  await command("next");assert.deepEqual(store().flags[FLAG].stops,{});
});

test("a hit queued before the upgrade waits for the GM, ignores flags, and applies in full once acknowledged",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));queue(frontHit(b,3));delete saved.hitRecords;
  const front=b.system.armor.front.value;
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,side:"top",amount:3}}};
  await migrateLegacyHitCutoff();assert.equal(saved.legacyHitsBefore,1,"only the queue head can have been interrupted");
  const held=/Target car: hit \S+ was queued before an upgrade and may be partly applied; undo any part already applied/;
  await assert.rejects(command("next"),held);await assert.rejects(command("next"),held);
  assert.equal(b.system.armor.top.value,20);assert.equal(saved.pending.length,2);assert.equal(saved.reconcile.length,1);
  await execute({action:"acknowledgeReconciliation"},gm);
  await assert.rejects(command("next"),held,"a bulk acknowledgment leaves the hold");
  await execute({action:"acknowledgeReconciliation",payload:{id:saved.reconcile[0].id}},gm);
  await command("next");
  assert.equal(b.system.armor.top.value,17);assert.equal(b.system.armor.front.value,front-3,"the next hit is not held");assert.equal(saved.pending.length,0);
});

test("a light or tire hit queued before the upgrade is held only when its old marker names it",async()=>{
  for(const marked of [false,true]) {
    resetGameplay();const {b}=await setup();queue(tireHit(b));delete saved.hitRecords;delete saved.stepHits;
    if(marked)b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`}}};
    await migrateLegacyHitCutoff();
    if(marked){await assert.rejects(command("next"),/queued before an upgrade/);assert.equal(b.system.tires[0].value,9);}
    else{await command("next");assert.equal(b.system.tires[0].value,6);assert.deepEqual(saved.reconcile??[],[]);}
  }
});

test("records the earlier version kept in the encounter are dropped, and the head they name is held for the GM",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  setSaved({...saved,hitProgress:{[`${b.uuid}|${key}|armor`]:{actor:b.uuid,key,part:"armor",status:"planned",marker:{key}}}});
  await migrateLegacyHitCutoff();
  assert.equal(saved.hitProgress,undefined,"no hit record stays in the encounter setting players' UI reads");assert.equal(saved.legacyHold,key);
  await assert.rejects(command("next"),/hit \S+ was queued before an upgrade and may be partly applied/);assert.equal(b.system.armor.top.value,20);
  await execute({action:"acknowledgeReconciliation",payload:{id:`legacy:${key}`}},gm);
  await command("next");assert.equal(b.system.armor.top.value,17);
  // Records naming no queued hit are only dropped.
  resetGameplay();const run=await setup({turret:true});queue(turretHit(run.b));
  setSaved({...saved,hitProgress:{[`${run.b.uuid}|other:3|armor`]:{}}});
  await command("next");assert.equal(saved.hitProgress,undefined);assert.equal(run.b.system.armor.top.value,17);
});

test("the GM alone discards a stopped queue head; any part already applied stays",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});queue(tireHit(b));
  const key=`${saved.id}:0`;
  const restore=fault(b,control);
  await assert.rejects(command("next"));restore();
  await assert.rejects(execute({action:"discardPendingHit",payload:{key}},owner),/GM/);
  await assert.rejects(discard(`${saved.id}:1`),/no longer the queue head/);
  assert.match(await discard(key),/Discarded hit \S+ on Target car; any part already applied stays/);
  assert.equal(saved.pending.length,1);assert.ok(!saved.reconcile.some(note=>note.hit===key));
  await command("next");assert.equal(b.system.tires[0].value,6);assert.deepEqual(records(),{});
});

test("open reconciliation notes are reported at the end without blocking it, and carry into the next encounter until acknowledged",async()=>{
  await setup();saved.reconcile=[{id:"x",text:"Target car: something to check"}];
  assert.match(await command("next"),/GM to reconcile \(acknowledge when done\): Target car: something to check/);
  await command("end");assert.equal(saved.active,false,"the note does not block ending");
  await command("start");assert.ok(saved.reconcile.some(note=>note.id==="x"),"the note carries into the next encounter");
  assert.match(await execute({action:"acknowledgeReconciliation",payload:{id:"x"}},gm),/Acknowledged 1 reconciliation note/);
  assert.deepEqual(saved.reconcile,[]);
});

test("a direct GM damage command writes no marker and keeps no record",async()=>{
  const {b}=await setup({light:true});
  await command("damage",b,{side:"front",amount:3});
  assert.equal(b.system.armor.front.value,17);assert.deepEqual(markers(b),{});assert.equal(store(),undefined);
});

test("an unkeyed damage write that is cancelled is reported, not taken as applied",async()=>{
  const {b}=await setup();
  const restore=fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("damage",b,{side:"front",amount:3}),/Target car: this hit's damage was cancelled before it saved \(a hook or the server refused the update\); nothing of it was applied\.$/);restore();
  assert.equal(b.system.armor.front.value,20);assert.deepEqual(markers(b),{});
});

test("an ended encounter that still holds the earlier version's records loses them on load",async()=>{
  const {b}=await setup();const key=`${saved.id}:0`;
  setSaved({...saved,active:false,pending:[],hitProgress:{[`${b.uuid}|${key}|armor`]:{actor:b.uuid,key,part:"armor"}}});
  await migrateLegacyHitCutoff();
  assert.equal(saved.hitProgress,undefined,"no hit record stays in the encounter setting players' UI reads");
  assert.equal(saved.legacyHold,undefined);assert.equal(saved.legacyHitsBefore,undefined,"an ended encounter takes no cutoff");
});

test("a light or tire hit whose earlier flag marker names it is held, even in an encounter with hit records",async()=>{
  const {b}=await setup();queue(tireHit(b));assert.equal(saved.hitRecords,true);
  // An encounter started before light and tire steps (no stepHits mark).
  delete saved.stepHits;
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0}}};
  await assert.rejects(command("next"),/queued before an upgrade and may be partly applied/);assert.equal(b.system.tires[0].value,9);
  await execute({action:"acknowledgeReconciliation",payload:{id:`legacy:${saved.id}:0`}},gm);
  await command("next");assert.equal(b.system.tires[0].value,6);
});

test("a crew member whose protection changed since a failed injury stops the hit instead of injuring against it",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  p.system.bodyArmor={value:2,max:2};
  await assert.rejects(command("next"),/the protection of Driver, whom this hit injures \(5 damage\), changed since it struck; nothing more was applied/);
  assert.equal(p.system.health.value,3);
  p.system.bodyArmor={value:0,max:0};
  await command("next");assert.equal(p.system.health.value,-2);
});

test("clearing the store keeps the record of the hit now at the queue head",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const record=structuredClone(records());
  await clearHitRecords();
  assert.deepEqual(records(),record,"a later cleanup never erases the head's record");
});

test("old records stay while the queue head cannot be named, and are moved once the count is repaired",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  setSaved({...saved,resolvedHits:null,hitProgress:{[`${b.uuid}|${key}|armor`]:{}}});
  await migrateLegacyHitCutoff();assert.ok(saved.hitProgress,"kept until the head is known");
  setSaved({...saved,resolvedHits:0});
  await assert.rejects(command("next"),/queued before an upgrade/);
  assert.equal(saved.hitProgress,undefined);assert.equal(b.system.armor.top.value,20);
});

test("an old flag marker an owner adds in an encounter started with light and tire steps holds nothing",async()=>{
  const {b}=await setup();queue(tireHit(b));assert.equal(saved.stepHits,true);
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:0`,tire:0}}};
  await command("next");assert.equal(b.system.tires[0].value,6);assert.equal(saved.pending.length,0);
});

test("a step marker shown on a sheet reveals no other step's token: markers forged from it or from the hit id skip nothing",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const record=Object.values(records())[0],[visible]=Object.keys(markers(b)).filter(token=>token===record.steps.damage);
  assert.ok(visible,"the damage step's marker is visible to the owner");
  // The owner forges the hazard step from what they can see.
  b.flags[FLAG].hits={...b.flags[FLAG].hits,[record.hitId]:{hazard:true},[`${visible}-hazard`]:true,hazard:true,[`${visible}.hazard`]:true};
  const handling=b.system.handling;
  await command("next");
  assert.equal(b.system.handling,handling-2,"the D2 hazard still applies");assert.equal(b.system.armor.front.value,14,"the damage applies once");
});

test("the upgrade drops an acknowledgment given before it, so the head it holds still waits for the GM",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));const key=`${saved.id}:0`;
  setSaved({...saved,holdAcks:[`legacy:${key}`],hitProgress:{[`${b.uuid}|${key}|armor`]:{}}});
  await migrateLegacyHitCutoff();
  assert.deepEqual(saved.holdAcks,[]);
  await assert.rejects(command("next"),/queued before an upgrade/);assert.equal(b.system.armor.top.value,20);
});

test("an unkeyed write that would change nothing is skipped, not reported as cancelled",async()=>{
  const {b}=await setup();
  // Foundry resolves an update with an empty diff to undefined.
  const original=b.update.bind(b);
  b.update=async update=>Object.entries(update).every(([path,value])=>path!=="items"&&JSON.stringify(path.split(".").reduce((target,key)=>target?.[key],b))===JSON.stringify(value))?undefined:original(update);
  b.system.armor.front.value=0;b.system.armor.front.metal=0;
  await command("damage",b,{side:"front",amount:0});
  await command("damage",b,{side:"front",amount:3});
  assert.equal(b.system.armor.front.value,0);
});

test("a fire suit put on since a failed injury stops the hit instead of injuring against it",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"fireSuit"});const suit=p.items.at(-1);
  await command("start");queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  p.system.wornFireSuit=suit.id;
  await assert.rejects(command("next"),/the protection of Driver, whom this hit injures \(5 damage\), changed since it struck/);
  assert.equal(p.system.health.value,3);
});

test("armor changed since the hit struck stops its damage step; nothing is applied over it",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  b.system.armor.front.value=12;
  await assert.rejects(command("next"),/the front armor changed since this hit struck; nothing was applied/);
  assert.equal(b.system.armor.front.value,12);
  b.system.armor.front.value=20;
  await command("next");assert.equal(b.system.armor.front.value,14);
});

test("a record for a hit no longer at the queue head is neither made nor saved",async()=>{
  const {b}=await setup();queue(frontHit(b,3));
  const {hitRecord,saveHitRecord,ensureHitStore}=await import("../module/services/hit-store.mjs");
  await ensureHitStore();
  await assert.rejects(hitRecord(`${saved.id}:7`,b.uuid,["damage"]),/no longer the queue head; nothing was applied/);
  await assert.rejects(saveHitRecord(`${saved.id}:7`,{hitId:"x",actor:b.uuid,steps:{}}),/no longer the queue head/);
  assert.deepEqual(records(),{});
});

test("a phase that changed while the store was made stops the advance; a cancelled creation names no store",async()=>{
  const {b}=await setup();queue(frontHit(b,3));
  const create=JournalEntry.create;
  JournalEntry.create=async data=>undefined;
  await assert.rejects(command("next"),/could not be made \(its creation was cancelled\); nothing was applied/);
  assert.equal(saved.hitStore,undefined);assert.equal(b.system.armor.front.value,20);
  JournalEntry.create=async data=>{const entry=await create(data);setSaved({...saved,phase:saved.phase+1});return entry;};
  await assert.rejects(command("next"),/phase has changed/);assert.equal(b.system.armor.front.value,20);
  JournalEntry.create=create;
});

// Runs a queued resolution cleanly, then again with one matching save failing
// (after saving, by default); the retry must end where the clean run did.
async function retryMatchesClean(build,target,match,mode="saved") {
  const snapshot=run=>JSON.stringify({actors:game.actors.map(actor=>({system:actor.system,items:actor.items.map(item=>item.system)}))});
  resetGameplay();const clean=await build();await command("next");assert.equal(saved.pending.length,0);
  const expected=snapshot(clean);
  resetGameplay();const run=await build();
  const restore=fault(target(run),match,mode);
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(saved.pending.length,1,"the hit stays pending");
  await command("next");assert.equal(saved.pending.length,0);
  assert.equal(snapshot(run),expected,"applied exactly once");
}

test("a queued sidecar hit's damage, passenger injury and hazard each apply once on retry",async()=>{
  const build=async()=>{
    const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);
    b.system.crew.push({actorId:q.id,role:"gunner"});
    Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:2,max:2,metal:0,metalMax:0}}});
    await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});
    return {p,q,b};
  };
  for(const [label,target,match] of [["sidecar",run=>run.b,update=>"system.sidecarArmor" in update],["injury",run=>run.q,update=>"system.health.value" in update],["hazard",run=>run.b,control]])
    await retryMatchesClean(build,target,match).catch(error=>{throw new Error(`${label}: ${error.message}`);});
  resetGameplay();const {q}=await build();await command("next");assert.equal(q.system.health.value,1,"the passenger takes the 2 penetrating points");
});

test("a tire step that saved a destroyed shroud and threw refreshes handling equipment on replay",async()=>{
  const build=async()=>{
    const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
    await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
    await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
    await command("start");queue({...tireHit(b),amount:2,controlAmount:0});
    return {p,b,guard};
  };
  await retryMatchesClean(build,run=>run.b,update=>"system.tires" in update);
});

// Four tires with the front right already lost: losing the front left
// immobilizes the car (a forced crash, no hazards). One tire run flat without
// wheel damage: a tire-loss hazard, no crash.
async function crashFixture() {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.tires=["front-left","front-right","back-left","back-right"].map((corner,index)=>({label:corner,corner,value:index===0?3:index===1?0:9,max:9,...(index===1?{wheelLost:true,missing:true}:{})}));
  await command("start");queue({...tireHit(b),controlAmount:0});
  return {p,b};
}
async function hazardFixture() {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.tires[0].value=3;
  await command("start");queue({...tireHit(b),wheelDamage:false});
  return {p,b};
}
// Saves the step, fails right after, and checks the retry skips it by its marker.
async function stepSkippedOnRetry(build,step,match,pattern) {
  resetGameplay();const clean=await build();assert.match(await command("next"),pattern,"the fixture reaches this branch");
  const expected=JSON.stringify(clean.b.system);
  resetGameplay();const {b}=await build();
  const restore=fault(b,match,"saved");
  await assert.rejects(command("next"),/socket lost/);restore();
  const record=Object.values(records())[0];
  assert.ok(markers(b)[record.steps[step]],`the ${step} step's marker saved`);
  assert.match(await command("next"),new RegExp(`${step==="tireCrash"?"wheel-loss crash":"tire-loss hazard"} from this hit already applied`));
  assert.equal(JSON.stringify(b.system),expected,"applied exactly once");
}
test("a wheel-loss crash applies once on retry: its marker skips it",async()=>{
  await stepSkippedOnRetry(crashFixture,"tireCrash",update=>"system.turnState.crash" in update,/wheel-loss crash/);
});
test("a tire-loss hazard applies once on retry: its marker skips it",async()=>{
  await stepSkippedOnRetry(hazardFixture,"tireHazard-front-left",control,/Target car, front-left:/);
});

test("a step marker carries no data: an owner editing it changes nothing a retry applies",async()=>{
  // The sidecar's passenger share comes from the GM-only record.
  const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);
  b.system.crew.push({actorId:q.id,role:"gunner"});
  Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:2,max:2,metal:0,metalMax:0}}});
  await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});
  const restore=fault(q,update=>"system.health.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  for(const token of Object.keys(markers(b)))b.flags[FLAG].hits[token]={absorbed:0,penetrated:99,reports:[],injury:{id:p.id,amount:99},events:{classChange:0,handlingLost:true,forcedCrash:true,hazards:[]}};
  await command("next");
  assert.equal(p.system.health.value,3,"the driver is not injured by the edited marker");
  assert.equal(q.system.health.value,1,"the passenger takes the recorded 2 points");
  // The tire step's events come from the record too.
  resetGameplay();const run=await hazardFixture();
  const undo=fault(run.b,control);
  await assert.rejects(command("next"),/socket lost/);undo();
  for(const token of Object.keys(markers(run.b)))run.b.flags[FLAG].hits[token]={amount:0,summary:"",events:{classChange:0,handlingLost:false,forcedCrash:true,hazards:[]}};
  await command("next");
  assert.equal(run.b.system.turnState.crash,undefined,"no crash from an edited marker");
});

// A pedestrian target and a sidecar passenger keep their protection and dice
// in the record: a cancelled injury retried after a gear change stops.
for(const [label,build,person] of [
  ["a pedestrian",async()=>{const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});await command("start");queue({actorUuid:p.uuid,weapon:true,amount:4});return p;},null],
  ["a sidecar passenger",async()=>{const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);b.system.crew.push({actorId:q.id,role:"gunner"});Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:0,max:0,metal:0,metalMax:0}}});await command("setupPersonal",q,{preset:"armoredVest",initialMode:"worn"});await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});return q;},null],
])test(`${label}'s cancelled injury keeps its dice, and a gear change before the retry stops it`,async()=>{
  const clean=await build();await command("next");const expected=JSON.stringify(clean.system);
  resetGameplay();let person=await build();
  let restore=fault(person,update=>"system.health.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  await command("next");assert.equal(JSON.stringify(person.system),expected,"the same dice, applied once");
  resetGameplay();person=await build();
  restore=fault(person,update=>"system.health.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const vest=person.items.at(-1);vest.system.durability.value=1;
  await assert.rejects(command("next"),/protection of the person this hit injures \(4 damage\) changed since it struck; nothing more was applied/);
  assert.equal(person.system.health.value,3);
});

test("the airfoil step applies once on retry",async()=>{
  const build=async()=>{
    const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
    await command("preset",b,{preset:"spoiler"});
    await command("start");queue({actorUuid:b.uuid,weapon:true,side:"rear",amount:4,travelHeading:0});
    return {p,b};
  };
  await retryMatchesClean(build,run=>run.b,update=>Array.isArray(update.items)&&!Object.keys(update).some(path=>path.startsWith("system.")));
});

test("a queued hit on a pedestrian injures once on retry",async()=>{
  const build=async()=>{
    const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);
    await command("start");queue({actorUuid:p.uuid,weapon:true,amount:2});
    return {p,b};
  };
  await retryMatchesClean(build,run=>run.p,update=>"system.health.value" in update);
});

test("a trike hit on its exposed-wheel side keeps its location roll, so a retry goes the same way once",async()=>{
  const build=async()=>{
    const p=driver("Driver"),b=vehicle("Trike",p);game.actors.push(p,b);token(b,0,0,0);
    b.system.design={...b.system.design,body:"trikeMedium",wheels:3};
    b.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
    await command("start");queue({actorUuid:b.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
    return {p,b};
  };
  await retryMatchesClean(build,run=>run.b,control);
});

test("a cycle hit interrupted after it began stops for the GM instead of repeating",async()=>{
  const p=driver("Rider"),b=vehicle("Cycle",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.design={...b.system.design,body:"cycleMedium",wheels:2};
  b.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear",corner:"rear",value:9,max:9}];
  await command("start");queue({actorUuid:b.uuid,weapon:true,side:"left",amount:3,travelHeading:0});
  const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const before=JSON.stringify([b.system,p.system]);
  await assert.rejects(command("next"),/this cycle hit may be partly applied/);
  assert.equal(JSON.stringify([b.system,p.system]),before,"nothing is applied again");
  await discard(`${saved.id}:0`);assert.equal(saved.pending.length,0);
});

// Every die shows `face` (or the die's top face, if lower) for a run.
function fixedDice(face) {
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const match=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);const values=match?Array(Number(match[1])).fill(Math.min(face,Number(match[2]))):[];this.total=match?values.reduce((a,b)=>a+b,0)+Number(match[3]??0):Number(this.formula);this.dice=values.length?[{results:values.map(result=>({result,active:true}))}]:[];return this;}};
}
// A step's dice are kept before its write and replayed on any retry, marker
// or not: a run whose write is cancelled (or saved and then failed), retried
// with other dice, ends where a clean run with the first dice does.
async function sameDiceOnRetry(build,target,match,mode="cancel",first=1,retry=6) {
  const snapshot=()=>JSON.stringify(game.actors.map(actor=>({system:actor.system,items:actor.items.map(item=>item.system)})));
  resetGameplay();fixedDice(first);await build();await command("next");assert.equal(saved.pending.length,0);
  const expected=snapshot();
  resetGameplay();fixedDice(first);const run=await build();
  const restore=fault(target(run),match,mode);
  await assert.rejects(command("next"),mode==="cancel"?/cancelled before it saved/:/socket lost/);restore();
  fixedDice(retry);await command("next");assert.equal(saved.pending.length,0);
  assert.equal(snapshot(),expected,"the kept dice, applied once");
  return run;
}
const moving=build=>async()=>{const run=await build();run.b.system.speed=60;await command("skipMovement",run.b);return run;};
test("a cancelled control check is retried with its kept dice",async()=>{
  await sameDiceOnRetry(moving(async()=>{const run=await setup({light:true});queue(lightHit(run.b,run.lamp));return run;}),run=>run.b,control);
  await sameDiceOnRetry(moving(hazardFixture),run=>run.b,control);
});
test("a cancelled wheel-loss crash is retried with its kept dice",async()=>{
  await sameDiceOnRetry(crashFixture,run=>run.b,update=>"system.turnState.crash" in update);
});
test("a cancelled tire step is retried with its kept shroud die",async()=>{
  await sameDiceOnRetry(async()=>{
    const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
    await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
    await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
    await command("start");queue({...tireHit(b),amount:2,controlAmount:0});
    return {p,b};
  },run=>run.b,update=>"system.tires" in update);
});
// A sidecar with an item and a vested passenger: the pick and the vest die
// are kept with the sidecar's outcome, before its write.
async function sidecarFixture() {
  const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);
  b.system.crew.push({actorId:q.id,role:"gunner"});
  Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:0,max:0,metal:0,metalMax:0}}});
  await gun(b);b.items.at(-1).system.onSidecar=true;
  await command("setupPersonal",q,{preset:"armoredVest",initialMode:"worn"});
  await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});
  return {p,q,b};
}
test("a sidecar step cancelled, or saved before its passenger's injury, is retried with its kept picks and dice",async()=>{
  await sameDiceOnRetry(sidecarFixture,run=>run.b,update=>"system.sidecarArmor" in update);
  await sameDiceOnRetry(sidecarFixture,run=>run.b,update=>"system.sidecarArmor" in update,"saved");
});
test("a sidecar passenger's protection is kept with the sidecar's damage, so a gear change after it saved stops the injury",async()=>{
  const {q,b}=await sidecarFixture();
  const restore=fault(b,update=>"system.sidecarArmor" in update,"saved");
  await assert.rejects(command("next"),/socket lost/);restore();
  const kept=Object.values(records())[0].results.sidecar.injury.protection;
  assert.ok(kept.gear.vest!==null&&kept.dice.vest!==null,"the vest and its die are in the record");
  q.items.at(-1).system.durability.value=1;
  await assert.rejects(command("next"),/protection of the person this hit injures \(\d+ damage\) changed since it struck; nothing more was applied\. Apply the injury and any damage hazard from this hit by hand/);
  assert.equal(q.system.health.value,3);
});
test("a pedestrian's kept tripod shield is matched by item, not DP alone",async()=>{
  const p=driver("Walker"),b=vehicle("Car",driver("Other"));p.system.pedestrian={pace:"stationary"};game.actors.push(p,b);token(b,0,0,0);token(p,0,400,0);canvas.scene=scene;
  for(let i=0;i<2;i++){await command("setupTripod",p,{preset:"gun",gunshieldArmor:3});await command("changeTripod",p,{itemId:p.items.at(-1).id,mode:"laidDown"});}
  const [first]=p.items.filter(item=>item.system.tripodShield);
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:4});
  const restore=fault(p,update=>"system.health.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  assert.equal(Object.values(records())[0].results[`injury-${p.id}`].gear.shield.id,first.id);
  first.system.durability.value=0;
  await assert.rejects(command("next"),/protection of the person this hit injures \(4 damage\) changed since it struck/);
});
test("a light hit on a light already destroyed, queued before light steps, waits for the GM",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));delete saved.stepHits;
  lamp.system.durability.value=0;const handling=b.system.handling;
  await assert.rejects(command("next"),/queued before an upgrade and may be partly applied/);
  assert.equal(b.system.handling,handling,"no hazard before the GM reconciles");
  await execute({action:"acknowledgeReconciliation",payload:{id:`legacy:${saved.id}:0`}},gm);
  await command("next");assert.equal(saved.pending.length,0);
  // An encounter started with light steps holds nothing.
  resetGameplay();const run=await setup({light:true});queue(lightHit(run.b,run.lamp));run.lamp.system.durability.value=0;
  await command("next");assert.equal(saved.pending.length,0);
});

test("a stored record missing a rocket pod's item facts is malformed, so the pod never loses DP without its rockets",async()=>{
  const {b,weapon}=await setup({turret:true});Object.assign(weapon.system,{rocketPod:true,rockets:10});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const restore=fault(b,update=>Array.isArray(update.items),"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  records()[`${saved.id}:0`].inputs.items={};
  await assert.rejects(command("next"),/progress record for Target car is malformed; nothing was applied/);
  assert.equal(weapon.system.durability.value,3);assert.equal(weapon.system.rockets,10);assert.equal(saved.pending.length,1);
});

test("only a failed lookup of the queue head's own target leaves its discardable stop note",async()=>{
  const {b}=await setup();const other=vehicle("Bystander",driver("Bystander driver"));game.actors.push(other);token(other,0,2000,0);
  saved.participants.push(other.uuid);queue(frontHit(b,3));
  const lookup=globalThis.fromUuid;
  for(const [failing,noted] of [[other.uuid,false],[b.uuid,true]]) {
    saved.reconcile=[];
    globalThis.fromUuid=async uuid=>{if(uuid===failing)throw new Error("unreadable");return lookup(uuid);};
    await assert.rejects(command("next"),/cannot be read \(unreadable\)/);
    globalThis.fromUuid=lookup;
    assert.equal((saved.reconcile??[]).some(note=>note?.id===`stop:${saved.id}:0`),noted,failing);
  }
  assert.equal(saved.pending.length,1);assert.equal(b.system.armor.front.value,20);
});

test("a delayed stop detail of a hit no longer at the queue head never replaces the head's",async()=>{
  const {b}=await setup();queue(frontHit(b,3));
  const restore=fault(b,update=>Array.isArray(update.items)||"system.armor.front.value" in update||"system.armor" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const head=`${saved.id}:0`,before=stopDetails();assert.ok(before[head],"the head's detail is stored");
  await saveStopDetail(`${saved.id}:7`,"stale");
  assert.deepEqual(stopDetails(),before);
});

test("a cancelled wheel-loss crash keeps its direction and vault dice too",async()=>{
  const run=await sameDiceOnRetry(crashFixture,run=>run.b,update=>"system.turnState.crash" in update,"cancel",6,1);
  const crash=run.b.system.turnState.crash;
  assert.ok(crash.direction!==undefined||crash.remaining>0,"the fixture's crash rolls a direction or vault die");
});
test("a retry that needs dice the first attempt did not roll stops for the GM",async()=>{
  // Handling 6 at speed 60: the D1 hazard needs no control roll, and an
  // empty dice list is kept. Handling lost before the retry would need one.
  const {b,lamp}=await setup({light:true});b.system.speed=60;b.system.handling=6;await command("skipMovement",b);queue(lightHit(b,lamp));
  const restore=fault(b,control,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  assert.deepEqual(Object.values(records())[0].results["dice:hazard"],[],"no dice, kept as such");
  b.system.handling=-4;
  await assert.rejects(command("next"),/changed since its dice were rolled; nothing more was applied/);
  assert.equal(b.system.turnState.crash,undefined);
});
test("kept dice that their formula cannot give make the record malformed",async()=>{
  const {b}=await moving(hazardFixture)();
  const restore=fault(b,control,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const kept=Object.values(records())[0].results["dice:tireHazard-front-left"];assert.ok(kept.length,"the control die is kept");
  kept[0].dice=[0];kept[0].total=0;
  await assert.rejects(command("next"),/progress record is malformed; nothing was applied/);
});
test("a sidecar step cancelled before it saved still checks its passenger's recorded protection",async()=>{
  const {q,b}=await sidecarFixture();
  const restore=fault(b,update=>"system.sidecarArmor" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  q.items.at(-1).system.durability.value=1;
  await assert.rejects(command("next"),/protection of the person this hit injures \(\d+ damage\) changed since it struck; nothing of the sidecar hit was applied\. Apply its sidecar armor, fire and item damage, this injury and any damage hazard by hand/);
  assert.equal(q.system.health.value,3);
});

test("a crew member whose protection changed after a cancelled damage write stops the hit before any damage",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(b,update=>Array.isArray(update.items)||"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  p.system.bodyArmor={value:2,max:2};
  await assert.rejects(command("next"),/the protection of Driver, whom this hit injures \(\d+ damage\), changed since it struck; nothing was applied/);
  assert.equal(b.system.armor.front.value,20);assert.equal(p.system.health.value,3);
  p.system.bodyArmor={value:0,max:0};
  await command("next");assert.equal(saved.pending.length,0);
});

// Runs an advance through the chat handler, as a player's request does.
async function chatAdvance(notice=()=>{}) {
  registerGameplay();ui.notifications.error=notice;
  const message={id:"advance",flags:{[FLAG]:{status:"pending",command:{version:1,action:"next",payload:{phase:phaseKey(encounter())}}}},getFlag(scope,key){return this.flags[scope]?.[key];},async setFlag(scope,key,value){this.flags[scope][key]=value;},async update(changes){for(const [path,value] of Object.entries(changes))mergePath(this,path,value);return this;}};
  hooks.createChatMessage(message,{},gm.id);
  for(let i=0;i<100&&["pending","running"].includes(message.getFlag(FLAG,"status"));i++)await new Promise(resolve=>setImmediate(resolve));
  return message;
}
test("a stopped hit's detail stays with the GM: the public command message says only that it stopped",async()=>{
  const {b,weapon}=await setup({turret:true});Object.assign(weapon.system,{rocketPod:true,rockets:10});b.system.armor.top.value=2;queue({...turretHit(b),amount:4});
  const restore=fault(b,update=>Array.isArray(update.items));
  await assert.rejects(command("next"),/socket lost/);restore();
  weapon.system.rockets=8;
  const notices=[],message=await chatAdvance(text=>notices.push(text));
  assert.equal(message.getFlag(FLAG,"status"),"failed");
  assert.match(message.content,/Hit .*:0 stopped; the GM has the reason/);
  assert.doesNotMatch(message.content,/Test gun/,"no equipment named in public");
  assert.match(notices.join(" "),/Test gun this hit damages changed/,"the GM's notice has the detail");
});

test("a grenade's landing and the hits it queues are saved before their records, so a stopped hit stays discardable",async()=>{
  const p=driver("Grenadier"),a=vehicle("Car A",driver("A driver"));p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p,a);token(p,0,0,0);token(a,0,320,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});const item=p.items.at(-1);await command("start");
  await command("throwGrenade",p,{itemId:item.id,x:0,y:4});
  // Its landing phase is now: it lands and bursts at this phase end.
  Object.assign(saved.grenades[0],{landsAt:0,detonatesAt:0});
  // The first hit's write fails: nothing has settled to save the queue.
  const restore=fault(a,update=>Object.keys(update).some(path=>path.startsWith("system.armor")||path.startsWith("system.tires")));
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(saved.grenades.length,0,"the landing is saved, not rolled again");
  assert.ok(saved.pending.length>0,"the queued hits are saved");
  const head=`${saved.id}:${saved.resolvedHits??0}`;
  assert.ok(saved.reconcile.some(note=>note?.id===`stop:${head}`),"the stopped head has its note");
  await discard(head);
  assert.equal(saved.grenadeHistory.length,1);
});

test("an unkeyed write that would change nothing is skipped, not read as cancelled, items and replacements included",async()=>{
  const {b,weapon}=await setup({turret:true});
  // As Foundry does: an update whose diff is empty resolves to undefined.
  const sent=[];b.update=async update=>{sent.push(update);return undefined;};
  const unchanged={"system.armor.front.value":b.system.armor.front.value,"system.turnState":new foundry.data.operators.ForcedReplacement(structuredClone(b.system.turnState)),items:[itemChange(weapon.id,{"system.durability.value":weapon.system.durability.value})]};
  assert.equal(await stepUpdate(b,null,"damage",unchanged,"Target car: no change"),undefined);
  assert.deepEqual(sent,[],"nothing is sent");
  // Only the changed item is sent.
  b.update=async update=>{sent.push(update);return b;};
  await stepUpdate(b,null,"damage",{...unchanged,items:[...unchanged.items,itemChange("gone",{"system.durability.value":1})]},"Target car: one change");
  assert.deepEqual(Object.keys(sent[0]),["items"]);assert.equal(sent[0].items.length,1);assert.equal(sent[0].items[0]._id,"gone");
});

// As Foundry does: an update that changes nothing resolves to undefined.
function emptyDiffUndefined(document) {
  const original=document.update.bind(document),state=()=>JSON.stringify({system:document.system,items:document.items.map(item=>item.system)});
  document.update=async update=>{const before=state(),saved=await original(update);return state()===before?undefined:saved;};
}
test("an unkeyed tire hit whose shroud intercepts it without loss changes nothing and is not read as cancelled",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.armor.front={...b.system.armor.front,metal:2,metalMax:2};
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:0,metal:2});
  const before=JSON.stringify([b.system.tires,guard.system]);emptyDiffUndefined(b);
  const report=await command("damage",b,{side:"front",tire:0,wheelDamage:true,amount:1,dice:[1]});
  assert.match(report,/shroud intercepted/,"the fixture intercepts");
  assert.equal(JSON.stringify([b.system.tires,guard.system]),before,"nothing changed");
});
test("an unkeyed 0-damage injury to a person in worn armor changes nothing and is not read as cancelled",async()=>{
  const p=driver("Walker");game.actors.push(p);
  await p.createEmbeddedDocuments("Item",[{name:"Body armor",type:"component",system:{kind:"personalArmor",durability:{value:2,max:2}}}]);
  Object.assign(p.system,{wornArmor:p.items.at(-1).id,bodyArmor:{value:2,max:2},medical:{}});
  const before=JSON.stringify([p.system,p.items.map(item=>item.system)]);emptyDiffUndefined(p);
  await injurePerson(p,0,{active:false},{weaponHit:true});
  assert.equal(JSON.stringify([p.system,p.items.map(item=>item.system)]),before);
});

test("a kept injury die missing for worn protection, or a trike roll off 2d6, makes the record malformed",async()=>{
  const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});await command("start");queue({actorUuid:p.uuid,weapon:true,amount:4});
  let restore=fault(p,update=>"system.health.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  Object.values(records())[0].results[`injury-${p.id}`].dice.vest=null;
  await assert.rejects(command("next"),/progress record for Walker is malformed/);
  assert.equal(p.system.health.value,3);
  resetGameplay();
  const r=driver("Driver"),t=vehicle("Trike",r);game.actors.push(r,t);token(t,0,0,0);
  t.system.design={...t.system.design,body:"trikeMedium",wheels:3};
  t.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
  await command("start");queue({actorUuid:t.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  restore=fault(t,()=>true,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  Object.values(records())[0].results.trikeWheel.roll=13;
  await assert.rejects(command("next"),/progress record for Trike is malformed/);
});

test("two overlapping advances resolve the queue head once: phase ends run one at a time",async()=>{
  const {p,b}=await setup();queue(frontHit(b,6));
  const results=await Promise.allSettled([command("next"),command("next")]);
  assert.equal(results.filter(result=>result.status==="fulfilled").length,1);
  assert.match(results.find(result=>result.status==="rejected").reason.message,/phase has changed/);
  assert.equal(b.system.armor.front.value,14,"the damage applies once");assert.equal(saved.pending.length,0);
});
test("a damage plan already saved for the hit is never replaced",async()=>{
  const {b}=await setup();queue(frontHit(b,6));
  const restore=fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const key=`${saved.id}:0`,kept=structuredClone(records()[key]);
  await assert.rejects(saveHitRecord(key,{...kept,rolls:{...kept.rolls,location:kept.rolls.location+1}}),/already saved this hit's damage plan/);
  await assert.rejects(saveHitRecord(key,{hitId:kept.hitId,actor:kept.actor,steps:kept.steps}),/already saved this hit's damage plan/);
  assert.deepEqual(records()[key],kept);
  await command("next");assert.equal(b.system.armor.front.value,14);
});
test("a person the hit injures who is deleted after a cancelled damage write stops it before any damage",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  game.actors.splice(game.actors.indexOf(p),1);
  await assert.rejects(command("next"),new RegExp(`crew member ${p.id} this hit injures \\(\\d+ damage\\) no longer exists; nothing was applied`));
  assert.equal(b.system.armor.front.value,20);assert.equal(saved.pending.length,1);
});
test("a phase with no queued hits needs no hit store, so a refused journal creation does not block it",async()=>{
  await setup();JournalEntry.create=async()=>undefined;
  assert.match(await command("next"),/phase 2/);assert.equal(store(),undefined);
});

test("the first plan saved wins: a sidecar retry whose passenger left since the cancelled write stops instead of dropping the injury",async()=>{
  const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);
  b.system.crew.push({actorId:q.id,role:"gunner"});
  Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:0,max:0,metal:0,metalMax:0}}});
  await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:2,travelHeading:0});
  const restore=fault(b,update=>"system.sidecarArmor" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  assert.equal(Object.values(records())[0].results.sidecar.injury.id,q.id,"the injury is in the saved plan");
  game.actors.splice(game.actors.indexOf(q),1);
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved; nothing more was applied/);
  assert.equal(Object.values(records())[0].results.sidecar.injury.id,q.id,"the saved plan is kept");
  assert.equal(saved.pending.length,1);
});
test("a sidecar step's dice and passenger protection are saved in one record write",async()=>{
  await sidecarFixture();
  // Fails the write that carries the sidecar outcome (with the protection).
  const make=JournalEntry.create;let failed=false;
  JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const hits=Object.values(update)[0];if(!failed&&JSON.stringify(hits?.value??hits).includes('"absorbed"')){failed=true;throw new Error("store write lost");}return original(update);};return entry;};
  await assert.rejects(command("next"),/store write lost/);JournalEntry.create=make;
  const results=Object.values(records())[0].results??{};
  assert.equal(results["dice:sidecar"],undefined,"no dice saved without the protection they go with");
  assert.equal(results.sidecar,undefined);
});
test("the first plan saved wins: a tire retry whose tire changed since the cancelled write stops instead of rewriting the plan",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("start");queue({...tireHit(b),amount:2,controlAmount:0});
  const restore=fault(b,update=>"system.tires" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const plan=JSON.stringify(Object.values(records())[0].results.tire);
  assert.ok(plan,"the tire outcome is in the saved plan");
  b.system.tires[0].value=1;
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved; nothing more was applied/);
  assert.equal(JSON.stringify(Object.values(records())[0].results.tire),plan,"the saved plan is kept");
  assert.equal(b.system.tires[0].value,1,"nothing is applied over the change");assert.equal(saved.pending.length,1);
});
// The saved plan names every component a step changes, with its values before
// and after: a retry that finds any of them changed stops, even when the
// outcome's amount and events would match.
for(const [label,change] of [["its DP",run=>{run.b.system.tires[0].value=8;}],["its shroud's armor",run=>{run.guard.system.guardArmor.value=1;}]])test(`a cancelled tire step retried after ${label} changed stops for the GM`,async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:4,metal:0});
  await command("start");queue({...tireHit(b),amount:6,controlAmount:0});
  const restore=fault(b,update=>"system.tires" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const plan=Object.values(records())[0].results.tire;
  assert.deepEqual([plan.tire.before,plan.tire.after],[9,7],"the tire's values are in the plan");
  assert.equal(plan.guard.id,guard.id,"so is the shroud");
  change({b,guard});
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved; nothing more was applied/);
  assert.equal(saved.pending.length,1);
});
test("a cancelled light step retried after its DP changed stops, even when it would still be destroyed",async()=>{
  const {b,lamp}=await setup({light:true});queue({...lightHit(b,lamp),amount:9});
  const restore=fault(b,update=>Array.isArray(update.items),"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  lamp.system.durability.value-=1;
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved/);
  assert.equal(saved.pending.length,1);
});
test("a tire step's shroud die and outcome are saved in one record write",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  await command("start");queue({...tireHit(b),amount:2,controlAmount:0});
  // Fails the store write that carries the tire outcome.
  const make=JournalEntry.create;let failed=false;
  JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const hits=Object.values(update)[0];if(!failed&&JSON.stringify(hits?.value??hits).includes('"summary"')){failed=true;throw new Error("store write lost");}return original(update);};return entry;};
  await assert.rejects(command("next"),/store write lost/);JournalEntry.create=make;
  assert.equal(failed,true,"the outcome's write was the one refused");
  const results=Object.values(records())[0].results??{};
  assert.equal(results["dice:tire"],undefined,"no die saved without the outcome it goes with");
  assert.equal(results.tire,undefined);
});
test("in an upgraded encounter, only the queue head present at the upgrade gets the legacy light and tire checks",async()=>{
  const {b,lamp}=await setup({light:true});delete saved.stepHits;
  await command("next");assert.equal(saved.legacyStepHead,null,"no head at the upgrade");
  lamp.system.durability.value=0;queue(lightHit(b,lamp));
  b.flags={[FLAG]:{componentHit:{key:`${saved.id}:${saved.resolvedHits??0}`}}};
  await command("next");assert.equal(saved.pending.length,0,"a hit queued after the upgrade is not held");
  assert.ok(!(saved.reconcile??[]).some(note=>String(note?.id).startsWith("legacy:")));
});

test("a started hit whose record was cleared from the store stops for the GM instead of applying again",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const armor=b.system.armor.front.value;assert.equal(saved.hitStarted,`${saved.id}:0`);
  store().flags[FLAG].hits={};
  await assert.rejects(command("next"),/record of hit .*:0, which had started, is missing from the GM-only hit store; nothing was applied/);
  assert.equal(b.system.armor.front.value,armor,"the damage is not applied again");
  await discard(`${saved.id}:0`);assert.equal(saved.hitStarted,null);
});
test("a stored record missing a struck crew member's gear facts and dice together is malformed",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});await command("start");queue(frontHit(b,25));
  const restore=fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const record=records()[`${saved.id}:0`];assert.ok(record.rolls.personal[p.id],"the driver's interception dice are kept");
  delete record.inputs.gear[p.id];delete record.rolls.personal[p.id];
  await assert.rejects(command("next"),/progress record for Target car is malformed; nothing was applied/);
  assert.equal(b.system.armor.front.value,20);
});
test("an upgrade hold's public command message names no target",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));delete saved.hitRecords;
  registerGameplay();const notices=[];ui.notifications.error=text=>notices.push(text);
  const message={id:"advance",flags:{[FLAG]:{status:"pending",command:{version:1,action:"next",payload:{phase:phaseKey(encounter())}}}},getFlag(scope,key){return this.flags[scope]?.[key];},async setFlag(scope,key,value){this.flags[scope][key]=value;},async update(changes){for(const [path,value] of Object.entries(changes))mergePath(this,path,value);return this;}};
  hooks.createChatMessage(message,{},gm.id);
  for(let i=0;i<100&&["pending","running"].includes(message.getFlag(FLAG,"status"));i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(message.getFlag(FLAG,"status"),"failed");
  assert.match(message.content,/queued before an upgrade/);
  assert.doesNotMatch(message.content,/Target car/,"the target is not named in public");
  assert.match(notices.join(" "),/Target car/,"the GM's notice names it");
});

test("a stop whose reason the hit store cannot hold says where the reason is instead",async()=>{
  const {b}=await setup();queue(frontHit(b,3));JournalEntry.create=async()=>undefined;
  const error=await command("next").then(()=>null,caught=>caught);
  assert.match(error.message,/could not be made/);
  assert.match(error.publicMessage,/in the GM's error notice; the hit store could not hold it/);
  const note=saved.reconcile.find(entry=>entry?.id===`stop:${saved.id}:0`);
  assert.match(note.text,/the reason is only in the GM's error notification \(the GM-only hit store is missing or could not keep it\)/);
});

test("a started hit whose record and target are both gone stops for the GM instead of leaving the queue",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  store().flags[FLAG].hits={};
  game.actors.splice(game.actors.indexOf(b),1);globalThis.fromUuid=async()=>null;
  await assert.rejects(command("next"),/its target is gone while the hit is recorded/);
  assert.equal(saved.pending.length,1);assert.equal(saved.hitStarted,`${saved.id}:0`);
  await discard(`${saved.id}:0`);assert.equal(saved.pending.length,0);
});
test("in an upgraded encounter, a light this version destroys before a cancelled hazard is not taken for an earlier version's hit",async()=>{
  const {b,lamp}=await setup({light:true});queue({...lightHit(b,lamp),amount:9});delete saved.stepHits;
  const restore=fault(b,control,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  assert.equal(lamp.system.durability.value,0,"the light was destroyed by this version");
  assert.equal(saved.legacyStepDecision.held,false,"the hold was decided before any effect");
  await command("next");
  assert.equal(saved.pending.length,0,"the retry applies the hazard instead of holding the hit");
  assert.ok(!(saved.reconcile??[]).some(note=>String(note?.id).startsWith("legacy:")));
});
test("a sidecar removed after its step saved stops the hit instead of dropping the passenger's injury",async()=>{
  const {q,b}=await sidecarFixture();
  const restore=fault(q,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const health=q.system.health.value;
  Object.assign(b.system,{design:{...b.system.design,sidecar:false},sidecar:{...b.system.sidecar,attached:false,frame:false}});
  await assert.rejects(command("next"),/the sidecar this hit struck is gone, but the hit had already begun; nothing more was applied/);
  assert.equal(saved.pending.length,1);assert.equal(q.system.health.value,health);
});
test("a queued passenger injury whose recorded protection is missing makes the record malformed",async()=>{
  const {q,b}=await sidecarFixture();
  const restore=fault(q,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const health=q.system.health.value;
  delete Object.values(records())[0].results.sidecar.injury.protection;
  await assert.rejects(command("next"),/progress record for Target car is malformed/);
  assert.equal(q.system.health.value,health);
});
// Each die shows face (2d6: 12 hits the exposed wheel, 2 the body).
for(const [first,second,route] of [[6,1,"wheel"],[1,6,"body"]])test(`a trike hit interrupted on its ${route} route keeps that route when the retry would roll the other`,async()=>{
  const p=driver("Driver"),b=vehicle("Trike",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.design={...b.system.design,body:"trikeMedium",wheels:3};
  b.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
  await command("start");queue({actorUuid:b.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  fixedDice(first);const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const after=JSON.stringify([b.system.tires[0].value,b.system.armor.front.value]);
  assert.deepEqual(Object.values(records())[0].results.trikeWheel,{roll:first*2,wheel:route==="wheel",corner:route==="wheel"?"front":null});
  fixedDice(second);await command("next");
  assert.equal(JSON.stringify([b.system.tires[0].value,b.system.armor.front.value]),after,"the same route, applied once");
  assert.equal(saved.pending.length,0);
});
test("a trike hit whose recorded wheel is gone stops for the GM instead of striking the body",async()=>{
  const p=driver("Driver"),b=vehicle("Trike",p);game.actors.push(p,b);token(b,0,0,0);
  b.system.design={...b.system.design,body:"trikeMedium",wheels:3};
  b.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];
  await command("start");queue({actorUuid:b.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  fixedDice(6);const restore=fault(b,control);
  await assert.rejects(command("next"),/socket lost/);restore();
  const armor=b.system.armor.front.value;b.system.tires=b.system.tires.slice(1);
  await assert.rejects(command("next"),/the front wheel this hit struck is gone; nothing more was applied/);
  assert.equal(b.system.armor.front.value,armor,"the body is not struck instead");assert.equal(saved.pending.length,1);
});
test("a cancelled sidecar step retried after its picked item was replaced stops instead of damaging the replacement",async()=>{
  fixedDice(1);const {b}=await sidecarFixture();// the item is picked first
  const restore=fault(b,update=>"system.sidecarArmor" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const plan=Object.values(records())[0].results.sidecar;
  assert.equal(plan.items.length,1,"the plan names the item it strikes");
  const old=b.items.find(item=>item.system.onSidecar);await gun(b);const replacement=b.items.at(-1);replacement.system.onSidecar=true;replacement.name=old.name;
  await b.deleteEmbeddedDocuments("Item",[old.id]);
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved|changed since its dice were rolled/);
  assert.equal(replacement.system.durability.value,3,"the replacement is not damaged");assert.equal(saved.pending.length,1);
});
test("a stop whose reason could not replace the stored one is not shown with the earlier reason",async()=>{
  const {b}=await setup();queue(frontHit(b,25));
  let restore=fault(b,update=>"system.armor.front.value" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const note=()=>saved.reconcile.find(entry=>entry.id===`stop:${saved.id}:0`);
  assert.equal(note().stored,true);
  const entry=store(),update=entry.update.bind(entry);entry.update=async data=>{if(Object.keys(data).some(path=>path.endsWith(".stops")))throw new Error("store write lost");return update(data);};
  // Another reason this time (an identical one already stored counts as stored).
  restore=fault(b,update=>"system.armor.front.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(note().stored,false,"the sheet leaves out the earlier reason");
});
test("a pedestrian's gear changed while the injury's protection record saves stops the hit instead of applying it against other gear",async()=>{
  const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});const vest=p.items.at(-1);
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:4});
  // The vest loses DP while the store write that records its protection runs.
  const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const saved=await original(update);if(JSON.stringify(Object.values(update)[0]?.value??update).includes('"gear"'))vest.system.durability.value=1;return saved;};return entry;};
  const health=p.system.health.value;
  await assert.rejects(command("next"),/protection of the person this hit injures \(4 damage\) changed since it struck; nothing more was applied/);JournalEntry.create=make;
  assert.equal(p.system.health.value,health,"no injury against the changed gear");assert.equal(saved.pending.length,1);
});
// Every step saves the values it writes and the values it found: a retry after
// a cancelled write that finds any of them changed stops, whatever the step.
const spoilerCar=async()=>{const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);await command("preset",b,{preset:"spoiler"});await command("start");queue({actorUuid:b.uuid,weapon:true,side:"rear",amount:4,travelHeading:0});return {p,b};};
for(const [label,build,match,change] of [
  ["airfoil step, its spoiler replaced",spoilerCar,update=>Array.isArray(update.items)&&!Object.keys(update).some(path=>path.startsWith("system.")),async({b})=>{const old=b.items.at(-1);await b.deleteEmbeddedDocuments("Item",[old.id]);await b.createEmbeddedDocuments("Item",[{type:old.type,name:old.name,system:structuredClone(old.system)}]);}],
  ["tire step, its handling changed",crashFixture,update=>"system.tires" in update,({b})=>{b.system.handling=1;}],
  ["control step, its handling changed",hazardFixture,control,({b})=>{b.system.handling=1;}]
])test(`a cancelled ${label} before the retry stops for the GM`,async()=>{
  const run=await build();
  const restore=fault(run.b,match,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  await change(run);
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved; nothing more was applied/);
  assert.equal(saved.pending.length,1);
});
test("a part-one light record under an old marker stops as malformed, without a hold asking for acknowledgment",async()=>{
  const {b,lamp}=await setup({light:true});queue(frontHit(b,3));await command("next");
  queue(lightHit(b,lamp));delete saved.stepHits;const key=`${saved.id}:1`;
  b.flags={[FLAG]:{componentHit:{key}}};store().flags[FLAG].hits={[key]:{hitId:"part-one",actor:b.uuid,steps:{damage:"t"}}};
  await assert.rejects(command("next"),/hit store's record for this hit is malformed/);
  assert.ok(!(saved.reconcile??[]).some(note=>String(note?.id).startsWith("legacy:")),"one recovery path: discard");
});
test("a GM handoff during a phase end writes no stop note and leaves an upgrade note as it was",async()=>{
  const {b}=await setup();queue(frontHit(b,3));queue(frontHit(b,3));
  const note={id:`upgrade:${saved.id}:1`,text:"held",hit:`${saved.id}:1`};saved.reconcile=[structuredClone(note)];
  const update=b.update.bind(b);b.update=async data=>{const result=await update(data);game.users.activeGM=owner;return result;};
  const error=await command("next").then(()=>null,caught=>caught);
  assert.match(String(error?.message),/encounter changed|active GM/);assert.doesNotMatch(String(error?.publicMessage??""),/hit store/);
  assert.deepEqual(saved.reconcile,[note],"no stop note; the upgrade note is untouched");
});
// A retry checks the route the hit began on before routing by the current design.
const trike=async(side="front")=>{const p=driver("Driver"),b=vehicle("Trike",p);game.actors.push(p,b);token(b,0,0,0);b.system.design={...b.system.design,body:"trikeMedium",wheels:3};b.system.tires=[{label:"Front",corner:"front",value:9,max:9},{label:"Rear left",corner:"rear-left",value:9,max:9},{label:"Rear right",corner:"rear-right",value:9,max:9}];await command("start");queue({actorUuid:b.uuid,weapon:true,side,amount:3,travelHeading:0});return {b};};
for(const [label,build,face,change] of [
  ["trike reversed after its wheel route",()=>trike(),6,({b})=>{b.system.design.reversed=true;}],
  ["trike reversed after its rear body hit",()=>trike("rear"),1,({b})=>{b.system.design.reversed=true;}],
  ["trike rebuilt as a car after its wheel route",()=>trike(),6,({b})=>{b.system.design.body="midsize";}],
  ["cycle rebuilt as a car after its start",async()=>{const {b}=await setup();b.system.design.body="cycleMedium";b.system.design.wheels=2;queue(frontHit(b,3));return {b};},1,({b})=>{b.system.design.body="midsize";b.system.design.wheels=4;}]
])test(`a ${label} stops for the GM on retry`,async()=>{
  fixedDice(face);const run=await build();
  const restore=fault(run.b,control);await assert.rejects(command("next"),/socket lost/);restore();
  const before=JSON.stringify([run.b.system.armor,run.b.system.tires]);change(run);
  await assert.rejects(command("next"),/the vehicle's design changed since this hit began; nothing more was applied/);
  assert.equal(JSON.stringify([run.b.system.armor,run.b.system.tires]),before);
});
test("a sidecar passenger who left after their injury applied: the retry goes on to the hazard without a second injury",async()=>{
  const p=driver("Driver"),q=driver("Passenger"),b=vehicle("Target car",p);game.actors.push(p,q,b);token(b,0,0,0);
  b.system.crew.push({actorId:q.id,role:"gunner"});
  Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:q.id,side:"right"},sidecarArmor:{front:{value:2,max:2,metal:0,metalMax:0}}});
  await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});
  const restore=fault(b,control);await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(q.system.health.value,1);b.system.sidecar.passengerId="";b.system.crew=b.system.crew.filter(member=>member.actorId!==q.id);
  await command("next");
  assert.equal(q.system.health.value,1,"no second injury");assert.equal(saved.pending.length,0);
});
test("a cancelled sidecar step retried after its armor became fireproof stops instead of dropping the planned fire",async()=>{
  const {b}=await sidecarFixture();saved.pending[0].fireModifier=1;b.system.sidecarArmor.front={value:6,max:6,metal:0,metalMax:0};
  const restore=fault(b,update=>"system.sidecarArmor" in update,"cancel");
  await assert.rejects(command("next"),/cancelled before it saved/);restore();
  b.system.design.sidecarArmorType="fireproof";
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved/);
  assert.equal(saved.pending.length,1);
});
test("a handoff during a failing write publishes no detail in chat",async()=>{
  const {b}=await setup({turret:true});queue({...turretHit(b),amount:4});b.system.armor.top.value=2;
  const update=b.update.bind(b);b.update=async data=>{if(data.items){game.users.activeGM=owner;throw new Error("Test gun lost");}return update(data);};
  const message=await chatAdvance();
  assert.match(message.content,/stopped: the encounter or its active GM changed/);assert.doesNotMatch(message.content,/Test gun/);
});
test("an outstanding injury whose protection changed stops",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));
  const restore=fault(p,update=>"system.health.value" in update);
  await assert.rejects(command("next"),/socket lost/);restore();
  const health=p.system.health.value;p.system.bodyArmor.value+=3;
  await assert.rejects(command("next"),/protection of .*, whom this hit injures \(5 damage\), changed since it struck[^;]*; nothing more was applied/);
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,1);
});
test("an upgrade hold whose detail was not stored still warns and releases",async()=>{
  const {b}=await setup();queue(frontHit(b,3));delete saved.hitRecords;const key=`${saved.id}:0`;
  const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),update=entry.update.bind(entry);entry.update=async data=>Object.keys(data).some(path=>path.endsWith(".stops"))?undefined:update(data);return entry;};
  await assert.rejects(command("next"),/queued before an upgrade/);JournalEntry.create=make;
  const note=saved.reconcile.find(item=>item.id===`legacy:${key}`);
  assert.equal(note.upgrade,true);assert.match(note.text,/queued before an upgrade and may be partly applied; undo any part already applied/);
  assert.match(readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),/\{\{#if this\.upgrade\}\}Release to apply in full\{\{else\}\}Acknowledge/);
  await execute({action:"acknowledgeReconciliation",payload:{id:note.id}},gm);assert.ok(saved.holdAcks.includes(note.id));
});
test("the fixture's actor update is one batch",async()=>{
  const {b}=await setup();const armor=b.system.armor.front.value;
  await assert.rejects(b.update({"system.armor.front.value":0,items:[{_id:"gone","system.durability.value":0}]}),/No item gone/);
  assert.equal(b.system.armor.front.value,armor);
});
test("a pedestrian's health changed while the injury's plan saves stops instead of overwriting it",async()=>{
  const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:2});
  const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const saved=await original(update);if(JSON.stringify(Object.values(update)[0]?.value??update).includes('"plan:injury-'))p.system.health.value=1;return saved;};return entry;};
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved|protection of the person this hit injures \(2 damage\) changed/);JournalEntry.create=make;
  assert.equal(p.system.health.value,1,"the change is kept");assert.equal(saved.pending.length,1);
});
for(const [kind,build] of [["light",async()=>{const run=await setup({light:true});queue(lightHit(run.b,run.lamp));return run;}],["body",async()=>{const run=await setup();queue(frontHit(run.b,3));return run;}]])test(`a ${kind} hit's saved hazard whose driver is no longer able stops instead of being dropped`,async()=>{
  const {p,b}=await build();
  const restore=fault(b,control,"cancel");await assert.rejects(command("next"),/cancelled before it saved/);restore();
  p.system.health.value=1;
  await assert.rejects(command("next"),/the damage hazard this hit began is no longer due/);assert.equal(saved.pending.length,1);
});
test("a light retry with its plan saved writes no redundant store update (an empty diff saves nothing)",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  const restore=fault(b,update=>Array.isArray(update.items),"cancel");await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const entry=store(),update=entry.update.bind(entry);entry.update=async data=>{const before=JSON.stringify(entry.flags);const result=await update(data);return JSON.stringify(entry.flags)===before?undefined:result;};
  await command("next");assert.equal(saved.pending.length,0);
});
for(const [label,change] of [["driver is no longer able",(p)=>{p.system.health.value=1;}],["sidecar is detached",(p,b)=>{b.system.sidecar.attached=false;b.system.sidecar.frame=true;}]])test(`a sidecar hit's saved hazard whose ${label} stops instead of being dropped`,async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  Object.assign(b.system,{design:{...b.system.design,sidecar:true},sidecar:{attached:true,passengerId:"",side:"right"},sidecarArmor:{front:{value:2,max:2,metal:0,metalMax:0}}});
  await command("start");queue({actorUuid:b.uuid,weapon:true,sidecar:true,side:"front",amount:4,travelHeading:0});
  const restore=fault(b,control,"cancel");await assert.rejects(command("next"),/cancelled before it saved/);restore();
  change(p,b);
  await assert.rejects(command("next"),/the damage hazard this hit began is no longer due/);assert.equal(saved.pending.length,1);
});
test("a sidecar passenger moved to another crew position after the sidecar step saved is not injured as the passenger",async()=>{
  const {q,b}=await sidecarFixture();
  const restore=fault(b,update=>"system.sidecarArmor" in update,"saved");await assert.rejects(command("next"),/socket lost/);restore();
  b.system.sidecar.passengerId="";// still aboard as a gunner
  await assert.rejects(command("next"),/the sidecar passenger this hit injures \(\d+ damage\) is no longer aboard/);
  assert.equal(q.system.health.value,3);
});
test("a recorded trike wheel hit that its roll does not give is malformed",async()=>{
  fixedDice(6);const {b}=await trike();
  const restore=fault(b,control);await assert.rejects(command("next"),/socket lost/);restore();
  Object.values(records())[0].results.trikeWheel={roll:5,wheel:true,corner:"front"};
  await assert.rejects(command("next"),/progress record for Trike is malformed/);
});
test("an empty queue with a grenade bursting at the upgrade's first phase end waits on a release note",async()=>{
  const p=driver("Grenadier"),a=vehicle("Car A",driver("A driver"));p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p,a);token(p,0,0,0);token(a,0,320,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});const item=p.items.at(-1);await command("start");
  await command("throwGrenade",p,{itemId:item.id,x:0,y:4});Object.assign(saved.grenades[0],{landsAt:0,detonatesAt:0});
  // The earlier version's armor write saved, then it threw before the queue save.
  delete saved.hitRecords;const armor=JSON.stringify(a.system.armor);
  await assert.rejects(command("next"),/grenade bursting at this phase end was saved before an upgrade/);
  const note=saved.reconcile.find(entry=>entry.id===`legacy:${saved.id}:grenades`);
  assert.equal(note.upgrade,true);assert.equal(saved.grenades.length,1);assert.equal(JSON.stringify(a.system.armor),armor);
  await assert.rejects(command("next"),/grenade bursting/);
  // A hit queued meanwhile, then discarded, does not bypass the hold.
  queue(frontHit(a,3));await assert.rejects(command("next"),/grenade bursting/);
  await execute({action:"discardPendingHit",payload:{key:`${saved.id}:${saved.resolvedHits??0}`}},gm);assert.ok(saved.legacyGrenadeHold);
  await assert.rejects(command("next"),/grenade bursting/);
  await execute({action:"acknowledgeReconciliation",payload:{id:note.id}},gm);await command("next").catch(()=>{});
  assert.equal(saved.grenades.length,0,"released, it resolves");assert.equal(saved.legacyGrenadeHold,undefined);
});
test("a retry after an injury saved and its control check failed skips the marked injury",async()=>{
  const {p,b}=await setup();queue(frontHit(b,21));
  const restore=fault(b,control);await assert.rejects(command("next"),/socket lost/);restore();
  assert.equal(p.system.health.value,2,"the injury applied");
  await command("next");assert.equal(p.system.health.value,2,"not applied again");assert.equal(saved.pending.length,0);
});
for(const [path,arrange] of [
  ["store creation",()=>{JournalEntry.create=async()=>{game.users.activeGM=owner;throw new Error("Test gun store");};}],
  ["participant lookup",b=>{const find=globalThis.fromUuid;globalThis.fromUuid=async uuid=>{if(uuid===b.uuid){game.users.activeGM=owner;throw new Error("Test gun lookup");}return find(uuid);};}],
  ["queue shift",()=>{const set=game.settings.set;game.settings.set=async(scope,key,value)=>{if(value?.resolvedHits===1){game.users.activeGM=owner;throw new Error("Test gun shift");}return set(scope,key,value);};}]
])test(`a GM handoff during the ${path} publishes only that the hit stopped`,async()=>{
  const {b}=await setup();queue(frontHit(b,3));arrange(b);
  const error=await command("next").then(()=>null,caught=>caught);
  assert.match(String(error?.publicMessage),/active GM changed/);assert.doesNotMatch(String(error?.publicMessage),/Test gun/);
});
test("a sidecar passenger moved to another seat while the injury's plan saves is not injured",async()=>{
  const {q,b}=await sidecarFixture();
  const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const result=await original(update);if(JSON.stringify(Object.values(update)[0]?.value??update).includes('"plan:injury-'))b.system.sidecar.passengerId="";return result;};return entry;};
  await assert.rejects(command("next"),/left the sidecar seat before this hit's injury \(\d+ damage\) applied; nothing more was applied/);JournalEntry.create=make;
  assert.equal(q.system.health.value,3);assert.equal(saved.pending.length,1);
});
for(const [label,face,edit] of [["missing after its wheel step",6,results=>{delete results.trikeWheel;}],["a body route after its wheel step",6,results=>{results.trikeWheel={roll:2,wheel:false,corner:null};}]])test(`a trike route ${label} is malformed, never rolled again`,async()=>{
  fixedDice(face);const {b}=await trike();
  const restore=fault(b,control);await assert.rejects(command("next"),/socket lost/);restore();
  const tires=JSON.stringify(b.system.tires),armor=JSON.stringify(b.system.armor);edit(Object.values(records())[0].results);
  await assert.rejects(command("next"),/progress record for Trike is malformed/);
  assert.equal(JSON.stringify([b.system.tires,b.system.armor]),JSON.stringify([JSON.parse(tires),JSON.parse(armor)]));
});
// A store write wrapper that runs change when the write carries text.
const duringStoreWrite=(text,change)=>{const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{const result=await original(update);if(JSON.stringify(Object.values(update)[0]?.value??update).includes(text))change();return result;};return entry;};return ()=>{JournalEntry.create=make;};};
test("a crew member's gear changed while their injury's plan saves stops instead of injuring against it",async()=>{
  const {p,b}=await setup();queue(frontHit(b,25));const health=p.system.health.value;
  const restore=duringStoreWrite('"plan:injury-',()=>{p.system.bodyArmor={value:2,max:2};});
  await assert.rejects(command("next"),/the protection of Driver, whom this hit injures \(\d+ damage\), changed since it struck/);restore();
  assert.equal(p.system.health.value,health);assert.equal(saved.pending.length,1);
});
test("a tire changed during a tire step's interception roll stops instead of being overwritten",async()=>{
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);
  await command("preset",b,{preset:"wheelguard"});const guard=b.items.at(-1);
  await command("configureWheelguard",b,{itemId:guard.id,corner:"front-left",plastic:2,metal:0});
  b.system.tires.push({label:"Tire 2",corner:"front-right",value:9,max:9});
  await command("start");queue({...tireHit(b),amount:2,controlAmount:0});
  const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){b.system.tires[1].value=1;return super.evaluate();}};
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved/);globalThis.Roll=Base;
  assert.equal(b.system.tires[1].value,1,"the other tire's change is kept");assert.equal(saved.pending.length,1);
});
test("a pedestrian's protection, dice and injury plan are saved in one store write",async()=>{
  const p=driver("Walker"),b=vehicle("Car",driver("Other"));game.actors.push(p,b);token(b,0,0,0);
  await command("setupPersonal",p,{preset:"armoredVest",initialMode:"worn"});
  await command("start");queue({actorUuid:p.uuid,weapon:true,amount:4});
  const writes=[];const restore=duringStoreWrite('"injury-',()=>{});const make=JournalEntry.create;JournalEntry.create=async data=>{const entry=await make(data),original=entry.update.bind(entry);entry.update=async update=>{writes.push(JSON.stringify(Object.values(update)[0]?.value??update));return original(update);};return entry;};
  await command("next");JournalEntry.create=make;restore();
  const both=writes.filter(text=>text.includes('"plan:injury-')),alone=writes.filter(text=>/"injury-[^"]*":\{"gear"/.test(text)&&!text.includes('"plan:injury-'));
  assert.equal(both.length,1);assert.ok(/"injury-[^"]*":\{"gear"/.test(both[0]),"the protection saves with the plan");assert.equal(alone.length,0);
});
test("a discard before the first advance of an upgraded encounter takes the grenade hold first",async()=>{
  const p=driver("Grenadier"),a=vehicle("Car A",driver("A driver"));p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:100,max:100};game.actors.push(p,a);token(p,0,0,0);token(a,0,320,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"blastGrenade",impactFuse:true});const item=p.items.at(-1);await command("start");
  await command("throwGrenade",p,{itemId:item.id,x:0,y:4});Object.assign(saved.grenades[0],{landsAt:0,detonatesAt:0});
  queue(frontHit(a,3));delete saved.hitRecords;
  await discard(`${saved.id}:0`);
  assert.equal(saved.legacyGrenadeHold,`${saved.id}:grenades`,"the cutoff takes the hold before the discard");
  await assert.rejects(command("next"),/grenade bursting at this phase end was saved before an upgrade/);assert.equal(saved.grenades.length,1);
});
test("an unkeyed hit reports an injury whose crew member is gone instead of skipping it",async()=>{
  const {p,b}=await setup();
  const update=b.update.bind(b);b.update=async data=>{const result=await update(data);game.actors.splice(game.actors.indexOf(p),1);return result;};
  const report=await command("damage",b,{side:"front",amount:25});
  assert.match(String(report),new RegExp(`crew member ${p.id}, whom this hit injures \\(5 damage\\), is gone: not applied`));
});
test("a queue save that landed and then threw reports the hit settled, with no discard advice",async()=>{
  const {b}=await setup();queue(frontHit(b,3));
  // The save lands; its confirming read-back then fails once.
  const set=game.settings.set,get=game.settings.get;game.settings.set=async(scope,key,value)=>{const result=await set(scope,key,value);if(value?.resolvedHits===1&&!value.pending?.length){game.settings.set=set;game.settings.get=(...args)=>{game.settings.get=get;throw new Error("read lost");};throw new Error("save reply lost");}return result;};
  const error=await command("next").then(()=>null,caught=>caught);
  assert.match(error.message,/settled \(its queue save landed\)/);assert.match(error.publicMessage,/settled/);assert.doesNotMatch(error.publicMessage,/discard/);
  assert.equal(saved.pending.length,0);assert.ok(!(saved.reconcile??[]).some(note=>String(note?.id).startsWith("stop:")));
});
// A change made during a step's dice: the step's found values are those it was worked out from.
const duringRoll=change=>{const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){change();return super.evaluate();}};return ()=>{globalThis.Roll=Base;};};
test("handling changed during a control check's die stops instead of being overwritten",async()=>{
  const {b}=await moving(hazardFixture)();
  const restore=duringRoll(()=>{b.system.handling=-3;});
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved/);restore();
  assert.equal(b.system.handling,-3);assert.equal(saved.pending.length,1);
});
test("a worse crash saved during a wheel-loss crash roll is kept",async()=>{
  const {b}=await crashFixture();
  const restore=duringRoll(()=>{b.system.turnState.crash={kind:"worse",total:99};});
  await command("next").catch(()=>{});restore();
  assert.equal(b.system.turnState.crash.total,99,"never replaced by the milder crash");
});
for(const [kind,build] of [["light",async()=>{const run=await setup({light:true});queue(lightHit(run.b,run.lamp));return run;}],["body",async()=>{const run=await setup();queue(frontHit(run.b,3));return run;}]])test(`a ${kind} hit's hazard whose driver is incapacitated while its plan saves stops`,async()=>{
  const {p,b}=await build();const armor=b.system.handling;
  const restore=duringStoreWrite('"plan:hazard"',()=>{p.system.health.value=1;});
  await assert.rejects(command("next"),/the driver for this hit's damage hazard changed before it applied/);restore();
  assert.equal(b.system.handling,armor);assert.equal(saved.pending.length,1);
});
test("a saved step plan whose dice entry is missing is malformed, never rolled again",async()=>{
  const {b}=await moving(hazardFixture)();
  const restore=fault(b,control,"cancel");await assert.rejects(command("next"),/cancelled before it saved/);restore();
  const results=Object.values(records())[0].results,key=Object.keys(results).find(name=>name.startsWith("dice:tireHazard"));assert.ok(key);delete results[key];
  await assert.rejects(command("next"),/progress record is malformed/);
});
test("sidecar armor changed during the sidecar step's picks stops instead of being overwritten",async()=>{
  const {b}=await sidecarFixture();
  const restore=duringRoll(()=>{b.system.sidecarArmor.front={value:5,max:5,metal:0,metalMax:0};});
  await assert.rejects(command("next"),/the target changed since this hit's plan was saved/);restore();
  assert.equal(b.system.sidecarArmor.front.value,5);
});
