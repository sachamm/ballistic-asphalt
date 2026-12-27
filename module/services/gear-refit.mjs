// SPDX-License-Identifier: GPL-3.0-only
import {distancePlan} from "../rules/distance-rockets.mjs";
import {assertRefitRequester} from "../rules/refit-access.mjs";
import {accessoryJobs,accessoryRows} from "../rules/combat-accessories.mjs";
import {MOUNT_BOOK,mountChange} from "../rules/vehicle-mounts.mjs";
import {suppressorChange} from "../rules/catalog-refits.mjs";
import {patchChange} from "../rules/port-patch.mjs";
import {fittedItems} from "../rules/external-refit.mjs";
import {gearRefitPlan} from "../rules/gear-refit.mjs";
import {jobMinutes,maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {mechanicWork} from "../rules/work-crew.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {purchaseContext} from "./purchases.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {worldPublications} from "./publications.mjs";

// An embedded Item list merges by id. Creation and ordinary edits need only
// the changed entries. Omission deletes an Item only with a forced replacement.
// Take fresh snapshots after the roll, and never drop an unreadable Item.
export function fittingEffects(actor,plan) {
  if(!plan.removed?.length)return plan.patches;
  if(actor.items.invalidDocumentIds?.size)throw new Error("Resolve the vehicle's unreadable items before removing fittings.");
  const items=actor.items.contents.map(item=>item.toObject());
  return new foundry.data.operators.ForcedReplacement(fittedItems(items,plan.patches,plan.removed));
}

// The sheet's quote must still match at the time of the order. Only the GM's fresh plan supplies
// the item updates, difficulty and amount for the ledger.
export async function refitGear(actor,order,state,user,roll,designFor,recalculate) {
  if(!actor.system.initialized&&order.job==="configureAirfoils") {
    assertRefitRequester(actor,user);
    if(state.active)throw new Error("Fit airfoils between encounters.");
    const plan=gearRefitPlan(actor.items.contents,actor.system,order,worldPublications(),designFor);
    if(!await actor.update({items:fittingEffects(actor,plan)}))throw new Error("Airfoil changes were not saved.");
    return plan.label;
  }
  if(!actor.system.initialized&&order.job==="setRocketRange") {
    assertRefitRequester(actor,user);
    if(state.active)throw new Error("Set rocket distances between encounters.");
    const weapon=actor.items.get(order.itemId),plan=distancePlan(weapon,order,worldPublications());
    await weapon.update({system:plan.patches[0].system});
    return plan.label;
  }
  if(!actor.system.initialized&&["fitPortPatch","removePortPatch"].includes(order.job)) {
    assertRefitRequester(actor,user);
    if(state.active)throw new Error("Change weapon fittings between encounters.");
    const weapon=actor.items.get(order.itemId),{portPatch}=patchChange(weapon,order.job,worldPublications());
    await weapon.update({"system.portPatch":portPatch});
    if(weapon.system.portPatch!==portPatch)throw new Error("The firing-port cover did not save.");
    return `${weapon.name}: firing-port cover ${portPatch?"fitted":"removed"}.`;
  }
  if(!actor.system.initialized&&accessoryJobs.includes(order.job)) {
    assertRefitRequester(actor,user);
    const weapon=actor.items.get(order.itemId);
    if(state.active||!weapon||!accessoryRows(weapon,false,worldPublications().has(MOUNT_BOOK)).some(row=>row.job===order.job))
      throw new Error("Choose an eligible weapon accessory between encounters.");
    const field=order.job.endsWith("Ejector")?"ammoEjector":"stabilized";
    const installed=order.job.startsWith("add");
    await weapon.update({["system."+field]:installed});
    if(weapon.system[field]!==installed)throw new Error("The weapon accessory change did not save.");
    return weapon.name+" accessories updated.";
  }
  if(!actor.system.initialized&&["mountSide","unmountSide","protectAmmo","unprotectAmmo"].includes(order.job)) {
    assertRefitRequester(actor,user);
    if(state.active)throw new Error("Change weapon fittings between encounters.");
    const weapon=actor.items.get(order.itemId);
    const change=mountChange(weapon,order.job,worldPublications().has(MOUNT_BOOK));
    await weapon.update(Object.fromEntries(Object.entries(change).map(([key,value])=>["system."+key,value])));
    return weapon.name+" fittings updated.";
  }
  if(!actor.system.initialized&&["cabOne","cabTwo","cabStandard"].includes(order.job)) {
    assertRefitRequester(actor,user);
    const spaces={cabOne:1,cabTwo:2,cabStandard:0}[order.job];
    if(state.active||spaces&&(actor.system.design.body!=="pickup"||!worldPublications().has("catalog-from-hell-1992")))throw new Error("Choose an allowed pickup cab between encounters.");
    await actor.update({"system.design.cabExtension":spaces});
    return spaces?"Pickup cab enlarged by "+spaces+".":"Standard cab restored.";
  }
  if(!actor.system.initialized&&["fitSuppressor","removeSuppressor"].includes(order.job)) {
    assertRefitRequester(actor,user);
    if(state.active)throw new Error("Change a suppressor between encounters.");
    const item=actor.items.get(order.itemId);
    const change=suppressorChange(item,order.job==="fitSuppressor",worldPublications());
    await item.update({"system.silencer":change.silencer});
    return `${item.name}: suppressor ${change.silencer?"fitted":"removed"}.`;
  }
  const read=()=>{
    const {person,tools}=purchaseContext(actor,order,state,user);
    const plan=gearRefitPlan(actor.items.contents,actor.system,order,worldPublications(),designFor);
    if(order.quoted!==undefined&&order.quoted!==plan.total)throw new Error("The price changed. Check the fitting and try again.");
    const job={skill:characterSkill(person.system,"mechanic"),difficulty:plan.difficulty,tools,wounded:person.system.health.value===2};
    maintenanceRequirements(job);
    const work=mechanicWork(actor.system.service?.log,{target:order.itemId||order.job,mechanicId:person.id,minutes:plan.minutes||jobMinutes(job.skill),newHour:order.newHour===true});
    const insufficient=`This fitting requires $${plan.total} from the vehicle's service funds.`;
    if(fundsBalance(actor.system.service)<plan.total)throw new Error(insufficient);
    return {plan,job,work,mechanicId:person.id,insufficient};
  };
  const request=read(),{plan,job,mechanicId,insufficient}=request;
  const {tools,portableShop}=await resolvePortableShop(actor,game.actors.get(mechanicId),job.tools,roll);
  const attempt=maintenanceAttempt({...job,tools,dice:(await roll("2d6")).total});
  if(plan.minutes)attempt.minutes=plan.minutes;
  if(JSON.stringify(read())!==JSON.stringify(request))throw new Error("The fitting or mechanic changed during the roll. Nothing was charged.");
  const service=foundry.utils.deepClone(actor.system.service),txId=nextTransactionId();
  const cost=attempt.success?plan.total:0;
  service.minutes=(service.minutes??0)+attempt.minutes;
  service.log??=[];
  service.log.push({operation:"refitGear",target:plan.label,mechanicId,...request.work,tools,...(portableShop?{portableShop}:{}),
    ...attempt,cost,txId,baseCost:attempt.success?plan.base:0,retrofitCost:attempt.success?plan.surcharge:0});
  const effects=attempt.success?{...(plan.effects??{items:fittingEffects(actor,plan)}),"system.originalGear":plan.original}:{};
  const saved=await applyFundsTransaction(actor,{txId,delta:-cost,kind:"purchase",label:plan.label,insufficient},{"system.service":service,...effects});
  if(saved.cancelled||saved.duplicate)throw new Error("The work was not saved again. Check the vehicle's service log.");
  const time=`${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
  if(!attempt.success)return `${plan.label}: failed (${attempt.total} against ${attempt.threshold}). ${time} Nothing was charged.`;
  let note="";
  try{await recalculate();}catch{note=" The work was saved. Refresh vehicle performance before driving.";}
  return `${plan.label}: completed for $${cost}, including $${plan.surcharge} retrofit charge. ${time}${note}`;
}
