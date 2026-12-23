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
import {fundsBalance,withoutFunds,FundsRefusal} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction,assertScopeFree,assertUnlogged,commandId,inFundsScope,nextTransactionId} from "./funds.mjs";
import {canonical,sameFacts} from "./component-hits.mjs";
import {storedHolds} from "./original-armor.mjs";
import {assertMechanicAble,itemInputs,mechanicInputs,plainCopy} from "./job-inputs.mjs";
const ID="ballistic-asphalt";

// Installing from the parts inventory follows the hit-progress pattern (component-hits.mjs):
// 0. Entries stored without an id get lasting ids first, in one write read back whole.
// 1. Plan: snapshot everything the plan reads (vehicle, items, entry, service record, payment, mechanic, tools).
// 2. Roll, saving every die in a step record with a token and a seal (snapshot, token, dice), read back. A retry
//    replays the dice only while the seal holds, otherwise it stops for the GM.
// 3. A part installed as an Item is created with the token as its id (keepId): a retry finds it by that id.
// 4. One commit (entry, minutes, log, tires, marker, ledger entry), every path read back: all as planned is done,
//    all as before is a retry, anything else stops for the GM.
const RECONCILE_INSTALL="The GM checks the vehicle's equipment, service minutes, service log and parts inventory, applies by hand whatever of this installation is missing, then removes the entry's saved installation or the entry.";
const MARKER="lastInstallation";
const CHANGED="the part, the vehicle, its equipment, the service record, the payment, the mechanic or the tools changed since this installation was rolled (the GM compares them with the service log and the entry's saved attempt).";
// An error that stops for the GM: no caller reports it as installed or advises a retry.
export const reconcile=message=>Object.assign(new Error(message),{reconcile:true});
export async function inventoryService(actor,payload,person,roll,designFor,recalculate) {
  assertSupportedRecord(actor);assertSupportedRecord(person);
  // A replay is refused by the command id its log entry saved with the effects (see stillOpen below).
  assertUnlogged(actor.system.service?.log,payload.operation);
  // Step 0, before anything is read for the plan.
  const selector=payload.operation==="installPart"&&payload.target?.startsWith("stock:")?await keyLegacyEntries(actor,payload.target.slice(6)):null;
  // The arrival claims checked here must be the ones still on the entry at every later write (stillOpen).
  const arrival=selector?await arrivedEntry(actor,selector):null;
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
    assertPaid(actor,stock,"installing");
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
  // The snapshot (see the steps above); its seal with the token and dice is saved in the step record.
  const token=step?.token??(stock?foundry.utils.randomID(16):null);
  const snapshot=()=>{
    const {service={},...vehicle}=plainCopy(actor.system),{salvaged:_,log=[],...rest}=withoutFunds(service);
    // The balance matters only to paid work (a new tire); a part's payment is sealed by its ledger entry.
    let balance=null;if(cost)try{balance=fundsBalance(service);}catch(error){if(!(error instanceof FundsRefusal))throw error;}
    return {operation,tireIndex,tools:payload.tools,vehicle,items:itemInputs(actor,token),entry:stock?content((service.salvaged??[])[locate()]):null,service:rest,log:log.length,receipt:stock?receiptInputs(service,entryId,stock.txId):null,payment:stock?.txId==null?null:plainCopy(service.ledger?.[stock.txId]??null),balance,mechanic:mechanicInputs(person)};
  };
  // The seal binds the snapshot to the token and every saved die: an altered record is never replayed.
  const planned=snapshot(),seal=(token,dice)=>hashOf({inputs:planned,token,dice});
  if(step&&actor.flags?.[ID]?.[MARKER]===step.token)throw reconcile(`This installation's commit was saved only in part (its marker is saved, but the entry still holds the attempt); nothing more was applied. ${RECONCILE_INSTALL}`);
  if(step&&step.inputs!==seal(step.token,step.dice))throw reconcile(`The part, the vehicle, its equipment, the service record, the payment, the mechanic or the tools changed since this installation was rolled, or its saved record was altered; nothing more was applied. ${RECONCILE_INSTALL}`);
  // Nothing is rolled or sealed for a mechanic who can't do the job (unconscious, untrained, wrong tools).
  assertMechanicAble(person,difficulty,payload.tools);
  const dice=stepRolls(step?.dice,roll);
  const shop=await resolvePortableShop(actor,person,payload.tools,dice),portableShop=shop.portableShop;
  const attempt=maintenanceAttempt({skill:planned.mechanic.skill,difficulty,tools:shop.tools,dice:(await dice("2d6")).total,wounded:planned.mechanic.wounded});
  const logEntry={operation,...(commandId()?{command:commandId()}:{}),target:stock?.name??tire.label,mechanicId:person.id,tools:shop.tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt,...(token?{attempt:token}:{})};
  const unchanged=()=>sameFacts(snapshot(),planned);
  // Synchronously before each write: the command not resolved meanwhile (by its ledger ids or its log entry), and the
  // part's receipt still its own on the entry as it is now.
  const stillOpen=()=>{assertScopeFree(actor);assertUnlogged(actor.system.service?.log,operation);if(stock)assertPaid(actor,(actor.system.service?.salvaged??[])[located()],"installing");if(arrival)assertClaimsHeld(actor,(actor.system.service?.salvaged??[])[located()],arrival.checked);};
  if(stock&&!step) {
    assertMechanicAble(person,difficulty,shop.tools);
    // The step record: the dice and the inputs, saved (read back) before anything is applied.
    if(!unchanged())throw new Error("The part, the vehicle, its equipment or the service record changed during the roll; nothing was applied. Select it again.");
    // The snapshot leaves the step record out: an installation saved on this entry meanwhile is never overwritten.
    if((actor.system.service?.salvaged??[])[locate()]?.installation!==undefined)throw new Error("Another installation of this part was saved during the roll; nothing was applied. Select it again.");
    stillOpen();
    const kept=dice.kept(),record={token,dice:kept,inputs:seal(token,kept)},entries=foundry.utils.deepClone(actor.system.service?.salvaged??[]),at=located();
    entries[at]={...entries[at],installation:record};
    // The whole parts inventory written is compared with an independent copy of it, not only this entry.
    const {outcome}=await confirmedPaths(actor,{"system.service.salvaged":entries});
    if(outcome==="unchanged")throw new Error("The installation could not begin (its roll was not saved), so nothing was applied. Select it again.");
    if(outcome==="partial")throw reconcile(`The installation could not begin: the parts inventory was saved otherwise than its roll was written. Nothing was installed. ${RECONCILE_INSTALL}`);
    step=plainCopy(record);
  } else if(step)dice.kept();
  // The entry's live installation record (token, dice, seal) must still be this attempt's before the item is created
  // and before the commit: the snapshot leaves it out, so a record replaced meanwhile is caught here.
  const assertAttempt=()=>{if(stock&&!sameFacts((actor.system.service?.salvaged??[])[locate()]?.installation,step))throw reconcile(`${stock.name}: the part's saved installation was replaced or removed during this attempt; nothing more was applied. ${RECONCILE_INSTALL}`);};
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
  // The Item has the token as its id, so whatever creation returned or threw, it is found by that id.
  const data=item?installationData(stock,token,entryId):null,intendedItem=plainCopy(data);
  if(item&&!actor.items.get(token)) {
    if(installedFrom(actor,entryId))throw reconcile(`${stock.name}: an item from this entry exists under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
    if(!unchanged())throw reconcile(`${stock.name}: ${CHANGED} Nothing was installed, and its saved roll can't be replayed while they differ. ${RECONCILE_INSTALL}`);
    assertMechanicAble(person,difficulty,shop.tools);assertAttempt();stillOpen();
    let failure=null;
    try{await actor.createEmbeddedDocuments("Item",[data],{keepId:true});}catch(error){failure=error;}
    if(!actor.items.get(token)) {
      if(installedFrom(actor,entryId))throw reconcile(`${stock.name}: the item was created under another id than this installation chose; nothing more was applied. ${RECONCILE_INSTALL}`);
      throw new Error(`${stock.name}: the installed item was not created (${failure?.message??"its creation was cancelled"}); nothing was installed. The part stays in the parts inventory with this attempt saved: install it again to finish without another roll.`);
    }
  }
  // The item, created now or found on a retry, must hold every planned field (name, type, system, flags) before the
  // entry is released; fields its schema adds are allowed.
  if(item) {
    const created=actor.items.get(token),differs=["name","type","system","flags"].filter(key=>!storedHolds(plainCopy(created[key]),intendedItem[key]));
    if(differs.length)throw reconcile(`${stock.name}: the installed item does not match the part (${differs.join(", ")} differ); the part stays in the parts inventory and nothing more was applied. ${RECONCILE_INSTALL}`);
  }
  // The commit, built from the snapshot after a synchronous check that nothing changed since it was taken.
  // Once a step is saved, a retry replays it only while the inputs match its seal: changed inputs stop for the GM.
  if(!unchanged()){if(token)throw reconcile(`${stock.name}: ${CHANGED} ${item?"The item is installed and the entry keeps its saved attempt":"The entry keeps its saved attempt"}, which can't be replayed while they differ; nothing more was applied. ${RECONCILE_INSTALL}`);throw new Error("The vehicle, its equipment or the service record changed during the service; nothing was recorded. Do it again.");}
  assertMechanicAble(person,difficulty,shop.tools);assertAttempt();stillOpen();
  // Every log append is idempotent by its token: an attempt already in the log is never recorded again.
  if(token&&(actor.system.service?.log??[]).some(entry=>entry?.attempt===token))throw reconcile(`${stock.name}: this installation is already in the service log; nothing more was applied. ${RECONCILE_INSTALL}`);
  const entries=[...(actor.system.service?.salvaged??[])],at=stock?located():-1;
  if(stock&&attempt.success)entries.splice(at,1);else if(stock)entries[at]=(({installation:_,...rest})=>rest)(entries[at]);
  if(added)entries.push(added);
  const log=[...(actor.system.service?.log??[]),logEntry],minutes=(planned.service.minutes??0)+attempt.minutes;
  const marker=token?{[`flags.${ID}.${MARKER}`]:token}:{};
  // An installed part's finished pending arrival (assertArrived found its source released) is cleared with it.
  const checkedTokens=new Set((arrival?.checked??[]).map(claim=>claim.token));
  const finished=stock&&attempt.success?pendingArrivals(actor).filter(record=>!(record?.inventoryId===entryId&&checkedTokens.has(record.token))):null;
  const effects={"system.service.salvaged":entries,"system.service.log":log,"system.service.minutes":minutes,...actorEffects,...marker,...(finished&&finished.length!==pendingArrivals(actor).length?{"system.service.pendingArrivals":plainCopy(finished)}:{})};
  // The ledger entry's id and time are fixed here so it is read back too. Unpaid work takes one (a replay marker) only
  // inside a command scope with a well-formed ledger, as applyFundsTransaction does.
  const delta=attempt.success?-cost:0,kind=`service-${operation}`,label=stock?.name??tire.label,insufficient=`A new matching tire requires $${cost}.`;
  const keyed=delta!==0||inFundsScope()&&(()=>{try{fundsBalance(actor.system.service);return true;}catch(error){if(error instanceof FundsRefusal)return false;throw error;}})();
  const txId=keyed?nextTransactionId():undefined,time=Date.now();
  // Every path of the planned update, read back whether or not the write threw.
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
  // The work is saved, so a failed refresh is a warning, not an unfinished installation.
  let refresh="";
  if(attempt.success&&operation==="installPart"&&stock.system.kind!=="tire")try{await recalculate?.();}catch(error){refresh=` Refreshing speed and handling failed (${error.message}); refresh the vehicle before play.`;}
  return `${stock?.name??tire.label}: ${operation} ${attempt.success?"succeeded":"failed"}${step&&dice.replayed?" (resumed from its saved roll)":""}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.${refresh}`;
}

// The Item an entry is installed as: the entry without its inventory bookkeeping, with the token as its id and the
// entry as its provenance (installedFrom). Link members start empty.
function installationData(stock,token,entryId) {
  const data=foundry.utils.deepClone(stock);delete data.id;delete data.inventoryId;delete data.originActorUuid;delete data.purchaseCost;delete data.txId;delete data.paidOn;delete data.installation;
  for(const key of [...MARKER_KEYS,"outgoing"])delete data[key];
  data._id=token;data.flags={...data.flags,[ID]:{...data.flags?.[ID],installedFrom:entryId}};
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
// One parts inventory entry by its selector: its id, or legacy-<index> for one stored without an id. Two entries
// answering to one selector are refused.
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
// A pending arrival reserves its planned id: no entry is given an id a transfer is still delivering under.
// An entry stored without an id answers to legacy-<index> until it is keyed, so that selector is taken too.
const takenId=(id,entries,actor)=>entries.some((entry,at)=>entry?.inventoryId===id||entry&&missingId(entry.inventoryId)&&id===`legacy-${at}`)||installedFrom(actor,id)||(actor.system.service?.pendingArrivals??[]).some(record=>record?.inventoryId===id);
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

// A transfer is a resumable saga keyed by a transfer token, each write read back whole; no step destroys the only
// copy of the part:
// (a) the source entry is marked outgoing with the token, the destination, the id the part will have there (chosen
//     against the destination as it is then) and a full copy of the part;
// (a') the destination records a pending arrival (token, planned id, source) in its own field;
// (b) the destination takes the part under that id, marked with the token and its source; (b') its arrival is logged;
// (c') the source logs the completion with the part; (c) the source entry is removed by its token;
// (d) the destination clears the part's marker and its pending arrival in one write. If that write is not saved the
//     part is usable while its source can be found (it no longer holds the part outgoing); a partial save stops.
// Transferring the same entry again resumes: delivery counts only as one destination entry under the planned id
// carrying the token and matching the copy, and each log entry is written once per token. The copy is checked
// against the live source entry before delivery and again, with the delivered part, before removal. A part with a
// marker or a pending arrival is installed, fitted or moved on only once its source is found and no longer holds it
// outgoing; a source that can't be found stops for the GM. Anything else stops for the GM, with the part on a vehicle.
const RECONCILE_TRANSFER="The GM checks both vehicles' parts inventories and service logs; the full part is on the source (marked outgoing) or on the destination (marked with this transfer).";
// The part as it is sent: the source entry without its transfer bookkeeping, with its origin and its receipt carried.
const sentCopy=(actor,entry,destination)=>{const part=plainCopy(entry);delete part.outgoing;for(const key of MARKER_KEYS)delete part[key];part.originActorUuid??=actor.uuid;carryReceipt(part,actor,destination);return part;};
const bare=part=>{const rest=plainCopy(part??{});for(const key of ["inventoryId",...MARKER_KEYS])delete rest[key];return rest;};
const readableId=value=>typeof value==="string"&&/^[A-Za-z0-9]{1,32}$/.test(value);
// The delivery marker on a part in transit: the token, its source, the id planned for it and a hash of the copy sent.
// It is complete only with all four; any other combination is incomplete and stops for the GM wherever it is read.
const MARKER_KEYS=["transferIn","transferFrom","transferId","transferCopy"];
function deliveryMarker(entry) {
  const present=MARKER_KEYS.filter(key=>entry?.[key]!==undefined);
  if(!present.length)return null;
  if(present.length!==MARKER_KEYS.length||MARKER_KEYS.some(key=>typeof entry[key]!=="string"||!entry[key])||entry.transferId!==entry.inventoryId)throw reconcile(`${entry?.name??"This part"}: its transfer marker is incomplete, so whether its transfer finished is unknown; nothing was applied. ${RECONCILE_TRANSFER}`);
  return {token:entry.transferIn,from:entry.transferFrom};
}
const pendingArrivals=holder=>holder.system.service?.pendingArrivals??[];
// Every transfer that claims this entry as its arrival: its marker, and any pending arrival under its id (kept apart
// from the entry, so stripping the entry's marker doesn't make it usable).
function arrivalClaims(holder,entry) {
  const claims=[deliveryMarker(entry)].filter(Boolean);
  for(const record of pendingArrivals(holder).filter(record=>record?.inventoryId===entry.inventoryId)) {
    if(!readableId(record.token)||typeof record.sourceUuid!=="string"||!record.sourceUuid)throw reconcile(`${entry.name}: a pending arrival recorded for it is unreadable; nothing was applied. ${RECONCILE_TRANSFER}`);
    claims.push({token:record.token,from:record.sourceUuid});
  }
  return claims;
}
// A part in transit is used (installed, fitted or moved on) only once each source claiming it is found and no longer
// holds it outgoing, so a retry of that transfer never meets a part already consumed. A source that can't be found stops.
async function assertArrived(holder,entry) {
  const claims=arrivalClaims(holder,entry);
  for(const claim of claims) {
    let source=null;try{source=await fromUuid(claim.from);}catch{}
    if(source?.type!=="vehicle")throw reconcile(`${entry.name}: the vehicle it was transferred from can't be found, so whether its transfer finished is unknown; nothing was applied. ${RECONCILE_TRANSFER}`);
    // Released only on explicit evidence: the source's release record, saved in the same write that removed its entry,
    // and its completion record, saved before. A missing mark never counts as released.
    const held=source.system?.service?.salvaged??[],log=source.system?.service?.log??[];
    const completions=log.filter(record=>record?.operation==="transferOut"&&record.transfer===claim.token),releases=log.filter(record=>record?.operation==="transferRelease"&&record.transfer===claim.token);
    if(completions.length>1||releases.length>1)throw reconcile(`${entry.name}: ${source.name}'s service log records this transfer more than once; nothing was applied. ${RECONCILE_TRANSFER}`);
    const sending=held.some(item=>item?.outgoing&&(item.outgoing.token===claim.token||item.outgoing.destinationUuid===holder.uuid&&item.outgoing.destinationId===entry.inventoryId));
    const [completion]=completions,[release]=releases;
    if(!completion||!release||sending)throw new Error(`This part's transfer from ${source.name} is not finished; transfer it again there before using the part here.`);
    // The evidence must be complete and match this part: this vehicle, the planned id, the source entry (gone from the
    // source) and the copy sent (its hash). Anything else stops for the GM; the part is never used on partial evidence.
    if(completion.destinationUuid!==holder.uuid||completion.destinationId!==entry.inventoryId||missingId(completion.sourceId)||release.sourceId!==completion.sourceId||held.some(item=>item?.inventoryId===completion.sourceId)||completion.copyHash!==hashOf(arrivedCopy(entry)))throw reconcile(`${entry.name}: the part or its transfer records differ from ${source.name}'s completion record; nothing was applied. ${RECONCILE_TRANSFER}`);
  }
  return plainCopy(claims);
}
// The part as it arrived, for the completion record's hash: without its id, transfer marker or a saved installation.
const arrivedCopy=entry=>{const rest=bare(entry);delete rest.installation;return rest;};
// An entry its own vehicle logged as being sent (a completion without a release) is mid-transfer: it is used only by
// that transfer resuming under its outgoing mark. With the mark missing or different it stops for the GM.
function assertNotSending(holder,entry,token=null) {
  const log=holder.system.service?.log??[];
  const open=log.filter(record=>record?.operation==="transferOut"&&record.sourceId===entry.inventoryId&&!log.some(other=>other?.operation==="transferRelease"&&other.transfer===record.transfer));
  if(open.some(record=>token==null||record.transfer!==token))throw reconcile(`${entry.name}: ${holder.name}'s service log shows this entry being transferred (its completion logged, its release not), but its outgoing mark is missing or different; nothing was applied. ${RECONCILE_TRANSFER}`);
}
// The claims a later write rests on: the same ones checked, or it stops.
function assertClaimsHeld(holder,entry,checked) {
  if(!entry||!sameFacts(arrivalClaims(holder,entry),checked))throw new Error(`${entry?.name??"This part"}: its transfer records changed while they were checked; nothing was applied. Select it again.`);
}
// The entry selected, its arrival checked (each source awaited), then selected again with the same claims.
async function arrivedEntry(holder,selector) {
  const checked=await assertArrived(holder,selectEntry(holder.system.service?.salvaged??[],selector).stock);
  const {stock}=selectEntry(holder.system.service?.salvaged??[],selector);
  assertClaimsHeld(holder,stock,checked);assertNotSending(holder,stock,stock.outgoing?.token??null);
  return {stock,checked};
}
export async function transferInventory(actor,payload,user) {
  const destination=await fromUuid(payload.destinationUuid);
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  // Selected as installation selects it, after every entry here stored without an id got a lasting one (read back).
  const selector=await keyLegacyEntries(actor,payload.target.slice(6));
  // Read again after the arrival check, with the claims it checked: everything below decides on the entry as it is now.
  const {stock:entry}=await arrivedEntry(actor,selector),entryId=entry.inventoryId;
  validateRulesContext(entry.system.rules);
  const reason=result=>result.failure?` (${result.failure.message})`:"";
  // The source entry, once a transfer is under way: gone or repeated stops for the GM.
  const live=()=>{const found=(actor.system.service?.salvaged??[]).filter(item=>item?.inventoryId===entryId);if(found.length!==1)throw reconcile(`${entry.name}: its entry on ${actor.name} is gone or repeated; nothing more was applied. ${RECONCILE_TRANSFER}`);return found[0];};
  let outgoing=entry.outgoing;
  if(outgoing!==undefined) {
    if(!outgoing||typeof outgoing!=="object"||!readableId(outgoing.token)||missingId(outgoing.destinationId)||typeof outgoing.destinationUuid!=="string"||!outgoing.destinationUuid||!outgoing.part||typeof outgoing.part!=="object"||Array.isArray(outgoing.part))throw reconcile(`This part's saved transfer is unreadable; nothing was moved. ${RECONCILE_TRANSFER}`);
    if(outgoing.destinationUuid!==destination.uuid)throw new Error("This part is being transferred to another vehicle; transfer it there to finish, or the GM resolves it.");
  } else {
    // A purchased part's own receipt is checked here, in the paying vehicle's ledger; the moved part carries none.
    assertPaid(actor,entry,"transferring");
    // An entry already installed here (installedFrom), or with an installation saved, can't move on to be installed again.
    if(entry.installation!==undefined)throw new Error("This part's installation is saved on this vehicle; install it again here to finish it, or the GM removes the entry.");
    if(installedFrom(actor,entryId))throw new Error("This part is already installed on this vehicle; remove its parts inventory entry instead of transferring it.");
    // (a) The id the part will have on the destination is chosen now and kept: an id already used there, by an entry
    // or by an item installed from one, is replaced. Nothing is removed yet. A finished earlier arrival's marker and
    // pending record (assertArrived found its source released) are cleared in the same write.
    const part=sentCopy(actor,entry,destination),held=destination.system.service?.salvaged??[];
    // A part returning to the vehicle that paid for it (its receipt restored) keeps the id its purchase record names,
    // or stops. Any other part is renamed off an id the destination uses, reserves or names in a purchase record.
    const purchased=id=>(destination.system.service?.log??[]).some(record=>record?.operation==="purchase"&&record.inventoryId===id&&record.txId!==part.txId);
    // An id shaped as a legacy selector is never kept: a stale selection of that form could pick the part.
    const clash=missingId(part.inventoryId)||/^legacy-\d+$/.test(part.inventoryId)||takenId(part.inventoryId,held,destination)||purchased(part.inventoryId);
    if(part.txId!=null&&clash)throw new Error(`${entry.name}: ${destination.name} paid for this part, but already uses the id its purchase record names; nothing was moved. The GM frees that id first.`);
    const destinationId=clash?lastingId(held,destination):part.inventoryId;
    assertReturnReceipt(destination,part,null,entry.name,false,destinationId);
    outgoing={token:foundry.utils.randomID(16),destinationUuid:destination.uuid,destinationId,part};
    const entries=plainCopy(actor.system.service?.salvaged??[]),at=entryIndex(entries,entryId),stale=pendingArrivals(actor).filter(record=>record?.inventoryId!==entryId);
    for(const key of MARKER_KEYS)delete entries[at][key];
    entries[at]={...entries[at],outgoing};
    const marked=await confirmedPaths(actor,{"system.service.salvaged":entries,...(stale.length!==pendingArrivals(actor).length?{"system.service.pendingArrivals":stale}:{})});
    if(marked.outcome==="unchanged")throw new Error(`${entry.name}: the transfer was not saved${reason(marked)}; nothing was moved.`);
    if(marked.outcome==="partial")throw reconcile(`${entry.name}: the transfer could not begin cleanly (${actor.name}'s parts inventory was saved otherwise than written); nothing was moved. ${RECONCILE_TRANSFER}`);
    outgoing=plainCopy(outgoing);
  }
  const {token,destinationId}=outgoing;
  // The receipt, a saved installation and the provenance are checked again on every run, before delivery and before
  // removal: a transfer resumed later meets them as they are then.
  const assertMovable=()=>{
    const current=live();
    try{assertPaid(actor,current,"transferring",token);}catch{throw reconcile(`${entry.name}: this purchased part no longer has its own payment (in ${actor.name}'s funds ledger, or on the vehicle that bought it); nothing more was applied. ${RECONCILE_TRANSFER}`);}
    if(current.installation!==undefined||installedFrom(actor,entryId))throw reconcile(`${entry.name}: this part is being or was installed on ${actor.name}; nothing more was applied. ${RECONCILE_TRANSFER}`);
    assertReturnReceipt(destination,outgoing.part,token,entry.name,true,outgoing.destinationId);
    // The source entry claims no arrival of its own once marked outgoing (its marker and pending records were cleared then).
    if(arrivalClaims(actor,current).length)throw reconcile(`${entry.name}: the entry on ${actor.name} claims a transfer arrival again; nothing more was applied. ${RECONCILE_TRANSFER}`);
  };
  assertMovable();
  const copyHash=hashOf(bare(outgoing.part));
  // The saved copy must still be the live source entry's copy, before delivery and again before removal.
  const copyHolds=()=>{const current=live();return current.outgoing?.token===token&&sameFacts(current.outgoing,outgoing)&&sameFacts(outgoing.part,sentCopy(actor,current,destination));};
  if(!copyHolds())throw reconcile(`${entry.name}: the saved transfer copy differs from the part on ${actor.name}; nothing more was applied. ${RECONCILE_TRANSFER}`);
  // (a') The pending arrival, written once per token and read back before anything reaches the destination.
  const pending={token,inventoryId:destinationId,sourceUuid:actor.uuid},recorded=pendingArrivals(destination).filter(record=>record?.token===token);
  if(recorded.length>1||recorded.length&&!sameFacts(recorded[0],pending))throw reconcile(`${entry.name}: ${destination.name} records this transfer's pending arrival otherwise than expected; nothing more was applied. ${RECONCILE_TRANSFER}`);
  // Its planned id is reserved for this token alone: another pending arrival or anything else under that id stops.
  if(pendingArrivals(destination).some(record=>record?.inventoryId===destinationId&&record.token!==token)||!recorded.length&&takenId(destinationId,destination.system.service?.salvaged??[],destination))throw reconcile(`${entry.name}: ${destination.name} already uses or reserves this part's planned id ${destinationId}; nothing more was delivered. ${RECONCILE_TRANSFER}`);
  if(!recorded.length) {
    const noted=await confirmedPaths(destination,{"system.service.pendingArrivals":[...plainCopy(pendingArrivals(destination)),pending]});
    if(noted.outcome==="unchanged")throw new Error(`${entry.name}: ${destination.name}'s pending arrival was not saved${reason(noted)}; the part stays on ${actor.name}, marked outgoing. Transfer it again to finish.`);
    if(noted.outcome==="partial")throw reconcile(`${entry.name}: ${destination.name}'s pending arrivals were saved otherwise than written${reason(noted)}; the part stays on ${actor.name}. ${RECONCILE_TRANSFER}`);
  }
  // Delivered: exactly one destination entry, under the planned id, carrying the token, matching the copy. An entry
  // under that id without the token (or the token on another entry) is ambiguous and stops: no other id is chosen.
  const delivered=()=>{
    const held=destination.system.service?.salvaged??[];
    for(const item of held)deliveryMarker(item);
    const marked=held.filter(item=>item?.transferIn===token),named=held.filter(item=>item?.inventoryId===destinationId);
    if(!marked.length&&!named.length)return false;
    if(marked.length!==1||named.length!==1||marked[0]!==named[0]||marked[0].transferFrom!==actor.uuid||marked[0].transferCopy!==copyHash)throw reconcile(`${entry.name}: ${destination.name}'s parts inventory holds this transfer ambiguously (its planned id or token on another entry); nothing more was applied. ${RECONCILE_TRANSFER}`);
    if(marked[0].installation!==undefined||installedFrom(destination,destinationId))throw reconcile(`${entry.name}: the part on ${destination.name} has an installation saved or an item installed from it; nothing more was applied. ${RECONCILE_TRANSFER}`);
    if(!sameFacts(bare(marked[0]),bare(outgoing.part)))throw reconcile(`${entry.name}: the part on ${destination.name} differs from the copy sent; nothing more was applied. ${RECONCILE_TRANSFER}`);
    return true;
  };
  // (a'') Before the destination write, the source records that a delivery is under way: its independent evidence. A retry
  // that meets it without a clean delivery stops for the GM; it never keys the destination or delivers again.
  const deliveringMark=async on=>{
    assertMovable();if(!copyHolds())throw reconcile(`${entry.name}: the saved transfer copy differs from the part on ${actor.name}; nothing more was applied. ${RECONCILE_TRANSFER}`);
    const next=plainCopy(outgoing);if(on)next.delivering=true;else delete next.delivering;
    const entries=plainCopy(actor.system.service?.salvaged??[]);entries[entryIndex(entries,entryId)].outgoing=next;
    const result=await confirmedPaths(actor,{"system.service.salvaged":entries});
    if(result.outcome==="saved")outgoing=next;
    return result;
  };
  // (b) Delivery, from the destination as it is now: entries written there meanwhile are kept.
  if(!delivered()) {
    if(outgoing.delivering)throw reconcile(`${entry.name}: a delivery to ${destination.name} was begun, but no clean delivery is there; nothing more was keyed or delivered. ${RECONCILE_TRANSFER}`);
    if(installedFrom(destination,destinationId))throw reconcile(`${entry.name}: an item on ${destination.name} was installed from an entry with this part's planned id; nothing more was applied. ${RECONCILE_TRANSFER}`);
    const begun=await deliveringMark(true);
    if(begun.outcome==="unchanged")throw new Error(`${entry.name}: the delivery could not begin (${actor.name}'s parts inventory was not saved${reason(begun)}); the part stays on ${actor.name}, marked outgoing. Transfer it again to finish.`);
    if(begun.outcome==="partial")throw reconcile(`${entry.name}: ${actor.name}'s parts inventory was saved otherwise than written as the delivery began${reason(begun)}; nothing was delivered. ${RECONCILE_TRANSFER}`);
    if(delivered())throw reconcile(`${entry.name}: this transfer's part appeared on ${destination.name} before it was delivered; nothing more was applied. ${RECONCILE_TRANSFER}`);
    const salvaged=keyEntries(plainCopy(destination.system.service?.salvaged??[]),destination);
    salvaged.push({...plainCopy(outgoing.part),inventoryId:destinationId,transferIn:token,transferFrom:actor.uuid,transferId:destinationId,transferCopy:copyHash});
    const added=await confirmedPaths(destination,{"system.service.salvaged":salvaged});
    if(added.outcome==="unchanged") {
      // Nothing reached the destination (read back), so the delivery mark is cleared for a retry; if it can't be, the GM checks.
      const cleared=await deliveringMark(false);
      if(cleared.outcome!=="saved")throw reconcile(`${entry.name}: ${destination.name}'s parts inventory was not saved${reason(added)}, and ${actor.name}'s delivery mark could not be cleared; the part stays on ${actor.name}. ${RECONCILE_TRANSFER}`);
      throw new Error(`${entry.name}: ${destination.name}'s parts inventory was not saved${reason(added)}; the part stays on ${actor.name}, marked outgoing. Transfer it again to finish.`);
    }
    if(added.outcome==="partial"||!delivered())throw reconcile(`${entry.name}: ${destination.name}'s parts inventory was saved otherwise than written${reason(added)}. ${RECONCILE_TRANSFER}`);
  }
  // (b') and (c') Each log entry is written once per token. A record of this transfer on that vehicle that isn't
  // exactly the one expected (malformed, its operation altered, or repeated) stops for the GM.
  const logOnce=async(document,item,missing)=>{
    const found=(document.system.service?.log??[]).filter(record=>record?.transfer===token&&record.operation!=="transferRelease");
    if(found.length>1||found.length&&!sameFacts(found[0],item))throw reconcile(`${entry.name}: ${document.name}'s service log holds this transfer's ${item.operation==="transferIn"?"arrival":"completion"} otherwise than expected; nothing more was applied. ${RECONCILE_TRANSFER}`);
    if(found.length)return;
    const result=await confirmedPaths(document,{"system.service.log":[...plainCopy(document.system.service?.log??[]),item]});
    if(result.outcome==="unchanged")throw new Error(`${entry.name}: ${missing}${reason(result)}; transfer it again to finish.`);
    if(result.outcome==="partial")throw reconcile(`${entry.name}: ${document.name}'s service log was saved otherwise than written${reason(result)}. ${RECONCILE_TRANSFER}`);
  };
  await logOnce(destination,{operation:"transferIn",target:entry.name,sourceUuid:actor.uuid,transfer:token},`delivered to ${destination.name}, but its arrival was not logged`);
  await logOnce(actor,{operation:"transferOut",target:entry.name,destinationUuid:destination.uuid,destinationId,sourceId:entryId,copyHash,transfer:token,part:plainCopy(outgoing.part)},`delivered to ${destination.name}, but ${actor.name}'s transfer log entry was not saved`);
  // (c) Both checked again, then the source entry is removed by its token.
  assertMovable();
  if(!copyHolds()||!delivered())throw reconcile(`${entry.name}: the part on ${actor.name} or on ${destination.name} changed before the transfer finished; nothing more was applied. ${RECONCILE_TRANSFER}`);
  const entries=plainCopy(actor.system.service?.salvaged??[]);
  entries.splice(entryIndex(entries,entryId),1);
  // The release record is saved in the same write as the removal: the destination's only evidence that it happened.
  if((actor.system.service?.log??[]).some(record=>record?.operation==="transferRelease"&&record.transfer===token))throw reconcile(`${entry.name}: ${actor.name} records this transfer as released while its entry is still there; nothing more was applied. ${RECONCILE_TRANSFER}`);
  const releaseLog=[...plainCopy(actor.system.service?.log??[]),{operation:"transferRelease",target:entry.name,transfer:token,sourceId:entryId}];
  const removed=await confirmedPaths(actor,{"system.service.salvaged":entries,"system.service.log":releaseLog});
  if(removed.outcome==="unchanged")throw new Error(`${entry.name}: delivered to ${destination.name}, but ${actor.name}'s parts inventory was not saved${reason(removed)}; the part is still listed there, marked outgoing. Transfer it again to finish.`);
  if(removed.outcome==="partial")throw reconcile(`${entry.name}: delivered to ${destination.name}, but ${actor.name}'s parts inventory was saved otherwise than written${reason(removed)}. ${RECONCILE_TRANSFER}`);
  // (d) The delivery is read again after the removal: a delivered entry gone or changed meanwhile keeps its pending
  // arrival and the copy in the source's transfer log as evidence, and stops for the GM.
  if(!delivered())throw reconcile(`${entry.name}: removed from ${actor.name}, but its delivered entry on ${destination.name} is gone or changed; its pending arrival there and the copy in ${actor.name}'s transfer log are kept. ${RECONCILE_TRANSFER}`);
  // The source is released: the delivered part's marker and its pending arrival are cleared in one write.
  const arrived=plainCopy(destination.system.service?.salvaged??[]),at=arrived.findIndex(item=>item?.transferIn===token),left=pendingArrivals(destination).filter(record=>record?.token!==token);
  if(at>=0)for(const key of MARKER_KEYS)delete arrived[at][key];
  const release={...(at>=0?{"system.service.salvaged":arrived}:{}),...(left.length!==pendingArrivals(destination).length?{"system.service.pendingArrivals":plainCopy(left)}:{})};
  if(Object.keys(release).length) {
    const cleared=await confirmedPaths(destination,release);
    if(cleared.outcome==="unchanged")return `${entry.name}: transferred from ${actor.name} to ${destination.name}; its transfer marker on ${destination.name} could not be cleared${reason(cleared)}, so the part there is usable only while ${actor.name} exists.`;
    if(cleared.outcome==="partial")throw reconcile(`${entry.name}: transferred from ${actor.name} to ${destination.name}, but clearing its transfer marker and pending arrival there was saved otherwise than written${reason(cleared)}. The GM checks ${destination.name}'s parts inventory and pending arrivals.`);
  }
  return `${entry.name}: transferred from ${actor.name} to ${destination.name}.`;
}
// A purchased part leaves its receipt behind but remembers it (paidOn: the paying vehicle and the ledger id), and
// takes it back when it returns to that vehicle, where its purchase record and ledger entry still are.
function carryReceipt(part,source,destination) {
  if(part.txId!=null){part.paidOn={vehicleUuid:source.uuid,txId:part.txId,inventoryId:part.inventoryId};delete part.txId;}
  // On its return it takes back the id its purchase record names too, whatever id it had elsewhere.
  if(part.paidOn?.vehicleUuid===destination.uuid){part.txId=part.paidOn.txId;part.inventoryId=part.paidOn.inventoryId??part.inventoryId;delete part.paidOn;}
}
// A purchased part returning to the vehicle that paid for it is checked against that vehicle's ledger and purchase
// record before delivery and before its holder releases it; only the delivered copy (by its token) may name the payment.
function assertReturnReceipt(destination,part,token,name,started,destinationId=part?.inventoryId) {
  if(part?.txId==null)return;
  // Restoring a receipt needs the planned id to be the one the purchase record names: a changed plan stops.
  if(destinationId!==part.inventoryId){const text=`${name}: its planned id on ${destination.name} differs from the id its purchase record there names`;if(started)throw reconcile(`${text}; nothing more was applied. ${RECONCILE_TRANSFER}`);throw new Error(`${text}; nothing was moved.`);}
  const service=destination.system.service??{},paid=service.ledger?.[part.txId],bought=(service.log??[]).filter(record=>record?.operation==="purchase"&&record.txId===part.txId);
  const others=(service.salvaged??[]).filter(item=>item?.txId===part.txId&&(token==null||item.transferIn!==token));
  if(typeof part.txId==="string"&&paid?.kind==="purchase"&&paid.delta===-part.purchaseCost&&paid.label===part.name&&bought.length===1&&bought[0].inventoryId===part.inventoryId&&destinationId===part.inventoryId&&!others.length)return;
  const message=`${name}: ${destination.name} paid for this part, but its payment or purchase record there no longer holds`;
  if(started)throw reconcile(`${message}; nothing more was applied. ${RECONCILE_TRANSFER}`);
  throw new Error(`${message}; nothing was moved. Resolve it before transferring the part.`);
}
// What a part's receipt rests on, for the snapshot: the purchase records naming the entry or its payment, and every
// other entry naming that payment.
const receiptInputs=(service,entryId,txId)=>plainCopy({records:(service.log??[]).filter(record=>record?.operation==="purchase"&&(record.inventoryId===entryId||txId!=null&&record.txId===txId)),sharing:txId==null?[]:(service.salvaged??[]).filter(entry=>entry?.inventoryId!==entryId&&entry?.txId===txId)});
// A purchased part's own receipt: a purchase ledger entry for its price and name, recorded by the one purchase that
// stocked this very entry (its log record names it), and named by no other entry. An entry a purchase record names
// but that has lost its receipt stops for the GM; legacy salvage and transferred stock have no purchase record here.
function assertPaid(actor,entry,doing,exceptToken=null) {
  const service=actor.system.service??{};
  // A part bought elsewhere (paidOn) is checked against the paying vehicle: its payment, its one purchase record naming
  // the part's purchase id, no entry there still holding that payment (except this transfer's own delivered copy), and no
  // other entry here naming the same receipt.
  if(entry.txId==null&&entry.paidOn!==undefined) {
    const paidOn=entry.paidOn,payer=typeof paidOn?.vehicleUuid==="string"?game.actors?.find?.(other=>other?.uuid===paidOn.vehicleUuid):null,there=payer?.system?.service??{};
    const paid=there.ledger?.[paidOn?.txId],bought=(there.log??[]).filter(record=>record?.operation==="purchase"&&record.txId===paidOn?.txId);
    const holds=payer?.type==="vehicle"&&typeof paidOn.txId==="string"&&!missingId(paidOn.inventoryId)&&paid?.kind==="purchase"&&paid.delta===-entry.purchaseCost&&paid.label===entry.name&&bought.length===1&&bought[0].inventoryId===paidOn.inventoryId
      &&!(there.salvaged??[]).some(other=>other?.txId===paidOn.txId&&(exceptToken==null||other.transferIn!==exceptToken))
      &&(service.salvaged??[]).filter(other=>other?.paidOn?.vehicleUuid===paidOn.vehicleUuid&&other.paidOn.txId===paidOn.txId).length===1;
    if(!holds)throw new Error(`This purchased part's payment on the vehicle that bought it no longer holds; resolve it before ${doing} it.`);
    return;
  }
  if(entry.txId==null) {
    if((service.log??[]).some(record=>record?.operation==="purchase"&&record.inventoryId===entry.inventoryId))throw reconcile(`${entry.name}: a purchase recorded this entry, but it no longer names its payment; nothing was applied. The GM checks the funds ledger and the entry's payment before it is ${doing==="installing"?"installed":"transferred"}.`);
    return;
  }
  const paid=service.ledger?.[entry.txId],bought=(service.log??[]).filter(record=>record?.operation==="purchase"&&record.txId===entry.txId);
  if(typeof entry.txId!=="string"||paid?.kind!=="purchase"||paid.delta!==-entry.purchaseCost||paid.label!==entry.name||bought.length!==1||bought[0].inventoryId!==entry.inventoryId||(service.salvaged??[]).filter(other=>other?.txId===entry.txId).length!==1)throw new Error(`This purchased part has no payment of its own in the funds ledger; resolve it before ${doing} it.`);
}
