// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,gm,owner,observer,scene} from "./support/gameplay-fixture.mjs";
import {designFor,requestGmQueryResult,resolveGmQuery} from "../module/services/gameplay.mjs";
import {actorVersion,blockingReceipt,receiptOf} from "../module/services/operation-receipts.mjs";
import {vehicleWorkshop} from "../module/services/workshop.mjs";
import {WorkshopCoordinator} from "../module/sheets/workshop-coordinator.mjs";
import {BlueprintDraft,proposedOptions} from "../module/sheets/blueprint-draft.mjs";
import {artwork} from "../module/services/counters.mjs";
import {buildVehicleSchematicVM} from "../module/sheets/view-models/vehicle-schematic-vm.mjs";
import {buildPublicVehicleVM} from "../module/sheets/view-models/public-vehicle-vm.mjs";
import {BODIES,construction} from "../module/rules/construction.mjs";
import {fuelTankPart} from "../module/rules/gasoline.mjs";
import {vehicleUpdateRefusal} from "../module/rules/record-locks.mjs";

let car,cards,policy,ids;
beforeEach(()=>{
  resetGameplay();cards=[];ids=0;policy="theatre-of-mind";owner.name="Pat";gm.name="Morgan";
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="workshopPolicy"?policy:get(scope,key);
  foundry.utils.randomID=(n=16)=>String(++ids).padStart(n,"x");
  game.messages=cards;cards.get=id=>cards.find(card=>card.id===id);
  globalThis.ChatMessage={create:async data=>{const card={id:"m"+(cards.length+1),...structuredClone(data)};cards.push(card);return card;}};
  const person=driver("Pat");car=vehicle("Coupe",person);game.actors.push(person,car);
});
const request=(extra={})=>({targetActorUuid:car.uuid,targetType:"vehicle",baseActorVersion:actorVersion(car),operationId:foundry.utils.randomID(),...extra});
const send=(payload,action="workshopSave",user=owner)=>resolveGmQuery({action,actorUuid:car.uuid,payload},{user});
const install=(presetKey,extra={})=>send(request({presetKey,...extra}),"installCataloguePreset");
const reconcile=(operationId,mode="check",user=owner)=>send({operationId,mode},"reconcileInstall",user);
const draft=()=>new BlueprintDraft({vehicle:car.toObject(),items:car.items.contents.map(i=>i.toObject()),baseActorVersion:actorVersion(car)});
const stock=(extra={})=>({stockId:"paid-1",body:"midsize",category:"armor",paid:true,facing:"front",layer:"plastic",armorType:"plastic",totalPoints:4,remainingPoints:4,...extra});

test("save and refit preserve damage, synchronize records, rebuild and start",async()=>{
  const b=draft();
  b.stage({presetKey:"gun",destinationId:"facing:rear"});
  assert.equal(b.validate().valid,true);
  const payload=b.payload("first-build"),first=await send(payload);
  assert.equal(first.status,"complete");assert.equal(first.resultingActorVersion,actorVersion(car));
  assert.equal(first.operationId,payload.operationId);assert.equal(first.messageId,"m1");
  assert.equal(car.items.length,2);assert.equal(car.items[0].system.mount,"rear");
  assert.equal(car.system.initialized,true);
  assert.match(cards[0].content,/Workshop changes saved for Coupe by Pat/);
  assert.match(cards[0].content,/Weight .*Spaces/);
  assert.equal((await send(payload)).messageId,"m1");assert.equal(cards.length,1);
  await assert.rejects(send({...payload,design:{plant:"car2"}}),/already used/);
  const s=car.system;
  Object.assign(s.armor.front,{max:10,value:6,metalMax:2,metal:1});
  Object.assign(s.armor.left,{max:10,value:6});
  Object.assign(s.armor.right,{max:10,value:10});
  const result=await send(request({design:{tire:"standard"},armor:{front:{max:20,metalMax:3},left:{max:4},right:{max:20}}}));
  assert.equal(result.status,"complete");
  assert.deepEqual(s.armor.front,{max:20,value:16,metalMax:3,metal:2});
  assert.equal(s.armor.left.value,0);assert.equal(s.armor.right.value,20);
  assert.equal(s.installedArmor.body.front.metal,3);assert.equal(s.installedTires.tire,"standard");
  assert.equal(s.installedPlant,s.design.plant);assert.equal(s.armorTypes.body,s.design.armorType);
  await command("build",car);token(car,0,0,0);canvas.scene=scene;await command("start");
  assert.equal(s.armor.front.value,16);
  await assert.rejects(send(request(),"workshopResetBuild",gm),/between encounters/);
  await assert.rejects(install("gun"),/between encounters/);
});

test("authenticated access, stale edits, locked structure, and GM reset",async()=>{
  await assert.rejects(send(request(),"workshopSave",observer),/edit access/);
  const stale=request();await send(request());await assert.rejects(send(stale),/record changed/);
  await assert.rejects(send(request({design:{body:"sedan"}})),/body/);
  await assert.rejects(send(request({design:{items:[]}})),/field/);
  await assert.rejects(send(request({armor:{front:{value:50}}})),/maxima/);
  await assert.rejects(send(request(),"workshopResetBuild"),/Only the GM/);
  policy="campaign-locked";await assert.rejects(install("gun"),/locked/);
  car.flags["ballistic-asphalt"].workshopOpen=true;
  await install("gun");
  car.system.service={ledger:{a:{delta:-20}},armorStock:[stock()]};
  const before=structuredClone(car.system.service);
  const plant=car.items.find(i=>i.system.kind==="plant");plant.system.gas={engine:"old",mods:["old"]};
  const answer=await send(request(),"workshopResetBuild",gm);
  assert.equal(answer.status,"complete");assert.equal(car.system.initialized,false);
  assert.equal(car.system.installedPlant,"");assert.equal(car.system.installedArmor.recorded,undefined);
  assert.equal(car.system.armorTypes.body,"");assert.equal(car.system.installedTires.tire,"");
  assert.deepEqual(plant.system.gas,{engine:"",mods:[]});assert.deepEqual(car.system.service,before);
  assert.equal((await send(request())).status,"complete");assert.equal(car.items.filter(i=>i.system.kind==="plant").length,1);
});

test("a reset permits first-build roll cages despite the retained power unit",async()=>{
  await command("build",car);
  assert.throws(()=>draft().stage({presetKey:"rollCage"}),/first build/);
  await send(request(),"workshopResetBuild",gm);
  const b=draft();
  b.stage({presetKey:"rollCage"});
  assert.deepEqual(b.proposedOptions.mountedSpaces,{});
  assert.equal((await send(b.payload("reset-cage"))).status,"complete");
  assert.equal(car.items.filter(item=>item.system.kind==="rollCage").length,1);
});

test("adding wheels to the same pickup leaves pre-existing empty and damaged slots alone",async()=>{
  car.system.design.body="pickup";
  await command("build",car);
  car.system.tires[0].value=2;
  car.system.tires.pop();
  assert.equal((await send(request({design:{wheels:6}}),"workshopSave",gm)).status,"complete");
  const tires=car.system.tires;
  assert.equal(tires.length,6);
  assert.equal(tires[0].value,2);
  assert.equal(tires[3].missing,true);
  for(const tire of tires.slice(4)){
    assert.equal(tire.missing,false);
    assert.equal(tire.value,tire.max);
    assert.ok(tire.max>0);
  }
});

test("a first Workshop build checks publication access for existing weapon covers",async()=>{
  await install("gun");
  car.items[0].system.weaponCover=true;
  const payload=request();
  await assert.rejects(send(payload),/Weapon concealment/);
  assert.ok(!car.system.initialized);
  assert.equal(receiptOf(car,payload.operationId),null);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  assert.equal((await send(payload)).status,"complete");
});

test("body review and save keep staged hardware on its staged weapon after existing Items",async()=>{
  await command("build",car);
  const b=draft();
  b.stage({presetKey:"gun"});
  b.stage({presetKey:"magazine",hostItemId:"draft-0"});
  const review=b.proposeBody("sedan");
  assert.ok(review.retained.includes("magazine"));
  b.accept();
  assert.equal(b.virtualItems.find(i=>i._id==="draft-0").system.magazines.length,1);
  const payload=b.payload("host-review");
  assert.equal((await send(payload,"workshopSave",gm)).status,"complete");
  const gun=car.items.find(i=>i.type==="weapon");
  assert.notEqual(gun.id,"draft-0");
  assert.equal(gun.system.magazines.length,1);
  assert.equal(payload.installs[1].hostItemId,"draft-0");
});

const cycle={body:"cycleHeavy",plant:"cycle3",tire:"standard",wheels:2};
for(const interrupted of [false,true])test("body change resizes counters "+(interrupted?"during recovery":"on save"),async()=>{
  await command("build",car);
  const placed=token(car,100,100,0),update=placed.update;
  placed.texture={src:artwork("midsize")};
  car.prototypeToken.texture={src:"custom.png"};
  const b=draft();
  b.proposeBody(cycle.body,cycle);b.accept();
  for(const face of ["front","rear"])b.setArmor("armor",face,{max:5});
  const payload=b.payload("resize-cycle");
  if(interrupted)placed.update=async()=>null;
  let result=await send(payload,"workshopSave",gm);
  assert.equal(car.prototypeToken.height,0.5);
  assert.equal(car.prototypeToken.texture.src,"custom.png");
  if(interrupted){
    assert.equal(result.status,"partial");
    assert.equal(placed.height,1);
    placed.update=update;
    result=await reconcile(payload.operationId,"finish",gm);
  }
  assert.equal(result.status,"complete");
  assert.equal(placed.height,0.5);
  assert.equal(placed.texture.src,artwork(cycle.body));
  assert.equal(placed.y,125);
  assert.equal((await send(payload,"workshopSave",gm)).messageId,result.messageId);
  assert.equal(placed.y,125);
});

test("quick installs respect a detached sidecar in drop projections and live performance",async()=>{
  Object.assign(car.system.design,cycle,{sidecar:"heavySidecar",sidecarSide:"right",sidecarSuspension:"improved",sidecarArmorType:"plastic"});
  for(const [face,cell] of Object.entries(car.system.armor))cell.value=cell.max=["front","rear"].includes(face)?5:0;
  await command("build",car);
  car.system.sidecar.attached=false;
  assert.equal(proposedOptions(car.system,[],{save:false}).sidecarAttached,false);
  assert.equal(draft().proposedOptions.sidecarAttached,true);
  assert.equal((await install("gun")).status,"complete");
  const live=designFor(car),attached=designFor(car,undefined,{sidecarAttached:true});
  assert.equal(car.system.sidecar.attached,false);
  assert.notEqual(live.handlingClass,attached.handlingClass);
  assert.equal(car.system.handlingClass,live.handlingClass);
  assert.equal(car.system.topSpeed,live.topSpeed);
});

test("clearing the rear axle override clears both the saved design and the tire lock",async()=>{
  car.system.design.rearTires={tire:"standard",steelbelt:true};
  await command("build",car);
  assert.equal(car.system.installedTires.rearTires.tire,"standard");
  const result=await send(request({design:{rearTires:{}}}));
  assert.equal(result.status,"complete");
  assert.equal(car.system.design.rearTires.tire,"");
  assert.equal(car.system.design.rearTires.steelbelt,false);
  assert.deepEqual(car.system.installedTires.rearTires,{});
  await command("build",car);
});

test("a first build can lock the Workshop without losing its answer",async()=>{
  policy="campaign-locked";
  const payload=request(),first=await send(payload);
  assert.equal((await send(payload)).messageId,first.messageId);
  assert.equal((await reconcile(payload.operationId)).resultingActorVersion,first.resultingActorVersion);
  await assert.rejects(send(request()),/locked/);
  await assert.rejects(send(payload,"workshopSave",observer),/edit access/);
  assert.equal(cards.length,1);
});

test("only GM writes may change Workshop flags, and encounter admission relocks an unlock",async()=>{
  for(const patch of [{"flags.ballistic-asphalt.workshopOpen":true},{flags:{"ballistic-asphalt":{operations:{fake:1}}}},
    {"flags.==ballistic-asphalt":{}},{"flags.==ballistic-asphalt":{x:1}},{"-=flags":null}]){
    assert.match(vehicleUpdateRefusal(car,patch,owner),/Only the GM/);
    assert.equal(vehicleUpdateRefusal(car,patch,gm),null);
  }
  assert.equal(vehicleUpdateRefusal(car,{"flags.other.test":1},owner),null);
  await command("build",car);car.flags={"ballistic-asphalt":{workshopOpen:true}};
  canvas.scene=scene;await assert.rejects(command("start"),/Place at least/);
  assert.equal(car.flags["ballistic-asphalt"].workshopOpen,true);
  token(car,0,0,0);canvas.scene=scene;await command("start");
  assert.equal(car.flags["ballistic-asphalt"].workshopOpen,false);
});

test("a changed engine, its modifications and the actor locks survive a rebuild",async()=>{
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"||get(scope,key);
  await command("build",car);
  await car.createEmbeddedDocuments("Item",[fuelTankPart("light",10)]);
  const payload=request({design:{plant:"gas200",engineMods:["headers"]}});
  assert.equal((await send(payload)).status,"complete");
  const plant=car.items.find(item=>item.system.kind==="plant");
  assert.equal(car.system.installedPlant,"gas200");
  assert.equal(plant.system.gas.engine,"gas200");assert.deepEqual(plant.system.gas.mods,["headers"]);
  await command("build",car);assert.deepEqual(plant.system.gas.mods,["headers"]);
});

test("a variant is resolved from its own catalogue group under world publication settings",async()=>{
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key.startsWith("publication-")||get(scope,key);
  const result=await install("gun",{variant:"gunIncendiary",destinationId:"facing:left"});
  assert.equal(result.status,"complete");assert.equal(car.items[0].system.mount,"left");
  assert.equal(car.items[0].flags["ballistic-asphalt"].ammunition.weapon,"gun");
});

test("the real catalogue queue chains versions across stale client broadcasts and supports host hardware",async()=>{
  await command("build",car);
  const stale=actorVersion(car),sent=[],answers=[];
  const queue=new WorkshopCoordinator({resolve:()=>car,version:()=>stale,send:async(action,uuid,payload)=>{
    sent.push(payload);const response=await requestGmQueryResult(action,uuid,payload);
    answers.push(response.result);return response;
  }});
  const put=dest=>queue.install(car.uuid,{targetType:"vehicle",presetKey:"gun",destinationId:dest});
  const entries=await Promise.all([put("facing:front"),put("facing:rear")]);
  assert.deepEqual(entries.map(e=>e.status),["complete","complete"],JSON.stringify(answers));
  assert.equal(sent[1].baseActorVersion,answers[0].resultingActorVersion);
  assert.notEqual(sent[1].baseActorVersion,stale);assert.equal(answers[1].resultingActorVersion,actorVersion(car));
  assert.equal(cards.length,2);
  const gun=car.items.find(i=>i.type==="weapon");
  await install("magazine",{hostItemId:gun.id,destinationId:"host"});
  assert.equal(gun.system.magazines.length,1);
  await assert.rejects(install("gun",{hostItemId:"missing"}),/host weapon/);
  await assert.rejects(install("magazine"),/host weapon/);
  await assert.rejects(install("gun",{destinationId:"facing:invented"}),/destination/);
  await assert.rejects(install("gun",{variant:"laser"}),/variant/);
});

test("reserve outstanding batches together, never count already installed points twice",async()=>{
  await command("build",car);
  const s=car.system,base=designFor(car);
  const free=Math.floor((base.maxLoad-base.weight)/BODIES.midsize[6]);
  assert.ok(free>2);
  s.service={armorStock:[stock({remainingPoints:free-1,totalPoints:free+5}),stock({stockId:"paid-2",remainingPoints:1})]};
  const version=actorVersion(car);
  await assert.rejects(send(request({armor:{front:{max:21}}})),/weight|load|heavy/i);
  await assert.rejects(install("gun"),/weight|load|heavy/i);
  assert.equal(actorVersion(car),version);
  assert.equal((await send(request({armor:{front:{max:19}}}))).status,"complete");
  await assert.rejects(send(request({design:{armorType:"fireproof"}})),/material/);
  await assert.rejects(send(request({design:{body:"sedan"}}),"workshopSave",gm),/stock.*body/);
  s.service.armorStock=[stock({layer:"metal",armorType:"metal"})];
  await assert.rejects(send(request({design:{metalFinish:"reflective"}})),/finish/);
  s.service.armorStock=[stock({section:"sidecar",frame:"light"})];
  await assert.rejects(send(request()),/sidecar/);
  s.service.armorStock=[stock({section:"bedBox"})];
  await assert.rejects(send(request()),/armored box/);
});

test("GM correction is previewed, version-bound, confirmed, and affects only the selected stock",async()=>{
  const other=stock({stockId:"other"});
  const service=car.system.service={armorStock:[stock(),other],ledger:{a:{delta:-15}},log:[{txId:"a"}],salvaged:[{name:"spare"}]};
  const clear=(data,user=gm)=>send({stock:"paid-1",...data},"clearPendingPaidArmor",user);
  await assert.rejects(clear({},owner),/Only the GM/);
  const {preview}=await clear({});
  assert.deepEqual(preview.entry,stock());assert.equal(service.armorStock.length,2);
  service.armorStock[0].remainingPoints--;
  await assert.rejects(clear(request({confirm:true,baseActorVersion:preview.baseActorVersion})),/record changed/);
  const req=request({confirm:true,baseActorVersion:(await clear({})).preview.baseActorVersion});
  const result=await clear(req);assert.equal(result.status,"complete");
  assert.equal((await clear(req)).repeated,true);
  assert.deepEqual(service,{armorStock:[other],ledger:{a:{delta:-15}},log:[{txId:"a"}],salvaged:[{name:"spare"}]});
});

// Simulate losing the GM page immediately after a durable write. Leave its continuation
// suspended, then resolve a new authenticated query from only what reached the documents.
async function stopAfter(write,payload) {
  let count=0;
  const stopped=Promise.withResolvers(),restore=[];
  for(const [target,key] of [[car,"update"],[car,"createEmbeddedDocuments"],[ChatMessage,"create"]]){
    const original=target[key];
    restore.push(()=>{target[key]=original;});
    target[key]=async function(...args){
      const value=await original.apply(this,args);
      if(++count!==write)return value;
      stopped.resolve();return new Promise(()=>{});
    };
  }
  try{
    await Promise.race([stopped.promise,vehicleWorkshop(car,"workshopSave",payload,{active:false},owner,{designFor})
      .then(()=>assert.fail("The expected write did not run."))]);
  }finally{restore.forEach(fn=>fn());}
}
for(const write of [1,2,3,4,5,6])test("interruption after Workshop write "+write,async()=>{
  const payload=request({installs:[{presetKey:"gun"}]}),id=payload.operationId;
  await stopAfter(write,payload);
  const receipt=receiptOf(car,id);
  assert.equal(receipt.requester,owner.id);assert.equal(receipt.baseActorVersion,payload.baseActorVersion);
  if(write===1){
    assert.equal((await send(payload)).status,"failed");assert.equal(car.items.length,0);assert.equal(cards.length,0);
    return;
  }
  if(write===2){
    assert.ok(blockingReceipt(car));
    assert.equal((await send(payload)).status,"partial");
    assert.equal((await reconcile(id)).outcome,"recovery-required");
    await assert.rejects(command("build",car),/partly saved/);
    await assert.rejects(install("gun"),/partly saved/);
    token(car,0,0,0);canvas.scene=scene;
    await assert.rejects(command("start"),/partly saved/);
    assert.equal((await reconcile(id,"finish")).status,"complete");
  }
  const result=await send(payload);
  assert.equal(result.status,"complete");assert.equal(result.resultingActorVersion,actorVersion(car));
  assert.equal(car.items.length,2);assert.equal(car.system.initialized,true);
  assert.equal(cards.filter(c=>c.flags["ballistic-asphalt"].status==="complete").length,1);
  assert.equal((await reconcile(id)).messageId,result.messageId);
});

test("the GM can finish an owner's refit without replacing the original structural record",async()=>{
  await command("build",car);
  const original=structuredClone(car.system.originalConstruction);
  const payload=request({armor:{front:{max:21}},installs:[{presetKey:"gun"}]});
  await stopAfter(2,payload);
  assert.ok(blockingReceipt(car));
  const result=await reconcile(payload.operationId,"finish",gm);
  assert.equal(result.status,"complete");assert.equal(car.system.armor.front.max,21);
  assert.deepEqual(car.system.originalConstruction,original);
  assert.equal(car.items.filter(item=>item.type==="weapon").length,1);
});

test("a change while opening the receipt refuses it without blocking the next request",async()=>{
  const update=car.update,payload=request({armor:{front:{max:24}}});
  car.update=async function(...args){
    const saved=await update.apply(this,args);
    this.system.armor.front.max=18;this.update=update;
    return saved;
  };
  const result=await send(payload);
  assert.equal(result.status,"failed");assert.equal(receiptOf(car,payload.operationId).status,"refused");
  assert.equal(blockingReceipt(car),null);assert.equal(car.items.length,0);
  assert.equal(car.system.armor.front.max,18);
});

test("finish checks the live build and refuses to overwrite intervening changes",async()=>{
  const payload=request({installs:[{presetKey:"gun"}]});
  await stopAfter(2,payload);car.system.notes="new note";
  await assert.rejects(reconcile(payload.operationId,"finish"),/record changed/);
  await assert.rejects(reconcile(payload.operationId,"accept"),/Only the GM/);
  assert.equal((await reconcile(payload.operationId,"accept",gm)).outcome,"accepted");
  assert.equal(car.system.notes,"new note");assert.equal(blockingReceipt(car),null);
});

test("draft review, cancel, undo and discard preserve the source and transaction",()=>{
  const b=draft(),before=actorVersion(car);
  b.editDesign({budget:50000});b.stage({presetKey:"gun",destinationId:"facing:rear"});
  const snapshot=b.changes;
  assert.deepEqual(b.validate(),construction(b.proposedOptions));
  const review=b.proposeBody("cycleHeavy");
  assert.ok(review.remapped.length);assert.ok(review.removed.length);assert.ok(review.retained.length);
  assert.ok(Array.isArray(review.unresolved));b.cancel();assert.deepEqual(b.changes,snapshot);
  b.proposeBody("cycleHeavy");b.accept();assert.equal(b.system.design.body,"cycleHeavy");
  b.undo();assert.deepEqual(b.changes,snapshot);b.undo();assert.equal(b.virtualItems.length,0);
  b.discard();assert.equal(b.dirty,false);assert.equal(b.system.design.budget,0);assert.equal(actorVersion(car),before);
});

test("every body has an editable schematic and a separate public exterior",()=>{
  let offered=0;
  for(const body of Object.keys(BODIES)){
    const vehicle={system:{design:{body}}};
    const vm=buildVehicleSchematicVM({vehicle,mode:"edit"}),outside=buildPublicVehicleVM({vehicle});
    assert.equal(vm.body,body);assert.equal(outside.body,body);assert.ok(vm.pools.length);
    assert.equal(outside.view,"public-exterior");assert.equal(outside.pools,undefined);
    if(vm.interiorOrderOffered)offered++;
  }
  assert.equal(Object.keys(BODIES).length,67);assert.equal(offered,45);
});
