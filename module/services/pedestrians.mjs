// SPDX-License-Identifier: GPL-3.0-only
import {conscious,personalImpairment} from "../rules/personal-effects.mjs";
import {choosePace,pedestrianAllowance,pedestrianSpent,pedestrianPhase,pedestrianSpeed,pedestrianStep,tickPedestrian,resting} from "../rules/pedestrians.mjs";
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
    await actor.update({"system.pedestrian.phase":pedestrianPhase(state),"system.pedestrian.spent":pedestrianAllowance(actor.system,state)});return `${actor.name}: remaining movement declined.`;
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
  if(spent+0.25>allowance+1e-8)throw new Error("No quarter-inch step remains this phase.");
  const token=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(token);
  for(const uuid of state.participants) {
    const other=await fromUuid(uuid);if(!other||other.uuid===actor.uuid||other.system.destroyed)continue;
    const speed=other.type==="driver"?pedestrianSpeed(other.system):Math.abs(other.system.speed);
    const remaining=other.type==="driver"?pedestrianAllowance(other.system,state)-pedestrianSpent(other.system,state):movementSchedule(speed)[state.phase-1]-(other.system.turnState.phase===payload.phase?other.system.turnState.spent??0:0);
    if(speed>pedestrianSpeed(actor.system)&&remaining>0)throw new Error(`${other.name} has faster movement to resolve first.`);
  }
  const point=pedestrianStep(geometry.pose,payload.dx,payload.dy),preview={...geometry.pose,...point,rotation:0};
  const left=preview.x-0.125,top=preview.y-0.125;
  if(left<0||top<0||(token.parent.width&&left+0.25>token.parent.width/geometry.scale)||(token.parent.height&&top+0.25>token.parent.height/geometry.scale))throw new Error("The step leaves the scene.");
  const path=sweptPoses(geometry.pose,preview);
  for(const other of token.parent.tokens)if(other.id!==token.id&&other.actor&&["vehicle","driver"].includes(other.actor.type)&&other.actor.system.onFoot!==false) {
    const shape=tokenPose(other);
    if(path.some(pose=>overlaps(counterCorners(pose,0.25-1e-8,0.25-1e-8),counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8))))throw new Error(`The step enters ${other.name??other.actor.name}; use boarding or resolve contact instead.`);
  }
  const movementTurn=`${state.id}:${state.turn}`,sameTurn=data.movementTurn===movementTurn;
  await actor.update({"system.pedestrian":replace({...data,phase:pedestrianPhase(state),spent:spent+0.25,movementTurn,turnMoved:(sameTurn?data.turnMoved??0:0)+0.25,turnBudget:Math.max(sameTurn?data.turnBudget??0:0,data.pace==="crawl"?0.5:pedestrianSpeed(actor.system)/10),sprintedPhase:data.sprintedPhase||data.pace==="sprint",trace:[...(data.trace??[]),...path]})});
  await updatePose(token,preview,geometry.scale);
  const reports=await afterMove(actor,token,path,state);
  state.movementStarted=true;await saveEncounter(state);
  return `${actor.name}: moved one quarter-inch square; ${spent+0.25}/${allowance} this phase.${reports.length?` ${reports.join("; ")}.`:""}`;
}
