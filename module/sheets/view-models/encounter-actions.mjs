// SPDX-License-Identifier: GPL-3.0-only
// Pure zero-Foundry encounter action descriptors and shared service-equivalent
// movement-obligation projection (spec §§2.1-2.4, 7.1).
import {braking,consumeMovement,movementSchedule} from "../../rules/movement.mjs";
import {phaseTurnState,vehicleAccelerationBlocker,vehicleHazardBlocker,vehicleManeuverBlocker,vehicleMoveBlocker,vehicleSpeedBlocker} from "../../rules/movement-readiness.mjs";
import {choiceRank,choosesBefore,driverReflexes,holdKey,movementHeld,movesBefore} from "../../rules/movement-order.mjs";
import {halvedPedestrianSpeed,pedestrianAllowance,pedestrianSpeed,pedestrianSpent,resting} from "../../rules/pedestrians.mjs";
import {helicopterClimbDeduction,isHelicopterBody} from "../../rules/helicopters.mjs";
import {isOversizedBody} from "../../rules/oversized.mjs";
import {isHoverBody} from "../../rules/hovercraft.mjs";
import {boatMaxDeceleration,isWaterBody,isWatercraftFrame} from "../../rules/boats.mjs";
import {afloat} from "../../rules/amphibious.mjs";
import {CYCLE_PUSH_SPEED} from "../../rules/cycles-trikes.mjs";
import {phaseStamp} from "../../rules/hazards.mjs";
import {barredPassenger,controllerId,substituteWeaponRefusal,takeControlView} from "../../rules/substitute-driver.mjs";
import {driverSwitch} from "../../rules/second-driver.mjs";
import {controlsAvailable} from "../../rules/personal-effects.mjs";
import {operationBlocksDriving} from "../../rules/grenade-readiness.mjs";
import {validateEncounterRules,validateRulesContext} from "../../rules/profiles.mjs";

const EPS=1e-8;
export const HIDDEN_MOVER_NOTICE="GM is resolving an action first.";
export const REMOTE_GUIDANCE_CONTROL_REFUSAL="Disconnect remote guidance before changing controls.";

const act=(action,timing,spendsFiringAction,label)=>Object.freeze({action,timing,spendsFiringAction,label});
// Exact 3-timing classification verified against both services and gameplay.mjs dispatcher (§2.1).
export const ENCOUNTER_ACTION_CATALOG=Object.freeze({
  // before-movement: open in phases 1-5 strictly while !state.movementStarted
  speed:act("speed","before-movement",false,"Change speed"),
  pushPlant:act("speed","before-movement",false,"Push power unit"),
  sunroofStance:act("sunroof","before-movement",true,"Stand or sit in sunroof"),
  moveConvertible:act("moveConvertible","before-movement",true,"Operate convertible top"),
  fireRockets:act("fireRockets","before-movement",true,"Fire rocket boosters"),
  hoverVectorAccelerate:act("hoverVectorAccelerate","before-movement",false,"Hovercraft vector thrust"),
  heliClimb:act("heliAltitude","before-movement",false,"Helicopter climb"),
  heliDive:act("heliAltitude","before-movement",false,"Helicopter dive"),
  heliPullOut:act("heliAltitude","before-movement",false,"Helicopter pull-out"),
  heliLand:act("heliAltitude","before-movement",false,"Helicopter land"),

  // any: no movement gate (subject to action-specific preconditions)
  move:act("move","any",false,"Move vehicle"),
  evenOut:act("evenOut","any",false,"Even out"),
  holdMovement:act("holdMovement","any",false,"Let others go first"),
  continueSpecial:act("continueSpecial","any",false,"Continue special maneuver"),
  crash:act("crash","any",false,"Resolve crash movement"),
  recoverSpin:act("recoverSpin","any",false,"Recover from spinout"),
  skipMovement:act("skipMovement","any",false,"Waive remaining movement"),
  hazard:act("hazard","any",false,"Control hazard roll"),
  movePedestrian:act("movePedestrian","any",false,"Step on foot"),
  finishPedestrianMove:act("finishPedestrianMove","any",false,"Decline remaining steps"),
  walkCycle:act("walkCycle","any",true,"Walk cycle"),
  jumpFromVehicle:act("jumpFromVehicle","any",false,"Jump from vehicle"),
  switchStealth:act("switchStealth","any",false,"Switch stealth"),
  deployTurret:act("deployTurret","any",true,"Raise or conceal turret"),
  deployGuardPair:act("deployGuardPair","any",true,"Move retractable wheel guards"),
  deployPanels:act("deployPanels","any",true,"Deploy or stow solar panels"),
  moveCargoDoor:act("moveCargoDoor","any",true,"Open or close cargo door"),
  sunroofHatch:act("sunroof","any",true,"Open or close sunroof"),
  heliDescend:act("heliAltitude","any",false,"Helicopter descend"),
  heliTakeoff:act("heliTakeoff","any",false,"Helicopter takeoff"),
  heliSystemToggle:act("heliSystemToggle","any",true,"Toggle helicopter gear or bay"),
  hoverRotate:act("hoverRotate","any",false,"Rotate hovercraft"),
  hoverEmergencyBrake:act("hoverEmergencyBrake","any",false,"Hovercraft emergency brake"),
  switchPlant:act("switchPlant","any",true,"Switch power plant"),
  switchBumper:act("switchBumper","any",true,"Switch bumper trigger"),
  orderComputerGunner:act("orderComputerGunner","any",false,"Order computer gunner"),
  fireEjectionSeat:act("fireEjectionSeat","any",true,"Fire ejection seat"),
  switchSeeker:act("switchSeeker","any",true,"Switch radar seeker"),
  switchDriver:act("switchDriver","any",true,"Switch driver controls"),
  takeControl:act("takeControl","any",false,"Take substitute control"),
  changeDriver:act("changeDriver","any",true,"Change driver seat"),
  scanRadar:act("scanRadar","any",false,"Scan radar"),

  // after-movement: strictly locked until assertMovementComplete(state) passes
  attack:act("attack","after-movement",true,"Fire weapon"),
  areaSweep:act("areaSweep","after-movement",true,"Area sweep"),
  fireGrenadeLauncher:act("fireGrenadeLauncher","after-movement",true,"Fire grenade launcher"),
  throwGrenade:act("throwGrenade","after-movement",true,"Throw hand grenade"),
  personalAttack:act("personalAttack","after-movement",true,"Fire personal weapon"),
  meleeAttack:act("meleeAttack","after-movement",true,"Melee attack"),
  switchOverdrive:act("switchOverdrive","after-movement",true,"Switch overdrive"),
  openBoostBottle:act("openBoostBottle","after-movement",true,"Open boost bottle"),
  triggerCapacitors:act("triggerCapacitors","after-movement",true,"Trigger acceleration capacitors"),
  moveWeaponCover:act("moveWeaponCover","after-movement",true,"Open or close weapon cover"),
  ejectAmmunition:act("ejectAmmunition","after-movement",true,"Eject ammunition"),
  switchJammer:act("switchJammer","after-movement",true,"Switch jammer"),
  operateChute:act("operateChute","after-movement",true,"Operate drag chute"),
  ejectPods:act("ejectPods","after-movement",true,"Eject weapon pods"),
  setAtadRange:act("setAtadRange","after-movement",true,"Set automatic targeting range"),
  computerGunnerFire:act("computerGunnerFire","after-movement",false,"Fire computer gunner"),
  operateSearchlight:act("operateSearchlight","after-movement",true,"Operate searchlight"),
  detonateBomb:act("detonateBomb","after-movement",true,"Detonate ramming bomb"),
  pitStop:act("pitStop","after-movement",false,"Pit stop"),
  jettisonSidecar:act("jettisonSidecar","after-movement",true,"Jettison sidecar"),
  cycleBladePass:act("cycleBladePass","after-movement",false,"Cycle blade pass"),
  fireNaval:act("fireNaval","after-movement",true,"Fire naval ordnance"),
  tipBed:act("tipBed","after-movement",true,"Tip load bed"),
  sendIgnition:act("sendIgnition","after-movement",true,"Send remote ignition")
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
  if(skid>0&&["controlledSkid","controlledSwerve"].includes(kind)) {
    const row=CONTROLLED_SKID_COSTS[skid];
    if(row)warnings.push({code:"controlled-skid",message:row.note,skidCost:row});
  }
  return warnings;
}

export function brakeLadderFor(vehicle={},items=[],state=null) {
  const body=vehicle.design?.body??"midsize";
  if(isHelicopterBody(body)||vehicle.turnState?.heli?.airborne)return {family:"helicopter",maxFree:10,maxCrashRoll:15,maxDecel:15,note:"Free to 10 mph; Crash Table 4 roll above 10 to 15 mph; refused above 15 mph."};
  const isAmphibAfloat=afloat(vehicle);
  if(isWaterBody(body)||isAmphibAfloat) {
    const acceleration=Math.max(0,Number(vehicle.acceleration??0)||0),boat=vehicle.turnState?.boat??{},sa=boat.seaAnchor;
    const jetDrive=!isAmphibAfloat&&(Boolean(vehicle.design?.jetDrive)||isWatercraftFrame(body));
    const anchorBottomed=!isAmphibAfloat&&Boolean(boat.anchor?.deployed&&boat.anchor?.bottomed);
    const seaAnchorDeployed=!isAmphibAfloat&&Boolean(sa?.deployed)&&(!state||sa.deployedTurn===undefined||(sa.deployedEncounter&&sa.deployedEncounter!==state.id)||sa.deployedTurn<state.turn);
    const maxDecel=boatMaxDeceleration({acceleration,jetDrive,anchorBottomed,seaAnchorDeployed});
    return {family:"boat",maxDecel,jetDrive,anchorBottomed,seaAnchorDeployed,note:isAmphibAfloat?`Amphibious hull afloat: up to ${maxDecel} mph deceleration per turn.`:`Boat deceleration limit: up to ${maxDecel} mph per turn.`};
  }
  if(isHoverBody(body))return {family:"hovercraft",vectorDecel:true,note:"Supports hovercraft vector / reverse thrust deceleration and emergency skirt braking."};
  const heavyBrakes=items.some(i=>(i.system??i).kind==="heavyBrakes"&&(i.system??i).location!=="cargo"&&((i.system??i).durability?.value??1)>0),shift=heavyBrakes?5:0,rows=[];
  for(let decel=5;decel<=45+shift;decel+=5)try{rows.push({decel,...braking(decel,shift)});}catch{break;}
  return {family:"ground",heavyBrakes,shift,rows};
}

function rulesSupported(state,actor,items) {
  try {
    if(state?.rules)validateEncounterRules(state.rules);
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
  actingCrewId=null,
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
  const sameActor=(entry,target)=>Boolean(entry&&target&&((target.uuid&&entry.uuid===target.uuid)||entry===target));
  const actorInSnapshot=Array.isArray(participants)&&Boolean(actor)&&participants.some(p=>sameActor(p,actor));
  const stateRosterComplete=Array.isArray(participants)&&(!Array.isArray(state?.participants)||state.participants.every(uuid=>participants.some(p=>p?.uuid===uuid)));
  const hasCompleteSnapshot=Array.isArray(participants)&&(actor?actorInSnapshot:participants.length>0)&&stateRosterComplete;
  const effectiveParticipants=Array.isArray(participants)
    ?(actor&&!actorInSnapshot?[...participants,actor]:participants)
    :(actor?[actor]:[]);
  const obligations=active?projectPhaseObligations({state,participants:effectiveParticipants,viewerIsGM:Boolean(gm)}):null;
  const movementComplete=Boolean(hasCompleteSnapshot&&obligations&&obligations.movementComplete);
  const movementStarted=Boolean(state?.movementStarted);

  if(!active||!actor) {
    return {mode:"inactive",phaseKey,movementComplete,movementStarted,obligations,actions:[],warnings:[],status:supported.ok?"inactive":"unsupported"};
  }

  const system=actor.system??{};
  const isVehicle=actor.type==="vehicle";
  const actingPerson=isVehicle?null:actor;
  const firedThisTurn=Boolean(actingPerson&&actingPerson.system?.lastFired===turnKey);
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
    const crewId=person=>person?.id??person?._id??"";
    const crewById=id=>id?(crewActors.find(c=>crewId(c)===id)??null):null;
    const crewCanAct=(person,{driving=false}={})=>{
      const s=person?.system;
      if(!s||!controlsAvailable({health:{value:3},...s}))return false;
      if(s.onFoot===true||(s.seatedVehicle&&s.seatedVehicle!==actor.uuid))return false;
      if(s.boarding?.encounter||resting(s.pedestrian??{}))return false;
      return driving?!operationBlocksDriving(s):!s.personalOperation?.encounter;
    };
    const activeControllerId=controllerId(system);
    const driver=crewById(activeControllerId);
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
      previewSpec:{kind:"speed",brakeLadder:brakeLadderFor(system,items,state)}
    }));

    const moveGate=checkGate(ENCOUNTER_ACTION_CATALOG.move,moveBlock??(orderBlock?{reason:orderBlock.message}:null));
    actions.push(makeDescriptor({
      id:"move",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.move,...moveGate,
      warnings:[...(maneuverBlock?[{code:"straight-only",message:maneuverBlock.reason}]:[]),...(waterNames.length?[{code:"water",message:`In water (${waterNames.join(", ")}): maneuvers and braking capped at D3.`}]:[])],
      payload:{phase:phaseKey,kind:"straight",distance:0.25},
      previewSpec:{kind:"move",maneuverAllowed:!maneuverBlock,overrides:localOverrides}
    }));

    const localState=phaseTurnState(system.turnState,state);
    const body=system.design?.body??"midsize";
    const speed=Number(system.speed??0);
    const poweredFlight=Boolean(localState.heli?.airborne);
    const ultraSlow=isOversizedBody(body)&&Math.abs(speed)===2.5;
    const pivotAllowance=projectParticipantMovement(actor,state).allowance;
    const steeringBlock=vehicleManeuverBlocker({
      vehicle:{...system,speed:50,turnState:{...localState,spent:0,maneuvered:false,heli:null}},
      items,driver,vehicleUuid:actor.uuid,state
    });
    let pivotBudgetBlock=null;
    if(Math.abs(speed)===2.5&&!isOversizedBody(body)&&!poweredFlight) {
      pivotBudgetBlock={reason:"A 2.5 mph pivot is legal only for oversized bodies."};
    } else if(poweredFlight&&Math.abs(speed)>20) {
      pivotBudgetBlock={reason:"A helicopter can only rotate at 20 mph or less."};
    } else {
      const pivotDistance=ultraSlow||poweredFlight?0:0.25;
      try {
        consumeMovement(
          {allowance:pivotAllowance,spent:Number(localState.spent??0),maneuvered:Boolean(localState.maneuvered)},
          {distance:pivotDistance,kind:"pivot",speed,ultraSlow,heliRotate:poweredFlight}
        );
      } catch(error) {
        pivotBudgetBlock={reason:error.message};
      }
    }
    const pivotGate=checkGate(ENCOUNTER_ACTION_CATALOG.move,moveBlock??steeringBlock??pivotBudgetBlock??(orderBlock?{reason:orderBlock.message}:null));
    actions.push(makeDescriptor({
      id:"pivot",slot:slot++,def:{...ENCOUNTER_ACTION_CATALOG.move,label:"Pivot"},...pivotGate,
      payload:{phase:phaseKey,kind:"pivot",distance:Math.abs(speed)===5&&!poweredFlight?0.25:0,angle:0},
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

    const firedMsg="This crew member has already used this turn's firing action.";
    const ctrlBase=remoteLinked?{reason:REMOTE_GUIDANCE_CONTROL_REFUSAL}:system.destroyed?{reason:"This vehicle is destroyed."}:system.autopilot?.engaged?{reason:"Disengage the autopilot first."}:null;
    const attackBlocker=(()=>{
      if(system.destroyed)return {reason:"This vehicle is destroyed."};
      if(actingCrewId) {
        const p=crewById(actingCrewId);
        if(!crewCanAct(p))return {reason:"This crew member cannot act."};
        if(barredPassenger(system,crewId(p)))return {reason:"Passengers cannot use vehicle weapon controls."};
        const sub=substituteWeaponRefusal(system,crewId(p),state);
        return sub?{reason:sub}:p.system?.lastFired===turnKey?{reason:firedMsg}:null;
      }
      if(!crewActors.length)return null;
      const able=crewActors.filter(c=>crewCanAct(c)&&!barredPassenger(system,crewId(c)));
      const ok=able.filter(c=>!substituteWeaponRefusal(system,crewId(c),state));
      if(!ok.length)return {reason:(able.length&&substituteWeaponRefusal(system,crewId(able[0]),state))||"No eligible crew member can operate weapon controls."};
      return ok.some(c=>c.system?.lastFired!==turnKey)?null:{reason:firedMsg};
    })();
    actions.push(makeDescriptor({
      id:"attack",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.attack,...checkGate(ENCOUNTER_ACTION_CATALOG.attack,attackBlocker),
      payload:{phase:phaseKey,targetUuid:targetSnapshot?.uuid??""},
      previewSpec:{kind:"attack",target:targetSnapshot,scene:filteredSceneSnapshot}
    }));

    const takeBlocker=ctrlBase??(()=>{
      const view=takeControlView(system,crewById,{gm:Boolean(gm),uuid:actor.uuid});
      const ok=entry=>crewCanAct(crewById(entry.id),{driving:true});
      const can=actingCrewId?view?.people?.some(e=>e.id===actingCrewId&&ok(e)):view?.people?.some(ok);
      return can?null:{reason:"No eligible crew member can take substitute control."};
    })();
    actions.push(makeDescriptor({id:"takeControl",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.takeControl,...checkGate(ENCOUNTER_ACTION_CATALOG.takeControl,takeBlocker),payload:{phase:phaseKey}}));

    const switchBlocker=ctrlBase??(()=>{
      if(actingCrewId) {
        const res=driverSwitch(items,system,actingCrewId),p=crewById(actingCrewId);
        return res.refusal?{reason:res.refusal}:!crewCanAct(p,{driving:true})?{reason:"This crew member cannot drive."}:p.system?.lastFired===turnKey?{reason:firedMsg}:null;
      }
      const ok=crewActors.filter(c=>!driverSwitch(items,system,crewId(c)).refusal&&crewCanAct(c,{driving:true}));
      if(!ok.length)return {reason:driverSwitch(items,system,"").refusal||"No eligible crew member can switch driver controls."};
      return ok.some(c=>c.system?.lastFired!==turnKey)?null:{reason:firedMsg};
    })();
    actions.push(makeDescriptor({id:"switchDriver",slot:slot++,def:ENCOUNTER_ACTION_CATALOG.switchDriver,...checkGate(ENCOUNTER_ACTION_CATALOG.switchDriver,switchBlocker),payload:{phase:phaseKey}}));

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
