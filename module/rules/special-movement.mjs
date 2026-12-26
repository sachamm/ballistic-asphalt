// SPDX-License-Identifier: GPL-3.0-only
import {finite,choice} from "./validation.mjs";
import {movementPreview,normalizeAngle,byFrontInch,isLongCounter} from "./geometry.mjs";
import {isOversizedBody} from "./oversized.mjs";

export const SPECIAL_MANEUVERS=["bootlegger","tStop"];
export function specialManeuver({kind,speed,turnStartSpeed,body,angle}) {
  choice(kind,SPECIAL_MANEUVERS,"special maneuver");
  finite(speed,"Speed");finite(turnStartSpeed,"Turn-start speed");finite(angle,"Turn direction");
  if(speed<20||speed>35||turnStartSpeed<20||turnStartSpeed>35)throw new Error("Begin this maneuver at 20–35 mph after starting the turn at 20–35 mph.");
  if(kind==="bootlegger"&&body.startsWith("cycle"))throw new Error("Cycles cannot use a bootlegger reversal.");
  // Compendium 1990 p. 8: nor can an oversized vehicle.
  if(kind==="bootlegger"&&isOversizedBody(body))throw new Error("A bus or a truck cannot use a bootlegger reversal.");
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

export function specialStep(operation,speed,distance=1) {
  finite(speed,"Speed",{min:0});finite(distance,"Slide distance",{min:Number.EPSILON,max:1});
  if(operation.kind==="bootlegger")return {speed:0,wear:0,lost:operation.initialSpeed,complete:true};
  choice(operation.kind,["tStop"],"special maneuver");
  const nextSpeed=Math.max(0,speed-20*distance),lost=operation.initialSpeed-nextSpeed;
  return {speed:nextSpeed,wear:Math.floor((lost+1e-8)/20)-Math.floor((operation.lost+1e-8)/20),lost,complete:nextSpeed===0};
}
