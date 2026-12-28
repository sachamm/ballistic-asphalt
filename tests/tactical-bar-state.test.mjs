// SPDX-License-Identifier: GPL-3.0-only
// Exhaustive unit tests for pure zero-Foundry Tactical Bar state machines and
// validators in module/sheets/tactical-bar-state.mjs (Spec v10.1 §§2.4–2.5, 3.2–3.4, #866).
import {test} from "node:test";
import assert from "node:assert/strict";
import {podSalvo} from "../module/rules/ammunition.mjs";
import {
  BLANK_ZERO_FIELDS,
  COMMAND_GATE_TIMEOUT_MS,
  CommandGate,
  commandGateKey,
  ENCOUNTER_GATE_KEY,
  ENCOUNTER_WIDE_ACTIONS,
  isPhaseEndBlockingAction,
  KeyboardPointPicker,
  MAP_CHANGED_REVALIDATING_NOTICE,
  MODE_PRIORITY_ORDER,
  OverrideLedger,
  PAIRED_OPTIONAL_EXIT_FIELDS,
  PHASE_END_PREREQUISITE_ACTIONS,
  PHASE5_DISCARD_WARNING,
  phaseEndRecoveryControls,
  projectOccupantsAndOperator,
  REMOTE_GUIDANCE_CONTROL_REFUSAL,
  REMOTE_OPERATOR_PHYSICAL_REFUSAL,
  remoteReceiverControlRefusal,
  REQUIRED_NUMERIC_FIELDS,
  resolveTacticalMode,
  SalvoComposer,
  serializeCollisionOverridePayload,
  snapQuarterInchCenter,
  TERMINAL_REPORT_STATUSES,
  validateNumericField,
  validatePairedExitSquares
} from "../module/sheets/tactical-bar-state.mjs";
import {COMMAND_VERSION} from "../module/rules/profiles.mjs";

const makeReportMessage=({id="msg-1",action="attack",actorUuid="Actor.car1",authorId="user-1",status="pending"}={})=>({
  id,
  visible:true,
  isContentVisible:true,
  author:{id:authorId},
  getFlag(scope,key) {
    if(scope!=="ballistic-asphalt")return undefined;
    if(key==="command")return {version:COMMAND_VERSION,action,actorUuid};
    if(key==="status")return status;
    return undefined;
  }
});

test("module runs cleanly with zero Foundry globals",()=>{
  assert.equal(globalThis.game,undefined);
  assert.equal(globalThis.ui,undefined);
  assert.equal(globalThis.canvas,undefined);
  assert.equal(globalThis.foundry,undefined);
  assert.equal(globalThis.Hooks,undefined);
  assert.equal(globalThis.ChatMessage,undefined);
});

test("CommandGate keys vehicle (incl. conditions), driver, and __encounter__ separately",()=>{
  assert.equal(commandGateKey({action:"conditions",vehicleUuid:"Actor.car1"}),"Actor.car1");
  assert.equal(commandGateKey({action:"attack",actorUuid:"Actor.car1"}),"Actor.car1");
  assert.equal(commandGateKey({action:"movePedestrian",driverUuid:"Actor.drv1"}),"Actor.drv1");
  assert.equal(commandGateKey({action:"jumpFromVehicle",driverUuid:"Actor.drv1",vehicleUuid:"Actor.car1"}),"Actor.drv1");
  for(const action of ENCOUNTER_WIDE_ACTIONS) {
    assert.equal(commandGateKey({action,actorUuid:"Actor.car1"}),ENCOUNTER_GATE_KEY,action);
  }
});

test("CommandGate enforces single in-flight lock, synchronous post-create terminal release, single partial dispatch, active-GM loss, 15s timeout, and Check Chat & unlock",()=>{
  const gate=new CommandGate({timeoutMs:COMMAND_GATE_TIMEOUT_MS});
  const start=gate.begin({action:"conditions",vehicleUuid:"Actor.car1",authorId:"u1",now:1000});
  assert.equal(start.ok,true);
  assert.equal(start.key,"Actor.car1");
  assert.equal(gate.isLocked("Actor.car1"),true);

  // Second action on same vehicle is refused while locked; another vehicle or __encounter__ succeeds.
  assert.equal(gate.begin({action:"move",vehicleUuid:"Actor.car1",authorId:"u1",now:1100}).ok,false);
  assert.equal(gate.begin({action:"next",authorId:"gm",now:1100}).ok,true);
  assert.equal(gate.isLocked(ENCOUNTER_GATE_KEY),true);

  // Synchronous post-create terminal check releases immediately for every terminal status.
  for(const status of TERMINAL_REPORT_STATUSES) {
    const g=new CommandGate();
    const {key}=g.begin({action:"attack",actorUuid:"Actor.car2",authorId:"u1",now:2000});
    const partials=[];
    const msg=makeReportMessage({id:`m-${status}`,action:"attack",actorUuid:"Actor.car2",authorId:"u1",status:status==="unsupported"?"bogus":status});
    const res=g.attachCreatedMessage(key,msg,{onPartial:e=>partials.push(e)});
    assert.equal(res.released,true,status);
    assert.equal(res.terminal,true,status);
    assert.equal(g.isLocked(key),false,status);
    assert.equal(partials.length,status==="partial"?1:0,status);
    // Repeated updateChatMessage with status="partial" MUST NOT emit a second live dispatch!
    if(status==="partial") {
      g.onChatMessageUpdate(msg,{onPartial:e=>partials.push(e)});
      assert.equal(partials.length,1,"partial emitted strictly once");
      assert.match(partials[0].text,/Recovery required/);
    }
  }

  // Live partial via updateChatMessage emits strictly once.
  const pendingMsg=makeReportMessage({id:"m-pend",action:"conditions",actorUuid:"Actor.car1",authorId:"u1",status:"pending"});
  const attached=gate.attachCreatedMessage("Actor.car1",pendingMsg);
  assert.equal(attached.released,false);
  assert.equal(gate.isLocked("Actor.car1"),true);
  const partialEvents=[];
  const partialMsg=makeReportMessage({id:"m-pend",action:"conditions",actorUuid:"Actor.car1",authorId:"u1",status:"partial"});
  gate.onChatMessageUpdate(partialMsg,{onPartial:e=>partialEvents.push(e)});
  gate.onChatMessageUpdate(partialMsg,{onPartial:e=>partialEvents.push(e)});
  assert.equal(partialEvents.length,1);
  assert.equal(gate.isLocked("Actor.car1"),false);

  // Active-GM loss strictly guarded on !hasActiveGM; transitions in-flight entries to unconfirmed.
  assert.deepEqual(gate.onActiveGmChange({hasActiveGM:true}),[]);
  assert.equal(gate.isLocked(ENCOUNTER_GATE_KEY),true);
  const lost=gate.onActiveGmChange({hasActiveGM:false,now:3000});
  assert.equal(lost.length,1);
  assert.equal(lost[0].entry.status,"unconfirmed");
  assert.equal(gate.isLocked(ENCOUNTER_GATE_KEY),true);
  assert.equal(gate.begin({action:"next",authorId:"gm",now:3100}).ok,false);
  assert.equal(gate.canManualUnlock(ENCOUNTER_GATE_KEY,{now:3000}),true);

  // Manual Check Chat & unlock releases and clears.
  const unlocked=gate.checkChatAndUnlock(ENCOUNTER_GATE_KEY);
  assert.equal(unlocked.unlocked,true);
  assert.equal(unlocked.previousStatus,"unconfirmed");
  assert.equal(gate.isLocked(ENCOUNTER_GATE_KEY),false);
  assert.equal(gate.getEntry(ENCOUNTER_GATE_KEY),null);

  // > 15s timeout -> manual unlock -> retry B -> late A completion MUST NOT release or overwrite B.
  const first=gate.begin({action:"move",vehicleUuid:"Actor.car3",authorId:"u1",now:10_000});
  const tKey=first.key;
  gate.attachCreatedMessage(tKey,makeReportMessage({id:"m-timeout",action:"move",actorUuid:"Actor.car3",authorId:"u1",status:"pending"}),{token:first.token});
  assert.deepEqual(gate.evaluateTimeouts({now:25_000}),[]);
  assert.equal(gate.canManualUnlock(tKey,{now:25_000}),false);
  const timed=gate.evaluateTimeouts({now:25_001});
  assert.equal(timed.length,1);
  assert.equal(timed[0].entry.status,"unconfirmed");
  assert.equal(gate.canManualUnlock(tKey,{now:25_001}),true);
  gate.checkChatAndUnlock(tKey);
  const retry=gate.begin({action:"move",vehicleUuid:"Actor.car3",authorId:"u1",now:26_000});
  assert.equal(retry.ok,true);
  assert.equal(gate.attachCreatedMessage(tKey,makeReportMessage({id:"m-late",action:"move",actorUuid:"Actor.car3",authorId:"u1",status:"complete"}),{token:first.token}).ignored,true);
  assert.equal(gate.resolveGmQuery(tKey,{status:"complete",token:first.token}).ignored,true);
  assert.equal(gate.markStage(tKey,"not-sent",{token:first.token}),null);
  assert.equal(gate.checkChatAndUnlock(tKey,{now:26_500}).unlocked,false);
  assert.equal(gate.isLocked(tKey),true);
  assert.equal(gate.getEntry(tKey).token,retry.token);

  // not-sent immediately unlocks.
  const {key:nsKey}=gate.begin({action:"speed",vehicleUuid:"Actor.car4",authorId:"u1",now:30_000});
  gate.markStage(nsKey,"not-sent",{error:"Fix input"});
  assert.equal(gate.isLocked(nsKey),false);

  // deleteChatMessage transitions tracked message to unavailable.
  const {key:delKey}=gate.begin({action:"move",vehicleUuid:"Actor.car5",authorId:"u1",now:31_000});
  gate.attachCreatedMessage(delKey,makeReportMessage({id:"m-del",action:"move",actorUuid:"Actor.car5",authorId:"u1",status:"running"}));
  assert.equal(gate.onChatMessageDelete("m-del")[0].entry.status,"unavailable");
  assert.equal(gate.isLocked(delKey),false);
});

test("SalvoComposer handles Primary full aim, Secondary body-only groups 2..6, reorder without mutating Primary, explicit Set as Primary reset, stacked markers, validation, and Drawer-to-Tray preservation",()=>{
  const salvo=new SalvoComposer({
    initialPrimary:{targetUuid:"Token.A",targetType:"tire",side:"left",tire:2,salvo:2}
  });
  const g1Id=salvo.primary.groupId;
  const g2=salvo.addGroup({targetUuid:"Token.B",count:1}).group;
  const g3=salvo.addGroup({targetUuid:"Token.A",count:2}).group; // repeated UUID with Primary!
  assert.equal(g2.targetType,"body");
  assert.equal(g2.side,undefined);
  assert.equal(g2.offset,1);
  assert.equal(g3.offset,2);
  assert.equal(salvo.totalRockets,5);
  salvo.setPrimaryAim({targetUuid:"Token.Z",salvo:6});
  assert.deepEqual(salvo.primary,{groupId:g1Id,targetUuid:"Token.A",targetType:"tire",side:"left",tire:2,salvo:2});

  // Reorder secondaries without mutating Primary aim.
  assert.equal(salvo.moveSecondaryUp(g3.groupId).moved,true);
  assert.equal(salvo.secondaries[0].groupId,g3.groupId);
  assert.equal(salvo.secondaries[0].offset,1);
  assert.equal(salvo.secondaries[1].groupId,g2.groupId);
  assert.equal(salvo.secondaries[1].offset,2);
  assert.deepEqual(salvo.primary,{groupId:g1Id,targetUuid:"Token.A",targetType:"tire",side:"left",tire:2,salvo:2});

  // Numbered map markers preserve groupId and stack repeated UUIDs.
  const markers=salvo.projectMarkers({targetPositions:{"Token.A":{x:100,y:200},"Token.B":{x:300,y:200}}});
  assert.equal(markers.length,3);
  assert.deepEqual(markers.map(m=>[m.number,m.groupId,m.stacked,m.stackIndex,m.stackTotal]),[
    [1,g1Id,true,0,2],
    [2,g3.groupId,true,1,2],
    [3,g2.groupId,false,0,1]
  ]);
  assert.deepEqual(markers[0].stackOffsetPx,{x:0,y:0});
  assert.deepEqual(markers[1].stackOffsetPx,{x:14,y:-14});

  // Explicit Set as Primary requires confirmation, then resets aim to body & prompts review.
  const unconfirmed=salvo.setAsPrimary(g2.groupId,{confirmed:false});
  assert.equal(unconfirmed.ok,false);
  assert.equal(unconfirmed.requiresConfirmation,true);
  const promoted=salvo.setAsPrimary(g2.groupId,{confirmed:true});
  assert.equal(promoted.ok,true);
  assert.equal(promoted.needsAimReview,true);
  assert.deepEqual(salvo.primary,{groupId:g2.groupId,targetUuid:"Token.B",targetType:"body",side:undefined,tire:null,salvo:1});
  assert.equal(salvo.secondaries.find(g=>g.groupId===g1Id).targetType,"body");
  assert.equal(salvo.secondaries.find(g=>g.groupId===g1Id).side,undefined);

  // Validation: ammo, common arc, and laser guidance only when tuned linked guiding laser exists.
  assert.equal(salvo.validate({availableAmmo:4}).valid,false);
  assert.equal(salvo.validate({availableAmmo:6,laserGuided:true,hasTunedLinkedGuidingLaser:false}).valid,false);
  assert.equal(salvo.validate({availableAmmo:6,laserGuided:true,hasTunedLinkedGuidingLaser:true}).valid,true);
  const badArc=salvo.validate({availableAmmo:6,commonArcCheck:()=>({ok:false,invalidGroupIds:[g3.groupId],reason:"Outside common arc."})});
  assert.equal(badArc.valid,false);
  assert.deepEqual(badArc.invalidGroupIds,[g3.groupId]);

  // Drawer-to-Tray unsent salvo preservation & focus return target.
  salvo.armTargetPick({mode:"replace",groupId:g3.groupId,returnFocusSelector:`[data-salvo-group="${g3.groupId}"]`});
  const suspended=salvo.suspendForDrawer();
  assert.equal(suspended.preservedGroupCount,3);
  const resumed=salvo.resumeFromDrawer({pickedTargetUuid:"Token.C"});
  assert.equal(resumed.preserved,true);
  assert.equal(resumed.groupId,g3.groupId);
  assert.equal(resumed.focusReturnTarget,`[data-salvo-group="${g3.groupId}"]`);
  assert.equal(salvo.secondaries.find(g=>g.groupId===g3.groupId).targetUuid,"Token.C");
  assert.equal(salvo.groups.length,3);
  // Default add pick focuses the newly created group.
  salvo.armTargetPick({mode:"add"});
  const addedPick=salvo.applyPickedTarget("Token.D");
  assert.equal(addedPick.ok,true);
  assert.equal(addedPick.focusReturnTarget,`[data-salvo-group="${addedPick.groupId}"]`);
  // Split salvo serializes secondaries under salvoTargets matching podSalvo().
  const splitPayload=salvo.toPayload();
  assert.equal(splitPayload.groups,undefined);
  assert.deepEqual(splitPayload.salvoTargets,salvo.secondaries.map(g=>({targetUuid:g.targetUuid,count:g.count})));
  const parsed=podSalvo({variablePod:true,ammunition:{value:6,max:6},magazines:[]},splitPayload);
  assert.equal(parsed.total,salvo.totalRockets);
  assert.equal(parsed.groups.length,salvo.groups.length);
  assert.equal(new SalvoComposer({targetUuid:"Token.A",salvo:2}).toPayload().salvoTargets,undefined);
});

test("KeyboardPointPicker snaps exit/jump to 0.125 + n*0.25, nudges ground/grenade/flare +X right +Y down, and refuses movePedestrian",()=>{
  assert.throws(()=>new KeyboardPointPicker({mode:"movePedestrian"}),/relative adjacent/);

  assert.equal(snapQuarterInchCenter(12.1),12.125);
  assert.equal(snapQuarterInchCenter(8.4),8.375);
  assert.equal(snapQuarterInchCenter(0),0.125);

  const exitPicker=new KeyboardPointPicker({mode:"exit",x:12.1,y:8.4,side:"left"});
  assert.equal(exitPicker.x,12.125);
  assert.equal(exitPicker.y,8.375);
  assert.equal(exitPicker.formatReadout(),'X 12.125", Y 8.375"');
  exitPicker.nudge("ArrowRight");
  exitPicker.nudge("ArrowDown",{shift:true});
  assert.equal(exitPicker.x,12.375);
  assert.equal(exitPicker.y,9.375);
  exitPicker.setSide("right");
  exitPicker.clearToAuto();
  assert.deepEqual(exitPicker.toPayload(),{mode:"exit",side:"right",auto:true});

  const groundPicker=new KeyboardPointPicker({mode:"ground",x:10,y:5,step:0.5});
  groundPicker.nudge("ArrowRight");
  groundPicker.nudge("ArrowDown");
  assert.equal(groundPicker.x,10.5);
  assert.equal(groundPicker.y,5.5);
  groundPicker.nudge("ArrowLeft",{step:0.25});
  groundPicker.nudge("ArrowUp",{shift:true});
  assert.equal(groundPicker.x,10.25);
  assert.equal(groundPicker.y,4.5);
});

test("scoped 6-level mode priority orders modes accurately and preserves phase-end prerequisites",()=>{
  assert.deepEqual(MODE_PRIORITY_ORDER,["gm-recovery","forced-state","pending-push","on-foot","fire","move"]);
  const activeState={active:true,phase:5};

  // Level 1: GM Recovery (with damaged/discarded preserving all 5 prerequisite commands).
  const gmRec=resolveTacticalMode({
    viewerAuthority:{isGM:true},
    encounterState:activeState,
    phaseDebrisStatusValue:"damaged",
    forcedState:{active:true,kind:"spinout"}
  });
  assert.equal(gmRec.mode,"gm-recovery");
  assert.equal(gmRec.priorityLevel,1);
  assert.deepEqual(gmRec.permittedPrerequisites,[...PHASE_END_PREREQUISITE_ACTIONS]);
  assert.equal(gmRec.prerequisitesActionable,true);
  for(const action of PHASE_END_PREREQUISITE_ACTIONS)assert.equal(isPhaseEndBlockingAction("damaged",action),false);
  assert.equal(isPhaseEndBlockingAction("damaged","attack"),true);

  // Discarded phase-end recovery preserves gm-recovery and all 5 permitted prerequisites.
  const gmDiscarded=resolveTacticalMode({viewerAuthority:{isGM:true},encounterState:activeState,phaseDebrisStatusValue:"discarded"});
  assert.equal(gmDiscarded.mode,"gm-recovery");
  assert.deepEqual(gmDiscarded.permittedPrerequisites,[...PHASE_END_PREREQUISITE_ACTIONS]);
  assert.equal(gmDiscarded.prerequisitesActionable,true);

  // Non-GM viewer is NOT displaced into gm-recovery; gets compact globalStatusNotice instead.
  const playerDuringGmRec=resolveTacticalMode({
    viewerAuthority:{isGM:false},
    encounterState:activeState,
    phaseDebrisStatusValue:"damaged",
    forcedState:{active:true,kind:"crash"}
  });
  assert.equal(playerDuringGmRec.mode,"forced-state");
  assert.equal(playerDuringGmRec.priorityLevel,2);
  assert.equal(playerDuringGmRec.cancelIncompatiblePreviews,true);
  assert.equal(playerDuringGmRec.cancelIncompatibleOverrides,true);
  assert.ok(playerDuringGmRec.globalStatusNotice.length>0);

  // Level 3: Pending Push (struck driver, due this phase).
  const push=resolveTacticalMode({
    viewerAuthority:{isGM:false},
    pendingPush:{dueThisPhase:true,isStruckDriver:true,pivotSaved:true},
    movementComplete:true
  });
  assert.equal(push.mode,"pending-push");
  assert.equal(push.priorityLevel,3);
  assert.equal(push.pivotStatus,"Pivot saved — awaiting rammer movement");

  // Level 4: On Foot > Level 5: Fire > Level 6: Move.
  assert.equal(resolveTacticalMode({actingPerson:{onFoot:true},movementComplete:true}).mode,"on-foot");
  assert.equal(resolveTacticalMode({movementComplete:true}).mode,"fire");
  assert.equal(resolveTacticalMode({movementComplete:false}).mode,"move");
});

test("projectOccupantsAndOperator and remoteReceiverControlRefusal strictly separate physical occupants from remote operators",()=>{
  const alice={id:"d1",uuid:"Actor.d1",name:"Alice",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.sender"}};
  const bob={id:"d2",uuid:"Actor.d2",name:"Bob",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.car"}};
  const sidecarRider={id:"d3",uuid:"Actor.d3",name:"Cara",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.car"}};
  const onFoot={id:"d4",uuid:"Actor.d4",name:"Dan",type:"driver",system:{onFoot:true,seatedVehicle:"",pedestrian:{encounter:"e1"}}};
  const otherCar={id:"d5",uuid:"Actor.d5",name:"Eve",type:"driver",system:{onFoot:false,seatedVehicle:"Actor.other"}};

  const normalCar={
    id:"car",uuid:"Actor.car",name:"Sedan A",type:"vehicle",
    system:{
      crew:[{actorId:"d2",role:"driver"},{actorId:"d4",role:"gunner"},{actorId:"d5",role:"gunner"},{actorId:"d2",role:"gunner"}],
      sidecar:{attached:true,jettisoned:false,passengerId:"d3"}
    }
  };
  const normalProj=projectOccupantsAndOperator({vehicle:normalCar,actors:[alice,bob,sidecarRider,onFoot,otherCar],isVehicleOwner:true});
  assert.deepEqual(normalProj.physicalOccupants.map(p=>p.uuid),["Actor.d2","Actor.d3"]);
  assert.equal(normalProj.actingVehicleUuid,"Actor.car");
  assert.equal(normalProj.operatorVehicleUuid,"Actor.car");
  assert.equal(normalProj.isRemoteOperated,false);
  assert.equal(normalProj.receiverPhysicalControlsAllowed,true);

  // Remote receiver: physically vacant, operator aboard sender, separate UUIDs, shared firing action key.
  const sender={id:"sender",uuid:"Actor.sender",name:"Command Van",type:"vehicle",system:{crew:[{actorId:"d1",role:"driver"}]}};
  const receiver={id:"rc",uuid:"Actor.rc",name:"Drone",type:"vehicle",system:{crew:[],guidance:{senderId:"sender",operatorId:"d1"}}};
  const state={active:true,participants:["Actor.sender","Actor.rc"]};
  const remoteProj=projectOccupantsAndOperator({vehicle:receiver,actors:[alice,sender,receiver],state,isVehicleOwner:true,isSenderOwner:true});
  assert.deepEqual(remoteProj.physicalOccupants,[]);
  assert.equal(remoteProj.commandOperator?.uuid,"Actor.d1");
  assert.equal(remoteProj.actingVehicleUuid,"Actor.rc");
  assert.equal(remoteProj.operatorVehicleUuid,"Actor.sender");
  assert.equal(remoteProj.isRemoteOperated,true);
  assert.equal(remoteProj.operatorBanner,"Remote operator — aboard Command Van");
  assert.equal(remoteProj.focusSenderTarget,"Actor.sender");
  assert.equal(remoteProj.receiverPhysicalControlsAllowed,false);
  assert.equal(remoteProj.authorized,true);
  assert.equal(remoteProj.sharedFiringActionKey,"Actor.d1");

  // Missing sender ownership denies authorization.
  assert.equal(projectOccupantsAndOperator({vehicle:receiver,actors:[alice,sender,receiver],state,isVehicleOwner:true,isSenderOwner:false}).authorized,false);
  // Blocked link keeps remoteLinked true while marking isRemoteOperated false and banner inactive.
  const blocked=projectOccupantsAndOperator({vehicle:receiver,actors:[alice,sender,receiver],state,isVehicleOwner:true,isSenderOwner:true,radioBlocked:true});
  assert.deepEqual([blocked.remoteLinked,blocked.isRemoteOperated,blocked.commandOperator,blocked.operatorBanner],[true,false,null,"Remote link inactive — Command Van"]);
  // Substitute controller overrides original driver for commandOperator and sharedFiringActionKey.
  const subCar={id:"car",uuid:"Actor.car",name:"Backup Car",type:"vehicle",system:{crew:[{actorId:"d2",role:"driver"},{actorId:"d3",role:"gunner"}],turnState:{substitute:{person:"d3",seat:"backup"}}}};
  const subProj=projectOccupantsAndOperator({vehicle:subCar,actors:[bob,sidecarRider],isVehicleOwner:true});
  assert.deepEqual([subProj.commandOperator?.uuid,subProj.sharedFiringActionKey],["Actor.d3","Actor.d3"]);

  // Refusals on linked remote receiver.
  for(const action of ["takeControl","switchDriver","programAutopilot"]) {
    assert.equal(remoteReceiverControlRefusal(receiver,action),REMOTE_GUIDANCE_CONTROL_REFUSAL);
  }
  for(const action of ["jumpFromVehicle","disembark","board","door","changeDriver","injurePerson"]) {
    assert.equal(remoteReceiverControlRefusal(receiver,action,{isRemoteOperated:true}),REMOTE_OPERATOR_PHYSICAL_REFUSAL);
  }
  assert.equal(remoteReceiverControlRefusal(normalCar,"takeControl"),null);
});

test("phaseEndRecoveryControls gates Confirm ONLY on fireStarted, Discard ONLY on damaged/fireStarted/discarding, warns on Phase 5, and never auto-advances",()=>{
  const gm={isGM:true},player={isGM:false};
  assert.equal(phaseEndRecoveryControls({active:true,phase:5},player,{phaseDebrisStatusValue:"fireStarted"}).showConfirmPhaseEnd,false);
  assert.equal(phaseEndRecoveryControls({active:false,phase:5},gm,{phaseDebrisStatusValue:"fireStarted"}).showConfirmPhaseEnd,false);

  const matrix=[
    ["fresh",false,false],
    ["use",false,false],
    ["fireDone",false,false],
    ["debrisStarted",false,false],
    ["discarded",false,false],
    ["damaged",false,true],
    ["discarding",false,true],
    ["fireStarted",true,true]
  ];
  for(const [status,expectConfirm,expectDiscard] of matrix) {
    const res=phaseEndRecoveryControls({active:true,phase:5},gm,{phaseDebrisStatusValue:status});
    assert.equal(res.showConfirmPhaseEnd,expectConfirm,`${status} confirm`);
    assert.equal(res.showDiscardAndRerun,expectDiscard,`${status} discard`);
    assert.equal(res.phaseEndUnconfirmed,expectConfirm,`${status} compat confirm`);
    assert.equal(res.debrisRecordDamaged,expectDiscard,`${status} compat discard`);
    assert.equal(res.autoAdvance,false,`${status} never auto-advances`);
    if(expectDiscard) {
      assert.equal(res.phase5Warning,PHASE5_DISCARD_WARNING,`${status} Phase-5 warning`);
      assert.equal(res.requiresGmAcknowledgment,true);
    } else {
      assert.equal(res.phase5Warning,"");
    }
  }
  // Phase 2 discard omits Phase-5 warning; damaged provides manual verification checklist.
  const p2Damaged=phaseEndRecoveryControls({active:true,phase:2},gm,{phaseDebrisStatusValue:"damaged"});
  assert.equal(p2Damaged.phase5Warning,"");
  assert.equal(p2Damaged.unreadableDetails,true);
  assert.ok(p2Damaged.manualVerificationChecklist.length>=2);
});

test("exact 5-field blankZero validator, 20 required numeric fields, paired-optional exit squares, and collision override serialization",()=>{
  assert.deepEqual(BLANK_ZERO_FIELDS,["modifier","personalModifier","grenadeModifier","throwOffset","road"]);
  assert.equal(REQUIRED_NUMERIC_FIELDS.length,20);
  assert.deepEqual(PAIRED_OPTIONAL_EXIT_FIELDS,["exitSquareX","exitSquareY"]);

  for(const field of BLANK_ZERO_FIELDS) {
    const blank=validateNumericField(field,{value:""});
    assert.equal(blank.valid,true,field);
    assert.equal(blank.value,0,field);
    assert.equal(blank.omitted,true,field);
    assert.equal(validateNumericField(field,{value:"",badInput:true}).valid,false,`${field} rejects badInput`);
  }

  for(const field of REQUIRED_NUMERIC_FIELDS) {
    assert.equal(validateNumericField(field,{value:""}).valid,false,`${field} rejects blank`);
    assert.equal(validateNumericField(field,{value:" ",badInput:true}).valid,false,`${field} rejects badInput`);
    assert.equal(validateNumericField(field,{value:"5"}).valid,true,`${field} accepts valid number`);
  }

  // Paired-optional exit squares.
  assert.deepEqual(validatePairedExitSquares({exitSquareX:{value:""},exitSquareY:{value:""}}),{valid:true,auto:true,exitX:undefined,exitY:undefined,error:null});
  assert.equal(validatePairedExitSquares({exitSquareX:{value:"12.125"},exitSquareY:{value:""}}).valid,false);
  assert.equal(validatePairedExitSquares({exitSquareX:{value:""},exitSquareY:{value:"8.375"}}).valid,false);
  assert.equal(validatePairedExitSquares({exitSquareX:{value:"",badInput:true},exitSquareY:{value:""}}).valid,false);
  assert.equal(validatePairedExitSquares({exitSquareX:{value:"12.2"},exitSquareY:{value:"8.375"}}).valid,false);
  assert.deepEqual(validatePairedExitSquares({exitSquareX:{value:"12.125"},exitSquareY:{value:"8.375"}}),{valid:true,auto:false,exitX:12.125,exitY:8.375,error:null});

  // Collision payload serialization: untouched non-boundary ALWAYS explicit "auto"; boundary preserves selectedType + "auto" untouched facings.
  const nonBoundary=serializeCollisionOverridePayload();
  assert.deepEqual(nonBoundary.payload,{type:"auto",sideA:"auto",sideB:"auto"});
  const boundary=serializeCollisionOverridePayload({
    boundaryDecision:{selectedType:"tBone",geometryRevision:4,defenderId:"user-def"},
    overrides:{sideB:{mapValue:"auto",usedValue:"left",reason:"GM facing ruling"}}
  });
  assert.deepEqual(boundary.payload,{type:"tBone",sideA:"auto",sideB:"left",geometryRevision:4,defenderId:"user-def"});
  assert.equal(boundary.provenance.length,1);
  assert.deepEqual(boundary.provenance[0],{field:"sideB",mapValue:"auto",usedValue:"left",reason:"GM facing ruling"});
});

test("OverrideLedger handles dirty-state map-default revalidation and lifecycle clearing rules",()=>{
  const ledger=new OverrideLedger();
  const scope={crewActorUuid:"Actor.d1",weaponId:"w1",tokenUuid:"Scene.s.Token.1",targetUuid:"Scene.s.Token.2",command:"attack",sceneId:"s",phaseKey:"enc:1:1"};
  ledger.open({scope,mapDefaults:{modifier:0,road:-1}});
  ledger.setOverride("modifier",-2,{reason:"Smoke"});
  assert.equal(ledger.canSubmit().ok,true);

  // Underlying map defaults change while open -> dirty revalidation blocks submit until resolved.
  const reval=ledger.updateMapDefaults({modifier:-1,road:-2});
  assert.equal(reval.changed,true);
  assert.equal(reval.dirtyRevalidationRequired,true);
  assert.equal(reval.notice,MAP_CHANGED_REVALIDATING_NOTICE);
  assert.deepEqual(reval.actions,["Apply new map value","Keep override","Reset to map"]);
  assert.equal(ledger.canSubmit().ok,false);

  // Explicit resolution: Keep override for modifier, Apply new map value for road.
  assert.equal(ledger.keepOverride("modifier"),true);
  assert.equal(ledger.getOverride("modifier").mapValue,-1);
  assert.equal(ledger.getOverride("modifier").usedValue,-2);
  assert.equal(ledger.applyNewMapValue("road"),true);
  assert.equal(ledger.canSubmit().ok,true);

  // Local validation failure (`not-sent`) NEVER clears overrides!
  assert.equal(ledger.onSubmissionOutcome({status:"not-sent"}).cleared,false);
  assert.equal(ledger.hasOverrides,true);

  // Confirmed ChatMessage.create clears overrides immediately!
  assert.equal(ledger.onSubmissionOutcome({status:"confirmed-create"}).cleared,true);
  assert.equal(ledger.hasOverrides,false);

  // Context changes clear overrides AND reset/replace mapDefaults atomically.
  for(const change of [
    {crewActorUuid:"Actor.d2"},{weaponId:"w2"},{tokenUuid:"Scene.s.Token.9"},
    {targetUuid:"Scene.s.Token.8"},{command:"move"},{sceneId:"s2"},{phaseKey:"enc:1:2"}
  ]) {
    ledger.open({scope,mapDefaults:{modifier:0}});
    ledger.setOverride("modifier",-3,{reason:"Test"});
    assert.equal(ledger.onContextChange(change,{mapDefaults:{modifier:2}}).cleared,true,JSON.stringify(change));
    assert.equal(ledger.hasOverrides,false);
    assert.equal(ledger.canSubmit().ok,true);
    assert.equal(ledger.setOverride("modifier",-1).mapValue,2);
  }

  // Single-field resetToMap clears both override AND stale flag so submit is unblocked.
  ledger.open({scope,mapDefaults:{modifier:0}});
  ledger.setOverride("modifier",-2);
  ledger.updateMapDefaults({modifier:-1});
  assert.equal(ledger.canSubmit().ok,false);
  assert.equal(ledger.resetToMap("modifier"),true);
  assert.equal(ledger.hasOverrides,false);
  assert.equal(ledger.dirtyRevalidationRequired,false);
  assert.equal(ledger.canSubmit().ok,true);

  // Reset all to map clears overrides & stale flags.
  ledger.open({scope,mapDefaults:{modifier:0}});
  ledger.setOverride("modifier",-2);
  ledger.updateMapDefaults({modifier:-1});
  assert.equal(ledger.resetToMap(),true);
  assert.equal(ledger.hasOverrides,false);
  assert.equal(ledger.dirtyRevalidationRequired,false);
});

test("restored overrides are flagged when the map value changed while the request was out (#950)",()=>{
  const ledger=new OverrideLedger();
  ledger.open({scope:{command:"move"},mapDefaults:{road:0}});ledger.setOverride("road",-2,{reason:"ice"});
  const sent=ledger.snapshot();
  ledger.onSubmissionOutcome({status:"complete"});
  ledger.restore(sent);
  assert.deepEqual(ledger.snapshot(),sent);
  ledger.onSubmissionOutcome({status:"complete"});ledger.updateMapDefaults({road:-1});ledger.applyNewMapValue("road");
  ledger.restore(sent);
  assert.equal(ledger.getOverride("road").usedValue,-2);assert.equal(ledger.canSubmit().ok,false);
});
