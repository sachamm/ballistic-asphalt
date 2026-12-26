// SPDX-License-Identifier: GPL-3.0-only
// Read-side summary of what the current phase still waits on: who moves next,
// what each participant still owes, what stops the phase advance, and which
// results are queued or unresolved. It uses the same order and movement rules
// as the move, step and phase-advance services, for checks that depend only on
// the encounter and its participants' saved records. It never permits or
// blocks a command: the services stay authoritative, and "next to move" is
// about order only, not whether a particular move is legal.
import {participantMovementLeft} from "./encounter-readiness.mjs";
import {pedestrianSpeed} from "./pedestrians.mjs";
import {choosesBefore,driverReflexes,movementHeld,movesBefore} from "./movement-order.mjs";

const onFoot=actor=>actor.type==="driver";
// The speed the movement order compares, as the services read it.
export const orderSpeed=actor=>onFoot(actor)?pedestrianSpeed(actor.system):Math.abs(actor.system.speed);

// Who is listed first at one speed: the driver still to choose, best reflexes first.
const choiceRank=mover=>mover.held||typeof mover.reflexes!=="number"?-1000:mover.reflexes;

// `participants` are the encounter's participant records in encounter order,
// as {uuid,name,type,system}; records that no longer resolve are omitted, as
// the services skip them. A vehicle's `driver` is the record of whoever has its
// controls, for the choice at equal speeds. Returns null between encounters.
export function phaseObligations({state,participants}) {
  if(!state?.active)return null;
  const movers=participants.filter(actor=>!actor.system.destroyed)
    .map((actor,index)=>({uuid:actor.uuid,name:actor.name,onFoot:onFoot(actor),speed:orderSpeed(actor),remaining:participantMovementLeft(actor,state),...(onFoot(actor)?{}:{reflexes:driverReflexes(actor,actor.driver,state),held:movementHeld(actor.system.turnState,state)}),index}))
    .filter(mover=>mover.remaining>0);
  // Sorted first, so each waiting list reads in movement order too.
  movers.sort((a,b)=>b.speed-a.speed||Number(b.onFoot)-Number(a.onFoot)||choiceRank(b)-choiceRank(a)||a.index-b.index);
  for(const mover of movers) {
    mover.waitsFor=movers.filter(other=>other.uuid!==mover.uuid&&movesBefore(other,mover)).map(other=>other.name);
    // Those waiting on this driver's choice.
    mover.choosesOver=movers.filter(other=>other.uuid!==mover.uuid&&choosesBefore(mover,other)).map(other=>other.name);
  }
  const notes=(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>typeof note?.id==="string"&&typeof note.text==="string").map(note=>note.text);
  return {
    turn:state.turn,phase:state.phase,
    movers:movers.map(({index,...mover})=>mover),
    sweeps:state.pendingSweeps?.length??0,
    attacks:state.pending?.length??0,
    grenades:state.grenades?.length??0,
    unresolved:notes
  };
}

const inches=value=>`${Math.round(value*1000)/1000}″`;
const count=(number,one,many)=>`${number} ${number===1?one:many}`;
const list=names=>names.length<2?names.join(""):`${names.slice(0,-1).join(", ")} and ${names.at(-1)}`;

// The line about the viewed record. `own` is {uuid,type,destroyed,participant}
// for the sheet's vehicle or character.
export function ownObligationText(obligations,own) {
  if(!obligations||!own)return "";
  const character=own.type==="driver",subject=character?"This character":"This vehicle";
  if(!own.participant)return character?"This character is not moving on foot in this encounter.":"This vehicle is not taking part in this encounter.";
  if(own.destroyed)return `${subject} is destroyed and owes no movement.`;
  const mover=obligations.movers.find(entry=>entry.uuid===own.uuid);
  if(!mover)return `${subject} has no movement left to resolve this phase.`;
  if(mover.waitsFor.length)return `${subject} still has ${inches(mover.remaining)} to move, after ${list(mover.waitsFor)}.`;
  const choice=mover.choosesOver.length?` Its driver has better reflexes than ${list(mover.choosesOver)} at this speed, so it moves now or lets them go first.`:mover.held?" It has let the others at its speed go first, and may still move at any time.":"";
  return `${subject} is next to move: ${inches(mover.remaining)} still to resolve this phase.${choice}`;
}
// Whether the viewed vehicle can let others at its speed go first now.
export function mayHoldMovement(obligations,uuid) {
  const mover=obligations?.movers.find(entry=>entry.uuid===uuid);
  return Boolean(mover&&!mover.waitsFor.length&&mover.choosesOver.length);
}

// Encounter-wide lines, in the order a table works through a phase.
// `phaseEndWaiting`: an earlier attempt at this phase end was saved part-way.
export function phaseObligationLines(obligations,{gm=false,phaseEndWaiting=false}={}) {
  if(!obligations)return [];
  const lines=[],{movers}=obligations,blocks=[];
  if(phaseEndWaiting)lines.push(gm
    ?"An earlier attempt to end this phase was saved part-way, or its record is damaged. Finish advancing the phase before anything else."
    :"An earlier attempt to end this phase was saved part-way. Other actions wait until the GM finishes advancing the phase.");
  if(movers.length) {
    const ready=movers.filter(mover=>!mover.waitsFor.length);
    lines.push(`Next to move: ${list(ready.map(mover=>`${mover.name} (${inches(mover.remaining)} left)`))}.`);
    const waiting=movers.filter(mover=>mover.waitsFor.length);
    if(waiting.length)lines.push(`Then: ${list(waiting.map(mover=>`${mover.name} (${inches(mover.remaining)} left)`))}.`);
    blocks.push(`movement by ${list(movers.map(mover=>mover.name))}`);
  }else lines.push("Movement is resolved for every participant.");
  if(obligations.sweeps)blocks.push(obligations.sweeps===1?"an area-sweep casualty selection":`${obligations.sweeps} area-sweep casualty selections`);
  if(obligations.attacks)lines.push(`${count(obligations.attacks,"hit is","hits are")} queued and will be applied when the phase ends.`);
  if(obligations.grenades)lines.push(`${count(obligations.grenades,"grenade is","grenades are")} in flight or on a timer.`);
  // Notes for the GM can name records and results; players are not shown them.
  if(gm)for(const text of obligations.unresolved)lines.push(`Unresolved, waiting for the GM to reconcile: ${text}`);
  if(!phaseEndWaiting)lines.push(blocks.length
    ?`The phase cannot end until this is resolved: ${blocks.join("; ")}.`
    :gm?"Nothing listed here blocks the phase. Use Resolve damage & next phase when the table is ready.":"Nothing listed here blocks the phase. The GM resolves damage and advances it.");
  return lines;
}
