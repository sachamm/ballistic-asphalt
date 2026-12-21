// SPDX-License-Identifier: GPL-3.0-only
// Pure flight-record rules for a jump in progress (Classic pp. 15-16).
import {test} from "node:test";
import assert from "node:assert/strict";
import {airborneFireModifier,airborneMove,airborneRemaining,flightComplete,flightLanding,jumpTakeoff,readAirborne,requireLaunch} from "../module/rules/airborne.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {airborneSummary} from "../module/sheets/airborne-status.mjs";

test("takeoff records the launch, the flight distance and the phase the flight ends",()=>{
  // 40 mph moves 1" in phases 1, 2, 3 and 5. A 2" flight from the start of
  // phase 1 uses phase 1's inch and phase 2's inch.
  const record=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  assert.deepEqual(record,{kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:0,takeoff:{turn:1,phase:1},expectedLanding:{turn:1,phase:2}});
  // The same flight started after phase 1's movement skips the empty phase 4.
  assert.deepEqual(jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:3},spent:1}).expectedLanding,{turn:2,phase:1});
  // Reverse travel flies at the speed magnitude.
  assert.equal(jumpTakeoff({speed:-40,angle:30,at:{turn:1,phase:1}}).speed,40);
});

test("flight timing crosses turns and counts movement left in the takeoff phase",()=>{
  // 60 mph, optimal ramp: 60 ft (4"). Phase 1 has 2" at 60 mph.
  assert.deepEqual(flightLanding({speed:60,at:{turn:1,phase:1},remainingInches:4}),{turn:1,phase:3});
  // A 0.5" flight lands in the takeoff phase if enough movement is left there.
  assert.deepEqual(flightLanding({speed:40,at:{turn:2,phase:5},spent:0.5,remainingInches:0.5}),{turn:2,phase:5});
  assert.deepEqual(flightLanding({speed:40,at:{turn:2,phase:5},spent:1,remainingInches:0.5}),{turn:3,phase:1});
  assert.throws(()=>flightLanding({speed:0,at:{turn:1,phase:1},remainingInches:1}),/stationary/);
});

test("ramps and speeds that do not launch reject the takeoff",()=>{
  assert.throws(()=>jumpTakeoff({speed:40,angle:10,at:{turn:1,phase:1}}),/cannot launch a jump/);
  assert.throws(()=>jumpTakeoff({speed:20,angle:30,at:{turn:1,phase:1}}),/needs more than 20 mph/);
  assert.throws(()=>jumpTakeoff({speed:40,angle:Number.NaN,at:{turn:1,phase:1}}),/Takeoff ramp angle/);
  assert.equal(requireLaunch({speed:-60,angle:42}).feet,30);
});

test("flight moves are straight only and stop at the jump distance",()=>{
  const record=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  assert.throws(()=>airborneMove(record,{kind:"bend",distance:1,angle:15}),/cannot maneuver/);
  assert.throws(()=>airborneMove(record,{kind:"bootlegger",distance:1}),/cannot maneuver/);
  assert.throws(()=>airborneMove(record,{kind:"straight",distance:2.5}),/Only 2" of flight remain/);
  const halfway=airborneMove(record,{kind:"straight",distance:1});
  assert.equal(halfway.flownInches,1);assert.equal(record.flownInches,0);
  assert.equal(airborneRemaining(halfway),1);assert.equal(flightComplete(halfway),false);
  const done=airborneMove(halfway,{kind:"straight",distance:1});
  assert.equal(flightComplete(done),true);
  assert.throws(()=>airborneMove(done,{kind:"straight",distance:0.25}),/GM must resolve the landing/);
});

test("a remainder shorter than the minimum move is finished by one minimum move",()=>{
  // 32.5 mph on a 42 degree ramp: 9.375 ft, 0.625".
  const record=jumpTakeoff({speed:32.5,angle:42,at:{turn:1,phase:1}});
  assert.equal(record.inches,0.625);
  const step=airborneMove(record,{kind:"straight",distance:0.5});
  const done=airborneMove(step,{kind:"straight",distance:0.25});
  assert.equal(done.flownInches,0.625);assert.equal(flightComplete(done),true);
  assert.throws(()=>airborneMove(step,{kind:"straight",distance:0.5}),/Only 0.125" of flight remain; one 0.25" move completes it/);
});

test("saved flight records are admitted only when complete",()=>{
  const record=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  assert.equal(readAirborne(undefined),null);assert.equal(readAirborne(null),null);
  assert.equal(readAirborne(record),record);
  for(const bad of [{},[],"jump",{...record,kind:"fall"},{...record,flownInches:3},{...record,speed:Number.NaN},{...record,takeoff:null},{...record,angle:50},{...record,speed:20},{...record,inches:0,flownInches:0},{...record,expectedLanding:{}},false,0,""]) {
    assert.throws(()=>readAirborne(bad),/flight record is unsupported/);
  }
});

test("weapon fire from a vehicle in flight takes -2, including from an unreadable record",()=>{
  assert.equal(airborneFireModifier({}),0);
  assert.equal(airborneFireModifier({airborne:null}),0);
  assert.equal(airborneFireModifier({airborne:jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}})}),-2);
  assert.equal(airborneFireModifier({airborne:{kind:"unknown"}}),-2);
  assert.equal(airborneFireModifier({airborne:false}),-2);
});

const moveSnapshot=local=>({speed:40,body:"midsize",phase:1,stamp:0,local:{spent:0,maneuvered:false,...local},geometry:{pose:{x:5,y:5,rotation:0},length:1,width:0.5,scale:100},conditions:{surface:"paved",weather:"dry",bank:"flat"}});

test("move planning carries the flight forward and rejects maneuvers in flight",()=>{
  const airborne=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  const plan=planVehicleMove(moveSnapshot({airborne}),{kind:"straight",distance:1});
  assert.equal(plan.airborne.flownInches,1);
  assert.throws(()=>planVehicleMove(moveSnapshot({airborne}),{kind:"bend",distance:1,angle:15}),/cannot maneuver/);
  assert.throws(()=>planVehicleMove(moveSnapshot({airborne:{kind:"jump"}}),{kind:"straight",distance:1}),/unsupported/);
  // Grounded plans keep their existing shape.
  assert.equal("airborne" in planVehicleMove(moveSnapshot({}),{kind:"straight",distance:1}),false);
});

test("the sheet summarizes flight progress, completion and unreadable records",()=>{
  const record=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  assert.equal(airborneSummary(undefined),null);
  assert.match(airborneSummary(record),/In flight: 0 of 2 inches flown, 2" remain\. Flight ends in turn 1, phase 2\./);
  assert.match(airborneSummary({...record,flownInches:2}),/Jump distance complete/);
  assert.match(airborneSummary({kind:"jump"}),/unsupported/);
});

test("a vehicle in flight passes over ground counters on its path",()=>{
  const airborne=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  const parked={...moveSnapshot({airborne}),obstacles:[{name:"Parked car",pose:{x:5,y:4.25,rotation:0},length:1,width:0.5}]};
  assert.equal(planVehicleMove(parked,{kind:"straight",distance:1}).airborne.flownInches,1);
  assert.throws(()=>planVehicleMove({...parked,local:{spent:0,maneuvered:false}},{kind:"straight",distance:1}),/contacts Parked car/);
});

test("the shortest launchable flights round-trip through the saved record",()=>{
  // 22.5 mph is the first launch speed; a reduced-angle ramp gives 1.875 ft (0.125").
  const record=jumpTakeoff({speed:22.5,angle:42,at:{turn:1,phase:1}});
  assert.equal(record.inches,0.125);
  assert.equal(readAirborne(record),record);
  // A flight may carry a unique id; it must be a non-empty string.
  assert.equal(readAirborne({...record,id:"f1"}).id,"f1");
  for(const id of ["",7,null])assert.throws(()=>readAirborne({...record,id}),/flight record is unsupported/);
  assert.equal(flightComplete(airborneMove(readAirborne(record),{kind:"straight",distance:0.25})),true);
});

test("a saved landing in progress must match its rolls and the 1-3 damage rule",()=>{
  const record={...jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}}),flownInches:2};
  const landing={slope:"level",difficulty:2,totalTireDamage:1,tireChecks:[{id:0,eligible:true,exemptReason:null,roll:2,damage:1},{id:1,eligible:false,exemptReason:"solid",roll:null,damage:0}],from:[9,9],targets:[8,9],applied:["tires"]};
  assert.equal(readAirborne({...record,landing}).landing,landing);
  for(const bad of [
    // Steps run in order, and the hazard cannot skip a damaging tire step.
    {...landing,applied:["hazard","tires"]},
    {...landing,applied:["hazard"]},
    // Each saved target is exactly the rolled damage below the saved DP.
    {...landing,targets:[7,9]},
    {...landing,targets:[8,8]},
    {...landing,from:[0,9],targets:[0,9]},
    {...landing,from:undefined},
    {...landing,targets:undefined},
    {...landing,slope:"sideways"},
    {...landing,applied:["sideways"]},
    {...landing,applied:["hazard","hazard"]},
    {...landing,targets:[-1,0]},
    {...landing,targets:[8]},
    {...landing,applied:["tires","tires"]},
    {...landing,totalTireDamage:2},
    {...landing,tireChecks:[{id:0,eligible:true,roll:5,damage:1}]},
    {...landing,tireChecks:[{id:0,eligible:false,roll:3,damage:0}]},
    {...landing,tireChecks:[{id:-1,eligible:true,roll:2,damage:1}]},
    null
  ])assert.throws(()=>readAirborne({...record,landing:bad}),/flight record is unsupported/);
  assert.match(airborneSummary({...record,landing}),/Landing in progress \(tire damage applied\)/);
  assert.match(airborneSummary({...record,landing:{...landing,applied:[]}}),/Landing in progress \(rolls saved\)/);
});

test("saved landings need one check per tire in order and the recorded hazard",()=>{
  const record={...jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}}),flownInches:2};
  const check=id=>({id,eligible:true,exemptReason:null,roll:5,damage:0});
  const landing={slope:"level",difficulty:2,totalTireDamage:0,tireChecks:[check(0),check(1)],from:[9,9],targets:[9,9],applied:[]};
  assert.equal(readAirborne({...record,landing}).landing,landing);
  // With no tire damage the tire step is skipped, so the hazard may come first.
  assert.deepEqual(readAirborne({...record,landing:{...landing,applied:["hazard"]}}).landing.applied,["hazard"]);
  for(const bad of [
    {...landing,tireChecks:[check(0),check(0)]},
    {...landing,tireChecks:[check(1)]},
    {...landing,difficulty:5},
    {...landing,slope:"downward"},
    {...landing,difficulty:0,slope:"level"}
  ])assert.throws(()=>readAirborne({...record,landing:bad}),/flight record is unsupported/);
  // A downward slope lowers the recorded D2 to D1.
  assert.equal(readAirborne({...record,landing:{...landing,slope:"downward",difficulty:1}}).landing.difficulty,1);
  // The jump distance must match the recorded speed and ramp.
  assert.throws(()=>readAirborne({...record,feet:45,inches:3}),/flight record is unsupported/);
});

test("landing progress is refused while flight distance remains, and airborne obstacles are ignored",()=>{
  const record=jumpTakeoff({speed:40,angle:30,at:{turn:1,phase:1}});
  const landing={slope:"level",difficulty:2,totalTireDamage:0,tireChecks:[],from:[],targets:[],applied:[]};
  assert.throws(()=>readAirborne({...record,flownInches:1,landing}),/flight record is unsupported/);
  assert.equal(readAirborne({...record,flownInches:2,landing}).landing,landing);
  const flyer={name:"Flyer",pose:{x:5,y:4.25,rotation:0},length:1,width:0.5};
  const snapshot=obstacles=>({...moveSnapshot({}),obstacles});
  assert.throws(()=>planVehicleMove(snapshot([flyer]),{kind:"straight",distance:1}),/contacts Flyer/);
  assert.equal(planVehicleMove(snapshot([{...flyer,airborne:true}]),{kind:"straight",distance:1}).spent.spent,1);
});
