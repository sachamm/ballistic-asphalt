// SPDX-License-Identifier: GPL-3.0-only
// Tractors, 40-foot semitrailers & full trailers, fifth wheel & guard, kingpins,
// ramps, vehicle-as-cargo spaces, emergency plate, windjammer, trucker skill,
// 90-degree jackknife, ultra-slow 2.5 mph moves, loose semi vs full trailer,
// steamrollering, schema round-trip and record locks (#28, Track B slice 3a).
import test,{after} from "node:test";
import assert from "node:assert/strict";
import {BODIES,BUNK_BODIES,construction,originalConstruction} from "../module/rules/construction.mjs";
import {
  ASSAULT_RAMP,EMERGENCY_PLATE,FIFTH_WHEEL_DP,FIFTH_WHEEL_GUARD,FIFTH_WHEEL_REPAIR_COST,
  FIFTH_WHEEL_TARGET_MOD,KINGPINS,LANDING_LEG_DP,LOOSE_FULL_TRAILER_DECEL,LOOSE_FULL_TRAILER_HC,
  LOOSE_SEMI_DECEL,LOOSE_SEMI_HC,RIGS_OFFERED,RIG_LOCKED,RIG_TOW_GEOMETRY,SEMI_ARMOR,
  SEMI_DUMPER_WEAPON_SPACES,SEMI_FLATBED_BOX_ARMOR,SEMI_FLATBED_BOX_SPACES,SEMI_TRAILERS,
  SEMI_TRAILER_LENGTH,SEMI_TRAILER_NAMES,SLEEPER_AREA_SPACES,TRACTOR_BODIES,TRACTOR_BODY_NAMES,
  TRACTOR_COUPLED_HC,TRACTOR_GAS_ENGINES,TRACTOR_LENGTH,TRACTOR_PLANTS,TRACTOR_SOLO_HC,
  TRACTOR_WHEELS,ULTRA_SLOW_SPEED,WHEEL_RAMPS,WINDJAMMER,WINDJAMMER_ARMOR,WINDJAMMER_RETRACT,
  emergencyPlateConstruction,fifthWheelDamage,fifthWheelGuardConstruction,isBigRigBody,
  isFullTrailer,isSemiTrailer,isSleeperTractor,isTractorBody,isTractorPlant,kingpinConstruction,
  looseBigTrailerControl,looseBigTrailerImpactFormula,looseBigTrailerProfile,looseBigTrailerStep,
  rampsConstruction,semiArmorPlaces,semiFlatbedBoxSums,semiFlatbedSpill,semiFlatbedSpillChance,
  semiMaxTurrets,semiTrailerBodyRow,semiTrailerWheels,tractorBodyRow,ultraSlowMove,
  vehicleCargoSpaces,windjammerBlocksFrontTurret,windjammerConstruction,windjammerPowerUsage
} from "../module/rules/big-rigs.mjs";
import {SEMI_JACKKNIFE_ANGLE,coupledTrailerPose,followTrailerPose,isJackknifed,jackknifeCheck,towingManeuverRefusal} from "../module/rules/trailer-movement.mjs";
import {isOversizedBody,oversizedTerrain} from "../module/rules/oversized.mjs";
import {OPTIONAL_SKILLS,VEHICLE_SKILLS} from "../module/rules/characters.mjs";
import {counterSize,drivingAbility,vehicleSkill,wheelPositions} from "../module/rules/vehicles.mjs";
import {BASE_FACINGS,LONG_FACINGS,bodyFacings,isLongBody} from "../module/rules/armor-locations.mjs";
import {targetSizeModifier} from "../module/rules/target-size.mjs";
import {LOW_HEIGHT_FT,RIG_HEIGHT_FT,TALL_HEIGHT_FT,bodyHeightFeet} from "../module/rules/vehicle-heights.mjs";
import {runOverChance,runOverHazard} from "../module/rules/run-over.mjs";
import {attackModifiers} from "../module/rules/combat.mjs";
import {BACK_TURRET,bodyPlatformCapacity,turretBlockedEnd,turretBlockedMessage,turretCapacity,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {bodyPodCapacity} from "../module/rules/weapon-pods.mjs";
import {cornerMounts} from "../module/rules/corner-mounts.mjs";
import {tireSize,wheelSpecs} from "../module/rules/tire-fit.mjs";
import {consumeMovement,movementSchedule} from "../module/rules/movement.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {reopened} from "./support/data-model.mjs";

assert.equal(RIGS_OFFERED,false);
for(const key of [...Object.keys(TRACTOR_BODIES),...Object.keys(SEMI_TRAILERS)])assert.equal(Object.hasOwn(BODIES,key),false);
for(const key of Object.keys(TRACTOR_BODIES))BODIES[key]=tractorBodyRow(key);
for(const key of Object.keys(SEMI_TRAILERS))BODIES[key]=semiTrailerBodyRow(key);
after(()=>{for(const key of [...Object.keys(TRACTOR_BODIES),...Object.keys(SEMI_TRAILERS)])delete BODIES[key];});

const td=(body="tractorCabover",extra={})=>({body,chassis:"standard",suspension:"heavy",plant:"truckRegular",tire:"standard",wheels:10,crew:1,gunners:0,passengers:0,armor:Object.fromEntries(BASE_FACINGS.map(f=>[f,10])),...extra});
const sd=(body="semiVan",extra={})=>({body,chassis:"standard",suspension:"heavy",tire:"standard",trailerFrontWheels:extra.trailerFrontWheels??0,wheels:semiTrailerWheels(extra.trailerFrontWheels??0),kingpin:"standard",crew:0,gunners:0,passengers:0,armor:Object.fromEntries(semiArmorPlaces(body).map(f=>[f,body==="semiTanker"?20:10])),...extra});
const gun=(mount,spaces=1,extra={})=>({id:`w-${mount}-${spaces}`,name:`Gun ${mount}`,type:"weapon",system:{kind:"projectile",mount,location:"equipment",weight:150,cost:1000,spaces,quantity:1,durability:{value:3,max:3},ammunition:{value:10,max:10},...extra}});
const tur=(mount="turret",capacity=4)=>({id:`t-${mount}`,name:`Turret ${mount}`,type:"component",system:{kind:"turret",mount,location:"equipment",weight:400,cost:3500,spaces:2,capacity,quantity:1,durability:{value:5,max:5}}});

test("Compendium p. 62 tractors, plants, HC, chassis, tires, sleeper areas and fifth wheel guard",()=>{
  const exp={tractorCabover:[12000,3500,10000,19,30,14],tractorLongnose:[14000,3700,11000,22,32,15],tractorSleeperCabover:[17000,3900,12000,24,32,15],tractorSleeperLongnose:[20000,4100,13500,27,34,16]};
  for(const [b,r] of Object.entries(exp)) {
    assert.deepEqual(TRACTOR_BODIES[b],r);assert.ok(TRACTOR_BODY_NAMES[b]);
    assert.equal(isTractorBody(b)&&isBigRigBody(b)&&isOversizedBody(b)&&!isLongBody(b),true);
    assert.deepEqual([bodyFacings(b).length,counterSize(b).height,bodyHeightFeet(b),targetSizeModifier({body:b,side:"left"}),targetSizeModifier({body:b,side:"front"})],[6,TRACTOR_LENGTH/15,RIG_HEIGHT_FT,1,0]);
  }
  assert.deepEqual([isSleeperTractor("tractorCabover"),isSleeperTractor("tractorSleeperCabover"),isSleeperTractor("tractorSleeperLongnose")],[false,true,true]);
  const solo=construction(td());
  assert.deepEqual([solo.valid,solo.handlingClass,solo.wheels,solo.fifthWheelDP,solo.weight,solo.maxLoad,solo.cost,solo.usedSpaces,solo.acceleration,solo.topSpeed],[true,TRACTOR_SOLO_HC,TRACTOR_WHEELS,FIFTH_WHEEL_DP,8090,10000,30300,12,2.5,165]);
  const coupled=construction(td("tractorCabover",{towedWeight:20000}));
  assert.deepEqual([coupled.valid,coupled.handlingClass,coupled.weight,coupled.topSpeed],[true,TRACTOR_COUPLED_HC,8090,115]);
  assert.equal(construction(td("tractorCabover",{towedWeight:35000})).valid,false);
  for(const p of ["truckSmall","truckMedium","truckGasSmall","truckGasMedium","car3"])assert.equal(isTractorPlant(p)||construction(td("tractorCabover",{plant:p})).valid,false);
  for(const p of TRACTOR_PLANTS)assert.equal(isTractorPlant(p),true);
  for(const e of TRACTOR_GAS_ENGINES)assert.equal(construction(td("tractorSleeperLongnose",{chassis:"extraHeavy",plant:e,items:[fuelTankPart("armored",15)]})).valid,true);
  assert.deepEqual([construction(td("tractorCabover",{chassis:"light"})).valid,construction(td("tractorCabover",{chassis:"heavy"})).maxLoad,construction(td("tractorCabover",{chassis:"extraHeavy"})).maxLoad],[false,11000,12000]);
  assert.deepEqual([construction(td("tractorSleeperCabover",{sleeperAreas:1})).usedSpaces,construction(td("tractorCabover",{sleeperAreas:1})).valid],[12+SLEEPER_AREA_SPACES,false]);
  assert.deepEqual([construction(td("tractorCabover",{passengers:1})).usedSpaces,construction(td("tractorCabover",{hitch:"heavy"})).valid],[14,false]);
  assert.deepEqual([FIFTH_WHEEL_DP,FIFTH_WHEEL_TARGET_MOD,FIFTH_WHEEL_REPAIR_COST,FIFTH_WHEEL_GUARD.maxWeight,FIFTH_WHEEL_GUARD.maneuverCap],[8,-6,150,200,3]);
  assert.deepEqual(fifthWheelGuardConstruction({body:"tractorCabover",fifthWheelGuard:20}),{cost:300,weight:200,points:20,errors:[]});
  assert.ok(fifthWheelGuardConstruction({body:"tractorCabover",fifthWheelGuard:21}).errors.length>0&&fifthWheelGuardConstruction({body:"tractorCabover",fifthWheelGuard:19},{factors:[1.1,1.1]}).errors.length>0&&fifthWheelGuardConstruction({body:"midsize",fifthWheelGuard:5}).errors.length>0);
  assert.deepEqual(fifthWheelDamage({amount:6,guardArmor:10,fifthWheelDP:8}),{guardRemaining:4,absorbed:6,dpLost:0,remainingDP:8,broken:false});
  assert.deepEqual(fifthWheelDamage({amount:18,guardArmor:10,fifthWheelDP:8}),{guardRemaining:0,absorbed:10,dpLost:8,remainingDP:0,broken:true});
  assert.equal(towingManeuverRefusal({towing:true,fifthWheelGuard:10,kind:"bend",baseDifficulty:3}),"");
  assert.match(towingManeuverRefusal({towing:true,fifthWheelGuard:10,kind:"bend",baseDifficulty:4}),/fifth wheel guard/);
  assert.throws(()=>planVehicleMove({speed:30,body:"tractorCabover",phase:1,stamp:1,local:{spent:0,maneuvered:false},geometry:{pose:{x:0,y:0,rotation:0},length:1.5,width:0.5,scale:15},conditions:{surface:"paved",weather:"dry",bank:"flat"},towing:true,fifthWheelGuard:10},{kind:"bend",angle:60,distance:1}),/fifth wheel guard/);
});

test("Compendium p. 63 40-foot trailers, tires, kingpins, ramps, cargo spaces, weapons and boxes",()=>{
  const exp={semiFlatbed:[3000,2000,50,40,18],semiDualFlatbed:[4500,3000,70,40,18],semiVan:[6000,3000,80,40,18],semiReefer:[10000,3500,75,40,18],semiTanker:[16000,5000,60,40,18],semiDumper:[11000,6000,70,40,18]};
  for(const [b,r] of Object.entries(exp)) {
    assert.deepEqual(SEMI_TRAILERS[b],r);assert.ok(SEMI_TRAILER_NAMES[b]);
    assert.equal(isSemiTrailer(b)&&isLongBody(b)&&isOversizedBody(b),true);
    assert.deepEqual([bodyFacings(b).length,counterSize(b).height,targetSizeModifier({body:b,side:"leftBack"})],[10,SEMI_TRAILER_LENGTH/15,2]);
  }
  assert.deepEqual([SEMI_ARMOR.cost,SEMI_ARMOR.weight,bodyHeightFeet("semiVan"),bodyHeightFeet("semiFlatbed"),bodyHeightFeet("semiDualFlatbed")],[40,18,RIG_HEIGHT_FT,LOW_HEIGHT_FT,TALL_HEIGHT_FT]);
  assert.deepEqual([semiTrailerWheels(0),semiTrailerWheels(2),semiTrailerWheels(4),tireSize("semiVan"),wheelSpecs({body:"semiVan",trailerFrontWheels:4,tire:"solid"}).length],[8,10,12,"truck",12]);
  assert.equal(wheelPositions({body:"semiVan",trailerFrontWheels:0},8).every(c=>c.startsWith("rear-")),true);
  assert.deepEqual(wheelPositions({body:"semiVan",trailerFrontWheels:2},10).slice(0,2),["front-left","front-right"]);
  assert.deepEqual(oversizedTerrain({body:"semiVan",tire:"solid"}),{oversized:true,debrisProofTires:true});
  const van=construction(sd("semiVan")),full=construction(sd("semiVan",{trailerFrontWheels:4,kingpin:"quickRelease"}));
  assert.deepEqual([van.valid,van.cost,van.weight,van.wheels,van.landingLegDP,van.fullTrailer,full.valid,full.wheels,full.landingLegDP,full.cost],[true,11300,5280,8,LANDING_LEG_DP,false,true,12,0,van.cost+1500]);
  assert.deepEqual([isFullTrailer({body:"semiVan",trailerFrontWheels:2}),isFullTrailer({body:"semiVan",trailerFrontWheels:0}),kingpinConstruction({body:"semiVan",kingpin:"explosive"}).cost],[true,false,500]);
  assert.deepEqual(KINGPINS,{standard:100,explosive:500,quickRelease:1000});
  assert.deepEqual([construction(sd("semiVan",{crew:2,gunners:2,passengers:3})).usedSpaces,construction(sd("semiVan",{crew:1,gunners:0})).valid],[10,false]);
  assert.deepEqual([WHEEL_RAMPS.cost,WHEEL_RAMPS.weight,ASSAULT_RAMP.cost,ASSAULT_RAMP.weight,ASSAULT_RAMP.spaces,ASSAULT_RAMP.closePhases],[300,200,1000,100,1,5]);
  assert.deepEqual([rampsConstruction({body:"semiFlatbed",wheelRamps:true}).cost,rampsConstruction({body:"semiVan",wheelRamps:true,assaultRamp:true}).spaces,rampsConstruction({body:"bus40",assaultRamp:true}).cost],[300,1,1000]);
  assert.ok(rampsConstruction({body:"semiTanker",wheelRamps:true}).errors.length>0&&rampsConstruction({body:"semiFlatbed",assaultRamp:true}).errors.length>0);
  assert.deepEqual([vehicleCargoSpaces({body:"luxury",spaces:19}),vehicleCargoSpaces({body:"cycleHeavy",spaces:7}),vehicleCargoSpaces({body:"sidecar",spaces:2}),vehicleCargoSpaces({body:"cycleHeavy",spaces:7,sidecar:true,sidecarSpaces:2}),vehicleCargoSpaces({body:"trikeLight",spaces:8})],[29,11,4,15,14]);

  assert.deepEqual([turretCapacity("semiVan"),semiMaxTurrets("semiVan"),turretCapacity("semiFlatbed"),turretCapacity("semiDumper"),bodyPlatformCapacity("semiVan"),bodyPlatformCapacity("semiFlatbed"),bodyPodCapacity("semiVan"),bodyPodCapacity("semiFlatbed"),bodyPodCapacity("tractorCabover")],[4,2,0,0,3,0,4,0,3]);
  assert.deepEqual([vehiclePurchaseMounts("semiVan").includes("front"),vehiclePurchaseMounts("semiVan").includes(BACK_TURRET)],[false,true]);
  assert.deepEqual([cornerMounts("semiVan"),cornerMounts("semiFlatbed")],[["rearLeft","rearRight"],[]]);
  assert.equal(construction(sd("semiVan",{items:[tur("turret",4),tur(BACK_TURRET,4),gun("turret",2),gun(BACK_TURRET,2)]})).valid,true);
  assert.equal(turretBlockedEnd([tur("turret",4),tur(BACK_TURRET,4)],{body:"semiVan",higherTurret:"turret"},BACK_TURRET),"front");
  assert.match(turretBlockedMessage({body:"semiVan"}),/trailer's higher turret/);
  assert.ok(construction(sd("semiVan",{items:[gun("front",1)]})).errors.some(e=>/fixed front-firing/.test(e)));
  assert.ok(construction(sd("semiVan",{items:[gun("left",1,{kind:"mine"})]})).errors.some(e=>/behind the front half/.test(e)));
  assert.equal(construction(sd("semiVan",{items:[gun("leftBack",1,{kind:"mine"})]})).valid,true);

  assert.deepEqual([SEMI_FLATBED_BOX_SPACES,SEMI_FLATBED_BOX_ARMOR.cost,SEMI_FLATBED_BOX_ARMOR.weight],[6,11,5]);
  assert.equal(construction(sd("semiFlatbed",{bedBox:true,bedBoxArmor:Object.fromEntries(BASE_FACINGS.map(f=>[f,10])),items:[gun("rear",6)]})).valid,true);
  assert.deepEqual([semiFlatbedBoxSums({body:"semiFlatbed",bedBox:true,armor:{rear:10}}).armorCost,semiFlatbedBoxSums({body:"semiFlatbed",bedBox:true,armor:{rear:10}}).armorWeight],[110,50]);
  assert.ok(construction(sd("semiFlatbed",{bedBox:true,items:[gun("rear",7)]})).errors.some(e=>/at most 6 spaces/.test(e)));
  const ov=construction(sd("semiFlatbed",{items:[{id:"c1",name:"Freight",type:"component",system:{kind:"accessory",location:"cargo",weight:500,cost:100,spaces:70,quantity:1}}]}));
  assert.deepEqual([ov.valid,ov.flatbedOverload,semiFlatbedSpillChance("semiFlatbed",59),semiFlatbedSpillChance("semiFlatbed",60),semiFlatbedSpillChance("semiDualFlatbed",90)],[true,20,0,1,2]);
  assert.deepEqual(semiFlatbedSpill({body:"semiFlatbed",loadedSpaces:70,roll:2,keep:10,cargo:[{id:"a",spaces:6},{id:"b",spaces:4},{id:"c",spaces:5}]}),{chance:2,falls:true,kept:10,fallen:["c"]});
  assert.deepEqual(semiArmorPlaces("semiDualFlatbed"),["underbody","underbodyBack","top","topBack"]);
  assert.deepEqual([construction(sd("semiDualFlatbed",{armor:{underbody:10,underbodyBack:10,top:10,topBack:10}})).valid,construction(sd("semiDualFlatbed",{armor:{left:5,underbody:10,underbodyBack:10}})).valid],[true,false]);
  assert.deepEqual([construction(sd("semiTanker")).valid,construction(sd("semiTanker",{armor:{},metal:Object.fromEntries(LONG_FACINGS.map(f=>[f,4]))})).valid,construction(sd("semiTanker",{armor:Object.fromEntries(LONG_FACINGS.map(f=>[f,f==="rear"?19:20]))})).valid],[true,true,false]);
  assert.deepEqual([SEMI_DUMPER_WEAPON_SPACES,construction(sd("semiDumper",{items:[gun("rear",10)]})).valid,construction(sd("semiDumper",{items:[gun("rear",11)]})).valid,construction(sd("semiDumper",{items:[tur("turret",2)]})).valid,construction(sd("semiDumper",{armor:{...Object.fromEntries(semiArmorPlaces("semiDumper").map(f=>[f,10])),top:5}})).valid],[10,true,false,false,false]);
  const bunk={id:"b1",name:"Bunk",type:"component",system:{kind:"bunk",location:"equipment",weight:100,cost:500,spaces:2,quantity:1}};
  assert.deepEqual([construction(td("tractorSleeperCabover",{items:[bunk]})).valid,construction(sd("semiVan",{items:[bunk]})).valid,construction(sd("semiFlatbed",{items:[bunk]})).valid,BUNK_BODIES.includes("tractorSleeperCabover")],[true,true,false,false]);
});

test("Compendium p. 64 accessories, pp. 18-19/29/42 skills/moves/loose/steamrollering, schema and record locks",async()=>{
  assert.deepEqual(EMERGENCY_PLATE,{cost:1500,weight:800,spaces:2,dp:8,looseHC:-6,looseDecel:30,targetMod:-5,retractSeconds:10});
  assert.deepEqual([construction(sd("semiVan",{emergencyPlate:true})).valid,construction(sd("semiVan",{trailerFrontWheels:2,emergencyPlate:true})).valid,emergencyPlateConstruction({body:"tractorCabover",emergencyPlate:true}).errors.length>0],[true,false,true]);
  const base=construction(td()),jam=construction(td("tractorCabover",{windjammer:true,windjammerArmor:10,windjammerRetract:true}));
  assert.deepEqual([WINDJAMMER.cost,WINDJAMMER.weight,WINDJAMMER_ARMOR.maxPoints,WINDJAMMER_RETRACT.spaces,jam.valid,jam.cost-base.cost,jam.weight-base.weight,jam.usedSpaces-base.usedSpaces],[500,70,10,1,true,880,190,1]);
  assert.ok(windjammerConstruction({body:"tractorCabover",windjammer:true,windjammerArmor:11}).errors.length>0);
  assert.ok(construction(td("tractorCabover",{windjammer:true,items:[{id:"sp",name:"Spoiler",type:"component",system:{kind:"spoiler",mount:"rear",location:"equipment",cost:0,weight:0,spaces:0,quantity:1}}]})).errors.some(e=>/spoiler/.test(e)));
  for(const [s,pu] of [[40,7],[55,8],[60,10],[70,12],[80,14],[90,16],[100,18],[110,20]])assert.equal(windjammerPowerUsage(s),pu);
  const raised={body:"tractorCabover",windjammer:true,windjammerState:{lowered:false}},lowered={body:"tractorCabover",windjammer:true,windjammerState:{lowered:true}};
  assert.deepEqual([windjammerBlocksFrontTurret(raised),windjammerBlocksFrontTurret(lowered),turretBlockedEnd([tur("turret",4)],raised,"turret"),turretBlockedEnd([tur("turret",4)],lowered,"turret")],[true,false,"front",""]);
  assert.match(turretBlockedMessage(raised),/windjammer/);

  // Trucker skill (tractors now; buses/ten-wheelers stay on Driving until RIGS_OFFERED flips), 90° jackknife, 2.5 mph ultra-slow moves, loose trailers, steamrollering & targeting.
  assert.deepEqual([OPTIONAL_SKILLS.trucker.source.page,VEHICLE_SKILLS.includes("trucker"),vehicleSkill({body:"tractorCabover"}),vehicleSkill({body:"bus40"}),vehicleSkill({body:"cabOverEngine"})],[42,true,"trucker","driving","driving"]);
  assert.deepEqual(drivingAbility({body:"tractorCabover"},{driving:0,health:{value:3},campaign:{skills:[{key:"trucker",level:2}]}}),{key:"trucker",skill:2,penalty:0});
  assert.deepEqual(drivingAbility({body:"tractorCabover"},{driving:2,health:{value:3},campaign:{skills:[]}}),{key:"trucker",skill:0,penalty:2});
  assert.deepEqual(drivingAbility({body:"tractorCabover"},{driving:-1,health:{value:3},campaign:{skills:[]}}),{key:"trucker",skill:0,penalty:4});
  assert.deepEqual(drivingAbility({body:"bus40"},{driving:2,health:{value:3},campaign:{skills:[]}}),{key:"driving",skill:2,penalty:0});
  // Front corners refused on semi-trailers; rear corners allowed.
  assert.equal(construction(sd("semiVan",{items:[gun("frontLeft",1,{kind:"mine"})]})).valid,false);
  assert.equal(construction(sd("semiVan",{items:[gun("rearLeft",1,{kind:"mine"})]})).valid,true);
  assert.deepEqual([SEMI_JACKKNIFE_ANGLE,isJackknifed(0,89,{semi:true}),isJackknifed(0,90,{semi:true}),jackknifeCheck({jackknifed:true,semi:true,roll:3}).breaks,jackknifeCheck({jackknifed:true,semi:true,roll:4}).breaks],[90,false,true,true,false]);
  const s0=coupledTrailerPose({x:0,y:0,rotation:0},1.5,40/15,RIG_TOW_GEOMETRY),s1=followTrailerPose({trailerPose:s0,towEndPose:{x:0,y:-1,rotation:0},towLength:1.5,trailerLength:40/15,distance:1,...RIG_TOW_GEOMETRY});
  assert.ok(s0.y>0&&s0.y<2&&Math.abs(s1.y-(s0.y-1))<1e-6);
  assert.deepEqual(movementSchedule(ULTRA_SLOW_SPEED),[0.25,0,0,0,0]);
  assert.deepEqual([ultraSlowMove({speed:2.5,mode:"straight"}).distance,ultraSlowMove({speed:2.5,mode:"forwardPivot",angle:45}).distance,ultraSlowMove({speed:2.5,mode:"inPlacePivot",angle:-90}).distance,consumeMovement({allowance:0.25,spent:0,maneuvered:false},{kind:"pivot",distance:0,speed:2.5,ultraSlow:true}).spent],[0.25,0.25,0,0.25]);
  assert.equal(planVehicleMove({speed:2.5,body:"tractorCabover",phase:1,stamp:1,local:{spent:0,maneuvered:false},geometry:{pose:{x:0,y:0,rotation:0},length:1.5,width:0.5,scale:15},conditions:{surface:"paved",weather:"dry",bank:"flat"}},{kind:"pivot",distance:0,angle:45}).preview.rotation,45);
  assert.throws(()=>planVehicleMove({speed:2.5,body:"midsize",phase:1,stamp:1,local:{spent:0,maneuvered:false},geometry:{pose:{x:0,y:0,rotation:0},length:1,width:0.5,scale:15},conditions:{surface:"paved",weather:"dry",bank:"flat"}},{kind:"pivot",distance:0,angle:45}),/Distance|pivot/);
  assert.deepEqual([LOOSE_FULL_TRAILER_HC,LOOSE_FULL_TRAILER_DECEL,LOOSE_SEMI_HC,LOOSE_SEMI_DECEL,looseBigTrailerProfile({fullTrailer:true}).canFireNonLasers,looseBigTrailerProfile({}).kingpinBreaks,looseBigTrailerProfile({emergencyPlate:true}).decel],[1,5,-1,15,true,true,30]);
  assert.deepEqual([looseBigTrailerImpactFormula(45),looseBigTrailerStep(45,{fullTrailer:true}).speed,looseBigTrailerStep(45).speed,looseBigTrailerStep(45).impactFormula,looseBigTrailerStep(45,{emergencyPlate:true}).speed,looseBigTrailerControl({speed:20,emergencyPlate:true}).crashTable],["4d6",40,30,"3d6",15,2]);
  assert.deepEqual([runOverHazard("tractorCabover","cycleHeavy"),runOverHazard("tractorCabover","compact"),runOverHazard("tractorCabover","trikeMedium"),runOverHazard("tractorCabover","midsize")],[1,3,3,0]);
  assert.deepEqual([runOverChance({type:"t-bone",bodyA:"semiVan",bodyB:"compact"}),runOverChance({type:"sideswipe",bodyA:"tractorCabover",bodyB:"cycleLight"})],[{over:"B",hazard:3},null]);
  assert.deepEqual([attackModifiers({range:2,target:"fifthWheel"}).location,attackModifiers({range:2,target:"landingLegs"}).location,attackModifiers({range:2,target:"emergencyPlate"}).location],[-6,-5,-5]);

  // Schema round-trip (12-wheel full trailer + tractor options + windjammerState + invalid front wheels) & post-build record locks.
  const savedTr=await reopened("vehicle",{design:{body:"tractorSleeperLongnose",chassis:"heavy",suspension:"heavy",plant:"truckSuper",tire:"solid",wheels:10,fifthWheelGuard:15,sleeperAreas:1,windjammer:true,windjammerArmor:8,windjammerRetract:true,windjammerState:{lowered:true}}});
  const savedFull=await reopened("vehicle",{design:{body:"semiVan",chassis:"standard",suspension:"heavy",tire:"solid",wheels:12,trailerFrontWheels:4,kingpin:"quickRelease",wheelRamps:true,assaultRamp:true,emergencyPlate:false}});
  assert.deepEqual([savedTr.design.fifthWheelGuard,savedTr.design.windjammerArmor,savedTr.design.windjammerState.lowered,savedFull.design.wheels,savedFull.design.trailerFrontWheels,savedFull.design.kingpin],[15,8,true,12,4,"quickRelease"]);
  await assert.rejects(()=>reopened("vehicle",{design:{body:"semiVan",trailerFrontWheels:3}}),/choices/);
  const rec=originalConstruction(savedTr.design);
  assert.equal(rec.rigRecorded,true);
  assert.throws(()=>originalConstruction({...savedTr.design,windjammer:false},rec),new RegExp(RIG_LOCKED.slice(0,30)));
  // Late assault-ramp refit on an already-built bus without rigRecorded is also rejected by originalConstruction.
  const busRec=originalConstruction({body:"bus40",chassis:"standard",suspension:"heavy",wheels:10});
  assert.throws(()=>originalConstruction({body:"bus40",chassis:"standard",suspension:"heavy",wheels:10,assaultRamp:true},busRec),new RegExp(RIG_LOCKED.slice(0,30)));
  const built={type:"vehicle",system:{initialized:true,design:savedTr.design,service:{}}};
  for(const f of ["design.fifthWheelGuard","design.sleeperAreas","design.windjammer","design.windjammerArmor","design.windjammerRetract","design.windjammerState","design.kingpin","design.trailerFrontWheels","design.wheelRamps","design.assaultRamp","design.emergencyPlate"]) {
    assert.ok(vehicleUpdateRefusal(built,{[`system.${f}`]:1},{isGM:false}),`${f} locked`);
  }
});
