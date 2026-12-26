// SPDX-License-Identifier: GPL-3.0-only
// Catalog From Hell (1992) pp. 150-154: jumping and falling as an optional rule set (#37). Pure rules only.
import assert from "node:assert/strict";
import {test} from "node:test";
import {CATALOG_FLIGHT,CLASSIC_FLIGHT,RAMP_ANGLES,RAMP_RISE,flightRuleSet,recordedFlightRules,rampTakeoff,fallRate,climbRate,altitudeAfter,pitchAfter,flightPhases,descentTo,landingCollisionSpeed,landingDamageDice,splitWheelDamage,landingAttitude,landingHazard,wheelPositions,edgeDeparture,rampSpeedChange} from "../module/rules/catalog-flight.mjs";
import {allowedPublications} from "../module/rules/publications.mjs";

test("the rule set is Classic unless the GM turns it on and allows the publication",()=>{
  const allowed=allowedPublications({[CATALOG_FLIGHT]:true}),hidden=allowedPublications({});
  assert.equal(flightRuleSet(),CLASSIC_FLIGHT);
  assert.equal(flightRuleSet({enabled:true,allowed:hidden}),CLASSIC_FLIGHT);
  assert.equal(flightRuleSet({enabled:false,allowed}),CLASSIC_FLIGHT);
  assert.equal(flightRuleSet({enabled:"true",allowed}),CLASSIC_FLIGHT);
  assert.equal(flightRuleSet({enabled:true,allowed}),CATALOG_FLIGHT);
});

test("a saved flight keeps the rules it began with",()=>{
  assert.equal(recordedFlightRules({rules:CATALOG_FLIGHT}),CATALOG_FLIGHT);
  for(const record of [null,{},{rules:"classic"},{rules:"something-newer"}])assert.equal(recordedFlightRules(record),CLASSIC_FLIGHT);
});

test("takeoff: the page's two worked examples",()=>{
  // 120 mph off a 15 degree ramp: 3/4 in a phase, 10 mph lost, nose up 15 degrees.
  assert.deepEqual(rampTakeoff({angle:15,speed:120}),{climb:0.75,speed:110,pitch:15,stops:false});
  // 60 mph off a 30 degree ramp: 3/4 in a phase, flying at 50 mph.
  assert.deepEqual(rampTakeoff({angle:30,speed:60}),{climb:0.75,speed:50,pitch:30,stops:false});
});

test("takeoff: only full steps of speed count, for the climb and for the speed lost",()=>{
  assert.deepEqual(rampTakeoff({angle:15,speed:55}),{climb:0.375,speed:52.5,pitch:15,stops:false});
  assert.deepEqual(rampTakeoff({angle:45,speed:25}),{climb:0.5,speed:20,pitch:45,stops:false});
  assert.deepEqual(rampTakeoff({angle:60,speed:30}),{climb:0.75,speed:15,pitch:60,stops:false});
  assert.deepEqual(rampTakeoff({angle:75,speed:30}),{climb:1,speed:5,pitch:75,stops:false});
  assert.deepEqual(rampTakeoff({angle:15,speed:0}),{climb:0.25,speed:0,pitch:15,stops:false});
  assert.deepEqual(rampTakeoff({angle:90,speed:40}),{climb:1.25,speed:0,pitch:90,stops:true});
  assert.deepEqual(RAMP_ANGLES,[15,30,45,60,75,90]);
  assert.deepEqual(RAMP_RISE,{15:0.25,30:0.5,45:1});
  assert.throws(()=>rampTakeoff({angle:20,speed:60}),/ramp angle/);
  assert.throws(()=>rampTakeoff({angle:30,speed:-10}),/Speed/);
});

test("falling: a quarter inch a phase, a quarter more every third phase (the page's 50 mph example)",()=>{
  assert.deepEqual([1,2,3,4,5,6,7].map(fallRate),[0.25,0.25,0.25,0.5,0.5,0.5,0.75]);
  assert.equal(altitudeAfter(0,3),-0.75);
  assert.equal(altitudeAfter(0,6),-2.25);
  assert.equal(altitudeAfter(0,7),-3);
  assert.equal(altitudeAfter(0,0),0);
  assert.throws(()=>fallRate(0),/Flight phase/);
  assert.throws(()=>altitudeAfter(-5,0),/Climb/);
  assert.throws(()=>flightPhases({climb:0,speed:-10,phases:0}),/Speed/);
});

test("jumping: the page's 60 mph, 30 degree example comes back to its takeoff height at the end of phase 15",()=>{
  const {climb,speed,pitch}=rampTakeoff({angle:30,speed:60});
  const rows=flightPhases({climb,pitch,speed,phases:15});
  assert.deepEqual(rows.map(row=>row.rate),[0.5,0.5,0.5,0.25,0.25,0.25,0,0,0,-0.25,-0.25,-0.25,-0.5,-0.5,-0.5]);
  assert.deepEqual(rows.map(row=>row.altitude),[0.5,1,1.5,1.75,2,2.25,2.25,2.25,2.25,2,1.75,1.5,1,0.5,0]);
  // The pitch held through each phase: 15 degrees gone after every third, so it lands pitched 30 degrees down.
  assert.deepEqual(rows.map(row=>row.pitch),[30,30,30,15,15,15,0,0,0,-15,-15,-15,-30,-30,-30]);
  assert.equal(flightPhases({climb:0,speed:10,phases:1})[0].pitch,-15);
  assert.equal(climbRate(climb,4),0.25);
  assert.deepEqual(descentTo({climb,surface:0}),{phase:15,downward:0.5,altitude:0});
});

test("pitch: slow vehicles tip at once, cycles turn the other way, and nothing rotates without forward motion",()=>{
  assert.equal(pitchAfter({pitch:0,speed:50,phases:2}),0);
  assert.equal(pitchAfter({pitch:0,speed:50,phases:3}),-15);
  assert.equal(pitchAfter({pitch:0,speed:10,phases:0}),-15);
  assert.equal(pitchAfter({pitch:30,speed:5,phases:3}),0);
  assert.equal(pitchAfter({pitch:0,speed:12.5,phases:0}),0);
  assert.equal(pitchAfter({pitch:15,speed:60,phases:6,cycle:true}),45);
  assert.equal(pitchAfter({pitch:-15,speed:0,phases:9}),-15);
});

test("coming down: the landing phase and the downward speed in it",()=>{
  // A plain fall of 1 in: 3/4 in after three phases, so it lands in the fourth at 1/2 in a phase.
  assert.deepEqual(descentTo({climb:0,surface:-1}),{phase:4,downward:0.5,altitude:-1.25});
  assert.deepEqual(descentTo({climb:0,surface:-0.25}),{phase:1,downward:0.25,altitude:-0.25});
  // The slowest takeoff onto level ground: no climb left after gravity, so it lands at once without a drop.
  assert.deepEqual(descentTo({climb:0.25,surface:0}),{phase:1,downward:0,altitude:0});
  // A higher landing: reached on the way down, in the first phase that brings the wheels to it.
  assert.deepEqual(descentTo({climb:0.75,surface:2}),{phase:10,downward:0.25,altitude:2});
  assert.deepEqual(descentTo({climb:0.75,surface:2.25}),{phase:7,downward:0,altitude:2.25});
  // One it never rises to: it meets the face instead.
  assert.equal(descentTo({climb:0.75,surface:2.5}),null);
  assert.equal(descentTo({climb:0,surface:0.25}),null);
});

test("landing damage: 5 mph an eighth of an inch, less for wheels and shocks, halved in water",()=>{
  // The page's example: 1/2 in a phase is 20 mph, 10 on the wheels, none with heavy-duty shocks.
  assert.equal(landingCollisionSpeed({downward:0.5,onWheels:false}),20);
  assert.equal(landingCollisionSpeed({downward:0.5}),10);
  assert.equal(landingCollisionSpeed({downward:0.5,heavyShocks:true}),0);
  assert.equal(landingCollisionSpeed({downward:0.25,heavyShocks:true}),0);
  // Shocks help only a landing on the wheels.
  assert.equal(landingCollisionSpeed({downward:1,onWheels:false,heavyShocks:true}),40);
  assert.equal(landingCollisionSpeed({downward:1,heavyShocks:true,water:true}),20);
  assert.equal(landingCollisionSpeed({downward:0}),0);
  assert.deepEqual(landingDamageDice({downward:0.5}),{count:1,modifier:-2});
  assert.deepEqual(landingDamageDice({downward:1,onWheels:false}),{count:3,modifier:0});
  assert.deepEqual(landingDamageDice({downward:0.25}),{count:0,modifier:0});
  // Water can leave a speed between the table's 5 mph steps: it takes the row it falls in.
  assert.equal(landingCollisionSpeed({downward:0.375,water:true}),7.5);
  assert.deepEqual(landingDamageDice({downward:0.375,water:true}),{count:1,modifier:-2});
});

test("wheel damage: equal shares, odd points where the dice put them, lost positions pass theirs to the underbody",()=>{
  const four=[{id:"frontLeft"},{id:"frontRight"},{id:"backLeft"},{id:"backRight"}];
  assert.deepEqual(splitWheelDamage({damage:8,positions:four}),{wheels:{frontLeft:2,frontRight:2,backLeft:2,backRight:2},underbody:0,leftover:0});
  assert.deepEqual(splitWheelDamage({damage:10,positions:four,picks:[3,3]}),{wheels:{frontLeft:2,frontRight:2,backLeft:2,backRight:4},underbody:0,leftover:2});
  const lost=[{id:"frontLeft",lost:true},...four.slice(1)];
  assert.deepEqual(splitWheelDamage({damage:9,positions:lost,picks:[0]}),{wheels:{frontRight:2,backLeft:2,backRight:2},underbody:3,leftover:1});
  assert.deepEqual(splitWheelDamage({damage:0,positions:four}),{wheels:{frontLeft:0,frontRight:0,backLeft:0,backRight:0},underbody:0,leftover:0});
  assert.throws(()=>splitWheelDamage({damage:10,positions:four,picks:[1]}),/2 random picks/);
  assert.throws(()=>splitWheelDamage({damage:5,positions:four,picks:[4]}),/pick/);
  assert.throws(()=>splitWheelDamage({damage:5,positions:[]}),/wheel position/);
  assert.throws(()=>splitWheelDamage({damage:4,positions:[{id:"a"},{id:"a"}]}),/own id/);
  assert.throws(()=>splitWheelDamage({damage:4,positions:[null]}),/own id/);
});

test("landing hazard: the page's example, then each thing that adds to it",()=>{
  // 1/2 in a phase down, pitched 30 degrees down onto a 30 degree down ramp: D2, or D1 with heavy-duty shocks.
  assert.deepEqual(landingHazard({downward:0.5,slope:-30,pitch:-30}),{difficulty:2,difference:0,on:"wheels"});
  assert.equal(landingHazard({downward:0.5,slope:-30,pitch:-30,heavyShocks:true}).difficulty,1);
  // Part of a quarter inch counts as a whole one.
  assert.equal(landingHazard({downward:0.625}).difficulty,3);
  assert.equal(landingHazard({downward:0}).difficulty,0);
  assert.equal(landingHazard({downward:0,heavyShocks:true}).difficulty,0);
  // D1 for each full 15 degrees between slope and pitch.
  assert.deepEqual(landingHazard({downward:0.25,slope:0,pitch:-30}),{difficulty:3,difference:30,on:"wheels"});
  assert.equal(landingHazard({downward:0.25,slope:0,pitch:-14}).difficulty,1);
  assert.equal(landingHazard({downward:0.25,slope:15,pitch:-15}).difficulty,3);
  assert.equal(landingHazard({downward:0.25,airborne:2,askew:true,trailer:true}).difficulty,12);
});

test("landing attitude: past 45 degrees on the leading side, past 60 over onto the top",()=>{
  assert.equal(landingAttitude({slope:0,pitch:-45}).on,"wheels");
  assert.equal(landingAttitude({slope:0,pitch:-60}).on,"leadingSide");
  assert.equal(landingAttitude({slope:0,pitch:-75}).on,"top");
  assert.equal(landingAttitude({slope:30,pitch:-30}).on,"leadingSide");
  assert.equal(landingAttitude({slope:0,pitch:75}).on,"top");
  assert.deepEqual(landingAttitude(),{difference:0,on:"wheels"});
  // A fall long enough to turn right over is measured the shorter way round.
  assert.deepEqual(landingAttitude({slope:0,pitch:-360}),{difference:0,on:"wheels"});
  assert.deepEqual(landingAttitude({slope:0,pitch:-315}),{difference:45,on:"wheels"});
  assert.deepEqual(landingAttitude({slope:0,pitch:-195}),{difference:165,on:"top"});
  assert.equal(landingHazard({downward:0.25,slope:0,pitch:-360}).difficulty,1);
});

test("edges: a vehicle falls when more than half its wheel positions are off, with a D6 hazard for each before that",()=>{
  assert.deepEqual([wheelPositions("car"),wheelPositions("cycle"),wheelPositions("trike")],[4,2,3]);
  // A car needs three over (Sacha's ruling of 2026-12-25): the first two each bring a hazard.
  assert.deepEqual(edgeDeparture({family:"car",off:1,speed:30}),{positions:4,falls:false,hazards:1,hazardDifficulty:6,stuckCheck:false});
  assert.deepEqual(edgeDeparture({family:"car",off:2,speed:30}),{positions:4,falls:false,hazards:2,hazardDifficulty:6,stuckCheck:false});
  assert.deepEqual(edgeDeparture({family:"car",off:2,before:1,speed:30}),{positions:4,falls:false,hazards:1,hazardDifficulty:6,stuckCheck:false});
  // Falling ends the hazards, however many positions went off in that move.
  assert.deepEqual(edgeDeparture({family:"car",off:3,before:2,speed:30}),{positions:4,falls:true,hazards:0,hazardDifficulty:6,stuckCheck:false});
  assert.equal(edgeDeparture({family:"car",off:4,speed:30}).hazards,0);
  // A position already off is not counted again.
  assert.equal(edgeDeparture({family:"car",off:2,before:2,speed:30}).hazards,0);
  // A trike falls with its second position.
  assert.deepEqual(edgeDeparture({family:"trike",off:1,speed:30}),{positions:3,falls:false,hazards:1,hazardDifficulty:6,stuckCheck:false});
  assert.equal(edgeDeparture({family:"trike",off:2,speed:30}).falls,true);
  // A cycle has only two positions: it falls when both are off, and takes no hazard for the first.
  assert.deepEqual(edgeDeparture({family:"cycle",off:1,speed:30}),{positions:2,falls:false,hazards:0,hazardDifficulty:6,stuckCheck:false});
  assert.deepEqual(edgeDeparture({family:"cycle",off:2,speed:30}),{positions:2,falls:true,hazards:0,hazardDifficulty:6,stuckCheck:false});
  assert.equal(edgeDeparture({family:"car",off:0,speed:30}).hazards,0);
  // Creeping over at 2.5 mph: an even chance of stopping on the edge. At 5 mph it falls.
  assert.equal(edgeDeparture({family:"car",off:3,speed:2.5}).stuckCheck,true);
  assert.equal(edgeDeparture({family:"car",off:3,speed:5}).stuckCheck,false);
  assert.equal(edgeDeparture({family:"car",off:2,speed:2.5}).stuckCheck,false);
  assert.throws(()=>edgeDeparture({family:"car",off:5,speed:30}),/Wheel positions/);
  assert.throws(()=>edgeDeparture({family:"car",off:1,before:5,speed:30}),/already off/);
  assert.throws(()=>wheelPositions("boat"),/vehicle family/);
});

test("long ramps: the chart's speed change at the start of every fifth phase after the first five",()=>{
  assert.deepEqual([1,5,6,10,11,16].map(phase=>rampSpeedChange({angle:30,phase})),[0,0,-10,-10,-20,-30]);
  assert.equal(rampSpeedChange({angle:15,phase:6,uphill:false}),5);
  assert.equal(rampSpeedChange({angle:75,phase:6}),-22.5);
  assert.equal(rampSpeedChange({angle:90,phase:6}),null);
});
