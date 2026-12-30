// SPDX-License-Identifier: GPL-3.0-only
// Adding personal equipment from the Equipment Catalogue to a Driver (spec §4.3 and §6.3, #965): one request, one
// receipt, carried or worn. Between encounters only. Setting up a loadout costs nothing (spec §1.1, principle 2).
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {classifyCatalogPreset} from "../sheets/view-models/catalog-categories.mjs";
import {aquaticItem,divingGear,lifeJacket,wornJacket,wornTank} from "../rules/aquatic-gear.mjs";
import {flakJacketItem,flakJacketRefusal} from "../rules/personal-vests.mjs";
import {visionConflict} from "../rules/personal-vision.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {carriedGE} from "../rules/personal-equipment.mjs";
import {wornRoute} from "../rules/worn-gear.mjs";
import {armorChange} from "./personal-armor.mjs";
import {personalPresetItem} from "./personal-equipment.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {receiptOf,reconcileOperation,recordReceiptMessage,runOperation} from "./operation-receipts.mjs";
import {failureText,gmNotice} from "./gm-notice.mjs";

export const LOADOUT_LOCKED="Change personal loadouts between encounters.";
export const NOT_YOUR_DRIVER="Requires edit access to this Driver.";
export const DRIVER_DESTINATIONS=Object.freeze(["carried","worn"]);

function requireOwnDriver(actor,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error(NOT_YOUR_DRIVER);
  if(state.active)throw new Error(LOADOUT_LOCKED);
}
// A card's variant is another entry of the same fold in the Catalogue, never an unrelated one.
function chosenPreset(presetKey,variant) {
  const entry=key=>typeof key==="string"&&Object.hasOwn(PERSONAL_PRESETS,key)?classifyCatalogPreset(PERSONAL_PRESETS[key],{key,targetType:"driver"}):null;
  const base=entry(presetKey);
  if(!base)throw new Error("Choose personal equipment listed in the Catalogue.");
  if(variant===undefined||variant===null||variant===""||variant===presetKey)return presetKey;
  const other=entry(variant);
  if(!other||other.tabId!==base.tabId||other.variantGroupKey!==base.variantGroupKey)throw new Error("Choose a variant of this equipment.");
  return variant;
}

// The writes that add `item` (Item data with its future _id) to the character, worn or carried.
function installSteps(actor,item,destination) {
  const add={id:"add",label:`${item.name} on the character`,kind:"create",items:[item]};
  if(destination!=="worn")return [add];
  const route=wornRoute(item.system),record={id:item._id,type:item.type,name:item.name,system:item.system},items=[...actor.items.contents,record];
  if(route==="armor") {
    const {fields,items:taken,legacy}=armorChange(actor,record,items);
    if(legacy)add.items.push({_id:foundry.utils.randomID(),...legacy});
    return [add,{id:"wear",label:`wearing ${item.name}`,kind:"update",fields,items:taken}];
  }
  if(route==="fireSuit")return [add,{id:"wear",label:`wearing ${item.name}`,kind:"update",fields:[{path:"system.wornFireSuit",before:actor.system.wornFireSuit??"",after:item._id}],items:[]}];
  // Personal containers, kits, fins and sleds are already set by personalPresetItem; the rest are put on here.
  if(route!=="mode")throw new Error(`${item.name} is carried, not worn.`);
  if(item.system.wearMode!=="worn") {
    if(flakJacketItem(record)) {
      const refusal=flakJacketRefusal(actor.system,actor.items.contents,record,true);
      if(refusal)throw new Error(refusal);
    }
    if(item.system.personalVision&&visionConflict(actor,record))throw new Error("Remove overlapping mask or goggles before wearing this equipment.");
    if(aquaticItem(record)) {
      if(!["dry",undefined,""].includes(actor.system.waterExposure?.mode))throw new Error("Change water gear ashore between encounters.");
      if(lifeJacket(record)?wornJacket(actor.items.contents,actor.system):divingGear(record)&&wornTank(actor.items.contents,actor.system))throw new Error("Only one of this type may be worn.");
    }
    item.system.wearMode="worn";
    assertCarriedLoadLegal(actor,items,{mode:"addition"});
  }
  return [add];
}

// What the rules make of adding one entry, before anything is written: its name and the writes. Throws the refusal.
function proposedInstall(actor,{key,destination,options={}}) {
  if(destination==="worn"&&!wornRoute(PERSONAL_PRESETS[key].system))throw new Error(`${PERSONAL_PRESETS[key].name} is carried, not worn.`);
  const preset=personalPresetItem(actor,{preset:key,...options,...(destination==="worn"?{initialMode:"worn"}:{})});
  return {name:preset.name,steps:installSteps(actor,{_id:foundry.utils.randomID(),...preset},destination)};
}
/** The carried load now and after adding an entry, carried or worn: {now, after, limit} in GE. Throws the refusal. */
export function driverInstallLoad(actor,{key,destination="carried"}) {
  const items=actor.items.contents,{steps}=proposedInstall(actor,{key,destination});
  const added=steps.flatMap(step=>step.kind==="create"?step.items.map(item=>({...item,id:item._id})):[]);
  const armor=steps.flatMap(step=>step.fields??[]).find(field=>field.path==="system.bodyArmorType");
  const limit=personalCarryLimit(armor?{...actor.system,bodyArmorType:armor.after}:actor.system);
  return {now:carriedGE(items,personalCarryLimit(actor.system)),after:carriedGE([...items,...added],limit),limit};
}

async function publish(actor,result,postCard,entry) {
  result.messageId=await postCard(entry);
  await recordReceiptMessage(actor,result.operationId,result.messageId);
}
const publicResult=({failure,failedStep,...result},actor)=>{
  if(failure)gmNotice(`${actor.name}: ${failedStep==="wear"?"wearing":"adding"} new equipment failed (${failureText(failure)}).`);
  return result;
};

/**
 * payload: {targetType, operationId, baseActorVersion, presetKey, variant?, options?, hostItemId?, destinationId}.
 * `postCard(entry)` posts the public record of a saved change and returns its message id.
 * Returns {status:"complete"|"partial"|"failed", text, resultingActorVersion, operationId, messageId?}.
 */
export async function installDriverPreset(actor,payload,state,user,{postCard=async()=>""}={}) {
  requireOwnDriver(actor,state,user);
  if(payload.targetType!==undefined&&payload.targetType!=="driver")throw new Error("Choose a Driver for personal equipment.");
  if(payload.hostItemId)throw new Error("Add this equipment first, then attach it from the Driver's gear list.");
  const destination=payload.destinationId??"carried";
  if(!DRIVER_DESTINATIONS.includes(destination))throw new Error("Choose whether the equipment is carried or worn.");
  if(typeof payload.baseActorVersion!=="string"||!payload.baseActorVersion)throw new Error("Refresh the Catalogue before adding equipment.");
  const key=chosenPreset(payload.presetKey,payload.variant);
  const {grenadeFuse="",grenadeDelay}=payload.options??{},options={...(grenadeFuse?{grenadeFuse}:{}),...(grenadeDelay===undefined?{}:{grenadeDelay})};
  const proposal={action:"installCataloguePreset",key,destination,options};
  let name=PERSONAL_PRESETS[key].name;
  const result=await runOperation(actor,{operationId:payload.operationId,action:"installCataloguePreset",requester:user,proposal,baseActorVersion:payload.baseActorVersion,prepare:()=>{
    const proposed=proposedInstall(actor,{key,destination,options});
    name=proposed.name;
    return {steps:proposed.steps,label:`adding ${name}`,text:`${actor.name}: ${name} added and ${destination}.`};
  }});
  if(!result.repeated&&result.status!=="failed")await publish(actor,result,postCard,{action:"installCataloguePreset",actor:user.name,vehicle:actor.name,
    changes:[result.status==="partial"?result.text:`${name}, ${destination}`],status:result.status});
  return publicResult(result,actor);
}

// Checks, finishes or (GM) accepts an earlier request on this Driver. An armor change is checked by the rules again first.
export async function reconcileDriverOperation(actor,payload,state,user,{postCard=async()=>""}={}) {
  requireOwnDriver(actor,state,user);
  const open=receiptOf(actor,payload.operationId);
  const result=await reconcileOperation(actor,payload,user,{revalidate:receipt=>{
    const wear=receipt.steps.find(step=>step.kind==="update"),worn=wear?.fields.find(field=>field.path==="system.wornArmor")?.after;
    const missing=receipt.steps.filter(step=>step.kind==="create").flatMap(step=>step.items).filter(item=>!actor.items.get(item._id)).map(item=>({id:item._id,type:item.type,name:item.name,system:item.system}));
    const items=[...actor.items.contents,...missing],armor=items.find(item=>item.id===worn);
    if(armor)armorChange(actor,armor,items);
    else assertCarriedLoadLegal(actor,items);
  }});
  if(["complete","accepted"].includes(result.outcome)&&open&&["applying","partial"].includes(open.status)&&payload.mode!=="check")
    await publish(actor,result,postCard,{action:"installCataloguePreset",actor:user.name,vehicle:actor.name,changes:[result.text],status:"complete"});
  return publicResult(result,actor);
}
