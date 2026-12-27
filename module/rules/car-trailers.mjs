// SPDX-License-Identifier: GPL-3.0-only
// Car trailers, van conversions, flatbed armored boxes, tongues and hitches
// (issue #28, Track B slice 2; Compendium, second edition, 1990, pp. 16, 29, 58-59).
// Pure deterministic rules with no Foundry globals.
import {choice,finite,nonnegative} from "./validation.mjs";
import {metalFactors} from "./metal-finish.mjs";
import {BASE_FACINGS,LONG_FACINGS} from "./armor-locations.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

// Whether the designer offers the thirteen car trailer bodies.
export const TRAILERS_OFFERED=true;
export const CAR_TRAILER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:58});

const rows=table=>Object.freeze(Object.fromEntries(Object.entries(table).map(([key,row])=>[key,Object.freeze(row)])));

// Compendium 1990 p. 58 table: [cost $, weight lb, max load lb, spaces, tongue DP, armor $/pt, armor lb/pt].
export const CAR_TRAILERS=rows({
  trailerMini:[200,400,900,3,1,9,5],
  trailer6Van:[450,1000,2800,12,2,15,7],
  trailer6Flatbed:[300,700,3700,8,2,15,7],
  trailer10Van:[700,1600,4700,20,2,19,10],
  trailer10Flatbed:[475,1100,6200,13,2,19,10],
  trailer15Van:[1000,2300,7200,30,3,25,13],
  trailer15Flatbed:[675,1500,9500,19,3,25,13],
  trailer20Van:[1300,2800,9400,38,3,30,16],
  trailer20Flatbed:[875,1900,12400,24,3,30,16],
  trailer25Van:[1600,3300,11900,46,4,35,17],
  trailer25Flatbed:[1075,2200,15700,29,4,35,17],
  trailer30Van:[1900,3500,14100,54,4,40,18],
  trailer30Flatbed:[1250,2300,18600,35,4,40,18]
});

// Per-body metadata: kind ("van" | "flatbed"), counter length in feet (p. 16), wheel count (pairs x 2),
// long (20'+ -> 10 armor locations / 2 turrets), turretMax (spaces per turret), smallTires (mini-van uses motorcycle tires).
export const CAR_TRAILER_SPECS=Object.freeze({
  trailerMini:Object.freeze({kind:"van",length:3.75,wheels:2,long:false,turretMax:0,smallTires:true}),
  trailer6Van:Object.freeze({kind:"van",length:7.5,wheels:2,long:false,turretMax:1,smallTires:false}),
  trailer6Flatbed:Object.freeze({kind:"flatbed",length:7.5,wheels:2,long:false,turretMax:0,smallTires:false}),
  trailer10Van:Object.freeze({kind:"van",length:11.25,wheels:2,long:false,turretMax:2,smallTires:false}),
  trailer10Flatbed:Object.freeze({kind:"flatbed",length:11.25,wheels:2,long:false,turretMax:0,smallTires:false}),
  trailer15Van:Object.freeze({kind:"van",length:15,wheels:4,long:false,turretMax:3,smallTires:false}),
  trailer15Flatbed:Object.freeze({kind:"flatbed",length:15,wheels:4,long:false,turretMax:0,smallTires:false}),
  trailer20Van:Object.freeze({kind:"van",length:22.5,wheels:4,long:true,turretMax:4,smallTires:false}),
  trailer20Flatbed:Object.freeze({kind:"flatbed",length:22.5,wheels:4,long:true,turretMax:0,smallTires:false}),
  trailer25Van:Object.freeze({kind:"van",length:26.25,wheels:8,long:true,turretMax:4,smallTires:false}),
  trailer25Flatbed:Object.freeze({kind:"flatbed",length:26.25,wheels:8,long:true,turretMax:0,smallTires:false}),
  trailer30Van:Object.freeze({kind:"van",length:30,wheels:8,long:true,turretMax:4,smallTires:false}),
  trailer30Flatbed:Object.freeze({kind:"flatbed",length:30,wheels:8,long:true,turretMax:0,smallTires:false})
});

// Original neutral display names.
export const TRAILER_BODY_NAMES=Object.freeze({
  trailerMini:"mini cargo trailer",
  trailer6Van:"6-foot box trailer",
  trailer6Flatbed:"6-foot flatbed trailer",
  trailer10Van:"10-foot box trailer",
  trailer10Flatbed:"10-foot flatbed trailer",
  trailer15Van:"15-foot box trailer",
  trailer15Flatbed:"15-foot flatbed trailer",
  trailer20Van:"20-foot box trailer",
  trailer20Flatbed:"20-foot flatbed trailer",
  trailer25Van:"25-foot box trailer",
  trailer25Flatbed:"25-foot flatbed trailer",
  trailer30Van:"30-foot box trailer",
  trailer30Flatbed:"30-foot flatbed trailer"
});

export const LONG_CAR_TRAILERS=Object.freeze(Object.keys(CAR_TRAILER_SPECS).filter(key=>CAR_TRAILER_SPECS[key].long));
export const TRAILER_LENGTHS=Object.freeze(Object.fromEntries(Object.entries(CAR_TRAILER_SPECS).map(([key,spec])=>[key,spec.length])));

export const isCarTrailer=body=>Object.hasOwn(CAR_TRAILERS,body);
export const isLongCarTrailer=body=>LONG_CAR_TRAILERS.includes(body);
export const isFlatbedTrailer=body=>CAR_TRAILER_SPECS[body]?.kind==="flatbed";
export const isVanTrailer=body=>CAR_TRAILER_SPECS[body]?.kind==="van";
export const isMiniTrailer=body=>body==="trailerMini";
export const trailerWheels=body=>CAR_TRAILER_SPECS[choice(body,Object.keys(CAR_TRAILERS),"car trailer")]?.wheels??2;
export const trailerTurretCapacity=(body,conversion="")=>conversion==="dumper"?0:(CAR_TRAILER_SPECS[body]?.turretMax??0);
export const trailerMaxTurrets=(body,conversion="")=>conversion==="dumper"||trailerTurretCapacity(body,conversion)===0?0:isLongCarTrailer(body)?2:1;

// A car trailer as a row of the designer's body table: [cost, weight, maxLoad, spaces, cargoSpaces (0), armorCost, armorWeight].
export function trailerBodyRow(body) {
  const [cost,weight,load,spaces,,armorCost,armorWeight]=CAR_TRAILERS[choice(body,Object.keys(CAR_TRAILERS),"car trailer")];
  return [cost,weight,load,spaces,0,armorCost,armorWeight];
}

// Chassis modification to tongue DP (Compendium 1990 p. 58):
// Extra-Heavy doubles tongue DP; Light decreases and Heavy increases tongue DP by 50%, rounded down.
export function trailerTongueDP(body,chassis="standard") {
  const base=CAR_TRAILERS[choice(body,Object.keys(CAR_TRAILERS),"car trailer")][4];
  choice(chassis,["light","standard","heavy","extraHeavy"],"chassis");
  if(chassis==="extraHeavy")return base*2;
  const delta=Math.floor(base*0.5);
  return chassis==="light"?base-delta:chassis==="heavy"?base+delta:base;
}

// Van trailer conversions (Compendium 1990 p. 58):
// - reefer (chilled): cost +60%, weight +15% (rounded up), spaces -15% (rounded up).
// - tanker: cost +150%, weight +60% (rounded up), spaces -15% (rounded up); requires >= 20 plastic or >= 4 metal per facing.
// - dumper: cost +75%, weight x2, spaces unchanged; max 1/6 spaces weapons, no turret, no top armor.
export const TRAILER_CONVERSIONS=Object.freeze(["","reefer","tanker","dumper"]);
export const TRAILER_CONVERSION_NAMES=Object.freeze({"":"Standard box",reefer:"Chilled van",tanker:"Tanker",dumper:"Dumper"});
export const TANKER_MIN_PLASTIC=20;
export const TANKER_MIN_METAL=4;

export function trailerConversionStats(body,conversion="",{ruleset=CLASSIC_RULESET}={}) {
  choice(conversion,TRAILER_CONVERSIONS,"trailer conversion");
  const [cost,weight,load,spaces,tongueDP,armorCost,armorWeight]=CAR_TRAILERS[choice(body,Object.keys(CAR_TRAILERS),"car trailer")];
  if(!conversion)return {cost,weight,load,spaces,tongueDP,armorCost,armorWeight,errors:[]};
  if(isDeluxeRuleset(ruleset)) {
    if(conversion==="tanker"||conversion==="dumper") {
      return {cost,weight,load,spaces,tongueDP,armorCost,armorWeight,errors:[`Car trailer conversion "${conversion}" is not available in Original (Deluxe 1985).`]};
    }
    if(!isVanTrailer(body))return {cost,weight,load,spaces,tongueDP,armorCost,armorWeight,errors:["Only enclosed box trailers can take a chilled conversion."]};
    return {cost:Math.round(cost*1.8),weight:Math.round(weight*1.15),load:load-Math.floor(load*0.1),spaces:spaces-Math.floor(spaces*0.1),tongueDP,armorCost,armorWeight,errors:[]};
  }
  if(!isVanTrailer(body))return {cost,weight,load,spaces,tongueDP,armorCost,armorWeight,errors:["Only enclosed box trailers can take a chilled, tanker or dumper conversion."]};
  if(conversion==="reefer") {
    return {cost:Math.round(cost*1.6),weight:Math.ceil(weight*1.15),load,spaces:spaces-Math.ceil(spaces*0.15),tongueDP,armorCost,armorWeight,errors:[]};
  }
  if(conversion==="tanker") {
    return {cost:Math.round(cost*2.5),weight:Math.ceil(weight*1.6),load,spaces:spaces-Math.ceil(spaces*0.15),tongueDP,armorCost,armorWeight,errors:[]};
  }
  // dumper
  return {cost:Math.round(cost*1.75),weight:weight*2,load,spaces,tongueDP,armorCost,armorWeight,errors:[]};
}

// Armor places valid for a car trailer given its body and conversion (Compendium 1990 p. 58).
export function trailerArmorPlaces(body,conversion="") {
  if(!isCarTrailer(body))return [];
  const long=isLongCarTrailer(body);
  if(isFlatbedTrailer(body))return long?["underbody","underbodyBack"]:["underbody"];
  const all=long?[...LONG_FACINGS]:[...BASE_FACINGS];
  return conversion==="dumper"?all.filter(face=>face!=="top"&&face!=="topBack"):all;
}

// Dumper weapon space cap: at most 1/6 of interior spaces (Compendium 1990 p. 58).
export const dumperWeaponLimit=spaces=>Math.floor(nonnegative(spaces,"Trailer spaces")/6);

// Tanker leak check (Compendium 1990 p. 58):
// Requires >= 20 plastic armor (or >= 4 metal armor) in every location.
// For every 5 plastic points under 20 (or every metal point under 5 when relying on metal), leaks 1 space/mile.
export function tankerLocationMeetsMinimum(plastic=0,metal=0) {
  finite(plastic,"Plastic armor",{min:0,integer:true});
  finite(metal,"Metal armor",{min:0,integer:true});
  return plastic>=TANKER_MIN_PLASTIC||metal>=TANKER_MIN_METAL||(plastic+metal*5)>=TANKER_MIN_PLASTIC;
}
export function tankerLeakRate(armor={},metal={},places=[]) {
  let worst=0;
  for(const face of places) {
    const p=finite(armor?.[face]??0,"Plastic armor",{min:0,integer:true});
    const m=finite(metal?.[face]??0,"Metal armor",{min:0,integer:true});
    if(tankerLocationMeetsMinimum(p,m))continue;
    const effective=p+m*5;
    const deficit=Math.ceil(Math.max(0,TANKER_MIN_PLASTIC-effective)/5);
    if(deficit>worst)worst=deficit;
  }
  return worst;
}

// Flatbed small armored weapon box (Compendium 1990 p. 58): up to 4 spaces at the rear, $9 and 5 lb per armor point.
export const FLATBED_BOX_SPACES=4;
export const FLATBED_BOX_ARMOR=Object.freeze({cost:9,weight:5});
const sumPoints=(armor,places,name)=>places.reduce((sum,face)=>sum+finite(armor?.[face]??0,name,{min:0,integer:true}),0);

export function flatbedBoxSums({body="",bedBox=false,armor={},metal={}}={},{factors=[1,1],metalCost=metalFactors("plain")[0]}={}) {
  const errors=[],none={cost:0,weight:0,armorCost:0,armorWeight:0,errors};
  const plastic=sumPoints(armor,BASE_FACINGS,"Flatbed box armor"),steel=sumPoints(metal,BASE_FACINGS,"Flatbed box metal armor");
  if(!bedBox) {
    if(plastic>0||steel>0)errors.push("Armored box armor requires an armored box on a flatbed trailer.");
    return none;
  }
  if(!isFlatbedTrailer(body)){errors.push("A flatbed armored box can only be mounted on a flatbed trailer.");return none;}
  return {cost:0,weight:0,armorCost:plastic*FLATBED_BOX_ARMOR.cost*factors[0]+steel*FLATBED_BOX_ARMOR.cost*metalCost,armorWeight:plastic*FLATBED_BOX_ARMOR.weight*factors[1]+steel*FLATBED_BOX_ARMOR.weight*5,errors};
}

// Towing hitches mounted on the towing vehicle (Compendium 1990 p. 59): [cost $, weight lb, max towed load lb, DP].
export const TRAILER_HITCHES=rows({
  light:[250,10,2000,1],
  standard:[350,20,6000,1],
  heavy:[500,30,12000,2],
  extraHeavy:[650,40,20000,3]
});
export const HITCH_NAMES=Object.freeze({light:"Light hitch (2,000 lb)",standard:"Standard hitch (6,000 lb)",heavy:"Heavy hitch (12,000 lb)",extraHeavy:"Extra-heavy hitch (20,000 lb)"});
export const HITCH_RELEASES=Object.freeze({"":0,explosive:400,quickRelease:900});
export const HITCH_RELEASE_NAMES=Object.freeze({"":"Standard coupling",explosive:"Explosive release (+$400, one-shot)",quickRelease:"Quick release (+$900, reusable)"});
// Hitch armor (Compendium 1990 p. 59): $15 and 4 lb per point, max weight 40 lb, in the towing vehicle's armor type.
export const HITCH_ARMOR=Object.freeze({cost:15,weight:4,maxWeight:40});
// Targeting modifiers (Compendium 1990 pp. 29, 58-59).
export const HITCH_TARGET_MODIFIERS=Object.freeze({unattached:-5,attached:-7});

export function hitchConstruction({hitch="",hitchRelease="",hitchArmor=0}={},{factors=[1,1],ruleset=CLASSIC_RULESET}={}) {
  const errors=[];
  finite(hitchArmor,"Hitch armor",{min:0,integer:true});
  if(isDeluxeRuleset(ruleset)) {
    if(hitchArmor>0)errors.push("Hitch armor is not available in Original (Deluxe 1985).");
    if(!hitch) {
      if(hitchRelease)errors.push("A trailer release mechanism requires a trailer hitch.");
      return {cost:0,weight:0,maxLoad:0,dp:0,armorCost:0,armorWeight:0,errors};
    }
    const [baseCost,baseWeight,maxLoad,dp]=TRAILER_HITCHES[choice(hitch,Object.keys(TRAILER_HITCHES),"trailer hitch")];
    const releaseCost=HITCH_RELEASES[choice(hitchRelease??"",Object.keys(HITCH_RELEASES),"hitch release")];
    return {cost:Math.round(baseCost+releaseCost),weight:Math.round(baseWeight),maxLoad,dp,armorCost:0,armorWeight:0,errors};
  }
  if(!hitch) {
    if(hitchRelease)errors.push("A trailer release mechanism requires a trailer hitch.");
    if(hitchArmor>0)errors.push("Hitch armor requires a trailer hitch.");
    return {cost:0,weight:0,maxLoad:0,dp:0,armorCost:0,armorWeight:0,errors};
  }
  const [baseCost,baseWeight,maxLoad,dp]=TRAILER_HITCHES[choice(hitch,Object.keys(TRAILER_HITCHES),"trailer hitch")];
  const releaseCost=HITCH_RELEASES[choice(hitchRelease??"",Object.keys(HITCH_RELEASES),"hitch release")];
  const armorWeight=Math.round(hitchArmor*HITCH_ARMOR.weight*factors[1]*100)/100;
  const armorCost=Math.round(hitchArmor*HITCH_ARMOR.cost*factors[0]*100)/100;
  if(armorWeight>HITCH_ARMOR.maxWeight+1e-9)errors.push(`Hitch armor cannot exceed ${HITCH_ARMOR.maxWeight} lb (currently ${armorWeight} lb).`);
  return {cost:baseCost+releaseCost+armorCost,weight:baseWeight+armorWeight,maxLoad,dp,armorCost,armorWeight,errors};
}

// Unmatched tires on a car trailer subtract 1 from the towing vehicle's HC (Compendium 1990 p. 58).
export function trailerTireMismatch(specs) {
  if(!Array.isArray(specs)||specs.length<2)return false;
  const first=specs[0];
  return specs.some(spec=>spec.tire!==first.tire||Boolean(spec.steelbelt)!==Boolean(first.steelbelt)||Boolean(spec.radial)!==Boolean(first.radial)||Boolean(spec.offroad)!==Boolean(first.offroad)||Boolean(spec.tireFireproof)!==Boolean(first.tireFireproof)||Boolean(spec.slick)!==Boolean(first.slick)||Boolean(spec.snowTire)!==Boolean(first.snowTire));
}
