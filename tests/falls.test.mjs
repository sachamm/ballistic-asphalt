// SPDX-License-Identifier: GPL-3.0-only
// Wheels-down falls (Classic 2014 pp. 15-16; Sacha's decisions of 2026-12-23, issue #209).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {fallRemainderCount,fallRow,fallStartRecord,fallTireSplit,readFalling} from "../module/rules/falls.mjs";
import {fallPlan} from "../module/rules/jumping.mjs";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,setSaved,gmNotices} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const tire=(value,extra={})=>({value,max:9,missing:false,wheelLost:false,...extra});

test("fall damage divides equally among the tires still on the vehicle",()=>{
  assert.deepEqual(fallTireSplit({total:8,tires:[tire(9),tire(9),tire(9),tire(9)]}),{exempt:false,underbody:0,tires:[0,1,2,3].map(index=>({index,share:2,damage:2,excess:0}))});
  // Destroyed and missing tires take no share.
  const split=fallTireSplit({total:6,tires:[tire(9),tire(0),tire(9,{missing:true}),tire(9,{wheelLost:true}),tire(9)]});
  assert.deepEqual(split.tires.map(entry=>[entry.index,entry.share]),[[0,3],[4,3]]);
});

test("remainder points go one each to the tires picked at random",()=>{
  const tires=[tire(9),tire(9),tire(9),tire(9)];
  assert.equal(fallRemainderCount({total:7,tires}),3);
  assert.deepEqual(fallTireSplit({total:7,tires,picks:[3,0,2]}).tires.map(entry=>entry.share),[2,1,2,2]);
  assert.throws(()=>fallTireSplit({total:7,tires,picks:[0,0,1]}),/3 distinct tire picks/);
  assert.throws(()=>fallTireSplit({total:7,tires,picks:[0]}),/3 distinct tire picks/);
});

test("points beyond a tire's DP go on to the underbody, and with no tires all of it does",()=>{
  const split=fallTireSplit({total:6,tires:[tire(1),tire(9)]});
  assert.deepEqual(split.tires,[{index:0,share:3,damage:1,excess:2},{index:1,share:3,damage:3,excess:0}]);
  assert.equal(split.underbody,2);
  assert.deepEqual(fallTireSplit({total:5,tires:[tire(0),tire(9,{missing:true})]}),{exempt:false,tires:[],underbody:5});
  assert.equal(fallRemainderCount({total:5,tires:[]}),0);
});

test("a vehicle on solid tires takes no damage from a wheels-down fall",()=>{
  assert.deepEqual(fallTireSplit({total:12,tires:[tire(9),tire(9)],solid:true}),{exempt:true,tires:[],underbody:0});
  assert.equal(fallRemainderCount({total:7,tires:[tire(9),tire(9)],solid:true}),0);
});

test("fall heights above 0 and up to 100 inches are accepted",()=>{
  assert.equal(fallRow(0.25).damage,"1d6-2");assert.equal(fallRow(4).damage,"3d6");
  assert.equal(fallRow(0.3).damage,"1d6-1");assert.equal(fallRow(5).damage,"4d6");
  for(const height of [0,-0.25,100.25,Number.NaN])assert.throws(()=>fallRow(height),/more than 0 and at most 100 inches/);
});

test("a saved fall record is checked against its own timing",()=>{
  const record=fallStartRecord({heightInches:1,speed:40,at:{turn:1,phase:1},id:"f1"});
  assert.deepEqual(readFalling(structuredClone(record)),record);
  assert.equal(readFalling(null),null);
  assert.throws(()=>readFalling({...record,impactAt:{turn:1,phase:2}}),/fall record is unsupported/);
  assert.throws(()=>readFalling({...record,heightInches:5}),/fall record is unsupported/,"5 inches has its own timing and damage");
  const scaled=fallStartRecord({heightInches:5.1,speed:40,at:{turn:1,phase:1},id:"f2"});
  assert.equal(scaled.heightInches,5.1,"the entered height is kept");assert.equal(scaled.damage,"5d6");
  assert.deepEqual(readFalling(structuredClone(scaled)),scaled);
});

// Command path. A stationary car with four 9 DP tires; a quarter-inch fall lands two phases on.
const corners=["front-left","front-right","rear-left","rear-right"];
async function faller({tires=corners.map(()=>9),solid=false}={}) {
  const pilot=driver("Pilot"),car=vehicle("Faller",pilot);
  car.system.tires=tires.map((value,index)=>({label:`Tire ${index+1}`,corner:corners[index],value,max:9,missing:false,wheelLost:false}));
  if(solid)car.system.design.tire="solid";
  game.actors.push(pilot,car);token(car,0,400,0);canvas.scene=scene;await command("start");
  return {car};
}
// Scripted totals by formula; 1dN picks default to N (the last tire left).
function dice(totals={}) {
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const sides=Number(/^\d+d(\d+)/.exec(this.formula)?.[1]??6);this.total=totals[this.formula]??(/^1d\d+$/.test(this.formula)&&this.formula!=="1d6"?sides:3);this.dice=[{results:[{result:Math.max(1,Math.min(sides,this.total)),active:true}]}];return this;}};
}

test("a recorded fall waits for its impact phase, then queues the tire split for phase end",async()=>{
  const {car}=await faller();
  const start=await command("fallStart",car,{height:0.25});
  assert.match(start,/falls 0.25" \(1d6-2 on impact\), landing in turn 1, phase 3/);
  assert.equal(car.system.turnState.falling.heightInches,0.25);
  await assert.rejects(command("fallImpact",car),/still falling: it lands in turn 1, phase 3/);
  await command("next");await command("next");
  // 1d6-2 = 6: 1 point to each tire, then 2 remainder points to random tires.
  dice({"1d6-2":6,"1d4":1,"1d3":3});
  const report=await command("fallImpact",car,{fall:car.system.turnState.falling.id});
  assert.match(report,/0.25" fall impact, 1d6-2 \[6\] = 6/);assert.match(report,/remainder tires picked \(1dN among those left\) 1, 3/);assert.match(report,/queued for phase end/);
  assert.equal(car.system.turnState.falling,null);
  assert.deepEqual(saved.pending.map(hit=>[hit.tire,hit.amount,hit.cause]),[[0,2,"fall"],[1,1,"fall"],[2,1,"fall"],[3,2,"fall"]]);
  await command("next");
  // No collision damage modifier: the table's points are applied as rolled.
  assert.deepEqual(car.system.tires.map(entry=>entry.value),[7,8,8,7]);
  assert.equal(car.system.armor.underbody.value,20);
});

test("excess beyond a tire's DP, and a tireless vehicle's fall, go to the underbody",async()=>{
  const {car}=await faller({tires:[1,9,0,0]});
  await command("fallStart",car,{height:0.25});await command("next");await command("next");
  dice({"1d6-2":6});
  const report=await command("fallImpact",car);
  assert.match(report,/Tire 1: 3 \(1 to the tire, 2 on to the underbody\)/);assert.match(report,/underbody 2/);
  await command("next");
  assert.deepEqual(car.system.tires.map(entry=>entry.value),[0,6,0,0]);assert.equal(car.system.armor.underbody.value,18);

  resetGameplay();
  const bare=(await faller({tires:[0,0,0,0]})).car;
  await command("fallStart",bare,{height:0.25});await command("next");await command("next");
  dice({"1d6-2":4});
  assert.match(await command("fallImpact",bare),/no tires left: all to the underbody; underbody 4/);
  await command("next");assert.equal(bare.system.armor.underbody.value,16);
});

test("a vehicle on solid tires takes nothing from a wheels-down fall",async()=>{
  const {car}=await faller({solid:true});
  await command("fallStart",car,{height:0.25});await command("next");await command("next");
  dice({"1d6-2":6});
  const report=await command("fallImpact",car);
  assert.match(report,/solid tires: no damage from a wheels-down fall; nothing to apply/);
  assert.equal(saved.pending.length,0);assert.equal(car.system.turnState.falling,null);
});

test("fall heights of 0 or over 100 inches, a second fall, a takeoff while falling and non-GM requests are refused without writes",async()=>{
  const {car}=await faller();
  for(const height of [0,-1,101])await assert.rejects(command("fallStart",car,{height}),/more than 0 and at most 100 inches|Fall height must be/);
  assert.equal(car.system.turnState.falling,undefined);
  car.testUserPermission=()=>true;
  await assert.rejects(execute({action:"fallStart",actorUuid:car.uuid,payload:{phase:phaseKey(saved),height:1}},owner),/Only the GM/);
  await command("fallStart",car,{height:1});
  await assert.rejects(command("fallStart",car,{height:1}),/already recorded/);
  await assert.rejects(command("jumpTakeoff",car,{angle:30}),/falling; resolve the fall impact/);
  assert.equal(car.system.turnState.airborne,undefined);
});

test("an impact whose queue save fails keeps the fall recorded, and a repeat after the record could not be cleared never queues twice",async()=>{
  const {car}=await faller();
  await command("fallStart",car,{height:0.25});await command("next");await command("next");
  const set=game.settings.set,gm=gmNotices(),warn=console.warn;console.warn=()=>{};
  game.settings.set=async(scope,key,value)=>{if(value?.falls?.length)throw new Error("save lost");return set(scope,key,value);};
  try{await assert.rejects(command("fallImpact",car),/not queued \(the GM has the reason\); nothing was applied and the fall stays recorded/);}finally{game.settings.set=set;}
  assert.ok(gm.some(text=>text.includes("save lost")));
  assert.equal(saved.pending.length,0);assert.notEqual(car.system.turnState.falling,null);

  // Now the queue saves but the record's removal is lost.
  const update=car.update.bind(car);
  car.update=async data=>"system.turnState.falling" in data?car:update(data);
  await assert.rejects(command("fallImpact",car),/record could not be removed; resolve the impact again/);
  const queued=saved.pending.length;assert.ok(queued>0);
  car.update=update;
  assert.match(await command("fallImpact",car),/already queued; only its record remains to be cleared/);
  assert.equal(saved.pending.length,queued);assert.equal(car.system.turnState.falling,null);
  // With the record gone, a repeated request is refused.
  await assert.rejects(command("fallImpact",car),/No fall is recorded/);
});

// Sacha, 2026-12-24: in-between heights use the next row up; falls over 4 inches continue the table.
test("the GM records in-between and taller falls with the entered height",async()=>{
  let {car}=await faller();
  assert.match(await command("fallStart",car,{height:0.3}),/falls 0.3" \(1d6-1 on impact\), landing in turn 1, phase 4/);
  resetGameplay();({car}=await faller());
  assert.match(await command("fallStart",car,{height:5}),/falls 5" \(4d6 on impact\), landing in turn 3, phase 2/);
  assert.equal(car.system.turnState.falling.heightInches,5);
});

// #282 review follow-ups.
test("a fall record saved before in-between and taller heights still loads",()=>{
  // The record never held the profile's tableHeightInches or scaled, so an older one is unchanged.
  const old={kind:"fall",id:"old",heightInches:1.5,speed:40,damage:"1d6",departure:{turn:1,phase:1},landing:{turn:2,phase:2},impactAt:{turn:2,phase:2}};
  assert.deepEqual(readFalling(structuredClone(old)),old);
  assert.deepEqual(fallStartRecord({heightInches:1.5,speed:40,at:{turn:1,phase:1},id:"old"}),old);
});

test("a 100-inch fall goes through the plan and the GM's command; 100.25 is refused",async()=>{
  const plan=fallPlan({heightInches:100,speed:300,departure:{turn:1,phase:1}});
  assert.deepEqual(plan.landing,{turn:10,phase:4});
  const {car}=await faller();
  assert.match(await command("fallStart",car,{height:100}),/falls 100" \(39d6 on impact\), landing in turn 10, phase 4/);
  assert.deepEqual(readFalling(structuredClone(car.system.turnState.falling)),car.system.turnState.falling);
  resetGameplay();const again=await faller();
  await assert.rejects(command("fallStart",again.car,{height:100.25}),/more than 0 and at most 100 inches/);
});
