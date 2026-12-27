// SPDX-License-Identifier: GPL-3.0-only
// Read-side summary of what the current phase still waits on: who moves next,
// what each participant still owes, what stops the phase advance, and which
// results are queued or unresolved. It uses the same order and movement rules
// as the move, step and phase-advance services, for checks that depend only on
// the encounter and its participants' saved records. It never permits or
// blocks a command: the services stay authoritative, and "next to move" is
// about order only, not whether a particular move is legal.
import {HIDDEN_MOVER_NOTICE,effectiveParticipantSpeed,projectPhaseObligations} from "./movement-obligations.mjs";
import {CLASSIC_RULESET} from "./ruleset.mjs";

// The speed the movement order compares, as the services read it.
export function orderSpeed(actor,options={}) {
  if(!actor?.system)throw new TypeError("Participant record is missing system data.");
  const state=options&&typeof options==="object"&&("turn" in options||"rules" in options)?options:null;
  const ruleset=state?(state.rules?.ruleset??CLASSIC_RULESET):(options?.ruleset??CLASSIC_RULESET);
  return effectiveParticipantSpeed(actor,state,{ruleset});
}


// `participants` are the encounter's participant records in encounter order,
// as {uuid,name,type,system} plus optional pre-resolved projection fields
// (`towed`, `carried`, `footSpeed`, `footAllowance`,
// `pedestrianAllowanceOptions`, `hidden`); records that no longer resolve are
// omitted, as the services skip them. A vehicle's `driver` is the record of
// whoever has its controls, for the choice at equal speeds. Returns null
// between encounters.
export function phaseObligations({state,participants,viewerIsGM=false,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}) {
  if(!state?.active)return null;
  for(const actor of participants) {
    if(!actor?.system)throw new TypeError("Participant record is missing system data.");
  }
  const projected=projectPhaseObligations({state,participants,viewerIsGM,ruleset});
  if(!projected)return null;
  const notes=(Array.isArray(state.reconcile)?state.reconcile:[]).filter(note=>typeof note?.id==="string"&&typeof note.text==="string").map(note=>note.text);
  return {
    turn:projected.turn,phase:projected.phase,
    movers:projected.movers,
    hiddenBlocking:projected.hiddenBlocking,
    hiddenNotice:projected.hiddenNotice,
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
  if(mover.waitsForHidden)return `${subject} still has ${inches(mover.remaining)} to move. ${HIDDEN_MOVER_NOTICE}`;
  const choice=mover.choosesOver.length?` Its driver has better reflexes than ${list(mover.choosesOver)} at this speed, so it moves now or lets them go first.`:mover.held?" It has let the others at its speed go first, and may still move at any time.":"";
  return `${subject} is next to move: ${inches(mover.remaining)} still to resolve this phase.${choice}`;
}
// Whether the viewed vehicle can let others at its speed go first now.
export function mayHoldMovement(obligations,uuid) {
  const mover=obligations?.movers.find(entry=>entry.uuid===uuid);
  return Boolean(mover&&!mover.waitsFor.length&&!mover.waitsForHidden&&mover.choosesOver.length);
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
    const ready=movers.filter(mover=>!mover.waitsFor.length&&!mover.waitsForHidden);
    if(ready.length)lines.push(`Next to move: ${list(ready.map(mover=>`${mover.name} (${inches(mover.remaining)} left)`))}.`);
    else if(obligations.hiddenBlocking)lines.push(obligations.hiddenNotice||HIDDEN_MOVER_NOTICE);
    const waiting=movers.filter(mover=>mover.waitsFor.length||mover.waitsForHidden);
    if(waiting.length)lines.push(`Then: ${list(waiting.map(mover=>`${mover.name} (${inches(mover.remaining)} left)`))}.`);
    blocks.push(`movement by ${list(movers.map(mover=>mover.name))}`);
  }else if(obligations.hiddenBlocking) {
    lines.push(obligations.hiddenNotice||HIDDEN_MOVER_NOTICE);
  }else lines.push("Movement is resolved for every participant.");
  if(obligations.sweeps)blocks.push(obligations.sweeps===1?"an area-sweep casualty selection":`${obligations.sweeps} area-sweep casualty selections`);
  if(obligations.attacks)lines.push(`${count(obligations.attacks,"hit is","hits are")} queued and will be applied when the phase ends.`);
  if(obligations.grenades)lines.push(`${count(obligations.grenades,"grenade is","grenades are")} in flight or on a timer.`);
  // Notes for the GM can name records and results; players are not shown them.
  if(gm)for(const text of obligations.unresolved)lines.push(`Unresolved, waiting for the GM to reconcile: ${text}`);
  if(!phaseEndWaiting) {
    if(blocks.length)lines.push(`The phase cannot end until this is resolved: ${blocks.join("; ")}.`);
    else if(obligations.hiddenBlocking)lines.push(obligations.hiddenNotice||HIDDEN_MOVER_NOTICE);
    else lines.push(gm?"Nothing listed here blocks the phase. Use Resolve damage & next phase when the table is ready.":"Nothing listed here blocks the phase. The GM resolves damage and advances it.");
  }
  return lines;
}
