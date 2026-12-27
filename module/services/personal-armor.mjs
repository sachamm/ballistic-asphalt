// SPDX-License-Identifier: GPL-3.0-only
import {divingGear,wornTank} from "../rules/aquatic-gear.mjs";
import {armoredVestCompatible,flakJacketCompatible,flakJacketItem,flakJacketRefusal,JACKET_OVER_IMPROVED} from "../rules/personal-vests.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit,PERSONAL_ARMOR_TYPES} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {choice} from "../rules/validation.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {reasonedError,amendError} from "./gm-notice.mjs";
export async function wearPersonalArmor(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change worn armor.");
  if(state.active)throw new Error("Change worn body armor between encounters.");
  const armor=payload.itemId?actor.items.get(payload.itemId):null;
  if(payload.itemId&&(armor?.system.kind!=="personalArmor"||!armor.system.personal||(armor.system.quantity??1)!==1))throw new Error("Choose an individual personal armor record.");
  const type=choice(armor?.system.armorProtection??"legacy",PERSONAL_ARMOR_TYPES,"body armor profile");
  if(!armoredVestCompatible({bodyArmorType:type})&&actor.items.some(item=>item.system.kind==="personalVest"&&item.system.vestArmored&&item.system.wearMode==="worn"))throw new Error("Take off the armored vest before wearing heavy or impact body armor.");
  if(!flakJacketCompatible({bodyArmorType:type})&&actor.items.some(item=>flakJacketItem(item)&&item.system.wearMode==="worn"))throw new Error("Take off the flak jacket before wearing improved body armor.");
  assertCarriedLoadLegal(actor,actor.items.contents,{mode:"addition",system:{...actor.system,bodyArmorType:type},geError:"Reduce the carried load before wearing this bulky armor (five-GE limit)."});
  const prior=actor.items.get(actor.system.wornArmor);
  if((divingGear(prior)||divingGear(armor))&&actor.system.waterExposure?.mode&&actor.system.waterExposure.mode!=="dry")
    throw new Error("Change diving gear ashore.");
  if(divingGear(armor)&&wornTank(actor.items.contents,actor.system)&&!divingGear(prior))
    throw new Error("Remove the other diving set first.");
  if(prior&&prior.id===armor?.id)throw new Error("This armor is already worn.");
  // The armor taken off keeps its condition and the character's record changes in one update of the character, read back (#35).
  const kept={value:actor.system.bodyArmor.value,max:actor.system.bodyArmor.max},worn={value:armor?.system.durability.value??0,max:armor?.system.durability.max??0};
  // Armor recorded on the character without an Item of its own (an older record) first becomes an Item, which an Actor update cannot create.
  // It is confirmed before the change, and deleted again if the change is not saved, so a repeat never makes a second copy.
  let legacy=null;
  if(!prior&&actor.system.bodyArmor.max>0) {
    const had=new Set(actor.items.map(item=>item.id));
    let failure=null;try{await actor.createEmbeddedDocuments("Item",[{name:"Previously recorded body armor",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",system:{personal:true,kind:"personalArmor",armorProtection:actor.system.bodyArmorType||"legacy",ge:0,durability:{value:actor.system.bodyArmor.value,max:actor.system.bodyArmor.max}}}]);}catch(error){failure=error??new Error("unknown error");}
    legacy=actor.items.find(item=>!had.has(item.id)&&item.system.kind==="personalArmor")??null;
    if(!legacy){const text=reason=>`${actor.name}: the record of the armor being taken off could not be saved (${reason}); nothing changed.`;throw failure?reasonedError(failure,text):new Error(text("its creation was refused"));}
  }
  const change=()=>savePerson(actor,{"system.wornArmor":armor?.id??"","system.bodyArmorType":type,"system.bodyArmor":worn,...(prior?{items:[itemPatch(prior,{"system.durability":kept})]}:{})},
    ()=>(actor.system.wornArmor??"")===(armor?.id??"")&&actor.system.bodyArmorType===type&&actor.system.bodyArmor.value===worn.value&&actor.system.bodyArmor.max===worn.max&&(!prior||(prior.system.durability.value===kept.value&&prior.system.durability.max===kept.max)),"the change of body armor");
  if(!legacy)await change();
  else try{await change();}catch(error) {
    try{await actor.deleteEmbeddedDocuments("Item",[legacy.id]);}catch(caught){console.warn("ballistic-asphalt | previous armor record cleanup failed",caught);}
    if(!actor.items.get(legacy.id))throw error;
    throw amendError(error,text=>`${text.replace(/; nothing changed\.$/,".")} A "${legacy.name}" item was added and could not be removed again: the GM deletes it before the armor is changed again.`);
  }
  return `${actor.name}: ${armor?`${armor.name} worn with ${armor.system.durability.value}/${armor.system.durability.max} armor DP`:"body armor removed"}; previous armor condition preserved.`;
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
