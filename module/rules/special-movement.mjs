// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";
import {movementPreview,normalizeAngle,byFrontInch,isLongCounter,turnAtCorner} from "./geometry.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {DRAG_BOOTLEGGER_REFUSAL,isDragRacer} from "./drag-racing.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeBootlegger} from "./deluxe/movement.mjs";

export const SPECIAL_MANEUVERS=["bootlegger","tStop"];
export function specialManeuver({kind,speed,turnStartSpeed,body,angle,ruleset=CLASSIC_RULESET}) {
  if(isDeluxeRuleset(ruleset)) {
    if(kind==="tStop")throw new RangeError('Maneuver "tStop" is not available in Deluxe 1985.');
    choice(kind,["bootlegger"],"special maneuver");
    if(isDragRacer(body))throw new Error(DRAG_BOOTLEGGER_REFUSAL);
    return {...deluxeBootlegger({speed,turnStartSpeed,body,angle}),crashModifier:0};
  }
  choice(kind,SPECIAL_MANEUVERS,"special maneuver");
  finite(speed,"Speed");finite(turnStartSpeed,"Turn-start speed");finite(angle,"Turn direction");
  if(speed<20||speed>35||turnStartSpeed<20||turnStartSpeed>35)throw new Error("Begin this maneuver at 20–35 mph after starting the turn at 20–35 mph.");
  if(kind==="bootlegger"&&body.startsWith("cycle"))throw new Error("Cycles cannot use a bootlegger reversal.");
  // Compendium 1990 p. 8: nor can an oversized vehicle; p. 75: nor can a lift-body drag racer or rail dragster.
  if(kind==="bootlegger"&&isOversizedBody(body))throw new Error("A bus or a truck cannot use a bootlegger reversal.");
  if(kind==="bootlegger"&&isDragRacer(body))throw new Error(DRAG_BOOTLEGGER_REFUSAL);
  if(angle===0)throw new Error("Choose a left or right turn direction.");
  return {kind,direction:Math.sign(angle),initialSpeed:speed,lost:0,
    difficulty:kind==="bootlegger"?7:Math.ceil(speed/10),
    crashModifier:kind==="tStop"?Math.ceil(speed/20):0};
}

// Reproduce the counter alignment in Classic figures 6–7. Heading remains
// independent from travel direction while the vehicle is sideways.
export function specialPreview(pose,{kind,direction,length=1,width=0.5,continuing=false,travelHeading=pose.rotation,distance=1}) {
  choice(kind,SPECIAL_MANEUVERS,"special maneuver");choice(direction,[-1,1],"turn direction");
  finite(length,"Length",{min:Number.EPSILON});finite(width,"Width",{min:Number.EPSILON});
  // A long counter turns sideways as its front inch does (Compendium 1990 p. 18).
  if(isLongCounter(length))return byFrontInch(pose,length,(front,inch)=>specialPreview(front,{kind,direction,length:inch,width,continuing,travelHeading,distance}));
  const travel={...pose,rotation:travelHeading};
  if(!continuing) {
    const result=movementPreview(travel,{distance:(length+width)/2+(kind==="bootlegger"?0.5:1)});
    return {...result,rotation:normalizeAngle(pose.rotation+direction*90)};
  }
  const result=movementPreview(travel,{distance:kind==="bootlegger"?(length+width)/2+0.5:distance,kind:kind==="bootlegger"?"drift":"straight",drift:-direction*width});
  return {...result,rotation:kind==="bootlegger"?normalizeAngle(travelHeading+direction*180):pose.rotation};
}

// Classic p. 18: a sideways stop forced by a recovered spinout may be broken off by turning into the skid. The page
// names no cost; Sacha ruled on 2026-12-25 that it is a bend of the angle corrected, D1 for each 15 degrees.
export const TURN_INTO_SKID="turnIntoSkid";
export function turnIntoSkid(special,rotation,stamp) {
  if(special?.kind!=="tStop"||special.fromSpin!==true)throw new Error("Only a sideways stop forced by a spinout can be broken off by turning into the skid.");
  if(special.notBefore>stamp)throw new Error("Turn into the skid in the next phase with movement.");
  // Rounded, so a saved facing a hair off a chart step is not priced as the next one.
  const angle=Math.round((normalizeAngle(special.travelHeading-rotation+180)-180)*1e4)/1e4;
  if(!angle)throw new Error("The vehicle already faces along its skid.");
  return {angle,difficulty:Math.ceil(Math.abs(angle)/15),travelHeading:special.travelHeading};
}
// The bend's inch is still along the skid; then the nose comes round about a rear corner, as in any bend.
export function turnIntoSkidPreview(pose,{angle,travelHeading,length=1,width=0.5}) {
  if(isLongCounter(length))return byFrontInch(pose,length,(front,inch)=>turnIntoSkidPreview(front,{angle,travelHeading,length:inch,width}));
  const slid=movementPreview({...pose,rotation:travelHeading},{distance:1});
  return turnAtCorner({...slid,rotation:pose.rotation},angle,length,width);
}

export function specialStep(operation,speed,distance=1) {
  finite(speed,"Speed",{min:0});finite(distance,"Slide distance",{min:Number.EPSILON,max:1});
  if(operation.kind==="bootlegger")return {speed:0,wear:0,lost:operation.initialSpeed,complete:true};
  choice(operation.kind,["tStop"],"special maneuver");
  const nextSpeed=Math.max(0,speed-20*distance),lost=operation.initialSpeed-nextSpeed;
  return {speed:nextSpeed,wear:Math.floor((lost+1e-8)/20)-Math.floor((operation.lost+1e-8)/20),lost,complete:nextSpeed===0};
}
