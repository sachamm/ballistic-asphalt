// SPDX-License-Identifier: GPL-3.0-only
// GM-adjudicated jumps (Classic pp. 15-16). The GM records the takeoff when
// the counter reaches the ramp's edge; the vehicle then flies straight for the
// jump distance, and the GM resolves the landing: one 1d6 check per eligible
// tire, then the landing hazard. Without a recorded takeoff, the GM can still
// position the counter at the landing point and resolve the landing directly.
import {jumpLanding,LANDING_SLOPES} from "../rules/jumping.mjs";
import {airborneRemaining,flightComplete,jumpTakeoff,readAirborne,requireLaunch} from "../rules/airborne.mjs";
import {finite,choice} from "../rules/validation.mjs";
// The shared write-then-read-back helper (also used by evening-out).
import {confirmedWrite,sameSnapshot} from "./evening-out.mjs";

// Read-only admission, safe to run before any derived handling refresh.
export function jumpLandingInputs(payload={}) {
  const angle=finite(payload.angle,"Takeoff ramp angle",{min:0,max:90});
  const slope=choice(payload.slope??"level",LANDING_SLOPES,"landing slope");
  return {angle,slope};
}

// Read-only takeoff admission. Movement still left in the takeoff phase
// begins the flight.
export function planJumpTakeoff(actor,payload,local,state) {
  if(readAirborne(actor.system.turnState?.airborne))throw new Error("This vehicle is already in flight; it cannot start another jump.");
  if(local.special||local.crash)throw new Error("Resolve the pending special maneuver or crash before recording a takeoff.");
  const angle=finite(payload.angle,"Takeoff ramp angle",{min:0,max:90});
  return jumpTakeoff({speed:actor.system.speed,angle,at:{turn:state.turn,phase:state.phase},spent:local.spent??0});
}

const tireEntries=actor=>{
  const solid=actor.system.design?.tire==="solid";
  return actor.system.tires.map((tire,index)=>({id:index,corner:tire.corner??null,value:tire.value,solid,wheelLost:Boolean(tire.wheelLost),missing:Boolean(tire.missing)}));
};

// With a recorded flight, the landing uses the saved takeoff angle and speed
// and waits until the full jump distance has been moved. Without one, the
// takeoff speed is the vehicle's current speed: an airborne vehicle cannot
// accelerate or decelerate, so it lands at the speed it launched.
// A flight's unique id; records saved before ids existed fall back to the takeoff phase.
export const flightKey=record=>record?.id??(record?.takeoff?`${record.takeoff.turn}:${record.takeoff.phase}`:null);
export function planJumpLanding(actor,payload) {
  const airborne=readAirborne(actor.system.turnState?.airborne);
  // A request made for a recorded flight names it, so a repeated request
  // after that flight has landed never runs the unrecorded shortcut.
  if(payload.flight!==undefined&&payload.flight!==null&&(!airborne||flightKey(airborne)!==payload.flight))throw new Error("This landing request is for a flight that has already landed or been replaced; refresh the sheet.");
  if(airborne) {
    if(!flightComplete(airborne))throw new Error(`The vehicle is still in flight: ${airborneRemaining(airborne)}" of its ${airborne.inches}" jump remain.`);
    const slope=choice(payload.slope??"level",LANDING_SLOPES,"landing slope");
    const launch=requireLaunch({speed:airborne.speed,angle:airborne.angle});
    const tires=tireEntries(actor);
    if(airborne.landing&&!landingMatchesTires(airborne.landing,tires))throw new Error("The vehicle's tires changed since the landing was rolled, or the saved tire checks do not match them; review the saved landing record.");
    return {angle:airborne.angle,slope,speed:airborne.speed,launch,tires,airborne};
  }
  const {angle,slope}=jumpLandingInputs(payload);
  const speed=Math.abs(actor.system.speed);
  const launch=requireLaunch({speed,angle});
  return {angle,slope,speed,launch,tires:tireEntries(actor),airborne:null};
}

const eligible=tire=>!tire.solid&&!tire.wheelLost&&!tire.missing&&tire.value>0;
const sameJSON=(first,second)=>JSON.stringify(first)===JSON.stringify(second);

// A flight-record write is judged by reading the record back. A write that
// saved and then threw counts as saved (so a retry never repeats what it
// recorded); a rejected or unsaved write reports the message, which says what
// was already applied.
export async function writeFlight(actor,update,saved,message) {
  const result=await confirmedWrite(()=>actor.update(update),()=>saved(actor.system.turnState?.airborne));
  if(!result.saved)throw new Error(result.error?`${message} (${result.error?.message??result.error})`:message);
  if(result.error)console.warn("ballistic-asphalt | flight record saved with an error",result.error);
}

// Whether a saved landing still matches the vehicle's tires, allowing for the
// damage already applied: a check may not cover a solid tire or exempt a
// healthy pneumatic one, and a "destroyed" exemption needs a tire that is
// still destroyed (nothing repairs a tire in flight).
function landingMatchesTires(landing,tires) {
  if(landing.tireChecks.length!==tires.length)return false;
  const applied=landing.applied.includes("tires");
  return landing.tireChecks.every((check,index)=>{
    const tire=tires[index],destroyed=tire.wheelLost||tire.missing||tire.value===0,from=landing.from[index],target=landing.targets[index];
    if(tire.solid)return !check.eligible&&check.exemptReason==="solid";
    // Nothing repairs a tire in flight: it is at or below its saved DP.
    if(tire.value>from)return false;
    if(!check.eligible)return check.exemptReason==="destroyed"&&destroyed;
    // An eligible check: once the damage step is marked applied, the tire
    // must show it; before that it is either untouched or already at its
    // target (applied, but the mark was not saved). Its own damage may have
    // destroyed it.
    if(applied)return tire.value<=target;
    return tire.value<=target||(tire.value===from&&!destroyed);
  });
}

// Runs one landing effect and confirms it by reading the vehicle back. A throw
// may leave the effect partly applied, so the GM is told to review before a
// retry. An effect that resolves without saving (a cancelled update) applied
// nothing, so the step stays not applied and a retry applies it once.
async function landingEffect(run,{saved,failed,unsaved}) {
  let result;
  try {result=await run();}
  catch(error) {throw new Error(`${failed} (${error?.message??error})`);}
  if(!saved())throw new Error(unsaved);
  return result;
}

// One write: the flight record, confirmed. Nothing else changes at takeoff.
export async function recordJumpTakeoff(actor,payload,local,state) {
  const record={...planJumpTakeoff(actor,payload,local,state),id:foundry.utils.randomID()};
  await writeFlight(actor,{"system.turnState.airborne":record},saved=>sameJSON(saved,record),"The takeoff was not saved; the vehicle is not in flight. Try again.");
  const landing=record.expectedLanding;
  return `${actor.name}: takes off from a ${record.angle} degree ramp at ${record.speed} mph for ${record.feet} ft (${record.inches}") of flight, ending in turn ${landing.turn}, phase ${landing.phase}. Until the GM resolves the landing it moves only straight, cannot change speed or jump again, and its weapon fire takes -2.`;
}

// A flight move writes the new progress, confirms it, then moves the counter.
// Whether or not the counter update throws, the counter's saved position then
// decides the outcome:
// - at the intended position: the move succeeded
// - still at the original position: the previous progress is restored and
//   confirmed, so a retry is not granted extra movement
// - anywhere else (an adjusted or partial position): the progress keeps the
//   full move, so a retry is not granted extra movement either, and the
//   command fails with the saved position for the GM to reconcile
export async function moveInFlight(actor,airborne,{saveProgress,restoreProgress,moveToken,readToken,original,intended,progressSaved}) {
  // The restore must bring back both the flight record and the movement spent.
  const restorable=turnState=>({airborne:turnState?.airborne,spent:turnState?.spent,phase:turnState?.phase});
  const prior=structuredClone(restorable(actor.system.turnState));
  // The caller confirms the whole progress write (flight distance, movement
  // spent and phase); by default only the flight distance.
  const progressed=record=>record?.flownInches===airborne.flownInches&&(!progressSaved||progressSaved(actor.system.turnState));
  // Judged by read-back: progress saved before the write threw still counts,
  // and the counter then moves to match it.
  const progress=await confirmedWrite(saveProgress,()=>progressed(actor.system.turnState?.airborne));
  if(!progress.saved) {
    const reason=progress.error?` (${progress.error?.message??progress.error})`:"";
    // A partial write (some fields saved, others not) is put back first.
    if(!sameJSON(restorable(actor.system.turnState),prior)) {
      try{await restoreProgress();}catch{}
      if(!sameJSON(restorable(actor.system.turnState),prior))throw new Error(`The flight progress was only partly saved${reason} and could not be restored; the counter was not moved. Review this vehicle's flight before continuing.`);
    }
    throw new Error(`The flight progress was not saved; the counter was not moved. Try again.${reason}`);
  }
  if(progress.error)console.warn("ballistic-asphalt | flight progress saved with an error",progress.error);
  let failure=null;
  try {await moveToken();}
  catch(error) {failure=error?.message??String(error);}
  const at=readToken();
  // Whole snapshots (position, size, rotation, level, elevation), as evening-out compares them.
  const same=sameSnapshot;
  if(same(at,intended))return;
  const reason=failure??"the counter update was not saved as requested";
  if(!same(at,original))throw Object.assign(new Error(`The counter was saved at x ${at.x}, y ${at.y}, rotation ${at.rotation} instead of x ${intended.x}, y ${intended.y}, rotation ${intended.rotation} (${reason}). The flight progress counts the full move; the GM should reconcile the counter's position before continuing.`),{adjusted:true});
  try {await restoreProgress();}catch {}
  if(!sameJSON(restorable(actor.system.turnState),prior))throw new Error(`The counter did not move (${reason}), and the flight progress could not be restored. Review this vehicle's flight before continuing.`);
  throw new Error(`The counter did not move (${reason}); the flight progress was restored. Try the move again.`);
}

// A recorded landing runs in steps: roll and save every tire check, apply the
// tire damage and mark it applied, then apply the hazard and remove the flight
// record. The record (with its saved rolls and applied steps) stays until the
// last step succeeds, so a retry after a failure resumes the remaining steps
// with the same rolls and never falls back to the unrecorded shortcut.
export async function resolveJumpLanding(actor,payload,state,{roll,updateTires,applyControl,heading}) {
  const plan=planJumpLanding(actor,payload);
  let landing=plan.airborne?.landing??null;
  const resumed=Boolean(landing);
  if(!landing) {
    const rolled=[];
    for(const tire of plan.tires)rolled.push(eligible(tire)?{...tire,roll:(await roll("1d6")).total}:tire);
    const result=jumpLanding({distanceFeet:plan.launch.feet,slope:plan.slope,tires:rolled});
    // Each tire's target DP is saved with the rolls, so the damage step can be
    // repeated safely after an interruption.
    landing={slope:plan.slope,difficulty:result.difficulty,totalTireDamage:result.totalTireDamage,tireChecks:result.tireChecks.map(({id,eligible,exemptReason,roll,damage})=>({id,eligible,exemptReason,roll,damage})),from:plan.tires.map(tire=>tire.value),targets:plan.tires.map((tire,index)=>Math.max(0,tire.value-result.tireChecks[index].damage)),applied:[]};
    if(plan.airborne) {
      const saved=landing;
      await writeFlight(actor,{"system.turnState.airborne.landing":saved},record=>sameJSON(record?.landing,saved),"The landing rolls were not saved; no landing effect was applied. Try again.");
    }
  }
  const recorded=Boolean(plan.airborne);
  let applied=[...landing.applied];
  const lines=[`${actor.name}: ${resumed?"resuming the ":""}jump landing from a ${plan.angle} degree ramp at ${plan.speed} mph, ${plan.launch.feet} ft (${plan.launch.inches}") of flight, ${landing.slope} landing`];
  const checks=landing.tireChecks.map(check=>{
    const label=actor.system.tires[check.id]?.label??`Tire ${check.id+1}`;
    return check.eligible?`${label} 1d6 ${check.roll}${check.damage?", 1 damage":", no damage"}`:`${label} exempt (${check.exemptReason??"not eligible"})`;
  });
  if(checks.length)lines.push(`tire checks: ${checks.join(", ")}`);
  if(applied.includes("tires"))lines.push("tire damage already applied");
  else if(landing.totalTireDamage) {
    // Each damaged tire is set to its saved target DP (never raised), so
    // applying the step again after an interruption cannot damage it twice.
    const goals=landing.tireChecks.map((check,index)=>check.damage?landing.targets[index]:null);
    const tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire}));
    goals.forEach((goal,index)=>{if(goal!==null)tires[index].value=Math.min(tires[index].value,goal);});
    // Tire-loss consequences can lower a tire further, never raise it.
    const tiresSaved=()=>goals.every((goal,index)=>goal===null||actor.system.tires[index]?.value<=goal);
    if(tiresSaved())lines.push("tire damage already applied");
    else lines.push(...await landingEffect(()=>updateTires(actor,tires,state,heading),{saved:tiresSaved,
      failed:"Landing tire damage failed and may be partly applied; review the tires. Resolving the landing again sets them to their saved targets without damaging them twice.",
      unsaved:recorded?"Landing tire damage was not saved; nothing was applied. Resolve the landing again to apply it with the saved rolls.":"Landing tire damage was not saved; review the tires."}));
    if(recorded) {
      applied=[...applied,"tires"];
      await writeFlight(actor,{"system.turnState.airborne.landing.applied":applied},record=>record?.landing?.applied?.includes("tires"),"Landing tire damage was applied, but its progress was not saved. Resolving the landing again will not damage the tires twice.");
    }
  }
  // Hazards use Crash Table 2 (Classic p. 10), checked at the recorded takeoff
  // speed. A slope-reduced D0 landing is still checked like the existing GM
  // hazard command, without adding difficulty. A recorded landing marks the
  // hazard attempted before rolling it, so it is never rolled twice: if it
  // fails without changing anything the mark is removed for a clean retry;
  // if it may be partly applied, a retry only removes the flight record.
  if(applied.includes("hazard"))lines.push("landing hazard already attempted, not rolled again (the GM reviews handling and any crash if it was interrupted)");
  else {
    const before={handling:actor.system.handling,crash:JSON.stringify(actor.system.turnState?.crash??null)};
    const unchanged=()=>actor.system.handling===before.handling&&JSON.stringify(actor.system.turnState?.crash??null)===before.crash;
    if(recorded)await writeFlight(actor,{"system.turnState.airborne.landing.applied":[...applied,"hazard"]},record=>record?.landing?.applied?.includes("hazard"),"The landing hazard could not be marked as attempted; it was not rolled. Try again.");
    const control={};
    // Accepted only once the control check reached its write (it marks
    // `writing`): a crash roll that throws earlier is never taken as done.
    const hazardSaved=()=>control.writing===true&&control.handling!==undefined&&actor.system.handling===control.handling&&(!control.crash||(actor.system.turnState?.crash?.kind===control.crash.kind&&actor.system.turnState.crash.total===control.crash.total));
    let hazard,error=null;
    try{hazard=await applyControl(actor,landing.difficulty,2,state,heading,{result:control,speed:plan.speed});}catch(caught){error=caught;}
    if(!hazardSaved()) {
      const reason=error?` (${error?.message??error})`:"";
      if(unchanged()) {
        if(recorded)await writeFlight(actor,{"system.turnState.airborne.landing.applied":applied},record=>!record?.landing?.applied?.includes("hazard"),`The landing hazard did not apply${reason}, but its attempt mark could not be removed; the GM reviews the flight.`);
        throw new Error(error?`The landing hazard failed before changing anything${reason}. ${recorded?"Resolve the landing again to finish it.":"Review handling."}`:(recorded?"The landing hazard was not saved; nothing from it was applied. Resolve the landing again to finish it.":"The landing hazard was not saved; review handling."));
      }
      throw new Error(`The landing hazard ${error?`failed${reason}`:"was not saved as checked"} and may be partly applied; review handling and any crash.${recorded?" It will not be rolled again: resolving the landing again only ends the flight.":""}`);
    }
    if(error)console.warn("ballistic-asphalt | landing hazard saved with an error",error);
    lines.push(`landing hazard D${landing.difficulty}: ${hazard??"applied"}`);
  }
  if(recorded)await writeFlight(actor,{"system.turnState.airborne":null},record=>record==null,"The landing was applied, but the flight record was not removed. Resolving the landing again only removes it; nothing is applied twice.");
  return lines.join("; ");
}
