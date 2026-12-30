// SPDX-License-Identifier: GPL-3.0-only
// Vehicle Workshop commands are dispatched on the authenticated GM queue.
import {effectiveWorkshopAccess,WORKSHOP_POLICY_SETTING} from "./workshop-access.mjs";
import {actorVersion,clearForChange,proposalDigest,receiptOf,reconcileOperation,recordReceiptMessage,runOperation,stepApplied,VERSION_CHANGED} from "./operation-receipts.mjs";
import {assertPaidArmorReserved} from "./purchases.mjs";
import {worldPublications} from "./publications.mjs";
import {worldRuleset} from "./ruleset.mjs";
import {lowTechCampaignOn} from "./low-tech-campaign.mjs";
import {failureText,gmNotice} from "./gm-notice.mjs";
import {buildRecords,checkBuildSources,resetRecords,workshopDesign} from "./workshop-build.mjs";
import {draftItemId,proposedArmor,resolveDraftHost,stageVehiclePreset,workshopSidecarAttached} from "../sheets/blueprint-draft.mjs";
import {workshopChangesCard} from "./chat-cards.mjs";

const ID="ballistic-asphalt";
export const WORKSHOP_ACTIONS=["workshopSave","workshopResetBuild","clearPendingPaidArmor"];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const source=item=>item.toObject?.()??item;
const idOf=item=>item._id??item.id;
const freshId=()=>foundry.utils.randomID();
const isRecord=value=>value&&typeof value==="object"&&!Array.isArray(value);

// A GM unlock lasts until the next encounter. Close fully settled receipts before
// encounter setup changes the records a reconnecting client would compare them with.
export async function startWithWorkshop(candidates,start) {
  for(const actor of candidates)if(actor.type==="vehicle")await clearForChange(actor);
  const result=await start();
  for(const actor of new Set([...game.actors,...candidates])){
    if(actor.type==="vehicle"&&actor.flags?.[ID]?.workshopOpen===true){
      // The encounter is already active, so edits are locked even if clearing a flag fails.
      try{await actor.update({["flags."+ID+".workshopOpen"]:false});}
      catch(error){console.warn("Ballistic Asphalt Workshop relock",error);}
      if(actor.flags?.[ID]?.workshopOpen===true)gmNotice("Encounter started. Relock the Workshop on "+actor.name+" before ending it.");
    }
  }
  return result;
}

function accessFor(actor,user,state,action,{readOnly=false}={}) {
  if(actor?.type!=="vehicle")throw new Error("Choose a vehicle.");
  const access=effectiveWorkshopAccess({policy:game.settings.get(ID,WORKSHOP_POLICY_SETTING),
    initialized:actor.system.initialized,encounterActive:state.active,role:user,
    ownership:actor.testUserPermission(user,"OWNER")?"OWNER":null,workshopOpenFlag:actor.flags?.[ID]?.workshopOpen});
  if(!access.allowed&&!(readOnly&&actor.testUserPermission(user,"OWNER")))throw new Error(access.reason);
  if(["workshopResetBuild","clearPendingPaidArmor"].includes(action)&&!access.canResetBuild)
    throw new Error("Only the GM can reset a build or clear a pending paid armor record.");
  return access;
}

// A correction names exactly one entry. The version returned by preview binds confirmation to
// what was displayed, even if another mechanic installed a batch while the dialog was open.
export function pendingPaidArmorPreview(actor,stockId) {
  const stock=actor.system.service?.armorStock??[];
  const matches=stock.filter(entry=>entry?.stockId===stockId);
  if(typeof stockId!=="string"||!stockId||matches.length!==1)throw new Error("Choose one pending paid armor record.");
  return {title:"Clear Pending Paid Armor Record",stock:stockId,entry:structuredClone(matches[0]),baseActorVersion:actorVersion(actor)};
}

const replaceKeys=new Set(["installedArmor","sidecar","originalGear","installedTires.rearTires","design.skirts","originalConstruction.skirts"]);
function changedFields(before,patch,prefix="") {
  const fields=[];
  for(const [key,after] of Object.entries(patch)){
    const path=prefix+key,prior=before?.[key];
    if(after===undefined||same(prior,after))continue;
    if(isRecord(after)&&!replaceKeys.has(path)){
      fields.push(...changedFields(prior,after,path+"."));
    }else fields.push({path:"system."+path,before:prior,after,...(replaceKeys.has(path)?{replace:true}:{})});
  }
  return fields;
}

function stepsFor(system,patch,installed,items) {
  const added=[],updates=[],steps=[];
  for(const item of items){
    const existing=installed.find(other=>idOf(other)===idOf(item));
    if(!existing){added.push(item);continue;}
    const fields=changedFields(existing.system,item.system);
    if(fields.length)updates.push({_id:idOf(item),fields});
  }
  if(added.length)steps.push({kind:"create",id:"add",label:"new equipment",items:added});
  const fields=changedFields(system,patch);
  if(fields.length||updates.length)steps.push({kind:"update",id:"build",label:"vehicle and fittings",fields,items:updates});
  if(!steps.length)throw new Error("The vehicle already has these Workshop settings.");
  return steps;
}

function summary(action,system,patch,requests,stats) {
  const changes=[];
  if(action==="workshopResetBuild")changes.push("Build records reset. Service inventory and funds retained.");
  if(action==="workshopSave"){
    if(!system.initialized)changes.push("Vehicle built.");
    if(system.design.body!==patch.design.body)changes.push("Body changed to "+patch.design.body+".");
    for(const [key,label] of [["armor","Body"],["sidecarArmor","Sidecar"],["bedBoxArmor","Box"]]){
      const changed=Object.entries(patch[key]).filter(([face,cell])=>["max","metalMax"].some(k=>cell[k]!==(system[key]?.[face]?.[k]??0)));
      if(changed.length)changes.push(label+" armor adjusted on "+changed.length+" facing(s).");
    }
    if(system.design.plant!==patch.design.plant||!same(system.design.engineMods,patch.design.engineMods))changes.push("Power unit updated.");
    if(!same(system.installedTires,patch.installedTires))changes.push("Tire layout updated.");
    if(!changes.length)changes.push("Vehicle design updated.");
  }
  if(requests.length)changes.push("Equipment installed: "+requests.length+".");
  const reset=action==="workshopResetBuild";
  return {changes,readiness:reset?"Build required.":system.initialized||action==="workshopSave"?"Construction validated.":"Build before deployment.",
    ...(!stats?{}:{totals:{weight:stats.weight,maxWeight:stats.maxLoad,cost:stats.cost,spaces:stats.usedSpaces,maxSpaces:stats.spaces,
      handlingClass:stats.handlingClass,topSpeed:stats.topSpeed,acceleration:stats.acceleration}})};
}

function plan(actor,action,payload,access,{designFor,newId=freshId}) {
  const system=source(actor).system,installed=actor.items.contents.map(source);
  let items=structuredClone(installed),patch={},stats;
  const requests=action==="installCataloguePreset"?[payload]:action==="workshopSave"?payload.installs??[]:[];
  if(!Array.isArray(requests)||!requests.every(isRecord))throw new Error("Choose catalogue entries to install.");
  if(action==="clearPendingPaidArmor"){
    pendingPaidArmorPreview(actor,payload.stock);
    patch={service:{armorStock:system.service.armorStock.filter(entry=>entry.stockId!==payload.stock)}};
  }else if(action==="workshopResetBuild"){
    patch=resetRecords(system,items.find(item=>item.system.kind==="plant"));
  }else{
    const save=action==="workshopSave",design=workshopDesign(system,save?payload.design:{});
    const proposed={...system,design,...proposedArmor(system,design,save?payload:{})};
    const publications=worldPublications(),context={installed,save,ruleset:worldRuleset(),lowTech:lowTechCampaignOn()};
    const ids=new Map();
    for(const [index,request] of requests.entries()){
      const id=newId();
      items=stageVehiclePreset(proposed,items,resolveDraftHost(request,ids),id,{publications,context});
      ids.set(draftItemId(index),id);
    }
    // Paid stock must still fit the complete design, even while the sidecar is detached.
    const evaluate=(armor,sidecarArmor,bedBoxArmor,sidecarAttached=Boolean(design.sidecar))=>
      designFor(actor,items,{design,armor,sidecarArmor,bedBoxArmor,sidecarAttached});
    assertPaidArmorReserved({system:proposed},evaluate,system.design);
    checkBuildSources(design,system.initialized?system.design:{},items,publications);
    stats=evaluate(proposed.armor,proposed.sidecarArmor,proposed.bedBoxArmor,workshopSidecarAttached(proposed,save));
    if(!stats.valid)throw new Error(stats.errors.join(" "));
    if(save||system.initialized)patch=buildRecords(proposed,items,stats,{canEditStructure:save&&access.canEditStructure,
      previousDesign:system.design,installOnly:!save,newId});
  }
  const steps=stepsFor(system,patch,installed,items);
  if(action==="workshopSave"&&system.design.body!==patch.design.body)
    steps.push({kind:"counters",id:"counters",label:"vehicle counters",body:patch.design.body});
  const label={workshopResetBuild:"resetting the build",workshopSave:"saving the build",
    installCataloguePreset:"installing equipment",clearPendingPaidArmor:"clearing pending paid armor"}[action];
  const card=action==="clearPendingPaidArmor"?null:summary(action,system,patch,requests,stats);
  return {steps,label,card,text:actor.name+": "+(card?.changes.join(" ")??"Pending paid armor record cleared. No refund issued.")};
}

// The create step precedes one atomic update of the vehicle and all existing Items. Rebuild
// the plan against the pre-create snapshot before Finish. A changed vehicle, altered Item,
// relock or newly disallowed publication cannot be overwritten by stored receipt paths.
function revalidate(actor,receipt,user,state,deps) {
  const {action,recovery}=receipt,access=accessFor(actor,user,state,action);
  if(!recovery||!["workshopSave","installCataloguePreset"].includes(action))throw new Error(VERSION_CHANGED);
  if(recovery.canEditStructure&&!access.canEditStructure)throw new Error("The GM must finish this structural change.");
  // Once the build itself committed, its base version is obsolete. Only the
  // derived counter geometry remains, and only for the already saved body.
  const last=receipt.steps.at(-1);
  if(action==="workshopSave"&&last.kind==="counters"&&actor.system.design.body===last.body&&
    receipt.steps.slice(0,-1).every(step=>stepApplied(step,actor)))return;
  const created=receipt.steps.find(step=>step.kind==="create")?.items??[];
  const base=actor.items.contents.filter(item=>!created.some(row=>row._id===item.id));
  const before={...source(actor),uuid:actor.uuid,items:Object.assign([...base],{contents:base})};
  if(actorVersion(before)!==receipt.baseActorVersion)throw new Error(VERSION_CHANGED);
  for(const row of created){
    const live=actor.items.get(row._id);
    if(live&&(live.name!==row.name||live.type!==row.type||changedFields(source(live).system,row.system).length))
      throw new Error(VERSION_CHANGED);
  }
  const ids=[...recovery.ids];
  const expected=plan(before,action,recovery.payload,{canEditStructure:recovery.canEditStructure},{...deps,newId:()=>ids.shift()});
  if(proposalDigest(expected.steps)!==proposalDigest(receipt.steps))throw new Error(VERSION_CHANGED);
}

async function report(actor,user,result) {
  const {failure,failedStep,...answer}=result;
  if(failure)gmNotice(actor.name+": "+failedStep+" failed ("+failureText(failure)+").");
  const receipt=receiptOf(actor,result.operationId);
  if(!receipt?.card||result.status==="failed"||result.outcome==="refused")return answer;
  const status=result.status,partial=status==="partial";
  const key=actor.uuid+"/"+result.operationId+"/"+status;
  const earlier=game.messages?.find?.(message=>message.flags?.[ID]?.workshop?.key===key);
  if(answer.messageId&&receipt.cardStatus===status)return answer;
  const card=partial?{changes:[answer.text],readiness:"Recovery required."}:result.outcome==="accepted"?
    {changes:[answer.text],readiness:"Check the vehicle before play."}:receipt.card;
  const entry={...card,action:receipt.action,actor:game.users.get(receipt.requester)?.name??user.name,vehicle:actor.name,status};
  try{
    const message=earlier??await ChatMessage.create({content:workshopChangesCard(entry),flags:{[ID]:{workshop:{action:entry.action,key},status}}});
    answer.messageId=message?.id??"";
    await recordReceiptMessage(actor,receipt.operationId,answer.messageId,status);
  }catch(error){gmNotice("Workshop result saved, but the card could not be recorded ("+failureText(error)+").");}
  return answer;
}

export async function vehicleWorkshop(actor,action,payload,state,user,deps) {
  const prior=receiptOf(actor,payload.operationId);
  // Under campaign policy, the first build can itself lock further edits. Its owner must
  // still be able to recover the answer. runOperation checks the exact proposal on repeats.
  const readOnly=prior?.requester===user.id&&(action!=="reconcileInstall"||(payload.mode??"check")==="check");
  const access=accessFor(actor,user,state,action,{readOnly});
  if((payload.targetType!==undefined&&payload.targetType!=="vehicle")||
     (payload.targetActorUuid!==undefined&&payload.targetActorUuid!==actor.uuid))throw new Error("Choose this vehicle as the Workshop target.");
  if(action==="reconcileInstall"){
    const result=await reconcileOperation(actor,payload,user,{revalidate:receipt=>revalidate(actor,receipt,user,state,deps)});
    return report(actor,user,result);
  }
  if(action==="clearPendingPaidArmor"&&payload.confirm!==true){
    return {status:"complete",text:"Review the selected paid armor record before clearing it.",preview:pendingPaidArmorPreview(actor,payload.stock)};
  }
  const {operationId,baseActorVersion,...proposal}=payload;
  if(!baseActorVersion||typeof baseActorVersion!=="string")throw new Error("Refresh the vehicle before changing the build.");
  const result=await runOperation(actor,{operationId,baseActorVersion,action,requester:user,
    proposal:{action,requester:user.id,baseActorVersion,proposal},prepare:()=>{
      if(!access.allowed)throw new Error(access.reason);
      const ids=[],newId=()=>{const id=freshId();ids.push(id);return id;};
      const prepared=plan(actor,action,proposal,access,{...deps,newId});
      return {...prepared,recovery:{ids,payload:proposal,canEditStructure:access.canEditStructure}};
    }});
  return report(actor,user,result);
}
