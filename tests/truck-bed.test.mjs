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
