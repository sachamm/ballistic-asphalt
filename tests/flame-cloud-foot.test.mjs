// SPDX-License-Identifier: GPL-3.0-only
// People on foot in a burning flame cloud (Compendium 1990 p. 79; Sacha's ruling of 2026-12-25; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {FLAME_CLOUD,FLAME_MIST,footBurnDue} from "../module/rules/flame-clouds.mjs";
import {resetGameplay,scene,driver,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const ID="ballistic-asphalt";
beforeEach(resetGameplay);

// Every die shows `one`.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const d6=/^(\d+)d6([+-]\d+)?$/.exec(this.formula);this.total=d6?Number(d6[1])*one+Number(d6[2]??0):Number(this.formula)||1;this.dice=d6?[{results:Array.from({length:Number(d6[1])},()=>({result:one}))}]:[];return this;}};};
// A cloud half an inch by an inch at x 0-50, y 250-350 px (100 px an inch).
const cloud=(kind=FLAME_CLOUD,extra={})=>roadDrawing({x:0,y:250,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind,sourceKind:FLAME_CLOUD,ignites:0,burnsOut:1000,expiresPhase:2000,checked:[],...extra}}}});
// A walker with 20 points of body armor, so the burn shows there. Their counter's centre is 27.5 px right of and
// 47.5 px below the corner given.
function walker(name,x,y,pace="stationary") {
  const person=driver(name);person.system.pedestrian={pace};person.system.bodyArmor={value:20,max:20};game.actors.push(person);
  token(person,x,y,0);return person;
}
const armor=person=>person.system.bodyArmor.value;

test("the cloud's record says when a person on foot is burned again",()=>{
  assert.equal(footBurnDue(undefined,7),true,"never burned by this cloud");
  assert.equal(footBurnDue({uuid:"Actor.a",stamp:7},7),false);
  assert.equal(footBurnDue({uuid:"Actor.a",stamp:7},11),false);
  assert.equal(footBurnDue({uuid:"Actor.a",stamp:7},12),true,"a turn later");
});

test("in play a person standing in a cloud is burned when it lights, and again a turn later, not in between",async()=>{
  const inside=walker("Inside",10,240),outside=walker("Outside",300,240);canvas.scene=scene;
  cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(4);
  assert.equal(armor(inside),20,"not alight yet");
  const report=String(await command("next"));
  assert.match(report,/Inside, flame cloud: 1d6-1/);
  assert.doesNotMatch(report,/Outside, flame cloud/);
  assert.deepEqual([armor(inside),armor(outside)],[17,20]);
  for(let i=0;i<4;i++)assert.doesNotMatch(String(await command("next")),/flame cloud: 1d6-1/);
  assert.equal(armor(inside),17);
  assert.match(String(await command("next")),/Inside, flame cloud: 1d6-1/);
  assert.equal(armor(inside),14);
});

test("in play walking into a burning cloud burns at once; walking out and back in burns again",async()=>{
  const person=walker("Walker",35,240,"run");canvas.scene=scene;
  const drawing=cloud();
  await command("start");dice(3);
  assert.equal(armor(person),20,"beside the cloud, not in it");
  const report=String(await command("movePedestrian",person,{dx:-1,dy:0}));
  assert.match(report,/Walker, flame cloud: 1d6-1/);
  assert.equal(armor(person),18);
  assert.deepEqual(drawing.getFlag(ID,"hazard").footBurns.map(entry=>entry.uuid),[person.uuid],"kept as a list, which Foundry replaces whole");
  await command("next");
  assert.equal(armor(person),18,"not twice in one turn");
  await command("movePedestrian",person,{dx:1,dy:0});
  assert.deepEqual(drawing.getFlag(ID,"hazard").footBurns,[],"left the cloud");
  await command("next");
  assert.match(String(await command("movePedestrian",person,{dx:-1,dy:0})),/Walker, flame cloud: 1d6-1/);
  assert.equal(armor(person),16);
});

test("in play a cloud not yet alight, or burned down to smoke, harms nobody on foot",async()=>{
  const person=walker("Walker",10,240);canvas.scene=scene;
  cloud(FLAME_MIST,{ignites:1000});
  await command("start");dice(6);
  await command("next");
  assert.equal(armor(person),20);
  resetGameplay();
  const later=walker("Walker",10,240);canvas.scene=scene;
  cloud("smoke",{burnsOut:0});
  await command("start");dice(6);
  await command("next");
  assert.equal(armor(later),20);
});

test("in play a die of 1 burns for nothing",async()=>{
  const person=walker("Walker",10,240);canvas.scene=scene;
  cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(1);
  assert.match(String(await command("next")),/Walker, flame cloud: 1d6-1/);
  assert.equal(armor(person),20);
});

test("in play a fire suit halves the burn, two clouds burn twice, and the dead are left alone",async()=>{
  const suited=walker("Suited",10,240);canvas.scene=scene;
  suited.system.bodyArmor={value:0,max:0};suited.system.health={value:3,max:3};
  const [suit]=await suited.createEmbeddedDocuments("Item",[{name:"Fire suit",type:"component",system:{kind:"personalFireSuit",personal:true,durability:{value:1,max:1}}}]);suited.system.wornFireSuit=suit.id;
  cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(5);
  assert.match(String(await command("next")),/fire suit halves flame injury to 2/);
  assert.equal(suited.system.health.value,1);
  resetGameplay();
  const twice=walker("Twice",10,240);canvas.scene=scene;
  cloud(FLAME_MIST,{ignites:1});cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(4);
  await command("next");
  assert.equal(armor(twice),14,"one roll for each cloud");
  resetGameplay();
  for(const [health,medical] of [[-1,{}],[0,{dead:true}]]) {
    const gone=walker("Gone",10,240);canvas.scene=scene;gone.system.health={value:health,max:3};gone.system.medical=medical;
    cloud(FLAME_MIST,{ignites:1});
    await command("start");dice(6);
    assert.doesNotMatch(String(await command("next")),/Gone, flame cloud/);
    assert.equal(armor(gone),20);
    resetGameplay();
  }
  // A casualty at 0 DP who is still alive burns like anyone else.
  const down=walker("Down",10,240);canvas.scene=scene;down.system.health={value:0,max:3};
  cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(6);
  assert.match(String(await command("next")),/Down, flame cloud/);
  assert.equal(armor(down),15);
});

test("in play a burn whose injury could not be saved is applied by the retry, once",async()=>{
  const person=walker("Unsaved",10,240);canvas.scene=scene;
  const field=cloud(FLAME_MIST,{ignites:1});
  await command("start");dice(4);
  const update=person.update;let refused=0;
  person.update=async function(){refused++;throw new Error("The save was refused.");};
  await assert.rejects(command("next"));
  assert.ok(refused>0);
  assert.equal(armor(person),20);
  assert.deepEqual(field.getFlag(ID,"hazard").footBurns??[],[],"the cloud's record does not say the burn was done");
  person.update=update;
  assert.match(String(await command("next")),/Unsaved, flame cloud: 1d6-1/);
  assert.equal(armor(person),17);
  assert.doesNotMatch(String(await command("next")),/Unsaved, flame cloud/);
  assert.equal(armor(person),17);
});
