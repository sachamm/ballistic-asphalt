// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import {deepEqual,equal,match,ok} from "node:assert/strict";
import {COMMAND_VERSION} from "../module/rules/profiles.mjs";
import {createTacticalBarDispatch} from "../module/sheets/tactical-bar-actions.mjs";
import {buildTacticalBarContext} from "../module/sheets/tactical-bar-vm.mjs";
import {CommandGate,KeyboardPointPicker,OverrideLedger,SalvoComposer} from "../module/sheets/tactical-bar-state.mjs";

const rulesOf=ruleset=>({schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,equipmentVersion:0,conformance:"unverified",informationMode:"public",options:{},ruleset});
const phase="e:1:1",source="Scene.s.Token.car",target="Scene.s.Token.foe";
function fixture(overrides={},deps={}) {
  const driver={id:"d",uuid:"Actor.d",type:"driver",name:"Driver",system:{onFoot:false,seatedVehicle:"Actor.v",health:{value:3,max:3},skills:{driving:1,gunner:1}}};
  const car={id:"v",uuid:"Actor.v",type:"vehicle",name:"Car",system:{built:true,acceleration:10,topSpeed:100,speed:30,handling:3,design:{body:"midsize"},
    crew:[{actorId:"d",role:"driver"}],turnState:{phase,spent:0,maneuvered:false}}};
  const input={actor:car,actors:[driver,car],crewActors:[driver],participants:[car],isVehicleOwner:true,
    user:{id:"u",isGM:false},scene:{id:"s"},state:{id:"e",phase:1,turn:1,active:true,scene:"s",participants:[car.uuid],rules:rulesOf("classic-2014")},
    actingToken:{uuid:source,actorType:"vehicle",actorUuid:car.uuid},targetSnapshot:{uuid:target,range:6.5,facing:"back",inArc:true},
    weapons:[{id:"w",name:"Weapon",ammo:4,maxAmmo:6}],...overrides};
  const calls=[],notes=[],partials=[],messages=new Map(),prompts=[];
  const ui={commandGate:new CommandGate(),overrideLedger:new OverrideLedger(),salvoComposer:new SalvoComposer({initialPrimary:{targetUuid:target}})};
  function report(action,actorUuid,status="complete") {
    const id="m"+(messages.size+1);
    const message={id,visible:true,isContentVisible:true,author:{id:"u"},status,
      getFlag:(_,key)=>key==="command"?{version:COMMAND_VERSION,action,actorUuid}:message.status};
    messages.set(id,message);return message;
  }
  const dispatch=createTacticalBarDispatch({
    notify:text=>notes.push(text),onPartial:event=>partials.push(event),getMessage:id=>messages.get(id),
    confirm:prompt=>{prompts.push(prompt);return true;},
    requestAction:async (...args)=>{calls.push(args);return report(args[0],args[1],input.status);},...deps
  });
  const click=(action,dataset={},props={})=>{
    const live={...input,...ui};
    // TacticalBarApp merges nested salvo preferences over fresh encounter data.
    if(ui.salvo)live.salvo={...input.salvo,...ui.salvo};
    return dispatch({action,target:{dataset,...props},input:live,context:buildTacticalBarContext(live),ui,app:input.app,refresh:async()=>{ui.renders=(ui.renders??0)+1;}});
  };
  const change=(field,value,data={},props={})=>click("barChange",{field,...data},{value,...props});
  return {input,ui,car,driver,calls,notes,partials,prompts,click,change,report,messages};
}
const gm={id:"u",isGM:true};
function stopped(f){f.car.system.speed=0;return f;}

test("the speed draft stages one command without needing a token and applies current phase",async()=>{
  const f=fixture({actingToken:null});
  await f.click("barSpeedStep",{step:"-2.5"});
  await f.click("barSpeedStep",{step:"-5"});
  equal(f.calls.length,0);
  await f.click("barApplySpeed");
  deepEqual(f.calls,[["speed","Actor.v",{phase,speed:22.5}]]);
  equal(f.ui.speedDraft,undefined);
  equal((await f.click("barCommitMove")).ok,false);
  equal(f.calls.length,1);
});
test("owner, nonparticipant, GM, pending and no active GM checks refuse forged clicks",async()=>{
  for(const options of [{isVehicleOwner:false},{hasActiveGM:false},{state:{id:"e",turn:1,phase:1,active:true,participants:[]}}]) {
    const f=fixture(options);
    await f.click("barApplySpeed");await f.click("barNextPhase");await f.click("barSkipMovement");
    equal(f.calls.length,0);
  }
  const f=fixture({status:"pending"});
  await Promise.all([f.click("barApplySpeed"),f.click("barApplySpeed")]);
  equal(f.calls.length,1);
  equal(f.ui.commandGate.isLocked("Actor.v"),true);
  f.messages.get("m1").status="partial";
  await f.click("barSpeedStep",{step:"5"});
  await f.click("barSpeedStep",{step:"5"});
  equal(f.partials.length,1);
  equal(f.ui.commandGate.isLocked("Actor.v"),false);
});
test("post-create reads the current report immediately and emits one recovery event",async()=>{
  const f=fixture({}, {requestAction(action,uuid){const current=f.report(action,uuid,"partial");return {id:current.id};}});
  const result=await f.click("barApplySpeed");
  equal(result.entry.status,"partial");
  equal(f.partials.length,1);
  match(f.partials[0].text,/Recovery required/);
  equal(f.ui.commandGate.isLocked("Actor.v"),false);
});
test("uncertain creates stay locked until explicit unlock, active requests cannot unlock early",async()=>{
  const f=fixture({status:"pending",now:10});
  await f.click("barApplySpeed");
  equal((await f.click("barUnlockGate",{gateKey:"Actor.v"})).ok,false);
  f.input.now=16000;
  await f.click("barUnlockGate",{gateKey:"Actor.v"});
  equal(f.ui.commandGate.isLocked("Actor.v"),false);
  const g=fixture({}, {requestAction(){throw Error("private transport details");}});
  equal((await g.click("barApplySpeed")).ok,false);
  equal(g.ui.commandGate.getEntry("Actor.v").status,"unconfirmed");
  ok(!g.notes.join("").includes("private"));
});
test("a vehicle's unfinished paid armor blocks the start and opens on its own sheet",async()=>{
  const opened=[],f=fixture({actor:null,user:gm,state:{active:false}},{openPaidArmor:({target})=>opened.push(target.dataset.vehicleUuid)});
  f.car.system.initialized=true;f.car.system.service={armorStock:[{refit:"r",remainingPoints:5}]};f.input.candidates=[f.car];
  await f.click("barStartEncounter");
  equal(f.calls.length,0);
  await f.click("barOpenPaidArmor",{vehicleUuid:"Actor.v"});
  deepEqual(opened,["Actor.v"]);
  await f.click("barOpenPaidArmor",{vehicleUuid:"Actor.other"});
  f.input.user={id:"u",isGM:false};
  await f.click("barOpenPaidArmor",{vehicleUuid:"Actor.v"});
  deepEqual(opened,["Actor.v"],"only the GM, and only for a vehicle on the list");
});

test("GM launcher checks admission and encounter gate with no actor",async()=>{
  const f=fixture({user:gm,state:{active:false},actor:null});
  await f.click("barStartEncounter");equal(f.calls.length,0);
  f.input.candidates=[f.car];
  await f.click("barStartEncounter");
  deepEqual(f.calls,[["start","",{}]]);
  equal(f.ui.commandGate.getEntry("__encounter__").status,"complete");
});
test("phase 5 discard names records and requires acknowledgment without auto-advancing",async()=>{
  const f=fixture({user:gm,actor:null,phaseDebrisStatusValue:"damaged",phaseDebrisAffectedRecords:["Vehicle A"]});
  f.input.state.phase=5;
  await f.click("barConfirmPhaseEnd");await f.click("barNextPhase");
  equal(f.calls.length,0);
  await f.click("barDiscardPhaseDebris");
  match(f.prompts[0],/Vehicle A/);match(f.prompts[0],/manually reversed/);
  deepEqual(f.calls,[["discardPhaseDebris","",{phase:"e:1:5"}]]);
  const g=fixture({user:gm,phaseDebrisStatusValue:"fireStarted"},{confirm:()=>false});
  await g.click("barDiscardPhaseDebris");await g.click("barConfirmPhaseEnd");
  equal(g.calls.length,0);
});
test("move and preview use same controlled skid, road provenance, no derived facts",async()=>{
  const previews=[];
  const f=fixture({mapDefaults:{road:1}},{runViewerSafePreview:args=>{previews.push(args);return {ok:true};}});
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.click("barSelectSkid",{skidDistance:"0.5"});
  await f.change("road","2",{reason:"wet"});
  await f.click("barCommitMove");
  equal(previews.at(-1).viewer.isGM,false);
  const [action,uuid,payload]=f.calls[0];
  equal(action,"move");equal(uuid,"Actor.v");equal(payload.kind,"controlledSkid");
  equal(payload.skid,.5);equal(payload.road,2);equal(payload.distance,1);
  equal(payload.tokenUuid,source);equal(payload.phase,phase);
  deepEqual(payload.overrideProvenance,[{field:"road",mapValue:1,usedValue:2,reason:"wet"}]);
  equal(f.ui.overrideLedger.hasOverrides,false);
});
test("a Deluxe 1985 move names the edition's maneuver and carries nothing it refuses",async()=>{
  const f=fixture();
  f.input.state={...f.input.state,phase:3,rules:rulesOf("deluxe-1985")};
  f.car.system.turnState.phase="e:1:3";
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.change("angle","-90");
  await f.click("barCommitMove");
  const sent=f.calls.at(-1)[2];
  equal(sent.kind,"tightBend");equal(sent.angle,-90);
  ok(!("drift" in sent)&&!("skid" in sent));
  await f.click("barSelectMoveSlot",{moveSlot:"swerve"});
  await f.click("barCommitMove");
  deepEqual([f.calls.at(-1)[2].kind,f.calls.at(-1)[2].angle],["swerve",15]);
});
test("a thrown grenade lands at the drafted point, and only a person on foot can throw one",async()=>{
  const person={id:"p",uuid:"Actor.p",type:"driver",name:"Pat",footSpeed:0,footAllowance:0,system:{health:{value:3,max:3},pedestrian:{pace:"walk",encounter:"e"}}};
  const items=[{id:"g",name:"Grenade",type:"equipment",system:{kind:"personalGrenade",charges:{value:1}}}];
  const f=fixture({actor:person,items,actors:[person],crewActors:[],participants:[person],weapons:[]});
  f.input.state={...f.input.state,participants:[person.uuid]};
  f.input.actingToken={uuid:source,actorType:"driver",actorUuid:person.uuid,pose:{x:1,y:2,rotation:0}};
  await f.click("barThrowGrenade",{itemId:"g"});
  equal(f.calls.length,0);
  await f.click("barPointOpen",{mode:"grenade"});
  await f.click("barPointNudge",{direction:"right"});
  await f.click("barPointConfirm");
  await f.change("grenadeModifier","-1");
  await f.click("barThrowGrenade",{itemId:"g"});
  deepEqual(f.calls.at(-1),["throwGrenade",person.uuid,{itemId:"g",x:1.25,y:2,modifier:-1,tokenUuid:source,phase}]);
  const g=fixture({items});
  await g.click("barPointOpen",{mode:"grenade"});
  equal(g.ui.pointPicker,undefined);
});
test("Even out commits grid directions through the separate service",async()=>{
  const f=fixture();
  Object.assign(f.car.system.turnState,{maneuverPhase:phase,maneuverToken:source,maneuvered:true});
  await f.click("barSelectMoveSlot",{moveSlot:"evenOut"});
  await f.click("barEvenOutAxis",{axis:"x",delta:"-1"});
  await f.click("barEvenOutAxis",{axis:"y",delta:"1"});
  await f.click("barCommitMove");
  deepEqual(f.calls,[["evenOut","Actor.v",{dx:-1,dy:1,tokenUuid:source,phase}]]);
});
test("forced state supersedes a voluntary draft and clears incompatible preview",async()=>{
  const f=fixture({forcedState:{active:true,kind:"crash"}});
  f.ui.moveDraft={kind:"bend"};f.ui.preview={ok:true};
  await f.click("barCommitMove");
  deepEqual(f.calls,[["crash","Actor.v",{tokenUuid:source,phase}]]);
  equal(f.ui.preview,null);
});
test("weapon fire omits derived facts and facing, preserves edits until map revalidation",async()=>{
  const f=stopped(fixture({mapDefaults:{modifier:1}}));
  await f.change("modifier","-1",{weaponId:"w",reason:"smoke"});
  f.input.mapDefaults={modifier:2};
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);equal(f.ui.overrideLedger.hasOverrides,true);
  await f.click("barOverrideKeep");
  await f.click("barFireWeapon",{weaponId:"w"});
  deepEqual(f.calls,[["attack","Actor.v",{itemId:"w",person:"d",single:true,targetType:"body",targetUuid:target,tokenUuid:source,
    phase,modifier:-1,overrideProvenance:[{field:"modifier",mapValue:2,usedValue:-1,reason:"smoke"}]}]]);
});
test("promote, review and fire a split pod with a map-derived primary facing",async()=>{
  const other="Scene.s.Token.other";
  const f=stopped(fixture({targets:[{uuid:other}]}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoArmPick");
  await f.click("barSalvoPick",{targetUuid:other});
  const groupId=f.ui.salvoComposer.secondaries[0].groupId;
  await f.change("salvoCount","2",{groupId});
  await f.click("barSalvoPromote",{groupId});
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);equal(f.ui.salvoComposer.needsAimReview,true);
  await f.click("barSalvoConfirmAim");
  equal(f.ui.salvoComposer.needsAimReview,false);
  await f.click("barFireWeapon",{weaponId:"w"});
  const payload=f.calls[0][2];
  equal(payload.side,undefined);equal(payload.targetUuid,other);equal(payload.salvo,2);
  deepEqual(payload.salvoTargets,[{targetUuid:target,count:1}]);
});
test("hidden target, invalid numbers, forged geometry and unowned remote sender refuse",async()=>{
  const f=stopped(fixture());
  f.input.targetSnapshot.hidden=true;
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);
  f.input.targetSnapshot.hidden=false;
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,1);
  for(const [field,value] of [["speed",""],["range","1"],["angle","bad"]])equal((await f.change(field,value)).ok,false);
  equal((await f.change("modifier","",{}, {validity:{badInput:true}})).ok,false);
  await f.click("barFireWeapon",{weaponId:"w"});
  f.car.system.guidance={senderId:"sender",operatorId:"d"};
  await f.click("barApplySpeed");
  for(const verb of ["takeControl","switchDriver","programAutopilot"])await f.click("barSelectVerb",{verb});
  equal(f.calls.length,1);
});
test("jump keys on the physical driver with a snapped destination and the vehicle as target",async()=>{
  const f=fixture({jumpInfo:{offered:true}});
  f.ui.pointPicker=new KeyboardPointPicker({mode:"jump",side:"right",x:1.125,y:2.125});
  await f.click("barPointNudge",{direction:"up"});await f.click("barPointConfirm");
  await f.click("barJumpFromVehicle");
  deepEqual(f.calls,[["jumpFromVehicle","Actor.d",{targetUuid:source,side:"right",exitX:1.125,exitY:1.875,phase}]]);
  equal(f.ui.commandGate.getEntry("Actor.d").status,"complete");
});
test("pedestrian steps only take relative nonzero offsets, center is a separate finish",async()=>{
  const f=fixture();
  Object.assign(f.driver.system,{onFoot:true,speed:5,pedestrian:{pace:"walk",encounter:"e",stamp:0,spent:0}});
  Object.assign(f.input,{actor:f.driver,participants:[f.driver],actingToken:{uuid:"foot",actorType:"driver"}});
  f.input.state.participants=[f.driver.uuid];
  for(const dx of ["0","2","0.5",""])await f.click("barPedestrianStep",{dx,dy:"0"});
  equal(f.calls.length,0);
  await f.click("barPedestrianStep",{dx:"1",dy:"-1",x:20});
  await f.click("barFinishPedestrianMove");
  deepEqual(f.calls,[["movePedestrian","Actor.d",{dx:1,dy:-1,phase,tokenUuid:"foot"}],
    ["finishPedestrianMove","Actor.d",{phase,tokenUuid:"foot"}]]);
});
const collision={tokenAUuid:source,tokenBUuid:target,contact:"pair",geometryRevision:"rev"};
test("collision defaults are explicit, stale or interrupted contacts never replay",async()=>{
  const f=fixture({user:gm,collision:{...collision}});
  await f.click("barResolveCollision");
  deepEqual(f.calls[0][2],{tokenUuid:source,targetUuid:target,type:"auto",sideA:"auto",sideB:"auto",opposite:"auto",rammerConfirmed:false,phase});
  f.input.collision.priorContact={status:"applying"};
  await f.click("barResolveCollision");equal(f.calls.length,1);
});
test("defender records the boundary by query, then GM resolves with accepted revision",async()=>{
  const c={...collision,geometry:{border:true},isDefender:true,availableTypes:["sideswipe"]};
  let saved;
  const f=fixture({collision:c},{requestBoundaryCollision:async(uuid,p)=>{equal(uuid,"Actor.v");return saved=p;}});
  await f.click("barSelectBoundaryType",{collisionType:"sideswipe"});
  equal(saved.selectedType,"sideswipe");equal(saved.phase,phase);equal(saved.defenderId,"u");
  c.boundaryDecision=saved;f.input.user=gm;
  await f.click("barResolveCollision");
  equal(f.calls[0][2].type,"sideswipe");equal(f.calls[0][2].sideB,"auto");equal(f.calls[0][2].geometryRevision,"rev");
  c.geometryRevision="changed";await f.click("barResolveCollision");equal(f.calls.length,1);
});
test("push choice uses the due contact and records only confirmed pivots",async()=>{
  const f=fixture({pendingPush:{contact:"pair",isStruckDriver:true,dueThisPhase:true,choices:["front"]}});
  await f.click("barSelectPushPivot",{pivot:"bad"});equal(f.calls.length,0);
  await f.click("barSelectPushPivot",{pivot:"front"});
  equal(f.calls[0][0],"conformPivot");equal(f.ui.savedPivot.contact,"pair");
});

test("one disposable chat subscription handles terminal, deleted and disconnected requests",async()=>{
  const events=new Map();
  let active=true;
  const app={hookRegistry:{on(name,fn){ok(!events.has(name));events.set(name,fn);},schedule(fn){fn();}}};
  const f=fixture({app,status:"pending"},{hasActiveGM:()=>active});
  await f.click("barApplySpeed");
  events.get("userConnected")();
  equal(f.ui.commandGate.getEntry("Actor.v").status,"pending");
  const m=f.messages.get("m1");m.status="partial";
  events.get("updateChatMessage")(m);events.get("updateChatMessage")(m);
  equal(f.partials.length,1);
  await f.click("barApplySpeed");
  events.get("deleteChatMessage")(f.messages.get("m2"));
  equal(f.ui.commandGate.getEntry("Actor.v").status,"unavailable");
  await f.click("barApplySpeed");
  active=false;events.get("updateUser")();
  equal(f.ui.commandGate.getEntry("Actor.v").status,"unconfirmed");
});
test("a bad speed input cannot commit the previous draft, and scene changes invalidate drafts",async()=>{
  const f=fixture();
  await f.change("speed","35");
  await f.change("speed","",{},{validity:{badInput:true}});
  await f.click("barApplySpeed");equal(f.calls.length,0);
  await f.change("speed","25");
  f.input.scene.id="elsewhere";
  await f.click("barApplySpeed");equal(f.calls.length,0);equal(f.ui.speedDraft,undefined);
});
test("pushing past top speed is offered only where the world allows it, and stays with the chosen speed",async()=>{
  const f=fixture({canPushPlant:true});
  await f.change("pushPlant","on",{},{checked:true});
  await f.change("speed","110");
  await f.click("barSpeedStep",{step:"2.5"});
  await f.click("barApplySpeed");
  const {speed,pushPlant}=f.calls[0][2];
  deepEqual({speed,pushPlant},{speed:112.5,pushPlant:true});
  const cleared=fixture({canPushPlant:true});
  await cleared.change("pushPlant","on",{},{checked:true});
  await cleared.change("pushPlant","on",{},{checked:false});
  await cleared.click("barApplySpeed");
  equal("pushPlant" in cleared.calls[0][2],false);
  const off=fixture();
  equal((await off.change("pushPlant","on",{},{checked:true})).ok,false);
  equal(off.ui.speedDraft,undefined);
});
test("a GM can select only contiguous casualties without an acting token",async()=>{
  const f=fixture({user:gm,actor:null,actingToken:null});
  f.input.state.pendingSweeps=[{id:"sweep",attackerUuid:f.car.uuid,hits:2,
    actors:{a:"Actor.a",b:"Actor.b",c:"Actor.c"},targets:["a","b","c"].map((id,i)=>({id,x:i*.25,y:0,ownerId:"u"}))}];
  f.ui.sweepSelection={sweep:{selectedTargetUuids:["a","c"]}};
  await f.click("barSelectSweep",{sweepId:"sweep"});equal(f.calls.length,0);
  f.ui.sweepSelection.sweep.selectedTargetUuids=["b","c"];
  await f.click("barSelectSweep",{sweepId:"sweep"});
  deepEqual(f.calls,[["selectSweepCasualties",f.car.uuid,{sweepId:"sweep",selectedTargetUuids:["b","c"],phase}]]);
});
test("only the current reconciliation entry is acknowledged and recovery never advances implicitly",async()=>{
  const f=fixture({user:gm,actor:null,phaseDebrisStatusValue:"fireStarted"});
  f.input.state.reconcile=[{id:"live"}];
  await f.click("barAcknowledgeReconcile",{reconcileId:"stale"});
  await f.click("barAcknowledgeReconcile",{reconcileId:"live"});
  await f.click("barConfirmPhaseEnd");
  deepEqual(f.calls,[["acknowledgeReconciliation","",{id:"live",phase}],["confirmPhaseEnd","",{phase}]]);
});

test("rammer confirmation belongs to one contact at one geometry revision",async()=>{
  const f=fixture({user:gm,collision:{...collision}});
  for(const change of [{geometryRevision:"rev2"},{tokenBUuid:"other",contact:"new"}]) {
    await f.change("rammerConfirmed","",{}, {checked:true});
    equal(f.ui.rammerConfirmed,true);
    Object.assign(f.input.collision,change);
    await f.click("barResolveCollision");
    equal(f.calls.at(-1)[2].rammerConfirmed,false);
  }
});
test("editing a different rocket count does not erase an error, removing the bad group does",async()=>{
  const f=stopped(fixture());
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoAddGroup");
  const groupId=f.ui.salvoComposer.secondaries[0].groupId;
  await f.change("salvoCount","",{groupId});
  await f.change("salvoCount","2",{groupId:f.ui.salvoComposer.primary.groupId});
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);
  await f.click("barSalvoRemoveGroup",{groupId});
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,1);
});
test("cancelling the casualty chooser never falls back to a saved choice",async()=>{
  const f=fixture({user:gm},{chooseSweep:async()=>null});
  f.input.state.pendingSweeps=[{id:"sweep",attackerUuid:f.car.uuid,hits:1,actors:{a:"p",b:"q"},
    targets:[{id:"a",x:0,y:0},{id:"b",x:.25,y:0}]}];
  f.ui.sweepSelection={sweep:{selectedTargetUuids:["a"]}};
  await f.click("barSelectSweep",{sweepId:"sweep"});
  equal(f.calls.length,0);
});
test("a delayed preview cannot replace a newer plan or return after commit",async()=>{
  const pending=[];
  const f=fixture({}, {runViewerSafePreview:()=>new Promise(resolve=>pending.push(resolve))});
  const a=f.click("barSelectMoveSlot",{moveSlot:"bend"});
  const b=f.change("road","1");
  await new Promise(resolve=>setImmediate(resolve));
  pending[1]({id:2});await b;
  pending[0]({id:1});await a;
  equal(f.ui.preview.id,2);
  const c=f.change("road","2");
  await new Promise(resolve=>setImmediate(resolve));
  await f.click("barCommitMove");
  pending[2]({id:3});await c;
  equal(f.ui.preview,null);
});
test("a late create cannot clear the next counter's movement, preview or overrides",async()=>{
  const started=Promise.withResolvers(),reply=Promise.withResolvers();
  const f=fixture({}, {requestAction(){started.resolve();return reply.promise;},runViewerSafePreview:()=>({ok:true})});
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.change("road","1");
  const send=f.click("barCommitMove");
  await started.promise;
  const next=structuredClone(f.car);
  next.uuid="Actor.b";next.id="b";
  f.driver.system.seatedVehicle=next.uuid;
  Object.assign(f.input,{actor:next,actors:[next,f.driver],participants:[next],
    actingToken:{...f.input.actingToken,uuid:"second",actorUuid:next.uuid}});
  f.input.state.participants=[next.uuid];
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.change("road","2");
  reply.resolve(f.report("move",f.car.uuid));await send;
  equal(f.ui.moveDraft.kind,"bend");equal(f.ui.preview.ok,true);
  equal(f.ui.overrideLedger.getOverride("road").usedValue,2);
});
test("resetting invalid modifier edits restores fire without a stale modifier",async()=>{
  const f=stopped(fixture());
  await f.change("modifier","-2");
  await f.change("modifier","abc");
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);
  await f.click("barOverrideReset");
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,1);equal(f.calls[0][2].modifier,undefined);
});
test("road reset and map acceptance replace old previews and invalidate late plans",async()=>{
  for(const action of ["barOverrideReset","barOverrideApplyMap"]) {
    const pending=Promise.withResolvers();
    const f=fixture({mapDefaults:{road:0}},{runViewerSafePreview:({payload})=>
      payload.road===2?pending.promise:{road:payload.road??"map"}});
    await f.click("barSelectMoveSlot",{moveSlot:"bend"});
    await f.change("road","1");
    equal(f.ui.preview.road,1);
    f.input.mapDefaults.road=1;
    await f.click(action);
    equal(f.ui.preview.road,"map");
    const late=f.change("road","2");
    await new Promise(resolve=>setImmediate(resolve));
    f.input.mapDefaults.road=3;
    await f.click(action);
    pending.resolve({road:2});await late;
    equal(f.ui.preview.road,"map");
    equal(f.ui.overrideLedger.hasOverrides,false);
  }
});
test("discard late point preview results after nudge, cancel, confirm or picker replacement",async()=>{
  for(const action of ["barPointNudge","barPointCancel","barPointConfirm","replace"]) {
    const pending=Promise.withResolvers();
    const f=fixture({},{previewPoint:()=>pending.promise});
    f.ui.pointPicker=new KeyboardPointPicker({mode:"ground"});
    const late=f.click("barPointPreview");
    if(action==="replace")f.ui.pointPicker=new KeyboardPointPicker({mode:"jump"});
    else await f.click(action,{direction:"up"});
    pending.resolve({stale:true});await late;
    equal(f.ui.preview,null);
  }
});

test("changing special maneuver replaces even an outstanding preview",async()=>{
  const first=Promise.withResolvers();
  const f=fixture({},{runViewerSafePreview:({payload})=>payload.kind==="bootlegger"?first.promise:payload});
  await f.click("barSelectMoveSlot",{moveSlot:"special"});
  const old=f.change("special","bootlegger");
  await new Promise(resolve=>setImmediate(resolve));
  await f.change("special","tStop");
  first.resolve({kind:"bootlegger"});
  await old;
  equal(f.ui.preview?.kind,"tStop");
});

test("confirmed map points replace invalid manual coordinates without clearing other errors",async()=>{
  for(const mode of ["jump","ground"]){
    const f=stopped(fixture({jumpInfo:{offered:true}}));
    const prefix=mode==="jump"?"exitSquare":"ground";
    for(const axis of ["X","Y"]){
      await f.change(prefix+axis,"",{}, {validity:{badInput:true}});
      ok(f.ui.invalidFields.has(prefix+axis));
    }
    f.ui.invalidFields.add("speed");
    f.ui.pointPicker=new KeyboardPointPicker({mode,x:1.125,y:2.125,side:"right"});
    await f.click("barPointConfirm");
    deepEqual([...f.ui.invalidFields],["speed"]);
    if(mode==="jump")await f.click("barJumpFromVehicle");
    else await f.click("barFireWeapon",{weaponId:"w"});
    equal(f.calls.length,1,f.notes.join(" "));
  }
});

test("drops use the source counter without a target or leftover aim fields",async()=>{
  const f=stopped(fixture({weapons:[{id:"oil",dropped:true}],targetSnapshot:null}));
  f.ui.fireDraft={targetType:"ground",groundX:99,groundY:42};
  await f.click("barFireWeapon",{weaponId:"oil"});
  deepEqual(f.calls,[["attack","Actor.v",{itemId:"oil",person:"d",tokenUuid:source,phase}]]);
});

test("confirmed ground aim replaces the salvo primary body target",async()=>{
  const f=stopped(fixture());
  f.input.weapons[0].isSalvoCapable=true;
  f.ui.pointPicker=new KeyboardPointPicker({mode:"ground",x:1.125,y:2.125});
  await f.click("barPointConfirm");
  await f.click("barFireWeapon",{weaponId:"w"});
  deepEqual(f.calls,[["attack","Actor.v",{itemId:"w",person:"d",single:true,salvo:1,
    targetType:"ground",groundX:1.125,groundY:2.125,tokenUuid:source,phase}]]);
});

test("laser toggle retains eligibility and fires the explicit guidance link",async()=>{
  const f=stopped(fixture({salvo:{validationOptions:{hasTunedLinkedGuidingLaser:true},
    guidance:{linkId:"link",laserId:"laser"}}}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoToggleLaser");
  await f.click("barFireWeapon",{weaponId:"w"});
  deepEqual(f.calls,[["attack","Actor.v",{itemId:"link",aimedWeaponId:"laser",person:"d",salvo:1,
    targetType:"body",targetUuid:target,tokenUuid:source,phase}]]);
});

test("salvo follows a changed map target even when the previous counter stays visible",async()=>{
  const f=stopped(fixture({targets:[{uuid:target}]}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.change("salvoCount","2",{groupId:f.ui.salvoComposer.primary.groupId});
  f.input.targetSnapshot={uuid:"Scene.s.Token.next",inArc:true};
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls[0]?.[2].targetUuid,f.input.targetSnapshot.uuid);
  equal(f.calls[0]?.[2].salvo,2);
});

test("losing a guiding link after toggling refuses stale guided fire and allows opting out",async()=>{
  const f=stopped(fixture({salvo:{validationOptions:{hasTunedLinkedGuidingLaser:true},
    guidance:{linkId:"old",laserId:"laser"}}}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoToggleLaser");
  f.input.salvo={validationOptions:{hasTunedLinkedGuidingLaser:false}};
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls.length,0);
  match(f.notes.at(-1),/eligible linked/);
  await f.click("barSalvoToggleLaser");
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls[0]?.[2].itemId,"w");
  equal(f.calls[0]?.[2].single,true);
});

test("a replacement guiding link supplies the current laser and link IDs",async()=>{
  const f=stopped(fixture({salvo:{validationOptions:{hasTunedLinkedGuidingLaser:true},
    guidance:{linkId:"old",laserId:"laser"}}}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoToggleLaser");
  deepEqual(f.ui.salvo,{laserGuided:true});
  f.input.salvo.guidance={linkId:"replacement",laserId:"new-laser"};
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls[0]?.[2].itemId,"replacement");
  equal(f.calls[0]?.[2].aimedWeaponId,"new-laser");
});

test("a promoted primary stays explicit when map targeting passes through it",async()=>{
  const other="Scene.s.Token.other";
  const f=stopped(fixture({targets:[{uuid:target},{uuid:other}]}));
  f.input.weapons[0].isSalvoCapable=true;
  await f.click("barSalvoArmPick");
  await f.click("barSalvoPick",{targetUuid:other});
  const groupId=f.ui.salvoComposer.secondaries[0].groupId;
  await f.click("barSalvoPromote",{groupId});
  await f.click("barSalvoConfirmAim");
  f.input.targetSnapshot={uuid:other,inArc:true};
  await f.change("salvoCount","2",{groupId});
  f.input.targetSnapshot={uuid:"Scene.s.Token.third",inArc:true};
  await f.click("barFireWeapon",{weaponId:"w"});
  equal(f.calls[0]?.[2].targetUuid,other);
  deepEqual(f.calls[0]?.[2].salvoTargets,[{targetUuid:target,count:1}]);
});

test("explicit primary picks stay fixed even when initially identical to the map target",async()=>{
  for(const drawer of [false,true]){
    const f=stopped(fixture({targets:[{uuid:target}]}));
    f.input.weapons[0].isSalvoCapable=true;
    const composer=f.ui.salvoComposer,groupId=composer.primary.groupId;
    if(drawer){
      await f.click("barSalvoArmPick",{groupId});
      composer.suspendForDrawer();
      ok(composer.resumeFromDrawer({pickedTargetUuid:target}).pickResult.ok);
    }else await f.change("salvoTarget",target,{groupId});
    f.input.targetSnapshot={uuid:"Scene.s.Token.next",inArc:true};
    await f.click("barFireWeapon",{weaponId:"w"});
    equal(f.calls[0]?.[2].targetUuid,target);
  }
});

test("oil from actual items drops without a selected enemy",async()=>{
  const oil={id:"oil",type:"weapon",system:{kind:"oil",mount:"back",durability:{value:1},ammunition:{value:3,max:3}}};
  const f=stopped(fixture({items:[oil],weapons:undefined,targetSnapshot:null}));
  await f.click("barFireWeapon",{weaponId:"oil"});
  deepEqual(f.calls,[["attack","Actor.v",{itemId:"oil",person:"d",tokenUuid:source,phase}]]);
});

test("a pending jump keeps its crew gate and recovery controls on the vehicle",async()=>{
  const f=fixture({jumpInfo:{offered:true},status:"pending",now:10});
  const gate=f.ui.commandGate;
  gate.begin({action:"jumpFromVehicle",actorUuid:"Actor.previous",sourceActorUuid:"Actor.v",now:1});
  gate.markStage("Actor.previous","complete");
  f.ui.exitDraft={side:"right",exitSquareX:1.125,exitSquareY:2.125};
  await f.click("barJumpFromVehicle");
  const badge=()=>buildTacticalBarContext({...f.input,...f.ui}).row1.gateBadge;
  equal(badge().gateKey,"Actor.d");
  equal(badge().messageId,"m1");
  f.input.now=16000;
  equal(badge().showUnlock,true);
  await f.click("barUnlockGate",{gateKey:"Actor.d"});
  equal(f.ui.commandGate.isLocked("Actor.d"),false);
});

test("scope changes refuse fire after primary-only or guidance edits",async()=>{
  for(const edit of ["salvoCount","salvoTarget","laser"]){
    const f=stopped(fixture({salvo:{validationOptions:{hasTunedLinkedGuidingLaser:true}}}));
    f.input.weapons[0].isSalvoCapable=true;
    if(edit==="laser")await f.click("barSalvoToggleLaser");
    else await f.change(edit,edit==="salvoCount"?"3":target,{groupId:f.ui.salvoComposer.primary.groupId});
    f.input.state.phase=2;
    await f.click("barFireWeapon",{weaponId:"w"});
    equal(f.calls.length,0,edit);
    match(f.notes.at(-1),/Review the action/);
    equal(f.ui.salvoComposer.primary.salvo,1);
    equal(f.ui.salvo,undefined);
  }
});

test("a late move preserves the same counter's revised bend and previewed road override",async()=>{
  const started=Promise.withResolvers(),reply=Promise.withResolvers(),requests=[];
  const f=fixture({mapDefaults:{road:0}},{
    requestAction(command,actor,payload){
      requests.push(payload);started.resolve();
      return requests.length===1?reply.promise:f.report(command,actor);
    },
    runViewerSafePreview:({payload})=>({...payload,ok:true})
  });
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  await f.change("road","2",{reason:"wet"});
  const pending=f.click("barCommitMove");
  await started.promise;
  await f.change("angle","-30");
  reply.resolve(f.report("move",f.car.uuid));await pending;
  equal(f.ui.preview.angle,-30);
  equal(f.ui.preview.road,2);
  await f.click("barCommitMove");
  equal(requests[1]?.angle,-30);
  equal(requests[1].road,2);
  deepEqual(requests[1].overrideProvenance,requests[0].overrideProvenance);
  equal(f.ui.overrideLedger.hasOverrides,false);
});

test("speed steps replace bad speed input without erasing unrelated errors",async()=>{
  const f=fixture();
  await f.change("speed","",{},{validity:{badInput:true}});
  f.ui.invalidFields.add("distance");
  await f.click("barSpeedStep",{step:"5"});
  await f.click("barApplySpeed");
  equal(f.calls[0]?.[2].speed,35);
  deepEqual([...f.ui.invalidFields],["distance"]);
});

test("movement buttons clear only the invalid fields they replace",async()=>{
  const f=fixture({},{runViewerSafePreview:()=>({ok:true})});
  for(const field of ["distance","skid","angle"])await f.change(field,"",{},{validity:{badInput:true}});
  await f.click("barSelectMoveSlot",{moveSlot:"bend"});
  deepEqual([...f.ui.invalidFields],["angle"]);
  await f.change("angle","30");
  await f.change("skid","",{},{validity:{badInput:true}});
  await f.click("barSelectSkid",{skidDistance:"0.5"});
  await f.click("barCommitMove");
  equal(f.calls[0]?.[2].distance,1);
  equal(f.calls[0]?.[2].skid,.5);
});

test("a refused move gives back what was entered and says why; an accepted one clears it",async()=>{
  const f=fixture({status:"pending"},{runViewerSafePreview:()=>({ok:true})});
  await f.change("distance","0.75");
  await f.click("barCommitMove");
  equal(f.ui.moveDraft,undefined);
  Object.assign(f.messages.get("m1"),{status:"failed",content:'<div><p class="ba-error">Foe &amp; Co is in the way.</p></div>'});
  await f.click("barOpenTraySection",{traySection:"move"});
  equal(f.ui.moveDraft.distance,.75);
  equal(f.ui.commandGate.getEntry("Actor.v").refusal,"Foe & Co is in the way.");
  await f.click("barCommitMove");
  f.messages.get("m2").status="complete";
  await f.click("barOpenTraySection",{traySection:"move"});
  equal(f.ui.moveDraft,undefined);
  equal(f.ui.commandGate.getEntry("Actor.v").refusal,"");
});

test("nudging away from automatic placement starts beside the chosen door",async()=>{
  const f=fixture({actingToken:{uuid:source,actorType:"vehicle",actorUuid:"Actor.v",pose:{x:10,y:5,rotation:180},length:1,width:.5},jumpInfo:{offered:true,side:"left"}});
  f.ui.pointPicker=new KeyboardPointPicker({mode:"jump",side:"left",auto:true});
  await f.click("barPointNudge",{direction:"up"});
  // Facing down the map, the left door is on the east side.
  equal(f.ui.pointPicker.x,10.375);
  ok(Math.abs(f.ui.pointPicker.y-5)<=.125);
  const {y}=f.ui.pointPicker;
  await f.click("barPointNudge",{direction:"up"});
  equal(f.ui.pointPicker.y,y-.25);
});

test("someone on foot sets a pace and posture",async()=>{
  const walker={id:"d",uuid:"Actor.d",type:"driver",name:"Walker",runningLimit:12.5,system:{onFoot:true,health:{value:3,max:3},skills:{},pedestrian:{pace:"stationary"}}};
  const f=fixture({actor:walker,participants:[walker],crewActors:[],state:{id:"e",phase:1,turn:1,active:true,scene:"s",participants:["Actor.d"],rules:rulesOf("classic-2014")},
    actingToken:{uuid:source,actorType:"driver",actorUuid:"Actor.d"}});
  await f.change("pace","run");
  await f.change("runSpeed","7.5");
  await f.click("barSetPace");
  await f.click("barPosture");
  walker.system.pedestrian.prone=true;
  await f.click("barPosture");
  deepEqual(f.calls.map(([action,,payload])=>[action,payload.pace,payload.speed]),[["pedestrianPace","run",7.5],["dropProne",undefined,undefined],["standUp",undefined,undefined]]);
  equal(f.ui.paceDraft,undefined);
  const g=fixture();
  equal((await g.click("barSetPace")).ok,false);
});

test("the jump's square closes when the jump is done and stays open when it is refused",async()=>{
  for(const [status,open] of [["complete",false],["failed",true]]) {
    const f=fixture({jumpInfo:{offered:true},status:"pending"});
    f.ui.pointPicker=new KeyboardPointPicker({mode:"jump",side:"right",x:1.125,y:2.125});
    f.ui.exitDraft={side:"right",exitSquareX:1.125,exitSquareY:2.125};
    await f.click("barJumpFromVehicle");
    equal(Boolean(f.ui.pointPicker),true);
    f.messages.get("m1").status=status;
    await f.click("barOpenTraySection",{traySection:"on-foot"});
    equal(Boolean(f.ui.pointPicker),open);
    equal(Boolean(f.ui.exitDraft),open);
    equal(f.ui.returnVehicleUuid,open?undefined:"Actor.v");
  }
});

test("a refused grenade throw or pace gives back what was entered; an accepted one clears it, and a newer entry is kept",async()=>{
  const person={id:"p",uuid:"Actor.p",type:"driver",name:"Pat",runningLimit:12.5,footSpeed:0,footAllowance:0,system:{onFoot:true,health:{value:3,max:3},skills:{},pedestrian:{pace:"walk",encounter:"e"}}};
  const items=[{id:"g",name:"Grenade",type:"equipment",system:{kind:"personalGrenade",charges:{value:1}}}];
  const make=()=>{
    const f=fixture({actor:person,items,actors:[person],crewActors:[],participants:[person],weapons:[],status:"pending",
      actingToken:{uuid:source,actorType:"driver",actorUuid:person.uuid,pose:{x:1,y:2,rotation:0}}});
    f.input.state={...f.input.state,participants:[person.uuid]};return f;
  };
  const cases=[["grenadeDraft",{x:3,y:4},{x:5,y:6},f=>f.click("barThrowGrenade",{itemId:"g"})],["paceDraft",{pace:"run",speed:7.5},{pace:"rest"},f=>f.click("barSetPace")]];
  for(const [field,draft,newer,send] of cases)for(const [status,typed,expected] of [["failed",null,draft],["blocked",null,draft],["complete",null,undefined],["failed",newer,newer]]) {
    const f=make();f.ui[field]=draft;
    await send(f);
    equal(f.calls.length,1);equal(f.ui[field],undefined);
    if(typed)f.ui[field]=typed;
    f.messages.get("m1").status=status;
    await f.click("barOpenTraySection",{traySection:"on-foot"});
    deepEqual(f.ui[field],expected,`${field} after ${status}`);
  }
});

test("a refused request gives back its situational modifiers, so a retry is the same request",async()=>{
  const ready={runViewerSafePreview:()=>({ok:true})};
  const move=async status=>{
    const f=fixture({status:"pending"},ready);
    await f.click("barSelectMoveSlot",{moveSlot:"bend"});await f.change("angle","30");await f.change("road","-2");
    await f.click("barCommitMove");
    equal(f.calls[0][2].road,-2);equal(f.ui.overrideLedger.hasOverrides,false);
    f.messages.get("m1").status=status;
    return f;
  };
  for(const status of ["failed","blocked"]) {
    const f=await move(status);
    await f.click("barOpenTraySection",{traySection:"move"});
    await f.click("barCommitMove");
    deepEqual(f.calls[1],f.calls[0]);
  }
  const done=await move("complete");
  await done.click("barOpenTraySection",{traySection:"move"});
  equal(done.ui.overrideLedger.hasOverrides,false);
  // A modifier changed, cleared or given up for another action since then is not overwritten.
  for(const [value,expected] of [["1",1],["",undefined]]) {
    const f=fixture({status:"pending"},ready);
    await f.click("barSelectMoveSlot",{moveSlot:"bend"});await f.change("angle","30");await f.change("road","-2");await f.click("barCommitMove");
    await f.change("road",value);
    f.messages.get("m1").status="failed";
    await f.click("barOpenTraySection",{traySection:"move"});
    equal(f.ui.overrideLedger.getOverride("road")?.usedValue,expected);
  }
  // So does a grenade's, also when the thrower carries a single weapon.
  const person={id:"p",uuid:"Actor.p",type:"driver",name:"Pat",footSpeed:0,footAllowance:0,system:{onFoot:true,health:{value:3,max:3},skills:{},pedestrian:{pace:"walk",encounter:"e"}}};
  const g=fixture({actor:person,items:[{id:"g",name:"Grenade",type:"equipment",system:{kind:"personalGrenade",charges:{value:1}}}],actors:[person],crewActors:[],participants:[person],
    weapons:[{id:"w",name:"Pistol",ammo:4,maxAmmo:6}],status:"pending",actingToken:{uuid:source,actorType:"driver",actorUuid:person.uuid,pose:{x:1,y:2,rotation:0}}});
  g.input.state={...g.input.state,participants:[person.uuid]};
  g.ui.grenadeDraft={x:3,y:4};
  await g.change("grenadeModifier","-1");await g.change("throwOffset","2");
  await g.click("barThrowGrenade",{itemId:"g"});
  deepEqual([g.calls[0][2].modifier,g.calls[0][2].targetOffset],[-1,2]);
  g.messages.get("m1").status="failed";
  await g.click("barOpenTraySection",{traySection:"on-foot"});
  await g.click("barThrowGrenade",{itemId:"g"});
  deepEqual(g.calls[1],g.calls[0]);
});

test("a running speed that cannot be read stops the pace command, and a grenade takes the target's square",async()=>{
  const walker={id:"d",uuid:"Actor.d",type:"driver",name:"Walker",runningLimit:12.5,system:{onFoot:true,health:{value:3,max:3},skills:{},pedestrian:{pace:"run",speed:5}}};
  const f=fixture({actor:walker,participants:[walker],crewActors:[],state:{id:"e",phase:1,turn:1,active:true,scene:"s",participants:["Actor.d"],rules:rulesOf("classic-2014")},
    actingToken:{uuid:source,actorType:"driver",actorUuid:"Actor.d"}});
  await f.change("runSpeed","fast");
  await f.click("barSetPace");
  equal(f.calls.length,0);
  await f.change("pace","rest");
  await f.click("barSetPace");
  deepEqual(f.calls.map(([action,,payload])=>[action,payload.pace]),[["pedestrianPace","rest"]]);
  f.input.targetSnapshot={uuid:"Scene.s.Token.t",isVisible:true,pose:{x:4.12345,y:7,rotation:0}};
  await f.click("barGrenadeAtTarget");
  deepEqual(f.ui.grenadeDraft,{x:4.12,y:7});
});

function special(f,id,values={}) {
  const row=buildTacticalBarContext({...f.input,...f.ui}).specialized.find(r=>r.id===id);
  ok(row,id);
  const controls=new Map(row.fields.map(field=>[field.key,{
    value:String(values[field.key]??field.value??field.options?.[0].value??""),checked:Boolean(values[field.key])
  }]));
  return ()=>f.click("barSpecialized",{specialKey:row.key},{closest:()=>({
    querySelector:selector=>controls.get(selector.split('"')[1])
  })});
}

test("GM race setup uses only current regions and the current phase",async()=>{
  const f=fixture({user:gm,hasActiveGM:true,raceLines:[{value:"a"},{value:"b"}]});
  equal((await special(f,"startRace",{regionId:"removed"})()).ok,false);
  await special(f,"startRace",{laps:3,"checkpoint.0":"b"})();
  deepEqual(f.calls,[["startRace","",{regionId:"a",laps:3,heading:0,tieBreak:false,checkpoints:["b"],phase}]]);
  const old=special(f,"setNightCombat");
  f.input.state.phase++;
  equal((await old()).ok,false);
  f.input.state.phase--;
  f.input.user={...gm,isGM:false};
  equal((await old()).ok,false);
  equal(f.calls.length,1);
});

test("GM vehicle records stay outside encounters and follow the controlled vehicle",async()=>{
  const departure={uuid:"Actor.v",name:"Car",items:[],units:[],transfers:[],canWeigh:true,canTravel:true};
  const f=fixture({user:gm,hasActiveGM:true,state:{active:false},actor:null,actingToken:null,departure});
  equal((await special(f,"recordTripMass",{mass:""})()).ok,false);
  await special(f,"recordTripMass",{mass:3000})();
  await special(f,"recordTrip",{miles:12,speed:40})();
  deepEqual(f.calls,[["recordTripMass","Actor.v",{mass:3000}],["service","Actor.v",{operation:"trip",miles:12,speed:40}]]);
  const old=special(f,"recordTripMass",{mass:3200});
  departure.uuid="Actor.b";
  equal((await old()).ok,false);
});

test("GM tools respect recovery, active GM and pending requests",async()=>{
  const f=fixture({user:gm,hasActiveGM:true,status:"pending"});
  const submit=special(f,"setBuildingScenario");
  f.input.phaseDebrisStatusValue="fireStarted";
  equal((await submit()).ok,false);
  f.input.phaseDebrisStatusValue="fresh";
  f.input.hasActiveGM=false;
  equal((await submit()).ok,false);
  f.input.hasActiveGM=true;
  await submit();
  await submit();
  equal(f.calls.length,1);
});

const fitting=(kind,data={},type="component",id=kind)=>({id,name:kind,type,system:{kind,durability:{value:2},...data}});
function equipped(...items) {
  const f=fixture({items,hasActiveGM:true});
  f.input.actingToken.isOwner=true;
  f.rows=()=>buildTacticalBarContext({...f.input,...f.ui}).specialized;
  f.ids=()=>f.rows().map(row=>row.id);
  return f;
}

test("map ramp is authoritative when the launch angle is blank, and landing names the saved flight",async()=>{
  const f=equipped();
  f.input.user=gm;
  await special(f,"jumpTakeoff")();
  deepEqual(f.calls[0],["jumpTakeoff","Actor.v",{tokenUuid:source,phase}]);
  f.car.system.turnState.airborne={id:"flight"};
  ok(!f.ids().includes("jumpTakeoff"));
  const stale=special(f,"jumpLanding");
  f.car.system.turnState.airborne.id="new";
  equal((await stale()).ok,false);
  await special(f,"jumpLanding",{slope:"downward"})();
  deepEqual(f.calls.at(-1),["jumpLanding","Actor.v",{flight:"new",slope:"downward",tokenUuid:source,phase}]);
  delete f.car.system.turnState.airborne;
  f.car.system.turnState.falling={id:"fall"};
  await special(f,"fallImpact")();
  equal(f.calls.at(-1)[2].fall,"fall");
});

test("GM terrain, hazard and wheel requests follow current scene and tire state",async()=>{
  const f=equipped();
  f.input.user=gm;
  f.car.system.tires=[{label:"Front",corner:"frontLeft",value:3}];
  f.input.terrain={ditch:[{value:"ditch1",label:"Ditch"}],obstacle:[{value:"wall",label:"Wall"}]};
  const stale=special(f,"ditchFall");
  f.input.terrain.ditch=[];
  equal((await stale()).ok,false);
  await special(f,"obstacleCollision",{type:"sideswipe",side:"left"})();
  deepEqual(f.calls[0][2],{regionId:"wall",type:"sideswipe",side:"left",tokenUuid:source,phase});
  await special(f,"smallTreeHazard")();
  deepEqual(f.calls[1],["hazard","Actor.v",{difficulty:2,smallTree:true,tokenUuid:source,phase}]);
  const ignite=special(f,"tireFire");
  f.car.system.tires[0].burning=true;
  equal((await ignite()).ok,false);
  await special(f,"wheel")();
  equal(f.calls.at(-1)[2].present,false);
  f.input.user={id:"u",isGM:false};
  for(const id of ["wheel","tireFire","obstacleCollision","damage","fallStart"])ok(!f.ids().includes(id));
});

test("boosters use an explicit selection and stop at movement start, lost ownership or a spent action",async()=>{
  const f=equipped(fitting("rocketBooster",{weight:20}),fitting("rocketBooster",{weight:20},"component","second"));
  const submit=special(f,"fireRockets",{"ids.second":true});
  equal((await special(f,"fireRockets")()).ok,false);
  await submit();
  deepEqual(f.calls,[["fireRockets","Actor.v",{ids:["second"],person:"d",phase,tokenUuid:source}]]);
  for(const [obj,key,value] of [[f.input.state,"movementStarted",true],[f.input,"isVehicleOwner",false],
    [f.input.actingToken,"isOwner",false],[f.input.scene,"id","other"],[f.driver.system,"lastFired","e:1"],
    [f.input,"hasActiveGM",false],[f.input,"crewSelectionStale",true],[f.car.system,"destroyed",true]]) {
    const old=obj[key];obj[key]=value;
    equal((await submit()).ok,false,key);
    obj[key]=old;
  }
  f.input.items.pop();
  equal((await submit()).ok,false);
  equal(f.calls.length,1);
});

test("only operational equipment offers actions and after-movement tools require the phase to be clear",async()=>{
  const f=equipped(fitting("radar",{location:"cargo"}),fitting("cargoDoor"),fitting("overdrive"),
    fitting("antiTheft",{durability:{value:0}}),fitting("turret",{popUp:true}),fitting("guardActuator",{guardMembers:["g"]}),
    fitting("weaponLink",{linkMembers:["turret","guardActuator"]}));
  ok(!f.ids().includes("switchOverdrive"));
  ok(!f.ids().includes("scanRadar"));
  ok(!f.ids().includes("switchAntiTheft"));
  await special(f,"moveCargoDoor")();
  deepEqual(f.calls[0][2],{itemId:"cargoDoor",person:"d",open:true,phase,tokenUuid:source});
  await special(f,"deployEquipmentLink")();
  equal(f.calls.at(-1)[2].raised,true);
  stopped(f);
  await special(f,"switchOverdrive")();
  equal(f.calls.at(-1)[2].on,true);
  const old=special(f,"deployTurret");
  f.input.items.find(i=>i.id==="turret").system.turretRaised=true;
  equal((await old()).ok,false);
});

test("weapon forms retain selected map coordinates, visible target and current crew",async()=>{
  const f=stopped(equipped(fitting("grenadeLauncher",{ammunition:{value:2}},"weapon"),fitting("searchlight"),fitting("computerGunner")));
  f.input.targetSnapshot.pose={x:4.5,y:9};
  f.input.nightCombat=true;
  await special(f,"fireGrenadeLauncher")();
  deepEqual(f.calls[0][2],{person:"d",itemId:"grenadeLauncher",x:4.5,y:9,modifier:0,salvo:1,delay:1,phase,tokenUuid:source});
  const illuminate=special(f,"operateSearchlight");
  f.input.targetSnapshot=null;
  equal((await illuminate()).ok,false);
  ok(!f.ids().includes("operateSearchlight"));
  await special(f,"orderComputerGunner")();
  equal(f.calls.at(-1)[2].stop,true);
});

test("GM options honor the resolved edition, reject repeated checkpoints and keep blocked drafts",async()=>{
  const f=fixture({user:gm,hasActiveGM:true,status:"blocked",raceLines:[{value:"a"},{value:"b"}]});
  equal((await special(f,"startRace",{"checkpoint.0":"b","checkpoint.1":"b"})()).ok,false);
  equal((await special(f,"setFiringWeather",{weather:"fog"})()).ok,false);
  f.input.ruleset="deluxe-1985";
  const key=buildTacticalBarContext(f.input).specialized.find(r=>r.id==="setFiringWeather").key;
  f.ui.specialDraft={key,values:new Map([["weather","fog"]])};
  await special(f,"setFiringWeather",{weather:"fog"})();
  equal(f.calls.at(-1)?.[2].weather,"fog");
  equal(f.ui.specialDraft?.key,key);
});

test("GM record utilities use offered units, people and transfer IDs only",async()=>{
  const departure={uuid:"Actor.v",name:"Car",items:[fitting("crewSeal")],reserveAirUsed:5,tires:[{wheelLost:true}],
    units:[{id:"u",name:"Cold",people:[{value:"d",label:"Sam"}]},{id:"full",name:"Storage",body:"Pat"}],
    plant:{feeds:false},transfers:[{inventoryId:"part",name:"Part"}]};
  const f=fixture({user:gm,hasActiveGM:true,state:{active:false},actor:null,actingToken:null,departure});
  equal((await special(f,"freezeBody",{person:"other"})()).ok,false);
  for(const id of ["freezeBody","thawBody","feedElectronics","clearStuckTransfer","wheel","crewAir"])await special(f,id)();
  deepEqual(f.calls.map(c=>c[2]),[{itemId:"u",person:"d"},{itemId:"full"},{on:true},{target:"stock:part"},
    {tire:0,present:true},{operation:"refill"}]);
});

test("scenario settings and race corrections are bound to offered standings",async()=>{
  const f=fixture({user:gm,hasActiveGM:true,correction:{vehicles:[{value:"car"}],standings:[{value:"finished"}]}});
  f.input.state.race={laps:1};
  await special(f,"conditions",{surface:"gravel",bank:"left",weather:"dry"})();
  deepEqual(f.calls[0][2],{surface:"gravel",bank:"left",weather:"dry",phase,tokenUuid:source});
  await special(f,"correctRace")();
  deepEqual(f.calls[1],["correctRace","",{vehicle:"car",standing:"finished",phase}]);
  await special(f,"endRace")();
  deepEqual(f.calls[2],["endRace","",{phase}]);
});

test("spin and skid choices follow the saved forced maneuver",async()=>{
  const f=equipped();
  f.car.system.turnState.crash={kind:"spin",started:true};
  f.input.forcedState={kind:"crash",active:true};
  await special(f,"recoverSpin")();
  equal(f.calls[0][0],"recoverSpin");
  delete f.car.system.turnState.crash;
  f.car.system.turnState.special={kind:"tStop",fromSpin:true};
  f.input.forcedState.kind="special";
  await special(f,"turnIntoSkid")();
  deepEqual(f.calls.at(-1),["move","Actor.v",{kind:"turnIntoSkid",distance:1,tokenUuid:source,phase}]);
  await f.click("barCommitMove");
  equal(f.calls.at(-1)[0],"continueSpecial");
});

test("water and air controls are restricted to the current vehicle and GM",async()=>{
  const f=stopped(equipped(fitting("crewSeal"),fitting("hazardDetector"),fitting("torpedo",{ammunition:{value:1},naval:{type:"standard"}},"weapon")));
  f.input.state.navalRounds=[{id:"own",source:f.car.uuid,name:"Wire",wireGuided:true},{id:"other",source:"Actor.b"}];
  ok(!f.ids().includes("navalContact"));
  ok(!f.ids().includes("crewAir"));
  await special(f,"fireNaval",{bearing:90})();
  deepEqual(f.calls.at(-1)[2],{itemId:"torpedo",person:"d",bearing:90,resetDepth:false,tokenUuid:source,phase});
  f.input.user=gm;
  equal(f.rows().filter(r=>r.id==="navalContact").length,3);
  await special(f,"navalContact",{depth:0.25})();
  deepEqual(f.calls.at(-1)[2],{id:"own",depth:0.25,tokenUuid:source,phase});
  await special(f,"crewAir",{hazard:"gas",minutes:2})();
  equal(f.calls.at(-1)[2].operation,"exposure");
  await special(f,"detectHazard",{hazard:"gas",distance:1,linked:true})();
  equal(f.calls.at(-1)[2].linked,true);
});

test("equipment follows crew reselection, grouped panels and magazine availability",async()=>{
  const f=stopped(equipped(fitting("solarPanel"),fitting("solarPanel",{},"component","second"),
    fitting("cargoDoor"),fitting("grenadeLauncher",{ammunition:{value:0}},"weapon")));
  equal(f.rows().filter(r=>r.id==="deployPanels").length,1);
  ok(!f.ids().includes("fireGrenadeLauncher"));
  const other={...f.driver,id:"gunner",uuid:"Actor.gunner"};
  f.input.actors.push(other);
  f.input.crewActors.push(other);
  f.car.system.crew.push({actorId:"gunner",role:"gunner"});
  const old=special(f,"moveCargoDoor");
  f.ui.actingCrewId="gunner";
  equal((await old()).ok,false);
  await special(f,"moveCargoDoor")();
  equal(f.calls.at(-1)[2].person,"gunner");
});

test("a passenger can use the sunroof and their assigned seat without gaining weapon controls",async()=>{
  const f=equipped(fitting("sunroof",{sunroofMove:{encounter:"e",open:true,due:0}}),
    fitting("ejectionSeat",{assignedCrew:"p"}),fitting("cargoDoor"),fitting("rocketBooster",{weight:20}));
  const passenger={...f.driver,id:"p",uuid:"Actor.p",system:{...f.driver.system}};
  f.input.actors.push(passenger);
  f.input.crewActors.push(passenger);
  f.car.system.crew.push({actorId:"p",role:"passenger"});
  const door=special(f,"moveCargoDoor");
  ok(!f.ids().includes("fireEjectionSeat"));
  f.ui.actingCrewId="p";
  equal((await door()).ok,false);
  ok(!f.ids().includes("fireRockets"));
  const stance=()=>f.rows().find(r=>r.id==="sunroof"&&r.payload.operation!=="close");
  equal(stance().payload.operation,"stand");
  await f.click("barSpecialized",{specialKey:stance().key},{closest:()=>null});
  deepEqual(f.calls[0],["sunroof","Actor.v",{person:"p",operation:"stand",phase,tokenUuid:source}]);
  passenger.system.sunroofSeat={vehicle:f.car.uuid,encounter:"e"};
  equal(stance().payload.operation,"sit");
  await special(f,"fireEjectionSeat")();
  deepEqual(f.calls.at(-1),["fireEjectionSeat","Actor.v",{itemId:"ejectionSeat",person:"p",phase,tokenUuid:source}]);
  f.input.items[1].system.ejectionState={spent:true};
  ok(!f.ids().includes("fireEjectionSeat"));
});

test("stunned crew use the resolved edition for equipment on render and dispatch",async()=>{
  const f=equipped(fitting("cargoDoor"));
  f.driver.system.personalEffects={stunned:2};
  ok(!f.ids().includes("moveCargoDoor"));
  f.input.state.rules=rulesOf("deluxe-1985");
  const open=special(f,"moveCargoDoor");
  await open();
  equal(f.calls.length,1);
  f.input.ruleset="classic-2014";
  equal((await open()).ok,false);
  f.input.ruleset="deluxe-1985";
  f.driver.system.personalEffects.unconscious=1;
  equal((await open()).ok,false);
  equal(f.calls.length,1);
});
