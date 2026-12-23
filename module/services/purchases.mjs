// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {FACINGS,originalConstruction} from "../rules/construction.mjs";
import {accessoryPlan,armorPlan,armorPurchaseQuote,createPaidModificationStock,installationProcedure,partPurchaseQuote,resolvePaidModificationInstall,weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {maintenanceRequirements} from "../rules/maintenance.mjs";
import {assertMechanicAble,inventoryService,itemInputs,mechanicInputs} from "./inventory-service.mjs";
import {sameFacts} from "./component-hits.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop,resolvePortableShop} from "./portable-shop.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {distrustOriginalArmor} from "./original-armor.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";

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
  // The part carries its payment's ledger id: installation needs that entry.
  const txId=nextTransactionId();part.inventoryId=`purchase-${foundry.utils.randomID()}-${service.log.length}`;part.purchaseCost=quote.total;part.txId=txId;
  service.salvaged.push(part);service.log.push({operation:"purchase",target:part.name,mechanicId:person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,ammunitionCost:quote.ammunition,originalMatch:quote.originalMatch,success:true,minutes:0});
  // Save the purchased part before installation. A failed attempt leaves paid
  // stock that can be installed later through the normal inventory service.
  // The payment's ledger entry is written in the same update as the stock,
  // and both are read back.
  const warning=await confirmedUpdate(actor,{"system.service.salvaged":service.salvaged,"system.service.log":service.log,...extraUpdate},{
    unsaved:`The purchase of ${part.name} was not saved, so nothing was charged.`,
    partial:`The purchase of ${part.name} was only partly saved.`,
    check:"service funds, purchased parts inventory and service log"
  },{txId,delta:-quote.total,kind:"purchase",label:part.name,insufficient});
  const head=`Purchased ${part.name}: $${quote.total}, including $${quote.surcharge} retrofit surcharge.${warning}`;
  // The payment is saved, so an installation problem is reported with the
  // receipt instead of thrown, and a retry can't pay twice.
  try{return `${head} ${await inventoryService(actor,{operation:"installPart",target:`stock:${part.inventoryId}`,tools},person,roll,designFor,recalculate)}`;}
  catch(error) {
    // Read back: an item made from this entry (installedFrom) and the entry itself.
    // The item is found by the installation token saved on the entry (its id), or by its installedFrom mark.
    const entry=(actor.system.service?.salvaged??[]).find(item=>item?.inventoryId===part.inventoryId),held=Boolean(entry),reason=error.message.replace(/\.$/,"");
    // A refusal that stops for the GM (an item created otherwise than planned, a partial save) is reported as that,
    // never as installed or as something to retry.
    if(error.reconcile)return `${head} The installation stopped for the GM: ${error.message}`;
    const installed=Boolean(entry?.installation&&actor.items.get(entry.installation.token))||actor.items.some(item=>item.flags?.["ballistic-asphalt"]?.installedFrom===part.inventoryId);
    if(installed)return `${head} The part was installed, but a later step failed (${reason}). ${held?"Its entry keeps the saved attempt: install it again to finish recording it, without another roll or a second item.":"Refresh the vehicle before play."}`;
    return `${head} Installation was not completed: ${reason}. ${held?"The part stays in the parts inventory for a later installation.":"The part is no longer in the parts inventory; check it before doing anything else."}`;
  }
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


// Paid armor points (Classic pp. 41, 49 and 52). Armor is bought per facing
// and layer, held as paid stock and installed three points per successful
// Medium roll. Each step writes only the fields it changes, in one update to
// the vehicle Actor, and checks every one of them afterwards.
const ARMOR_LAYER_FIELDS={plastic:["value","max"],metal:["metal","metalMax"]};

export function originalArmorPlan(actor) {
  return actor.system.originalArmor?.recorded?foundry.utils.deepClone(actor.system.originalArmor):armorPlan(actor.system.design,actor.system.armor,{legacy:true});
}

const armorStock=actor=>foundry.utils.deepClone(actor.system.service?.armorStock??[]),validatedStockRaw=armorStock;
const serviceLog=actor=>foundry.utils.deepClone(actor.system.service?.log??[]);

// Stock bought before the body or armor material changed cannot be fitted.
function assertStockFits(design,stock) {
  choice(stock?.facing,FACINGS,"armor facing");choice(stock.layer,Object.keys(ARMOR_LAYER_FIELDS),"armor layer");
  const total=finite(stock.totalPoints,"Purchased paid armor points",{min:1,integer:true});
  finite(stock.remainingPoints,"Remaining paid armor stock",{min:1,max:total,integer:true});
  // The batch is the installation procedure's, never an edited record's.
  if(stock.batchSize!==undefined&&stock.batchSize!==installationProcedure({category:"armor"}).batchSize)throw new Error("Paid armor stock records a different installation batch; resolve it before buying or installing armor.");
  if(!stock.body||design.body!==stock.body)throw new Error("Paid armor stock does not match the vehicle body; resolve it before buying or installing armor.");
  if(design.body?.startsWith("cycle")&&!["front","rear"].includes(stock.facing))throw new Error("Cycles use front and rear armor facings only.");
  if(stock.layer==="plastic"&&stock.armorType!==(design.armorType??"plastic"))throw new Error("Paid plastic armor stock must match the vehicle's installed armor material; resolve it before buying or installing armor.");
}

// A batch's ledger label names its facing, layer and points.
const armorLabel=({facing,layer,totalPoints})=>`${facing} ${layer} armor (${totalPoints} points)`;
// Every pending entry must still fit, because it counts toward the design's
// weight and toward the original armor still vacant.
// installing: the stock id whose installing mark this attempt wrote itself.
function validatedStock(actor,installing=null) {
  const stock=armorStock(actor),ids=new Set(),receipts=new Set();
  for(const entry of stock) {
    // Each entry is selected by its id, which must be present and unique.
    if(typeof entry?.stockId!=="string"||!entry.stockId||ids.has(entry.stockId))throw new Error("Paid armor stock has a missing or repeated stock id; resolve it before buying or installing armor.");
    ids.add(entry.stockId);
    // One payment pays for one batch.
    if(receipts.has(entry.txId))throw new Error("Two paid armor stock entries name the same payment; resolve them before buying or installing armor.");
    receipts.add(entry.txId);
  }
  for(const entry of stock) {
    assertStockFits(actor.system.design,entry);
    // Usable only as its records show: paid in the funds ledger, with the points its logged installations left.
    // Installations are counted by payment, so a batch restored under another stock id still shows what was installed from it.
    const paid=actor.system.service?.ledger?.[entry.txId];
    if(typeof entry.txId!=="string"||paid?.kind!=="purchase"||paid.delta!==-entry.purchaseCost||paid.label!==armorLabel(entry))throw new Error("Paid armor stock has no matching payment in the funds ledger; resolve it before buying or installing armor.");
    const installed=(actor.system.service?.log??[]).filter(item=>item?.operation==="installArmor"&&item.txId===entry.txId&&item.success).reduce((sum,item)=>sum+item.appliedPoints,0);
    if(entry.remainingPoints!==entry.totalPoints-installed)throw new Error("Paid armor stock does not match its installation log; resolve it before buying or installing armor.");
    if(entry.installing&&entry.stockId!==installing)throw new Error("An installation of this paid armor may be partly saved; check the armor and service log, then clear the stock entry's installing mark before buying or installing armor.");
  }
  return stock;
}

// Paid points not yet installed count as fitted when deciding which points fill
// vacant original armor, so two purchases cannot both claim the same waiver.
function pendingArmorPoints(stock,facing,layer) {
  return stock.filter(entry=>entry.facing===facing&&entry.layer===layer).reduce((sum,entry)=>sum+entry.remainingPoints,0);
}

function armorWithAdded(actor,additions) {
  const armor=foundry.utils.deepClone(actor.system.armor);
  for(const {facing,layer,points}of additions) {
    const [value,max]=ARMOR_LAYER_FIELDS[layer];
    armor[facing][max]+=points;armor[facing][value]+=points;
  }
  return armor;
}

function assertArmorDesign(designForArmor,armor) {
  const proposed=designForArmor(armor);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
}

const readPath=(object,path)=>path.split(".").reduce((value,key)=>value?.[key],object);
function sameValue(left,right) {
  if(left===right)return true;
  if(!left||!right||typeof left!=="object"||typeof right!=="object")return false;
  if(Array.isArray(left)!==Array.isArray(right))return false;
  const keys=Object.keys(left);
  return keys.length===Object.keys(right).length&&keys.every(key=>sameValue(left[key],right[key]));
}


// Foundry resolves update() without applying it when a hook cancels the change,
// and a hook or wrapper may also drop or alter individual fields. The intended
// paths and values are copied before the write and the copy is not handed to
// update(), so nothing done to the submitted object can change what is checked.
// Every field is then compared with both its intended and its previous value:
// all intended means saved (an error raised afterwards is reported, not treated
// as a failure); none changed means the step can be retried; any mixture is
// reported as uncertain, never as safe to repeat.
export class PartialArmorWrite extends Error {}
// A payment goes through the funds ledger (applyFundsTransaction) in the same
// update, under a transaction id chosen here so its entry is read back too.
async function confirmedUpdate(actor,update,{unsaved,partial,check="service funds, paid armor stock and armor"},payment=null) {
  const intended=Object.entries(update).map(([path,value])=>[path,foundry.utils.deepClone(value)]);
  const previous=new Map(intended.map(([path])=>[path,foundry.utils.deepClone(readPath(actor,path))]));
  const txId=payment?(payment.txId??nextTransactionId()):null,ledgerEntry=()=>txId?actor.system.service?.ledger?.[txId]:undefined;
  const copy=()=>Object.fromEntries(intended.map(([path,value])=>[path,foundry.utils.deepClone(value)]));
  // The whole ledger entry is checked: amount, kind, label and its timestamp,
  // fixed here and passed to the ledger, so no hook can change what is expected.
  const at=Date.now(),expected=payment?{delta:payment.delta,kind:payment.kind,label:String(payment.label??""),at}:null;
  let failure;
  try {await (payment?applyFundsTransaction(actor,{...payment,txId,at},copy()):actor.update(copy()));} catch(error) {failure=error;}
  const reason=failure?` (${failure.message})`:"",entry=ledgerEntry();
  const charged=!payment||Boolean(entry)&&typeof entry==="object"&&Object.keys(entry).length===4&&Object.entries(expected).every(([key,value])=>entry[key]===value);
  if(charged&&intended.every(([path,value])=>sameValue(readPath(actor,path),value)))return failure?` Every change was saved, but the save then reported an error${reason}.`:"";
  if(entry===undefined&&intended.every(([path])=>sameValue(readPath(actor,path),previous.get(path))))throw new Error(`${unsaved}${reason}`);
  const changed=[...intended.filter(([path])=>!sameValue(readPath(actor,path),previous.get(path))).map(([path])=>path.replace(/^system\./,"")),...(entry===undefined?[]:[`funds ledger entry ${txId}`])];
  throw new PartialArmorWrite(`${partial} Only some fields were saved (${changed.join(", ")})${reason}. Check the vehicle's ${check} before doing anything else; do not repeat this step until the record is corrected.`);
}

// Describes a paid stock entry from a fresh read of the vehicle, so no message
// claims the armor is still waiting unless the saved entry is unchanged.
function stockStatus(actor,stockId,expected) {
  const saved=(actor.system.service?.armorStock??[]).find(entry=>entry.stockId===stockId);
  if(saved&&sameValue(saved,expected))return `The paid armor (${saved.remainingPoints} points) stays in stock for a later installation.`;
  return saved
    ?"The paid armor stock entry has changed since it was read; check the vehicle's paid armor stock before doing anything else."
    :"The paid armor stock entry is no longer on the vehicle; check the vehicle's paid armor stock and armor before doing anything else.";
}

// With designForArmor, the order must fit the design together with any armor still in stock (the sheet's quote checks it too).
export function armorPurchaseRequest(actor,payload,stock=validatedStock(actor),designForArmor=null) {
  const facing=choice(payload.facing,FACINGS,"armor facing"),layer=choice(payload.layer??"plastic",Object.keys(ARMOR_LAYER_FIELDS),"armor layer");
  const points=finite(Number(payload.points),"Armor modification points",{min:1,max:100,integer:true});
  const original=originalArmorPlan(actor),[,max]=ARMOR_LAYER_FIELDS[layer];
  const quote=armorPurchaseQuote({design:actor.system.design,facing,layer,points,currentArmor:(actor.system.armor[facing]?.[max]??0)+pendingArmorPoints(stock,facing,layer),originalArmor:original});
  if(designForArmor)assertArmorDesign(designForArmor,armorWithAdded(actor,[...stock.map(entry=>({facing:entry.facing,layer:entry.layer,points:entry.remainingPoints})),{facing,layer,points}]));
  return {facing,layer,points,original,quote};
}

export async function purchaseArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const stock=validatedStock(actor),log=serviceLog(actor),funds=fundsBalance(actor.system.service);
  // The whole purchase must fit the design together with any armor still in stock.
  const {facing,layer,points,original,quote}=armorPurchaseRequest(actor,payload,stock,designForArmor);
  maintenanceRequirements({skill:characterSkill(context.person.system,"mechanic"),difficulty:quote.difficulty,tools:context.tools,wounded:context.person.system.health.value===2});
  const insufficient=`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`;
  if(funds<quote.total)throw new Error(insufficient);
  let stockId=`armor-${foundry.utils.randomID()}-${log.length}`;
  for(let suffix=0;stock.some(entry=>entry.stockId===stockId);suffix++)stockId=`armor-${foundry.utils.randomID()}-${log.length}-${suffix}`;
  const txId=nextTransactionId(),purchased={...createPaidModificationStock(quote),stockId,txId};
  stock.push(purchased);
  log.push({operation:"purchase",stockId,txId,target:`${facing} ${layer} armor (${points} points)`,mechanicId:context.person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,originalMatch:quote.originalMatch,success:true,minutes:0});
  // A recorded profile is never rewritten here; only a legacy snapshot is
  // saved, with the purchase priced from it. Whatever the write did, a
  // recorded profile that isn't the one priced from is then distrusted.
  const recorded=Boolean(actor.system.originalArmor?.recorded);
  let warning;
  try{warning=await confirmedUpdate(actor,{"system.service.armorStock":stock,"system.service.log":log,...(recorded?{}:{"system.originalArmor":original})},{
    unsaved:"The armor purchase was not saved, so nothing was charged.",
    partial:"The armor purchase was only partly saved."
  },{txId,delta:-quote.total,kind:"purchase",label:armorLabel(purchased),insufficient});}
  catch(error){
    const note=await distrustOriginalArmor(actor,original);
    if(note)error.message+=note;
    throw error;
  }
  warning+=await distrustOriginalArmor(actor,original);
  const head=`Purchased ${points} ${layer} armor points for the ${facing}: $${quote.total}, including $${quote.surcharge} retrofit surcharge.${warning}`;
  // Once the purchase is saved, report installation problems instead of
  // throwing, so the paid stock is not mistaken for a failed purchase.
  try {return `${head} ${await installArmor(actor,{...payload,stock:stockId},state,user,roll,designForArmor,recalculate)}`;}
  catch(error) {
    if(error instanceof PartialArmorWrite)return `${head} Installation state is uncertain: ${error.message}`;
    return `${head} Installation was not completed: ${error.message} ${stockStatus(actor,stockId,purchased)}`;
  }
}

// Checks the selected stock against the vehicle as it is now. Runs before the
// roll and again after it, so a change made while rolling is not overwritten.
function installPlan(actor,stockId,designForArmor,installing=null) {
  const stock=typeof stockId==="string"&&stockId?validatedStock(actor,installing):[],index=stock.findIndex(entry=>entry.stockId===stockId);
  if(index<0)throw new Error("The paid armor stock entry is not on the vehicle; select it again.");
  const entry=stock[index];assertStockFits(actor.system.design,entry);
  const batch=Math.min(entry.remainingPoints,installationProcedure({category:"armor"}).batchSize);
  assertArmorDesign(designForArmor,armorWithAdded(actor,[{facing:entry.facing,layer:entry.layer,points:batch}]));
  return {stock,index,entry};
}

export async function installArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const {person,tools}=purchaseContext(actor,payload,state,user);
  const before=installPlan(actor,payload.stock,designForArmor).entry;
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  // The inputs this attempt reads, snapshotted before the roll and compared after it, after the mark and synchronously
  // just before the commit: the stock entry, the design and armor, the vehicle's items (portable shop cases), the
  // mechanic's skill, wounds and items, and the tools. Service minutes and log are re-read, so work saved meanwhile is kept.
  const inputs=()=>{const found=(actor.system.service?.armorStock??[]).find(item=>item?.stockId===before.stockId);const {installing:_,...entry}=found??{};return {entry:found?entry:null,design:actor.system.design,armor:actor.system.armor,items:itemInputs(actor),mechanic:mechanicInputs(person),tools};};
  const planned=JSON.parse(JSON.stringify(inputs())),unchanged=()=>sameFacts(inputs(),planned);
  // Refuse a job the mechanic cannot attempt before rolling or spending time.
  maintenanceRequirements({skill,difficulty:installationProcedure({category:"armor"}).difficulty,tools,wounded});
  // A partial portable shop searches for the part first (1d100); a missing
  // part means the mechanic's carried tools are used instead.
  const {tools:used,portableShop}=await resolvePortableShop(actor,person,tools,roll);
  const dice=(await roll("2d6")).total;
  // Nothing has been written yet, so these refusals leave the record untouched.
  let {stock,index,entry}=installPlan(actor,payload.stock,designForArmor);
  if(!sameValue(entry,before))throw new Error("The paid armor stock changed during the installation roll, so this attempt saved nothing. Select it again.");
  if(!unchanged())throw new Error("The mechanic, their tools, the vehicle's design, armor or equipment changed during the installation roll, so this attempt saved nothing. Select it again.");
  const result=resolvePaidModificationInstall({stock:entry,skill,tools:used,wounded,dice,design:actor.system.design});
  // A successful attempt marks the entry installing first; only the write that lands the stock clears the mark,
  // so armor saved without its stock and log leaves the entry refused until reconciled.
  const clearMark=async error=>{await confirmedUpdate(actor,{"system.service.armorStock":validatedStockRaw(actor).map(item=>{if(item?.stockId!==entry.stockId)return item;const {installing,...rest}=item;return rest;})},{unsaved:"",partial:""}).catch(()=>{error.message+=" Its installing mark could not be cleared; clear it before installing again.";});return error;};
  let marking="";
  if(result.success) {
    marking=await confirmedUpdate(actor,{"system.service.armorStock":stock.map((item,at)=>at===index?{...item,installing:true}:item)},{unsaved:"The armor installation could not begin, so it changed nothing on the vehicle.",partial:"The armor installation could not begin cleanly."});
    // The vehicle may have changed while the mark was saved: it is checked again, and the write below is built from it as it is now.
    let now;
    try{now=installPlan(actor,payload.stock,designForArmor,entry.stockId);}catch(error){throw await clearMark(new Error(`The vehicle changed while the installation began (${error.message.replace(/\.$/,"")}), so this attempt saved nothing.`));}
    if(!sameValue(now.entry,{...entry,installing:true}))throw await clearMark(new Error("The paid armor stock changed while the installation began, so this attempt saved nothing. Select it again."));
    if(!unchanged())throw await clearMark(new Error("The mechanic, their tools, the vehicle's design, armor or equipment changed while the installation began, so this attempt saved nothing. Select it again."));
    try{assertMechanicAble(person,installationProcedure({category:"armor"}).difficulty,used);}catch(error){throw await clearMark(error);}
    ({stock,index}=now);
  }
  const log=serviceLog(actor);
  log.push({operation:"installArmor",stockId:entry.stockId,txId:entry.txId,target:`${entry.facing} ${entry.layer} armor`,mechanicId:person.id,tools:used,...(portableShop?{portableShop}:{}),cost:0,appliedPoints:result.appliedPoints,success:result.success,threshold:result.threshold,total:result.total,minutes:result.minutes});
  const update={"system.service.minutes":(actor.system.service?.minutes??0)+result.minutes,"system.service.log":log};
  if(result.success) {
    const [valueField,maxField]=ARMOR_LAYER_FIELDS[entry.layer],facing=actor.system.armor[entry.facing];
    if(result.remainingStock)stock[index]=result.remainingStock;else stock.splice(index,1);
    update["system.service.armorStock"]=stock;
    update[`system.armor.${entry.facing}.${maxField}`]=facing[maxField]+result.appliedPoints;
    update[`system.armor.${entry.facing}.${valueField}`]=facing[valueField]+result.appliedPoints;
  }
  let warning;
  // The commit is built from the inputs as planned: checked synchronously here, with no wait before the write starts.
  try{assertMechanicAble(person,installationProcedure({category:"armor"}).difficulty,used);}catch(error){throw result.success?await clearMark(error):error;}
  if(!unchanged())throw result.success?await clearMark(new Error("The mechanic, their tools, the vehicle's design, armor or equipment changed during the installation, so this attempt saved nothing. Select it again.")):new Error("The mechanic, their tools, the vehicle's design, armor or equipment changed during the installation, so this attempt saved nothing. Select it again.");
  // A zero-change ledger entry under this command's transaction id is written with the attempt, so the same
  // command resolved again is refused (assertCommandFresh) instead of rolling another installation.
  try{warning=await confirmedUpdate(actor,update,{
    unsaved:"The armor installation was not saved, so it changed nothing on the vehicle.",
    partial:"The armor installation was only partly saved."
  },{delta:0,kind:"service-installArmor",label:armorLabel(entry)});warning=marking+warning;}
  catch(error){
    // Nothing saved: the mark is cleared again for a retry.
    if(result.success&&!(error instanceof PartialArmorWrite))throw await clearMark(error);
    throw error;
  }
  const shop=portableShopReport(portableShop);
  if(!result.success)return `Armor installation failed (${result.total} against ${result.threshold}); ${result.minutes} service minutes${shop}.${warning} ${stockStatus(actor,entry.stockId,entry)}`;
  const left=result.remainingStock?`; ${result.remainingStock.remainingPoints} paid points remain in stock`:"";
  const report=`Installed ${result.appliedPoints} ${entry.layer} armor points on the ${entry.facing}${left}; ${result.minutes} service minutes${shop}.${warning}`;
  // The armor is already saved, so a refresh failure must not read as an
  // uncompleted installation.
  try {await recalculate?.();}
  catch(error) {return `${report} Refreshing speed and handling failed (${error.message}); refresh the vehicle before play.`;}
  return report;
}
