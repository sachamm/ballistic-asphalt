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
  assert.equal(footBurnDue({kind:FLAME_MIST,stamp:7},7),true,"it was not alight then");
  assert.equal(footBurnDue({kind:FLAME_CLOUD,stamp:7},7),false);
  assert.equal(footBurnDue({kind:FLAME_CLOUD,stamp:7},11),false);
  assert.equal(footBurnDue({kind:FLAME_CLOUD,stamp:7},12),true,"a turn later");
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
  assert.ok(drawing.getFlag(ID,"hazard").contacts[person.uuid]);
  await command("next");
  assert.equal(armor(person),18,"not twice in one turn");
  await command("movePedestrian",person,{dx:1,dy:0});
  assert.equal(drawing.getFlag(ID,"hazard").contacts[person.uuid],undefined,"left the cloud");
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
