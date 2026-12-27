// SPDX-License-Identifier: GPL-3.0-only
// Taking armor off a built vehicle into its parts inventory, and putting stored armor back on (issue #23; Sacha,
// 2026-12-24). Each is a Medium roll that moves up to three points (Classic p. 41; module/rules/armor-removal.mjs).
// The roll's result, the armor points, the record of armor built and paid for (installedArmor) and the inventory
// entry are one ledger write, so a point is never both on the vehicle and in storage, and a stored point goes back
// on with its record: points can't be duplicated or turned into unpaid ones.
import {maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {installationProcedure} from "../rules/purchases.mjs";
import {armorRemovalPlan,assertBuiltArmor,storedArmorFit,storedArmorInstall} from "../rules/armor-removal.mjs";
import {armorRecordWith} from "../rules/record-locks.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {failureText,gmNotice,privately} from "./gm-notice.mjs";

const serviceCopy=actor=>{
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=(service.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  service.log??=[];service.minutes??=0;
  return service;
};
const where=(section,facing)=>`${section==="sidecar"?"sidecar's ":section==="bedBox"?"armored box's ":""}${facing}`;
const difficulty=()=>installationProcedure({category:"armor"}).difficulty;

async function roll2d6(actor,person,payload,roll) {
  const wounded=person.system.health.value===2,skill=characterSkill(person.system,"mechanic");
  maintenanceRequirements({skill,difficulty:difficulty(),tools:payload.tools,wounded});
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty:difficulty(),tools,dice:(await roll("2d6")).total,wounded});
  return {tools,portableShop,attempt};
}
async function refreshed(actor,report,recalculate,what) {
  try {await recalculate?.();}
  catch(error) {gmNotice(`Refreshing ${actor.name}'s speed and handling after ${what} failed: ${failureText(error)}.`);return `${report} Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.`;}
  return report;
}

// Takes up to three of the requested points off one facing's layer into the parts inventory.
// The design with a plan's points taken off must gain no new error, so a removal can't break a vehicle's build.
function assertDesignWithout(actor,plan,designFor) {
  if(!designFor)return;
  const armor={armor:foundry.utils.deepClone(actor.system.armor),sidecarArmor:foundry.utils.deepClone(actor.system.sidecarArmor),bedBoxArmor:foundry.utils.deepClone(actor.system.bedBoxArmor)};
  Object.assign(armor[plan.field][plan.facing],{[plan.maxKey]:plan.max,[plan.valueKey]:plan.value});
  // Refuse only errors the removal would add: taking armor off a vehicle that is already invalid (overloaded, say)
  // is allowed when it makes nothing new wrong, and may be what fixes it.
  const current=new Set(designFor().errors??[]),added=(designFor(undefined,armor).errors??[]).filter(error=>!current.has(error));
  if(added.length)throw new Error(added.join(" "));
}

export async function removeArmor(actor,payload,person,roll,recalculate,designFor) {
  if(!actor.system.initialized)throw new Error("Before the first build, armor is a design choice; change it in the design.");
  const check=()=>{assertBuiltArmor(actor.system);const plan=armorRemovalPlan({system:actor.system,section:payload.section,facing:payload.facing,layer:payload.layer,points:payload.points,inventoryId:"check"});assertDesignWithout(actor,plan,designFor);return plan;};
  check();
  const {tools,portableShop,attempt}=await roll2d6(actor,person,payload,roll);
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  assertBuiltArmor(actor.system);
  const txId=nextTransactionId(),plan=armorRemovalPlan({system:actor.system,section:payload.section,facing:payload.facing,layer:payload.layer,points:payload.points,inventoryId:`armor-off-${txId}`});
  assertDesignWithout(actor,plan,designFor);
  const service=serviceCopy(actor),effects={},shop=portableShopReport(portableShop),target=`${where(plan.section,plan.facing)} ${plan.layer} armor`;
  service.minutes+=attempt.minutes;
  const record={operation:"removeArmor",target,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),success:attempt.success,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes};
  if(attempt.success) {
    service.salvaged.push(plan.entry);
    service.log.push({...record,txId,inventoryId:plan.entry.inventoryId,points:plan.taken,intactPoints:plan.intact});
    Object.assign(effects,{
      [`system.${plan.field}.${plan.facing}.${plan.maxKey}`]:plan.max,
      [`system.${plan.field}.${plan.facing}.${plan.valueKey}`]:plan.value,
      // The points leave the record of armor built and paid for in the same write.
      "system.installedArmor":armorRecordWith(actor.system,[[plan.section,plan.facing,plan.layer,plan.max]])
    });
  } else service.log.push(record);
  const saved=await privately("The armor removal was not saved, so nothing changed",()=>applyFundsTransaction(actor,{txId,delta:0,kind:"service-removeArmor",label:"Armor removal"},{"system.service":service,...effects}));
  if(!saved||saved.cancelled)throw new Error("The armor removal was cancelled before it was saved, so nothing changed.");
  if(!attempt.success)return `Taking ${target} off failed (${attempt.total} against ${attempt.threshold}); ${attempt.minutes} service minutes${shop}.`;
  const still=Math.min(plan.requested-plan.taken,plan.max),more=still>0?` ${still} of the requested points ${still===1?"is":"are"} still on; each roll takes up to three.`:"";
  return refreshed(actor,`${plan.entry.name}: taken off ${actor.name} into its parts inventory (${plan.intact} intact); ${attempt.minutes} service minutes${shop}.${more}`,recalculate,"an armor removal");
}

// Puts up to three points of stored armor back on the facing it came from, intact points first.
export async function installStoredArmor(actor,payload,person,roll,designFor,recalculate) {
  // Before the first build armor is a design choice, and the build records what is on.
  if(!actor.system.initialized)throw new Error("Before the first build, armor is a design choice; add it in the design.");
  const inventoryId=payload.target.slice(6);
  const find=()=>{
    const entry=(actor.system.service?.salvaged??[]).find((part,index)=>(part.inventoryId??`legacy-${index}`)===inventoryId);
    if(!entry)throw new Error("The salvaged inventory entry has changed; select it again.");
    if(entry.transfer)throw new Error(`${entry.name} is being transferred to another vehicle; transfer it again to finish before installing it.`);
    assertBuiltArmor(actor.system);
    const fit=storedArmorFit(entry,actor.system),step=storedArmorInstall(entry,fit);
    const cell=actor.system[fit.field][fit.facing];
    const armor={armor:foundry.utils.deepClone(actor.system.armor),sidecarArmor:foundry.utils.deepClone(actor.system.sidecarArmor),bedBoxArmor:foundry.utils.deepClone(actor.system.bedBoxArmor)};
    armor[fit.field][fit.facing][fit.maxKey]=(cell[fit.maxKey]??0)+step.applied;
    armor[fit.field][fit.facing][fit.valueKey]=(cell[fit.valueKey]??0)+step.intactApplied;
    const proposed=designFor(undefined,armor);
    if(!proposed.valid)throw new Error(proposed.errors.join(" "));
    return {entry,fit,step,cell};
  };
  find();
  const {tools,portableShop,attempt}=await roll2d6(actor,person,payload,roll);
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const {entry,fit,step,cell}=find(),txId=nextTransactionId();
  const service=serviceCopy(actor),effects={},shop=portableShopReport(portableShop);
  service.minutes+=attempt.minutes;
  const record={operation:"installStoredArmor",target:entry.name,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),success:attempt.success,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes};
  if(attempt.success) {
    const index=service.salvaged.findIndex(part=>part.inventoryId===inventoryId);
    if(step.remaining)service.salvaged[index]={...step.remaining,inventoryId};else service.salvaged.splice(index,1);
    service.log.push({...record,txId,inventoryId,points:step.applied,intactPoints:step.intactApplied});
    const max=(cell[fit.maxKey]??0)+step.applied;
    Object.assign(effects,{
      [`system.${fit.field}.${fit.facing}.${fit.maxKey}`]:max,
      [`system.${fit.field}.${fit.facing}.${fit.valueKey}`]:(cell[fit.valueKey]??0)+step.intactApplied,
      // The points rejoin the record of armor built and paid for in the same write as they leave storage.
      "system.installedArmor":armorRecordWith(actor.system,[[fit.section,fit.facing,fit.layer,max]])
    });
  } else service.log.push(record);
  const saved=await privately(`${entry.name}: the installation was not saved, so nothing changed`,()=>applyFundsTransaction(actor,{txId,delta:0,kind:"service-installStoredArmor",label:entry.name},{"system.service":service,...effects}));
  if(!saved||saved.cancelled)throw new Error(`${entry.name}: the installation was cancelled before it was saved, so nothing changed.`);
  if(!attempt.success)return `${entry.name}: installation failed (${attempt.total} against ${attempt.threshold}); ${attempt.minutes} service minutes${shop}. It stays in the parts inventory.`;
  const kept=step.remaining?.storedArmor.points,left=step.remaining?`; ${kept} point${kept===1?" stays":"s stay"} in the parts inventory`:"";
  return refreshed(actor,`Installed ${step.applied} stored ${fit.layer} armor points on the ${where(fit.section,fit.facing)} (${step.intactApplied} intact)${left}; ${attempt.minutes} service minutes${shop}.`,recalculate,"an armor installation");
}
