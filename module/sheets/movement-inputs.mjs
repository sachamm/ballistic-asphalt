// SPDX-License-Identifier: GPL-3.0-only
// Consumed sheet fields for existing alpha movement, not a rules eligibility plan.
import {CLASSIC_RULESET,isDeluxeRuleset} from "../rules/ruleset.mjs";
import {phaseAllowancePlan} from "../rules/movement.mjs";
export const MOVEMENT_NUMBERS={distance:{label:"Movement distance (inches)"},angle:{label:"Turn angle or direction"},drift:{label:"Drift (inches)"},skid:{label:"Controlled skid (inches)"},road:{label:"Additional road modifier",blankZero:true}};
const SPECIAL=["bootlegger","tStop"],TURNS=["bend","swerve","pivot","controlledSkid","controlledSwerve","tightBend","hardSwerve"];
const CHOICES=[["straight","Straight"],["bend","Bend"],["drift","Drift"],["swerve","Swerve"],["pivot","Pivot"],["controlledSkid","Bend and controlled skid"],["controlledSwerve","Swerve and controlled skid"],["bootlegger","Bootlegger reversal"],["tStop","Sideways emergency stop"]];
// Deluxe 1985 has set maneuvers rather than free angles: each entry is the amount and the maneuver it is.
export const DELUXE_STEPS=Object.freeze({bend:["angle",[[45,"bend"],[90,"tightBend"]]],swerve:["angle",[[15,"swerve"],[30,"hardSwerve"]]],drift:["drift",[[.25,"drift"],[.5,"steepDrift"]]]});
// Classic only: a skid attached to a turn, and the sideways stop.
const CLASSIC_ONLY=["controlledSkid","controlledSwerve","tStop"];
/** The nearest maneuver the edition has, in the direction drafted. Free amounts are kept elsewhere. */
export function deluxeStep(kind,values={}) {
  const [key,steps]=Object.hasOwn(DELUXE_STEPS,kind)?DELUXE_STEPS[kind]:[];
  if(!key)return null;
  const value=Number(values[key]),size=Math.abs(value),[amount,name]=steps.find(([step])=>step===size)??steps[0];
  return {key,kind:name,value:value<0?-amount:amount};
}
/**
 * The odd-speed half move of Deluxe 1985: once a turn a vehicle at an odd speed has a short phase, and the driver may
 * take it before the phase it falls due. Null where there is none to speak of. `elected` is the drafted choice.
 */
export function halfMoveChoice({speed=0,state,turnState={},climbDeduct=0,ruleset=state?.rules?.ruleset||CLASSIC_RULESET,elected=false}={}) {
  if(!isDeluxeRuleset(ruleset)||!state?.active)return null;
  let full,half;
  try {
    full=phaseAllowancePlan(speed,state,turnState??{},{ruleset,climbDeduct});
    if(full.canElectHalfMove)half=phaseAllowancePlan(speed,state,turnState??{},{ruleset,climbDeduct,halfMove:true});
  }catch{return null;}
  const inches=value=>`${Math.round(value*100)/100}"`;
  if(half)return {offered:true,elected:elected===true,allowance:elected===true?half.allowance:full.allowance,
    label:`Take this turn's odd-speed short move now: ${inches(half.allowance)} instead of ${inches(full.allowance)}`,note:""};
  if(full.halfMoveThisPhase)return {offered:false,elected:false,allowance:full.allowance,label:"",note:`This phase has the turn's odd-speed short move: ${inches(full.allowance)} in all.`};
  return null;
}
export function movementNumberKeys(kind="straight") {
  // Turning into the skid takes nothing from the form: the angle is the one to correct.
  if(kind==="turnIntoSkid")return [];
  if(SPECIAL.includes(kind))return ["distance","angle"];
  if(["drift","steepDrift"].includes(kind))return ["distance","drift","road"];
  if(TURNS.includes(kind))return ["distance","angle",...(["controlledSkid","controlledSwerve"].includes(kind)?["skid"]:[]),"road"];
  return ["distance"];
}
export function movementInputLimits(kind="straight") {
  const fixed=kind==="pivot"?.25:kind!=="straight"?1:undefined;
  return {distance:{min:fixed??.25,max:fixed,step:"any"},angle:{min:SPECIAL.includes(kind)?undefined:kind==="pivot"?-360:-90,max:SPECIAL.includes(kind)?undefined:kind==="pivot"?360:90,step:"any"},drift:{min:-.5,max:.5,step:"any"},skid:{min:.25,max:1,step:.25},road:{step:1}};
}
export function movementValueError(kind,key,value) {
  if(key==="angle"&&kind!=="pivot"&&value===0)return "Turn angle or direction: enter a nonzero value to choose left or right.";
  if(key==="drift"&&Math.abs(value)<Number.EPSILON)return "Drift (inches): this value is too close to zero. Enter a nonzero drift.";
  return null;
}
export function movementInputPayload(kind,values,{ruleset=CLASSIC_RULESET,halfMove=false}={}) {
  // A drift the maneuver does not take is left out: Deluxe 1985 refuses one on a straight move.
  const used=new Set(movementNumberKeys(kind)),payload={kind,distance:values.distance,angle:0,skid:.25,road:0};
  for(const key of used)payload[key]=values[key];
  if(!isDeluxeRuleset(ruleset))return payload;
  // Deluxe names the maneuver by its amount, and has no attached skid.
  const step=deluxeStep(kind,payload);
  if(step)Object.assign(payload,{kind:step.kind,[step.key]:step.value});
  delete payload.skid;
  return halfMove?{...payload,halfMove:true}:payload;
}
export function movementInputHint(kind="straight",{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)&&Object.hasOwn(DELUXE_STEPS,kind))return "This maneuver uses one inch of movement.";
  const detail=kind==="pivot"?"Pivot uses a quarter-inch step within the complete half-move at 5 mph; zero angle keeps the facing.":SPECIAL.includes(kind)?"This maneuver uses a one-inch declaration. Enter a positive direction for right or negative for left; only the sign chooses the direction.":kind==="drift"?"Drift uses one inch of movement and a nonzero sideways distance up to half an inch in either direction.":TURNS.includes(kind)?"This maneuver uses one inch and a nonzero turn up to 90 degrees either way. Controlled skids also use quarter-inch skid steps from 0.25 through 1 inch.":"Straight movement uses distance, including fractions of an inch.";
  return `${detail} Only enabled fields apply; your other entries remain available for another maneuver. The command checks remaining movement and other restrictions.`;
}
export function movementInputView(kind,{writable=true,ruleset=CLASSIC_RULESET}={}) {
  const offered=isDeluxeRuleset(ruleset)?CHOICES.filter(([value])=>!CLASSIC_ONLY.includes(value)):CHOICES;
  if(!writable||!offered.some(([value])=>value===kind))kind="straight";
  const used=new Set(movementNumberKeys(kind)),limits=movementInputLimits(kind);
  return {kind,hint:writable?movementInputHint(kind,{ruleset}):"Movement controls are read-only or unsupported here.",angleLabel:SPECIAL.includes(kind)?"Turn direction (+right / -left)":"Turn angle (+right / -left)",fields:Object.fromEntries(Object.keys(MOVEMENT_NUMBERS).map(key=>[key,{...limits[key],disabled:!writable||!used.has(key)}])),options:offered.map(([value,label])=>({value,label,selected:value===kind}))};
}
