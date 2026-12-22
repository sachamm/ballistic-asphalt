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
  // An entry stored without an id (legacy) is selected as legacy-<index>; every other entry by its stored id.
  service.salvaged=service.salvaged.map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  const unkeyed=at=>(actor.system.service?.salvaged??[])[at]?.inventoryId===undefined;
  const stats=designFor(),tires=foundry.utils.deepClone(actor.system.tires);
  const tireSpec=()=>Object.fromEntries(["tire","steelbelt","radial","offroad","tireFireproof"].map(key=>[key,actor.system.design[key]??false]).concat([["cycle",actor.system.design.body.startsWith("cycle")]]));
  let stock,index,tire,cost=0,difficulty="trivial",legacy=false;
  if(operation==="installPart") {
    if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
    index=service.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6));
    if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
    stock=service.salvaged[index];legacy=unkeyed(index);
    validateRulesContext(stock.system.rules);
    if(stock.system.kind==="rollCage")throw new Error("An integral roll frame cannot be retrofitted from salvage.");
    if(stock.system.durability.value<=0)throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
    // A purchased part needs its payment in the ledger; an entry an installed item came from is not installed again.
    if(stock.txId!==undefined&&actor.system.service?.ledger?.[stock.txId]?.delta!==-stock.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before installing it.");
    // An entry with a saved installation resumes it; otherwise one an installed item came from is not installed again.
    if(stock.installing!==undefined&&!savedInstallation(stock.installing))throw new Error(INSTALLING);
    if(stock.installing===undefined&&!legacy&&installedFrom(actor,stock.inventoryId))throw new Error("This inventory entry was already installed; remove it from the parts inventory.");
    if(stock.system.kind==="tire") {
      const target=finite(payload.tire,"Destination tire",{min:0,max:tires.length-1,integer:true});tire=tires[target];
      if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before fitting a tire.");
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      if(Object.entries(tireSpec()).some(([key,value])=>stock.tireSpec?.[key]!==value))throw new Error("The salvaged tire must match the vehicle's tire specification.");
    } else if(stock.installing!==undefined&&actor.items.get(stock.installing.itemId)) {
      // A saved installation whose item exists only finishes its record: the item is not checked against itself.
      difficulty=installationProcedure(stock).difficulty;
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
  // A saved installation (the roll succeeded, its item may exist) resumes without rolling again.
  const resumed=operation==="installPart"&&stock.installing!==undefined?stock.installing:null;
  let attempt,logEntry,portableShop;
  if(resumed){attempt={success:true,minutes:resumed.minutes};logEntry=resumed.log;portableShop=logEntry.portableShop;}
  else {
    const shop=await resolvePortableShop(actor,person,payload.tools,roll);portableShop=shop.portableShop;
    attempt=maintenanceAttempt({skill:characterSkill(person.system,"mechanic"),difficulty,tools:shop.tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
    logEntry={operation,target:stock?.name??tire.label,mechanicId:person.id,tools:shop.tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt};
  }
  // The service record, tire changes and payment are one actor update with the keyed ledger entry, built from the
  // vehicle's service record as it is then (only this entry, this log entry and these minutes change). Only a new
  // tire is paid, and it has no item.
  const actorEffects={};let added=null,item=null;
  if(attempt.success) {
    if(operation==="salvageTire") {
      added={inventoryId:`${foundry.utils.randomID()}-${(actor.system.service?.log??[]).length+1}`,name:`${tire.label} (${actor.system.design.tire})`,type:"component",tireSpec:tireSpec(),system:{kind:"tire",repairClass:"tire",weight:stats.tireWeight,cost:stats.tireCost,spaces:0,durability:{value:tire.value,max:tire.max}}};
      tire.value=0;tire.missing=true;
    } else if(operation==="replaceTire") {tire.value=stats.tireDP;tire.max=stats.tireDP;tire.missing=false;}
    else if(stock.system.kind==="tire") {tire.value=stock.system.durability.value;tire.max=stock.system.durability.max;tire.missing=false;}
    else item=true;
    if(tire) {
      const activeSuspension=installedWorking(actor.items.contents,"activeSuspension");
      const handlingClass=stats.handlingClass-tireCondition(tires,{activeSuspension}).penalty+terrainHandling(actor.system.design,actor.system.conditions);
      Object.assign(actorEffects,{"system.equipmentHandling":equipmentHandling(actor.items.contents,actor.system.conditions,actor.system.speed,actor.system.design),"system.activeSuspension":activeSuspension,"system.tires":tires,"system.handlingClass":handlingClass,"system.handling":Math.max(-6,handlingClass),"system.turnState.driverPenalty":0});
    }
  }
  // A part installed as an item: the attempt and the item's id are saved on its entry first (a legacy entry gets a
  // lasting id then), and the item is created with that id. Whether creation throws, returns nothing or a hook drops
  // its flags, the item is found by that id, so a retry resumes the same attempt and never creates a second item.
  if(item) {
    // The item's id also names the attempt in its log entry, so finishing it never records it twice.
    const itemId=resumed?.itemId??foundry.utils.randomID(16);
    if(!resumed)logEntry={...logEntry,attempt:itemId};
    const installing=resumed??{itemId,log:logEntry,minutes:attempt.minutes};
    if(!resumed)stock=await saveInstallation(actor,index,stock,installing,legacy);
    if(!actor.items.get(installing.itemId)) {
      const data=foundry.utils.deepClone(stock);delete data.id;delete data.inventoryId;delete data.originActorUuid;delete data.purchaseCost;delete data.txId;delete data.installing;
      data._id=installing.itemId;data.flags={...data.flags,[ID]:{...data.flags?.[ID],installedFrom:stock.inventoryId}};
      if(LINK_KINDS.includes(data.system.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});
      let failure=null;
      try{await actor.createEmbeddedDocuments("Item",[data],{keepId:true});}catch(error){failure=error;}
      if(!actor.items.get(installing.itemId))throw new Error(`${stock.name}: the installed item was not created (${failure?.message??"its creation was cancelled"}); nothing was installed. The part stays in the parts inventory with this successful attempt saved: install it again to finish without another roll.`);
    }
  }
  // Built from the record as it is now. A resumed attempt whose log entry is already saved adds neither it nor its minutes again.
  const current=actor.system.service??{},recorded=Boolean(logEntry.attempt)&&(current.log??[]).some(entry=>entry?.attempt===logEntry.attempt);
  const log=recorded?[...(current.log??[])]:[...(current.log??[]),logEntry],minutes=(current.minutes??0)+(recorded?0:attempt.minutes);
  const legacyNow=legacy&&!item;
  let salvaged=[...(current.salvaged??[])];
  if(attempt.success&&operation==="installPart")salvaged=salvaged.filter((entry,at)=>!(legacyNow?entry?.inventoryId===undefined&&at===index:entry?.inventoryId===stock.inventoryId));
  if(added)salvaged.push(added);
  await applyFundsTransaction(actor,{delta:attempt.success?-cost:0,kind:`service-${operation}`,label:stock?.name??tire.label,insufficient:`A new matching tire requires $${cost}.`},{"system.service.salvaged":salvaged,"system.service.log":log,"system.service.minutes":minutes,...actorEffects});
  // Read back field by field, even when the update resolved: what was not saved is named, so nothing is repeated blindly.
  const saved=actor.system.service??{},missing=[];
  if(attempt.success&&operation==="installPart"&&!legacyNow&&(saved.salvaged??[]).some(entry=>entry?.inventoryId===stock.inventoryId))missing.push("the parts inventory entry was not released");
  const logged=logEntry.attempt?(saved.log??[]).some(entry=>entry?.attempt===logEntry.attempt):(saved.log??[]).length===log.length;
  if(!logged)missing.push("the service log entry was not saved");
  if(saved.minutes!==minutes)missing.push(logged?`the ${attempt.minutes} service minutes were not added; add them by hand`:"the service minutes were not added");
  if(missing.length)throw new Error(`${stock?.name??tire.label}: the service record was only partly saved (${missing.join("; ")}).${item&&!logged?" The part was installed, and its entry keeps the saved attempt: install it again to finish recording it (it is not installed twice).":item?" Its entry keeps the saved attempt: install it again to release it; the log entry is not added again.":""} Check the vehicle's service record before doing anything else.`);
  if(attempt.success&&operation==="installPart"&&stock.system.kind!=="tire")await recalculate?.();
  return `${stock?.name??tire.label}: ${operation} ${attempt.success?"succeeded":"failed"}${resumed?" (resumed from its saved attempt)":""}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
}

const INSTALLING="This part's saved installation is unreadable; the GM checks the vehicle's equipment, then removes the entry or its installing record.";
// A saved installation: the new item's id, the attempt's log entry and its minutes.
const savedInstallation=value=>Boolean(value)&&typeof value==="object"&&typeof value.itemId==="string"&&/^[A-Za-z0-9]{1,32}$/.test(value.itemId)&&Boolean(value.log)&&typeof value.log==="object"&&value.log.success===true&&Number.isFinite(value.minutes)&&value.minutes>=0;
// Saves the attempt on its entry before the item is created, read back; a legacy entry (no id) is found by its
// position and unchanged content and given a lasting id. Returns the entry as saved.
async function saveInstallation(actor,index,stock,installing,legacy) {
  const current=foundry.utils.deepClone(actor.system.service?.salvaged??[]);
  const {inventoryId:_,...content}=stock,at=legacy?index:current.findIndex(entry=>entry?.inventoryId===stock.inventoryId);
  // The entry must still be the one validated before the roll: same durability, data and payment.
  const same=entry=>{if(!entry)return false;const {inventoryId:id,...rest}=entry;return (legacy?id===undefined:id===stock.inventoryId)&&canonical(rest)===canonical(content);};
  if(at<0||!same(current[at]))throw new Error("The salvaged inventory entry changed during the installation; nothing was installed. Select it again.");
  const inventoryId=legacy?lastingId(current):stock.inventoryId;
  current[at]={...current[at],inventoryId,installing};
  try{await actor.update({"system.service.salvaged":current});}catch{}
  const saved=(actor.system.service?.salvaged??[]).find(entry=>entry?.inventoryId===inventoryId);
  if(saved?.installing?.itemId!==installing.itemId)throw new Error("The installation could not begin (its saved attempt was not recorded), so nothing was installed.");
  return foundry.utils.deepClone(saved);
}
// A new inventory id unused in these entries.
function lastingId(entries) {
  let id;do id=`${foundry.utils.randomID(16)}-part`;while(entries.some(entry=>entry?.inventoryId===id));
  return id;
}
// JSON with sorted keys, so stored and validated entries compare by value.
const canonical=value=>JSON.stringify(value,(key,entry)=>entry&&typeof entry==="object"&&!Array.isArray(entry)?Object.fromEntries(Object.keys(entry).sort().map(name=>[name,entry[name]])):entry);
// Whether an item was installed from this parts inventory entry (the mark installPart gives it).
const installedFrom=(actor,inventoryId)=>actor.items.some(item=>item.flags?.[ID]?.installedFrom===inventoryId);

export async function transferInventory(actor,payload,user) {
  const destination=await fromUuid(payload.destinationUuid);
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  const source=withoutFunds(foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]}));
  // Entries stored without an id are selected as legacy-<index> but keep no synthetic id; the moved part gets a lasting one.
  const index=source.salvaged.findIndex((part,at)=>(part.inventoryId??`legacy-${at}`)===payload.target.slice(6)),legacy=source.salvaged[index]?.inventoryId===undefined;
  if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
  validateRulesContext(source.salvaged[index].system.rules);
  const target=withoutFunds(foundry.utils.deepClone(destination.system.service??{minutes:0,log:[],salvaged:[]}));
  const [part]=source.salvaged.splice(index,1);
  // A purchased part's payment is checked here, in the paying vehicle's ledger; the moved part carries no receipt.
  if(part.txId!==undefined&&actor.system.service?.ledger?.[part.txId]?.delta!==-part.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before transferring it.");
  // An entry already installed here (installedFrom), or with an installation saved, can't move on to be installed again.
  if(part.installing!==undefined)throw new Error("This part's installation is saved on this vehicle; install it again here to finish it, or the GM removes the entry.");
  if(!legacy&&installedFrom(actor,part.inventoryId))throw new Error("This part is already installed on this vehicle; remove its parts inventory entry instead of transferring it.");
  delete part.txId;
  part.inventoryId=legacy||target.salvaged.some(entry=>entry.inventoryId===part.inventoryId)?lastingId(target.salvaged):part.inventoryId;
  part.originActorUuid??=actor.uuid;
  source.log.push({operation:"transferOut",target:part.name,destinationUuid:destination.uuid,part:foundry.utils.deepClone(part)});
  target.log.push({operation:"transferIn",target:part.name,sourceUuid:actor.uuid});target.salvaged.push(part);
  await actor.update({"system.service":source});await destination.update({"system.service":target});
  return `${part.name}: transferred from ${actor.name} to ${destination.name}.`;
}
