// SPDX-License-Identifier: GPL-3.0-only
import {specializedRequest} from "./tactical-bar-specialized.mjs";
import {phaseKey,requestAction,requestBoundaryCollision,requestGmQueryReport,usesGmQuery} from "../services/gameplay.mjs";
import {validateCasualtySelection} from "../rules/area-sweeps.mjs";
import {actionReportView} from "./action-feedback.mjs";
import {deluxeStep,movementInputLimits,movementNumberKeys,movementValueError,movementInputPayload} from "./movement-inputs.mjs";
import {runViewerSafePreview} from "./preview-core.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET,isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {doorSquare} from "../rules/boarding.mjs";
import {aimPayload,oppositeDirections,rammerContact} from "./tactical-bar-inputs.mjs";
import {sweepCasualtyViews,sweepCasualtyPayload} from "./sweep-casualties.mjs";
import {straightDistance,buildTacticalBarContext} from "./tactical-bar-vm.mjs";
import {
  CommandGate,KeyboardPointPicker,OverrideLedger,SalvoComposer,BLANK_ZERO_FIELDS,COMMAND_GATE_TIMEOUT_MS,
  isPhaseEndBlockingAction,remoteReceiverControlRefusal,serializeCollisionOverridePayload,
  validateNumericField,validatePairedExitSquares
} from "./tactical-bar-state.mjs";

const missing="Token missing on scene — place or reselect counter.";
const unavailable="This action is no longer available. Refresh and try again.";
const collisionFields=["type","sideA","sideB","direction"];
const controls=["takeControl","switchDriver","programAutopilot"];
const movementFields=["angle","distance","drift","skid"];
class Refusal extends Error {}
function check(condition,message) {
  if(!condition)throw new Refusal(message||unavailable);
}
function number(field,value,limits={}) {
  const result=validateNumericField(field,{value,...limits});
  check(result.valid,result.error);
  return result.value;
}
function visible(token,user) {
  return Boolean(token?.uuid&&token.visible!==false&&(!token.hidden||user?.isGM));
}
function targetAllowed(input,uuid) {
  if(!uuid)return false;
  const targets=input.targets??input.targetCandidates??input.filteredSceneSnapshot?.tokens??[];
  const candidate=[input.targetSnapshot,...targets].find(t=>t?.uuid===uuid);
  if(candidate)return visible(candidate,input.user);
  // A split salvo can include other visible participants besides the current target.
  const canvas=globalThis.canvas;
  if(!canvas?.ready||canvas.scene?.id!==input.scene?.id)return false;
  return canvas.tokens?.placeables?.some(t=>t.document?.uuid===uuid&&t.document.parent?.id===input.scene.id&&
    !t.isPreview&&t.actor?.uuid!==input.actor?.uuid&&input.state.participants.includes(t.actor?.uuid)&&
    (input.user.isGM||t.isVisible===true&&!t.document.hidden&&!t.document.isSecret))??false;
}
function movePayload(move,draft,road,state) {
  if(move.showEvenOut)return {dx:number("dx",move.evenOutX,{integer:true,min:-1,max:1}),dy:number("dy",move.evenOutY,{integer:true,min:-1,max:1})};
  let kind=move.selectedSlot;
  if(kind==="special") {
    kind=draft.special;
    check(["bootlegger","tStop"].includes(kind),"Choose a special maneuver first.");
  }
  if(move.allowsAttachedSkid&&move.skid>0)kind=kind==="swerve"||kind==="controlledSwerve"?"controlledSwerve":"controlledSkid";
  const deluxe=isDeluxeRuleset(state.rules?.ruleset||CLASSIC_RULESET),step=deluxe?deluxeStep(kind,move):null;
  if(step)move={...move,[step.key]:step.value};
  const limits=movementInputLimits(kind),values={};
  for(const key of movementNumberKeys(kind)) {
    const value=key==="road"?road:move[key];
    const constraints=kind==="pivot"&&key==="distance"?{min:0,max:.25}:limits[key];
    values[key]=number(key,value,{...constraints,integer:key==="road"});
    const error=movementValueError(kind,key,values[key]);
    check(!error,error);
  }
  // The half move is sent only in the phase it was ticked in, and while the bar still offers it.
  const payload=movementInputPayload(kind,values,{ruleset:deluxe?DELUXE_RULESET:CLASSIC_RULESET,halfMove:Boolean(move.halfMoveChoice?.offered&&draft.halfMove===phaseKey(state))});
  if(road===undefined||!movementNumberKeys(kind).includes("road"))delete payload.road;
  return payload;
}

function applyScope(ui,input,context,command,weaponId="") {
  const {actor,state,scene,actingToken,targetSnapshot}=input;
  const crew=context.row2.crewTabs.tabs.find(t=>t.selected);
  const ledger=ui.overrideLedger;
  const scope={command,weaponId,crewActorUuid:crew?.uuid??actor?.uuid,tokenUuid:actingToken?.uuid,
    targetUuid:command==="collision"?input.collision?.tokenBUuid:targetSnapshot?.uuid,
    sceneId:scene?.id??state.scene,phaseKey:phaseKey(state)};
  const mapDefaults=command==="collision"?input.collision?.mapDefaults??{}:input.mapDefaults??targetSnapshot?.mapDefaults??{};
  if(!ledger.onContextChange(scope,{mapDefaults}).cleared)ledger.updateMapDefaults(mapDefaults);
  return ledger;
}

function firePayload({ui,input,context},weapon) {
  const {fire}=context.tray,person=context.row2.crewTabs.selectedId;
  const personal=input.actor.type==="driver";
  const draft=ui.fireDraft??{};
  const payload={itemId:weapon.id,targetType:draft.targetType??"body",targetUuid:fire.targetUuid};
  if(!personal) {
    check(person,"Select a crew member first.");
    payload.person=person;
    if(weapon.dropped){
      check(visible(input.actingToken,input.user),missing);
      return {itemId:weapon.id,person};
    }
  }
  if(weapon.isSalvoCapable) {
    const composer=ui.salvoComposer;
    check(composer&&!composer.needsAimReview,"Review the primary aim.");
    const laserGuided=fire.salvo.laserGuided;
    const validation=composer.validate({...input.salvo?.validationOptions,availableAmmo:weapon.ammo??input.salvo?.validationOptions?.availableAmmo,laserGuided});
    check(validation.valid,validation.errors[0]);
    for(const group of composer.secondaries)check(targetAllowed(input,group.targetUuid),missing);
    const {side,tire,...aim}=composer.toPayload();
    Object.assign(payload,aim);
    if(tire!=null)payload.tire=tire;
    if(laserGuided) {
      const {linkId,laserId}=weapon.guidance??input.salvo?.guidance??{};
      check(linkId&&laserId,"Choose an eligible guiding laser and link.");
      Object.assign(payload,{itemId:linkId,aimedWeaponId:laserId});
    } else payload.single=true;
  } else if(!personal)payload.single=true;
  // Omission lets gameplay compute facing from the live counters, including after promotion.
  if(draft.side&&draft.side!=="auto")payload.side=draft.side;
  if(payload.targetType==="ground") {
    check(!personal);
    payload.groundX=number("groundX",draft.groundX);
    payload.groundY=number("groundY",draft.groundY);
    delete payload.targetUuid;
  } else check(targetAllowed(input,payload.targetUuid),missing);
  if(payload.targetType==="tire"&&payload.tire==null)payload.tire=number("tire",draft.tire,{min:1,integer:true})-1;
  if(payload.targetType==="searchlight")payload.searchlight=number("searchlightNumber",draft.searchlightNumber,{min:1,integer:true})-1;
  if(payload.targetType==="convertible")payload.crewPosition=number("crewPosition",draft.crewPosition,{min:1,integer:true});
  Object.assign(payload,aimPayload(payload.targetType));
  return payload;
}

function collisionPayload({input,context,ui}) {
  const c=context.tray.collision,b=c.boundaryDecision;
  check(c.canGmResolve&&c.admission==="new"&&c.tokenAUuid&&c.tokenBUuid&&c.tokenAUuid!==c.tokenBUuid);
  if(b)check(b.encounterId===input.state.id&&b.phase===phaseKey(input.state)&&b.contact===c.contactKey&&
    b.tokenAUuid===c.tokenAUuid&&b.tokenBUuid===c.tokenBUuid&&b.geometryRevision===c.geometryRevision&&b.defenderId&&
    c.boundaryOptions.some(o=>o.value===b.selectedType),"Boundary choice has changed. Classify the contact again.");
  const overrides={...input.collision.overrides};
  for(const entry of ui.overrideLedger.snapshot().overrides)overrides[entry.field]=entry;
  if(b)delete overrides.type;
  const {payload,provenance}=serializeCollisionOverridePayload({boundaryDecision:b,overrides,mapDefaults:input.collision.mapDefaults});
  const {direction,...selection}=payload;
  const opposite=oppositeDirections(direction??input.collision.opposite);
  return {...selection,targetUuid:c.tokenBUuid,opposite,rammerConfirmed:c.rammerChecked,
    ...(b?{boundaryDecision:b}:{}),...(provenance.length?{overrideProvenance:provenance}:{})};
}

function sweepCommand(input,choice,id) {
  const {state,user,actor,actors=[]}=input;
  const sweep=state.pendingSweeps?.find(s=>s.id===id);
  check(sweep&&choice);
  const actorUuid=user.isGM?sweep.attackerUuid:actor?.uuid;
  const owns=uuid=>actors.some(a=>a.uuid===uuid&&a.isOwner===true)||(actor?.uuid===uuid&&input.isVehicleOwner);
  const view=sweepCasualtyViews({state,user,actorUuid,owns}).find(v=>v.id===id);
  check(view?.choose);
  if(choice.cancel||choice.authorizeContested) {
    check(user.isGM&&(choice.cancel||view.canAuthorize));
    return {actorUuid,payload:{sweepId:id,...(choice.cancel?{cancel:true}:{authorizeContested:true})}};
  }
  const payload=sweepCasualtyPayload(view,choice.selectedTargetUuids);
  validateCasualtySelection(sweep.targets,sweep.hits,payload.selectedTargetUuids,{chooser:view.mode,contested:payload.contested});
  return {actorUuid,payload};
}

async function confirmChoice(deps,message) {
  const accepted=await (deps.confirm??globalThis.confirm)?.(message);
  check(accepted===true,"Action cancelled.");
}

async function encounterCommand({action,input,context,target,deps}) {
  const {gmQueue:q}=context.tray,data=target.dataset;
  check(input.user.isGM);
  switch(action) {
    case "barStartEncounter":
      check(!input.state?.active&&context.launcher.canStart,context.launcher.startDisabledReason);
      return ["start",{}];
    case "barNextPhase": check(q.canAdvance,q.advanceBlocker);return ["next",{}];
    case "barSkipEmptyPhases": check(q.canAdvance,q.advanceBlocker);return ["skipEmptyPhases",{}];
    case "barRevealSpeeds": check(context.phaseStrip?.accBeatOpen,"Speeds can only be revealed in Phase 1 before movement begins.");return ["revealSpeeds",{}];
    case "barTogglePriorityPause": check(input.state?.active);return ["togglePriorityPause",{}];
    case "barEndEncounter": check(q.canEnd,q.endBlocker);return ["end",{}];
    case "barConfirmPhaseEnd":
      check(q.showConfirmPhaseEnd);
      await confirmChoice(deps,"Confirm that the interrupted phase end was applied?");
      return ["confirmPhaseEnd",{}];
    case "barDiscardPhaseDebris": {
      check(q.showDiscardAndRerun);
      const r=q.recovery;
      await confirmChoice(deps,["Discard the saved phase end at "+(r.storedStep??r.status)+"?",
        ...r.affectedRecords.map(row=>typeof row==="string"?row:row.label??row.name??JSON.stringify(row)),
        r.unreadableDetails?"Stored details unavailable. Verify manually.":"",...r.manualVerificationChecklist,r.phase5Warning,
        "I have verified the affected records and understand the effects of rerunning."].filter(Boolean).join("\n"));
      return ["discardPhaseDebris",{}];
    }
    case "barDiscardPendingHit":
      check(data.hitKey&&q.pendingHits[0]?.key===data.hitKey);
      await confirmChoice(deps,"Discard this pending hit? Already applied effects remain.");
      return ["discardPendingHit",{key:data.hitKey}];
    case "barAcknowledgeReconcile":
      check(q.reconcileNotes.some(r=>r.id===data.reconcileId));
      return ["acknowledgeReconciliation",{id:data.reconcileId}];
  }
}
const rowButtons=["barTogglePhaseStop","barHoldMovement","barReclaimMovement"];
const encounterButtons=["barStartEncounter","barNextPhase","barSkipEmptyPhases","barRevealSpeeds","barTogglePriorityPause","barEndEncounter","barConfirmPhaseEnd","barDiscardPhaseDebris","barDiscardPendingHit","barAcknowledgeReconcile"];

function editField({target,ui,input,context},field) {
  const {dataset:data,value,validity}=target;
  const numeric=(key,limits)=>number(key,value,{...limits,badInput:validity?.badInput});
  if(movementFields.includes(field)) {
    ui.moveDraft={...ui.moveDraft,[field]:numeric(field)};
  } else if(field==="speed") {
    ui.speedDraft={...ui.speedDraft,targetSpeed:numeric(field)};
  } else if(field==="pushPlant") {
    check(context.tray.speed.canPushPlant);
    ui.speedDraft={...ui.speedDraft,pushPlant:target.checked===true};
  } else if(field==="halfMove") {
    const {move}=context.tray,halfMove=target.checked===true;
    check(move.halfMoveChoice?.offered,"This phase has no short move to choose.");
    ui.moveDraft={...ui.moveDraft,halfMove:halfMove?phaseKey(input.state):"",...(move.selectedSlot==="straight"?{distance:straightDistance(input.actor,input.state,{halfMove})}:{})};
    if(move.selectedSlot==="straight")ui.invalidFields?.delete("distance");
  } else if(field==="special") {
    check(["bootlegger","tStop"].includes(value));
    ui.moveDraft={...ui.moveDraft,special:value};
  } else if(BLANK_ZERO_FIELDS.includes(field)||collisionFields.includes(field)) {
    const collision=collisionFields.includes(field);
    check(!collision||input.user.isGM);
    const command=collision?"collision":field==="road"?"move":field==="personalModifier"?"personalAttack":
      ["grenadeModifier","throwOffset"].includes(field)?"throwGrenade":"attack";
    const onlyWeapon=context.tray.fire.weapons.length===1?context.tray.fire.weapons[0].id:"";
    const ledger=applyScope(ui,input,context,command,["collision","move","throwGrenade"].includes(command)?"":data.weaponId??ui.fireDraft?.weaponId??onlyWeapon);
    if(collision) {
      if(value==="auto")ledger.resetToMap(field);
      else ledger.setOverride(field,value,{reason:data.reason});
    } else {
      const used=numeric(field,{integer:true});
      if(String(value).trim()==="")ledger.resetToMap(field);
      else ledger.setOverride(field,used,{reason:data.reason});
    }
  } else if(field==="rammerConfirmed") {
    check(input.user.isGM);ui.rammerConfirmed=target.checked===true;
    ui.rammerContact=rammerContact(context.tray.collision);
  } else if(["exitSquareX","exitSquareY"].includes(field)) {
    check(!validity?.badInput);
    ui.exitDraft={...ui.exitDraft,[field]:value};
  } else if(["groundX","groundY","tire","searchlightNumber","crewPosition","targetType","side"].includes(field)) {
    const next=["targetType","side"].includes(field)?value:numeric(field,["groundX","groundY"].includes(field)?{}:{min:1,integer:true});
    ui.fireDraft={...ui.fireDraft,[field]:next};
    if(field==="targetType"&&ui.salvoComposer&&!ui.salvoComposer.needsAimReview)ui.salvoComposer.setPrimaryAim({targetType:value});
  } else if(field==="pace") {
    check(context.tray.onFoot.pace?.paces.some(row=>row.value===value));
    ui.paceDraft={...ui.paceDraft,pace:value};
  } else if(field==="runSpeed") {
    ui.paceDraft={...ui.paceDraft,speed:numeric(field,{min:0})};
  } else if(["grenadeX","grenadeY"].includes(field)) {
    ui.grenadeDraft={...ui.grenadeDraft,[field==="grenadeX"?"x":"y"]:numeric(field)};
  } else if(field==="salvoCount") {
    const result=ui.salvoComposer?.setGroupCount(data.groupId,numeric(field,{min:1,max:6,integer:true}));
    check(result?.ok,result?.reason);
  } else if(field==="salvoTarget") {
    check(targetAllowed(input,value),missing);
    check(ui.salvoComposer?.setGroupTarget(data.groupId,value).ok);
  } else check(false,"Unknown Tactical Bar field.");
}

async function salvoAction({action,target,ui,input,context,deps}) {
  const {groupId}=target.dataset,fire=context.tray.fire;
  check(fire.salvo.enabled);
  const composer=ui.salvoComposer??=new SalvoComposer({initialPrimary:{targetUuid:fire.targetUuid}});
  let result;
  switch(action) {
    case "barSalvoAddGroup": result=composer.addGroup({targetUuid:fire.targetUuid});break;
    case "barSalvoArmPick":
      composer.armTargetPick({mode:groupId?"replace":"add",groupId});break;
    case "barSalvoPick": {
      const uuid=target.dataset.targetUuid??fire.targetUuid;
      check(targetAllowed(input,uuid),missing);
      result=composer.applyPickedTarget(uuid);break;
    }
    case "barSalvoToggleLaser":
      check(fire.salvo.laserGuided||fire.salvo.laserGuidanceEnabled);
      ui.salvo={laserGuided:!fire.salvo.laserGuided};break;
    case "barSalvoMoveUp": result=composer.moveSecondaryUp(groupId);break;
    case "barSalvoMoveDown": result=composer.moveSecondaryDown(groupId);break;
    case "barSalvoRemoveGroup":
      result=composer.removeGroup(groupId);
      if(result.ok)ui.invalidFields?.delete("salvoCount:"+groupId);
      break;
    case "barSalvoPromote": {
      const ask=composer.setAsPrimary(groupId);
      check(ask.requiresConfirmation,ask.reason);
      await confirmChoice(deps,ask.prompt);
      result=composer.setAsPrimary(groupId,{confirmed:true});
      if(result.ok){ui.fireDraft={};ui.overrideLedger.resetToMap();}
      break;
    }
    case "barSalvoConfirmAim":
      check(composer.needsAimReview&&targetAllowed(input,composer.primary.targetUuid),missing);
      composer.setPrimaryAim({targetType:"body",side:null,tire:null});
      ui.fireDraft={};break;
    default: check(false);
  }
  if(result)check(result.ok,result.reason);
  return result;
}

function openPicker({ui,input,context,target}) {
  const mode=target.dataset.mode,pose=input.targetSnapshot?.pose??input.actingToken?.pose;
  check(["ground","grenade","jump"].includes(mode)&&visible(input.actingToken,input.user),missing);
  check(mode!=="ground"||input.actor.type==="vehicle");
  check(mode!=="grenade"||input.actor.type==="driver");
  check(mode!=="jump"||context.tray.onFoot.jump.offered);
  invalidatePreview(ui);
  if(mode==="jump")ui.pointPicker=new KeyboardPointPicker({mode,side:ui.exitDraft?.side??context.tray.onFoot.jump.side,
    ...(Number.isFinite(ui.exitDraft?.exitSquareX)?{x:ui.exitDraft.exitSquareX,y:ui.exitDraft.exitSquareY}:{auto:true})});
  else {
    const draft=mode==="grenade"?ui.grenadeDraft:{x:ui.fireDraft?.groundX,y:ui.fireDraft?.groundY};
    ui.pointPicker=new KeyboardPointPicker({mode,x:draft?.x??pose?.x??0,y:draft?.y??pose?.y??0});
  }
}

async function pointAction({ui,input,target,action,event,deps}) {
  const picker=ui.pointPicker;
  check(picker);
  const generation=invalidatePreview(ui);
  const data=target.dataset;
  switch(action) {
    case "barPointSetSide": picker.setSide(data.side);break;
    case "barPointAuto": picker.clearToAuto();break;
    case "barPointSetStep": picker.setStep(Number(data.step));break;
    case "barPointNudge": {
      // Leaving automatic placement starts beside the chosen door, not at the corner of the map.
      const vehicle=picker.auto&&input.actingToken,square=vehicle?.pose&&doorSquare(vehicle.pose,picker.side,vehicle.length,vehicle.width);
      if(square)picker.setPoint(square.x,square.y);
      else picker.nudge(data.direction??event?.key,{shift:event?.shiftKey});
      break;
    }
    case "barPointPreview": {
      check(deps.previewPoint,"Point preview unavailable.");
      const result=await deps.previewPoint(picker.toPayload(),input);
      if(ui.pointPicker===picker&&ui.previewGeneration===generation)ui.preview=result;
      break;
    }
    case "barPointConfirm": {
      const p=picker.toPayload();
      if(["jump","exit"].includes(p.mode))ui.exitDraft={side:p.side,exitSquareX:p.exitX,exitSquareY:p.exitY};
      else if(p.mode==="ground") {
        ui.fireDraft={...ui.fireDraft,targetType:"ground",groundX:p.x,groundY:p.y};
        if(ui.salvoComposer&&!ui.salvoComposer.needsAimReview)ui.salvoComposer.setPrimaryAim({targetType:"ground",tire:null});
      }
      else if(p.mode==="grenade")ui.grenadeDraft={x:p.x,y:p.y};
      else ui.pointDraft=p;
      const prefix={jump:"exitSquare",exit:"exitSquare",ground:"ground",grenade:"grenade"}[p.mode];
      if(prefix)for(const axis of ["X","Y"])ui.invalidFields?.delete(prefix+axis);
      ui.pointPicker=null;break;
    }
    case "barPointCancel": ui.pointPicker=null;break;
    default: check(false);
  }
}

function editMove({ui,context,target,action,input}) {
  const data=target.dataset,{move}=context.tray;
  const draft=ui.moveDraft??{};
  if(action==="barSelectMoveSlot") {
    const slot=move.slots.find(s=>s.id===data.moveSlot&&s.action===action);
    check(slot?.available,slot?.disabledReason);
    const pivot=input.actor.system.turnState?.heli?.airborne||Math.abs(input.actor.system.speed)===2.5?0:.25;
    ui.moveDraft={...draft,kind:slot.id,skid:0,distance:slot.id==="pivot"?pivot:slot.id==="straight"?straightDistance(input.actor,input.state,{halfMove:draft.halfMove===phaseKey(input.state)}):1};
    ui.invalidFields?.delete("distance");
    ui.invalidFields?.delete("skid");
  } else if(action==="barSelectSkid") {
    const skid=number("skid",data.skidDistance);
    check(move.allowsAttachedSkid&&move.skidOptions.some(o=>o.value===skid));
    ui.moveDraft={...draft,skid:move.skid===skid?0:skid};
    ui.invalidFields?.delete("skid");
  } else {
    check(move.showEvenOut&&["x","y"].includes(data.axis));
    ui.moveDraft={...draft,[data.axis==="x"?"evenOutX":"evenOutY"]:number("delta",data.delta,{min:-1,max:1,integer:true})};
  }
}

function invalidatePreview(ui) {
  ui.preview=null;
  ui.previewGeneration=(ui.previewGeneration??0)+1;
  return ui.previewGeneration;
}

async function preview({ui,input,context,deps},explicit=false) {
  const {move}=context.tray;
  const draft=ui.moveDraft??{};
  const kind=draft.kind??move.selectedSlot;
  const generation=invalidatePreview(ui);
  if(kind==="special"&&!draft.special&&!explicit)return;
  const selection={...move,...draft,selectedSlot:kind,showEvenOut:kind==="evenOut",allowsAttachedSkid:move.allowsAttachedSkid&&["bend","swerve"].includes(kind)};
  const payload={...movePayload(selection,draft,ui.overrideLedger.getOverride("road")?.usedValue,input.state),
    phase:phaseKey(input.state),tokenUuid:input.actingToken?.uuid};
  check(visible(input.actingToken,input.user),missing);
  const snapshot=input.previewSnapshot??input.movementSnapshot??await deps.getPreviewSnapshot?.({input,payload});
  const plan=selection.showEvenOut?deps.previewEvenOut:deps.runViewerSafePreview??runViewerSafePreview;
  if(!plan||(!snapshot&&plan===runViewerSafePreview)) {
    check(!explicit,"Movement preview unavailable.");
    return;
  }
  const result=await plan({snapshot,payload,actorUuid:input.actor?.uuid,viewer:input.user,viewerEligibility:input.viewerEligibility,filterOptions:deps.previewFilters});
  if(ui.previewGeneration===generation)ui.preview=result;
  return result;
}

function resolveRowParticipant({target,input,context}) {
  const uuid=target.dataset.participantUuid||input.actor?.uuid;
  const row=input.participants?.find(actor=>actor?.uuid===uuid)??(input.actor?.uuid===uuid?input.actor:null);
  check(context.active&&row&&input.state?.participants?.includes(row.uuid)&&!row.system?.destroyed);
  check(input.user.isGM||row.isOwner===true||(input.actor?.uuid===row.uuid&&context.operator?.authorized),"You do not own this counter.");
  return row;
}

function rowParticipantCommand(args) {
  const {action,input,context,target}=args;
  const row=resolveRowParticipant(args);
  const actorUuid=row.uuid;
  if(action==="barTogglePhaseStop") {
    const edition=input.state.rules?.ruleset??CLASSIC_RULESET;
    const stopPhase=number("phase",target.dataset.phase,{min:1,max:phasesPerTurn(edition),integer:true});
    return {command:"togglePhaseStop",actorUuid,payload:{stopPhase}};
  }
  check(row.type==="vehicle");
  const hold=action==="barHoldMovement";
  if(input.obligations) {
    check(hold?input.obligations.mayHold?.(actorUuid):input.obligations.mayReclaim?.(actorUuid));
  } else if(!target.dataset.participantUuid) {
    check(hold?context.phaseStrip?.canHold||context.tray?.move?.slots?.find(s=>s.id==="holdMovement")?.available:context.phaseStrip?.canJumpIn);
  }
  return {command:hold?"holdMovement":"reclaimMovement",actorUuid,payload:{}};
}

async function participantCommand(args) {
  const {action,input,ui,target,context,deps}=args;
  const {actor,actingToken,user,state}=input;
  const {move,speed,fire,onFoot,collision:c,forced}=context.tray;
  const data=target.dataset,tokenUuid=actingToken?.uuid;
  const person=context.row2.crewTabs.selectedId;
  const vehicle=actor.type==="vehicle";
  const slot=id=>move.slots.find(s=>s.id===id);
  const make=(command,payload={},actorUuid=actor.uuid)=>({command,payload,actorUuid});
  const remote=remoteReceiverControlRefusal(actor,action==="barJumpFromVehicle"?"jumpFromVehicle":data.verb);
  check(!remote,remote);
  if(action==="barApplySpeed") {
    check(vehicle&&speed.available,speed.disabledReason);
    return make("speed",{speed:number("speed",ui.speedDraft?.targetSpeed??speed.targetSpeed),
      ...(ui.speedDraft?.pushPlant&&speed.canPushPlant?{pushPlant:true}:{})});
  }
  if(action==="barLockSpeed") {
    check(vehicle&&speed.canLockSpeed,speed.disabledReason);
    return make("lockSpeed",{speed:number("speed",ui.speedDraft?.targetSpeed??speed.targetSpeed),
      ...(ui.speedDraft?.pushPlant&&speed.canPushPlant?{pushPlant:true}:{})});
  }
  check(visible(actingToken,user)&&(!actingToken.actorUuid||actingToken.actorUuid===actor.uuid)&&
    (user.isGM||actingToken.isOwner!==false)&&(!state.scene||state.scene===input.scene?.id),missing);
  switch(action) {
    case "barSkipMovement": check(user.isGM&&slot("skipMovement")?.available);return make("skipMovement");
    case "barCommitMove": {
      check(vehicle);
      if(context.mode==="forced-state") {
        check(forced.canCommit);
        const kind=input.forcedState?.action??forced.kind;
        if(["special","continueSpecial"].includes(kind))return make("continueSpecial");
        if(["spin","recoverSpin"].includes(kind))return make("recoverSpin");
        if(["crash","skid","roll","vault"].includes(kind))return make("crash");
        check(["falling","airborne","edgeSlide","edge","move","straight"].includes(kind),"Choose the required forced maneuver.");
        return make("move",{kind:"straight",distance:number("distance",input.forcedState?.distance??move.distance)});
      }
      check(move.canCommit&&input.viewerEligibility!=="exploratory"&&!ui.preview?.exploratory);
      const command=move.showEvenOut?"evenOut":"move";
      const ledger=applyScope(ui,input,context,command);
      return make(command,movePayload(move,ui.moveDraft??{},ledger.getOverride("road")?.usedValue,state));
    }
    case "barFireWeapon": {
      const weapon=fire.weapons.find(w=>w.id===data.weaponId);
      const fireTimingOpen=isDeluxeRuleset(state.rules?.ruleset||CLASSIC_RULESET)||fire.movementComplete;
      check(weapon?.available&&fire.available&&fireTimingOpen,weapon?.disabledReason);
      const command=vehicle?"attack":"personalAttack";
      applyScope(ui,input,context,command,weapon.id);
      return make(command,firePayload(args,weapon));
    }
    case "barPedestrianStep": {
      const dx=number("dx",data.dx,{integer:true,min:-1,max:1}),dy=number("dy",data.dy,{integer:true,min:-1,max:1});
      check(!vehicle&&onFoot.compass.some(s=>!s.isCenter&&s.available&&s.dx===dx&&s.dy===dy));
      return make("movePedestrian",{dx,dy});
    }
    case "barThrowGrenade": {
      const grenade=onFoot.grenade,item=grenade?.items.find(row=>row.id===data.itemId);
      check(!vehicle&&item&&grenade.available,grenade?.disabledReason);
      const ledger=applyScope(ui,input,context,"throwGrenade");
      check(!ledger.dirtyRevalidationRequired,ledger.notice);
      const used=field=>ledger.getOverride(field)?.usedValue??0,targetOffset=used("throwOffset");
      check(ui.grenadeDraft,"Choose where the grenade lands.");
      return make("throwGrenade",{itemId:item.id,x:number("grenadeX",ui.grenadeDraft.x),y:number("grenadeY",ui.grenadeDraft.y),
        modifier:used("grenadeModifier"),...(targetOffset?{targetOffset}:{})});
    }
    case "barSetPace": {
      const pace=onFoot.pace;
      check(!vehicle&&pace);
      return make("pedestrianPace",{pace:pace.pace,...(pace.pace==="run"?{speed:number("runSpeed",pace.speed)}:{})});
    }
    case "barPosture":
      check(!vehicle&&onFoot.pace);
      return make(onFoot.pace.prone?"standUp":"dropProne");
    case "barFinishPedestrianMove":
      check(!vehicle&&onFoot.compass.some(s=>s.isCenter&&s.available));
      return make("finishPedestrianMove");
    case "barJumpFromVehicle": {
      const crew=context.operator.physicalOccupants.find(p=>p.id===person);
      check(vehicle&&onFoot.jump.available&&crew?.uuid&&input.jumpInfo?.isOwner!==false,onFoot.jump.disabledReason);
      check(!input.jumpInfo?.personUuid||input.jumpInfo.personUuid===crew.uuid);
      check(!input.jumpInfo?.targetUuid||input.jumpInfo.targetUuid===tokenUuid,missing);
      check(ui.jumpRequest?.actorUuid!==crew.uuid||ui.jumpRequest.phase!==phaseKey(state)||
        ["failed","blocked","not-sent"].includes(ui.commandGate.getEntry(crew.uuid)?.status),"Check the jump report and current seating before retrying.");
      const draft=ui.exitDraft??{};
      const squares=validatePairedExitSquares({exitSquareX:{value:draft.exitSquareX},exitSquareY:{value:draft.exitSquareY}});
      check(squares.valid,squares.error);
      return make("jumpFromVehicle",{targetUuid:tokenUuid,side:draft.side??onFoot.jump.side,
        ...(squares.auto?{}:{exitX:squares.exitX,exitY:squares.exitY})},crew.uuid);
    }
    case "barSelectVerb": {
      const verb=data.verb;
      if(verb==="walkCycle") {
        check(!vehicle&&onFoot.walkCycle.available&&visible(input.targetSnapshot,user));
        return make(verb,{targetUuid:input.targetSnapshot.uuid,direction:data.direction==="back"?"back":"forward"});
      }
      check(vehicle&&controls.includes(verb)&&[...context.row2.verbs,...context.row2.overflowVerbs].some(v=>v.id===verb&&v.available));
      if(verb!=="programAutopilot"){check(person);return make(verb,{person});}
      const route=ui.autopilotDraft??await deps.chooseAutopilot?.(input);
      check(route,"Choose an autopilot route or disengage.");
      if(route.engaged===false)return make(verb,{engaged:false});
      check(route.route?.trim());
      return make(verb,{route:route.route,positionFix:!!route.positionFix,cruise:number("cruise",route.cruise),
        turning:number("turning",route.turning),passing:number("passing",route.passing)});
    }
    case "barSelectPushPivot":
      check(c.pendingPush.canChoose&&c.contactKey&&c.pendingPush.options.some(o=>o.value===data.pivot));
      return make("conformPivot",{contact:c.contactKey,pivot:data.pivot});
    case "barSelectBoundaryType":
      check(c.isDefender&&c.isBoundary&&c.admission==="new"&&c.geometryRevision&&c.contactKey&&
        c.tokenAUuid===tokenUuid&&c.tokenBUuid&&c.boundaryOptions.some(o=>o.value===data.collisionType));
      return make("collisionBoundary",{encounterId:state.id,contact:c.contactKey,tokenAUuid:c.tokenAUuid,tokenBUuid:c.tokenBUuid,
        geometryRevision:c.geometryRevision,defenderId:user.id,selectedType:data.collisionType});
    case "barResolveCollision":
      check(user.isGM&&c.tokenAUuid===tokenUuid);
      applyScope(ui,input,context,"collision");
      return make("collision",collisionPayload(args));
    default: check(false);
  }
}

function bindDrafts({ui,input,context}) {
  const {actor,state,actingToken,scene,targetSnapshot}=input;
  const scope=JSON.stringify([state?.id,state?.turn,state?.phase,scene?.id,actor?.uuid,actingToken?.uuid,context.row2.crewTabs.selectedId]);
  const c=context.tray.collision;
  const contact=JSON.stringify([scope,c.contactKey,c.tokenAUuid,c.tokenBUuid,c.geometryRevision]);
  if(ui.contactScope!==contact) {
    delete ui.rammerConfirmed;
    if(ui.overrideLedger.scope?.command==="collision")ui.overrideLedger.resetToMap();
    ui.contactScope=contact;
  }
  if(ui.actionScope&&ui.actionScope!==scope) {
    const dirty=ui.speedDraft||ui.moveDraft||ui.fireDraft||ui.grenadeDraft||ui.paceDraft||ui.exitDraft||ui.pointDraft||ui.pointPicker||
      ui.autopilotDraft||ui.overrideLedger.hasOverrides||ui.salvo||ui.salvoComposer?.hasEdits||ui.invalidFields?.size;
    invalidatePreview(ui);
    for(const key of ["speedDraft","moveDraft","fireDraft","grenadeDraft","paceDraft","exitDraft","pointDraft","pointPicker","salvo","rammerConfirmed","preview","autopilotDraft","invalidFields","fieldErrors"])delete ui[key];
    ui.overrideLedger.resetToMap();
    ui.salvoComposer=new SalvoComposer({initialPrimary:{targetUuid:targetSnapshot?.uuid}});
    ui.actionScope=scope;
    check(!dirty,"Acting counter, crew or phase changed. Review the action again.");
  }
  ui.actionScope=scope;
  ui.salvoComposer?.syncMapTarget(targetSnapshot?.uuid);
  if(context.cancelIncompatiblePreviews)invalidatePreview(ui);
  if(context.cancelIncompatibleOverrides)ui.overrideLedger.resetToMap();
  const saved=ui.overrideLedger.scope;
  if(saved&&state?.active)applyScope(ui,input,context,saved.command,saved.weaponId);
}

async function localAction(args) {
  const {action,input,context,target,ui,deps,event}=args;
  const data=target.dataset,{actor,user}=input;
  const {gateBadge:badge}=context.row1;
  if(action==="barUnlockGate") {
    check(badge.showUnlock&&data.gateKey===badge.gateKey);
    check(ui.commandGate.checkChatAndUnlock(data.gateKey,{now:input.now??Date.now()}).unlocked);
    return true;
  }
  if(action==="barOpenReport") {
    check(badge.showOpenReport&&data.messageId===badge.messageId);
    const message=deps.getMessage(data.messageId);
    check(actionReportView(message,ui.commandGate.getEntry(badge.gateKey)).canOpen);
    if(deps.openReport)await deps.openReport(message);
    else {check(message.sheet?.render);await message.sheet.render({force:true});}
    return true;
  }
  const navigation={
    barOpenConflictDiagnostic:[user.isGM&&context.launcher.showConflictDiagnostic,deps.openConflictDiagnostic],
    barOpenRepairRoster:[user.isGM&&context.launcher.showRepairRoster,deps.openRepairRoster],
    barOpenLegacyReconciliation:[user.isGM&&(context.launcher.showLegacyReconciliation||context.tray.gmQueue.hasActiveLegacyConflicts),deps.openLegacyReconciliation],
    barOpenPaidArmor:[user.isGM&&data.vehicleUuid&&context.launcher.refusals?.some(row=>row.kind==="paid-armor"&&row.vehicleUuid===data.vehicleUuid),deps.openPaidArmor],
    barViewScene:[user.isGM&&context.launcher.showViewScene,deps.viewScene],
    barOpenWireframe:[actor?.type==="vehicle",deps.openWireframe],
    barFocusSender:[context.operator.showFocusSender&&data.senderUuid===context.operator.focusSenderTarget,deps.focusSender],
    barReturnToVehicle:[data.vehicleUuid&&data.vehicleUuid===context.tray.onFoot.returnToVehicle?.uuid,deps.returnToVehicle]
  };
  if(Object.hasOwn(navigation,action)) {
    const [allowed,open]=navigation[action];
    check(allowed&&open);await open(args);return true;
  }
  if(!context.active||!actor)return false;
  if(action==="barSpeedStep") {
    const step=number("step",data.step),speed=context.tray.speed;
    check(actor.type==="vehicle"&&speed.available&&[2.5,5].includes(Math.abs(step)),speed.disabledReason);
    ui.speedDraft={...ui.speedDraft,targetSpeed:(ui.speedDraft?.targetSpeed??speed.targetSpeed)+step};
    ui.invalidFields?.delete("speed");
  } else if(["barSelectMoveSlot","barSelectSkid","barEvenOutAxis"].includes(action)) {
    editMove(args);
    await preview(args);
  } else if(action==="barPreviewMove")await preview(args,true);
  else if(action.startsWith("barOverride")) {
    const ledger=ui.overrideLedger;
    const reset=action==="barOverrideReset";
    const fields=data.field?[data.field]:reset?BLANK_ZERO_FIELDS:ledger.canSubmit().staleFields;
    if(reset)ledger.resetToMap(data.field??null);
    else {
      check(["barOverrideKeep","barOverrideApplyMap"].includes(action));
      for(const field of fields) {
        if(action==="barOverrideApplyMap"||!ledger.keepOverride(field))ledger.resetToMap(field);
      }
    }
    if(reset||action==="barOverrideApplyMap")for(const field of fields) {
      if(BLANK_ZERO_FIELDS.includes(field))ui.invalidFields?.delete(field);
    }
    if(fields.includes("road")&&ledger.scope?.command==="move")await preview(args);
  } else if(action==="barChange"||action==="barInput"||event?.type==="change") {
    const field=data.field??data.input??data.baInput??target.name;
    const fieldKey=field==="salvoCount"?"salvoCount:"+data.groupId:field;
    ui.invalidFields??=new Set();
    try {editField(args,field);ui.invalidFields.delete(fieldKey);}
    catch(error) {
      if([...movementFields,...BLANK_ZERO_FIELDS,"speed","runSpeed","exitSquareX","exitSquareY","groundX","groundY","grenadeX","grenadeY","tire","searchlightNumber","crewPosition","salvoCount"].includes(field)) {
        ui.invalidFields.add(fieldKey);
        // The refused text stays in its field to be corrected.
        ui.fieldErrors={...ui.fieldErrors,[fieldKey]:{value:target.value,error:error instanceof Refusal?error.message:"Enter a valid value."}};
      }
      throw error;
    }
    if(movementFields.includes(field)||["road","special","halfMove"].includes(field))await preview(args);
  } else if(action.startsWith("barSalvo"))await salvoAction(args);
  else if(action==="barPointOpen")openPicker(args);
  else if(action==="barGrenadeAtTarget") {
    const pose=input.targetSnapshot?.pose;
    check(actor.type==="driver"&&pose,"Choose one visible scene target.");
    ui.grenadeDraft={x:Math.round(pose.x*100)/100,y:Math.round(pose.y*100)/100};
    for(const axis of ["X","Y"])ui.invalidFields?.delete("grenade"+axis);
  }
  else if(action.startsWith("barPoint"))await pointAction(args);
  else return false;
  return true;
}

function applyOverrides(ui,command,payload) {
  const ledger=ui.overrideLedger;
  if(ledger.scope?.command!==command)return;
  check(!ledger.dirtyRevalidationRequired,ledger.notice);
  const field={move:"road",attack:"modifier",personalAttack:"personalModifier"}[command];
  const entry=field&&ledger.getOverride(field);
  if(entry&&(command!=="move"||movementNumberKeys(payload.kind).includes("road"))) {
    payload[command==="move"?"road":"modifier"]=entry.usedValue;
    payload.overrideProvenance=[entry];
  }
}

async function send(args,{command,actorUuid,payload}) {
  const {input,ui,deps}=args;
  const gate=ui.commandGate;
  const rowCommand=["togglePhaseStop","holdMovement","reclaimMovement"].includes(command);
  check(input.hasActiveGM!==false,"An active GM is required.");
  if(actorUuid) {
    const fields={speed:["speed"],pedestrianPace:payload.speed===undefined?[]:["runSpeed"],move:movementNumberKeys(payload.kind),jumpFromVehicle:["exitSquareX","exitSquareY"],
      attack:["modifier"],personalAttack:["personalModifier"],throwGrenade:["grenadeX","grenadeY","grenadeModifier","throwOffset"]}[command]??[];
    if(payload.salvo!=null)for(const group of ui.salvoComposer.groups)fields.push("salvoCount:"+group.groupId);
    if(payload.targetType==="ground")fields.push("groundX","groundY");
    if(payload.targetType==="tire")fields.push("tire");
    if(payload.targetType==="searchlight")fields.push("searchlightNumber");
    if(payload.targetType==="convertible")fields.push("crewPosition");
    for(const field of fields)check(!ui.invalidFields?.has(field),"Correct "+field+" before submitting.");
    check(!isPhaseEndBlockingAction(input.phaseDebrisStatusValue,command),"Finish phase recovery first.");
    if(input.actingToken?.uuid&&!rowCommand&&command!=="jumpFromVehicle"&&command!=="selectSweepCasualties")payload.tokenUuid=input.actingToken.uuid;
    applyOverrides(ui,command,payload);
  }
  if(input.state?.active)payload.phase=phaseKey(input.state);
  // A crew jump still needs its recovery controls on the originating vehicle.
  const sourceActorUuid=rowCommand?actorUuid||input.actor?.uuid:input.actor?.uuid;
  const lock=gate.begin({action:command,actorUuid,sourceActorUuid,authorId:input.user.id,phase:input.state?.active?phaseKey(input.state):"",now:input.now??Date.now()});
  check(lock.ok,lock.reason);
  const {key,token}=lock;
  const {actionScope,moveDraft,speedDraft,grenadeDraft,paceDraft,contactScope,previewGeneration}=ui;
  const ledger=ui.overrideLedger;
  const overrides=ledger.snapshot(),submittedOverrides=JSON.stringify(overrides);
  ui.gateAction=command;
  if(args.app?.hookRegistry?.track) {
    const timer=setTimeout(()=>{
      if(gate.getEntry(key)?.token===token&&gate.evaluateTimeouts().length)args.app.hookRegistry.schedule(args.refresh);
    },COMMAND_GATE_TIMEOUT_MS+1);
    args.app.hookRegistry.track(()=>clearTimeout(timer));
  }
  const options={token,onPartial:deps.onPartial};
  try {
    if(command==="collisionBoundary") {
      const decision=await deps.requestBoundaryCollision(actorUuid,payload);
      check(decision?.selectedType===payload.selectedType);
      return gate.resolveGmQuery(key,{status:"complete"},options);
    }
    const query=deps.usesGmQuery(command);
    const message=await (query?deps.requestGmQueryReport:deps.requestAction)(command,actorUuid,payload);
    if(query&&message?.silent===true)return gate.resolveGmQuery(key,{status:message.status??"complete"},options);
    const current=message?.id?deps.getMessage(message.id)??message:message;
    const result=gate.attachCreatedMessage(key,current,options);
    if(result?.ignored)return result;
    if(message?.id) {
      if(actionScope===ui.actionScope) {
        const movement=command==="move"||command==="evenOut";
        const sameMove=ui.moveDraft===moveDraft&&ui.previewGeneration===previewGeneration;
        if((!movement||sameMove)&&ledger===ui.overrideLedger&&ledger.scope?.command===command&&JSON.stringify(ledger.snapshot())===submittedOverrides) {
          ledger.onSubmissionOutcome({status:"confirmed-create"});
          if(overrides.overrides.length)ui.submittedDraft={key,messageId:message.id,scope:actionScope,overrides,ledger,revision:ledger.revision};
        }
        const keep=(field,draft)=>{
          const sent=ui.submittedDraft?.messageId===message.id?ui.submittedDraft:{key,messageId:message.id,scope:actionScope};
          ui.submittedDraft={...sent,field,draft};
        };
        if(command==="speed"&&speedDraft&&ui.speedDraft===speedDraft) {
          keep("speedDraft",speedDraft);delete ui.speedDraft;
        }
        if(movement&&sameMove) {
          if(moveDraft)keep("moveDraft",moveDraft);
          delete ui.moveDraft;invalidatePreview(ui);
        }
        if(command==="collision"&&contactScope===ui.contactScope)delete ui.rammerConfirmed;
        if(command==="throwGrenade"&&grenadeDraft&&ui.grenadeDraft===grenadeDraft) {
          keep("grenadeDraft",grenadeDraft);delete ui.grenadeDraft;
        }
        if(command==="pedestrianPace"&&paceDraft&&ui.paceDraft===paceDraft) {
          keep("paceDraft",paceDraft);delete ui.paceDraft;
        }
      }
      if(command==="conformPivot")ui.pivotRequest={messageId:message.id,contact:payload.contact,phase:payload.phase,pivot:payload.pivot};
      if(command==="jumpFromVehicle")ui.jumpRequest={messageId:message.id,actorUuid,vehicleUuid:input.actor.uuid,phase:payload.phase};
    }
    settleDraft(ui);
    if(query&&!result.terminal)return gate.resolveGmQuery(key,{status:"unsupported"},options);
    return result;
  } catch(error) {
    const status=command==="collisionBoundary"||deps.usesGmQuery(command)?"failed":"unconfirmed";
    gate.resolveGmQuery(key,{status},options);
    throw new Refusal(status==="failed"?"Request failed. Check the current encounter.":"Outcome unconfirmed. Check Chat before retrying.");
  }
}

function reconcile(ui,input,deps) {
  const gate=ui.commandGate;
  for(const entry of gate.allEntries()) {
    if(!entry.messageId||!["pending","running","submitting"].includes(entry.status))continue;
    const message=deps.getMessage(entry.messageId);
    if(message)gate.onChatMessageUpdate(message,{onPartial:deps.onPartial});
  }
  gate.onActiveGmChange({hasActiveGM:input.hasActiveGM!==false});
  gate.evaluateTimeouts({now:input.now??Date.now()});
  recordPivot(ui);settleDraft(ui);
}

// A refused move, speed, pace or grenade throw gives back what was entered, so it can be corrected instead of typed again.
function settleDraft(ui) {
  const sent=ui.submittedDraft,entry=sent&&ui.commandGate.getEntry(sent.key);
  if(!sent||entry?.messageId===sent.messageId&&["pending","running"].includes(entry.status))return;
  if(entry?.messageId===sent.messageId&&["failed","blocked"].includes(entry.status)&&sent.scope===ui.actionScope) {
    const newer=sent.field&&ui[sent.field]!==undefined;
    if(sent.field&&!newer)ui[sent.field]=sent.draft;
    // Its situational modifiers go with it, unless the entry or the modifiers have been changed since.
    if(!newer&&sent.overrides&&sent.ledger===ui.overrideLedger&&sent.revision===sent.ledger.revision)sent.ledger.restore(sent.overrides);
  }
  delete ui.submittedDraft;
}

function recordPivot(ui) {
  const gate=ui.commandGate,pending=ui.pivotRequest;
  const complete=request=>request&&gate.allEntries().some(e=>e.messageId===request.messageId&&e.status==="complete");
  if(complete(pending))ui.savedPivot=pending;
  // Whoever jumped can be sent back to the vehicle they left.
  const jump=ui.jumpRequest;
  if(!complete(jump))return;
  ui.returnVehicleUuid=jump.vehicleUuid;
  // The square belonged to that jump; a refused one stays open to be corrected.
  if(jump.closed)return;
  jump.closed=true;delete ui.exitDraft;
  if(ui.pointPicker?.mode==="jump")ui.pointPicker=null;
}

// Use the app's disposable registry. A pending badge can disable the only
// command button, so progress must not depend on another click.
function bindReports({app,ui,refresh,deps},registries) {
  const registry=app?.hookRegistry;
  if(!registry?.on||registries.has(registry))return;
  registries.add(registry);
  const gate=ui.commandGate;
  registry.on("updateChatMessage",message=>{
    if(!gate.onChatMessageUpdate(message,{onPartial:deps.onPartial}).length)return;
    recordPivot(ui);settleDraft(ui);
    registry.schedule(refresh);
  });
  registry.on("deleteChatMessage",message=>{
    if(gate.onChatMessageDelete(message.id).length)registry.schedule(refresh);
  });
  const gmChange=()=>{
    if(!deps.hasActiveGM()&&gate.onActiveGmChange({hasActiveGM:false}).length)registry.schedule(refresh);
  };
  registry.on("userConnected",gmChange);
  registry.on("updateUser",gmChange);
}

/**
 * The app owns ui and the hook registry. Service overrides use the gameplay
 * signatures. Dialogs, viewer-safe preview snapshots and navigation are injected.
 * refresh always runs after a handled edit, refusal or request.
 */
export function createTacticalBarDispatch(overrides={}) {
  const registries=new WeakSet();
  const notify=overrides.notify??(message=>globalThis.ui?.notifications?.warn?.(message));
  const deps={requestAction,requestGmQueryReport,requestBoundaryCollision,usesGmQuery,
    hasActiveGM:()=>Boolean(globalThis.game?.users?.activeGM),
    getMessage:id=>globalThis.game?.messages?.get?.(id),onPartial:detail=>notify(detail.text),...overrides};
  return async function dispatch({action,event,target=event?.target??{},ui,app,input,context,refresh}) {
    const args={action,event,target,ui,app,input,context,refresh,deps};
    ui.commandGate??=new CommandGate();
    ui.overrideLedger??=new OverrideLedger();
    try {
      check(!target.disabled);
      bindReports(args,registries);
      reconcile(ui,input,deps);
      if(action==="barSpecialized") {
        const request=specializedRequest(buildTacticalBarContext({...input,commandGate:ui.commandGate}).specialized,target);
        check(request,"Check the selected counter, phase and action fields.");
        const result=await send(args,request);
        if(ui.specialDraft?.key===target.dataset.specialKey&&!["failed","blocked","unsupported","unconfirmed"].includes(result?.entry?.status))delete ui.specialDraft;
        reconcile(ui,input,deps);
        return {ok:true,...result};
      }
      const wide=encounterButtons.includes(action);
      const row=rowButtons.includes(action),drawerRow=row&&target.dataset.participantUuid;
      if(!wide&&!drawerRow&&action!=="barSelectSweep"&&!["barOpenReport","barUnlockGate"].includes(action))bindDrafts(args);
      if(!wide&&!drawerRow&&input.actor&&!action.startsWith("barOpen")&&!["barUnlockGate","barSelectSweep","barFocusSender","barReturnToVehicle"].includes(action)) {
        check(input.user.isGM||context.operator.authorized,"You do not own this counter.");
        check(!context.operator.remoteLinked||context.operator.authorized,"Remote guidance requires both vehicles and a valid operator.");
        check(input.state?.participants?.includes(input.actor.uuid)&&!input.actor.system.destroyed);
      }
      if(await localAction(args))return {ok:true,local:true};
      check(context.active||action==="barStartEncounter");
      let request;
      if(wide) {
        const [command,payload]=await encounterCommand(args);
        request={command,payload,actorUuid:""};
      } else if(row) {
        request=rowParticipantCommand(args);
      } else if(action==="barSelectSweep") {
        const id=target.dataset.sweepId;
        const choice=deps.chooseSweep?await deps.chooseSweep(id,input):ui.sweepSelection?.[id];
        request={command:"selectSweepCasualties",...sweepCommand(input,choice,id)};
      } else {
        check(input.actor&&context.active);
        request=await participantCommand(args);
      }
      const result=await send(args,request);
      reconcile(ui,input,deps);
      return {ok:true,...result};
    } catch(error) {
      const reason=error instanceof Refusal?error.message:unavailable;
      notify(reason);
      return {ok:false,reason};
    } finally {
      await refresh?.();
    }
  };
}
