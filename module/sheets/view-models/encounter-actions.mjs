// SPDX-License-Identifier: GPL-3.0-only
// Pure zero-Foundry encounter action descriptors and shared service-equivalent
// movement-obligation projection (spec §§2.1-2.4, 7.1).
import {braking,movementSchedule} from "../../rules/movement.mjs";
import {phaseTurnState,vehicleAccelerationBlocker,vehicleHazardBlocker,vehicleManeuverBlocker,vehicleMoveBlocker,vehicleSpeedBlocker} from "../../rules/movement-readiness.mjs";
import {choiceRank,choosesBefore,driverReflexes,holdKey,movementHeld,movesBefore} from "../../rules/movement-order.mjs";
import {halvedPedestrianSpeed,pedestrianAllowance,pedestrianSpeed,pedestrianSpent} from "../../rules/pedestrians.mjs";
import {helicopterClimbDeduction,isHelicopterBody} from "../../rules/helicopters.mjs";
import {isOversizedBody} from "../../rules/oversized.mjs";
import {isHoverBody} from "../../rules/hovercraft.mjs";
import {isWaterBody} from "../../rules/boats.mjs";
import {CYCLE_PUSH_SPEED} from "../../rules/cycles-trikes.mjs";
import {phaseStamp} from "../../rules/hazards.mjs";
import {validateRulesContext} from "../../rules/profiles.mjs";

const EPS=1e-8;
export const HIDDEN_MOVER_NOTICE="GM is resolving an action first.";
export const REMOTE_GUIDANCE_CONTROL_REFUSAL="Disconnect remote guidance before changing controls.";

// Exact 3-timing classification verified against both services and gameplay.mjs dispatcher (§2.1).
export const ENCOUNTER_ACTION_CATALOG=Object.freeze({
  // before-movement: open in phases 1-5 strictly while !state.movementStarted
  speed:Object.freeze({action:"speed",timing:"before-movement",spendsFiringAction:false,label:"Change speed"}),
  pushPlant:Object.freeze({action:"speed",timing:"before-movement",spendsFiringAction:false,label:"Push power unit"}),
  sunroofStance:Object.freeze({action:"sunroof",timing:"before-movement",spendsFiringAction:true,label:"Stand or sit in sunroof"}),
  moveConvertible:Object.freeze({action:"moveConvertible",timing:"before-movement",spendsFiringAction:true,label:"Operate convertible top"}),
  fireRockets:Object.freeze({action:"fireRockets",timing:"before-movement",spendsFiringAction:true,label:"Fire rocket boosters"}),
  hoverVectorAccelerate:Object.freeze({action:"hoverVectorAccelerate",timing:"before-movement",spendsFiringAction:false,label:"Hovercraft vector thrust"}),
  heliClimb:Object.freeze({action:"heliAltitude",timing:"before-movement",spendsFiringAction:false,label:"Helicopter climb"}),
  heliDive:Object.freeze({action:"heliAltitude",timing:"before-movement",spendsFiringAction:false,label:"Helicopter dive"}),
  heliPullOut:Object.freeze({action:"heliAltitude",timing:"before-movement",spendsFiringAction:false,label:"Helicopter pull-out"}),
  heliLand:Object.freeze({action:"heliAltitude",timing:"before-movement",spendsFiringAction:false,label:"Helicopter land"}),

  // any: no movement gate (subject to action-specific preconditions)
  move:Object.freeze({action:"move",timing:"any",spendsFiringAction:false,label:"Move vehicle"}),
  evenOut:Object.freeze({action:"evenOut",timing:"any",spendsFiringAction:false,label:"Even out"}),
  holdMovement:Object.freeze({action:"holdMovement",timing:"any",spendsFiringAction:false,label:"Let others go first"}),
  continueSpecial:Object.freeze({action:"continueSpecial",timing:"any",spendsFiringAction:false,label:"Continue special maneuver"}),
  crash:Object.freeze({action:"crash",timing:"any",spendsFiringAction:false,label:"Resolve crash movement"}),
  recoverSpin:Object.freeze({action:"recoverSpin",timing:"any",spendsFiringAction:false,label:"Recover from spinout"}),
  skipMovement:Object.freeze({action:"skipMovement",timing:"any",spendsFiringAction:false,label:"Waive remaining movement"}),
  hazard:Object.freeze({action:"hazard",timing:"any",spendsFiringAction:false,label:"Control hazard roll"}),
  movePedestrian:Object.freeze({action:"movePedestrian",timing:"any",spendsFiringAction:false,label:"Step on foot"}),
  finishPedestrianMove:Object.freeze({action:"finishPedestrianMove",timing:"any",spendsFiringAction:false,label:"Decline remaining steps"}),
  walkCycle:Object.freeze({action:"walkCycle",timing:"any",spendsFiringAction:true,label:"Walk cycle"}),
  jumpFromVehicle:Object.freeze({action:"jumpFromVehicle",timing:"any",spendsFiringAction:false,label:"Jump from vehicle"}),
  switchStealth:Object.freeze({action:"switchStealth",timing:"any",spendsFiringAction:false,label:"Switch stealth"}),
  deployTurret:Object.freeze({action:"deployTurret",timing:"any",spendsFiringAction:true,label:"Raise or conceal turret"}),
  deployGuardPair:Object.freeze({action:"deployGuardPair",timing:"any",spendsFiringAction:true,label:"Move retractable wheel guards"}),
  deployPanels:Object.freeze({action:"deployPanels",timing:"any",spendsFiringAction:true,label:"Deploy or stow solar panels"}),
  moveCargoDoor:Object.freeze({action:"moveCargoDoor",timing:"any",spendsFiringAction:true,label:"Open or close cargo door"}),
  sunroofHatch:Object.freeze({action:"sunroof",timing:"any",spendsFiringAction:true,label:"Open or close sunroof"}),
  heliDescend:Object.freeze({action:"heliAltitude",timing:"any",spendsFiringAction:false,label:"Helicopter descend"}),
  heliTakeoff:Object.freeze({action:"heliTakeoff",timing:"any",spendsFiringAction:false,label:"Helicopter takeoff"}),
  heliSystemToggle:Object.freeze({action:"heliSystemToggle",timing:"any",spendsFiringAction:true,label:"Toggle helicopter gear or bay"}),
  hoverRotate:Object.freeze({action:"hoverRotate",timing:"any",spendsFiringAction:false,label:"Rotate hovercraft"}),
  hoverEmergencyBrake:Object.freeze({action:"hoverEmergencyBrake",timing:"any",spendsFiringAction:false,label:"Hovercraft emergency brake"}),
  switchPlant:Object.freeze({action:"switchPlant",timing:"any",spendsFiringAction:true,label:"Switch power plant"}),
  switchBumper:Object.freeze({action:"switchBumper",timing:"any",spendsFiringAction:true,label:"Switch bumper trigger"}),
  orderComputerGunner:Object.freeze({action:"orderComputerGunner",timing:"any",spendsFiringAction:false,label:"Order computer gunner"}),
  fireEjectionSeat:Object.freeze({action:"fireEjectionSeat",timing:"any",spendsFiringAction:true,label:"Fire ejection seat"}),
  switchSeeker:Object.freeze({action:"switchSeeker",timing:"any",spendsFiringAction:true,label:"Switch radar seeker"}),
  switchDriver:Object.freeze({action:"switchDriver",timing:"any",spendsFiringAction:true,label:"Switch driver controls"}),
  takeControl:Object.freeze({action:"takeControl",timing:"any",spendsFiringAction:true,label:"Take substitute control"}),
  changeDriver:Object.freeze({action:"changeDriver",timing:"any",spendsFiringAction:true,label:"Change driver seat"}),
  scanRadar:Object.freeze({action:"scanRadar",timing:"any",spendsFiringAction:false,label:"Scan radar"}),

  // after-movement: strictly locked until assertMovementComplete(state) passes
  attack:Object.freeze({action:"attack",timing:"after-movement",spendsFiringAction:true,label:"Fire weapon"}),
  areaSweep:Object.freeze({action:"areaSweep",timing:"after-movement",spendsFiringAction:true,label:"Area sweep"}),
  fireGrenadeLauncher:Object.freeze({action:"fireGrenadeLauncher",timing:"after-movement",spendsFiringAction:true,label:"Fire grenade launcher"}),
  throwGrenade:Object.freeze({action:"throwGrenade",timing:"after-movement",spendsFiringAction:true,label:"Throw hand grenade"}),
  personalAttack:Object.freeze({action:"personalAttack",timing:"after-movement",spendsFiringAction:true,label:"Fire personal weapon"}),
  meleeAttack:Object.freeze({action:"meleeAttack",timing:"after-movement",spendsFiringAction:true,label:"Melee attack"}),
  switchOverdrive:Object.freeze({action:"switchOverdrive",timing:"after-movement",spendsFiringAction:true,label:"Switch overdrive"}),
  openBoostBottle:Object.freeze({action:"openBoostBottle",timing:"after-movement",spendsFiringAction:true,label:"Open boost bottle"}),
  triggerCapacitors:Object.freeze({action:"triggerCapacitors",timing:"after-movement",spendsFiringAction:true,label:"Trigger acceleration capacitors"}),
  moveWeaponCover:Object.freeze({action:"moveWeaponCover",timing:"after-movement",spendsFiringAction:true,label:"Open or close weapon cover"}),
  ejectAmmunition:Object.freeze({action:"ejectAmmunition",timing:"after-movement",spendsFiringAction:true,label:"Eject ammunition"}),
  switchJammer:Object.freeze({action:"switchJammer",timing:"after-movement",spendsFiringAction:true,label:"Switch jammer"}),
  operateChute:Object.freeze({action:"operateChute",timing:"after-movement",spendsFiringAction:true,label:"Operate drag chute"}),
  ejectPods:Object.freeze({action:"ejectPods",timing:"after-movement",spendsFiringAction:true,label:"Eject weapon pods"}),
  setAtadRange:Object.freeze({action:"setAtadRange",timing:"after-movement",spendsFiringAction:true,label:"Set automatic targeting range"}),
  computerGunnerFire:Object.freeze({action:"computerGunnerFire",timing:"after-movement",spendsFiringAction:false,label:"Fire computer gunner"}),
  operateSearchlight:Object.freeze({action:"operateSearchlight",timing:"after-movement",spendsFiringAction:true,label:"Operate searchlight"}),
  detonateBomb:Object.freeze({action:"detonateBomb",timing:"after-movement",spendsFiringAction:true,label:"Detonate ramming bomb"}),
  pitStop:Object.freeze({action:"pitStop",timing:"after-movement",spendsFiringAction:false,label:"Pit stop"}),
  jettisonSidecar:Object.freeze({action:"jettisonSidecar",timing:"after-movement",spendsFiringAction:true,label:"Jettison sidecar"}),
  cycleBladePass:Object.freeze({action:"cycleBladePass",timing:"after-movement",spendsFiringAction:false,label:"Cycle blade pass"}),
  fireNaval:Object.freeze({action:"fireNaval",timing:"after-movement",spendsFiringAction:true,label:"Fire naval ordnance"}),
  tipBed:Object.freeze({action:"tipBed",timing:"after-movement",spendsFiringAction:true,label:"Tip load bed"}),
  sendIgnition:Object.freeze({action:"sendIgnition",timing:"after-movement",spendsFiringAction:true,label:"Send remote ignition"})
});

export const CONTROLLED_SKID_COSTS=Object.freeze({
  0.25:Object.freeze({skid:0.25,difficulty:1,aimPenalty:-1,aimBarred:false,speedLostNextPhase:0,tireDamage:0,note:"Forced 1/4\" skid in the next phase with movement."}),
  0.5:Object.freeze({skid:0.5,difficulty:2,aimPenalty:-3,aimBarred:false,speedLostNextPhase:5,tireDamage:0,note:"Forced 1/2\" skid in the next phase with movement; -5 mph next phase."}),
  0.75:Object.freeze({skid:0.75,difficulty:3,aimPenalty:-6,aimBarred:false,speedLostNextPhase:5,tireDamage:1,note:"Forced 3/4\" skid in the next phase with movement; -5 mph next phase; 1 tire damage when skid completes."}),
  1:Object.freeze({skid:1,difficulty:4,aimPenalty:null,aimBarred:true,speedLostNextPhase:10,tireDamage:2,note:"Aimed fire barred for the rest of the turn; forced 1\" skid in the next phase with movement; -10 mph next phase; 2 tire damage when skid completes."})
});

export function pedestrianMovedOn(participant,state) {
  if(participant?.type!=="driver"||!state?.id)return false;
  const ped=participant.system?.pedestrian;
  return ped?.encounter===state.id&&(ped?.stamp??0)>phaseStamp(state);
}

// Pure service-equivalent movement-obligation projection (§§2.3, 7.1).
// Accepts plain pre-resolved fields: towed, carried, footSpeed, footAllowance,
// pedestrianAllowanceOptions, driver, hidden.
export function projectParticipantMovement(participant,state) {
  if(!participant||!state?.active||participant.system?.destroyed) {
    return {speed:0,allowance:0,spent:0,remaining:0,advancedOn:false,exempt:true};
  }
  if(participant.type==="driver") {
    const opts=participant.pedestrianAllowanceOptions??{};
    const advancedOn=pedestrianMovedOn(participant,state);
    let speed;
    if(Number.isFinite(participant.footSpeed)) {
      speed=Math.max(0,participant.footSpeed);
    } else {
      const base=pedestrianSpeed(participant.system,state,{weightPenaltyMph:opts.weightPenaltyMph??0});
      if(base>0&&participant.system?.pedestrian?.pace!=="crawl"&&opts.towing&&Number.isFinite(opts.swimSpeed)&&opts.swimSpeed>0) {
        speed=opts.swimSpeed;
      } else {
        speed=opts.halved?halvedPedestrianSpeed(base):base;
      }
    }
    const allowance=Number.isFinite(participant.footAllowance)
      ?Math.max(0,participant.footAllowance)
      :pedestrianAllowance(participant.system,state,opts);
    const spent=pedestrianSpent(participant.system,state);
    const remaining=advancedOn?0:Math.max(0,allowance-spent);
    return {speed,allowance,spent,remaining,advancedOn,exempt:advancedOn};
  }

  const speed=Math.abs(Number(participant.system?.speed??0));
  if(participant.towed||participant.carried) {
    return {speed,allowance:0,spent:0,remaining:0,advancedOn:false,exempt:true};
  }
  const baseAllowance=movementSchedule(participant.system?.speed??0)[state.phase-1]??0;
  const climbDeduct=helicopterClimbDeduction(participant.system?.turnState?.heli,state.phase,`${state.id}:${state.turn}`);
  const allowance=Math.max(0,baseAllowance-climbDeduct);
  const spent=Number(phaseTurnState(participant.system?.turnState,state).spent??0);
  const remaining=Math.max(0,allowance-spent);
  return {speed,allowance,spent,remaining,advancedOn:false,exempt:false,climbDeduction:climbDeduct};
}

export function projectPhaseObligations({state,participants=[],viewerIsGM=false}={}) {
  if(!state?.active)return null;
  const allMovers=[];
  for(let index=0;index<participants.length;index++) {
    const actor=participants[index];
    if(!actor||actor.system?.destroyed)continue;
    const projected=projectParticipantMovement(actor,state);
    if(projected.remaining<=EPS)continue;
    const onFoot=actor.type==="driver";
    allMovers.push({
      uuid:actor.uuid,
      name:String(actor.name??""),
      type:actor.type,
      onFoot,
      hidden:Boolean(actor.hidden),
      speed:projected.speed,
      allowance:projected.allowance,
      spent:projected.spent,
      remaining:projected.remaining,
      ...(onFoot?{}:{reflexes:driverReflexes(actor,actor.driver,state),held:movementHeld(actor.system,state)}),
      index
    });
  }
  allMovers.sort((a,b)=>b.speed-a.speed||Number(b.onFoot)-Number(a.onFoot)||choiceRank(b)-choiceRank(a)||a.index-b.index);

  for(const mover of allMovers) {
    const before=allMovers.filter(other=>other.uuid!==mover.uuid&&movesBefore(other,mover));
    mover.waitsForHidden=!viewerIsGM&&before.some(other=>other.hidden);
    mover.waitsFor=before.filter(other=>viewerIsGM||!other.hidden).map(other=>other.name);
    mover.choosesOver=allMovers.filter(other=>other.uuid!==mover.uuid&&choosesBefore(mover,other)&&(viewerIsGM||!other.hidden)).map(other=>other.name);
  }

  const visibleMovers=viewerIsGM?allMovers:allMovers.filter(m=>!m.hidden);
  const hiddenBlocking=!viewerIsGM&&allMovers.some(m=>m.hidden);
  const movementComplete=allMovers.length===0;

  let nextPhaseBlocker=null;
  if(state.pendingSweeps?.length) {
    nextPhaseBlocker={reason:"Resolve pending area-sweep casualty selection before advancing the phase."};
  } else if(!movementComplete) {
    const first=allMovers[0];
    if(!viewerIsGM&&first.hidden) {
      nextPhaseBlocker={reason:HIDDEN_MOVER_NOTICE};
    } else {
      nextPhaseBlocker={reason:`${first.name} still has movement to resolve. ${first.onFoot?"Finish or decline its remaining steps.":"The GM may explicitly waive it."}`};
    }
  }

  function orderRefusalFor(actorUuid,{speedOverride=null,onFootOverride=null}={}) {
    const target=participants.find(p=>p?.uuid===actorUuid);
    if(!target)return null;
    const onFoot=typeof onFootOverride==="boolean"?onFootOverride:target.type==="driver";
    const projected=projectParticipantMovement(target,state);
    const speed=Number.isFinite(speedOverride)?speedOverride:projected.speed;
    const mover={
      onFoot,
      speed,
      ...(onFoot?{}:{reflexes:driverReflexes(target,target.driver,state),held:movementHeld(target.system,state)})
    };
    const [first]=allMovers.filter(other=>other.uuid!==actorUuid&&movesBefore(other,mover));
    if(!first)return null;
    if(!viewerIsGM&&first.hidden)return {code:"hidden-mover",message:HIDDEN_MOVER_NOTICE};
    if(choosesBefore(first,mover)) {
      return {code:"movement-choice",message:`${first.name} is at the same speed and its driver has the better reflexes, so it chooses first: it moves, or lets the others go first.`};
    }
    return {code:"movement-order",message:`${first.name} has movement to resolve first.`};
  }

  function mayHold(actorUuid) {
    const mover=allMovers.find(entry=>entry.uuid===actorUuid);
    if(!mover||mover.onFoot||mover.held)return false;
    const blocked=allMovers.some(other=>other.uuid!==actorUuid&&movesBefore(other,mover));
    if(blocked)return false;
    return allMovers.some(other=>other.uuid!==actorUuid&&choosesBefore(mover,other));
  }

  return {
    turn:state.turn,
    phase:state.phase,
    movementComplete,
    hiddenBlocking,
    hiddenNotice:hiddenBlocking?HIDDEN_MOVER_NOTICE:"",
    movers:visibleMovers.map(({index,...m})=>m),
    nextPhaseBlocker,
    orderRefusalFor,
    mayHold
  };
}

export function movementWarnings({vehicle={},state,kind="straight",distance=0,skid=0}={}) {
  const warnings=[];
  if(!state?.active)return warnings;
  const speed=Number(vehicle.speed??0);
  const body=vehicle.design?.body??"midsize";
  const local=phaseTurnState(vehicle.turnState,state);
  const baseAllowance=movementSchedule(speed)[state.phase-1]??0;
  const climbDeduct=helicopterClimbDeduction(vehicle.turnState?.heli,state.phase,`${state.id}:${state.turn}`);
  const allowance=Math.max(0,baseAllowance-climbDeduct);
  const spent=Number(local.spent??0);
  const maneuvered=Boolean(local.maneuvered);

  if(kind==="straight"&&!maneuvered&&Math.floor(allowance)-spent>=1&&Math.floor(allowance)-(spent+distance)<1) {
    warnings.push({code:"forfeit-maneuver",message:"Taking this straight distance leaves less than a whole inch and forfeits this phase's maneuver."});
  }
  if(kind==="straight"&&Math.abs(speed)===5&&spent===0&&distance>0) {
    warnings.push({code:"forfeit-pivot-5",message:"Moving straight at 5 mph forfeits this phase's half-move pivot."});
  }
  if(kind==="straight"&&isOversizedBody(body)&&Math.abs(speed)===2.5&&spent===0&&distance>0) {
    warnings.push({code:"forfeit-pivot-2.5",message:"Moving straight at 2.5 mph forfeits this oversized vehicle's pivot."});
  }
  if(kind==="pivot"&&Math.abs(speed)===2.5&&!isOversizedBody(body)) {
    warnings.push({code:"oversized-only-pivot",message:"A 2.5 mph pivot is legal only for oversized bodies."});
  }
  if(skid>0&&["bend","swerve"].includes(kind)) {
    const row=CONTROLLED_SKID_COSTS[skid];
    if(row)warnings.push({code:"controlled-skid",message:row.note,skidCost:row});
  }
  return warnings;
}

export function brakeLadderFor(vehicle={},items=[]) {
  const body=vehicle.design?.body??"midsize";
  if(isHelicopterBody(body)) {
    return {family:"helicopter",maxFree:10,maxCrashRoll:15,maxDecel:15,note:"Free to 10 mph; Crash Table 4 roll above 10 to 15 mph; refused above 15 mph."};
  }
  if(isWaterBody(body)||vehicle.amphibious?.afloat) {
    return {family:"boat",maxDecel:20,note:"Uses boat deceleration limit while afloat."};
  }
  if(isHoverBody(body)) {
    return {family:"hovercraft",vectorDecel:true,note:"Supports hovercraft vector / reverse thrust deceleration and emergency skirt braking."};
  }
  const heavyBrakes=items.some(i=>(i.system??i).kind==="heavyBrakes"&&(i.system??i).location!=="cargo"&&((i.system??i).durability?.value??1)>0);
  const shift=heavyBrakes?5:0;
  const rows=[];
  for(let decel=5;decel<=45+shift;decel+=5) {
    try {rows.push({decel,...braking(decel,shift)});} catch {break;}
  }
  return {family:"ground",heavyBrakes,shift,rows};
}

function rulesSupported(state,actor,items) {
  try {
    if(state?.rules)validateRulesContext(state.rules);
    if(actor?.system?.rules)validateRulesContext(actor.system.rules);
    for(const item of items??[])if(item?.system?.rules)validateRulesContext(item.system.rules);
    return {ok:true,reason:""};
  } catch(error) {
    return {ok:false,reason:error.message};
  }
}

function makeDescriptor({id,slot,def,available,reason="",remedy="",warnings=[],payload={},previewSpec=null,status="ready"}) {
  return {
    id,
    slot,
    action:def.action,
    label:def.label,
    timing:def.timing,
    spendsFiringAction:def.spendsFiringAction,
    available,
    availability:{available,reason,remedy},
    warnings,
    payload,
    previewSpec,
    status
  };
}

export function encounterActionDescriptors({
  state,
  actor=null,
  items=[],
  crewActors=[],
  filteredSceneSnapshot=null,
  targetSnapshot=null,
  waterNames=[],
  terrainHere=null,
  obstacleChoices=[],
  liveGrenades=[],
  pendingRequest=null,
  localOverrides=null,
  gm=false,
  user=null,
  participants=null
}={}) {
  const active=Boolean(state?.active);
  const phaseKey=active?`${state.id}:${state.turn}:${state.phase}`:"";
  const turnKey=active?`${state.id}:${state.turn}`:"";
  const supported=rulesSupported(state,actor,items);
  const hasSnapshot=Array.isArray(participants);
  const effectiveParticipants=hasSnapshot?participants:(actor?[actor]:[]);
  const obligations=active?projectPhaseObligations({state,participants:effectiveParticipants,viewerIsGM:Boolean(gm)}):null;
  const movementComplete=Boolean(hasSnapshot&&obligations&&obligations.movementComplete);
  const movementStarted=Boolean(state?.movementStarted);

  if(!active||!actor) {
    return {mode:"inactive",phaseKey,movementComplete,movementStarted,obligations,actions:[],warnings:[],status:supported.ok?"inactive":"unsupported"};
  }

  const system=actor.system??{};
  const isVehicle=actor.type==="vehicle";
  const actingCrew=crewActors[0]??(isVehicle?null:actor);
  const firedThisTurn=Boolean(actingCrew&&actingCrew.system?.lastFired===turnKey);
  const remoteLinked=isVehicle&&Boolean(system.guidance?.senderId);

  const checkGate=(def,extraBlocker=null)=>{
    if(!supported.ok)return {available:false,reason:supported.reason,remedy:"",status:"unsupported"};
    if(pendingRequest&&["pending","running","submitting"].includes(pendingRequest.status)) {
      return {available:false,reason:"Another action is currently resolving for this target.",remedy:"",status:pendingRequest.status};
    }
    if(def.timing==="before-movement"&&movementStarted) {
      return {available:false,reason:"This action must be taken before movement starts in this phase.",remedy:"",status:"blocked"};
    }
    if(def.timing==="after-movement"&&!movementComplete) {
      return {available:false,reason:"Complete all movement for this phase before taking this action.",remedy:"",status:"blocked"};
    }
    if(def.spendsFiringAction&&firedThisTurn) {
      return {available:false,reason:"This crew member has already used this turn's firing action.",remedy:"",status:"blocked"};
    }
    if(extraBlocker)return {available:false,reason:extraBlocker.reason,remedy:extraBlocker.remedy??"",status:"blocked"};
    return {available:true,reason:"",remedy:"",status:"ready"};
  };

  const actions=[];
  let slot=1;

  if(isVehicle) {
    const driver=crewActors.find(c=>c?.id===system.crew?.find(m=>m.role==="driver")?.actorId)??actingCrew;
    const speedBlock=vehicleSpeedBlocker({vehicle:system,items,driver,vehicleUuid:actor.uuid,state});
    const accelBlock=speedBlock?null:vehicleAccelerationBlocker({vehicle:system,items});
    const moveBlock=vehicleMoveBlocker({vehicle:system,state});
    const maneuverBlock=moveBlock?null:vehicleManeuverBlocker({vehicle:system,items,driver,vehicleUuid:actor.uuid,state});
    const hazardBlock=vehicleHazardBlocker({vehicle:system});
    const orderBlock=obligations?.orderRefusalFor(actor.uuid);

    const speedGate=checkGate(ENCOUNTER_ACTION_CATALOG.speed,speedBlock);
    actions.push(makeDescriptor({
      id:"speed",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.speed,...speedGate,
      warnings:accelBlock?[{code:"no-accel",message:accelBlock.reason}]:[],
      payload:{phase:phaseKey,speed:system.speed??0},
      previewSpec:{kind:"speed",brakeLadder:brakeLadderFor(system,items)}
    }));

    const moveGate=checkGate(ENCOUNTER_ACTION_CATALOG.move,moveBlock??(orderBlock?{reason:orderBlock.message}:null));
    actions.push(makeDescriptor({
      id:"move",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.move,...moveGate,
      warnings:[...(maneuverBlock?[{code:"straight-only",message:maneuverBlock.reason}]:[]),...(waterNames.length?[{code:"water",message:`In water (${waterNames.join(", ")}): maneuvers and braking capped at D3.`}]:[])],
      payload:{phase:phaseKey,kind:"straight",distance:0.25},
      previewSpec:{kind:"move",maneuverAllowed:!maneuverBlock,overrides:localOverrides}
    }));

    const localSpent=Number(phaseTurnState(system.turnState,state).spent??0);
    const pivotEligible=localSpent===0&&(Math.abs(system.speed??0)===5||(Math.abs(system.speed??0)===2.5&&isOversizedBody(system.design?.body))||(isHelicopterBody(system.design?.body)&&Math.abs(system.speed??0)<=20&&projectParticipantMovement(actor,state).allowance>0));
    const pivotReason=Math.abs(system.speed??0)===2.5&&!isOversizedBody(system.design?.body)
      ?"A 2.5 mph pivot is legal only for oversized bodies."
      :localSpent>0?"A pivot requires unspent movement in this phase."
        :!pivotEligible?"Pivot requires 5 mph (or 2.5 mph on an oversized body, or helicopter rotation).":"";
    const pivotGate=checkGate(ENCOUNTER_ACTION_CATALOG.move,moveBlock??maneuverBlock??(pivotReason?{reason:pivotReason}:null)??(orderBlock?{reason:orderBlock.message}:null));
    actions.push(makeDescriptor({
      id:"pivot",slot:slot++,def:{...ENCOUNTER_ACTION_CATALOG.move,label:"Pivot"},...pivotGate,
      payload:{phase:phaseKey,kind:"pivot",distance:Math.abs(system.speed??0)===5?0.25:0,angle:0},
      previewSpec:{kind:"pivot"}
    }));

    const holdAllowed=Boolean(obligations?.mayHold(actor.uuid));
    const holdGate=checkGate(ENCOUNTER_ACTION_CATALOG.holdMovement,holdAllowed?null:{reason:"No equal-speed vehicle is waiting on this driver's reflex choice."});
    actions.push(makeDescriptor({
      id:"holdMovement",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.holdMovement,...holdGate,
      payload:{phase:phaseKey,holdKey:holdKey(system,state)}
    }));

    const hazardGate=checkGate(ENCOUNTER_ACTION_CATALOG.hazard,hazardBlock);
    actions.push(makeDescriptor({
      id:"hazard",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.hazard,...hazardGate,
      payload:{phase:phaseKey}
    }));

    const attackGate=checkGate(ENCOUNTER_ACTION_CATALOG.attack,system.destroyed?{reason:"This vehicle is destroyed."}:null);
    actions.push(makeDescriptor({
      id:"attack",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.attack,...attackGate,
      payload:{phase:phaseKey,targetUuid:targetSnapshot?.uuid??""},
      previewSpec:{kind:"attack",target:targetSnapshot,scene:filteredSceneSnapshot}
    }));

    for(const ctrlId of ["takeControl","switchDriver"]) {
      const def=ENCOUNTER_ACTION_CATALOG[ctrlId];
      const gate=checkGate(def,remoteLinked?{reason:REMOTE_GUIDANCE_CONTROL_REFUSAL}:null);
      actions.push(makeDescriptor({id:ctrlId,slot:slot++,def,...gate,payload:{phase:phaseKey}}));
    }

    if(gm) {
      const skipGate=checkGate(ENCOUNTER_ACTION_CATALOG.skipMovement,projectParticipantMovement(actor,state).remaining>EPS?null:{reason:"No remaining movement to waive."});
      actions.push(makeDescriptor({id:"skipMovement",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.skipMovement,...skipGate,payload:{phase:phaseKey}}));
    }
  } else {
    const pedMove=projectParticipantMovement(actor,state);
    const noStepBlock=pedMove.remaining<=EPS
      ?{reason:pedMove.advancedOn?"This pedestrian has already completed movement for this phase.":"No quarter-inch step remains this phase."}
      :null;
    const orderBlock=noStepBlock?null:obligations?.orderRefusalFor(actor.uuid);
    const stepGate=checkGate(ENCOUNTER_ACTION_CATALOG.movePedestrian,noStepBlock??(orderBlock?{reason:orderBlock.message}:null));
    actions.push(makeDescriptor({
      id:"movePedestrian",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.movePedestrian,...stepGate,
      payload:{phase:phaseKey,dx:0,dy:0},
      previewSpec:{kind:"pedestrian-step",terrainHere,obstacleCount:obstacleChoices.length}
    }));

    const walkOrderBlock=obligations?.orderRefusalFor(actor.uuid,{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true});
    const walkGate=checkGate(ENCOUNTER_ACTION_CATALOG.walkCycle,walkOrderBlock?{reason:walkOrderBlock.message}:null);
    actions.push(makeDescriptor({
      id:"walkCycle",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.walkCycle,...walkGate,
      payload:{phase:phaseKey,direction:"forward"}
    }));

    const personalGate=checkGate(ENCOUNTER_ACTION_CATALOG.personalAttack,null);
    actions.push(makeDescriptor({
      id:"personalAttack",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.personalAttack,...personalGate,
      payload:{phase:phaseKey,targetUuid:targetSnapshot?.uuid??""}
    }));

    const grenadeGate=checkGate(ENCOUNTER_ACTION_CATALOG.throwGrenade,null);
    actions.push(makeDescriptor({
      id:"throwGrenade",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.throwGrenade,...grenadeGate,
      payload:{phase:phaseKey},
      previewSpec:{kind:"grenade",liveGrenadeCount:liveGrenades.length}
    }));
  }

  return {
    mode:isVehicle?(movementComplete?"fire":"move"):"on-foot",
    phaseKey,
    movementComplete,
    movementStarted,
    obligations,
    actions,
    warnings:[],
    status:supported.ok?"ready":"unsupported",
    actorType:actor.type,
    viewerIsGM:Boolean(gm),
    userId:user?.id??""
  };
}
