// SPDX-License-Identifier: GPL-3.0-only
// Taking a sidecar off a cycle into its parts inventory (issue #23; Sacha, 2026-12-23: an Easy job). The roll's
// result, the stored entry, the cleared sidecar and the built-sidecar record (the #242 lock) are one ledger write.
// The parts that came off are then deleted from the cycle, which is a second write to other documents, so the entry
// keeps a `removing` marker (the parts' ids) until they are gone: running the removal again finishes it without
// another roll, and the entry cannot be installed, transferred or sold meanwhile.
import {jobMinutes,maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {mechanicWork} from "../rules/work-crew.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {LINK_KINDS} from "../rules/equipment.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {sidecarParts,sidecarRemovalRefusal,storedSidecarEntry} from "../rules/sidecar-removal.mjs";
import {armorRecord,assertArmorWithinRecord,sectionRecord} from "../rules/record-locks.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {failureText,gmNotice,privately} from "./gm-notice.mjs";

const FACINGS=["front","rear","left","right","top","underbody"];
const serviceCopy=actor=>{
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=(service.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  service.log??=[];service.minutes??=0;
  return service;
};

export async function removeSidecar(actor,payload,person,roll,recalculate) {
  const pending=(actor.system.service?.salvaged??[]).find(entry=>entry?.removing);
  if(pending)return `${pending.name}: removal finished from its saved successful roll.${await finishRemoval(actor,pending.inventoryId,recalculate)}`;
  const refusal=sidecarRemovalRefusal(actor.system,actor.items.contents);
  if(refusal)throw new Error(refusal);
  // The sidecar's armor goes into storage as it is; points typed in over the record must be set back first.
  assertArmorWithinRecord(actor.system);
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  maintenanceRequirements({skill,difficulty:"easy",tools:payload.tools,wounded});
  const work=mechanicWork(actor.system.service?.log,{target:"sidecar",mechanicId:person.id,minutes:jobMinutes(skill),newHour:payload.newHour===true});
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty:"easy",tools,dice:(await roll("2d6")).total,wounded});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const again=sidecarRemovalRefusal(actor.system,actor.items.contents);
  if(again)throw new Error(`The sidecar changed while its removal was being rolled; nothing was changed. ${again}`);
  assertArmorWithinRecord(actor.system);
  const service=serviceCopy(actor),txId=nextTransactionId(),effects={},shop=portableShopReport(portableShop);
  service.minutes+=attempt.minutes;
  const record={operation:"removeSidecar",mechanicId:person.id,...work,tools,...(portableShop?{portableShop}:{}),success:attempt.success,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes};
  let entry=null;
  if(attempt.success) {
    const parts=sidecarParts(actor.items.contents),itemIds=parts.map(item=>item.id);
    entry={...storedSidecarEntry({design:actor.system.design,sidecarArmor:actor.system.sidecarArmor,parts,inventoryId:`sidecar-${txId}`}),removing:{itemIds}};
    service.salvaged.push(entry);
    service.log.push({...record,target:entry.name,txId,inventoryId:entry.inventoryId,itemIds});
    Object.assign(effects,{
      "system.design.sidecar":"","system.sidecar":{attached:false,detachedSpeed:0,passengerId:"",frame:"",side:"",spaces:0},
      "system.sidecarArmor":Object.fromEntries(FACINGS.map(face=>[face,{value:0,max:0,metal:0,metalMax:0}])),
      // The cycle now has no sidecar, and that is what is built (Sacha, 2026-12-23).
      "system.originalConstruction.sidecarRecorded":true,"system.originalConstruction.sidecar":"","system.originalConstruction.sidecarSuspension":"",
      "system.originalConstruction.sidecarSideRecorded":true,"system.originalConstruction.sidecarSide":"",
      // The sidecar's armor went with it.
      "system.installedArmor":{...(actor.system.installedArmor?.recorded?foundry.utils.deepClone(actor.system.installedArmor):armorRecord(actor.system)),sidecar:sectionRecord({})},
      // Nor has it a sidecar armor material or metal finish; a refit records the stored sidecar's.
      "system.armorTypes.sidecar":"","system.armorTypes.sidecarMetal":""
    });
  } else service.log.push({...record,target:"Sidecar"});
  const saved=await privately("The sidecar removal was not saved, so nothing changed",()=>applyFundsTransaction(actor,{txId,delta:0,kind:"service-removeSidecar",label:"Sidecar removal"},{"system.service":service,...effects}));
  if(!saved||saved.cancelled)throw new Error("The sidecar removal was cancelled before it was saved, so nothing changed.");
  if(!attempt.success)return `Taking the sidecar off failed (${attempt.total} against ${attempt.threshold}); ${attempt.minutes} service minutes${shop}.`;
  return `${entry.name}: taken off ${actor.name} into its parts inventory with its armor and ${entry.removing.itemIds.length} mounted part${entry.removing.itemIds.length===1?"":"s"}; ${attempt.minutes} service minutes${shop}.${await finishRemoval(actor,entry.inventoryId,recalculate)}`;
}

// Deletes the parts that came off (after taking them out of any link that stays on the cycle), then releases the
// marker. Each step checks what is already done, so a rerun repeats nothing.
async function finishRemoval(actor,inventoryId,recalculate) {
  const entry=(actor.system.service?.salvaged??[]).find(part=>part?.inventoryId===inventoryId);
  const removed=new Set(entry.removing.itemIds),again="run Remove sidecar again to finish";
  // A link staying on the cycle drops the sidecar's weapons, and stops aiming at one of them.
  const stale=()=>actor.items.filter(item=>LINK_KINDS.includes(item.system.kind)&&!removed.has(item.id)&&((item.system.linkMembers??[]).some(id=>removed.has(id))||removed.has(item.system.linkAimedWeapon)));
  const links=stale().map(item=>({_id:item.id,"system.linkMembers":(item.system.linkMembers??[]).filter(id=>!removed.has(id)),...(removed.has(item.system.linkAimedWeapon)?{"system.linkAimedWeapon":""}:{})}));
  if(links.length) {
    await privately(`The links holding the sidecar's weapons were not updated; ${again}`,()=>actor.updateEmbeddedDocuments("Item",links));
    if(stale().length)throw new Error(`The links holding the sidecar's weapons were not updated (the update was cancelled); ${again}.`);
  }
  const left=[...removed].filter(id=>actor.items.get(id));
  if(left.length) {
    await privately(`The sidecar's parts were not taken off the cycle; ${again}`,()=>actor.deleteEmbeddedDocuments("Item",left));
    if(left.some(id=>actor.items.get(id)))throw new Error(`The sidecar's parts were not taken off the cycle (the deletion was cancelled); ${again}.`);
  }
  const salvaged=foundry.utils.deepClone(actor.system.service.salvaged),index=salvaged.findIndex(part=>part?.inventoryId===inventoryId);
  delete salvaged[index].removing;
  const released=await privately(`The sidecar's parts are off, but its inventory entry was not released; ${again}`,()=>actor.update({"system.service.salvaged":salvaged}));
  if(!released)throw new Error(`The sidecar's parts are off, but releasing its inventory entry was cancelled; ${again}.`);
  try{await recalculate?.();}
  catch(error){gmNotice(`Refreshing ${actor.name}'s speed and handling after taking its sidecar off failed: ${failureText(error)}.`);return " Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.";}
  return "";
}
