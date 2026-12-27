// SPDX-License-Identifier: GPL-3.0-only
// Sunday Drivers, second edition (1982), pp. 11-12:
// - p. 12: Hidden movement on foot (building & park concealment, firing reveal,
//   3" park escape distance, 6" enemy detection distance).
// - p. 11: Faster out-of-contact turns (GM fast-forward until first contact/LOS).
// Pure deterministic rules only; no Foundry globals.
import {choice,finite} from "./validation.mjs";
import {movementSchedule} from "./movement.mjs";
import {counterPoint} from "./geometry.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

export const SUNDAY_DRIVERS_PUBLICATION="sunday-drivers-1982";
export const OUT_OF_CONTACT_SOURCE=Object.freeze({publication:SUNDAY_DRIVERS_PUBLICATION,page:11});
export const HIDDEN_FOOT_SOURCE=Object.freeze({publication:SUNDAY_DRIVERS_PUBLICATION,page:12});

export const HIDDEN_ZONES=Object.freeze(["open","building","park"]);
export const HIDDEN_PARK_ESCAPE_INCHES=3;
export const HIDDEN_PARK_DETECT_INCHES=6;
export const MAX_FAST_FORWARD_TURNS=20;

export function hiddenZoneEligible(zone) {
  choice(zone,HIDDEN_ZONES,"hidden movement zone");
  return zone==="building"||zone==="park";
}

// Sunday Drivers p. 12:
// - Pedestrians in streets, rooftops, crosswalks, or sidewalks ("open") are visible.
// - A pedestrian in a building or park is hidden until firing.
// - Firing from a building: visible until moving.
// - Firing from the park: visible until moving >= 3" away from the firing spot,
//   and cannot escape detection while any enemy is within 6".
export function evaluateHiddenFoot({zone="open",firedAt=null,position={x:0,y:0},movedSinceFiring=false,nearestEnemyInches=Infinity}={}) {
  choice(zone,HIDDEN_ZONES,"hidden movement zone");
  finite(position.x,"Position X");
  finite(position.y,"Position Y");
  const enemyDist=Number.isFinite(nearestEnemyInches)?nearestEnemyInches:Infinity;

  if(zone==="open") {
    return {zone,canHide:false,detected:true,distanceFromFire:null,nearestEnemyInches:enemyDist,reason:"Exposed in street, rooftop, crosswalk, or sidewalk."};
  }
  if(!firedAt) {
    return {zone,canHide:true,detected:false,distanceFromFire:null,nearestEnemyInches:enemyDist,reason:`Concealed inside ${zone} (has not fired).`};
  }
  const dist=Math.hypot(position.x-firedAt.x,position.y-firedAt.y);
  if(zone==="building") {
    const moved=Boolean(movedSinceFiring)||dist>1e-6;
    return {
      zone,
      canHide:moved,
      detected:!moved,
      distanceFromFire:Number(dist.toFixed(3)),
      nearestEnemyInches:enemyDist,
      reason:moved?"Moved after firing from a building; may re-hide.":"Remains visible after firing from a building until moving."
    };
  }
  // park
  if(enemyDist<=HIDDEN_PARK_DETECT_INCHES+1e-8) {
    return {
      zone,
      canHide:false,
      detected:true,
      distanceFromFire:Number(dist.toFixed(3)),
      nearestEnemyInches:enemyDist,
      reason:`Enemy within ${HIDDEN_PARK_DETECT_INCHES}" (${Number(enemyDist.toFixed(2))}") prevents escaping detection in the park.`
    };
  }
  if(dist<HIDDEN_PARK_ESCAPE_INCHES-1e-8) {
    return {
      zone,
      canHide:false,
      detected:true,
      distanceFromFire:Number(dist.toFixed(3)),
      nearestEnemyInches:enemyDist,
      reason:`Must move at least ${HIDDEN_PARK_ESCAPE_INCHES}" from the park firing spot (${Number(dist.toFixed(2))}" moved).`
    };
  }
  return {
    zone,
    canHide:true,
    detected:false,
    distanceFromFire:Number(dist.toFixed(3)),
    nearestEnemyInches:enemyDist,
    reason:`Moved ${Number(dist.toFixed(2))}" from park firing spot with no enemy within ${HIDDEN_PARK_DETECT_INCHES}"; may re-hide.`
  };
}

// Sunday Drivers p. 11: faster turns while no hostile units have line of sight.
// Steps moving vehicles and pedestrians straight along their current heading
// phase-by-phase until the first phase where `hasContact(units)` returns true,
// an obstacle/boundary check stops movement (`obstacleStop`), or `maxTurns`
// complete turns elapse. Advances endTurn/endPhase to the NEXT phase after any
// applied phase so resuming normal play never double-moves the contact phase.
export function planOutOfContactFastForward({turn=1,phase=1,maxTurns=5,units=[],hasContact=()=>false,obstacleStop=()=>null,ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  finite(turn,"Turn",{min:1,integer:true});
  finite(phase,"Phase",{min:1,max:perTurn,integer:true});
  finite(maxTurns,"Maximum turns to advance",{min:1,max:MAX_FAST_FORWARD_TURNS,integer:true});

  const current=units.map(unit=>({...unit,pose:{...unit.pose}}));
  const initialContact=hasContact(current);
  if(initialContact) {
    return {alreadyInContact:true,contact:initialContact,stoppedBy:null,phasesAdvanced:0,turnsAdvanced:0,endTurn:turn,endPhase:phase,units:current};
  }

  let curTurn=turn,curPhase=phase,phasesAdvanced=0,contact=null,stoppedBy=null;
  const maxPhases=maxTurns*perTurn;
  const nextPhaseOf=(t,p)=>p===perTurn?{turn:t+1,phase:1}:{turn:t,phase:p+1};

  for(let step=0;step<maxPhases;step++) {
    const proposed=current.map(unit=>{
      const speed=Math.abs(unit.speed??0);
      if(!speed)return {unit,nextPose:unit.pose,dist:0};
      const dist=unit.type==="driver"
        ?movementSchedule(speed*4,{ruleset})[curPhase-1]/4
        :movementSchedule(speed,{ruleset})[curPhase-1]*(unit.speed<0?-1:1);
      if(!dist)return {unit,nextPose:unit.pose,dist:0};
      const moved=counterPoint(unit.pose,dist);
      return {unit,nextPose:{...unit.pose,x:moved.x,y:moved.y},dist};
    });
    const obstacle=obstacleStop(proposed,current);
    if(obstacle) {
      stoppedBy=obstacle;
      break;
    }
    for(const item of proposed) {
      if(!item.dist)continue;
      item.unit.pose=item.nextPose;
      item.unit.moved=(item.unit.moved??0)+Math.abs(item.dist);
    }
    phasesAdvanced+=1;
    const advanced=nextPhaseOf(curTurn,curPhase);
    curTurn=advanced.turn;
    curPhase=advanced.phase;
    const seen=hasContact(current);
    if(seen) {
      contact=seen;
      break;
    }
  }

  return {
    alreadyInContact:false,
    contact,
    stoppedBy,
    phasesAdvanced,
    turnsAdvanced:Number((phasesAdvanced/perTurn).toFixed(2)),
    endTurn:curTurn,
    endPhase:curPhase,
    units:current
  };
}
