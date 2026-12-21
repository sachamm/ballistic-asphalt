// SPDX-License-Identifier: GPL-3.0-only
// Hand weapons targeting a vehicle's searchlight (Classic p. 59 with p. 34).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,saved,scene,documents} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// A stationary pedestrian four inches in front of a parked car, fixture dice all 3s.
async function standoff({preset="antiVehicleRifle",light="armoredSearchlight",lights=1}={}) {
  const p=driver("Walker"),q=driver("Lamp driver"),b=vehicle("Lamp car",q);p.system.pedestrian={pace:"stationary"};game.actors.push(p,q,b);
  const source=token(p,0,400,0),target=token(b,0,0,180);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const weapon=p.items.at(-1);
  for(let i=0;i<lights;i++)await command("preset",b,{preset:light});
  await command("start");
  return {p,q,b,source,target,weapon,lamps:b.items.filter(item=>item.system.kind==="searchlight")};
}
const attack=(weapon,target,extra={})=>({itemId:weapon.id,targetUuid:target.uuid,targetType:"searchlight",modifier:10,...extra});

test("a hand weapon that affects vehicles shoots a light at -3; the light's DP takes the hit and the vehicle checks control",async()=>{
  const {p,b,target,weapon,lamps:[lamp]}=await standoff();
  const front=b.system.armor.front.value;
  const report=await command("personalAttack",p,attack(weapon,target));
  assert.match(report,/"location":-3/);
  assert.deepEqual({searchlight:saved.pending[0].searchlight,turret:saved.pending[0].turret,tire:saved.pending[0].tire,amount:saved.pending[0].amount,actorUuid:saved.pending[0].actorUuid},{searchlight:lamp.id,turret:false,tire:undefined,amount:3,actorUuid:b.uuid});
  const resolved=await command("next");
  assert.match(resolved,/took 3 of 3 damage/);
  assert.equal(lamp.system.durability.value,2);assert.equal(b.system.armor.front.value,front);
  // Three points of enemy fire is a D1 hazard (p. 15), as for a vehicle weapon's hit on the light.
  assert.equal(b.system.handling,2);assert.equal(saved.pending.length,0);
});

test("a light is exempt from armor-facing checks like a turret: a hidden facing is accepted without the off-facing -2",async()=>{
  const {p,target,weapon,lamps:[lamp]}=await standoff();
  await assert.rejects(command("personalAttack",p,attack(weapon,target,{targetType:"body",side:"rear"})),/facing is hidden/);
  const report=await command("personalAttack",p,attack(weapon,target,{side:"rear"}));
  assert.match(report,/"other":10[,}]/);assert.equal(saved.pending[0].searchlight,lamp.id);
});

test("a weapon with no vehicle effect does nothing to a light unless fired point-blank at a stationary vehicle",async()=>{
  const {p,source,target,weapon,lamps:[lamp]}=await standoff({preset:"rifle"});
  assert.match(await command("personalAttack",p,attack(weapon,target)),/hit;.*0 damage queued/);
  assert.equal(saved.pending.length,0);assert.equal(weapon.system.ammunition.value,19);
  // Next turn, point-blank against the stationary car: an automatic hit for 1 point.
  for(let i=0;i<5;i++)await command("next");
  source.y=100;
  assert.match(await command("personalAttack",p,attack(weapon,target)),/automatic point-blank hit.*1 damage queued/);
  assert.equal(saved.pending[0].searchlight,lamp.id);assert.equal(saved.pending[0].amount,1);
  await command("next");assert.equal(lamp.system.durability.value,4);
});

test("the light is chosen before any roll or write: a missing, destroyed or ambiguous light is refused",async()=>{
  const none=await standoff({lights:0});
  const formulas=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{constructor(formula){super(formula);formulas.push(formula);}};
  await assert.rejects(command("personalAttack",none.p,attack(none.weapon,none.target)),/no working installed searchlight/);
  assert.deepEqual(formulas,[]);assert.equal(none.weapon.system.ammunition.value,10);assert.equal(none.p.system.lastFired,"");assert.equal(saved.pending.length,0);
  resetGameplay();
  const two=await standoff({light:"searchlight",lights:2});
  await assert.rejects(command("personalAttack",two.p,attack(two.weapon,two.target)),/Choose which searchlight/);
  await two.lamps[0].update({"system.durability.value":0});
  await assert.rejects(command("personalAttack",two.p,attack(two.weapon,two.target,{searchlight:0})),/not a working installed light/);
  await assert.rejects(command("personalAttack",two.p,attack(two.weapon,two.target,{searchlight:2})),/searchlight number/);
  assert.equal(two.weapon.system.ammunition.value,10);assert.equal(two.p.system.lastFired,"");
  // The sheet sends the 1-based light number less one; the second light is index 1.
  await command("personalAttack",two.p,attack(two.weapon,two.target,{searchlight:1}));
  assert.equal(saved.pending[0].searchlight,two.lamps[1].id);
});

test("a pedestrian has no searchlight part",async()=>{
  const {p,weapon}=await standoff();
  const walker=driver("Other walker");walker.system.pedestrian={pace:"stationary"};game.actors.push(walker);const other=token(walker,200,400,0);
  saved.participants.push(walker.uuid);
  await assert.rejects(command("personalAttack",p,attack(weapon,other)),/target part/);
  assert.equal(weapon.system.ammunition.value,10);
});

test("a cancelled or adjusted damage write keeps the hand-weapon hit pending; a throw after saving is confirmed once",async()=>{
  const {p,b,target,weapon,lamps:[lamp]}=await standoff();
  await command("personalAttack",p,attack(weapon,target));
  const original=lamp.update.bind(lamp);
  lamp.update=async()=>undefined;
  await assert.rejects(command("next"),/damage not recorded \(saved DP is 5, expected 2\); the hit stays pending/);
  // No hazard for damage that was not recorded, and the phase does not advance.
  assert.equal(lamp.system.durability.value,5);assert.equal(b.system.handling,3);assert.equal(saved.pending.length,1);assert.equal(saved.phase,1);
  lamp.update=async update=>{await original(update);lamp.system.durability.value=4;return lamp;};
  await assert.rejects(command("next"),/saved DP is 4, expected 2/);assert.equal(saved.pending.length,1);
  lamp.system.durability.value=5;
  lamp.update=async()=>{throw new Error("database refused");};
  await assert.rejects(command("next"),/update failed: database refused/);assert.equal(saved.pending.length,1);assert.equal(lamp.system.durability.value,5);
  lamp.update=async update=>{await original(update);throw new Error("render hook failed");};
  assert.match(await command("next"),/took 3 of 3 damage\. The update reported an error after saving \(render hook failed\); the saved DP matches/);
  assert.equal(lamp.system.durability.value,2);assert.equal(saved.pending.length,0);assert.equal(saved.phase,2);
  // The confirmed hit is gone, so later phases cannot apply it again.
  lamp.update=original;await command("next");assert.equal(lamp.system.durability.value,2);
});

test("a fired hand weapon cannot be retried for a second hit on the light in the same turn",async()=>{
  const {p,target,weapon}=await standoff();
  await command("personalAttack",p,attack(weapon,target));
  await assert.rejects(command("personalAttack",p,attack(weapon,target)));
  assert.equal(saved.pending.length,1);assert.equal(weapon.system.ammunition.value,9);
});

test("an unlinked token's light is damaged on that token's actor, not on its base actor",async()=>{
  const {p,b,target,weapon,lamps:[baseLamp]}=await standoff();
  await command("end");
  // A synthetic token actor sharing the base's item ids, as Foundry's unlinked tokens do.
  const clone=vehicle("Lamp car",driver("Clone driver"));
  await clone.createEmbeddedDocuments("Item",[{type:"component",name:baseLamp.name,system:structuredClone(baseLamp.system)}]);
  const cloneLamp=clone.items[0];documents.delete(clone.uuid);cloneLamp.id=baseLamp.id;
  const unlinked=token(clone,0,200,180);clone.uuid=`${unlinked.uuid}.Actor.${b.id}`;documents.set(clone.uuid,clone);
  scene.tokens.splice(scene.tokens.indexOf(target),1);
  await command("start");
  await command("personalAttack",p,attack(weapon,unlinked));
  assert.equal(saved.pending[0].actorUuid,clone.uuid);assert.equal(saved.pending[0].searchlight,baseLamp.id);
  await command("next");
  assert.equal(cloneLamp.system.durability.value,2);assert.equal(baseLamp.system.durability.value,5);
});
