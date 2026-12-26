// SPDX-License-Identifier: GPL-3.0-only
// A ten-wheel truck's open bed shedding an unsafe load in play (issue #28; Compendium 1990 p. 61). The designer does
// not offer a truck yet, so the cab is put in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {truckCabRow,spillChance,bedSpill,SPILL_DIFFICULTY,CAB_DOORS_COST} from "../module/rules/oversized.mjs";
import {TRUCK_FACINGS,CAB_FACINGS} from "../module/rules/armor-locations.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,RegionDocument,saved} from "./support/gameplay-fixture.mjs";

BODIES.cabOverEngine=truckCabRow("cabOverEngine");
after(()=>{delete BODIES.cabOverEngine;});

const crate=(name,spaces)=>({name,type:"component",system:{kind:"carriedGear",location:"cargo",spaces,weight:100,cost:10,quantity:1,durability:{value:4,max:4}}});
// The fixture's dice: every d6 shows 3, so one die is 3 and two dice are 6.
async function rig(loads,bed="open") {
  resetGameplay();canvas.scene=scene;
  const person=driver("Trucker"),record=vehicle("Hauler",person);
  Object.assign(record.system.design,{body:"cabOverEngine",bed,plant:"truckRegular",tire:"standard",wheels:10});
  const armored=bed==="open"?[...CAB_FACINGS,"underbodyBack"]:TRUCK_FACINGS;
  record.system.armor=Object.fromEntries(TRUCK_FACINGS.map(place=>[place,armored.includes(place)?{value:10,max:10,metal:0,metalMax:0}:{value:0,max:0,metal:0,metalMax:0}]));
  game.actors.push(person,record);token(record,1000,1000,0).height=1.5;
  for(const [name,spaces] of loads)await record.createEmbeddedDocuments("Item",[crate(name,spaces)]);
  await command("build",record);await command("start");
  record.system.speed=30;
  return record;
}
const dropped=record=>record.items.contents.filter(item=>item.system.dropped).map(item=>item.name);

test("the chance is one in six for each full five spaces over the safe load",()=>{
  assert.equal(SPILL_DIFFICULTY,3);
  assert.deepEqual([0,4,5,9,10,28,30,100].map(spillChance),[0,0,1,1,2,5,6,6]);
  assert.equal(spillChance(-3),0);assert.equal(spillChance(NaN),0);
});

test("what falls leaves whole items that fit in the spaces kept",()=>{
  const cargo=[{id:"a",spaces:4},{id:"b",spaces:5},{id:"c",spaces:2},{id:"d",spaces:17}];
  assert.deepEqual(bedSpill({over:8,die:2,keep:7,cargo}),{chance:1,falls:false,kept:null,fallen:[]});
  assert.deepEqual(bedSpill({over:8,die:1,keep:7,cargo}),{chance:1,falls:true,kept:6,fallen:["b","d"]});
  assert.deepEqual(bedSpill({over:8,die:1,keep:2,cargo}),{chance:1,falls:true,kept:2,fallen:["a","b","d"]});
  assert.deepEqual(bedSpill({over:3,die:1,keep:7,cargo}),{chance:0,falls:false,kept:null,fallen:[]});
});

test("in play an open bed sixteen spaces over sheds its load at a D3 hazard, and what stays fits in the two dice",async()=>{
  const record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  const report=await command("hazard",record,{difficulty:3});
  assert.match(report,/open bed 16 spaces over its safe load, 1d6 3 against 3: the load falls, 2d6 6 spaces may stay \(6 do\); fallen: Girders\. GM: place it on the road behind the truck/);
  assert.deepEqual(dropped(record),["Girders"]);
  // What is left is a safe load: the next hazard throws no die for the bed.
  assert.doesNotMatch(await command("hazard",record,{difficulty:3}),/open bed/);
});

test("in play a smaller overload is checked and holds on a die above its chance",async()=>{
  const record=await rig([["Barrels",4],["Girders",26]]);
  assert.match(await command("hazard",record,{difficulty:3}),/open bed 10 spaces over its safe load, 1d6 3 against 2: the load holds/);
  assert.deepEqual(dropped(record),[]);
});

test("in play nothing is thrown for a lighter hazard, a load under five spaces over, or a box bed",async()=>{
  let record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  assert.doesNotMatch(await command("hazard",record,{difficulty:2}),/open bed/);
  record=await rig([["Girders",24]]);
  assert.doesNotMatch(await command("hazard",record,{difficulty:3}),/open bed/);
  record=await rig([["Girders",30]],"box");
  assert.doesNotMatch(await command("hazard",record,{difficulty:3}),/open bed/);
  assert.deepEqual(dropped(record),[]);
});

test("in play a D3 bend throws the die for the bed as a hazard does",async()=>{
  const record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  const counter=game.scenes?.contents?.[0]?.tokens?.contents?.find(entry=>entry.actor===record)??scene.tokens.find(entry=>entry.actor===record);
  const report=await command("move",record,{tokenUuid:counter.uuid,kind:"bend",distance:1,angle:45});
  assert.match(report,/open bed 16 spaces over its safe load, 1d6 3 against 3: the load falls/);
  assert.deepEqual(dropped(record),["Girders"]);
});

test("doors in the back of a cab cost 200 with no weight or space, and need a truck with a bed",()=>{
  const build=extra=>construction({body:"cabOverEngine",bed:"box",plant:"truckRegular",tire:"standard",armor:{},crew:1,...extra});
  const plain=build(),doors=build({cabDoors:true});
  assert.equal(CAB_DOORS_COST,200);
  assert.equal(doors.cost-plain.cost,200);assert.equal(doors.weight,plain.weight);assert.equal(doors.usedSpaces,plain.usedSpaces);
  assert.deepEqual(doors.errors,plain.errors);
  assert.ok(build({bed:"",cabDoors:true}).errors.includes("Back doors in a cab need a load bed to open into."));
  assert.ok(construction({body:"van",cabDoors:true}).errors.includes("Only a truck's cab takes back doors."));
});

test("in play braking throws no die for the bed",async()=>{
  const record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  record.system.speed=50;record.system.handling=-4;
  assert.doesNotMatch(await command("speed",record,{speed:35}),/open bed/);
  assert.deepEqual(dropped(record),[]);
});

test("magazines packed with a cargo item count in the spaces it takes on the bed",async()=>{
  const record=await rig([["Barrels",4],["Girders",30]]);
  const spare={name:"Spare gun",type:"weapon",system:{kind:"projectile",location:"cargo",weight:150,cost:1000,spaces:2,quantity:1,durability:{value:3,max:3},ammunition:{value:20,max:20},toHit:7,damage:"1d6",magazines:[{id:"m",ammunition:{value:0,max:20}}]}};
  await record.createEmbeddedDocuments("Item",[spare]);
  // 4 + 30 + (2 + 1) = 37 spaces, 17 over; six may stay: the barrels do, and the gun's three no longer fit.
  const report=await command("hazard",record,{difficulty:3});
  assert.match(report,/open bed 17 spaces over its safe load, 1d6 3 against 3: the load falls, 2d6 6 spaces may stay \(4 do\); fallen: Girders, Spare gun/);
});

test("in play a spin that ends sideways goes into a T-stop, and the bed is checked at it",async()=>{
  // Sixty spaces is forty over: the load always falls. Six spaces may stay and the one sixty-space item cannot.
  const record=await rig([["Girders",60]]);
  const counter=scene.tokens.find(entry=>entry.actor===record);counter.rotation=90;
  record.system.topSpeed=100;record.system.turnState.turnStartSpeed=30;
  record.system.turnState.crash={kind:"spin",total:9,angle:90,direction:1,travelHeading:0,notBefore:0,started:true,deceleration:20,tireDamage:"0",firePenalty:null};
  // The recovery needs a 4 at this speed, so every single die shows 4 here; two dice still total 6.
  const Base=globalThis.Roll;globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=4;this.dice=[{results:[{result:4,active:true}]}];}return this;}};
  let report;try{report=await command("recoverSpin",record,{tokenUuid:counter.uuid});}finally{globalThis.Roll=Base;}
  assert.match(report,/goes into a T-stop at D3.*open bed 40 spaces over its safe load, 1d6 4 against 6: the load falls, 2d6 6 spaces may stay \(0 do\); fallen: Girders/);
  assert.deepEqual(dropped(record),["Girders"]);
});

async function loadedTruckCrash(change=null) {
  const truck=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  const counter=scene.tokens.find(entry=>entry.actor===truck);
  const wall=new RegionDocument();
  wall.name="Guardrail";wall.documentName="Region";wall.uuid="Scene.scene.Region."+wall.id;
  Object.assign(wall.source,{name:wall.name,shapes:[{type:"rectangle",x:950,y:940,width:200,height:20,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"crashBarrier",heightFeet:4}}}});
  scene.regions.push(wall);
  truck.system.turnState.crash={kind:"skid",total:8,notBefore:0,distance:0.5,direction:1,travelHeading:0,deceleration:10,tireDamage:"0",firePenalty:null};
  if(change) {
    const update=truck.update.bind(truck);
    truck.update=async data=>{
      const result=await update(data);
      if(data.items?.some(item=>item.system?.dropped))change(truck);
      return result;
    };
  }
  return {truck,report:await command("crash",truck,{tokenUuid:counter.uuid})};
}

test("a crash move into a barrier saves both the spill and the collision stop",async()=>{
  const {truck,report}=await loadedTruckCrash();
  assert.match(report,/open bed 16 spaces over its safe load, 1d6 3 against 3: the load falls, .*fallen: Girders/);
  assert.equal(truck.system.speed,0);
  assert.deepEqual(dropped(truck),["Girders"]);
  assert.equal(saved.collisionContacts[0].status,"applied");
});

test("an unrelated cargo change during the spill still interrupts a collision",async()=>{
  const {report}=await loadedTruckCrash(truck=>{truck.items.find(item=>item.name==="Tools").system.dropped=true;});
  assert.match(report,/changed while the control roll/);
  assert.equal(saved.collisionContacts[0].status,"applying");
});

function scriptDice(values) {
  const formulas=[],queue=[...values];
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;formulas.push(formula);}
    async evaluate(){
      if(!queue.length)throw new Error(`Unscripted roll ${this.formula}`);
      const value=queue.shift();this.total=value;
      const count=Number(/^(\d+)d6/.exec(this.formula)?.[1]??1),each=Math.floor(value/count);
      this.dice=[{results:Array.from({length:count},(_,index)=>({result:each+(index<value-each*count?1:0),active:true}))}];
      return this;
    }
  };
  return {formulas,remaining:()=>queue.length};
}

test("Classic jump landing checks an overloaded open bed at D3+, and skips D2",async()=>{
  // 40 mph off a 30 degree ramp: 30 ft jump, D2 on level ground, D3 upward.
  // At 40 mph handling 1 -> -1 (D2) or -2 (D3): no control die needed (safe down to -3).
  const quiet=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  quiet.system.speed=40;quiet.system.handling=1;
  // 10 tire dice (no damage), no control roll, no spill die at D2.
  const quietDice=scriptDice(Array(10).fill(6));
  const levelReport=await command("jumpLanding",quiet,{angle:30,slope:"level"});
  assert.equal(quietDice.remaining(),0);
  assert.doesNotMatch(levelReport,/open bed/);
  assert.deepEqual(dropped(quiet),[]);

  const loud=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  loud.system.speed=40;loud.system.handling=1;
  // 10 tire dice (no damage), no control roll, spill 1d6 = 2 (<= 3), keep 2d6 = 6.
  const loudDice=scriptDice([...Array(10).fill(6),2,6]);
  const upReport=await command("jumpLanding",loud,{angle:30,slope:"upward"});
  assert.equal(loudDice.remaining(),0);
  assert.match(upReport,/landing hazard D3:.*open bed 16 spaces over its safe load, 1d6 2 against 3: the load falls, 2d6 6 spaces may stay \(6 do\); fallen: Girders/);
  assert.deepEqual(dropped(loud),["Girders"]);
});

test("recorded Classic jump landing replays saved spill dice on retry and stops if cargo changes",async()=>{
  const record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  const counter=scene.tokens.find(entry=>entry.actor===record);
  record.system.speed=40;record.system.handling=1;
  await command("jumpTakeoff",record,{angle:30,tokenUuid:counter.uuid});
  record.system.turnState.airborne.flownInches=record.system.turnState.airborne.inches;
  const flight=record.system.turnState.airborne.id;
  // Fail the landing apply write (after landing rolls + facts are saved).
  const original=record.update.bind(record);
  let block=true;
  record.update=async data=>{
    if(block&&data["system.turnState.airborne"]===null)return undefined;
    return original(data);
  };
  // 10 tire dice (6), no control roll at 40 mph handling -2, spill 1d6 = 2, keep 2d6 = 6.
  const firstDice=scriptDice([...Array(10).fill(6),2,6]);
  await assert.rejects(command("jumpLanding",record,{flight,slope:"upward"}),/landing was not saved.*uses the saved rolls/);
  assert.equal(firstDice.remaining(),0);
  assert.deepEqual(dropped(record),[]);
  assert.ok(record.system.turnState.airborne.landing.facts.openBed);

  // Changing cargo between retries stops with CHANGED before applying.
  const girders=record.items.find(item=>item.name==="Girders");
  girders.system.spaces=29;
  block=false;
  const noneDice=scriptDice([]);
  await assert.rejects(command("jumpLanding",record,{flight,slope:"upward"}),/vehicle changed since this landing was rolled/);
  assert.deepEqual(dropped(record),[]);

  // Restoring cargo lets the retry apply with zero new rolls.
  girders.system.spaces=30;
  const retryReport=await command("jumpLanding",record,{flight,slope:"upward"});
  assert.equal(noneDice.remaining(),0);
  assert.match(retryReport,/resuming the jump landing.*open bed 16 spaces over its safe load, 1d6 2 against 3: the load falls.*fallen: Girders/);
  assert.equal(record.system.turnState.airborne,null);
  assert.deepEqual(dropped(record),["Girders"]);
});

test("a Classic jump landing with several hazards tracks cargo shed by the first, and rolls again if the first held",async()=>{
  // Case 1: front tire destroyed on landing (D6 tire hazard) spills load; subsequent D3 landing hazard sees a safe load.
  const first=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  first.system.speed=40;first.system.handling=1;
  first.system.tires[0].value=1;
  // Tire 1 rolls 1 (destroyed -> D6 hazard), tires 2..10 roll 6;
  // D6 tire hazard: handling 1 -> -5, at 40 mph target 7 (unavoidable loss, no control die) -> 2d6 crash 4 (skid), spill 1d6 = 2 (<= 3), keep 2d6 = 6 -> Girders fall;
  // D3 landing hazard: handling -5 -> -6, unavoidable loss -> 2d6 crash 4 (skid); bed is now safe -> NO second spill die!
  const firstDice=scriptDice([1,...Array(9).fill(6),4,2,6,4]);
  const firstReport=await command("jumpLanding",first,{angle:30,slope:"upward"});
  assert.equal(firstDice.remaining(),0);
  assert.equal((firstReport.match(/open bed/g)??[]).length,1);
  assert.deepEqual(dropped(first),["Girders"]);

  // Case 2: front tire destroyed (D6 tire hazard) holds; subsequent D3 landing hazard rolls again and spills!
  const second=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  second.system.speed=40;second.system.handling=1;
  second.system.tires[0].value=1;
  // Tire 1 rolls 1, tires 2..10 roll 6;
  // D6 tire hazard: crash 2d6 = 4, spill 1d6 = 5 (> 3, holds);
  // D3 landing hazard: crash 2d6 = 4, spill 1d6 = 2 (<= 3), keep 2d6 = 6 -> Girders fall!
  const secondDice=scriptDice([1,...Array(9).fill(6),4,5,4,2,6]);
  const secondReport=await command("jumpLanding",second,{angle:30,slope:"upward"});
  assert.equal(secondDice.remaining(),0);
  assert.equal((secondReport.match(/open bed/g)??[]).length,2);
  assert.match(secondReport,/the load holds.*the load falls.*fallen: Girders/);
  assert.deepEqual(dropped(second),["Girders"]);
});

test("Catalog From Hell jump landing checks an overloaded open bed and retries dropped items cleanly",async()=>{
  const record=await rig([["Barrels",4],["Tools",2],["Girders",30]]);
  const CATALOG="catalog-from-hell-1992";
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===`publication-${CATALOG}`?true:key==="catalogJumps"?true:get(scope,key);
  const counter=scene.tokens.find(entry=>entry.actor===record);
  record.system.speed=60;record.system.handling=1;
  await command("jumpTakeoff",record,{angle:30,tokenUuid:counter.uuid});
  const flight=record.system.turnState.airborne;
  // Advance encounter past the landing phase so landing is due.
  saved.turn=flight.expectedLanding.turn+1;saved.phase=1;
  // Block the vehicle write once after the encounter queues the landing.
  const original=record.update.bind(record);
  let block=true;
  record.update=async data=>{
    if(block&&data["system.turnState.airborne"]===null)return undefined;
    return original(data);
  };
  // Level landing from 30 degree ramp: pitched -30 onto level ground -> D4 wheels landing, 1d6-2 collision damage = 0,
  // D4 control roll at 50 mph from handling 1 -> handling -3, target 2, roll 6 -> held;
  // spill 1d6 = 2 (<= 3), keep 2d6 = 6 -> Girders fall.
  const dice=scriptDice([0,6,2,6]);
  await assert.rejects(command("jumpLanding",record,{flight:flight.id}),/flight record could not be removed/);
  assert.equal(dice.remaining(),0);
  assert.deepEqual(dropped(record),[]);
  assert.ok(saved.fallLandings[flight.id].items.length===1);

  // Retry finishes the vehicle write with zero new rolls and marks Girders dropped.
  block=false;
  const noneDice=scriptDice([]);
  const report=await command("jumpLanding",record,{flight:flight.id});
  assert.equal(noneDice.remaining(),0);
  assert.match(report,/already rolled and its damage queued.*open bed 16 spaces over its safe load, 1d6 2 against 3: the load falls.*fallen: Girders/);
  assert.equal(record.system.turnState.airborne,null);
  assert.deepEqual(dropped(record),["Girders"]);
});
