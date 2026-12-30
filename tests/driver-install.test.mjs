// SPDX-License-Identifier: GPL-3.0-only
// Catalogue installs on a Driver: receipts, interruption, lost answers and the encounter lock (spec §4.3, §6.3; #965).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,token,command,gm,owner,observer,scene,saveAsFoundry} from "./support/gameplay-fixture.mjs";
import {execute,requestGmQueryReport,requestGmQueryResult,resolveGmQuery,startEncounterAdmission} from "../module/services/gameplay.mjs";
import {RECEIPTS_KEPT,actorVersion,blockingReceipt,receiptOf,receiptsOf} from "../module/services/operation-receipts.mjs";
import {canStartWorn} from "../module/rules/worn-gear.mjs";
import {personalCarryLimit} from "../module/rules/personal-armor.mjs";
import {carriedGE} from "../module/rules/personal-equipment.mjs";
import {driverInstallLoad} from "../module/services/driver-install.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";

let cards,ids,notices;
beforeEach(()=>{
  resetGameplay();cards=[];ids=0;notices=[];owner.name="Pat";
  ui.notifications.warn=text=>notices.push(text);
  foundry.utils.randomID=(length=16)=>`id${String(++ids).padStart(length-2,"0")}`;
  game.messages={get:id=>cards.find(card=>card.id===id)??null};
  globalThis.ChatMessage={create:async data=>{const card={id:`m${cards.length+1}`,...structuredClone(data),getFlag(scope,key){return this.flags?.[scope]?.[key];}};cards.push(card);return card;}};
});
const person=(name="Walker")=>{const p=driver(name);p.system.wornArmor="";p.system.bodyArmorType="legacy";game.actors.push(p);return p;};
let ops=0;
const request=(p,presetKey,destinationId="carried",extra={})=>({targetActorUuid:p.uuid,targetType:"driver",operationId:`operation-${++ops}`,baseActorVersion:actorVersion(p),presetKey,destinationId,...extra});
const send=(p,payload,user=owner)=>resolveGmQuery({action:"installCataloguePreset",actorUuid:p.uuid,payload},{user});
const reconcile=(p,operationId,mode,user=owner)=>resolveGmQuery({action:"reconcileInstall",actorUuid:p.uuid,payload:{operationId,mode}},{user});

test("carried and worn installs save the item, answer with the next version and post one public card",async()=>{
  const p=person(),first=await send(p,request(p,"smg"));
  assert.equal(first.status,"complete");assert.equal(first.resultingActorVersion,actorVersion(p));
  assert.equal(p.items.length,1);assert.equal(p.items[0].name,PERSONAL_PRESETS.smg.name);
  assert.equal(cards.length,1);assert.equal(first.messageId,"m1");
  assert.match(cards[0].content,/Equipment installed for Walker by Pat/);assert.match(cards[0].content,/Submachine gun, carried/);
  const worn=await send(p,{...request(p,"bodyArmor","worn"),baseActorVersion:first.resultingActorVersion});
  assert.equal(worn.status,"complete");assert.equal(p.system.wornArmor,p.items[1].id);assert.equal(p.system.bodyArmor.value,PERSONAL_PRESETS.bodyArmor.system.durability.value);
});

test("every item the Catalogue offers as worn can be worn, and nothing else",async()=>{
  for(const id of ["compendium-2e-1990","catalog-from-hell-1992","catalog-2038-1988"]){const get=game.settings.get;game.settings.get=(scope,key)=>key===`publication-${id}`||String(key).includes(id)?true:get(scope,key);}
  let tried=0;
  for(const [key,preset] of Object.entries(PERSONAL_PRESETS)) {
    const p=person(),payload=request(p,key,"worn");
    if(!canStartWorn(preset.system)){await assert.rejects(send(p,payload),/carried, not worn|isn't available|not available|Allow|allow/i,key);continue;}
    let result;try{result=await send(p,payload);}catch(error){assert.match(error.message,/publication|allow/i,`${key}: ${error.message}`);continue;}
    tried++;const item=p.items[0];assert.equal(result.status,"complete",key);
    assert.ok(p.system.wornArmor===item.id||p.system.wornFireSuit===item.id||item.system.wearMode==="worn",key);
  }
  assert.ok(tried>=9,`${tried} kinds worn`);
});

test("the receipt is saved before the first change, on the Driver, with the requester and version it expects",async()=>{
  const p=person(),payload=request(p,"bodyArmor","worn"),base=payload.baseActorVersion,create=p.createEmbeddedDocuments;let seen;
  p.createEmbeddedDocuments=async function(...args){seen=structuredClone(receiptOf(this,payload.operationId));return create.apply(this,args);};
  await send(p,payload);
  assert.equal(seen.status,"applying");assert.equal(seen.requester,"owner");assert.equal(seen.baseActorVersion,base);assert.equal(seen.targetActorUuid,p.uuid);
  assert.deepEqual(seen.steps.map(step=>step.kind),["create","update"]);
  const kept=receiptOf(p,payload.operationId);assert.equal(kept.status,"complete");assert.equal(kept.steps[0].items,undefined);
  // Not saved, nothing starts.
  const q=person("Q"),update=q.update;q.update=async()=>undefined;
  await assert.rejects(send(q,request(q,"smg")),/could not be saved.*nothing changed/);assert.equal(q.items.length,0);q.update=update;
});

test("a repeated request returns its first answer and changes nothing; its id can't be used for another change",async()=>{
  const p=person(),payload=request(p,"smg"),first=await send(p,payload),again=await send(p,payload);
  assert.equal(again.status,"complete");assert.equal(again.resultingActorVersion,first.resultingActorVersion);assert.equal(again.repeated,true);
  assert.equal(p.items.length,1);assert.equal(cards.length,1);
  await assert.rejects(send(p,{...payload,presetKey:"rifle"}),/already used for a different change/);
});

test("a change made elsewhere since the Catalogue read the Driver stops the install",async()=>{
  const p=person(),payload=request(p,"smg");p.system.notes="edited";
  await assert.rejects(send(p,payload),/changed since this request was prepared/);assert.equal(p.items.length,0);assert.equal(receiptsOf(p).length,0);
  const renamed=request(p,"smg");p.folder="other";p.flags={module:{x:1}};assert.equal(renamed.baseActorVersion,actorVersion(p),"folders and other modules' flags are no part of it");
});

// The GM's page stops after a given write: the promise never settles there, so the receipt stays as saved.
async function interrupted(p,payload,afterCreate) {
  const update=p.update,create=p.createEmbeddedDocuments,stop=()=>{throw new Error("page closed");};
  const {installDriverPreset}=await import("../module/services/driver-install.mjs");
  let dead=false;
  p.update=async function(change,...rest){if(dead||Object.keys(change).some(key=>key.startsWith("system.")))return stop();return update.call(this,change,...rest);};
  p.createEmbeddedDocuments=async function(...args){if(!afterCreate){dead=true;return stop();}const made=await create.apply(this,args);dead=true;return made;};
  await installDriverPreset(p,payload,{active:false},owner,{}).catch(()=>{});
  p.update=update;p.createEmbeddedDocuments=create;
}

test("interrupted between the two writes: nothing is repeated, other work is blocked, and Finish applies only the rest",async()=>{
  const p=person();p.system.bodyArmor={value:4,max:6};
  const payload=request(p,"improvedArmor","worn");await interrupted(p,payload,true);
  assert.equal(p.items.length,2,"the new armor and the older record's own item");assert.equal(p.system.wornArmor,"");
  assert.equal(receiptOf(p,payload.operationId).status,"applying");
  // A repeat reports it as unfinished.
  const repeated=await send(p,payload);assert.equal(repeated.status,"partial");assert.match(repeated.text,/Recovery required/);assert.equal(p.items.length,2);
  await assert.rejects(send(p,request(p,"smg")),/only partly saved/);
  await assert.rejects(execute({action:"setupPersonal",actorUuid:p.uuid,payload:{preset:"smg"}},owner),/only partly saved/);
  await assert.rejects(resolveGmQuery({action:"deployOwnedToken",actorUuid:p.uuid,payload:{}},{user:owner}),/only partly saved/);
  p.system.onFoot=true;token(p,100,100,0);canvas.scene=scene;
  assert.equal(startEncounterAdmission({scene}).ok,false);await assert.rejects(command("start"),/only partly saved/);
  // Checking changes nothing.
  assert.equal((await reconcile(p,payload.operationId,"check")).outcome,"recovery-required");assert.equal(p.system.wornArmor,"");
  await assert.rejects(reconcile(p,payload.operationId,"finish",observer),/edit access/);
  const finished=await reconcile(p,payload.operationId,"finish");
  assert.equal(finished.status,"complete");assert.equal(p.items.length,2);
  const armor=p.items.find(item=>item.name===PERSONAL_PRESETS.improvedArmor.name),old=p.items.find(item=>item!==armor);
  assert.equal(p.system.wornArmor,armor.id);assert.deepEqual(old.system.durability,{value:4,max:6});
  assert.equal(blockingReceipt(p),null);assert.equal((await send(p,payload)).status,"complete");
});

test("interrupted before anything or after everything: the records settle it without help",async()=>{
  const p=person(),before=request(p,"bodyArmor","worn");await interrupted(p,before,false);
  assert.equal(p.items.length,0);
  const next=await send(p,request(p,"smg"));assert.equal(next.status,"complete");
  assert.equal(receiptOf(p,before.operationId).status,"refused");assert.equal((await send(p,before)).status,"failed");
  // One write, then the page stopped: all of it is saved.
  const carried=request(p,"rifle");await interrupted(p,carried,true);
  assert.equal(receiptOf(p,carried.operationId).status,"applying");
  const answer=await send(p,carried);assert.equal(answer.status,"complete");assert.equal(answer.resultingActorVersion,actorVersion(p));
  assert.equal(p.items.filter(item=>item.name===PERSONAL_PRESETS.rifle.name).length,1);
});

test("an install that finished without closing its receipt is closed before a later change can blur it",async()=>{
  const p=person(),payload=request(p,"bodyArmor","worn"),update=p.update;
  // Every write is saved but the last one, which would close the receipt.
  p.update=async function(change,...rest){if(Object.values(change).some(value=>value?.value?.status==="complete"))throw new Error("page closed");return update.call(this,change,...rest);};
  await send(p,payload);assert.equal(receiptOf(p,payload.operationId).status,"applying");assert.equal(p.system.wornArmor,p.items[0].id);
  await assert.rejects(execute({action:"wearPersonalArmor",actorUuid:p.uuid,payload:{itemId:""}},owner),/could not be closed/);assert.equal(p.system.wornArmor,p.items[0].id);
  p.update=update;await execute({action:"wearPersonalArmor",actorUuid:p.uuid,payload:{itemId:""}},owner);
  assert.equal(p.system.wornArmor,"");assert.equal(receiptOf(p,payload.operationId).status,"complete");assert.equal(blockingReceipt(p),null);
});

test("a request sent twice keeps its one public card, partly saved or complete",async()=>{
  const p=person(),payload=request(p,"smg");
  const first=await requestGmQueryResult("installCataloguePreset",p.uuid,payload),again=await requestGmQueryResult("installCataloguePreset",p.uuid,payload);
  assert.equal(cards.length,1);assert.equal(again.status,"complete");assert.equal(again.message,first.message);
  const worn=request(p,"bodyArmor","worn"),update=p.update;
  p.update=async function(change,...rest){if("system.wornArmor" in change)throw new Error("no");return update.call(this,change,...rest);};
  await requestGmQueryResult("installCataloguePreset",p.uuid,worn);p.update=update;assert.equal(cards.length,2);
  assert.equal((await requestGmQueryResult("installCataloguePreset",p.uuid,worn)).status,"partial");
  await requestGmQueryResult("reconcileInstall",p.uuid,{operationId:worn.operationId,mode:"check"});assert.equal(cards.length,2);
  await requestGmQueryResult("reconcileInstall",p.uuid,{operationId:worn.operationId,mode:"finish"});assert.equal(cards.length,3,"finishing it is news");
  await requestGmQueryResult("installCataloguePreset",p.uuid,worn);assert.equal(cards.length,3);
});

test("a vehicle is not placed, nor a seat given, with a Driver whose change is half saved",async()=>{
  const p=person(),q=person("Other"),car=vehicle("Car",p),spare=vehicle("Spare",q);game.actors.push(car,spare);
  await interrupted(p,request(p,"bodyArmor","worn"),true);
  await assert.rejects(resolveGmQuery({action:"deployOwnedToken",actorUuid:car.uuid,payload:{}},{user:owner}),/Walker: an earlier change/);
  await assert.rejects(execute({action:"crew",actorUuid:spare.uuid,payload:{person:p.id,role:"gunner"}},owner),/Walker: an earlier change/);
});

test("a second write that is refused reports partial; the GM may accept the record as it is",async()=>{
  const p=person(),payload=request(p,"bodyArmor","worn"),update=p.update;
  p.update=async function(change,...rest){if("system.wornArmor" in change)throw new Error("secret hook detail");return update.call(this,change,...rest);};
  const result=await send(p,payload);p.update=update;
  assert.equal(result.status,"partial");assert.doesNotMatch(result.text,/secret/);assert.equal(result.failure,undefined);assert.match(notices.join(),/secret hook detail/);
  assert.match(cards.at(-1).content,/Recovery required/);assert.doesNotMatch(cards.at(-1).content,/secret/);
  await assert.rejects(reconcile(p,payload.operationId,"accept"),/Only the GM/);
  const accepted=await reconcile(p,payload.operationId,"accept",gm);assert.equal(accepted.outcome,"accepted");
  assert.equal(p.items.length,1);assert.equal(p.system.wornArmor,"");assert.equal((await send(p,request(p,"smg"))).status,"complete");
});

test("a record changed after the interruption is not written over",async()=>{
  const p=person(),payload=request(p,"bodyArmor","worn");await interrupted(p,payload,true);
  p.system.bodyArmor={value:2,max:2};
  await assert.rejects(reconcile(p,payload.operationId,"finish"),/can no longer be finished/);assert.deepEqual(p.system.bodyArmor,{value:2,max:2});
});

test("refusals save nothing: encounter, ownership, destination, load, option and target",async()=>{
  const p=person(),load=person("Loaded");
  await assert.rejects(send(p,request(p,"smg"),observer),/Requires edit access/);
  await assert.rejects(send(p,request(p,"smg","worn")),/carried, not worn/);
  await assert.rejects(send(p,request(p,"smg","trunk")),/carried or worn/);
  await assert.rejects(send(p,request(p,"missing")),/listed in the Catalogue/);
  await assert.rejects(send(p,request(p,"smg","carried",{variant:"bodyArmor"})),/variant of this equipment/);
  await assert.rejects(send(p,request(p,"smg","carried",{targetType:"vehicle"})),/Choose a Driver/);
  await assert.rejects(send(p,{...request(p,"smg"),operationId:"a.b"}),/operation id/);
  await assert.rejects(send(p,{...request(p,"smg"),baseActorVersion:undefined}),/Refresh the Catalogue/);
  for(let i=0;i<3;i++)await send(load,request(load,"smg"));
  await assert.rejects(send(load,request(load,"smg")),/carrying limit/);assert.equal(load.items.length,3);
  const q=person("Q"),car=vehicle("Car",q);game.actors.push(car);await command("build",car);token(car,0,0,0);canvas.scene=scene;await command("start");
  await assert.rejects(send(p,request(p,"smg")),/between encounters/);
  assert.equal(p.items.length,0);assert.equal(receiptsOf(p).length,0);
});

test("grenade options are kept in the request's identity",async()=>{
  const p=person(),payload=request(p,"smokeGrenade","carried",{options:{grenadeFuse:"impact"}});await send(p,payload);
  assert.equal(p.items[0].system.grenadeFuse,"impact");
  await assert.rejects(send(p,{...payload,options:{}}),/different change/);
});

test("finished receipts are kept up to a limit, and a duplicated Driver's copies are ignored",async()=>{
  const p=person(),first=request(p,"tintedGoggles");
  const settings=game.settings.get;game.settings.get=(scope,key)=>/compendium/i.test(key)?true:settings(scope,key);
  await send(p,request(p,"powerPack"));const copy=driver("Copy");saveAsFoundry(copy,{flags:structuredClone(p.flags)});assert.equal(receiptsOf(copy).length,0);
  for(let i=0;i<RECEIPTS_KEPT+3;i++){await send(p,request(p,"inertGrenade"));await p.deleteEmbeddedDocuments("Item",[p.items.at(-1).id]);}
  assert.equal(receiptsOf(p).length,RECEIPTS_KEPT);assert.ok(first);
});

// --- The requester's side ----------------------------------------------------------------------------------------------------
test("the query wrapper returns the answer with its card, and tells no answer from a refusal",async()=>{
  const p=person(),errors=[];ui.notifications.error=text=>errors.push(text);
  const ok=await requestGmQueryResult("installCataloguePreset",p.uuid,request(p,"smg"));
  assert.equal(ok.status,"complete");assert.equal(ok.result.resultingActorVersion,actorVersion(p));assert.equal(ok.message,cards[0]);assert.equal(cards.length,1,"the GM's card is the only one");
  const refused=await requestGmQueryResult("installCataloguePreset",p.uuid,request(p,"smg","worn"));
  assert.equal(refused.status,"failed");assert.match(refused.result.text,/carried, not worn/);assert.equal(refused.message.flags["ballistic-asphalt"].status,"failed");assert.equal(errors.length,1);
  game.user=owner;
  try{
    gm.query=async()=>{throw new Error("The query operation has timed out");};
    const lost=await requestGmQueryResult("installCataloguePreset",p.uuid,request(p,"smg"));
    assert.equal(lost.status,"unconfirmed");assert.match(lost.result.text,/may still be done/);
    // The card keeps its answer even when it cannot be posted.
    gm.query=async()=>({status:"complete",text:"Done.",resultingActorVersion:"av1:x"});
    globalThis.ChatMessage.create=async()=>{throw new Error("chat is down");};
    const unposted=await requestGmQueryResult("installCataloguePreset",p.uuid,request(p,"smg"));
    assert.equal(unposted.result.resultingActorVersion,"av1:x");assert.equal(unposted.message,null);
    await assert.rejects(requestGmQueryReport("installCataloguePreset",p.uuid,request(p,"smg")),/chat is down/);
  }finally{game.user=gm;delete gm.query;}
});

test("the load shown before adding is the load after it, carried or worn, or the same refusal",async()=>{
  let compared=0;
  for(const [key,preset] of Object.entries(PERSONAL_PRESETS))for(const destination of ["carried",...(canStartWorn(preset.system)?["worn"]:[])]) {
    const p=person();let shown,refusal;
    try{shown=driverInstallLoad(p,{key,destination});}catch(error){refusal=error.message;}
    if(refusal){await assert.rejects(send(p,request(p,key,destination)),error=>{assert.equal(error.message,refusal);return true;},key);continue;}
    assert.equal((await send(p,request(p,key,destination))).status,"complete",key);
    const limit=personalCarryLimit(p.system);assert.deepEqual({after:shown.after,limit:shown.limit},{after:carriedGE(p.items.contents,limit),limit},`${key}, ${destination}`);compared++;
  }
  assert.ok(compared>50);
  const p=person();assert.equal(driverInstallLoad(p,{key:"backpack",destination:"worn"}).after,0);assert.equal(driverInstallLoad(p,{key:"backpack"}).after,5);
});
