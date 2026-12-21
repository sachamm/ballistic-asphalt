// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite} from "./validation.mjs";
import {vehicleFamily} from "./vehicles.mjs";

export const SURFACES={paved:"Paved",gravel:"Gravel",offroad:"Open country"};
export const WEATHER={dry:"Dry",lightRain:"Light rain",heavyRain:"Heavy rain",lightSnow:"Light snow",heavySnow:"Heavy snow",ice:"Ice / packed snow"};
export const BANKS={flat:"Level",left:"Inside to vehicle's left",right:"Inside to vehicle's right",steepLeft:"Steep, inside to left",steepRight:"Steep, inside to right"};
export function roadConditions(data={}) {
  return {surface:choice(data.surface??"paved",Object.keys(SURFACES),"surface"),weather:choice(data.weather??"dry",Object.keys(WEATHER),"weather"),bank:choice(data.bank??"flat",Object.keys(BANKS),"bank")};
}

// Classic pp. 15, 23. Conditions alter an existing maneuver/hazard; they do
// not cause a control check merely by being present.
export function conditionDifficulty(data,{kind="hazard",angle=0,drift=0}={}) {
  const {surface,weather,bank}=roadConditions(data);
  let value={dry:0,lightRain:1,heavyRain:2,lightSnow:2,heavySnow:3,ice:4}[weather];
  if(surface==="gravel")value++;
  if(kind!=="hazard"&&kind!=="straight"&&surface==="offroad")value++;
  if(kind==="straight")return 0;
  if(bank!=="flat") {
    const inside=bank.toLowerCase().endsWith("left")?-1:1,strength=bank.startsWith("steep")?2:1;
    if(["bend","swerve","controlledSkid","controlledSwerve"].includes(kind))value+=Math.sign(angle)===inside?-strength:strength;
    if(kind==="drift")value+=Math.sign(drift)===inside?strength:-strength;
  }
  return value;
}

export function terrainHandling(design,data) {
  if(roadConditions(data).surface!=="offroad")return 0;
  const family=vehicleFamily(design.body);
  const cappedRadial=family==="trike"&&design.reversed&&["heavy","offroad"].includes(design.suspension);
  return (design.suspension==="offroad"?0:{car:-3,cycle:-2,trike:-1}[family])-(design.radial&&!cappedRadial?1:0)+(design.offroad?1:0);
}

// The record change for new road conditions. The off-road handling difference
// (p. 23) moves the handling class and the current handling status together;
// handling status keeps its -6 floor.
export function conditionsChange(design,{conditions,handlingClass,handling},next) {
  finite(handlingClass,"Handling class");finite(handling,"Handling status");
  const current=roadConditions(conditions),target=roadConditions({...current,...next});
  const difference=terrainHandling(design,target)-terrainHandling(design,current);
  return {conditions:target,handlingClass:handlingClass+difference,handling:Math.max(-6,handling+difference)};
}

export function terrainCrashModifier(data) {return roadConditions(data).surface==="offroad"?-3:0;}

export function offroadWearChecks(design,data,speed) {
  finite(speed,"Speed",{min:-300,max:300});
  if(roadConditions(data).surface!=="offroad"||vehicleFamily(design.body)!=="car"||design.offroad)return 0;
  return Math.max(0,Math.ceil((Math.abs(speed)-10)/20));
}

export function offroadWearEffect(design,dice) {
  finite(dice,"Off-road wear roll",{min:2,max:12,integer:true});
  if(design.offroad)return null;
  if(dice<=3&&design.suspension!=="offroad")return "underbody";
  if(dice>=4&&dice<=5&&design.tire!=="solid")return "tire";
  return null;
}
