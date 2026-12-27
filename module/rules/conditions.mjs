// SPDX-License-Identifier: GPL-3.0-only
import {allTires,wheelSpecs} from "./tire-fit.mjs";
import {slickHandlingBonus} from "./racing-slicks.mjs";
import {choice,finite} from "./validation.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {TIRE_CHAINS_EASE} from "./tire-chains.mjs";
import {SNOW_TIRE_EASE} from "./snow-tires.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeTerrainCrashModifier,deluxeOffroadWearChecks,deluxeOffroadBailoutSpeed} from "./deluxe/handling.mjs";

export const SURFACES={paved:"Paved",shoulder:"Road shoulder",gravel:"Gravel",offroad:"Open country"};
export const WEATHER={dry:"Dry",lightRain:"Light rain",heavyRain:"Heavy rain",lightSnow:"Light snow",heavySnow:"Heavy snow",ice:"Ice / packed snow"};
export const BANKS={flat:"Level",left:"Inside to vehicle's left",right:"Inside to vehicle's right",steepLeft:"Steep, inside to left",steepRight:"Steep, inside to right"};
export function roadConditions(data={}) {
  return {surface:choice(data.surface??"paved",Object.keys(SURFACES),"surface"),weather:choice(data.weather??"dry",Object.keys(WEATHER),"weather"),bank:choice(data.bank??"flat",Object.keys(BANKS),"bank")};
}

// Classic pp. 15, 23. Conditions alter an existing maneuver/hazard; they do
// not cause a control check merely by being present.
// What the weather alone adds to a maneuver or hazard: the slippery part of the conditions.
const WEATHER_DIFFICULTY={dry:0,lightRain:1,heavyRain:2,lightSnow:2,heavySnow:3,ice:4};
// Tire chains (Catalog from Hell p. 89) take D3 off what snow or ice adds. `data.chains` says they are fitted; it
// is not a road condition and is never saved with them.
const SNOW_OR_ICE=["lightSnow","heavySnow","ice"];
// Snow tires (Catalog from Hell p. 85) take D2 off the same, marked by `data.snowTires`; with chains both count.
const weatherPart=(data,weather)=>Math.max(0,WEATHER_DIFFICULTY[weather]-(SNOW_OR_ICE.includes(weather)?(data?.chains===true?TIRE_CHAINS_EASE:0)+(data?.snowTires===true?SNOW_TIRE_EASE:0):0));
export const weatherDifficulty=data=>weatherPart(data,roadConditions(data).weather);
// The handling classes a design's radial tires or racing slicks gave it. A reversed trike's class stops at 3, so
// only the part of the bonus it was given counts.
export function tireHandlingBonus(design={}) {
  const tireBonus=(allTires(design,"radial")?1:0)+slickHandlingBonus(wheelSpecs(design));
  const room=vehicleFamily(design.body??"midsize")==="trike"&&design.reversed?Math.max(0,3-((({light:0,improved:1,heavy:2,offroad:2})[design.suspension]??2)+1)):tireBonus;
  return Math.min(tireBonus,room);
}
export function conditionDifficulty(data,{kind="hazard",angle=0,drift=0}={}) {
  const {surface,weather,bank}=roadConditions(data);
  let value=weatherPart(data,weather);
  if(surface==="gravel")value++;
  if(kind!=="hazard"&&kind!=="straight"&&(surface==="offroad"||surface==="shoulder"))value++;
  if(kind==="straight")return 0;
  if(bank!=="flat") {
    const inside=bank.toLowerCase().endsWith("left")?-1:1,strength=bank.startsWith("steep")?2:1;
    if(["bend","tightBend","swerve","hardSwerve","controlledSkid","controlledSwerve"].includes(kind))value+=Math.sign(angle)===inside?-strength:strength;
    if(["drift","steepDrift"].includes(kind))value+=Math.sign(drift)===inside?strength:-strength;
  }
  return value;
}

export function terrainHandling(design,data) {
  if(roadConditions(data).surface!=="offroad")return 0;
  const family=vehicleFamily(design.body);
  // The handling a radial or racing slick tire gave does not count off-road (Compendium 1990 p. 15). A reversed
  // trike's class stops at 3, so only the part of the bonus it was given is taken back.
  // An oversized vehicle loses two classes off-road, not a car's three (p. 15).
  return (design.suspension==="offroad"?0:isOversizedBody(design.body)?-2:{car:-3,cycle:-2,trike:-1}[family])-tireHandlingBonus(design)+(allTires(design,"offroad")?1:0);
}

// The record change for new road conditions. The off-road handling difference
// (p. 23) moves the handling class and the current handling status together;
// handling status keeps its -6 floor.
export function conditionsChange(design,{conditions,handlingClass,handling,rocketFrameBent},next) {
  finite(handlingClass,"Handling class");finite(handling,"Handling status");
  const current=roadConditions(conditions),target=roadConditions({...current,...next});
  if(rocketFrameBent)return {conditions:target,handlingClass:-6,handling:-6};
  const difference=terrainHandling(design,target)-terrainHandling(design,current);
  return {conditions:target,handlingClass:handlingClass+difference,handling:Math.max(-6,handling+difference)};
}

export function terrainCrashModifier(data,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeTerrainCrashModifier();
  return roadConditions(data).surface==="offroad"?-3:0;
}

export function offroadWearChecks(design,data,speed,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    finite(speed,"Speed",{min:-400,max:400});
    if(roadConditions(data).surface!=="offroad"||vehicleFamily(design.body)!=="car"||allTires(design,"offroad"))return 0;
    return deluxeOffroadWearChecks(speed);
  }
  finite(speed,"Speed",{min:-300,max:300});
  if(roadConditions(data).surface!=="offroad"||vehicleFamily(design.body)!=="car"||allTires(design,"offroad"))return 0;
  return Math.max(0,Math.ceil((Math.abs(speed)-10)/20));
}

export function offroadBailoutSpeed(speed,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeOffroadBailoutSpeed(speed);
  finite(speed,"Speed");
  return Math.max(0,Math.abs(speed)-10);
}

// Open country wears a racing slick twice as fast (Compendium 1990 p. 15).
export const offroadTireWear=design=>design.slick?2:1;
export function offroadWearEffect(design,dice) {
  finite(dice,"Off-road wear roll",{min:2,max:12,integer:true});
  if(design.offroad)return null;
  if(dice<=3&&design.suspension!=="offroad")return "underbody";
  if(dice>=4&&dice<=5&&design.tire!=="solid")return "tire";
  return null;
}
