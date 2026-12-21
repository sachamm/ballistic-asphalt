// SPDX-License-Identifier: GPL-3.0-only
// Phase-end component hits (light, tire, turret) write their damage, then run
// the damage hazard. A failure after the damage saved must not apply it twice.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,gun,saved,documents,scene} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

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

test("a light damage write adjusted by a hook is not treated as applied",async()=>{
  const {b,lamp}=await setup({light:true});queue(lightHit(b,lamp));
  const original=lamp.update.bind(lamp);
  lamp.update=async update=>{await original(update);lamp.system.durability.value=4;return lamp;};
  await assert.rejects(command("next"),/saved DP is 4, expected 2/);
  assert.equal(b.system.handling,3,"no hazard for unrecorded damage");assert.equal(saved.pending.length,1);
  // The marker names this hit, but the saved DP differs, so it does not count as applied.
  assert.equal(marker(lamp).value,2);
  lamp.update=original;
  await command("next");
  assert.equal(lamp.system.durability.value,1,"the retry writes the hit afresh from the saved DP");assert.equal(saved.pending.length,0);
});

test("an adjusted turret armor write is not treated as applied",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.armor.top.value" in update){armed=false;b.system.armor.top.value=19;}return result;};
  await assert.rejects(command("next"),/Target car: top armor damage not recorded \(saved armor is 19\/0, expected 17\/0\); the hit stays pending/);
  assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);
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
  queue(turretHit(b));b.flags={[FLAG]:{componentHit:{key:`${saved.id}:1`,side:"top",amount:3,items:"x"}}};
  await assert.rejects(command("next"),/progress marker on Target car is malformed/);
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
  assert.equal(lamp.system.durability.value,2);assert.equal(marker(lamp).value,2);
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

test("a cancelled turret write on bare armor is caught by its missing marker and applied once on retry",async()=>{
  const {b,weapon}=await setup({turret:true});b.system.armor.top.value=0;queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{if(armed&&"system.armor.top.value" in update){armed=false;return undefined;}return original(update);};
  await assert.rejects(command("next"),/top armor damage not recorded \(saved armor is 0\/0, expected 0\/0, progress marker not saved\)/);
  assert.equal(weapon.system.durability.value,3,"the turret weapon is not damaged before the armor write is confirmed");
  await command("next");
  assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,0);
});

test("an adjusted turret armor write is written afresh on retry",async()=>{
  const {b}=await setup({turret:true});queue(turretHit(b));
  const original=b.update.bind(b);let armed=true;
  b.update=async update=>{const result=await original(update);if(armed&&"system.armor.top.value" in update){armed=false;b.system.armor.top.value=19;}return result;};
  await assert.rejects(command("next"),/top armor damage not recorded/);
  await command("next");
  assert.equal(b.system.armor.top.value,16);assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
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

test("a same-key marker left by an earlier failed attempt does not confirm a cancelled write",async()=>{
  const {b,weapon}=await setup({turret:true});queue(turretHit(b));
  // Attempt 1: a hook adjusts the armor, so the hit fails with its marker saved.
  const original=b.update.bind(b);let mode="adjust";
  b.update=async update=>{
    if("system.armor.top.value" in update){
      if(mode==="adjust"){mode="cancel";const result=await original(update);b.system.armor.top.value=0;return result;}
      if(mode==="cancel"){mode="";return undefined;}
    }
    return original(update);
  };
  await assert.rejects(command("next"),/top armor damage not recorded \(saved armor is 0\/0, expected 17\/0\)/);
  // Attempt 2 on bare armor is cancelled: the stale marker must not confirm it.
  await assert.rejects(command("next"),/expected 0\/0, progress marker not saved/);
  assert.equal(weapon.system.durability.value,3);
  await command("next");
  assert.equal(weapon.system.durability.value,0);assert.equal(saved.pending.length,0);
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
