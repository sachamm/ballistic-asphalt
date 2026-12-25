// SPDX-License-Identifier: GPL-3.0-only
// Overdrive and the heavy-duty transmission (Compendium 1990 pp. 89-90; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,phases,scene} from "./support/gameplay-fixture.mjs";
import {construction,performance} from "../module/rules/construction.mjs";
import {partPurchaseQuote,installationProcedure} from "../module/rules/purchases.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {validSource} from "../module/rules/publications.mjs";
import {OVERDRIVE,OVERDRIVE_KIND,OVERDRIVE_SOURCE,overdriveCost,overdriveEngaged,overdriveFitted,overdriveLimits,overdriveRefusal,overdriveSlowing,overdriveSlowingDue,
  TRANSMISSION,TRANSMISSION_KIND,TRANSMISSION_SOURCE,transmissionAcceleration,transmissionCost,transmissionFitted,transmissionLimit,transmissionRefusal} from "../module/rules/overdrive.mjs";
import {overdriveEndTurn} from "../module/services/overdrive.mjs";
import {speedLimits,ownLimits,boostEndTurn} from "../module/services/engine-boost.mjs";
beforeEach(resetGameplay);

const base={body:"midsize",chassis:"heavy",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const part=(preset,extra={})=>({type:"component",system:{...structuredClone(PRESETS[preset].system),...extra}});
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);};
// A car in an encounter with the named parts fitted: acceleration 10, top speed 100.
async function car(...presets) {
  allow();
  const person=driver("Driver"),record=vehicle("Car",person);game.actors.push(person,record);
  person.system.onFoot=false;person.system.seatedVehicle=record.uuid;
  for(const preset of presets)await command("preset",record,{preset});
  await record.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",quantity:1,durability:{value:10,max:10}}}]);
  Object.assign(record.system,{acceleration:10,topSpeed:100,speed:0});
  token(record,400,400,0);canvas.scene=scene;
  return {person,car:record};
}
// The rest of the turn passes with the car's movement waived each phase.
const coast=async record=>{let report="";do{await command("skipMovement",record);report=await command("next");}while(!/Turn \d+, phase 1\b/.test(report));return report;};
// A whole turn passes with the car standing still; it is then put at `speed` with this phase's movement waived, so
// a firing action can follow.
const nextTurn=async(record,speed)=>{record.system.speed=0;await phases(5);record.system.speed=speed;if(speed)await command("skipMovement",record);};

test("overdrive is $100 a wheel with no weight or space, fitted once, and a Hard job to fit later",()=>{
  assert.deepEqual(OVERDRIVE,{perWheel:100,topSpeed:20,acceleration:5,leastAcceleration:2.5,slowing:15});
  assert.equal(validSource(OVERDRIVE_SOURCE),true);
  assert.deepEqual(PRESETS.overdrive.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:90});
  assert.equal(PRESETS.overdrive.system.kind,OVERDRIVE_KIND);
  const plain=construction(base),fitted=construction({...base,items:[part("overdrive")]});
  assert.equal(fitted.cost-plain.cost,400);assert.equal(fitted.weight,plain.weight);assert.equal(fitted.usedSpaces,plain.usedSpaces);
  assert.equal(fitted.acceleration,plain.acceleration);assert.equal(fitted.topSpeed,plain.topSpeed);
  assert.equal(overdriveCost(6),600);assert.equal(overdriveCost(2),200);
  assert.ok(construction({...base,items:[part("overdrive"),part("overdrive")]}).errors.includes("Overdrive can be fitted only once."));
  assert.ok(construction({...base,items:[part("overdrive",{location:"cargo"})]}).errors.includes("Overdrive is built into the vehicle; it cannot be packed as cargo or put on a sidecar."));
  const quote=partPurchaseQuote(structuredClone(PRESETS.overdrive),{design:{body:"midsize",armorType:"plastic"},armor:{}});
  assert.equal(quote.base,400);assert.equal(quote.total,440);assert.equal(quote.installDifficulty,"hard");
  assert.equal(installationProcedure(structuredClone(PRESETS.overdrive)).difficulty,"hard");
  assert.equal(partPurchaseQuote(structuredClone(PRESETS.overdrive),{design:{body:"trikeMedium",armorType:"plastic"},armor:{}}).base,300);
});

test("engaged, overdrive adds 20 mph of top speed and takes 5 mph of acceleration, never under 2.5",()=>{
  assert.deepEqual(overdriveLimits({acceleration:15,topSpeed:100}),{acceleration:10,topSpeed:120});
  assert.deepEqual(overdriveLimits({acceleration:10,topSpeed:100}),{acceleration:5,topSpeed:120});
  assert.deepEqual(overdriveLimits({acceleration:5,topSpeed:92.5}),{acceleration:2.5,topSpeed:112.5});
  assert.deepEqual(overdriveLimits({acceleration:2.5,topSpeed:100}),{acceleration:2.5,topSpeed:120});
  // A vehicle that cannot accelerate gains only the top speed.
  assert.deepEqual(overdriveLimits({acceleration:0,topSpeed:100}),{acceleration:0,topSpeed:120});
  assert.equal(overdriveEngaged({encounter:"e",on:true},"e"),true);
  for(const record of [{encounter:"x",on:true},{encounter:"e",on:false},null,undefined,[],"on"])assert.equal(overdriveEngaged(record,"e"),false);
  assert.equal(overdriveSlowingDue({encounter:"e",on:false},"e"),true);assert.equal(overdriveSlowingDue({encounter:"e",on:true},"e"),false);
  assert.equal(overdriveFitted([part("overdrive")]),true);
  assert.equal(overdriveFitted([part("overdrive",{durability:{value:0,max:1}})]),false);
  assert.equal(overdriveFitted([part("overdrive",{location:"cargo"})]),false);
  assert.match(overdriveRefusal({fitted:false,engaged:false,on:true}),/no working overdrive/);
  assert.match(overdriveRefusal({fitted:true,engaged:true,on:true}),/already engaged/);
  assert.match(overdriveRefusal({fitted:true,engaged:false,on:false}),/not engaged/);
  assert.equal(overdriveRefusal({fitted:true,engaged:false,on:true}),"");
});

test("switched off above its own top speed, a vehicle loses 15 mph a turn until it is back at or under it",()=>{
  assert.equal(overdriveSlowing({speed:120,topSpeed:100}),105);
  assert.equal(overdriveSlowing({speed:105,topSpeed:100}),90);
  assert.equal(overdriveSlowing({speed:100,topSpeed:100}),null);
  // Reverse is limited to a fifth of the top speed.
  assert.equal(overdriveSlowing({speed:-24,topSpeed:100}),-9);
  assert.equal(overdriveSlowing({speed:-20,topSpeed:100}),null);
  assert.equal(overdriveSlowing({speed:10,topSpeed:0}),0);
});

test("in play overdrive is a firing action that lifts the top speed and lowers the acceleration",async()=>{
  const {car:record,person}=await car("overdrive");
  await command("start");
  await assert.rejects(command("switchOverdrive",record,{person:person.id,on:false}),/not engaged/);
  await assert.rejects(command("switchOverdrive",record,{person:person.id}),/engage or disengage/);
  record.system.speed=100;
  await assert.rejects(command("speed",record,{speed:105}),/Speed exceeds the powered limit/);
  await command("skipMovement",record);
  const report=await command("switchOverdrive",record,{person:person.id,on:true});
  assert.match(report,/Driver engages overdrive \(firing action\)\. Top speed 120 mph, acceleration 5 mph a turn\./);
  assert.deepEqual(record.system.turnState.overdrive,{encounter:record.system.turnState.overdrive.encounter,on:true});
  assert.equal(typeof person.system.lastFired,"string");assert.notEqual(person.system.lastFired,"");
  assert.deepEqual({...speedLimits(record,{id:record.system.turnState.overdrive.encounter,turn:1}),notes:0,engine:0},{acceleration:5,topSpeed:120,notes:0,engine:0});
  await assert.rejects(command("switchOverdrive",record,{person:person.id,on:false}),/already used this turn's firing action/);
  // 10 mph was the limit before; now 5 is.
  await assert.rejects(command("speed",record,{speed:110}),/Acceleration limit exceeded/);
  await command("speed",record,{speed:105});
  assert.equal(record.system.speed,105);
  await nextTurn(record,115);
  await command("speed",record,{speed:120});
  await assert.rejects(command("switchOverdrive",record,{person:person.id,on:true}),/already engaged/);
});

test("in play switching it off above the top speed brings the car down 15 mph a turn",async()=>{
  const {car:record,person}=await car("overdrive");
  await command("start");
  await command("switchOverdrive",record,{person:person.id,on:true});
  await nextTurn(record,120);
  const off=await command("switchOverdrive",record,{person:person.id,on:false});
  assert.match(off,/disengages overdrive \(firing action\)\. It is above its own top speed of 100 mph and loses 15 mph a turn/);
  assert.equal(record.system.turnState.overdrive.on,false);
  // The speed limits are the car's own again at once.
  await assert.rejects(command("speed",record,{speed:122.5}),/Speed exceeds the powered limit/);
  const end=await coast(record);
  assert.equal(record.system.speed,105,end);
  assert.match(end,/overdrive is off; it slows to 105 mph, toward its top speed of 100 mph/);
  await coast(record);
  assert.equal(record.system.speed,90);
  assert.equal(record.system.turnState.overdrive??null,null);
  await coast(record);
  assert.equal(record.system.speed,90);
});

test("in play switching it off at or under the top speed leaves nothing to do, and a broken part is not engaged",async()=>{
  const {car:record,person}=await car("overdrive");
  await command("start");
  await command("switchOverdrive",record,{person:person.id,on:true});
  await nextTurn(record,80);
  const off=await command("switchOverdrive",record,{person:person.id,on:false});
  assert.doesNotMatch(off,/loses 15 mph/);
  assert.equal(record.system.turnState.overdrive??null,null);
  // Engaged again, then the part is destroyed: the limits fall back and the car slows.
  await nextTurn(record,80);
  await command("switchOverdrive",record,{person:person.id,on:true});
  record.system.speed=115;
  record.items.find(item=>item.system.kind===OVERDRIVE_KIND).system.durability.value=0;
  const state={id:record.system.turnState.overdrive.encounter,turn:3};
  assert.equal(speedLimits(record,state).topSpeed,100);
  const update={};
  assert.match(overdriveEndTurn(record,state,update)[0],/it slows to 100 mph/);
  assert.equal(update["system.speed"],100);assert.equal(update["system.turnState.overdrive"],null);
  // A slowing already greater in the same update is kept.
  record.system.speed=130;
  const planned={"system.speed":90};
  assert.deepEqual(overdriveEndTurn(record,state,planned),[]);assert.equal(planned["system.speed"],90);assert.equal(planned["system.turnState.overdrive"],null);
  // A record left from another encounter is cleared.
  record.system.turnState.overdrive={encounter:"earlier",on:true};
  const stale={};assert.deepEqual(overdriveEndTurn(record,state,stale),[]);assert.equal(stale["system.turnState.overdrive"],null);
});

test("a vehicle without overdrive cannot switch it, and a world installs it only when it allows the Compendium",async()=>{
  const person=driver("Owner"),record=vehicle("Car",person);game.actors.push(person,record);
  await assert.rejects(command("preset",record,{preset:"overdrive"}),/which this world does not allow/);
  await assert.rejects(command("preset",record,{preset:"heavyTransmission"}),/which this world does not allow/);
  const {car:bare,person:pilot}=await car();
  await command("start");
  await assert.rejects(command("switchOverdrive",bare,{person:pilot.id,on:true}),/no working overdrive/);
  assert.equal(pilot.system.lastFired||"","");
});

test("the transmission costs what the body does with its chassis, weighs 300 lb and takes 2 spaces",()=>{
  assert.deepEqual(TRANSMISSION,{weight:300,spaces:2,powerFactor:2,slowBelow:25,slowAcceleration:2.5,acceleration:5});
  assert.equal(validSource(TRANSMISSION_SOURCE),true);
  assert.deepEqual(PRESETS.heavyTransmission.flags["ballistic-asphalt"].source,{publication:"compendium-2e-1990",page:89});
  assert.equal(PRESETS.heavyTransmission.system.kind,TRANSMISSION_KIND);
  assert.equal(PRESETS.heavyTransmission.system.weight,300);assert.equal(PRESETS.heavyTransmission.system.spaces,2);
  // A mid-size body is $600: with a heavy chassis $900, with an extra-heavy one $1,200.
  assert.equal(transmissionCost(600,0.5),900);assert.equal(transmissionCost(600,1),1200);
  const plain=construction(base),fitted=construction({...base,items:[part("heavyTransmission")]});
  assert.equal(fitted.cost-plain.cost,900);assert.equal(fitted.weight-plain.weight,300);assert.equal(fitted.usedSpaces-plain.usedSpaces,2);
  assert.equal(construction({...base,chassis:"extraHeavy",items:[part("heavyTransmission")]}).cost-construction({...base,chassis:"extraHeavy"}).cost,1200);
  // A lightweight frame makes the body, and so the transmission, four times as dear.
  assert.equal(construction({...base,lightFrame:true,items:[part("heavyTransmission")]}).cost-construction({...base,lightFrame:true}).cost,3600);
  const quote=design=>partPurchaseQuote(structuredClone(PRESETS.heavyTransmission),{design:{armorType:"plastic",plant:"car3",...design},armor:{}});
  assert.equal(quote({body:"midsize",chassis:"heavy"}).base,900);assert.equal(quote({body:"midsize",chassis:"heavy"}).weight,300);
  assert.equal(quote({body:"midsize",chassis:"extraHeavy",lightFrame:true}).base,4800);
  assert.throws(()=>quote({body:"midsize",chassis:"standard"}),/heavy or extra-heavy chassis/);
});

test("the transmission fits a car with a heavy or extra-heavy chassis, but not the largest plant",()=>{
  assert.equal(transmissionRefusal({family:"car",chassis:"heavy",plant:"car3"}),"");
  assert.equal(transmissionRefusal({family:"car",chassis:"extraHeavy",plant:"car5"}),"");
  assert.match(transmissionRefusal({family:"cycle",chassis:"heavy",plant:"cycle3"}),/fits only a car/);
  assert.match(transmissionRefusal({family:"trike",chassis:"heavy",plant:"cycle3"}),/fits only a car/);
  for(const chassis of ["light","standard"])assert.match(transmissionRefusal({family:"car",chassis,plant:"car3"}),/heavy or extra-heavy chassis/);
  assert.match(transmissionRefusal({family:"car",chassis:"heavy",plant:"car6"}),/largest car power plant/);
  const errors=design=>construction({...base,...design,items:[part("heavyTransmission")]}).errors;
  assert.ok(errors({chassis:"standard"}).includes("A heavy-duty transmission needs a heavy or extra-heavy chassis."));
  assert.ok(errors({plant:"car6"}).includes("A heavy-duty transmission cannot be used with the largest car power plant."));
  assert.ok(errors({body:"trikeHeavy",plant:"cycle5",chassis:"heavy"}).includes("A heavy-duty transmission fits only a car."));
  assert.ok(construction({...base,items:[part("heavyTransmission"),part("heavyTransmission")]}).errors.includes("A heavy-duty transmission can be fitted only once."));
  assert.equal(errors({}).some(error=>/transmission/.test(error)),false);
  assert.equal(transmissionFitted([part("heavyTransmission")]),true);assert.equal(transmissionFitted([part("overdrive")]),false);
});

test("with the transmission a plant moves twice the load, at 2.5 mph a turn below 25 mph and 5 from there",()=>{
  // 1,000 power factors move 3,000 lb without it and 6,000 lb with it.
  assert.equal(performance(1000,3001).acceleration,0);
  assert.equal(transmissionAcceleration(1000,3001),5);assert.equal(transmissionAcceleration(1000,6000),5);assert.equal(transmissionAcceleration(1000,6001),0);
  // A strong plant is held to the same rate.
  assert.equal(transmissionAcceleration(5000,3000),5);
  assert.equal(transmissionLimit(5,0),2.5);assert.equal(transmissionLimit(5,22.5),2.5);assert.equal(transmissionLimit(5,25),5);assert.equal(transmissionLimit(5,-10),2.5);
  assert.equal(transmissionLimit(0,0),0);
  // The design: the same top speed formula from the plant's own power, with the transmission's 300 lb aboard.
  const fitted=construction({...base,items:[part("heavyTransmission")]});
  assert.equal(fitted.acceleration,5);
  assert.equal(fitted.topSpeed,performance(fitted.power,fitted.weight).topSpeed);
  // A design too heavy for its plant is buildable with one: a small plant in a loaded van.
  const heavy={...base,plant:"car1",armor:{front:30,rear:30,left:30,right:30,top:30,underbody:30}};
  const without=construction(heavy),geared=construction({...heavy,items:[part("heavyTransmission")]});
  // Too heavy to move without it; with it the top speed is the usual figure for its power and weight.
  assert.ok(geared.topSpeed>0);assert.equal(geared.topSpeed,performance(geared.power,geared.weight,{loadFactor:TRANSMISSION.powerFactor*3}).topSpeed);
  assert.ok(without.errors.includes("Insufficient power to move the loaded vehicle."),String(without.weight));
  assert.equal(geared.errors.includes("Insufficient power to move the loaded vehicle."),false,String(geared.weight));
  assert.equal(geared.acceleration,5);assert.equal(geared.valid,true,geared.errors.join(" "));
  // 3,810 lb and 300 more: over the 2,400 lb an 800-factor plant moves alone, under the 4,800 lb it moves geared.
  assert.equal(without.weight,3810);assert.equal(geared.weight,4110);
});

test("in play a car with the transmission gains 2.5 mph a turn until 25 mph, then 5, and overdrive stacks with it",async()=>{
  const {car:record,person}=await car("heavyTransmission","overdrive");
  record.system.acceleration=5;
  await command("start");
  await assert.rejects(command("speed",record,{speed:5}),/Acceleration limit exceeded/);
  await command("speed",record,{speed:2.5});
  await nextTurn(record,22.5);
  await assert.rejects(command("speed",record,{speed:27.5}),/Acceleration limit exceeded/);
  await command("speed",record,{speed:25});
  await nextTurn(record,25);
  await command("speed",record,{speed:30});
  assert.equal(record.system.speed,30);
  // Overdrive takes 5 mph from 5: the least it leaves is 2.5.
  await command("switchOverdrive",record,{person:person.id,on:true});
  await nextTurn(record,100);
  await assert.rejects(command("speed",record,{speed:105}),/Acceleration limit exceeded/);
  await command("speed",record,{speed:102.5});
  assert.equal(record.system.speed,102.5);
});

// A combustion car with a boost bottle open on turn 1 of its encounter.
async function boostedCar(...presets) {
  const made=await car(...presets),record=made.car;
  const plant=record.items.find(item=>item.system.kind==="plant");
  await plant.update({"system.gas":{engine:"gas250",mods:["turbo"],faults:[]}});
  await command("start");
  const id=record.system.turnState?.overdrive?.encounter??(await command("switchOverdrive",record,{person:made.person.id,on:true}).then(()=>record.system.turnState.overdrive.encounter,()=>null));
  return {...made,id};
}
test("a boost bottle's and a turbocharger's gain in play come on top of the transmission's 2.5 mph below 25 mph",async()=>{
  const {car:record,id}=await boostedCar("heavyTransmission","overdrive");
  record.system.acceleration=5;record.system.turnState.overdrive=null;
  record.system.turnState.boost={encounter:id,opened:1};
  const slow=speedLimits(record,{id,turn:2});
  assert.equal(slow.acceleration,2.5+10);assert.equal(slow.topSpeed,150);
  record.system.turnState.turbo={encounter:id,turn:1};
  assert.equal(speedLimits(record,{id,turn:2}).acceleration,2.5+5+10);
  record.system.speed=25;
  assert.equal(speedLimits(record,{id,turn:2}).acceleration,5+5+10);
});
test("switched off while a boost bottle is open, overdrive brings the car down only to the bottle's top speed",async()=>{
  const {car:record,person,id}=await boostedCar("overdrive");
  assert.ok(id);
  record.system.turnState.boost={encounter:id,opened:1};
  assert.equal(ownLimits(record,{id,turn:1}).topSpeed,150);assert.equal(speedLimits(record,{id,turn:1}).topSpeed,170);
  // At 140 mph, under the bottle's 150: nothing is due.
  record.system.speed=140;person.system.lastFired="";
  await command("skipMovement",record);
  await command("switchOverdrive",record,{person:person.id,on:false});
  assert.equal(record.system.turnState.overdrive,null);
  // At 165 mph the car comes down 15 mph to 150 and the record is cleared.
  record.system.turnState.overdrive={encounter:id,on:false};record.system.speed=165;
  const update={};
  assert.match(overdriveEndTurn(record,{id,turn:1},update).join(" "),/slows to 150 mph, toward its top speed of 150 mph/);
  assert.equal(update["system.speed"],150);assert.equal(update["system.turnState.overdrive"],null);
  // On the bottle's last turn the top speed to come is the car's own again.
  const last={};overdriveEndTurn(record,{id,turn:5},last);
  assert.equal(last["system.speed"],150);assert.deepEqual(last["system.turnState.overdrive"],{encounter:id,on:false});
});
test("when a boost bottle runs out with overdrive still engaged, the car slows only to overdrive's top speed",async()=>{
  const {car:record,id}=await boostedCar("overdrive");
  record.system.turnState.boost={encounter:id,opened:1};record.system.turnState.overdrive={encounter:id,on:true};record.system.speed=125;
  const update={};
  assert.match(boostEndTurn(record,{id,turn:5},update).join(" "),/slows to 115 mph, toward its top speed of 120 mph/);
  assert.equal(update["system.turnState.boost"],null);
});
test("a short reverse stop gives plain zero, and a racing body takes the transmission",()=>{
  assert.ok(Object.is(overdriveSlowing({speed:-15,topSpeed:55}),0));
  const racer=construction({...base,body:"canAm",chassis:"heavy",plant:"car3",items:[part("heavyTransmission")]});
  assert.ok(!racer.errors.some(error=>/transmission/i.test(error)),racer.errors.join(" "));
});
test("with a spent bottle and overdrive off together, the turn's end gives one slowing, the greater, and clears both records",async()=>{
  const {car:record,id}=await boostedCar("overdrive");
  record.system.turnState.boost={encounter:id,opened:1};record.system.turnState.overdrive={encounter:id,on:false};record.system.speed=115;
  // The turn-end order: overdrive, then the bottle.
  const update={},lines=[...overdriveEndTurn(record,{id,turn:5},update),...boostEndTurn(record,{id,turn:5},update)];
  assert.equal(lines.length,1);assert.match(lines[0],/slows to 100 mph/);
  assert.equal(update["system.speed"],100);assert.equal(update["system.turnState.overdrive"],null);assert.equal(update["system.turnState.boost"],null);
});
