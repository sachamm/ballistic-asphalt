// SPDX-License-Identifier: GPL-3.0-only
// Focused behavioral tests for the viewer-safe preview core (issue #870, spec §3.5).
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  EXPLORATORY_PREVIEW_BADGE,
  HIDDEN_PARTICIPANT_ORDER_MESSAGE,
  PREVIEW_MISMATCH_PUBLIC_MESSAGE,
  PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE,
  NON_GM_DRAG_GUARD_MESSAGE,
  PREVIEW_DEBOUNCE_MS,
  PREVIEW_DIRTY_KEY_FIELDS,
  isTokenVisibleToViewer,
  filterVisibleTokens,
  isDrawingVisibleToViewer,
  filterVisibleDrawings,
  isRegionVisibleToViewer,
  filterVisibleRegions,
  filterVisibleRoadZones,
  filterVisibleMovementObstacles,
  filterVisiblePushes,
  filterVisibleParticipants,
  filterPreviewSnapshot,
  formatPreviewPublicMessage,
  isExploratoryPreview,
  runViewerSafePreview,
  previewDirtyKey,
  PreviewScheduler,
  createPreviewScheduler,
  shouldGuardNonGmTokenDrag,
  guardPreMoveToken,
  guardPreUpdateTokenRotation,
  registerNonGmTokenDragGuard,
  computeBoundaryGeometryRevision
} from "../module/sheets/preview-core.mjs";
import {MovePlanRejection} from "../module/rules/move-plan.mjs";
import {reasonedError} from "../module/services/gm-notice.mjs";

const GM={id:"gm1",isGM:true};
const PLAYER={id:"p1",isGM:false};

function makeRegionDoc({id,name,hidden=false,visibility=0,ownership={},observer=false}={}) {
  const source={id,name,hidden,visibility,ownership};
  return {
    id,
    name,
    hidden,
    toObject:()=>({...source,ownership:{...ownership}}),
    testUserPermission:(_user,level)=>level==="OBSERVER"&&observer
  };
}

function minimalMoveSnapshot(overrides={}) {
  return {
    speed:30,
    body:"compact",
    phase:1,
    stamp:1,
    local:{phase:"1:1",spent:0,maneuvered:false,maneuver:0},
    geometry:{scale:60,length:1,width:0.5,pose:{x:5,y:5,rotation:0}},
    conditions:{},
    items:[],
    participants:[],
    obstacles:[],
    zones:[],
    terrainRegions:[],
    ...overrides
  };
}

test("v14 RegionDocument.visible reports Observer permission even for player-visible terrain (#980)",()=>{
  const doc=(visibility,options={})=>{
    const source={visibility,ownership:{default:0},...options};
    return {...source,visible:false,toObject:()=>source,testUserPermission:()=>false};
  };
  const accessible=[doc(0),doc(2),doc(4)];
  const denied=[doc(1),doc(3),doc(2,{hidden:true}),doc(4,{ownership:{default:0,p1:0}}),doc(2,{viewerVisible:false})];
  const regions=[...accessible,...denied];
  assert.deepEqual(filterVisibleRegions(regions,PLAYER),accessible);
  assert.deepEqual(filterVisibleRegions(regions.map(region=>({region})),PLAYER).map(row=>row.region),accessible);
  assert.equal(isRegionVisibleToViewer({visibility:2,visible:false},PLAYER),false);
  assert.equal(isRegionVisibleToViewer({region:doc(2),visible:false},PLAYER),false);
});

test("gather-time filtering removes hidden Tokens, Drawings, road zones, Regions (honoring availableTo), movement obstacles, pushes, and participants for non-GMs",()=>{
  const visibleToken={id:"t1",uuid:"Scene.s1.Token.t1",name:"Roadster",hidden:false,x:100,y:200};
  const hiddenToken={id:"t2",uuid:"Scene.s1.Token.t2",name:"Ambush Van",hidden:true,x:350,y:420};
  assert.equal(isTokenVisibleToViewer(visibleToken,PLAYER),true);
  assert.equal(isTokenVisibleToViewer(hiddenToken,PLAYER),false);
  assert.equal(isTokenVisibleToViewer(hiddenToken,GM),true);
  assert.deepEqual(filterVisibleTokens([visibleToken,hiddenToken],PLAYER),[visibleToken]);
  assert.equal(filterVisibleTokens([visibleToken,hiddenToken],GM).length,2);

  const visibleDrawing={id:"d1",name:"Oil Slick",hidden:false,x:120,y:180};
  const hiddenDrawing={id:"d2",name:"Secret Minefield",hidden:true,x:360,y:440};
  assert.equal(isDrawingVisibleToViewer(visibleDrawing,PLAYER),true);
  assert.equal(isDrawingVisibleToViewer(hiddenDrawing,PLAYER),false);
  assert.deepEqual(filterVisibleDrawings([visibleDrawing,hiddenDrawing],PLAYER),[visibleDrawing]);

  const zones=[
    {drawing:visibleDrawing,data:{kind:"oil"},pose:{x:2,y:3,rotation:0},length:1,width:1},
    {drawing:hiddenDrawing,data:{kind:"mine"},pose:{x:6,y:7,rotation:0},length:1,width:1},
    {kind:"spikes",hidden:true,pose:{x:9,y:9,rotation:0},length:0.5,width:0.5}
  ];
  const playerZones=filterVisibleRoadZones(zones,PLAYER);
  assert.equal(playerZones.length,1);
  assert.equal(playerZones[0].data.kind,"oil");
  assert.equal(filterVisibleRoadZones(zones,GM).length,3);

  // Region visibility honors module/services/obstacle-carrying.mjs availableTo().
  const publicRegion=makeRegionDoc({id:"r1",name:"Crate",visibility:0});
  const hiddenRegion=makeRegionDoc({id:"r2",name:"Hidden Trap",hidden:true});
  const gmOnlyRegion=makeRegionDoc({id:"r3",name:"GM Only Wall",visibility:1});
  const restrictedRegion=makeRegionDoc({id:"r4",name:"Denied Crate",ownership:{p1:0}});
  const observerOnlyHidden=makeRegionDoc({id:"r5",name:"Observer Only",visibility:3,observer:false});
  const observerOnlyAllowed=makeRegionDoc({id:"r6",name:"Observed Crate",visibility:3,observer:true});
  const regions=[publicRegion,hiddenRegion,gmOnlyRegion,restrictedRegion,observerOnlyHidden,observerOnlyAllowed];
  assert.deepEqual(filterVisibleRegions(regions,PLAYER).map(r=>r.id),["r1","r6"]);
  assert.equal(filterVisibleRegions(regions,GM).length,6);
  // Plain region snapshot (without toObject) applies identical rules.
  assert.equal(isRegionVisibleToViewer({id:"rp1",hidden:false,visibility:3,ownership:{p1:2}},PLAYER),true);
  assert.equal(isRegionVisibleToViewer({id:"rp2",hidden:false,visibility:3,ownership:{p1:1}},PLAYER),false);

  const tokenIndex=new Map([[visibleToken.uuid,visibleToken],[hiddenToken.uuid,hiddenToken]]);
  const obstacles=[
    {document:visibleToken,name:"Roadster",pose:{x:2,y:2,rotation:0},length:1,width:0.5},
    {document:hiddenToken,name:"Ambush Van",pose:{x:6,y:7,rotation:0},length:1,width:0.5},
    {tokenUuid:hiddenToken.uuid,name:"Ambush Proxy",pose:{x:8,y:8,rotation:0},length:1,width:0.5},
    {region:gmOnlyRegion,name:"GM Only Wall",pose:{x:4,y:4,rotation:0},length:1,width:1}
  ];
  const playerObstacles=filterVisibleMovementObstacles(obstacles,PLAYER,{tokenByUuid:id=>tokenIndex.get(id)});
  assert.equal(playerObstacles.length,1);
  assert.equal(playerObstacles[0].name,"Roadster");
  assert.equal(filterVisibleMovementObstacles(obstacles,GM,{tokenByUuid:id=>tokenIndex.get(id)}).length,4);

  const pushes=[
    {token:visibleToken.uuid,end:{x:2.5,y:2,rotation:0},path:[]},
    {token:hiddenToken.uuid,end:{x:6.5,y:7,rotation:0},path:[]}
  ];
  assert.deepEqual(filterVisiblePushes(pushes,PLAYER,{tokenByUuid:id=>tokenIndex.get(id)}).map(p=>p.token),[visibleToken.uuid]);

  const participants=[
    {uuid:"Actor.a",name:"Roadster",speed:30,onFoot:false,remaining:1,token:visibleToken},
    {uuid:"Actor.b",name:"Ambush Van",speed:60,onFoot:false,remaining:2,token:hiddenToken},
    {uuid:"Actor.c",name:"Hidden Sniper",speed:5,onFoot:true,remaining:0.25,hidden:true}
  ];
  const playerParticipants=filterVisibleParticipants(participants,PLAYER);
  assert.equal(playerParticipants.length,1);
  assert.equal(playerParticipants[0].name,"Roadster");
  assert.equal(filterVisibleParticipants(participants,GM).length,3);

  // Combined snapshot filter leaks zero hidden names, counts, or coordinates for non-GMs.
  const filtered=filterPreviewSnapshot({
    tokens:[visibleToken,hiddenToken],
    drawings:[visibleDrawing,hiddenDrawing],
    zones,
    terrainRegions:regions,
    obstacles,
    participants,
    pushes,
    hazards:[
      {kind:"field",name:"Oil Slick",x:2,y:3,drawing:visibleDrawing},
      {kind:"field",name:"Secret Minefield",x:6,y:7,drawing:hiddenDrawing},
      {kind:"pedestrian",name:"Hidden Sniper",x:9.5,y:10.5,pedestrian:{hidden:true}}
    ]
  },PLAYER,{tokenByUuid:id=>tokenIndex.get(id)});
  const serialized=JSON.stringify(filtered);
  for(const leaked of ["Ambush Van","Ambush Proxy","Secret Minefield","Hidden Trap","GM Only Wall","Hidden Sniper","350","420","360","440","9.5","10.5"]) {
    assert.equal(serialized.includes(leaked),false,`non-GM snapshot must not leak ${leaked}`);
  }
  assert.equal(filtered.tokens.length,1);
  assert.equal(filtered.drawings.length,1);
  assert.equal(filtered.zones.length,1);
  assert.equal(filtered.terrainRegions.length,2);
  assert.equal(filtered.obstacles.length,1);
  assert.equal(filtered.participants.length,1);
  assert.equal(filtered.pushes.length,1);
  assert.equal(filtered.hazards.length,1);
});

test("exploratory preview mode returns the exact non-committable badge when participants: [] and never calls raw previewMove for non-GMs",()=>{
  assert.equal(EXPLORATORY_PREVIEW_BADGE,"Exploratory preview — not your turn (cannot commit)");
  assert.equal(isExploratoryPreview({snapshot:{participants:[]}}),true);
  assert.equal(isExploratoryPreview({snapshot:{participants:[{name:"Rival"}]},exploratory:true}),true);
  assert.equal(isExploratoryPreview({snapshot:{participants:[]},exploratory:false}),false);

  let rawCalls=0;
  const rawPreviewMove=()=>{rawCalls++;return {raw:true};};

  const exploratoryResult=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({participants:[]}),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER,
    rawPreviewMove,
    useRawPreviewMove:true
  });
  assert.equal(rawCalls,0,"non-GM viewer must never invoke rawPreviewMove");
  assert.equal(exploratoryResult.ok,true);
  assert.equal(exploratoryResult.status,"ready");
  assert.equal(exploratoryResult.exploratory,true);
  assert.equal(exploratoryResult.committable,false);
  assert.equal(exploratoryResult.badge,EXPLORATORY_PREVIEW_BADGE);
  assert.equal(exploratoryResult.label,EXPLORATORY_PREVIEW_BADGE);
  assert.equal(exploratoryResult.plan.spent.spent,1);

  // Explicit exploratory: true overrides a faster visible mover so the player can preview without committing.
  const outOfTurnExploratory=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      participants:[{name:"Faster Rival",speed:60,onFoot:false,remaining:2}]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER,
    exploratory:true
  });
  assert.equal(outOfTurnExploratory.ok,true);
  assert.equal(outOfTurnExploratory.exploratory,true);
  assert.equal(outOfTurnExploratory.committable,false);
  assert.equal(outOfTurnExploratory.badge,EXPLORATORY_PREVIEW_BADGE);
  assert.deepEqual(outOfTurnExploratory.snapshot.participants,[]);

  // Normal committable turn preview (non-empty slower participant list).
  const committableResult=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      participants:[{name:"Slower Rival",speed:15,onFoot:false,remaining:1}]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(committableResult.ok,true);
  assert.equal(committableResult.exploratory,false);
  assert.equal(committableResult.committable,true);
  assert.equal(committableResult.badge,"");

  // GM may opt into injected rawPreviewMove when explicitly requested.
  const gmRaw=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({participants:[]}),
    payload:{kind:"straight",distance:1},
    viewer:GM,
    rawPreviewMove,
    useRawPreviewMove:true
  });
  assert.equal(rawCalls,1);
  assert.equal(gmRaw.ok,true);
});

test("neutral publicMessage helper never leaks private GM diagnostics, hidden names, or mismatch details to players",()=>{
  const secret="Token.hiddenSniper (Hidden Sniper) at x=420 failed permission check";
  assert.equal(
    formatPreviewPublicMessage(Object.assign(new Error(secret),{code:"gm-mismatch"})),
    PREVIEW_MISMATCH_PUBLIC_MESSAGE
  );
  assert.equal(
    formatPreviewPublicMessage(new Error(secret),{kind:"gm-mismatch"}),
    PREVIEW_MISMATCH_PUBLIC_MESSAGE
  );
  assert.equal(
    formatPreviewPublicMessage(new Error(secret)),
    PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE
  );
  assert.equal(
    formatPreviewPublicMessage(new MovePlanRejection("movement-order","Hidden Sniper must move first.")),
    HIDDEN_PARTICIPANT_ORDER_MESSAGE
  );
  assert.equal(
    formatPreviewPublicMessage(new MovePlanRejection("movement-contact","Movement contacts Secret Van; resolve the collision instead.")),
    "Movement contacts another counter. Resolve the collision first."
  );
  // Explicit reasonedError publicMessage is preserved without exposing its private cause.
  const reasoned=reasonedError(new Error(secret),reason=>`Preview stopped (${reason}).`);
  assert.equal(formatPreviewPublicMessage(reasoned),"Preview stopped (the GM has the reason).");
  // Safe pure rule rejection from viewer-filtered snapshot is preserved.
  assert.equal(
    formatPreviewPublicMessage(new MovePlanRejection("water-maneuver","Water caps maneuvers at D3.")),
    "Water caps maneuvers at D3."
  );

  // End-to-end rejection through runViewerSafePreview strips gmDiagnostic for non-GMs.
  const rejected=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({participants:[{name:"Rival",speed:15,onFoot:false,remaining:1}]}),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER,
    planMove:()=>{throw Object.assign(new Error(secret),{code:"gm-mismatch"});}
  });
  assert.equal(rejected.ok,false);
  assert.equal(rejected.status,"rejected");
  assert.equal(rejected.committable,false);
  assert.equal(rejected.publicMessage,PREVIEW_MISMATCH_PUBLIC_MESSAGE);
  assert.equal("gmDiagnostic" in rejected,false);
  assert.equal(JSON.stringify(rejected).includes("Hidden Sniper"),false);

  const gmRejected=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({participants:[{name:"Rival",speed:15,onFoot:false,remaining:1}]}),
    payload:{kind:"straight",distance:1},
    viewer:GM,
    planMove:()=>{throw Object.assign(new Error(secret),{code:"gm-mismatch"});}
  });
  assert.equal(gmRejected.publicMessage,PREVIEW_MISMATCH_PUBLIC_MESSAGE);
  assert.match(gmRejected.gmDiagnostic,/Hidden Sniper/);
});

test("dirty-key rAF coalescing scheduler replans on stationary pointer changes, coalesces rapid updates, supports 150 ms debounce, and cleans up on cancel/dispose",()=>{
  assert.deepEqual(PREVIEW_DIRTY_KEY_FIELDS,[
    "pointerX",
    "pointerY",
    "snapshotRevision",
    "actionInputsKey",
    "actingTokenUuid",
    "phaseKey",
    "viewerEligibility"
  ]);
  assert.equal(PREVIEW_DEBOUNCE_MS,150);

  let nextRafId=1,nextTimerId=1;
  const rafQueue=new Map(),timerQueue=new Map();
  const canceledRafs=[],clearedTimers=[],replans=[];
  const scheduler=createPreviewScheduler({
    onReplan:(inputs,key)=>replans.push({inputs,key}),
    raf:cb=>{const id=nextRafId++;rafQueue.set(id,cb);return id;},
    cancelRaf:id=>{canceledRafs.push(id);rafQueue.delete(id);},
    setTimer:(cb,delay)=>{const id=nextTimerId++;timerQueue.set(id,{cb,delay});return id;},
    clearTimer:id=>{clearedTimers.push(id);timerQueue.delete(id);},
    doc:{hidden:false}
  });
  assert.ok(scheduler instanceof PreviewScheduler);

  const base={
    pointerX:120,
    pointerY:240,
    snapshotRevision:1,
    actionInputsKey:"straight:1",
    actingTokenUuid:"Scene.s1.Token.a",
    phaseKey:"1:1",
    viewerEligibility:"turn"
  };

  // Coalesce multiple updates within one frame into a single rAF replan with latest inputs.
  assert.equal(scheduler.schedule(base),true);
  assert.equal(scheduler.schedule({...base,pointerX:135}),true);
  assert.equal(rafQueue.size,1);
  for(const [id,cb] of [...rafQueue]){rafQueue.delete(id);cb();}
  assert.equal(replans.length,1);
  assert.equal(replans[0].inputs.pointerX,135);

  // Identical dirty key does not schedule a redundant rAF.
  assert.equal(scheduler.schedule({...base,pointerX:135}),false);
  assert.equal(rafQueue.size,0);

  // Stationary pointer (same pointerX/pointerY) still replans on next rAF when any non-pointer key changes.
  for(const patch of [
    {snapshotRevision:2},
    {actionInputsKey:"bend:30:1"},
    {actingTokenUuid:"Scene.s1.Token.b"},
    {phaseKey:"1:2"},
    {viewerEligibility:"exploratory"}
  ]) {
    const before=replans.length;
    const current={...replans.at(-1).inputs,...patch};
    assert.notEqual(previewDirtyKey(current),scheduler.lastKey);
    assert.equal(scheduler.schedule(current),true);
    assert.equal(rafQueue.size,1);
    for(const [id,cb] of [...rafQueue]){rafQueue.delete(id);cb();}
    assert.equal(replans.length,before+1);
    assert.equal(replans.at(-1).inputs.pointerX,135);
    assert.equal(replans.at(-1).inputs.pointerY,240);
  }

  // 150 ms debounce coalesces rapid calls and triggers rAF when the timer fires.
  const debouncedA={...replans.at(-1).inputs,actionInputsKey:"bend:45:1"};
  const debouncedB={...replans.at(-1).inputs,actionInputsKey:"bend:60:1"};
  assert.equal(scheduler.scheduleDebounced(debouncedA),true);
  assert.equal(timerQueue.size,1);
  const firstTimerId=[...timerQueue.keys()][0];
  assert.equal(timerQueue.get(firstTimerId).delay,150);
  assert.equal(scheduler.scheduleDebounced(debouncedB),true);
  assert.deepEqual(clearedTimers,[firstTimerId]);
  assert.equal(timerQueue.size,1);
  const secondTimerId=[...timerQueue.keys()][0];
  const {cb:fireTimer}=timerQueue.get(secondTimerId);
  timerQueue.delete(secondTimerId);
  fireTimer();
  assert.equal(rafQueue.size,1);
  for(const [id,cb] of [...rafQueue]){rafQueue.delete(id);cb();}
  assert.equal(replans.at(-1).inputs.actionInputsKey,"bend:60:1");

  // cancel() cleanly cancels pending timer AND pending rAF without firing onReplan.
  const countBeforeCancel=replans.length;
  scheduler.scheduleDebounced({...debouncedB,actionInputsKey:"swerve:1"});
  assert.equal(scheduler.hasTimer,true);
  const timerToCancel=[...timerQueue.keys()][0];
  scheduler.cancel();
  assert.equal(scheduler.pending,false);
  assert.ok(clearedTimers.includes(timerToCancel));
  assert.equal(timerQueue.size,0);

  scheduler.schedule({...debouncedB,actionInputsKey:"drift:1"});
  assert.equal(scheduler.hasRaf,true);
  const rafToCancel=[...rafQueue.keys()][0];
  scheduler.cancel();
  assert.equal(scheduler.pending,false);
  assert.ok(canceledRafs.includes(rafToCancel));
  assert.equal(rafQueue.size,0);
  assert.equal(replans.length,countBeforeCancel);

  // dispose() cancels pending work and permanently prevents future scheduling.
  scheduler.scheduleDebounced({...debouncedB,actionInputsKey:"pivot:15"});
  scheduler.dispose();
  assert.equal(scheduler.disposed,true);
  assert.equal(scheduler.pending,false);
  assert.equal(timerQueue.size,0);
  assert.equal(rafQueue.size,0);
  assert.equal(scheduler.schedule({...debouncedB,actionInputsKey:"straight:2"}),false);
  assert.equal(replans.length,countBeforeCancel);
});

test("client-side non-GM preMoveToken and preUpdateToken rotation accident guard blocks non-GM drags/rotations and respects GM, inactive encounter, noHook, and dispose",()=>{
  const activeState={active:true,scene:"scene-1",participants:["Actor.car1"]};
  const inactiveState={active:false,scene:"scene-1",participants:["Actor.car1"]};
  const participantToken={id:"tok1",rotation:0,parent:{id:"scene-1"},actor:{uuid:"Actor.car1"}};
  const bystanderToken={id:"tok2",rotation:0,parent:{id:"scene-1"},actor:{uuid:"Actor.other"}};
  const otherSceneToken={id:"tok3",rotation:0,parent:{id:"scene-2"},actor:{uuid:"Actor.car1"}};

  const notices=[];
  const notify=(message,meta)=>notices.push({message,meta});

  assert.equal(shouldGuardNonGmTokenDrag({token:participantToken,state:activeState,user:PLAYER}),true);
  assert.equal(shouldGuardNonGmTokenDrag({token:participantToken,state:activeState,user:GM}),false);
  assert.equal(shouldGuardNonGmTokenDrag({token:participantToken,state:inactiveState,user:PLAYER}),false);
  assert.equal(shouldGuardNonGmTokenDrag({token:participantToken,state:activeState,user:PLAYER,options:{noHook:true}}),false);
  assert.equal(shouldGuardNonGmTokenDrag({token:bystanderToken,state:activeState,user:PLAYER}),false);
  assert.equal(shouldGuardNonGmTokenDrag({token:otherSceneToken,state:activeState,user:PLAYER}),false);

  // preMoveToken returns false for non-GM participant during active encounter.
  assert.equal(guardPreMoveToken(participantToken,{},{},PLAYER,{state:activeState,notify}),false);
  assert.equal(notices.at(-1).message,NON_GM_DRAG_GUARD_MESSAGE);
  assert.equal(notices.at(-1).meta.hook,"preMoveToken");
  // Allowed for GM, inactive encounter, and noHook bypass.
  assert.equal(guardPreMoveToken(participantToken,{},{},GM,{state:activeState,notify}),undefined);
  assert.equal(guardPreMoveToken(participantToken,{},{},PLAYER,{state:inactiveState,notify}),undefined);
  assert.equal(guardPreMoveToken(participantToken,{},{noHook:true},PLAYER,{state:activeState,notify}),undefined);

  // preUpdateToken rejects rotation changes for non-GM, allows non-rotation updates and unchanged rotation.
  assert.equal(guardPreUpdateTokenRotation(participantToken,{rotation:45},{},PLAYER.id,{state:activeState,user:PLAYER,notify}),false);
  assert.equal(notices.at(-1).meta.hook,"preUpdateToken");
  assert.equal(guardPreUpdateTokenRotation(participantToken,{rotation:0},{},PLAYER.id,{state:activeState,user:PLAYER,notify}),undefined);
  assert.equal(guardPreUpdateTokenRotation(participantToken,{name:"Renamed"},{},PLAYER.id,{state:activeState,user:PLAYER,notify}),undefined);
  assert.equal(guardPreUpdateTokenRotation(participantToken,{rotation:45},{},GM.id,{state:activeState,user:GM,notify}),undefined);
  assert.equal(guardPreUpdateTokenRotation(participantToken,{rotation:45},{noHook:true},PLAYER.id,{state:activeState,user:PLAYER,notify}),undefined);

  // Hook registration and clean disposal.
  const registered=new Map();
  let seq=1;
  const hooks={
    on(event,fn){const id=seq++;registered.set(id,{event,fn});return id;},
    off(event,id){if(registered.get(id)?.event===event)registered.delete(id);}
  };
  const guard=registerNonGmTokenDragGuard({hooks,getEncounter:()=>activeState,getUser:()=>PLAYER,notify});
  assert.equal(guard.active,true);
  assert.equal(registered.size,2);
  const moveEntry=[...registered.values()].find(entry=>entry.event==="preMoveToken");
  const updateEntry=[...registered.values()].find(entry=>entry.event==="preUpdateToken");
  assert.equal(moveEntry.fn(participantToken,{},{},PLAYER),false);
  assert.equal(updateEntry.fn(participantToken,{rotation:90},{},PLAYER.id),false);
  guard.dispose();
  guard.dispose();
  assert.equal(guard.active,false);
  assert.equal(registered.size,0);
});

test("computeBoundaryGeometryRevision is deterministic and sensitive to token order, poses, dimensions, elevations, levels, phase, encounterId, and sceneId",()=>{
  const tokenA={
    uuid:"Scene.s1.Token.a",
    pose:{x:4.5,y:8.25,rotation:0},
    length:1,
    width:0.5,
    elevation:0,
    level:"ground",
    levels:new Set(["l2","l1"])
  };
  const tokenB={
    uuid:"Scene.s1.Token.b",
    pose:{x:5.25,y:8.25,rotation:90},
    length:1,
    width:0.5,
    elevation:0,
    level:"ground",
    levels:["l1","l2"]
  };
  const base={encounterId:"enc-1",sceneId:"scene-1",phase:"2:3",tokenA,tokenB};
  const revBase=computeBoundaryGeometryRevision(base);
  assert.match(revBase,/^bgv1:/);

  // Identical semantics (different key order, tokens array, 360 vs 0, Set vs Array levels, {turn, phase}) match exactly.
  const revEquivalent=computeBoundaryGeometryRevision({
    phase:{turn:2,phase:3},
    sceneId:"scene-1",
    encounterId:"enc-1",
    tokens:[
      {levels:["l1","l2"],level:"ground",elevation:-0,width:0.5,length:1,pose:{rotation:360,y:8.25,x:4.5},uuid:"Scene.s1.Token.a"},
      {uuid:"Scene.s1.Token.b",x:5.25,y:8.25,rotation:-270,length:1,width:0.5,level:"ground",levels:new Set(["l2","l1"])}
    ]
  });
  assert.equal(revEquivalent,revBase);

  // Sensitivity checks: every single geometry or identity change alters the revision.
  const mutations=[
    ["token order swapped",{...base,tokenA:tokenB,tokenB:tokenA}],
    ["tokenA x changed",{...base,tokenA:{...tokenA,pose:{...tokenA.pose,x:4.51}}}],
    ["tokenA y changed",{...base,tokenA:{...tokenA,pose:{...tokenA.pose,y:8.26}}}],
    ["tokenA rotation changed",{...base,tokenA:{...tokenA,pose:{...tokenA.pose,rotation:15}}}],
    ["tokenB length changed",{...base,tokenB:{...tokenB,length:2}}],
    ["tokenB width changed",{...base,tokenB:{...tokenB,width:0.75}}],
    ["tokenB height changed",{...base,tokenB:{...tokenB,height:1.5}}],
    ["tokenA elevation changed",{...base,tokenA:{...tokenA,elevation:15}}],
    ["tokenA level changed",{...base,tokenA:{...tokenA,level:"upper"}}],
    ["tokenA levels set changed",{...base,tokenA:{...tokenA,levels:["l1"]}}],
    ["phase changed",{...base,phase:"2:4"}],
    ["encounterId changed",{...base,encounterId:"enc-2"}],
    ["sceneId changed",{...base,sceneId:"scene-2"}]
  ];
  for(const [label,variant] of mutations) {
    assert.notEqual(computeBoundaryGeometryRevision(variant),revBase,`expected different revision for: ${label}`);
  }
});

test("pre-review regressions: default snapshot token index strips hidden UUID refs, mixed-visibility participant tokens are cloned/filtered, hidden-only participants are exploratory, microtask cancel+reschedule runs B, and gather errors stay neutral",async()=>{
  // Finding 1: Default runViewerSafePreview without injected tokenByUuid strips hidden UUID references across obstacles, pushes, participants, and hazards.
  const visibleToken={id:"vt1",uuid:"Scene.s1.Token.vt1",name:"Coupe",hidden:false,x:60,y:60};
  const hiddenToken={id:"ht1",uuid:"Scene.s1.Token.ht1",name:"Ghost Truck",hidden:true,x:310,y:410};
  const hiddenDrawing={id:"hd1",uuid:"Scene.s1.Drawing.hd1",name:"Hidden Mine",hidden:true};
  const defaultPreview=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      tokens:[visibleToken,hiddenToken],
      drawings:[hiddenDrawing],
      participants:[
        {uuid:"Actor.coupe",name:"Coupe",speed:15,onFoot:false,remaining:1,tokenUuid:visibleToken.uuid},
        {uuid:"Actor.ghost",name:"Ghost Truck",speed:60,onFoot:false,remaining:2,tokenUuid:hiddenToken.uuid}
      ],
      obstacles:[
        {tokenUuid:visibleToken.uuid,name:"Coupe",pose:{x:1,y:1,rotation:0},length:1,width:0.5},
        {tokenUuid:hiddenToken.uuid,name:"Ghost Truck",pose:{x:5,y:5.5,rotation:0},length:1,width:0.5}
      ],
      pushes:[
        {token:hiddenToken.uuid,end:{x:6,y:5.5,rotation:0},path:[]}
      ],
      zones:[
        {drawingId:hiddenDrawing.id,kind:"mine",pose:{x:5,y:5.5,rotation:0},length:1,width:1}
      ],
      hazards:[
        {kind:"pedestrian",name:"Ghost Driver",token:hiddenToken.uuid,x:5,y:5.5},
        {kind:"field",name:"Hidden Mine",drawingId:hiddenDrawing.id,x:5,y:5.5}
      ]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(defaultPreview.ok,true);
  const serializedDefault=JSON.stringify(defaultPreview);
  for(const leaked of ["Ghost Truck","Ghost Driver","Hidden Mine","Scene.s1.Token.ht1","310","410"]) {
    assert.equal(serializedDefault.includes(leaked),false,`default preview must not leak ${leaked}`);
  }
  assert.equal(defaultPreview.snapshot.obstacles.length,1);
  assert.equal(defaultPreview.snapshot.pushes.length,0);
  assert.equal(defaultPreview.snapshot.zones.length,0);
  assert.equal(defaultPreview.snapshot.hazards.length,0);
  assert.equal(defaultPreview.snapshot.participants.length,1);

  // Finding 2: Mixed-visibility participant retains visible entry while cloning and stripping hidden tokens.
  const mixedParticipant={uuid:"Actor.team",name:"Mixed Team",speed:15,onFoot:false,remaining:1,tokens:[visibleToken,hiddenToken]};
  const filteredMixed=filterVisibleParticipants([mixedParticipant],PLAYER);
  assert.equal(filteredMixed.length,1);
  assert.equal(filteredMixed[0].name,"Mixed Team");
  assert.deepEqual(filteredMixed[0].tokens,[visibleToken]);
  assert.equal(mixedParticipant.tokens.length,2,"original participant object is not mutated");
  assert.equal(JSON.stringify(filteredMixed).includes("Ghost Truck"),false);

  // Finding 3: Hidden-only participant list behaves identically to participants: [] (exploratory, non-committable) for non-GMs.
  const emptyListResult=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({participants:[]}),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  const hiddenOnlyResult=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      tokens:[hiddenToken],
      participants:[{uuid:"Actor.ghost",name:"Ghost Truck",speed:60,onFoot:false,remaining:2,tokenUuid:hiddenToken.uuid}]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(emptyListResult.exploratory,true);
  assert.equal(emptyListResult.committable,false);
  assert.equal(emptyListResult.badge,EXPLORATORY_PREVIEW_BADGE);
  assert.equal(hiddenOnlyResult.exploratory,true);
  assert.equal(hiddenOnlyResult.committable,false);
  assert.equal(hiddenOnlyResult.badge,EXPLORATORY_PREVIEW_BADGE);
  assert.equal(hiddenOnlyResult.label,emptyListResult.label);

  // Finding 4: Canceling and immediately rescheduling under microtask fallback runs ONLY B.
  const ran=[];
  const microScheduler=createPreviewScheduler({
    onReplan:inputs=>ran.push(inputs.actionInputsKey),
    raf:null,
    doc:{hidden:true}
  });
  const baseInputs={
    pointerX:10,
    pointerY:20,
    snapshotRevision:1,
    actionInputsKey:"A",
    actingTokenUuid:"Scene.s1.Token.a",
    phaseKey:"1:1",
    viewerEligibility:"turn"
  };
  assert.equal(microScheduler.schedule(baseInputs),true);
  microScheduler.cancel();
  assert.equal(microScheduler.schedule({...baseInputs,actionInputsKey:"B"}),true);
  await new Promise(resolve=>queueMicrotask(()=>queueMicrotask(resolve)));
  assert.deepEqual(ran,["B"]);
  assert.equal(microScheduler.pending,false);
  microScheduler.dispose();

  // Finding 5: Gather-time exception from injected resolver or Region check returns neutral rejection without unfiltered snapshot.
  const throwingRegion={
    id:"r-bad",
    toObject(){throw new Error("Hidden Trap GM-only read error");}
  };
  const gatherRejected=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      tokens:[hiddenToken],
      terrainRegions:[throwingRegion]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(gatherRejected.ok,false);
  assert.equal(gatherRejected.status,"rejected");
  assert.equal(gatherRejected.committable,false);
  assert.equal(gatherRejected.publicMessage,PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE);
  assert.equal(gatherRejected.snapshot,null);
  assert.equal("gmDiagnostic" in gatherRejected,false);
  assert.equal(JSON.stringify(gatherRejected).includes("Hidden Trap"),false);
  assert.equal(JSON.stringify(gatherRejected).includes("Ghost Truck"),false);
});

test("pre-review round-2 regressions: duplicate partial tokens/drawings preserve hidden status, hidden RegionDocument wrappers and push/pedestrian visibility flags are enforced, and gather errors ignore spoofed plan codes",()=>{
  const visibleToken={id:"vt2",uuid:"Scene.s1.Token.vt2",name:"Sedan",hidden:false,x:10,y:10};
  const hiddenCanonical={id:"ht2",uuid:"Scene.s1.Token.ht2",name:"Concealed Rig",hidden:true,x:555,y:666};
  const partialDuplicate={id:"ht2",uuid:"Scene.s1.Token.ht2",name:"Concealed Rig Copy"};
  const hiddenCanonicalDrawing={id:"hd2",uuid:"Scene.s1.Drawing.hd2",name:"Hidden Patch",hidden:true};
  const partialDuplicateDrawing={id:"hd2",uuid:"Scene.s1.Drawing.hd2",name:"Hidden Patch Copy"};

  // Duplicate partial token/drawing references must NOT overwrite the hidden canonical record.
  const dupPreview=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      tokens:[hiddenCanonical,partialDuplicate,visibleToken],
      drawings:[hiddenCanonicalDrawing,partialDuplicateDrawing],
      participants:[
        {uuid:"Actor.sedan",name:"Sedan",speed:15,onFoot:false,remaining:1,token:visibleToken},
        {uuid:"Actor.rig",name:"Concealed Rig",speed:60,onFoot:false,remaining:2,token:partialDuplicate}
      ],
      obstacles:[
        {document:partialDuplicate,name:"Concealed Rig",pose:{x:5,y:5.5,rotation:0},length:1,width:0.5},
        {tokenUuid:hiddenCanonical.uuid,name:"Concealed Rig Ref",pose:{x:5,y:5.5,rotation:0},length:1,width:0.5}
      ],
      zones:[
        {drawing:partialDuplicateDrawing,kind:"oil",pose:{x:5,y:5.5,rotation:0},length:1,width:1},
        {drawingId:hiddenCanonicalDrawing.id,kind:"oil",pose:{x:5,y:5.5,rotation:0},length:1,width:1}
      ],
      pushes:[
        {token:hiddenCanonical.uuid,end:{x:6,y:5.5,rotation:0},path:[]}
      ]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(dupPreview.ok,true);
  assert.equal(dupPreview.snapshot.tokens.length,1);
  assert.equal(dupPreview.snapshot.participants.length,1);
  assert.equal(dupPreview.snapshot.obstacles.length,0);
  assert.equal(dupPreview.snapshot.zones.length,0);
  assert.equal(dupPreview.snapshot.pushes.length,0);
  const dupJson=JSON.stringify(dupPreview);
  for(const leaked of ["Concealed Rig","Hidden Patch","Scene.s1.Token.ht2","555","666"]) {
    assert.equal(dupJson.includes(leaked),false,`duplicate must not leak ${leaked}`);
  }

  // Hidden wrapper around an otherwise accessible RegionDocument is filtered, along with obstacles referencing its ID.
  const accessibleRegionDoc=makeRegionDoc({id:"r-pub",name:"Wrapped Hazard",visibility:0,hidden:false});
  const hiddenWrapper={hidden:true,region:accessibleRegionDoc};
  assert.equal(isRegionVisibleToViewer(hiddenWrapper,PLAYER),false);
  assert.equal(isRegionVisibleToViewer(hiddenWrapper,GM),true);
  const regionFiltered=filterPreviewSnapshot({
    terrainRegions:[hiddenWrapper],
    obstacles:[{regionId:"r-pub",name:"Wrapped Hazard Obstacle",pose:{x:2,y:2,rotation:0},length:1,width:1}]
  },PLAYER);
  assert.equal(regionFiltered.terrainRegions.length,0);
  assert.equal(regionFiltered.obstacles.length,0);
  const gmRegionFiltered=filterPreviewSnapshot({
    terrainRegions:[hiddenWrapper],
    obstacles:[{regionId:"r-pub",name:"Wrapped Hazard Obstacle",pose:{x:2,y:2,rotation:0},length:1,width:1}]
  },GM);
  assert.equal(gmRegionFiltered.terrainRegions.length,1);
  assert.equal(gmRegionFiltered.obstacles.length,1);

  // Push visible:false and pedestrian hidden/visible/viewerVisible wrappers with visible tokens are filtered for non-GMs and retained for GMs.
  const wrapperInput={
    pushes:[
      {visible:false,token:visibleToken,end:{x:2,y:2,rotation:0},path:[]},
      {hidden:true,token:visibleToken,end:{x:3,y:3,rotation:0},path:[]},
      {viewerVisible:false,token:visibleToken,end:{x:4,y:4,rotation:0},path:[]}
    ],
    pedestrians:[
      {hidden:true,name:"Hidden Ped Wrapper",token:visibleToken},
      {visible:false,name:"Invisible Ped Wrapper",token:visibleToken},
      {viewerVisible:false,name:"Restricted Ped Wrapper",token:visibleToken},
      {name:"Visible Ped",token:visibleToken}
    ]
  };
  const playerWrapperFiltered=filterPreviewSnapshot(wrapperInput,PLAYER);
  assert.equal(playerWrapperFiltered.pushes.length,0);
  assert.deepEqual(playerWrapperFiltered.pedestrians.map(p=>p.name),["Visible Ped"]);
  const gmWrapperFiltered=filterPreviewSnapshot(wrapperInput,GM);
  assert.equal(gmWrapperFiltered.pushes.length,3);
  assert.equal(gmWrapperFiltered.pedestrians.length,4);

  // Gather-time error with a spoofed safe plan rejection code must NOT leak error.message to non-GMs.
  const spoofedGather=runViewerSafePreview({
    snapshot:minimalMoveSnapshot({
      terrainRegions:[{id:"r-spoof",toObject(){throw new MovePlanRejection("water-maneuver","Secret GM stack detail");}}]
    }),
    payload:{kind:"straight",distance:1},
    viewer:PLAYER
  });
  assert.equal(spoofedGather.ok,false);
  assert.equal(spoofedGather.publicMessage,PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE);
  assert.equal(JSON.stringify(spoofedGather).includes("Secret GM stack detail"),false);

  // Conservative drag-guard fallback when participants list is empty or token lacks actor.uuid.
  assert.equal(shouldGuardNonGmTokenDrag({token:{id:"bare",parent:{id:"scene-1"}},state:{active:true,scene:"scene-1",participants:["Actor.car1"]},user:PLAYER}),true);
  assert.equal(shouldGuardNonGmTokenDrag({token:{id:"bare",parent:{id:"scene-1"},actor:{uuid:"Actor.any"}},state:{active:true,scene:"scene-1",participants:[]},user:PLAYER}),true);
});

test("review regressions: hazard entity indexing, Region wrapper restrictions, async rawPreviewMove, receiver-bound scheduler globals, nullish pedestrians, and drag-guard userId lookup",async()=>{
  // 1. Entities embedded only in snapshot.hazards are indexed before cross-list filtering, and nullish pedestrians are dropped.
  const secretToken={id:"hz-tok",uuid:"Scene.s1.Token.secret",name:"Secret Rig",hidden:true,x:99,y:88};
  const secretDrawing={id:"hz-drw",uuid:"Scene.s1.Drawing.secret",hidden:true};
  const secretRegion=makeRegionDoc({id:"hz-reg",name:"Secret Region",visibility:1,hidden:false});
  const hzFiltered=filterPreviewSnapshot({
    hazards:[{token:secretToken,drawing:secretDrawing,region:secretRegion}],
    participants:[{uuid:"Actor.secret",name:"Secret Rig",tokenUuid:secretToken.uuid}],
    pushes:[{tokenUuid:secretToken.uuid,end:{x:1,y:2,rotation:0},path:[]}],
    zones:[{drawingId:secretDrawing.id,kind:"oil",pose:{x:1,y:2,rotation:0},length:1,width:1}],
    obstacles:[{regionId:secretRegion.id,name:"Secret Obstacle",pose:{x:1,y:2,rotation:0},length:1,width:1}],
    pedestrians:[null,undefined,{name:"Visible Ped"}]
  },PLAYER);
  assert.equal(hzFiltered.hazards.length,0);
  assert.equal(hzFiltered.participants.length,0);
  assert.equal(hzFiltered.pushes.length,0);
  assert.equal(hzFiltered.zones.length,0);
  assert.equal(hzFiltered.obstacles.length,0);
  assert.deepEqual(hzFiltered.pedestrians.map(p=>p.name),["Visible Ped"]);

  // 2. Region wrapper visibility and ownership restrictions apply before unwrapping nested public region.
  const publicRegion=makeRegionDoc({id:"r-open",name:"Open Region",visibility:0,hidden:false});
  const visRestricted={visibility:1,region:publicRegion};
  const ownRestricted={ownership:{p1:0},region:publicRegion};
  assert.equal(isRegionVisibleToViewer(visRestricted,PLAYER),false);
  assert.equal(isRegionVisibleToViewer(ownRestricted,PLAYER),false);
  assert.equal(isRegionVisibleToViewer(visRestricted,GM),true);
  assert.equal(filterPreviewSnapshot({terrainRegions:[visRestricted],obstacles:[{regionId:"r-open"}]},PLAYER).obstacles.length,0);
  assert.equal(filterPreviewSnapshot({terrainRegions:[ownRestricted],obstacles:[{regionId:"r-open"}]},PLAYER).terrainRegions.length,0);

  // 3. Async GM rawPreviewMove is awaited before reporting ok/ready and rejections use the neutral error path.
  const asyncOk=await runViewerSafePreview({
    snapshot:minimalMoveSnapshot(),
    payload:{kind:"straight",distance:1},
    viewer:GM,
    useRawPreviewMove:true,
    rawPreviewMove:async()=>({resolved:true})
  });
  assert.equal(asyncOk.ok,true);
  assert.equal(asyncOk.status,"ready");
  assert.deepEqual(asyncOk.plan,{resolved:true});
  const asyncFail=await runViewerSafePreview({
    snapshot:minimalMoveSnapshot(),
    payload:{kind:"straight",distance:1},
    viewer:GM,
    useRawPreviewMove:true,
    rawPreviewMove:async()=>{throw new Error("boom secret");}
  });
  assert.equal(asyncFail.ok,false);
  assert.equal(asyncFail.status,"rejected");
  assert.equal(asyncFail.publicMessage,PREVIEW_UNAVAILABLE_PUBLIC_MESSAGE);
  assert.equal(asyncFail.gmDiagnostic,"boom secret");

  // 4. PreviewScheduler default globalThis timer/rAF fallbacks preserve globalThis receiver (no Illegal invocation).
  const savedRaf=globalThis.requestAnimationFrame,savedCancelRaf=globalThis.cancelAnimationFrame;
  const savedSetTimeout=globalThis.setTimeout,savedClearTimeout=globalThis.clearTimeout;
  const savedDoc=globalThis.document;
  let rafCb=null,timerCb=null,rafCancelled=0,timerCleared=0;
  try {
    globalThis.document={hidden:false};
    globalThis.requestAnimationFrame=function(cb){if(this!==globalThis)throw new TypeError("Illegal invocation");rafCb=cb;return 11;};
    globalThis.cancelAnimationFrame=function(id){if(this!==globalThis)throw new TypeError("Illegal invocation");rafCancelled=id;};
    globalThis.setTimeout=function(cb){if(this!==globalThis)throw new TypeError("Illegal invocation");timerCb=cb;return 22;};
    globalThis.clearTimeout=function(id){if(this!==globalThis)throw new TypeError("Illegal invocation");timerCleared=id;};
    const sched=createPreviewScheduler({onReplan(){}});
    sched.scheduleDebounced({pointerX:1,pointerY:2,snapshotRevision:1},150);
    sched.cancel();
    assert.equal(timerCleared,22);
    assert.equal(typeof timerCb,"function");
    sched.schedule({pointerX:3,pointerY:4,snapshotRevision:2});
    sched.cancel();
    assert.equal(rafCancelled,11);
    assert.equal(typeof rafCb,"function");
  } finally {
    globalThis.requestAnimationFrame=savedRaf;globalThis.cancelAnimationFrame=savedCancelRaf;
    globalThis.setTimeout=savedSetTimeout;globalThis.clearTimeout=savedClearTimeout;
    globalThis.document=savedDoc;
  }

  // 5. registerNonGmTokenDragGuard default getUser resolves userId from game.users.
  const savedGame=globalThis.game;
  const handlers=new Map();
  const fakeHooks={on(ev,fn){handlers.set(ev,fn);return ev;},off(ev){handlers.delete(ev);}};
  try {
    globalThis.game={user:PLAYER,users:new Map([["gm-1",GM],["p1",PLAYER]])};
    const guard=registerNonGmTokenDragGuard({hooks:fakeHooks,getEncounter:()=>({active:true,scene:"s1",participants:["Actor.c1"]})});
    const tok={id:"t1",parent:{id:"s1"},actor:{uuid:"Actor.c1"},rotation:0};
    assert.equal(handlers.get("preUpdateToken")(tok,{rotation:90},{},"gm-1"),undefined);
    assert.equal(handlers.get("preUpdateToken")(tok,{rotation:90},{},"p1"),false);
    guard.dispose();
  } finally {
    globalThis.game=savedGame;
  }
});
