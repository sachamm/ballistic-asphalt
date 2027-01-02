// SPDX-License-Identifier: GPL-3.0-only
// Who moves before whom within a phase (Classic p. 8). Faster movers finish first. When two vehicles are equally
// fast, the driver with the better reflex roll picks the moment (Sacha's ruling of 2026-12-25: the game enforces
// it). That vehicle moves when it likes, or lets the others go first; until it does either, they wait.
// The reflexes compared are the whole reflex roll saved at the start of the fight (p. 9): die, skill and modifiers.
import {controllerId} from "./substitute-driver.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {representedOnFoot} from "./pedestrians.mjs";
import {movementPhaseKey} from "./movement-readiness.mjs";

// No roll to compare: nobody able at the controls, or someone who did not make this fight's roll. Such a vehicle never
// chooses, and waits for one whose driver can.
export const NO_REFLEXES="none";
// This fight's record has no readable roll (it began before rolls were kept, say): no order is enforced for it.
export const REFLEXES_UNRECORDED="unrecorded";

// `driver` is the record of whoever has the controls ({uuid,system}), or nothing.
export function driverReflexes({system,uuid},driver,state) {
  const check=system.turnState?.reflexCheck;
  if(check?.version!==1||check.encounterId!==state.id)return REFLEXES_UNRECORDED;
  if(check.status==="not-rolled")return NO_REFLEXES;
  if(check.status!=="rolled"||!Number.isSafeInteger(check.total))return REFLEXES_UNRECORDED;
  const able=driver&&controllerId(system)&&driver.uuid===check.driverUuid&&controlsAvailable(driver.system)
    &&!representedOnFoot(driver.system,(state.participants??[]).includes(driver.uuid))
    &&(!driver.system.seatedVehicle||driver.system.seatedVehicle===uuid||system.guidance?.operatorId===driver.id&&Boolean(driver.id));
  // A tie rolled again (breakReflexTies) places the winner just above the others with the same roll.
  const place=check.tie?.place;
  return able?check.total+(Number.isSafeInteger(place)&&place>0&&place<1000?place/1000:0):NO_REFLEXES;
}
// Drivers with the same reflex roll "roll again until one wins" (Sacha's ruling of 2026-12-25). `checks` are
// {key,total,modifier}; `die` rolls one die. Each tied driver makes the whole roll again, skill included, and any still
// level roll once more. Returns a Map from key to {rolls,place}, where a higher place wins, for those who were tied.
// The handling bonus stays that of the first roll. `rounds` only guards against dice that never differ.
export async function breakReflexTies(checks,die,{rounds=20}={}) {
  const entries=checks.map(check=>({...check,rolls:[]})),level=(a,b)=>a.total===b.total&&a.rolls.length===b.rolls.length&&a.rolls.every((value,index)=>value===b.rolls[index]);
  for(let round=0;round<rounds;round++) {
    const again=entries.filter(entry=>entries.some(other=>other!==entry&&level(entry,other)));
    if(!again.length)break;
    // Every die of the round is in before any is added, so all of a tied group are compared alike.
    const rolled=[];for(const entry of again)rolled.push(await die()+entry.modifier);
    again.forEach((entry,index)=>entry.rolls.push(rolled[index]));
  }
  const beats=(a,b)=>{for(let index=0;index<Math.min(a.rolls.length,b.rolls.length);index++)if(a.rolls[index]!==b.rolls[index])return a.rolls[index]>b.rolls[index];return false;};
  return new Map(entries.filter(entry=>entry.rolls.length).map(entry=>[entry.key,{rolls:entry.rolls,place:entries.filter(other=>other.total===entry.total&&beats(entry,other)).length}]));
}
// The driver has let the others at this speed go first, for this phase. The hold names its speed, so a vehicle that
// changes speed in any way (braking, a skid, a sideways stop, a collision) chooses anew at the new one.
export const holdKey=(system,state)=>`${movementPhaseKey(state)}@${Math.abs(system.speed)}`;
export const movementHeld=(system,state)=>system.turnState?.heldMove===holdKey(system,state);

// Both are {onFoot,speed,reflexes,held}. Ties are rolled again as the fight starts; one saved before that has no order.
export function choosesBefore(other,mover) {
  if(other.onFoot||mover.onFoot||other.speed!==mover.speed||other.held||typeof other.reflexes!=="number")return false;
  return mover.reflexes===NO_REFLEXES||typeof mover.reflexes==="number"&&other.reflexes>mover.reflexes;
}
// Whether `other` must finish moving before `mover`. A vehicle also waits for a pedestrian at its own speed; a
// pedestrian waits only for something faster.
export const movesBefore=(other,mover)=>other.speed>mover.speed||(!mover.onFoot&&other.onFoot&&other.speed===mover.speed)||choosesBefore(other,mover);

// Who comes first among those at one speed: the driver still to choose with the best reflexes. The rest have no order.
export const choiceRank=mover=>mover.held||typeof mover.reflexes!=="number"?-1000:mover.reflexes;

// Deterministic 1-based reflex standing across vehicles with a recorded roll for this fight (1 = highest reflex).
export function reflexRankMap(participants,state) {
  const ranked=[];
  for(const actor of Array.isArray(participants)?participants:[]) {
    if(!actor||actor.type!=="vehicle"||actor.system?.destroyed)continue;
    const score=driverReflexes(actor,actor.driver,state);
    if(typeof score==="number")ranked.push({uuid:actor.uuid,score});
  }
  ranked.sort((a,b)=>b.score-a.score||String(a.uuid??"").localeCompare(String(b.uuid??"")));
  const ranks=new Map();
  let currentRank=0,lastScore=null;
  for(let index=0;index<ranked.length;index++) {
    if(lastScore===null||ranked[index].score!==lastScore){currentRank=index+1;lastScore=ranked[index].score;}
    ranks.set(ranked[index].uuid,currentRank);
  }
  return ranks;
}

// Whether a driver currently holding at this speed can jump back in and claim priority ahead of at least one
// remaining equal-speed vehicle (without overriding any higher-reflex driver who is not holding).
export function canReclaimPriority(mover,others) {
  if(!mover||mover.onFoot||!mover.held||typeof mover.reflexes!=="number")return false;
  const active=Array.isArray(others)?others.filter(other=>other&&other.remaining>0):[];
  const unheld={...mover,held:false};
  if(active.some(other=>movesBefore(other,unheld)))return false;
  return active.some(other=>choosesBefore(unheld,other));
}

// The refusal for a move out of order, or null. `others` also carry {name,remaining}. It names whoever goes first of
// all: the fastest, then a pedestrian, then the best reflexes.
export function movementOrderRefusal(others,mover) {
  const [first]=others.filter(other=>other.remaining>0&&movesBefore(other,mover))
    .sort((a,b)=>b.speed-a.speed||Number(Boolean(b.onFoot))-Number(Boolean(a.onFoot))||choiceRank(b)-choiceRank(a));
  if(!first)return null;
  return choosesBefore(first,mover)
    ?{code:"movement-choice",message:`${first.name} is at the same speed and its driver has the better reflexes, so it chooses first: it moves, or lets the others go first.`}
    :{code:"movement-order",message:`${first.name} has movement to resolve first.`};
}
