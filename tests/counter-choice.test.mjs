// SPDX-License-Identifier: GPL-3.0-only
// A command that names no counter acts only through the actor's single one.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {counterChoiceBlocker} from "../module/rules/counter-choice.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,Collection,documents} from "./support/gameplay-fixture.mjs";
beforeEach(()=>resetGameplay());

function runner(name="Runner") {
  const p=driver(name);p.system.pedestrian={pace:"run",speed:12.5};game.actors.push(p);canvas.scene=scene;
  return p;
}
// Moves a counter onto a second scene that the world lists.
function toOtherScene(counter) {
  const other={id:"other",grid:scene.grid,tokens:new Collection(),drawings:new Collection(),regions:new Collection(),levels:scene.levels};
  scene.tokens.splice(scene.tokens.indexOf(counter),1);other.tokens.push(counter);counter.parent=other;documents.delete(counter.uuid);counter.uuid=`Scene.other.Token.${counter.id}`;documents.set(counter.uuid,counter);
  game.scenes={contents:[scene,other],get:id=>[scene,other].find(candidate=>candidate.id===id)};
  return other;
}

test("the choice rule explains several counters and allows one",()=>{
  assert.equal(counterChoiceBlocker([]),null);
  assert.equal(counterChoiceBlocker([{scene:"a"}]),null);
  assert.deepEqual(counterChoiceBlocker([{scene:"a"},{scene:"a"}]),{reason:"This record has 2 counters on one scene, so the command can't tell which one acts.",remedy:"Select the counter that should act on its scene, then send the command again."});
  assert.match(counterChoiceBlocker([{scene:"a"},{scene:"b"},{scene:"b"}]).reason,/^This record has 3 counters on 2 scenes/);
});

// Positions after the encounter starts (which settles each pedestrian's footprint).
const at=counters=>counters.map(counter=>[counter.x,counter.y]);

test("a single counter acts without being named",async()=>{
  const p=runner(),only=token(p,0,400,0);await command("start");
  const [before]=at([only]);
  await command("movePedestrian",p,{dx:1,dy:0});
  assert.notDeepEqual(at([only])[0],before,"the only counter moved");
});

test("several counters on one scene are refused unless one is named",async()=>{
  const p=runner(),first=token(p,0,400,0),second=token(p,400,400,0);await command("start");
  const before=at([first,second]);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/^Error: This record has 2 counters on one scene, so the command can't tell which one acts\. Select the counter that should act on its scene, then send the command again\.$/);
  assert.deepEqual(at([first,second]),before,"neither counter moved");
  await command("movePedestrian",p,{dx:1,dy:0,tokenUuid:second.uuid});
  assert.deepEqual(at([first])[0],before[0]);assert.notDeepEqual(at([second])[0],before[1],"the named counter moved");
});

// An encounter saved before scenes were recorded (#158) binds no command to a scene: these keep that behaviour.
const legacy=()=>{delete saved.scene;};
test("in an encounter saved without a scene, counters on two scenes are refused unless one is named",async()=>{
  const p=runner(),here=token(p,0,400,0),there=token(p,400,400,0);toOtherScene(there);await command("start");legacy();
  const before=at([here,there]);
  await assert.rejects(command("movePedestrian",p,{dx:1,dy:0}),/This record has 2 counters on 2 scenes/);
  assert.deepEqual(at([here,there]),before);
  await command("movePedestrian",p,{dx:1,dy:0,tokenUuid:here.uuid});
  assert.notDeepEqual(at([here])[0],before[0]);assert.deepEqual(at([there])[0],before[1]);
});

test("in an encounter saved without a scene, a sole counter on another scene acts without being named",async()=>{
  const p=runner(),only=token(p,0,400,0);await command("start");legacy();toOtherScene(only);
  // The viewed scene shows none of the character's counters.
  p.getActiveTokens=()=>[];
  const [before]=at([only]);
  await command("movePedestrian",p,{dx:1,dy:0});
  assert.notDeepEqual(at([only])[0],before,"the counter on the other scene moved");
});

test("an unlinked copy on the scene doesn't make the character's own counter ambiguous",async()=>{
  const p=runner(),own=token(p,0,400,0),copy=token(p,400,400,0);
  // The copy represents its own synthetic actor, as an unlinked token does.
  const synthetic=driver("Runner (copy)");synthetic.system.pedestrian={pace:"stationary"};copy.actor=synthetic;copy.actorLink=false;
  const active=p.getActiveTokens.bind(p);p.getActiveTokens=(...args)=>[...active(...args),copy];
  await command("start");
  const before=at([own,copy]);
  await command("movePedestrian",p,{dx:1,dy:0});
  assert.notDeepEqual(at([own])[0],before[0]);assert.deepEqual(at([copy])[0],before[1]);
});

// A seated character fires or throws through its vehicle's counter; with two
// such counters it must name one, and only a counter of that vehicle counts.
async function seatedIn(preset) {
  const p=driver("Seated"),q=driver("Foot target"),a=vehicle("Carrier car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;q.system.pedestrian={pace:"stationary"};q.system.bodyArmor.value=10;
  game.actors.push(p,q,a);const first=token(a,400,400,0),second=token(a,800,400,0),target=token(q,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset});await command("start");
  return {p,q,a,first,second,target,item:p.items.at(-1)};
}

test("a seated character's hand weapon needs its carrier counter named when there are two",async()=>{
  const {p,q,target,first,item}=await seatedIn("rifle");
  await assert.rejects(command("personalAttack",p,{itemId:item.id,targetUuid:target.uuid,firingSide:"left",modifier:10}),/This record has 2 counters on one scene/);
  assert.equal(item.system.ammunition.value,20,"nothing fired");
  await assert.rejects(command("personalAttack",p,{itemId:item.id,targetUuid:target.uuid,firingSide:"left",modifier:10,carrierTokenUuid:target.uuid}),/Select this vehicle's owned scene token first/,"a counter of another record is refused");
  await command("personalAttack",p,{itemId:item.id,targetUuid:target.uuid,firingSide:"left",modifier:10,carrierTokenUuid:first.uuid});
  assert.equal(item.system.ammunition.value,19);
});

test("a seated character's grenade throw needs its carrier counter named when there are two",async()=>{
  const {p,a,first,item}=await seatedIn("smokeGrenade");
  await assert.rejects(command("throwGrenade",p,{itemId:item.id,x:4,y:4.5,firingSide:"left"}),/This record has 2 counters on one scene/);
  assert.equal(item.system.charges.value,1);
  assert.match(await command("throwGrenade",p,{itemId:item.id,x:4,y:4.5,firingSide:"left",carrierTokenUuid:first.uuid}),/thrown from Carrier car/);
  assert.deepEqual(saved.grenades[0].origin,{x:4.25,y:4.5},"from the named counter");assert.equal(saved.grenades[0].vehicle,a.uuid);
});
