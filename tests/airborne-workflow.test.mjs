// SPDX-License-Identifier: GPL-3.0-only
// Saved-workflow checks for a recorded jump flight (Classic pp. 15-16).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute,phaseKey} from "../module/services/gameplay.mjs";
import {setRuleset,resetGameplay,driver,vehicle,token,command,scene,saved,owner,gun,RegionDocument,roadDrawing} from "./support/gameplay-fixture.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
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
  globalThis.Roll=class{constructor(formula){this.formula=formula;formulas.push(formula);}async evaluate(){if(!queue.length)throw Error(`Unscripted roll ${this.formula}`);const value=queue.shift();this.total=value;const count=Number(/^(\d+)d/.exec(this.formula)?.[1]??1),dice=count===2?[Math.ceil(value/2),Math.floor(value/2)]:[value];this.dice=[{results:dice.map(result=>({result,active:true}))}];return this;}};
  return {formulas,remaining:()=>queue.length};
}
const straight=(counter,distance=1)=>({tokenUuid:counter.uuid,kind:"straight",distance});

test("a recorded 40 mph jump flies two phases, blocks in-flight actions and lands with the recorded ramp",async()=>{
  const {vehicleRecord,counter}=await car();
  const report=await command("jumpTakeoff",vehicleRecord,{angle:30});
  assert.match(report,/30 ft \(2"\) of flight, ending in turn 1, phase 2/);
  assert.deepEqual(vehicleRecord.system.turnState.airborne,{kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:0,takeoff:{turn:1,phase:1},expectedLanding:{turn:1,phase:2},id:"duel",counter:counter.uuid});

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

test("a grounded vehicle moves under a counter in flight",async()=>{
  const flyerPilot=driver("Flyer pilot"),flyer=vehicle("Flyer",flyerPilot),groundPilot=driver("Ground driver"),ground=vehicle("Ground car",groundPilot);
  game.actors.push(flyerPilot,flyer,groundPilot,ground);
  const flyerCounter=token(flyer,0,800,0),groundCounter=token(ground,0,950,0);canvas.scene=scene;
  await command("start");Object.assign(flyer.system,{speed:60,handling:3});Object.assign(ground.system,{speed:30,handling:3});
  // A 4" jump from a 30 degree ramp is 8.7 ft up at its middle: higher than a 3 ft car (#37).
  await command("jumpTakeoff",flyer,{angle:30});
  await command("move",flyer,straight(flyerCounter,2));
  assert.match(await command("move",ground,straight(groundCounter)),/moved 1 inches/);
  // Phases 3 and 5 are the ground car's next phases with movement; the GM waives the flyer's movement so the
  // ground car may move. Its third 1" move ends under the flyer's counter.
  for(const phase of [2,3,4,5]) {
    await command("next");assert.equal(saved.phase,phase);await command("skipMovement",flyer);
    if(phase%2)assert.match(await command("move",ground,straight(groundCounter)),/moved 1 inches/);
  }
  assert.equal(groundCounter.y,650);assert.equal(flyerCounter.y,600);
  // Once the flyer has landed, its counter blocks ground movement again.
  flyer.system.turnState.airborne=null;
  await command("next");await command("skipMovement",flyer);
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
  for(const target of [update=>"system.turnState.airborne.landing" in update,update=>update["system.turnState.airborne"]===null]) {
    resetGameplay();
    const vehicleRecord=await landedFlight();let hit=false;
    const matches=update=>{const found=target(update);hit||=found;return found;};
    const restore=failUpdates(vehicleRecord,matches,{saved:true});
    const dice=scriptDice([1,4,4,4]);
    assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard D/);
    restore();
    assert.equal(dice.remaining(),0);assert.ok(hit,"the injected failure happened");
    assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);
    assert.equal(vehicleRecord.system.turnState.airborne,null);
  }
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
  scriptDice([4,4,4,4,4,6,6,6,6,6,6]);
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

test("a cancelled or rejected landing write applies nothing, and a retry replays the saved dice once",async()=>{
  for(const failure of [{cancel:true},{}]) {
    resetGameplay();
    const vehicleRecord=await landedFlight();
    const restore=failUpdates(vehicleRecord,update=>update["system.turnState.airborne"]===null,failure);
    scriptDice([1,4,4,4]);
    await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/The landing was not saved.*nothing was applied\. Resolve the landing again; it uses the saved rolls/);
    assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);assert.equal(vehicleRecord.system.handling,3);
    assert.deepEqual(vehicleRecord.system.turnState.airborne.landing.dice.map(roll=>roll.total),[1,4,4,4]);
    // Still in flight until the landing is applied.
    await assert.rejects(command("speed",vehicleRecord,{speed:30}),/cannot accelerate or decelerate/);
    restore();const dice=scriptDice([]);
    assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/resuming the jump landing from a 42 degree ramp at 60 mph.*landing hazard D2/);
    assert.equal(dice.formulas.length,0);
    assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);assert.equal(vehicleRecord.system.turnState.airborne,null);
  }
});

test("a landing write saved before it threw counts as landed",async()=>{
  const vehicleRecord=await landedFlight();
  failUpdates(vehicleRecord,update=>update["system.turnState.airborne"]===null,{saved:true});
  scriptDice([1,4,4,4]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard D2/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9]);assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a vehicle changed since its landing was rolled stops for the GM without writes",async()=>{
  for(const change of [record=>{record.system.tires[1].value=5;},record=>{record.system.handling=0;},record=>{record.system.turnState.crash={kind:"skid",total:3};}]) {
    resetGameplay();
    const vehicleRecord=await landedFlight();
    const restore=failUpdates(vehicleRecord,update=>update["system.turnState.airborne"]===null);
    scriptDice([1,4,4,4]);
    await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/not saved/);
    restore();change(vehicleRecord);
    const before=structuredClone(vehicleRecord.system);scriptDice([]);
    await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/changed since this landing was rolled; nothing was applied/);
    assert.deepEqual(vehicleRecord.system,before);
  }
});

test("a landing a hook only partly saved is reported for review, never repeated",async()=>{
  const vehicleRecord=await landedFlight(),original=vehicleRecord.update.bind(vehicleRecord);
  // The effects are saved but the record's removal is dropped.
  vehicleRecord.update=async update=>{if(update["system.turnState.airborne"]===null){const {["system.turnState.airborne"]:dropped,...rest}=update;vehicleRecord.update=original;return original(rest);}return original(update);};
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/only partly saved.*resolving again stops until the vehicle matches them/);
  scriptDice([]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/changed since this landing was rolled/);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,9,9,9],"the tire damage is not applied twice");
  resetGameplay();
  // The record is removed but the tire damage is dropped.
  const second=await landedFlight(),write=second.update.bind(second);
  second.update=async update=>{if(update["system.turnState.airborne"]===null){const {["system.tires"]:dropped,...rest}=update;second.update=write;return write(rest);}return write(update);};
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",second,sheetPayload),/flight record was removed, but the landing effects were not all saved/);
});

test("a tire the landing destroys brings its tire-loss consequences in the same single write",async()=>{
  const vehicleRecord=await landedFlight(),writes=[],original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.system.tires[0].value=1;
  vehicleRecord.update=async update=>{writes.push(Object.keys(update));return original(update);};
  scriptDice([1,4,4,4,6,6,6,6,6,6,6,6]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.equal(vehicleRecord.system.tires[0].value,0);assert.equal(vehicleRecord.system.turnState.airborne,null);
  assert.match(report,/HC \d+; handling/);
  const landing=writes.filter(keys=>keys.includes("system.tires"));
  assert.equal(landing.length,1,report);assert.ok(landing[0].includes("system.turnState.airborne")&&landing[0].includes("system.handlingClass"));
});

test("a die that fails before the landing is saved leaves nothing saved, and a retry rolls afresh",async()=>{
  const {vehicleRecord}=await car({speed:60,handling:-6});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  // The control roll (1) fails, and the crash roll throws.
  let rolls=0;const queue=[4,4,4,4,1];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(rolls>=queue.length)throw new Error("Simulated crash-roll failure");this.total=queue[rolls++];this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/Simulated crash-roll failure/);
  assert.equal(vehicleRecord.system.handling,-6);assert.equal(vehicleRecord.system.turnState.crash??null,null);
  assert.equal(vehicleRecord.system.turnState.airborne.landing,undefined);
  scriptDice([4,4,4,4,4,6,6,6,6,6,6]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard D3: handling -6; 1d6 4, control target 5, lost/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("a wrapper editing the submitted landing in place can't make a partial landing read as done",async()=>{
  const vehicleRecord=await landedFlight(),original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{if(update["system.turnState.airborne"]===null){update["system.tires"]=update["system.tires"].map(tire=>({...tire,value:9}));vehicleRecord.update=original;}return original(update);};
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/flight record was removed, but the landing effects were not all saved/);
});

test("crash movement in flight passes over a grounded counter",async()=>{
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);
  // The grounded one is a compact, 3.75 ft tall, reached near the middle of the jump: a 40 mph jump from a
  // 30 degree ramp is 4.3 ft up there.
  b.system.design.body="compact";
  const t=token(a,0,400,0);token(b,0,210,0);canvas.scene=scene;await command("start");Object.assign(a.system,{speed:40,handling:3});
  await command("jumpTakeoff",a,{angle:30});
  a.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  // The skid is resolved: the counter moves on past the grounded one.
  await command("crash",a,{tokenUuid:t.uuid});
  assert.notEqual(t.y,400);
});

test("a flight replaced or removed while the landing is rolled is not landed",async()=>{
  for(const change of [record=>{record.system.turnState.airborne={...record.system.turnState.airborne,id:"replacement"};},record=>{record.system.turnState.airborne=null;}]) {
    resetGameplay();
    const vehicleRecord=await landedFlight(),dice=[1,4,4,4];let first=true;
    globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(first){first=false;change(vehicleRecord);}this.total=dice.shift();this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
    const before=JSON.stringify(vehicleRecord.system.tires);
    await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/flight changed during the landing/);
    assert.equal(JSON.stringify(vehicleRecord.system.tires),before);
  }
});

test("a takeoff or flight move a hook altered in place is not taken as saved",async()=>{
  const {vehicleRecord,counter}=await car(),original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{const record=update["system.turnState.airborne"];if(record){record.angle=15;vehicleRecord.update=original;}return original(update);};
  // The altered record is removed again.
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:30}),/saved other than requested and has been removed again; the vehicle is not in flight/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  // A progress write dropping the flight id: the counter does not move.
  const x=counter.x,y=counter.y;
  vehicleRecord.update=async update=>{const state=update["system.turnState"];const value=state?.value??state;if(value?.airborne){delete value.airborne.id;vehicleRecord.update=original;}return original(update);};
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/flight progress was (not|only partly) saved/);
  assert.deepEqual([counter.x,counter.y],[x,y]);
});

test("an adjusted flight move records movement as begun and touches no ground (road fields are not even read)",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const original=counter.update,drawings=Object.getOwnPropertyDescriptor(scene,"drawings");
  counter.update=async function(update,options){const result=await original.call(this,{...update,x:update.x+7},options);Object.defineProperty(scene,"drawings",{configurable:true,get(){throw new Error("Zones unavailable");}});return result;};
  try{const error=await command("move",vehicleRecord,straight(counter)).then(()=>null,caught=>caught);assert.match(error.message,/counter was saved at x 7.*the GM should reconcile/);assert.doesNotMatch(error.message,/Zones unavailable|road effects/);}
  finally{counter.update=original;if(drawings)Object.defineProperty(scene,"drawings",drawings);else delete scene.drawings;}
  assert.equal(saved.movementStarted,true);
});

test("a landing a hook saved only its fire penalty is reported as partly saved, not as nothing applied",async()=>{
  const {vehicleRecord}=await car({speed:60,handling:-6}),original=vehicleRecord.update.bind(vehicleRecord);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  vehicleRecord.system.turnState.firePenalty=0;
  vehicleRecord.update=async update=>{if(update["system.turnState.airborne"]===null&&"system.turnState.firePenalty" in update){vehicleRecord.update=original;return original({"system.turnState.firePenalty":update["system.turnState.firePenalty"]});}return original(update);};
  scriptDice([4,4,4,4,1,6,6,6,6,6,6,6]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/only partly saved/);
});

test("a cancelled crash-producing landing replays its saved crash dice once",async()=>{
  const {vehicleRecord}=await car({speed:60,handling:-6});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;
  const restore=failUpdates(vehicleRecord,update=>update["system.turnState.airborne"]===null,{cancel:true});
  const first=scriptDice([4,4,4,4,1,7,6,6,6,6,6,6]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/not saved.*uses the saved rolls/);
  const kept=vehicleRecord.system.turnState.airborne.landing.dice;
  assert.ok(kept.some(roll=>roll.formula==="2d6"&&roll.dice.length===2),"the crash dice are saved as two dice");
  restore();const replay=scriptDice([]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.equal(replay.formulas.length,0);assert.match(report,/lost/);
  assert.equal(vehicleRecord.system.turnState.airborne,null);assert.ok(vehicleRecord.system.turnState.crash);
  assert.ok(first.formulas.length>=6);
});

test("a flight is flown and landed by the counter it took off with",async()=>{
  const {vehicleRecord,counter}=await car({speed:60}),other=token(vehicleRecord,1000,700,90);
  await assert.rejects(command("jumpTakeoff",vehicleRecord,{angle:42}),/several counters; choose the one taking off/);
  await command("jumpTakeoff",vehicleRecord,{angle:42,tokenUuid:counter.uuid});
  await assert.rejects(command("move",vehicleRecord,straight(other)),/belongs to another of this vehicle's counters/);
  await command("move",vehicleRecord,straight(counter,2));
  scriptDice([4,4,4,4]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/landing hazard/);
});

test("tire-loss consequences of a landing use the takeoff speed, as the landing hazard does",async()=>{
  const vehicleRecord=await landedFlight();
  vehicleRecord.system.tires[0].value=1;vehicleRecord.system.speed=0;
  scriptDice([1,4,4,4,6,6,6,6,6,6,6,6]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  // At 60 mph a lost tire needs a control roll; at 0 mph it would not.
  assert.match(report,/front-left: handling -?\d+; 1d6 \d/);
});

test("rolls another request saved for the flight meanwhile are never overwritten",async()=>{
  const vehicleRecord=await landedFlight(),other={slope:"level",dice:[],facts:{tires:[]}};let first=true;const dice=[1,4,4,4];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(first){first=false;vehicleRecord.system.turnState.airborne={...vehicleRecord.system.turnState.airborne,landing:other};}this.total=dice.shift();this.dice=[{results:[{result:this.total,active:true}]}];return this;}};
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/Another request saved this flight's landing/);
  assert.deepEqual(vehicleRecord.system.turnState.airborne.landing,other);
});

// A valid 40 mph, 30 degree flight (2" in all) bound to the given counter, half flown.
const flightOf=counter=>({kind:"jump",angle:30,speed:40,feet:30,inches:2,flownInches:1,takeoff:{turn:1,phase:1},expectedLanding:{turn:1,phase:2},id:"set",counter:counter.uuid});

test("only the counter that took off is in flight: the vehicle's other counter still blocks grounded movement",async()=>{
  const flyerPilot=driver("Flyer pilot"),flyer=vehicle("Flyer",flyerPilot),groundPilot=driver("Ground driver"),ground=vehicle("Ground car",groundPilot);
  game.actors.push(flyerPilot,flyer,groundPilot,ground);
  const flying=token(flyer,600,800,0);token(flyer,0,800,0);const groundCounter=token(ground,0,850,0);canvas.scene=scene;
  await command("start");Object.assign(flyer.system,{speed:40,handling:3});Object.assign(ground.system,{speed:30,handling:3});
  await command("jumpTakeoff",flyer,{angle:30,tokenUuid:flying.uuid});
  await command("move",flyer,straight(flying));
  // The ground car's 1" move ends on the flyer's other, grounded counter.
  await assert.rejects(command("move",ground,straight(groundCounter)),/Movement contacts/);
});

test("a progress write a wrapper edits in place (movement spent and phase) is not taken as saved, so no extra movement is granted",async()=>{
  const {vehicleRecord,counter}=await car(),original=vehicleRecord.update.bind(vehicleRecord);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  const x=counter.x,y=counter.y,spent=vehicleRecord.system.turnState.spent??0;
  vehicleRecord.update=async update=>{const state=update["system.turnState"];const value=state?.value??state;if(value?.airborne){value.spent=0;value.phase="altered";vehicleRecord.update=original;}return original(update);};
  await assert.rejects(command("move",vehicleRecord,straight(counter)),/flight progress was (not|only partly) saved/);
  vehicleRecord.update=original;
  assert.deepEqual([counter.x,counter.y],[x,y]);assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);assert.equal(vehicleRecord.system.turnState.spent??0,spent);
});

test("landing rolls saved other than rolled (a die and its total altered together) are removed, never replayed",async()=>{
  const vehicleRecord=await landedFlight(),original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>{const landing=update["system.turnState.airborne.landing"];if(landing){const die=landing.dice[0];die.total=6;die.dice=[6];vehicleRecord.update=original;}return original(update);};
  scriptDice([1,4,4,4]);
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/saved other than rolled and have been removed again; no landing effect was applied/);
  vehicleRecord.update=original;
  assert.equal(vehicleRecord.system.turnState.airborne.landing,undefined);assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
  // The retry rolls afresh.
  scriptDice([1,1,1,1]);
  await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[8,8,8,8]);assert.equal(vehicleRecord.system.turnState.airborne,null);
});

test("crash travel in flight counts toward the jump distance and stops at its end",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));
  await command("next");
  vehicleRecord.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  await command("crash",vehicleRecord,{tokenUuid:counter.uuid});
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,2,"the crash travel is flown distance");
  vehicleRecord.system.turnState.crash={kind:"skid",total:0,distance:1,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1,controlled:true};
  await assert.rejects(command("crash",vehicleRecord,{tokenUuid:counter.uuid}),/jump distance is complete; the GM resolves the landing/);
  vehicleRecord.system.turnState.crash=null;
  scriptDice([4,4,4,4,4,4,4,4,4,4]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/jump landing/);
});

test("a grenade launcher fired from a vehicle in flight takes the airborne -2",async()=>{
  const toHit=async airborne=>{
    resetGameplay();
    const drv=driver("Gunner"),car=vehicle("Launcher car",drv);game.actors.push(drv,car);
    await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.grenadeLauncher)]);const launcher=car.items.find(item=>item.system.kind==="grenadeLauncher");
    const counter=token(car,0,500,0);canvas.scene=scene;
    await command("loadGrenadeLauncher",car,{itemId:launcher.id,rounds:["smoke:impact"]});
    await command("start");if(airborne)car.system.turnState.airborne=flightOf(counter);
    await command("fireGrenadeLauncher",car,{itemId:launcher.id,x:0.25,y:2});
    return saved.grenades[0].modifiers.other;
  };
  assert.equal(await toHit(true),await toHit(false)-2);
});

test("an area sweep from a vehicle in flight takes the airborne -2",async()=>{
  // The lowest 2d6 total hitting both pedestrians.
  const threshold=async airborne=>{
    for(let total=2;total<=12;total++) {
      resetGameplay();
      const drv=driver("Sweeper"),peds=[driver("P1"),driver("P2")],car=vehicle("Laser car",drv);
      for(const p of peds)Object.assign(p.system,{pedestrian:{pace:"stationary"},bodyArmor:{value:20,max:20}});
      car.system.power={value:50,max:50};
      await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}},structuredClone(PRESETS.laser)]);
      game.actors.push(drv,...peds,car);const counter=token(car,0,500,0),targets=peds.map((p,i)=>token(p,30*i,200,0).uuid);canvas.scene=scene;
      await command("start");if(airborne)car.system.turnState.airborne=flightOf(counter);
      globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?total:6;this.dice=[{results:[{result:this.total}]}];return this;}};
      if(/2\/2 hits/.test(await command("areaSweep",car,{itemId:car.items.find(item=>item.system.kind==="laser").id,targetUuids:targets})))return total;
    }
  };
  const grounded=await threshold(false);assert.ok(grounded<=10);assert.equal(await threshold(true),grounded+2);
});

for(const landed of [false,true])test(`grounded special-maneuver continuation ${landed?"is blocked by a counter that has landed":"passes under a counter in flight"}`,async()=>{
  const p=driver("Pilot"),a=vehicle("A",p),fp=driver("Flyer pilot"),f=vehicle("Flyer",fp);game.actors.push(p,a,fp,f);
  // The car on the ground is a compact, 3.75 ft tall: the flyer is 4.3 ft up at the middle of its jump.
  a.system.design.body="compact";
  const t=token(a,0,400,0),over=token(f,0,330,0);a.system.speed=30;canvas.scene=scene;
  await command("start");a.system.handling=10;f.system.speed=0;f.system.turnState.airborne=flightOf(over);
  await command("move",a,{kind:"bootlegger",angle:15,distance:1,tokenUuid:t.uuid});
  await command("next");await command("next");
  if(landed)f.system.turnState.airborne=null;
  if(landed)await assert.rejects(command("continueSpecial",a),/Movement contacts/);
  else{await command("continueSpecial",a);assert.equal(a.system.turnState.special,null);}
});

test("a vehicle in flight cannot even out after the maneuver it made before takeoff",async()=>{
  const p=driver("Pilot"),a=vehicle("Drifter",p);game.actors.push(p,a);const t=token(a,410,400,0);canvas.scene=scene;
  await command("start");Object.assign(a.system,{speed:50,handling:3});
  await command("move",a,{tokenUuid:t.uuid,kind:"drift",drift:0.25,distance:1});
  await command("jumpTakeoff",a,{angle:30});
  await assert.rejects(command("evenOut",a,{tokenUuid:t.uuid,dx:-1,dy:0}),/in flight cannot even out/);
  assert.equal(t.x,435);
});

test("road fields under the flight path are not touched; the ground where the vehicle lands is resolved with the landing",async()=>{
  const {vehicleRecord,counter}=await car();
  // Spikes on the first inch of the 2" flight, and spikes where it ends.
  roadDrawing({x:0,y:725,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"spikes",created:1,checked:[]}}}});
  roadDrawing({x:0,y:600,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{kind:"spikes",created:1,checked:[]}}}});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));await command("next");
  await command("move",vehicleRecord,straight(counter));
  assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
  scriptDice([4,4,4,4,1,1,1,1,1,1,1,1,1,1]);
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.match(report,/spikes/);
});

test("a skid resolved in flight keeps the takeoff speed",async()=>{
  const {vehicleRecord,counter}=await car();
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));await command("next");
  vehicleRecord.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:10,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  await command("crash",vehicleRecord,{tokenUuid:counter.uuid});
  assert.equal(vehicleRecord.system.speed,40,"no skid slowdown in flight");
  assert.equal(vehicleRecord.system.turnState.airborne.speed,40);assert.ok(vehicleRecord.system.turnState.airborne.flownInches>1);
});

for(const [kind,extra,effect] of [["debris",{},record=>assert.deepEqual(record.system.tires.map(tire=>tire.value),[8,8,8,8],"each tire takes its debris damage")],["water",{depthFeet:1},record=>assert.equal(record.system.handling,-1,"the water's D2 hazard follows the landing's D2")]])test(`a landing inside a ${kind} Region is a fresh entry: its entry effects apply`,async()=>{
  const {vehicleRecord,counter}=await car();
  // Covers only the landing spot (y 600).
  const region=new RegionDocument();region.name="Landing zone";region.documentName="Region";
  Object.assign(region.source,{name:"Landing zone",shapes:[{type:"rectangle",x:-50,y:560,width:200,height:180,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind,...extra}}}});
  scene.regions.push(region);
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));await command("next");
  const flown=await command("move",vehicleRecord,straight(counter));
  assert.doesNotMatch(flown,/Landing zone/);
  scriptDice(Array(24).fill(4));
  const report=await command("jumpLanding",vehicleRecord,sheetPayload);
  assert.match(report,new RegExp(`Landing zone \\(${kind}\\)`));effect(vehicleRecord);
});

test("a malformed flight record stops the phase advance before any phase-end write",async()=>{
  const {vehicleRecord}=await car();
  await command("skipMovement",vehicleRecord);
  // The queued hit must not apply.
  vehicleRecord.system.turnState.airborne={kind:"jump",angle:30};vehicleRecord.system.handling=0;
  saved.pending.push({actorUuid:vehicleRecord.uuid,weapon:true,side:"front",amount:3,travelHeading:0});
  const phase=saved.phase,speed=vehicleRecord.system.speed,armor=JSON.stringify(vehicleRecord.system.armor);
  await assert.rejects(command("next"),/Jumper's saved flight record is unsupported/);
  assert.equal(saved.phase,phase,"the phase did not advance");assert.equal(vehicleRecord.system.speed,speed);assert.equal(vehicleRecord.system.handling,0,"no phase-end write");assert.equal(JSON.stringify(vehicleRecord.system.armor),armor,"the queued hit did not apply");assert.equal(saved.pending.length,1);
});

test("a crash of a vehicle in flight is resolved only on the counter that took off",async()=>{
  const {vehicleRecord,counter}=await car(),other=token(vehicleRecord,600,800,0);
  await command("jumpTakeoff",vehicleRecord,{angle:30,tokenUuid:counter.uuid});
  vehicleRecord.system.turnState.crash={kind:"skid",total:0,distance:0.25,deceleration:10,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1};
  await assert.rejects(command("crash",vehicleRecord,{tokenUuid:other.uuid}),/belongs to another of this vehicle's counters/);
  assert.equal(vehicleRecord.system.speed,40);assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);
});

test("crash travel in flight confirms its writes: a counter that does not move restores the progress, a lost follow-up is reported",async()=>{
  const {vehicleRecord,counter}=await car(),skid=()=>({kind:"skid",total:0,distance:0.25,deceleration:0,tireDamage:"0",firePenalty:-3,followup:0,travelHeading:0,direction:1});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.crash=skid();
  const move=counter.update;counter.update=async()=>undefined;
  await assert.rejects(command("crash",vehicleRecord,{tokenUuid:counter.uuid}),/counter did not move.*flight progress was restored/);
  counter.update=move;
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,0);assert.equal(vehicleRecord.system.turnState.spent??0,0);assert.ok(vehicleRecord.system.turnState.crash);
  const original=vehicleRecord.update.bind(vehicleRecord);
  vehicleRecord.update=async update=>"system.speed" in update&&"system.turnState" in update?undefined:original(update);
  await assert.rejects(command("crash",vehicleRecord,{tokenUuid:counter.uuid}),/flight progress is saved, but its follow-up crash state was not; the GM sets/);
  vehicleRecord.update=original;
  assert.ok(vehicleRecord.system.turnState.airborne.flownInches>0);assert.equal(vehicleRecord.system.turnState.airborne.flownInches,vehicleRecord.system.turnState.spent,"the progress matches the counter's travel");
});

test("conditions changed in place during the landing control roll stop the landing for the GM",async()=>{
  const {vehicleRecord}=await car({speed:60,handling:1});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  vehicleRecord.system.turnState.airborne.flownInches=vehicleRecord.system.turnState.airborne.inches;vehicleRecord.system.conditions={weather:"dry"};
  let rolls=0;globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){if(++rolls===5)vehicleRecord.system.conditions.weather="ice";this.total=4;this.dice=[{results:[{result:4,active:true}]}];return this;}};
  await assert.rejects(command("jumpLanding",vehicleRecord,sheetPayload),/vehicle changed since this landing was rolled/);
  assert.ok(vehicleRecord.system.turnState.airborne,"still in flight");assert.deepEqual(vehicleRecord.system.tires.map(tire=>tire.value),[9,9,9,9]);
});

test("landing in the spike field it took off from is a fresh contact",async()=>{
  const {vehicleRecord,counter}=await car();
  roadDrawing({x:0,y:550,rotation:0,shape:{width:50,height:400},flags:{"ballistic-asphalt":{hazard:{kind:"spikes",created:1,checked:[vehicleRecord.uuid]}}}});
  await command("jumpTakeoff",vehicleRecord,{angle:30});
  await command("move",vehicleRecord,straight(counter));await command("next");await command("move",vehicleRecord,straight(counter));
  scriptDice([4,4,4,4,1,1,1,1,1,1,1,1,1,1]);
  assert.match(await command("jumpLanding",vehicleRecord,sheetPayload),/spikes/);
});

for(const [speed,angle,phase] of [[60,30,1],[40,15,8]])test(`Deluxe jump at phase ${phase} moves with the frozen clock`,async()=>{
  resetGameplay({ruleset:"deluxe-1985"});
  const {vehicleRecord,counter}=await car({speed});
  saved.phase=phase;
  setRuleset("classic-2014");
  await command("jumpTakeoff",vehicleRecord,{angle});
  const flight=vehicleRecord.system.turnState.airborne;
  if(phase===1)assert.equal(flight.expectedLanding.phase,6);
  await command("move",vehicleRecord,straight(counter));
  assert.equal(vehicleRecord.system.turnState.airborne.flownInches,1);
  if(phase===1){
    await command("next");
    assert.equal(saved.phase,2);
  }
});
