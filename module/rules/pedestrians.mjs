// SPDX-License-Identifier: GPL-3.0-only
import {characterSkill} from "./characters.mjs";
import {movementSchedule} from "./movement.mjs";
import {finite,choice} from "./validation.mjs";
import {phaseStamp} from "./hazards.mjs";
import {conscious,controlsAvailable,personalImpairment} from "./personal-effects.mjs";
import {personalSpeedPenalty} from "./personal-armor.mjs";
import {stairsBlockingFloor} from "./pedestrian-stairs.mjs";
import {carryingObstacle,carriedAllowance,OBSTACLE_CARRY_SPEED} from "./obstacle-carrying.mjs";
import {climbing,climbingRefusal} from "./pedestrian-water.mjs";
import {climbRecord,offGroundRefusal,partWayUp} from "./climbing.mjs";
import {inBunker,BUNKER_REFUSAL} from "./arena-walls.mjs";
import {lookAllows} from "./open-cover.mjs";
import {activeEscapeFlight} from "./escape-gear.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_PEDESTRIAN_SPRINT_PHASES,deluxePedestrianSchedule} from "./deluxe/movement.mjs";

export const PEDESTRIAN_PACES=["run","sprint","stationary","crawl","rest"];
export const pedestrianPhase=state=>`${state.id}:${state.turn}:${state.phase}`;
export const representedOnFoot=(system,participating=false)=>system.onFoot!==false&&(participating||Boolean(system.pedestrian?.encounter));
// A pedestrian is in rubble when the GM set rubble cover, or when its square
// is in a rubble Region (`inRubble`) and the GM set no other cover; peeking
// and complete cover keep their own effect.
const inRubbleCover=(data,inRubble)=>{const cover=data.cover??"open";return cover==="rubble"||(cover==="open"&&inRubble);};
// Classic p. 37 and the to-hit table: fire at a pedestrian in rubble is at -4;
// prone in rubble, -5 (p. 38); prone in the open, -1. Melee is not fire
// (`fire: false`), so the standing -4 is left out there.
// Classic p. 27: someone wholly behind solid cover with their head up to fire is shot at at -6 in all, lying down or
// not (Sacha, 2026-12-25): -3 here on top of the -3 every pedestrian has. A melee strike at them keeps its -2.
// `found` is what cover found in open ground gives (rules/open-cover.mjs). It adds to lying prone, as rubble does, and
// counts only against fire and only where there is no other cover.
export function pedestrianTarget(system,{inRubble=false,fire=true,found=0}={}) {
  const data=system.pedestrian??{},cover=choice(data.cover??"open",["open","rubble","peeking","safe"],"pedestrian cover"),rubble=inRubbleCover(data,inRubble);
  const open=cover==="open"&&!rubble&&fire?found:0;
  return {blocked:cover==="safe",rubble,modifier:open+(cover==="peeking"?(fire?-3:-2):data.prone?(rubble?-5:-1):rubble&&fire?-4:0)};
}
// Classic p. 37: a pedestrian firing from rubble is braced (+1, the to-hit
// table's bonus for a pedestrian braced against a solid object).
export const rubbleBraced=(system,{inRubble=false}={})=>inRubbleCover(system.pedestrian??{},inRubble)?1:0;
export const restRequired=data=>Math.ceil((data.sprintPhases??0)/2);
export const resting=data=>(data.pace==="rest"&&(data.restPhases??0)<restRequired(data));
function runningSpeed(system,weightPenaltyMph,sprint,ruleset=CLASSIC_RULESET) {
  const skill=Math.max(0,characterSkill(system,"running"));
  const stunnedPenalty=isDeluxeRuleset(ruleset)&&personalImpairment(system).stunned?5:0;
  const speed=Math.min(25,12.5+2.5*skill+(sprint?5:0));
  return Math.max(0,speed-personalSpeedPenalty(system)-Math.max(0,weightPenaltyMph)-stunnedPenalty);
}
export const normalRunningSpeed=(system,{weightPenaltyMph=0,ruleset=CLASSIC_RULESET}={})=>runningSpeed(system,weightPenaltyMph,false,ruleset);
// Classic p. 23: a pedestrian carrying an obstacle moves one square per turn.
export function pedestrianSpeed(system,state=null,{weightPenaltyMph=0,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const flight=activeEscapeFlight(system,state);
  if(flight)return flight.speed??0;
  const speed=uncappedSpeed(system,{weightPenaltyMph,ruleset});
  return carryingObstacle(system)?Math.min(speed,OBSTACLE_CARRY_SPEED):speed;
}
function uncappedSpeed(system,{weightPenaltyMph=0,ruleset=CLASSIC_RULESET}={}) {
  const data=system.pedestrian??{};
  if(!conscious(system)||system.onFoot===false||system.personalOperation?.encounter||system.boarding?.encounter||stairsBlockingFloor(data)||["stationary","rest"].includes(data.pace))return 0;
  if(data.pace==="crawl")return data.prone?(personalImpairment(system).crawlOnly?7.5:5):0;
  if(personalImpairment(system).crawlOnly)return 0;
  if(data.prone)return 0;
  const speed=runningSpeed(system,weightPenaltyMph,data.pace==="sprint",ruleset);
  return data.pace==="sprint"?speed:Math.min(speed,data.speed??speed);
}
// Half speed in water over 1½ ft (Sacha's house rule, 2026-12-24, #278): the pace's speed is halved and rounded down
// to the chart's 2.5 mph steps, but never below 2.5 mph, so a slowed pedestrian always has a square in some phase.
export const halvedPedestrianSpeed=speed=>speed>0?Math.max(2.5,Math.floor(speed/5)*2.5):0;
export function pedestrianAllowance(system,state,{halved=false,swimSpeed=null,towing=false,weightPenaltyMph=0,rooftop=false,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  // Classic p. 37: a step through rubble is the whole turn's movement.
  if(system.pedestrian?.rubbleTurn===`${state.id}:${state.turn}`)return 0;
  const data=system.pedestrian??{},key=`${state.id}:${state.turn}`;
  // Someone who looked carefully for cover keeps to half or quarter speed for the turn (#15).
  const allowance=Math.min(uncappedAllowance(system,state,halved,swimSpeed,towing,weightPenaltyMph,{rooftop,ruleset}),pedestrianSpent(system,state)+lookAllows(data,key));
  if(!carryingObstacle(system))return allowance;
  return carriedAllowance(allowance,data.movementTurn===key?data.turnMoved??0:0,pedestrianSpent(system,state));
}
// Conditions that stop all pedestrian movement this phase, whatever the pace.
export function movementStopped(system,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const data=system.pedestrian??{},now=phaseStamp(state,ruleset);
  // A pedestrian in a bunker is out of the event (#12), so no movement waits on them.
  // Someone who ran into another person moves no more that turn (#15).
  return !conscious(system)||Boolean(activeEscapeFlight(system,state))||inBunker(system)||system.onFoot===false||data.stoppedTurn===`${state.id}:${state.turn}`||partWayUp(data,state)||Boolean(system.personalOperation?.encounter)||Boolean(system.boarding?.encounter)||Boolean(stairsBlockingFloor(data,state,{ruleset}))||resting(data)||data.standingUntil>now||system.lastFired===`${state.id}:${state.turn}`||climbing(data.ditchClimb,{encounter:state.id,now});
}
// Whether the pedestrian may take a step at its own pace this turn, ignoring
// the phase schedule (used for the fixed one-square rubble rate, p. 37).
export function pedestrianCanMove(system,state,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  if(movementStopped(system,state,{ruleset})||lookAllows(system.pedestrian,`${state.id}:${state.turn}`)<=0)return false;
  if(system.pedestrian?.pace==="crawl"&&!system.pedestrian?.prone)return false;
  return pedestrianSpeed(system,state,{ruleset})>0;
}
// Halved: a crawler's two squares (phases 2 and 4) become one, in phase 2; an irritant crawl at 7.5 mph becomes 2.5 mph.
// Swimming with swim fins (Compendium p. 47): up to 7.5 mph, capped at the character's declared land pace.
function uncappedAllowance(system,state,halved=false,swimSpeed=null,towing=false,weightPenaltyMph=0,{rooftop=false,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const data=system.pedestrian??{};
  if(movementStopped(system,state,{ruleset}))return 0;
  const speed=mph=>halved?halvedPedestrianSpeed(mph):mph;
  const own=pedestrianSpeed(system,null,{weightPenaltyMph,ruleset});
  if(isDeluxeRuleset(ruleset)) {
    if(data.pace==="crawl") {
      if(!own||!data.prone)return 0;
      if(swimSpeed>0&&!towing) {
        const crawlSpeed=personalImpairment(system).crawlOnly?speed(7.5):(halved?2.5:5);
        const effective=Math.min(swimSpeed,crawlSpeed);
        return effective>0?deluxePedestrianSchedule(effective)[state.phase-1]:0;
      }
      if(personalImpairment(system).crawlOnly)return deluxePedestrianSchedule(speed(7.5))[state.phase-1];
      return deluxePedestrianSchedule(0,{crawl:true,inWater:halved})[state.phase-1];
    }
    if(rooftop)return deluxePedestrianSchedule(speed(own),{rooftop:true})[state.phase-1];
    if(swimSpeed>0) {
      const landPace=pedestrianSpeed(system,null,{ruleset});
      const effective=towing&&landPace>0?swimSpeed:Math.min(swimSpeed,landPace);
      return effective>0?deluxePedestrianSchedule(effective)[state.phase-1]:0;
    }
    return deluxePedestrianSchedule(speed(own))[state.phase-1];
  }
  if(data.pace==="crawl") {
    if(!own||!data.prone)return 0;
    // A sled's throttle does not change crawl priority or the crawl schedule.
    // A swimmer moving under their own power still has a swimming speed cap.
    if(swimSpeed>0&&!towing) {
      const crawlSpeed=personalImpairment(system).crawlOnly?speed(7.5):(halved?2.5:5);
      const effective=Math.min(swimSpeed,crawlSpeed);
      return effective>0?movementSchedule(effective*4)[state.phase-1]/4:0;
    }
    return personalImpairment(system).crawlOnly?movementSchedule(speed(7.5)*4)[state.phase-1]/4:(halved?[2]:[2,4]).includes(state.phase)?0.25:0;
  }
  if(swimSpeed>0){const landPace=pedestrianSpeed(system);const effective=towing&&landPace>0?swimSpeed:Math.min(swimSpeed,landPace);return effective>0?movementSchedule(effective*4)[state.phase-1]/4:0;}
  return movementSchedule(speed(own)*4)[state.phase-1]/4;
}
export const pedestrianSpent=(system,state)=>system.pedestrian?.phase===pedestrianPhase(state)?system.pedestrian.spent??0:0;
export function choosePace(system,{pace,speed},state,{weightPenaltyMph=0,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  choice(pace,PEDESTRIAN_PACES,"pace");if(!conscious(system))throw new Error("This character cannot act.");if(personalImpairment(system).crawlOnly&&["run","sprint"].includes(pace))throw new Error("Irritant exposure permits only crawling or remaining still.");const data=system.pedestrian??{};
  if(system.lastFired===`${state.id}:${state.turn}`&&["run","sprint","crawl"].includes(pace))throw new Error("Movement resumes next turn after firing.");
  if(data.standingUntil>phaseStamp(state,ruleset))throw new Error("Finish standing up before choosing a pace.");
  if(pedestrianSpent(system,state)>0)throw new Error("Choose pace before moving in this phase.");
  if(resting(data)&&pace!=="rest")throw new Error("Finish the required rest before acting again.");
  if(data.prone&&["run","sprint"].includes(pace))throw new Error("Stand up before running.");
  if(pace==="crawl"&&!data.prone)throw new Error("Drop prone before crawling.");
  if(carryingObstacle(system)&&["sprint","crawl"].includes(pace))throw new Error("A pedestrian carrying an obstacle can't sprint or crawl; put it down first.");
  if(pace==="sprint"&&stairsBlockingFloor(data,state,{ruleset}))throw new Error("Sprinting cannot be used on stairs.");
  const sprintLimit=isDeluxeRuleset(ruleset)?DELUXE_PEDESTRIAN_SPRINT_PHASES:50;
  if(pace==="sprint"&&((data.sprintPhases??0)>=sprintLimit||(data.runAfterSprint??0)>0))throw new Error("Rest before starting another sprint.");
  const base=normalRunningSpeed(system,{weightPenaltyMph,ruleset});
  if(pace==="run"){finite(speed,"Running speed",{min:0,max:base});if(!Number.isInteger(speed/2.5))throw new Error("Running speeds use 2.5 mph steps.");}
  return {...data,pace,...(pace==="run"?{speed}:{}),...(pace==="rest"&&data.pace!=="rest"?{restPhases:0}:{})};
}
export function tickPedestrian(data,elapsed=1,{ruleset=CLASSIC_RULESET}={}) {
  finite(elapsed,"Elapsed phases",{min:0,max:50000,integer:true});const next={...data};
  const sprintLimit=isDeluxeRuleset(ruleset)?DELUXE_PEDESTRIAN_SPRINT_PHASES:50;
  for(let i=0;i<elapsed;i++) {
    if(next.pace==="sprint"||next.sprintedPhase) {next.sprintPhases=(next.sprintPhases??0)+1;next.sprintedPhase=false;if(next.sprintPhases>=sprintLimit&&next.pace==="sprint")next.pace="run";}
    else if(next.pace==="rest") {next.restPhases=(next.restPhases??0)+1;if(next.restPhases>=restRequired(next))Object.assign(next,{sprintPhases:0,runAfterSprint:0,restPhases:0});}
    else if(next.sprintPhases>0) {next.runAfterSprint=(next.runAfterSprint??0)+1;if(next.runAfterSprint>=sprintLimit)Object.assign(next,{pace:"rest",restPhases:0});}
  }
  return next;
}
export function pedestrianStep({x,y},dx,dy) {
  finite(dx,"Horizontal step",{min:-1,max:1,integer:true});finite(dy,"Vertical step",{min:-1,max:1,integer:true});
  if(dx===0&&dy===0)throw new Error("Choose an adjacent square.");
  return {x:x+dx*0.25,y:y+dy*0.25};
}
export function pedestrianSize(gridDistance=15) {
  finite(gridDistance,"Scene grid distance",{min:Number.EPSILON});return {width:3.75/gridDistance,height:3.75/gridDistance};
}

// The refusals the pedestrian service raises from the character and the
// encounter alone, in its order: the shared checks for every on-foot action
// except GM cover, then dropProne's and standUp's own. Null when none applies.
// `participant` says the character is in the running encounter. The service
// and the sheet's explanations both use it, so their wording is the same.
export function pedestrianActionRefusal(system,action,state,{participant}) {
  if(!state?.active||!participant||system.onFoot===false)return "Start an encounter including this pedestrian first.";
  if(!conscious(system))return "This character cannot act.";
  if(inBunker(system))return BUNKER_REFUSAL;
  if(system.boarding?.encounter)return "Finish the pending door or boarding action first.";
  if(system.personalOperation?.encounter)return "Finish the pending personal equipment action first.";
  const data=system.pedestrian??{};
  // Part of the way up something, only climbing moves this character, so there is no pace to set; at the top they may move about on it (#15).
  const up=climbRecord(data,state);
  if(action==="dropProne"&&up?.roof?.readyAt>phaseStamp(state))return "Finish reaching the top or standing up first.";
  if(up?.roof&&["movePedestrian","pedestrianPace"].includes(action))return "You are on a vehicle. Stand up and use Jump down to leave it.";
  if(up&&(["walkCycle","climbDitch"].includes(action)||partWayUp(data,state)&&["movePedestrian","dropProne","standUp","pedestrianPace"].includes(action)))return offGroundRefusal(up);
  if(action==="dropProne"&&resting(data))return "Finish resting before another action.";
  // A ditch climb is a five-phase commitment like standing up: no step, stance or pace change until it ends, and
  // it starts only in a phase without moving, while not resting or standing up.
  if(["movePedestrian","standUp","dropProne","pedestrianPace"].includes(action)&&climbing(data.ditchClimb,{encounter:state.id,now:phaseStamp(state)}))return climbingRefusal(data.ditchClimb,phaseStamp(state));
  if(action==="climbDitch") {
    if(resting(data))return "Finish resting before climbing out of a ditch.";
    if(data.standingUntil>phaseStamp(state))return "Finish standing up before climbing out of a ditch.";
    // `movedPhase` is the phase of the last step, or of arriving on foot from a vehicle.
    if(data.movedPhase===pedestrianPhase(state))return "This pedestrian moved this phase; start climbing out of the ditch in a phase without moving.";
  }
  if(action==="standUp") {
    if(personalImpairment(system).crawlOnly)return "Irritant exposure permits only crawling or remaining prone.";
    if(!data.prone)return "This character is already standing.";
    if(resting(data))return "Finish resting before standing up.";
    if(data.standingUntil)return "This character is already standing up.";
  }
  return null;
}
/**
 * Why this person can't start something on foot that takes the whole turn's movement and its firing action, or null.
 * The shared refusals above come first. `doing` and `Doing` name it within a sentence and at its start.
 */
export function wholeTurnRefusal(system,state,doing,Doing,{ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={}) {
  const data=system.pedestrian??{},now=phaseStamp(state,ruleset),turn=`${state.id}:${state.turn}`;
  if(!controlsAvailable(system)||personalImpairment(system).crawlOnly)return `This character can't manage ${doing} now.`;
  if(data.prone||data.standingUntil>now)return `Stand up before ${doing}.`;
  if(resting(data))return `Finish resting before ${doing}.`;
  if(data.pace==="sprint")return `Choose another pace than a sprint before ${doing}.`;
  if(climbing(data.ditchClimb,{encounter:state.id,now}))return `Finish climbing out of the ditch before ${doing}.`;
  if(stairsBlockingFloor(data,state,{ruleset}))return `Leave the stairs before ${doing}.`;
  if(carryingObstacle(system))return `Put the obstacle down before ${doing}.`;
  if(system.lastFired===turn)return "This character has already used this turn's firing action.";
  if((data.movementTurn===turn&&data.turnMoved>0)||pedestrianSpent(system,state)>0||data.movedPhase===pedestrianPhase(state)||data.declinedTurn===turn||data.stoppedTurn===turn)return `${Doing} is the whole turn's movement, and this character has already moved or finished moving this turn.`;
  return null;
}
// A quarter-inch step outside rubble needs a quarter inch left of this phase's allowance.
export const NO_STEP_LEFT="No quarter-inch step remains this phase.";
export const stepExhausted=(system,state,{halved=false,swimSpeed=null,towing=false,weightPenaltyMph=0,rooftop=false,ruleset=state?.rules?.ruleset??CLASSIC_RULESET}={})=>pedestrianSpent(system,state)+0.25>pedestrianAllowance(system,state,{halved,swimSpeed,towing,weightPenaltyMph,rooftop,ruleset})+1e-8;
