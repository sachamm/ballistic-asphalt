// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {choice} from "../rules/validation.mjs";
import {originalConstruction} from "../rules/construction.mjs";
import {weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {serviceDifficulty,maintenanceRequirements} from "../rules/maintenance.mjs";
import {inventoryService} from "./inventory-service.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";

export async function purchaseWeapon(actor,payload,state,user,roll,designFor,recalculate) {
  if(!user.isGM)throw new Error("The GM resolves campaign equipment purchases.");
  if(state.active)throw new Error("Purchase and install campaign equipment between encounters.");
  if(!actor.system.initialized)throw new Error("Complete the original design before purchasing campaign modifications.");
  originalConstruction(actor.system.design,actor.system.originalConstruction,true);
  const person=game.actors.get(payload.person);
  if(person?.type!=="driver"||!conscious(person.system))throw new Error("Choose a conscious mechanic.");
  assertSupportedRecord(actor);assertSupportedRecord(person);
  payload={...payload,tools:mechanicToolChoice(person.items.contents,payload.tools)};
  const part=foundry.utils.deepClone(PRESETS[choice(payload.preset,Object.keys(PRESETS),"weapon preset")]);
  if(part.type!=="weapon")throw new Error("Choose a supported weapon preset for campaign installation.");
  part.system.mount=choice(payload.mount,["front","rear","left","right","turret"],"weapon mount");part.system.location="equipment";
  const original=actor.system.originalWeapons?.recorded?foundry.utils.deepClone(actor.system.originalWeapons):weaponPlan(actor.items.contents,{legacy:true});
  const quote=weaponPurchaseQuote(part,original,actor.items.contents);
  const proposed=designFor([...actor.items.contents.map(item=>item.toObject()),part]);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  const difficulty=serviceDifficulty({action:"repair",type:part.type,kind:part.system.kind,repairClass:part.system.repairClass});
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools:payload.tools,wounded:person.system.health.value===2});
  const service=foundry.utils.deepClone(actor.system.service??{funds:0,minutes:0,log:[],salvaged:[],replacements:[]});
  if((service.funds??0)<quote.total)throw new Error(`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`);
  part.inventoryId=`purchase-${foundry.utils.randomID()}-${service.log.length}`;part.purchaseCost=quote.total;
  service.funds=Math.round((service.funds-quote.total)*100)/100;
  service.salvaged.push(part);service.log.push({operation:"purchase",target:part.name,mechanicId:person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,ammunitionCost:quote.ammunition,originalMatch:quote.originalMatch,success:true,minutes:0});
  // Save the purchased part before installation. A failed attempt leaves paid
  // stock that can be installed later through the normal inventory service.
  await actor.update({"system.service":service,"system.originalWeapons":original});
  const result=await inventoryService(actor,{operation:"installPart",target:`stock:${part.inventoryId}`,tools:payload.tools},person,roll,designFor,recalculate);
  return `Purchased ${part.name}: $${quote.total}, including $${quote.surcharge} retrofit surcharge. ${result}`;
}
