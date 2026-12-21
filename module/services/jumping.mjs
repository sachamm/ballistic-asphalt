// SPDX-License-Identifier: GPL-3.0-only
// GM-adjudicated jumps (Classic pp. 15-16). The GM records the takeoff when
// the counter reaches the ramp's edge; the vehicle then flies straight for the
// jump distance, and the GM resolves the landing: one 1d6 check per eligible
// tire, then the landing hazard. Without a recorded takeoff, the GM can still
// position the counter at the landing point and resolve the landing directly.
import {jumpLanding,LANDING_SLOPES} from "../rules/jumping.mjs";
import {airborneRemaining,flightComplete,jumpTakeoff,readAirborne,requireLaunch} from "../rules/airborne.mjs";
import {finite,choice} from "../rules/validation.mjs";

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
export function planJumpLanding(actor,payload) {
  const airborne=readAirborne(actor.system.turnState?.airborne);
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

// Makes a write, then decides what happened by reading back, whether or not
// the call threw: a write can be saved and still reject, or resolve without
// saving. The same helper as evening-out's (PR #159), copied minimally until
// both have merged; they should then be unified.
export async function confirmedWrite(write,isSaved) {
  let error=null;
  try{await write();}catch(caught){error=caught;}
  return {saved:Boolean(isSaved()),error};
}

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
    const tire=tires[index],destroyed=tire.wheelLost||tire.missing||tire.value===0;
    if(tire.solid)return !check.eligible&&check.exemptReason==="solid";
    if(!check.eligible)return check.exemptReason==="destroyed"&&destroyed;
    // An eligible check: before the damage step the tire must still be
    // eligible; afterwards its own damage may have destroyed it.
    return applied||!destroyed;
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
  const record=planJumpTakeoff(actor,payload,local,state);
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
export async function moveInFlight(actor,airborne,{saveProgress,restoreProgress,moveToken,readToken,original,intended}) {
  // The restore must bring back both the flight record and the movement spent.
  const restorable=turnState=>({airborne:turnState?.airborne,spent:turnState?.spent,phase:turnState?.phase});
  const prior=structuredClone(restorable(actor.system.turnState));
  const progressed=record=>record?.flownInches===airborne.flownInches;
  // Judged by read-back: progress saved before the write threw still counts,
  // and the counter then moves to match it.
  const progress=await confirmedWrite(saveProgress,()=>progressed(actor.system.turnState?.airborne));
  if(!progress.saved)throw new Error(`The flight progress was not saved; the counter was not moved. Try again.${progress.error?` (${progress.error?.message??progress.error})`:""}`);
  if(progress.error)console.warn("ballistic-asphalt | flight progress saved with an error",progress.error);
  let failure=null;
  try {await moveToken();}
  catch(error) {failure=error?.message??String(error);}
  const at=readToken();
  const same=(first,second)=>["x","y","rotation"].every(key=>first[key]===second[key]);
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
    landing={slope:plan.slope,difficulty:result.difficulty,totalTireDamage:result.totalTireDamage,tireChecks:result.tireChecks.map(({id,eligible,exemptReason,roll,damage})=>({id,eligible,exemptReason,roll,damage})),applied:[]};
    if(plan.airborne) {
      const saved=landing;
      await writeFlight(actor,{"system.turnState.airborne.landing":saved},record=>sameJSON(record?.landing,saved),"The landing rolls were not saved; no landing effect was applied. Try again.");
    }
  }
  const recorded=Boolean(plan.airborne);
  const lines=[`${actor.name}: ${resumed?"resuming the ":""}jump landing from a ${plan.angle} degree ramp at ${plan.speed} mph, ${plan.launch.feet} ft (${plan.launch.inches}") of flight, ${landing.slope} landing`];
  const checks=landing.tireChecks.map(check=>{
    const label=actor.system.tires[check.id]?.label??`Tire ${check.id+1}`;
    return check.eligible?`${label} 1d6 ${check.roll}${check.damage?", 1 damage":", no damage"}`:`${label} exempt (${check.exemptReason??"not eligible"})`;
  });
  if(checks.length)lines.push(`tire checks: ${checks.join(", ")}`);
  if(landing.applied.includes("tires"))lines.push("tire damage already applied");
  else if(landing.totalTireDamage) {
    const tires=actor.system.tires.map(tire=>({...tire.toObject?.()??tire}));
    for(const check of landing.tireChecks)if(check.damage)tires[check.id].value=Math.max(0,tires[check.id].value-check.damage);
    // Tire-loss consequences can lower a tire further, never raise it.
    const tiresSaved=()=>landing.tireChecks.every(check=>!check.damage||actor.system.tires[check.id]?.value<=tires[check.id].value);
    lines.push(...await landingEffect(()=>updateTires(actor,tires,state,heading),{saved:tiresSaved,
      failed:"Landing tire damage failed and may be partly applied; review the tires before retrying the landing.",
      unsaved:recorded?"Landing tire damage was not saved; nothing was applied. Resolve the landing again to apply it with the saved rolls.":"Landing tire damage was not saved; review the tires."}));
    if(recorded)await writeFlight(actor,{"system.turnState.airborne.landing.applied":["tires"]},record=>record?.landing?.applied?.includes("tires"),"Landing tire damage was applied, but its progress was not saved. Review the tires before retrying the landing, which would apply it again.");
  }
  // Hazards use Crash Table 2 (Classic p. 10). A slope-reduced D0 landing is
  // still checked like the existing GM hazard command, without adding difficulty.
  const control={};
  const hazardSaved=()=>actor.system.handling===control.handling&&(!control.crash||(actor.system.turnState?.crash?.kind===control.crash.kind&&actor.system.turnState.crash.total===control.crash.total));
  const hazard=await landingEffect(()=>applyControl(actor,landing.difficulty,2,state,heading,{result:control}),{saved:hazardSaved,
    failed:"The landing hazard failed and may be partly applied; review handling and any crash before retrying the landing.",
    unsaved:recorded?"The landing hazard was not saved; nothing from it was applied. Resolve the landing again to finish it.":"The landing hazard was not saved; review handling."});
  lines.push(`landing hazard D${landing.difficulty}: ${hazard}`);
  if(recorded)await writeFlight(actor,{"system.turnState.airborne":null},record=>record==null,"The landing was applied, but the flight record was not removed. Review the vehicle before retrying the landing, which would apply the hazard again.");
  return lines.join("; ");
}
