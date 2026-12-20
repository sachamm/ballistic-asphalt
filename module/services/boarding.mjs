// SPDX-License-Identifier: GPL-3.0-only
import {conscious as consciousSystem,controlsAvailable} from "../rules/personal-effects.mjs";
import {besideDoor,boardingDuration,vehicleJumpImpact,vehicleJumpInjury} from "../rules/boarding.mjs";
import {injurePerson} from "./medical.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {representedOnFoot,resting,pedestrianPhase,pedestrianSize} from "../rules/pedestrians.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {finite,choice} from "../rules/validation.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const clone=value=>foundry.utils.deepClone(value??{});
// Only the character's own linked counter represents them; unlinked copies are separate actors.
const linkedFoot=(person,scene)=>person.getActiveTokens(true,true).find(token=>token.actorLink&&token.parent.id===scene.id);
// A completed landing enters its square like a pedestrian step (spikes, oil, paint).
// Callers run this only after the on-foot state is saved, so a retry cannot repeat it.
async function landingEffects(person,scene,state,helpers) {
  const foot=linkedFoot(person,scene);if(!foot||!helpers.afterMove)return [];
  return (await helpers.afterMove(person,foot,[helpers.tokenPose(foot).pose],state)).filter(Boolean);
}
const isOutside=(person,state)=>representedOnFoot(person.system,state.participants.includes(person.uuid));
const seatFor=(vehicle,person)=>vehicle.items.find(item=>item.system.kind==="safetySeat"&&item.system.location!=="cargo"&&item.system.assignedCrew===person.id&&item.system.durability.value>0);
function conscious(person) {if(!consciousSystem(person.system))throw new Error("This character cannot act.");}
function crewMember(vehicle,person) {const inSidecar=Boolean(vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached&&vehicle.system.sidecar?.passengerId===person.id);if(!vehicle.system.crew.some(member=>member.actorId===person.id)&&!inSidecar)throw new Error("Reserve this person's crew position before the encounter.");}
function available(person,state,{firingAction=true}={}) {
  conscious(person);
  if(person.system.boarding?.encounter)throw new Error("Finish the pending door or boarding action first.");
  if(person.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before a door or seat action.");
  if(resting(person.system.pedestrian??{})||person.system.pedestrian?.standingUntil>phaseStamp(state))throw new Error("Finish resting or standing before boarding actions.");
  if(firingAction&&person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This character has already used this turn's firing action.");
}
function readyVehicle(vehicle) {if(vehicle.system.destroyed||vehicle.system.speed!==0)throw new Error("Use a stationary vehicle for boarding and door actions.");}
function checkBeside(person,vehicleToken,side,helpers,state) {
  const foot=linkedFoot(person,vehicleToken.parent);
  if(!foot)throw new Error("Place the on-foot token beside the vehicle first.");
  const p=helpers.tokenPose(foot),v=helpers.tokenPose(vehicleToken);
  if(!besideDoor(p.pose,v.pose,side,v.length,v.width))throw new Error("Stand in an adjacent square beside the selected door.");
  if(person.system.pedestrian?.prone)throw new Error("Stand up before using the door or seat.");
  return foot;
}
async function destination(person,token,payload,helpers) {
  const shape=helpers.tokenPose(token),side=choice(payload.side,["left","right"],"exit side");
  if(payload.exitX===undefined&&payload.exitY===undefined) {
    const angle=shape.pose.rotation*Math.PI/180,sign=side==="left"?-1:1,offset=shape.width/2+0.125;
    const x=Math.round((shape.pose.x+sign*Math.cos(angle)*offset-0.125)*4)/4+0.125,y=Math.round((shape.pose.y+sign*Math.sin(angle)*offset-0.125)*4)/4+0.125;
    const candidates=[];for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)candidates.push({x:x+dx*0.25,y:y+dy*0.25,distance:dx*dx+dy*dy});
    candidates.sort((a,b)=>a.distance-b.distance);
    for(const candidate of candidates)try{return await destination(person,token,{side,exitX:candidate.x,exitY:candidate.y},helpers);}catch{}
    throw new Error("No free adjacent exit square; choose another door or an explicit square.");
  }
  const point={x:finite(payload.exitX,"Exit square X",{min:0.125}),y:finite(payload.exitY,"Exit square Y",{min:0.125}),rotation:0};
  if(!Number.isInteger((point.x-0.125)*4)||!Number.isInteger((point.y-0.125)*4))throw new Error("Choose the center of a quarter-inch exit square (0.125 plus quarter-inch steps).");
  if(!besideDoor(point,shape.pose,side,shape.length,shape.width))throw new Error("Choose an adjacent exit square beside the selected door.");
  if((token.parent.width&&point.x+0.125>token.parent.width/shape.scale)||(token.parent.height&&point.y+0.125>token.parent.height/shape.scale))throw new Error("The exit square leaves the scene.");
  for(const other of token.parent.tokens)if(other.id!==token.id&&other.actor&&other.actor.uuid!==person.uuid&&!(other.actor.type==="driver"&&other.actor.system.onFoot===false)) {
    const otherShape=helpers.tokenPose(other);
    if(overlaps(counterCorners(point,0.25-1e-8,0.25-1e-8),counterCorners(otherShape.pose,otherShape.length-1e-8,otherShape.width-1e-8)))throw new Error("The exit square is occupied.");
  }
  return point;
}

export async function boardingAction(person,action,payload,state,user,helpers) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to use a vehicle seat.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase for boarding actions.");
  const token=await fromUuid(payload.targetUuid),vehicle=token?.actor;
  if(token?.documentName!=="Token"||vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER")||!token.testUserPermission(user,"OWNER")||!state.participants.includes(vehicle.uuid))throw new Error("Target an owned vehicle in this encounter.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicle.uuid)throw new Error("This person occupies a different vehicle.");
  crewMember(vehicle,person);available(person,state,{firingAction:!["startVehicle","stopVehicle"].includes(action)});readyVehicle(vehicle);
  const side=choice(payload.side,["left","right"],"door side"),outside=isOutside(person,state),cycle=vehicleFamily(vehicle.system.design.body)==="cycle",seat=seatFor(vehicle,person);
  let foot;
  if(outside)foot=checkBeside(person,token,side,helpers,state);
  if(foot&&!foot.testUserPermission(user,"OWNER"))throw new Error("Use this character's owned pedestrian token.");
  const base={encounter:state.id,vehicle:vehicle.uuid,token:token.uuid,side};
  if(action==="startVehicle"||action==="stopVehicle") {
    if(!controlsAvailable(person.system))throw new Error("This character cannot operate vehicle controls.");
    if(outside||vehicle.system.crew.find(member=>member.actorId===person.id)?.role!=="driver")throw new Error("The seated driver operates ignition.");
    if(action==="stopVehicle") {
      await vehicle.update({"system.ignition.running":false,"system.ignition.operation":replace({})});return `${vehicle.name}: power unit switched off.`;
    }
    if(vehicle.system.ignition?.running!==false)throw new Error("The vehicle is already running.");
    if(vehicle.system.ignition?.operation?.encounter)throw new Error("The vehicle is already starting.");
    if(!installedWorking(vehicle.items.contents,"plant")||vehicle.system.power.value<=0)throw new Error("Starting requires an operational power unit with fuel.");
    await vehicle.update({"system.ignition.operation":replace({encounter:state.id,at:phaseStamp(state)+15})});
    return `${vehicle.name}: starting; movement available after fifteen phases. Weapons remain available.`;
  }
  if(action==="door") {
    if(cycle)throw new Error("Cycles have no enclosed door.");
    if(typeof payload.open!=="boolean")throw new Error("Choose open or close.");
    if(Boolean(vehicle.system.doors?.[side])===payload.open)throw new Error("The door is already in that position.");
    await person.update({"system.boarding":replace({...base,action,open:payload.open,outside,at:phaseStamp(state)+5})});
  } else if(action==="board") {
    if(!outside)throw new Error("This person is already seated.");
    if(!cycle&&!vehicle.system.doors?.[side])throw new Error("Open the door before entering.");
    if(typeof payload.harness!=="boolean")throw new Error("Choose whether to engage the seat harness.");
    await person.update({"system.boarding":replace({...base,action,harness:Boolean(seat&&payload.harness),seat:seat?.id??"",at:phaseStamp(state)+boardingDuration("enter",{seat:Boolean(seat),harness:payload.harness}),foot:foot.uuid,hiddenBefore:foot.hidden??false})});
  } else if(action==="disembark") {
    if(outside)throw new Error("This person is already outside.");
    if(!cycle&&!vehicle.system.doors?.[side])throw new Error("Open the door before leaving.");
    const point=await destination(person,token,payload,helpers);
    await person.update({"system.boarding":replace({...base,action,point,at:phaseStamp(state)+boardingDuration("exit",{seat:Boolean(seat),harness:seat?.system.seatHarness===true})})});
  } else throw new Error("Unknown boarding action.");
  // Reserve the person's action and keep their clock in the encounter while seated.
  if(!state.participants.includes(person.uuid))state.participants.push(person.uuid);
  await person.update({...(outside?{}:{"system.onFoot":false,"system.seatedVehicle":vehicle.uuid}),"system.pedestrian.pace":"stationary","system.pedestrian.encounter":state.id,"system.pedestrian.phase":pedestrianPhase(state),"system.pedestrian.stamp":phaseStamp(state),"system.lastFired":`${state.id}:${state.turn}`});
  await helpers.saveEncounter(state);
  return `${person.name}: ${action==="door"?(payload.open?"opening":"closing")+" door":action==="board"?"entering seat":"leaving seat"}; ${person.system.boarding.at-phaseStamp(state)} phases.`;
}

// Classic p. 45: any occupant may jump from a moving vehicle at once. The jumper
// lands beside the chosen side without a door procedure, takes collision injury immediately and cannot
// move or fire again until the next turn.
export async function jumpFromVehicle(person,payload,state,user,helpers) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to jump from a vehicle.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase to jump from a vehicle.");
  const token=await fromUuid(payload.targetUuid),vehicle=token?.actor;
  if(token?.documentName!=="Token"||vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER")||!token.testUserPermission(user,"OWNER")||!state.participants.includes(vehicle.uuid))throw new Error("Target an owned vehicle in this encounter.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicle.uuid)throw new Error("This person occupies a different vehicle.");
  crewMember(vehicle,person);available(person,state,{firingAction:false});
  if(isOutside(person,state))throw new Error("This person is not aboard the vehicle.");
  const impact=vehicleJumpImpact(Number(vehicle.system.speed??0),{surface:vehicle.system.conditions?.surface??"paved"});
  choice(payload.side,["left","right"],"jump side");const seat=seatFor(vehicle,person);
  if(seat?.system.seatHarness===true)throw new Error("A harnessed occupant cannot jump; release the harness through the timed exit.");
  const point=await destination(person,token,payload,helpers),shape=helpers.tokenPose(token);
  const rolled=impact.formula?await helpers.roll(impact.formula):null,amount=vehicleJumpInjury(impact,rolled?.total??0);
  const foot=linkedFoot(person,token.parent);
  if(foot){await foot.update(pedestrianSize(token.parent.grid.distance));await helpers.updatePose(foot,point,shape.scale);await foot.update({hidden:person.system.pedestrian?.boardHidden??false});}
  else {const data=await person.getTokenDocument({...pedestrianSize(token.parent.grid.distance),x:(point.x-0.125)*shape.scale,y:(point.y-0.125)*shape.scale,hidden:false,actorLink:true});await token.parent.createEmbeddedDocuments("Token",[data.toObject()]);}
  if(!state.participants.includes(person.uuid))state.participants.push(person.uuid);
  await person.update({"system.onFoot":true,"system.seatedVehicle":"","system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian":replace({...clone(person.system.pedestrian),encounter:state.id,phase:pedestrianPhase(state),stamp:phaseStamp(state),spent:0,pace:"stationary",prone:false,standingUntil:null,oilSteps:0})});
  const injury=amount>0?await injurePerson(person,amount,state,{physicalImpact:true,cause:"vehicle jump"}):"";
  const landing=await landingEffects(person,token.parent,state,helpers);
  await helpers.saveEncounter(state);
  const dice=impact.formula?`${impact.formula} at ${impact.collisionSpeed} mph rolled ${rolled.total}`:`no injury at ${impact.collisionSpeed} mph`;
  return `${person.name}: jumped from ${vehicle.name} at ${Math.abs(vehicle.system.speed)} mph; ${dice}, ${amount} injury.${injury?` ${injury}`:""} ${landing.length?` ${landing.join("; ")}.`:""} Movement and firing resume next turn.`;
}

export async function finishBoarding(person,state,helpers,{reset=false}={}) {
  const operation=clone(person.system.boarding);if(!operation.encounter)return "";
  if(reset||operation.encounter!==state.id){await person.update({"system.boarding":replace({})});return "";}
  const token=await fromUuid(operation.token),vehicle=token?.actor;
  let invalid=!vehicle||vehicle.system.destroyed||vehicle.system.speed!==0||!consciousSystem(person.system);
  if(!invalid&&operation.outside)try{checkBeside(person,token,operation.side,helpers,state);}catch{invalid=true;}
  if(invalid){await person.update({"system.boarding":replace({})});return `${person.name}: boarding action cancelled; person or vehicle unavailable`;}
  if(operation.at>phaseStamp(state))return "";
  try {
    crewMember(vehicle,person);
    if(operation.action==="door")await vehicle.update({[`system.doors.${operation.side}`]:operation.open});
    else if(operation.action==="board") {
      checkBeside(person,token,operation.side,helpers,state);
      if(vehicleFamily(vehicle.system.design.body)!=="cycle"&&!vehicle.system.doors?.[operation.side])throw new Error("door closed");
      const seat=seatFor(vehicle,person);if(operation.seat&&seat?.id!==operation.seat)throw new Error("seat unavailable");
      const foot=await fromUuid(operation.foot);if(!foot)throw new Error("pedestrian token missing");
      await foot.update({hidden:true});if(seat)await seat.update({"system.seatHarness":operation.harness});
      await person.update({"system.onFoot":false,"system.seatedVehicle":vehicle.uuid,"system.pedestrian.boardHidden":operation.hiddenBefore});
    } else if(operation.action==="disembark") {
      if(vehicleFamily(vehicle.system.design.body)!=="cycle"&&!vehicle.system.doors?.[operation.side])throw new Error("door closed");
      const point=await destination(person,token,{side:operation.side,exitX:operation.point.x,exitY:operation.point.y},helpers),shape=helpers.tokenPose(token);
      const foot=linkedFoot(person,token.parent);
      if(foot){await foot.update(pedestrianSize(token.parent.grid.distance));await helpers.updatePose(foot,point,shape.scale);await foot.update({hidden:person.system.pedestrian?.boardHidden??false});}
      else {const data=await person.getTokenDocument({...pedestrianSize(token.parent.grid.distance),x:(point.x-0.125)*shape.scale,y:(point.y-0.125)*shape.scale,hidden:false,actorLink:true});await token.parent.createEmbeddedDocuments("Token",[data.toObject()]);}
      const seat=seatFor(vehicle,person);if(seat)await seat.update({"system.seatHarness":false});
      await person.update({"system.onFoot":true,"system.seatedVehicle":"","system.pedestrian":replace({...clone(person.system.pedestrian),encounter:state.id,phase:pedestrianPhase(state),stamp:phaseStamp(state),spent:0,pace:"stationary",prone:false,standingUntil:null,oilSteps:0})});
    }
    await person.update({"system.boarding":replace({})});
    const outcome=`${person.name}: ${operation.action==="door"?"door "+(operation.open?"open":"closed"):operation.action==="board"?"seated":"outside"}`;
    if(operation.action!=="disembark")return outcome;
    // The exit is complete and saved; road effects at the landing square follow it.
    let landing;try{landing=await landingEffects(person,token.parent,state,helpers);}catch(error){return `${outcome}; landing road effects failed (${error.message})`;}
    return landing.length?`${outcome}; ${landing.join("; ")}`:outcome;
  } catch(error){await person.update({"system.boarding":replace({})});return `${person.name}: boarding action cancelled (${error.message})`;}
}
export async function finishIgnition(vehicle,state,{reset=false}={}) {
  const operation=vehicle.system.ignition?.operation;if(!operation?.encounter)return "";
  if(reset||operation.encounter!==state.id){await vehicle.update({"system.ignition.operation":replace({})});return "";}
  if(operation.at>phaseStamp(state))return "";
  const running=installedWorking(vehicle.items.contents,"plant")&&vehicle.system.power.value>0&&!vehicle.system.destroyed;
  await vehicle.update({"system.ignition.running":running,"system.ignition.operation":replace({})});return `${vehicle.name}: ${running?"power unit running":"start cancelled; power unit unavailable"}`;
}
