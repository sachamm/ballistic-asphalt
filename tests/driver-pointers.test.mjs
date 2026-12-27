// SPDX-License-Identifier: GPL-3.0-only
// Slice 0C tests for VehicleData.ownerDriverId and DriverData.employerId schemas and _preCreate/_preUpdate pointer
// guards (spec §4.1 & §4.2, #841).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {
  POINTER_CLEARED_ON_CREATE,
  POINTER_CYCLE,
  POINTER_INVALID_TARGET,
  POINTER_LOCKED_IN_ENCOUNTER,
  POINTER_REQUIRES_OWNER,
  POINTER_RETAINED_ON_IMPORT,
  POINTER_SELF_REFERENCE,
  POINTER_UNSUPPORTED_REPLACEMENT,
  checkActorPointerSave,
  pointerUpdateRefusal,
  retainPointerOnImport,
  sanitizeCreatedPointer,
  validatePointerTarget
} from "../module/services/driver-pointers.mjs";

const gm={id:"gm",isGM:true};
const alice={id:"alice",isGM:false};
const bob={id:"bob",isGM:false};

function makeActor({id,type,ownerIds=[],system={},isToken=false}) {
  const actor={
    id,
    uuid:`Actor.${id}`,
    type,
    isToken,
    system:structuredClone(system),
    get _source(){return {system:this.system};},
    testUserPermission(user,level){return Boolean(user&&(user.isGM||(level==="OWNER"&&ownerIds.includes(user.id))));},
    updateSource(patch){
      for(const [key,value] of Object.entries(patch)) {
        const parts=key.split(".");
        let cursor=this;
        for(const part of parts.slice(0,-1))cursor=cursor[part]??={};
        cursor[parts.at(-1)]=value;
      }
    }
  };
  return actor;
}

class ActorCollection extends Array {
  get(id){return this.find(actor=>actor.id===id);}
}

let actors,encounterState,infos,warns;

beforeEach(()=>{
  actors=new ActorCollection();
  encounterState={active:false,participants:[]};
  infos=[];warns=[];
  globalThis.game={
    actors,
    user:alice,
    users:{get:id=>[gm,alice,bob].find(u=>u.id===id)},
    settings:{get:(scope,key)=>scope==="ballistic-asphalt"&&key==="encounter"?encounterState:null}
  };
  globalThis.ui={notifications:{info:msg=>infos.push(msg),warn:msg=>warns.push(msg)}};
});

test("validatePointerTarget accepts blank and owned world Drivers, and rejects non-driver, synthetic, unowned, missing, self and cycles",()=>{
  const boss=makeActor({id:"d-boss",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const gunner=makeActor({id:"d-gunner",type:"driver",ownerIds:["alice"],system:{employerId:"d-boss"}});
  const trainee=makeActor({id:"d-trainee",type:"driver",ownerIds:["alice"],system:{employerId:"d-gunner"}});
  const rival=makeActor({id:"d-rival",type:"driver",ownerIds:["bob"],system:{employerId:""}});
  const synth=makeActor({id:"d-synth",type:"driver",ownerIds:["alice"],system:{employerId:""},isToken:true});
  const car=makeActor({id:"v-car",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:""}});
  actors.push(boss,gunner,trainee,rival,synth,car);

  // Valid targets.
  assert.equal(validatePointerTarget(car,"",alice,{actors}),null);
  assert.equal(validatePointerTarget(car,"d-boss",alice,{actors}),null);
  assert.equal(validatePointerTarget(gunner,"",alice,{actors}),null);
  assert.equal(validatePointerTarget(gunner,"d-boss",alice,{actors}),null);
  assert.equal(validatePointerTarget(car,"d-rival",gm,{actors}),null,"GM owns every world driver");

  // Missing, wrong type, synthetic token, unowned, non-string.
  assert.equal(validatePointerTarget(car,"missing",alice,{actors}),POINTER_INVALID_TARGET);
  assert.equal(validatePointerTarget(car,"v-car",alice,{actors}),POINTER_INVALID_TARGET);
  assert.equal(validatePointerTarget(gunner,"v-car",alice,{actors}),POINTER_INVALID_TARGET);
  assert.equal(validatePointerTarget(car,"d-synth",alice,{actors}),POINTER_INVALID_TARGET);
  assert.equal(validatePointerTarget(car,"d-rival",alice,{actors}),POINTER_INVALID_TARGET);
  assert.equal(validatePointerTarget(car,123,alice,{actors}),POINTER_INVALID_TARGET);

  // Self-reference and cycles (2-node, 3-node, and pre-existing corrupt cycle).
  assert.equal(validatePointerTarget(boss,"d-boss",alice,{actors}),POINTER_SELF_REFERENCE);
  assert.equal(validatePointerTarget(boss,"d-gunner",alice,{actors}),POINTER_CYCLE,"2-node cycle");
  assert.equal(validatePointerTarget(boss,"d-trainee",alice,{actors}),POINTER_CYCLE,"3-node cycle");
  assert.equal(validatePointerTarget(boss,"d-trainee",gm,{actors}),POINTER_CYCLE,"even GM cannot create a cycle");

  const loopA=makeActor({id:"loop-a",type:"driver",ownerIds:["alice"],system:{employerId:"loop-b"}});
  const loopB=makeActor({id:"loop-b",type:"driver",ownerIds:["alice"],system:{employerId:"loop-a"}});
  const newcomer=makeActor({id:"d-new",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  actors.push(loopA,loopB,newcomer);
  assert.equal(validatePointerTarget(newcomer,"loop-a",alice,{actors}),POINTER_CYCLE);
});

test("_preCreate guard clears invalid pointers and preserves valid Hub creates on both vehicles and drivers",()=>{
  const boss=makeActor({id:"d-boss",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const rival=makeActor({id:"d-rival",type:"driver",ownerIds:["bob"],system:{employerId:""}});
  actors.push(boss,rival);

  // Valid Hub vehicle create preserves ownerDriverId.
  const hubCar=makeActor({id:"v-new",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-boss"}});
  assert.equal(sanitizeCreatedPointer(hubCar,alice),false);
  assert.equal(hubCar.system.ownerDriverId,"d-boss");

  // Valid Hub hired crew create preserves employerId.
  const hubCrew=makeActor({id:"d-new",type:"driver",ownerIds:["alice"],system:{employerId:"d-boss"}});
  assert.equal(sanitizeCreatedPointer(hubCrew,alice),false);
  assert.equal(hubCrew.system.employerId,"d-boss");

  // Invalid pointers on create (unowned driver, missing id, self-reference) are cleared to "".
  const badCar=makeActor({id:"v-bad",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-rival"}});
  assert.equal(sanitizeCreatedPointer(badCar,alice),true);
  assert.equal(badCar.system.ownerDriverId,"");

  const badCrew=makeActor({id:"d-bad",type:"driver",ownerIds:["alice"],system:{employerId:"d-bad"}});
  assert.equal(sanitizeCreatedPointer(badCrew,alice),true);
  assert.equal(badCrew.system.employerId,"");

  const staleCar=makeActor({id:"v-stale",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"from-other-world"}});
  assert.equal(sanitizeCreatedPointer(staleCar,alice),true);
  assert.equal(staleCar.system.ownerDriverId,"");
  assert.ok(infos.every(text=>text===POINTER_CLEARED_ON_CREATE));
});

test("_preUpdate with recursive: false (Import Data) or noHook retains stored pointer on both vehicles and drivers",()=>{
  const boss=makeActor({id:"d-boss",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const car=makeActor({id:"v-car",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-boss"}});
  const crew=makeActor({id:"d-crew",type:"driver",ownerIds:["alice"],system:{employerId:"d-boss"}});
  actors.push(boss,car,crew);

  // Import Data replacing whole system with foreign or omitted ownerDriverId retains "d-boss".
  const importCar={system:{notes:"imported",ownerDriverId:"foreign-id"}};
  assert.equal(checkActorPointerSave(car,importCar,{recursive:false},alice),true);
  assert.equal(importCar.system.ownerDriverId,"d-boss");

  const importOmitted={system:{notes:"imported without pointer"}};
  assert.equal(retainPointerOnImport(crew,importOmitted,{recursive:false}),true);
  assert.equal(importOmitted.system.employerId,"d-boss");

  // noHook update attempting to change dotted or nested pointer retains stored pointer.
  const noHookDotted={"system.ownerDriverId":"bad-id"};
  assert.equal(checkActorPointerSave(car,noHookDotted,{noHook:true},alice),true);
  assert.equal(noHookDotted["system.ownerDriverId"],"d-boss");

  const noHookNested={system:{employerId:""}};
  assert.equal(checkActorPointerSave(crew,noHookNested,{noHook:true},alice),true);
  assert.equal(noHookNested.system.employerId,"d-boss");
  assert.ok(infos.includes(POINTER_RETAINED_ON_IMPORT));

  // ForcedReplacement wrapping a system object retains stored pointer on both recursive: false and noHook: true.
  class ForcedReplacement {constructor(value){this.value=value;}}
  const forcedCar={system:new ForcedReplacement({notes:"replaced",ownerDriverId:"foreign-id"})};
  assert.equal(checkActorPointerSave(car,forcedCar,{recursive:false},alice),true);
  assert.equal(forcedCar.system.value.ownerDriverId,"d-boss");

  const forcedCrewNoHook={system:new ForcedReplacement({notes:"replaced without pointer"})};
  assert.equal(checkActorPointerSave(crew,forcedCrewNoHook,{noHook:true},alice),true);
  assert.equal(forcedCrewNoHook.system.value.employerId,"d-boss");

  // Unsupported non-plain replacement forms that would drop an existing pointer are refused.
  assert.equal(checkActorPointerSave(car,{system:null},{noHook:true},alice),false);
  assert.equal(warns.at(-1),POINTER_UNSUPPORTED_REPLACEMENT);
  assert.equal(checkActorPointerSave(crew,{"-=system":null},{noHook:true},alice),false);
  assert.equal(warns.at(-1),POINTER_UNSUPPORTED_REPLACEMENT);

  // When stored pointer is "" and recursive: false import omits the field, no spurious notice is emitted.
  const unlinkedCar=makeActor({id:"v-unlinked",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:""}});
  actors.push(unlinkedCar);
  infos.length=0;
  const omittedOnEmpty={system:{notes:"fresh import"}};
  assert.equal(checkActorPointerSave(unlinkedCar,omittedOnEmpty,{recursive:false},alice),true);
  assert.equal(infos.length,0,"omitted pointer on unlinked record must not emit POINTER_RETAINED_ON_IMPORT");
  assert.equal(Object.hasOwn(omittedOnEmpty.system,"ownerDriverId"),false);

  // When stored pointer is "" and import carries a non-empty incoming value, it is overwritten to "" with a notice.
  const foreignOnEmpty={system:{notes:"foreign import",ownerDriverId:"foreign-id"}};
  assert.equal(checkActorPointerSave(unlinkedCar,foreignOnEmpty,{recursive:false},alice),true);
  assert.equal(foreignOnEmpty.system.ownerDriverId,"");
  assert.deepEqual(infos,[POINTER_RETAINED_ON_IMPORT]);
});

test("ordinary _preUpdate enforces ownership on child, current parent and destination parent, and encounter-active locks",()=>{
  const bossA=makeActor({id:"d-a",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const bossB=makeActor({id:"d-b",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const bossBob=makeActor({id:"d-bob",type:"driver",ownerIds:["bob"],system:{employerId:""}});
  const crew=makeActor({id:"d-crew",type:"driver",ownerIds:["alice"],system:{employerId:"d-a",onFoot:false,seatedVehicle:"Actor.v-car"}});
  const car=makeActor({id:"v-car",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-a",crew:[{actorId:"d-crew",role:"driver"}]}});
  const bobOwnedLinkCar=makeActor({id:"v-shared",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-bob"}});
  actors.push(bossA,bossB,bossBob,crew,car,bobOwnedLinkCar);

  // Unrelated updates pass without warning.
  assert.equal(checkActorPointerSave(car,{"system.notes":"hi"},{},alice),true);
  assert.equal(checkActorPointerSave(crew,{"system.notes":"hi"},{},alice),true);

  // Valid transfer between two Drivers owned by Alice succeeds outside encounters.
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":"d-b"},{},alice),true);
  assert.equal(checkActorPointerSave(crew,{"system.employerId":"d-b"},{},alice),true);

  // Unlinking from a current parent not owned by Alice is refused.
  assert.equal(pointerUpdateRefusal(bobOwnedLinkCar,{"system.ownerDriverId":""},alice),POINTER_REQUIRES_OWNER);
  assert.equal(checkActorPointerSave(bobOwnedLinkCar,{"system.ownerDriverId":"d-a"},{},alice),false);
  assert.equal(warns.at(-1),POINTER_REQUIRES_OWNER);

  // Linking to a parent not owned by Alice is refused.
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":"d-bob"},{},alice),false);
  assert.equal(warns.at(-1),POINTER_INVALID_TARGET);

  // Non-owner of the child record is refused.
  assert.equal(pointerUpdateRefusal(car,{"system.ownerDriverId":"d-bob"},bob),POINTER_REQUIRES_OWNER);

  // Cycle rejected on ordinary update.
  crew.system.employerId="d-a";
  assert.equal(checkActorPointerSave(bossA,{"system.employerId":"d-crew"},{},alice),false);
  assert.equal(warns.at(-1),POINTER_CYCLE);

  // Batch Actor.updateDocuments reciprocal/3-node employer cycles are rejected; acyclic batches pass.
  const batchA=makeActor({id:"batch-a",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const batchB=makeActor({id:"batch-b",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const batchC=makeActor({id:"batch-c",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  actors.push(batchA,batchB,batchC);
  const reciprocalUpdates=[{_id:"batch-a","system.employerId":"batch-b"},{_id:"batch-b","system.employerId":"batch-a"}];
  assert.equal(checkActorPointerSave(batchA,reciprocalUpdates[0],{updates:reciprocalUpdates},alice),false);
  assert.equal(warns.at(-1),POINTER_CYCLE);
  const triCycleUpdates=[{_id:"batch-a","system.employerId":"batch-b"},{_id:"batch-b","system.employerId":"batch-c"},{_id:"batch-c","system.employerId":"batch-a"}];
  assert.equal(checkActorPointerSave(batchA,triCycleUpdates[0],{updates:triCycleUpdates},alice),false);
  assert.equal(warns.at(-1),POINTER_CYCLE);
  const acyclicUpdates=[{_id:"batch-a","system.employerId":"batch-b"},{_id:"batch-b","system.employerId":"batch-c"}];
  assert.equal(checkActorPointerSave(batchA,acyclicUpdates[0],{updates:acyclicUpdates},alice),true);
  assert.equal(checkActorPointerSave(batchB,acyclicUpdates[1],{updates:acyclicUpdates},alice),true);

  // Partial-failure batch: stored B -> A must not be suppressed by a pending B -> missing or B -> "" edge,
  // because rejecting B's update while saving A -> B would persist a cycle A -> B -> A.
  const pfA=makeActor({id:"pf-a",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const pfB=makeActor({id:"pf-b",type:"driver",ownerIds:["alice"],system:{employerId:"pf-a"}});
  actors.push(pfA,pfB);
  const partialMissingBatch=[{_id:"pf-a","system.employerId":"pf-b"},{_id:"pf-b","system.employerId":"missing-driver"}];
  assert.equal(checkActorPointerSave(pfA,partialMissingBatch[0],{updates:partialMissingBatch},alice),false);
  assert.equal(warns.at(-1),POINTER_CYCLE);
  const partialClearBatch=[{_id:"pf-a","system.employerId":"pf-b"},{_id:"pf-b","system.employerId":""}];
  assert.equal(checkActorPointerSave(pfA,partialClearBatch[0],{updates:partialClearBatch},alice),false);
  assert.equal(warns.at(-1),POINTER_CYCLE);

  // Acyclic diamond in union of stored and pending edges (stored B -> C -> D, pending A -> B and B -> D) is valid.
  const diaD=makeActor({id:"dia-d",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  const diaC=makeActor({id:"dia-c",type:"driver",ownerIds:["alice"],system:{employerId:"dia-d"}});
  const diaB=makeActor({id:"dia-b",type:"driver",ownerIds:["alice"],system:{employerId:"dia-c"}});
  const diaA=makeActor({id:"dia-a",type:"driver",ownerIds:["alice"],system:{employerId:""}});
  actors.push(diaD,diaC,diaB,diaA);
  const diamondBatch=[{_id:"dia-a","system.employerId":"dia-b"},{_id:"dia-b","system.employerId":"dia-d"}];
  assert.equal(checkActorPointerSave(diaA,diamondBatch[0],{updates:diamondBatch},alice),true);
  assert.equal(checkActorPointerSave(diaB,diamondBatch[1],{updates:diamondBatch},alice),true);

  // Conflicting bare and prefixed keys in changes.system cannot bypass target, ownership or encounter validation.
  assert.equal(checkActorPointerSave(car,{system:{ownerDriverId:"","==ownerDriverId":"d-bob"}},{},alice),false);
  assert.equal(warns.at(-1),POINTER_INVALID_TARGET);
  assert.equal(checkActorPointerSave(car,{system:{"==ownerDriverId":"d-bob",ownerDriverId:""}},{},alice),false);
  assert.equal(warns.at(-1),POINTER_INVALID_TARGET);
  assert.equal(pointerUpdateRefusal(bobOwnedLinkCar,{system:{ownerDriverId:"d-bob","-=ownerDriverId":null}},alice),POINTER_REQUIRES_OWNER);
  assert.equal(pointerUpdateRefusal(bobOwnedLinkCar,{system:{"-=ownerDriverId":null,ownerDriverId:"d-bob"}},alice),POINTER_REQUIRES_OWNER);

  // Active encounter locks participating vehicle ownerDriverId and seated active crew employerId.
  encounterState={active:true,participants:["Actor.v-car"]};
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":"d-b"},{},alice),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);
  assert.equal(checkActorPointerSave(car,{system:{ownerDriverId:"d-a","-=ownerDriverId":null}},{},alice),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);
  assert.equal(checkActorPointerSave(car,{system:{"-=ownerDriverId":null,ownerDriverId:"d-a"}},{},alice),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);
  assert.equal(checkActorPointerSave(crew,{"system.employerId":"d-b"},{},alice),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);

  // Deletion recovery cannot be abused by a player, with a non-empty destination, or while the parent still exists.
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":""},{"ballistic-asphalt":{deletionRecovery:true}},alice),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":"d-b"},{"ballistic-asphalt":{deletionRecovery:true}},gm),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":""},{"ballistic-asphalt":{deletionRecovery:true}},gm),false);
  assert.equal(warns.at(-1),POINTER_LOCKED_IN_ENCOUNTER);

  // Authorized GM deletion recovery can clear pointer to "" during an active encounter once the parent Driver was deleted.
  actors.splice(actors.indexOf(bossA),1);
  assert.equal(checkActorPointerSave(car,{"system.ownerDriverId":""},{"ballistic-asphalt":{deletionRecovery:true}},gm),true);
  assert.equal(checkActorPointerSave(crew,{"system.employerId":""},{"ballistic-asphalt":{deletionRecovery:true}},gm),true);
  actors.push(bossA);

  // On-foot driver or non-participating vehicle is not blocked by the active encounter lock.
  crew.system.onFoot=true;
  assert.equal(checkActorPointerSave(crew,{"system.employerId":"d-b"},{},alice),true);
  const parked=makeActor({id:"v-parked",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-a"}});
  actors.push(parked);
  assert.equal(checkActorPointerSave(parked,{"system.ownerDriverId":"d-b"},{},alice),true);
});

test("VehicleData and DriverData define ownerDriverId/employerId with empty-string defaults and wire _preCreate/_preUpdate guards",async()=>{
  // Lightweight Foundry field/model stub so records.mjs can be verified in pure Node tests.
  class Field {constructor(options={}){this.options=options;}}
  class BaseModel {
    async _preCreate(){return true;}
    async _preUpdate(){return true;}
  }
  const prevFoundry=globalThis.foundry;
  globalThis.foundry={
    abstract:{TypeDataModel:BaseModel},
    data:{
      fields:{
        NumberField:Field,StringField:Field,SchemaField:Field,ArrayField:Field,
        BooleanField:Field,ObjectField:Field,AnyField:Field,DataField:Field
      },
      operators:{ForcedReplacement:class ForcedReplacement{constructor(value){this.value=value;}}}
    }
  };
  try {
    const {VehicleData,DriverData}=await import("../module/data-models/records.mjs");
    const vehicleSchema=VehicleData.defineSchema();
    const driverSchema=DriverData.defineSchema();
    assert.equal(vehicleSchema.ownerDriverId.options.initial,"");
    assert.equal(vehicleSchema.ownerDriverId.options.blank,true);
    assert.equal(driverSchema.employerId.options.initial,"");
    assert.equal(driverSchema.employerId.options.blank,true);

    const boss=makeActor({id:"d-boss",type:"driver",ownerIds:["alice"],system:{employerId:""}});
    actors.push(boss);

    // DriverData._preCreate clears invalid pointer and preserves valid pointer.
    const invalidDriver=makeActor({id:"d-inv",type:"driver",ownerIds:["alice"],system:{employerId:"missing"}});
    const driverModel=new DriverData();driverModel.parent=invalidDriver;
    await driverModel._preCreate({},{},alice);
    assert.equal(invalidDriver.system.employerId,"");

    const validDriver=makeActor({id:"d-val",type:"driver",ownerIds:["alice"],system:{employerId:"d-boss"}});
    const validDriverModel=new DriverData();validDriverModel.parent=validDriver;
    await validDriverModel._preCreate({},{},alice);
    assert.equal(validDriver.system.employerId,"d-boss");

    // DriverData._preUpdate rejects cycle and retains pointer on recursive: false import.
    const bossModel=new DriverData();bossModel.parent=boss;
    assert.equal(await bossModel._preUpdate({"system.employerId":"d-val"},{},alice),false);
    const importPatch={system:{notes:"imported",employerId:"stale"}};
    assert.equal(await validDriverModel._preUpdate(importPatch,{recursive:false},alice),true);
    assert.equal(importPatch.system.employerId,"d-boss");

    // VehicleData._preCreate clears invalid ownerDriverId and preserves valid Hub create.
    const invalidCar=makeActor({id:"v-inv",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"missing"}});
    const vehicleModel=new VehicleData();vehicleModel.parent=invalidCar;
    await vehicleModel._preCreate({},{},alice);
    assert.equal(invalidCar.system.ownerDriverId,"");

    const validCar=makeActor({id:"v-val",type:"vehicle",ownerIds:["alice"],system:{ownerDriverId:"d-boss"}});
    const validVehicleModel=new VehicleData();validVehicleModel.parent=validCar;
    await validVehicleModel._preCreate({},{},alice);
    assert.equal(validCar.system.ownerDriverId,"d-boss");

    // VehicleData._preUpdate enforces pointer guard and retains pointer on recursive: false import.
    assert.equal(await validVehicleModel._preUpdate({"system.ownerDriverId":"missing"},{},alice),false);
    const carImport={system:{notes:"imported",ownerDriverId:"stale"}};
    assert.equal(await validVehicleModel._preUpdate(carImport,{recursive:false},alice),true);
    assert.equal(carImport.system.ownerDriverId,"d-boss");
  } finally {
    globalThis.foundry=prevFoundry;
  }
});
