// SPDX-License-Identifier: GPL-3.0-only
// Ten armor places for long vehicles (Compendium 1990 pp. 59, 63-64; issue #28).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,scene,gun,phases} from "./support/gameplay-fixture.mjs";
import {BODIES,FACINGS,construction} from "../module/rules/construction.mjs";
import {WATERCRAFT_FACINGS} from "../module/rules/boats.mjs";
import {TRUCK_BODIES,TRUCK_FACINGS,CAR_TRAILER_LONG_BODIES,SEMI_TRAILER_LONG_BODIES,BOAT_ALL_FACINGS,YACHT_ALL_FACINGS,BASE_FACINGS,BACK_FACINGS,LONG_FACINGS,LONG_BODIES,LONG_SOURCE,OUT_OF_ARC,isLongBody,bodyFacings,isBackHalf,facingSurface,facingHalf,oppositeFacing,facingLabel,longCounterArcs,longPlaceVisible,longAimModifier,longDefaultPlace,longCounterOffset} from "../module/rules/armor-locations.mjs";
import {facingArmorRepair,repairableArmorTargets} from "../module/rules/armor-repair.mjs";
import {armorRecord,builtArmor,armorRecordWith,installedArmorView,ARMOR_EXCEEDS_RECORD} from "../module/rules/record-locks.mjs";
import {phaseDamageTaken} from "../module/rules/terrain.mjs";
import {vehicleDamageRecord} from "../module/services/debris-production.mjs";
beforeEach(resetGameplay);

const LONG="bus40";
const places=(points=20)=>Object.fromEntries(LONG_FACINGS.map(side=>[side,{value:points,max:points,metal:0,metalMax:0}]));
function longVehicle(name,person) {const actor=vehicle(name,person);Object.assign(actor.system.design,{body:LONG,plant:"truckRegular",tire:"standard",wheels:10});actor.system.armor=places();return actor;}
// A 40-foot counter on the fixture's scene: 100 pixels to the inch, half an inch wide.
function longToken(actor,x,y,rotation) {const counter=token(actor,x,y,rotation);counter.height=8/3;return counter;}

test("armor places and long counter status for every offered body",()=>{
  assert.deepEqual([...BASE_FACINGS],["front","rear","left","right","top","underbody"]);
  assert.equal(FACINGS,BASE_FACINGS);
  assert.deepEqual([...BACK_FACINGS],["leftBack","rightBack","topBack","underbodyBack"]);
  assert.deepEqual([...LONG_FACINGS],[...BASE_FACINGS,...BACK_FACINGS]);
  assert.deepEqual(LONG_SOURCE,{publication:"compendium-2e-1990",page:63});
  assert.deepEqual([...LONG_BODIES],["bus30","bus40","cabOverEngine","cabLongHood"]);
  for(const body of Object.keys(BODIES)) {
    const long=[...LONG_BODIES,...CAR_TRAILER_LONG_BODIES,...SEMI_TRAILER_LONG_BODIES].includes(body);
    assert.equal(isLongBody(body),long,body);
    const expected=TRUCK_BODIES.includes(body)?TRUCK_FACINGS:body==="yacht"?YACHT_ALL_FACINGS:
      ["rowboat","dinghy","speedboat","cruiser"].includes(body)?BOAT_ALL_FACINGS:body.startsWith("watercraft")?WATERCRAFT_FACINGS:
      long||["hoverSmallCargo","hoverCargo"].includes(body)?LONG_FACINGS:BASE_FACINGS;
    assert.equal(bodyFacings(body),expected,body);
  }
  assert.equal(bodyFacings("bus30"),LONG_FACINGS);assert.equal(bodyFacings(undefined),BASE_FACINGS);
  assert.deepEqual(LONG_FACINGS.map(place=>facingLabel(place,true)),["front","back","front left","front right","front top","front underbody","back left","back right","back top","back underbody"]);
  assert.deepEqual(BASE_FACINGS.map(place=>facingLabel(place)),[...BASE_FACINGS]);
  assert.deepEqual(LONG_FACINGS.map(oppositeFacing),["rear","front","right","left","underbody","top","rightBack","leftBack","underbodyBack","topBack"]);
  assert.deepEqual(LONG_FACINGS.map(isBackHalf),[false,false,false,false,false,false,true,true,true,true]);
  assert.deepEqual(BACK_FACINGS.map(facingSurface),["left","right","top","underbody"]);
  assert.equal(facingSurface("front"),"front");
  assert.equal(facingHalf("left","back"),"leftBack");assert.equal(facingHalf("left","front"),"left");assert.equal(facingHalf("rear","back"),"rear");
});

test("each half of a side has its own arc from the dots, and the two overlap beyond the middle",()=>{
  // A counter 2 long and 0.5 wide. At 2 to the right, the back half's arc runs from 2.75 behind the middle to 1.75
  // ahead of it, and the front half's from 1.75 behind to 2.75 ahead.
  const size={length:2,width:0.5},at=(forward,right)=>longCounterArcs({forward,right},size);
  assert.deepEqual(at(0.5,2),["right","rightBack"]);
  assert.deepEqual(at(0,2),["right","rightBack"]);
  assert.deepEqual(at(2,2),["right"]);
  assert.deepEqual(at(-2,2),["rightBack"]);
  assert.deepEqual(at(1.75,2),["right","rightBack"]);
  assert.deepEqual(at(1.76,2),["right"]);
  assert.deepEqual(at(-2,-2),["leftBack"]);
  assert.deepEqual(at(0.5,-2),["left","leftBack"]);
  // The front and back arcs open from the corners along the same lines.
  assert.deepEqual(at(2.9,2),["front"]);
  assert.deepEqual(at(2.75,2),["front","right"]);
  assert.deepEqual(at(3,0),["front"]);
  assert.deepEqual(at(-3,0),["rear"]);
  assert.deepEqual(at(-2.75,2),["rear","rightBack"]);
  assert.deepEqual(at(-2.9,-2),["rear"]);
  // Every point around the counter is in some arc.
  for(let angle=0;angle<360;angle+=5){const forward=4*Math.cos(angle*Math.PI/180),right=4*Math.sin(angle*Math.PI/180);assert.ok(at(forward,right).length>=1,`angle ${angle}`);}
  assert.throws(()=>longCounterArcs({forward:0,right:1},{length:0,width:1}),/length and a width/);
  assert.throws(()=>longCounterArcs({forward:NaN,right:1},size),/finite/);
});

test("a half in view from outside its arc is aimed at with -2; a place on the far side cannot be aimed at",()=>{
  const size={length:2,width:0.5};
  assert.equal(OUT_OF_ARC,-2);
  assert.equal(longAimModifier("right",{forward:2,right:2},size),0);
  assert.equal(longAimModifier("rightBack",{forward:2,right:2},size),-2);
  assert.equal(longAimModifier("rightBack",{forward:0.5,right:2},size),0);
  assert.equal(longAimModifier("front",{forward:2,right:2},size),-2);
  assert.equal(longAimModifier("front",{forward:3,right:0},size),0);
  assert.throws(()=>longAimModifier("left",{forward:0,right:2},size),/hidden/);
  assert.throws(()=>longAimModifier("rear",{forward:2,right:2},size),/hidden/);
  assert.throws(()=>longAimModifier("topBack",{forward:2,right:2},size),/Invalid long-counter place/);
  assert.throws(()=>longAimModifier("right",{forward:2,right:2},{length:0,width:0.5}),RangeError);
  assert.equal(longPlaceVisible("leftBack",{forward:0,right:-1},size),true);
  assert.equal(longPlaceVisible("top",{forward:0,right:-1},size),false);
  assert.equal(longDefaultPlace({forward:0.5,right:2},size),"right");
  assert.equal(longDefaultPlace({forward:-2,right:2},size),"rightBack");
  assert.equal(longDefaultPlace({forward:-3,right:0},size),"rear");
  // A counter heading east: a point north of it is on its left, a point east of it is ahead.
  const east={x:10,y:10,rotation:90};
  assert.deepEqual(Object.values(longCounterOffset(east,{x:10,y:8})).map(value=>Math.round(value*1e6)/1e6),[0,-2]);
  assert.deepEqual(Object.values(longCounterOffset(east,{x:13,y:10})).map(value=>Math.round(value*1e6)/1e6),[3,0]);
});

test("damage to a back half comes off that half's armor; other vehicles have no such place",async()=>{
  const p=driver("Coach driver"),q=driver("Car driver"),bus=longVehicle("Coach",p),car=vehicle("Car",q);game.actors.push(p,q,bus,car);
  await command("start");
  let report=await command("damage",bus,{side:"leftBack",amount:7});
  assert.equal(bus.system.armor.leftBack.value,13);assert.match(report,/7 damage to leftBack; armor absorbed 7; 0 penetrated/);
  for(const side of LONG_FACINGS.filter(side=>side!=="leftBack"))assert.equal(bus.system.armor[side].value,20,side);
  // What gets through leaves by the same half on the other side.
  bus.system.armor.topBack.value=0;p.system.health.value=0;p.system.bodyArmor={value:0,max:0};
  report=await command("damage",bus,{side:"topBack",amount:4});
  assert.equal(bus.system.armor.underbodyBack.value,16);assert.equal(bus.system.armor.underbody.value,20);assert.equal(bus.system.armor.top.value,20);
  // Either half of the top reaches the turret's weapon, and either half of the underbody reaches it last.
  const weapon=await gun(bus);weapon.system.mount="turret";bus.system.armor.topBack.value=0;bus.system.armor.top.value=0;
  await command("damage",bus,{side:"topBack",amount:2});assert.equal(weapon.system.durability.value,1);
  await command("damage",bus,{side:"top",amount:1});assert.equal(weapon.system.durability.value,0);
  await assert.rejects(command("damage",car,{side:"leftBack",amount:3}),/Invalid damage facing: leftBack/);
  assert.equal(car.system.armor.leftBack,undefined);
});

test("a shot at a long vehicle names the half: free inside its arc, -2 outside it, refused on the far side",async()=>{
  const p=driver("Gunner"),q=driver("Coach driver"),car=vehicle("Car",p),bus=longVehicle("Coach",q);game.actors.push(p,q,car,bus);
  // The coach heads north with its centre at (5.25, 5.33). The car sits 3 inches to its right and 4.3 inches ahead of
  // its middle, turned toward it: there the front half's arc reaches 5 inches ahead and the back half's only 3.67.
  const target=longToken(bus,500,400,0),centre={x:5.25,y:4+4/3};
  token(car,800,(centre.y-4.3)*100-50,215);canvas.scene=scene;const weapon=await gun(car);
  await command("start");
  const fire=side=>command("attack",car,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side,modifier:0});
  const other=report=>Number(/"other":(-?\d+)/.exec(report)[1]);
  await assert.rejects(fire("left"),/hidden from this attacker/);
  await assert.rejects(fire("topBack"),/GM damage tool/);
  await assert.rejects(fire("underbodyBack"),/GM damage tool/);
  const front=await fire("right");
  await phases(5);
  const back=await fire("rightBack");
  assert.equal(other(front)-other(back),2);
});

test("repair, the armor record and the debris tally read a long body's ten places",()=>{
  const system={design:{body:LONG,armorType:"plastic"},initialized:true,armor:places(12)};
  system.armor.rightBack.value=4;system.armor.topBack.metal=1;system.armor.topBack.metalMax=3;
  system.installedArmor=armorRecord(system);
  assert.deepEqual(Object.keys(system.installedArmor.body),[...LONG_FACINGS]);
  assert.deepEqual(Object.keys(system.installedArmor.sidecar),[...BASE_FACINGS]);
  assert.deepEqual(system.installedArmor.body.topBack,{plastic:12,metal:3});
  const repair=facingArmorRepair(system,"armor:rightBack");
  assert.deepEqual({facing:repair.facing,resource:repair.resource,label:repair.label,path:repair.path},{facing:"rightBack",resource:{value:4,max:12},label:"back right armor",path:"system.armor.rightBack.value"});
  assert.equal(facingArmorRepair(system,"armor:left").label,"front left armor");
  assert.equal(facingArmorRepair(system,"armor:topBack:metal").path,"system.armor.topBack.metal");
  assert.deepEqual(repairableArmorTargets(system),[{value:"armor:topBack:metal",label:"back top metal armor"}]);
  // Points typed in beyond the record are refused on a back half as on any place.
  const more=structuredClone(system);more.armor.leftBack.max=13;
  assert.throws(()=>builtArmor(installedArmorView(more),more.installedArmor),{message:ARMOR_EXCEEDS_RECORD});
  assert.equal(armorRecordWith(more,[["body","leftBack","plastic",13]]).body.leftBack.plastic,13);
  // A car keeps six places in every one of these, whatever its extra fields hold.
  const car={design:{body:"midsize",armorType:"plastic"},armor:places(12)};
  assert.deepEqual(Object.keys(armorRecord(car).body),[...BASE_FACINGS]);
  assert.throws(()=>facingArmorRepair(car,"armor:leftBack"),/Invalid armor facing: leftBack/);
  assert.equal(facingArmorRepair(car,"armor:rear").label,"rear armor");
  // Debris: a back half's loss counts with its side.
  const record=armor=>({armor:Object.fromEntries(Object.entries(armor).map(([side,face])=>[side,{plastic:face.value,metal:face.metal}])),components:{},wheelguards:{},tires:[]});
  const before=record(places(20)),after=record(places(20));after.armor.leftBack.plastic=8;
  const taken=phaseDamageTaken(before,after);assert.equal(taken.phaseDamage,12);assert.equal(taken.hitLocation,"left");
  const actor=(body,armor)=>({system:{design:{body},armor,sidecarArmor:{},tires:[]},items:{contents:[]}});
  assert.deepEqual(Object.keys(vehicleDamageRecord(actor(LONG,places())).armor),[...LONG_FACINGS]);
  assert.deepEqual(Object.keys(vehicleDamageRecord(actor("midsize",places())).armor),[...BASE_FACINGS]);
});

test("a design's armor counts all ten places on a long body and six on any other",()=>{
  const design=body=>construction({body,chassis:"standard",suspension:"heavy",...(body===LONG?{plant:"truckRegular",tire:"standard"}:{plant:"car3",tire:"resistant"}),crew:1,armor:Object.fromEntries(LONG_FACINGS.map(side=>[side,1]))});
  const bare=body=>construction({body,chassis:"standard",suspension:"heavy",...(body===LONG?{plant:"truckRegular",tire:"standard"}:{plant:"car3",tire:"resistant"}),crew:1,armor:{}});
  // The stand-in's armor is $40 and 18 lb a point: ten points.
  assert.equal(design(LONG).cost-bare(LONG).cost,400);assert.equal(design(LONG).weight-bare(LONG).weight,180);
  // A mid-sized body's is $16 and 8 lb: six points, the four extra fields ignored.
  assert.equal(design("midsize").cost-bare("midsize").cost,96);assert.equal(design("midsize").weight-bare("midsize").weight,48);
});
