// SPDX-License-Identifier: GPL-3.0-only
import {conscious as consciousSystem,controlsAvailable} from "../rules/personal-effects.mjs";
import {drySled} from "./aquatic-gear.mjs";
import {besideDoor,boardingDuration,vehicleJumpImpact,vehicleJumpInjury} from "../rules/boarding.mjs";
import {injurePerson} from "./medical.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn,scalePhases} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {representedOnFoot,resting,pedestrianPhase,pedestrianSize} from "../rules/pedestrians.mjs";
import {climbRecord,offGroundRefusal} from "../rules/climbing.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {windShellFitted,windShellClosed,windShellOperation} from "../rules/wind-shell.mjs";
import {SHELL_PHASES,isFunnyCar,shellOpen,shellState} from "../rules/drag-racing.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {motiveSupply} from "../rules/gasoline.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {cycleDown,pickUpRefusal,FALLEN_REASON,PICK_UP_PHASES} from "../rules/fallen-cycle.mjs";
import {wheelsDisabled} from "../rules/movement-readiness.mjs";
import {carryingObstacle} from "../rules/obstacle-carrying.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {gmNotice,failureText,privately as written} from "./gm-notice.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const clone=value=>foundry.utils.deepClone(value??{});
// A world actor is represented only by its own linked counter; unlinked copies
// are separate synthetic actors. A synthetic actor is represented by the token it
// is bound to.
export function linkedFoot(person,scene) {
  if(person.isToken)return scene?.id&&person.token?.parent?.id===scene.id?person.token:undefined;
  // Read the target scene directly: getActiveTokens only sees the scene on the
  // executing client's canvas, which may be a different one.
  return scene?.tokens?.find(token=>token.actorLink&&(token.actorId===person.id||token.actor===person));
}
// A completed landing enters its square like a pedestrian step (spikes, oil, paint).
// Callers run this only after the on-foot state is saved, so a retry cannot repeat it.
async function landingEffects(person,foot,state,helpers) {
  if(!foot||!helpers.afterMove)return [];
  return (await helpers.afterMove(person,foot,[helpers.tokenPose(foot).pose],state)).filter(Boolean);
}
// Foundry can resolve an update without applying it (a cancelling pre-update
// hook, or no change), so each write on these paths is confirmed by reading it back.
async function confirmedUpdate(document,changes,saved,label) {
  await written(`${label} could not be confirmed saved`,()=>document.update(changes));
  if(!saved(document))throw new Error(`${label} was not saved`);
}
// A write or read whose failure reaches a report or message goes through
// written(label,write): its own text goes to the GM's notice and the error
// carries `label` only (issue #190), so the reasons reported here are ours.
// Token coordinates are whole pixels. Try the (at most four) rounded positions,
// away from the vehicle first, and return the first whose final pixel rect is
// inside the scene rectangle and clear of the vehicle and every neighbouring
// counter; per-axis rounding alone can cut into a rotated vehicle or a neighbour.
// Null means no rounding is clear, so the square is refused (automatic placement
// then tries the next one).
const NO_CLEAR_PIXELS="No whole-pixel position for this landing square clears the vehicle and neighbouring counters; choose another square.";
const landingBox=center=>counterCorners({...center,rotation:0},0.25-1e-8,0.25-1e-8);
// Counters a landing pedestrian must not overlap: everything except the source
// vehicle (tested separately), the person's own counter and seated drivers.
function landingObstacles(person,token,helpers) {
  const obstacles=[];
  for(const other of token.parent.tokens)if(other.id!==token.id&&other.actor&&other.actor.uuid!==person.uuid&&!(other.actor.type==="driver"&&other.actor.system.onFoot===false)) {
    const otherShape=helpers.tokenPose(other);obstacles.push(counterCorners(otherShape.pose,otherShape.length-1e-8,otherShape.width-1e-8));
  }
  return obstacles;
}
// The playable scene rectangle in token pixel coordinates, which include padding.
function sceneBounds(scene) {
  const rect=scene.dimensions?.sceneRect;
  if(rect?.width&&rect?.height)return {x:rect.x??0,y:rect.y??0,width:rect.width,height:rect.height};
  return scene.width&&scene.height?{x:0,y:0,width:scene.width,height:scene.height}:null;
}
const withinBounds=(bounds,x,y,extent)=>!bounds||(x>=bounds.x-1e-9&&y>=bounds.y-1e-9&&x+extent<=bounds.x+bounds.width+1e-9&&y+extent<=bounds.y+bounds.height+1e-9);
function landingPixels(point,shape,scene,obstacles) {
  const vehicleCorners=counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8),clearOf=(corners,center)=>!overlaps(landingBox(center),corners);
  const bounds=sceneBounds(scene),extent=0.25*shape.scale;
  const choices=(value,center)=>{const raw=(value-0.125)*shape.scale;return Number.isInteger(raw)?[raw]:value>=center?[Math.ceil(raw),Math.floor(raw)]:[Math.floor(raw),Math.ceil(raw)];};
  for(const x of choices(point.x,shape.pose.x))for(const y of choices(point.y,shape.pose.y)) {
    const center={x:x/shape.scale+0.125,y:y/shape.scale+0.125};
    if(withinBounds(bounds,x,y,extent)&&clearOf(vehicleCorners,center)&&obstacles.every(corners=>clearOf(corners,center)))return {x,y};
  }
  return null;
}
// Actor fields an on-foot commit may have partly saved while onFoot stayed false.
const seatedPedestrian=new WeakMap();
function seatedSnapshot(person,{lastFired=false}={}) {
  const system=person.system,pedestrian=clone(system.pedestrian??{}),changes={"system.sunroofSeat":replace(clone(system.sunroofSeat??{})),"system.onFoot":false,"system.seatedVehicle":system.seatedVehicle??"","system.pedestrian":replace(clone(pedestrian))};
  seatedPedestrian.set(changes,pedestrian);
  if(lastFired)changes["system.lastFired"]=system.lastFired??"";
  return changes;
}
// Undoes a failed commit: restores the counter and the seated actor fields, and
// reports anything not restored with the original error so the GM can reset it.
async function rolledBack(undo,error,person,seated) {
  const problems=[],problem=await undo();
  if(problem)problems.push(`the landing counter was not restored (${problem}), so the GM must reset it`);
  if(person&&seated)try{
    await confirmedUpdate(person,seated,document=>document.system.onFoot===false&&(document.system.seatedVehicle??"")===seated["system.seatedVehicle"]&&JSON.stringify(document.system.pedestrian??{})===JSON.stringify(seatedPedestrian.get(seated))&&(!("system.lastFired" in seated)||(document.system.lastFired??"")===seated["system.lastFired"]),"The seated state");
  }catch(restore){problems.push(`${restore.message.replace(/ was not saved$/," was not restored").replace(/ could not be confirmed saved( \(the GM has the reason\))$/," could not be confirmed restored$1")}, so the GM must reset the seat and phase records`);}
  return problems.length?new Error(`${error.message}; ${problems.join("; ")}`):error;
}
// Places the on-foot counter at the landing square. Returns an undo used only
// while the person is still recorded as seated; it restores the earlier counter
// and resolves to a description of anything it could not confirm.
async function placeLandingCounter(person,token,point,helpers) {
  const scene=token.parent,shape=helpers.tokenPose(token),size=pedestrianSize(scene.grid.distance),hidden=person.system.pedestrian?.boardHidden??false;
  const existing=linkedFoot(person,scene),obstacles=landingObstacles(person,token,helpers);
  const px=landingPixels(point,shape,scene,obstacles);if(!px)throw new Error(NO_CLEAR_PIXELS);
  const vehicleCorners=counterCorners(shape.pose,shape.length-1e-8,shape.width-1e-8),target={x:px.x/shape.scale+0.125,y:px.y/shape.scale+0.125,rotation:0};
  const verify=foot=>{
    const pose=helpers.tokenPose(foot).pose;
    if(Math.abs(pose.x-target.x)>1e-6||Math.abs(pose.y-target.y)>1e-6)throw new Error("The landing counter position was not saved");
    if(Math.abs((foot.rotation??0)%360)>1e-9)throw new Error("The landing counter rotation was not saved");
    if(overlaps(landingBox(pose),vehicleCorners))throw new Error("The landing counter would overlap the vehicle");
    if(obstacles.some(corners=>overlaps(landingBox(pose),corners)))throw new Error("The landing counter would overlap a neighbouring counter");
  };
  if(!existing) {
    // A synthetic actor's counter is its own token; a new token would link to the world actor instead.
    if(person.isToken)throw new Error("This character's own counter is not on this scene.");
    const created=await written("The landing counter could not be confirmed created",async()=>{const data=await person.getTokenDocument({...size,x:px.x,y:px.y,rotation:0,hidden,actorLink:true});return scene.createEmbeddedDocuments("Token",[data.toObject()]);});
    if(!created?.[0])throw new Error("The landing counter was not created");
    const ids=created.map(document=>document.id);
    const undo=async()=>{
      try{await scene.deleteEmbeddedDocuments("Token",ids);}catch(error){gmNotice(`${person.name}: deleting the new landing counter failed: ${failureText(error)}.`);return "deleting the new counter failed (the GM has the reason)";}
      return ids.some(id=>scene.tokens.get(id))?"the new counter is still on the scene":"";
    };
    try{
      const counter=created[0];
      if(counter.actorLink!==true||Math.abs(counter.width-size.width)>1e-9||Math.abs(counter.height-size.height)>1e-9)throw new Error("The landing counter link or size was not saved");
      verify(counter);if((counter.hidden??false)!==hidden)throw new Error("The landing counter visibility was not saved");
    }catch(error){throw await rolledBack(undo,error);}
    return {foot:created[0],undo};
  }
  const foot=existing,before={pose:helpers.tokenPose(foot).pose,hidden:foot.hidden??false,width:foot.width,height:foot.height};
  const undo=async()=>{
    try{await foot.update({width:before.width,height:before.height});await helpers.updatePose(foot,before.pose,shape.scale);await foot.update({hidden:before.hidden});}
    catch(error){gmNotice(`${person.name}: restoring the earlier landing counter failed: ${failureText(error)}.`);return "restoring the earlier counter failed (the GM has the reason)";}
    const pose=helpers.tokenPose(foot).pose,turned=Math.abs(((pose.rotation-before.pose.rotation)%360+540)%360-180)>1e-6;
    return turned||Math.abs(foot.width-before.width)>1e-9||Math.abs(foot.height-before.height)>1e-9||Math.abs(pose.x-before.pose.x)>1e-6||Math.abs(pose.y-before.pose.y)>1e-6||(foot.hidden??false)!==before.hidden?"the earlier counter's size, position, facing or visibility did not save":"";
  };
  try {
    await confirmedUpdate(foot,size,document=>Math.abs(document.width-size.width)<1e-9&&Math.abs(document.height-size.height)<1e-9,"The landing counter size");
    await written("The landing counter position could not be confirmed saved",()=>helpers.updatePose(foot,target,shape.scale));verify(foot);
    await confirmedUpdate(foot,{hidden},document=>(document.hidden??false)===hidden,"The landing counter visibility");
  } catch(error){throw await rolledBack(undo,error);}
  return {foot,undo};
}
async function commitOnFoot(person,state,extra={},extraSaved=()=>true) {
  await confirmedUpdate(person,{"system.onFoot":true,"system.seatedVehicle":"","system.sunroofSeat":replace({}),...extra,"system.pedestrian":replace({...clone(person.system.pedestrian),encounter:state.id,phase:pedestrianPhase(state),stamp:phaseStamp(state),spent:0,pace:"stationary",prone:false,standingUntil:null,oilSteps:0,ditchClimb:null,movedPhase:pedestrianPhase(state)})},
    document=>{const saved=document.system.pedestrian??{};return document.system.onFoot===true&&document.system.seatedVehicle===""&&saved.encounter===state.id&&saved.stamp===phaseStamp(state)&&saved.pace==="stationary"&&saved.prone===false&&saved.oilSteps===0&&extraSaved(document);},"The on-foot state");
}
const isOutside=(person,state)=>representedOnFoot(person.system,state.participants.includes(person.uuid));
const seatFor=(vehicle,person)=>vehicle.items.find(item=>item.system.kind==="safetySeat"&&item.system.location!=="cargo"&&item.system.assignedCrew===person.id&&item.system.durability.value>0);
function conscious(person) {if(!consciousSystem(person.system))throw new Error("This character cannot act.");}
function crewMember(vehicle,person) {const inSidecar=Boolean(vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached&&vehicle.system.sidecar?.passengerId===person.id);if(!vehicle.system.crew.some(member=>member.actorId===person.id)&&!inSidecar)throw new Error("Reserve this person's crew position before the encounter.");}
function available(person,state,{firingAction=true}={}) {
  conscious(person);
  if(person.system.boarding?.encounter)throw new Error("Finish the pending door or boarding action first.");
  if(person.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before a door or seat action.");
  const up=climbRecord(person.system.pedestrian,state);if(up)throw new Error(offGroundRefusal(up));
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
// Checks one landing centre: beside the door, on the scene, unoccupied, and with
// a whole-pixel rounding clear of the vehicle and every neighbouring counter.
function checkLanding(person,token,shape,side,point,helpers) {
  if(!besideDoor(point,shape.pose,side,shape.length,shape.width))throw new Error("Choose an adjacent exit square beside the selected door.");
  if(!withinBounds(sceneBounds(token.parent),(point.x-0.125)*shape.scale,(point.y-0.125)*shape.scale,0.25*shape.scale))throw new Error("The exit square leaves the scene.");
  const obstacles=landingObstacles(person,token,helpers);
  if(obstacles.some(corners=>overlaps(landingBox(point),corners)))throw new Error("The exit square is occupied.");
  // The saved counter is the rounded pixel rect, so that is what must be clear.
  if(!landingPixels(point,shape,token.parent,obstacles))throw new Error(NO_CLEAR_PIXELS);
  return point;
}
// Pedestrian steps are relative to the counter, so a landing need not sit on an
// absolute quarter-inch grid. Explicit squares do; automatic placement tries the
// nearby quarter-inch squares and then, because a diagonal vehicle can leave no
// clear quarter-inch square in the door band, positions flush with the door side.
// A stored exit point (already validated when the exit began) is rechecked as is.
async function destination(person,token,payload,helpers,{stored=false}={}) {
  // Checked before any roll or write: a synthetic actor cannot get a new counter.
  if(person.isToken&&!linkedFoot(person,token.parent))throw new Error("This character's own counter is not on this scene.");
  const shape=helpers.tokenPose(token),side=choice(payload.side,["left","right"],"exit side");
  if(payload.exitX===undefined&&payload.exitY===undefined) {
    const angle=shape.pose.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),sign=side==="left"?-1:1,offset=shape.width/2+0.125;
    const x=Math.round((shape.pose.x+sign*cos*offset-0.125)*4)/4+0.125,y=Math.round((shape.pose.y+sign*sin*offset-0.125)*4)/4+0.125;
    const candidates=[];for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)candidates.push({x:x+dx*0.25,y:y+dy*0.25,rotation:0,distance:dx*dx+dy*dy});
    candidates.sort((a,b)=>a.distance-b.distance);
    // Flush: the unrotated counter's half-extent across the door side, plus a hair.
    const flush=shape.width/2+0.125*(Math.abs(cos)+Math.abs(sin))+1e-6;
    for(let step=0;step*0.25<=shape.length/2+0.125+1e-8;step++)for(const forward of step?[step*0.25,-step*0.25]:[0])
      candidates.push({x:shape.pose.x+sign*cos*flush+sin*forward,y:shape.pose.y+sign*sin*flush-cos*forward,rotation:0});
    for(const {x,y} of candidates)try{return checkLanding(person,token,shape,side,{x,y,rotation:0},helpers);}catch{}
    throw new Error("No free adjacent exit square; choose another door or an explicit square.");
  }
  const point={x:finite(payload.exitX,"Exit square X",{min:0.125}),y:finite(payload.exitY,"Exit square Y",{min:0.125}),rotation:0};
  if(!stored&&(!Number.isInteger((point.x-0.125)*4)||!Number.isInteger((point.y-0.125)*4)))throw new Error("Choose the center of a quarter-inch exit square (0.125 plus quarter-inch steps).");
  return checkLanding(person,token,shape,side,point,helpers);
}

// Classic p. 30: five turns to push the driver out and move someone else into the seat.
const DRIVER_CHANGE_PHASES=25;
const assignedDriver=vehicle=>game.actors.get(vehicle.system.crew.find(member=>member.role==="driver")?.actorId);
const trapped=(vehicle,state)=>state.collapseTraps?.[vehicle.uuid]>phaseStamp(state);
const stillAboard=(driver,vehicle,state)=>Boolean(driver)&&!isOutside(driver,state)&&(!driver.system.seatedVehicle||driver.system.seatedVehicle===vehicle.uuid);
// Why a change of driver under way no longer applies, or "". Checked at every phase.
function driverChangeEnded(vehicle,operation,state) {
  const ruleset=activeRuleset(state);
  const driver=assignedDriver(vehicle);
  if((driver?.id??"")!==operation.driver)return "the driver's seat changed";
  if(stillAboard(driver,vehicle,state)&&windShellClosed(vehicle.system.design))return "the wind shell closed before the driver could get out";
  if(stillAboard(driver,vehicle,state)&&trapped(vehicle,state))return "rubble traps the driver";
  return stillAboard(driver,vehicle,state)&&controlsAvailable(driver.system,{ruleset})?"the driver can drive again":"";
}
// Puts someone aboard out on a checked square beside the vehicle.
async function putOut(occupant,vehicle,token,square,state,helpers) {
  const seated=seatedSnapshot(occupant),placed=await placeLandingCounter(occupant,token,square,helpers),reports=[];
  try{await commitOnFoot(occupant,state);}
  catch(error){if(occupant.system.onFoot!==true)throw await rolledBack(placed.undo,error,occupant,seated);reports.push(`review ${occupant.name}'s partly saved on-foot state (${error.message})`);}
  reports.push(await completeExit(occupant,vehicle,placed.foot,state,helpers));
  return reports;
}
const pickUpRefused=vehicle=>pickUpRefusal({family:vehicleFamily(vehicle.system.design.body),vehicle:vehicle.system,items:vehicle.items.contents,wheelsOut:wheelsDisabled(vehicle.system,vehicle.items.contents)});
// Why a pick-up under way no longer applies, or "". Checked at every phase.
function pickUpEnded(person,vehicle,operation,ruleset) {
  if(cycleDown(vehicle.system.turnState)&&vehicle.system.turnState.fallenCycle.id!==operation.fall)return "the cycle has fallen again";
  return pickUpRefused(vehicle)??(controlsAvailable(person.system,{ruleset})?"":"this character can't act");
}
// The cycle comes up (Classic p. 45): anyone still lying on it is moved off first, then one write stands it up and
// restarts it, and the person's record is cleared last. A repeat finds it upright and only clears the record.
async function finishPickUp(person,vehicle,token,operation,state,helpers) {
  const reports=[],other=operation.side==="left"?"right":"left";
  for(const rider of helpers.occupants(vehicle,state)) {
    let square;try{square=await destination(rider,token,{side:other},helpers);}catch{square=await destination(rider,token,{side:operation.side},helpers);}
    reports.push(...await putOut(rider,vehicle,token,square,state,helpers));
  }
  const running=installedWorking(vehicle.items.contents,"plant")&&motiveSupply(vehicle.system,vehicle.items.contents)>0;
  await confirmedUpdate(vehicle,{"system.turnState.fallenCycle":null,"system.ignition.running":running,"system.ignition.operation":replace({})},document=>document.system.turnState?.fallenCycle==null&&document.system.ignition?.running===running,"The upright cycle");
  await written("The finished pick-up record could not be confirmed cleared",()=>person.update({"system.boarding":replace({})}));
  return [`${person.name}: has picked up ${vehicle.name}${running?" and restarted it":", but it has no fuel to start"}`,...reports].join("; ");
}
// Letting go early: the cycle stays down and the time is lost.
export async function stopPickUp(person,payload,state,user) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to stop picking up a cycle.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase to stop picking up a cycle.");
  if(person.system.boarding?.action!=="pickUpCycle")throw new Error("This character isn't picking up a cycle.");
  await confirmedUpdate(person,{"system.boarding":replace({})},document=>!document.system.boarding?.encounter,"The stopped pick-up");
  return `${person.name}: stops picking up the cycle; it stays down.`;
}
// The change itself: the old driver out beside the vehicle, then the seats and the finished record. A failure between
// the two leaves the driver outside and the seat free, so the change can be started again.
async function finishDriverChange(person,vehicle,token,operation,state,helpers) {
  const driver=assignedDriver(vehicle),reports=[];
  if(stillAboard(driver,vehicle,state)) {
    const point=operation.point??await destination(driver,token,{side:operation.side},helpers);
    // The square may have been taken since: any free one on that side will do.
    let square;try{square=await destination(driver,token,{side:operation.side,exitX:point.x,exitY:point.y},helpers,{stored:true});}
    catch{square=await destination(driver,token,{side:operation.side},helpers);}
    reports.push(...await putOut(driver,vehicle,token,square,state,helpers));
  }
  const seat=seatFor(vehicle,person);
  if(seat?.system.seatHarness)await confirmedUpdate(seat,{"system.seatHarness":false},document=>document.system.seatHarness===false,"The seat harness release");
  await written("The new driver could not be confirmed saved",()=>helpers.seatDriver(vehicle,person));
  if(assignedDriver(vehicle)!==person)throw new Error("the new driver was not saved");
  await written("The finished boarding record could not be confirmed cleared",()=>person.update({"system.boarding":replace({})}));
  return [`${person.name}: now drives ${vehicle.name}`,...reports].join("; ");
}

export async function boardingAction(person,action,payload,state,user,helpers) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to use a vehicle seat.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase for boarding actions.");
  const token=await fromUuid(payload.targetUuid),vehicle=token?.actor;
  if(token?.documentName!=="Token"||vehicle?.type!=="vehicle"||!vehicle.testUserPermission(user,"OWNER")||!token.testUserPermission(user,"OWNER")||!state.participants.includes(vehicle.uuid))throw new Error("Target an owned vehicle in this encounter.");
  if(person.system.seatedVehicle&&person.system.seatedVehicle!==vehicle.uuid)throw new Error("This person occupies a different vehicle.");
  // Anyone beside a fallen cycle can pick it up, crew or not.
  if(action!=="pickUpCycle")crewMember(vehicle,person);
  available(person,state,{firingAction:!["startVehicle","stopVehicle"].includes(action)});
  const windAction=action==="jettisonWindShell"||(action==="door"&&windShellFitted(vehicle.system.design));
  if(!windAction||vehicle.system.destroyed||isOutside(person,state))readyVehicle(vehicle);
  if(["board","disembark"].includes(action)&&windShellClosed(vehicle.system.design))throw new Error("Open the wind shell before getting on or off.");
  if(["board","changeDriver","startVehicle"].includes(action)&&cycleDown(vehicle.system.turnState))throw new Error(FALLEN_REASON);
  const side=choice(payload.side,["left","right"],"door side"),outside=isOutside(person,state),cycle=vehicleFamily(vehicle.system.design.body)==="cycle",funnyCar=isFunnyCar(vehicle.system.design.body),seat=seatFor(vehicle,person);
  let foot;
  if(outside)foot=checkBeside(person,token,side,helpers,state);
  if(foot&&!foot.testUserPermission(user,"OWNER"))throw new Error("Use this character's owned pedestrian token.");
  const base={encounter:state.id,vehicle:vehicle.uuid,token:token.uuid,side};
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  if(action==="startVehicle"||action==="stopVehicle") {
    if(!controlsAvailable(person.system,{ruleset}))throw new Error("This character cannot operate vehicle controls.");
    if(outside||vehicle.system.crew.find(member=>member.actorId===person.id)?.role!=="driver")throw new Error("The seated driver operates ignition.");
    if(action==="stopVehicle") {
      await vehicle.update({"system.ignition.running":false,"system.ignition.operation":replace({})});return `${vehicle.name}: power unit switched off.`;
    }
    if(vehicle.system.ignition?.running!==false)throw new Error("The vehicle is already running.");
    if(vehicle.system.ignition?.operation?.encounter)throw new Error("The vehicle is already starting.");
    if(!installedWorking(vehicle.items.contents,"plant")||motiveSupply(vehicle.system,vehicle.items.contents)<=0)throw new Error("Starting requires an operational power unit with fuel.");
    const startPhases=3*perTurn;
    await vehicle.update({"system.ignition.operation":replace({encounter:state.id,at:phaseStamp(state)+startPhases})});
    return `${vehicle.name}: starting; movement available after ${startPhases===15?"fifteen":startPhases} phases. Weapons remain available.`;
  }
  if(windAction) {
    if(action==="jettisonWindShell"&&outside)throw new Error("Only a rider can jettison the wind shell.");
    const {motion,phases}=windShellOperation(vehicle.system.design,action,payload.open,{ruleset});
    const path="system.design.windShellState.motion";
    await confirmedUpdate(vehicle,{[path]:motion},document=>document.system.design.windShellState.motion===motion,"Wind shell operation");
    try {
      const boarding={...base,action,motion,open:motion==="opening",outside,at:phaseStamp(state)+phases};
      await confirmedUpdate(person,{"system.boarding":replace(boarding)},document=>document.system.boarding?.motion===motion,"Rider operation");
    } catch(error) {
      await vehicle.update({[path]:""});
      throw error;
    }
  } else if(action==="door") {
    if(cycle)throw new Error("Cycles have no enclosed door.");
    if(typeof payload.open!=="boolean")throw new Error("Choose open or close.");
    if(funnyCar) {
      const current=shellState(vehicle.system.doors);
      if(payload.open) {
        if(current==="open"||current==="raising")throw new Error("The body shell is already open or raising.");
        if(current==="lowering")throw new Error("Wait for the body shell to finish lowering first.");
      } else {
        if(current==="closed"||current==="lowering")throw new Error("The body shell is already closed or lowering.");
        if(current==="raising")throw new Error("Wait for the body shell to finish raising first.");
      }
      const moving=payload.open?"raising":"lowering";
      // Compendium 1990 p. 75: raising or lowering the hinged body shell takes 5 full seconds (25 phases), during
      // which the car has no front or side armor.
      await confirmedUpdate(vehicle,{"system.doors.shell":moving},document=>shellState(document.system.doors)===moving,"The body shell state");
      try {
        await person.update({"system.boarding":replace({...base,action,open:payload.open,shell:true,outside,at:phaseStamp(state)+scalePhases(SHELL_PHASES,ruleset)})});
      } catch(error) {
        await vehicle.update({"system.doors.shell":current}).catch(()=>{});
        throw error;
      }
    } else {
      if(Boolean(vehicle.system.doors?.[side])===payload.open)throw new Error("The door is already in that position.");
      await person.update({"system.boarding":replace({...base,action,open:payload.open,outside,at:phaseStamp(state)+perTurn})});
    }
  } else if(action==="board") {
    if(!outside)throw new Error("This person is already seated.");
    drySled(person);
    if(funnyCar?!shellOpen(vehicle.system.doors):!cycle&&!vehicle.system.doors?.[side])throw new Error(funnyCar?"Raise the body shell before entering.":"Open the door before entering.");
    if(typeof payload.harness!=="boolean")throw new Error("Choose whether to engage the seat harness.");
    await person.update({"system.boarding":replace({...base,action,harness:Boolean(seat&&payload.harness),seat:seat?.id??"",at:phaseStamp(state)+boardingDuration("enter",{seat:Boolean(seat),harness:payload.harness,ruleset}),foot:foot.uuid,hiddenBefore:foot.hidden??false})});
  } else if(action==="disembark") {
    if(outside)throw new Error("This person is already outside.");
    if(trapped(vehicle,state))throw new Error("Rubble still traps the occupants of this vehicle.");
    if(funnyCar?!shellOpen(vehicle.system.doors):!cycle&&!vehicle.system.doors?.[side])throw new Error(funnyCar?"Raise the body shell before leaving.":"Open the door before leaving.");
    const point=await destination(person,token,payload,helpers);
    await person.update({"system.boarding":replace({...base,action,point,at:phaseStamp(state)+boardingDuration("exit",{seat:Boolean(seat),harness:seat?.system.seatHarness===true,ruleset})})});
  } else if(action==="pickUpCycle") {
    const refusal=pickUpRefused(vehicle);if(refusal)throw new Error(refusal);
    if(!outside)throw new Error("Get off the cycle before picking it up.");
    if(!controlsAvailable(person.system,{ruleset}))throw new Error("This character cannot act.");
    if(carryingObstacle(person.system))throw new Error("Put the obstacle down before picking up a cycle.");
    const riders=helpers.occupants(vehicle,state),able=riders.find(rider=>consciousSystem(rider.system));
    if(able)throw new Error(`${able.name} is still on the cycle and must get off it first.`);
    // Registered now: they are moved off it when it comes up.
    for(const rider of riders)if(!state.participants.includes(rider.uuid)) {
      await confirmedUpdate(rider,{"system.onFoot":false,"system.seatedVehicle":vehicle.uuid},document=>document.system.onFoot===false&&document.system.seatedVehicle===vehicle.uuid,"The rider's seated state");
      await helpers.saveEncounter({...state,participants:[...state.participants,rider.uuid]});state.participants.push(rider.uuid);
    }
    await person.update({"system.boarding":replace({...base,action,outside,fall:vehicle.system.turnState.fallenCycle.id,at:phaseStamp(state)+scalePhases(PICK_UP_PHASES,ruleset)})});
  } else if(action==="changeDriver") {
    if(outside)throw new Error("Board the vehicle first.");
    const driver=assignedDriver(vehicle),aboard=stillAboard(driver,vehicle,state);
    if(driver===person)throw new Error("This person is already the driver.");
    if(aboard&&windShellClosed(vehicle.system.design))throw new Error("Open the wind shell before putting the driver outside.");
    if(aboard&&trapped(vehicle,state))throw new Error("Rubble still traps the driver.");
    if(aboard&&controlsAvailable(driver.system,{ruleset}))throw new Error("The driver can still drive.");
    // Checked and registered now: the driver is put out beside the vehicle when the change finishes.
    const point=aboard?await destination(driver,token,{side},helpers):null;
    if(aboard&&!state.participants.includes(driver.uuid)) {
      await confirmedUpdate(driver,{"system.onFoot":false,"system.seatedVehicle":vehicle.uuid},document=>document.system.onFoot===false&&document.system.seatedVehicle===vehicle.uuid,"The driver's seated state");
      await helpers.saveEncounter({...state,participants:[...state.participants,driver.uuid]});state.participants.push(driver.uuid);
    }
    await person.update({"system.boarding":replace({...base,action,driver:driver?.id??"",point,at:phaseStamp(state)+scalePhases(DRIVER_CHANGE_PHASES,ruleset)})});
  } else throw new Error("Unknown boarding action.");
  // Reserve the person's action and keep their clock in the encounter while seated.
  if(!state.participants.includes(person.uuid))state.participants.push(person.uuid);
  await person.update({...(outside?{}:{"system.onFoot":false,"system.seatedVehicle":vehicle.uuid}),"system.pedestrian.pace":"stationary","system.pedestrian.encounter":state.id,"system.pedestrian.phase":pedestrianPhase(state),"system.pedestrian.stamp":phaseStamp(state),"system.lastFired":`${state.id}:${state.turn}`});
  await helpers.saveEncounter(state);
  // Only an accepted attempt from outside can set off the system. Record
  // the attempt first so its encounter write cannot erase a queued burst.
  const alarm=outside&&(action==="board"||action==="door"&&payload.open)
    ?await helpers.answerIntrusion(vehicle,token,state):"";
  return `${person.name}: ${windAction?person.system.boarding.motion+" wind shell":action==="door"?(funnyCar?(payload.open?"raising":"lowering")+" body shell (front and side armor exposed)":(payload.open?"opening":"closing")+" door"):action==="board"?"entering seat":action==="changeDriver"?"taking the driver's seat":action==="pickUpCycle"?`picking up ${vehicle.name}`:"leaving seat"}; ${person.system.boarding.at-phaseStamp(state)} phases.${alarm?" "+alarm:""}`;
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
  if(trapped(vehicle,state))throw new Error("Rubble still traps the occupants of this vehicle.");
  if(windShellClosed(vehicle.system.design))throw new Error("Open the wind shell before jumping off.");
  if(isFunnyCar(vehicle.system.design.body)&&!shellOpen(vehicle.system.doors))throw new Error("Raise the body shell first: a lift-body drag racer has no doors.");
  const ruleset=activeRuleset(state);
  const impact=vehicleJumpImpact(Number(vehicle.system.speed??0),{surface:vehicle.system.conditions?.surface??"paved",ruleset});
  choice(payload.side,["left","right"],"jump side");const seat=seatFor(vehicle,person);
  if(seat?.system.seatHarness===true)throw new Error("A harnessed occupant cannot jump; release the harness through the timed exit.");
  const point=await destination(person,token,payload,helpers);
  const rolled=impact.formula?await helpers.roll(impact.formula):null,amount=vehicleJumpInjury(impact,rolled?.total);
  // Membership first: an occupant not yet in the encounter must be registered
  // before leaving the vehicle, and staying registered while seated is harmless.
  // An unregistered occupant may be seated only because they are unregistered
  // (onFoot unset). Record them as seated first, so registration keeps them aboard
  // if a later step fails and a saved onFoot:true can only come from the commit.
  if(!state.participants.includes(person.uuid)) {
    if(person.system.onFoot!==false||person.system.seatedVehicle!==vehicle.uuid)await confirmedUpdate(person,{"system.onFoot":false,"system.seatedVehicle":vehicle.uuid},document=>document.system.onFoot===false&&document.system.seatedVehicle===vehicle.uuid,"The seated state");
    // Persist a copy first so a failed save does not leave the person registered in memory.
    await helpers.saveEncounter({...state,participants:[...state.participants,person.uuid]});state.participants.push(person.uuid);
  }
  // A cycle nobody able is left on falls over once it stops. Saved before the jump: if the jump then fails, the rider
  // still aboard clears it when the cycle next stops.
  if(vehicleFamily(vehicle.system.design.body)==="cycle")await confirmedUpdate(vehicle,{"system.turnState.riderJumped":true},document=>document.system.turnState?.riderJumped===true,"The riderless cycle");
  const seated=seatedSnapshot(person,{lastFired:true}),{foot,undo}=await placeLandingCounter(person,token,point,helpers);
  const turnKey=`${state.id}:${state.turn}`;
  try{await commitOnFoot(person,state,{"system.lastFired":turnKey},document=>document.system.lastFired===turnKey);}
  catch(error){
    // Roll the counter back only while the person is still seated; a partly saved
    // on-foot state keeps its counter and is reported for GM review instead.
    if(person.system.onFoot===true)throw new Error(`${person.name} is now on foot, but the jump state did not save fully (${error.message}); no jump injury or landing effects were applied, so the GM must review the jump.`);
    throw await rolledBack(undo,error,person,seated);
  }
  const dice=impact.formula?`${impact.formula} at ${impact.collisionSpeed} mph rolled ${rolled.total}`:`no injury at ${impact.collisionSpeed} mph`;
  const done=`${person.name}: jumped from ${vehicle.name} at ${Math.abs(vehicle.system.speed)} mph; ${dice}, ${amount} injury.`;
  let injury="";
  try{injury=amount>0?await injurePerson(person,amount,state,{physicalImpact:true,cause:"vehicle jump"}):"";}
  catch(error){const rest="the GM must record it and resolve the landing square's road effects.";throw Object.assign(new Error(`${done} The jump is complete and cannot be repeated, but the ${amount}-point jump injury was not applied (${failureText(error)}); ${rest}`),{publicMessage:`${done} The jump is complete and cannot be repeated, but the ${amount}-point jump injury was not applied (the GM has the reason); ${rest}`});}
  let landing;
  try{landing=await landingEffects(person,foot,state,helpers);}
  catch(error){const head=`${done}${injury?` ${injury}`:""} The jump is complete and cannot be repeated, but the landing square's road effects failed`;throw Object.assign(new Error(`${head} (${failureText(error)}); the GM must resolve them.`),{publicMessage:`${head} (the GM has the reason); the GM must resolve them.`});}
  return `${done}${injury?` ${injury}`:""}${landing.length?` ${landing.join("; ")}.`:""} Movement and firing resume next turn.`;
}

export async function finishBoarding(person,state,helpers,{reset=false}={}) {
  const operation=clone(person.system.boarding);if(!operation.encounter)return "";
  const revertShell=async vehicle=>{
    if(operation.motion&&vehicle?.system.design.windShellState?.motion===operation.motion)await vehicle.update({"system.design.windShellState.motion":""});
    if(!operation.shell||!vehicle)return;
    const expected=operation.open?"raising":"lowering";
    if(shellState(vehicle.system.doors)===expected)await vehicle.update({"system.doors.shell":operation.open?"closed":"open"});
  };
  if(reset||operation.encounter!==state.id){const token=operation.shell||operation.motion?await fromUuid(operation.token).catch(()=>null):null;await revertShell(token?.actor);await person.update({"system.boarding":replace({})});return "";}
  const token=await fromUuid(operation.token),vehicle=token?.actor;
  let invalid=!vehicle||vehicle.system.destroyed||(vehicle.system.speed!==0&&(!operation.motion||operation.outside))||!consciousSystem(person.system);
  if(!invalid&&operation.action==="disembark"&&trapped(vehicle,state)){
    await person.update({"system.boarding":replace({})});
    return `${person.name}: exit cancelled, rubble traps the occupants`;
  }
  if(!invalid&&operation.outside)try{checkBeside(person,token,operation.side,helpers,state);}catch{invalid=true;}
  if(invalid){await revertShell(vehicle);await person.update({"system.boarding":replace({})});return `${person.name}: boarding action cancelled; person or vehicle unavailable`;}
  const ruleset=activeRuleset(state);
  const ended=operation.action==="changeDriver"?driverChangeEnded(vehicle,operation,state):operation.action==="pickUpCycle"?pickUpEnded(person,vehicle,operation,ruleset):"";
  if(ended){await person.update({"system.boarding":replace({})});return `${person.name}: boarding action cancelled (${ended})`;}
  if(operation.at>phaseStamp(state))return "";
  try {
    if(operation.action==="pickUpCycle")return await finishPickUp(person,vehicle,token,operation,state,helpers);
    crewMember(vehicle,person);
    if(operation.action==="changeDriver")return await finishDriverChange(person,vehicle,token,operation,state,helpers);
    const funnyCar=isFunnyCar(vehicle.system.design.body);
    if(operation.motion) {
      const report=await helpers.finishWindShell(vehicle,operation);
      await revertShell(vehicle);
      await written("The wind shell action could not be cleared",()=>person.update({"system.boarding":replace({})}));
      return `${person.name}: ${report}`;
    }
    if(["board","disembark"].includes(operation.action)&&windShellClosed(vehicle.system.design))throw new Error("the wind shell closed before the rider could get on or off");
    if(operation.action==="door") {
      if(operation.shell)await written("The body shell change could not be confirmed saved",()=>vehicle.update({"system.doors.shell":operation.open?"open":"closed"}));
      else await written("The door change could not be confirmed saved",()=>vehicle.update({[`system.doors.${operation.side}`]:operation.open}));
    } else if(operation.action==="board") {
      drySled(person);
      checkBeside(person,token,operation.side,helpers,state);
      if(funnyCar?!shellOpen(vehicle.system.doors):vehicleFamily(vehicle.system.design.body)!=="cycle"&&!vehicle.system.doors?.[operation.side])throw new Error(funnyCar?"body shell closed":"door closed");
      const seat=seatFor(vehicle,person);if(operation.seat&&seat?.id!==operation.seat)throw new Error("seat unavailable");
      const foot=await written("The pedestrian token could not be read",()=>fromUuid(operation.foot));if(!foot)throw new Error("pedestrian token missing");
      await written("The pedestrian token could not be confirmed hidden",()=>foot.update({hidden:true}));if(seat)await written("The seat harness could not be confirmed saved",()=>seat.update({"system.seatHarness":operation.harness}));
      await written("The seated state could not be confirmed saved",()=>person.update({"system.onFoot":false,"system.seatedVehicle":vehicle.uuid,"system.pedestrian.boardHidden":operation.hiddenBefore,"system.pedestrian.ditchClimb":null}));
    } else if(operation.action==="disembark") {
      // A record left behind after a completed exit is only cleared, never replayed.
      if(person.system.onFoot===true){await written("The finished exit record could not be confirmed cleared",()=>person.update({"system.boarding":replace({})}));return `${person.name}: outside`;}
      if(funnyCar?!shellOpen(vehicle.system.doors):vehicleFamily(vehicle.system.design.body)!=="cycle"&&!vehicle.system.doors?.[operation.side])throw new Error(funnyCar?"body shell closed":"door closed");
      const point=await destination(person,token,{side:operation.side,exitX:operation.point.x,exitY:operation.point.y},helpers,{stored:true});
      const seated=seatedSnapshot(person),{foot,undo}=await placeLandingCounter(person,token,point,helpers);
      // The exit record is cleared in the same write that puts the person on foot,
      // so no state exists where they are outside but the exit is still pending.
      try{await commitOnFoot(person,state,{"system.boarding":replace({})},document=>!document.system.boarding?.encounter);}
      catch(error){
        if(person.system.onFoot!==true)throw await rolledBack(undo,error,person,seated);
        try{await person.update({"system.boarding":replace({})});}catch{}
        return `${await completeExit(person,vehicle,foot,state,helpers)}; review the partly saved on-foot state (${error.message})`;
      }
      return completeExit(person,vehicle,foot,state,helpers);
    }
    await written("The finished boarding record could not be confirmed cleared",()=>person.update({"system.boarding":replace({})}));return `${person.name}: ${operation.action==="door"?(operation.shell?"body shell "+(operation.open?"raised (front and side armor exposed)":"lowered"):"door "+(operation.open?"open":"closed")):"seated"}`;
  } catch(error){await revertShell(vehicle);await written("The cancelled boarding record could not be confirmed cleared",()=>person.update({"system.boarding":replace({})}));return `${person.name}: boarding action cancelled (${error.message})`;}
}
// Runs once, after the on-foot commit has also cleared the exit record.
// Harness release and road effects are reported, not retried.
async function completeExit(person,vehicle,foot,state,helpers) {
  const outcome=`${person.name}: outside`,problems=[];
  const seat=seatFor(vehicle,person);
  if(seat)try{await confirmedUpdate(seat,{"system.seatHarness":false},document=>document.system.seatHarness===false,"The seat harness release");}catch(error){problems.push(`${error.message}; the GM must release it`);}
  let landing=[];
  try{landing=await landingEffects(person,foot,state,helpers);}catch(error){gmNotice(`${person.name}: the landing road effects failed: ${failureText(error)}.`);problems.push("landing road effects failed (the GM has the reason); the GM must resolve them");}
  return [outcome,...landing,...problems.map(problem=>`exit complete, but ${problem}`)].join("; ");
}
export async function finishIgnition(vehicle,state,{reset=false}={}) {
  const operation=vehicle.system.ignition?.operation;if(!operation?.encounter)return "";
  if(reset||operation.encounter!==state.id){await vehicle.update({"system.ignition.operation":replace({})});return "";}
  if(operation.at>phaseStamp(state))return "";
  const running=installedWorking(vehicle.items.contents,"plant")&&motiveSupply(vehicle.system,vehicle.items.contents)>0&&!vehicle.system.destroyed;
  await vehicle.update({"system.ignition.running":running,"system.ignition.operation":replace({})});return `${vehicle.name}: ${running?"power unit running":"start cancelled; power unit unavailable"}`;
}
