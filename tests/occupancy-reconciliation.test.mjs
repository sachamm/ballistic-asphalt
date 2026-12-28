// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  analyzeParticipantConflicts,
  applyRepairRoster,
  buildActiveReconciliationPreview,
  buildRepairRosterPreview,
  reservationNoteText
} from "../module/services/occupancy-reconciliation.mjs";
import {
  diagnoseEncounterConflicts,
  encounter,
  execute,
  phaseKey,
  reconcileOccupancyConflict,
  registerGameplay,
  repairEncounterRoster,
  startEncounterAdmission
} from "../module/services/gameplay.mjs";
import {
  resetGameplay,
  driver,
  vehicle,
  token,
  command,
  phases,
  scene,
  saved,
  gm,
  owner,
  observer,
  Document,
  Collection
} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);

test("proposed-participant occupancy treats multi-car crew reservations as legal with exact non-blocking notes",()=>{
  const p=driver("Alex"),q=driver("Jordan");
  const carA=vehicle("Car A",p),carB=vehicle("Car B",q);
  carB.system.crew.push({actorId:p.id,role:"gunner"});
  p.system.onFoot=false;p.system.seatedVehicle=carA.uuid;
  q.system.onFoot=false;q.system.seatedVehicle=carB.uuid;
  game.actors.push(p,q,carA,carB);

  const diag=analyzeParticipantConflicts({participants:[carA,carB]});
  assert.equal(diag.ok,true);
  assert.deepEqual(diag.conflicts,[]);
  assert.deepEqual(diag.reservationNotes,[reservationNoteText("Alex","Car B")]);
  assert.equal(diag.reservationNotes[0],"Alex also has a reserved place in Car B");
});

test("on-foot pedestrian on scene reserved in two cars is evaluated against proposed participants and is not a conflict",async()=>{
  const p=driver("Walker"),carA=vehicle("Car A",p),carB=vehicle("Car B",p);
  p.system.onFoot=true;p.system.seatedVehicle="";
  game.actors.push(p,carA,carB);
  token(p,200,200,0);token(carA,400,400,0);token(carB,600,400,0);
  canvas.scene=scene;

  const admission=startEncounterAdmission();
  assert.equal(admission.ok,true,"on-foot proposed participant does not physically occupy either vehicle");
  assert.deepEqual(admission.conflicts,[]);
  assert.deepEqual(admission.reservationNotes,[
    "Walker also has a reserved place in Car A",
    "Walker also has a reserved place in Car B"
  ]);

  const started=await command("start");
  assert.match(started,/Walker also has a reserved place in Car A; Walker also has a reserved place in Car B/);
});

test("inactive double-occupancy blocks default admission, proposes choose-starting-vehicle Repair Roster, and preserves unrelated reservations",async()=>{
  const p=driver("Alex"),carA=vehicle("Car A",p),carB=vehicle("Car B",p),carC=vehicle("Car C",p);
  // Car C is NOT on the scene (unrelated reservation must remain intact).
  game.actors.push(p,carA,carB,carC);
  token(carA,400,400,0);token(carB,600,400,0);
  canvas.scene=scene;

  const admission=startEncounterAdmission();
  assert.equal(admission.ok,false);
  assert.equal(admission.doubleOccupancy.length,1);
  assert.deepEqual(admission.doubleOccupancy[0].vehicleUuids,[carA.uuid,carB.uuid]);

  // Default admission refuses before starting without needing any opt-in flag.
  await assert.rejects(command("start"),/physical occupant of Car A and Car B/);
  await assert.rejects(command("start",null,{enforceOccupancy:false}),/physical occupant of Car A and Car B/);
  assert.equal(saved.active,false);

  // Repair Roster preview proposes choosing starting vehicle while preserving other reservations.
  const preview=buildRepairRosterPreview({participants:[carA,carB],choices:{[p.uuid]:carB.uuid}});
  assert.equal(preview.remedies.length,1);
  assert.equal(preview.remedies[0].remedy,"choose starting vehicle");
  assert.deepEqual(preview.remedies[0].patch.update,{"system.onFoot":false,"system.seatedVehicle":carB.uuid});
  assert.equal(preview.remedies[0].preservedReservations[0].note,"Alex also has a reserved place in Car A");

  // Non-GM refused.
  await assert.rejects(repairEncounterRoster({confirm:true,expectedRevision:preview.revision,choices:{[p.uuid]:carB.uuid}},owner),/Only the GM/);

  // Changing choices or missing/stale revision rejects with zero mutations.
  const stalePreview=await repairEncounterRoster({confirm:false,choices:{[p.uuid]:carA.uuid}},gm);
  await assert.rejects(repairEncounterRoster({confirm:true,choices:{[p.uuid]:carB.uuid}},gm),/previewed Repair Roster revision/);
  await assert.rejects(repairEncounterRoster({confirm:true,expectedRevision:stalePreview.preview.revision,choices:{[p.uuid]:carB.uuid}},gm),/changed since the Repair Roster preview/);
  assert.equal(p.system.seatedVehicle,undefined,"rejected confirmation leaves actor untouched");

  // Confirmed GM repair with matching preview revision writes onFoot:false & seatedVehicle:carB.uuid, leaves all reservations intact.
  const currentPreview=await repairEncounterRoster({confirm:false,choices:{[p.uuid]:carB.uuid}},gm);
  const repaired=await repairEncounterRoster({confirm:true,expectedRevision:currentPreview.preview.revision,choices:{[p.uuid]:carB.uuid}},gm);
  assert.equal(repaired.applied,true);
  assert.equal(repaired.after.ok,true);
  assert.equal(p.system.onFoot,false);
  assert.equal(p.system.seatedVehicle,carB.uuid);
  assert.equal(carA.system.crew.some(m=>m.actorId===p.id),true,"Car A reservation preserved");
  assert.equal(carC.system.crew.some(m=>m.actorId===p.id),true,"Unrelated Car C reservation preserved");
  assert.deepEqual(repaired.after.reservationNotes,["Alex also has a reserved place in Car A"]);

  // Encounter now starts cleanly with non-blocking reservation note!
  const started=await command("start");
  assert.match(started,/Alex also has a reserved place in Car A/);
});

test("start -> exit A -> board B succeeds and A-B collision resolves occupant effects only in the occupied vehicle",async()=>{
  const p=driver("Alex"),q=driver("Other");
  const carA=vehicle("Car A",p),carB=vehicle("Car B",q);
  carB.system.crew.push({actorId:p.id,role:"gunner"});
  p.system.onFoot=false;p.system.seatedVehicle=carA.uuid;
  q.system.onFoot=false;q.system.seatedVehicle=carB.uuid;
  carA.system.doors={left:true,right:true};
  carB.system.doors={left:true,right:true};
  game.actors.push(p,q,carA,carB);
  const tokA=token(carA,400,450,0);
  const tokB=token(carB,400,380,90);
  canvas.scene=scene;

  // Enable optional ram concussion so occupant effects are deterministically observable per vehicle.
  const baseGet=game.settings.get;
  game.settings.get=(scope,key)=>key==="ramConcussion"?true:baseGet(scope,key);

  const startReport=await command("start");
  assert.match(startReport,/Alex also has a reserved place in Car B/);

  // Collision at 60 mph (30 mph speed change -> ram concussion check) while Alex is seated in Car A
  // and Other is seated in Car B: Alex is checked ONLY inside Car A, NOT inside Car B.
  carA.system.speed=60;carB.system.speed=20;carA.system.handling=6;carB.system.handling=6;
  const col1=await command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(col1,/^t-bone:/);
  assert.equal((col1.match(/Alex/g)??[]).length,1,"Alex's collision concussion check runs exactly once (only in occupied Car A)");
  assert.match(col1,/Concussion: Alex [^.]+\. Concussion: Other /,"Alex is rolled in Car A's concussion block and Other in Car B's");

  // Separate, clear any stun from col1, end phase so contact clears, stop both cars, and move Alex from Car A -> on foot -> Car B.
  p.system.personalEffects={};q.system.personalEffects={};
  carA.system.speed=0;carB.system.speed=0;
  tokB.x=300;tokB.y=450;tokB.rotation=0;
  await command("next"); // clears contact
  // Position Car B right beside the left landing square (375, 450) so Alex can exit A and board B.
  tokB.x=325;tokB.y=450;tokB.rotation=0;
  await command("disembark",p,{targetUuid:tokA.uuid,side:"left"});
  await phases(5);
  assert.equal(p.system.onFoot,true,"Alex exited Car A");
  assert.equal(p.system.seatedVehicle,"");

  // Board Car B (using Alex's legal multi-car crew reservation in Car B!).
  await command("board",p,{targetUuid:tokB.uuid,side:"right",harness:false});
  await phases(5);
  assert.equal(p.system.onFoot,false,"Alex boarded Car B");
  assert.equal(p.system.seatedVehicle,carB.uuid);

  // Move counters back into contact and collide again: Alex is now physically in Car B only (Car A has 0 occupants).
  tokB.x=400;tokB.y=380;tokB.rotation=90;
  carA.system.speed=60;carB.system.speed=20;
  const col2=await command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(col2,/^t-bone:/);
  assert.equal((col2.match(/Concussion:/g)??[]).length,1,"only occupied Car B rolls concussion (vacant Car A rolls none)");
  assert.equal((col2.match(/Alex/g)??[]).length,1,"Alex's collision concussion check runs exactly once (only in newly occupied Car B)");
  assert.match(col2,/Concussion: Other [^;]+; Alex /,"both Other and Alex are rolled together in Car B's concussion block");
});

test("shared equipment record across two vehicles is refused by admission and collision guard",async()=>{
  const p=driver("A"),q=driver("B"),carA=vehicle("Car A",p),carB=vehicle("Car B",q);
  p.system.onFoot=false;p.system.seatedVehicle=carA.uuid;
  q.system.onFoot=false;q.system.seatedVehicle=carB.uuid;
  const shared=new Document("component","Shared gadget",{kind:"cargo",location:"cargo",weight:10,cost:10,spaces:0,durability:{value:1,max:1}});
  carA.items.push(shared);carB.items.push(shared);
  game.actors.push(p,q,carA,carB);
  token(carA,400,450,0);token(carB,400,380,90);
  canvas.scene=scene;

  const admission=startEncounterAdmission();
  assert.equal(admission.ok,false);
  assert.equal(admission.sharedEquipment.length,1);
  await assert.rejects(command("start"),/share equipment record Shared gadget/);

  // Seeded active encounter collision guard also rejects shared equipment records.
  const [tokA,tokB]=scene.tokens;
  Object.assign(saved,{active:true,id:"shared-eq-enc",scene:scene.id,turn:1,phase:1,participants:[carA.uuid,carB.uuid],pending:[]});
  await assert.rejects(command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"}),/share crew or equipment/);
});

test("active legacy double-occupancy reconciliation preserves ordinary seat locks and unblocks new-contact collision",async()=>{
  const p=driver("Legacy Driver"),carA=vehicle("Car A",p),carB=vehicle("Car B",p);
  game.actors.push(p,carA,carB);
  const tokA=token(carA,400,450,0),tokB=token(carB,400,380,90);
  canvas.scene=scene;

  // Seed a legacy active encounter directly (as saved prior to Slice 1 admission checks).
  Object.assign(saved,{active:true,id:"legacy-enc",scene:scene.id,turn:1,phase:1,participants:[carA.uuid,carB.uuid],pending:[]});
  carA.system.speed=40;carB.system.speed=20;

  // Ordinary seat lock stays strictly enforced during active encounters.
  await assert.rejects(command("crew",carA,{person:p.id,role:"driver"}),/between encounters/);
  await assert.rejects(command("removeCrew",carB,{person:p.id}),/between encounters/);

  // Collision is blocked while legacy double-occupancy exists.
  await assert.rejects(command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"}),/share crew or equipment/);

  // Non-GM cannot reconcile.
  await assert.rejects(reconcileOccupancyConflict({confirm:false},owner),/Only the GM/);

  // GM previews reconciliation without mutating anything.
  const previewResult=await reconcileOccupancyConflict({confirm:false,choices:{[p.uuid]:carA.uuid}},gm);
  assert.equal(previewResult.confirmed,false);
  assert.equal(previewResult.applied,false);
  assert.equal(previewResult.preview.preservesSeatLocks,true);
  assert.equal(previewResult.preview.plans[0].retainedAssignment.vehicleUuid,carA.uuid);
  assert.equal(p.system.seatedVehicle,undefined,"preview does not mutate actor");

  // Stale revision OR changed remediation options under the old revision are rejected with zero mutation.
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:"or1:0000000000000000",choices:{[p.uuid]:carA.uuid}},gm),
    /changed since the reconciliation preview/
  );
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:previewResult.preview.revision,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm),
    /changed since the reconciliation preview/
  );
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:previewResult.preview.revision,choices:{[p.uuid]:carB.uuid}},gm),
    /changed since the reconciliation preview/
  );
  assert.equal(p.system.seatedVehicle,undefined,"rejected plan-drift confirmation leaves actor untouched");
  assert.equal(carB.system.crew.some(m=>m.actorId===p.id),true,"rejected plan-drift confirmation preserves crew reservation");

  // Confirmed reconciliation under serialGM writes physical assignment, preserves reservation, and reads back clean graph.
  const applied=await reconcileOccupancyConflict({
    confirm:true,
    expectedRevision:previewResult.preview.revision,
    choices:{[p.uuid]:carA.uuid}
  },gm);
  assert.equal(applied.confirmed,true);
  assert.equal(applied.applied,true);
  assert.deepEqual(applied.remainingConflicts,[]);
  assert.deepEqual(applied.reservationNotes,["Legacy Driver also has a reserved place in Car B"]);
  assert.equal(p.system.onFoot,false);
  assert.equal(p.system.seatedVehicle,carA.uuid);
  assert.equal(diagnoseEncounterConflicts().ok,true);

  // Ordinary seat lock is STILL enforced after reconciliation.
  await assert.rejects(command("removeCrew",carB,{person:p.id}),/between encounters/);

  // New-contact collision now resolves cleanly!
  const report=await command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"});
  assert.match(report,/^t-bone:/);
});

test("active reconciliation verifies reservation and shared-equipment removals on read-back and throws on cancelled writes",async()=>{
  // 1. Cancelled crew reservation removal update must throw, keep driver unmutated, and allow clean retry.
  const p=driver("Legacy Driver"),carA=vehicle("Car A",p),carB=vehicle("Car B",p);
  await carB.createEmbeddedDocuments("Item",[{name:"Turret",type:"component",system:{kind:"turret",location:"equipment",gunnerId:"",durability:{value:4,max:4}}}]);
  game.actors.push(p,carA,carB);
  token(carA,400,450,0);token(carB,400,380,90);
  canvas.scene=scene;
  Object.assign(saved,{active:true,id:"legacy-cancel-crew",scene:scene.id,turn:1,phase:1,participants:[carA.uuid,carB.uuid],pending:[]});
  const crewPreview=await reconcileOccupancyConflict({confirm:false,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm);

  // Dependency drift (assigning driver as turret gunner between preview and confirm) invalidates revision before writes.
  carB.items[0].system.gunnerId=p.id;
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:crewPreview.preview.revision,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm),
    /changed since the reconciliation preview/
  );
  assert.equal(p.system.seatedVehicle,undefined,"dependency drift leaves driver unmutated");

  // Refresh preview after turret gunner change, then simulate cancelled crew-removal update on Car B.
  const freshPreview=await reconcileOccupancyConflict({confirm:false,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm);
  const origUpdate=carB.update.bind(carB);
  carB.update=async()=>undefined;
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:freshPreview.preview.revision,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm),
    /Reservation removal for Legacy Driver on Car B could not be confirmed saved/
  );
  assert.equal(p.system.seatedVehicle,undefined,"driver remains unmutated so failed removal can be cleanly retried");

  // Restore Car B update and verify retry succeeds cleanly.
  carB.update=origUpdate;
  // Cancelled driver update must roll back Car B reservation removal so conflict & retry remain intact.
  const origPersonUpdate=p.update.bind(p);
  p.update=async()=>undefined;
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:freshPreview.preview.revision,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm),
    /Physical occupancy assignment for Legacy Driver could not be confirmed saved/
  );
  assert.equal(p.system.seatedVehicle,undefined,"driver remains unmutated");
  assert.equal(carB.system.crew.some(m=>m.actorId===p.id),true,"crew reservation rolled back after cancelled driver update");
  assert.equal(diagnoseEncounterConflicts().ok,false,"conflict stays visible for retry");
  p.update=origPersonUpdate;
  const retried=await reconcileOccupancyConflict({confirm:true,expectedRevision:freshPreview.preview.revision,choices:{[p.uuid]:carA.uuid},removeConflictingReservation:true},gm);
  assert.equal(retried.applied,true);
  assert.equal(p.system.seatedVehicle,carA.uuid);
  assert.equal(carB.system.crew.some(m=>m.actorId===p.id),false);

  // 2. Cancelled embedded-item deletion must throw instead of falsely reporting success.
  resetGameplay();
  const aPilot=driver("Pilot A"),bPilot=driver("Pilot B"),vA=vehicle("Veh A",aPilot),vB=vehicle("Veh B",bPilot);
  aPilot.system.onFoot=false;aPilot.system.seatedVehicle=vA.uuid;
  bPilot.system.onFoot=false;bPilot.system.seatedVehicle=vB.uuid;
  const shared=new Document("component","Shared gadget",{kind:"cargo",location:"cargo",weight:10,cost:10,spaces:0,durability:{value:1,max:1}});
  vA.items.push(shared);vB.items.push(shared);
  game.actors.push(aPilot,bPilot,vA,vB);
  token(vA,400,450,0);token(vB,400,380,90);
  canvas.scene=scene;
  Object.assign(saved,{active:true,id:"legacy-cancel-item",scene:scene.id,turn:1,phase:1,participants:[vA.uuid,vB.uuid],pending:[]});
  const itemPreview=await reconcileOccupancyConflict({confirm:false,removeSharedEquipmentFrom:{[shared.uuid]:vB.uuid}},gm);
  vB.deleteEmbeddedDocuments=async()=>[]; // simulate cancelled Foundry delete
  await assert.rejects(
    reconcileOccupancyConflict({confirm:true,expectedRevision:itemPreview.preview.revision,removeSharedEquipmentFrom:{[shared.uuid]:vB.uuid}},gm),
    /Shared equipment removal for Shared gadget on Veh B could not be confirmed saved/
  );

  // Invalid removeSharedEquipmentFrom target throws; clean applyRepairRoster returns applied:false.
  assert.throws(
    ()=>buildActiveReconciliationPreview({state:encounter(),participants:[vA,vB],removeSharedEquipmentFrom:{[shared.uuid]:"Actor.missing"}}),
    /Choose one of the conflicting vehicles to remove Shared gadget from/
  );
  const cleanPreview=buildRepairRosterPreview({participants:[carA],state:{active:false}});
  const cleanApply=applyRepairRoster({participants:[carA],state:{active:false},expectedRevision:cleanPreview.revision,user:gm});
  assert.equal((await cleanApply).applied,false);
});

test("active legacy double-occupancy reconciliation NEVER replays interrupted (applying) or applied collisions",async()=>{
  for(const status of ["applying","applied"]) {
    resetGameplay();
    const p=driver("Legacy Driver"),carA=vehicle("Car A",p),carB=vehicle("Car B",p);
    game.actors.push(p,carA,carB);
    const tokA=token(carA,400,450,0),tokB=token(carB,400,380,90);
    canvas.scene=scene;
    Object.assign(saved,{active:true,id:`legacy-${status}`,scene:scene.id,turn:1,phase:1,participants:[carA.uuid,carB.uuid],pending:[]});
    carA.system.speed=40;carB.system.speed=20;

    // Seed an existing applying (interrupted) or applied (continued) contact record.
    const key=[carA.uuid,carB.uuid].sort().join("|");
    saved.collisionContacts=[{
      key,
      actors:[carA.uuid,carB.uuid],
      tokens:[tokA.uuid,tokB.uuid],
      scene:scene.id,
      turn:1,
      phase:1,
      status
    }];
    const contactsSnapshot=JSON.stringify(saved.collisionContacts);

    const preview=buildActiveReconciliationPreview({state:encounter(),participants:[carA,carB],choices:{[p.uuid]:carA.uuid}});
    assert.equal(preview.adjudicationEffects.length,1);
    assert.equal(preview.adjudicationEffects[0].status,status);
    assert.equal(preview.adjudicationEffects[0].replayForbidden,true);

    const applied=await reconcileOccupancyConflict({
      confirm:true,
      expectedRevision:preview.revision,
      choices:{[p.uuid]:carA.uuid}
    },gm);
    assert.equal(applied.applied,true);
    assert.deepEqual(applied.remainingConflicts,[]);
    assert.equal(JSON.stringify(saved.collisionContacts),contactsSnapshot,`${status} contact is never mutated or replayed`);

    // Attempting to replay the collision is STILL refused!
    await assert.rejects(
      command("collision",carA,{tokenUuid:tokA.uuid,targetUuid:tokB.uuid,type:"auto",sideA:"auto",sideB:"auto"}),
      status==="applying"?/was interrupted and may be partly applied/:/remained in contact/
    );
  }
});

test("refreshSheets and refreshObstacleSheets emit Slice 1 hooks and skip redundant force re-renders on hook-managed apps",()=>{
  const registered=new Map(),hookEvents=[];
  game.items=new Collection();
  game.settings.register=(scope,key,options)=>{registered.set(key,options);};
  const origHooksOn=globalThis.Hooks.on;
  globalThis.Hooks={
    on:origHooksOn,
    callAll:(name,...args)=>hookEvents.push({name,args})
  };

  const p=driver("Pilot"),car=vehicle("Car",p);
  game.actors.push(p,car);
  let legacyRenders=0,managedRenders=0;
  car.apps.legacy={rendered:true,render:()=>{legacyRenders++;}};
  car.apps.workbench={rendered:true,_lifecycleHooks:{disposed:false},render:()=>{managedRenders++;}};

  registerGameplay();
  registered.get("encounter").onChange();
  assert.equal(hookEvents.some(e=>e.name==="ballisticAsphaltEncounterChanged"),true);
  assert.equal(legacyRenders,1,"legacy sheet still refreshes");
  assert.equal(managedRenders,0,"hook-managed Workbench app does not get redundant force re-render");

  hookEvents.length=0;
  registered.get("workshopPolicy").onChange();
  assert.equal(hookEvents.some(e=>e.name==="ballisticAsphaltSettingsChanged"),true);

  hookEvents.length=0;
  let driverLegacy=0,driverManaged=0;
  p.apps.legacy={rendered:true,render:()=>{driverLegacy++;}};
  p.apps.workbench={rendered:true,_lifecycleHooks:{disposed:false},render:()=>{driverManaged++;}};
  registered.get("carriedObstacles").onChange({});
  assert.equal(hookEvents.some(e=>e.name==="ballisticAsphaltObstaclesChanged"),true);
  assert.equal(driverLegacy,1);
  assert.equal(driverManaged,0);
});

test("movementOrderEntry aligns with helicopter climb deductions and redacts hidden participants for non-GM players",async()=>{
  const p=driver("Player Pilot"),h=driver("Hidden Pilot"),c=driver("Heli Pilot");
  const playerCar=vehicle("Player Car",p);
  const hiddenCar=vehicle("Shadow",h);
  const heli=vehicle("Chopper",c);
  p.system.onFoot=false;p.system.seatedVehicle=playerCar.uuid;
  h.system.onFoot=false;h.system.seatedVehicle=hiddenCar.uuid;
  c.system.onFoot=false;c.system.seatedVehicle=heli.uuid;
  // Give player ownership of playerCar only; hiddenCar is GM-only and hidden.
  playerCar.testUserPermission=(user,level)=>user.isGM||user.id==="owner"||level==="OBSERVER";
  hiddenCar.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";
  heli.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";
  game.actors.push(p,h,c,playerCar,hiddenCar,heli);

  const playerTok=token(playerCar,200,500,0);
  const hiddenTok=token(hiddenCar,500,500,0);
  hiddenTok.hidden=true;
  const heliTok=token(heli,700,500,0);
  canvas.scene=scene;

  await command("start");
  playerCar.system.speed=20;
  hiddenCar.system.speed=40;
  heli.system.speed=40;
  // Helicopter's entire phase-1 allowance (1") is consumed by climb deduction.
  heli.system.turnState.heli={
    airborne:true,
    altitude:1,
    climbTurn:`${saved.id}:1`,
    climbDeductions:[1,0,0,0,0]
  };

  // Non-GM player blocked by hidden faster vehicle gets neutral wording (never names "Shadow").
  await assert.rejects(
    execute({action:"move",actorUuid:playerCar.uuid,payload:{phase:phaseKey(encounter()),tokenUuid:playerTok.uuid,kind:"straight",distance:0.5}},owner),
    error=>{
      assert.equal(error.message,"GM is resolving an action first.");
      assert.doesNotMatch(error.message,/Shadow/);
      return true;
    }
  );

  // Stop the hidden vehicle so only the climb-exhausted helicopter (speed 40, climb deduction 1") remains faster.
  hiddenCar.system.speed=0;
  // Player's slower car can now move cleanly because the helicopter's phase-1 movement is fully spent on climb!
  const moveReport=await execute({action:"move",actorUuid:playerCar.uuid,payload:{phase:phaseKey(encounter()),tokenUuid:playerTok.uuid,kind:"straight",distance:0.5}},owner);
  assert.match(moveReport,/Player Car/);
  // Hidden same-speed vehicle with higher reflexes redacts movement-choice refusal too.
  hiddenCar.system.speed=20;
  hiddenCar.system.turnState.reflexCheck={version:1,encounterId:saved.id,status:"rolled",driverUuid:h.uuid,total:9};
  playerCar.system.turnState.reflexCheck={version:1,encounterId:saved.id,status:"rolled",driverUuid:p.uuid,total:3};
  await assert.rejects(
    execute({action:"move",actorUuid:playerCar.uuid,payload:{phase:phaseKey(encounter()),tokenUuid:playerTok.uuid,kind:"straight",distance:0.5}},owner),
    error=>{
      assert.equal(error.message,"GM is resolving an action first.");
      assert.doesNotMatch(error.message,/Shadow/);
      return true;
    }
  );
  assert.ok(heliTok);
});
