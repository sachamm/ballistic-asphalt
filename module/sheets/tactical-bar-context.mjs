// SPDX-License-Identifier: GPL-3.0-only
import {raceLineChoices,raceView} from "../services/race-laps.mjs";
import {bodyFreezerPanel} from "../services/body-freezer.mjs";
import {secondPlantPanel} from "../services/second-plant.mjs";
// Read-only Foundry adapter. Resolve documents afresh on every render and dispatch.
// No placeables, Documents, or world collections cross the VM boundary.
import {encounter, boundaryCollisionPreview, collisionPreview, tokenPose, vehicleWaterNames} from "../services/gameplay.mjs";
import {phaseDebrisStatus} from "../services/debris-production.mjs";
import {analyzeParticipantConflicts, buildRepairRosterPreview} from "../services/occupancy-reconciliation.mjs";
import {guidanceOperator} from "../services/remote-guidance.mjs";
import {footAllowance, footSpeed, runningLimit} from "../services/pedestrians.mjs";
import {carriedByActor} from "../services/rigs.mjs";
import {towingActorOf} from "../services/trailers.mjs";
import {worldPublications} from "../services/publications.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "../rules/ruleset.mjs";
import {currentRuleset} from "../services/ruleset.mjs";
import {projectPhaseObligations} from "../rules/movement-obligations.mjs";
import {reflexRankMap} from "../rules/movement-order.mjs";
import {controllerId} from "../rules/substitute-driver.mjs";
import {originalConstruction, installedPlantType} from "../rules/construction.mjs";
import {builtArmorTypes} from "../rules/armor-type-change.mjs";
import {builtTires} from "../rules/tire-change.mjs";
import {builtArmor, installedArmorView} from "../rules/record-locks.mjs";
import {validateRulesContext} from "../rules/profiles.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {OVERSPEED_SOURCE} from "../rules/plant-overspeed.mjs";
import {vehicleJumpImpact, besideDoor} from "../rules/boarding.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {resting} from "../rules/pedestrians.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {isFunnyCar, shellOpen} from "../rules/drag-racing.mjs";
import {contactKey, readContacts} from "../rules/collision-contact.mjs";
import {conformToAdvance, pushesAgainst} from "../rules/vehicle-impact.mjs";
import {validateBoundaryDecision} from "../rules/boundary-collision.mjs";
import {hoverHeading} from "../rules/amphibious.mjs";
import {ordinaryMoveEnd} from "../rules/move-plan.mjs";
import {arcFacing, counterCorners, overlaps} from "../rules/geometry.mjs";
import {counterDimensions, vehicleArc} from "../rules/vehicles.mjs";
import {contactPlaces, counterLayout, isLongBody, isTruckBody, placeLabel, longCounterOffset, longDefaultPlace, mountLayout} from "../rules/armor-locations.mjs";
import {counterParts, firingPoint, lineLength} from "../rules/line-of-fire.mjs";
import {turretBlockedEnd} from "../rules/turrets.mjs";
import {ammunitionSupply} from "../rules/ammunition.mjs";
import {DROPPED_KINDS, equipmentInspector} from "../rules/equipment.mjs";
import {vehicleWeaponFireBlocker} from "../rules/weapon-readiness.mjs";
import {firingArcPlan} from "./firing-arc-overlay.mjs";
import {participantLabel, sceneTokenCandidates} from "./scene-targets.mjs";
import {filterVisibleRegions} from "./preview-core.mjs";
import {sideElevationInput} from "./side-elevation.mjs";
import {oppositeDirections, rammerTicked} from "./tactical-bar-inputs.mjs";
import {projectOccupantsAndOperator} from "./tactical-bar-state.mjs";

import {fixedObstacleChoices,ditchFallChoices} from "../rules/fixed-obstacle-collision.mjs";
import {rubbleChoices} from "../rules/rubble-vehicles.mjs";
import {terrainRegionSources,collisionRegionSources} from "../services/terrain-regions.mjs";
import {catalogJumpsOn} from "../services/catalog-jumps.mjs";
import {remoteMineFields} from "./remote-mine-fields.mjs";

function encounterTools(vehicle,source,state,user) {
  if(!vehicle||!source)return {};
  const token=source.document,scene=token.parent;
  const tools={mines:[],nightCombat:Boolean(state.nightCombat)};
  if(state.remoteMines?.some(record=>record.layer===vehicle.uuid))try {
    const fields=remoteMineFields({uuid:vehicle.uuid,getActiveTokens:()=>[token]},state);
    tools.mines=fields.filter(field=>user.isGM||scene?.drawings?.get?.(field.id)?.object?.visible===true);
  } catch {
    // A damaged drawing must not prevent unrelated commands.
  }
  if(!user.isGM)return tools;
  try {
    const regions=collisionRegionSources(scene,token,state);
    tools.terrain={obstacle:fixedObstacleChoices(regions).options,rubble:rubbleChoices(regions).options,
      ditch:ditchFallChoices(terrainRegionSources(scene,token)).options};
  } catch {
    // An unreadable Region must not block the rest of the bar.
  }
  try {tools.catalogJumps=catalogJumpsOn(state);} catch {tools.catalogJumps=false;}
  return tools;
}

const list=value=>value?.contents??(value instanceof Map?[...value.values()]:Array.from(value??[]));
const plain=value=>structuredClone(value?.toObject?.()??value);
const owns=(doc,user)=>Boolean(doc&&user&&(user.isGM||(doc.testUserPermission?.(user,"OWNER")??(user===globalThis.game?.user&&doc.isOwner))));
const identity=({id,uuid,type,name})=>({id,uuid,type,name});
const record=doc=>({...identity(doc),system:plain(doc.system)});
const equipment=actor=>list(actor.items).map(record);
const only=rows=>rows.length===1?rows[0]:null;
const missing="Token missing on scene — place or reselect counter";

function liveMap(canvas,user,state,displayModes,scenes) {
  const scene=canvas?.scene;
  const ready=Boolean(scene?.id&&canvas.ready&&(!state.active||!state.scene||state.scene===scene.id));
  const tokens=ready?list(canvas.tokens?.placeables).filter(t=>{
    const d=t.document;
    return d?.uuid&&d.parent?.id===scene.id&&!t.isPreview&&t.actor?.uuid&&
      (!scene.tokens?.get||scene.tokens.get(d.id)===d)&&(!d.actor||d.actor.uuid===t.actor.uuid)&&
      (user.isGM||(!d.hidden&&!d.isSecret&&t.isVisible===true));
  }):[];
  const snapshot={ready,sceneId:scene?.id,tokens,isGM:user.isGM,displayModes};
  const targeted=only(list(user.targets));
  const target=tokens.includes(targeted)?targeted:null;
  const labels=new Map(sceneTokenCandidates(snapshot).map(row=>[row.value,row.label]));
  const label=t=>user.isGM?t.document.name:labels.get(t.document.uuid);
  // Counter documents exist before the canvas draws and while another scene is
  // viewed. Pins are checked against them, not against drawn counters.
  const bound=(!state.scene||scene?.id===state.scene)?scene:scenes?.get?.(state.scene);
  return {scene,bound,ready,tokens,snapshot,target:target&&(user.isGM||labels.has(target.document.uuid))?target:null,label,
    controlled:list(canvas?.tokens?.controlled??tokens.filter(t=>t.controlled))};
}

function selection(map,ui,roster,user) {
  const tokenUuid=ui.actingTokenUuid??ui.selectedTokenUuid;
  const actorUuid=ui.actingActorUuid??ui.selectedActorUuid;
  const eligible=a=>a&&owns(a,user)&&!a.system.destroyed&&(a.type==="vehicle"||a.type==="driver"&&a.system.onFoot!==false);
  const matches=t=>roster.get(t.actor.uuid)===t.actor&&eligible(t.actor)&&(!actorUuid||actorUuid===t.actor.uuid);
  const placements=actorUuid&&!tokenUuid?list(map.bound?.tokens).filter(t=>t.actor?.uuid===actorUuid):[];
  if(placements.length>1||(!user.isGM&&placements.some(t=>t.hidden||t.isSecret)))return {source:null,selected:null};
  const token=tokenUuid?map.tokens.find(t=>t.document.uuid===tokenUuid):
    actorUuid?only(map.tokens.filter(matches)):only(map.controlled);
  if(token&&map.tokens.includes(token)&&matches(token))return {source:token,selected:token.actor};
  // Only speed-style vehicle actions can survive an explicit actor pin with
  // no counter. Never use this path to recover a stale token or choose among
  // duplicate counters. An invisible scene counter is not a missing counter.
  const actor=actorUuid&&!tokenUuid&&roster.get(actorUuid);
  // Before the counter can be drawn, one known visible placement is legitimate.
  const placed=map.ready&&placements.length>0;
  return {source:null,selected:!placed&&actor?.type==="vehicle"&&eligible(actor)?actor:null};
}

function movementRow(actor,token,map,state,user,actors,services) {
  const hidden=user.isGM?Boolean(token?.document.hidden):!token;
  const name=user.isGM?actor.name:hidden?"":participantLabel(actor,map.snapshot);
  const row={...identity(actor),name,hidden,isOwner:owns(actor,user),tokenUuid:token?.document.uuid,system:actor.system};
  if(actor.type==="driver") {
    row.footSpeed=services.footSpeed(actor,state);
    row.runningLimit=services.runningLimit(actor,state);
    row.footAllowance=services.footAllowance(actor,state);
    const perTurn=phasesPerTurn(state.rules?.ruleset??CLASSIC_RULESET);
    row.footSchedule=Array.from({length:perTurn},(_,i)=>i+1===state.phase?row.footAllowance:services.footAllowance(actor,{...state,phase:i+1}));
  } else {
    row.towed=Boolean(services.towingActorOf(actor));
    row.carried=Boolean(services.carriedByActor(actor));
    row.driver=actor.system.guidance?.senderId?services.guidanceOperator(actor,state):actors.get(controllerId(actor.system));
    const crew=(actor.system.crew??[]).map(member=>actors.get(member?.actorId)).filter(Boolean);
    if(user.isGM||row.isOwner&&crew.every(person=>owns(person,user))) {
      row.crewActors=crew.map(person=>({system:{lastFired:person.system?.lastFired}}));
    } else if(crew.length) {
      row.publicGunReady=crew.some(person=>person.system?.lastFired!==`${state.id}:${state.turn}`);
    }
  }
  return row;
}

// Keep hidden entries only inside the canonical ordering projection. Even visible
// opponents expose movement and aggregate readiness, never equipment, crew or notes.
function participant(row,full) {
  const {system,driver,...out}=row;
  if(full)return {...out,system:plain(system),driver:driver?record(driver):null};
  const {speed,destroyed,turnState={},pedestrian={}}=system;
  const {phase,spent,heldMove,heli,halfMovePhase,speedChangedTurn}=turnState;
  out.system=row.type==="driver"?{destroyed,lastFired:system.lastFired,pedestrian:{phase:pedestrian.phase,spent:pedestrian.spent,
    encounter:pedestrian.encounter,stamp:pedestrian.stamp}}:{speed,destroyed,turnState:plain({phase,spent,heldMove,heli,halfMovePhase,speedChangedTurn})};
  if(row.isOwner&&row.type==="vehicle"&&turnState.reflexCheck)out.system.turnState.reflexCheck=plain(turnState.reflexCheck);
  return out;
}

function visiblePhaseState(state,visibleIds) {
  const stage=state.accStage;
  const accStage=stage&&typeof stage==="object"?{
    turn:String(stage.turn??""),open:Boolean(stage.open),
    ...(stage.revealedTurn?{revealedTurn:stage.revealedTurn}:{}),
    locked:Object.fromEntries([...visibleIds].filter(uuid=>stage.locked?.[uuid]).map(uuid=>[uuid,true]))
  }:null;
  const phaseStops=Object.fromEntries(Object.entries(state.phaseStops??{}).flatMap(([phase,uuids])=>{
    if(!Array.isArray(uuids))return [];
    const visible=uuids.filter(uuid=>typeof uuid==="string"&&visibleIds.has(uuid));
    return visible.length?[[phase,visible]]:[];
  }));
  return {accStage,phaseStops,priorityPause:Boolean(state.priorityPause)};
}

function conflictNotes(diagnostic) {
  return diagnostic.conflicts.map(c=>({...c,text:[c.kind,c.personName||c.itemName,c.documentUuid,
    c.vehicleUuids.join(", "),...c.collisionStatus.map(pair=>pair.status??pair.admission)].filter(Boolean).join(" · ")}));
}

/** What the encounter launcher checks before a start, for the Tactical Bar and the practice window. actors: a Map by id. */
export function launcherInput(scene,actors,ui={}) {
  const proposed=scene?list(scene.tokens).map(t=>t.actor).filter(a=>a?.type==="vehicle"||
    a?.type==="driver"&&a.system.onFoot!==false):[...actors.values()].filter(a=>a.type==="vehicle");
  const participants=[...new Map(proposed.filter(a=>!a.system.destroyed).map(a=>[a.uuid,a])).values()];
  const proposedState={active:false,id:"",turn:1,phase:1,participants:participants.map(a=>a.uuid),collisionContacts:[]};
  const options={participants,state:proposedState,actors};
  const diagnostic=analyzeParticipantConflicts(options);
  const repairPreview=buildRepairRosterPreview({...options,sceneId:scene?.id??null});
  const records=new Set(participants);
  for(const a of participants) {
    for(const member of a.system.crew??[])records.add(actors.get(member.actorId));
    if(a.system.sidecar?.attached)records.add(actors.get(a.system.sidecar.passengerId));
  }
  const recordMismatches=[],unsupportedRecords=[];
  for(const a of participants.filter(a=>a.type==="vehicle")) {
    const s=a.system;
    try {
      if(s.initialized||s.originalConstruction?.chassis)originalConstruction(s.design,s.originalConstruction,true);
      if(!s.initialized)continue;
      builtArmorTypes(s.design,s.armorTypes);
      builtTires(s.design,s.installedTires);
      builtArmor(installedArmorView(s),s.installedArmor);
      installedPlantType(s.design,s.installedPlant);
    } catch(error){recordMismatches.push({id:a.uuid,text:`${a.name}: ${error.message}`});}
  }
  for(const a of actors.values())if(a.type==="driver"&&(a.system.boarding?.encounter||a.system.personalOperation?.encounter))records.add(a);
  for(const a of records)if(a)for(const doc of [a,...list(a.items)]) {
    try{validateRulesContext(doc.system.rules);}
    catch(error){unsupportedRecords.push({id:doc.uuid,text:`${doc.name}: ${error.message}`});}
  }
  return {candidates:participants.map(a=>({...record(a),items:equipment(a)})),
    actors:[...records].filter(Boolean).map(record),diagnostic:plain(diagnostic),repairPreview:plain(repairPreview),
    launcher:{checklistExpanded:Boolean(ui.launcher?.checklistExpanded),conflicts:conflictNotes(diagnostic),recordMismatches,unsupportedRecords}};
}

function recovery(state,user,roster,actors,services) {
  const {status,ledger}=services.phaseDebrisStatus(state);
  if(!user.isGM)return {phaseDebrisStatusValue:status};
  const participants=[...roster.values()];
  const diagnostic=analyzeParticipantConflicts({participants,state,actors});
  const affected=ledger?.vehicles??(ledger?.step==="fire"?participants.filter(a=>a.type==="vehicle").map(a=>a.uuid):[]);
  return {phaseDebrisStatusValue:status,phaseDebrisLedger:plain(ledger??null),phaseDebrisUnreadable:status==="damaged",
    phaseDebrisAffectedRecords:[...affected],diagnostic:plain(diagnostic),gmQueue:{activeLegacyConflicts:conflictNotes(diagnostic)}};
}

function forcedMode(actor,state) {
  const local=actor?.system.turnState;
  if(!local)return null;
  if(local.crash&&!(local.crash.notBefore>phaseStamp(state)))return {active:true,kind:"crash",label:local.crash.kind||"Crash"};
  for(const kind of ["falling","airborne","edgeSlide","special"])if(local[kind])return {active:true,kind,label:local[kind].kind??kind};
  return null;
}

function poseOf(token) {
  if(!token)return null;
  try {
    const shape=tokenPose(token.document);
    return [shape.pose.x,shape.pose.y,shape.pose.rotation,shape.length,shape.width].every(Number.isFinite)&&
      shape.length>0&&shape.width>0?shape:null;
  } catch{return null;}
}

function targetInput(map,source,roster) {
  const t=map.target;
  if(!t||!["vehicle","driver"].includes(t.actor.type)||t===source||roster.get(t.actor.uuid)!==t.actor||t.actor.uuid===source?.actor.uuid||
    (t.actor.type==="driver"&&t.actor.system.onFoot===false))return null;
  const shape=poseOf(t),from=poseOf(source);
  if(!shape)return null;
  const target={uuid:t.document.uuid,actorUuid:t.actor.uuid,name:map.label(t),actorType:t.actor.type,...shape};
  if(from&&t.actor.type==="vehicle") {
    const {body,bed}=t.actor.system.design??{};
    target.facing=isLongBody(body)?longDefaultPlace(longCounterOffset(shape.pose,from.pose),
      counterLayout(body,shape.length,shape.width,bed)):arcFacing(shape.pose,from.pose,counterDimensions(body));
  }
  return target;
}

// Each weapon has its own origin. Only supply a common range chip when all
// mounts agree. The service still resolves obstruction, sight and legal hits.
function weaponRows(actor,items,state,source,target,ground=false) {
  if(actor?.type!=="vehicle")return undefined;
  const from=poseOf(source),design=actor.system.design??{};
  const weapons=items.filter(item=>item.type==="weapon").map(item=>{
    const data=item.system;
    const dropped=DROPPED_KINDS.includes(data.kind);
    const row={dropped,id:item.id,name:item.name,mount:data.mount,toHit:data.toHit,damage:data.damage,
      isSalvoCapable:Boolean(data.variablePod),disabledReason:!from?missing:!dropped&&!target&&!ground?"Choose one visible scene target.":""};
    try {
      if(data.kind!=="laser") {
        const ammo=ammunitionSupply(data).ammunition;
        row.ammo=ammo?.value;
        row.maxAmmo=ammo?.max;
      }
      row.disabledReason||=vehicleWeaponFireBlocker({weapon:item,items,vehicle:actor.system,state})?.reason??"";
      if(from&&target&&!dropped&&!ground) {
        const origin=firingPoint(from,data.pintle?"sunroof":data.mount,mountLayout(design.body));
        const options={sponson:data.sponson,pintle:data.pintle,onSidecar:Boolean(data.onSidecar),
          sidecarSide:actor.system.sidecar?.side??design.sidecarSide??"right",blockedEnd:turretBlockedEnd(items,design,data.mount)};
        const part=counterParts(target).find(p=>vehicleArc(from.pose,p,data.mount,design.body,options));
        row.inArc=Boolean(part);
        if(part)row.range=lineLength(origin,part);
      }
    } catch(error){row.disabledReason=error.message;}
    return row;
  });
  if(target&&weapons.length&&weapons.every(w=>Number.isFinite(w.range)&&w.range===weapons[0].range))target.range=weapons[0].range;
  return weapons;
}

/** The firing arc the user switched on, planned from the live documents. `concealed` marks a viewer who may not inspect the vehicle, whom firingArcPlan refuses. */
function firingArcInput({vehicle,source,map,user,ui}) {
  const weaponId=ui.arcWeaponId;
  if(!weaponId||!vehicle)return null;
  const weapon=list(vehicle.items).find(item=>item.id===weaponId),shape=poseOf(source);
  const concealed=!equipmentInspector(vehicle,user);
  try{return {weaponId,concealed,...firingArcPlan({actor:vehicle,weapon,user,counter:shape?{sceneId:map.scene.id,...shape}:null})};}
  catch(error) {
    console.error("Tactical Bar firing arc",error);
    return {weaponId,concealed,ready:false,text:"The firing arc could not be previewed.",overlay:null};
  }
}

const counterShape=token=>{const shape=poseOf(token);return shape&&{pose:{x:shape.pose.x,y:shape.pose.y,rotation:shape.pose.rotation},length:shape.length,width:shape.width};};

/** The canvas handles' surroundings (#980): the other counters this viewer sees, and the line to the target. */
function gizmoInput({source,map,target,weapons}) {
  const own=poseOf(source);
  if(!own)return null;
  const others=map.tokens.filter(t=>t!==source&&!(t.actor?.type==="driver"&&t.actor.system.onFoot===false)).map(counterShape).filter(Boolean);
  const aimed=(weapons??[]).filter(row=>!row.dropped&&row.inArc!==undefined),at=({pose})=>({x:pose.x,y:pose.y});
  return {others,sightline:target?{from:at(own),to:at(target),range:target.range??null,inArc:aimed.length?aimed.some(row=>row.inArc):null}:null};
}

/** How the ground lies ahead of the counter. An unreadable scene leaves the side view out and the bar in place. */
function elevationInput(args) {
  try{return sideElevationInput(args);}
  catch(error){console.error("Tactical Bar side view",error);return null;}
}

/** Where each choice of pivot would leave this vehicle after another half inch of the push, for the map (#980). */
function pushGhosts({due,row,source,map}) {
  const struck=row?.impact?.mover==="A"?1:0,rammer=map.tokens.find(t=>t.document.uuid===row?.tokens[1-struck]);
  if(!rammer)return [];
  try {
    const pusher=counterShape(rammer),own=counterShape(source);
    if(!pusher||!own)return [];
    const {system}=rammer.actor,next=ordinaryMoveEnd(pusher,{kind:"straight",distance:.5},{reverse:Number(system.speed)<0,vectorHeading:hoverHeading(system)});
    return due.choices.map(pivot=>({pivot,selected:pivot===due.pivot,length:own.length,width:own.width,
      pose:conformToAdvance(pusher,own,[next],struck?row.impact.sideB:row.impact.sideA,pivot).end}));
  } catch{return [];}
}

/** The places a contact on this vehicle may be given by name. */
function placesOn(actor) {
  const {body,bed}=actor.system.design??{};
  return contactPlaces(isTruckBody(body)?counterLayout(body,1,1,bed):isLongBody(body)).map(value=>{
    const label=placeLabel(value,body);return [value,label[0].toUpperCase()+label.slice(1)];});
}

/** The GM's outcome of resolving this contact as it is now set up, before any dice. */
function collisionPlan({source,collision,ui,services}) {
  const {scope}=ui.overrideLedger??{};
  const chosen=field=>scope?.command==="collision"&&scope.tokenUuid===collision.tokenAUuid&&scope.targetUuid===collision.tokenBUuid?
    ui.overrideLedger.getOverride(field)?.usedValue:undefined;
  const pair={...collision,contactKey:collision.contact};
  // Counters can change while the bar is being drawn; the rest of it must still appear.
  try{return services.collisionPreview(source.actor,{tokenUuid:collision.tokenAUuid,targetUuid:collision.tokenBUuid,
    type:collision.boundaryDecision?.selectedType??chosen("type")??"auto",sideA:chosen("sideA")??"auto",sideB:chosen("sideB")??"auto",
    opposite:oppositeDirections(chosen("direction")),rammerConfirmed:rammerTicked(ui,pair)});}
  catch(error){return {ready:false,text:`The collision could not be previewed: ${error?.message??error}`};}
}

function collisionInput(args) {
  const {source,map,user,ui,services}=args,result=contactInput(args),{collision}=result;
  // A border contact is the defender's to classify first, and counters apart have nothing to resolve.
  if(!user.isGM||!collision||collision.touching===false||collision.stage==="boundary")return result;
  return {...result,collision:{...collision,places:{A:placesOn(source.actor),...(map.target.actor.type==="vehicle"?{B:placesOn(map.target.actor)}:{})},
    plan:collisionPlan({source,collision,ui,services})}};
}

function contactInput({source,target,map,user,users,state,ui,services}) {
  if(source?.actor.type!=="vehicle")return {};
  let contacts;
  try{contacts=readContacts(state.collisionContacts);}
  catch{return {globalWaitingNotice:"GM review of collision contacts is required."};}
  const seen=new Set(map.tokens.map(t=>t.document.uuid));
  // Linked counters share a vehicle, but only the struck counter owes the push.
  const involved=contacts.filter(c=>c.tokens[c.actors.indexOf(source.actor.uuid)]===source.document.uuid&&
    (user.isGM||c.tokens.every(uuid=>seen.has(uuid))));
  const [due]=pushesAgainst(involved,source.actor.uuid,state);
  // Gameplay stores the default on impact too. Only a confirmed local choice
  // distinguishes a saved pivot from an untouched default.
  const pendingPush=due?{contact:due.key,dueThisPhase:true,isStruckDriver:owns(source.actor,user),
    choices:due.choices,selectedPivot:due.pivot,pivotSaved:ui.savedPivot?.contact===due.key&&
      ui.savedPivot.phase===`${state.id}:${state.turn}:${state.phase}`&&ui.savedPivot.pivot===due.pivot}:null;
  if(pendingPush)return {pendingPush,pushGhosts:pushGhosts({due,row:involved.find(c=>c.key===due.key),source,map})};
  if(!target||!poseOf(source))return {pendingPush};
  const a=source.document,b=map.target.document;
  const contact=contactKey(source.actor.uuid,target.actorUuid);
  const prior=contacts.find(c=>c.key===contact);
  const collision={contact,tokenAUuid:a.uuid,tokenBUuid:b.uuid,priorContact:prior?{status:prior.status}:null,
    mapDefaults:{type:"auto",sideA:"auto",sideB:"auto"}};
  if(target.actorType!=="vehicle")return {collision};
  let live;
  try{live=services.boundaryCollisionPreview(source.actor,{tokenUuid:a.uuid,targetUuid:b.uuid},state);}
  catch{return {collision:null};}
  if(!live||live.tokenAUuid!==a.uuid||live.tokenBUuid!==b.uuid||live.contact!==contact)return {collision:null};
  // Counters have collision geometry only while they touch.
  if(!live.geometry)return {collision:{...collision,touching:false}};
  const {type,faceA,faceB}=live.geometry;
  if(!live.geometry.border)return {collision:{...collision,derived:{type,faceA,faceB},geometryRevision:live.geometryRevision}};
  const defender=u=>{
    const controls=t=>owns(t.actor,u)&&owns(t.document,u);
    return live.geometry.rammer==="A"?controls(map.target):live.geometry.rammer==="B"?controls(source):controls(map.target)||controls(source);
  };
  const decision=live.pendingDecision;
  const chooser=decision&&users.get(decision.defenderId);
  const checked=decision&&validateBoundaryDecision(decision,{...live,defenderAuthorized:defender(chooser)});
  return {collision:{...collision,isDefender:defender(user),geometry:{border:true},geometryRevision:live.geometryRevision,
    boundaryDecision:checked?.valid?checked.decision:null,defenderName:checked?.valid?chooser.name:"",
    stage:checked?.valid?"gm-resolution":"boundary"}};
}

function jumpInput(person,vehicle,source,user,state,map,ui) {
  if(!person||vehicle?.type!=="vehicle"||vehicle.system.guidance?.senderId)return null;
  const picker=ui.pointPicker?.mode==="jump"?ui.pointPicker:null;
  const side=picker?.side==="right"?"right":"left";
  const info={offered:true,side,personUuid:person.uuid,targetUuid:source?.document.uuid,landingSquare:"Auto"};
  const refuse=disabledReason=>({...info,disabledReason});
  // A poor choice of square is corrected in the open tray, so it must not close it.
  const wrongSquare=disabledReason=>({...info,disabledReason,wrongSquare:true});
  const s=person.system,v=vehicle.system,stamp=phaseStamp(state);
  if(!source||!poseOf(source))return refuse(missing);
  if(!owns(person,user)||!owns(source.document,user))return refuse("Own the person, vehicle and counter to jump. Ask the owner or GM.");
  if(person.isToken&&person.token?.parent?.id!==map.scene.id)return refuse("This person's counter is on another scene.");
  if(!s.health||!conscious(s))return refuse("This character cannot act.");
  if(s.boarding?.encounter||s.personalOperation?.encounter||climbRecord(s.pedestrian,state)||
    resting(s.pedestrian??{})||s.pedestrian?.standingUntil>stamp)return refuse("Finish the current action, climb or rest first.");
  if(state.collapseTraps?.[vehicle.uuid]>stamp)return refuse("Rubble traps the occupants.");
  if(windShellClosed(v.design??{}))return refuse("Open the wind shell first.");
  if(isFunnyCar(v.design?.body)&&!shellOpen(v.doors))return refuse("Raise the body shell first.");
  if(list(vehicle.items).some(({system:i})=>i.kind==="safetySeat"&&i.location!=="cargo"&&i.assignedCrew===person.id&&
    i.durability?.value>0&&i.seatHarness))return refuse("Use the timed exit to release the harness.");
  try{info.injuryDice=vehicleJumpImpact(v.speed,{surface:v.conditions?.surface,ruleset:state.rules?.ruleset}).formula;}
  catch(error){return refuse(error.message);}
  // Never probe invisible obstacles. Automatic placement and final rounded
  // pixel clearance belong to the boarding service.
  if(picker&&!picker.auto) {
    const {x,y}=picker,shape=poseOf(source),scene=map.scene;
    const bounds=scene.dimensions?.sceneRect??scene;
    const inside=(value,start,size)=>!size||((value-.125)*shape.scale>=(start??0)&&(value+.125)*shape.scale<=(start??0)+size);
    if(![x,y].every(n=>n>=.125&&Number.isInteger((n-.125)*4))||!inside(x,bounds.x,bounds.width)||
      !inside(y,bounds.y,bounds.height)||!besideDoor({x,y},shape.pose,side,shape.length,shape.width))return wrongSquare("Choose a quarter-inch square beside the door on this scene.");
    const box=counterCorners({x,y,rotation:0},.25-1e-8,.25-1e-8);
    for(const token of map.tokens) {
      if(token.actor.uuid===person.uuid||token.actor.type==="driver"&&token.actor.system.onFoot===false)continue;
      const other=poseOf(token);
      if(other&&overlaps(box,counterCorners(other.pose,other.length-1e-8,other.width-1e-8)))return wrongSquare("The exit square is occupied.");
    }
    info.landingSquare=`${x}, ${y}`;
  }
  return info;
}

/**
 * Inject getGame/getCanvas/encounter/resolveUuid for isolated clients and tests.
 * ui may pin actingTokenUuid or actingActorUuid. A stale pin never falls back
 * to a different controlled actor. The application owns drafts and selection.
 */
export function createTacticalBarInput(deps={}) {
  const services={footSpeed,footAllowance,runningLimit,towingActorOf,carriedByActor,guidanceOperator,
    boundaryCollisionPreview,collisionPreview,phaseDebrisStatus,vehicleWaterNames,worldPublications,...deps};
  return async function getInput({ui={},app}={}) {
    const game=deps.getGame?deps.getGame():deps.game??globalThis.game;
    const canvas=deps.getCanvas?deps.getCanvas():Object.hasOwn(deps,"canvas")?deps.canvas:globalThis.canvas;
    const user=game.user;
    const state=(deps.encounter??encounter)();
    const actors=new Map(list(game.actors).map(a=>[a.id,a]));
    const users=new Map(list(game.users).map(u=>[u.id,u]));
    users.set(user.id,user);
    const gm=game.users?.activeGM??[...users.values()].find(u=>u.isGM&&u.active);
    const map=liveMap(canvas,user,state,deps.displayModes??globalThis.CONST?.TOKEN_DISPLAY_MODES??{},game.scenes);
    const scene=map.scene?{id:map.scene.id,name:map.scene.name}:null;
    const base={ruleset:currentRuleset(state),user:{id:user.id,name:user.name,isGM:Boolean(user.isGM)},scene,hasActiveGM:Boolean(gm),
      gmViewingOtherScene:Boolean(state.scene&&gm&&(gm.id===user.id?scene?.id:gm.viewedScene)!==state.scene),
      collision:null,pendingPush:null,now:Date.now(),actor:null,actingToken:null,targetSnapshot:null,participants:[],actors:[],items:[],crewActors:[],candidates:[]};
    if(!state.active) {
      const selected=user.isGM?only(map.controlled):null;
      const vehicle=selected&&map.tokens.includes(selected)&&selected.actor?.type==="vehicle"?selected.actor:null;
      const system=vehicle?.system;
      const departure=vehicle&&{
        uuid:vehicle.uuid,name:vehicle.name,mass:system.tripMass?.mass??system.weight,
        canWeigh:!system.turnState?.crash&&!system.turnState?.special,canTravel:Boolean(system.initialized&&!system.destroyed),
        tires:plain(system.tires??[]),reserveAirUsed:system.reserveAirUsed,sealBreached:system.sealBreached,
        items:equipment(vehicle),units:vehicle.items?.contents?bodyFreezerPanel(vehicle,user)?.units??[]:[],
        plant:vehicle.items?.contents?secondPlantPanel(vehicle):null,
        transfers:(system.service?.salvaged??[]).filter(p=>p.transfer).map(({name,inventoryId})=>({name,inventoryId}))
      };
      return {...base,state:{active:false},departure,...(user.isGM?launcherInput(map.scene,actors,ui):{})};
    }

    const byUuid=new Map([...actors.values(),...map.tokens.map(t=>t.actor)].map(a=>[a.uuid,a]));
    const resolve=deps.resolveUuid??globalThis.foundry?.utils?.fromUuidSync??(uuid=>byUuid.get(uuid));
    const roster=new Map();
    for(const uuid of state.participants??[]) {
      let a;
      try{a=resolve(uuid);}catch{continue;}
      if(a?.uuid===uuid&&["vehicle","driver"].includes(a.type))roster.set(uuid,a);
    }
    const {source,selected}=selection(map,ui,roster,user);
    const rows=[...roster.values()].map(a=>movementRow(a,source?.actor===a?source:map.tokens.find(t=>t.actor===a),
      map,state,user,actors,services));
    const projected=projectPhaseObligations({state,participants:rows,viewerIsGM:user.isGM});
    const visibleIds=new Set(rows.filter(r=>user.isGM||!r.hidden).map(r=>r.uuid));
    const incomplete=(state.participants??[]).some(uuid=>!roster.has(uuid));
    const obligations={...projected,movementComplete:!incomplete&&projected.movementComplete,
      mayHold:uuid=>visibleIds.has(uuid)&&projected.mayHold(uuid),
      mayReclaim:uuid=>visibleIds.has(uuid)&&Boolean(projected.mayReclaim?.(uuid)),
      orderRefusalFor:(uuid,options)=>visibleIds.has(uuid)?projected.orderRefusalFor(uuid,options):null};
    const visibleRows=rows.filter(r=>user.isGM||!r.hidden);
    const visibleRanks=reflexRankMap(visibleRows,state);
    const participants=visibleRows.map(r=>{
      const entry=participant(r,user.isGM);
      if(visibleRanks.has(r.uuid))entry.publicReflexRank=visibleRanks.get(r.uuid);
      return entry;
    });
    const actor=selected?participant(rows.find(r=>r.uuid===selected.uuid),true):null;
    if(actor) {
      actor.name=source?.document.name??selected.name;
      if(!user.isGM)delete actor.driver;
    }
    const actingToken=source?{uuid:source.document.uuid,id:source.document.id,name:source.document.name,
      actorUuid:selected.uuid,actorType:selected.type,isOwner:owns(source.document,user),...poseOf(source)}:null;
    const targetSnapshot=targetInput(map,source,roster);
    const items=selected?equipment(selected):[];
    const vehicle=selected?.type==="vehicle"?selected:null;
    const sender=actors.get(vehicle?.system.guidance?.senderId);
    const senderVisible=sender&&roster.has(sender.uuid)&&(user.isGM||map.tokens.some(t=>t.actor===sender));
    const isSenderOwner=Boolean(senderVisible&&owns(sender,user));
    const radioBlocked=Boolean(vehicle?.system.guidance?.senderId&&(!isSenderOwner||!services.guidanceOperator(vehicle,state)));
    const operator=vehicle&&projectOccupantsAndOperator({vehicle,actors:[...actors.values()],state,
      isVehicleOwner:true,isSenderOwner,radioBlocked});
    const crew=operator?(operator.remoteLinked?(operator.commandOperator?[operator.commandOperator]:[]):operator.physicalOccupants):[];
    const ownedCrew=crew.filter(person=>owns(person,user));
    const person=ui.actingCrewId?ownedCrew.find(p=>p.id===ui.actingCrewId):ownedCrew[0];
    const crewSelectionStale=Boolean(vehicle&&ui.actingCrewId&&!person);
    // Keep the remaining stations visible for reselection, but withhold the
    // actionable roster from descriptors until an explicit station is valid.
    const related=ownedCrew.map(record);
    const crewActors=crewSelectionStale?[]:[...related];
    if(isSenderOwner)related.push(record(sender));
    if(vehicle&&!user.isGM) {
      // Preserve the link restriction without exposing an unseen sender's ID.
      if(actor.system.guidance?.senderId&&!isSenderOwner)actor.system.guidance={senderId:"unavailable"};
    }
    const returnId=ui.returnVehicleUuid??ui.returnVehicle?.uuid;
    const home=actor?.type==="driver"&&participants.find(p=>p.uuid===returnId&&p.type==="vehicle"&&owns(roster.get(p.uuid),user));
    const safeState=user.isGM?plain(state):{
      active:true,id:state.id,turn:state.turn,phase:state.phase,scene:state.scene,revision:state.revision,
      movementStarted:Boolean(state.movementStarted),rules:plain(state.rules),participants:participants.map(p=>p.uuid),
      ...visiblePhaseState(state,visibleIds)
    };
    // The VM also computes its own roster completeness gate. A single unresolved
    // reference blocks fire irrespective of how many unseen movers remain.
    if(!user.isGM&&(incomplete||obligations.hiddenBlocking))safeState.participants.push(null);
    const regions=list(map.scene?.regions);
    const waterNames=vehicle&&source&&filterVisibleRegions(regions,user).length===regions.length?
      services.vehicleWaterNames(source.document):[];
    const weapons=weaponRows(actor,items,state,source,targetSnapshot,ui.fireDraft?.targetType==="ground");
    return {...base,state:safeState,actor,items,...encounterTools(vehicle,source,state,user),
      ...(user.isGM&&map.ready?{raceLines:raceLineChoices(map.scene),correction:raceView(state,actor?.uuid)?.correction}:{}),actors:related,participants,obligations,actingToken,targetSnapshot,
      isVehicleOwner:Boolean(selected),isSenderOwner,radioBlocked,crewActors,crewSelectionStale,actingCrewId:vehicle?person?.id??null:actor?.id??null,
      returnVehicle:home?identity(home):null,jumpInfo:jumpInput(person,vehicle,source,user,state,map,ui),
      forcedState:forcedMode(actor,state),weapons,
      gizmo:gizmoInput({source,map,target:targetSnapshot,weapons}),
      elevation:source?elevationInput({token:source.document,actor:selected,state,user,shape:poseOf(source),linked:Boolean(actor?.towed||actor?.carried)}):null,
      firingArc:firingArcInput({vehicle,source,map,user,ui}),
      // The visible participants a split salvo may add as targets.
      targets:sceneTokenCandidates(map.snapshot).filter(row=>row.value!==source?.document.uuid&&
        roster.has(map.tokens.find(t=>t.document.uuid===row.value)?.actor.uuid)).map(row=>({uuid:row.value,name:row.label})),
      canPushPlant:vehicle&&services.worldPublications().has(OVERSPEED_SOURCE.publication),
      waterNames,moveDraft:{...ui.moveDraft,waterNames},viewerIsGM:Boolean(user.isGM),
      activeTokenUuid:actingToken?.uuid,activeActorUuid:actor?.uuid,targetedTokenUuid:targetSnapshot?.uuid,
      targetedActorUuid:targetSnapshot?.actorUuid,...recovery(state,user,roster,actors,services),
      ...collisionInput({source,target:targetSnapshot,map,user,users,state,ui,services})};
  };
}
