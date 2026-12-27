// SPDX-License-Identifier: GPL-3.0-only
// The vehicle status schematic's view-model (issue #820): the legal armor places and sub-zones of all eleven
// families, the secondary armor, and what a viewer who may not inspect the vehicle is left with.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {BASE_FACINGS,LONG_FACINGS,YACHT_ALL_FACINGS,bodyFacings} from "../module/rules/armor-locations.mjs";
import {trailerArmorPlaces} from "../module/rules/car-trailers.mjs";
import {semiArmorPlaces} from "../module/rules/big-rigs.mjs";
import {boatArmorPlaces} from "../module/rules/boats.mjs";
import {hoverSkirtPositions} from "../module/rules/hovercraft.mjs";
import {wheelPositions} from "../module/rules/vehicles.mjs";
import {CONCEALED_RAM_PLATE_NAME,CONCEALED_TURRET_NAME,CYCLE_FACINGS,SCHEMATIC_FAMILIES,SECONDARY_FACINGS,TRUCK_GROUP_ORDER,
  facingInspector,hasBedBox,legalArmorPlaces,plateText,schematicFamily,vehicleSchematic} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";

const plate=(value,max,metal=0,metalMax=0)=>({value,max,metal,metalMax});
const armor=places=>Object.fromEntries(places.map((place,index)=>[place,plate(10+index,20+index)]));
const vehicle=(design,extra={})=>({design:{wheels:4,...design},armor:armor(legalArmorPlaces({wheels:4,...design})),...extra});
const keys=model=>model.facings.map(facing=>facing.key);
let nextId=0;
const item=(type,name,system)=>({id:`item${++nextId}`,name,type,system:{location:"equipment",mount:"front",durability:{value:3,max:3},quantity:1,...system}});
const weapon=(name,system={})=>item("weapon",name,{kind:"laser",...system});
const part=(name,system={})=>item("component",name,system);
const schematic=(system,items=[],options={})=>vehicleSchematic({system,items,...options});

test("the eleven families are told apart by body", () => {
  assert.equal(SCHEMATIC_FAMILIES.length,11);
  const bodies={midsize:"car",van:"car",cycleMedium:"cycle",trikeHeavy:"trike",formulaOne:"racing",dragster:"racing",funnyCar:"racing",minibus:"bus",bus40:"bus",
    cabOverEngine:"truck",cabLongHood:"truck",trailerMini:"carTrailer",trailer30Flatbed:"carTrailer",tractorCabover:"bigRig",semiDualFlatbed:"bigRig",
    speedboat:"water",watercraftLight:"water",yacht:"water",hoverSmall:"hovercraft",hoverCargo:"hovercraft",heliStandard:"helicopter"};
  for(const [body,family] of Object.entries(bodies))assert.equal(schematicFamily({body}),family,body);
  assert.deepEqual([...new Set(Object.values(bodies))].sort(),[...SCHEMATIC_FAMILIES].sort());
});

test("cars, trikes and racing bodies have six places", () => {
  for(const body of ["subcompact","van","trikeLight","formulaOne","canAm","sprint","minibus","tractorLongnose","hoverStandard","heliSmall"])
    assert.deepEqual(legalArmorPlaces({body}),[...BASE_FACINGS],body);
  const car=schematic(vehicle({body:"midsize"},{tires:wheelPositions({body:"midsize"},4).map(corner=>({corner,label:"",value:4,max:6}))}));
  assert.equal(car.family,"car");
  assert.equal(car.divider,null);
  assert.equal(car.runningGear.tires.length,4);
  assert.equal(car.facings[0].text,"Front · P 10/20");
  const dually=schematic(vehicle({body:"pickup",wheels:6}));
  assert.equal(dually.runningGear.positions.length,6);
});

test("a cycle is armored front and rear only, and its sidecar in six places", () => {
  const system=vehicle({body:"cycleHeavy",wheels:2,sidecar:"heavy",sidecarSide:"left"},{sidecarArmor:armor(SECONDARY_FACINGS)});
  system.armor.left=plate(2,5);
  const cycle=schematic(system);
  assert.deepEqual(keys(cycle),[...CYCLE_FACINGS]);
  assert.deepEqual(cycle.invalidFacings,["left"]);
  assert.deepEqual(cycle.zones.exposedSides.locations,["driver","plant","weapon","tire"]);
  assert.deepEqual(cycle.runningGear.positions,["front","rear"]);
  assert.deepEqual(cycle.secondary.sidecar.facings.map(facing=>facing.key),[...SECONDARY_FACINGS]);
  assert.equal(cycle.secondary.sidecar.side,"left");
  assert.equal(cycle.secondary.sidecar.attached,true);
  assert.equal(schematic({...system,sidecar:{attached:false}}).secondary.sidecar.attached,false);
  assert.equal(schematic(vehicle({body:"cycleLight",wheels:2})).secondary.sidecar,null);
  const shell=schematic(vehicle({body:"cycleMedium",wheels:2,windShell:true,windShellArmor:3}));
  assert.deepEqual(shell.zones.windShell,{closed:true,dp:5,armor:3});
});

test("a trike's three wheels follow its layout", () => {
  assert.deepEqual(schematic(vehicle({body:"trikeMedium",wheels:3})).runningGear.positions,["front","rear-left","rear-right"]);
  const reversed=schematic(vehicle({body:"trikeMedium",wheels:3,reversed:true}));
  assert.deepEqual(reversed.runningGear.positions,["front-left","front-right","rear"]);
  assert.equal(reversed.zones.layout,"twoFront");
});

test("a rail dragster names its engine position and the arc its turret loses", () => {
  const rear=schematic(vehicle({body:"dragster",enginePosition:"rear"}),[part("Turret",{kind:"turret",mount:"turret"})]);
  assert.deepEqual({value:rear.zones.enginePosition.value,blockedEnd:rear.zones.enginePosition.blockedEnd},{value:"rear",blockedEnd:"rear"});
  assert.deepEqual(rear.turrets[0].blockedEnds,["rear"]);
  const front=schematic(vehicle({body:"dragster",enginePosition:"front"}),[part("Turret",{kind:"turret",mount:"turret"})]);
  assert.equal(front.zones.enginePosition.blockedEnd,"front");
  assert.deepEqual(front.turrets[0].blockedEnds,["front"]);
  const shell=schematic(vehicle({body:"funnyCar"},{doors:{shell:"open"}}));
  assert.equal(shell.zones.shell.state,"open");
  assert.ok(shell.badges.some(badge=>badge.key==="shell"));
});

test("a minibus has six places and the long buses ten, divided at the middle", () => {
  assert.deepEqual(legalArmorPlaces({body:"bus30"}),[...LONG_FACINGS]);
  const bus=schematic(vehicle({body:"bus40",wheels:10,higherTurret:"turretBack"}),[part("Front turret",{kind:"turret",mount:"turret"}),part("Back turret",{kind:"turret",mount:"turretBack"})]);
  assert.equal(bus.facings.length,10);
  assert.equal(bus.divider,"midpoint");
  assert.deepEqual(bus.groups.map(group=>group.facings),[["front","left","right","top","underbody"],["rear","leftBack","rightBack","topBack","underbodyBack"]]);
  assert.equal(bus.runningGear.positions.length,10);
  const [front,back]=bus.turrets;
  assert.equal(back.higher,true);
  assert.equal(front.higher,false);
  assert.deepEqual(front.blockedEnds,["rear"]);
  assert.equal(back.face,"topBack");
  assert.equal(schematic(vehicle({body:"minibus"})).divider,null);
  // A lone back turret is not "the higher one": there is no other to stand above.
  const lone=schematic(vehicle({body:"bus40",wheels:10,higherTurret:"turretBack"}),[part("Back turret",{kind:"turret",mount:"turretBack"})]);
  assert.equal(lone.turrets[0].higher,false);
});

test("a ten-wheel truck lists cab and bed in twelve places, with the bed's own limits and the armored box", () => {
  assert.equal(TRUCK_GROUP_ORDER.length,12);
  assert.deepEqual([...TRUCK_GROUP_ORDER].sort(),[...bodyFacings("cabOverEngine")].sort());
  const box=schematic(vehicle({body:"cabOverEngine",bed:"box",wheels:10}));
  assert.deepEqual(keys(box),[...TRUCK_GROUP_ORDER]);
  assert.equal(box.divider,"cabJoin");
  assert.equal(box.cabShare,1/3);
  assert.deepEqual(box.groups.map(group=>[group.key,group.facings.length]),[["cab",6],["bed",6]]);
  assert.deepEqual(box.exposure,{tallBed:true,cabBack:false,bedFront:true});
  assert.equal(box.runningGear.positions.length,10);
  assert.equal(box.facings.find(facing=>facing.key==="rear").label,"Bed back");
  const open=schematic(vehicle({body:"cabLongHood",bed:"open",bedBox:true,wheels:10},{bedBoxArmor:armor(SECONDARY_FACINGS)}));
  assert.deepEqual(keys(open),["front","left","right","top","underbody","cabBack","underbodyBack"]);
  assert.deepEqual(open.exposure,{tallBed:false,cabBack:true,bedFront:false});
  assert.deepEqual(open.secondary.bedBox.facings.map(facing=>facing.key),[...SECONDARY_FACINGS]);
  assert.equal(open.secondary.bedBox.facings[0].text,"Front · P 10/20");
  // The box goes on an open bed only.
  assert.equal(hasBedBox({body:"cabOverEngine",bed:"box",bedBox:true}),false);
  assert.ok(!keys(schematic(vehicle({body:"cabOverEngine",bed:"tipper",wheels:10}))).includes("topBack"));
  assert.deepEqual(keys(schematic(vehicle({body:"cabOverEngine",bed:"",wheels:10}))),["front","left","right","top","underbody","cabBack"]);
  const tipper=schematic(vehicle({body:"cabOverEngine",bed:"tipper",wheels:10},{turnState:{tipper:{position:14,mode:"raising"}}}));
  assert.deepEqual(tipper.zones.tipper,{mode:"raising",percent:40,spilling:false});
  assert.ok(tipper.badges.some(badge=>badge.label==="Tipping bed raised 40%"));
});

test("car trailers have one, two, five, eight, six or ten places", () => {
  const places=(body,conversion="")=>legalArmorPlaces({body,trailerConversion:conversion});
  assert.deepEqual(places("trailer10Flatbed"),["underbody"]);
  assert.deepEqual(places("trailer25Flatbed"),["underbody","underbodyBack"]);
  assert.equal(places("trailer15Van","dumper").length,5);
  assert.equal(places("trailer30Van","dumper").length,8);
  assert.equal(places("trailer6Van").length,6);
  assert.equal(places("trailer20Van","reefer").length,10);
  for(const [body,conversion] of [["trailerMini",""],["trailer15Van","dumper"],["trailer30Van","dumper"],["trailer20Flatbed",""]])
    assert.deepEqual(places(body,conversion),trailerArmorPlaces(body,conversion));
  const dumper=schematic(vehicle({body:"trailer30Van",trailerConversion:"dumper",wheels:8,chassis:"heavy"}));
  assert.ok(!keys(dumper).includes("top")&&!keys(dumper).includes("topBack"));
  assert.equal(dumper.runningGear.positions.length,8);
  assert.ok(dumper.runningGear.positions.every(corner=>corner.startsWith("rear")));
  assert.ok(dumper.zones.tongue.dp>0);
  const flatbed=schematic(vehicle({body:"trailer15Flatbed",bedBox:true},{bedBoxArmor:armor(SECONDARY_FACINGS)}));
  assert.deepEqual(keys(flatbed),["underbody"]);
  assert.equal(flatbed.secondary.bedBox.facings.length,6);
  assert.equal(schematic(vehicle({body:"trailer15Van",bedBox:true})).secondary.bedBox,null);
});

test("big rigs: tractors in six places, 40-foot trailers in two, four, eight or ten", () => {
  const tractor=schematic(vehicle({body:"tractorSleeperCabover",wheels:10,fifthWheelGuard:6,windjammer:true,windjammerArmor:4,sleeperAreas:1}),[part("Turret",{kind:"turret",mount:"turret"})]);
  assert.equal(tractor.facings.length,6);
  assert.deepEqual(tractor.zones.fifthWheel,{dp:8,guard:6});
  assert.deepEqual(tractor.zones.windjammer,{armor:4,retractable:false,lowered:false,blocksFrontTurret:true});
  assert.deepEqual(tractor.turrets[0].blockedEnds,["front"]);
  assert.ok(tractor.badges.some(badge=>badge.key==="sleeper"));
  assert.equal(tractor.runningGear.positions.length,10);
  assert.deepEqual(legalArmorPlaces({body:"semiFlatbed"}),["underbody","underbodyBack"]);
  assert.deepEqual(legalArmorPlaces({body:"semiDualFlatbed"}),["underbody","underbodyBack","top","topBack"]);
  assert.equal(legalArmorPlaces({body:"semiDumper"}).length,8);
  for(const body of ["semiVan","semiReefer","semiTanker"])assert.deepEqual(legalArmorPlaces({body}),[...LONG_FACINGS]);
  for(const body of ["semiFlatbed","semiDualFlatbed","semiDumper","semiVan"])assert.deepEqual(legalArmorPlaces({body}),semiArmorPlaces(body));
  const semi=schematic(vehicle({body:"semiVan",wheels:8,kingpin:"explosive",emergencyPlate:true}));
  assert.equal(semi.runningGear.positions.length,8);
  assert.equal(semi.zones.fullTrailer,false);
  assert.deepEqual(semi.zones.landingLegs,{dp:5});
  assert.equal(semi.zones.kingpin,"explosive");
  const full=schematic(vehicle({body:"semiTanker",wheels:12,trailerFrontWheels:4}));
  assert.equal(full.zones.fullTrailer,true);
  assert.equal(full.runningGear.positions.length,12);
  const dual=schematic(vehicle({body:"semiDualFlatbed",wheels:8,bedBox:true},{bedBoxArmor:armor(SECONDARY_FACINGS)}));
  assert.equal(dual.facings.length,4);
  assert.equal(dual.secondary.bedBox.facings.length,6);
});

test("water bodies: three places, five to seven, and a yacht's twelve", () => {
  assert.deepEqual(legalArmorPlaces({body:"watercraftMedium"}),["front","rear","underbody"]);
  assert.equal(legalArmorPlaces({body:"speedboat"}).length,5);
  assert.equal(legalArmorPlaces({body:"speedboat",boatTop:"half"}).length,6);
  assert.equal(legalArmorPlaces({body:"speedboat",boatTop:"full",boatDeck:true}).length,7);
  assert.deepEqual(legalArmorPlaces({body:"speedboat",boatTop:"full",boatDeck:true}),boatArmorPlaces("speedboat",{top:"full",deck:true}));
  const yacht=schematic(vehicle({body:"yacht",boatTop:"full",propellers:2,weightedKeel:true}));
  assert.deepEqual([...keys(yacht)].sort(),[...YACHT_ALL_FACINGS].sort());
  assert.equal(yacht.facings.length,12);
  assert.equal(yacht.familyLabel,"Yacht");
  assert.equal(yacht.divider,"midpoint");
  assert.deepEqual({kind:yacht.zones.kind,propellers:yacht.zones.propellers,weightedKeel:yacht.zones.weightedKeel},{kind:"yacht",propellers:2,weightedKeel:true});
  assert.equal(yacht.runningGear.kind,"hull");
  // A saved roof setting the hull rules do not know reads as no roof.
  assert.equal(legalArmorPlaces({body:"dinghy",boatTop:"sail"}).length,5);
  const jet=schematic(vehicle({body:"watercraftLight",wheels:0}));
  assert.equal(jet.familyLabel,"Personal watercraft");
  assert.deepEqual(jet.runningGear.tires,[]);
  const amphibious=schematic(vehicle({body:"midsize"},{amphibious:{water:true}}));
  assert.ok(amphibious.badges.some(badge=>badge.label==="Amphibious: afloat"));
  assert.ok(schematic(vehicle({body:"midsize"},{amphibious:{water:false}})).badges.some(badge=>badge.label==="Amphibious: on the road"));
});

test("hovercraft: four skirts on six places, six skirts on ten, fans and the rear block", () => {
  const small=schematic(vehicle({body:"hoverSmall",wheels:0,thrustFans:2,skirtGuards:[4,{plastic:0,metal:2}],fanArmor:[3,3,5]}));
  assert.equal(small.facings.length,6);
  assert.deepEqual(small.zones.skirts.map(skirt=>skirt.key),[...hoverSkirtPositions("hoverSmall")]);
  assert.equal(small.zones.skirts.length,4);
  assert.deepEqual(small.zones.skirts[0].guard,{plastic:4,metal:0});
  assert.deepEqual(small.zones.skirts[1].guard,{plastic:0,metal:2});
  assert.equal(small.zones.skirts[2].guard,null);
  assert.ok(small.zones.skirts.every(skirt=>skirt.max>0&&skirt.value===skirt.max));
  assert.deepEqual(small.zones.fans.thrust,{total:2,alive:2});
  assert.deepEqual(small.zones.fans.armor,[3,3,5]);
  assert.equal(small.zones.rearTurretBlocked,false);
  assert.equal(small.runningGear.kind,"skirts");
  const cargo=schematic(vehicle({body:"hoverCargo",wheels:0,thrustFans:4},{turnState:{hover:{skirts:{front:{value:0,max:32}},thrustFansAlive:3,plenumCollapsed:true}}}),
    [part("Turret",{kind:"turret",mount:"turret"})]);
  assert.equal(cargo.facings.length,10);
  assert.equal(cargo.zones.skirts.length,6);
  assert.equal(cargo.zones.skirts[0].destroyed,true);
  assert.equal(cargo.zones.rearTurretBlocked,true);
  assert.deepEqual(cargo.turrets[0].blockedEnds,["rear"]);
  assert.deepEqual(cargo.zones.fans.thrust,{total:4,alive:3});
  assert.deepEqual(cargo.badges.map(badge=>badge.key),["plenum","rearBlock"]);
  // The live status the sheet already builds is taken when it is handed in.
  const live=schematic(vehicle({body:"hoverSmall",wheels:0,thrustFans:3}),[],{craft:{hover:{liftFanAlive:false,thrustFansAlive:1}}});
  assert.equal(live.zones.fans.lift.alive,false);
  assert.equal(live.zones.fans.thrust.alive,1);
});

test("helicopters: underbody turrets, rotors, landing gear and weapon wings", () => {
  const heli=schematic(vehicle({body:"heliStandard",wheels:0,mainRotorArmor:6,tailRotorArmor:2,weaponWingSize:2,wingArmor:5,maneuverFoils:1}),
    [part("Turret",{kind:"turret",mount:"turret"})],{craft:{helicopter:{mainRotorDP:4,mainRotorMaxDP:5,tailRotorDP:3,tailRotorMaxDP:3,airborne:true}}});
  assert.equal(heli.family,"helicopter");
  assert.equal(heli.facings.length,6);
  assert.equal(heli.turrets[0].face,"underbody");
  assert.deepEqual(heli.zones.rotors.map(rotor=>[rotor.key,rotor.value,rotor.max,rotor.armor]),[["main",4,5,6],["tail",3,3,2]]);
  assert.deepEqual(heli.zones.landingGear,{kind:"skids",retractable:false,state:"fixed",dp:12});
  assert.deepEqual(heli.zones.wings,{size:2,armor:5,sides:["left","right"]});
  assert.equal(heli.zones.mixedArmor,false);
  assert.equal(heli.zones.airborne,true);
  assert.equal(heli.runningGear.kind,"landingGear");
  // A turret under the body is inspected with the underbody.
  assert.equal(facingInspector(heli,"underbody").turrets.length,1);
  assert.equal(facingInspector(heli,"top").turrets.length,0);
  const coaxial=schematic(vehicle({body:"heliSmall",wheels:0,cacr:true,pontoons:true}));
  assert.deepEqual(coaxial.zones.rotors.map(rotor=>rotor.label),["Coaxial counter-rotating rotors"]);
  assert.equal(coaxial.zones.landingGear.kind,"pontoons");
  const wheeled=schematic(vehicle({body:"heliTransport",wheels:3,retractableLandingGear:true},{turnState:{heli:{gearState:"retracted"}}}));
  assert.deepEqual(wheeled.zones.landingGear,{kind:"wheels",wheels:3,retractable:true,state:"retracted"});
  assert.deepEqual(wheeled.runningGear.positions,["front","rear-left","rear-right"]);
  // A road and air hybrid keeps its road family and gains the rotor zone.
  const hybrid=schematic(vehicle({body:"midsize",grasshopper:true}));
  assert.equal(hybrid.family,"car");
  assert.equal(hybrid.zones.rotorcraft.hybrid,true);
  assert.equal(hybrid.zones.rotorcraft.turretFace,"top");
  assert.ok(hybrid.badges.some(badge=>badge.label==="Road and air hybrid"));
});

test("a plate keeps its four values, and a place worn to nothing is marked breached", () => {
  const system=vehicle({body:"midsize"});
  system.armor.front=plate(0,30,0,5);
  system.armor.rear=plate(24,30,4,5);
  system.armor.top=plate(0,0);
  const model=schematic(system),place=key=>model.facings.find(facing=>facing.key===key);
  assert.deepEqual({plastic:place("rear").plastic,metal:place("rear").metal},{plastic:{value:24,max:30},metal:{value:4,max:5}});
  assert.equal(place("rear").text,"Rear · P 24/30 M 4/5");
  assert.equal(place("front").breached,true);
  assert.equal(place("rear").breached,false);
  // A place never armored is not a breach.
  assert.equal(place("top").breached,false);
  assert.equal(plateText("Front",{plastic:{value:1,max:2},metal:{value:0,max:0}}),"Front · P 1/2");
});

test("labels come through the lookup the sheet hands in, and fall back to English without one", () => {
  const model=schematic(vehicle({body:"cabOverEngine",bed:"box",wheels:10}),[],{i18n:key=>key==="BA.Schematic.Cab"?"Kabine":key});
  assert.equal(model.groups[0].label,"Kabine");
  assert.equal(model.groups[1].label,"Bed");
  assert.equal(schematic(vehicle({body:"midsize"}),[],{i18n:{localize:()=>{throw new Error("no table");}}}).familyLabel,"Car");
});

const concealedItems=()=>[
  weapon("Front laser",{mount:"front",lastFired:"enc1:2:3"}),
  weapon("Covered gun",{kind:"projectile",mount:"left",weaponCover:true,coverClosed:true}),
  weapon("Patched laser",{mount:"right",portPatch:"whole"}),
  weapon("Packed laser",{location:"cargo"}),
  weapon("Roof laser",{mount:"turret"}),
  weapon("Hidden laser",{mount:"turretBack"}),
  part("Plain turret",{kind:"turret",mount:"turret",manned:true,assignedCrew:"crew1"}),
  part("Pop-up",{kind:"turret",mount:"turretBack",popUp:true,turretRaised:false}),
  part("Real plate",{kind:"ramplate"}),
  part("Tin plate",{kind:"decoyRamplate",mount:"rear"}),
  part("Hub",{kind:"wheelHub",guardCorner:"front-left",guardArmor:{value:4,max:4}}),
  part("Guard",{kind:"wheelguard",guardCorner:"front-left",guardArmor:{value:3,max:3},guardMetal:{value:0,max:0}}),
  part("Tin guard",{kind:"wheelguard",guardFake:true,guardCorner:"front-right",guardArmor:{value:1,max:1}}),
  part("Shot guard",{kind:"wheelguard",guardCorner:"rear-left",guardArmor:{value:0,max:3},guardMetal:{value:0,max:0}}),
  part("Left pod",{kind:"weaponPod",mount:"left",capacity:2,guardArmor:{value:5,max:5}}),
  weapon("Pod rocket",{kind:"projectile",repairClass:"rocket",mount:"front",podSide:"left"}),
  part("Roof box",{kind:"carTopCarrier",capacity:4,carrierArmor:{front:{value:2,max:3}}}),
  part("Spare tire",{kind:"spareTire",location:"cargo",inCarrier:true})];

test("a viewer who may not inspect the vehicle gets no concealed detail", () => {
  const system=vehicle({body:"bus40",wheels:10}),items=concealedItems(),encounter={active:true,id:"enc1"};
  const seen=schematic(system,items,{inspector:false,encounter}),full=schematic(system,items,{inspector:true,encounter});
  const text=JSON.stringify(seen);
  for(const name of ["Covered gun","Patched laser","Packed laser","Hidden laser","Pop-up","Tin plate","Real plate","Hub","Tin guard","Pod rocket","Spare tire","Plain turret","crew1"])
    assert.ok(!text.includes(name),`${name} is concealed`);
  for(const key of ["weapons","hubs"])assert.ok(!Object.hasOwn(seen,key),key);
  for(const word of ["decoy","popUp","lowered","gunner","manned","cargo","rocketOnly","ejector"])assert.ok(!text.includes(`"${word}"`),word);
  // The lowered pop-up turret is not there; the raised one is a plain "Turret" with no gunner marker.
  assert.deepEqual(seen.turrets.map(turret=>[turret.place,turret.label,turret.intact]),[["turret",CONCEALED_TURRET_NAME,true]]);
  assert.equal(full.turrets.length,2);
  assert.equal(full.turrets[0].gunner,true);
  assert.equal(full.turrets[1].lowered,true);
  // Real and imitation ram plates read alike.
  assert.deepEqual(seen.ramPlates,[{label:CONCEALED_RAM_PLATE_NAME,mount:"front",sidecar:false},{label:CONCEALED_RAM_PLATE_NAME,mount:"rear",sidecar:false}]);
  assert.deepEqual(full.ramPlates.map(ram=>ram.decoy),[false,true]);
  // Whole wheel guards read alike, real or not; one shot away is gone.
  assert.deepEqual(seen.wheelGuards,[{corner:"front-left",label:"Wheel guard"},{corner:"front-right",label:"Wheel guard"}]);
  assert.equal(full.wheelGuards.length,3);
  // A pod is a pod: nothing of what is in it.
  assert.deepEqual(seen.pods,[{side:"left",label:"Weapon pod"}]);
  assert.equal(full.pods[0].weapons[0].name,"Pod rocket");
  // The carrier's armor is public; its cargo is not.
  assert.deepEqual(Object.keys(seen.carrier),["faces"]);
  assert.equal(seen.carrier.faces[0].value,2);
  assert.equal(full.carrier.cargo[0].name,"Spare tire");
  assert.equal(full.hubs.length,1);
  // Declared ports name a class and a place, never the weapon; the covered, patched, packed and lowered ones are left out.
  assert.ok(seen.declaredPorts.every(port=>!/Front laser|Roof laser/.test(port.text)));
  assert.deepEqual(seen.declaredPorts.map(port=>port.mount).sort(),["front","front","turret"]);
  assert.deepEqual(seen.weaponsSeenFiring,["Front laser, front"]);
  const front=facingInspector(seen,"front");
  assert.ok(!Object.hasOwn(front,"weapons"));
  assert.equal(front.ports.length,2);
  assert.equal(front.ramPlates.length,1);
  assert.ok(facingInspector(full,"front").weapons.some(entry=>entry.name==="Front laser"));
  assert.equal(facingInspector(seen,"deck"),null);
});

test("an imitation turret looks like any other until it is destroyed, then it is gone", () => {
  const system=vehicle({body:"midsize"});
  const real=schematic(system,[part("Turret",{kind:"turret",mount:"turret"})]).turrets;
  const fake=schematic(system,[part("Tin turret",{kind:"fakeTurret",mount:"turret",durability:{value:1,max:1}})]).turrets;
  assert.deepEqual(fake,real);
  assert.deepEqual(schematic(system,[part("Tin turret",{kind:"fakeTurret",mount:"turret",durability:{value:0,max:1}})]).turrets,[]);
  // A real turret shot to pieces is still a wreck on the roof.
  assert.equal(schematic(system,[part("Turret",{kind:"turret",mount:"turret",durability:{value:0,max:3}})]).turrets[0].intact,false);
  // Packed in the cargo, neither is on the roof.
  assert.deepEqual(schematic(system,[part("Turret",{kind:"turret",mount:"turret",location:"cargo"})]).turrets,[]);
  const owner=schematic(system,[part("Tin turret",{kind:"fakeTurret",mount:"turret",durability:{value:0,max:1}})],{inspector:true}).turrets;
  assert.deepEqual([owner[0].decoy,owner[0].intact,owner[0].label],[true,false,"Tin turret"]);
});

test("a lowered pop-up turret leaves no trace on the turret that can be seen", () => {
  const system=vehicle({body:"bus40",wheels:10,higherTurret:"turretBack"});
  const items=[part("Pop-up",{kind:"turret",mount:"turret",popUp:true,turretRaised:false}),part("Back turret",{kind:"turret",mount:"turretBack"})];
  const alone=schematic(system,[items[1]]).turrets,seen=schematic(system,items).turrets;
  assert.deepEqual(seen,alone);
  assert.equal(seen[0].higher,false);
  assert.deepEqual(seen[0].blockedEnds,[]);
  // The owner sees both, and which stands higher.
  assert.deepEqual(schematic(system,items,{inspector:true}).turrets.map(turret=>[turret.place,turret.higher,turret.lowered]),[["turret",false,true],["turretBack",true,false]]);
});

test("a ram plate on a sidecar is not on the cycle's own front", () => {
  const system=vehicle({body:"cycleHeavy",wheels:2,sidecar:"heavy"});
  const model=schematic(system,[part("Plate",{kind:"ramplate",onSidecar:true}),part("Own plate",{kind:"decoyRamplate"})]);
  assert.equal(model.ramPlates.length,2);
  assert.deepEqual(facingInspector(model,"front").ramPlates,[{label:CONCEALED_RAM_PLATE_NAME,mount:"front",sidecar:false}]);
});

test("an imitation weapon is declared as a port, and marked only from close by", () => {
  const system=vehicle({body:"midsize"}),items=[part("Tin laser",{kind:"fakeWeapon",portClass:"laser",mount:"left"})];
  const far=schematic(system,items).declaredPorts,near=schematic(system,items,{revealDecoys:true}).declaredPorts;
  assert.equal(far[0].text,"laser, left");
  assert.equal(near[0].text,"laser, left (1 fake)");
});

test("the view-models read no Foundry global and name no coined term", async () => {
  const folder=new URL("../module/sheets/view-models/",import.meta.url);
  const files=readdirSync(folder).filter(name=>name.endsWith(".mjs"));
  assert.deepEqual(files.sort(),["driver-telemetry-vm.mjs","i18n.mjs","item-sheet-vm.mjs","record-permissions.mjs","vehicle-schematic-vm.mjs","vehicle-telemetry-vm.mjs"]);
  // The rulebooks' own names for things are kept for search alone; no label a view-model shows may carry one.
  const {TERM_KEYS,vehicleTerms,personalTerms}=await import("../module/data/also-called.mjs");
  const coined=new Set([...TERM_KEYS.vehicle.flatMap(key=>vehicleTerms(key)),...TERM_KEYS.personal.flatMap(key=>personalTerms(key))]
    .filter(term=>typeof term==="string"&&term.length>4).map(term=>term.toLocaleLowerCase()));
  assert.ok(coined.size>50);
  for(const file of files) {
    const source=readFileSync(new URL(file,folder),"utf8");
    assert.ok(source.startsWith("// SPDX-License-Identifier: GPL-3.0-only\n"),`${file} SPDX header`);
    for(const global of ["game","foundry","ui","canvas","Hooks","CONFIG","ChatMessage","globalThis","document.querySelector","window"])
      assert.ok(!new RegExp(`(^|[^.\\w"'\`])${global.replace(".","\\.")}\\s*[.\\[(]`,"m").test(source),`${file} reads ${global}`);
    // Text a person reads: a literal with a space in it or a capital at its start. Keys and kinds are neither.
    const strings=[...source.matchAll(/"([^"\n]*)"/g)].map(match=>match[1]).filter(value=>/\s/.test(value)||/^[A-Z]/.test(value)).map(value=>value.toLocaleLowerCase());
    for(const term of coined)assert.ok(!strings.some(value=>value.includes(term)),`${file} shows the coined term "${term}"`);
  }
});
