// SPDX-License-Identifier: GPL-3.0-only
// Ten-wheel trucks in the designer's sums (issue #28; Compendium 1990 pp. 29, 60-62 and 82). The designer does not
// offer a truck yet, so these tests put the two cabs in the body table for this process only.
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {TRUCK_CABS,TRUCK_BEDS,TRUCKS_OFFERED,TRUCK_LENGTH,TRUCK_REFUSED_KINDS,TRUCK_CAB_NAMES,TRUCK_BED_NAMES,OPEN_BED_BOX_SPACES,OPEN_BED_BOX_ARMOR,bedArmorPlaces,truckBedSums,openBedBoxSums,truckCabRow,isTruckCab} from "../module/rules/oversized.mjs";
import {TRUCK_BODIES,TRUCK_FACINGS,CAB_FACINGS,BED_FACINGS,RECORD_FACINGS,LONG_FACINGS,bodyFacings,isLongBody,isTruckBody,isBedFacing,tallBed,counterLayout,longCounterArcs,longPlaceVisible,longDefaultPlace,longAim,longAimModifier,oppositeFacing,placeLabel,OUT_OF_ARC} from "../module/rules/armor-locations.mjs";
import {counterSize,vehicleArc,wheelPositions} from "../module/rules/vehicles.mjs";
import {TARGET_SIZES,TRUCK_TARGET_SIZES,targetSizeModifier} from "../module/rules/target-size.mjs";
import {BACK_TURRET,CAB_TURRET_BLOCKED,TURRET_BLOCKED,bodyPlatformCapacity,turretBlockedEnd,turretBlockedMessage,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {bodyHeightFeet} from "../module/rules/vehicle-heights.mjs";
import {metalFactors} from "../module/rules/metal-finish.mjs";

const offered=Object.keys(BODIES);
for(const body of Object.keys(TRUCK_CABS))BODIES[body]=truckCabRow(body);
after(()=>{for(const body of Object.keys(TRUCK_CABS))delete BODIES[body];});
const places=(list,points)=>Object.fromEntries(list.map(place=>[place,points]));
const truck=(extra={})=>construction({body:"cabOverEngine",bed:"box",plant:"truckRegular",tire:"standard",armor:{...places(CAB_FACINGS,10),...places(BED_FACINGS,5)},crew:1,...extra});
const weapon=(mount,extra={})=>({type:"weapon",system:{mount,spaces:2,weight:100,cost:500,quantity:1,...extra}});
const turret=(mount,capacity=2,extra={})=>({type:"equipment",system:{kind:"turret",mount,capacity,spaces:capacity,weight:0,cost:0,quantity:1,...extra}});

test("no truck is offered by the designer yet",()=>{
  assert.equal(TRUCKS_OFFERED,false);
  for(const body of Object.keys(TRUCK_CABS)){assert.equal(offered.includes(body),false);assert.equal(Object.hasOwn(TARGET_SIZES,body),false);}
  assert.deepEqual(Object.keys(TRUCK_CAB_NAMES),Object.keys(TRUCK_CABS));assert.deepEqual(Object.keys(TRUCK_BED_NAMES),Object.keys(TRUCK_BEDS));
});

test("a truck has twelve armor places: six on its cab and six on its bed",()=>{
  assert.deepEqual([...TRUCK_BODIES],Object.keys(TRUCK_CABS));
  for(const body of TRUCK_BODIES){assert.equal(isTruckBody(body),true);assert.equal(isTruckCab(body),true);assert.equal(isLongBody(body),true);assert.deepEqual(bodyFacings(body),TRUCK_FACINGS);}
  assert.deepEqual([...TRUCK_FACINGS],[...LONG_FACINGS,"cabBack","bedFront"]);assert.equal(RECORD_FACINGS,TRUCK_FACINGS);
  assert.deepEqual([...CAB_FACINGS].sort(),["cabBack","front","left","right","top","underbody"]);
  assert.deepEqual([...BED_FACINGS].sort(),["bedFront","leftBack","rear","rightBack","topBack","underbodyBack"]);
  assert.deepEqual([...CAB_FACINGS,...BED_FACINGS].sort(),[...TRUCK_FACINGS].sort());
  assert.equal(isBedFacing("rear"),true);assert.equal(isBedFacing("front"),false);
  assert.deepEqual(bodyFacings("bus40"),LONG_FACINGS);assert.equal(bodyFacings("van").length,6);
  assert.equal(oppositeFacing("cabBack"),"front");assert.equal(oppositeFacing("bedFront"),"rear");
  assert.equal(placeLabel("left","cabOverEngine"),"cab left");assert.equal(placeLabel("rear","cabLongHood"),"bed back");assert.equal(placeLabel("bedFront","cabLongHood"),"bed front");
  assert.equal(placeLabel("leftBack","bus40"),"back left");assert.equal(placeLabel("rear","van"),"rear");
  assert.equal(tallBed("box"),true);assert.equal(tallBed("tipper"),true);assert.equal(tallBed("open"),false);assert.equal(tallBed(""),false);assert.equal(tallBed(undefined),false);assert.equal(tallBed("barge"),false);
});

test("a bed's armor places follow its kind",()=>{
  assert.deepEqual(bedArmorPlaces("box"),[...BED_FACINGS]);assert.deepEqual(bedArmorPlaces("open"),["underbodyBack"]);
  assert.equal(bedArmorPlaces("tipper").includes("topBack"),false);assert.equal(bedArmorPlaces("tipper").length,5);
  assert.deepEqual(bedArmorPlaces(""),[]);assert.deepEqual(bedArmorPlaces("barge"),[]);
  assert.deepEqual(truckBedSums({bed:"barge"}).errors,["Unknown load bed: barge"]);
  // A place this bed cannot armor is still checked as a count.
  assert.throws(()=>truckBedSums({bed:"open",armor:{topBack:-3}}),/Bed armor/);assert.throws(()=>truckBedSums({bed:"",metal:{rear:0.5}}),/Bed metal armor/);
  // Metal on a bed weighs five times as much and is priced by the metal's own factor.
  const steel=truckBedSums({bed:"box",metal:{rear:2}},{factors:[1,1],metalCost:2.5});
  assert.equal(steel.armorWeight,140);assert.equal(steel.armorCost,150);
  // Left to itself the helper prices metal as plain metal, never at nothing.
  assert.equal(truckBedSums({bed:"box",metal:{rear:2}}).armorCost,2*30*metalFactors("plain")[0]);assert.ok(metalFactors("plain")[0]>0);
});

test("a truck's counter is 22.5 feet long, and its height is a ten-wheeler's",()=>{
  assert.equal(TRUCK_LENGTH,22.5);
  for(const body of TRUCK_BODIES){assert.deepEqual(counterSize(body),{width:0.5,height:1.5});assert.equal(bodyHeightFeet(body),11.25);}
  assert.deepEqual(counterLayout("cabOverEngine",1.5,0.5,"box"),{length:1.5,width:0.5,cab:0.5,bed:"box"});
  assert.deepEqual(counterLayout("bus40",8/3,0.5,"box"),{length:8/3,width:0.5});
  assert.equal(wheelPositions({body:"cabOverEngine"},10).length,10);
});

test("the cab's arcs and the bed's arcs come from each section's own diagonals",()=>{
  // Counter 1.5 by 0.5: the cab is the front 0.5, its middle 0.5 ahead of the counter's; the bed's middle is 0.25 behind.
  const size=counterLayout("cabOverEngine",1.5,0.5,"box"),arcs=(forward,right)=>longCounterArcs({forward,right},size);
  assert.deepEqual(arcs(3,0),["front","bedFront"]);assert.deepEqual(arcs(-3,0),["rear","cabBack"]);
  // Square to the cab's middle: the cab's side, and the bed's wide side arc as well.
  assert.deepEqual(arcs(0.5,2),["right","rightBack"]);assert.deepEqual(arcs(0.5,-2),["left","leftBack"]);
  // Every point is in one of the cab's four arcs and one of the bed's four. Square to the bed's middle and close
  // in, that is the bed's side and the cab's back, which opens backward over the bed.
  assert.deepEqual(arcs(-0.25,0.4),["rightBack","cabBack"]);assert.deepEqual(arcs(-0.25,-0.4),["leftBack","cabBack"]);
  for(const [forward,right] of [[2,0.3],[1,-3],[0.1,0.9],[-1,2],[-3,-0.4],[-0.7,-0.6]]){const held=arcs(forward,right);assert.equal(held.filter(place=>["front","left","right","cabBack"].includes(place)).length,1);assert.equal(held.filter(place=>["bedFront","leftBack","rightBack","rear"].includes(place)).length,1);}
  // The cab is square, so its side arc ends on the 45-degree lines from its middle.
  assert.equal(arcs(1.5,0.9).includes("right"),false);assert.equal(arcs(1.5,1.1).includes("right"),true);
  assert.equal(arcs(-0.5,0.9).includes("right"),false);assert.equal(arcs(-0.5,1.1).includes("right"),true);
  // The bed is twice as long as wide: its back arc is the narrow one between its diagonals.
  assert.equal(arcs(-2.25,0.9).includes("rear"),true);assert.equal(arcs(-2.25,1.1).includes("rear"),false);assert.equal(arcs(-2.25,1.1).includes("rightBack"),true);
  // A bus's arcs are unchanged.
  const bus=counterLayout("bus40",8/3,0.5);
  assert.deepEqual(longCounterArcs({forward:3,right:0},bus),["front"]);assert.deepEqual(longCounterArcs({forward:0.6,right:2},bus),["right","rightBack"]);
  assert.throws(()=>longCounterArcs({forward:1,right:1},{length:1.5,width:0.5,cab:1.5}),/shorter than its counter/);
});

test("the bed's front shows over the cab, and a tall bed hides the cab's back",()=>{
  const layout=bed=>counterLayout("cabOverEngine",1.5,0.5,bed),ahead={forward:3,right:0},behind={forward:-3,right:0},beside={forward:0.5,right:2};
  assert.equal(longPlaceVisible("bedFront",ahead,layout("box")),true);assert.equal(longPlaceVisible("bedFront",beside,layout("box")),false);
  assert.equal(longPlaceVisible("bedFront",ahead,layout("open")),false);assert.equal(longPlaceVisible("bedFront",ahead,layout("")),false);
  assert.equal(longPlaceVisible("cabBack",behind,layout("box")),false);assert.equal(longPlaceVisible("cabBack",behind,layout("open")),true);
  assert.equal(longPlaceVisible("cabBack",behind,layout("")),true);assert.equal(longPlaceVisible("cabBack",ahead,layout("open")),false);
  assert.equal(longPlaceVisible("bedFront",ahead,counterLayout("bus40",8/3,0.5)),false);
  assert.equal(longPlaceVisible("front",ahead,layout("box")),true);assert.equal(longPlaceVisible("rightBack",beside,layout("box")),true);
  // With no place named a shot strikes the cab's front from ahead and the bed's back from behind.
  assert.equal(longDefaultPlace(ahead,layout("box")),"front");assert.equal(longDefaultPlace(behind,layout("box")),"rear");assert.equal(longDefaultPlace(behind,layout("open")),"rear");
  // A bare cab has no bed to strike: from behind, or from beside the frame, the shot goes to the cab's back.
  assert.equal(longPlaceVisible("rear",behind,layout("")),false);assert.equal(longPlaceVisible("rightBack",beside,layout("")),false);assert.equal(longPlaceVisible("right",beside,layout("")),true);
  assert.equal(longDefaultPlace(behind,layout("")),"cabBack");assert.equal(longDefaultPlace({forward:-0.25,right:0.4},layout("")),"cabBack");assert.equal(longDefaultPlace(beside,layout("")),"right");
  // The bed's front can be named from ahead, inside its arc; the hidden cab back is refused.
  assert.equal(longAimModifier("bedFront",ahead,layout("box")),0);
  assert.throws(()=>longAimModifier("cabBack",behind,layout("box")),/hidden/);
  assert.equal(longAimModifier("cabBack",behind,layout("open")),0);
  // From behind and well to one side the cab's back is in view but outside its arc.
  assert.equal(longAimModifier("cabBack",{forward:-0.5,right:2},layout("open")),OUT_OF_ARC);
  assert.throws(()=>longAimModifier("cabBack",behind,counterLayout("bus40",8/3,0.5)),/Invalid long-counter place/);
  const counter={x:0,y:0,rotation:0};
  assert.deepEqual(longAim(counter,{x:0,y:-3},layout("box"),"bedFront"),{side:"bedFront",visible:true,modifier:0});
  assert.deepEqual(longAim(counter,{x:0,y:3},layout("box"),"cabBack"),{side:"cabBack",visible:false,modifier:0});
});

test("a truck is +1 to hit from the side and its bed -2 from the front",()=>{
  assert.deepEqual(Object.keys(TRUCK_TARGET_SIZES),Object.keys(TRUCK_CABS));
  const size=(side,extra={})=>targetSizeModifier({body:"cabLongHood",firerArc:side,side,...extra});
  assert.equal(size("left"),1);assert.equal(size("rightBack"),1);assert.equal(size("front"),0);assert.equal(size("rear"),0);
  assert.equal(size("bedFront",{firerArc:"front"}),-2);assert.equal(size("cabBack",{firerArc:"rear"}),0);
  // The top is judged by where the firer stands, and a part with no facing too.
  assert.equal(size("topBack",{firerArc:"left"}),1);assert.equal(size("top",{firerArc:"front"}),0);
  assert.equal(size("bedFront",{firerArc:"front",targetType:"turret"}),0);
  // A weapon on the cab's back, and a part seen from the arc of the cab's back or the bed's front, take no side bonus.
  assert.equal(size("cabBack",{firerArc:"rear",targetType:"weapon"}),0);assert.equal(size("top",{firerArc:"cabBack"}),0);assert.equal(size("topBack",{firerArc:"bedFront"}),0);
  assert.equal(size("left",{firerArc:"cabBack",targetType:"turret"}),0);assert.equal(size("left",{firerArc:"bedFront",targetType:"turret"}),0);
  assert.equal(targetSizeModifier({body:"bus40",firerArc:"left",side:"left"}),2);
});

test("a box truck is priced, weighed and timed from the truck tables",()=>{
  const built=truck();
  assert.deepEqual(built.errors,[]);
  // Cab 10,500 + plant 15,000 + ten tires 1,500 + 60 cab points at $30 + bed 2,300 + 30 bed points at $30.
  assert.equal(built.cost,32000);
  // Cab 3,000 + plant 3,000 + tires 600 + cab armor 840 + bed 1,150 + bed armor 420 + driver 150.
  assert.equal(built.weight,9160);
  assert.equal(built.maxLoad,15000);
  // Plant 10 and the driver 2, of the cab's 17. The bed's 30 spaces are the cargo area.
  assert.equal(built.usedSpaces,12);assert.equal(built.spaces,17);assert.equal(built.cargoSpaces,30);assert.equal(built.bedSpaces,30);assert.equal(built.cargoUsed,0);
  assert.equal(built.wheels,10);assert.equal(built.tireDP,8);assert.equal(built.plantDP,20);assert.equal(built.handlingClass,1);
  // 200 x 40,000 / 49,160 = 162.7, kept to a 2.5 mph step.
  assert.equal(built.topSpeed,162.5);assert.equal(built.acceleration,2.5);assert.equal(built.plantLoad,40000);
});

test("the long-hood cab has its own armor price, and a stronger chassis is priced on the cab alone",()=>{
  const built=truck({body:"cabLongHood",chassis:"extraHeavy"});
  assert.deepEqual(built.errors,[]);
  // Cab 12,500 twice + plant 15,000 + tires 1,500 + 60 cab points at $32 + bed 2,300 + 30 bed points at $30.
  assert.equal(built.cost,46620);
  // Cab 3,200 + plant 3,000 + tires 600 + 60 cab points at 15 lb + bed 1,150 + bed armor 420 + driver 150.
  assert.equal(built.weight,9420);
  assert.equal(built.maxLoad,19800);assert.equal(built.spaces,20);
});

test("armor types and metal price a bed's armor from its own rate",()=>{
  // Fireproof doubles the price of both: 60 x 30 x 2 + 30 x 30 x 2 = 5,400 against 2,700.
  assert.equal(truck({armorType:"fireproof"}).cost-truck().cost,2700);
  // Five points of metal on the bed's back: 5 x 14 x 5 lb.
  const steel=truck({metal:{rear:5}});
  assert.deepEqual(steel.errors,[]);assert.equal(steel.weight-truck().weight,350);
  // Sloped armor is the cab's: a tenth on the cab's 1,800 of armor, none on the bed's.
  assert.equal(truck({sloped:true}).cost-truck().cost,180);
  // A roll cage counts the cab's six places.
  const cage=truck({items:[{type:"equipment",system:{kind:"rollCage",spaces:0,weight:0,cost:0}}]});
  assert.equal(cage.cost-truck().cost,900);assert.equal(cage.weight-truck().weight,14*5*6);
});

test("a bare cab is a truck with no cargo area, and bed armor needs a bed",()=>{
  const bare=truck({bed:"",armor:places(CAB_FACINGS,10)});
  assert.deepEqual(bare.errors,[]);assert.equal(bare.cargoSpaces,0);assert.equal(bare.cost,28800);assert.equal(bare.weight,7590);
  assert.deepEqual(truck({bed:""}).errors,["Bed armor needs a load bed."]);
  assert.deepEqual(truck({bed:"barge"}).errors,["Unknown load bed: barge"]);
  // Any other body ignores a bed.
  assert.deepEqual(construction({bed:"box"}).errors,construction({}).errors);assert.equal(construction({bed:"box"}).cost,construction({}).cost);
});

test("an open bed is armored underneath only, a tipping bed has no top, a tank bed needs 20 points a place",()=>{
  assert.deepEqual(truck({bed:"open"}).errors,["An open bed is armored underneath only."]);
  const open=truck({bed:"open",armor:{...places(CAB_FACINGS,10),underbodyBack:8}});
  assert.deepEqual(open.errors,[]);assert.equal(open.cargoSpaces,20);
  // Cab 10,500 + plant 15,000 + tires 1,500 + cab armor 1,800 + bed 1,100 + 8 points at $30.
  assert.equal(open.cost,30140);
  assert.deepEqual(truck({bed:"tipper"}).errors,["A tipping bed has no top to armor."]);
  assert.deepEqual(truck({bed:"tipper",armor:{...places(CAB_FACINGS,10),...places(BED_FACINGS,5),topBack:0}}).errors,[]);
  assert.deepEqual(truck({bed:"tank"}).errors,["A tank bed needs at least 20 points of armor in each place."]);
  assert.deepEqual(truck({bed:"tank",plant:"truckLarge",armor:{...places(CAB_FACINGS,10),...places(BED_FACINGS,20)}}).errors,[]);
  assert.deepEqual(truck({bed:"chilled"}).errors,[]);assert.equal(truck({bed:"chilled"}).cargoSpaces,25);
});

test("cargo rides in the bed; an open bed may be stacked past its safe load",()=>{
  const cargo=spaces=>({type:"equipment",system:{location:"cargo",spaces,weight:10,cost:0,quantity:1}});
  const loaded=truck({items:[cargo(30)]});
  assert.deepEqual(loaded.errors,[]);assert.equal(loaded.cargoUsed,30);assert.equal(loaded.usedSpaces,12);
  // What a closed bed cannot hold goes in the cab, as in any vehicle: 12 used + 6 over the bed against 17.
  assert.deepEqual(truck({items:[cargo(36)]}).errors,["Interior space exceeded."]);
  assert.deepEqual(truck({items:[cargo(35)]}).errors,[]);
  const open={bed:"open",armor:places(CAB_FACINGS,10)};
  const stacked=truck({...open,items:[cargo(28)]});
  assert.deepEqual(stacked.errors,[]);assert.equal(stacked.bedOverload,8);assert.equal(stacked.cargoSpaces,20);
  assert.equal(truck({...open,items:[cargo(20)]}).bedOverload,0);assert.equal(truck().bedOverload,0);
  // Riders sit in the cab, two spaces each, never in the bed.
  const riders=truck({passengers:2});
  assert.deepEqual(riders.errors,[]);assert.equal(riders.usedSpaces,16);assert.equal(riders.cargoUsed,0);assert.equal(riders.weight-truck().weight,300);
  assert.deepEqual(truck({passengers:3}).errors,["Interior space exceeded."]);
});

test("weapons go on the cab's front and sides and on the bed's sides and back",()=>{
  // The cab's top and underbody take a weapon as any body's do (reading 182); they have no arc on the counter.
  for(const mount of ["front","left","right","top","underbody"]){const built=truck({items:[weapon(mount)]});assert.deepEqual(built.errors,[],mount);assert.equal(built.usedSpaces,14);assert.equal(built.cargoUsed,0);}
  for(const mount of ["top","underbody","topBack","underbodyBack"])assert.equal(vehicleArc({x:0,y:0,rotation:0},{x:0,y:-5},mount,"cabOverEngine"),false,mount);
  // A weapon on the bed takes the bed's space, with its extra magazine.
  for(const mount of ["leftBack","rightBack","rear","topBack","underbodyBack"]){const built=truck({items:[weapon(mount)]});assert.deepEqual(built.errors,[],mount);assert.equal(built.usedSpaces,12);assert.equal(built.cargoUsed,2);}
  assert.equal(truck({items:[weapon("rear",{ammunition:{max:10},magazines:[{id:"m1",ammunition:{max:10},rounds:[]}]})]}).cargoUsed,3);
  assert.deepEqual(truck({items:[weapon("bedFront")]}).errors,["A bed mounts no weapon on its front."]);
  assert.deepEqual(truck({items:[weapon("cabBack")]}).errors,["A weapon cannot fire from the back of a cab that has a bed standing behind it."]);
  const open={bed:"open",armor:places(CAB_FACINGS,10)};
  assert.deepEqual(truck({...open,items:[weapon("cabBack")]}).errors,[]);assert.deepEqual(truck({bed:"",armor:places(CAB_FACINGS,10),items:[weapon("cabBack")]}).errors,[]);
  assert.deepEqual(truck({...open,items:[weapon("rear")]}).errors,["Weapons on an open bed require an armored box."]);
  // With an armored box on the open bed, up to 6 spaces of defensive weapons mount on the bed's sides/rear/top/underbody.
  assert.equal(OPEN_BED_BOX_SPACES,6);assert.deepEqual(OPEN_BED_BOX_ARMOR,{cost:11,weight:5});
  const boxed=truck({...open,bedBox:true,bedBoxArmor:places(["front","rear","left","right","top","underbody"],10),items:[weapon("rear",{spaces:4}),weapon("leftBack",{spaces:2})]});
  assert.deepEqual(boxed.errors,[]);
  // 60 points of box armor at $11 and 5 lb = $660 and 300 lb, plus 2 weapons ($1000, 200 lb).
  const plainOpen=truck({...open});
  assert.equal(boxed.cost-plainOpen.cost,660+1000);
  assert.equal(boxed.weight-plainOpen.weight,300+200);
  assert.equal(boxed.cargoUsed,6);assert.equal(boxed.bedOverload,0);
  // Over 6 spaces of weapons (including extra magazines) is refused.
  assert.deepEqual(truck({...open,bedBox:true,items:[weapon("rear",{spaces:4}),weapon("leftBack",{spaces:3})]}).errors,["An open bed's armored box holds at most 6 spaces of weapons."]);
  assert.deepEqual(truck({...open,bedBox:true,items:[weapon("rear",{spaces:6,ammunition:{max:10},magazines:[{id:"m1",ammunition:{max:10},rounds:[]}]})]}).errors,["An open bed's armored box holds at most 6 spaces of weapons."]);
  // Box armor uses the cab's armor type and metal finish (5x weight, metalCost), never cab sloped factor.
  assert.equal(truck({...open,bedBox:true,armorType:"fireproof",bedBoxArmor:{rear:10}}).cost-truck({...open,armorType:"fireproof"}).cost,220);
  const steelBox=openBedBoxSums({bed:"open",bedBox:true,metal:{rear:2}},{factors:[1,1],metalCost:2.5});
  assert.equal(steelBox.armorWeight,50);assert.equal(steelBox.armorCost,55);
  assert.equal(truck({...open,bedBox:true,sloped:true,bedBoxArmor:{rear:10}}).cost-truck({...open,sloped:true}).cost,110);
  // Refusals: box only on an open bed, box armor needs a box, non-truck cannot mount a box, no bedFront weapon, no turret.
  assert.deepEqual(truck({bed:"box",bedBox:true}).errors,["An armored box can only be mounted on an open bed."]);
  assert.deepEqual(truck({...open,bedBoxArmor:{rear:5}}).errors,["Armored box armor requires an armored box on an open bed."]);
  assert.deepEqual(construction({body:"van",bedBox:true}).errors,["Only a truck with an open bed can mount an armored box."]);
  assert.deepEqual(truck({...open,bedBox:true,items:[weapon("bedFront")]}).errors,["A bed mounts no weapon on its front."]);
  assert.deepEqual(truck({...open,bedBox:true,items:[turret(BACK_TURRET)]}).errors,["An open bed cannot carry a turret."]);
  assert.deepEqual(truck({bed:"",armor:places(CAB_FACINGS,10),items:[weapon("rear")]}).errors,["A weapon on the bed needs a load bed.","Weapon space on a facing exceeds one third of body space."]);
  // A third of the section's spaces a place: 5 of a cab's 17, 10 of a box bed's 30.
  assert.deepEqual(truck({items:[weapon("left",{spaces:5})]}).errors,[]);
  assert.deepEqual(truck({plant:"truckSmall",items:[weapon("left",{spaces:6})]}).errors,["Weapon space on a facing exceeds one third of body space."]);
  assert.deepEqual(truck({items:[weapon("rear",{spaces:10})]}).errors,[]);
  assert.deepEqual(truck({items:[weapon("rear",{spaces:11})]}).errors,["Weapon space on a facing exceeds one third of body space."]);
  // What a built truck already carries on a bed place does not raise that place's third.
  assert.deepEqual(truck({mountedSpaces:{rear:11},items:[weapon("rear",{spaces:11})]}).errors,["Weapon space on a facing exceeds one third of body space."]);
  // What is fixed to the bed must fit in it, whatever room the cab has: 30 on three places and a 4-space turret.
  const crammed=truck({items:[weapon("leftBack",{spaces:10}),weapon("rightBack",{spaces:10}),weapon("rear",{spaces:10}),turret(BACK_TURRET,4)]});
  assert.deepEqual(crammed.errors,["Load bed space exceeded by what is mounted on the bed."]);
  // Loose cargo beside them may still ride in the cab: 30 fixed fill the bed, 5 loose go in the cab's 5 free spaces.
  const cargo=spaces=>({type:"equipment",system:{location:"cargo",spaces,weight:10,cost:0,quantity:1}});
  assert.deepEqual(truck({items:[weapon("leftBack",{spaces:10}),weapon("rightBack",{spaces:10}),weapon("rear",{spaces:10}),cargo(5)]}).errors,[]);
  assert.deepEqual(truck({items:[weapon("leftBack",{spaces:10}),weapon("rightBack",{spaces:10}),weapon("rear",{spaces:10}),cargo(6)]}).errors,["Interior space exceeded."]);
  // A weapon in the bed's turret rides in the turret; its extra magazine is in the bed.
  const fed=truck({items:[turret(BACK_TURRET,2),weapon(BACK_TURRET,{ammunition:{max:10},magazines:[{id:"m1",ammunition:{max:10},rounds:[]}]})]});
  assert.deepEqual(fed.errors,[]);assert.equal(fed.usedSpaces,12);assert.equal(fed.cargoUsed,3);
});

test("a tipping bed keeps all but five spaces for its load",()=>{
  const tipper={bed:"tipper",armor:{...places(CAB_FACINGS,10),...places(BED_FACINGS,5),topBack:0}};
  assert.deepEqual(truck({...tipper,items:[weapon("rear",{spaces:3}),weapon("leftBack")]}).errors,[]);
  assert.deepEqual(truck({...tipper,items:[weapon("rear",{spaces:3}),weapon("leftBack",{spaces:3})]}).errors,["A tipping bed gives at most 5 spaces to weapons."]);
  assert.deepEqual(truck({...tipper,items:[weapon("topBack")]}).errors,["A tipping bed has no top to mount a weapon on."]);
  // Extra magazines count toward the five: a 4-space weapon with two of them takes six.
  assert.deepEqual(truck({...tipper,items:[weapon("rear",{spaces:4,ammunition:{max:10},magazines:[{id:"m1",ammunition:{max:10},rounds:[]},{id:"m2",ammunition:{max:10},rounds:[]}]})]}).errors,["A tipping bed gives at most 5 spaces to weapons."]);
  assert.deepEqual(truck({...tipper,items:[turret(BACK_TURRET)]}).errors,["A tipping bed has no top to carry a turret."]);
});

test("a truck takes one turret on its cab and one on its bed, of up to four spaces",()=>{
  assert.deepEqual(truck({items:[turret("turret",4),weapon("turret",{spaces:4})]}).errors,[]);
  // The turret on the bed takes the bed's space: plant 10, driver 2 and the cab's turret 4 in the cab.
  const two=truck({items:[turret("turret",4),turret(BACK_TURRET,4),weapon(BACK_TURRET,{spaces:4})]});
  assert.deepEqual(two.errors,[]);assert.equal(two.usedSpaces,16);assert.equal(two.cargoUsed,4);
  assert.deepEqual(truck({items:[turret("turret",2),turret("turret",2)]}).errors,["A truck's cab takes one turret and its bed the other; set one of them to the back."]);
  assert.deepEqual(truck({items:[turret("turret"),turret(BACK_TURRET),turret(BACK_TURRET)]}).errors.slice(0,1),["A truck carries at most two turrets: its cab takes one and its bed takes one."]);
  assert.match(truck({items:[turret("turret",5)]}).errors.join(" "),/Turret capacity exceeded/);
  const open={bed:"open",armor:places(CAB_FACINGS,10)};
  assert.deepEqual(truck({...open,items:[turret(BACK_TURRET)]}).errors,["An open bed cannot carry a turret."]);
  assert.deepEqual(truck({bed:"",armor:places(CAB_FACINGS,10),items:[turret(BACK_TURRET)]}).errors,["A turret on the bed needs a load bed."]);
  // A weapon may be bought for the cab's back with an open bed or none (the list's default is no bed).
  for(const body of TRUCK_BODIES){assert.equal(bodyPlatformCapacity(body),3);assert.deepEqual(vehiclePurchaseMounts(body,"box"),["front","rear","left","leftBack","right","rightBack","turret",BACK_TURRET]);
    for(const bed of ["","open"])assert.deepEqual(vehiclePurchaseMounts(body,bed),["front","rear","left","leftBack","right","rightBack","cabBack","turret",BACK_TURRET]);}
  assert.equal(vehiclePurchaseMounts("bus40").includes("cabBack"),false);assert.equal(vehiclePurchaseMounts("van").includes("cabBack"),false);
});

test("the cab's turret cannot fire back past a tall bed; the bed's turret fires all round",()=>{
  const design=bed=>({body:"cabOverEngine",bed});
  assert.equal(turretBlockedEnd([],design("box"),"turret"),"cabBack");assert.equal(turretBlockedEnd([],design("tipper"),"turret"),"cabBack");
  assert.equal(turretBlockedEnd([],design("open"),"turret"),"");assert.equal(turretBlockedEnd([],design(""),"turret"),"");assert.equal(turretBlockedEnd([],{body:"cabOverEngine"},"turret"),"");
  assert.equal(turretBlockedEnd([],design("box"),BACK_TURRET),"");assert.equal(turretBlockedEnd([],design("box"),"left"),"");
  assert.equal(turretBlockedMessage(design("box")),CAB_TURRET_BLOCKED);assert.equal(turretBlockedMessage({body:"bus40"}),TURRET_BLOCKED);
  const source={x:0,y:0,rotation:0},arc=(target,mount,options)=>vehicleArc(source,target,mount,"cabOverEngine",options);
  // North is ahead. Straight behind is in the cab's back arc; square to the cab's side is not.
  assert.equal(arc({x:0,y:5},"turret",{blockedEnd:"cabBack"}),false);assert.equal(arc({x:5,y:-0.5},"turret",{blockedEnd:"cabBack"}),true);
  assert.equal(arc({x:0,y:-5},"turret",{blockedEnd:"cabBack"}),true);assert.equal(arc({x:0,y:5},"turret"),true);assert.equal(arc({x:0,y:5},BACK_TURRET),true);
  // Fixed weapons fire through the arc of their own place.
  assert.equal(arc({x:0,y:-5},"front"),true);assert.equal(arc({x:5,y:-0.5},"front"),false);assert.equal(arc({x:5,y:-0.5},"right"),true);
  assert.equal(arc({x:5,y:0.25},"rightBack"),true);assert.equal(arc({x:-5,y:0.25},"rightBack"),false);assert.equal(arc({x:0,y:5},"rear"),true);assert.equal(arc({x:0,y:5},"cabBack"),true);
});

test("a truck is refused what an oversized vehicle cannot have",()=>{
  assert.deepEqual(truck({plant:"car3"}).errors.slice(0,1),["A truck takes a truck power plant or a truck engine."]);
  assert.deepEqual(truck({chassis:"light"}).errors,["A truck takes a standard, heavy or extra-heavy chassis."]);
  assert.match(truck({suspension:"improved"}).errors.join(" "),/A truck comes with its own suspension/);
  assert.deepEqual(truck({radial:true}).errors.slice(0,1),["Truck tires are not made as radial, off-road, racing or snow tires."]);
  assert.deepEqual(truck({wheels:6}).errors,["Wheel count does not match the body family."]);
  assert.equal(Object.hasOwn(TRUCK_REFUSED_KINDS,"weaponPod"),false);assert.match(TRUCK_REFUSED_KINDS.overdrive,/truck plant/);assert.match(TRUCK_REFUSED_KINDS.activeSuspension,/not for a truck/);
  for(const [kind,reason] of Object.entries(TRUCK_REFUSED_KINDS))assert.deepEqual(truck({items:[{type:"equipment",system:{kind,location:"equipment",spaces:0,weight:0,cost:0,durability:{value:1,max:1}}}]}).errors.filter(error=>error===reason),[reason],kind);
  // Weapon pods up to 3 spaces fit a truck; 4 spaces are refused (Compendium p. 82).
  const pod=(mount,capacity)=>({type:"component",system:{kind:"weaponPod",location:"equipment",mount,capacity,guardArmor:{value:0,max:0},quantity:1,durability:{value:1,max:1}}});
  assert.deepEqual(truck({items:[pod("left",3),pod("right",3)]}).errors,[]);
  assert.ok(truck({items:[pod("left",4),pod("right",4)]}).errors.includes("Weapon pod size exceeded for this body."));
  // Passenger bunks fit a truck (Compendium p. 90: van or larger vehicle), installed or in cargo.
  const bunk=(location="equipment")=>({type:"component",system:{kind:"bunk",location,spaces:2,weight:100,cost:500,quantity:1,durability:{value:1,max:1}}});
  assert.deepEqual(truck({items:[bunk()]}).errors,[]);
  assert.deepEqual(truck({items:[bunk("cargo")]}).errors,[]);
  // A cargo rack fits only a pickup, not a truck.
  assert.ok(truck({items:[{type:"component",system:{kind:"cargoRack",location:"equipment",spaces:0,weight:0,cost:0,durability:{value:1,max:1}}}]}).errors.includes("A cargo rack fits only a pickup."));
  // Too heavy for the cab's chassis, and for the plant.
  const heavy=truck({plant:"truckSmall",items:[{type:"equipment",system:{location:"cargo",spaces:1,weight:7000,cost:0}}]});
  assert.deepEqual(heavy.errors,["Maximum chassis load exceeded.","Insufficient power to move the loaded vehicle."]);
  // A truck engine with its tank, as on a bus.
  const engine=truck({plant:"truckGasSmall"});
  assert.equal(engine.errors.includes("A combustion engine needs an installed fuel tank."),true);
});
