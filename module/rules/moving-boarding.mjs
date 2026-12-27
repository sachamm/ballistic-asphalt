// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 45-46: climbing or dropping onto a
// moving vehicle, being noticed, vehicle-to-vehicle transfers, moving about on
// top, attacking weapons from on top, swinging down, and hazard/maneuver stay-on rolls.
// Pure deterministic rules only; no Foundry globals.
import {choice,die,finite} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {DELUXE_ROOFTOP_PHASES} from "./deluxe/movement.mjs";
import {isBusBody,isTruckCab} from "./oversized.mjs";
import {isTractorBody,isSemiTrailer} from "./big-rigs.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {vehicleJumpImpact} from "./boarding.mjs";
import {acrobaticsBoardingBonus,acrobaticsJumpBonus} from "./compendium-skills.mjs";

export const MOVING_BOARDING_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:45});
export const ROOFTOP_STAND_PHASES=5; // 1 second to reach top or stand up after dropping on (p. 45)
export const rooftopStandPhases=({ruleset=CLASSIC_RULESET}={})=>phasesPerTurn(ruleset);
export const V2V_CLIMB_MAX_INCHES=0.25;
export const V2V_DROP_MAX_INCHES=0.75;

const isTrailerBody=body=>isSemiTrailer(body)||isCarTrailer(body);

// Compendium p. 45: speed table for climbing onto the outside of a moving vehicle.
export function climbMovingTarget(effectiveSpeed) {
  const mph=Math.abs(finite(effectiveSpeed,"Effective speed"));
  if(mph<=10)return {automatic:true,impossible:false,target:0,effectiveSpeed:mph};
  if(mph<=15)return {automatic:false,impossible:false,target:4,effectiveSpeed:mph};
  if(mph<=20)return {automatic:false,impossible:false,target:5,effectiveSpeed:mph};
  if(mph<=25)return {automatic:false,impossible:false,target:7,effectiveSpeed:mph};
  if(mph<=30)return {automatic:false,impossible:false,target:9,effectiveSpeed:mph};
  if(mph<=35)return {automatic:false,impossible:false,target:10,effectiveSpeed:mph};
  if(mph<=40)return {automatic:false,impossible:false,target:11,effectiveSpeed:mph};
  return {automatic:false,impossible:true,target:Infinity,effectiveSpeed:mph};
}

// Non-cumulative speed shifts: +15 mph from the side, +5 mph for a tractor (use worst applicable).
export function climbSpeedShift({body="",fromSide=false}={}) {
  if(fromSide)return 15;
  if(isTractorBody(body)||isTruckCab(body))return 5;
  return 0;
}

export function movingFallImpact(speed,{doubleDamage=false}={}) {
  const mph=Math.abs(finite(speed,"Vehicle speed"));
  if(mph===0)return {collisionSpeed:0,impactSpeed:0,dice:{count:0,modifier:0},modifier:1,formula:"",doubleDamage:false};
  const base=vehicleJumpImpact(mph);
  return {...base,impactSpeed:base.collisionSpeed,doubleDamage:Boolean(doubleDamage)};
}

export function climbMovingCheck({speed,fallSpeed=null,body="",fromSide=false,acrobaticsLevel=-1,dice=null,modifier=0,vehicleToVehicle=false}={}) {
  const mph=Math.abs(finite(speed,"Vehicle speed"));
  const impactMph=fallSpeed===null?mph:Math.abs(finite(fallSpeed,"Fall speed"));
  const shift=climbSpeedShift({body,fromSide});
  const row=climbMovingTarget(mph+shift);
  const acro=acrobaticsBoardingBonus(acrobaticsLevel);
  const v2v=vehicleToVehicle?-2:0;
  const totalMod=finite(modifier,"Boarding modifier",{integer:true})+acro+v2v;
  if(row.impossible) {
    return {
      ...row,shift,acro,v2v,modifier:totalMod,dice:null,total:null,
      success:false,failureImpact:movingFallImpact(impactMph)
    };
  }
  if(row.automatic&&!vehicleToVehicle) {
    return {
      ...row,shift,acro,v2v,modifier:totalMod,dice:null,total:null,
      success:true,failureImpact:null
    };
  }
  const rolled=finite(dice,"Two-die boarding roll",{min:2,max:12,integer:true});
  const needed=row.automatic?2:row.target;
  const total=rolled+totalMod;
  const success=rolled!==2&&total>=needed;
  return {
    ...row,target:needed,shift,acro,v2v,modifier:totalMod,dice:rolled,total,
    success,failureImpact:success?null:movingFallImpact(impactMph)
  };
}

// Compendium p. 45: dropping onto the top of a moving vehicle.
export function dropOntoMovingTarget({body="",bed=""}={}) {
  if(isBusBody(body))return {target:4,doubleFailureDamage:false};
  if(isSemiTrailer(body))return {target:body==="semiTanker"?6:4,doubleFailureDamage:false};
  if(isCarTrailer(body))return {target:4,doubleFailureDamage:false};
  if(isTruckCab(body)&&bed)return {target:bed==="tank"?6:4,doubleFailureDamage:false};
  if(isTractorBody(body)||isTruckCab(body))return {target:5,doubleFailureDamage:true};
  if(["pickup","van","camper","minibus"].includes(body))return {target:6,doubleFailureDamage:false};
  if(["compact","subcompact"].includes(body))return {target:8,doubleFailureDamage:false};
  return {target:7,doubleFailureDamage:false};
}

export function dropOntoMovingCheck({body="",bed="",speed=0,fallSpeed=null,weather="clear",acrobaticsLevel=-1,dice,modifier=0,vehicleToVehicle=false}={}) {
  const mph=Math.abs(finite(speed,"Vehicle speed"));
  const impactMph=fallSpeed===null?mph:Math.abs(finite(fallSpeed,"Fall speed"));
  const rolled=finite(dice,"Two-die drop roll",{min:2,max:12,integer:true});
  const spec=dropOntoMovingTarget({body,bed});
  const speedPenalty=mph<20?0:mph<=30?1:mph<=40?3:3+2*Math.ceil((mph-40)/10);
  const weatherPenalty=weather&&weather!=="clear"&&weather!=="dry"?1:0;
  const acro=acrobaticsBoardingBonus(acrobaticsLevel);
  const v2v=vehicleToVehicle?-2:0;
  const totalMod=finite(modifier,"Drop modifier",{integer:true})+acro+v2v-speedPenalty-weatherPenalty;
  const total=rolled+totalMod;
  const success=rolled!==2&&total>=spec.target;
  return {
    target:spec.target,
    speedPenalty,
    weatherPenalty,
    acro,
    v2v,
    modifier:totalMod,
    dice:rolled,
    total,
    success,
    doubleFailureDamage:spec.doubleFailureDamage,
    failureImpact:success?null:movingFallImpact(impactMph,{doubleDamage:spec.doubleFailureDamage})
  };
}

// Compendium p. 45: Vehicle-to-vehicle jump/climb classification.
export function vehicleToVehicleMode(gapInches,{acrobaticsLevel=-1}={}) {
  const gap=finite(gapInches,"Vehicle gap in inches",{min:0});
  const maxDrop=V2V_DROP_MAX_INCHES+acrobaticsJumpBonus(acrobaticsLevel);
  if(gap<=V2V_CLIMB_MAX_INCHES+1e-8)return {mode:"climb",maxReach:maxDrop};
  if(gap<maxDrop-1e-8)return {mode:"drop",maxReach:maxDrop};
  return {mode:"tooFar",maxReach:maxDrop};
}

// Compendium p. 45: Being noticed.
// Occupied bus or trailer: 5 in 6; unoccupied trailer hitched to occupied tractor: 3 in 6;
// any other occupied vehicle: automatic (6 in 6); unoccupied vehicle: 0 in 6.
export function beingNoticedChance({body="",occupied=true,hitchedOccupiedTractor=false}={}) {
  const trailer=isTrailerBody(body);
  if(occupied) {
    if(isBusBody(body)||trailer)return 5;
    return 6;
  }
  if(trailer&&hitchedOccupiedTractor)return 3;
  return 0;
}

export function beingNoticedCheck({body="",occupied=true,hitchedOccupiedTractor=false,dieRoll=null,modifier=0}={}) {
  const baseChance=beingNoticedChance({body,occupied,hitchedOccupiedTractor});
  const adjusted=Math.max(0,Math.min(6,baseChance+finite(modifier,"Notice modifier",{integer:true})));
  if(adjusted===0)return {chance:0,automatic:true,roll:null,noticed:false};
  if(adjusted>=6)return {chance:6,automatic:true,roll:null,noticed:true};
  const rolled=die(dieRoll);
  return {chance:adjusted,automatic:false,roll:rolled,noticed:rolled<=adjusted};
}

// Compendium p. 45: Only oversized vehicles or a pickup bed have room to move about on top.
export function canMoveAtopVehicle(body="") {
  return isBusBody(body)||isTruckCab(body)||isTractorBody(body)||isTrailerBody(body)||body==="pickup";
}

// Compendium p. 45: 1 sq/turn (Phase 5) automatic; 2 sq/turn (Phases 1 & 5) needs 4+;
// 3 sq/turn (Phases 1, 3, 5) needs 6+; faster is not allowed.
export const ROOFTOP_PACE_PHASES=Object.freeze({
  1:Object.freeze([5]),
  2:Object.freeze([1,5]),
  3:Object.freeze([1,3,5])
});

export function rooftopPacePhases(rate,{ruleset=CLASSIC_RULESET}={}) {
  const valid=finite(rate,"Rooftop squares per turn",{min:1,max:3,integer:true});
  return isDeluxeRuleset(ruleset)?DELUXE_ROOFTOP_PHASES[valid]:ROOFTOP_PACE_PHASES[valid];
}

export function rooftopMoveCheck({squaresPerTurn=1,phase,dice=null,speed=0,ruleset=CLASSIC_RULESET}={}) {
  const rate=finite(squaresPerTurn,"Rooftop squares per turn",{min:1,max:3,integer:true});
  const perTurn=phasesPerTurn(ruleset);
  const allowed=rooftopPacePhases(rate,{ruleset});
  const actualPhase=phase===undefined?allowed[allowed.length-1]:phase;
  finite(actualPhase,"Phase",{min:1,max:perTurn,integer:true});
  if(!allowed.includes(actualPhase)) {
    throw new Error(`Moving ${rate} square${rate===1?"":"s"} per turn on top of a vehicle uses phase${allowed.length>1?"s":""} ${allowed.join(", ")}.`);
  }
  if(rate===1)return {rate,target:0,automatic:true,dice:null,success:true,noticed:false,failureImpact:null};
  const target=rate===2?4:6;
  const rolled=finite(dice,"Stay-on roll",{min:2,max:12,integer:true});
  const success=rolled!==2&&rolled>=target;
  return {
    rate,target,automatic:false,dice:rolled,success,
    noticed:!success,
    failureImpact:success?null:movingFallImpact(speed)
  };
}

// Compendium p. 46: D2+ hazard or D3+ maneuver requires 2d6 >= 3 + floor(speed/10) to stay on top.
export function rooftopHazardStayOnTarget(speed) {
  return 3+Math.floor(Math.abs(finite(speed,"Vehicle speed"))/10);
}

export function rooftopHazardStayOnCheck({speed=0,hazard=0,maneuver=0,dice=null}={}) {
  finite(hazard,"Hazard",{min:0,integer:true});
  finite(maneuver,"Maneuver",{min:0,integer:true});
  const required=hazard>=2||maneuver>=3;
  const target=rooftopHazardStayOnTarget(speed);
  if(!required)return {required:false,target,dice:null,success:true,failureImpact:null};
  const rolled=finite(dice,"Stay-on roll",{min:2,max:12,integer:true});
  const success=rolled!==2&&rolled>=target;
  return {required:true,target,dice:rolled,success,failureImpact:success?null:movingFallImpact(speed)};
}

// Compendium p. 46: attacking vehicle weapon from on top — automatic hit, 1 damage,
// 50% (1-3 on 1d6) bypasses armor to hit the weapon directly.
export function rooftopWeaponAttackCheck({bypassDie}) {
  const rolled=die(bypassDie);
  return {hit:true,damage:1,bypassDie:rolled,bypassesArmor:rolled<=3};
}

// Compendium p. 46: swinging down uses the same roll and notice chance as climbing aboard.
export function swingDownCheck(params) {
  return climbMovingCheck(params);
}

export const BOARDING_MOVING_MODES=Object.freeze(["climb","drop","vehicleToVehicle","moveOnTop","attackWeapon","swingDown","hazardCheck"]);
export function validateMovingBoardingMode(mode) {
  return choice(mode,BOARDING_MOVING_MODES,"moving boarding mode");
}
