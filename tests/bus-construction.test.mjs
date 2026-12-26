// SPDX-License-Identifier: GPL-3.0-only
// Buses in the designer's sums (issue #28; Compendium 1990 pp. 29, 60-61 and 64). The designer does not offer a bus
// yet, so these tests put the three bodies in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {BUS_BODIES,busBodyRow} from "../module/rules/oversized.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {counterSize,wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES,targetSizeModifier} from "../module/rules/target-size.mjs";

const offered=Object.keys(BODIES);
for(const body of Object.keys(BUS_BODIES))BODIES[body]=busBodyRow(body);
after(()=>{for(const body of Object.keys(BUS_BODIES))delete BODIES[body];});
const ten=points=>Object.fromEntries(LONG_FACINGS.map(place=>[place,points]));
const bus=(extra={})=>construction({body:"bus40",plant:"truckRegular",tire:"standard",armor:ten(10),crew:1,passengers:10,...extra});

test("no bus is offered by the designer yet",()=>{
  for(const body of Object.keys(BUS_BODIES)){assert.equal(offered.includes(body),false);assert.equal(Object.hasOwn(TARGET_SIZES,body),false);}
});

test("a 40-foot bus is priced, weighed and timed from the truck tables",()=>{
  const built=bus();
  assert.deepEqual(built.errors,[]);
  // Body 7,000 + plant 15,000 + ten tires 1,500 + 100 points of armor at $40.
  assert.equal(built.cost,27500);
  // Body 5,500 + plant 3,000 + tires 600 + armor 1,800 + driver 150 + ten passengers at 200.
  assert.equal(built.weight,13050);
  assert.equal(built.maxLoad,21000);
  // Plant 10, driver 2, ten passengers at 2.
  assert.equal(built.usedSpaces,32);assert.equal(built.spaces,60);
  assert.equal(built.wheels,10);assert.equal(built.tireDP,8);assert.equal(built.plantDP,20);
  assert.equal(built.handlingClass,1);
  // 200 x 40,000 / 53,050 = 150.8, kept to a 2.5 mph step.
  assert.equal(built.topSpeed,150);assert.equal(built.acceleration,2.5);assert.equal(built.plantLoad,40000);
  // Ten spaces of plant at 50 power units a space.
  assert.equal(built.powerCapacity,500);
  // Two points of metal on the back half of one side: five times the weight, at $40 x 2.5 a point.
  const plated=bus({metal:{leftBack:2}});
  assert.equal(plated.weight,13050+2*18*5);assert.equal(plated.cost-27500,200);
});

test("a stronger chassis costs a share of the body price and carries more",()=>{
  assert.equal(bus({chassis:"heavy"}).cost,31000);assert.equal(bus({chassis:"heavy"}).maxLoad,23100);
  assert.equal(bus({chassis:"extraHeavy"}).cost,34500);assert.equal(bus({chassis:"extraHeavy"}).maxLoad,25200);
  assert.throws(()=>bus({chassis:"light"}),/chassis/);
});

test("a minibus is armored in six places and a long bus in ten",()=>{
  const back={leftBack:10,rightBack:10,topBack:10,underbodyBack:10};
  const small=construction({body:"minibus",plant:"truckSmall",tire:"standard",armor:{front:10,...back}});
  // Body 4,000 + plant 8,000 + tires 1,500 + ten points at $32: the back halves are not places on a minibus.
  assert.equal(small.cost,13820);
  assert.equal(construction({body:"bus30",plant:"truckSmall",tire:"standard",armor:{front:10,...back}}).cost,5000+8000+1500+50*35);
});

test("a bus takes truck tires and a truck plant only",()=>{
  assert.throws(()=>bus({plant:"car3"}),/truck plant/);
  assert.throws(()=>bus({plant:"truckGasSmall"}),/truck plant/);
  assert.throws(()=>construction({body:"midsize",plant:"truckSmall"}),/plant/);
  const belted=bus({tire:"resistant",steelbelt:true,tireFireproof:true});
  // 600 x 1.5 x 2 = 1,800 a tire against 150; 100 x 1.5 = 150 lb against 60; 18 x 1.25 = 22.5, taken down.
  assert.equal(belted.cost,27500+10*(1800-150));assert.equal(belted.weight,13050+10*(150-60));assert.equal(belted.tireDP,22);
  assert.match(bus({tire:"plasticCore",tireFireproof:true}).errors.join(" "),/plastic-core truck tire cannot be fireproofed/);
  assert.match(bus({radial:true}).errors.join(" "),/Truck tires are not made/);
  assert.match(bus({wheels:6}).errors.join(" "),/Wheel count/);
});

test("a plant asked to move more than its rated load moves nothing",()=>{
  const heavy=bus({plant:"truckSmall",armor:ten(40),chassis:"extraHeavy"});
  // 13,050 less the regular plant's 500 lb, with 300 more points of armor at 18 lb: 17,950 lb against 15,000.
  assert.equal(heavy.weight,17950);assert.equal(heavy.acceleration,0);
  assert.match(heavy.errors.join(" "),/Insufficient power/);
});

test("parts whose bus rules are not written are refused by name",()=>{
  const errors=bus({streamlined:true,platinumCatalysts:true,suspension:"light",items:[{type:"gear",kind:"turret",capacity:2,spaces:2,weight:0,cost:0},{type:"gear",kind:"heavyTransmission",spaces:0,weight:0,cost:0}]}).errors.join(" ");
  for(const text of [/Turrets: not built for buses yet/,/A heavy-duty transmission: not built for buses yet/,/Streamlining/,/Truck plants take no plant options/,/own suspension/])assert.match(errors,text);
});

test("ten tires stand two in front and eight at the back, and a long bus has a long counter",()=>{
  const places=wheelPositions({},10);
  assert.equal(places.length,10);
  assert.deepEqual(places.slice(0,2),["front-left","front-right"]);
  assert.equal(places.filter(place=>place==="rear-left").length,4);assert.equal(places.filter(place=>place==="rear-right").length,4);
  assert.deepEqual(counterSize("bus40"),{width:0.5,height:40/15});
  assert.deepEqual(counterSize("bus30"),{width:0.5,height:2});
  assert.deepEqual(counterSize("minibus"),counterSize("van"));
});

test("a bus is easier to hit from the side",()=>{
  assert.equal(targetSizeModifier({body:"minibus",firerArc:"left"}),1);
  // A shot at the top of a bus takes no extra.
  assert.equal(targetSizeModifier({body:"bus40",firerArc:"left",side:"top"}),2);
  for(const body of ["bus30","bus40"]){
    assert.equal(targetSizeModifier({body,firerArc:"right"}),2);
    assert.equal(targetSizeModifier({body,firerArc:"front"}),0);
    assert.equal(targetSizeModifier({body,firerArc:"rear"}),0);
  }
});
