// SPDX-License-Identifier: GPL-3.0-only
// The vehicle sheet's telemetry view-model (issue #820; docs/planning/ui-ux-plan.md sections 4.2 and 4.6): the
// gauges, the five-phase movement stepper, the alert chips, which aiming fields are shown, and the list of places
// the GM's direct-damage selector offers. Pure functions over saved data; no Foundry global.
import {MAX_CLASSIC_CONTROL_HANDLING,MAX_CONTROL_HANDLING,controlTarget} from "../../rules/handling.mjs";
import {PHASES,movementSchedule} from "../../rules/movement.mjs";
import {DROPPED_KINDS,LINK_KINDS} from "../../rules/equipment.mjs";
import {isTurretMount} from "../../rules/turrets.mjs";
import {placeLabel} from "../../rules/armor-locations.mjs";
import {CARRIER_FACES,fittedCarrier} from "../../rules/car-top-carrier.mjs";
import {legalArmorPlaces} from "./vehicle-schematic-vm.mjs";
import {fallbackText,sentenceCase} from "./i18n.mjs";

const record=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const listOf=items=>(Array.isArray(items)?items:Array.isArray(items?.contents)?items.contents:[]).filter(item=>record(item)&&record(item.system));
const signed=value=>value>0?`+${value}`:value<0?`−${-value}`:"0";
export const MIN_HANDLING=-6;
const usableSpeed=speed=>Number.isFinite(speed)&&Math.abs(speed)<=300;

// The lowest handling status at which this speed needs no control roll, read from the control table itself:
// `controlTarget(speed, h) === 0`. Null when no column of the gauge is safe, or the speed is not one the table has.
export function zeroRiskHandling(speed,{dueltrack=false}={}) {
  if(!usableSpeed(speed))return null;
  const top=dueltrack?MAX_CONTROL_HANDLING:MAX_CLASSIC_CONTROL_HANDLING;
  for(let handling=MIN_HANDLING;handling<=top;handling++)if(controlTarget(speed,handling)===0)return handling;
  return null;
}

// The handling gauge: one pip for each column of the control table, from -6 up to +7 (or +9 with the Dueltrack
// columns), the vehicle's handling status filled in, a marker at the lowest status that is safe at this speed, and
// a diamond at the handling class, which is as high as the status recovers.
export function handlingGauge({speed=0,handling=0,handlingClass=0,dueltrack=false,i18n}={}) {
  const t=fallbackText(i18n),top=dueltrack?MAX_CONTROL_HANDLING:MAX_CLASSIC_CONTROL_HANDLING;
  const clamp=value=>Math.max(MIN_HANDLING,Math.min(top,Number.isFinite(value)?Math.trunc(value):0));
  const status=clamp(handling),cap=clamp(handlingClass),known=usableSpeed(speed),zeroRisk=zeroRiskHandling(speed,{dueltrack});
  const pips=[];
  for(let value=MIN_HANDLING;value<=top;value++) {
    const target=known?controlTarget(speed,value):null;
    pips.push({value,label:signed(value),current:value===status,recoveryCap:value===cap,zeroRisk:value===zeroRisk,safe:target===0,
      // 2 to 6 is the roll needed on one die; 7 cannot be rolled.
      target,impossible:target!==null&&target>6});
  }
  const label=t("BA.Telemetry.Handling","HS {status} / HC {class}",{status:signed(status),class:cap});
  const note=!known?t("BA.Telemetry.HandlingUnknown","No control table row for this speed.")
    :zeroRisk===null?t("BA.Telemetry.HandlingNoSafe","No handling status is safe at this speed.")
    :t("BA.Telemetry.HandlingSafeFrom","No control roll at {speed} mph from handling status {status} up.",{speed:Math.abs(speed),status:signed(zeroRisk)});
  return {min:MIN_HANDLING,max:top,status,handlingClass:cap,zeroRisk,atRisk:known&&(zeroRisk===null||status<zeroRisk),pips,label,note,text:`${label}. ${note}`};
}

// The speedometer's text: "60 mph", or "REV 10 mph" in reverse, with the tags beside it.
export function speedometer({speed=0,acceleration=0,topSpeed=0,cap=null,i18n}={}) {
  const t=fallbackText(i18n),value=Number.isFinite(speed)?speed:0;
  const label=value<0?t("BA.Telemetry.Reverse","REV {speed} mph",{speed:-value}):t("BA.Telemetry.Speed","{speed} mph",{speed:value});
  const tags=[{key:"acceleration",label:t("BA.Telemetry.Acceleration","Accel {value}",{value:acceleration})},{key:"topSpeed",label:t("BA.Telemetry.TopSpeed","Max {value}",{value:topSpeed})}];
  if(Number.isFinite(cap)&&cap<topSpeed)tags.push({key:"cap",label:t("BA.Telemetry.SpeedCap","Cap {value}",{value:cap})});
  return {speed:value,reverse:value<0,stopped:value===0,label,tags};
}

const inches=value=>`${value}″`;
// The five-phase stepper: the inches `movementSchedule` gives this speed in each phase. Each step's label is its
// visible text and the start of its accessible name ("1 — Phase 1").
export function phaseStepper({speed=0,phase=null,active=false,i18n}={}) {
  const t=fallbackText(i18n);
  let schedule=null;
  try{schedule=movementSchedule(speed);}catch{schedule=null;}
  const current=active&&Number.isInteger(phase)&&phase>=1&&phase<=PHASES?phase:null;
  const steps=Array.from({length:PHASES},(_,index)=>{
    const number=index+1,distance=schedule?schedule[index]:null,label=t("BA.Telemetry.Phase","{number} — Phase {number}",{number});
    return {phase:number,label,inches:distance,moves:distance!==null&&distance>0,current:number===current,past:current!==null&&number<current,
      text:distance===null?label:`${label}: ${inches(distance)}`};
  });
  return {valid:schedule!==null,current,steps,total:schedule?schedule.reduce((sum,value)=>sum+value,0):null};
}

// This phase's move: how much of it is spent, in quarter-inch ticks, and whether the one maneuver is still open.
export function moveAllowance({allowed=0,spent=0,maneuverUsed=false,i18n}={}) {
  const t=fallbackText(i18n),quarter=value=>Math.max(0,Math.round((Number.isFinite(value)?value:0)*4)/4);
  const total=quarter(allowed),used=Math.min(total,quarter(spent));
  return {allowed:total,spent:used,left:total-used,ticks:Array.from({length:Math.round(total*4)},(_,index)=>({at:(index+1)/4,spent:(index+1)/4<=used})),
    maneuver:maneuverUsed?"used":"open",label:`${inches(used)} / ${inches(total)}`,
    maneuverLabel:maneuverUsed?t("BA.Telemetry.ManeuverUsed","Maneuver USED"):t("BA.Telemetry.ManeuverOpen","Maneuver OPEN")};
}

export function powerGauge({value=0,max=0,running=true,label="Power",i18n}={}) {
  const t=fallbackText(i18n),left=Math.max(0,Number.isFinite(value)?value:0),full=Math.max(0,Number.isFinite(max)?max:0);
  return {value:left,max:full,ratio:full>0?Math.min(1,left/full):0,empty:full>0&&left===0,running:running!==false,
    label:`${label} ${left}/${full}`,ignition:running!==false?t("BA.Telemetry.IgnitionOn","Ignition on"):t("BA.Telemetry.IgnitionOff","Ignition off")};
}

// The alert chips in the header. Each has text of its own, so none depends on color. `plantDrowned` and
// `pendingCrash` may be given by the sheet; otherwise the saved turn state is read. `reconcile` is the number of
// reconciliation notes waiting (GM only), which makes the one chip that is also a jump link.
export function vehicleAlertChips({system,encounter=null,plantDrowned=false,pendingCrash,reconcile=0,i18n}={}) {
  const t=fallbackText(i18n),turn=record(system?.turnState)?system.turnState:{},chips=[];
  const add=(key,fallback,extra={})=>chips.push({key,label:t(`BA.Alert.${key}`,fallback),...extra});
  if(system?.destroyed===true)add("destroyed","DESTROYED");
  if(system?.burning===true)add("onFire","ON FIRE");
  if(Array.isArray(system?.tires)&&system.tires.some(tire=>tire?.burning===true))add("tiresBurning","TIRES BURNING");
  if(pendingCrash===undefined?Boolean(turn.crash):pendingCrash===true)add("pendingCrash","PENDING CRASH");
  if(Boolean(turn.airborne)||Boolean(turn.falling)||turn.heli?.airborne===true)add("airborne","AIRBORNE");
  // Paint lasts to the end of a named turn of the encounter it was laid in.
  if(encounter?.active===true&&Number.isFinite(turn.paintedUntil)&&Number.isFinite(encounter.turn)&&turn.paintedUntil>=encounter.turn)add("painted","PAINTED");
  if(plantDrowned===true)add("drowned","DROWNED");
  if(Number.isInteger(reconcile)&&reconcile>0)add("reconcile","RECONCILE",{jump:"gm",count:reconcile});
  return chips;
}

// Whether a dropped weapon sits in a turret, alone or as a member of a link: its drop direction has to be chosen.
export function turretDropInstalled(items) {
  const parts=listOf(items).filter(item=>item.system.location!=="cargo");
  const inTurret=new Set(parts.filter(item=>item.type==="weapon"&&DROPPED_KINDS.includes(item.system.kind)&&isTurretMount(item.system.mount)).map(item=>item.id??item._id));
  if(inTurret.size)return true;
  return parts.some(item=>LINK_KINDS.includes(item.system.kind)&&Array.isArray(item.system.linkMembers)&&item.system.linkMembers.some(id=>inTurret.has(id)));
}

export const VEHICLE_AIM_ALWAYS=Object.freeze(["firer","facing","targetType","modifier"]);
export const VEHICLE_AIM_CONDITIONAL=Object.freeze(["groundX","groundY","burstReference","tire","searchlightNumber","targetCrewPosition","dropMount","grenadeDelay","carryMiss"]);
const GROUND_POINT_TARGETS=Object.freeze(["ground","building","lamppost"]);
// Which fields of the vehicle's aiming bar are shown (section 4.6). Keys are the fields' `data-input` names.
// `reveal` lists fields to show whatever the predicates say: the sheet passes the field a validation error names.
export function vehicleAimingFields({targetType="body",vehicleLaunchers=false,turretDrop=false,buildingScenario=false,reveal=[]}={}) {
  const point=GROUND_POINT_TARGETS.includes(targetType)||vehicleLaunchers===true;
  const shown={groundX:point,groundY:point,burstReference:targetType==="ground",tire:targetType==="tire",searchlightNumber:targetType==="searchlight",
    targetCrewPosition:targetType==="convertible",dropMount:turretDrop===true,grenadeDelay:vehicleLaunchers===true,carryMiss:buildingScenario===true};
  for(const name of VEHICLE_AIM_ALWAYS)shown[name]=true;
  for(const name of Array.isArray(reveal)?reveal:[])if(Object.hasOwn(shown,name))shown[name]=true;
  return shown;
}

// The places the GM's direct-damage selector offers: the body's legal armor places, and each side of a fitted
// car-top carrier. A carrier side is given with the carrier's id, as the damage command takes it.
export function damageFacingPlaces({system,items,i18n}={}) {
  const t=fallbackText(i18n),design=record(system?.design)?system.design:{},body=typeof design.body==="string"?design.body:"";
  let places=[];
  try{places=legalArmorPlaces(design);}catch{places=[];}
  const carrier=fittedCarrier(listOf(items));
  return {places:places.map(value=>({value,label:sentenceCase(placeLabel(value,body))})),
    carrierId:carrier?carrier.id??carrier._id??"":"",
    carrierSides:carrier?CARRIER_FACES.map(value=>({value,label:t("BA.Telemetry.CarrierSide","Car-top carrier: {side}",{side:value})})):[]};
}
