// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {choice} from "../rules/validation.mjs";
import {originalConstruction} from "../rules/construction.mjs";
import {accessoryPlan,installationProcedure,partPurchaseQuote,weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {maintenanceRequirements} from "../rules/maintenance.mjs";
import {inventoryService} from "./inventory-service.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop} from "./portable-shop.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";

// Tires, ammunition and magazines have their own replacement and reload services.
const SEPARATE_SERVICE_KINDS=["tire","ammunition","magazine"];

function purchaseContext(actor,payload,state,user) {
  if(!user.isGM)throw new Error("The GM resolves campaign equipment purchases.");
  if(state.active)throw new Error("Purchase and install campaign equipment between encounters.");
  if(!actor.system.initialized)throw new Error("Complete the original design before purchasing campaign modifications.");
  originalConstruction(actor.system.design,actor.system.originalConstruction,true);
  const person=game.actors.get(payload.person);
  if(person?.type!=="driver"||!conscious(person.system))throw new Error("Choose a conscious mechanic.");
  assertSupportedRecord(actor);assertSupportedRecord(person);
  const tools=mechanicToolChoice(person.items.contents,payload.tools);
  // Refuse a missing shop before the purchase is debited and stocked.
  assertPortableShop(actor,tools);
  return {person,tools};
}

export function originalAccessoryPlan(actor) {
  return actor.system.originalAccessories?.recorded?foundry.utils.deepClone(actor.system.originalAccessories):accessoryPlan(actor.items.contents,{legacy:true,design:actor.system.design});
}

// Prepares a component preset for a campaign purchase. Wheelguards take the
// chosen wheel position and the vehicle's armor material, as design setup does.
export function accessoryPurchasePart(actor,payload) {
  const part=foundry.utils.deepClone(PRESETS[choice(payload.preset,Object.keys(PRESETS),"equipment preset")]);
  if(part.type!=="component")throw new Error("Choose a supported accessory preset for campaign installation.");
  if(SEPARATE_SERVICE_KINDS.includes(part.system.kind))throw new Error("Use the tire, reload or ammunition services for this part.");
  part.system.location="equipment";
  if(part.system.kind==="wheelguard") {
    const design=actor.system.design,corner=choice(payload.corner,[...new Set((actor.system.tires??[]).map(tire=>tire.corner))],"wheel position");
    if(actor.items.some(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.guardCorner===corner))throw new Error("This wheel position already has a shroud.");
    Object.assign(part.system,{guardCorner:corner,armorType:design.armorType??"plastic",guardConfigured:true});
  }
  return part;
}

export function accessoryPurchaseQuote(actor,part) {
  return partPurchaseQuote(part,{design:actor.system.design,armor:actor.system.armor,originalAccessories:originalAccessoryPlan(actor),installed:actor.items.contents});
}

async function stockAndInstall(actor,part,quote,{person,tools},extraUpdate,roll,designFor,recalculate) {
  const proposed=designFor([...actor.items.contents.map(item=>item.toObject()),part]);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  const {difficulty}=installationProcedure(part);
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools,wounded:person.system.health.value===2});
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[],replacements:[]});
  const insufficient=`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`;
  if(fundsBalance(actor.system.service)<quote.total)throw new Error(insufficient);
  part.inventoryId=`purchase-${foundry.utils.randomID()}-${service.log.length}`;part.purchaseCost=quote.total;
  service.salvaged.push(part);service.log.push({operation:"purchase",target:part.name,mechanicId:person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,ammunitionCost:quote.ammunition,originalMatch:quote.originalMatch,success:true,minutes:0});
  // Save the purchased part before installation. A failed attempt leaves paid
  // stock that can be installed later through the normal inventory service.
  // The payment's ledger entry is written in the same update as the stock.
  await applyFundsTransaction(actor,{delta:-quote.total,kind:"purchase",label:part.name,insufficient},{"system.service":service,...extraUpdate});
  const result=await inventoryService(actor,{operation:"installPart",target:`stock:${part.inventoryId}`,tools},person,roll,designFor,recalculate);
  return `Purchased ${part.name}: $${quote.total}, including $${quote.surcharge} retrofit surcharge. ${result}`;
}

export async function purchaseWeapon(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const part=foundry.utils.deepClone(PRESETS[choice(payload.preset,Object.keys(PRESETS),"weapon preset")]);
  if(part.type!=="weapon")throw new Error("Choose a supported weapon preset for campaign installation.");
  part.system.mount=choice(payload.mount,["front","rear","left","right","turret"],"weapon mount");part.system.location="equipment";
  const original=actor.system.originalWeapons?.recorded?foundry.utils.deepClone(actor.system.originalWeapons):weaponPlan(actor.items.contents,{legacy:true});
  const quote=weaponPurchaseQuote(part,original,actor.items.contents);
  return stockAndInstall(actor,part,quote,context,{"system.originalWeapons":original},roll,designFor,recalculate);
}

export async function purchaseAccessory(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const part=accessoryPurchasePart(actor,payload);
  const quote=accessoryPurchaseQuote(actor,part);
  if(!quote.installSupported)throw new Error("This accessory has no verified installation difficulty; GM adjudication is required.");
  return stockAndInstall(actor,part,quote,context,{"system.originalAccessories":originalAccessoryPlan(actor)},roll,designFor,recalculate);
}
