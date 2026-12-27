// SPDX-License-Identifier: GPL-3.0-only
// Walking a cycle forward, or pushing it back, from beside it (Sacha's house rule, 2026-12-25; issue #15, #598).
// Nothing is held between turns: each command is one square, and letting go needs no action.
import {pedestrianActionRefusal,pedestrianPhase} from "../rules/pedestrians.mjs";
import {walkerRefusal,walkedCycleRefusal,walkShift,walkedCycleTerrainRefusal,walkerTerrainCheck,WALK_STEP} from "../rules/walk-cycle.mjs";
import {CYCLE_PUSH_SPEED} from "../rules/cycles-trikes.mjs";
import {besideDoor} from "../rules/boarding.mjs";
import {wheelsDisabled} from "../rules/movement-readiness.mjs";
import {HIDDEN_MOVER_NOTICE,projectPhaseObligations} from "../rules/movement-obligations.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {edgeCrossing} from "../rules/edges.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {choice} from "../rules/validation.mjs";
import {terrainRegionSources,settleSurfaceRegion} from "./terrain-regions.mjs";
import {atlasTerrainAllowed} from "./atlas-terrain.mjs";
import {levelEdges,settleEdges} from "./edges.mjs";
import {fallRecord,lowerFallen,queueFall,rollFall,steppedEdge} from "./personal-falls.mjs";
import {levelOf} from "./evening-out.mjs";
import {linkedFoot} from "./boarding.mjs";
import {moveOnGround,nearPose,poseText} from "./ground-move.mjs";
import {verifyNativeTokenMovement} from "./native-token-movement.mjs";
import {pitRefusal} from "./racing.mjs";
import {amendError} from "./gm-notice.mjs";
import {footAllowance,footSpeed} from "./pedestrians.mjs";
import {towingActorOf} from "./trailers.mjs";
import {carriedByActor} from "./rigs.mjs";
import {encounterCounters} from "./encounter-scene.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const clone=value=>foundry.utils.deepClone(value??{});
const EDGE=1e-8;

function participantHidden(entry,state,scene,user) {
  if(entry.hidden)return true;
  const onEncounter=typeof entry.getDependentTokens==="function"||typeof entry.getActiveTokens==="function"?encounterCounters(entry,state):[];
  const tokens=onEncounter.length?onEncounter:(scene?.tokens?.contents??[]).filter(t=>t.actor?.uuid===entry.uuid);
  if(tokens.length)return tokens.every(t=>Boolean(t.hidden||t.isSecret));
  return Boolean(user&&!user.isGM&&typeof entry.testUserPermission==="function"&&!entry.testUserPermission(user,"OBSERVER"));
}

// Everything the square's path would run into: scene border, other counters, scene edges, and terrain that
// either the cycle or the person walking beside it cannot cross (#598). Returns the walker's terrain notes.
function clearPath(scene,counters,person,state) {
  const names=new Set(counters.map(({token})=>token.id));
  let walkerTerrain={refusal:null,rubble:[],leftDitches:[],waded:[]};
  for(const [index,{token,shape,path}] of counters.entries()) {
    const boxes=path.map(pose=>counterCorners(pose,shape.length-EDGE,shape.width-EDGE)),end=boxes.at(-1),rect=scene.dimensions?.sceneRect??scene,left=(rect.x??0)/shape.scale,top=(rect.y??0)/shape.scale;
    if(end.some(({x,y})=>x<left||y<top||(rect.width&&x>left+rect.width/shape.scale)||(rect.height&&y>top+rect.height/shape.scale)))throw new Error("That square leaves the scene.");
    for(const other of scene.tokens)if(!names.has(other.id)&&other.actor&&levelOf(other)===levelOf(token)&&["vehicle","driver"].includes(other.actor.type)&&other.actor.system.onFoot!==false) {
      const near=counters[0].tokenPose(other),corners=counterCorners(near.pose,near.length-EDGE,near.width-EDGE);
      if(boxes.some(box=>overlaps(box,corners)))throw new Error(`${other.name??other.actor.name} is in the way.`);
    }
    const {regions}=sceneTerrainRegions(terrainRegionSources(scene,token),shape.scale);
    if(index===0) {
      const blocked=walkedCycleTerrainRefusal(regions,path,shape,{atlasAllowed:atlasTerrainAllowed()});
      if(blocked)throw new Error(blocked);
    } else {
      walkerTerrain=walkerTerrainCheck(regions,path,{ditchClimb:person.system.pedestrian?.ditchClimb??null,encounter:state.id,now:phaseStamp(state)});
      if(walkerTerrain.refusal)throw new Error(walkerTerrain.refusal);
    }
    const starts=counterCorners(shape.pose,shape.length,shape.width),ends=counterCorners(path.at(-1),shape.length,shape.width);
    if(levelEdges(token,shape.scale).edges.some(edge=>starts.some((corner,cornerIndex)=>edgeCrossing(edge,corner,ends[cornerIndex])===-1)))
      throw new Error(index===0?"A cycle cannot be walked up a ledge.":"The walker cannot step up a ledge while walking the cycle.");
  }
  return walkerTerrain;
}

export async function walkCycle(person,payload,state,user,{tokenFor,tokenPose,occupants,offGround,phaseKey,localState,saveEncounter,afterMove,processZones,refresh,fallDeps}) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to walk a cycle.");
  if(payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before acting.");
  const direction=choice(payload.direction,["forward","back"],"direction");
  const target=await fromUuid(payload.targetUuid),cycle=target?.actor;
  if(target?.documentName!=="Token"||cycle?.type!=="vehicle")throw new Error("Target the cycle to walk.");
  const token=await tokenFor(cycle,target.uuid,user),scene=token.parent;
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
  const viewerIsGM=Boolean(user?.isGM);
  const participants=[];
  for(const uuid of state.participants) {
    const other=uuid===person.uuid?person:foundry.utils.fromUuidSync(uuid);
    if(!other||(other!==person&&other.system?.destroyed))continue;
    const hidden=other!==person&&participantHidden(other,state,scene,user);
    if(other!==person&&other.type==="driver") {
      const walked=other.system.pedestrian?.walkedCycle;
      if(walked?.turn===turn&&walked.vehicle===cycle.uuid)throw new Error(!viewerIsGM&&hidden?HIDDEN_MOVER_NOTICE:`${other.name} has already walked this cycle this turn.`);
      if(other.system.boarding?.encounter&&other.system.boarding.vehicle===cycle.uuid)throw new Error(!viewerIsGM&&hidden?HIDDEN_MOVER_NOTICE:`${other.name} is busy with this cycle.`);
    }
    participants.push(other.type==="driver"
      ?{uuid:other.uuid,name:other.name,type:other.type,system:other.system,footSpeed:footSpeed(other),footAllowance:footAllowance(other,state),hidden}
      :{uuid:other.uuid,name:other.name,type:other.type,system:other.system,towed:Boolean(towingActorOf(other)),carried:Boolean(carriedByActor(other)),hidden});
  }
  const orderRefusal=projectPhaseObligations({state,participants,viewerIsGM})?.orderRefusalFor(person.uuid,{speedOverride:CYCLE_PUSH_SPEED,onFootOverride:true});
  if(orderRefusal)throw new Error(orderRefusal.message);
  const shift=walkShift(shape.pose.rotation,direction,shape.scale);
  const moved=({pose,scale})=>({...pose,x:pose.x+shift.x/scale,y:pose.y+shift.y/scale});
  const counters=[{token,shape},{token:foot,shape:own}].map(entry=>({...entry,tokenPose,to:moved(entry.shape),path:sweptPoses(entry.shape.pose,moved(entry.shape))}));
  const walkerTerrain=clearPath(scene,counters,person,state);
  const over=()=>steppedEdge(foot,own.pose,counters[1].to,own.scale),edge=over();
  let injury=null;
  if(edge) {
    const read=()=>JSON.stringify([over(),foot.toObject(true),token.toObject(true),person.system,cycle.system,fallDeps.encounter()]);
    const before=read();
    injury=await rollFall(edge.feet,fallDeps);
    if(before!==read())throw new Error("The walker or cycle changed while the fall was rolled. Try again.");
    clearPath(scene,counters,person,state);
  }
  const patches=counters.map(({token:counter})=>({_id:counter.id,x:counter.x+shift.x,y:counter.y+shift.y}));
  verifyNativeTokenMovement(token,{x:patches[0].x,y:patches[0].y,rotation:token.toObject(true).rotation});
  // The person's record holds the whole move, the turn's firing action and which cycle it was, in one write; both
  // counters then move in one update. The usual read-back decides what was saved.
  const data=person.system.pedestrian??{},prior={pedestrian:clone(data),lastFired:person.system.lastFired??""};
  const next={lastFired:turn,pedestrian:{...clone(data),...(walkerTerrain.rubble.length?{rubbleTurn:turn}:{}),ditchClimb:null,movedPhase:pedestrianPhase(state),phase:pedestrianPhase(state),spent:WALK_STEP,movementTurn:turn,turnMoved:WALK_STEP,turnBudget:WALK_STEP,walkedCycle:{turn,vehicle:cycle.uuid},trace:[...(data.trace??[]),...counters[1].path]}};
  if(injury)Object.assign(next.pedestrian,{prone:true,pace:"stationary",standingUntil:null,stoppedTurn:turn,...fallRecord(state,injury.damage,"a fall")});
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
  // The wheels and the walker's centre cross independently. Start the empty cycle's fall
  // before a failed encounter save can interrupt the step. A cycle has no single-corner hazard.
  const reports=await settleEdges(cycle,token,{path:counters[0].path,dropSpeed:CYCLE_PUSH_SPEED,tokenPose,state,roll:fallDeps.roll});
  state.movementStarted=true;
  if(injury) {
    const lowered=await lowerFallen(foot,edge.feet);
    const summary=`${person.name} falls ${edge.feet} ft and lands prone, ${injury.text}. ${lowered}`;
    reports.push(injury.damage?await queueFall(person,injury.damage,summary,state,"a fall",{...fallDeps,movement:true}):summary);
  }
  await saveEncounter(state);
  const walkerNotes=[
    ...(walkerTerrain.rubble.length?[`${person.name} walked through rubble (${walkerTerrain.rubble.join(", ")})`]:[]),
    ...(walkerTerrain.waded.length?[`${person.name} waded through water (${walkerTerrain.waded.join(", ")})`]:[]),
    ...(walkerTerrain.leftDitches.length?[`${person.name} climbed out of ${walkerTerrain.leftDitches.join(", ")}`]:[])
  ];
  reports.push(...walkerNotes,...await afterMove(person,foot,counters[1].path,state));
  if(!offGround(cycle.system.turnState)) {
    const outcome={};
    reports.push(...await processZones(cycle,token,counters[0].path,state,outcome,{walkedBy:person}));
    reports.push(...await settleSurfaceRegion(cycle,token,{tokenPose,refresh,to:outcome.end,halted:outcome.halted}));
  }
  await saveEncounter(state);
  return `${person.name}: ${direction==="back"?"pushed":"walked"} ${cycle.name} one square ${direction}; no further movement or firing this turn.${reports.length?` ${reports.join("; ")}.`:""}`;
}
