// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "../rules/validation.mjs";
import {maintenanceAttempt} from "../rules/maintenance.mjs";
import {installationProcedure} from "../rules/purchases.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {terrainHandling} from "../rules/conditions.mjs";
import {LINK_KINDS,installedWorking,equipmentHandling} from "../rules/equipment.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop,resolvePortableShop} from "./portable-shop.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {validateRulesContext} from "../rules/profiles.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance,withoutFunds} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
const ID="ballistic-asphalt";

export async function inventoryService(actor,payload,person,roll,designFor,recalculate) {
  assertSupportedRecord(actor);assertSupportedRecord(person);
  payload={...payload,tools:mechanicToolChoice(person.items.contents,payload.tools)};
  assertPortableShop(actor,payload.tools);
  const operation=payload.operation;
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=service.salvaged.map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  const stats=designFor(),tires=foundry.utils.deepClone(actor.system.tires);
  const tireSpec=()=>Object.fromEntries(["tire","steelbelt","radial","offroad","tireFireproof"].map(key=>[key,actor.system.design[key]??false]).concat([["cycle",actor.system.design.body.startsWith("cycle")]]));
  let stock,index,tire,cost=0,difficulty="trivial";
  if(operation==="installPart") {
    if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
    index=service.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6));
    if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
    stock=service.salvaged[index];
    validateRulesContext(stock.system.rules);
    if(stock.system.kind==="rollCage")throw new Error("An integral roll frame cannot be retrofitted from salvage.");
    if(stock.system.durability.value<=0)throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
    // A purchased part needs its payment in the ledger; an entry an installed item came from is not installed again.
    if(stock.txId!==undefined&&actor.system.service?.ledger?.[stock.txId]?.delta!==-stock.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before installing it.");
    if(!stock.inventoryId.startsWith("legacy-")&&installedFrom(actor,stock.inventoryId))throw new Error("This inventory entry was already installed; remove it from the parts inventory.");
    if(stock.installing)throw new Error(INSTALLING);
    if(stock.system.kind==="tire") {
      const target=finite(payload.tire,"Destination tire",{min:0,max:tires.length-1,integer:true});tire=tires[target];
      if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before fitting a tire.");
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      if(Object.entries(tireSpec()).some(([key,value])=>stock.tireSpec?.[key]!==value))throw new Error("The salvaged tire must match the vehicle's tire specification.");
    } else {
      // Classic p. 41: installing a part uses the same roll as repairing it.
      difficulty=installationProcedure(stock).difficulty;
      if(stock.system.kind==="wheelguard"&&actor.items.some(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.guardCorner===stock.system.guardCorner))throw new Error("This wheel position already has a shroud.");
      if(stock.system.kind==="plant"&&actor.items.some(item=>item.system.kind==="plant"))throw new Error("Salvage the installed power unit first.");
      if(stock.system.kind==="plant"&&stock.system.durability.max!==stats.plantDP)throw new Error("The salvaged power unit does not match the design.");
      const proposed=designFor([...actor.items.contents.map(item=>item.toObject()),stock]);
      if(!proposed.valid)throw new Error(proposed.errors.join(" "));
    }
  } else {
    if(!payload.target?.startsWith("tire:"))throw new Error("Choose a tire position.");
    index=finite(Number(payload.target.slice(5)),"Tire position",{min:0,max:tires.length-1,integer:true});tire=tires[index];
    if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before servicing a tire.");
    if(operation==="salvageTire"&&tire.missing)throw new Error("This tire was already removed.");
    if(operation==="replaceTire") {
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      cost=stats.tireCost;if(fundsBalance(actor.system.service)<cost)throw new Error(`A new matching tire requires $${cost}.`);
    }
  }
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill:characterSkill(person.system,"mechanic"),difficulty,tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
  service.minutes+=attempt.minutes;
  service.log.push({operation,target:stock?.name??tire.label,mechanicId:person.id,tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt});
  // The service record, tire changes and payment are one actor update with the
  // keyed ledger entry. Only a new tire is paid, and it has no item effect; an
  // unpaid installed part is still created before its stock is released.
  const actorEffects={},itemEffects=[];
  if(attempt.success) {
    if(operation==="salvageTire") {
      service.salvaged.push({inventoryId:`${foundry.utils.randomID()}-${service.log.length}`,name:`${tire.label} (${actor.system.design.tire})`,type:"component",tireSpec:tireSpec(),system:{kind:"tire",repairClass:"tire",weight:stats.tireWeight,cost:stats.tireCost,spaces:0,durability:{value:tire.value,max:tire.max}}});
      tire.value=0;tire.missing=true;
    } else if(operation==="replaceTire") {tire.value=stats.tireDP;tire.max=stats.tireDP;tire.missing=false;}
    else {
      if(stock.system.kind==="tire") {tire.value=stock.system.durability.value;tire.max=stock.system.durability.max;tire.missing=false;}
      else {const data=foundry.utils.deepClone(stock);delete data._id;delete data.id;if(!stock.inventoryId.startsWith("legacy-"))data.flags={...data.flags,[ID]:{...data.flags?.[ID],installedFrom:stock.inventoryId}};delete data.inventoryId;delete data.originActorUuid;delete data.purchaseCost;delete data.txId;if(LINK_KINDS.includes(data.system.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});itemEffects.push(()=>actor.createEmbeddedDocuments("Item",[data]));}
      service.salvaged.splice(index,1);
    }
    if(tire) {
      const activeSuspension=installedWorking(actor.items.contents,"activeSuspension");
      const handlingClass=stats.handlingClass-tireCondition(tires,{activeSuspension}).penalty+terrainHandling(actor.system.design,actor.system.conditions);
      Object.assign(actorEffects,{"system.equipmentHandling":equipmentHandling(actor.items.contents,actor.system.conditions,actor.system.speed,actor.system.design),"system.activeSuspension":activeSuspension,"system.tires":tires,"system.handlingClass":handlingClass,"system.handling":Math.max(-6,handlingClass),"system.turnState.driverPenalty":0});
    }
  }
  // The item must exist before the stock is released: a creation a hook cancels (no error) installs nothing.
  // The entry is marked installing first, and only the service write that releases it clears the mark: an item
  // created in a way that can't be confirmed (another item added meanwhile, its installedFrom mark dropped) leaves
  // the entry refused, never installable twice. Its item is the one with the installedFrom mark.
  const legacy=Boolean(stock?.inventoryId?.startsWith("legacy-"));
  if(itemEffects.length&&!legacy)await markInstalling(actor,stock.inventoryId,true);
  const before=new Set(actor.items.contents.map(item=>item.id)),results=[];
  for(const effect of itemEffects)results.push(await effect());
  const found=!itemEffects.length||(legacy?results.every(result=>Array.isArray(result)&&result.length)&&actor.items.contents.length>before.size:installedFrom(actor,stock.inventoryId));
  if(itemEffects.length&&!found&&!legacy&&actor.items.contents.some(item=>!before.has(item.id)))throw new Error(`${stock.name}: an item was created that can't be confirmed as this part (its installation mark is missing). The entry stays in the parts inventory, marked installing, and is refused until the GM checks the vehicle's equipment and clears or removes it.`);
  if(itemEffects.length&&!found&&!legacy){await markInstalling(actor,stock.inventoryId,false);}
  if(itemEffects.length&&!found)throw new Error(`${stock.name}: the installed item was not created (its creation was cancelled); nothing was installed, and the part stays in the parts inventory.`);
  // Expected values are taken before the write, so a wrapper editing the submitted record in place changes only that.
  const logLength=service.log.length;
  await applyFundsTransaction(actor,{delta:attempt.success?-cost:0,kind:`service-${operation}`,label:stock?.name??tire.label,insufficient:`A new matching tire requires $${cost}.`},{"system.service":service,...actorEffects});
  // Read back even when the update resolved: an installed part whose entry is still held, or a record without this attempt, is not reported as done.
  const saved=actor.system.service??{},held=stock&&!legacy&&attempt.success&&operation==="installPart"&&(saved.salvaged??[]).some(entry=>entry?.inventoryId===stock.inventoryId);
  if(held||(saved.log??[]).length!==logLength)throw new Error(`${stock?.name??tire.label}: the service record was not saved${held?"; the part was installed, but its entry is still in the parts inventory and cannot be installed again, so remove it there":""}. Check the vehicle's service record before doing anything else.`);
  if(attempt.success&&operation==="installPart"&&stock.system.kind!=="tire")await recalculate?.();
  return `${stock?.name??tire.label}: ${operation} ${attempt.success?"succeeded":"failed"}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
}

const INSTALLING="An installation of this part may be partly saved; check the vehicle's equipment, then clear the entry's installing mark or remove the entry.";
// Writes or clears an entry's installing mark, confirmed by reading it back; marking failure stops before any item is created.
async function markInstalling(actor,inventoryId,installing) {
  const salvaged=foundry.utils.deepClone(actor.system.service?.salvaged??[]).map(entry=>entry?.inventoryId===inventoryId?(installing?{...entry,installing:true}:(({installing:_,...rest})=>rest)(entry)):entry);
  try{await actor.update({"system.service.salvaged":salvaged});}catch{}
  const entry=(actor.system.service?.salvaged??[]).find(item=>item?.inventoryId===inventoryId);
  if(Boolean(entry?.installing)!==installing)throw new Error(installing?"The installation could not begin (its mark was not saved), so nothing was installed.":`Nothing was installed, but the entry's installing mark could not be cleared. ${INSTALLING}`);
}
// Whether an item was installed from this parts inventory entry (the mark installPart gives it).
const installedFrom=(actor,inventoryId)=>actor.items.some(item=>item.flags?.[ID]?.installedFrom===inventoryId);

export async function transferInventory(actor,payload,user) {
  const destination=await fromUuid(payload.destinationUuid);
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  const source=withoutFunds(foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]}));
  source.salvaged.forEach((part,index)=>{part.inventoryId??=`legacy-${index}`;});
  const index=source.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6));
  if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
  validateRulesContext(source.salvaged[index].system.rules);
  const target=withoutFunds(foundry.utils.deepClone(destination.system.service??{minutes:0,log:[],salvaged:[]}));
  target.salvaged.forEach((part,index)=>{part.inventoryId??=`legacy-${index}`;});
  const [part]=source.salvaged.splice(index,1);
  // A purchased part's payment is checked here, in the paying vehicle's ledger; the moved part carries no receipt.
  if(part.txId!==undefined&&actor.system.service?.ledger?.[part.txId]?.delta!==-part.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before transferring it.");
  // An entry already installed here (installedFrom), or perhaps being installed, can't move on to be installed again.
  if(part.installing)throw new Error(INSTALLING);
  if(!part.inventoryId.startsWith("legacy-")&&installedFrom(actor,part.inventoryId))throw new Error("This part is already installed on this vehicle; remove its parts inventory entry instead of transferring it.");
  delete part.txId;
  let key=part.inventoryId;
  for(let suffix=0;target.salvaged.some(entry=>entry.inventoryId===key);suffix++)key=`${foundry.utils.randomID()}-${target.log.length}-${suffix}`;
  part.inventoryId=key;
  part.originActorUuid??=actor.uuid;
  source.log.push({operation:"transferOut",target:part.name,destinationUuid:destination.uuid,part:foundry.utils.deepClone(part)});
  target.log.push({operation:"transferIn",target:part.name,sourceUuid:actor.uuid});target.salvaged.push(part);
  await actor.update({"system.service":source});await destination.update({"system.service":target});
  return `${part.name}: transferred from ${actor.name} to ${destination.name}.`;
}
