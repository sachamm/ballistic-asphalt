// SPDX-License-Identifier: GPL-3.0-only
import {divingGear,wornTank} from "../rules/aquatic-gear.mjs";
import {armoredVestCompatible,flakJacketCompatible,flakJacketItem,flakJacketRefusal,JACKET_OVER_IMPROVED} from "../rules/personal-vests.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {PERSONAL_ARMOR_TYPES} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {choice} from "../rules/validation.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {closeUndone,runOperation,stepApplied} from "./operation-receipts.mjs";
import {reasonedError,amendError} from "./gm-notice.mjs";
const wornFields=(system,after)=>["wornArmor","bodyArmorType"].map(key=>({path:`system.${key}`,before:system[key]??"",after:after[key]}))
  .concat(["value","max"].map(key=>({path:`system.bodyArmor.${key}`,before:system.bodyArmor[key],after:after.bodyArmor[key]})));
/**
 * The rules and writes of a change of worn body armor. `armor` is the Item put on (null for none); it may be one about to
 * be added, given as {id, type, name, system}, with `items` the loadout including it. Returns the character's fields, the
 * Item of the armor taken off with its kept condition, and `legacy`: Item data for armor recorded on the character
 * without an Item of its own (an older record), which has to become one before it is taken off.
 */
export function armorChange(actor,armor,items=actor.items.contents) {
  const type=choice(armor?.system.armorProtection??"legacy",PERSONAL_ARMOR_TYPES,"body armor profile");
  if(!armoredVestCompatible({bodyArmorType:type})&&items.some(item=>item.system.kind==="personalVest"&&item.system.vestArmored&&item.system.wearMode==="worn"))throw new Error("Take off the armored vest before wearing heavy or impact body armor.");
  if(!flakJacketCompatible({bodyArmorType:type})&&items.some(item=>flakJacketItem(item)&&item.system.wearMode==="worn"))throw new Error("Take off the flak jacket before wearing improved body armor.");
  assertCarriedLoadLegal(actor,items,{mode:"addition",system:{...actor.system,bodyArmorType:type},geError:"Reduce the carried load before wearing this bulky armor (five-GE limit)."});
  const prior=actor.items.get(actor.system.wornArmor);
  if((divingGear(prior)||divingGear(armor))&&actor.system.waterExposure?.mode&&actor.system.waterExposure.mode!=="dry")
    throw new Error("Change diving gear ashore.");
  if(divingGear(armor)&&wornTank(actor.items.contents,actor.system)&&!divingGear(prior))
    throw new Error("Remove the other diving set first.");
  if(prior&&prior.id===armor?.id)throw new Error("This armor is already worn.");
  const {value,max}=actor.system.bodyArmor;
  const fields=wornFields(actor.system,{wornArmor:armor?.id??"",bodyArmorType:type,bodyArmor:{value:armor?.system.durability.value??0,max:armor?.system.durability.max??0}});
  const taken=prior?[{_id:prior.id,fields:["value","max"].map(key=>({path:`system.durability.${key}`,before:prior.system.durability[key],after:actor.system.bodyArmor[key]}))}]:[];
  const legacy=!prior&&max>0?{name:"Previously recorded body armor",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",system:{personal:true,kind:"personalArmor",armorProtection:actor.system.bodyArmorType||"legacy",ge:0,durability:{value,max}}}:null;
  return {fields,items:taken,legacy};
}
export const armorWornText=(actor,armor)=>`${actor.name}: ${armor?`${armor.name} worn with ${armor.system.durability.value}/${armor.system.durability.max} armor DP`:"body armor removed"}; previous armor condition preserved.`;
export async function wearPersonalArmor(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change worn armor.");
  if(state.active)throw new Error("Change worn body armor between encounters.");
  const armor=payload.itemId?actor.items.get(payload.itemId):null;
  if(payload.itemId&&(armor?.system.kind!=="personalArmor"||!armor.system.personal||(armor.system.quantity??1)!==1))throw new Error("Choose an individual personal armor record.");
  const change=armorChange(actor,armor),text=armorWornText(actor,armor);
  // The armor taken off keeps its condition and the character's record changes in one update of the character, read back (#35).
  if(!change.legacy) {
    const step={kind:"update",fields:change.fields,items:change.items},values=fields=>Object.fromEntries(fields.map(field=>[field.path,field.after]));
    await savePerson(actor,{...values(step.fields),...(step.items.length?{items:step.items.map(row=>itemPatch({id:row._id},values(row.fields)))}:{})},()=>stepApplied(step,actor),"the change of body armor");
    return text;
  }
  // Armor recorded without an Item takes a second write, which an Actor update cannot make: a receipt is saved first
  // (#965), so an interruption between the two is found and settled instead of leaving a second copy.
  const operationId=foundry.utils.randomID(20),legacyId=foundry.utils.randomID();
  const result=await runOperation(actor,{operationId,action:"wearPersonalArmor",requester:user,proposal:{itemId:payload.itemId??""},prepare:()=>({
    label:"the change of body armor",text,
    steps:[{id:"legacy",label:"the record of the armor being taken off",kind:"create",items:[{_id:legacyId,...change.legacy}]},
      {id:"wear",label:"the change of body armor",kind:"update",fields:change.fields,items:change.items}]
  })});
  if(result.status==="complete")return text;
  const what=result.failedStep==="legacy"?"the record of the armor being taken off":"the change of body armor";
  const failed=reason=>`${actor.name}: ${what} could not be saved (${reason}); nothing changed.`;
  const error=result.failure?reasonedError(result.failure,failed):new Error(failed(result.failedStep==="legacy"?"its creation was refused":"the update was refused"));
  if(result.status==="failed")throw error;
  // The Item is deleted again if the change is not saved, so a repeat never makes a second copy.
  try{await actor.deleteEmbeddedDocuments("Item",[legacyId]);}catch(caught){console.warn("ballistic-asphalt | previous armor record cleanup failed",caught);}
  if(!actor.items.get(legacyId)) {
    await closeUndone(actor,operationId,error.publicMessage??error.message);
    throw error;
  }
  throw amendError(error,text=>`${text.replace(/; nothing changed\.$/,".")} A "${change.legacy.name}" item was added and could not be removed again: the GM deletes it before the armor is changed again.`);
}
export async function wearFireSuit(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change the worn fire suit.");
  if(state.active)throw new Error("Change fire suits between encounters.");
  const item=payload.itemId?actor.items.get(payload.itemId):null;
  if(payload.itemId&&(item?.system.kind!=="personalFireSuit"||!item.system.personal||item.system.durability.value<=0||(item.system.quantity??1)!==1))throw new Error("Choose an available individual fire suit.");
  await actor.update({"system.wornFireSuit":item?.id??""});return `${actor.name}: ${item?`${item.name} worn; ${item.system.thermalExposure?.turns??0} exposure turns retained`:"fire suit removed; saved exposure retained"}.`;
}

// Putting on or taking off a flak jacket (2038 Catalog Update, p. 31), between encounters. One update, read back.
export async function wearFlakJacket(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change the worn flak jacket.");
  if(state.active)throw new Error("Put on or take off a flak jacket between encounters.");
  const item=actor.items.get(payload.itemId),worn=payload.worn!==false;
  if(!item||!flakJacketItem(item))throw new Error("Choose an individual flak jacket.");
  const refusal=flakJacketRefusal(actor.system,actor.items.contents,item,worn);
  if(refusal)throw new Error(refusal);
  const mode=worn?"worn":"carried",saved=await confirmedWrite(()=>item.update({"system.wearMode":mode}),()=>item.system.wearMode===mode);
  if(!saved.saved)throw new Error(`${actor.name}: the flak jacket's position was not saved${saved.error?` (${saved.error.message??saved.error})`:""}; nothing changed.`);
  return `${actor.name}: ${item.name} ${worn?`worn; ${item.system.durability.value} of ${item.system.durability.max} DP, struck on a 1 to 4`:"taken off"}.`;
}
export {JACKET_OVER_IMPROVED};
