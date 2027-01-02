// SPDX-License-Identifier: GPL-3.0-only
// Pure Original (Deluxe 1985) and Classic (2014) Turn Phase Chart builder and
// empty-phase fast-forward planner. Zero Foundry globals.
// Sources: Deluxe Edition (1985) pp. 7-14, 19-23, back cover (PDF 68);
// Classic (2014) pp. 7-9, 25.
import {movementSchedule,phaseAllowancePlan} from "./movement.mjs";
import {deluxePedestrianSchedule} from "./deluxe/movement.mjs";
import {pedestrianAllowance} from "./pedestrians.mjs";
import {phaseTurnState} from "./movement-readiness.mjs";
import {choosesBefore,driverReflexes,movementHeld,movesBefore,reflexRankMap} from "./movement-order.mjs";
import {projectParticipantMovement,projectPhaseObligations} from "./movement-obligations.mjs";
import {helicopterClimbDeduction} from "./helicopters.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn} from "./ruleset.mjs";
import {phaseStamp} from "./hazards.mjs";

const EPS=1e-8;
export const ACC_BEAT=0;

const round2=value=>Math.round(Number(value||0)*100)/100;
const formatInches=value=>`${round2(value)}"`;
const editionOf=(state,ruleset)=>ruleset??state?.rules?.ruleset??CLASSIC_RULESET;

function takenHalfMovePhase(turnState,state,ruleset) {
  if(!isDeluxeRuleset(ruleset)||!state?.id)return null;
  const prefix=`${state.id}:${state.turn}:`,saved=turnState?.halfMovePhase;
  if(typeof saved!=="string"||!saved.startsWith(prefix))return null;
  const parsed=Number(saved.slice(prefix.length));
  return Number.isInteger(parsed)&&parsed>=1&&parsed<=phasesPerTurn(ruleset)?parsed:null;
}

// A redacted counter can carry its public allowances without exposing health or equipment.
export function projectPedestrianSchedule(actor,state,{ruleset=editionOf(state)}={}) {
  const perTurn=phasesPerTurn(ruleset);
  if(!state?.active||actor.system?.destroyed)return Array(perTurn).fill(0);
  const opts=actor.pedestrianAllowanceOptions??{};
  const effectiveRuleset=opts.ruleset??ruleset;
  let schedule=actor.footSchedule;
  if(!Array.isArray(schedule)||schedule.length!==perTurn) {
    schedule=null;
    if(actor.system?.health===undefined&&Number.isFinite(actor.footSpeed)) {
      schedule=isDeluxeRuleset(effectiveRuleset)
        ?deluxePedestrianSchedule(actor.footSpeed)
        :movementSchedule(actor.footSpeed*4).map(inches=>inches/4);
    }
  }
  return Array.from({length:perTurn},(_,index)=>{
    const phase=index+1;
    if(phase===state.phase)return projectParticipantMovement(actor,state,{ruleset}).allowance;
    return schedule?schedule[index]:pedestrianAllowance(actor.system??{},{...state,phase},{...opts,ruleset:effectiveRuleset});
  });
}

function scheduleForParticipant(actor,state,ruleset) {
  const perTurn=phasesPerTurn(ruleset);
  if(!actor||actor.system?.destroyed)return {schedule:Array(perTurn).fill(0),oddPhase:null,unavailable:false,halfUsedPhase:null};
  if(actor.type==="driver") {
    const schedule=projectPedestrianSchedule(actor,state,{ruleset});
    return {schedule,oddPhase:null,unavailable:false,halfUsedPhase:null};
  }
  if(actor.towed||actor.carried) {
    return {schedule:Array(perTurn).fill(0),oddPhase:null,unavailable:true,halfUsedPhase:null};
  }
  const speed=Number(actor.system?.speed??0);
  const halfUsedPhase=takenHalfMovePhase(actor.system?.turnState,state,ruleset);
  try {
    const schedule=movementSchedule(speed,{ruleset,halfMovePhase:halfUsedPhase});
    let oddPhase=null;
    if(isDeluxeRuleset(ruleset)&&Math.abs(speed)>0&&Math.abs(speed)%10!==0) {
      const plan=phaseAllowancePlan(speed,state,actor.system?.turnState??{},{ruleset});
      oddPhase=plan.oddPhase??null;
    }
    return {schedule,oddPhase,unavailable:false,halfUsedPhase};
  } catch {
    return {schedule:Array(perTurn).fill(0),oddPhase:null,unavailable:true,halfUsedPhase:null};
  }
}

export function participantReflexSummary(actor,driver,state,{viewerIsGM=false,isOwn=false,rank=null}={}) {
  if(!actor||actor.type!=="vehicle") {
    return {hasRoll:false,status:"none",rank:null,rankLabel:"",total:null,handlingBonus:0,tieRolls:[],summary:""};
  }
  const check=actor.system?.turnState?.reflexCheck;
  const effective=driverReflexes(actor,driver,state);
  const showDetail=Boolean(viewerIsGM||isOwn);
  const resolvedRank=Number.isInteger(rank)?rank:(Number.isInteger(actor.publicReflexRank)?actor.publicReflexRank:null);
  if(check?.version===1&&check.encounterId===state?.id&&check.status==="rolled"&&Number.isSafeInteger(check.total)) {
    const tieRolls=Array.isArray(check.tie?.rolls)&&check.tie.rolls.every(Number.isSafeInteger)?[...check.tie.rolls]:[];
    const rankLabel=Number.isInteger(resolvedRank)?`R${resolvedRank}`:"";
    const totalLabel=showDetail?`Ref ${check.total}`:(rankLabel||"Rolled");
    const summary=showDetail
      ?`Reflex ${check.total} (1d6 [${check.die}]${check.modifier>=0?`+${check.modifier}`:check.modifier}; HC +${check.handlingBonus})${tieRolls.length?` · Tie: ${tieRolls.join(", ")}`:""}`
      :(rankLabel?`Reflex standing ${rankLabel}`:"Reflex rolled");
    return {
      hasRoll:typeof effective==="number",
      status:"rolled",
      rank:resolvedRank,
      rankLabel,
      total:showDetail?check.total:null,
      die:showDetail?check.die:null,
      modifier:showDetail?check.modifier:null,
      handlingBonus:showDetail?check.handlingBonus:0,
      tieRolls:showDetail?tieRolls:[],
      label:rankLabel&&showDetail?`${rankLabel} · Ref ${check.total}`:(rankLabel||totalLabel),
      summary
    };
  }
  if(Number.isInteger(resolvedRank)) {
    const rankLabel=`R${resolvedRank}`;
    return {hasRoll:true,status:"rolled",rank:resolvedRank,rankLabel,total:null,die:null,modifier:null,handlingBonus:0,tieRolls:[],label:rankLabel,summary:`Reflex standing ${rankLabel}`};
  }
  if(check?.version===1&&check.status==="not-rolled") {
    return {hasRoll:false,status:"not-rolled",rank:null,rankLabel:"",total:null,handlingBonus:0,tieRolls:[],label:"No reflex",summary:"No reflex roll: no available driver at encounter start."};
  }
  return {hasRoll:false,status:"unrecorded",rank:null,rankLabel:"",total:null,handlingBonus:0,tieRolls:[],label:"",summary:""};
}

function gunReadiness(actor,state) {
  if(!actor||!state?.active)return {fired:false,readyCount:0,totalCount:0,label:""};
  const turnKey=`${state.id}:${state.turn}`;
  if(actor.type==="driver") {
    const fired=actor.system?.lastFired===turnKey;
    return {fired,readyCount:fired?0:1,totalCount:1,label:fired?"Fired":"Ready"};
  }
  const crew=Array.isArray(actor.crewActors)?actor.crewActors.filter(Boolean):(actor.driver?[actor.driver]:[]);
  if(!crew.length)return {fired:false,readyCount:0,totalCount:0,label:""};
  const ready=crew.filter(person=>person.system?.lastFired!==turnKey).length;
  const total=crew.length;
  const fired=ready===0;
  return {
    fired,
    readyCount:ready,
    totalCount:total,
    label:total===1?(fired?"Fired":"Gun ready"):(fired?"All fired":`${ready}/${total} gun`)
  };
}

function stopsForPhase(state,phase,visibleUuids,viewerIsGM) {
  const raw=state?.phaseStops?.[String(phase)];
  if(!Array.isArray(raw)||!raw.length)return [];
  return raw.filter(uuid=>typeof uuid==="string"&&(viewerIsGM||visibleUuids.has(uuid)));
}

function phaseHasDueTimers(state,phase,ruleset) {
  const targetStamp=phaseStamp({turn:state.turn,phase},ruleset);
  if(Array.isArray(state.grenades)&&state.grenades.some(g=>g&&(g.detonatesAt===targetStamp||g.phase===phase)))return true;
  if(Array.isArray(state.explosives)&&state.explosives.some(e=>e&&e.trigger==="timer"&&e.detonatesAt===targetStamp))return true;
  if(Array.isArray(state.missiles)&&state.missiles.length>0)return true;
  return false;
}

/** Computes the next phase after `state.phase` in the current turn that has movement, a Phase Stop, a due timer, or is turn end. */
export function nextActivePhase({state,participants=[],viewerIsGM=true,ruleset=editionOf(state)}={}) {
  if(!state?.active)return {phase:null,skippedCount:0,skippedPhases:[],canSkip:false,label:""};
  const perTurn=phasesPerTurn(ruleset);
  const current=Number(state.phase)||1;
  if(current>=perTurn)return {phase:null,skippedCount:0,skippedPhases:[],canSkip:false,label:""};
  const visible=viewerIsGM?participants:participants.filter(p=>p&&!p.hidden);
  const visibleUuids=new Set(visible.map(p=>p.uuid).filter(Boolean));
  const schedules=participants.filter(p=>p&&!p.system?.destroyed).map(actor=>({
    actor,
    ...scheduleForParticipant(actor,state,ruleset)
  }));

  const skippedPhases=[];
  for(let p=current+1;p<=perTurn;p++) {
    const hasMover=schedules.some(entry=>(entry.schedule[p-1]??0)>EPS);
    const hasStop=stopsForPhase(state,p,visibleUuids,viewerIsGM).length>0;
    const hasTimer=phaseHasDueTimers(state,p,ruleset);
    const isTurnEnd=p===perTurn;
    if(hasMover||hasStop||hasTimer||isTurnEnd) {
      return {
        phase:p,
        skippedCount:skippedPhases.length,
        skippedPhases,
        canSkip:skippedPhases.length>0,
        label:skippedPhases.length>0?`Skip to P${p} (+${skippedPhases.length})`:`Next (P${p})`
      };
    }
    skippedPhases.push(p);
  }
  return {phase:perTurn,skippedCount:skippedPhases.length,skippedPhases,canSkip:skippedPhases.length>0,label:`Skip to P${perTurn}`};
}

/** Pure zero-Foundry Turn Phase Chart model for both Tactical Bar strip and Master Phase Matrix. */
export function buildPhaseChart({
  state=null,
  participants=[],
  obligations=null,
  viewerIsGM=false,
  viewerActorUuids=new Set(),
  ruleset=editionOf(state)
}={}) {
  const active=Boolean(state?.active);
  const effectiveRuleset=editionOf(state,ruleset);
  const perTurn=phasesPerTurn(effectiveRuleset);
  const deluxe=isDeluxeRuleset(effectiveRuleset);
  if(!active) {
    return {
      active:false,ruleset:effectiveRuleset,isDeluxe:deluxe,turn:0,phase:0,phasesPerTurn:perTurn,
      accBeatOpen:false,accLockedCount:0,accTotalVehicles:0,accPendingCount:0,priorityPause:false,
      activeBeat:null,phaseLabel:"",beats:[],rows:[],nextActive:nextActivePhase({state,participants,viewerIsGM,ruleset:effectiveRuleset})
    };
  }

  const list=Array.isArray(participants)?participants.filter(Boolean):[];
  const ownSet=viewerActorUuids instanceof Set?viewerActorUuids:new Set(Array.isArray(viewerActorUuids)?viewerActorUuids:[]);
  const projected=obligations??projectPhaseObligations({state,participants:list,viewerIsGM,ruleset:effectiveRuleset});
  const rawMovers=Array.isArray(projected?.movers)?projected.movers:[];
  const hiddenUuids=new Set([
    ...list.filter(a=>Boolean(a.hidden)).map(a=>a.uuid).filter(Boolean),
    ...rawMovers.filter(m=>Boolean(m.hidden)).map(m=>m.uuid).filter(Boolean)
  ]);
  const visibleList=viewerIsGM?list:list.filter(a=>!a.hidden&&!(a.uuid&&hiddenUuids.has(a.uuid)));
  const visibleUuids=new Set(visibleList.map(a=>a.uuid).filter(Boolean));
  const moverByUuid=new Map(rawMovers.filter(m=>viewerIsGM||(!m.hidden&&!hiddenUuids.has(m.uuid))).map(m=>[m.uuid,m]));
  const rankPool=viewerIsGM?list:visibleList;
  const ranks=reflexRankMap(rankPool,state);
  const turnKey=`${state.id}:${state.turn}`;
  const currentPhase=Number(state.phase)||1;
  const accRevealed=Boolean(state.accStage?.revealedTurn===turnKey);
  const accBeatOpen=Boolean(deluxe&&currentPhase===1&&!state.movementStarted&&!accRevealed);
  const accLocks=state.accStage?.turn===turnKey&&state.accStage?.locked&&typeof state.accStage.locked==="object"
    ?state.accStage.locked
    :{};

  const rows=[];
  for(let index=0;index<visibleList.length;index++) {
    const actor=visibleList[index];
    const isVehicle=actor.type==="vehicle";
    const destroyed=Boolean(actor.system?.destroyed);
    const mover=moverByUuid.get(actor.uuid)??null;
    const movement=projectParticipantMovement(actor,state,{ruleset:effectiveRuleset});
    const speed=mover?mover.speed:movement.speed;
    const allowance=mover?mover.allowance:movement.allowance;
    const spent=mover?mover.spent:movement.spent;
    const remaining=mover?mover.remaining:movement.remaining;
    const owesMovement=!destroyed&&remaining>EPS;
    const isOwn=Boolean(viewerIsGM||actor.isOwner||ownSet.has(actor.uuid));
    const rank=Number.isInteger(actor.publicReflexRank)?actor.publicReflexRank:(ranks.get(actor.uuid)??null);
    const reflex=participantReflexSummary(actor,actor.driver,state,{viewerIsGM,isOwn,rank});
    const gun=gunReadiness(actor,state);
    const sched=scheduleForParticipant(actor,state,effectiveRuleset);
    const local=isVehicle?phaseTurnState(actor.system?.turnState,state):null;
    const climbDeduct=isVehicle?helicopterClimbDeduction(actor.system?.turnState?.heli,currentPhase,turnKey,{ruleset:effectiveRuleset}):0;

    // ACC beat speed status for Deluxe turn start
    const lockEntry=isVehicle?accLocks[actor.uuid]??null:null;
    const isLocked=Boolean(lockEntry);
    const speedChanged=isVehicle&&actor.system?.turnState?.speedChangedTurn===turnKey;
    let accStatus="closed",accLabel=`${round2(speed)}`;
    if(!isVehicle||destroyed) {
      accStatus="none";accLabel="—";
    } else if(accBeatOpen) {
      if(isLocked) {
        accStatus="locked";
        const secretNum=typeof lockEntry==="object"&&Number.isFinite(lockEntry?.speed)?lockEntry.speed:null;
        accLabel=isOwn&&secretNum!==null?`Locked ${round2(secretNum)}`:"Locked";
      } else if(speedChanged) {
        accStatus="confirmed";
        accLabel=`${round2(speed)} ok`;
      } else {
        accStatus="pending";
        accLabel=`${round2(speed)}?`;
      }
    }

    const held=isVehicle&&movementHeld(actor.system,state);
    const waitsFor=Array.isArray(mover?.waitsFor)?mover.waitsFor:[];
    const waitsForHidden=Boolean(mover?.waitsForHidden);
    const choosesOver=Array.isArray(mover?.choosesOver)?mover.choosesOver:[];
    const canHold=Boolean(isOwn&&isVehicle&&owesMovement&&projected?.mayHold?.(actor.uuid));
    const canJumpIn=Boolean(isOwn&&isVehicle&&owesMovement&&projected?.mayReclaim?.(actor.uuid));

    let currentState="idle",currentStateLabel="No move";
    if(destroyed){currentState="destroyed";currentStateLabel="Destroyed";}
    else if(owesMovement) {
      if(waitsForHidden){currentState="waiting-hidden";currentStateLabel="Waiting";}
      else if(waitsFor.length){currentState="waiting";currentStateLabel=`After ${waitsFor[0]}`;}
      else if(held){currentState="held";currentStateLabel="Holding";}
      else if(choosesOver.length){currentState="leading";currentStateLabel="Chooses first";}
      else {currentState="active";currentStateLabel="Acting";}
    } else if(allowance>EPS&&spent>EPS) {
      currentState="done";currentStateLabel="Done";
    }

    const cells=sched.schedule.map((rawInches,idx)=>{
      const p=idx+1;
      const isCurrent=p===currentPhase;
      const isPast=p<currentPhase;
      const inches=isCurrent?Math.max(0,rawInches-climbDeduct):rawInches;
      const moves=inches>EPS;
      const isSpent=moves&&(isPast||(isCurrent&&!owesMovement&&spent>=inches-EPS));
      const isOddDeadline=Boolean(deluxe&&sched.oddPhase===p&&sched.halfUsedPhase===null);
      const isHalfTaken=Boolean(deluxe&&sched.halfUsedPhase===p);
      const canElectHalf=Boolean(deluxe&&sched.oddPhase!==null&&sched.halfUsedPhase===null&&moves&&p<sched.oddPhase&&!isPast);
      const hasStop=stopsForPhase(state,p,visibleUuids,viewerIsGM).includes(actor.uuid);
      let text="—";
      if(sched.unavailable)text="?";
      else if(isSpent)text="Done";
      else if(moves) {
        text=Math.abs(inches-0.5)<EPS?"1/2":(Math.abs(inches-1.5)<EPS?"1 1/2":String(round2(inches)));
        if(isOddDeadline)text=`${text}*`;
      }
      return {
        phase:p,
        moves,
        inches:round2(inches),
        text,
        isCurrent,
        isPast,
        isSpent,
        isOddDeadline,
        isHalfTaken,
        canElectHalf,
        hasStop,
        isActiveMover:Boolean(isCurrent&&owesMovement&&(currentState==="active"||currentState==="leading")),
        canJumpInHere:Boolean(isCurrent&&canJumpIn),
        ariaLabel:`${actor.name}, phase ${p}: ${sched.unavailable?"unavailable":moves?formatInches(inches):"no movement"}${isOddDeadline?" (fractional deadline)":""}${hasStop?" (stop pinned)":""}`
      };
    });

    rows.push({
      uuid:String(actor.uuid??""),
      tokenUuid:String(actor.tokenUuid??actor.token?.uuid??""),
      name:String(actor.name??""),
      type:isVehicle?"vehicle":"driver",
      onFoot:!isVehicle,
      hidden:viewerIsGM?Boolean(actor.hidden):false,
      destroyed,
      speed:round2(speed),
      allowance:round2(allowance),
      spent:round2(spent),
      remaining:round2(remaining),
      owesMovement,
      colorIndex:index%6,
      reflex,
      acc:{status:accStatus,label:accLabel,locked:accStatus==="locked",confirmed:accStatus==="confirmed",pending:accStatus==="pending",secretSpeed:isOwn&&lockEntry?lockEntry.speed:null},
      gun,
      held,
      waitsFor,
      waitsForHidden,
      choosesOver,
      canHold,
      canJumpIn,
      canToggleStop:Boolean(isOwn),
      currentState,
      currentStateLabel,
      canElectHalfNow:Boolean(cells[currentPhase-1]?.canElectHalf&&owesMovement),
      cells,
      _moverRank:mover?rawMovers.indexOf(mover):Number.MAX_SAFE_INTEGER,
      _index:index
    });
  }

  rows.sort((a,b)=>
    a._moverRank-b._moverRank
    ||Number(a.destroyed)-Number(b.destroyed)
    ||b.speed-a.speed
    ||Number(b.onFoot)-Number(a.onFoot)
    ||a.name.localeCompare(b.name)
    ||a._index-b._index
  );

  const cleanRows=rows.map(({_moverRank,_index,...row},idx)=>({...row,position:idx+1}));
  const livingVehicles=cleanRows.filter(r=>r.type==="vehicle"&&!r.destroyed);
  const accLockedCount=livingVehicles.filter(r=>r.acc.locked||r.acc.confirmed).length;
  const accTotalVehicles=livingVehicles.length;
  const accPendingCount=Math.max(0,accTotalVehicles-accLockedCount);

  const beats=[];
  if(deluxe) {
    const accCurrent=Boolean(accBeatOpen&&(accLockedCount>0||accPendingCount>0&&state.accStage?.open===true));
    beats.push({
      beat:ACC_BEAT,
      id:"acc",
      label:"ACC",
      subLabel:accBeatOpen?(accLockedCount>0?`${accLockedCount}/${accTotalVehicles}`:"Speed"):"Done",
      isAcc:true,
      isCurrent:accCurrent,
      isPast:!accBeatOpen,
      isEmpty:false,
      moverCount:accTotalVehicles,
      hasStop:false,
      stops:[],
      pips:livingVehicles.map(r=>({
        uuid:r.uuid,name:r.name,colorIndex:r.colorIndex,inches:0,
        isHalf:false,isOddDeadline:false,isDone:!accBeatOpen||r.acc.locked||r.acc.confirmed,
        label:`${r.name}: ${r.acc.label}`
      })),
      ariaLabel:`Speed selection beat: ${accBeatOpen?`${accLockedCount} of ${accTotalVehicles} ready`:"closed"}`
    });
  }

  for(let p=1;p<=perTurn;p++) {
    const movingRows=cleanRows.filter(r=>!r.destroyed&&r.cells[p-1]?.moves);
    const stops=stopsForPhase(state,p,visibleUuids,viewerIsGM);
    const isCurrent=p===currentPhase;
    const isPast=p<currentPhase;
    const isEmpty=movingRows.length===0&&stops.length===0;
    beats.push({
      beat:p,
      id:`p${p}`,
      label:String(p),
      subLabel:isEmpty?"Skip":`${movingRows.length}`,
      isAcc:false,
      isCurrent,
      isPast,
      isEmpty,
      moverCount:movingRows.length,
      hasStop:stops.length>0,
      stops,
      pips:movingRows.map(r=>{
        const cell=r.cells[p-1];
        return {
          uuid:r.uuid,
          name:r.name,
          colorIndex:r.colorIndex,
          inches:cell.inches,
          isHalf:Math.abs(cell.inches-0.5)<EPS||Math.abs(cell.inches-1.5)<EPS,
          isOddDeadline:cell.isOddDeadline,
          isDone:cell.isSpent,
          label:`${r.name}: ${formatInches(cell.inches)}${cell.isOddDeadline?" (fractional deadline)":""}`
        };
      }),
      ariaLabel:`Phase ${p}: ${movingRows.length} mover${movingRows.length===1?"":"s"}${stops.length?", stop pinned":""}`
    });
  }

  const nextActive=nextActivePhase({state,participants:viewerIsGM?list:visibleList,viewerIsGM,ruleset:effectiveRuleset});

  return {
    active:true,
    ruleset:effectiveRuleset,
    isDeluxe:deluxe,
    turn:state.turn,
    phase:currentPhase,
    phasesPerTurn:perTurn,
    turnKey,
    phaseKey:`${state.id}:${state.turn}:${currentPhase}`,
    accBeatOpen,
    accLockedCount,
    accTotalVehicles,
    accPendingCount,
    accRevealed:Boolean(state.accStage?.revealedTurn===turnKey),
    priorityPause:Boolean(state.priorityPause),
    activeBeat:accBeatOpen&&state.accStage?.open?ACC_BEAT:currentPhase,
    phaseLabel:`Turn ${state.turn} · Phase ${currentPhase}${deluxe?` / ${perTurn}`:""}`,
    beats,
    rows:cleanRows,
    nextActive
  };
}
