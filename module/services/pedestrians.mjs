// SPDX-License-Identifier: GPL-3.0-only
import {conscious,personalImpairment} from "../rules/personal-effects.mjs";
import {choosePace,pedestrianAllowance,pedestrianCanMove,pedestrianSpent,pedestrianPhase,pedestrianSpeed,pedestrianStep,tickPedestrian,resting} from "../rules/pedestrians.mjs";
import {rubbleUnder,rubbleStepRefusal} from "../rules/pedestrian-rubble.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {settleStairs} from "../rules/pedestrian-stairs.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {resizePedestrianCounters} from "./counters.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {choice} from "../rules/validation.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

export async function startPedestrian(actor,state) {
  const prior=foundry.utils.deepClone(actor.system.pedestrian??{});
  await resizePedestrianCounters(actor);
  await actor.update({"system.pedestrian":replace({...prior,encounter:state.id,phase:pedestrianPhase(state),stamp:phaseStamp(state),spent:0,movementTurn:`${state.id}:${state.turn}`,turnMoved:0,turnBudget:0,melee:{},pace:prior.pace??"run",prone:prior.prone??false,standingUntil:null,trace:[]})});
}
export async function advancePedestrian(actor,state) {
  const data=actor.system.pedestrian??{};
  if(data.encounter!==state.id)return;
  const next=settleStairs(tickPedestrian(data,Math.max(0,phaseStamp(state)-(data.stamp??phaseStamp(state)))),state);
  const stood=Boolean(next.standingUntil&&next.standingUntil<=phaseStamp(state));
  if(stood)Object.assign(next,{standingUntil:null,prone:false,pace:"stationary"});
  await actor.update({"system.pedestrian":replace({...next,phase:pedestrianPhase(state),stamp:phaseStamp(state),spent:0})});
  return stood;
}
export async function pedestrianAction(actor,action,payload,state,user,{tokenFor,tokenPose,updatePose,saveEncounter,afterMove=async()=>[]}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this pedestrian to perform the action.");
  if(!state.active||!state.participants.includes(actor.uuid)||actor.system.onFoot===false)throw new Error("Start an encounter including this pedestrian first.");
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("The phase has changed; refresh before acting.");
  if(action==="personalCover") {
    if(!user.isGM)throw new Error("The GM records scene cover.");
    const cover=choice(payload.cover,["open","rubble","peeking","safe"],"cover");await actor.update({"system.pedestrian.cover":cover});return `${actor.name}: ${cover} cover recorded.`;
  }
  if(!conscious(actor.system))throw new Error("This character cannot act.");
  if(actor.system.boarding?.encounter)throw new Error("Finish the pending door or boarding action first.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action first.");
  const data=foundry.utils.deepClone(actor.system.pedestrian??{});
  if(action==="pedestrianPace") {
    await actor.update({"system.pedestrian":replace(choosePace(actor.system,payload,state))});return `${actor.name}: ${payload.pace}, ${pedestrianSpeed(actor.system)} mph.`;
  }
  if(action==="finishPedestrianMove") {
    await actor.update({"system.pedestrian.phase":pedestrianPhase(state),"system.pedestrian.spent":pedestrianAllowance(actor.system,state),"system.pedestrian.declinedTurn":`${state.id}:${state.turn}`});return `${actor.name}: remaining movement declined.`;
  }
  if(action==="dropProne") {
    if(resting(data))throw new Error("Finish resting before another action.");
    await actor.update({"system.pedestrian":replace({...data,prone:true,pace:"stationary",standingUntil:null})});return `${actor.name}: prone.`;
  }
  if(action==="standUp") {
    if(personalImpairment(actor.system).crawlOnly)throw new Error("Irritant exposure permits only crawling or remaining prone.");
    if(!data.prone)throw new Error("This character is already standing.");
    if(resting(data))throw new Error("Finish resting before standing up.");
    if(data.standingUntil)throw new Error("This character is already standing up.");
    await actor.update({"system.pedestrian":replace({...data,standingUntil:phaseStamp(state)+5,pace:"stationary"})});return `${actor.name}: standing up; completes in five phases.`;
  }
  if(action!=="movePedestrian")throw new Error("Unknown pedestrian action.");
  const allowance=pedestrianAllowance(actor.system,state),spent=pedestrianSpent(actor.system,state);
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token);
  const point=pedestrianStep(geometry.pose,payload.dx,payload.dy),preview={...geometry.pose,...point,rotation:0};
  const path=sweptPoses(geometry.pose,preview);
  const movementTurn=`${state.id}:${state.turn}`,sameTurn=data.movementTurn===movementTurn;
  // Classic p. 37: a step that starts in or enters rubble is the pedestrian's
  // one square for the turn, taken in phase 1, in place of the pace schedule.
  // Movement declined earlier this turn rules the step out, through an explicit
  // marker, since a crawler can decline in a phase that allots it nothing.
  const sources=terrainRegionSources(token.parent,token),{regions,unsupported}=sceneTerrainRegions(sources,geometry.scale);
  const rubble=rubbleUnder(regions,[geometry.pose,preview]).map(region=>region.name);
  // A rubble Region whose shape cannot be read is named rather than skipped silently.
  const rubbleIds=new Set(sources.filter(source=>source.terrain?.kind==="rubble").map(source=>source.id));
  const notes=unsupported.filter(entry=>rubbleIds.has(entry.id)).map(entry=>`${entry.name}: rubble ignored; ${entry.reason}`);
  if(rubble.length) {
    const refusal=rubbleStepRefusal({phase:state.phase,movedThisTurn:Math.max(sameTurn?data.turnMoved??0:0,spent),declined:data.declinedTurn===movementTurn,canMove:pedestrianCanMove(actor.system,state)});
    if(refusal)throw new Error(`${refusal} Rubble: ${rubble.join(", ")}.`);
  } else if(spent+0.25>allowance+1e-8)throw new Error("No quarter-inch step remains this phase.");
  for(const uuid of state.participants) {
    const other=await fromUuid(uuid);if(!other||other.uuid===actor.uuid||other.system.destroyed)continue;
    const speed=other.type==="driver"?pedestrianSpeed(other.system):Math.abs(other.system.speed);
    const remaining=other.type==="driver"?pedestrianAllowance(other.system,state)-pedestrianSpent(other.system,state):movementSchedule(speed)[state.phase-1]-(other.system.turnState.phase===payload.phase?other.system.turnState.spent??0:0);
    if(speed>pedestrianSpeed(actor.system)&&remaining>0)throw new Error(`${other.name} has faster movement to resolve first.`);
  }
  const left=preview.x-0.125,top=preview.y-0.125;
  if(left<0||top<0||(token.parent.width&&left+0.25>token.parent.width/geometry.scale)||(token.parent.height&&top+0.25>token.parent.height/geometry.scale))throw new Error("The step leaves the scene.");
  for(const other of token.parent.tokens)if(other.id!==token.id&&other.actor&&["vehicle","driver"].includes(other.actor.type)&&other.actor.system.onFoot!==false) {
    const shape=tokenPose(other);
    if(path.some(pose=>overlaps(counterCorners(pose,0.25-1e-8,0.25-1e-8),counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8))))throw new Error(`The step enters ${other.name??other.actor.name}; use boarding or resolve contact instead.`);
  }
  // A rubble step is the whole turn's movement (p. 37): the turn's budget is
  // recorded as used up, so turn-wide limits such as melee's see a full move.
  const turnMoved=(sameTurn?data.turnMoved??0:0)+0.25;
  await actor.update({"system.pedestrian":replace({...data,...(rubble.length?{rubbleTurn:movementTurn}:{}),phase:pedestrianPhase(state),spent:spent+0.25,movementTurn,turnMoved,turnBudget:rubble.length?turnMoved:Math.max(sameTurn?data.turnBudget??0:0,data.pace==="crawl"?0.5:pedestrianSpeed(actor.system)/10),sprintedPhase:data.sprintedPhase||data.pace==="sprint",trace:[...(data.trace??[]),...path]})});
  await updatePose(token,preview,geometry.scale);
  const reports=[...notes,...await afterMove(actor,token,path,state)];
  state.movementStarted=true;await saveEncounter(state);
  const moved=rubble.length?`through rubble (${rubble.join(", ")}); no further movement this turn`:`${spent+0.25}/${allowance} this phase`;
  return `${actor.name}: moved one quarter-inch square${rubble.length?" ":"; "}${moved}.${reports.length?` ${reports.join("; ")}.`:""}`;
}
