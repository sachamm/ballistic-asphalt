// SPDX-License-Identifier: GPL-3.0-only
// Tractors, 40-foot semitrailers & full trailers, fifth wheels, kingpins, ramps,
// emergency plates, windjammers, ultra-slow moves and loose big trailers
// (issue #28, Track B slice 3; Compendium 1990 pp. 18-19, 29, 42, 62-64, 82).
import {choice,die,finite,nonnegative} from "./validation.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {BASE_FACINGS,LONG_FACINGS} from "./armor-locations.mjs";
import {controlTarget} from "./handling.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";

const DELUXE_TRUCK_TIRE_KEYS=Object.freeze(["standard","reinforced","resistant","solid"]);
const DELUXE_SEMI_KEYS=Object.freeze(["semiFlatbed","semiVan","semiReefer","semiTanker","semiDumper"]);

export const RIGS_OFFERED=true;
export const BIG_RIG_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:62});
export const BIG_RIG_TRAILER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:63});
export const BIG_RIG_ACCESSORIES_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:64});
const rows=table=>Object.freeze(Object.fromEntries(Object.entries(table).map(([k,r])=>[k,Object.freeze(r)])));

// Compendium 1990 p. 62: Tractor bodies [cost $, weight lb, max chassis load lb, spaces, armor $/pt, armor lb/pt].
export const TRACTOR_BODIES=rows({
  tractorCabover:[12000,3500,10000,19,30,14],tractorLongnose:[14000,3700,11000,22,32,15],
  tractorSleeperCabover:[17000,3900,12000,24,32,15],tractorSleeperLongnose:[20000,4100,13500,27,34,16]
});
export const TRACTOR_BODY_NAMES=Object.freeze({
  tractorCabover:"standard cabover tractor",tractorLongnose:"standard longnose tractor",
  tractorSleeperCabover:"sleeper cabover tractor",tractorSleeperLongnose:"sleeper longnose tractor"
});
export const TRACTOR_LENGTH=22.5;
export const SEMI_TRAILER_LENGTH=40;
export const RIG_TOW_GEOMETRY=Object.freeze({hitchOffset:-0.5,tongueLength:-0.25});
export const TRACTOR_SOLO_HC=0;
export const TRACTOR_COUPLED_HC=1;
export const TRACTOR_WHEELS=10;
export const TRACTOR_CHASSIS=Object.freeze(["standard","heavy","extraHeavy"]);
export const TRACTOR_DESIGN_FLAGS=Object.freeze(["steelbelt","tireFireproof","streamlined","sloped","lightFrame","windjammer","windjammerRetract"]);
export const SEMI_DESIGN_FLAGS=Object.freeze(["steelbelt","tireFireproof","streamlined","sloped","lightFrame","bedBox","wheelRamps","assaultRamp","emergencyPlate"]);
export const TRACTOR_PLANTS=Object.freeze(["truckRegular","truckLarge","truckSuper"]);
export const TRACTOR_GAS_ENGINES=Object.freeze(["truckGasLarge","truckGasSuper"]);
export const TRACTOR_NEEDS_BIG_PLANT="A tractor requires a Regular, Large or Super truck power plant or a Large or Super truck engine.";
export const SLEEPER_AREA_SPACES=3;
export const FIFTH_WHEEL_DP=8;
export const FIFTH_WHEEL_TARGET_MOD=-6;
export const FIFTH_WHEEL_REPAIR_COST=150;
export const FIFTH_WHEEL_GUARD=Object.freeze({cost:15,weight:10,maxWeight:200,maneuverCap:3});

// Compendium 1990 p. 63: 40-foot trailers [cost $, weight lb, spaces, armor $/pt, armor lb/pt].
export const SEMI_TRAILERS=rows({
  semiFlatbed:[3000,2000,50,40,18],semiDualFlatbed:[4500,3000,70,40,18],semiVan:[6000,3000,80,40,18],
  semiReefer:[10000,3500,75,40,18],semiTanker:[16000,5000,60,40,18],semiDumper:[11000,6000,70,40,18]
});
export const SEMI_TRAILER_NAMES=Object.freeze({
  semiFlatbed:"40-foot flatbed trailer",semiDualFlatbed:"40-foot dual-level flatbed trailer",
  semiVan:"40-foot box trailer",semiReefer:"40-foot chilled trailer",
  semiTanker:"40-foot tank trailer",semiDumper:"40-foot dumper trailer"
});
export const SEMI_ARMOR=Object.freeze({cost:40,weight:18});
export const SEMI_REAR_WHEELS=8;
export const FULL_TRAILER_FRONT_OPTIONS=Object.freeze([0,2,4]);
export const LANDING_LEG_DP=5;
export const LANDING_LEG_TARGET_MOD=-5;
export const SEMI_DUMPER_WEAPON_SPACES=10;
export const SEMI_FLATBED_BOX_SPACES=6;
export const SEMI_FLATBED_BOX_ARMOR=Object.freeze({cost:11,weight:5});
export const SEMI_FLATBED_SPILL_STEP=10;
export const SEMI_FLATBED_SPILL_DIFFICULTY=3;
export const SEMI_TANKER_MIN_PLASTIC=20;
export const SEMI_TANKER_MIN_METAL=4;
export const KINGPINS=Object.freeze({standard:100,explosive:500,quickRelease:1000});
export const KINGPIN_NAMES=Object.freeze({
  standard:"Standard kingpin ($100, manual exterior release)",
  explosive:"Explosive kingpin ($500, one-shot cab release)",
  quickRelease:"Quick-release kingpin ($1,000, reusable cab release)"
});
export const WHEEL_RAMPS=Object.freeze({cost:300,weight:200,spaces:0});
export const ASSAULT_RAMP=Object.freeze({cost:1000,weight:100,spaces:1,closePhases:5});
export const assaultRampClosePhases=(ruleset=CLASSIC_RULESET)=>phasesPerTurn(ruleset);
export const EMERGENCY_PLATE=Object.freeze({cost:1500,weight:800,spaces:2,dp:8,looseHC:-6,looseDecel:30,targetMod:-5,retractSeconds:10});
export const WINDJAMMER=Object.freeze({cost:500,weight:70,spaces:0});
export const WINDJAMMER_ARMOR=Object.freeze({cost:18,weight:9,maxPoints:10});
export const WINDJAMMER_RETRACT=Object.freeze({cost:200,weight:30,spaces:1,phases:5});
export const windjammerRetractPhases=(ruleset=CLASSIC_RULESET)=>phasesPerTurn(ruleset);
export const WINDJAMMER_MILEAGE=Object.freeze([[40,7],[55,8],[60,10],[70,12],[80,14],[90,16],[100,18],[110,20]]);
export const ULTRA_SLOW_SPEED=2.5;
export const ULTRA_SLOW_MODES=Object.freeze(["straight","forwardPivot","inPlacePivot"]);
export const LOOSE_FULL_TRAILER_DECEL=5;
export const LOOSE_FULL_TRAILER_HC=1;
export const LOOSE_SEMI_DECEL=15;
export const LOOSE_SEMI_HC=-1;

export const isTractorBody=body=>Object.hasOwn(TRACTOR_BODIES,body);
export const isSleeperTractor=body=>body==="tractorSleeperCabover"||body==="tractorSleeperLongnose";
export const isSemiTrailer=body=>Object.hasOwn(SEMI_TRAILERS,body);
export const isSemiFlatbed=body=>body==="semiFlatbed"||body==="semiDualFlatbed";
export const isSemiVanLike=body=>body==="semiVan"||body==="semiReefer";
export const isBigRigBody=body=>isTractorBody(body)||isSemiTrailer(body);
export const isTractorPlant=plant=>TRACTOR_PLANTS.includes(plant)||TRACTOR_GAS_ENGINES.includes(plant);
export const isFullTrailer=design=>isSemiTrailer(design?.body)&&Number(design?.trailerFrontWheels??0)>0;

export function tractorBodyRow(body) {
  const [cost,weight,load,spaces,armorCost,armorWeight]=TRACTOR_BODIES[choice(body,Object.keys(TRACTOR_BODIES),"tractor body")];
  return [cost,weight,load,spaces,0,armorCost,armorWeight];
}
export function semiTrailerBodyRow(body) {
  const [cost,weight,spaces,armorCost,armorWeight]=SEMI_TRAILERS[choice(body,Object.keys(SEMI_TRAILERS),"semi-trailer body")];
  return [cost,weight,0,spaces,0,armorCost,armorWeight];
}
export const semiTrailerWheels=(frontWheels=0)=>SEMI_REAR_WHEELS+choice(Number(frontWheels??0),FULL_TRAILER_FRONT_OPTIONS,"trailer front wheel count");

export function semiArmorPlaces(body) {
  if(!isSemiTrailer(body))return [];
  if(body==="semiFlatbed")return ["underbody","underbodyBack"];
  if(body==="semiDualFlatbed")return ["underbody","underbodyBack","top","topBack"];
  if(body==="semiDumper")return LONG_FACINGS.filter(face=>face!=="top"&&face!=="topBack");
  return [...LONG_FACINGS];
}
export const semiTurretCapacity=body=>!isSemiTrailer(body)||isSemiFlatbed(body)||body==="semiDumper"?0:4;
export const semiMaxTurrets=body=>semiTurretCapacity(body)>0?2:0;
const sumPoints=(armor,places,name)=>places.reduce((sum,face)=>sum+finite(armor?.[face]??0,name,{min:0,integer:true}),0);

export function fifthWheelGuardConstruction({body="",fifthWheelGuard=0}={},{factors=[1,1],ruleset=CLASSIC_RULESET}={}) {
  const errors=[];
  finite(fifthWheelGuard,"Fifth wheel guard armor",{min:0,integer:true});
  if(fifthWheelGuard===0)return {cost:0,weight:0,points:0,errors};
  if(isDeluxeRuleset(ruleset))return {cost:0,weight:0,points:0,errors:["Fifth-wheel guard armor is not available in Original (Deluxe 1985)."]};
  if(!isTractorBody(body)){errors.push("A fifth wheel guard can only be mounted on a tractor.");return {cost:0,weight:0,points:0,errors};}
  const weight=Math.round(fifthWheelGuard*FIFTH_WHEEL_GUARD.weight*factors[1]*100)/100;
  const cost=Math.round(fifthWheelGuard*FIFTH_WHEEL_GUARD.cost*factors[0]*100)/100;
  if(weight>FIFTH_WHEEL_GUARD.maxWeight+1e-9)errors.push(`Fifth wheel guard cannot exceed ${FIFTH_WHEEL_GUARD.maxWeight} lb (currently ${weight} lb).`);
  return {cost,weight,points:fifthWheelGuard,errors};
}
export function fifthWheelDamage({amount,guardArmor=0,fifthWheelDP=FIFTH_WHEEL_DP}) {
  finite(amount,"Damage",{min:0,integer:true});finite(guardArmor,"Fifth wheel guard armor",{min:0,integer:true});finite(fifthWheelDP,"Fifth wheel DP",{min:0,integer:true});
  const absorbed=Math.min(guardArmor,amount),dpLost=Math.min(fifthWheelDP,amount-absorbed),remainingDP=fifthWheelDP-dpLost;
  return {guardRemaining:guardArmor-absorbed,absorbed,dpLost,remainingDP,broken:remainingDP===0&&fifthWheelDP>0};
}
export function semiFlatbedBoxSums({body="",bedBox=false,armor={},metal={}}={},{factors=[1,1],metalCost=metalFactors("plain")[0]}={}) {
  const errors=[],none={cost:0,weight:0,armorCost:0,armorWeight:0,errors};
  const plastic=sumPoints(armor,BASE_FACINGS,"Flatbed box armor"),steel=sumPoints(metal,BASE_FACINGS,"Flatbed box metal armor");
  if(!bedBox){if(plastic>0||steel>0)errors.push("Armored box armor requires an armored box on a flatbed trailer.");return none;}
  if(!isSemiFlatbed(body)){errors.push("A 6-space rear armored box can only be mounted on a flatbed trailer.");return none;}
  return {cost:0,weight:0,armorCost:plastic*SEMI_FLATBED_BOX_ARMOR.cost*factors[0]+steel*SEMI_FLATBED_BOX_ARMOR.cost*metalCost,armorWeight:plastic*SEMI_FLATBED_BOX_ARMOR.weight*factors[1]+steel*SEMI_FLATBED_BOX_ARMOR.weight*5,errors};
}
export function semiFlatbedSpillChance(body,loadedSpaces) {
  if(!isSemiFlatbed(body))return 0;
  nonnegative(loadedSpaces,"Loaded spaces");
  return Math.min(6,Math.max(0,Math.floor((loadedSpaces-SEMI_TRAILERS[body][2])/SEMI_FLATBED_SPILL_STEP)));
}
export function semiFlatbedSpill({body,loadedSpaces,roll,keep,cargo=[]}) {
  const chance=semiFlatbedSpillChance(body,loadedSpaces);
  if(!chance||die(roll)>chance)return {chance,falls:false,kept:null,fallen:[]};
  finite(keep,"Spaces remaining (3d6)",{min:3,max:18,integer:true});
  let held=0;const fallen=[];
  for(const row of cargo){if(held+row.spaces<=keep)held+=row.spaces;else fallen.push(row.id);}
  return {chance,falls:true,kept:held,fallen};
}
export function kingpinConstruction({body="",kingpin="standard"}={}) {
  if(!isSemiTrailer(body))return {cost:0,weight:0,spaces:0,kingpin:"",errors:[]};
  const key=choice(kingpin||"standard",Object.keys(KINGPINS),"kingpin type");
  return {cost:KINGPINS[key],weight:0,spaces:0,kingpin:key,errors:[]};
}
export function rampsConstruction({body="",wheelRamps=false,assaultRamp=false}={}) {
  const errors=[];let cost=0,weight=0,spaces=0;
  if(wheelRamps) {
    if(!isSemiFlatbed(body)&&!isSemiVanLike(body))errors.push("Wheel ramps can only be installed on flatbed or box/chilled 40-foot trailers.");
    else{cost+=WHEEL_RAMPS.cost;weight+=WHEEL_RAMPS.weight;spaces+=WHEEL_RAMPS.spaces;}
  }
  if(assaultRamp) {
    if(!isSemiVanLike(body)&&!["minibus","bus30","bus40"].includes(body))errors.push("An assault ramp can only be installed on a box/chilled 40-foot trailer or a bus/RV.");
    else{cost+=ASSAULT_RAMP.cost;weight+=ASSAULT_RAMP.weight;spaces+=ASSAULT_RAMP.spaces;}
  }
  return {cost,weight,spaces,errors};
}
export function vehicleCargoSpaces({body="",spaces,sidecar=false,sidecarSpaces=0}={}) {
  nonnegative(spaces,"Vehicle internal spaces");nonnegative(sidecarSpaces,"Sidecar internal spaces");
  if(body==="sidecar")return spaces+2;
  if(body.startsWith("cycle"))return spaces+4+(sidecar?sidecarSpaces+2:0);
  if(body.startsWith("trike"))return spaces+6;
  return spaces+10;
}
export function emergencyPlateConstruction({body="",trailerFrontWheels=0,emergencyPlate=false}={},{ruleset=CLASSIC_RULESET}={}) {
  if(!emergencyPlate)return {cost:0,weight:0,spaces:0,dp:0,errors:[]};
  if(isDeluxeRuleset(ruleset))return {cost:0,weight:0,spaces:0,dp:0,errors:["Semi-trailer emergency plates are not available in Original (Deluxe 1985)."]};
  if(!isSemiTrailer(body)||Number(trailerFrontWheels??0)>0) {
    return {cost:0,weight:0,spaces:0,dp:0,errors:["A semi-trailer emergency plate can only be mounted on a semi-trailer (without front wheels)."]};
  }
  return {cost:EMERGENCY_PLATE.cost,weight:EMERGENCY_PLATE.weight,spaces:EMERGENCY_PLATE.spaces,dp:EMERGENCY_PLATE.dp,errors:[]};
}
export function windjammerConstruction({body="",windjammer=false,windjammerArmor=0,windjammerRetract=false,hasSpoiler=false}={},{factors=[1,1],ruleset=CLASSIC_RULESET}={}) {
  const errors=[];
  finite(windjammerArmor,"Air deflector armor",{min:0,integer:true});
  if(isDeluxeRuleset(ruleset)&&(windjammer||windjammerArmor>0||windjammerRetract)) {
    return {cost:0,weight:0,spaces:0,armorCost:0,armorWeight:0,errors:["Cab air deflectors are not available in Original (Deluxe 1985)."]};
  }
  if(!windjammer) {
    if(windjammerArmor>0)errors.push("Air deflector armor requires a cab air deflector.");
    if(windjammerRetract)errors.push("An air deflector retract mechanism requires a cab air deflector.");
    return {cost:0,weight:0,spaces:0,armorCost:0,armorWeight:0,errors};
  }
  if(!isTractorBody(body)){errors.push("A cab air deflector can only be mounted on a tractor.");return {cost:0,weight:0,spaces:0,armorCost:0,armorWeight:0,errors};}
  if(hasSpoiler)errors.push("A tractor cannot mount both a cab air deflector and a spoiler.");
  if(windjammerArmor>WINDJAMMER_ARMOR.maxPoints)errors.push(`Air deflector armor cannot exceed ${WINDJAMMER_ARMOR.maxPoints} points.`);
  const armorCost=Math.round(windjammerArmor*WINDJAMMER_ARMOR.cost*factors[0]*100)/100;
  const armorWeight=Math.round(windjammerArmor*WINDJAMMER_ARMOR.weight*factors[1]*100)/100;
  return {cost:WINDJAMMER.cost+armorCost+(windjammerRetract?WINDJAMMER_RETRACT.cost:0),weight:WINDJAMMER.weight+armorWeight+(windjammerRetract?WINDJAMMER_RETRACT.weight:0),spaces:windjammerRetract?WINDJAMMER_RETRACT.spaces:0,armorCost,armorWeight,errors};
}
export function windjammerPowerUsage(speed) {
  nonnegative(speed,"Speed");
  if(speed===0||speed>110)return null;
  return WINDJAMMER_MILEAGE.find(([maxSpeed])=>speed<=maxSpeed)?.[1]??null;
}
export const windjammerBlocksFrontTurret=design=>isTractorBody(design?.body)&&Boolean(design?.windjammer)&&design?.windjammerState?.lowered!==true;

export function ultraSlowMove({speed,mode="straight",angle=0}={}) {
  finite(speed,"Speed");
  if(Math.abs(speed)!==ULTRA_SLOW_SPEED)throw new Error("Ultra-slow moves require a speed of 2.5 mph.");
  choice(mode,ULTRA_SLOW_MODES,"ultra-slow move mode");finite(angle,"Turn angle",{min:-360,max:360});
  if(mode==="straight")return {kind:"straight",distance:0.25,angle:0};
  if(angle===0)throw new RangeError("Choose a non-zero pivot angle.");
  return {kind:"pivot",distance:mode==="forwardPivot"?0.25:0,angle};
}
export function looseBigTrailerProfile({fullTrailer=false,emergencyPlate=false}={}) {
  if(fullTrailer)return {kind:"full",hc:LOOSE_FULL_TRAILER_HC,decel:LOOSE_FULL_TRAILER_DECEL,immediateCrash:false,kingpinBreaks:false,skidImpact:false,canFireNonLasers:true};
  if(emergencyPlate)return {kind:"emergencyPlate",hc:EMERGENCY_PLATE.looseHC,decel:EMERGENCY_PLATE.looseDecel,immediateCrash:false,kingpinBreaks:false,skidImpact:false,canFireNonLasers:false,plateTargetMod:EMERGENCY_PLATE.targetMod};
  return {kind:"semi",hc:LOOSE_SEMI_HC,decel:LOOSE_SEMI_DECEL,immediateCrash:true,kingpinBreaks:true,skidImpact:true,canFireNonLasers:false};
}
export function looseBigTrailerImpactFormula(speed) {
  const dice=Math.floor(Math.abs(finite(speed,"Trailer speed"))/10);
  return dice>0?`${dice}d6`:"0";
}
export function looseBigTrailerControl({speed,fullTrailer=false,emergencyPlate=false,roll=null}={}) {
  const profile=looseBigTrailerProfile({fullTrailer,emergencyPlate}),target=controlTarget(Math.abs(finite(speed,"Trailer speed")),profile.hc);
  if(target===0)return {profile,target:0,success:true,crashTable:null};
  if(target>=7)return {profile,target,success:false,crashTable:2};
  if(roll===null)return {profile,target,needsRoll:true,crashTable:2};
  const success=die(roll)>=target;
  return {profile,target,success,crashTable:success?null:2};
}
export function looseBigTrailerStep(speed,{fullTrailer=false,emergencyPlate=false}={}) {
  const signed=finite(speed,"Trailer speed"),profile=looseBigTrailerProfile({fullTrailer,emergencyPlate}),sign=Math.sign(signed)||1,nextMag=Math.max(0,Math.abs(signed)-profile.decel);
  return {profile,speed:nextMag?sign*nextMag:0,deceleration:profile.decel,impactFormula:profile.skidImpact?looseBigTrailerImpactFormula(nextMag):"0",stopped:nextMag===0};
}

export const RIG_LOCKED="After the first build, a tractor's or 40-foot trailer's structural options cannot be changed on this vehicle; they are part of the original design.";
export const hasRigOptions=design=>isTractorBody(design?.body)||isSemiTrailer(design?.body)||Boolean(design?.assaultRamp);
export function builtRig(design={}) {
  const tr=isTractorBody(design?.body),semi=isSemiTrailer(design?.body);
  return {
    trailerFrontWheels:semi?Number(design.trailerFrontWheels??0):0,kingpin:semi?String(design.kingpin||"standard"):"",
    fifthWheelGuard:tr?Number(design.fifthWheelGuard??0):0,sleeperAreas:tr?Number(design.sleeperAreas??0):0,
    wheelRamps:semi&&Boolean(design.wheelRamps),assaultRamp:Boolean(design.assaultRamp),emergencyPlate:semi&&Boolean(design.emergencyPlate),
    windjammer:tr&&Boolean(design.windjammer),windjammerArmor:tr?Number(design.windjammerArmor??0):0,
    windjammerRetract:tr&&Boolean(design.windjammerRetract),bedBox:isSemiFlatbed(design?.body)&&Boolean(design.bedBox)
  };
}
export function rigRecordChanged(design,record={}) {
  const now=builtRig(design);
  return now.trailerFrontWheels!==Number(record.trailerFrontWheels??0)||now.kingpin!==(record.kingpin??"")
    ||now.fifthWheelGuard!==Number(record.fifthWheelGuard??0)||now.sleeperAreas!==Number(record.sleeperAreas??0)
    ||now.wheelRamps!==Boolean(record.wheelRamps)||now.assaultRamp!==Boolean(record.assaultRamp)
    ||now.emergencyPlate!==Boolean(record.emergencyPlate)||now.windjammer!==Boolean(record.windjammer)
    ||now.windjammerArmor!==Number(record.windjammerArmor??0)||now.windjammerRetract!==Boolean(record.windjammerRetract)
    ||(isSemiFlatbed(design?.body)&&now.bedBox!==Boolean(record.bedBox));
}
export function semiTankerLocationMeetsMinimum(plastic=0,metal=0) {
  const p=finite(plastic??0,"Plastic armor",{min:0,integer:true}),m=finite(metal??0,"Metal armor",{min:0,integer:true});
  return p>=SEMI_TANKER_MIN_PLASTIC||m>=SEMI_TANKER_MIN_METAL||(p+m*5)>=SEMI_TANKER_MIN_PLASTIC;
}
const kept=(offered,current)=>current===undefined||current===""||offered.includes(current)?[...offered]:[...offered,current];
export function tractorDesignerChoices(design={},{ruleset=CLASSIC_RULESET}={}) {
  if(!isTractorBody(design.body))throw new RangeError(`Not a tractor body: ${design.body}`);
  if(isDeluxeRuleset(ruleset)) {
    return {
      chassis:kept(TRACTOR_CHASSIS,design.chassis),
      suspension:kept(["heavy"],design.suspension),
      plant:kept(TRACTOR_PLANTS,design.plant),
      tire:kept(DELUXE_TRUCK_TIRE_KEYS,design.tire),
      flag:name=>Boolean(design[name]),
      wheels:TRACTOR_WHEELS
    };
  }
  return {
    chassis:kept(TRACTOR_CHASSIS,design.chassis),
    suspension:kept(["heavy"],design.suspension),
    plant:kept([...TRACTOR_PLANTS,...TRACTOR_GAS_ENGINES],design.plant),
    flag:name=>TRACTOR_DESIGN_FLAGS.includes(name)||Boolean(design[name]),
    wheels:TRACTOR_WHEELS
  };
}
export function semiTrailerDesignerChoices(design={},{ruleset=CLASSIC_RULESET}={}) {
  if(!isSemiTrailer(design.body))throw new RangeError(`Not a 40-foot trailer body: ${design.body}`);
  const front=Number(design.trailerFrontWheels??0);
  if(isDeluxeRuleset(ruleset)) {
    if(!DELUXE_SEMI_KEYS.includes(design.body))throw new RangeError(`Not a Deluxe 40-foot trailer body: ${design.body}`);
    const deluxeFlagAllowed=name=>name==="bedBox"?design.body==="semiFlatbed":name==="wheelRamps"?(design.body==="semiFlatbed"||isSemiVanLike(design.body)):name==="assaultRamp"?isSemiVanLike(design.body):false;
    return {
      chassis:kept(["standard"],design.chassis),
      suspension:kept(["heavy"],design.suspension),
      kingpin:kept(Object.keys(KINGPINS),design.kingpin||"standard"),
      frontWheels:kept(FULL_TRAILER_FRONT_OPTIONS,front),
      tire:kept(DELUXE_TRUCK_TIRE_KEYS,design.tire),
      flag:name=>deluxeFlagAllowed(name)||Boolean(design[name]),
      wheels:semiTrailerWheels(front)
    };
  }
  const flagAllowed=name=>{
    if(name==="bedBox")return isSemiFlatbed(design.body);
    if(name==="wheelRamps")return isSemiFlatbed(design.body)||isSemiVanLike(design.body);
    if(name==="assaultRamp")return isSemiVanLike(design.body);
    if(name==="emergencyPlate")return front===0;
    return SEMI_DESIGN_FLAGS.includes(name);
  };
  return {
    chassis:kept(["standard"],design.chassis),
    suspension:kept(["heavy"],design.suspension),
    kingpin:kept(Object.keys(KINGPINS),design.kingpin||"standard"),
    frontWheels:kept(FULL_TRAILER_FRONT_OPTIONS,front),
    flag:name=>flagAllowed(name)||Boolean(design[name]),
    wheels:semiTrailerWheels(front)
  };
}
export function semiTrailerErrors({body,chassis,suspension,tire,radial,offroad,slick,snowTire,tireFireproof,platinumCatalysts,superconductors,extraCells,highOutputCells,sidecar,reversed,trailerConversion,hitch,hitchRelease,hitchArmor,armor={},metal={},bedBox=false,items=[],fitted=[],totalWeaponSpaces=0,tankerOk=semiTankerLocationMeetsMinimum,droppedKinds=[],ruleset=CLASSIC_RULESET}) {
  const errors=[];
  if(isDeluxeRuleset(ruleset)&&!DELUXE_SEMI_KEYS.includes(body))errors.push(`40-foot trailer body "${body}" is not available in Original (Deluxe 1985).`);
  if(radial||offroad||slick||snowTire)errors.push("Truck tires are not made as radial, off-road, racing or snow tires.");
  if(tire==="plasticCore"&&tireFireproof)errors.push("A plastic-core truck tire cannot be fireproofed.");
  if(chassis!=="standard")errors.push("A 40-foot trailer has no chassis upgrade; leave chassis at standard.");
  if(suspension!=="heavy")errors.push("A 40-foot trailer comes with its own suspension. Leave the suspension choice at heavy; it adds no cost.");
  if(platinumCatalysts||superconductors||extraCells||highOutputCells)errors.push("A 40-foot trailer has no power plant options.");
  if(sidecar||reversed)errors.push("A 40-foot trailer has no sidecar and no reversed layout.");
  if(trailerConversion)errors.push("Trailer conversions apply to car trailers only.");
  if(hitch||hitchRelease||hitchArmor>0)errors.push("Mount trailer hitches and hitch armor on the towing vehicle.");
  const allowed=semiArmorPlaces(body);
  if(LONG_FACINGS.some(f=>!allowed.includes(f)&&((armor[f]??0)>0||(metal[f]??0)>0))) {
    errors.push(body==="semiFlatbed"?"A flatbed trailer is armored underneath only.":body==="semiDualFlatbed"?"A dual-level flatbed trailer can only armor its underbody and top decks.":"A dumper trailer has no top to armor.");
  }
  if(body==="semiTanker"&&allowed.some(f=>!tankerOk(armor[f]??0,metal[f]??0)))errors.push("A tanker trailer needs at least 20 points of plastic armor (or 4 points of metal armor) in each location.");
  const frontHalf=["front","left","right","top","underbody"];
  const weapons=items.filter(item=>item.type==="weapon"&&!(item.system??item).podSide).map(item=>item.system??item).filter(d=>d.location!=="cargo"&&!d.onSidecar);
  if(weapons.some(d=>(d.mount??"front")==="front"))errors.push("A 40-foot trailer cannot mount fixed front-firing weapons (use turrets instead).");
  if(fitted.some(d=>droppedKinds.includes(d.kind)&&frontHalf.includes(d.mount??"front")))errors.push("Mount a dropped weapon behind the front half of a 40-foot trailer.");
  if(isSemiFlatbed(body)) {
    if(totalWeaponSpaces>0&&!bedBox)errors.push("Weapons on a flatbed trailer require a rear armored box.");
    if(bedBox&&totalWeaponSpaces>SEMI_FLATBED_BOX_SPACES)errors.push(`A 40-foot flatbed trailer's armored box holds at most ${SEMI_FLATBED_BOX_SPACES} spaces of weapons.`);
  }
  if(body==="semiDumper") {
    if(fitted.some(d=>d.mount==="top"||d.mount==="topBack"))errors.push("A dumper trailer has no top to mount a weapon on.");
    if(totalWeaponSpaces>SEMI_DUMPER_WEAPON_SPACES)errors.push(`A 40-foot dumper trailer can devote at most ${SEMI_DUMPER_WEAPON_SPACES} spaces to weapons.`);
  }
  return errors;
}
