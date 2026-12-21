// SPDX-License-Identifier: GPL-3.0-only
// Saved-workflow checks for a recorded jump flight (Classic pp. 15-16).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,owner,gun,RegionDocument} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const corners=["front-left","front-right","rear-left","rear-right"];
async function car({speed=40,handling=3}={}) {
  const pilot=driver("Pilot"),vehicleRecord=vehicle("Jumper",pilot);
  vehicleRecord.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,vehicleRecord);const counter=token(vehicleRecord,0,800,0);canvas.scene=scene;await command("start");
  Object.assign(vehicleRecord.system,{speed,handling});
  return {vehicleRecord,pilot,counter};
}
function scriptDice(values) {
  const formulas=[],queue=[...values];
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){if(!queue.length)throw Error(`Unscripted roll ${this.formula}`);const value=queue.shift();this.total=value;this.dice=[{results:[{result:value,active:true}]}];return this;}};
  return {formulas,remaining:()=>queue.length};
}
const straight=(counter,distance=1)=>({tokenUuid:counter.uuid,kind:"straight",distance});

test("a recorded 40 mph jump flies two phases, blocks in-flight actions and lands with the recorded ramp",async()=>{
  const {vehicleRecord,counter}=await car();
  const report=await command("jumpTakeoff",vehicleRecord,{angle:30});
  assert.match(report,/30 ft \(2"\) of flight, ending in turn 1, phase 2/);
  assert.deepEqual(vehicleRecord.system.turnState.airborne,{kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:0,takeoff:{turn:1,phase:1},expectedLanding:{turn:1,phase:2},id:"duel"});

  await assert.rejects(command("speed",vehicleRecord,{speed:30}),/cannot accelerate or decelerate/);
  await assert.rejects(command("move",vehicleRecord,{tokenUuid:counter.uuid,kind:"bend",distance:1,angle:15}),/cannot maneuver/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/already in flight/);
  await assert.rejects(command("jumpLanding",vehicleRecord,{slope:"level"}),/still in flight: 2" of its 2" jump remain/);
  assert.equal(vehicleRecord.system.speed,40);

  assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 1\/2 inches flown/);
  await command("next");assert.equal(saved.phase,2);
  // The record survives the phase change.
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1);
  assert.match(await command("move",vehicleRecord,straight(counter)),/jump distance complete/);

  // Four tire dice; D2 from handling 3 needs no control roll. The landing ignores a
  // different angle on the sheet and uses the recorded 30 degree ramp.
  const dice=scriptDice([1,4,4,4]);
  const landing=await command("jumpLanding",vehicleRecord,{angle:42,slope:"level"});
  assert.match(landing,/from a 30 degree ramp at 40 mph, 30 ft \(2"\) of flight/);
  assert.match(landing,/landing hazard D2: handling 1/);
  assert.equal(dice.remaining(),0,landing);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("the takeoff phase's remaining movement starts the flight and the record times later landings",async()=>{
  const {vehicleRecord,counter}=await car({speed:40});
  await command("move",vehicleRecord,straight(counter));
  // Phase 1's inch is spent; phases 2 and 3 complete the 2" flight.
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  assert.deepEqual(vehicleRecord.system.turnState.airborne.expectedLanding,{turn:1,phase:3});
});

test("only the GM records takeoffs, in the current phase, before any record changes",async()=>{
  const {vehicleRecord}=await car();
  vehicleRecord.testUserPermission=()=>true;
  await assert.rejects(execute({action:"jumpTakeoff",actorUuid:vehicleRecord.uuid,payload:{phase:phaseKey(saved),angle:30}},owner),/Only the GM/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{phase:"stale",angle:30}),/earlier phase/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:10}),/cannot launch a jump/);
  vehicleRecord.system.speed=20;
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/needs more than 20 mph/);
  vehicleRecord.system.speed=40;vehicleRecord.system.turnState.crash={kind:"skid"};
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/pending special maneuver or crash/);
  assert.equal(vehicleRecord.system.turnState.airborne,undefined);
});

test("flight moves cannot pass the end of the jump",async()=>{
  const {vehicleRecord,counter}=await car({speed:60});
  // 60 mph on a 42 degree ramp: 30 ft, 2". Phase 1 has 2" of movement.
  await command("jumpTakeoff",vehicleRecord,{angle:42});
  await command("move",vehicleRecord,straight(counter,1.5));
  await assert.rejects(command("move",vehicleRecord,straight(counter,1)),/Only 0.5" of flight remain/);
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1.5);
  await command("move",vehicleRecord,straight(counter,0.5));
  await assert.rejects(command("move",vehicleRecord,straight(counter,0.25)),/GM must resolve the landing/);
});

test("weapon fire from the airborne vehicle takes -2",async()=>{
  const {vehicleRecord,pilot,counter}=await car();
  const other=driver("Target driver"),targetCar=vehicle("Target car",other);game.actors.push(other,targetCar);
  const target=token(targetCar,0,400,180);const weapon=await gun(vehicleRecord);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));
  const report=await command("attack",vehicleRecord,{itemId:weapon.id,person:pilot.id,targetUuid:target.uuid,side:"front"});
  assert.match(report,/"other":-2/);
});

test("a malformed saved flight record stops speed changes, moves and landings without writes",async()=>{
  const {vehicleRecord,counter}=await car();
  vehicleRecord.system.turnState.airborne={kind:"jump",angle:30};
  const before=structuredClone(vehicleRecord.system);scriptDice([]);
  await assert.rejects(command("speed",vehicleRecord,{speed:30}),/flight record is unsupported/);
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/flight record is unsupported/);
  await assert.rejects(command("jumpLanding",vehicleRecord,{angle:30}),/flight record is unsupported/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/flight record is unsupported/);
  assert.deepEqual(vehicleRecord.system,before);
});

async function landedFlight() {
  const {vehicleRecord,counter}=await car({speed:60});
  await command("jumpTakeoff",vehicleRecord,{angle:42});
  await command("move",vehicleRecord,straight(counter,2));
  return vehicleRecord;
}

// Fails the first matching actor update, or every one while `always` is set.
// With `saved`, the update is saved first and then throws.
function failUpdates(vehicleRecord,matches,{always=false,cancel=false,saved=false}={}) {
  const original=vehicleRecord.update.bind(vehicleRecord);let failed=false;
  vehicleRecord.update=async update=>{
    if((always||!failed)&&matches(update)){failed=true;if(cancel)return undefined;if(saved)await original(update);throw new Error("Simulated write failure");}
    return original(update);
  };
  return ()=>{vehicleRecord.update=original;};
}
const sheetPayload={angle:30,slope:"level"};

test("a failed landing-roll write applies no landing effects and keeps the flight for a retry",async()=>{
  const vehicleRecord=await landedFlight();
  const restore=failUpdates(vehicleRecord,update=>"system.turnState.airborne.landing" in update);
  scriptDice([1,1,1,1]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/Simulated write failure/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
  assert.equal(vehicleRecord.system.handling,3);
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,2);
  assert.equal(vehicleRecord.system.turnState.airborne.landing,undefined);
  restore();scriptDice([1,1,1,1]);
  await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,8,8,8]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a cancelled landing-roll write is detected by re-reading and applies nothing",async()=>{
  const vehicleRecord=await landedFlight();
  const restore=failUpdates(vehicleRecord,update=>"system.turnState.airborne.landing" in update,{cancel:true});
  scriptDice([1,1,1,1]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/landing rolls were not saved/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
  restore();
});

test("a hazard failure after the tire damage resumes without damaging the tires twice",async()=>{
  const vehicleRecord=await landedFlight();
  // Fail the landing hazard's handling write once the tire damage is saved.
  let tiresWritten=false;
  const original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{
    if(Object.keys(update).some(key=>key.startsWith("system.tires")))tiresWritten=true;
    else if(tiresWritten&&"system.handling" in update)throw new Error("Simulated hazard failure");
    return original(update);
  };
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/Simulated hazard failure/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
  const saved=vehicleRecord.system.turnState.airborne;
  assert.deepEqual(saved.landing.applied,["tires"]);
  assert.deepEqual(saved.landing.tireChecks.map(check=>check.roll),[1,4,4,4]);
  // The vehicle stays under in-flight restrictions until the landing finishes.
  await assert.rejects(command("speed",vehicleRecord,{speed:30}),/cannot accelerate or decelerate/);
  // Retrying the same sheet payload resumes: no new tire dice, no second damage,
  // and never the unrecorded shortcut.
  vehicleRecord.update=original;const dice=scriptDice([]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.equal(dice.formulas.length,0);
  assert.match(report,/resuming the jump landing from a 42 degree ramp at 60 mph/);
  assert.match(report,/tire damage already applied/);
  assert.match(report,/landing hazard D2/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a tire write failure keeps the saved rolls and a retry applies them once",async()=>{
  const vehicleRecord=await landedFlight();
  const restore=failUpdates(vehicleRecord,update=>Object.keys(update).some(key=>key.startsWith("system.tires")));
  scriptDice([1,1,1,1]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/Simulated write failure/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
  assert.deepEqual(vehicleRecord.system.turnState.airborne.landing.applied,[]);
  restore();const dice=scriptDice([]);
  await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.equal(dice.formulas.length,0);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,8,8,8]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a cancelled final clearing write is reported and does not reapply the tire damage",async()=>{
  const vehicleRecord=await landedFlight();
  const restore=failUpdates(vehicleRecord,update=>update["system.turnState.airborne"]===null,{cancel:true});
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/flight record was not removed/);
  assert.deepEqual(vehicleRecord.system.turnState.airborne.landing.applied,["tires","hazard"]);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
  restore();
});

test("a malformed saved landing record is refused without writes",async()=>{
  const vehicleRecord=await landedFlight();
  vehicleRecord.system.turnState.airborne.landing={slope:"level",difficulty:2,totalTireDamage:1,tireChecks:[{id:0,eligible:true,roll:5,damage:1}],applied:[]};
  const before=structuredClone(vehicleRecord.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/flight record is unsupported/);
  assert.deepEqual(vehicleRecord.system,before);
});
test("starting a new encounter clears any saved flight",async()=>{
  const {vehicleRecord}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("end");await command("start");
  assert.equal(vehicleRecord.system.turnState.airborne,undefined);
});

test("a flight crossing the turn end keeps its takeoff speed without coasting",async()=>{
  const {vehicleRecord,counter}=await car({speed:40});
  // 40 mph moves 1" in phases 1, 2, 3 and 5.
  for(const phase of [1,2,3]){assert.equal(saved.phase,phase);await command("move",vehicleRecord,straight(counter));await command("next");}
  await command("next");assert.equal(saved.phase,5);
  const record=await command("jumpTakeoff",vehicleRecord,{angle:30});
  assert.match(record,/ending in turn 2, phase 1/);
  await command("move",vehicleRecord,straight(counter));
  // An empty power unit would otherwise coast the vehicle 5 mph slower.
  vehicleRecord.system.power.value=0;
  await command("next");assert.equal(saved.turn,2);assert.equal(saved.phase,1);
  assert.equal(vehicleRecord.system.speed,40);
  assert.match(await command("move",vehicleRecord,straight(counter)),/jump distance complete/);
});

test("a cancelled or rejected takeoff write is reported and leaves the vehicle grounded",async()=>{
  for(const cancel of [true,false]) {
    resetGameplay();
    const {vehicleRecord}=await car();
    const restore=failUpdates(vehicleRecord,update=>"system.turnState.airborne" in update,{cancel});
    await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/takeoff was not saved; the vehicle is not in flight/);
    assert.equal(vehicleRecord.system.turnState.airborne,undefined);
    restore();
  }
});

test("a flight move whose progress write is cancelled or rejected does not move the counter",async()=>{
  for(const cancel of [true,false]) {
    resetGameplay();
    const {vehicleRecord,counter}=await car();
    await command("jumpTakeoff",vehicleRecord,{angle:30});
    const before={x:counter.x,y:counter.y};
    const restore=failUpdates(vehicleRecord,update=>update["system.turnState"]?.value?.airborne?.flownInches===1,{cancel});
    await assert.rejects(command("move",vehicleRecord,straight(counter)),/flight progress was not saved; the counter was not moved/);
    assert.deepEqual({x:counter.x,y:counter.y},before);
    assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);
    restore();
  }
});

test("a counter that fails to move restores the previous flight progress",async()=>{
  for(const mode of ["throw","cancel"]) {
    resetGameplay();
    const {vehicleRecord,counter}=await car();
    await command("jumpTakeoff",vehicleRecord,{angle:30});
    const original=counter.update;
    counter.update=async function(update){if(mode==="throw")throw new Error("Simulated token failure");return this;};
    await assert.rejects(command("move",vehicleRecord,straight(counter)),/counter did not move .*flight progress was restored/);
    assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);
    assert.equal(vehicleRecord.system.turnState.spent??0,0);
    counter.update=original;
    assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 1\/2 inches flown/);
  }
});

test("a counter failure whose restore also fails tells the GM to review the flight",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  counter.update=async()=>{throw new Error("Simulated token failure");};
  let progressSaved=false;const original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{if("system.turnState" in update){if(progressSaved)throw new Error("Simulated restore failure");progressSaved=true;}return original(update);};
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/could not be restored\. Review this vehicle's flight/);
});

test("rejected landing progress writes keep the recovery warning",async()=>{
  // Marking the tire damage applied throws after the tires were damaged.
  const marked=await landedFlight();
  failUpdates(marked,update=>"system.turnState.airborne.landing.applied" in update);
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",marked,sheetPayload),/tire damage was applied, but its progress was not saved\. Resolving the landing again will not damage the tires twice\. \(Simulated write failure\)/);
  assert.deepEqual(marked.system.tires.map(tire=>tire.value),[8,9,9,9]);
  // The final clear throws after the hazard was applied.
  resetGameplay();
  const cleared=await landedFlight();
  failUpdates(cleared,update=>update["system.turnState.airborne"]===null);
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",cleared,sheetPayload),/landing was applied, but the flight record was not removed\. Resolving the landing again only removes it; nothing is applied twice\. \(Simulated write failure\)/);
});

test("a landing effect that throws is reported as possibly partly applied",async()=>{
  const vehicleRecord=await landedFlight();
  let tiresWritten=false;const original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{
    if(Object.keys(update).some(key=>key.startsWith("system.tires")))tiresWritten=true;
    // The handling write saves a different value, then throws.
    else if(tiresWritten&&"system.handling" in update){await original({...update,"system.handling":update["system.handling"]+1});throw new Error("Simulated hazard failure");}
    return original(update);
  };
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard failed \(Simulated hazard failure\) and may be partly applied; review handling and any crash\. It will not be rolled again/);
  // A retry only ends the flight: no dice, nothing applied twice.
  vehicleRecord.update=original;const handling=vehicleRecord.system.handling,dice=scriptDice([]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard already attempted, not rolled again/);
  assert.equal(dice.formulas.length,0);assert.equal(vehicleRecord.system.handling,handling);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a saved landing that no longer covers every tire is refused without writes",async()=>{
  const vehicleRecord=await landedFlight();
  const airborne=vehicleRecord.system.turnState.airborne;
  airborne.landing={slope:"level",difficulty:2,totalTireDamage:0,tireChecks:[0,1,2].map(id=>({id,eligible:true,exemptReason:null,roll:5,damage:0})),from:[9,9,9],targets:[9,9,9],applied:[]};
  const before=structuredClone(vehicleRecord.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/tires changed since the landing was rolled/);
  assert.deepEqual(vehicleRecord.system,before);
});

test("a scheduled deceleration waits until the flight has landed",async()=>{
  const {vehicleRecord,counter}=await car({speed:40});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.deceleration={amount:10,at:0};
  await command("move",vehicleRecord,straight(counter));
  await command("next");
  assert.equal(vehicleRecord.system.speed,40);
  assert.deepEqual(vehicleRecord.system.turnState.deceleration,{amount:10,at:0});
});

test("a counter update that moves and then throws still counts as a completed flight move",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const original=counter.update;
  counter.update=async function(update,options){await original.call(this,update,options);throw new Error("Simulated hook failure after the move");};
  assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 1\/2 inches flown/);
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1);
});

test("a counter saved at an adjusted position keeps the full move and asks the GM to reconcile",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const original=counter.update;
  counter.update=async function(update,options){return original.call(this,{...update,x:update.x+7},options);};
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/counter was saved at x 7, .*flight progress counts the full move; the GM should reconcile/);
  // Movement has begun this phase, so other vehicles can no longer change speed.
  assert.equal(saved.movementStarted,true);
  // No extra movement is granted on retry.
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1);
  assert.equal(vehicleRecord.system.turnState.spent,1);
  counter.update=original;
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/insufficient movement/);
});

test("cancelled landing effects are detected and the landing finishes once on retry",async()=>{
  // The tire update resolves without saving.
  const tires=await landedFlight();
  const restoreTires=failUpdates(tires,update=>Object.keys(update).some(key=>key.startsWith("system.tires")),{cancel:true});
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",tires,sheetPayload),/Landing tire damage was not saved; nothing was applied/);
  assert.deepEqual(tires.system.tires.map(tire=>tire.value),[9,9,9,9]);
  assert.deepEqual(tires.system.turnState.airborne.landing.applied,[]);
  restoreTires();scriptDice([]);
  await command("jumpLanding",tires,sheetPayload);
  assert.deepEqual(tires.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(tires.system.turnState.airborne,null);

  // The hazard's handling update resolves without saving.
  resetGameplay();
  const hazard=await landedFlight();
  let tiresWritten=false;const original=hazard.update.bind(hazard);
  hazard.update=async update=>{
    if(Object.keys(update).some(key=>key.startsWith("system.tires")))tiresWritten=true;
    else if(tiresWritten&&"system.handling" in update&&update["system.handling"]!==hazard.system.handling)return undefined;
    return original(update);
  };
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",hazard,sheetPayload),/landing hazard was not saved; nothing from it was applied/);
  assert.equal(hazard.system.handling,3);
  assert.deepEqual(hazard.system.turnState.airborne.landing.applied,["tires"]);
  hazard.update=original;scriptDice([]);
  assert.match(await command("jumpLanding",hazard,sheetPayload),/tire damage already applied; landing hazard D2: handling 1/);
  assert.deepEqual(hazard.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(hazard.system.handling,1);
  assert.equal(hazard.system.turnState.airborne,null);
});

test("a grounded vehicle moves under a counter in flight",async()=>{
  const flyerPilot=driver("Flyer pilot"),flyer=vehicle("Flyer",flyerPilot),groundPilot=driver("Ground driver"),ground=vehicle("Ground car",groundPilot);
  game.actors.push(flyerPilot,flyer,groundPilot,ground);
  const flyerCounter=token(flyer,0,800,0),groundCounter=token(ground,0,850,0);canvas.scene=scene;
  await command("start");Object.assign(flyer.system,{speed:40,handling:3});Object.assign(ground.system,{speed:30,handling:3});
  await command("jumpTakeoff",flyer,{angle:30});
  await command("move",flyer,straight(flyerCounter));
  // The ground car's 1" move ends under the flyer's counter.
  assert.match(await command("move",ground,straight(groundCounter)),/moved 1 inches/);
  // Once the flyer has landed, its counter blocks ground movement again.
  flyer.system.turnState.airborne=null;
  // Phase 3 is the ground car's next phase with movement; the GM waives the
  // flyer's movement so the ground car may move.
  for(const phase of [2,3]){await command("next");assert.equal(saved.phase,phase);await command("skipMovement",flyer);}
  await assert.rejects(command("move",ground,straight(groundCounter)),/Movement contacts/);
});

test("a flight progress write saved before it threw still moves the counter, once",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const before=counter.y;
  const restore=failUpdates(vehicleRecord,update=>update["system.turnState"]?.value?.airborne?.flownInches===1,{saved:true});
  assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 1\/2 inches flown/);
  restore();
  assert.notEqual(counter.y,before);
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1);
  assert.equal(saved.movementStarted,true);
});

test("landing progress writes saved before they threw finish the landing without repeating tire damage",async()=>{
  for(const matches of [update=>"system.turnState.airborne.landing.applied" in update,update=>update["system.turnState.airborne"]===null]) {
    resetGameplay();
    const vehicleRecord=await landedFlight();
    const restore=failUpdates(vehicleRecord,matches,{saved:true});
    const dice=scriptDice([1,4,4,4]);
    assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard D/);
    restore();
    assert.equal(dice.remaining(),0);
    assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
    assert.equal(vehicleRecord.system.turnState.airborne,null);
  }
});

test("saved tire checks that do not match the vehicle's tires are refused without writes",async()=>{
  const check=(id,eligible,roll,reason=null)=>({id,eligible,exemptReason:eligible?null:reason,roll:eligible?roll:null,damage:eligible&&roll<=3?1:0});
  // A damaging check on a solid tire.
  const solid=await landedFlight();
  solid.system.design.tire="solid";
  solid.system.turnState.airborne.landing={slope:"level",difficulty:2,totalTireDamage:1,tireChecks:[check(0,true,1),...[1,2,3].map(id=>check(id,false,null,"solid"))],from:[9,9,9,9],targets:[8,9,9,9],applied:[]};
  let before=structuredClone(solid.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",solid,sheetPayload),/saved tire checks do not match them/);
  assert.deepEqual(solid.system,before);
  // Every healthy pneumatic tire exempted as destroyed.
  resetGameplay();
  const exempt=await landedFlight();
  exempt.system.turnState.airborne.landing={slope:"level",difficulty:2,totalTireDamage:0,tireChecks:[0,1,2,3].map(id=>check(id,false,null,"destroyed")),from:[9,9,9,9],targets:[9,9,9,9],applied:[]};
  before=structuredClone(exempt.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",exempt,sheetPayload),/saved tire checks do not match them/);
  assert.deepEqual(exempt.system,before);
});

test("a tire destroyed by the applied landing damage still resumes the saved landing",async()=>{
  const vehicleRecord=await landedFlight();
  // The saved landing already applied its damage, which destroyed tire 1.
  const check=(id,roll)=>({id,eligible:true,exemptReason:null,roll,damage:roll<=3?1:0});
  vehicleRecord.system.turnState.airborne.landing={slope:"level",difficulty:2,totalTireDamage:1,tireChecks:[check(0,1),check(1,4),check(2,4),check(3,4)],from:[1,9,9,9],targets:[0,9,9,9],applied:["tires"]};
  vehicleRecord.system.tires[0].value=0;
  scriptDice([]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/resuming the jump landing.*tire damage already applied/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[0,9,9,9]);
});

test("a deceleration scheduled in flight applies once, at the first phase change after landing",async()=>{
  const {vehicleRecord,counter}=await car({speed:40});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.deceleration={amount:10,at:0};
  await command("move",vehicleRecord,straight(counter));
  await command("next");assert.equal(vehicleRecord.system.speed,40);
  await command("move",vehicleRecord,straight(counter));
  scriptDice([4,4,4,4]);
  await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.equal(vehicleRecord.system.speed,40);
  await command("next");
  assert.equal(vehicleRecord.system.speed,30);assert.equal(vehicleRecord.system.turnState.deceleration,null);
  await command("skipMovement",vehicleRecord);await command("next");
  assert.equal(vehicleRecord.system.speed,30);
});

test("automatic fire from the airborne vehicle takes -2",async()=>{
  const {vehicleRecord,counter}=await car();
  const other=driver("Target driver"),targetCar=vehicle("Target car",other);game.actors.push(other,targetCar);
  token(targetCar,0,400,180);const weapon=await gun(vehicleRecord);weapon.system.automatic=true;
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  // Automatic fire is resolved at the end of phase 5; the GM waives movement
  // until then, so the vehicle is still in flight.
  for(let phase=1;phase<5;phase++){await command("skipMovement",vehicleRecord);await command("next");}
  await command("skipMovement",vehicleRecord);
  assert.ok(vehicleRecord.system.turnState.airborne);
  const report=await command("next");
  assert.match(report,/"other":-2/);
});

test("the landing control check uses the recorded takeoff speed, not a changed current speed",async()=>{
  const {vehicleRecord,counter}=await car({speed:60,handling:1});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  // A collision in flight lowered the current speed.
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;vehicleRecord.system.speed=20;
  scriptDice([4,4,4,4,4]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.match(report,/at 60 mph/);assert.match(report,/landing hazard D3: handling -2; 1d6 4, control target 2/);
  assert.ok(counter);
});

test("a flight progress write that drops the movement spent is put back and the counter does not move",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const before={x:counter.x,y:counter.y},original=vehicleRecord.update.bind(vehicleRecord);let armed=true;
  vehicleRecord.update=async update=>{
    const value=update["system.turnState"]?.value;
    if(armed&&value?.airborne?.flownInches===1){armed=false;return original({...update,"system.turnState":{...update["system.turnState"],value:{...value,spent:vehicleRecord.system.turnState.spent}}});}
    return original(update);
  };
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/flight progress was not saved; the counter was not moved/);
  vehicleRecord.update=original;
  assert.deepEqual({x:counter.x,y:counter.y},before);
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);
  assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 1\/2 inches flown/);
});

test("a repeated landing request for a flight that has landed is refused",async()=>{
  const vehicleRecord=await landedFlight();
  const request={...sheetPayload,flight:vehicleRecord.system.turnState.airborne.id};
  scriptDice([1,4,4,4]);
  await command("jumpLanding",vehicleRecord,request);
  const tires=vehicleRecord.system.tires.map(tire=>tire.value),handling=vehicleRecord.system.handling;scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,request),/already landed or been replaced/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),tires);assert.equal(vehicleRecord.system.handling,handling);
});

test("tire damage applied but not marked is not applied again on retry, even when it destroyed the tire",async()=>{
  const vehicleRecord=await landedFlight();
  vehicleRecord.system.tires[0].value=1;
  const restore=failUpdates(vehicleRecord,update=>"system.turnState.airborne.landing.applied" in update);
  // Tire dice, then any dice the tire's loss calls for.
  scriptDice([1,4,4,4,6,6,6,6,6,6,6,6]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/progress was not saved\. Resolving the landing again will not damage the tires twice/);
  restore();
  assert.equal(vehicleRecord.system.tires[0].value,0);
  scriptDice([6,6,6,6,6,6,6,6]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/resuming the jump landing.*tire damage already applied/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[0,9,9,9]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("each flight has its own id, and a landing request names the flight it is for",async()=>{
  const {vehicleRecord}=await car();
  let next=0;foundry.utils.randomID=()=>`flight${++next}`;
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const first=vehicleRecord.system.turnState.airborne.id;
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  scriptDice([4,4,4,4]);
  await command("jumpLanding",vehicleRecord,{...sheetPayload,flight:first});
  // A second jump gets a new id; the old sheet's request is refused.
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const second=vehicleRecord.system.turnState.airborne.id;
  assert.notEqual(second,first);
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  const before=structuredClone(vehicleRecord.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,{...sheetPayload,flight:first}),/already landed or been replaced/);
  assert.deepEqual(vehicleRecord.system,before);
  scriptDice([4,4,4,4]);
  await command("jumpLanding",vehicleRecord,{...sheetPayload,flight:second});
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("saved landing tire damage must be on the vehicle before the landing resumes",async()=>{
  const check=(id,roll)=>({id,eligible:true,exemptReason:null,roll,damage:roll<=3?1:0});
  const landing={slope:"level",difficulty:2,totalTireDamage:1,tireChecks:[check(0,1),check(1,4),check(2,4),check(3,4)],from:[9,9,9,9],targets:[8,9,9,9]};
  // Marked applied, but the tire still shows its starting DP.
  const unapplied=await landedFlight();
  unapplied.system.turnState.airborne.landing={...landing,applied:["tires"]};
  let before=structuredClone(unapplied.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",unapplied,sheetPayload),/saved tire checks do not match them/);
  assert.deepEqual(unapplied.system,before);
  // A tire above its saved DP was repaired or replaced since the roll.
  resetGameplay();
  const repaired=await landedFlight();
  repaired.system.turnState.airborne.landing={...landing,from:[8,9,9,9],targets:[7,9,9,9],applied:[]};
  before=structuredClone(repaired.system);scriptDice([]);
  await assert.rejects(command("jumpLanding",repaired,sheetPayload),/saved tire checks do not match them/);
  assert.deepEqual(repaired.system,before);
  // Damage applied on an earlier attempt whose mark was lost is accepted, not repeated.
  resetGameplay();
  const retried=await landedFlight();
  retried.system.turnState.airborne.landing={...landing,applied:[]};retried.system.tires[0].value=8;
  scriptDice([4]);
  await command("jumpLanding",retried,sheetPayload);
  assert.deepEqual(retried.system.tires.map(tire=>tire.value),[8,9,9,9]);
  assert.equal(retried.system.turnState.airborne,null);
});

test("a hazard that throws before its control write is not taken as saved",async()=>{
  // Handling already at its floor: the hazard leaves it unchanged, so only
  // the explicit write mark tells an interrupted check from a saved one.
  const {vehicleRecord}=await car({speed:60,handling:-6});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  // The control roll (1) fails, and the crash roll throws before any write.
  let rolls=0;const queue=[4,4,4,4,1];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(rolls>=queue.length)throw new Error("Simulated crash-roll failure");this.total=queue[rolls++];this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard failed before changing anything \(Simulated crash-roll failure\)\. Resolve the landing again/);
  assert.equal(vehicleRecord.system.handling,-6);assert.equal(vehicleRecord.system.turnState.crash??null,null);
  // The flight stays, with the hazard still to roll.
  assert.deepEqual(vehicleRecord.system.turnState.airborne.landing.applied,[]);
  // A retry rolls the hazard for the first time (no tire dice again).
  scriptDice([4,4,4,4]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard D3: handling -6; 1d6 4, control target 5, lost/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a vehicle in flight at the end of the turn takes no water deceleration from the water below",async()=>{
  const {vehicleRecord}=await car({speed:40});
  const region=new RegionDocument();region.name="Lake";region.documentName="Region";
  Object.assign(region.source,{name:"Lake",shapes:[{type:"rectangle",x:0,y:0,width:5000,height:5000,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"water",depthFeet:1}}}});
  scene.regions.push(region);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  // The GM waives movement through the turn's end; the vehicle is still in flight.
  let report="";
  for(let phase=1;phase<=5;phase++){await command("skipMovement",vehicleRecord);report=await command("next");}
  assert.ok(vehicleRecord.system.turnState.airborne);
  assert.doesNotMatch(report,/Lake/);
  assert.equal(vehicleRecord.system.speed,40);
});

test("another vehicle's malformed flight record refuses the move until the GM reviews it",async()=>{
  const {vehicleRecord,counter}=await car();
  const other=driver("Other"),otherCar=vehicle("Glider",other);game.actors.push(other,otherCar);token(otherCar,2000,2000,0);
  otherCar.system.turnState.airborne={kind:"jump",angle:30};
  const before={x:counter.x,y:counter.y};
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/Glider's saved flight record is unsupported; the GM reviews it before any counter moves past it/);
  assert.deepEqual({x:counter.x,y:counter.y},before);
});
