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
import {sameFacts} from "./component-hits.mjs";
const ID="ballistic-asphalt";

// Installing from the parts inventory follows the hit-progress pattern (component-hits.mjs):
// 1. Plan: validate, and take one snapshot before any wait (the whole entry, the destination tire, the service
//    minutes and log length).
// 2. Roll, keeping every die in a step record on the entry, keyed by an installation token and saved (read back)
//    with the inputs the outcome depends on before anything is applied. A retry replays those dice and stops for
//    the GM if the inputs differ, so an attempt is never rolled twice.
// 3. A part installed as an Item is created with the token as its id (keepId): a retry finds it by that id.
// 4. One commit, compared synchronously with the snapshot just before: the entry released (or its step record
//    cleared on a failed roll), the minutes, the log entry and any tire change, with the token as the marker and
//    the ledger entry, in one update. A partial commit stops for the GM.
const RECONCILE_INSTALL="The GM checks the vehicle's equipment, service minutes, service log and parts inventory, applies by hand whatever of this installation is missing, then removes the entry's saved installation or the entry.";
const MARKER="lastInstallation";
export async function inventoryService(actor,payload,person,roll,designFor,recalculate) {
  assertSupportedRecord(actor);assertSupportedRecord(person);
  payload={...payload,tools:mechanicToolChoice(person.items.contents,payload.tools)};
  assertPortableShop(actor,payload.tools);
  const operation=payload.operation;
  const stats=designFor(),tires=foundry.utils.deepClone(actor.system.tires);
  const tireSpec=()=>Object.fromEntries(["tire","steelbelt","radial","offroad","tireFireproof"].map(key=>[key,actor.system.design[key]??false]).concat([["cycle",actor.system.design.body.startsWith("cycle")]]));
  let stock=null,index=-1,legacy=false,step=null,tire,tireIndex=null,cost=0,difficulty="trivial";
  if(operation==="installPart") {
    if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
    ({index,legacy,stock}=selectEntry(actor.system.service?.salvaged??[],payload.target.slice(6)));
    if(stock.installation!==undefined&&!stepRecord(stock.installation))throw new Error(`This part's saved installation is unreadable; nothing was applied. ${RECONCILE_INSTALL}`);
    step=stock.installation??null;
    validateRulesContext(stock.system.rules);
    if(stock.system.kind==="rollCage")throw new Error("An integral roll frame cannot be retrofitted from salvage.");
    if(stock.system.durability.value<=0)throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
    // A purchased part needs its payment in the ledger; an entry an installed item came from is not installed again.
    if(stock.txId!==undefined&&actor.system.service?.ledger?.[stock.txId]?.delta!==-stock.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before installing it.");
    if(!step&&!legacy&&installedFrom(actor,stock.inventoryId))throw new Error("This inventory entry was already installed; remove it from the parts inventory.");
    if(stock.system.kind==="tire") {
      tireIndex=finite(payload.tire,"Destination tire",{min:0,max:tires.length-1,integer:true});tire=tires[tireIndex];
      if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before fitting a tire.");
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      if(Object.entries(tireSpec()).some(([key,value])=>stock.tireSpec?.[key]!==value))throw new Error("The salvaged tire must match the vehicle's tire specification.");
    } else {
      // Classic p. 41: installing a part uses the same roll as repairing it.
      difficulty=installationProcedure(stock).difficulty;
      // A saved installation whose item exists only finishes its record: the item is not checked against itself.
      if(!(step&&actor.items.get(step.token))) {
        if(stock.system.kind==="wheelguard"&&actor.items.some(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.guardCorner===stock.system.guardCorner))throw new Error("This wheel position already has a shroud.");
        if(stock.system.kind==="plant"&&actor.items.some(item=>item.system.kind==="plant"))throw new Error("Salvage the installed power unit first.");
        if(stock.system.kind==="plant"&&stock.system.durability.max!==stats.plantDP)throw new Error("The salvaged power unit does not match the design.");
        const proposed=designFor([...actor.items.contents.map(item=>item.toObject()),stock]);
        if(!proposed.valid)throw new Error(proposed.errors.join(" "));
      }
    }
  } else {
    if(!payload.target?.startsWith("tire:"))throw new Error("Choose a tire position.");
    tireIndex=finite(Number(payload.target.slice(5)),"Tire position",{min:0,max:tires.length-1,integer:true});tire=tires[tireIndex];
    if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before servicing a tire.");
    if(operation==="salvageTire"&&tire.missing)throw new Error("This tire was already removed.");
    if(operation==="replaceTire") {
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      cost=stats.tireCost;if(fundsBalance(actor.system.service)<cost)throw new Error(`A new matching tire requires $${cost}.`);
    }
  }
  // The entry is found by its stored id; a legacy entry by its position until its step record gives it a lasting id.
  let entryId=legacy?null:stock?.inventoryId??null;
  const locate=()=>{const entries=actor.system.service?.salvaged??[];return entryId?entries.findIndex(entry=>entry?.inventoryId===entryId):entries[index]?.inventoryId===undefined?index:-1;};
  const content=entry=>{if(!entry)return null;const {inventoryId:_,installation:__,...rest}=entry;return plainCopy(rest);};
  // One snapshot of everything the outcome and the commit depend on: the entry, the destination tire, the mechanic,
  // and the service minutes and log length the commit writes from. It is saved with the dice, so a retry after a
  // partial commit (time saved without the rest, say) stops instead of counting anything twice.
  const snapshot=()=>({entry:stock?content((actor.system.service?.salvaged??[])[locate()]):null,tire:tireIndex===null?null:plainCopy(actor.system.tires[tireIndex]??null),person:person.id,skill:characterSkill(person.system,"mechanic"),wounded:person.system.health.value===2,tools:payload.tools,operation,minutes:actor.system.service?.minutes??0,log:(actor.system.service?.log??[]).length});
  const planned=snapshot();
  if(step&&actor.flags?.[ID]?.[MARKER]===step.token)throw new Error(`This installation's commit was saved only in part (its marker is saved, but the entry still holds the attempt); nothing more was applied. ${RECONCILE_INSTALL}`);
  if(step&&!sameFacts(step.inputs,planned))throw new Error(`The part, the destination tire, the mechanic or the service record changed since this installation was rolled; nothing more was applied. ${RECONCILE_INSTALL}`);
  const token=step?.token??(stock?foundry.utils.randomID(16):null),dice=stepRolls(step?.dice,roll);
  const shop=await resolvePortableShop(actor,person,payload.tools,dice),portableShop=shop.portableShop;
  const attempt=maintenanceAttempt({skill:planned.skill,difficulty,tools:shop.tools,dice:(await dice("2d6")).total,wounded:planned.wounded});
  const logEntry={operation,target:stock?.name??tire.label,mechanicId:person.id,tools:shop.tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt,...(token?{attempt:token}:{})};
  const unchanged=()=>sameFacts(snapshot(),planned);
  if(stock&&!step) {
    // The step record: the dice and the inputs, saved (read back) before anything is applied.
    if(!unchanged())throw new Error("The part, the destination tire or the service record changed during the roll; nothing was applied. Select it again.");
    const record={token,dice:dice.kept(),inputs:planned},expected=plainCopy(record),entries=foundry.utils.deepClone(actor.system.service?.salvaged??[]),at=locate();
    if(legacy)entryId=lastingId(entries);
    entries[at]={...entries[at],inventoryId:entryId,installation:record};
    try{await actor.update({"system.service.salvaged":entries});}catch{}
    const saved=(actor.system.service?.salvaged??[]).find(entry=>entry?.inventoryId===entryId);
    if(!saved||!sameFacts(saved.installation??null,expected)||!sameFacts(content(saved),planned.entry))throw new Error("The installation could not begin (its roll was not saved as made), so nothing was applied. Select it again.");
    step=saved.installation;
  } else if(step)dice.kept();
  // The service record, tire changes and payment are one actor update with the keyed ledger entry.
  const actorEffects={};let added=null,item=false;
  if(attempt.success) {
    if(operation==="salvageTire") {
      added={inventoryId:lastingId(actor.system.service?.salvaged??[]),name:`${tire.label} (${actor.system.design.tire})`,type:"component",tireSpec:tireSpec(),system:{kind:"tire",repairClass:"tire",weight:stats.tireWeight,cost:stats.tireCost,spaces:0,durability:{value:tire.value,max:tire.max}}};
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
  // The installed Item has the token as its id, so whatever creation returned or threw, it is found by that id.
  if(item&&!actor.items.get(token)) {
    if(installedFrom(actor,entryId))throw new Error(`${stock.name}: an item from this entry exists under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
    if(!unchanged())throw new Error("The part, the destination tire or the service record changed during the installation; nothing was installed. Install it again to use the saved roll, once the GM has checked what changed.");
    const data=foundry.utils.deepClone(stock);delete data.id;delete data.inventoryId;delete data.originActorUuid;delete data.purchaseCost;delete data.txId;delete data.installation;
    data._id=token;data.flags={...data.flags,[ID]:{...data.flags?.[ID],installedFrom:entryId}};
    if(LINK_KINDS.includes(data.system.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});
    let failure=null;
    try{await actor.createEmbeddedDocuments("Item",[data],{keepId:true});}catch(error){failure=error;}
    if(!actor.items.get(token)) {
      if(installedFrom(actor,entryId))throw new Error(`${stock.name}: the item was created under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
      throw new Error(`${stock.name}: the installed item was not created (${failure?.message??"its creation was cancelled"}); nothing was installed. The part stays in the parts inventory with this attempt saved: install it again to finish without another roll.`);
    }
  }
  // The commit, built from the snapshot after a synchronous check that nothing changed since it was taken.
  if(!unchanged())throw new Error(`The part, the destination tire or the service record changed during the installation; nothing more was applied.${item?" The item is installed, and the entry keeps its saved attempt: install it again to finish recording it, without another roll or a second item.":" Install it again to use the saved roll."}`);
  const entries=[...(actor.system.service?.salvaged??[])],at=locate();
  if(stock&&attempt.success)entries.splice(at,1);else if(stock)entries[at]=(({installation:_,...rest})=>rest)(entries[at]);
  if(added)entries.push(added);
  const log=[...(actor.system.service?.log??[]),logEntry],minutes=planned.minutes+attempt.minutes;
  const marker=token?{[`flags.${ID}.${MARKER}`]:token}:{};
  let failure=null;
  try{await applyFundsTransaction(actor,{delta:attempt.success?-cost:0,kind:`service-${operation}`,label:stock?.name??tire.label,insufficient:`A new matching tire requires $${cost}.`},{"system.service.salvaged":entries,"system.service.log":log,"system.service.minutes":minutes,...actorEffects,...marker});}catch(error){failure=error;}
  // Read back whether or not it threw: marker, entry, log and minutes all saved means done; none means nothing applied.
  const service=actor.system.service??{},current=(service.salvaged??[])[locate()],logged=(service.log??[]).length===log.length&&sameFacts(service.log.at(-1),logEntry);
  const checks=[!token||actor.flags?.[ID]?.[MARKER]===token,stock?(attempt.success?locate()<0:current?.installation===undefined):true,logged,service.minutes===minutes];
  if(!checks.every(Boolean)) {
    const reason=failure?` (${failure.message})`:"";
    if(!checks.some(Boolean)||sameFacts(snapshot(),planned))throw new Error(`${stock?.name??tire.label}: the service record was not saved${reason}; nothing of it was applied.${token?` Install it again to finish without another roll${item?" or a second item":""}.`:""}`);
    throw new Error(`${stock?.name??tire.label}: the service record was only partly saved${reason}. ${RECONCILE_INSTALL}`);
  }
  if(failure)console.warn("ballistic-asphalt | service record saved with an error",failure);
  if(attempt.success&&operation==="installPart"&&stock.system.kind!=="tire")await recalculate?.();
  return `${stock?.name??tire.label}: ${operation} ${attempt.success?"succeeded":"failed"}${step&&dice.replayed?" (resumed from its saved roll)":""}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
}

const plainCopy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
// One parts inventory entry by its selector: the stored id, or legacy-<index> for an entry stored without one. Two
// entries answering to one selector are refused rather than guessed between.
function selectEntry(entries,selector) {
  const matches=entries.map((entry,at)=>(entry?.inventoryId??`legacy-${at}`)===selector?at:-1).filter(at=>at>=0);
  if(!matches.length)throw new Error("The salvaged inventory entry has changed; select it again.");
  if(matches.length>1)throw new Error("Two parts inventory entries answer to this selection; the GM gives one of them another id first.");
  const [index]=matches;
  return {index,legacy:entries[index].inventoryId===undefined,stock:{...foundry.utils.deepClone(entries[index]),inventoryId:selector}};
}
// A saved step record: its token (a document id), its dice and the inputs they were rolled for.
const isRoll=value=>Boolean(value)&&typeof value.formula==="string"&&Number.isFinite(value.total)&&Array.isArray(value.dice);
const stepRecord=value=>Boolean(value)&&typeof value==="object"&&typeof value.token==="string"&&/^[A-Za-z0-9]{1,32}$/.test(value.token)&&Array.isArray(value.dice)&&value.dice.every(isRoll)&&Boolean(value.inputs)&&typeof value.inputs==="object";
// The attempt's dice in order: replayed from the step record (other dice stop it), otherwise rolled and kept.
function stepRolls(saved,roll) {
  const dice=saved?structuredClone(saved):[];let next=0;
  const changed=()=>new Error(`This installation asked for other dice than it saved; nothing more was applied. ${RECONCILE_INSTALL}`);
  const recorded=async formula=>{
    if(next<dice.length){const kept=dice[next++];if(kept.formula!==formula)throw changed();recorded.replayed=true;return {total:kept.total,dice:[...kept.dice]};}
    if(saved)throw changed();
    const result=await roll(formula);dice.push({formula,total:result.total,dice:[...(result.dice??[])]});next++;return result;
  };
  recorded.kept=()=>{if(next!==dice.length)throw changed();return dice;};
  return recorded;
}

// A new inventory id unused in these entries.
function lastingId(entries) {
  let id;do id=`${foundry.utils.randomID(16)}-part`;while(entries.some(entry=>entry?.inventoryId===id));
  return id;
}
// Gives every entry stored without an id a lasting one, so no selector depends on an entry's position.
function keyEntries(entries) {
  for(const entry of entries)if(entry&&entry.inventoryId===undefined)entry.inventoryId=lastingId(entries);
  return entries;
}
// Whether an item was installed from this parts inventory entry (the mark installPart gives it).
const installedFrom=(actor,inventoryId)=>actor.items.some(item=>item.flags?.[ID]?.installedFrom===inventoryId);

export async function transferInventory(actor,payload,user) {
  const destination=await fromUuid(payload.destinationUuid);
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  const source=withoutFunds(foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]}));
  // Selected as installation selects it; then every entry on both vehicles gets a lasting id, so the selectors left
  // (persisted or legacy-<index>) are unique and no longer shift with positions.
  const {index,legacy}=selectEntry(source.salvaged,payload.target.slice(6));
  validateRulesContext(source.salvaged[index].system.rules);
  const target=withoutFunds(foundry.utils.deepClone(destination.system.service??{minutes:0,log:[],salvaged:[]}));
  const [part]=source.salvaged.splice(index,1);keyEntries(source.salvaged);keyEntries(target.salvaged);
  // A purchased part's payment is checked here, in the paying vehicle's ledger; the moved part carries no receipt.
  if(part.txId!==undefined&&actor.system.service?.ledger?.[part.txId]?.delta!==-part.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before transferring it.");
  // An entry already installed here (installedFrom), or with an installation saved, can't move on to be installed again.
  if(part.installation!==undefined)throw new Error("This part's installation is saved on this vehicle; install it again here to finish it, or the GM removes the entry.");
  if(!legacy&&installedFrom(actor,part.inventoryId))throw new Error("This part is already installed on this vehicle; remove its parts inventory entry instead of transferring it.");
  delete part.txId;
  part.inventoryId=legacy||target.salvaged.some(entry=>entry.inventoryId===part.inventoryId)?lastingId([...target.salvaged,...source.salvaged]):part.inventoryId;
  part.originActorUuid??=actor.uuid;
  source.log.push({operation:"transferOut",target:part.name,destinationUuid:destination.uuid,part:foundry.utils.deepClone(part)});
  target.log.push({operation:"transferIn",target:part.name,sourceUuid:actor.uuid});target.salvaged.push(part);
  await actor.update({"system.service":source});await destination.update({"system.service":target});
  return `${part.name}: transferred from ${actor.name} to ${destination.name}.`;
}
