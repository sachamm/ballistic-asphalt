// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createTacticalBarInput} from "../module/sheets/tactical-bar-context.mjs";
import {buildParticipantDrawerContext} from "../module/sheets/participant-drawer.mjs";
import {buildTacticalBarContext as bar} from "../module/sheets/tactical-bar-vm.mjs";
import {OverrideLedger} from "../module/sheets/tactical-bar-state.mjs";
import {nearestGap} from "../module/sheets/canvas-gizmo.mjs";
import {contactKey} from "../module/rules/collision-contact.mjs";
import {rammerContact} from "../module/sheets/tactical-bar-inputs.mjs";

function setup(isGM=false) {
  const player={id:"p",name:"Player",isGM:false,active:true,targets:new Set()};
  const gm={id:"g",name:"GM",active:true,isGM:true,viewedScene:"s",targets:new Set()};
  const user=isGM?gm:player;
  const actors=new Map(),users=new Map([[player.id,player],[gm.id,gm]]);
  users.activeGM=gm;
  const scene={id:"s",name:"Street",tokens:new Map(),grid:{size:100,distance:15},width:1200,height:1200};
  const canvas={scene,ready:true,tokens:{placeables:[],controlled:[]}};
  const state={active:true,id:"e",scene:"s",turn:1,phase:1,participants:[],pending:[]};
  function actor(id,type="vehicle",owner=true) {
    const system=type==="vehicle"?{design:{body:"midsize"},speed:30,built:true,crew:[],turnState:{},handling:3,
      acceleration:10,topSpeed:100,tires:[]}:{onFoot:false,health:{value:3},pedestrian:{pace:"walk"}};
    const a={id,uuid:"Actor."+id,name:"Private "+id,type,system,items:{contents:[]},testUserPermission:u=>u===player&&owner};
    actors.set(id,a);
    return a;
  }
  function place(a,y) {
    const id="t"+a.id;
    const document={id,actor:a,parent:scene,uuid:"Scene.s.Token."+id,documentName:"Token",name:"Counter "+id,
      displayName:50,testUserPermission:a.testUserPermission,x:300,y,
      toObject(){return {x:this.x,y:this.y,width:.5,height:1,rotation:0};}};
    const t={document,actor:a,isVisible:true,isOwner:a.testUserPermission(user)};
    scene.tokens.set(id,document);
    canvas.tokens.placeables.push(t);
    state.participants.push(a.uuid);
    return t;
  }
  const car=actor("a"),driver=actor("d","driver"),enemy=actor("b","vehicle",false);
  car.system.crew=[{actorId:driver.id,role:"driver"}];
  const source=place(car,500),target=place(enemy,200);
  canvas.tokens.controlled=[source];
  user.targets.add(target);
  const deps={game:{user,actors,users},getCanvas:()=>canvas,encounter:()=>state,displayModes:{ALWAYS:50},
    phaseDebrisStatus:()=>({status:"fresh"}),boundaryCollisionPreview:()=>null};
  const get=createTacticalBarInput(deps);
  return {deps,get,actor,place,user,gm,scene,canvas,state,car,driver,enemy,source,target};
}

test("live counter, station, persisted geometry, targeting and snapshots refresh without mutating UI",async()=>{
  const {get,source,target,car,driver,user,state}=setup();
  const ui=Object.freeze({actingCrewId:driver.id});
  const first=await get({ui});
  assert.equal(first.actingToken.uuid,source.document.uuid);
  assert.equal(first.targetSnapshot.uuid,target.document.uuid);
  assert.equal(first.targetSnapshot.facing,"rear");
  assert.equal(first.targetSnapshot.pose.y,2.5);
  assert.equal(bar(first).row2.crewTabs.selectedId,driver.id);
  assert.equal(first.jumpInfo.offered,true);
  assert.equal(first.jumpInfo.targetUuid,source.document.uuid);
  car.system.speed=0;
  target.document.y=300;
  state.revision=3;
  const next=await get({ui});
  assert.equal(first.actor.system.speed,30);
  assert.equal(next.targetSnapshot.pose.y,3.5);
  assert.match(next.jumpInfo.disabledReason,/ordinary exit/);
  assert.equal(next.state.revision,3);
  user.targets.add(source);
  assert.equal((await get()).targetSnapshot,null);
});

test("a firing arc is planned only when switched on, and only for someone who may inspect the vehicle (#955)",async()=>{
  const {get,car}=setup();
  car.items.contents=[{id:"w",uuid:"Actor.a.Item.w",type:"weapon",name:"Hidden laser",parent:car,system:{kind:"laser",mount:"rear",location:"equipment",maxRange:1000,durability:{value:3,max:3}}}];
  assert.equal((await get()).firingArc,null);
  const shown=(await get({ui:{arcWeaponId:"w"}})).firingArc;
  assert.equal(shown.ready,true);
  assert.equal(shown.concealed,false);
  assert.equal(shown.overlay.sceneId,"s");
  assert.match(shown.text,/Hidden laser, rear/);
  // Ownership is lost once the counter is chosen, as its equipment is first read.
  const rows=car.items.contents;
  let owned=true;
  car.testUserPermission=()=>owned;
  Object.defineProperty(car.items,"contents",{get(){owned=false;return rows;}});
  const refused=await get({ui:{arcWeaponId:"w"}});
  assert.equal(refused.actor.uuid,car.uuid);
  assert.deepEqual(refused.firingArc,{weaponId:"w",concealed:true,ready:false,text:"Only this vehicle's owner and the GM can see its exact weapons.",overlay:null});
  assert.equal(bar(refused).tray.fire.weapons.length,0);
});

test("hidden movers block fire without exposing names, count, references, queues or inventory",async()=>{
  const {get,car,target,state,actor,place}=setup();
  target.document.hidden=true;
  car.system.speed=0;
  state.pending=[{label:"private damage"}];
  state.reconcile=[{text:"private injury"}];
  const other=place(actor("classified"),100);
  other.isVisible=false;
  const input=await get();
  assert.equal(input.obligations.hiddenBlocking,true);
  assert.equal(input.obligations.movers.length,0);
  assert.equal(input.participants.length,1);
  assert.equal(input.targetSnapshot,null);
  assert.equal(bar(input).showHiddenNotice,true);
  assert.equal(bar(input).tray.fire.movementComplete,false);
  assert.doesNotMatch(JSON.stringify(input),/classified|Actor\.b|Token\.tb|Private b|private damage|private injury/);
  target.actor.system.speed=other.actor.system.speed=0;
  assert.equal(bar(await get()).tray.fire.movementComplete,true);
});

test("visible opponents expose token labels only and cannot become acting records",async()=>{
  const {get,enemy,target,canvas}=setup();
  enemy.system.notes="top secret";
  enemy.items.contents.push({name:"secret weapon"});
  target.document.displayName=0;
  const input=await get();
  assert.equal(input.targetSnapshot.name,"Vehicle");
  assert.doesNotMatch(JSON.stringify(input),/Private b|Counter tb|secret/);
  canvas.tokens.controlled=[target];
  assert.equal((await get()).actor,null);
  target.document.isSecret=true;
  assert.equal((await get()).targetSnapshot,null);
});

test("pins, ownership, deleted documents and wrong scenes fail closed",async()=>{
  const {get,source,target,scene,car,canvas,gm}=setup();
  assert.equal((await get({ui:{actingTokenUuid:"stale"}})).actor,null);
  scene.tokens.set(target.document.id,{...target.document});
  assert.equal((await get()).targetSnapshot,null);
  car.testUserPermission=()=>false;
  assert.equal((await get()).actor,null);
  car.testUserPermission=()=>true;
  source.isPreview=true;
  assert.equal((await get()).actingToken,null);
  canvas.scene={id:"other"};
  gm.viewedScene="other";
  const input=await get();
  assert.equal(input.gmViewingOtherScene,true);
  assert.equal(input.actor,null);
});

test("no canvas preserves GM world launcher and actor-only speed selection, never a fabricated token",async()=>{
  const {deps,state,car,driver,enemy}=setup(true);
  enemy.system.destroyed=true;
  const get=createTacticalBarInput({...deps,getCanvas:()=>null});
  const active=await get({ui:{actingActorUuid:car.uuid}});
  assert.equal(active.actor.uuid,car.uuid);
  assert.equal(active.actingToken,null);
  assert.equal(active.targetSnapshot,null);
  assert.match(active.jumpInfo.disabledReason,/Token missing/);
  state.active=false;
  driver.system.onFoot=true;
  const launch=bar(await get()).launcher;
  assert.equal(launch.isWorldVehiclesOnly,true);
  assert.equal(launch.candidateCount,1);
  deps.game.user={id:"p",isGM:false};
  assert.equal(bar(await get()).hidden,true);
});

test("GM diagnostics use proposed participants and refresh reservations, repair, unsupported records and active conflicts",async()=>{
  const {get,state,driver,enemy}=setup(true);
  state.active=false;
  enemy.system.crew=[{actorId:driver.id,role:"driver"}];
  const input=await get();
  assert.equal(input.diagnostic.doubleOccupancy.length,1);
  assert.equal(input.repairPreview.remedies.length,1);
  assert.equal(bar(input).launcher.canStart,false);
  state.active=true;
  assert.equal(bar(await get()).tray.gmQueue.hasActiveLegacyConflicts,true);
  state.active=false;
  driver.system.seatedVehicle=enemy.uuid;
  assert.equal(bar(await get()).launcher.canStart,true);
  driver.system.rules={schemaVersion:7};
  assert.equal(bar(await get()).launcher.canStart,false);
});

test("recovery is available without an acting counter, recomputed, and GM details stay private",async()=>{
  const {deps,state,canvas}=setup(true);
  canvas.tokens.controlled=[];
  state.phase=5;
  let result={status:"fireStarted",ledger:{step:"fire",vehicles:["ledger-private"]}};
  const get=createTacticalBarInput({...deps,phaseDebrisStatus:()=>result});
  const first=await get();
  assert.equal(bar(first).mode,"gm-recovery");
  assert.deepEqual(first.phaseDebrisAffectedRecords,["ledger-private"]);
  deps.game.user=deps.game.users.get("p");
  assert.doesNotMatch(JSON.stringify(await get()),/ledger-private/);
  deps.game.user=deps.game.users.activeGM;
  result={status:"damaged"};
  assert.equal(bar(await get()).tray.gmQueue.unreadableDetails,true);
  result={status:"fresh"};
  assert.equal(bar(await get()).tray.gmQueue.showDiscardAndRerun,false);
});

test("remote endpoint, operator, shared identity and sender ownership are read again",async()=>{
  const {deps,car,enemy,driver}=setup();
  enemy.testUserPermission=()=>true;
  enemy.system.crew=car.system.crew;
  car.system.crew=[];
  car.system.guidance={senderId:enemy.id,operatorId:driver.id};
  driver.system.seatedVehicle=enemy.uuid;
  let connected=true;
  const get=createTacticalBarInput({...deps,guidanceOperator:()=>connected?driver:null});
  const input=await get();
  assert.equal(input.jumpInfo,null);
  assert.equal(bar(input).operator.sharedFiringActionKey,driver.uuid);
  assert.equal(bar(input).operator.authorized,true);
  connected=false;
  assert.equal(bar(await get()).operator.authorized,false);
  connected=true;
  enemy.testUserPermission=()=>false;
  assert.equal(bar(await get()).operator.authorized,false);
});

test("boundary choices are bound to geometry and live defender authority",async()=>{
  const {deps,source,target,user}=setup();
  const live={encounterId:"e",phase:"e:1:1",contact:"Actor.a|Actor.b",tokenAUuid:source.document.uuid,
    tokenBUuid:target.document.uuid,geometryRevision:"r1",geometry:{border:true,rammer:"B"}};
  live.pendingDecision={...live,defenderId:user.id,selectedType:"t-bone"};
  const get=createTacticalBarInput({...deps,boundaryCollisionPreview:()=>live});
  const c=bar(await get()).tray.collision;
  assert.equal(c.serializedPayload.type,"t-bone");
  assert.equal(c.serializedPayload.sideA,"auto");
  live.geometryRevision="r2";
  assert.equal(bar(await get()).tray.collision.serializedPayload.type,"auto");
  // Counters have geometry only while they touch.
  const touching=live.geometry;live.geometry=null;
  assert.equal((await get()).collision.touching,false);
  live.geometry={type:"head-on",faceA:"front",faceB:"rear"};
  assert.deepEqual((await get()).collision.derived,live.geometry);
  live.geometry=touching;
  live.geometryRevision="r1";
  source.document.testUserPermission=()=>false;
  assert.equal((await get()).collision.boundaryDecision,null);
});

test("the GM sees a contact's outcome for the choices made so far, and nobody else does",async()=>{
  const {deps,source,target,car,enemy}=setup(true),asked=[];
  const live={tokenAUuid:source.document.uuid,tokenBUuid:target.document.uuid,contact:"Actor.a|Actor.b",geometryRevision:"r1",
    geometry:{type:"t-bone",faceA:"front",faceB:"left"}};
  const get=createTacticalBarInput({...deps,boundaryCollisionPreview:()=>live,
    collisionPreview:(actor,choice)=>{asked.push([actor.uuid,choice]);return {ready:true,text:"Both roll 2d6.",overlay:{sceneId:"s"}};}});
  const ui={overrideLedger:new OverrideLedger(),rammerConfirmed:true,rammerContact:"another contact"};
  const c=bar({...await get({ui}),overrideLedger:ui.overrideLedger}).tray.collision;
  assert.equal(c.planText,"Both roll 2d6.");assert.deepEqual(c.overlay,{sceneId:"s"});assert.equal(c.showGmResolve,true);
  assert.deepEqual(asked.pop(),["Actor.a",{tokenUuid:source.document.uuid,targetUuid:target.document.uuid,type:"auto",sideA:"auto",sideB:"auto",
    opposite:"auto",rammerConfirmed:false}],"a rammer confirmed for another contact does not count");
  ui.rammerContact=rammerContact(c);
  ui.overrideLedger.open({scope:{command:"collision",tokenUuid:source.document.uuid,targetUuid:target.document.uuid}});
  ui.overrideLedger.setOverride("type","sideswipe");ui.overrideLedger.setOverride("direction","opposite");
  await get({ui});
  const [,choice]=asked.pop();
  assert.deepEqual([choice.type,choice.opposite,choice.rammerConfirmed],["sideswipe",true,true]);
  // A bare truck cab is met from behind on its back; a long vehicle's sides are in halves.
  car.system.design={body:"cabOverEngine",bed:""};enemy.system.design={body:"bus30"};
  const [,own,opposing]=bar(await get({ui})).tray.collision.overrideFields.map(field=>field.options.map(option=>option.value));
  assert.ok(own.includes("cabBack")&&!own.includes("rear"));assert.ok(opposing.includes("leftBack"));
  // A preview that fails leaves the rest of the bar drawn.
  const broken=createTacticalBarInput({...deps,boundaryCollisionPreview:()=>live,collisionPreview:()=>{throw new Error("The counter is gone.");}});
  assert.match(bar(await broken()).tray.collision.planText,/could not be previewed: The counter is gone\./);
  asked.length=0;
  // The defender classifies a border contact first, and counters apart have no outcome.
  live.geometry={border:true,rammer:"B"};
  assert.equal((await get({ui})).collision.plan,undefined);
  live.geometry=null;
  assert.equal((await get({ui})).collision.plan,undefined);
  const player=setup();
  live.geometry={type:"t-bone",faceA:"front",faceB:"left"};
  const theirs=await createTacticalBarInput({...player.deps,boundaryCollisionPreview:()=>live,collisionPreview:()=>asked.push("player")})();
  assert.equal(theirs.collision.plan,undefined);
  assert.equal(asked.length,0);
});

test("pushing past top speed follows the world's allowed sources",async()=>{
  const {deps}=setup();
  const read=allowed=>createTacticalBarInput({...deps,worldPublications:()=>new Set(allowed)})();
  assert.equal(bar(await read([])).tray.speed.canPushPlant,false);
  assert.equal(bar(await read(["compendium-2e-1990"])).tray.speed.canPushPlant,true);
});

test("phase-scoped push, forced crash and confirmed driver choice",async()=>{
  const {get,state,source,target,car,canvas,scene}=setup();
  const key="Actor.a|Actor.b",shape={pose:{x:0,y:0,rotation:0},length:1,width:.5};
  state.collisionContacts=[{key,actors:["Actor.a","Actor.b"],tokens:[source.document.uuid,target.document.uuid],
    turn:1,phase:1,status:"applied",impact:{type:"rear-end",shapes:[shape,shape],sideA:"rear",sideB:"front",
      mover:"B",finish:true,push:true,over:null}}];
  const input=await get();
  assert.equal(bar(input).mode,"pending-push");
  assert.equal(input.pendingPush.pivotSaved,false);
  const ui={savedPivot:{contact:key,phase:"e:1:1",pivot:input.pendingPush.selectedPivot}};
  assert.equal((await get({ui})).pendingPush.pivotSaved,true);
  const document={...source.document,id:"other",uuid:"Scene.s.Token.other"};
  const other={...source,document};
  scene.tokens.set(document.id,document);
  canvas.tokens.placeables.push(other);
  canvas.tokens.controlled=[other];
  const unrelated=await get();
  assert.equal(unrelated.actingToken.uuid,document.uuid);
  assert.equal(unrelated.pendingPush,null);
  assert.notEqual(bar(unrelated).mode,"pending-push");
  canvas.tokens.controlled=[source];
  assert.equal((await get()).pendingPush.contact,key);
  car.system.turnState.crash={kind:"spin"};
  assert.equal(bar(await get()).mode,"forced-state");
  state.phase++;
  assert.equal((await get()).pendingPush,null);
});

test("mounted refusals, on-foot transfer, return and effective movement",async()=>{
  const {deps,driver,car,place,canvas}=setup();
  const get=createTacticalBarInput({...deps,footSpeed:()=>5,footAllowance:()=>.25});
  driver.system.boarding={encounter:"e"};
  assert.match((await get()).jumpInfo.disabledReason,/Finish/);
  driver.system.boarding=null;
  driver.system.onFoot=true;
  const foot=place(driver,800);
  assert.equal((await get()).jumpInfo,null);
  canvas.tokens.controlled=[foot];
  const input=await get({ui:{returnVehicleUuid:car.uuid}});
  assert.equal(input.actor.footAllowance,.25);
  assert.equal(input.returnVehicle.uuid,car.uuid);
  assert.equal(bar(input).mode,"on-foot");
});

test("launcher warns about interrupted construction and includes only viewed counter candidates",async()=>{
  const {get,state,car,actor}=setup(true);
  state.active=false;
  actor("world-only");
  car.system.initialized=true;
  car.system.originalConstruction={chassis:"invalid"};
  const input=await get();
  assert.equal(input.candidates.length,2);
  assert.equal(input.launcher.recordMismatches.length,1);
  assert.equal(bar(input).launcher.canStart,false);
});

test("mount geometry uses persisted counter positions and goes stale with the map target",async()=>{
  const {get,car,target}=setup();
  car.items.contents.push({id:"laser",name:"Laser",type:"weapon",system:{kind:"laser",mount:"front",durability:{value:3}}});
  const first=await get();
  assert.equal(first.weapons[0].inArc,true);
  assert.equal(first.weapons[0].range,2.5);
  assert.equal(first.targetSnapshot.range,2.5);
  target.document.y=800;
  assert.equal((await get()).weapons[0].inArc,false);
  target.isVisible=false;
  assert.match((await get()).weapons[0].disabledReason,/visible scene target/);
});

test("explicit jump squares reject bad geometry and occupied visible squares",async()=>{
  const {get,target}=setup();
  const ui={pointPicker:{mode:"jump",side:"left",x:2.875,y:5.375}};
  assert.equal((await get({ui})).jumpInfo.landingSquare,"2.875, 5.375");
  target.document.x=275;
  target.document.y=500;
  assert.match((await get({ui})).jumpInfo.disabledReason,/occupied/);
  ui.pointPicker.x=3;
  assert.match((await get({ui})).jumpInfo.disabledReason,/quarter-inch/);
});

test("an explicit station that loses ownership never redirects a jump or attack to another occupant",async()=>{
  const {get,car,driver,actor,enemy}=setup();
  const other=actor("other","driver");
  car.system.crew.push({role:"gunner",actorId:other.id});
  const ui={actingCrewId:driver.id};
  assert.equal((await get({ui})).jumpInfo.personUuid,driver.uuid);
  driver.testUserPermission=()=>false;
  car.system.speed=enemy.system.speed=0;
  const stale=await get({ui});
  assert.equal(stale.actingCrewId,null);
  assert.equal(stale.crewSelectionStale,true);
  assert.equal(stale.jumpInfo,null);
  assert.equal(bar(stale).tray.fire.available,false);
  assert.equal(bar(stale).row2.crewTabs.tabs[0].id,other.id);
  // The bar passes its own remembered choice along. It must explain itself, show nobody as chosen and offer the rest.
  const shown=bar({...stale,actingCrewId:driver.id});
  assert.match(shown.row2.crewTabs.notice,/no longer available\. Choose who acts/);
  assert.equal(shown.row2.crewTabs.selectedId,"");
  assert.deepEqual(shown.row2.crewTabs.tabs.map(tab=>[tab.id,tab.selected,tab.tabIndex]),[[other.id,false,0]]);
  for(const verb of shown.row2.verbs.filter(row=>["move","fire"].includes(row.id)))assert.equal(verb.disabledReason,"Choose who acts first.");
  assert.equal(shown.tray.move.canCommit,false);
  ui.actingCrewId=other.id;
  const chosen=await get({ui});
  assert.equal(chosen.jumpInfo.personUuid,other.uuid);
  assert.equal(bar({...chosen,actingCrewId:other.id}).row2.crewTabs.notice,"");
  // Every assigned driver has onFoot:true until they first leave a vehicle: that alone is not on foot.
  other.system.onFoot=true;
  assert.equal((await get({ui})).actingCrewId,other.id);
  other.system.pedestrian={...other.system.pedestrian,encounter:"e"};
  const empty=await get({ui});
  assert.equal(empty.actingCrewId,null);
  // Nobody is left to pick, so the bar says that instead of asking for a choice.
  assert.match(bar({...empty,actingCrewId:other.id}).row2.crewTabs.notice,/no other crew member of yours is aboard/);
});

test("actor-only pin survives no canvas, missing counter and wrong scene but cannot substitute for hidden or stale tokens",async()=>{
  const {get,canvas,car,source,scene}=setup();
  const ui={actingActorUuid:car.uuid};
  canvas.ready=false;
  assert.equal((await get({ui})).actor.uuid,car.uuid);
  canvas.ready=true;
  source.document.hidden=true;
  assert.equal((await get({ui})).actor,null);
  scene.tokens.delete(source.document.id);
  assert.equal((await get({ui})).actor.uuid,car.uuid);
  canvas.scene={id:"other"};
  const other=await get({ui});
  assert.equal(other.actor.uuid,car.uuid);
  assert.equal(other.actingToken,null);
  assert.equal(other.targetSnapshot,null);
  ui.actingTokenUuid=source.document.uuid;
  assert.equal((await get({ui})).actor,null);
});

test("an actor pin cannot choose between visible and hidden linked counters",async()=>{
  const {get,scene,source,car}=setup();
  const duplicate={...source.document,id:"duplicate",uuid:"Scene.s.Token.duplicate",hidden:true};
  scene.tokens.set(duplicate.id,duplicate);
  const ui={actingActorUuid:car.uuid};
  const ambiguous=await get({ui});
  assert.equal(ambiguous.actingToken,null);
  assert.equal(ambiguous.actor,null);
  assert.doesNotMatch(JSON.stringify(ambiguous),/duplicate/);
  ui.actingTokenUuid=source.document.uuid;
  assert.equal((await get({ui})).actingToken.uuid,source.document.uuid);
});

test("actor-only pins reject hidden, secret and ambiguous counters before and after the canvas is ready (#920)",async()=>{
  for(const ready of [false,true]) {
    for(const field of ["hidden","isSecret"]) {
      const {get,canvas,car,source}=setup();
      canvas.ready=ready;
      source.document[field]=true;
      const input=await get({ui:{actingActorUuid:car.uuid}});
      assert.equal(input.actor,null,`${field}, ready=${ready}`);
      assert.equal(input.actingToken,null);
    }
    for(const isGM of [false,true]) {
      const {get,canvas,car,source,scene}=setup(isGM);
      canvas.ready=ready;
      const duplicate={...source.document,id:"duplicate",uuid:"Scene.s.Token.duplicate"};
      scene.tokens.set(duplicate.id,duplicate);
      assert.equal((await get({ui:{actingActorUuid:car.uuid}})).actor,null,`ambiguous, GM=${isGM}, ready=${ready}`);
    }
    // The GM may use a hidden counter; a single visible counter stays usable.
    const gm=setup(true);
    gm.canvas.ready=ready;
    gm.source.document.hidden=true;
    assert.equal((await gm.get({ui:{actingActorUuid:gm.car.uuid}})).actor.uuid,gm.car.uuid);
    const visible=setup();
    visible.canvas.ready=ready;
    const input=await visible.get({ui:{actingActorUuid:visible.car.uuid}});
    assert.equal(input.actor.uuid,visible.car.uuid);
    assert.equal(input.actingToken?.uuid??null,ready?visible.source.document.uuid:null);
  }
});

test("actor-only pins check the bound scene while the canvas is missing or shows another scene (#920)",async()=>{
  for(const view of [null,{ready:false,scene:null},{ready:true,scene:{id:"other",tokens:new Map()},tokens:{placeables:[],controlled:[]}}]) {
    const {deps,car,source,scene}=setup();
    deps.game.scenes=new Map([[scene.id,scene]]);
    const get=createTacticalBarInput({...deps,getCanvas:()=>view});
    const ui={actingActorUuid:car.uuid};
    const single=await get({ui});
    assert.equal(single.actor.uuid,car.uuid);
    assert.equal(single.actingToken,null);
    source.document.hidden=true;
    assert.equal((await get({ui})).actor,null);
    source.document.hidden=false;
    const duplicate={...source.document,id:"duplicate",uuid:"Scene.s.Token.duplicate"};
    scene.tokens.set(duplicate.id,duplicate);
    assert.equal((await get({ui})).actor,null);
    // A stale explicit counter never falls back to the actor pin.
    scene.tokens.clear();
    assert.equal((await get({ui})).actor.uuid,car.uuid);
    assert.equal((await get({ui:{...ui,actingTokenUuid:source.document.uuid}})).actor,null);
  }
});

test("actor-only pins check the viewed scene when the encounter is bound to none (#950)",async()=>{
  for(const ready of [false,true]) {
    const make=()=>{const f=setup();f.state.scene="";f.canvas.ready=ready;return f;};
    for(const field of ["hidden","isSecret"]) {
      const f=make();f.source.document[field]=true;
      assert.equal((await f.get({ui:{actingActorUuid:f.car.uuid}})).actor,null,`${field}, ready=${ready}`);
    }
    const twice=make(),copy={...twice.source.document,id:"copy",uuid:"Scene.s.Token.copy"};
    twice.scene.tokens.set(copy.id,copy);
    assert.equal((await twice.get({ui:{actingActorUuid:twice.car.uuid}})).actor,null,`ambiguous, ready=${ready}`);
    const plain=make();
    assert.equal((await plain.get({ui:{actingActorUuid:plain.car.uuid}})).actor.uuid,plain.car.uuid);
  }
});

test("an ended encounter's old scene and a deleted scene do not affect actor pins (#920)",async()=>{
  for(const isGM of [false,true]) {
    const {deps,state,car,source,scene}=setup(isGM);
    const other={id:"other",tokens:new Map()};
    deps.game.scenes=new Map([[scene.id,scene]]);
    const get=createTacticalBarInput({...deps,getCanvas:()=>({ready:true,scene:other,tokens:{placeables:[],controlled:[]}})});
    const ui={actingActorUuid:car.uuid};
    source.document.hidden=true;
    state.active=false;
    // No pin is read without an encounter, whatever scene the last one used.
    const ended=await get({ui});
    assert.equal(ended.state.active,false);
    assert.equal(ended.actor,null);
    assert.equal(ended.scene.id,"other");
    state.active=true;
    deps.game.scenes=new Map();
    const input=await get({ui});
    assert.equal(input.actor.uuid,car.uuid);
    assert.equal(input.actingToken,null);
  }
});

test("missing participant resolution keeps firing closed without exposing the missing reference",async()=>{
  const {get,state,car,enemy}=setup();
  car.system.speed=enemy.system.speed=0;
  state.participants.push("Actor.missingParticipant");
  const input=await get();
  assert.equal(input.obligations.movementComplete,false);
  assert.equal(bar(input).tray.fire.movementComplete,false);
  assert.doesNotMatch(JSON.stringify(input),/missingParticipant/);
  state.participants.pop();
  assert.equal(bar(await get()).tray.fire.movementComplete,true);
});

test("private crew redaction preserves reflex priority and the saved fractional phase",async()=>{
  const {get,actor,car,enemy,driver}=setup();
  const other=actor("other","driver",false);
  enemy.system.crew=[{actorId:other.id,role:"driver"}];
  enemy.system.turnState.halfMovePhase=3;
  for(const [vehicle,person,total] of [[car,driver,6],[enemy,other,3]]){
    vehicle.system.turnState.reflexCheck={version:1,status:"rolled",encounterId:"e",driverUuid:person.uuid,total};
  }
  const input=await get();
  const rival=input.participants.find(p=>p.uuid===enemy.uuid);
  assert.equal(rival.system.turnState.halfMovePhase,3);
  assert.equal(rival.system.turnState.reflexCheck,undefined);
  assert.equal(rival.driver,undefined);
  const enabled=(ctx,id)=>ctx.tray.move.slots.find(s=>s.id===id).available;
  assert.ok(enabled(bar(input),"holdMovement"));
  car.system.turnState.reflexCheck.total=2;
  assert.equal(enabled(bar(await get()),"straight"),false);
});

test("a rear oil jet drops relative to its counter with or without a target",async()=>{
  const {get,car,enemy,user}=setup();
  car.system.speed=enemy.system.speed=0;
  car.items.contents.push({id:"oil",type:"weapon",system:{kind:"oil",mount:"rear",durability:{value:1},ammunition:{value:2,max:2}}});
  for(const targeted of [true,false]){
    if(!targeted)user.targets.clear();
    const row=bar(await get()).tray.fire.weapons[0];
    assert.ok(row.dropped);
    assert.ok(row.available,row.disabledReason);
    assert.equal(row.range,undefined);
  }
});

test("the map's handles know the other counters this viewer sees and the line to the target, and nothing hidden (#980)",async()=>{
  const {get,actor,place,target,car,driver}=setup();
  const lurker=place(actor("c","vehicle",false),700);
  lurker.document.hidden=true;
  const unseen=place(actor("e","vehicle",false),800);
  unseen.isVisible=false;
  place(driver,500);
  car.items.contents=[{id:"w",uuid:"Actor.a.Item.w",type:"weapon",name:"Gun",parent:car,system:{kind:"laser",mount:"front",location:"equipment",durability:{value:3,max:3}}}];
  const {gizmo}=await get();
  assert.deepEqual(gizmo.others,[{pose:{x:3.25,y:2.5,rotation:0},length:1,width:.5}],"seated crew, hidden and unseen counters are left out");
  assert.deepEqual([gizmo.sightline.from,gizmo.sightline.to,gizmo.sightline.inArc],[{x:3.25,y:5.5},{x:3.25,y:2.5},true]);
  target.document.y=900;
  assert.equal((await get()).gizmo.sightline.inArc,false);
  target.isVisible=false;
  const alone=(await get()).gizmo;
  assert.deepEqual(alone,{others:[],sightline:null});
});

test("the handles and the side view are given the acting counter's own place and record (#980)",async()=>{
  const {get,car,driver,place,canvas,source,scene}=setup();
  car.system.turnState={heli:{airborne:true,altitude:3}};
  const riding=await get();
  assert.equal(riding.scene.id,scene.id);
  assert.equal(riding.actingToken.uuid,source.document.uuid);
  const {pose,scale,length,width}=riding.actingToken;
  assert.deepEqual([pose.x,pose.y,pose.rotation,scale,length,width],[3.25,5.5,0,100,1,.5]);
  assert.deepEqual([riding.elevation.counter,riding.elevation.flight,riding.elevation.climbing],[source.document.uuid,{kind:"heli",feet:45},null]);
  driver.system.onFoot=true;
  driver.system.pedestrian={pace:"walk",climb:{encounter:"e",height:7.5,top:15}};
  const foot=place(driver,800);
  canvas.tokens.controlled=[foot];
  const climbing=await get();
  assert.equal(climbing.actingToken.uuid,foot.document.uuid);
  assert.deepEqual([climbing.elevation.counter,climbing.elevation.flight,climbing.elevation.climbing],[foot.document.uuid,null,{height:7.5,top:15}]);
});

test("a push shows where each choice of pivot would leave the struck vehicle (#980)",async()=>{
  const {get,state,car,enemy,source,target}=setup();
  // The enemy, heading down the map, has struck this car's front end.
  target.document.y=402;
  target.document.x=330;
  target.document.toObject=function(){return {x:this.x,y:this.y,width:.5,height:1,rotation:180};};
  const shape=(y,rotation)=>({pose:{x:3.25,y,rotation},length:1,width:.5,scale:100});
  const contact=contactKey(car.uuid,enemy.uuid);
  state.collisionContacts=[{key:contact,actors:[enemy.uuid,car.uuid],tokens:[target.document.uuid,source.document.uuid],turn:1,phase:1,status:"applied",
    impact:{type:"head-on",sideA:"front",sideB:"front",mover:"A",finish:true,push:true,over:null,shapes:[shape(4.5,180),shape(5.5,0)]}}];
  const {pushGhosts,pendingPush,gizmo,actingToken}=await get();
  assert.equal(nearestGap({...actingToken,others:gizmo.others}),0,"the rammer touches, and is one of the other counters");
  assert.ok(pendingPush.dueThisPhase);
  assert.deepEqual(pushGhosts.map(ghost=>ghost.pivot),pendingPush.choices);
  assert.equal(pushGhosts.filter(ghost=>ghost.selected).length,1);
  const [straight]=pushGhosts;
  assert.ok(straight.pose.y>5.9&&straight.pose.y<6.1,`${straight.pose.y}`);
  assert.ok(pushGhosts.slice(1).some(ghost=>ghost.pose.rotation!==0),JSON.stringify(pushGhosts));
  // A hovercraft pushes the way it is carried, not the way it faces.
  enemy.system.design.body="hoverSmall";
  enemy.system.turnState={hover:{vectorHeading:180}};
  assert.deepEqual((await get()).pushGhosts,pushGhosts);
  enemy.system.turnState={hover:{vectorHeading:150}};
  const [askew]=(await get()).pushGhosts;
  assert.ok(Math.abs(straight.pose.y-askew.pose.y-.5*(1-Math.cos(Math.PI/6)))<1e-6,`${straight.pose.y} ${askew.pose.y}`);
  target.isVisible=false;
  const unseen=await get();
  assert.equal(unseen.actor.uuid,car.uuid,"without the rammer the bar is still built");
  assert.deepEqual(unseen.pushGhosts??[],[]);
});

test("player drawer shows opponent gun readiness without crew identities or individual shots",async()=>{
  const {get,actor,enemy}=setup();
  const pilot=actor("opponentPilot","driver",false),gunner=actor("opponentGunner","driver",false);
  enemy.system.crew=[{actorId:pilot.id,role:"driver"},{actorId:gunner.id,role:"gunner"}];
  pilot.system.lastFired="e:1";
  gunner.system.lastFired="privatePreviousTurn";
  async function gunLabel() {
    const input=await get();
    const rival=input.participants.find(p=>p.uuid===enemy.uuid);
    assert.equal(rival.crewActors,undefined);
    assert.equal(rival.driver,undefined);
    assert.equal(rival.system.crew,undefined);
    assert.doesNotMatch(JSON.stringify(input),/opponentPilot|opponentGunner|privatePreviousTurn/);
    return buildParticipantDrawerContext(input).rows.find(row=>row.uuid===enemy.uuid).gunLabel;
  }
  assert.equal(await gunLabel(),"Gun ready");
  gunner.system.lastFired="e:1";
  assert.equal(await gunLabel(),"Fired");
});

test("player phase state includes only visible boolean locks and stops, then closes on reveal",async()=>{
  const {get,state,actor,place,car,enemy}=setup();
  const hidden=actor("invisible","vehicle",false);
  place(hidden,850).document.hidden=true;
  state.rules={ruleset:"deluxe-1985"};
  state.accStage={turn:"e:1",open:true,locked:{[car.uuid]:true,[enemy.uuid]:{speed:75},[hidden.uuid]:true}};
  state.phaseStops={3:[car.uuid,hidden.uuid,null],4:[hidden.uuid],5:[enemy.uuid]};
  state.priorityPause=true;
  const input=await get(),strip=bar(input).phaseStrip;
  assert.deepEqual(input.state.accStage,{turn:"e:1",open:true,locked:{[car.uuid]:true,[enemy.uuid]:true}});
  assert.deepEqual(input.state.phaseStops,{3:[car.uuid],5:[enemy.uuid]});
  assert.equal(strip.accSummary,"ACC 2/2 locked");
  assert.equal(strip.priorityPause,true);
  assert.deepEqual(strip.beats.filter(b=>b.hasStop).map(b=>b.beat),[3,5]);
  assert.doesNotMatch(JSON.stringify(input),/invisible|"speed":75/);
  state.accStage={turn:"e:1",open:false,revealedTurn:"e:1",locked:{}};
  const revealed=bar(await get());
  assert.equal(revealed.phaseStrip.accBeatOpen,false);
  assert.equal(revealed.tray.speed.canLockSpeed,false);
});

test("visible opponent pedestrian carries a full schedule without private movement data",async()=>{
  const {deps,state,actor,place}=setup();
  const walker=actor("walker","driver",false);
  walker.system.onFoot=true;
  walker.system.pedestrian={pace:"crawl",prone:true};
  place(walker,800);
  state.rules={ruleset:"deluxe-1985"};
  const calls=[];
  const get=createTacticalBarInput({...deps,footSpeed:()=>5,runningLimit:()=>12.5,
    footAllowance:(_,s)=>{calls.push(s.phase);return [4,7].includes(s.phase)?.25:0;}});
  const input=await get(),row=input.participants.find(p=>p.uuid===walker.uuid);
  assert.deepEqual(calls,[1,2,3,4,5,6,7,8,9,10]);
  assert.deepEqual(row.footSchedule,[0,0,0,.25,0,0,.25,0,0,0]);
  assert.equal(row.system.health,undefined);
  assert.equal(row.system.pedestrian.pace,undefined);
  const beats=bar(input).phaseStrip.beats;
  assert.deepEqual(beats.filter(b=>!b.isAcc&&b.pips.some(p=>p.uuid===walker.uuid)).map(b=>b.beat),[4,7]);
});
