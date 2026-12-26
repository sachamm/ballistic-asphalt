// SPDX-License-Identifier: GPL-3.0-only
// Jumps in play under the optional rule set from Uncle Albert's Catalog From Hell, pp. 150-154 (#37). Classic's jump
// stays the default; a jump keeps the rules it took off under.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {catalogAltitude,catalogLanding,catalogLandingDue,catalogMove,catalogTakeoff,readCatalogFlight} from "../module/rules/catalog-airborne.mjs";
import {airborneRemaining,flightAtSpeed,flightComplete,readAirborne} from "../module/rules/airborne.mjs";
import {jumpTravel} from "../module/rules/fall-contact.mjs";
import {registerCatalogJumps,jumpRules} from "../module/services/catalog-jumps.mjs";
import {airborneSummary} from "../module/sheets/airborne-status.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {catalogApex} from "../module/rules/catalog-airborne.mjs";
import {collisionRegionSources} from "../module/services/terrain-regions.mjs";
beforeEach(resetGameplay);

const CATALOG="catalog-from-hell-1992",corners=["front-left","front-right","rear-left","rear-right"],at={turn:1,phase:1};
const rules=({allowed=true,on=true}={})=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===`publication-${CATALOG}`?allowed:key==="catalogJumps"?on:get(scope,key);};
async function car({speed=60,handling=3,others=()=>{}}={}) {
  const pilot=driver("Pilot"),vehicleRecord=vehicle("Jumper",pilot);
  vehicleRecord.system.tires=corners.map((corner,index)=>({label:`Tire ${index+1}`,corner,value:9,max:9,missing:false,wheelLost:false}));
  game.actors.push(pilot,vehicleRecord);const counter=token(vehicleRecord,0,800,0);others();canvas.scene=scene;await command("start");
  Object.assign(vehicleRecord.system,{speed,handling});
  return {vehicleRecord,pilot,counter};
}
function scriptDice(values) {
  const formulas=[],queue=[...values];
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){if(!queue.length)throw Error(`Unscripted roll ${this.formula}`);const value=queue.shift();this.total=value;const count=Number(/^(\d+)d6/.exec(this.formula)?.[1]??1),each=Math.floor(value/count);this.dice=[{results:Array.from({length:count},(_,index)=>({result:each+(index<value-each*count?1:0),active:true}))}];return this;}};
  return {formulas,remaining:()=>queue.length};
}
const straight=(counter,distance=1)=>({tokenUuid:counter.uuid,kind:"straight",distance});
// Flies every phase's inch up to and including the landing phase.
async function fly(vehicleRecord,counter,phases) {
  let last;
  for(let phase=1;phase<=phases;phase++){last=await command("move",vehicleRecord,straight(counter));if(phase<phases)await command("next");}
  return last;
}

test("a flight record follows the page's worked jump: 60 mph off a 30 degree ramp",()=>{
  const record=catalogTakeoff({speed:60,angle:30,at});
  assert.deepEqual(record,{kind:"jump",rules:CATALOG,angle:30,launchSpeed:60,speed:50,climb:0.75,drop:0,phases:15,downward:0.5,takeoff:at,expectedLanding:{turn:3,phase:5}});
  // Its height while it moves in each phase: what the phases before left it, back at its takeoff height after 15.
  assert.deepEqual(Array.from({length:16},(_,stamp)=>catalogAltitude(record,stamp)),[0,0.5,1,1.5,1.75,2,2.25,2.25,2.25,2.25,2,1.75,1.5,1,0.5,0]);
  assert.equal(catalogAltitude(record,2,true),1.5);
  // Landing on a ramp that slopes down 30 degrees: D2, 20 mph less 10 on the wheels, nothing with heavy-duty shocks.
  assert.deepEqual(catalogLanding(record,{slope:-30}),{pitch:-30,slope:-30,on:"wheels",difference:0,difficulty:2,collisionSpeed:10,dice:{count:1,modifier:-2}});
  assert.equal(catalogLanding(record,{slope:-30,heavyShocks:true}).collisionSpeed,0);
  // On level ground its pitch is 30 degrees off: D2 more. Up a 30 degree slope it lands on its leading end.
  assert.deepEqual([catalogLanding(record).difficulty,catalogLanding(record).on],[4,"wheels"]);
  assert.deepEqual([catalogLanding(record,{slope:30}).on,catalogLanding(record,{slope:30}).collisionSpeed],["leadingSide",20]);
  assert.equal(catalogLanding(record,{askew:true}).difficulty,7);
  assert.equal(catalogLanding(record,{water:true}).collisionSpeed,10);
  assert.throws(()=>catalogLanding(record,{slope:20}),/landing slope/);
});

test("a flight is timed by phases: straight moves until its landing phase is over, and the landing waits for that phase's movement",()=>{
  const record=catalogTakeoff({speed:60,angle:30,at}),last=14;
  assert.equal(catalogMove(record,{kind:"straight"},last),record);
  assert.throws(()=>catalogMove(record,{kind:"bend"},3),/cannot maneuver/);
  assert.throws(()=>catalogMove(record,{kind:"straight"},last+1),/has come down/);
  assert.equal(catalogLandingDue(record,{stamp:last,moved:false}),false);
  assert.equal(catalogLandingDue(record,{stamp:last,moved:true}),true);
  assert.equal(catalogLandingDue(record,{stamp:last+1}),true);
  // The shared flight helpers leave it alone: no set distance, and a hit in the air does not change when it lands.
  assert.equal(flightAtSpeed(record,20),record);assert.equal(airborneRemaining(record),Infinity);
  assert.deepEqual([flightComplete(record,last),flightComplete(record,last+1)],[false,true]);
  const travel=jumpTravel([{x:0,y:0,rotation:0},{x:0,y:1,rotation:0}],{...record,drop:2},1,3);
  assert.deepEqual([travel.ground,travel.fall.dropFeet,travel.fall.feetAt(0),travel.fall.feetAt(1)],[null,30,52.5,52.5]);
});

test("a jump onto higher ground is measured from the height it took off at until it lands",async()=>{
  // 120 mph off a 45 degree ramp rises an inch and a half in each of its first phases; it lands 2 inches up.
  const record=catalogTakeoff({speed:120,angle:45,at,drop:-2});
  assert.deepEqual([catalogAltitude(record,0),catalogAltitude(record,0,true),catalogAltitude(record,1,true)],[0,1.5,3]);
  // Landed: it stands on that ground, two inches above where it took off.
  assert.equal(catalogAltitude(record,record.phases),2);assert.equal(catalogAltitude(record,record.phases-1,true),2);
  const travel=jumpTravel([{x:0,y:0,rotation:0},{x:0,y:1,rotation:0}],record,1,1);
  assert.deepEqual([travel.fall.dropFeet,travel.fall.feetAt(0.5)],[0,22.5]);
  // In play: one standing at the takeoff height in its first inch is in the way, not flown over.
  rules();
  const park=()=>{const other=driver("Other"),parked=vehicle("Parked",other);game.actors.push(other,parked);token(parked,0,700,0);};
  const {vehicleRecord,counter}=await car({speed:120,others:park});
  assert.match(await command("jumpTakeoff",vehicleRecord,{angle:45,drop:"-2"}),/onto ground 2" above the ramp top/);
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/Parked/);
});

test("a 45 degree ramp leaves a speed between the usual steps, and the jump still flies and lands",async()=>{
  rules();
  const {vehicleRecord,counter}=await car({speed:50});
  assert.match(await command("jumpTakeoff",vehicleRecord,{angle:45}),/The ramp leaves it 37\.5 mph and a climb of 0\.875" a phase, pitched up 45 degrees/);
  assert.equal(vehicleRecord.system.speed,37.5);
  const phases=vehicleRecord.system.turnState.airborne.phases;let flown=0;
  // It moves what 37.5 mph gives in each phase, a part inch in one of them, and none in another.
  for(let phase=1;phase<=phases;phase++) {
    for(const distance of [1,0.75,0.5,0.25]){try{await command("move",vehicleRecord,straight(counter,distance));flown+=distance;break;}catch(error){if(!/insufficient movement|Distance/.test(error.message))throw error;}}
    if(phase<phases)await command("next");
  }
  assert.ok(flown>=3.75*Math.floor(phases/5),`${flown}" in ${phases} phases`);assert.equal(counter.y,800-flown*100);
  scriptDice([6,1,1,1,1,3,7,3,3,3]);
  assert.match(await command("jumpLanding",vehicleRecord,{}),/lands its Catalog from Hell \(1992\) jump from a 45 degree ramp/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);assert.equal(vehicleRecord.system.speed,37.5);
});

test("takeoff numbers: a drop lengthens the flight, a slow hop barely leaves, and what cannot fly is refused",()=>{
  // 10 mph off a 45 degree ramp: one step of speed, so 3/8 inch of climb and 7.5 mph in the air.
  const hop=catalogTakeoff({speed:-10,angle:45,at,drop:1});
  assert.deepEqual([hop.launchSpeed,hop.speed,hop.climb,hop.phases,hop.downward],[10,7.5,0.375,9,0.375]);
  assert.equal(catalogTakeoff({speed:60,angle:30,at,drop:2}).phases,18);
  assert.equal(catalogTakeoff({speed:40,angle:90,at}).speed,0);
  assert.throws(()=>catalogTakeoff({speed:60,angle:20,at}),/15, 30 or 45 degrees.*20 degrees is none of them/);
  assert.throws(()=>catalogTakeoff({speed:0,angle:30,at}),/stationary/);
  assert.throws(()=>catalogTakeoff({speed:60,angle:30,at,drop:-3}),/never reaches ground 3" above its takeoff.*face/);
  assert.throws(()=>catalogTakeoff({speed:60,angle:30,at,drop:101}),/Landing ground below the takeoff/);
});

test("a saved flight is read strictly, and a Classic record is still read as Classic",()=>{
  const record={...catalogTakeoff({speed:60,angle:30,at}),id:"flight",counter:"Scene.s.Token.t"};
  assert.equal(readAirborne(record),record);assert.equal(readCatalogFlight(catalogTakeoff({speed:60,angle:30,at})).phases,15);
  for(const broken of [{...record,phases:14},{...record,speed:60},{...record,rules:"other"},{...record,extra:1},{...record,id:""},{...record,drop:-3},{...record,takeoff:{turn:0,phase:1}}])assert.throws(()=>readAirborne(broken),/unsupported/);
  const classic={kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:0,takeoff:at};
  assert.equal(readAirborne(classic),classic);assert.equal(airborneRemaining(classic),2);
  assert.match(airborneSummary(record),/In flight under the Catalog from Hell jump rules: left a 30 degree ramp at 60 mph in turn 1, phase 1, climbing 0\.75" a phase\. It comes down at the end of turn 3, phase 5, after its movement in that phase, falling 0\.5" a phase; the GM resolves the landing then\./);
  assert.match(airborneSummary({...catalogTakeoff({speed:60,angle:30,at,drop:2})}),/onto ground 2" below the ramp top/);
});

test("the switch is off by default, listed only while the book is allowed, and needs both to change the rules",()=>{
  const registered=[];game.settings.register=(scope,key,data)=>registered.push({scope,key,...data});
  registerCatalogJumps(()=>{});rules({allowed:true,on:false});registerCatalogJumps(()=>{});
  assert.deepEqual(registered.map(entry=>[entry.key,entry.scope,entry.config,entry.type,entry.default]),[["catalogJumps","world",false,Boolean,false],["catalogJumps","world",true,Boolean,false]]);
  assert.match(registered[0].name,/Jumps and falls from Catalog from Hell \(1992\) \(optional rule\)/);
  assert.match(registered[0].hint,/pp\. 150-154.*more than half its wheel positions are off.*A jump or fall already under way finishes under the rules it began with\./);
  assert.equal(jumpRules(),"classic");
  resetGameplay();rules({allowed:false,on:true});assert.equal(jumpRules(),"classic");
  resetGameplay();rules();assert.equal(jumpRules(),CATALOG);
  resetGameplay();assert.equal(jumpRules(),"classic");
});

test("with the rule set off, or its book not allowed, a jump is Classic's",async()=>{
  for(const world of [null,{allowed:false,on:true},{allowed:true,on:false}]) {
    resetGameplay();if(world)rules(world);
    const {vehicleRecord}=await car({speed:40});
    assert.match(await command("jumpTakeoff",vehicleRecord,{angle:30}),/30 ft \(2"\) of flight/);
    assert.equal(vehicleRecord.system.turnState.airborne.rules,undefined);assert.equal(vehicleRecord.system.speed,40);
  }
});

test("a Catalog jump in play: the ramp takes speed, it flies by phases, and the landing queues its damage and rolls its hazard",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  const report=await command("jumpTakeoff",vehicleRecord,{angle:30});
  assert.match(report,/takes off from a 30 degree ramp at 60 mph under the Catalog from Hell \(1992\) jump rules\. The ramp leaves it 50 mph and a climb of 0\.75" a phase, pitched up 30 degrees\. It comes down at the end of turn 3, phase 5, falling 0\.5" a phase\./);
  assert.equal(vehicleRecord.system.speed,50);
  assert.deepEqual(vehicleRecord.system.turnState.airborne,{...catalogTakeoff({speed:60,angle:30,at}),id:"duel",counter:counter.uuid});

  await assert.rejects(command("speed",vehicleRecord,{speed:40}),/cannot accelerate or decelerate/);
  await assert.rejects(command("move",vehicleRecord,{tokenUuid:counter.uuid,kind:"bend",distance:1,angle:15}),/cannot maneuver/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/already in flight/);
  await assert.rejects(command("jumpLanding",vehicleRecord,{}),/still in flight: it comes down at the end of turn 3, phase 5, after its movement in that phase/);

  assert.match(await command("move",vehicleRecord,straight(counter)),/in flight, 7\.5 ft above the ground it will land on after this phase's climb or fall; it comes down at the end of turn 3, phase 5/);
  await command("next");
  for(let phase=2;phase<15;phase++){await command("move",vehicleRecord,straight(counter));await command("next");}
  assert.deepEqual([saved.turn,saved.phase],[3,5]);
  // The landing phase: not before its movement.
  await assert.rejects(command("jumpLanding",vehicleRecord,{}),/still in flight/);
  assert.match(await command("move",vehicleRecord,straight(counter)),/the jump comes down at the end of this phase; the GM resolves the landing/);
  assert.equal(counter.y,800-15*100);

  // 10 mph on the wheels is 1d6-2; a midsize weighs two thirds. 5 becomes 3: none each, and three odd points.
  const dice=scriptDice([5,2,3,3]);
  const landing=await command("jumpLanding",vehicleRecord,{landingSlope:"0",angle:45,slope:"upward"});
  assert.match(landing,/lands its Catalog from Hell \(1992\) jump from a 30 degree ramp, falling 0\.5" a phase, pitched 30 degrees down onto level ground \(30 degrees apart\): on its wheels; landing collision at 10 mph: 1d6-2 \[5\] = 5, x0\.67 for its weight = 3; divided among the wheel positions: front-left 0, front-right 1, rear-left 2, rear-right 0; odd points to positions picked at random \(1d4\) 2, 3, 3; landing hazard D4: handling -1; no control roll required; damage queued for phase end/);
  assert.deepEqual(dice.formulas,["1d6-2","1d4","1d4","1d4"]);assert.equal(dice.remaining(),0);
  assert.deepEqual(saved.pending.map(({tire,amount,cause,fall,controlAmount})=>({tire,amount,cause,fall,controlAmount})),[{tire:1,amount:1,cause:"fall",fall:"duel",controlAmount:0},{tire:2,amount:2,cause:"fall",fall:"duel",controlAmount:0}]);
  assert.equal(vehicleRecord.system.turnState.airborne,null);assert.equal(vehicleRecord.system.handling,-1);assert.equal(vehicleRecord.system.speed,50);
  // It has landed: nothing is left to resolve, and it drives on.
  await assert.rejects(command("jumpLanding",vehicleRecord,{flight:"duel"}),/record the takeoff or the fall first/);
});

test("a landing that was rolled but not finished is finished from what was saved: nothing is rolled or queued twice",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});await fly(vehicleRecord,counter,15);
  const dice=scriptDice([5,2,3,3]),update=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async()=>{throw new Error("refused");};
  await assert.rejects(command("jumpLanding",vehicleRecord,{}),/The flight record could not be removed and the landing's control result was not applied; resolve the landing again \(nothing is rolled or queued twice\)/);
  assert.equal(saved.pending.length,2);assert.equal(vehicleRecord.system.turnState.airborne.id,"duel");assert.equal(vehicleRecord.system.handling,3);
  vehicleRecord.update=update;
  const again=await command("jumpLanding",vehicleRecord,{});
  assert.match(again,/this landing was already rolled and its damage queued; only its flight record remains to be cleared, with the landing as rolled \(landing collision at 10 mph/);
  assert.equal(dice.remaining(),0);assert.equal(saved.pending.length,2);
  assert.equal(vehicleRecord.system.turnState.airborne,null);assert.equal(vehicleRecord.system.handling,-1);
});

test("a jump keeps the rules it took off under when the GM changes the setting in mid-air",async()=>{
  const classic=await car({speed:40});
  await command("jumpTakeoff",classic.vehicleRecord,{angle:30});
  rules();
  await command("move",classic.vehicleRecord,straight(classic.counter));await command("next");
  assert.match(await command("move",classic.vehicleRecord,straight(classic.counter)),/jump distance complete/);
  scriptDice([4,4,4,4]);
  assert.match(await command("jumpLanding",classic.vehicleRecord,{slope:"level"}),/jump landing from a 30 degree ramp at 40 mph, 30 ft \(2"\) of flight, level landing; tire checks/);

  resetGameplay();rules();
  const later=await car();
  await command("jumpTakeoff",later.vehicleRecord,{angle:30});
  rules({on:false});
  await assert.rejects(command("jumpLanding",later.vehicleRecord,{}),/still in flight: it comes down at the end of turn 3, phase 5/);
  await fly(later.vehicleRecord,later.counter,15);
  scriptDice([2,1]);
  assert.match(await command("jumpLanding",later.vehicleRecord,{landingSlope:"-30"}),/onto ground sloping 30 degrees down \(0 degrees apart\): on its wheels; landing collision at 10 mph: 1d6-2 \[2\] = 2, x0\.67 for its weight = 1; .*landing hazard D2: handling 1/);
});

test("with the rule set on, a landing needs a recorded takeoff, and the takeoff reads its ramp and its drop",async()=>{
  rules();
  const {vehicleRecord}=await car();
  await assert.rejects(command("jumpLanding",vehicleRecord,{angle:30,slope:"level"}),/With the Catalog from Hell \(1992\) jump rules on, a landing is worked out from its flight: record the takeoff or the fall first/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:20}),/20 degrees is none of them/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30,drop:"-3"}),/face of that ground/);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30,drop:"far"}),/Landing ground below the takeoff/);
  assert.equal(vehicleRecord.system.turnState.airborne??null,null);assert.equal(vehicleRecord.system.speed,60);
  assert.match(await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"2"}),/It comes down, onto ground 2" below the ramp top at the end of turn 4, phase 3, falling 0\.75" a phase/);
});

test("a takeoff that saves only in part is undone",async()=>{
  rules();
  const {vehicleRecord}=await car(),update=vehicleRecord.update.bind(vehicleRecord);
  // The record saves and the speed does not.
  vehicleRecord.update=async change=>{if("system.speed" in change&&change["system.turnState.airborne"]){const {"system.speed":_,...rest}=change;return update(rest);}return update(change);};
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/only partly saved and has been undone; the vehicle is not in flight/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);assert.equal(vehicleRecord.system.speed,60);
});

test("a long drop turns the nose down: it lands on its front, then its wheels, and its counter comes down with it",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();counter.elevation=60;
  await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"4"});
  await fly(vehicleRecord,counter,vehicleRecord.system.turnState.airborne.phases);
  // Falling an inch a phase (40 mph, with no wheels under it to take 10 off), pitched 60 degrees down onto level ground.
  const dice=scriptDice([9,3,7,3,3]);
  const landing=await command("jumpLanding",vehicleRecord,{});
  assert.match(landing,/falling 1" a phase, pitched 60 degrees down onto level ground \(60 degrees apart\): on its front, then down onto its wheels; landing collision at 40 mph: 3d6 \[3, 3, 3\] = 9, x0\.67 for its weight = 6; front 6; landing hazard D8: handling -5; 1d6 3, control target 4, lost/);
  assert.match(landing,/its counter is lowered from 60 ft to 0 ft elevation/);
  assert.deepEqual(saved.pending.map(({side,amount,collision})=>({side,amount,collision})),[{side:"front",amount:6,collision:true}]);
  assert.equal(counter.elevation,0);assert.deepEqual(dice.formulas.slice(0,2),["3d6","1d6"]);
  assert.equal(vehicleRecord.system.turnState.crash.kind,"spin");assert.equal(vehicleRecord.system.turnState.upsideDown,undefined);
});

test("reversing, a landing on the leading end is on the rear, and its damage is applied at phase end as a collision",async()=>{
  rules();
  const {vehicleRecord,counter}=await car({speed:-60});
  await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"4"});
  assert.equal(vehicleRecord.system.speed,-50);
  await fly(vehicleRecord,counter,vehicleRecord.system.turnState.airborne.phases);
  scriptDice([9,6]);vehicleRecord.system.handling=7;
  const landing=await command("jumpLanding",vehicleRecord,{});
  assert.match(landing,/on its rear, then down onto its wheels; .*rear 6;/);
  assert.deepEqual(saved.pending.map(({side,amount,collision})=>({side,amount,collision})),[{side:"rear",amount:6,collision:true}]);
  const before=vehicleRecord.system.armor.rear.value;
  scriptDice(Array(12).fill(3));await command("next");
  assert.equal(saved.pending.length,0);assert.equal(vehicleRecord.system.armor.rear.value,before-6);
});

test("the collision controls offer what a Catalog jump can reach: up to its highest phase and down to its landing ground",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  const seen=[];scene.regions.push(...[["Low",0,10],["High",25,30],["Above",40,50],["Below",-20,-5],["Deep",-45,-35]].map(([name,bottom,top])=>({id:name,name,elevation:{bottom,top},shapes:[],flags:{},toObject(){return {_id:name,name,shapes:[],elevation:{bottom,top},flags:{}};}})));
  await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"2"});
  assert.equal(catalogApex(vehicleRecord.system.turnState.airborne),2.25);
  const names=collisionRegionSources(scene,counter).map(source=>source.name);
  for(const name of ["High","Below"])assert.ok(names.includes(name),`${name} in ${names}`);
  for(const name of ["Above","Deep"])assert.ok(!names.includes(name),`${name} not in ${names}`);
  assert.ok(seen);
});

test("past 60 degrees it goes over onto its top: sideswipe damage, upside down, and control lost on crash table 1",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"8"});
  const phases=vehicleRecord.system.turnState.airborne.phases;
  await fly(vehicleRecord,counter,phases);
  const dice=scriptDice([9,3,7,3,3]);
  const landing=await command("jumpLanding",vehicleRecord,{});
  assert.match(landing,/falling 1\.25" a phase, pitched 75 degrees down onto level ground \(75 degrees apart\): on its front, then over onto its top; landing collision at 50 mph: 5d6 \[2, 2, 2, 2, 1\] = 9, x0\.67 for its weight = 6; front 6; sideswipe onto its top at 50 mph: 1d6-1 \[3\] = 3, x0\.67 for its weight = 2; top 2; upside down; landing hazard D10: control lost; no control die; crash table 1 at D10, 50 mph/);
  assert.match(landing,/the crash goes on from its top; the GM clears the upside-down mark if the crash rights it/);
  assert.deepEqual(saved.pending.map(({side,amount})=>({side,amount})),[{side:"front",amount:6},{side:"top",amount:2}]);
  assert.equal(vehicleRecord.system.turnState.upsideDown,true);assert.ok(vehicleRecord.system.turnState.crash);assert.equal(dice.remaining(),0);
});

test("a position with no wheel left passes its share to the underbody, and so does what a tire cannot take",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30,drop:"1"});
  await fly(vehicleRecord,counter,vehicleRecord.system.turnState.airborne.phases);
  Object.assign(vehicleRecord.system.tires[0],{value:0,wheelLost:true});vehicleRecord.system.tires[1].value=1;
  scriptDice([12,3]);
  const landing=await command("jumpLanding",vehicleRecord,{});
  assert.match(landing,/= 8; divided among the wheel positions: front-left 2 \(no wheel left: to the underbody\), front-right 2 \(1 on to the underbody\), rear-left 2, rear-right 2; underbody 3;/);
  assert.deepEqual(saved.pending.map(({tire,side,amount})=>({tire,side,amount})),[{tire:1,side:undefined,amount:1},{tire:2,side:undefined,amount:2},{tire:3,side:undefined,amount:2},{tire:undefined,side:"underbody",amount:3}]);
});

test("a jump passes over what stands under it while it is high, and meets what stands at its own height",async()=>{
  rules();
  let parked;
  const park=y=>()=>{const other=driver("Other"),record=vehicle("Parked",other);game.actors.push(other,record);parked=token(record,0,y,0);};
  // 26 ft up in its fifth phase: a parked car there is flown over.
  const high=await car({others:park(300)});
  await command("jumpTakeoff",high.vehicleRecord,{angle:30});
  for(let phase=1;phase<=6;phase++){assert.doesNotMatch(await command("move",high.vehicleRecord,straight(high.counter)),/Parked/);await command("next");}
  assert.equal(high.counter.y,200);
  // Its first inch is flown at the height it took off at: one standing there is in the way.
  resetGameplay();rules();
  const low=await car({others:park(700)});
  await command("jumpTakeoff",low.vehicleRecord,{angle:30});
  await assert.rejects(command("move",low.vehicleRecord,straight(low.counter)),/Parked/);
  assert.ok(parked);
});

test("the sheet offers the Catalog controls, and its payloads carry the drop and the landing slope",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if jumpCatalog\}\}.*data-input="jumpDrop".*data-input="jumpLandingSlope".*Uncle Albert's Catalog from Hell, pp\. 150-154.*\{\{else\}\}\{\{#if gm\}\}.*data-input="jumpSlope"/s);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/\{drop:input\.value\}/);assert.match(sheet,/\{landingSlope:input\.value\}/);
});

test("a hazard met in the air is not rolled then: its difficulty is kept and added to the landing's single hazard",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const usual=globalThis.Roll,dice=scriptDice([]);
  // Two hazards in the air: no die, handling untouched, the total kept with the flight.
  assert.match(await command("hazard",vehicleRecord,{difficulty:2}),/D2 hazard taken in the air: no control roll now; it is added to the landing's hazard \(D2 from the air so far\)/);
  assert.match(await command("hazard",vehicleRecord,{difficulty:3}),/D3 hazard taken in the air.*\(D5 from the air so far\)/);
  assert.deepEqual([vehicleRecord.system.handling,vehicleRecord.system.turnState.airDifficulty,dice.formulas],[3,{flight:"duel",total:5},[]]);
  assert.match(airborneSummary(vehicleRecord.system.turnState.airborne,50,vehicleRecord.system.turnState.airDifficulty),/Hazards taken in the air so far: D5, added to the landing's hazard\.$/);
  // A total kept for another flight does not count.
  assert.doesNotMatch(airborneSummary(vehicleRecord.system.turnState.airborne,50,{flight:"other",total:5}),/so far/);
  globalThis.Roll=usual;await fly(vehicleRecord,counter,15);
  // The landing's own D4 (falling half an inch, pitched 30 degrees off) and the D5 from the air: one D9 hazard.
  scriptDice([5,2,3,3,6,7]);
  const landing=await command("jumpLanding",vehicleRecord,{landingSlope:"0"});
  assert.match(landing,/landing hazard D9 \(D5 of it taken in the air\): handling -6; /);
  assert.deepEqual([vehicleRecord.system.turnState.airborne,vehicleRecord.system.turnState.airDifficulty??null],[null,null]);
  // On the ground again a hazard is rolled as always.
  scriptDice([6,6,6]);
  assert.doesNotMatch(await command("hazard",vehicleRecord,{difficulty:1}),/taken in the air/);
});

test("a Classic jump, and a Classic fall, still roll a hazard met in the air when it happens",async()=>{
  const {vehicleRecord}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  scriptDice([6,6,6]);
  assert.match(await command("hazard",vehicleRecord,{difficulty:2}),/handling 1/);
  assert.equal(vehicleRecord.system.turnState.airDifficulty??null,null);
});

test("a queued hit's hazard in the air is kept once, also when its write fails the first time",async()=>{
  rules();
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});await command("move",vehicleRecord,straight(counter));
  saved.pending.push({actorUuid:vehicleRecord.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  const original=vehicleRecord.update.bind(vehicleRecord);let armed=true;
  vehicleRecord.update=async update=>{if(armed&&"system.turnState.airDifficulty" in update){armed=false;throw new Error("socket lost");}return original(update);};
  const armor=vehicleRecord.system.armor.front.value;
  await assert.rejects(command("next"),/socket lost/);
  assert.deepEqual([vehicleRecord.system.armor.front.value,vehicleRecord.system.turnState.airDifficulty??null,saved.pending.length],[armor-3,null,1]);
  const report=await command("next");
  assert.match(report,/D1 hazard taken in the air: no control roll now/);
  assert.deepEqual([vehicleRecord.system.armor.front.value,vehicleRecord.system.turnState.airDifficulty,vehicleRecord.system.handling,saved.pending.length],[armor-3,{flight:"duel",total:1},3,0]);
});
