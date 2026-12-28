// SPDX-License-Identifier: GPL-3.0-only
// GM-adjudicated jumps (Classic pp. 15-16). The GM records the takeoff when
// the counter reaches the ramp's edge; the vehicle then flies straight for the
// jump distance, and the GM resolves the landing: one 1d6 check per eligible
// tire, then the landing hazard. Without a recorded takeoff, the GM can still
// position the counter at the landing point and resolve the landing directly.
// A landing is worked out whole from the facts it reads and its dice, saved
// with them in the flight record, then applied in one update that also
// removes the record (the record's removal marks the landing done).
import {jumpLanding,LANDING_SLOPES} from "../rules/jumping.mjs";
import {airborneRemaining,flightAtSpeed,flightComplete,flightEnd,jumpTakeoff,readAirborne,requireLaunch} from "../rules/airborne.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {readFalling} from "../rules/falls.mjs";
// The shared write-then-read-back helper (also used by evening-out).
import {confirmedWrite,sameSnapshot} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";

// Read-only admission, safe to run before any derived handling refresh.
export function jumpLandingInputs(payload={}) {
  const angle=finite(payload.angle,"Takeoff ramp angle",{min:0,max:90});
  const slope=choice(payload.slope??"level",LANDING_SLOPES,"landing slope");
  return {angle,slope};
}

// The takeoff angle: the one the GM entered, else the ramp marker under the
// counter (rampAtPoint). Ramps of different angles there, or none, need an
// entered angle.
export const angleEntered=payload=>payload.angle!==undefined&&payload.angle!==null&&payload.angle!=="";
export function takeoffAngle(payload,ramp) {
  if(angleEntered(payload))return {angle:finite(payload.angle,"Takeoff ramp angle",{min:0,max:90}),ramp:null};
  if(ramp?.conflict)throw new Error(`The counter is on ramp markers of different angles (${ramp.regions.map(region=>`${region.name}: ${region.angle} degrees`).join(", ")}); enter the takeoff angle.`);
  if(ramp?.angle==null)throw new Error("Enter the takeoff ramp angle, or place the counter's centre on a ramp marker (a terrain Region of kind Ramp).");
  return {angle:ramp.angle,ramp:ramp.regions.map(region=>region.name).join(", ")};
}

// Read-only takeoff admission. Movement still left in the takeoff phase
// begins the flight.
export function planJumpTakeoff(actor,payload,local,state,ramp=null) {
  const ruleset=activeRuleset(state);
  if(readAirborne(actor.system.turnState?.airborne,{ruleset}))throw new Error("This vehicle is already in flight; it cannot start another jump.");
  if(readFalling(actor.system.turnState?.falling,{ruleset}))throw new Error("This vehicle is falling; resolve the fall impact before recording a takeoff.");
  if(local.special||local.crash)throw new Error("Resolve the pending special maneuver or crash before recording a takeoff.");
  const {angle}=takeoffAngle(payload,ramp);
  return jumpTakeoff({speed:actor.system.speed,angle,at:{turn:state.turn,phase:state.phase},spent:local.spent??0,ruleset});
}

// The tires as the landing checks them, from the facts it read.
// A landing does not hurt solid tires, or plastic-core ones (Compendium 1990 p. 9).
const tireEntries=facts=>facts.tires.map((tire,index)=>{
  const type=Array.isArray(facts.tire)?facts.tire[index]:facts.tire;
  return {id:index,corner:tire.corner??null,value:tire.value,solid:type==="solid"||type==="plasticCore",wheelLost:Boolean(tire.wheelLost),missing:Boolean(tire.missing)};
});

// With a recorded flight, the landing uses the saved takeoff angle and speed
// and waits until the full jump distance has been moved. Without one, the
// takeoff speed is the vehicle's current speed: an airborne vehicle cannot
// accelerate or decelerate, so it lands at the speed it launched.
// A flight's unique id; records saved before ids existed fall back to the takeoff phase.
export const flightKey=record=>record?.id??(record?.takeoff?`${record.takeoff.turn}:${record.takeoff.phase}`:null);
export function planJumpLanding(actor,payload,state=null) {
  // A hit in the air changes where the jump ends (flightAtSpeed); settleFlightReach saves that before a landing.
  const ruleset=state?activeRuleset(state):worldRuleset();
  const saved=readAirborne(actor.system.turnState?.airborne,{ruleset}),airborne=saved?flightAtSpeed(saved,actor.system.speed):null;
  // A request made for a recorded flight names it, so a repeated request
  // after that flight has landed never runs the unrecorded shortcut.
  if(payload.flight!==undefined&&payload.flight!==null&&(!airborne||flightKey(airborne)!==payload.flight))throw new Error("This landing request is for a flight that has already landed or been replaced; refresh the sheet.");
  if(airborne) {
    if(!flightComplete(airborne))throw new Error(`The vehicle is still in flight: ${airborneRemaining(airborne)}" of its ${flightEnd(airborne)}" jump remain.`);
    // A landing already rolled keeps its slope.
    const slope=airborne.landing?.slope??choice(payload.slope??"level",LANDING_SLOPES,"landing slope");
    const launch=requireLaunch({speed:airborne.speed,angle:airborne.angle});
    return {angle:airborne.angle,slope,speed:airborne.speed,launch,airborne};
  }
  const {angle,slope}=jumpLandingInputs(payload);
  const speed=Math.abs(actor.system.speed);
  const launch=requireLaunch({speed,angle});
  return {angle,slope,speed,launch,airborne:null};
}

// Saves where a jump now ends after a hit in the air, so the saved record agrees with the landing made from it.
export async function settleFlightReach(actor,state=null) {
  const saved=readAirborne(actor.system.turnState?.airborne,{ruleset:state?activeRuleset(state):worldRuleset()}),next=saved?flightAtSpeed(saved,actor.system.speed):null;
  if(!saved||next===saved||saved.landing)return;
  // With where on its arc the hit came (reachFrom, reachArc), when the arc is known, so its height stays known.
  const arc=next.reachFrom===undefined?{}:{reachFrom:next.reachFrom,reachArc:next.reachArc};
  await writeFlight(actor,Object.fromEntries(Object.entries({reach:next.reach,reachSpeed:next.reachSpeed,...arc}).map(([key,value])=>[`system.turnState.airborne.${key}`,value])),record=>record?.reach===next.reach&&record?.reachSpeed===next.reachSpeed&&Object.entries(arc).every(([key,value])=>record?.[key]===value),"The jump's new length after its hit in the air was not saved; nothing was applied. Try again.");
}

const eligible=tire=>!tire.solid&&!tire.wheelLost&&!tire.missing&&tire.value>0;

// A flight-record write is judged by reading the record back. A write that
// saved and then threw counts as saved (so a retry never repeats what it
// recorded); a rejected or unsaved write reports the message, which says what
// was already applied.
export async function writeFlight(actor,update,saved,message) {
  const result=await confirmedWrite(()=>actor.update(update),()=>saved(actor.system.turnState?.airborne));
  if(!result.saved)throw new Error(result.error?`${message} (${result.error?.message??result.error})`:message);
  if(result.error)console.warn("ballistic-asphalt | flight record saved with an error",result.error);
}

// One write: the flight record, confirmed. Nothing else changes at takeoff.
// counter: the uuid of the counter taking off; its moves alone fly this flight.
// ramp: the ramp marker under the counter (rampAtPoint), read when no angle is entered.
export async function recordJumpTakeoff(actor,payload,local,state,counter=null,ramp=null) {
  const marker=takeoffAngle(payload,ramp).ramp;
  const record={...planJumpTakeoff(actor,payload,local,state,ramp),id:foundry.utils.randomID(),...(counter?{counter}:{})},expected=JSON.parse(JSON.stringify(record));
  try{await writeFlight(actor,{"system.turnState.airborne":record},saved=>sameFacts(saved??null,expected),"The takeoff was not saved; the vehicle is not in flight. Try again.");}
  catch(error) {
    // A record saved other than requested is removed, or reported.
    if(actor.system.turnState?.airborne==null)throw error;
    try{await actor.update({"system.turnState.airborne":null});}catch{}
    if(actor.system.turnState?.airborne==null)throw new Error("The takeoff was saved other than requested and has been removed again; the vehicle is not in flight. Try again.");
    throw new Error("A takeoff record other than the one requested is saved and could not be removed; the GM reviews this vehicle's flight before anything moves.");
  }
  const landing=expected.expectedLanding;
  return `${actor.name}: takes off from a ${record.angle} degree ramp${marker?` (ramp marker ${marker})`:""} at ${record.speed} mph for ${record.feet} ft (${record.inches}") of flight, ending in turn ${landing.turn}, phase ${landing.phase}. Until the GM resolves the landing it moves only straight, cannot change speed or jump again, and its weapon fire takes -2.`;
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
  // The whole intended record (launch data and id too), compared with a copy taken before the write.
  const intendedFlight=JSON.parse(JSON.stringify(airborne));
  const progressed=record=>sameFacts(record??null,intendedFlight)&&(!progressSaved||progressSaved(actor.system.turnState));
  // Judged by read-back: progress saved before the write threw still counts,
  // and the counter then moves to match it.
  const progress=await confirmedWrite(saveProgress,()=>progressed(actor.system.turnState?.airborne));
  if(!progress.saved) {
    const reason=progress.error?` (${progress.error?.message??progress.error})`:"";
    // A partial write (some fields saved, others not) is put back first.
    if(!sameFacts(restorable(actor.system.turnState),prior)) {
      try{await restoreProgress();}catch{}
      if(!sameFacts(restorable(actor.system.turnState),prior))throw new Error(`The flight progress was only partly saved${reason} and could not be restored; the counter was not moved. Review this vehicle's flight before continuing.`);
    }
    throw new Error(`The flight progress was not saved; the counter was not moved. Try again.${reason}`);
  }
  if(progress.error)console.warn("ballistic-asphalt | flight progress saved with an error",progress.error);
  let failure=null;
  try {await moveToken();}
  catch(error) {failure=error?.message??String(error);}
  const at=readToken();
  // Whole snapshots, as evening-out compares them.
  const same=sameSnapshot;
  if(same(at,intended))return;
  const reason=failure??"the counter update was not saved as requested";
  if(!same(at,original))throw Object.assign(new Error(`The counter was saved at x ${at.x}, y ${at.y}, rotation ${at.rotation} instead of x ${intended.x}, y ${intended.y}, rotation ${intended.rotation} (${reason}). The flight progress counts the full move; the GM should reconcile the counter's position before continuing.`),{adjusted:true});
  try {await restoreProgress();}catch {}
  if(!sameFacts(restorable(actor.system.turnState),prior))throw new Error(`The counter did not move (${reason}), and the flight progress could not be restored. Review this vehicle's flight before continuing.`);
  throw new Error(`The counter did not move (${reason}); the flight progress was restored. Try the move again.`);
}

const CHANGED="The vehicle changed since this landing was rolled; nothing was applied. The GM reviews the vehicle (tires, handling, crash, speed, driver and conditions) against the saved landing before resolving it again.";

// The landing's dice in rolling order: replayed from the saved landing on a
// retry (other dice stop it), otherwise rolled and kept for saving.
function landingDice(saved,roll) {
  const dice=saved?structuredClone(saved):[];let next=0;
  const recorded=async formula=>{
    if(next<dice.length){const kept=dice[next++];if(kept.formula!==formula)throw new Error(CHANGED);return {total:kept.total,dice:[...kept.dice]};}
    if(saved)throw new Error(CHANGED);
    const result=await roll(formula);dice.push({formula,total:result.total,dice:[...result.dice]});next++;return result;
  };
  recorded.kept=()=>{if(next!==dice.length)throw new Error(CHANGED);return dice;};
  return recorded;
}

// The whole landing from the facts and dice, without writing: each tire's
// 1d6, the tire damage and what losing a tire causes (Classic tire rules),
// then the landing hazard on Crash Table 2 (Classic p. 10) at the recorded
// takeoff speed. Each step reads the handling and crash the previous one left.
async function landingOutcome(actor,plan,facts,dice,rules) {
  const rolled=[];
  for(const tire of tireEntries(facts))rolled.push(eligible(tire)?{...tire,roll:(await dice("1d6")).total}:tire);
  const result=jumpLanding({distanceFeet:plan.launch.feet,slope:plan.slope,tires:rolled});
  // The landing uses the takeoff speed; the facts keep the current one.
  const update={},lines=[],now={...facts,speed:plan.speed},dropped=new Set(),items=[];let met=0,detachedCrash=null;
  const apply=(changes,crash=null)=>{Object.assign(update,changes);if("system.handling" in changes)now.handling=changes["system.handling"];if(crash&&crash.kind!=="hitchBreak")now.crash=crash;if(crash?.trailerLoose)detachedCrash=crash;};
  const checkSpill=async difficulty=>{const spill=await rules.spill?.(actor,difficulty,dice,dropped);if(spill?.changes?.length)items.push(...spill.changes);return spill?.summary??"";};
  const checks=result.tireChecks.map((check,index)=>{
    const label=facts.tires[index]?.label??`Tire ${index+1}`;
    return check.eligible?`${label} 1d6 ${check.roll}${check.damage?", 1 damage":", no damage"}`:`${label} exempt (${check.exemptReason??"not eligible"})`;
  });
  if(checks.length)lines.push(`tire checks: ${checks.join(", ")}`);
  if(result.totalTireDamage) {
    const tires=facts.tires.map((tire,index)=>({...tire,value:Math.max(0,tire.value-result.tireChecks[index].damage)}));
    const events=rules.tireEvents(actor,tires,facts);
    apply({"system.tires":tires,"system.handlingClass":facts.handlingClass+events.classChange,...(events.handlingLost?{"system.handling":-6}:{})});
    if(events.classChange||events.handlingLost)lines.push(`HC ${facts.handlingClass+events.classChange}; handling ${now.handling}`);
    // As for any tire loss, a crash or tire hazards apply to an encounter participant.
    if(facts.participant&&events.forcedCrash) {
      const crash=await rules.wheelLoss(now,dice);apply(crash.update,crash.saved);
      if(crash.crash?.trailerLoose)detachedCrash=crash.crash;
      lines.push(`wheel-loss crash 2d6 ${crash.crashRoll.total}, modified ${crash.crash.total}; next movement ${crash.crash.kind==="hitchBreak"?"hitch break":crash.saved?crash.saved.kind:now.crash?`${now.crash.kind} retained over ${crash.crash.kind}`:crash.crash.kind}`);
    } else if(facts.participant)for(const hazard of events.hazards){const control=await rules.control(now,hazard.difficulty,dice);met+=control.difficulty;apply(control.update,control.crash);lines.push(`${hazard.corner}: ${control.summary}${await checkSpill(control.difficulty)}`);}
  }
  const hazard=await rules.control({...now,speed:plan.speed},result.difficulty,dice);met+=hazard.difficulty;apply(hazard.update,hazard.crash);
  // The landing's hazards count against this phase's shots, as any other's do (Classic pp. 27-28).
  const kept=met&&rules.hazard?rules.hazard(actor,met):null;
  if(kept)update["system.turnState.hazard"]=new foundry.data.operators.ForcedReplacement(kept);
  lines.push(`landing hazard D${result.difficulty}: ${hazard.summary}${await checkSpill(hazard.difficulty)}`);
  // What each written path should read afterwards (the crash as saved, not its replacement wrapper).
  const expected={...update,...(update["system.turnState.crash"]?{"system.turnState.crash":now.crash}:{}),...(kept?{"system.turnState.hazard":kept}:{})};
  return {update,expected,items,lines,detachedCrash};
}

const readPath=(document,path)=>path.split(".").reduce((value,key)=>value?.[key],document);

// A recorded landing: the facts it reads and every die are saved in the
// flight record first, then the whole landing is one update that also
// removes the record. A retry replays the saved dice and stops for the GM if
// the facts changed; a removed record means the landing is done. A landing
// without a recorded takeoff is the same update without the record.
export async function resolveJumpLanding(actor,payload,state,rules) {
  const plan=planJumpLanding(actor,payload,state),saved=plan.airborne?.landing??null,recorded=Boolean(plan.airborne);
  // The flight this landing is for (none for the shortcut), checked again before each write.
  const flightNow=()=>{const value=actor.system.turnState?.airborne;if(value==null)return null;const {landing:_,...rest}=value;return JSON.parse(JSON.stringify(rest));};
  const flight=flightNow(),sameFlight=()=>{if(!sameFacts(flightNow(),flight))throw new Error("The flight changed during the landing (it was replaced, landed or removed); nothing was applied. Refresh the sheet.");};
  await rules.refresh(actor);
  const facts=rules.facts(actor);
  if(saved&&!sameFacts(saved.facts,facts))throw new Error(CHANGED);
  const dice=landingDice(saved?.dice,rules.roll),outcome=await landingOutcome(actor,plan,facts,dice,rules),kept=dice.kept();
  sameFlight();
  // Another request may have saved rolls for this flight meanwhile: they are never overwritten.
  if(recorded&&!sameFacts(actor.system.turnState?.airborne?.landing??null,saved??null))throw new Error("Another request saved this flight's landing meanwhile; nothing was applied. Resolve the landing again.");
  // Checked before the rolls are saved, too.
  if(!sameFacts(rules.facts(actor),facts))throw new Error(CHANGED);
  if(recorded&&!saved) {
    // Compared with a copy taken before the write.
    const landing={slope:plan.slope,dice:kept,facts},expected=JSON.parse(JSON.stringify(landing));
    try{await writeFlight(actor,{"system.turnState.airborne.landing":landing},record=>sameFacts(record?.landing??null,expected),"The landing rolls were not saved; no landing effect was applied. Try again.");}
    catch(error) {
      // Rolls saved other than rolled are removed, so a retry never replays them.
      if(actor.system.turnState?.airborne?.landing===undefined)throw error;
      try{await actor.update({"system.turnState.airborne":new foundry.data.operators.ForcedReplacement(JSON.parse(JSON.stringify(flight)))});}catch{}
      if(actor.system.turnState?.airborne?.landing===undefined&&sameFacts(flightNow(),flight))throw new Error("The landing rolls were saved other than rolled and have been removed again; no landing effect was applied. Try again.");
      throw new Error("Landing rolls other than those rolled are saved and could not be removed; no landing effect was applied. The GM reviews this vehicle's saved landing rolls before the landing is resolved, since a retry replays them.");
    }
  }
  // Read again after any wait: the landing applies only to the vehicle it was worked out for.
  if(!sameFacts(rules.facts(actor),facts))throw new Error(CHANGED);
  sameFlight();
  if(recorded&&!sameFacts(actor.system.turnState?.airborne?.landing??null,saved??{slope:plan.slope,dice:kept,facts}))throw new Error("The saved landing changed during the landing; nothing was applied. Refresh the sheet.");
  const expected=JSON.parse(JSON.stringify(outcome.expected)),items=outcome.items??[];
  const written=()=>Object.entries(expected).every(([path,value])=>sameFacts(readPath(actor,path)??null,value??null))&&items.every(change=>actor.items.get(change._id)?.system.dropped===true);
  const update={...outcome.update,...(items.length?{items:items.map(change=>({...change}))}:{}),...(recorded?{"system.turnState.airborne":null}:{})};
  // Every written path's value before the write: unchanged everywhere means nothing was applied.
  const before=Object.fromEntries(Object.keys(update).filter(path=>path!=="items").map(path=>[path,JSON.parse(JSON.stringify(readPath(actor,path)??null))]));
  const beforeItems=items.map(change=>[change._id,Boolean(actor.items.get(change._id)?.system.dropped)]);
  const unchanged=()=>Object.entries(before).every(([path,value])=>sameFacts(readPath(actor,path)??null,value))&&beforeItems.every(([id,was])=>Boolean(actor.items.get(id)?.system.dropped)===was);
  let error=null;
  // A no-op unrecorded landing is not written (Foundry reads it as cancelled).
  if(recorded||!written()){try{await actor.update(update);}catch(caught){error=caught;}}
  const reason=error?` (${error?.message??error})`:"";
  const landed=written()&&(!recorded||actor.system.turnState?.airborne==null);
  if(!landed) {
    if(recorded&&actor.system.turnState?.airborne==null)throw new Error(`The flight record was removed, but the landing effects were not all saved${reason}; review the tires, handling and any crash.`);
    if(unchanged())throw new Error(`The landing was not saved${reason}; nothing was applied. ${recorded?"Resolve the landing again; it uses the saved rolls.":"Resolve the landing again."}`);
    throw new Error(`The landing was only partly saved${reason}; review the tires, handling and any crash.${recorded?" The flight record keeps its saved rolls; resolving again stops until the vehicle matches them.":""}`);
  }
  if(error)console.warn("ballistic-asphalt | landing saved with an error",error);
  const lines=[`${actor.name}: ${saved?"resuming the ":""}jump landing from a ${plan.angle} degree ramp at ${plan.speed} mph, ${plan.launch.feet} ft (${plan.launch.inches}") of flight, ${plan.slope} landing`,...outcome.lines];
  if(outcome.detachedCrash&&rules.detachTrailer) {
    lines.push(...await rules.detachTrailer(actor,outcome.detachedCrash,facts.heading));
  }
  try{await rules.refresh(actor);}catch(caught){lines.push(`the landing is saved, but refreshing handling equipment failed (${caught?.message??caught}); refresh the vehicle before play`);}
  return lines.join("; ");
}
