// SPDX-License-Identifier: GPL-3.0-only
// Saved-workflow checks for the GM jump-landing command (Classic pp. 15-16).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {planJumpLanding} from "../module/services/jumping.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const corners=["front-left","front-right","rear-left","rear-right"];
async function car({speed=40,handling=3,tire="resistant"}={}) {
  const pilot=driver("Pilot"),vehicleRecord=vehicle("Jumper",pilot);
  vehicleRecord.system.design.tire=tire;
  vehicleRecord.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,vehicleRecord);token(vehicleRecord,0,400,0);canvas.scene=scene;await command("start");
  Object.assign(vehicleRecord.system,{speed,handling});
  return vehicleRecord;
}
// Supply a scripted die sequence; any formula other than the listed ones fails.
function scriptDice(values) {
  const formulas=[],queue=[...values];
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){if(!queue.length)throw Error(`Unscripted roll ${this.formula}`);const value=queue.shift();this.total=value;this.dice=[{results:[{result:value,active:true}]}];return this;}};
  return {formulas,remaining:()=>queue.length};
}

test("a 40 mph optimal-ramp landing checks every tire and applies the D2 hazard",async()=>{
  const vehicleRecord=await car({speed:40,handling:3});
  // Four tire dice, then a 1d6 control roll for D2 at 40 mph from handling 3.
  const dice=scriptDice([1,4,3,6,6]);
  const report=await command("jumpLanding",vehicleRecord,{angle:30,slope:"level"});
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,8,9]);
  assert.match(report,/30 ft \(2"\) of flight/);
  assert.match(report,/Tire 1 1d6 1, 1 damage, Tire 2 1d6 4, no damage, Tire 3 1d6 3, 1 damage, Tire 4 1d6 6, no damage/);
  assert.match(report,/landing hazard D2: handling 1/);
  assert.equal(vehicleRecord.system.handling,1);
  // It counts against shots fired later in the phase (Classic pp. 27-28).
  assert.deepEqual(JSON.parse(JSON.stringify(vehicleRecord.system.turnState.hazard)),{phase:phaseKey(saved),difficulty:2});
  assert.equal(dice.formulas.filter(formula=>formula==="1d6").length,dice.formulas.length);
});

test("solid tires roll no landing dice",async()=>{
  const vehicleRecord=await car({speed:30,handling:3,tire:"solid"});
  const dice=scriptDice([]);
  const report=await command("jumpLanding",vehicleRecord,{angle:20,slope:"level"});
  assert.equal(dice.formulas.length,0);
  assert.match(report,/Tire 1 exempt \(solid\)/);
  assert.match(report,/landing hazard D1: handling 2; no control roll required/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
});

for(const [front,rear,expected] of [
  ["standard","solid",[8,8,9,9]],
  ["plasticCore","standard",[9,9,8,8]]
])test("a landing checks only the eligible pair with "+front+" fronts and "+rear+" rears",async()=>{
  const a=await car({speed:30,tire:front});
  a.system.design.rearTires={tire:rear};
  const dice=scriptDice([1,1]);
  await command("jumpLanding",a,{angle:20,slope:"level"});
  assert.equal(dice.remaining(),0);
  assert.deepEqual(a.system.tires.map(tire=>tire.value),expected);
});

test("a single exempt replacement skips its own landing roll",async()=>{
  const a=await car({speed:30});
  a.system.design.wheelTires=[{index:1,tire:"solid"}];
  const dice=scriptDice([1,1,1]);
  await command("jumpLanding",a,{angle:20,slope:"level"});
  assert.equal(dice.remaining(),0);
  assert.deepEqual(a.system.tires.map(tire=>tire.value),[8,9,8,8]);
});

test("destroyed tires roll no landing dice",async()=>{
  const second=await car({speed:30,handling:3});
  second.system.tires[2]={...second.system.tires[2],value:0,missing:true};
  const rolls=scriptDice([4,4,4]);
  const secondReport=await command("jumpLanding",second,{angle:20});
  assert.equal(rolls.remaining(),0);
  assert.match(secondReport,/Tire 3 exempt \(destroyed\)/);
});

test("reduced-angle launches halve the flight and slopes adjust the hazard",async()=>{
  const vehicleRecord=await car({speed:60,handling:3});
  // 60 mph on a 42 degree ramp: 30 ft, D2 base; downward landing -> D1.
  scriptDice([5,5,5,5]);
  const report=await command("jumpLanding",vehicleRecord,{angle:42,slope:"downward"});
  assert.match(report,/30 ft \(2"\) of flight, downward landing/);
  assert.match(report,/landing hazard D1/);
  assert.equal(vehicleRecord.system.handling,2);
});

test("a tire destroyed on landing reports its loss consequence before the landing hazard",async()=>{
  const vehicleRecord=await car({speed:30,handling:3});
  vehicleRecord.system.tires[0].value=1;
  scriptDice([1,6,6,6,6,6,6,6]);
  const report=await command("jumpLanding",vehicleRecord,{angle:30});
  assert.equal(vehicleRecord.system.tires[0].value,0);
  assert.ok(report.indexOf("front-left")>=0&&report.indexOf("front-left")<report.indexOf("landing hazard"),report);
  // The lost tire's hazard (D6, the last at its corner) and the landing's own (D1) both count against the phase's shots.
  assert.equal(vehicleRecord.system.turnState.hazard.difficulty,7);
});

for(const [label,payload,pattern] of [
  ["a too-flat ramp",{angle:10},/cannot launch a jump/],
  ["a too-steep ramp",{angle:50},/cannot launch a jump/],
  ["an unknown slope",{angle:30,slope:"sideways"},/landing slope/],
  ["a missing angle",{},/Takeoff ramp angle/]
])test(`${label} rejects before any roll or record change`,async()=>{
  const vehicleRecord=await car({speed:40,handling:3});
  const dice=scriptDice([]),before=structuredClone(vehicleRecord.system.tires);
  await assert.rejects(command("jumpLanding",vehicleRecord,payload),pattern);
  assert.equal(dice.formulas.length,0);assert.deepEqual(vehicleRecord.system.tires,before);assert.equal(vehicleRecord.system.handling,3);
});

test("speeds of 20 mph or less do not launch",async()=>{
  const vehicleRecord=await car({speed:20,handling:3});scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,{angle:30}),/needs more than 20 mph/);
});

test("only the GM resolves jump landings, and only in the current phase",async()=>{
  const vehicleRecord=await car({speed:40,handling:3});scriptDice([]);
  vehicleRecord.testUserPermission=()=>true;
  await assert.rejects(execute({action:"jumpLanding",actorUuid:vehicleRecord.uuid,payload:{phase:phaseKey(saved),angle:30}},owner),/Only the GM/);
  await assert.rejects(command("jumpLanding",vehicleRecord,{phase:"stale",angle:30}),/earlier phase/);
});

test("reverse travel uses the speed magnitude as takeoff speed",()=>{
  const plan=planJumpLanding({system:{speed:-40,design:{tire:"standard"},tires:[]}},{angle:30});
  assert.equal(plan.speed,40);assert.equal(plan.launch.feet,30);
});
