// SPDX-License-Identifier: GPL-3.0-only
// Consumed sheet fields for existing alpha movement, not a rules eligibility plan.
export const MOVEMENT_NUMBERS={distance:{label:"Movement distance (inches)"},angle:{label:"Turn angle or direction"},drift:{label:"Drift (inches)"},skid:{label:"Controlled skid (inches)"},road:{label:"Additional road modifier",blankZero:true}};
const SPECIAL=["bootlegger","tStop"],TURNS=["bend","swerve","pivot","controlledSkid","controlledSwerve","tightBend","hardSwerve"];
const CHOICES=[["straight","Straight"],["bend","Bend"],["drift","Drift"],["swerve","Swerve"],["pivot","Pivot"],["controlledSkid","Bend and controlled skid"],["controlledSwerve","Swerve and controlled skid"],["bootlegger","Bootlegger reversal"],["tStop","Sideways emergency stop"]];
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
export function movementInputPayload(kind,values) {
  // A drift the maneuver does not take is left out: Deluxe 1985 refuses one on a straight move.
  const used=new Set(movementNumberKeys(kind)),payload={kind,distance:values.distance,angle:0,skid:.25,road:0};
  for(const key of used)payload[key]=values[key];
  return payload;
}
export function movementInputHint(kind="straight") {
  const detail=kind==="pivot"?"Pivot uses a quarter-inch step within the complete half-move at 5 mph; zero angle keeps the facing.":SPECIAL.includes(kind)?"This maneuver uses a one-inch declaration. Enter a positive direction for right or negative for left; only the sign chooses the direction.":kind==="drift"?"Drift uses one inch of movement and a nonzero sideways distance up to half an inch in either direction.":TURNS.includes(kind)?"This maneuver uses one inch and a nonzero turn up to 90 degrees either way. Controlled skids also use quarter-inch skid steps from 0.25 through 1 inch.":"Straight movement uses distance, including fractions of an inch.";
  return `${detail} Only enabled fields apply; your other entries remain available for another maneuver. The command checks remaining movement and other restrictions.`;
}
export function movementInputView(kind,{writable=true}={}) {
  if(!writable||!CHOICES.some(([value])=>value===kind))kind="straight";
  const used=new Set(movementNumberKeys(kind)),limits=movementInputLimits(kind);
  return {kind,hint:writable?movementInputHint(kind):"Movement controls are read-only or unsupported here.",angleLabel:SPECIAL.includes(kind)?"Turn direction (+right / -left)":"Turn angle (+right / -left)",fields:Object.fromEntries(Object.keys(MOVEMENT_NUMBERS).map(key=>[key,{...limits[key],disabled:!writable||!used.has(key)}])),options:CHOICES.map(([value,label])=>({value,label,selected:value===kind}))};
}
