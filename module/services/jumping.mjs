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
    if(airborne.landing&&airborne.landing.tireChecks.length!==actor.system.tires.length)throw new Error("The vehicle's tires changed since the landing was rolled; review the saved landing record.");
    return {angle:airborne.angle,slope,speed:airborne.speed,launch,tires:tireEntries(actor),airborne};
  }
  const {angle,slope}=jumpLandingInputs(payload);
  const speed=Math.abs(actor.system.speed);
  const launch=requireLaunch({speed,angle});
  return {angle,slope,speed,launch,tires:tireEntries(actor),airborne:null};
}

const eligible=tire=>!tire.solid&&!tire.wheelLost&&!tire.missing&&tire.value>0;
const sameJSON=(first,second)=>JSON.stringify(first)===JSON.stringify(second);

// A flight-record write is confirmed by reading the record back: a hook can
// cancel update() so that it resolves without saving. Both a rejected and an
// unsaved write report the same message, which says what was already applied.
export async function writeFlight(actor,update,saved,message) {
  try {await actor.update(update);}
  catch(error) {throw new Error(`${message} (${error?.message??error})`);}
  if(!saved(actor.system.turnState?.airborne))throw new Error(message);
}

// Runs one landing effect. If it fails, the step is still recorded as not
// applied, so the GM is told it may be partly applied before a retry.
async function landingEffect(run,message) {
  try {return await run();}
  catch(error) {throw new Error(`${message} (${error?.message??error})`);}
}

// One write: the flight record, confirmed. Nothing else changes at takeoff.
export async function recordJumpTakeoff(actor,payload,local,state) {
  const record=planJumpTakeoff(actor,payload,local,state);
  await writeFlight(actor,{"system.turnState.airborne":record},saved=>sameJSON(saved,record),"The takeoff was not saved; the vehicle is not in flight. Try again.");
  const landing=record.expectedLanding;
  return `${actor.name}: takes off from a ${record.angle} degree ramp at ${record.speed} mph for ${record.feet} ft (${record.inches}") of flight, ending in turn ${landing.turn}, phase ${landing.phase}. Until the GM resolves the landing it moves only straight, cannot change speed or jump again, and its weapon fire takes -2.`;
}

// A flight move writes the new progress, confirms it, then moves the counter
// and confirms that. If the counter does not move, the previous progress is
// restored and confirmed, so the record never counts distance the counter did
// not travel, and a cancelled progress write never lets the counter move.
export async function moveInFlight(actor,airborne,{saveProgress,restoreProgress,moveToken,tokenMoved}) {
  const prior=structuredClone(actor.system.turnState?.airborne);
  const progressed=record=>record?.flownInches===airborne.flownInches;
  try {await saveProgress();}
  catch(error) {throw new Error(`The flight progress was not saved; the counter was not moved. Try again. (${error?.message??error})`);}
  if(!progressed(actor.system.turnState?.airborne))throw new Error("The flight progress was not saved; the counter was not moved. Try again.");
  let failure=null;
  try {await moveToken();if(!tokenMoved())failure="the counter update was not saved";}
  catch(error) {failure=error?.message??String(error);}
  if(!failure)return;
  try {await restoreProgress();}catch {}
  if(!sameJSON(actor.system.turnState?.airborne,prior))throw new Error(`The counter did not move (${failure}), and the flight progress could not be restored. Review this vehicle's flight before continuing.`);
  throw new Error(`The counter did not move (${failure}); the flight progress was restored. Try the move again.`);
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
    const apply=()=>updateTires(actor,tires,state,heading);
    lines.push(...(recorded?await landingEffect(apply,"Landing tire damage failed and may be partly applied; review the tires before retrying the landing."):await apply()));
    if(recorded)await writeFlight(actor,{"system.turnState.airborne.landing.applied":["tires"]},record=>record?.landing?.applied?.includes("tires"),"Landing tire damage was applied, but its progress was not saved. Review the tires before retrying the landing, which would apply it again.");
  }
  // Hazards use Crash Table 2 (Classic p. 10). A slope-reduced D0 landing is
  // still checked like the existing GM hazard command, without adding difficulty.
  const hazard=()=>applyControl(actor,landing.difficulty,2,state,heading);
  lines.push(`landing hazard D${landing.difficulty}: ${recorded?await landingEffect(hazard,"The landing hazard failed and may be partly applied; review handling and any crash before retrying the landing."):await hazard()}`);
  if(recorded)await writeFlight(actor,{"system.turnState.airborne":null},record=>record==null,"The landing was applied, but the flight record was not removed. Review the vehicle before retrying the landing, which would apply the hazard again.");
  return lines.join("; ");
}
