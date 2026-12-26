// SPDX-License-Identifier: GPL-3.0-only
// Buses in the designer's sums (issue #28; Compendium 1990 pp. 29, 60-61 and 64).
import test from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {BUS_BODIES,BUS_REFUSED_KINDS} from "../module/rules/oversized.mjs";
import {seatedGuard,seatedGuardSlot,freeGuardSlot,guardForTire,guardPair,guardPositionRefusal,tirePair,wheelguardPair} from "../module/rules/wheelguards.mjs";
import {hubFaces} from "../module/rules/armored-hubs.mjs";
import {tireChainsCost,tireChainsWeight} from "../module/rules/tire-chains.mjs";
import {LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {counterSize,wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES,targetSizeModifier} from "../module/rules/target-size.mjs";

const ten=points=>Object.fromEntries(LONG_FACINGS.map(place=>[place,points]));
const bus=(extra={})=>construction({body:"bus40",plant:"truckRegular",tire:"standard",armor:ten(10),crew:1,passengers:10,...extra});

test("all three bus bodies are offered by the designer and carry target sizes",()=>{
  for(const body of Object.keys(BUS_BODIES)){assert.equal(Object.hasOwn(BODIES,body),true,body);assert.equal(Object.hasOwn(TARGET_SIZES,body),true,body);}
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
  assert.throws(()=>bus({chassis:"featherweight"}),/chassis/);
});

test("a minibus is armored in six places and a long bus in ten",()=>{
  const back={leftBack:10,rightBack:10,topBack:10,underbodyBack:10};
  const small=construction({body:"minibus",plant:"truckSmall",tire:"standard",armor:{front:10,...back}});
  // Body 4,000 + plant 8,000 + tires 1,500 + ten points at $32: the back halves are not places on a minibus.
  assert.equal(small.cost,13820);
  assert.equal(construction({body:"bus30",plant:"truckSmall",tire:"standard",armor:{front:10,...back}}).cost,5000+8000+1500+50*35);
});

test("a bus takes truck tires and a truck plant only",()=>{
  // A plant of the wrong kind is a listed problem, so the record can still be opened and put right.
  const wrong=bus({plant:"car3"});
  assert.match(wrong.errors.join(" "),/A bus takes a truck power plant/);assert.match(wrong.errors.join(" "),/Insufficient power/);
  assert.equal(wrong.topSpeed,0);assert.equal(wrong.acceleration,0);assert.equal(wrong.plantDP,0);
  // Summed without a plant: the regular plant's $15,000, 3,000 lb and ten spaces are gone.
  assert.equal(wrong.cost,12500);assert.equal(wrong.weight,10050);assert.equal(wrong.usedSpaces,22);
  assert.match(bus({plant:"gas150"}).errors.join(" "),/A bus takes a truck power plant/);
  const car=construction({body:"midsize",plant:"truckSmall"});
  assert.match(car.errors.join(" "),/A truck power plant fits only a bus/);assert.equal(car.topSpeed,0);
  assert.doesNotMatch(car.errors.join(" "),/does not match the vehicle family/);
  // A light chassis is listed too: no bus is made with one.
  const light=bus({chassis:"light"});
  assert.match(light.errors.join(" "),/A bus takes a standard, heavy or extra-heavy chassis/);assert.equal(light.maxLoad,18900);
  // A name no table holds is still refused outright.
  // A truck engine is a power unit a bus may name (tests/truck-engines.test.mjs); it needs its fuel tank.
  assert.deepEqual(bus({plant:"truckGasLarge"}).errors,["A combustion engine needs an installed fuel tank."]);
  assert.throws(()=>bus({plant:"warp"}),/truck plant/);assert.throws(()=>construction({body:"midsize",plant:"warp"}),/plant/);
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

const part=(kind,extra={})=>({type:"component",kind,location:"equipment",spaces:0,weight:0,cost:0,durability:{value:1,max:1},...extra});
test("parts a bus cannot take are refused with the reason",()=>{
  const errors=bus({platinumCatalysts:true,suspension:"light",items:["heavyTransmission","overdrive","carTopCarrier","activeSuspension","brakeControl"].map(kind=>part(kind))}).errors.join(" ");
  for(const text of [/heavy-duty transmission gives a car/,/Overdrive is worked out from power factors/,/car-top carrier fits only a car/,/Active suspension is made for cars/,/braking computer cannot be fitted to a bus/,/Truck plants take no plant options/,/own suspension/])assert.match(errors,text);
  assert.deepEqual(Object.keys(BUS_REFUSED_KINDS).sort(),["activeSuspension","brakeControl","carTopCarrier","heavyTransmission","overdrive"]);
  // Buses take weapon pods per Compendium p. 82: minibus up to 3 spaces, 30- and 40-foot buses up to 4 spaces.
  const pod=(mount,capacity)=>({type:"component",system:{kind:"weaponPod",location:"equipment",mount,capacity,guardArmor:{value:0,max:0},quantity:1,durability:{value:1,max:1}}});
  assert.deepEqual(bus({items:[pod("left",4),pod("right",4)]}).errors,[]);
  assert.deepEqual(bus({body:"minibus",armor:{front:5,rear:5,left:5,right:5,top:5,underbody:5},items:[pod("left",3),pod("right",3)]}).errors,[]);
  assert.ok(bus({body:"minibus",armor:{front:5,rear:5,left:5,right:5,top:5,underbody:5},items:[pod("left",4),pod("right",4)]}).errors.includes("Weapon pod size exceeded for this body."));
});

test("a bus may be streamlined, have sloped armor and a lightweight frame, as any body may",()=>{
  const plain=bus(),shaped=bus({streamlined:true,sloped:true,lightFrame:true});
  assert.deepEqual(shaped.errors,[]);
  // Streamlining: half the body price, a tenth more top speed. Sloping: a tenth on the armor's $4,000, and each
  // together take fifteen hundredths of the 60 spaces. The frame: four times the $7,000 body at half its 5,500 lb.
  assert.equal(shaped.cost,plain.cost+3500+400+21000);assert.equal(shaped.weight,plain.weight-2750);
  assert.equal(shaped.spaces,51);
  // 200 x 40,000 / 50,300 = 159.0, kept to 157.5, and a tenth more kept to a 2.5 mph step.
  assert.equal(shaped.topSpeed,172.5);
});

test("brakes, shock absorbers and tire chains are bought for all ten wheels",()=>{
  const added=kind=>{const built=bus({items:[part(kind)]});assert.deepEqual(built.errors,[]);return [built.cost-bus().cost,built.weight-bus().weight];};
  // $100 a wheel; $400 and 5 lb a tire; the chains' own price and weight for each tire.
  assert.deepEqual(added("heavyBrakes"),[1000,0]);assert.deepEqual(added("heavyShocks"),[4000,50]);
  assert.deepEqual(added("tireChains"),[tireChainsCost(10),tireChainsWeight(10)]);
});

test("a roll cage on a long bus is priced and weighed for its ten armor places",()=>{
  const cage=[part("rollCage",{spaces:1})];
  // $150 a place; a place weighs as one point of metal armor, five times the 18 lb of a point of plastic.
  assert.equal(bus({items:cage}).cost-bus().cost,1500);assert.equal(bus({items:cage}).weight-bus().weight,900);
  const mini=extra=>construction({body:"minibus",plant:"truckSmall",tire:"standard",...extra});
  assert.equal(mini({items:cage}).cost-mini().cost,900);assert.equal(mini({items:cage}).weight-mini().weight,6*14*5);
});

const guard=(id,corner,slot=0,points=10)=>({id,type:"component",kind:"wheelguard",location:"equipment",guardCorner:corner,guardSlot:slot,guardConfigured:true,armorType:"plastic",guardArmor:{value:points,max:points},guardMetal:{value:0,max:0},durability:{value:1,max:1},spaces:0,weight:0,cost:0});
test("a bus takes three wheelguards a side, and they never change its handling",()=>{
  const six=[guard("a","front-left"),guard("b","front-right"),guard("c","rear-left"),guard("d","rear-left",1),guard("e","rear-right"),guard("f","rear-right",1)];
  const built=bus({items:six});
  assert.deepEqual(built.errors,[]);
  // Six guards of ten points: $10 and 4 lb a point.
  assert.equal(built.cost-bus().cost,600);assert.equal(built.weight-bus().weight,240);
  assert.equal(built.handlingClass,1);
  assert.match(bus({items:[...six,guard("g","rear-left")]}).errors.join(" "),/two at each back corner, one for each pair/);
  assert.match(bus({items:[guard("a","front-left"),guard("b","front-left")]}).errors.join(" "),/only one wheel guard at each wheel position/);
  // Two guards recorded on the same pair, or a guard on a pair its position does not have.
  assert.match(bus({items:[guard("c","rear-left"),guard("d","rear-left")]}).errors.join(" "),/cover the same pair of wheels/);
  assert.match(bus({items:[guard("a","front-left",1)]}).errors.join(" "),/a pair of wheels this vehicle does not have/);
  // A car is as it was: one at each wheel position, and front guards cost a handling class.
  const car=items=>construction({body:"midsize",items});
  assert.match(car([guard("a","rear-left"),guard("b","rear-left")]).errors.join(" "),/only one wheel guard at each wheel position/);
  assert.equal(car([guard("a","front-left")]).handlingClass,car([]).handlingClass-1);
});

test("on a bus each back wheelguard covers one pair of wheels",()=>{
  const tires=wheelPositions({},10).map(corner=>({corner,value:8,max:8}));
  const wrap=item=>({id:item.id,system:item});
  const items=[guard("a","front-left"),guard("c","rear-left"),guard("d","rear-left",1),guard("e","rear-right")].map(wrap);
  // The left back tires are 2, 4, 6 and 8: the first two are the pair nearer the front.
  assert.deepEqual([2,4,6,8].map(index=>tirePair(tires,index)),[0,0,1,1]);
  assert.deepEqual([0,2,4,6,8].map(index=>guardForTire(items,tires,index)?.id),["a","c","c","d","d"]);
  // The right back corner has one guard: it covers the front pair only.
  assert.deepEqual([3,5,7,9].map(index=>guardForTire(items,tires,index)?.id??null),["e","e",null,null]);
  assert.equal(guardPair(items[2]),1);assert.equal(guardPair(items[1]),0);assert.equal(guardPair({system:{}}),0);
  // A destroyed guard still holds its pair, and so does the guard behind it when the first is taken off.
  items[1].system.guardArmor.value=0;
  assert.deepEqual([2,6].map(index=>guardForTire(items,tires,index)?.id??null),[null,"d"]);
  const without=items.filter(item=>item.id!=="c");
  assert.deepEqual([2,6].map(index=>guardForTire(without,tires,index)?.id??null),[null,"d"]);
  // The replacement goes on the pair that has none.
  assert.equal(freeGuardSlot({body:"bus40"},without,"rear-left"),0);assert.equal(freeGuardSlot({body:"bus40"},items,"rear-left"),-1);
  assert.equal(freeGuardSlot({body:"bus40"},items,"rear-right"),1);assert.equal(freeGuardSlot({body:"bus40"},items,"rear-left","c"),0);
  // A stored guard goes back on its own pair when that is free, or on the pair that is; one from a bus's back pair
  // fits a car's only pair; setting a guard's position again puts right a pair the body no longer has.
  const stored=slot=>wrap(guard("s","rear-left",slot));
  assert.equal(seatedGuardSlot({body:"bus40"},without,stored(1)),0);assert.equal(seatedGuardSlot({body:"bus40"},without,stored(0)),0);
  assert.equal(seatedGuardSlot({body:"bus40"},items.filter(item=>item.id!=="d"),stored(0)),1);
  assert.equal(seatedGuardSlot({body:"midsize"},[],stored(1)),0);
  const lone=[wrap(guard("d","rear-left",1))];
  assert.equal(seatedGuardSlot({body:"midsize"},lone,lone[0]),0);assert.equal(seatedGuardSlot({body:"bus40"},lone,lone[0]),1);
  assert.equal(seatedGuardSlot({body:"bus40"},lone,lone[0],"rear-right"),1);
  const clash=[wrap(guard("c","rear-left",0)),wrap(guard("d","rear-left",0))];
  assert.equal(seatedGuardSlot({body:"bus40"},clash,clash[1]),1);
  assert.equal(seatedGuard({body:"bus40"},without,stored(1)).system.guardSlot,0);
  const other={system:{kind:"spoiler"}};assert.equal(seatedGuard({body:"bus40"},[],other),other);
  // Records with no id are still counted.
  const bare=[guard(undefined,"rear-left"),guard(undefined,"rear-left",1)];
  assert.equal(guardPositionRefusal({body:"bus40"},bare,"rear-left"),"Both pairs of wheels at this corner already have a wheel guard.");
  // A retractable pair covers the left and right wheels of one pair.
  const pairUp=(left,right)=>wheelguardPair([guard("l","rear-left",left),guard("r","rear-right",right)].map(wrap),["l","r"],{body:"bus40"});
  assert.equal(pairUp(1,1).length,2);assert.throws(()=>pairUp(0,1),/left and right wheels of one axle/);
  // A six-wheeler's two back tires at a corner are one pair behind one guard.
  const six=wheelPositions({},6).map(corner=>({corner,value:4,max:4})),one=[wrap(guard("x","rear-left"))];
  assert.deepEqual([2,4].map(index=>guardForTire(one,six,index)?.id),["x","x"]);
  assert.equal(guardPositionRefusal({body:"bus40"},items,"rear-left"),"Both pairs of wheels at this corner already have a wheel guard.");
  assert.equal(guardPositionRefusal({body:"bus40"},items,"rear-right"),"");
  assert.equal(guardPositionRefusal({body:"bus40"},items,"rear-left","d"),"");
  assert.equal(guardPositionRefusal({body:"bus40"},items,"front-left"),"This wheel position already has a wheel guard.");
  assert.equal(guardPositionRefusal({body:"midsize"},one,"rear-left"),"This wheel position already has a wheel guard.");
});

test("a hub on a bus's back wheel stops a shot aimed at the back half of its side",()=>{
  assert.equal(hubFaces("rear-left","leftBack"),true);assert.equal(hubFaces("rear-left","left"),true);
  assert.equal(hubFaces("rear-left","rightBack"),false);assert.equal(hubFaces("front-right","right"),true);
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
