// SPDX-License-Identifier: GPL-3.0-only
// The engine fault table in play (Compendium 1990 p. 53; issue #28, step 3).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene,saved} from "./support/gameplay-fixture.mjs";
import {addEngineFault,breakingDown,engineAccelerationRefusal,engineFaults,engineRuined,engineStalled,faultsSecond,motiveSupply,needsStopDie,transmissionTurns} from "../module/rules/gasoline.mjs";
import {faultedPerformance,gasEndTurn} from "../module/services/gasoline.mjs";
beforeEach(resetGameplay);

function dice(script) {
  const BaseRoll=Roll,queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));
  globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();const next=queues[this.formula]?.shift();if(next!==undefined){this.total=next;this.dice=[{results:[{result:next,active:true}]}];}return this;}};
  return queues;
}
const part=async(car,name,system)=>{await car.createEmbeddedDocuments("Item",[{name,type:"component",system:{quantity:1,...system}}]);return car.items.at(-1);};
async function gasCar({mods=[],faults=[]}={}) {
  const person=driver("Driver"),car=vehicle("Gas car",person);game.actors.push(person,car);
  person.system.onFoot=false;person.system.seatedVehicle=car.uuid;car.system.power={value:0,max:0};car.system.ignition={running:true,operation:{}};
  const engine=await part(car,"Engine",{kind:"plant",location:"frontPlant",durability:{value:14,max:14},gas:{engine:"gas250",mods,faults}});
  const fuelTank=await part(car,"Fuel tank",{kind:"fuelTank",location:"equipment",durability:{value:8,max:8},gas:{tank:"armored",gallons:10,fuel:10,breached:false}});
  token(car,400,400,0);canvas.scene=scene;
  return {person,car,engine,fuelTank};
}
// A scripted roller for calling the end-of-turn step directly.
const roller=script=>{const queues=Object.fromEntries(Object.entries(script).map(([formula,values])=>[formula,[...values]]));return async formula=>{const total=queues[formula]?.shift();if(total===undefined)throw new Error(`No ${formula} scripted`);return {total};};};
const endTurn=async(car,script={})=>{const update={},result=await gasEndTurn(car,{id:"duel",turn:1},{roll:roller(script),extinguisher:0,volatileWeapons:false,update});return {...result,update};};
const noDice={seize:()=>{throw new Error("no seize die due");},fire:()=>{throw new Error("no fire die due");}};

test("saved faults are read strictly",()=>{
  assert.deepEqual(engineFaults({system:{kind:"plant",gas:{engine:"gas250"}}}),[]);
  const read=faults=>engineFaults({system:{kind:"plant",gas:{engine:"gas250",faults}}});
  assert.deepEqual(read([{key:"cooling",ran:3,extra:1},{key:"transmission",turns:2},{key:"breakdown",last:null},{key:"oil",ran:0,slick:false},{key:"fuel",ran:1,stopsAfter:7}]),
    [{key:"cooling",ran:3},{key:"transmission",turns:2},{key:"breakdown",last:null},{key:"oil",ran:0,slick:false},{key:"fuel",ran:1,stopsAfter:7}]);
  for(const bad of ["x",[{key:"smoke"}],[{key:"cooling"}],[{key:"cooling",ran:-1}],[{key:"cooling",ran:1},{key:"cooling",ran:2}],[{key:"fuel",ran:0,stopsAfter:3}],[{key:"fuel",ran:0,stopsAfter:10}],[{key:"oil",ran:0}],[{key:"breakdown"}],[{key:"transmission",turns:1.5}]])
    assert.throws(()=>read(bad),/saved faults cannot be read/,JSON.stringify(bad));
});

test("a table result adds its fault once; smoke and grinding leave nothing behind",()=>{
  assert.deepEqual(addEngineFault([],"smoke"),{faults:[],added:false,smoke:true,fire:false});
  assert.deepEqual(addEngineFault([],"grinding"),{faults:[],added:false,smoke:false,fire:false});
  assert.deepEqual(addEngineFault([],"wearHalfMinute").faults,[{key:"wearHalfMinute",ran:0}]);
  assert.deepEqual(addEngineFault([],"transmission").faults,[{key:"transmission",turns:0}]);
  assert.deepEqual(addEngineFault([],"oil").faults,[{key:"oil",ran:0,slick:false}]);
  assert.deepEqual(addEngineFault([],"breakdown"),{faults:[{key:"breakdown",last:null}],added:true,smoke:false,fire:false});
  assert.deepEqual(addEngineFault([],"breakdownFire"),{faults:[{key:"breakdown",last:null}],added:true,smoke:false,fire:true});
  // A fuel fault stops the engine one die plus 3 seconds on.
  assert.equal(needsStopDie([],"fuel"),true);assert.equal(needsStopDie([{key:"fuel",ran:0,stopsAfter:5}],"fuel"),false);assert.equal(needsStopDie([],"oil"),false);
  assert.throws(()=>addEngineFault([],"fuel"),/stopping die/);
  assert.deepEqual(addEngineFault([],"fuel",{stopDie:1}).faults,[{key:"fuel",ran:0,stopsAfter:4}]);
  assert.deepEqual(addEngineFault([],"fuel",{stopDie:6}).faults,[{key:"fuel",ran:0,stopsAfter:9}]);
  // The same kind again changes nothing; a breakdown with fire still lights the fire.
  const running=[{key:"transmission",turns:3}];
  assert.deepEqual(addEngineFault(running,"transmission"),{faults:running,added:false,smoke:false,fire:false});
  assert.deepEqual(addEngineFault([{key:"breakdown",last:2}],"breakdownFire"),{faults:[{key:"breakdown",last:2}],added:false,smoke:false,fire:true});
  assert.throws(()=>addEngineFault([],"rust"),/engine fault/);
});

test("wear faults count running seconds and come due for a recheck at their own modifier",()=>{
  let state=faultsSecond([{key:"wearHalfMinute",ran:28}],{running:true,speed:0,dice:noDice});
  assert.deepEqual(state.faults,[{key:"wearHalfMinute",ran:29}]);assert.deepEqual(state.events.rechecks,[]);
  state=faultsSecond(state.faults,{running:true,speed:0,dice:noDice});
  assert.deepEqual(state.faults,[{key:"wearHalfMinute",ran:0}]);assert.deepEqual(state.events.rechecks,[{key:"wearHalfMinute",modifier:-2}]);
  // A stopped engine does not wear.
  assert.deepEqual(faultsSecond([{key:"wearTwoMinutes",ran:119}],{running:false,speed:0,dice:noDice}).faults,[{key:"wearTwoMinutes",ran:119}]);
  assert.deepEqual(faultsSecond([{key:"wearTwoMinutes",ran:119}],{running:true,speed:0,dice:noDice}).events.rechecks,[{key:"wearTwoMinutes",modifier:-1}]);
  assert.deepEqual(faultsSecond([{key:"wearTenMinutes",ran:599}],{running:true,speed:0,dice:noDice}).events.rechecks,[{key:"wearTenMinutes",modifier:-3}]);
  assert.deepEqual(faultsSecond([{key:"wearHour",ran:3599}],{running:true,speed:0,dice:noDice}).events.rechecks,[{key:"wearHour",modifier:-4}]);
});

test("a cooling fault can seize the engine from the eleventh second, an oil fault from the fourth",()=>{
  const six={...noDice,seize:()=>6};
  assert.equal(faultsSecond([{key:"cooling",ran:9}],{running:true,speed:0,dice:noDice}).events.seized,null);
  assert.equal(faultsSecond([{key:"cooling",ran:10}],{running:true,speed:0,dice:six}).events.seized,"cooling");
  assert.equal(faultsSecond([{key:"cooling",ran:10}],{running:true,speed:0,dice:{...noDice,seize:()=>5}}).events.seized,null);
  assert.equal(faultsSecond([{key:"oil",ran:2,slick:false}],{running:true,speed:0,dice:noDice}).events.seized,null);
  assert.equal(faultsSecond([{key:"oil",ran:3,slick:false}],{running:true,speed:0,dice:six}).events.seized,"oil");
  // A turbocharger makes the oil fault seize on a 5 as well, not the cooling fault.
  const five={...noDice,seize:()=>5};
  assert.equal(faultsSecond([{key:"oil",ran:3,slick:false}],{running:true,speed:0,dice:five}).events.seized,null);
  assert.equal(faultsSecond([{key:"oil",ran:3,slick:false}],{running:true,speed:0,turbo:true,dice:five}).events.seized,"oil");
  assert.equal(faultsSecond([{key:"cooling",ran:10}],{running:true,speed:0,turbo:true,dice:five}).events.seized,null);
  // The slick is dropped once: when the gauge drops at 5 seconds, or when the engine seizes before that.
  let state=faultsSecond([{key:"oil",ran:4,slick:false}],{running:true,speed:0,dice:{...noDice,seize:()=>1}});
  assert.equal(state.events.slick,true);assert.deepEqual(state.faults,[{key:"oil",ran:5,slick:true}]);
  assert.equal(faultsSecond(state.faults,{running:true,speed:0,dice:{...noDice,seize:()=>1}}).events.slick,false);
  state=faultsSecond([{key:"oil",ran:3,slick:false}],{running:true,speed:0,dice:six});
  assert.equal(state.events.slick,true);
  // Switched off, neither counts on.
  assert.deepEqual(faultsSecond([{key:"cooling",ran:20},{key:"oil",ran:20,slick:true}],{running:false,speed:0,dice:noDice}).faults,[{key:"cooling",ran:20},{key:"oil",ran:20,slick:true}]);
  // Once one fault seizes the engine, the rest stop with it.
  let asked=0;
  state=faultsSecond([{key:"cooling",ran:10},{key:"oil",ran:10,slick:true}],{running:true,speed:0,dice:{...noDice,seize:()=>{asked++;return 6;}}});
  assert.equal(asked,1);assert.deepEqual(state.faults[1],{key:"oil",ran:10,slick:true});
});

test("a fuel fault checks for fire each second and stops the engine at its time",()=>{
  let state=faultsSecond([{key:"fuel",ran:0,stopsAfter:4}],{running:true,speed:0,dice:{...noDice,fire:()=>3}});
  assert.deepEqual(state.events.fireCheck,{roll:3,chance:2});assert.equal(state.events.fire,false);assert.equal(state.events.stalled,false);
  state=faultsSecond([{key:"fuel",ran:0,stopsAfter:4}],{running:true,speed:0,dice:{...noDice,fire:()=>2}});
  assert.equal(state.events.fire,true);
  // Already burning: no die.
  state=faultsSecond([{key:"fuel",ran:2,stopsAfter:4}],{running:true,speed:0,burning:true,dice:noDice});
  assert.equal(state.events.fireCheck,null);assert.equal(state.events.stalled,false);
  state=faultsSecond(state.faults,{running:true,speed:0,burning:true,dice:noDice});
  assert.equal(state.events.stalled,true);
});

test("a transmission fault counts every turn; a breakdown slows to 20 mph, holds 5 seconds and kills the engine",()=>{
  assert.deepEqual(faultsSecond([{key:"transmission",turns:0}],{running:false,speed:0,dice:noDice}).faults,[{key:"transmission",turns:1}]);
  assert.equal(transmissionTurns([{key:"transmission",turns:4}]),4);assert.equal(transmissionTurns([]),0);
  let faults=[{key:"breakdown",last:null}];
  assert.equal(breakingDown(faults),true);assert.equal(breakingDown([]),false);
  const speeds=[];let speed=60,dead=false;
  for(let turn=0;turn<12&&!dead;turn++){const state=faultsSecond(faults,{running:true,speed,dice:noDice});faults=state.faults;speed=state.events.breakdownSpeed;speeds.push(speed);dead=state.events.engineDead;}
  // 60 -> 45 -> 30 -> 20, then five more seconds at 20.
  assert.deepEqual(speeds,[45,30,20,20,20,20,20,20]);
  assert.equal(dead,true);
  // The finished breakdown leaves no record behind, so nothing can count on.
  assert.deepEqual(faults,[]);
  assert.deepEqual(faultsSecond([{key:"breakdown",last:0}],{running:false,speed:0,dice:noDice}).faults,[]);
  // Already slower than 20 mph: it keeps its speed for the 5 seconds. Switching off does not help.
  const slow=faultsSecond([{key:"breakdown",last:null}],{running:false,speed:10,dice:noDice});
  assert.equal(slow.events.breakdownSpeed,10);assert.deepEqual(slow.faults,[{key:"breakdown",last:4}]);
  // Met at or below 20 mph, the turn it is met is the first of the five: the engine dies on the fifth turn.
  let low=[{key:"breakdown",last:null}],turns=0,over=false;
  while(!over&&turns<12){const state=faultsSecond(low,{running:true,speed:20,dice:noDice});low=state.faults;over=state.events.engineDead;turns++;}
  assert.equal(turns,5);
  // In flight nothing can slow the vehicle, so a breakdown that is still slowing waits; a countdown runs on.
  const flying=faultsSecond([{key:"breakdown",last:null}],{running:true,speed:60,airborne:true,dice:noDice});
  assert.equal(flying.events.breakdownSpeed,null);assert.deepEqual(flying.faults,[{key:"breakdown",last:null}]);
  assert.deepEqual(faultsSecond([{key:"breakdown",last:3}],{running:true,speed:20,airborne:true,dice:noDice}).faults,[{key:"breakdown",last:2}]);
});

test("one turn never ends the engine twice: a breakdown that kills it stops the engine's other faults, in any order",()=>{
  for(const faults of [[{key:"cooling",ran:9},{key:"breakdown",last:1},{key:"transmission",turns:2}],[{key:"breakdown",last:1},{key:"cooling",ran:9},{key:"transmission",turns:2}]]) {
    const state=faultsSecond(faults,{running:true,speed:20,dice:{seize:()=>{throw new Error("no seize die for a dead engine");},fire:()=>6}});
    assert.equal(state.events.engineDead,true);assert.equal(state.events.seized,null);
    // The gearbox is not the engine: its fault counts the turn all the same.
    assert.deepEqual(state.faults,[{key:"cooling",ran:9},{key:"transmission",turns:3}]);
  }
});

test("each engine hit rolls on the fault table at the phase end, with +1 for each full 5 points",async()=>{
  const {car,engine}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:5});
  await command("damage",car,{side:"front",amount:2});
  // First hit: 8 + 1 = 9, cooling. Second: 10, oil.
  dice({"2d6":[8,10]});
  const report=await command("next");
  assert.match(report,/Engine took 5 damage: fault table 2d6 8 \+ 1 = 9: cooling failure/);
  assert.match(report,/Engine took 2 damage: fault table 2d6 10: oil system failure/);
  assert.deepEqual(engineFaults(engine),[{key:"cooling",ran:0},{key:"oil",ran:0,slick:false}]);
  // Settled once.
  dice({"2d6":[12]});
  await command("next");
  assert.equal(engineFaults(engine).length,2);
});

test("a grinding result rolls again; a fuel fault rolls its stopping time; a breakdown with fire burns at once",async()=>{
  const {car,engine}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:1});
  dice({"2d6":[7,11],"1d6":[4]});
  assert.match(await command("next"),/fault table 2d6 7, grinding; second roll 2d6 11: fuel system failure.*; it stops in 7 seconds/);
  assert.deepEqual(engineFaults(engine),[{key:"fuel",ran:0,stopsAfter:7}]);
  await command("damage",car,{side:"front",amount:1});
  dice({"2d6":[7,6]});
  assert.match(await command("next"),/fault table 2d6 7, grinding; second roll 2d6 6: grinding, nothing worse/);
  assert.equal(engineFaults(engine).length,1);
  await command("damage",car,{side:"front",amount:5});
  dice({"2d6":[12]});
  assert.match(await command("next"),/fault table 2d6 12 \+ 1 = 13: breakdown and fire/);
  assert.equal(car.system.burning,true);
  assert.equal(breakingDown(engineFaults(engine)),true);
});

test("a hit that destroys the engine rolls no fault, and a ruined engine rolls none",async()=>{
  const {car,engine}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:14});
  assert.equal(engine.system.durability.value,0);
  assert.doesNotMatch(await command("next"),/fault table/);
  assert.deepEqual(engineFaults(engine),[]);
});

test("a fuel fault checks for fire each turn, then stops the engine until it is repaired",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"fuel",ran:2,stopsAfter:4}]});
  let turn=await endTurn(car,{"1d6":[3]});
  assert.match(turn.reports.join("\n"),/fuel system fault; fire check 1d6 3 against 2: no fire/);
  assert.equal(turn.ignited,false);
  assert.deepEqual(turn.items,[{_id:engine.id,system:{gas:{faults:[{key:"fuel",ran:3,stopsAfter:4}]}}}]);
  engine.system.gas.faults=[{key:"fuel",ran:3,stopsAfter:4}];
  turn=await endTurn(car,{"1d6":[2]});
  assert.equal(turn.ignited,true);
  assert.match(turn.reports.join("\n"),/fire; it leaves a 1\/2 by 1 inch patch of burning fuel behind it/);
  assert.deepEqual(turn.spills,["burningOil"]);
  assert.match(turn.reports.join("\n"),/stops Engine; it will not restart until repaired/);
  assert.equal(turn.items[0].system.gas.stalled,true);
  assert.equal(turn.update["system.ignition.running"],false);
  // Stalled: no supply, so no acceleration and no start.
  engine.system.gas.stalled=true;
  assert.equal(engineStalled(engine),true);
  assert.equal(motiveSupply(car.system,car.items.contents),0);
  // A stalled engine's faults no longer run.
  car.system.ignition.running=false;
  turn=await endTurn(car);
  assert.deepEqual(turn.items[0].system.gas.faults,[{key:"fuel",ran:3,stopsAfter:4}]);
});

test("a seized engine is ruined and switched off, in the end-of-turn update",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"cooling",ran:10}]});
  await command("start");
  await phases(4);
  // End of turn: the seize die (6), then ignition 12, suppressant and explosion dice.
  dice({"1d6":[6,6,6],"2d6":[12]});
  const report=await command("next");
  assert.match(report,/cooling fault; seize check 1d6 6: the engine seizes and is ruined/);
  assert.equal(engine.system.durability.value,0);
  assert.equal(engineRuined(engine),true);
  assert.equal(car.system.ignition.running,false);
  assert.equal(motiveSupply(car.system,car.items.contents),0);
  assert.deepEqual(engineFaults(engine),[{key:"cooling",ran:11}]);
});

test("an oil fault reports its slick once, and a turbocharged engine seizes on a 5",async()=>{
  const {car,engine}=await gasCar({mods:["turbo"],faults:[{key:"oil",ran:4,slick:false}]});
  let turn=await endTurn(car,{"1d6":[4]});
  assert.match(turn.reports.join("\n"),/oil system fault; seize check 1d6 4: it keeps running/);
  assert.match(turn.reports.join("\n"),/it leaves an oil slick behind it/);
  assert.deepEqual(turn.spills,["oil"]);
  engine.system.gas.faults=turn.items[0].system.gas.faults;
  turn=await endTurn(car,{"1d6":[5]});
  assert.doesNotMatch(turn.reports.join("\n"),/oil slick/);assert.deepEqual(turn.spills,[]);
  assert.match(turn.reports.join("\n"),/the engine seizes and is ruined/);
  assert.deepEqual(turn.items[0].system.durability,{value:0});
  assert.equal(turn.items[0].system.gas.ruined,true);
});

test("a transmission fault takes 5 mph of acceleration and 10 mph of top speed each turn and caps the speed",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"transmission",turns:0}]});
  Object.assign(car.system,{acceleration:10,topSpeed:100,speed:100});
  const turn=await endTurn(car);
  assert.deepEqual([turn.update["system.acceleration"],turn.update["system.topSpeed"]],[5,90]);
  assert.equal(turn.speed(100),90);assert.equal(turn.speed(-100),-90);assert.equal(turn.speed(60),60);
  assert.match(turn.reports.join("\n"),/transmission fault; acceleration 5 mph, top speed 90 mph/);
  // A later recalculation keeps the loss.
  engine.system.gas.faults=[{key:"transmission",turns:3}];
  assert.deepEqual(faultedPerformance(car,{acceleration:10,topSpeed:100}),{acceleration:0,topSpeed:70});
  engine.system.gas.faults=[];
  assert.deepEqual(faultedPerformance(car,{acceleration:10,topSpeed:100}),{acceleration:10,topSpeed:100});
});

test("a breakdown slows the car in the end-of-turn update, refuses acceleration and ends with a dead engine",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"breakdown",last:null}]});
  await command("start");
  assert.equal(engineAccelerationRefusal(car.items.contents),"The engine is breaking down and can no longer accelerate.");
  await assert.rejects(command("speed",car,{speed:5}),/breaking down and can no longer accelerate/);
  car.system.speed=50;
  let turn=await endTurn(car);
  assert.equal(turn.speed(50),35);assert.equal(turn.speed(30),30);
  assert.match(turn.reports.join("\n"),/Engine is breaking down; slowed to 35 mph/);
  // Stopped: the five seconds run out and the engine dies in the end-of-turn update.
  car.system.speed=0;engine.system.gas.faults=[{key:"breakdown",last:1}];
  await phases(4);
  dice({"2d6":[12],"1d6":[6,6]});
  assert.match(await command("next"),/Engine dies for good; it must be replaced/);
  assert.equal(engine.system.durability.value,0);assert.equal(engineRuined(engine),true);assert.equal(car.system.ignition.running,false);
});

test("the end-of-turn update carries a fault's forced speed",async()=>{
  const {car}=await gasCar({faults:[{key:"breakdown",last:null}]});
  await command("start");
  for(let phase=1;phase<5;phase++)await command("next");
  // Set at the end of the turn, so no movement is owed for it.
  car.system.speed=50;
  await command("skipMovement",car);
  dice({"2d6":[12],"1d6":[6,6]});
  await command("next");
  assert.equal(car.system.speed,35);
  assert.equal(saved.turn,2);
});

test("a wear fault comes due while the engine runs and rolls on the table at its modifier",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"wearHalfMinute",ran:29}]});
  // 12 - 2 = 10: oil system.
  const turn=await endTurn(car,{"2d6":[12]});
  assert.match(turn.reports.join("\n"),/Engine fault recheck: fault table 2d6 12 - 2 = 10: oil system failure/);
  assert.deepEqual(turn.items[0].system.gas.faults,[{key:"wearHalfMinute",ran:0},{key:"oil",ran:0,slick:false}]);
  // Out of fuel, the engine does not run and nothing comes due.
  car.items.find(item=>item.system.kind==="fuelTank").system.gas.fuel=0;
  engine.system.gas.faults=[{key:"wearHalfMinute",ran:29}];
  assert.deepEqual((await endTurn(car)).items[0].system.gas.faults,[{key:"wearHalfMinute",ran:29}]);
});

test("unreadable saved faults stop the settlement before any die is rolled",async()=>{
  const {car,engine}=await gasCar();
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:1});
  engine.system.gas.faults=[{key:"cooling"}];
  let rolled=0;const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled++;return super.evaluate();}};
  await assert.rejects(command("next"),/saved faults cannot be read/);
  assert.equal(rolled,0);
});

test("a dead engine's faults stop: turns after a breakdown, a seizure or a destroying hit change nothing",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"breakdown",last:1},{key:"transmission",turns:1}]});
  Object.assign(car.system,{acceleration:5,topSpeed:90});
  await command("start");
  await phases(4);
  dice({"2d6":[12],"1d6":[6,6]});
  assert.match(await command("next"),/Engine dies for good/);
  assert.deepEqual(engineFaults(engine),[{key:"transmission",turns:2}]);
  assert.equal(engineRuined(engine),true);
  // Two more full turns: no second death, no further loss, and the record stays readable.
  for(let turn=0;turn<2;turn++) {
    dice({"2d6":[12,12,12,12,12],"1d6":[6,6]});
    assert.doesNotMatch(await phases(5),/dies for good|transmission fault/);
  }
  assert.deepEqual(engineFaults(engine),[{key:"transmission",turns:2}]);
  assert.deepEqual([car.system.acceleration,car.system.topSpeed],[0,80]);
  // An engine destroyed by a hit with a breakdown still running: the same.
  engine.system.gas={engine:"gas250",faults:[{key:"breakdown",last:3}]};engine.system.durability.value=0;
  const turn=await endTurn(car);
  assert.deepEqual(turn.items,[]);assert.equal(turn.speed,null);assert.deepEqual(turn.reports,[]);
});

test("a fire another check starts this turn spares the fuel fault its own die",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"fuel",ran:0,stopsAfter:9}]});
  car.system.turnState={gasFire:{encounter:"duel",turn:1,engine:{damage:0,hot:false},chances:[{chance:3,cause:"Fuel tank breached"}]}};
  // Only the tank's check is scripted: a second 1d6 would fail the roller.
  const turn=await endTurn(car,{"1d6":[2]});
  assert.equal(turn.ignited,true);
  assert.deepEqual(turn.reports,["Gas car: Fuel tank breached; fire check 1d6 2 against 3: fire"]);
  assert.deepEqual(turn.items,[{_id:engine.id,system:{gas:{faults:[{key:"fuel",ran:1,stopsAfter:9}]}}}]);
});

test("a second breakdown with fire says the fire is new",async()=>{
  const {car}=await gasCar({faults:[{key:"breakdown",last:null}]});
  await command("start");car.system.armor.front.value=0;
  await command("damage",car,{side:"front",amount:5});
  dice({"2d6":[12]});
  assert.match(await command("next"),/breakdown and fire.*\(the breakdown was already running; the fire is new\)/);
  assert.equal(car.system.burning,true);
});

test("an engine that seizes while breaking down reports the seizure alone and forces no speed",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"breakdown",last:3},{key:"cooling",ran:10}]});
  await command("start");
  car.system.speed=20;
  const turn=await endTurn(car,{"1d6":[6]});
  const text=turn.reports.join("\n");
  assert.match(text,/seize check 1d6 6: the engine seizes/);assert.doesNotMatch(text,/breaking down|dies for good/);
  assert.equal(turn.speed,null);
  assert.equal(turn.items[0]._id,engine.id);assert.equal(turn.items[0].system.gas.ruined,true);
});

test("a breakdown cannot slow a vehicle in flight: nothing is counted or reported until it lands",async()=>{
  const {car}=await gasCar({faults:[{key:"breakdown",last:null}]});
  await command("start");
  car.system.speed=50;
  const update={},turn=await gasEndTurn(car,{id:"duel",turn:1},{roll:roller({}),extinguisher:0,volatileWeapons:false,update,airborne:true});
  assert.equal(turn.speed,null);assert.doesNotMatch(turn.reports.join("\n"),/breaking down/);
  assert.deepEqual(turn.items[0].system.gas.faults,[{key:"breakdown",last:null}]);
});

test("a seizure in the second a fuel fault would stop the engine reports the seizure alone",async()=>{
  const {car}=await gasCar({faults:[{key:"fuel",ran:6,stopsAfter:7},{key:"cooling",ran:10}]});
  await command("start");
  const turn=await endTurn(car,{"1d6":[6,6]});
  const text=turn.reports.join("\n");
  assert.match(text,/the engine seizes/);assert.doesNotMatch(text,/stops Engine/);
  assert.equal(turn.items[0].system.gas.ruined,true);assert.equal(turn.items[0].system.gas.stalled,undefined);
});

test("the turn a breakdown slows the vehicle to 20 mph says so with the seconds left",async()=>{
  const {car}=await gasCar({faults:[{key:"breakdown",last:null}]});
  await command("start");
  car.system.speed=30;
  assert.match((await endTurn(car)).reports.join("\n"),/breaking down; slowed to 20 mph; 5 seconds left/);
});

test("a vehicle another check has just set alight rolls no engine or fuel fault fire die",async()=>{
  const {car}=await gasCar({faults:[{key:"fuel",ran:0,stopsAfter:7}]});
  await command("start");
  const update={},turn=await gasEndTurn(car,{id:"duel",turn:1},{roll:roller({}),extinguisher:0,volatileWeapons:false,update,alight:true});
  assert.equal(turn.ignited,true);assert.doesNotMatch(turn.reports.join("\n"),/fire check/);
});

test("the oil slick is laid on the scene behind the car, once",async()=>{
  const {car,engine}=await gasCar({faults:[{key:"oil",ran:4,slick:false}]});
  await command("start");
  await phases(4);
  // End of turn: the seize die (4: it keeps running), then ignition 12, suppressant and explosion dice.
  dice({"1d6":[4,6,6],"2d6":[12]});
  const report=await command("next");
  assert.match(report,/oil pressure is gone; it leaves an oil slick behind it/);
  assert.match(report,/Gas car: oil field placed behind it/);
  assert.equal(scene.drawings.length,1);
  const slick=scene.drawings[0],hazard=slick.flags["ballistic-asphalt"].hazard;
  assert.equal(hazard.kind,"oil");
  // The counter is 1 inch long at (400, 400) facing 0 degrees on a 100-pixel grid; the 1 by 1/2 inch field lies
  // wholly behind it, its near edge on the counter's rear edge.
  assert.deepEqual([slick.x,slick.y,slick.shape.width,slick.shape.height],[400,500,50,100]);
  assert.equal(engineFaults(engine)[0].slick,true);
  await phases(4);
  dice({"1d6":[4,6,6],"2d6":[12]});
  assert.doesNotMatch(await command("next"),/oil field placed/);
  assert.equal(scene.drawings.length,1);
});

test("a fuel fault's fire leaves a patch of burning fuel that burns like burning oil",async()=>{
  const {car}=await gasCar({faults:[{key:"fuel",ran:0,stopsAfter:9}]});
  await command("start");
  await phases(4);
  // The fuel fault's fire die (2 against 2: fire), then ignition, suppressant and explosion dice.
  dice({"1d6":[2,6,6],"2d6":[12]});
  const report=await command("next");
  assert.match(report,/fire; it leaves a 1\/2 by 1 inch patch of burning fuel behind it/);
  assert.match(report,/Gas car: burning oil field placed behind it/);
  const hazard=scene.drawings[0].flags["ballistic-asphalt"].hazard;
  assert.equal(hazard.kind,"burningOil");
  assert.equal(hazard.burnsOut-hazard.ignites,25);
});

test("with no counter on the scene the GM is told to place the slick by hand",async()=>{
  const {car}=await gasCar({faults:[{key:"oil",ran:4,slick:false}]});
  await command("start");
  await phases(4);
  for(let i=scene.tokens.length-1;i>=0;i--)scene.tokens.splice(i,1);
  dice({"1d6":[4,6,6],"2d6":[12]});
  assert.match(await command("next"),/its oil could not be placed \(it has no single counter on a scene\); the GM places a 1 by 1\/2 inch oil field behind it by hand/);
  assert.equal(scene.drawings.length,0);
});

test("a reversing car leaves its slick beyond its front",async()=>{
  const {car}=await gasCar({faults:[{key:"oil",ran:4,slick:false}]});
  await command("start");
  await phases(4);
  car.system.speed=-10;
  dice({"1d6":[4,6,6],"2d6":[12]});
  assert.match(await command("next"),/oil field placed behind it/);
  // The mirror of the forward case: the field lies on the other side of the counter.
  assert.deepEqual([scene.drawings[0].x,scene.drawings[0].y],[400,300]);
});
