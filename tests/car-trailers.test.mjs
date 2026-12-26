// SPDX-License-Identifier: GPL-3.0-only
// Car trailers, van conversions, flatbed armored boxes, hitches, Crash Table 3,
// linked two-counter movement and loose trailer workflows
// (issue #28, Track B slice 2; Compendium 1990 pp. 11, 16-17, 29, 58-59).
import test,{after,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {
  CAR_TRAILERS,FLATBED_BOX_ARMOR,FLATBED_BOX_SPACES,HITCH_ARMOR,
  HITCH_RELEASES,HITCH_TARGET_MODIFIERS,LONG_CAR_TRAILERS,TANKER_MIN_METAL,
  TANKER_MIN_PLASTIC,TRAILERS_OFFERED,TRAILER_BODY_NAMES,TRAILER_HITCHES,
  dumperWeaponLimit,flatbedBoxSums,hitchConstruction,isCarTrailer,isFlatbedTrailer,
  isLongCarTrailer,isMiniTrailer,isVanTrailer,tankerLeakRate,
  tankerLocationMeetsMinimum,trailerArmorPlaces,trailerBodyRow,trailerConversionStats,
  trailerMaxTurrets,trailerTireMismatch,trailerTongueDP,trailerTurretCapacity,trailerWheels
} from "../module/rules/car-trailers.mjs";
import {
  CAR_TRAILER_JACKKNIFE_ANGLE,CAR_TRAILER_TONGUE_LENGTH,HITCH_ARMOR_MANEUVER_CAP,
  LOOSE_TRAILER_DECEL,LOOSE_TRAILER_HC,SEMI_JACKKNIFE_ANGLE,TOWING_BRAKE_LIMIT,
  TOWING_OVERBRAKE_TIRE_DAMAGE,TOWING_REVERSE_LIMIT,articulationAngle,
  coupledTrailerPose,followTrailerPose,followTrailerReverse,hitchDamage,hitchPoint,
  isJackknifed,jackknifeCheck,looseTrailerControl,looseTrailerImpactFormula,
  looseTrailerStep,tongueTip,towedPerformance,towingBrakingConsequence,
  towingCollisionWeight,towingManeuverRefusal,trailerTireLoss,unskilledReverseSwerve
} from "../module/rules/trailer-movement.mjs";
import {crashResult} from "../module/rules/handling.mjs";
import {bodyFacings,isLongBody,LONG_FACINGS} from "../module/rules/armor-locations.mjs";
import {counterSize,wheelPositions} from "../module/rules/vehicles.mjs";
import {targetSizeModifier} from "../module/rules/target-size.mjs";
import {bodyHeightFeet,LOW_HEIGHT_FT} from "../module/rules/vehicle-heights.mjs";
import {BACK_TURRET,turretBlockedEnd,turretBlockedMessage,vehiclePurchaseMounts} from "../module/rules/turrets.mjs";
import {tireSize} from "../module/rules/tire-fit.mjs";
import {isSmallWheel} from "../module/rules/drag-racing.mjs";
import {planVehicleMove} from "../module/rules/move-plan.mjs";
import {bedBoxArmorPlan,bedBoxArmorPurchaseQuote,tireUnitProfile} from "../module/rules/purchases.mjs";
import {vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {reopened} from "./support/data-model.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,phases} from "./support/gameplay-fixture.mjs";

// Confirm all 13 car trailer bodies stay gated out of BODIES until live verification on #186.
assert.equal(TRAILERS_OFFERED,false);
for(const key of Object.keys(CAR_TRAILERS))assert.equal(Object.hasOwn(BODIES,key),false);

// Register car trailer bodies for this test process only (matching tests/truck-*.test.mjs & tests/drag-racing.test.mjs).
for(const key of Object.keys(CAR_TRAILERS))BODIES[key]=trailerBodyRow(key);
after(()=>{for(const key of Object.keys(CAR_TRAILERS))delete BODIES[key];});

const allowAll=()=>{
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key.startsWith("publication-")?true:get(scope,key);
};
beforeEach(()=>{resetGameplay();allowAll();});

const vanTrailerDesign=(body,extra={})=>({
  body,chassis:"standard",suspension:"heavy",tire:"standard",wheels:trailerWheels(body),
  armor:Object.fromEntries(bodyFacings(body).map(face=>[face,10])),
  ...extra
});

const flatbedDesign=(body,extra={})=>({
  body,chassis:"standard",suspension:"heavy",tire:"standard",wheels:trailerWheels(body),
  armor:Object.fromEntries(trailerArmorPlaces(body).map(face=>[face,10])),
  ...extra
});

const towingCarDesign=(extra={})=>({
  body:"midsize",chassis:"standard",suspension:"heavy",plant:"car5",tire:"standard",
  hitch:"standard",hitchRelease:"",hitchArmor:0,
  armor:{front:20,rear:20,left:15,right:15,top:10,underbody:10},
  ...extra
});

test("all 13 car trailer bodies carry printed figures, counter sizes, heights, target sizes and wheel layouts",()=>{
  assert.equal(Object.keys(CAR_TRAILERS).length,13);
  assert.deepEqual(CAR_TRAILERS.trailerMini,[200,400,900,3,1,9,5]);
  assert.deepEqual(CAR_TRAILERS.trailer6Van,[450,1000,2800,12,2,15,7]);
  assert.deepEqual(CAR_TRAILERS.trailer6Flatbed,[300,700,3700,8,2,15,7]);
  assert.deepEqual(CAR_TRAILERS.trailer10Van,[700,1600,4700,20,2,19,10]);
  assert.deepEqual(CAR_TRAILERS.trailer10Flatbed,[475,1100,6200,13,2,19,10]);
  assert.deepEqual(CAR_TRAILERS.trailer15Van,[1000,2300,7200,30,3,25,13]);
  assert.deepEqual(CAR_TRAILERS.trailer15Flatbed,[675,1500,9500,19,3,25,13]);
  assert.deepEqual(CAR_TRAILERS.trailer20Van,[1300,2800,9400,38,3,30,16]);
  assert.deepEqual(CAR_TRAILERS.trailer20Flatbed,[875,1900,12400,24,3,30,16]);
  assert.deepEqual(CAR_TRAILERS.trailer25Van,[1600,3300,11900,46,4,35,17]);
  assert.deepEqual(CAR_TRAILERS.trailer25Flatbed,[1075,2200,15700,29,4,35,17]);
  assert.deepEqual(CAR_TRAILERS.trailer30Van,[1900,3500,14100,54,4,40,18]);
  assert.deepEqual(CAR_TRAILERS.trailer30Flatbed,[1250,2300,18600,35,4,40,18]);

  // Counter sizes (Compendium p. 16): 1/4", 1/2", 3/4", 1", 1.5", 1.75", 2" lengths x 0.5" width.
  assert.deepEqual(counterSize("trailerMini"),{width:0.5,height:0.25});
  assert.deepEqual(counterSize("trailer6Van"),{width:0.5,height:0.5});
  assert.deepEqual(counterSize("trailer10Flatbed"),{width:0.5,height:0.75});
  assert.deepEqual(counterSize("trailer15Van"),{width:0.5,height:1});
  assert.deepEqual(counterSize("trailer20Van"),{width:0.5,height:1.5});
  assert.deepEqual(counterSize("trailer25Flatbed"),{width:0.5,height:1.75});
  assert.deepEqual(counterSize("trailer30Van"),{width:0.5,height:2});

  // Wheel counts & positions: 2 (mini, 6', 10'), 4 (15', 20'), 8 (25', 30').
  assert.equal(trailerWheels("trailerMini"),2);
  assert.equal(trailerWheels("trailer10Van"),2);
  assert.equal(trailerWheels("trailer15Van"),4);
  assert.equal(trailerWheels("trailer20Flatbed"),4);
  assert.equal(trailerWheels("trailer25Van"),8);
  assert.equal(trailerWheels("trailer30Flatbed"),8);
  assert.equal(wheelPositions({body:"trailer6Van"},2).length,2);
  assert.equal(wheelPositions({body:"trailer15Van"},4).length,4);
  assert.equal(wheelPositions({body:"trailer30Van"},8).length,8);

  // Heights & target sizes (SMALL_CAR: -2/-2/-1; CAR: -1/-1/0; 20'+ Trailer/Bus: 0/0/+2).
  assert.equal(bodyHeightFeet("trailerMini"),LOW_HEIGHT_FT);
  assert.equal(bodyHeightFeet("trailer10Flatbed"),LOW_HEIGHT_FT);
  assert.equal(bodyHeightFeet("trailer10Van"),7.5);
  assert.equal(bodyHeightFeet("trailer20Van"),11.25);
  assert.equal(targetSizeModifier({body:"trailerMini",side:"front"}),-2);
  assert.equal(targetSizeModifier({body:"trailerMini",side:"left"}),-1);
  assert.equal(targetSizeModifier({body:"trailer10Van",side:"front"}),-1);
  assert.equal(targetSizeModifier({body:"trailer10Van",side:"left"}),0);
  assert.equal(targetSizeModifier({body:"trailer20Van",side:"front"}),0);
  assert.equal(targetSizeModifier({body:"trailer20Van",side:"left"}),2);

  // 20'+ trailers are long bodies (10 armor locations).
  assert.equal(LONG_CAR_TRAILERS.length,6);
  assert.equal(isLongBody("trailer15Van"),false);
  assert.equal(isLongBody("trailer20Van"),true);
  assert.deepEqual(bodyFacings("trailer20Van"),LONG_FACINGS);
  assert.equal(isCarTrailer("trailer6Van"),true);
  assert.equal(isVanTrailer("trailer6Van"),true);
  assert.equal(isFlatbedTrailer("trailer6Flatbed"),true);
  assert.equal(isMiniTrailer("trailerMini"),true);
  assert.equal(TRAILER_BODY_NAMES.trailerMini,"mini cargo trailer");
});

test("tongue DP chassis scaling, mini trailer motorcycle tires, zero power plant and mismatched tires",()=>{
  // Base tongue DP: mini=1, 6'/10'=2, 15'/20'=3, 25'/30'=4.
  // Light/Heavy: +/- 50% rounded down; Extra-Heavy: x2.
  assert.equal(trailerTongueDP("trailerMini","light"),1); // 1 - floor(0.5) = 1
  assert.equal(trailerTongueDP("trailerMini","standard"),1);
  assert.equal(trailerTongueDP("trailerMini","heavy"),1); // 1 + floor(0.5) = 1
  assert.equal(trailerTongueDP("trailerMini","extraHeavy"),2);
  assert.equal(trailerTongueDP("trailer6Van","light"),1);
  assert.equal(trailerTongueDP("trailer6Van","heavy"),3);
  assert.equal(trailerTongueDP("trailer15Van","light"),2); // 3 - floor(1.5) = 2
  assert.equal(trailerTongueDP("trailer15Van","heavy"),4); // 3 + floor(1.5) = 4
  assert.equal(trailerTongueDP("trailer15Van","extraHeavy"),6);
  assert.equal(trailerTongueDP("trailer30Van","light"),2);
  assert.equal(trailerTongueDP("trailer30Van","heavy"),6);
  assert.equal(trailerTongueDP("trailer30Van","extraHeavy"),8);

  // Mini trailer uses 2 motorcycle tires (15 lb standard each), no power plant, no required driver.
  assert.equal(tireSize("trailerMini",0),"cycle");
  assert.equal(isSmallWheel("trailerMini",0),true);
  const miniUnit=tireUnitProfile({body:"trailerMini",tire:"standard"});
  assert.equal(miniUnit.spec.cycle,true);
  assert.equal(miniUnit.weight,15);
  const miniStats=construction(vanTrailerDesign("trailerMini",{crew:0,armor:{front:5,rear:5,left:5,right:5,top:2,underbody:2}}));
  assert.deepEqual(miniStats.errors,[]);
  assert.equal(miniStats.wheels,2);
  assert.equal(miniStats.wheelProfiles[0].weight,15);
  assert.equal(miniStats.power,0);
  assert.equal(miniStats.topSpeed,0);
  assert.equal(miniStats.tongueDP,1);

  // Mismatched trailer tires detected and penalize towing vehicle HC by -1.
  assert.equal(trailerTireMismatch([{tire:"standard"},{tire:"standard"}]),false);
  assert.equal(trailerTireMismatch([{tire:"standard"},{tire:"heavy"}]),true);
  assert.equal(trailerTireMismatch([{tire:"standard",radial:true},{tire:"standard",radial:false}]),true);
  const normalTow=construction(towingCarDesign());
  const mismatchTow=construction(towingCarDesign({towedTireMismatch:true}));
  assert.equal(mismatchTow.handlingClass,normalTow.handlingClass-1);
});

test("van trailer conversions: reefer, tanker (minimum armor & leak rate), dumper (1/6 weapon cap & no top/turret)",()=>{
  // Reefer on 10' van ($700, 1600 lb, 20 spaces): +60% cost=$1120, +15% weight=1840, -15% spaces=17.
  const reefer=trailerConversionStats("trailer10Van","reefer");
  assert.deepEqual(reefer.errors,[]);
  assert.equal(reefer.cost,1120);
  assert.equal(reefer.weight,1840);
  assert.equal(reefer.spaces,17);

  // Tanker on 10' van: +150% cost=$1750, +60% weight=2560, -15% spaces=17.
  const tanker=trailerConversionStats("trailer10Van","tanker");
  assert.equal(tanker.cost,1750);
  assert.equal(tanker.weight,2560);
  assert.equal(tanker.spaces,17);
  assert.equal(tankerLocationMeetsMinimum(TANKER_MIN_PLASTIC,0),true);
  assert.equal(tankerLocationMeetsMinimum(19,0),false);
  assert.equal(tankerLocationMeetsMinimum(0,TANKER_MIN_METAL),true);
  assert.equal(tankerLocationMeetsMinimum(10,2),true);
  // Leak rate: 1 space/mile per 5 plastic pts below 20.
  assert.equal(tankerLeakRate({front:20,rear:20},{},["front","rear"]),0);
  assert.equal(tankerLeakRate({front:15,rear:20},{},["front","rear"]),1);
  assert.equal(tankerLeakRate({front:10,rear:20},{},["front","rear"]),2);
  assert.equal(tankerLeakRate({front:0,rear:20},{},["front","rear"]),4);
  // Tanker with <20 armor fails construction; with 20 plastic per facing succeeds.
  const thinTanker=construction(vanTrailerDesign("trailer10Van",{crew:0,trailerConversion:"tanker"}));
  assert.ok(thinTanker.errors.some(e=>e.includes("at least 20 points of plastic armor")));
  const thickTanker=construction(vanTrailerDesign("trailer10Van",{crew:0,trailerConversion:"tanker",armor:Object.fromEntries(bodyFacings("trailer10Van").map(f=>[f,20]))}));
  assert.deepEqual(thickTanker.errors,[]);

  // Dumper on 15' van ($1000, 2300 lb, 30 spaces): +75% cost=$1750, 2x weight=4600, 30 spaces, max 5 weapon spaces, no top/turret.
  const dumper=trailerConversionStats("trailer15Van","dumper");
  assert.equal(dumper.cost,1750);
  assert.equal(dumper.weight,4600);
  assert.equal(dumper.spaces,30);
  assert.equal(dumperWeaponLimit(30),5);
  assert.equal(trailerTurretCapacity("trailer15Van","dumper"),0);
  assert.equal(trailerMaxTurrets("trailer15Van","dumper"),0);
  assert.equal(trailerArmorPlaces("trailer15Van","dumper").includes("top"),false);
  const badDumper=construction(vanTrailerDesign("trailer15Van",{crew:0,trailerConversion:"dumper",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:10}}));
  assert.ok(badDumper.errors.some(e=>e.includes("no top to armor")));
  const mg={_id:"w1",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"rear",spaces:6}};
  const overArmedDumper=construction(vanTrailerDesign("trailer15Van",{crew:0,trailerConversion:"dumper",armor:{front:10,rear:10,left:10,right:10,top:0,underbody:10},items:[mg]}));
  assert.ok(overArmedDumper.errors.some(e=>e.includes("one sixth of its spaces (5)")));

  // Conversions refused on flatbeds.
  const flatConv=trailerConversionStats("trailer10Flatbed","reefer");
  assert.ok(flatConv.errors.length>0);
});

test("flatbed trailers: underbody-only armor and 4-space rear armored weapon box ($9 / 5 lb per pt)",()=>{
  assert.deepEqual(trailerArmorPlaces("trailer10Flatbed"),["underbody"]);
  assert.deepEqual(trailerArmorPlaces("trailer20Flatbed"),["underbody","underbodyBack"]);
  // Non-underbody armor refused on flatbed.
  const badFlat=construction(flatbedDesign("trailer10Flatbed",{crew:0,armor:{front:10,underbody:10}}));
  assert.ok(badFlat.errors.some(e=>e.includes("armored underneath only")));
  // Weapons on flatbed require armored box; max 4 spaces.
  const mg={_id:"w1",type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:"rear",spaces:1}};
  const unboxed=construction(flatbedDesign("trailer10Flatbed",{crew:0,items:[mg]}));
  assert.ok(unboxed.errors.some(e=>e.includes("Weapons on a flatbed trailer require an armored box")));
  const boxed=construction(flatbedDesign("trailer10Flatbed",{crew:0,bedBox:true,bedBoxArmor:{front:10,rear:10,left:10,right:10,top:5,underbody:5},items:[mg]}));
  assert.deepEqual(boxed.errors,[]);
  const boxSums=flatbedBoxSums({body:"trailer10Flatbed",bedBox:true,armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}});
  assert.equal(boxSums.armorCost,50*FLATBED_BOX_ARMOR.cost);
  assert.equal(boxSums.armorWeight,50*FLATBED_BOX_ARMOR.weight);
  const overBox=construction(flatbedDesign("trailer10Flatbed",{crew:0,bedBox:true,items:[{...mg,system:{...mg.system,spaces:FLATBED_BOX_SPACES+1}}]}));
  assert.ok(overBox.errors.some(e=>e.includes(`at most ${FLATBED_BOX_SPACES} spaces`)));
  // Flatbed box armor plan & purchase quote use $9 / 5 lb rate.
  const plan=bedBoxArmorPlan({body:"trailer10Flatbed",bedBox:true,armorType:"plastic"},{rear:{max:10,metalMax:0}});
  assert.equal(plan.facings.rear.plastic,10);
  const quote=bedBoxArmorPurchaseQuote({design:{body:"trailer10Flatbed",bedBox:true,armorType:"plastic"},facing:"rear",points:5,currentArmor:10,originalBedBoxArmor:plan});
  assert.equal(quote.unitCost,9);
  assert.equal(quote.unitWeight,5);
});

test("20'+ box trailers support two turrets with higher/lower arc blocking",()=>{
  assert.equal(trailerMaxTurrets("trailer15Van"),1);
  assert.equal(trailerMaxTurrets("trailer20Van"),2);
  assert.equal(trailerTurretCapacity("trailer20Van"),4);
  assert.ok(vehiclePurchaseMounts("trailer20Van").includes(BACK_TURRET));
  assert.equal(vehiclePurchaseMounts("trailer15Van").includes(BACK_TURRET),false);
  const twoTurrets=[
    {_id:"t1",type:"component",system:{...structuredClone(PRESETS.turret2.system),mount:"turret",capacity:2}},
    {_id:"t2",type:"component",system:{...structuredClone(PRESETS.turret2.system),mount:BACK_TURRET,capacity:2}}
  ];
  assert.equal(turretBlockedEnd(twoTurrets,{body:"trailer20Van",higherTurret:"turret"},BACK_TURRET),"front");
  assert.equal(turretBlockedEnd(twoTurrets,{body:"trailer20Van",higherTurret:BACK_TURRET},"turret"),"rear");
  assert.equal(turretBlockedEnd(twoTurrets,{body:"trailer20Van",higherTurret:"turret"},"turret"),"");
  assert.ok(turretBlockedMessage({body:"trailer20Van",higherTurret:"turret"}).includes("higher turret"));
  const stats=construction(vanTrailerDesign("trailer20Van",{crew:0,items:twoTurrets}));
  assert.deepEqual(stats.errors,[]);
});

test("towing hitches, releases and hitch armor validation and costing",()=>{
  assert.deepEqual(TRAILER_HITCHES.light,[250,10,2000,1]);
  assert.deepEqual(TRAILER_HITCHES.standard,[350,20,6000,1]);
  assert.deepEqual(TRAILER_HITCHES.heavy,[500,30,12000,2]);
  assert.deepEqual(TRAILER_HITCHES.extraHeavy,[650,40,20000,3]);
  assert.equal(HITCH_RELEASES.explosive,400);
  assert.equal(HITCH_RELEASES.quickRelease,900);
  assert.deepEqual(HITCH_ARMOR,{cost:15,weight:4,maxWeight:40});
  assert.deepEqual(HITCH_TARGET_MODIFIERS,{unattached:-5,attached:-7});

  // Standard hitch + quick release + 10 pts plastic hitch armor (40 lb = exact max).
  const ok=hitchConstruction({hitch:"standard",hitchRelease:"quickRelease",hitchArmor:10});
  assert.deepEqual(ok.errors,[]);
  assert.equal(ok.cost,350+900+150);
  assert.equal(ok.weight,20+40);
  assert.equal(ok.maxLoad,6000);
  assert.equal(ok.dp,1);
  // 11 pts plastic hitch armor = 44 lb > 40 lb max -> error.
  const heavyArmor=hitchConstruction({hitch:"standard",hitchArmor:11});
  assert.ok(heavyArmor.errors.some(e=>e.includes("cannot exceed 40 lb")));
  // Release or armor without hitch -> error.
  assert.ok(hitchConstruction({hitch:"",hitchRelease:"explosive"}).errors.length>0);
  assert.ok(hitchConstruction({hitch:"",hitchArmor:5}).errors.length>0);
  // Hitch refused on a trailer.
  const badTrailer=construction(vanTrailerDesign("trailer6Van",{crew:0,hitch:"light"}));
  assert.ok(badTrailer.errors.some(e=>e.includes("Mount trailer hitches and hitch armor on the towing vehicle")));
});

test("two-counter geometry, trailer following, jackknife checks, reverse swerve, towing performance and Crash Table 3",()=>{
  // Straight coupling aligns trailer directly behind towing rear by tongue (0.5").
  const towPose={x:0,y:0,rotation:0};
  const trPose=coupledTrailerPose(towPose,1,1,{tongueLength:CAR_TRAILER_TONGUE_LENGTH});
  const hp=hitchPoint(towPose,1);
  const tip=tongueTip(trPose,1,{tongueLength:CAR_TRAILER_TONGUE_LENGTH});
  assert.ok(Math.abs(hp.x-tip.x)<1e-6&&Math.abs(hp.y-tip.y)<1e-6);
  assert.equal(articulationAngle(towPose.rotation,trPose.rotation),0);

  // Following a straight forward move keeps zero articulation and moves trailer 1" north.
  const movedTow={x:0,y:-1,rotation:0};
  const nextTr=followTrailerPose({trailerPose:trPose,towEndPose:movedTow,towLength:1,trailerLength:1});
  assert.ok(Math.abs(nextTr.x-0)<1e-6&&Math.abs(nextTr.y-(trPose.y-1))<1e-6);
  assert.equal(articulationAngle(movedTow.rotation,nextTr.rotation),0);

  // Following a 45° bend smoothly turns trailer nose onto the new hitch point.
  const bentTow={x:0.5,y:-0.8,rotation:45};
  const bentTr=followTrailerPose({trailerPose:trPose,towEndPose:bentTow,towLength:1,trailerLength:1});
  const bentHitch=hitchPoint(bentTow,1),bentTip=tongueTip(bentTr,1,{tongueLength:CAR_TRAILER_TONGUE_LENGTH});
  assert.ok(Math.hypot(bentHitch.x-bentTip.x,bentHitch.y-bentTip.y)<1e-6);
  assert.ok(articulationAngle(bentTow.rotation,bentTr.rotation)<45);

  // Reversing keeps tongue tip anchored at the towing hitch.
  const revTow={x:0.2,y:0.5,rotation:15};
  const revTr=followTrailerReverse({trailerPose:trPose,towEndPose:revTow,towLength:1,trailerLength:1,distance:0.5});
  const revHitch=hitchPoint(revTow,1),revTip=tongueTip(revTr,1,{tongueLength:CAR_TRAILER_TONGUE_LENGTH});
  assert.ok(Math.hypot(revHitch.x-revTip.x,revHitch.y-revTip.y)<1e-6);

  // Jackknife angle thresholds: car trailer ~63.435°, semi 90°.
  assert.ok(Math.abs(CAR_TRAILER_JACKKNIFE_ANGLE-(90-Math.atan(0.5)*180/Math.PI))<1e-9);
  assert.equal(SEMI_JACKKNIFE_ANGLE,90);
  assert.equal(isJackknifed(0,63,{semi:false}),false);
  assert.equal(isJackknifed(0,64,{semi:false}),true);
  assert.equal(isJackknifed(0,89,{semi:true}),false);
  assert.equal(isJackknifed(0,90,{semi:true}),true);

  // Jackknife check: fishtail rolls immediately (1-3 breaks); maneuver requires 2 consecutive phases; armor destroyed immediately.
  const jkMan1=jackknifeCheck({jackknifed:true,cause:"maneuver",priorPhases:0});
  assert.equal(jkMan1.phases,1);assert.equal(jkMan1.rollDue,false);assert.equal(jkMan1.armorDestroyed,true);
  const jkMan2=jackknifeCheck({jackknifed:true,cause:"maneuver",priorPhases:1,roll:2});
  assert.equal(jkMan2.phases,2);assert.equal(jkMan2.rollDue,true);assert.equal(jkMan2.breaks,true);
  const jkFishHold=jackknifeCheck({jackknifed:true,cause:"fishtail",roll:4});
  assert.equal(jkFishHold.rollDue,true);assert.equal(jkFishHold.breaks,false);

  // Unskilled reverse swerve: straight swerves on 1; non-straight swerves toward jackknife on 1-3.
  assert.deepEqual(unskilledReverseSwerve({skilled:true,straight:true,roll:1}),{due:false,swerves:false,distance:0});
  assert.deepEqual(unskilledReverseSwerve({skilled:false,straight:true,roll:1}),{due:true,threshold:1,roll:1,swerves:true,distance:0.25,towardJackknife:false});
  assert.deepEqual(unskilledReverseSwerve({skilled:false,straight:false,roll:3}),{due:true,threshold:3,roll:3,swerves:true,distance:0.25,towardJackknife:true});
  assert.equal(TOWING_REVERSE_LIMIT,20);

  // Towed performance: combined weight reduces acceleration/topSpeed without tripping chassis load limit.
  const solo=towedPerformance({power:3000,towWeight:4000,trailerWeight:0});
  const towing=towedPerformance({power:3000,towWeight:4000,trailerWeight:4000});
  assert.equal(towing.combinedWeight,8000);
  assert.ok(towing.topSpeed<solo.topSpeed);
  assert.equal(towingCollisionWeight({type:"headOn",towWeight:4000,trailerWeight:2000}),6000);
  assert.equal(towingCollisionWeight({type:"sideswipe",towWeight:4000,trailerWeight:2000,struck:"tow"}),4000);
  assert.equal(towingCollisionWeight({type:"tBone",towWeight:4000,trailerWeight:2000,struck:"trailer"}),2000);

  // Maneuver refusal: bootlegger always refused; hitch armor caps maneuvers at D3.
  assert.ok(towingManeuverRefusal({towing:true,kind:"bootlegger",baseDifficulty:7}).includes("bootlegger"));
  assert.equal(towingManeuverRefusal({towing:true,kind:"swerve",baseDifficulty:3,hitchArmor:5}),"");
  assert.ok(towingManeuverRefusal({towing:true,kind:"swerve",baseDifficulty:4,hitchArmor:5}).includes(`D${HITCH_ARMOR_MANEUVER_CAP}`));
  assert.equal(towingManeuverRefusal({towing:true,kind:"swerve",baseDifficulty:4,hitchArmor:0}),"");

  // Overbraking >30 mph triggers Crash Table 3 + 2d6 tire damage.
  assert.equal(towingBrakingConsequence(TOWING_BRAKE_LIMIT).overbraked,false);
  assert.deepEqual(towingBrakingConsequence(35),{overbraked:true,crashTable:3,tireDamage:TOWING_OVERBRAKE_TIRE_DAMAGE});

  // Trailer tire loss: first tire of a pair is D2; losing all tires on one side is Crash Table 3 & HC -3.
  assert.deepEqual(trailerTireLoss({leftRemaining:1,rightRemaining:2,lostFirstOfPair:true}),{hazard:2,crashTable:null,handlingClass:null});
  assert.deepEqual(trailerTireLoss({leftRemaining:0,rightRemaining:2}),{hazard:0,crashTable:3,handlingClass:-3});

  // Loose trailer impact, control at HC -1, and 15 mph turn-end decel.
  assert.equal(looseTrailerImpactFormula(35),"3d6");
  assert.equal(looseTrailerImpactFormula(5),"0");
  assert.equal(LOOSE_TRAILER_HC,-1);
  assert.equal(LOOSE_TRAILER_DECEL,15);
  assert.equal(looseTrailerControl({speed:10}).success,true);
  const step=looseTrailerStep(35);
  assert.deepEqual(step,{speed:20,stopped:false,impactFormula:"2d6"});
  assert.deepEqual(looseTrailerStep(10),{speed:0,stopped:true,impactFormula:"0"});

  // Hitch damage: hitch armor absorbs before hitch/tongue DP.
  assert.deepEqual(hitchDamage({amount:7,hitchArmor:5,targetDP:2}),{absorbed:5,armorRemaining:0,dpLost:2,remainingDP:0,broken:true});
  assert.deepEqual(hitchDamage({amount:3,hitchArmor:5,targetDP:2}),{absorbed:3,armorRemaining:2,dpLost:0,remainingDP:2,broken:false});

  // Crash Table 3 (Compendium p. 11) full band coverage.
  assert.equal(crashResult({table:3,dice:2,speed:10,difficulty:1}).kind,"skid"); // total = 2+(-3)+1-3 = -3
  assert.equal(crashResult({table:3,dice:4,speed:10,difficulty:3}).kind,"fishtail"); // total = 4-3+0 = 1
  assert.equal(crashResult({table:3,dice:6,speed:10,difficulty:3}).kind,"skid"); // total = 3
  assert.equal(crashResult({table:3,dice:7,speed:10,difficulty:3}).kind,"fishtail"); // total = 4
  assert.equal(crashResult({table:3,dice:8,speed:10,difficulty:3}).kind,"skidFishtail"); // total = 5
  assert.equal(crashResult({table:3,dice:11,speed:10,difficulty:3}).kind,"skidFishtail"); // total = 8
  assert.equal(crashResult({table:3,dice:12,speed:10,difficulty:4}).kind,"fishtail"); // total = 10
  assert.equal(crashResult({table:3,dice:12,speed:10,difficulty:6}).kind,"skidFishtail"); // total = 12
  const break13=crashResult({table:3,dice:12,speed:40,difficulty:4}); // total = 12+0+1 = 13
  assert.equal(break13.kind,"hitchBreak");assert.equal(break13.trailerLoose,true);assert.equal(break13.extraHazard,2);
  const break15=crashResult({table:3,dice:12,speed:40,difficulty:6}); // total = 15
  assert.equal(break15.kind,"hitchBreak");assert.equal(break15.trailerRoll,true);
  const roll16=crashResult({table:3,dice:12,speed:70,difficulty:5}); // mod=2 -> 12+2+2 = 16
  assert.equal(roll16.kind,"roll");assert.equal(roll16.tractorRoll,true);assert.equal(roll16.trailerLoose,true);
  const vault19=crashResult({table:3,dice:12,speed:100,difficulty:7}); // mod=3 -> 12+3+4 = 19
  assert.equal(vault19.kind,"vault");assert.equal(vault19.tractorVault,true);assert.equal(vault19.trailerRoll,true);
});

test("schema round-trip and record-locks preserve and guard car trailer and hitch fields",async()=>{
  const car=await reopened("vehicle",{
    design:{hitch:"heavy",hitchRelease:"quickRelease",hitchArmor:6,trailerConversion:""},
    tow:{trailerUuid:"Actor.tr1",hitch:"heavy",hitchDP:2,hitchMax:2,hitchArmor:6,hitchArmorMax:6,jackknifePhases:1}
  });
  assert.equal(car.design.hitch,"heavy");
  assert.equal(car.design.hitchRelease,"quickRelease");
  assert.equal(car.design.hitchArmor,6);
  assert.equal(car.tow.trailerUuid,"Actor.tr1");
  assert.equal(car.tow.hitchDP,2);
  const tr=await reopened("vehicle",{
    design:{body:"trailer10Van",trailerConversion:"reefer"},
    tow:{towedBy:"Actor.car1",tongueDP:2,tongueMax:2,loose:false}
  });
  assert.equal(tr.design.trailerConversion,"reefer");
  assert.equal(tr.tow.towedBy,"Actor.car1");

  // Record locks block non-GM edits to trailer/hitch design fields after initialization.
  const builtActor={type:"vehicle",system:{initialized:true,service:{}}};
  for(const field of ["design.hitch","design.hitchRelease","design.hitchArmor","design.trailerConversion"]) {
    assert.ok(vehicleUpdateRefusal(builtActor,{[`system.${field}`]:"changed"},{isGM:false}));
    assert.equal(vehicleUpdateRefusal(builtActor,{[`system.${field}`]:"changed"},{isGM:true}),null);
  }
});

test("service workflow: build trailer (no plant), couple, move following, hitch armor cap, reverse limit, overbrake, damageHitch, releaseTrailer and loose turn-end",async()=>{
  canvas.scene=scene;
  const alice=driver("Alice");
  const car=vehicle("Tow Car",alice);
  Object.assign(car.system.design,towingCarDesign({hitch:"standard",hitchRelease:"explosive",hitchArmor:4}));
  car.system.initialized=false;
  for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);

  const tr=vehicle("Cargo Trailer",alice);
  Object.assign(tr.system.design,vanTrailerDesign("trailer6Van"));
  tr.system.crew=[];
  tr.system.initialized=false;
  for(const item of [...tr.items])tr.items.splice(tr.items.indexOf(item),1);
  for(const face of bodyFacings("trailer6Van"))tr.system.armor[face]={value:10,max:10,metal:0,metalMax:0};

  const heavyTr=vehicle("Too Heavy",alice);
  Object.assign(heavyTr.system.design,vanTrailerDesign("trailer30Van",{chassis:"extraHeavy"}));
  heavyTr.system.crew=[];
  heavyTr.system.initialized=false;
  for(const item of [...heavyTr.items])heavyTr.items.splice(heavyTr.items.indexOf(item),1);
  for(const face of bodyFacings("trailer30Van"))heavyTr.system.armor[face]={value:20,max:20,metal:0,metalMax:0};

  game.actors.push(alice,car,tr,heavyTr);

  await command("build",car);
  await command("build",tr);
  await command("build",heavyTr);

  // Trailer build creates NO power plant item and initializes tongue DP.
  assert.equal(tr.items.some(item=>item.system.kind==="plant"),false);
  assert.equal(tr.system.tow.tongueDP,2);
  assert.equal(car.system.tow.hitchDP,1);
  assert.equal(car.system.tow.hitchArmor,4);

  const carTok=token(car,300,300,0);
  const trTok=token(tr,500,500,90);
  const soloTopSpeed=car.system.topSpeed;

  // Coupling an overweight trailer (> 6,000 lb standard hitch) is refused.
  await assert.rejects(()=>command("coupleTrailer",car,{trailerUuid:heavyTr.uuid}),/load rating/);

  // Coupling legal trailer aligns its counter behind the towing car and updates performance.
  const coupleMsg=await command("coupleTrailer",car,{trailerUuid:tr.uuid});
  assert.match(coupleMsg,/coupled Cargo Trailer/);
  assert.equal(car.system.tow.trailerUuid,tr.uuid);
  assert.equal(tr.system.tow.towedBy,car.uuid);
  assert.ok(car.system.topSpeed<=soloTopSpeed);
  // Trailer token was aligned directly behind car token (same center x, y below car, rotation 0°).
  assert.ok(Math.abs((trTok.x+trTok.width*50)-(carTok.x+carTok.width*50))<2);
  assert.ok(trTok.y>carTok.y);
  assert.equal(trTok.rotation,0);

  // Move plan refuses bootlegger and D4+ maneuvers when hitch armor is present.
  const basePlanInput={speed:30,phase:1,stamp:5,body:"midsize",towing:true,hitchArmor:4,local:{phase:"e:1:1",spent:0,maneuvered:false,maneuver:0,turnStartSpeed:30},conditions:{},items:[],driverAvailable:true,driverBusy:false,driverBlinded:false,wheelDisabled:false,geometry:{pose:{x:0,y:0,rotation:0},length:1,width:0.5,scale:100}};
  assert.throws(()=>planVehicleMove(basePlanInput,{kind:"bootlegger",angle:180,distance:1}),/bootlegger/);
  assert.throws(()=>planVehicleMove(basePlanInput,{kind:"swerve",distance:1,lateral:0.5,angle:90}),/D3/);

  // Start encounter at 40 mph.
  await command("start");
  await car.update({"system.speed":40});
  await tr.update({"system.speed":40});

  // Straight move: trailer follows automatically.
  const yBefore=trTok.y;
  await command("move",car,{kind:"straight",distance:1});
  assert.ok(trTok.y<yBefore);

  // Towing reverse cap (20 mph) enforced on speed change (advance to next phase before changing speed).
  await phases(1);
  await car.update({"system.speed":-20,"system.turnState.speedChangedTurn":""});
  await assert.rejects(()=>command("speed",car,{speed:-25}),/20 mph/);

  // Overbraking >30 mph (from 45 -> 10, decel 35 mph) triggers Crash Table 3 + 2d6 tire damage to both vehicles.
  await car.update({"system.speed":45,"system.turnState.speedChangedTurn":""});
  await tr.update({"system.speed":45});
  const carTireBefore=car.system.tires[0].value,trTireBefore=tr.system.tires[0].value;
  const brakeMsg=await command("speed",car,{speed:10});
  assert.match(brakeMsg,/towing braking over 30 mph/);
  assert.ok(car.system.tires[0].value<carTireBefore);
  assert.ok(tr.system.tires[0].value<trTireBefore);

  // Hitch damage: 3 pts absorbed by 4 pts of hitch armor, leaving 1 pt armor & intact hitch.
  const dmg1=await command("damageHitch",car,{target:"hitch",amount:3});
  assert.match(dmg1,/hitch armor absorbed 3 \(1 left\)/);
  assert.equal(car.system.tow.hitchArmor,1);
  assert.equal(car.system.tow.hitchDP,1);

  // Explosive release in play at 30 mph detaches trailer, breaks hitch, runs loose-trailer impact & control.
  await car.update({"system.speed":30,"system.turnState.crash":null});
  await tr.update({"system.speed":30});
  const relMsg=await command("releaseTrailer",car,{person:alice.id});
  assert.match(relMsg,/explosive hitch/);
  assert.match(relMsg,/comes loose at 30 mph/);
  assert.equal(car.system.tow.trailerUuid,"");
  assert.equal(car.system.tow.hitchBroken,true);
  assert.equal(tr.system.tow.towedBy,"");
  assert.equal(tr.system.tow.loose,true);

  // End of turn (phases 2..5 = 4 advances): waive loose trailer phase movement so turn-end decel resolves (30 -> 15 mph).
  await car.update({"system.speed":0});
  for(let i=0;i<4;i++){
    await command("skipMovement",tr);
    await phases(1);
  }
  assert.equal(tr.system.speed,15);
  assert.equal(tr.system.tow.loose,true);
  // Next turn end (5 phases): decelerates 15 -> 0 mph and clears loose flag.
  for(let i=0;i<5;i++){
    await command("skipMovement",tr);
    await phases(1);
  }
  assert.equal(tr.system.speed,0);
  assert.equal(tr.system.tow.loose,false);
});
