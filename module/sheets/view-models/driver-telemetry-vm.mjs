// SPDX-License-Identifier: GPL-3.0-only
// The driver and pedestrian sheet's telemetry view-model (issue #820; docs/planning/ui-ux-plan.md sections 4.3 and
// 4.6): whether the person is on foot or aboard, the telemetry strip, the impairment chips, the three-by-three step
// compass and which aiming fields are shown. Pure functions over saved data; no Foundry global.
import {personalImpairment} from "../../rules/personal-effects.mjs";
import {fallbackText} from "./i18n.mjs";

const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const whole=value=>{const number=Number(value);return Number.isFinite(number)?Math.trunc(number):0;};

// On foot or aboard. `vehicle` is the vehicle the sheet resolved for the person's seat ({name, uuid}), or nothing.
// A person whose record says "not on foot" with no vehicle found is shown aboard an unnamed vehicle, not on foot:
// the compass is for a token that is a pedestrian.
export function driverState({system,vehicle=null,i18n}={}) {
  const t=fallbackText(i18n),onFoot=system?.onFoot!==false;
  if(onFoot)return {onFoot:true,mode:"onFoot",label:t("BA.Driver.OnFoot","ON FOOT"),vehicle:null,openVehicle:null,showCompass:true};
  const name=typeof vehicle?.name==="string"&&vehicle.name.trim()?vehicle.name.trim():t("BA.Driver.UnknownVehicle","a vehicle");
  const uuid=typeof vehicle?.uuid==="string"?vehicle.uuid:"";
  return {onFoot:false,mode:"aboard",label:t("BA.Driver.Aboard","ABOARD: {vehicle}",{vehicle:name}),vehicle:{name,uuid},
    openVehicle:uuid?{uuid,label:t("BA.Driver.OpenVehicle","Open {vehicle} sheet",{vehicle:name})}:null,showCompass:false};
}

// The telemetry strip: health, body armor, speed and this phase's allowance, load, and vision. The sheet passes
// the figures the rules already worked out for movement, load and vision; a figure it leaves out shows a dash.
export function driverTelemetry({system,movement=null,load=null,vision="",i18n}={}) {
  const t=fallbackText(i18n),dash="—";
  const health={value:whole(system?.health?.value),max:whole(system?.health?.max)},armor={value:whole(system?.bodyArmor?.value),max:whole(system?.bodyArmor?.max)};
  const cell=(key,label,value)=>({key,label,value,text:`${label} ${value}`});
  return [cell("health",t("BA.Driver.Health","Health"),`${health.value}/${health.max}`),
    cell("bodyArmor",t("BA.Driver.BodyArmor","Body armor"),armor.max>0||armor.value>0?`${armor.value}/${armor.max}`:t("BA.Driver.NoArmor","none")),
    cell("speed",t("BA.Driver.Speed","Speed / allowance"),record(movement)?`${movement.speed??0} mph · ${movement.spent??0}/${movement.allowance??0}`:dash),
    cell("load",system?.encumbranceMode==="weight"?t("BA.Driver.Weight","Weight"):t("BA.Driver.Load","Load (GE)"),record(load)?`${load.value??0}/${load.max??0}`:dash),
    cell("vision",t("BA.Driver.Vision","Vision"),typeof vision==="string"&&vision?vision:dash)];
}

// The critical impairment chips. A person at one health point or less is out, whatever the timed effects say; a
// record with no health saved says nothing either way.
export function impairmentChips({system,encounter=null,i18n}={}) {
  const t=fallbackText(i18n),chips=[],add=(key,fallback)=>chips.push({key,label:t(`BA.Impairment.${key}`,fallback)});
  let impaired={unconscious:false,stunned:false,blind:false},gas=false;
  try {
    impaired=personalImpairment({personalEffects:system?.personalEffects??{}});
    gas=whole(system?.personalEffects?.gasSevere)>0||whole(system?.personalEffects?.gasMild)>0;
  } catch { /* A malformed effects record shows no timed chip; the rules refuse it where it matters. */ }
  if(impaired.unconscious||Number.isFinite(system?.health?.value)&&system.health.value<2)add("unconscious","UNCONSCIOUS");
  if(impaired.stunned)add("stunned","STUNNED");
  if(impaired.blind)add("blind","BLIND");
  if(gas)add("gas","GAS");
  if(system?.needleDrug?.active&&(!encounter||system.needleDrug.encounter===encounter.id))add("needleDrug","NEEDLE DRUG");
  if(system?.carriedObstacle?.id)add("carryingObstacle","CARRYING OBSTACLE");
  return chips;
}

const COMPASS=Object.freeze([
  ["NW",-1,-1,"northwest"],["N",0,-1,"north"],["NE",1,-1,"northeast"],
  ["W",-1,0,"west"],null,["E",1,0,"east"],
  ["SW",-1,1,"southwest"],["S",0,1,"south"],["SE",1,1,"southeast"]]);
// The step compass: nine cells in reading order, eight steps round a middle "Done". Every cell's accessible name
// starts with its visible label (WCAG 2.5.3): "NW — Step northwest". `dx` and `dy` are the step the existing
// `movePedestrian` action takes; the middle cell ends the move.
export function stepCompass({disabled=false,i18n}={}) {
  const t=fallbackText(i18n);
  return COMPASS.map((cell,index)=>{
    const row=Math.floor(index/3),column=index%3;
    if(!cell) {
      const label=t("BA.Compass.Done","Done");
      return {key:"done",row,column,label,ariaLabel:`${label} — ${t("BA.Compass.DoneName","Finish moving")}`,action:"finishPedestrianMove",disabled:disabled===true};
    }
    const [key,dx,dy,name]=cell,label=t(`BA.Compass.${key}`,key);
    return {key:key.toLowerCase(),row,column,label,ariaLabel:`${label} — ${t(`BA.Compass.Step.${name}`,`Step ${name}`)}`,action:"movePedestrian",dx,dy,disabled:disabled===true};
  });
}
// The short legend shown beside the compass.
export const compassLegend=i18n=>fallbackText(i18n)("BA.Compass.Legend","N is the top of the map. Each step is one quarter-inch square.");

export const DRIVER_AIM_ALWAYS=Object.freeze(["personalTarget","personalFacing","personalModifier"]);
export const GRENADE_FIELDS=Object.freeze(["windowThrow","throwOffset","grenadeModifier","grenadeDelay","grenadeFiringSide"]);
export const EXPLOSIVE_FIELDS=Object.freeze(["explosiveDelay","explosiveWireLength","explosiveFacing","explosiveX","explosiveY","explosiveTargetItemId","explosivesSkillCheck"]);
const GRENADE_POINT_TARGETS=Object.freeze(["building","lamppost"]);
// Which fields of the person's aiming bar are shown (section 4.6). Keys are the fields' `data-input` names.
// `hasGrenades` is true for a person who carries a grenade or a launcher; a live grenade in reach or one inside
// the vehicle counts too, so the X and Y of where to throw it stay in view for someone carrying none.
// `reveal` lists fields to show whatever the predicates say: the sheet passes the field a validation error names.
export function driverAimingFields({personalTarget="body",onFoot=true,hasGrenades=false,liveGrenades=0,insideGrenades=0,doubleBarrel=false,buildingScenario=false,
  hasExplosives=false,powerPacks=0,reloadHelper=false,portableExtinguisher=false,reveal=[]}={}) {
  const grenades=hasGrenades===true||Number(liveGrenades)>0||Number(insideGrenades)>0;
  const point=grenades||GRENADE_POINT_TARGETS.includes(personalTarget);
  const shown={personalFiringSide:onFoot===false,grenadeX:point,grenadeY:point,personalTire:personalTarget==="tire",personalSearchlight:personalTarget==="searchlight",
    targetCrewPosition:personalTarget==="convertible",personalBarrels:doubleBarrel===true,personalCarryMiss:buildingScenario===true,
    personalPowerPack:Number(powerPacks)>0,personalReloadHelper:reloadHelper===true,portableFireType:portableExtinguisher===true};
  for(const name of GRENADE_FIELDS)shown[name]=grenades;
  for(const name of EXPLOSIVE_FIELDS)shown[name]=hasExplosives===true;
  for(const name of DRIVER_AIM_ALWAYS)shown[name]=true;
  for(const name of Array.isArray(reveal)?reveal:[])if(Object.hasOwn(shown,name))shown[name]=true;
  return shown;
}
