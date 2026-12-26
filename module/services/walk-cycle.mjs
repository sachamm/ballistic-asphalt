// SPDX-License-Identifier: GPL-3.0-only
// Walking a cycle forward, or pushing it back, from beside it (Sacha's house rule, 2026-12-25; issue #15). Nothing is
// held between turns: each command is one square, and letting go needs no action.
import {pedestrianActionRefusal,pedestrianAllowance,pedestrianPhase,pedestrianSpeed,pedestrianSpent} from "../rules/pedestrians.mjs";
import {walkerRefusal,walkedCycleRefusal,walkShift,WALKABLE_GROUND,WALK_STEP} from "../rules/walk-cycle.mjs";
import {CYCLE_PUSH_SPEED} from "../rules/cycles-trikes.mjs";
import {besideDoor} from "../rules/boarding.mjs";
import {wheelsDisabled} from "../rules/movement-readiness.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {edgeCrossing} from "../rules/edges.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {choice} from "../rules/validation.mjs";
import {terrainRegionSources,settleSurfaceRegion} from "./terrain-regions.mjs";
import {levelEdges} from "./edges.mjs";
import {levelOf} from "./evening-out.mjs";
import {linkedFoot} from "./boarding.mjs";
import {moveOnGround,nearPose,poseText} from "./ground-move.mjs";
import {verifyNativeTokenMovement} from "./native-token-movement.mjs";
import {pitRefusal} from "./racing.mjs";
import {amendError} from "./gm-notice.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const clone=value=>foundry.utils.deepClone(value??{});
const EDGE=1e-8;

// Everything the square's path would run into; the GM moves the counters where one of these is right to cross.
function clearPath(scene,counters) {
  const names=new Set(counters.map(({token})=>token.id));
  for(const {token,shape,path} of counters) {
    const boxes=path.map(pose=>counterCorners(pose,shape.length-EDGE,shape.width-EDGE)),end=boxes.at(-1),rect=scene.dimensions?.sceneRect??scene,left=(rect.x??0)/shape.scale,top=(rect.y??0)/shape.scale;
    if(end.some(({x,y})=>x<left||y<top||(rect.width&&x>left+rect.width/shape.scale)||(rect.height&&y>top+rect.height/shape.scale)))throw new Error("That square leaves the scene.");
    for(const other of scene.tokens)if(!names.has(other.id)&&other.actor&&levelOf(other)===levelOf(token)&&["vehicle","driver"].includes(other.actor.type)&&other.actor.system.onFoot!==false) {
      const near=counters[0].tokenPose(other),corners=counterCorners(near.pose,near.length-EDGE,near.width-EDGE);
      if(boxes.some(box=>overlaps(box,corners)))throw new Error(`${other.name??other.actor.name} is in the way.`);
    }
    const {regions}=sceneTerrainRegions(terrainRegionSources(scene,token),shape.scale);
    const blocked=regions.find(region=>!WALKABLE_GROUND.includes(region.kind)&&boxes.some(box=>polygonsOverlapInterior(box,region.points)));
    if(blocked)throw new Error(`${blocked.name} is in the way. A cycle is walked over open ground only; elsewhere the GM moves the counters.`);
    const starts=counterCorners(shape.pose,shape.length,shape.width),ends=counterCorners(path.at(-1),shape.length,shape.width);
    if(levelEdges(token,shape.scale).edges.some(edge=>starts.some((corner,index)=>edgeCrossing(edge,corner,ends[index])!==0)))throw new Error("A scene edge is in the way; the GM moves the counters.");
  }
}

export async function walkCycle(person,payload,state,user,{tokenFor,tokenPose,occupants,offGround,phaseKey,localState,saveEncounter,afterMove,processZones,refresh}) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to walk a cycle.");
  if(payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before acting.");
  const direction=choice(payload.direction,["forward","back"],"direction");
  const target=await fromUuid(payload.targetUuid),cycle=target?.actor;
  if(target?.documentName!=="Token"||cycle?.type!=="vehicle")throw new Error("Target the cycle to walk.");
  const token=await tokenFor(cycle,target.uuid,user),scene=token.parent;
  // From here to the first write nothing is awaited, so every fact below is read at one moment.
  const refusal=pedestrianActionRefusal(person.system,"walkCycle",state,{participant:Boolean(state.active&&state.participants.includes(person.uuid))})??walkerRefusal(person.system,state);
  if(refusal)throw new Error(refusal);
  if(!state.participants.includes(cycle.uuid))throw new Error("Target a cycle in this encounter.");
  const blocked=walkedCycleRefusal({family:vehicleFamily(cycle.system.design?.body),vehicle:cycle.system,wheelsOut:wheelsDisabled(cycle.system,cycle.items.contents),offGround:offGround(cycle.system.turnState),aboard:occupants(cycle,state).map(rider=>rider.name)})??pitRefusal(cycle,state);
  if(blocked)throw new Error(blocked);
  const foot=linkedFoot(person,scene);
  if(!foot||!foot.testUserPermission(user,"OWNER"))throw new Error("Place this character's owned counter beside the cycle first.");
  const shape=tokenPose(token),own=tokenPose(foot);
  if(levelOf(foot)!==levelOf(token)||!["left","right"].some(side=>besideDoor(own.pose,shape.pose,side,shape.length,shape.width)))throw new Error("Stand in a square beside the cycle, on either side of it.");
  const turn=`${state.id}:${state.turn}`;
  for(const uuid of state.participants) {
    const other=foundry.utils.fromUuidSync(uuid);if(!other||other===person||other.system.destroyed)continue;
    if(other.type==="driver") {
      const walked=other.system.pedestrian?.walkedCycle;
      if(walked?.turn===turn&&walked.vehicle===cycle.uuid)throw new Error(`${other.name} has already walked this cycle this turn.`);
      if(other.system.boarding?.encounter&&other.system.boarding.vehicle===cycle.uuid)throw new Error(`${other.name} is busy with this cycle.`);
    }
    const speed=other.type==="driver"?pedestrianSpeed(other.system):Math.abs(other.system.speed);
    const left=other.type==="driver"?pedestrianAllowance(other.system,state)-pedestrianSpent(other.system,state):movementSchedule(speed)[state.phase-1]-localState(other,state).spent;
    if(speed>CYCLE_PUSH_SPEED&&left>0)throw new Error(`${other.name} has faster movement to resolve first.`);
  }
  const shift=walkShift(shape.pose.rotation,direction,shape.scale);
  const moved=({pose,scale})=>({...pose,x:pose.x+shift.x/scale,y:pose.y+shift.y/scale});
  const counters=[{token,shape},{token:foot,shape:own}].map(entry=>({...entry,tokenPose,to:moved(entry.shape),path:sweptPoses(entry.shape.pose,moved(entry.shape))}));
  clearPath(scene,counters);
  const patches=counters.map(({token:counter})=>({_id:counter.id,x:counter.x+shift.x,y:counter.y+shift.y}));
  verifyNativeTokenMovement(token,{x:patches[0].x,y:patches[0].y,rotation:token.toObject(true).rotation});
  // The person's record holds the whole move, the turn's firing action and which cycle it was, in one write; both
  // counters then move in one update. The usual read-back decides what was saved.
  const data=person.system.pedestrian??{},prior={pedestrian:clone(data),lastFired:person.system.lastFired??""};
  const next={lastFired:turn,pedestrian:{...clone(data),ditchClimb:null,movedPhase:pedestrianPhase(state),phase:pedestrianPhase(state),spent:WALK_STEP,movementTurn:turn,turnMoved:WALK_STEP,turnBudget:WALK_STEP,walkedCycle:{turn,vehicle:cycle.uuid},trace:[...(data.trace??[]),...counters[1].path]}};
  const save=record=>person.update({"system.lastFired":record.lastFired,"system.pedestrian":replace(clone(record.pedestrian))});
  const poses=()=>counters.map(entry=>tokenPose(entry.token).pose),near=nearPose(savedPositionTolerance(shape.scale));
  try {
    await moveOnGround({name:`${person.name} and ${cycle.name}`,subject:"pair",readTurn:()=>({lastFired:person.system.lastFired??"",pedestrian:person.system.pedestrian??{}}),turnState:next,saveTurn:()=>save(next),restoreTurn:()=>save(prior),
      moveToken:()=>scene.updateEmbeddedDocuments("Token",patches,{animate:false}),readToken:poses,original:counters.map(entry=>entry.shape.pose),intended:counters.map(entry=>entry.to),
      samePosition:(a,b)=>a.every((pose,index)=>near(pose,b[index])),where:at=>`${cycle.name} ${poseText(at[0])}, ${person.name} ${poseText(at[1])}`});
  } catch(error) {
    if(!error.adjusted)throw error;
    state.movementStarted=true;
    try{await saveEncounter(state);}catch{throw amendError(error,text=>`${text} The encounter's record that movement has begun was not saved either.`);}
    throw error;
  }
  // Saved before the zones, so a failure there still leaves movement begun this phase.
  state.movementStarted=true;await saveEncounter(state);
  const outcome={},reports=[...await afterMove(person,foot,counters[1].path,state),...await processZones(cycle,token,counters[0].path,state,outcome,{walkedBy:person})];
  reports.push(...await settleSurfaceRegion(cycle,token,{tokenPose,refresh,to:outcome.end,halted:outcome.halted}));
  await saveEncounter(state);
  return `${person.name}: ${direction==="back"?"pushed":"walked"} ${cycle.name} one square ${direction}; no further movement or firing this turn.${reports.length?` ${reports.join("; ")}.`:""}`;
}
