// SPDX-License-Identifier: GPL-3.0-only
// Linked two-counter trailer movement, jackknifing, braking, towing performance,
// and loose car trailer rules (issue #28, Track B slice 2; Compendium 1990 pp. 16-18, 58-59).
// Pure deterministic rules; shared foundation for car trailers (slice 2) and tractors/semitrailers (slice 3).
import {choice,die,finite,nonnegative} from "./validation.mjs";
import {counterPoint,normalizeAngle} from "./geometry.mjs";
import {performance} from "./construction.mjs";
import {gasPerformance} from "./gasoline.mjs";
import {controlTarget} from "./handling.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_JACKKNIFE_ANGLE,deluxeJackknifeCheck,deluxeTrailerTireLoss} from "./deluxe/handling.mjs";

// Car trailer tongue triangle: 1/2" base and 1/2" height (Compendium 1990 p. 16).
export const CAR_TRAILER_TONGUE_LENGTH=0.5;
// Angle at which a 1/2" base x 1/2" height tongue triangle's side makes parallel contact with the towing vehicle's rear edge (Figure 13, p. 17).
export const CAR_TRAILER_JACKKNIFE_ANGLE=90-Math.atan(0.5)*180/Math.PI;
// Tractor-semitrailer jackknife threshold: 90 degrees (Compendium 1990 p. 18).
export const SEMI_JACKKNIFE_ANGLE=90;
// Decelerating more than 30 mph in one turn while towing triggers Crash Table 3 and 2d6 tire damage to all tires (p. 16).
export const TOWING_BRAKE_LIMIT=30;
export const TOWING_OVERBRAKE_TIRE_DAMAGE="2d6";
// Maximum reverse speed while towing a trailer (p. 17).
export const TOWING_REVERSE_LIMIT=20;
// Loose car trailer deceleration and handling class (p. 17).
export const LOOSE_TRAILER_DECEL=15;
export const LOOSE_TRAILER_HC=-1;
// Maximum maneuver difficulty allowed while hitch armor is fitted (p. 59).
export const HITCH_ARMOR_MANEUVER_CAP=3;

const radians=deg=>deg*Math.PI/180;
const headingOf=(dx,dy)=>normalizeAngle(Math.atan2(dx,-dy)*180/Math.PI);

// The hitch point on a towing vehicle (center of back edge for car trailers; custom forward offset for fifth wheels).
export function hitchPoint(towPose,towLength=1,{offset=null}={}) {
  finite(towLength,"Towing counter length",{min:Number.EPSILON});
  const forward=offset===null?-towLength/2:finite(offset,"Hitch offset");
  return counterPoint(towPose,forward,0);
}

// The tip of a trailer's tongue (or kingpin point, when tongueLength is negative/inside the front).
export function tongueTip(trailerPose,trailerLength=1,{tongueLength=CAR_TRAILER_TONGUE_LENGTH}={}) {
  finite(trailerLength,"Trailer counter length",{min:Number.EPSILON});
  finite(tongueLength,"Tongue length");
  return counterPoint(trailerPose,trailerLength/2+tongueLength,0);
}

// Places a trailer directly behind a towing vehicle at the given heading (defaults to towing heading),
// with its tongue tip (or kingpin) sitting directly on the towing vehicle's hitch point.
export function coupledTrailerPose(towPose,towLength,trailerLength,{rotation=towPose.rotation,tongueLength=CAR_TRAILER_TONGUE_LENGTH,hitchOffset=null}={}) {
  const hitch=hitchPoint(towPose,towLength,{offset:hitchOffset});
  const reach=trailerLength/2+tongueLength;
  const rad=radians(rotation);
  return {x:hitch.x-Math.sin(rad)*reach,y:hitch.y+Math.cos(rad)*reach,rotation:normalizeAngle(rotation)};
}

// Smallest unsigned angle in [0, 180] degrees between towing heading and trailer heading.
export function articulationAngle(towRotation,trailerRotation) {
  finite(towRotation,"Towing rotation");finite(trailerRotation,"Trailer rotation");
  const diff=Math.abs(((normalizeAngle(towRotation-trailerRotation)+180)%360)-180);
  return Math.round(diff*1e6)/1e6;
}

// Whether the rig is in a jackknife position (Compendium 1990 pp. 17-18; Deluxe 1985 strictly > 90 deg).
export function isJackknifed(towRotation,trailerRotation,{semi=false,ruleset=CLASSIC_RULESET}={}) {
  const angle=articulationAngle(towRotation,trailerRotation);
  if(isDeluxeRuleset(ruleset))return angle>DELUXE_JACKKNIFE_ANGLE;
  const limit=semi?SEMI_JACKKNIFE_ANGLE:CAR_TRAILER_JACKKNIFE_ANGLE;
  return angle>=limit-1e-6;
}

// Compendium 1990 p. 17 (Figure 12): forward trailer following.
// 1. Advance trailer straight along its long axis by `distance`.
// 2. Pivot about its rear edge toward the towing vehicle's new hitch point.
// 3. Slide along its new long axis so the tongue tip sits directly on the hitch point.
export function followTrailerPose({trailerPose,towEndPose,towLength=1,trailerLength=1,distance=1,tongueLength=CAR_TRAILER_TONGUE_LENGTH,hitchOffset=null}) {
  nonnegative(distance,"Move distance");
  const advanced=counterPoint(trailerPose,distance,0);
  const rearPivot=counterPoint({...advanced,rotation:trailerPose.rotation},-trailerLength/2,0);
  const hitch=hitchPoint(towEndPose,towLength,{offset:hitchOffset});
  const dx=hitch.x-rearPivot.x,dy=hitch.y-rearPivot.y;
  const newRotation=Math.hypot(dx,dy)<1e-9?normalizeAngle(trailerPose.rotation):headingOf(dx,dy);
  return coupledTrailerPose(towEndPose,towLength,trailerLength,{rotation:newRotation,tongueLength,hitchOffset});
}

// Compendium 1990 p. 17: reverse trailer following.
// Moves trailer backward along its axis, then pivots to keep tongue tip on the hitch point.
export function followTrailerReverse({trailerPose,towEndPose,towLength=1,trailerLength=1,distance=1,tongueLength=CAR_TRAILER_TONGUE_LENGTH,hitchOffset=null}) {
  nonnegative(distance,"Reverse move distance");
  const backed=counterPoint(trailerPose,-distance,0);
  const rearPivot=counterPoint({...backed,rotation:trailerPose.rotation},-trailerLength/2,0);
  const hitch=hitchPoint(towEndPose,towLength,{offset:hitchOffset});
  const dx=hitch.x-rearPivot.x,dy=hitch.y-rearPivot.y;
  const newRotation=Math.hypot(dx,dy)<1e-9?normalizeAngle(trailerPose.rotation):headingOf(dx,dy);
  return coupledTrailerPose(towEndPose,towLength,trailerLength,{rotation:newRotation,tongueLength,hitchOffset});
}

// Compendium 1990 p. 11 (Crash Table 3): trailer fishtail swings the trailer's rear laterally by `shift` inches
// (direction -1 left / +1 right) on the hitch-centered circle so the tongue tip (or kingpin) stays anchored on the
// towing vehicle's hitch while preserving the requested lateral displacement up to the circle's geometric limit.
export function fishtailTrailerPose({trailerPose,towPose,towLength=1,trailerLength=1,shift=0.25,direction=1,tongueLength=CAR_TRAILER_TONGUE_LENGTH,hitchOffset=null}) {
  nonnegative(shift,"Fishtail shift");
  const hitch=hitchPoint(towPose,towLength,{offset:hitchOffset});
  const radius=trailerLength+tongueLength;
  if(radius<=1e-9)return coupledTrailerPose(towPose,towLength,trailerLength,{rotation:trailerPose.rotation,tongueLength,hitchOffset});
  const rear=counterPoint(trailerPose,-trailerLength/2,0);
  const rad=radians(trailerPose.rotation);
  const fwdX=Math.sin(rad),fwdY=-Math.cos(rad);
  const latX=Math.cos(rad),latY=Math.sin(rad);
  const relX=rear.x-hitch.x,relY=rear.y-hitch.y;
  const currentLat=relX*latX+relY*latY;
  const currentBack=-(relX*fwdX+relY*fwdY);
  const sign=direction<0?-1:1;
  const targetLat=currentLat+shift*sign;
  const clampedLat=Math.max(-radius,Math.min(radius,targetLat));
  const backComp=Math.sqrt(Math.max(0,radius*radius-clampedLat*clampedLat));
  const backSign=currentBack>=0?1:-1;
  const newRearX=hitch.x-backSign*backComp*fwdX+clampedLat*latX;
  const newRearY=hitch.y-backSign*backComp*fwdY+clampedLat*latY;
  const dx=hitch.x-newRearX,dy=hitch.y-newRearY;
  const newRotation=Math.hypot(dx,dy)<1e-9?normalizeAngle(trailerPose.rotation):headingOf(dx,dy);
  return coupledTrailerPose(towPose,towLength,trailerLength,{rotation:newRotation,tongueLength,hitchOffset});
}

// Compendium 1990 p. 17: jackknife consequence check.
// - Hitch armor is always destroyed immediately when jackknifed.
// - If caused by a fishtail, roll 1d6 immediately (1-3 breaks tongue or hitch, whichever has fewer DP).
// - If caused by a maneuver, roll only once jackknifed for 2 consecutive movement phases.
export function jackknifeCheck({jackknifed,angle=null,cause="maneuver",priorPhases=0,roll=null,semi=false,ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    if(angle!==null) {
      const res=deluxeJackknifeCheck({angle,roll});
      return {...res,phases:0,armorDestroyed:false};
    }
    if(!jackknifed)return {jackknifed:false,phases:0,armorDestroyed:false,rollDue:false,breaks:false};
    if(roll===null)return {jackknifed:true,phases:0,armorDestroyed:false,rollDue:true,needsRoll:true,breaks:false};
    const dieRoll=die(roll);
    return {jackknifed:true,phases:0,armorDestroyed:false,rollDue:true,roll:dieRoll,breaks:dieRoll<=3};
  }
  choice(cause,["maneuver","fishtail"],"jackknife cause");
  finite(priorPhases,"Prior jackknife phases",{min:0,integer:true});
  if(!jackknifed)return {jackknifed:false,phases:0,armorDestroyed:false,rollDue:false,breaks:false};
  const phases=cause==="fishtail"?priorPhases:priorPhases+1;
  const rollDue=semi||cause==="fishtail"||phases>=2;
  if(!rollDue)return {jackknifed:true,phases,armorDestroyed:true,rollDue:false,breaks:false};
  if(roll===null)return {jackknifed:true,phases,armorDestroyed:true,rollDue:true,needsRoll:true,breaks:false};
  return {jackknifed:true,phases,armorDestroyed:true,rollDue:true,roll:die(roll),breaks:roll<=3};
}

// Compendium 1990 p. 17: unskilled driver reversing a trailer.
// Straight reverse: swerves 1/4" on a 1. Non-straight reverse: swerves on 1-3 toward jackknife.
export function unskilledReverseSwerve({skilled=true,straight=true,roll=null}={}) {
  if(skilled)return {due:false,swerves:false,distance:0};
  const threshold=straight?1:3;
  if(roll===null)return {due:true,threshold,needsRoll:true,swerves:false,distance:0};
  const swerves=die(roll)<=threshold;
  return {due:true,threshold,roll,swerves,distance:swerves?0.25:0,towardJackknife:!straight&&swerves};
}

// Compendium 1990 p. 16: towing vehicle acceleration & top speed include trailer weight,
// while trailer weight does not count against the towing vehicle's chassis max load.
export function towedPerformance({power,towWeight,trailerWeight,gas=false}) {
  nonnegative(power,"Power factors");
  finite(towWeight,"Towing weight",{min:Number.EPSILON});
  nonnegative(trailerWeight,"Trailer weight");
  const combinedWeight=towWeight+trailerWeight;
  const stats=gas?gasPerformance(power,combinedWeight):performance(power,combinedWeight);
  return {...stats,combinedWeight};
}

// Compendium 1990 p. 16: decelerating > 30 mph while towing sends vehicle straight to Crash Table 3
// and deals 2d6 damage to every tire (towing vehicle and trailer alike).
export function towingBrakingConsequence(deceleration) {
  nonnegative(deceleration,"Deceleration");
  if(deceleration<=TOWING_BRAKE_LIMIT)return {overbraked:false,crashTable:null,tireDamage:null};
  return {overbraked:true,crashTable:3,tireDamage:TOWING_OVERBRAKE_TIRE_DAMAGE};
}

// Compendium 1990 pp. 16, 18, 59, 62: maneuvers barred while towing a trailer or tractor-trailer rig.
export function towingManeuverRefusal({towing=false,hitchArmor=0,fifthWheelGuard=0,kind="straight",baseDifficulty=0}={}) {
  if(!towing||kind==="straight")return "";
  if(kind==="bootlegger")return "A vehicle towing a trailer cannot perform a bootlegger reversal.";
  if(fifthWheelGuard>0&&baseDifficulty>HITCH_ARMOR_MANEUVER_CAP) {
    return `A fifth wheel guard prevents maneuvers with an unmodified difficulty above D${HITCH_ARMOR_MANEUVER_CAP} (this maneuver is D${baseDifficulty}).`;
  }
  if(hitchArmor>0&&baseDifficulty>HITCH_ARMOR_MANEUVER_CAP) {
    return `Hitch armor prevents maneuvers with an unmodified difficulty above D${HITCH_ARMOR_MANEUVER_CAP} (this maneuver is D${baseDifficulty}).`;
  }
  return "";
}

// Compendium 1990 p. 17: head-on and rear-end collisions use combined weight; side collisions use the struck counter's weight.
export function towingCollisionWeight({type,towWeight,trailerWeight,struck="tow"}) {
  const normalized=type==="head-on"?"headOn":type==="rear-end"?"rearEnd":type==="t-bone"?"tBone":type;
  choice(normalized,["headOn","rearEnd","tBone","sideswipe"],"collision type");
  choice(struck,["tow","trailer"],"struck counter");
  finite(towWeight,"Towing weight",{min:0});finite(trailerWeight,"Trailer weight",{min:0});
  if(normalized==="headOn"||normalized==="rearEnd")return towWeight+trailerWeight;
  return struck==="trailer"?trailerWeight:towWeight;
}

// Compendium 1990 p. 17: loose car trailer tongue-ground impact = 1d6 per 10 mph.
export function looseTrailerImpactFormula(speed) {
  const dice=Math.floor(Math.abs(finite(speed,"Trailer speed"))/10);
  return dice>0?`${dice}d6`:"0";
}

// Compendium 1990 p. 17: loose car trailer initial control check at HC -1 (failure -> Crash Table 2) and turn-end step.
export function looseTrailerControl({speed,roll=null,ruleset=CLASSIC_RULESET}) {
  const target=controlTarget(Math.abs(speed),LOOSE_TRAILER_HC,{ruleset});
  if(target===0)return {target:0,success:true,crashTable:null};
  if(target>=7)return {target,success:false,crashTable:2};
  if(roll===null)return {target,needsRoll:true,crashTable:2};
  const success=die(roll)>=target;
  return {target,success,crashTable:success?null:2};
}

export function looseTrailerStep(speed) {
  const signed=finite(speed,"Trailer speed");
  const sign=Math.sign(signed)||1;
  const nextMag=Math.max(0,Math.abs(signed)-LOOSE_TRAILER_DECEL);
  return {speed:nextMag?sign*nextMag:0,impactFormula:looseTrailerImpactFormula(nextMag),stopped:nextMag===0};
}

// Compendium 1990 p. 17: a blown tire on an intact car-trailer axle pair causes a D2 hazard;
// losing every tire along either side sends the rig to Crash Table 3 and lowers HC to -3.
// Deluxe 1985: 1st tire of pair = D1, 2nd = D2, full side = Crash Table 3 + HC -3.
export function trailerTireLoss({leftRemaining,rightRemaining,lostFirstOfPair=false,lostSecondOfPair=false,pairLostCount=null,ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset)) {
    return deluxeTrailerTireLoss({leftRemaining,rightRemaining,lostFirstOfPair,lostSecondOfPair,pairLostCount});
  }
  finite(leftRemaining,"Left tires remaining",{min:0,integer:true});
  finite(rightRemaining,"Right tires remaining",{min:0,integer:true});
  if(leftRemaining===0||rightRemaining===0)return {hazard:0,crashTable:3,handlingClass:-3};
  if(lostFirstOfPair)return {hazard:2,crashTable:null,handlingClass:null};
  return {hazard:0,crashTable:null,handlingClass:null};
}

// Damage applied to hitch or attached tongue when hitch armor is present (p. 59):
// hitch armor absorbs damage first, protecting both the hitch and the attached trailer tongue.
export function hitchDamage({amount,hitchArmor=0,targetDP=1}) {
  finite(amount,"Damage",{min:0,integer:true});
  finite(hitchArmor,"Hitch armor",{min:0,integer:true});
  finite(targetDP,"Target DP",{min:0,integer:true});
  const absorbed=Math.min(hitchArmor,amount),through=amount-absorbed;
  const dpLost=Math.min(targetDP,through),remainingDP=targetDP-dpLost;
  return {armorRemaining:hitchArmor-absorbed,absorbed,dpLost,remainingDP,broken:remainingDP===0&&targetDP>0};
}
