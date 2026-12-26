// SPDX-License-Identifier: GPL-3.0-only
// Design rules for ten-wheel trucks and buses (Compendium 1990 pp. 60-62, 64; issue #28).
import {test} from "node:test";
import assert from "node:assert/strict";
import {OVERSIZED_SOURCE,OVERSIZED_UNAVAILABLE,OVERSIZED_WHEELS,OVERSIZED_HANDLING_CLASS,TRUCK_TIRES,TRUCK_PLANTS,TRUCK_ENGINES,TRUCK_CABS,TRUCK_BEDS,BED_ARMOR,TANK_MINIMUM_ARMOR,TIPPER_WEAPON_SPACES,BUS_BODIES,OVERSIZED_CHASSIS,isBusBody,isTruckCab,isOversizedBody,oversizedTopSpeed,oversizedAcceleration,truckTire,oversizedDesign,OPEN_BED_SAFE_SPACES,openBedSpillChance,openBedSpills} from "../module/rules/oversized.mjs";
import {BODIES} from "../module/rules/construction.mjs";
import {LONG_FACINGS,isLongBody} from "../module/rules/armor-locations.mjs";

test("the pages' numbers: tires, plants, engines, cabs, beds and buses",()=>{
  assert.deepEqual(OVERSIZED_SOURCE,{publication:"compendium-2e-1990",page:60});
  assert.deepEqual(TRUCK_TIRES,{standard:[150,60,8],reinforced:[300,80,12],resistant:[600,100,18],solid:[1500,150,24],plasticCore:[3000,300,40]});
  assert.deepEqual(TRUCK_PLANTS,{truckSmall:[8000,2500,8,16,15000],truckMedium:[10000,2800,9,18,20000],truckRegular:[15000,3000,10,20,40000],truckLarge:[20000,3500,13,26,60000],truckSuper:[25000,4000,16,32,80000]});
  assert.deepEqual(TRUCK_ENGINES,{truckGasSmall:[12000,1500,6,18,18000,12],truckGasMedium:[18000,3000,8,24,25000,10],truckGasLarge:[27500,4000,12,32,60000,8],truckGasSuper:[35000,6500,14,38,90000,5]});
  assert.deepEqual(TRUCK_CABS,{cabOverEngine:[10500,3000,15000,17,30,14],cabLongHood:[12500,3200,16500,20,32,15]});
  assert.deepEqual(TRUCK_BEDS,{open:[1100,750,20],box:[2300,1150,30],chilled:[3800,1350,25],tank:[6150,1900,25],tipper:[4000,2300,30]});
  assert.deepEqual(BED_ARMOR,{cost:30,weight:14});assert.equal(TANK_MINIMUM_ARMOR,20);assert.equal(TIPPER_WEAPON_SPACES,5);
  assert.deepEqual(BUS_BODIES,{minibus:[4000,3000,12000,35,32,14],bus30:[5000,4000,16000,45,35,17],bus40:[7000,5500,21000,60,40,18]});
  assert.deepEqual(OVERSIZED_CHASSIS,{standard:[0,0],heavy:[0.5,0.1],extraHeavy:[1,0.2]});
  assert.equal(OVERSIZED_WHEELS,10);assert.equal(OVERSIZED_HANDLING_CLASS,1);
});

test("buses are offered, ten-wheel truck cabs stay out of BODIES, and the two long buses are the long bodies",()=>{
  for(const body of Object.keys(BUS_BODIES)){assert.equal(Object.hasOwn(BODIES,body),true,body);assert.equal(isOversizedBody(body),true);}
  for(const body of Object.keys(TRUCK_CABS)){assert.equal(Object.hasOwn(BODIES,body),false,body);assert.equal(isOversizedBody(body),true);}
  assert.match(OVERSIZED_UNAVAILABLE,/cannot be built yet/);
  assert.deepEqual(Object.keys(BUS_BODIES).filter(isLongBody),["bus30","bus40"]);
  assert.equal(isBusBody("minibus"),true);assert.equal(isTruckCab("minibus"),false);assert.equal(isTruckCab("cabLongHood"),true);assert.equal(isOversizedBody("van"),false);
});

test("top speed is 200 x the plant's load over that load plus the weight; acceleration is 2.5 below 25 mph and 5 from there",()=>{
  assert.equal(oversizedTopSpeed(40000,40000),100);
  assert.equal(oversizedTopSpeed(40000,20000),132.5);   // 133.3 kept to 2.5 mph steps
  assert.equal(oversizedTopSpeed(15000,12000),110);     // 111.1
  assert.equal(oversizedTopSpeed(80000,10000),177.5);   // 177.8
  assert.throws(()=>oversizedTopSpeed(0,100),RangeError);
  assert.deepEqual([0,2.5,22.5,25,60].map(oversizedAcceleration),[2.5,2.5,2.5,5,5]);
});

test("truck tires take steel belts and fireproofing at the usual prices, but not the plastic-core tire",()=>{
  assert.deepEqual(truckTire("standard"),{cost:150,weight:60,dp:8,errors:[]});
  assert.deepEqual(truckTire("reinforced",{steelbelt:true}),{cost:450,weight:120,dp:15,errors:[]});
  assert.deepEqual(truckTire("solid",{steelbelt:true,fireproof:true}),{cost:4500,weight:225,dp:30,errors:[]});
  assert.deepEqual(truckTire("plasticCore",{fireproof:true}).errors,["A plastic-core truck tire cannot be steelbelted or fireproofed."]);
  assert.throws(()=>truckTire("radial"),/Invalid truck tire/);
});

test("a 40-foot bus: body, chassis, plant, ten tires, ten armor places, driver and passengers",()=>{
  const armor=Object.fromEntries(LONG_FACINGS.map(place=>[place,10]));
  const bus=oversizedDesign({body:"bus40",chassis:"heavy",plant:"truckRegular",tire:"reinforced",armor,crew:1,passengers:20});
  // 7,000 x 1.5 + 15,000 + 10 x 300 + 100 points x $40.
  assert.equal(bus.cost,10500+15000+3000+4000);
  // 5,500 + 3,000 + 10 x 80 + 100 x 18 + 150 + 20 x 200.
  assert.equal(bus.weight,5500+3000+800+1800+150+4000);
  assert.equal(bus.maxLoad,23100);assert.equal(bus.plantLoad,40000);
  // 10 for the plant, 2 for the driver, 40 for the passengers.
  assert.equal(bus.usedSpaces,52);assert.equal(bus.spaces,60);
  assert.equal(bus.handlingClass,1);assert.equal(bus.wheels,10);assert.equal(bus.tireDP,12);assert.equal(bus.plantDP,20);
  assert.equal(bus.topSpeed,142.5);assert.equal(bus.acceleration,2.5);   // 200 x 40,000 / 55,250 = 144.8, kept to 2.5 mph steps
  assert.deepEqual(bus.errors,[]);assert.equal(bus.valid,true);
  // A fireproof, laser-reflective skin costs two and a half times as much and weighs a tenth more.
  const clad=oversizedDesign({body:"bus40",chassis:"heavy",plant:"truckRegular",tire:"reinforced",armor,armorType:"reflectiveFireproof",crew:1,passengers:20});
  assert.equal(clad.cost-bus.cost,6000);assert.equal(clad.weight-bus.weight,180);
  // The small bus is armored in six places: points in a back half are not its own.
  const small=oversizedDesign({body:"minibus",plant:"truckSmall",armor,crew:1});
  assert.equal(small.cost,4000+8000+1500+60*32);assert.equal(small.weight,3000+2500+600+60*14+150);
});

test("a bus that is too heavy, too full or badly equipped says why",()=>{
  const heavy=oversizedDesign({body:"minibus",plant:"truckSmall",tire:"plasticCore",crew:1,otherWeight:4000});
  assert.deepEqual(heavy.errors,["Maximum chassis load exceeded."]);
  const weak=oversizedDesign({body:"bus40",chassis:"extraHeavy",plant:"truckSmall",crew:1,otherWeight:8000});
  assert.deepEqual(weak.errors,["The power plant cannot move this weight."]);
  const full=oversizedDesign({body:"minibus",plant:"truckSmall",crew:1,passengers:13});
  assert.deepEqual(full.errors,["Interior space exceeded."]);
  assert.deepEqual(oversizedDesign({body:"minibus",plant:"truckSmall",crew:0}).errors,["A bus needs a driver."]);
  assert.deepEqual(oversizedDesign({body:"minibus",plant:"truckSmall",bed:"box"}).errors,["A bus has no load bed."]);
  assert.deepEqual(oversizedDesign({body:"minibus",plant:"truckGasSmall"}).errors,[]);
  assert.throws(()=>oversizedDesign({body:"van",plant:"truckSmall"}),/Invalid oversized body/);
  assert.throws(()=>oversizedDesign({body:"minibus",plant:"car3"}),/Invalid truck plant/);
  assert.throws(()=>oversizedDesign({body:"minibus",plant:"truckSmall",chassis:"light"}),/Invalid chassis/);
});

test("a ten-wheel truck: the cab carries its bed, and each is armored apart",()=>{
  const six=points=>({front:points,rear:points,left:points,right:points,top:points,underbody:points});
  const truck=oversizedDesign({body:"cabLongHood",chassis:"extraHeavy",plant:"truckMedium",tire:"resistant",steelbelt:true,bed:"box",armor:six(10),bedArmor:six(5),crew:2,bedUsed:30});
  // 12,500 x 2 + 10,000 + 10 x 900 + 60 x $32 + 2,300 + 30 x $30.
  assert.equal(truck.cost,25000+10000+9000+1920+2300+900);
  // 3,200 + 2,800 + 10 x 150 + 60 x 15 + 1,150 + 30 x 14 + 300.
  assert.equal(truck.weight,3200+2800+1500+900+1150+420+300);
  assert.equal(truck.maxLoad,19800);assert.equal(truck.spaces,20);assert.equal(truck.usedSpaces,13);assert.equal(truck.bedSpaces,30);assert.equal(truck.tireDP,22);
  assert.equal(truck.topSpeed,130);assert.deepEqual(truck.errors,[]);   // 200 x 20,000 / 30,270 = 132.1, kept to 2.5 mph steps
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bed:"box",crew:1,bedUsed:31}).errors,["Load bed space exceeded."]);
  // An open bed is armored underneath only, and its spaces are a safe load, not a limit.
  const open=oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bed:"open",bedArmor:{underbody:8},crew:1,bedUsed:28});
  assert.deepEqual(open.errors,[]);assert.equal(open.cost,10500+8000+1500+1100+240);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bed:"open",bedArmor:{left:1},crew:1}).errors,["An open bed is armored underneath only."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bed:"tipper",bedArmor:{top:1},crew:1}).errors,["A tipping bed has no top to armor."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bedArmor:{left:1},crew:1}).errors,["Bed armor needs a load bed."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckMedium",chassis:"extraHeavy",bed:"tank",bedArmor:{...six(20),top:19},crew:1}).errors,["A tank bed needs at least 20 points of armor in each place."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckMedium",chassis:"extraHeavy",bed:"tank",bedArmor:six(20),crew:1}).errors,[]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",crew:1,passengers:1}).errors,["Truck passengers are not built yet; count everyone in the cab as crew."]);
  // Several wrong places give one message; cargo without a bed is refused; a truck needs its driver.
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",bed:"open",bedArmor:{front:5,rear:5,left:5,right:5,top:5},crew:1}).errors,["An open bed is armored underneath only."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",crew:1,bedUsed:10}).errors,["Bed cargo needs a load bed."]);
  assert.deepEqual(oversizedDesign({body:"minibus",plant:"truckSmall",crew:1,bedUsed:10}).errors,["Bed cargo needs a load bed."]);
  assert.deepEqual(oversizedDesign({body:"cabOverEngine",plant:"truckSmall",crew:0}).errors,["A truck needs a driver."]);
  // The weight is taken to the next whole pound once, so the report, the limits and the speed agree.
  const edge=oversizedDesign({body:"minibus",plant:"truckSmall",armorType:"reflective",armor:{front:3},crew:1,otherWeight:5704});
  assert.equal(edge.weight,12001);assert.deepEqual(edge.errors,["Maximum chassis load exceeded."]);
  const pull=oversizedDesign({body:"bus30",plant:"truckSmall",armorType:"reflective",armor:{front:2},crew:1,otherWeight:7713});
  assert.equal(pull.weight,15001);assert.deepEqual(pull.errors,["The power plant cannot move this weight."]);assert.equal(pull.topSpeed,oversizedTopSpeed(pull.plantLoad,pull.weight));
  assert.ok(Object.isFrozen(TRUCK_TIRES.standard)&&Object.isFrozen(BUS_BODIES.bus40));
});

test("an open bed loaded past 20 spaces may shed its load: one chance in six for every 5 full spaces over",()=>{
  assert.equal(OPEN_BED_SAFE_SPACES,20);
  assert.deepEqual([0,20,24,25,28,30,49,50,80].map(openBedSpillChance),[0,0,0,1,1,2,5,6,6]);
  assert.equal(openBedSpills(28,1),true);assert.equal(openBedSpills(28,2),false);assert.equal(openBedSpills(20,1),false);
  assert.throws(()=>openBedSpills(28,7),RangeError);
});

test("the whole pound, not the fraction, sets the top speed",()=>{
  // 3,000 + 2,500 + 600 + 150 + 568.1 = 6,818.1 lb, taken to 6,819. 200 x 15,000 / 21,819 = 137.49, so 135 mph;
  // the fraction would have given 137.5.
  const built=oversizedDesign({body:"minibus",plant:"truckSmall",crew:1,otherWeight:568.1});
  assert.equal(built.weight,6819);assert.equal(built.topSpeed,135);
});
