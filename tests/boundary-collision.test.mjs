// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  BOUNDARY_DECISION_FIELDS,
  assertBoundaryDecision,
  boundaryAttributionLabel,
  computeBoundaryGeometryRevision,
  createBoundaryDecision,
  readBoundaryDecision,
  serializeCollisionPayload,
  validateBoundaryDecision
} from "../module/rules/boundary-collision.mjs";
import {counterCollisionGeometry,contactKey} from "../module/rules/collision-contact.mjs";
import {pivotChoices} from "../module/rules/vehicle-impact.mjs";
import {
  boundaryCollisionPreview,
  encounter,
  execute,
  phaseKey,
  recordBoundaryCollision,
  registerGameplay,
  serialGM
} from "../module/services/gameplay.mjs";
import {
  resetGameplay,
  driver,
  vehicle,
  token,
  command,
  scene,
  saved,
  gm,
  owner,
  observer,
  hooks,
  mergePath,
  saveAsFoundry
} from "./support/gameplay-fixture.mjs";

// Exact 45-degree arc boundary (relative heading 45°): A drives north at 40 mph,
// B drives NE at 10 mph; counters touch on B's right/front arc boundary.
const shapeA={pose:{x:4.25,y:5.0,rotation:0},length:1,width:0.5};
const shapeB={pose:{x:4.5,y:4.35,rotation:45},length:1,width:0.5};

test("boundary decision schema validates all required fields and collision classifications",()=>{
  assert.deepEqual(BOUNDARY_DECISION_FIELDS,["encounterId","phase","contact","tokenAUuid","tokenBUuid","defenderId","geometryRevision","selectedType"]);
  const geometry=counterCollisionGeometry(shapeA,shapeB,{speedA:40,speedB:10});
  assert.equal(geometry.border,true,"45-degree approach is on an exact collision arc boundary");
  const rev=computeBoundaryGeometryRevision({tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",shapeA,shapeB,speedA:40,speedB:10,geometry});
  assert.match(rev,/^bg1:[0-9a-f]{16}$/);

  const decision=createBoundaryDecision({
    encounterId:"duel",
    phase:"duel:1:1",
    contact:contactKey("Actor.a","Actor.b"),
    tokenAUuid:"Scene.s.Token.a",
    tokenBUuid:"Scene.s.Token.b",
    defenderId:"owner",
    geometryRevision:rev,
    selectedType:"t-bone"
  });
  assert.deepEqual(readBoundaryDecision(decision),decision);
  assert.equal(boundaryAttributionLabel(decision,"Defender Alice"),"Waiting for GM collision (type: t-bone, chosen by Defender Alice)");

  // Rejects invalid selectedType, missing fields, and duplicate tokens.
  assert.throws(()=>createBoundaryDecision({...decision,selectedType:"glancing"}),/boundary collision type/);
  assert.throws(()=>createBoundaryDecision({...decision,selectedType:"auto"}),/boundary collision type/);
  assert.throws(()=>createBoundaryDecision({...decision,encounterId:""}),/Encounter ID/);
  assert.throws(()=>createBoundaryDecision({...decision,tokenBUuid:decision.tokenAUuid}),/distinct/);
  assert.throws(()=>readBoundaryDecision(null),/must be an object/);
});

test("computeBoundaryGeometryRevision changes on any geometry, speed, layout, or token-order change",()=>{
  const geometry=counterCollisionGeometry(shapeA,shapeB,{speedA:40,speedB:10});
  const base={tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",shapeA,shapeB,speedA:40,speedB:10,geometry};
  const rev=computeBoundaryGeometryRevision(base);
  assert.equal(computeBoundaryGeometryRevision({...base}),rev,"identical inputs produce identical revision");
  assert.notEqual(computeBoundaryGeometryRevision({...base,shapeA:{...shapeA,pose:{...shapeA.pose,x:shapeA.pose.x+0.01}}}),rev,"position change invalidates revision");
  assert.notEqual(computeBoundaryGeometryRevision({...base,shapeB:{...shapeB,pose:{...shapeB.pose,rotation:46}}}),rev,"rotation change invalidates revision");
  assert.notEqual(computeBoundaryGeometryRevision({...base,speedA:35}),rev,"speed change invalidates revision");
  assert.notEqual(computeBoundaryGeometryRevision({...base,longA:true}),rev,"long-body layout change invalidates revision");
  assert.notEqual(computeBoundaryGeometryRevision({...base,tokenAUuid:base.tokenBUuid,tokenBUuid:base.tokenAUuid}),rev,"swapped token order invalidates revision");
});

test("serializeCollisionPayload preserves explicit selectedType + auto facings for boundary and all auto for non-boundary",()=>{
  const geometry=counterCollisionGeometry(shapeA,shapeB,{speedA:40,speedB:10});
  const rev=computeBoundaryGeometryRevision({tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",shapeA,shapeB,speedA:40,speedB:10,geometry});
  const decision=createBoundaryDecision({
    encounterId:"duel",phase:"duel:1:1",contact:contactKey("Actor.a","Actor.b"),
    tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",defenderId:"owner",
    geometryRevision:rev,selectedType:"t-bone"
  });

  const boundaryPayload=serializeCollisionPayload({boundaryDecision:decision});
  assert.equal(boundaryPayload.type,"t-bone");
  assert.equal(boundaryPayload.sideA,"auto");
  assert.equal(boundaryPayload.sideB,"auto");
  assert.equal(boundaryPayload.geometryRevision,rev);
  assert.deepEqual(boundaryPayload.boundaryDecision,decision);

  const nonBoundaryPayload=serializeCollisionPayload({tokenUuid:"Scene.s.Token.a",targetUuid:"Scene.s.Token.b",phase:"duel:1:1"});
  assert.deepEqual(nonBoundaryPayload,{
    tokenUuid:"Scene.s.Token.a",
    targetUuid:"Scene.s.Token.b",
    phase:"duel:1:1",
    type:"auto",
    sideA:"auto",
    sideB:"auto"
  });
});

test("validateBoundaryDecision rejects encounter, phase, contact, token-order, authority, border, and revision mismatches",()=>{
  const geometry=counterCollisionGeometry(shapeA,shapeB,{speedA:40,speedB:10});
  const rev=computeBoundaryGeometryRevision({tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",shapeA,shapeB,speedA:40,speedB:10,geometry});
  const decision=createBoundaryDecision({
    encounterId:"duel",phase:"duel:1:1",contact:contactKey("Actor.a","Actor.b"),
    tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",defenderId:"owner",
    geometryRevision:rev,selectedType:"t-bone"
  });
  const live={
    encounterId:"duel",phase:"duel:1:1",contact:contactKey("Actor.a","Actor.b"),
    tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",
    defenderAuthorized:true,geometry,geometryRevision:rev
  };
  assert.equal(validateBoundaryDecision(decision,live).valid,true);
  assert.equal(validateBoundaryDecision(decision,{...live,encounterId:"other"}).code,"encounter-mismatch");
  assert.equal(validateBoundaryDecision(decision,{...live,phase:"duel:1:2"}).code,"phase-mismatch");
  assert.equal(validateBoundaryDecision(decision,{...live,contact:"Actor.a|Actor.c"}).code,"contact-mismatch");
  assert.equal(validateBoundaryDecision(decision,{...live,tokenAUuid:"Scene.s.Token.b",tokenBUuid:"Scene.s.Token.a"}).code,"token-mismatch");
  assert.equal(validateBoundaryDecision(decision,{...live,defenderAuthorized:false}).code,"defender-unauthorized");
  assert.equal(validateBoundaryDecision(decision,{...live,authorizedDefenderIds:["gm"]}).code,"defender-unauthorized");
  assert.equal(validateBoundaryDecision(decision,{...live,geometry:{...geometry,border:false}}).code,"not-boundary");
  assert.equal(validateBoundaryDecision(decision,{...live,geometryRevision:"bg1:0000000000000000"}).code,"geometry-changed");
  assert.throws(()=>assertBoundaryDecision(decision,{...live,geometryRevision:"bg1:deadbeefdeadbeef"}),/invalidated \(geometry-changed\)/);
});

beforeEach(resetGameplay);

// Exact 45° boundary collision fixture pinned to a push-producing T-bone with remaining movement:
// Vehicle A (heavy rammer, 40 mph north, 0° rotation) touches Vehicle B (10 mph NE, 45° rotation).
async function boundaryFixture() {
  const p=driver("Rammer Pilot"),q=driver("Defender Pilot");
  const a=vehicle("Rammer",p),b=vehicle("Defender",q);
  // Make Rammer heavier so a T-bone produces a push with remaining movement for conformPivot.
  await a.createEmbeddedDocuments("Item",[{name:"Heavy ballast",type:"component",system:{kind:"cargo",location:"cargo",weight:2000,cost:0,spaces:2,durability:{value:1,max:1}}}]);
  // Give Defender ownership to `owner`, Rammer ownership only to GM so defender authority is distinct.
  a.testUserPermission=(user,level)=>user.isGM||level==="OBSERVER";
  b.testUserPermission=(user,level)=>user.isGM||user.id==="owner"||level==="OBSERVER";
  game.actors.push(p,q,a,b);
  // 100 px/in; token x/y is top-left, width=0.5 in (50px), height=1 in (100px).
  const source=token(a,400,450,0);     // center (4.25, 5.0)
  const target=token(b,425,385,45);    // center (4.5, 4.35), relative heading = 45° (exact boundary!)
  canvas.scene=scene;
  await command("start");
  a.system.speed=40;b.system.speed=10;a.system.handling=6;b.system.handling=6;
  return {a,b,source,target};
}

test("defender boundary decision records cleanly, enforces defender authority, and resolves with explicit selectedType + conformPivot",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});
  assert.equal(preview.border,true,"fixture is on an exact collision arc boundary");

  // Unowned observer cannot record the boundary decision.
  await assert.rejects(
    recordBoundaryCollision(a,{tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,geometryRevision:preview.geometryRevision,selectedType:"t-bone"},observer),
    /Only the struck defender/
  );

  // Automatic collision without defender choice is refused on a boundary.
  await assert.rejects(
    command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"}),
    /collision arc boundary/
  );

  // Struck defender records the boundary decision.
  const recorded=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,
    targetUuid:target.uuid,
    phase:preview.phase,
    geometryRevision:preview.geometryRevision,
    selectedType:"t-bone"
  },owner);
  assert.equal(recorded.selectedType,"t-bone");
  assert.equal(recorded.defenderId,owner.id);
  assert.equal(recorded.geometryRevision,preview.geometryRevision);

  // GM dispatches serialized boundary payload (explicit type: selectedType, sideA/sideB: "auto").
  const payload=serializeCollisionPayload({boundaryDecision:recorded});
  assert.equal(payload.type,"t-bone");
  assert.equal(payload.sideA,"auto");
  assert.equal(payload.sideB,"auto");

  const report=await command("collision",a,payload);
  assert.match(report,/^t-bone:/);
  assert.equal(saved.collisionContacts.length,1);
  assert.equal(saved.collisionContacts[0].status,"applied");
  assert.equal(saved.collisionContacts[0].impact.type,"t-bone");
  assert.equal(saved.collisionContacts[0].impact.push,true,"heavy T-bone produces a push");

  // Defender can now save conformPivot for the due push using pivotChoices(side, type).
  const impact=saved.collisionContacts[0].impact;
  const choices=pivotChoices(impact.sideB,impact.type);
  assert.ok(choices.length>=2,"T-bone push offers corner pivot choices");
  const chosenPivot=choices[0];
  const pivotReport=await execute({
    action:"conformPivot",
    actorUuid:b.uuid,
    payload:{phase:phaseKey(encounter()),contact:saved.collisionContacts[0].key,pivot:chosenPivot}
  },owner);
  assert.match(pivotReport,/if pushed:/);
  assert.equal(saved.collisionContacts[0].impact.pivot,chosenPivot);
});

test("boundary collision invalidates before dispatch with zero rolls, zero damage, and zero contact mutation",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});

  // Shift target before defender records -> rejected before saving decision.
  target.rotation=46;
  await assert.rejects(
    recordBoundaryCollision(a,{
      tokenUuid:source.uuid,
      targetUuid:target.uuid,
      phase:preview.phase,
      geometryRevision:preview.geometryRevision,
      selectedType:"t-bone"
    },owner),
    /not on a collision arc boundary|invalidated/
  );

  // Reset to boundary, record valid decision, then mutate speed before GM dispatch.
  target.rotation=45;
  const recorded=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,
    geometryRevision:preview.geometryRevision,selectedType:"t-bone"
  },owner);
  const payload=serializeCollisionPayload({boundaryDecision:recorded});

  const beforeArmor=JSON.stringify([a.system.armor,b.system.armor]);
  const beforeSpeeds=[a.system.speed,b.system.speed];
  let rollCalls=0;
  const BaseRoll=globalThis.Roll;
  globalThis.Roll=class extends BaseRoll{constructor(f){super(f);rollCalls++;}};
  try {
    a.system.speed=35; // mutated before dispatch!
    await assert.rejects(command("collision",a,payload),/invalidated \(geometry-changed\)/);
  } finally {globalThis.Roll=BaseRoll;}

  assert.equal(rollCalls,0,"zero rolls when invalidated before dispatch");
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor,"zero damage applied");
  assert.deepEqual([a.system.speed,b.system.speed],[35,beforeSpeeds[1]],"no collision speed mutation");
  assert.equal(saved.collisionContacts,undefined,"zero contact mutation");
});

test("boundary collision invalidates while queued on serialGM with zero rolls, zero damage, and zero contact mutation",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  registerGameplay();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});
  const recorded=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,
    geometryRevision:preview.geometryRevision,selectedType:"t-bone"
  },owner);
  const payload=serializeCollisionPayload({boundaryDecision:recorded});
  const beforeArmor=JSON.stringify([a.system.armor,b.system.armor]);
  const beforeSpeeds=[a.system.speed,b.system.speed];

  let releaseBlocker;
  const blocker=new Promise(resolve=>{releaseBlocker=resolve;});
  const queuedBlocker=serialGM(()=>blocker);

  let rollCalls=0;
  const BaseRoll=globalThis.Roll;
  globalThis.Roll=class extends BaseRoll{constructor(f){super(f);rollCalls++;}};
  try {
    const message={
      id:"queued-boundary-msg",
      flags:{"ballistic-asphalt":{status:"pending",command:{version:1,action:"collision",actorUuid:a.uuid,payload}}},
      getFlag(scope,key){return this.flags[scope]?.[key];},
      async setFlag(scope,key,value){mergePath(this,`flags.${scope}.${key}`,value);},
      async update(changes){saveAsFoundry(this,changes);}
    };
    // Queue collision behind blocker while geometry is still valid.
    hooks.createChatMessage(message,{},gm.id);
    // While queued, target shifts slightly while staying touching on the boundary -> geometryRevision changes!
    target.y+=1;
    releaseBlocker();
    await queuedBlocker;
    for(let i=0;i<100&&["pending","running"].includes(message.getFlag("ballistic-asphalt","status"));i++) {
      await new Promise(resolve=>setImmediate(resolve));
    }
    assert.equal(message.getFlag("ballistic-asphalt","status"),"failed");
    assert.match(message.content,/invalidated \((?:geometry-changed|not-boundary)\)/);
  } finally {globalThis.Roll=BaseRoll;}

  assert.equal(rollCalls,0,"zero rolls when invalidated on dequeue");
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor,"zero damage applied");
  assert.deepEqual([a.system.speed,b.system.speed],beforeSpeeds,"zero speed mutation");
  assert.equal(saved.collisionContacts,undefined,"zero contact mutation");
});

test("boundary collision invalidates during async rolling immediately before applying contact with zero damage and zero contact mutation",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});
  const recorded=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,
    geometryRevision:preview.geometryRevision,selectedType:"t-bone"
  },owner);
  const payload=serializeCollisionPayload({boundaryDecision:recorded});
  const beforeArmor=JSON.stringify([a.system.armor,b.system.armor]);
  const beforeSpeeds=[a.system.speed,b.system.speed];

  let injected=false;
  const BaseRoll=globalThis.Roll;
  globalThis.Roll=class extends BaseRoll {
    async evaluate() {
      await super.evaluate();
      // Inject counter rotation mutation mid-roll (after Checkpoint 1 passed, before Checkpoint 2!).
      if(!injected){injected=true;target.rotation=50;}
      return this;
    }
  };
  try {
    await assert.rejects(command("collision",a,payload),/invalidated \((?:not-boundary|geometry-changed)\)/);
  } finally {globalThis.Roll=BaseRoll;}

  assert.equal(injected,true,"mutation was injected during async roll");
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor,"zero damage applied after mid-roll invalidation");
  assert.deepEqual([a.system.speed,b.system.speed],beforeSpeeds,"zero speed change after mid-roll invalidation");
  assert.equal(saved.collisionContacts,undefined,"zero collisionContacts mutation after mid-roll invalidation");
});

test("non-boundary collision serialized with all auto fields resolves normally",async()=>{
  const p=driver("A"),q=driver("B"),a=vehicle("Car A",p),b=vehicle("Car B",q);
  game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);
  canvas.scene=scene;
  await command("start");
  a.system.speed=30;b.system.speed=10;a.system.handling=6;b.system.handling=6;
  const payload=serializeCollisionPayload({tokenUuid:source.uuid,targetUuid:target.uuid,phase:phaseKey(encounter())});
  assert.equal(payload.type,"auto");assert.equal(payload.sideA,"auto");assert.equal(payload.sideB,"auto");
  const report=await command("collision",a,payload);
  assert.match(report,/^t-bone:/);
  assert.equal(saved.collisionContacts.length,1);
});

test("superseded defender decision invalidates obsolete GM payload with zero rolls, zero mutations, and preserves newer choice",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});

  // Defender first records t-bone, and GM prepares payload from that decision.
  const first=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,
    geometryRevision:preview.geometryRevision,selectedType:"t-bone"
  },owner);
  const obsoletePayload=serializeCollisionPayload({boundaryDecision:first});

  // Defender supersedes the choice on the same unchanged geometry with sideswipe.
  const newer=await recordBoundaryCollision(a,{
    tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,
    geometryRevision:preview.geometryRevision,selectedType:"sideswipe"
  },owner);
  assert.equal(newer.selectedType,"sideswipe");

  const beforeArmor=JSON.stringify([a.system.armor,b.system.armor]);
  let rollCalls=0;
  const BaseRoll=globalThis.Roll;
  globalThis.Roll=class extends BaseRoll{constructor(f){super(f);rollCalls++;}};
  try {
    await assert.rejects(command("collision",a,obsoletePayload),/invalidated \(decision-superseded\)/);
  } finally {globalThis.Roll=BaseRoll;}

  assert.equal(rollCalls,0,"zero rolls for superseded decision");
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor,"zero damage applied");
  assert.equal(saved.collisionContacts,undefined,"zero contact mutation");
  assert.equal(saved.boundaryCollisions[preview.contact].selectedType,"sideswipe","newer saved decision is preserved");

  // Dispatching the current (newer) decision resolves cleanly.
  const currentPayload=serializeCollisionPayload({boundaryDecision:newer});
  const report=await command("collision",a,currentPayload);
  assert.match(report,/^sideswipe/);
});

test("missing or withdrawn saved boundary decision is rejected before dispatch and during rolling with zero mutations",async()=>{
  const {a,b,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});
  const recorded=await recordBoundaryCollision(a,{tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,geometryRevision:preview.geometryRevision,selectedType:"t-bone"},owner);
  const payload=serializeCollisionPayload({boundaryDecision:recorded});
  const beforeArmor=JSON.stringify([a.system.armor,b.system.armor]);

  // 1. Withdrawn before dispatch.
  delete saved.boundaryCollisions[preview.contact];
  await assert.rejects(command("collision",a,payload),/invalidated \(decision-missing\)/);
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor);
  assert.equal(saved.collisionContacts,undefined);

  // 2. Withdrawn mid-roll (after Checkpoint 1 passed, before Checkpoint 2!).
  saved.boundaryCollisions[preview.contact]={...recorded};
  const BaseRoll=globalThis.Roll;
  let cleared=false;
  globalThis.Roll=class extends BaseRoll {
    async evaluate(){await super.evaluate();if(!cleared){cleared=true;delete saved.boundaryCollisions[preview.contact];}return this;}
  };
  try{await assert.rejects(command("collision",a,payload),/invalidated \(decision-missing\)/);}
  finally{globalThis.Roll=BaseRoll;}
  assert.equal(cleared,true);
  assert.equal(JSON.stringify([a.system.armor,b.system.armor]),beforeArmor);
  assert.equal(saved.collisionContacts,undefined);
});

test("boundary geometry reads long-truck target design body and bed layout and updates revision when bed layout changes",async()=>{
  const p=driver("Car Pilot"),q=driver("Truck Pilot");
  const car=vehicle("Rammer",p),truck=vehicle("Long Truck",q);
  Object.assign(truck.system.design,{body:"cabLongHood",plant:"truckRegular",tire:"standard",wheels:10,bed:"flatbed"});
  for(const face of ["front","rear","left","right","top","underbody","leftBack","rightBack","topBack","underbodyBack","cabBack","bedFront"]) {
    truck.system.armor[face]={value:15,max:15,metal:0,metalMax:0};
  }
  game.actors.push(p,q,car,truck);
  const carTok=token(car,400,450,0);
  const truckTok=token(truck,425,350,45);
  truckTok.height=1.5;
  canvas.scene=scene;
  await command("start");
  car.system.speed=40;truck.system.speed=10;

  const flatPreview=boundaryCollisionPreview(car,{tokenUuid:carTok.uuid,targetUuid:truckTok.uuid});
  assert.equal(flatPreview.border,true);
  assert.ok(["right","rightBack","left","leftBack","front","rear"].includes(flatPreview.geometry.faceB));

  // Changing the target truck's bed layout (design.bed) changes the boundary geometry revision.
  truck.system.design.bed="van";
  const vanPreview=boundaryCollisionPreview(car,{tokenUuid:carTok.uuid,targetUuid:truckTok.uuid});
  assert.equal(vanPreview.border,true);
  assert.notEqual(vanPreview.geometryRevision,flatPreview.geometryRevision,"long-truck target bed layout is reflected in boundary geometryRevision");
});

test("explicit null boundary fields act as absent and manual GM collision clears stale boundaryCollisions",async()=>{
  const {a,source,target}=await boundaryFixture();
  const preview=boundaryCollisionPreview(a,{tokenUuid:source.uuid,targetUuid:target.uuid});
  await recordBoundaryCollision(a,{tokenUuid:source.uuid,targetUuid:target.uuid,phase:preview.phase,geometryRevision:preview.geometryRevision,selectedType:"sideswipe"},owner);
  assert.ok(saved.boundaryCollisions[preview.contact]);
  const report=await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"t-bone",sideA:"auto",sideB:"auto",boundaryDecision:null,geometryRevision:null});
  assert.match(report,/^t-bone/);
  assert.equal(saved.boundaryCollisions[preview.contact],undefined,"manual GM resolution clears stale boundary decision");
});
