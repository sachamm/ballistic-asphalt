// SPDX-License-Identifier: GPL-3.0-only
// Canonical pure service-equivalent movement-obligation projection shared across
// encounter-readiness, phase-obligations, pedestrian movement, cycle walking,
// and encounter action view-models (zero Foundry globals).
import {phaseAllowancePlan} from "./movement.mjs";
import {phaseTurnState} from "./movement-readiness.mjs";
import {canReclaimPriority,choiceRank,choosesBefore,driverReflexes,movementHeld,movesBefore,reflexRankMap} from "./movement-order.mjs";
import {halvedPedestrianSpeed,pedestrianAllowance,pedestrianSpeed,pedestrianSpent} from "./pedestrians.mjs";
import {helicopterClimbDeduction} from "./helicopters.mjs";
import {phaseStamp} from "./hazards.mjs";
import {CLASSIC_RULESET} from "./ruleset.mjs";

const EPS=1e-8;
export const HIDDEN_MOVER_NOTICE="GM is resolving an action first.";

export function pedestrianMovedOn(participant,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(participant?.type!=="driver"||!state?.id)return false;
  const ped=participant.system?.pedestrian;
  return ped?.encounter===state.id&&(ped?.stamp??0)>phaseStamp(state,ruleset);
}

// Effective speed compared by movement order. Accepts pre-resolved `footSpeed`
// or `pedestrianAllowanceOptions` (`weightPenaltyMph`, `towing`, `swimSpeed`,
// `halved`) on pedestrian entries.
export function effectiveParticipantSpeed(participant,state=null,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(!participant?.system)return 0;
  if(participant.type==="driver") {
    if(Number.isFinite(participant.footSpeed))return Math.max(0,participant.footSpeed);
    const opts=participant.pedestrianAllowanceOptions??{};
    const base=pedestrianSpeed(participant.system,state,{weightPenaltyMph:opts.weightPenaltyMph??0,ruleset:opts.ruleset??ruleset});
    if(base>0&&participant.system?.pedestrian?.pace!=="crawl"&&opts.towing&&Number.isFinite(opts.swimSpeed)&&opts.swimSpeed>0) {
      return opts.swimSpeed;
    }
    return opts.halved?halvedPedestrianSpeed(base):base;
  }
  return Math.abs(Number(participant.system.speed??0));
}

// Pure service-equivalent movement projection for one participant in an active
// encounter. Accepts plain pre-resolved fields: `towed`, `carried`, `footSpeed`,
// `footAllowance`, `pedestrianAllowanceOptions`, `driver`, `hidden`.
export function projectParticipantMovement(participant,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(!participant||!state?.active||participant.system?.destroyed) {
    return {speed:0,allowance:0,spent:0,remaining:0,advancedOn:false,exempt:true};
  }
  if(participant.type==="driver") {
    const opts=participant.pedestrianAllowanceOptions??{};
    const effectiveRuleset=opts.ruleset??ruleset;
    const advancedOn=pedestrianMovedOn(participant,state,{ruleset:effectiveRuleset});
    const speed=effectiveParticipantSpeed(participant,state,{ruleset:effectiveRuleset});
    const allowance=Number.isFinite(participant.footAllowance)
      ?Math.max(0,participant.footAllowance)
      :pedestrianAllowance(participant.system,state,{...opts,ruleset:effectiveRuleset});
    const spent=pedestrianSpent(participant.system,state);
    const rawRemaining=advancedOn?0:Math.max(0,allowance-spent);
    const remaining=rawRemaining<=EPS?0:rawRemaining;
    return {speed,allowance,spent,remaining,advancedOn,exempt:advancedOn};
  }

  const speed=effectiveParticipantSpeed(participant,state,{ruleset});
  if(participant.towed||participant.carried) {
    return {speed,allowance:0,spent:0,remaining:0,advancedOn:false,exempt:true};
  }
  const local=phaseTurnState(participant.system?.turnState,state);
  const climbDeduct=helicopterClimbDeduction(participant.system?.turnState?.heli,state.phase,`${state.id}:${state.turn}`,{ruleset});
  const allowance=phaseAllowancePlan(participant.system?.speed??0,state,local,{ruleset,climbDeduct}).allowance;
  const spent=Number(local.spent??0);
  const rawRemaining=Math.max(0,allowance-spent);
  const remaining=rawRemaining<=EPS?0:rawRemaining;
  return {speed,allowance,spent,remaining,advancedOn:false,exempt:false,climbDeduction:climbDeduct};
}

export function projectPhaseObligations({state,participants=[],viewerIsGM=false,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(!state?.active)return null;
  const allMovers=[];
  for(let index=0;index<participants.length;index++) {
    const actor=participants[index];
    if(!actor||actor.system?.destroyed)continue;
    const projected=projectParticipantMovement(actor,state,{ruleset});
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
  const ranks=reflexRankMap(viewerIsGM?participants:participants.filter(p=>p&&!p.hidden),state);
  allMovers.sort((a,b)=>b.speed-a.speed||Number(b.onFoot)-Number(a.onFoot)||choiceRank(b)-choiceRank(a)||a.index-b.index);

  for(const mover of allMovers) {
    const before=allMovers.filter(other=>other.uuid!==mover.uuid&&movesBefore(other,mover));
    mover.waitsForHidden=!viewerIsGM&&before.some(other=>other.hidden);
    mover.waitsFor=before.filter(other=>viewerIsGM||!other.hidden).map(other=>other.name);
    mover.choosesOver=allMovers.filter(other=>other.uuid!==mover.uuid&&choosesBefore(mover,other)&&(viewerIsGM||!other.hidden)).map(other=>other.name);
    if(!mover.onFoot&&ranks.has(mover.uuid))mover.reflexRank=ranks.get(mover.uuid);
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
    const projected=projectParticipantMovement(target,state,{ruleset});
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
    return {
      code:"movement-order",
      message:onFoot?`${first.name} has faster movement to resolve first.`:`${first.name} has movement to resolve first.`
    };
  }

  function mayHold(actorUuid) {
    const mover=allMovers.find(entry=>entry.uuid===actorUuid);
    if(!mover||mover.onFoot||mover.held)return false;
    const blocked=allMovers.some(other=>other.uuid!==actorUuid&&movesBefore(other,mover));
    if(blocked)return false;
    return allMovers.some(other=>other.uuid!==actorUuid&&choosesBefore(mover,other)&&(viewerIsGM||!other.hidden));
  }

  function mayReclaim(actorUuid) {
    const mover=allMovers.find(entry=>entry.uuid===actorUuid);
    if(!mover||mover.onFoot||!mover.held)return false;
    const peers=allMovers.filter(other=>other.uuid!==actorUuid&&(viewerIsGM||!other.hidden));
    return canReclaimPriority(mover,peers);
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
    mayHold,
    mayReclaim
  };
}
