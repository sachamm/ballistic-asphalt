// SPDX-License-Identifier: GPL-3.0-only
import {finite} from "../rules/validation.mjs";
import {maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {conscious} from "../rules/personal-effects.mjs";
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
import {fundsBalance,withoutFunds,FundsRefusal} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction,inFundsScope,nextTransactionId} from "./funds.mjs";
import {canonical,sameFacts} from "./component-hits.mjs";
import {storedHolds} from "./original-armor.mjs";
const ID="ballistic-asphalt";

// Installing from the parts inventory follows the hit-progress pattern (component-hits.mjs):
// 0. Entries stored without an id get lasting ids first, in one write read back whole, so nothing is selected or
//    removed by its position.
// 1. Plan: validate, and take one snapshot of everything the plan reads before any wait: the vehicle record (all of
//    it but the parts inventory, log and funds), its items, the entry, the service record, the payment, the funds
//    balance, the mechanic and their items, and the tools.
// 2. Roll, keeping every die in a step record on the entry, keyed by an installation token and saved (read back)
//    with a fingerprint of that snapshot before anything is applied. A retry replays those dice and stops for the
//    GM if the snapshot differs, so an attempt is never rolled twice or replayed against other inputs.
// 3. A part installed as an Item is created with the token as its id (keepId): a retry finds it by that id.
// 4. One commit, compared synchronously with the snapshot just before: the entry released (or its step record
//    cleared on a failed roll), the minutes, the log entry and any tire change, with the token as the marker and
//    the ledger entry, in one update. Every path of that update is read back: all as planned is done, all as
//    before is nothing applied (retry), anything else stops for the GM.
const RECONCILE_INSTALL="The GM checks the vehicle's equipment, service minutes, service log and parts inventory, applies by hand whatever of this installation is missing, then removes the entry's saved installation or the entry.";
const MARKER="lastInstallation";
// An error that stops for the GM: no caller reports it as installed or advises a retry.
export const reconcile=message=>Object.assign(new Error(message),{reconcile:true});
// The mechanic still able to do this job, checked synchronously before an installation writes: conscious and alive,
// with the skill, tools and wounds the job allows.
export function assertMechanicAble(person,difficulty,tools) {
  if(person?.type!=="driver"||!conscious(person.system))throw new Error("The mechanic is no longer conscious and able to work; nothing more was applied. Select the job again.");
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools,wounded:person.system.health.value===2});
}
export async function inventoryService(actor,payload,person,roll,designFor,recalculate) {
  assertSupportedRecord(actor);assertSupportedRecord(person);
  // Step 0, before anything is read for the plan.
  const selector=payload.operation==="installPart"&&payload.target?.startsWith("stock:")?await keyLegacyEntries(actor,payload.target.slice(6)):null;
  payload={...payload,tools:mechanicToolChoice(person.items.contents,payload.tools)};
  assertPortableShop(actor,payload.tools);
  const operation=payload.operation;
  const stats=designFor(),tires=foundry.utils.deepClone(actor.system.tires);
  const tireSpec=()=>Object.fromEntries(["tire","steelbelt","radial","offroad","tireFireproof"].map(key=>[key,actor.system.design[key]??false]).concat([["cycle",actor.system.design.body.startsWith("cycle")]]));
  let stock=null,step=null,tire,tireIndex=null,cost=0,difficulty="trivial";
  if(operation==="installPart") {
    if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
    ({stock}=selectEntry(actor.system.service?.salvaged??[],selector));
    if(stock.outgoing!==undefined)throw new Error("This part is being transferred to another vehicle; transfer it again to finish, or the GM resolves it.");
    if(stock.installation!==undefined&&!stepRecord(stock.installation))throw reconcile(`This part's saved installation is unreadable; nothing was applied. ${RECONCILE_INSTALL}`);
    step=stock.installation??null;
    validateRulesContext(stock.system.rules);
    if(stock.system.kind==="rollCage")throw new Error("An integral roll frame cannot be retrofitted from salvage.");
    if(stock.system.durability.value<=0)throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
    // A purchased part needs its payment in the ledger; an entry an installed item came from is not installed again.
    if(stock.txId!=null&&actor.system.service?.ledger?.[stock.txId]?.delta!==-stock.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before installing it.");
    if(!step&&installedFrom(actor,stock.inventoryId))throw new Error("This inventory entry was already installed; remove it from the parts inventory.");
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
  // The entry is found by its stored id (every entry has one by now).
  const entryId=stock?.inventoryId??null;
  const locate=()=>entryId?(actor.system.service?.salvaged??[]).findIndex(entry=>entry?.inventoryId===entryId):-1;
  // Every change to the parts inventory goes through a located index checked here: never -1 or another position.
  const located=()=>entryIndex(actor.system.service?.salvaged??[],entryId);
  const content=entry=>{if(!entry)return null;const {inventoryId:_,installation:__,...rest}=entry;return plainCopy(rest);};
  // One snapshot of everything the plan reads, taken whole rather than field by field: the vehicle record but its
  // parts inventory, log and funds (design, crew, conditions, speed, tires and handling), every item but the one
  // this installation creates (equipment, compatibility, portable shop cases), the entry, the rest of the service
  // record (minutes, armor stock, replacements), the log's length, the part's payment, the funds balance, and the
  // mechanic with their items (skill, wounds, tools, a portable shop they carry). Its fingerprint is saved with the
  // dice, so a retry after a partial commit (time saved without the rest, say) stops instead of counting anything
  // twice, and saved dice are never replayed against another portable shop or mechanic.
  const token=step?.token??(stock?foundry.utils.randomID(16):null);
  const snapshot=()=>{
    const {service={},...vehicle}=plainCopy(actor.system),{salvaged:_,log=[],...rest}=withoutFunds(service);
    let balance=null;try{balance=fundsBalance(service);}catch(error){if(!(error instanceof FundsRefusal))throw error;}
    return {operation,tireIndex,tools:payload.tools,vehicle,items:itemInputs(actor,token),entry:stock?content((service.salvaged??[])[locate()]):null,service:rest,log:log.length,payment:stock?.txId==null?null:plainCopy(service.ledger?.[stock.txId]??null),balance,mechanic:mechanicInputs(person)};
  };
  // The step record's seal binds the snapshot to the token and every saved die: a record altered after it was saved
  // (a die changed, say) fails the seal like changed inputs do, and nothing is replayed from it.
  const planned=snapshot(),seal=(token,dice)=>hashOf({inputs:planned,token,dice});
  if(step&&actor.flags?.[ID]?.[MARKER]===step.token)throw reconcile(`This installation's commit was saved only in part (its marker is saved, but the entry still holds the attempt); nothing more was applied. ${RECONCILE_INSTALL}`);
  if(step&&step.inputs!==seal(step.token,step.dice))throw reconcile(`The part, the vehicle, its equipment, the service record, the payment, the mechanic or the tools changed since this installation was rolled, or its saved record was altered; nothing more was applied. ${RECONCILE_INSTALL}`);
  const dice=stepRolls(step?.dice,roll);
  const shop=await resolvePortableShop(actor,person,payload.tools,dice),portableShop=shop.portableShop;
  const attempt=maintenanceAttempt({skill:planned.mechanic.skill,difficulty,tools:shop.tools,dice:(await dice("2d6")).total,wounded:planned.mechanic.wounded});
  const logEntry={operation,target:stock?.name??tire.label,mechanicId:person.id,tools:shop.tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt,...(token?{attempt:token}:{})};
  const unchanged=()=>sameFacts(snapshot(),planned);
  if(stock&&!step) {
    // The step record: the dice and the inputs, saved (read back) before anything is applied.
    if(!unchanged())throw new Error("The part, the vehicle, its equipment or the service record changed during the roll; nothing was applied. Select it again.");
    const kept=dice.kept(),record={token,dice:kept,inputs:seal(token,kept)},entries=foundry.utils.deepClone(actor.system.service?.salvaged??[]),at=located();
    entries[at]={...entries[at],installation:record};
    // The whole parts inventory written is compared with an independent copy of it, not only this entry.
    const {outcome}=await confirmedPaths(actor,{"system.service.salvaged":entries});
    if(outcome==="unchanged")throw new Error("The installation could not begin (its roll was not saved), so nothing was applied. Select it again.");
    if(outcome==="partial")throw reconcile(`The installation could not begin: the parts inventory was saved otherwise than its roll was written. Nothing was installed. ${RECONCILE_INSTALL}`);
    step=plainCopy(record);
  } else if(step)dice.kept();
  // The service record, tire changes and payment are one actor update with the keyed ledger entry.
  const actorEffects={};let added=null,item=false;
  if(attempt.success) {
    if(operation==="salvageTire") {
      added={inventoryId:lastingId(actor.system.service?.salvaged??[],actor),name:`${tire.label} (${actor.system.design.tire})`,type:"component",tireSpec:tireSpec(),system:{kind:"tire",repairClass:"tire",weight:stats.tireWeight,cost:stats.tireCost,spaces:0,durability:{value:tire.value,max:tire.max}}};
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
  // The data it is created from is planned from the entry; an independent copy is what the item is checked against.
  const data=item?installationData(stock,token,entryId):null,intendedItem=plainCopy(data);
  if(item&&!actor.items.get(token)) {
    if(installedFrom(actor,entryId))throw reconcile(`${stock.name}: an item from this entry exists under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
    if(!unchanged())throw new Error("The part, the vehicle, its equipment or the service record changed during the installation; nothing was installed. Install it again to use the saved roll, once the GM has checked what changed.");
    assertMechanicAble(person,difficulty,shop.tools);
    let failure=null;
    try{await actor.createEmbeddedDocuments("Item",[data],{keepId:true});}catch(error){failure=error;}
    if(!actor.items.get(token)) {
      if(installedFrom(actor,entryId))throw reconcile(`${stock.name}: the item was created under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
      throw new Error(`${stock.name}: the installed item was not created (${failure?.message??"its creation was cancelled"}); nothing was installed. The part stays in the parts inventory with this attempt saved: install it again to finish without another roll.`);
    }
  }
  // The created item, on the first try or found again on a retry, must hold every field planned for it (name, type,
  // all of its system data: mount, location, durability, ammunition, component data; its flags and provenance) before
  // the entry is released. Fields the item's schema adds are allowed; arrays are compared whole.
  if(item) {
    const created=actor.items.get(token),differs=["name","type","system","flags"].filter(key=>!storedHolds(plainCopy(created[key]),intendedItem[key]));
    if(differs.length)throw reconcile(`${stock.name}: the installed item does not match the part (${differs.join(", ")} differ); the part stays in the parts inventory and nothing more was applied. ${RECONCILE_INSTALL}`);
  }
  // The commit, built from the snapshot after a synchronous check that nothing changed since it was taken.
  if(!unchanged())throw new Error(`The part, the vehicle, its equipment or the service record changed during the installation; nothing more was applied.${item?" The item is installed, and the entry keeps its saved attempt: install it again to finish recording it, without another roll or a second item.":" Install it again to use the saved roll."}`);
  assertMechanicAble(person,difficulty,shop.tools);
  // Every log append is idempotent by its token: an attempt already in the log is never recorded again.
  if(token&&(actor.system.service?.log??[]).some(entry=>entry?.attempt===token))throw reconcile(`${stock.name}: this installation is already in the service log; nothing more was applied. ${RECONCILE_INSTALL}`);
  const entries=[...(actor.system.service?.salvaged??[])],at=stock?located():-1;
  if(stock&&attempt.success)entries.splice(at,1);else if(stock)entries[at]=(({installation:_,...rest})=>rest)(entries[at]);
  if(added)entries.push(added);
  const log=[...(actor.system.service?.log??[]),logEntry],minutes=(planned.service.minutes??0)+attempt.minutes;
  const marker=token?{[`flags.${ID}.${MARKER}`]:token}:{};
  const effects={"system.service.salvaged":entries,"system.service.log":log,"system.service.minutes":minutes,...actorEffects,...marker};
  // The ledger entry is planned here (its id and time fixed) so it is read back with the rest. As
  // applyFundsTransaction does, unpaid work takes an entry (a replay marker) only inside a command scope and with a
  // well-formed ledger; otherwise the effects are written alone. Paid work always takes one, or is refused.
  const delta=attempt.success?-cost:0,kind=`service-${operation}`,label=stock?.name??tire.label,insufficient=`A new matching tire requires $${cost}.`;
  const keyed=delta!==0||inFundsScope()&&(()=>{try{fundsBalance(actor.system.service);return true;}catch(error){if(error instanceof FundsRefusal)return false;throw error;}})();
  const txId=keyed?nextTransactionId():undefined,time=Date.now();
  // Every path of the planned update with its planned and present values, read back whether or not the write threw:
  // the effects (entry and its step record, log, minutes, tires and handling, salvaged tire, marker) and the ledger entry.
  const valueAt=(object,keys)=>keys.reduce((value,key)=>value?.[key],object);
  const writes=[...Object.entries(effects).map(([path,value])=>[path.split("."),value]),...(keyed?[[["system","service","ledger",txId],{delta:delta||0,kind,label:String(label),at:time}]]:[])].map(([keys,value])=>({keys,intended:plainCopy(value),before:plainCopy(valueAt(actor,keys))}));
  let failure=null;
  try{await applyFundsTransaction(actor,{txId,delta,kind,label,insufficient,at:time},plainCopy(effects));}catch(error){failure=error;}
  if(!writes.every(({keys,intended})=>sameFacts(valueAt(actor,keys),intended))) {
    const reason=failure?` (${failure.message})`:"";
    if(writes.every(({keys,before})=>sameFacts(valueAt(actor,keys),before)))throw new Error(`${label}: the service record was not saved${reason}; nothing of it was applied.${token?` Install it again to finish without another roll${item?" or a second item":""}.`:""}`);
    throw reconcile(`${label}: the service record was only partly saved${reason}. ${RECONCILE_INSTALL}`);
  }
  if(failure)console.warn("ballistic-asphalt | service record saved with an error",failure);
  if(attempt.success&&operation==="installPart"&&stock.system.kind!=="tire")await recalculate?.();
  return `${stock?.name??tire.label}: ${operation} ${attempt.success?"succeeded":"failed"}${step&&dice.replayed?" (resumed from its saved roll)":""}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
}

const plainCopy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
// The Item an entry is installed as: the entry without its inventory bookkeeping, with the token as its id and the
// entry as its provenance (installedFrom). Link members start empty.
function installationData(stock,token,entryId) {
  const data=foundry.utils.deepClone(stock);delete data.id;delete data.inventoryId;delete data.originActorUuid;delete data.purchaseCost;delete data.txId;delete data.installation;
  // An entry that arrived by transfer passes its transfer token to the item, the transfer's evidence of consumption.
  const transferIn=typeof data.transferIn==="string"?data.transferIn:null;delete data.transferIn;
  const {transferIn:_,...own}=data.flags?.[ID]??{};
  data._id=token;data.flags={...data.flags,[ID]:{...own,installedFrom:entryId,...(transferIn?{transferIn}:{})}};
  if(LINK_KINDS.includes(data.system.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});
  return data;
}
// One document update of whole values at field paths, read back whether or not it threw: an independent copy of each
// intended value and of each value before is compared with what is stored. saved: every path as intended; unchanged:
// every path as before; partial: anything else.
async function confirmedPaths(document,update) {
  const read=path=>path.split(".").reduce((value,key)=>value?.[key],document);
  const paths=Object.keys(update),intended=plainCopy(update),before=Object.fromEntries(paths.map(path=>[path,plainCopy(read(path))]));
  let failure=null;
  try{await document.update(plainCopy(update));}catch(error){failure=error;}
  if(paths.every(path=>sameFacts(read(path),intended[path])))return {outcome:"saved",failure};
  return {outcome:paths.every(path=>sameFacts(read(path),before[path]))?"unchanged":"partial",failure};
}
// The inputs a job reads from items (equipment, portable shop cases, carried tools), for a snapshot compared later.
export const itemInputs=(owner,skip=null)=>owner.items.contents.filter(item=>item.id!==skip).map(item=>({id:item.id,type:item.type,system:plainCopy(item.system),installedFrom:item.flags?.[ID]?.installedFrom??null})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
// The mechanic's inputs: their whole record but their campaign funds (skills, health, wounds, impairments such as
// unconsciousness or stunning, and any other condition), and their items.
export const mechanicInputs=person=>{const {campaign:_,...system}=plainCopy(person.system);return {id:person.id,skill:characterSkill(person.system,"mechanic"),wounded:person.system.health.value===2,system,items:itemInputs(person)};};
// A fingerprint of a snapshot (53-bit, of its canonical JSON): saved in the step record instead of the snapshot.
function hashOf(value) {
  const text=canonical(value)??"";let h1=0xdeadbeef,h2=0x41c6ce57;
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (4294967296*(2097151&h2)+(h1>>>0)).toString(16);
}
// An inventory id that is missing: undefined, null, blank or not a string. Such an entry is selected as legacy-<index>
// and gets a lasting id before anything else.
const missingId=id=>typeof id!=="string"||!id.trim();
// The position of the entry with this id, checked before any change: an entry that is gone, ambiguous or unkeyed stops.
function entryIndex(entries,id) {
  const found=missingId(id)?[]:entries.flatMap((entry,at)=>entry?.inventoryId===id?[at]:[]);
  if(found.length!==1)throw new Error("The parts inventory entry is no longer where it was read; nothing more was applied. Select it again.");
  return found[0];
}
// One parts inventory entry by its selector: the stored id, or legacy-<index> for an entry stored without one (an id
// that is undefined or null). Two
// entries answering to one selector are refused rather than guessed between.
function selectEntry(entries,selector) {
  const matches=entries.map((entry,at)=>(missingId(entry?.inventoryId)?`legacy-${at}`:entry.inventoryId)===selector?at:-1).filter(at=>at>=0);
  if(!matches.length)throw new Error("The salvaged inventory entry has changed; select it again.");
  if(matches.length>1)throw new Error("Two parts inventory entries answer to this selection; the GM gives one of them another id first.");
  const [index]=matches;
  return {index,stock:{...foundry.utils.deepClone(entries[index]),inventoryId:selector}};
}
// Before any entry is selected for removal, every entry stored without an id gets a lasting one, in one write read
// back whole. Returns the selector to use afterwards: the selected entry's lasting id.
async function keyLegacyEntries(actor,selector) {
  const stored=actor.system.service?.salvaged??[],{index}=selectEntry(stored,selector);
  if(stored.every(entry=>!entry||!missingId(entry.inventoryId)))return selector;
  const entries=keyEntries(foundry.utils.deepClone(stored),actor),chosen=entries[index].inventoryId;
  const {outcome}=await confirmedPaths(actor,{"system.service.salvaged":entries});
  if(outcome==="unchanged")throw new Error("The parts inventory entries stored without an id could not be given one (the write was not saved); nothing was applied. Select the part again.");
  if(outcome==="partial")throw new Error("The parts inventory was saved otherwise than written while its entries stored without an id were given one; nothing was installed or moved. The GM checks the parts inventory, then selects the part again.");
  return chosen;
}
// A saved step record: its token (a document id), its dice and the inputs they were rolled for.
const isRoll=value=>Boolean(value)&&typeof value.formula==="string"&&Number.isFinite(value.total)&&Array.isArray(value.dice);
const stepRecord=value=>Boolean(value)&&typeof value==="object"&&typeof value.token==="string"&&/^[A-Za-z0-9]{1,32}$/.test(value.token)&&Array.isArray(value.dice)&&value.dice.every(isRoll)&&typeof value.inputs==="string"&&/^[0-9a-f]{1,14}$/.test(value.inputs);
// The attempt's dice in order: replayed from the step record (other dice stop it), otherwise rolled and kept.
function stepRolls(saved,roll) {
  const dice=saved?structuredClone(saved):[];let next=0;
  const changed=()=>reconcile(`This installation asked for other dice than it saved; nothing more was applied. ${RECONCILE_INSTALL}`);
  const recorded=async formula=>{
    if(next<dice.length){const kept=dice[next++];if(kept.formula!==formula)throw changed();recorded.replayed=true;return {total:kept.total,dice:[...kept.dice]};}
    if(saved)throw changed();
    const result=await roll(formula);dice.push({formula,total:result.total,dice:[...(result.dice??[])]});next++;return result;
  };
  recorded.kept=()=>{if(next!==dice.length)throw changed();return dice;};
  return recorded;
}

// A new inventory id unused in these entries and by any item installed on this vehicle (installedFrom).
const takenId=(id,entries,actor)=>entries.some(entry=>entry?.inventoryId===id)||installedFrom(actor,id);
function lastingId(entries,actor) {
  let id;do id=`${foundry.utils.randomID(16)}-part`;while(takenId(id,entries,actor));
  return id;
}
// Gives every entry stored without an id a lasting one, so no selector depends on an entry's position.
function keyEntries(entries,actor) {
  for(const entry of entries)if(entry&&missingId(entry.inventoryId))entry.inventoryId=lastingId(entries,actor);
  return entries;
}
// Whether an item was installed from this parts inventory entry (the mark installPart gives it).
const installedFrom=(actor,inventoryId)=>actor.items.some(item=>item.flags?.[ID]?.installedFrom===inventoryId);

// A transfer is a resumable saga keyed by a transfer token, and no step destroys the only copy of the part:
// (a) the source entry is marked outgoing with the token, the destination and a full copy of the part (read back);
// (b) the destination, read live after (a), takes the part with the token as its transferIn marker, with its ids
//     recomputed against what it holds now (read back whole);
// (c) the source entry is removed by its token, with a transfer log entry holding the part (read back whole).
// Transferring the same entry again resumes from the step its saved state shows; a destination already holding the
// token skips (b). Anything else stops for the GM, with the full copy still on one vehicle.
const RECONCILE_TRANSFER="The GM checks both vehicles' parts inventories and service logs; the full part is on the source (marked outgoing) or on the destination (marked with this transfer).";
export async function transferInventory(actor,payload,user) {
  const destination=await fromUuid(payload.destinationUuid);
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  // Selected as installation selects it, after every entry here stored without an id got a lasting one (read back).
  const selector=await keyLegacyEntries(actor,payload.target.slice(6));
  const {stock:entry}=selectEntry(actor.system.service?.salvaged??[],selector),entryId=entry.inventoryId;
  validateRulesContext(entry.system.rules);
  const reason=result=>result.failure?` (${result.failure.message})`:"";
  let outgoing=entry.outgoing;
  if(outgoing!==undefined) {
    if(!outgoing||typeof outgoing.token!=="string"||!outgoing.part||typeof outgoing.part!=="object")throw reconcile(`This part's saved transfer is unreadable; nothing was moved. ${RECONCILE_TRANSFER}`);
    if(outgoing.destinationUuid!==destination.uuid)throw new Error("This part is being transferred to another vehicle; transfer it there to finish, or the GM resolves it.");
  } else {
    // A purchased part's payment is checked here, in the paying vehicle's ledger; the moved part carries no receipt.
    if(entry.txId!=null&&actor.system.service?.ledger?.[entry.txId]?.delta!==-entry.purchaseCost)throw new Error("This purchased part has no matching payment in the funds ledger; resolve it before transferring it.");
    // An entry already installed here (installedFrom), or with an installation saved, can't move on to be installed again.
    if(entry.installation!==undefined)throw new Error("This part's installation is saved on this vehicle; install it again here to finish it, or the GM removes the entry.");
    if(installedFrom(actor,entryId))throw new Error("This part is already installed on this vehicle; remove its parts inventory entry instead of transferring it.");
    // (a) Mark the entry outgoing with a full copy of the part as it will arrive. Nothing is removed yet.
    const part=foundry.utils.deepClone(entry);delete part.txId;part.originActorUuid??=actor.uuid;
    outgoing={token:foundry.utils.randomID(16),destinationUuid:destination.uuid,part};
    const entries=foundry.utils.deepClone(actor.system.service?.salvaged??[]),at=entryIndex(entries,entryId);
    entries[at]={...entries[at],outgoing};
    const marked=await confirmedPaths(actor,{"system.service.salvaged":entries});
    if(marked.outcome==="unchanged")throw new Error(`${entry.name}: the transfer was not saved${reason(marked)}; nothing was moved.`);
    if(marked.outcome==="partial")throw new Error(`${entry.name}: the transfer could not begin cleanly (${actor.name}'s parts inventory was saved otherwise than written); nothing was moved. The GM checks ${actor.name}'s parts inventory.`);
    outgoing=plainCopy(outgoing);
  }
  const {token}=outgoing;
  // (b) Delivery is proven only by a destination entry carrying the token that matches the outgoing copy, or by an
  // item installed there from it (its transferIn flag): consumption, so nothing is delivered twice. A log entry alone
  // proves nothing, and (b) is done again from the outgoing copy. Anything else stops for the GM.
  const bare=part=>{const {inventoryId:_,transferIn:__,installation:___,...rest}=part;return plainCopy(rest);};
  const held=(destination.system.service?.salvaged??[]).filter(item=>item?.transferIn===token),consumed=destination.items.some(item=>item.flags?.[ID]?.transferIn===token);
  if(held.length>1||held.length&&consumed)throw reconcile(`${entry.name}: ${destination.name} holds this transfer more than once; nothing more was applied. ${RECONCILE_TRANSFER}`);
  if(held.length&&!sameFacts(bare(held[0]),bare(outgoing.part)))throw reconcile(`${entry.name}: the part on ${destination.name} differs from the copy sent; nothing more was applied. ${RECONCILE_TRANSFER}`);
  if(!held.length&&!consumed) {
    const salvaged=keyEntries(foundry.utils.deepClone(destination.system.service?.salvaged??[]),destination),log=foundry.utils.deepClone(destination.system.service?.log??[]);
    const part={...foundry.utils.deepClone(outgoing.part),transferIn:token};
    // An id already used on the destination, by an entry there or by an item installed there from one, is replaced.
    if(missingId(part.inventoryId)||takenId(part.inventoryId,salvaged,destination))part.inventoryId=lastingId(salvaged,destination);
    salvaged.push(part);
    // The arrival is logged once per token, also when (b) is done again after only its log was saved.
    if(!log.some(item=>item?.operation==="transferIn"&&item.transfer===token))log.push({operation:"transferIn",target:part.name,sourceUuid:actor.uuid,transfer:token});
    const added=await confirmedPaths(destination,{"system.service.salvaged":salvaged,"system.service.log":log});
    if(added.outcome==="unchanged")throw new Error(`${entry.name}: ${destination.name}'s parts inventory was not saved${reason(added)}; the part stays on ${actor.name}, marked outgoing. Transfer it again to finish.`);
    if(added.outcome==="partial")throw reconcile(`${entry.name}: ${destination.name}'s parts inventory and log were saved only in part${reason(added)}. ${RECONCILE_TRANSFER}`);
  }
  // (c) The source entry, found again by its token, is removed with a transfer log entry holding the part.
  const entries=foundry.utils.deepClone(actor.system.service?.salvaged??[]),at=entryIndex(entries,entryId);
  if(entries[at]?.outgoing?.token!==token)throw reconcile(`${entry.name}: the source entry no longer holds this transfer; nothing more was applied. ${RECONCILE_TRANSFER}`);
  entries.splice(at,1);
  // The completion is logged once per token, also when only an earlier completion's log was saved.
  const log=foundry.utils.deepClone(actor.system.service?.log??[]);
  if(!log.some(item=>item?.operation==="transferOut"&&item.transfer===token))log.push({operation:"transferOut",target:entry.name,destinationUuid:destination.uuid,transfer:token,part:foundry.utils.deepClone(outgoing.part)});
  const removed=await confirmedPaths(actor,{"system.service.salvaged":entries,"system.service.log":log});
  if(removed.outcome==="unchanged")throw new Error(`${entry.name}: added to ${destination.name}, but ${actor.name}'s parts inventory was not saved${reason(removed)}; the part is still listed there, marked outgoing. Transfer it again to finish.`);
  if(removed.outcome==="partial")throw reconcile(`${entry.name}: added to ${destination.name}, but ${actor.name}'s parts inventory and log were saved only in part${reason(removed)}. ${RECONCILE_TRANSFER}`);
  return `${entry.name}: transferred from ${actor.name} to ${destination.name}.`;
}
