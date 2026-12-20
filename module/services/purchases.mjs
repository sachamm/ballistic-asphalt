// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {FACINGS,originalConstruction} from "../rules/construction.mjs";
import {accessoryPlan,armorPlan,armorPurchaseQuote,createPaidModificationStock,installationProcedure,partPurchaseQuote,resolvePaidModificationInstall,weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {maintenanceRequirements} from "../rules/maintenance.mjs";
import {inventoryService} from "./inventory-service.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";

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
  return {person,tools:mechanicToolChoice(person.items.contents,payload.tools)};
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
  const service=foundry.utils.deepClone(actor.system.service??{funds:0,minutes:0,log:[],salvaged:[],replacements:[]});
  if((service.funds??0)<quote.total)throw new Error(`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`);
  part.inventoryId=`purchase-${foundry.utils.randomID()}-${service.log.length}`;part.purchaseCost=quote.total;
  service.funds=Math.round((service.funds-quote.total)*100)/100;
  service.salvaged.push(part);service.log.push({operation:"purchase",target:part.name,mechanicId:person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,ammunitionCost:quote.ammunition,originalMatch:quote.originalMatch,success:true,minutes:0});
  // Save the purchased part before installation. A failed attempt leaves paid
  // stock that can be installed later through the normal inventory service.
  await actor.update({"system.service":service,...extraUpdate});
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

// Paid armor points (Classic pp. 41, 49 and 52). Armor is bought per facing
// and layer, held as paid stock and installed three points per successful
// Medium roll. Each step changes only the vehicle Actor in a single update, so
// a cancelled or failed write leaves either the previous state or the whole
// step, and repeating a step never charges or installs twice.
const ARMOR_LAYER_FIELDS={plastic:["value","max"],metal:["metal","metalMax"]};

export function originalArmorPlan(actor) {
  return actor.system.originalArmor?.recorded?foundry.utils.deepClone(actor.system.originalArmor):armorPlan(actor.system.design,actor.system.armor,{legacy:true});
}

function serviceRecord(actor) {
  const service=foundry.utils.deepClone(actor.system.service??{});
  service.funds??=0;service.minutes??=0;service.log??=[];service.salvaged??=[];service.replacements??=[];service.armorStock??=[];
  return service;
}

// Paid points not yet installed count as fitted when deciding which points fill
// vacant original armor, so two purchases cannot both claim the same waiver.
function pendingArmorPoints(service,facing,layer) {
  return service.armorStock.filter(entry=>entry.facing===facing&&entry.layer===layer).reduce((sum,entry)=>sum+(entry.remainingPoints??0),0);
}

function armorWithAdded(actor,additions) {
  const armor=foundry.utils.deepClone(actor.system.armor);
  for(const entry of additions) {
    const facing=choice(entry.facing,FACINGS,"armor facing"),[value,max]=ARMOR_LAYER_FIELDS[choice(entry.layer,Object.keys(ARMOR_LAYER_FIELDS),"armor layer")];
    const points=finite(entry.points,"Paid armor points",{min:0,integer:true});
    armor[facing][max]+=points;armor[facing][value]+=points;
  }
  return armor;
}

// Stock bought before the body or armor material changed cannot be fitted.
function assertStockFits(design,stock) {
  if(stock.body&&design.body!==stock.body)throw new Error("Armor stock does not match the vehicle body.");
  if(design.body?.startsWith("cycle")&&!["front","rear"].includes(stock.facing))throw new Error("Cycles use front and rear armor facings only.");
  if(stock.layer==="plastic"&&stock.armorType!==(design.armorType??"plastic"))throw new Error("Plastic armor additions must match the vehicle's installed armor material.");
}

function assertArmorDesign(designForArmor,armor) {
  const proposed=designForArmor(armor);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
}

// Foundry resolves update() without applying it when a hook cancels the change.
// Require the returned document and the expected saved state before reporting.
async function confirmedUpdate(actor,update,confirm,message) {
  const result=await actor.update(update);
  if(!result||!confirm())throw new Error(message);
}

export function armorPurchaseRequest(actor,payload,service=serviceRecord(actor)) {
  const facing=choice(payload.facing,FACINGS,"armor facing"),layer=choice(payload.layer??"plastic",Object.keys(ARMOR_LAYER_FIELDS),"armor layer");
  const points=finite(Number(payload.points),"Armor modification points",{min:1,max:100,integer:true});
  const original=originalArmorPlan(actor),[,max]=ARMOR_LAYER_FIELDS[layer];
  const quote=armorPurchaseQuote({design:actor.system.design,facing,layer,points,currentArmor:(actor.system.armor[facing]?.[max]??0)+pendingArmorPoints(service,facing,layer),originalArmor:original});
  return {facing,layer,points,original,quote};
}

export async function purchaseArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const service=serviceRecord(actor);
  const {facing,layer,points,original,quote}=armorPurchaseRequest(actor,payload,service);
  // The whole purchase must fit the design together with any armor still in stock.
  const additions=[...service.armorStock.map(entry=>({facing:entry.facing,layer:entry.layer,points:entry.remainingPoints})),{facing,layer,points}];
  assertArmorDesign(designForArmor,armorWithAdded(actor,additions));
  maintenanceRequirements({skill:characterSkill(context.person.system,"mechanic"),difficulty:quote.difficulty,tools:context.tools,wounded:context.person.system.health.value===2});
  if(service.funds<quote.total)throw new Error(`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`);
  let stockId=`armor-${foundry.utils.randomID()}-${service.log.length}`;
  for(let suffix=0;service.armorStock.some(entry=>entry.stockId===stockId);suffix++)stockId=`armor-${foundry.utils.randomID()}-${service.log.length}-${suffix}`;
  const stock={...createPaidModificationStock(quote),stockId};
  service.funds=Math.round((service.funds-quote.total)*100)/100;service.armorStock.push(stock);
  service.log.push({operation:"purchase",target:`${facing} ${layer} armor (${points} points)`,mechanicId:context.person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,originalMatch:quote.originalMatch,success:true,minutes:0});
  await confirmedUpdate(actor,{"system.service":service,"system.originalArmor":original},
    ()=>Boolean(actor.system.service?.armorStock?.some(entry=>entry.stockId===stockId))&&actor.system.service.funds===service.funds
      &&actor.system.service.log?.length===service.log.length&&actor.system.originalArmor?.recorded===true,
    "The armor purchase was not confirmed saved, so nothing was charged. Review the vehicle's service funds before trying again.");
  const head=`Purchased ${points} ${layer} armor points for the ${facing}: $${quote.total}, including $${quote.surcharge} retrofit surcharge.`;
  // Once the purchase is saved, report installation problems instead of
  // throwing, so the paid stock is not mistaken for a failed purchase.
  try {return `${head} ${await installArmor(actor,{...payload,stock:stockId},state,user,roll,designForArmor,recalculate)}`;}
  catch(error) {return `${head} Installation was not completed: ${error.message} The paid armor stays in stock for a later installation.`;}
}

export async function installArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const {person,tools}=purchaseContext(actor,payload,state,user);
  const service=serviceRecord(actor),index=typeof payload.stock==="string"&&payload.stock?service.armorStock.findIndex(entry=>entry.stockId===payload.stock):-1;
  if(index<0)throw new Error("The paid armor stock entry has changed; select it again.");
  const stock=service.armorStock[index],[valueField,maxField]=ARMOR_LAYER_FIELDS[choice(stock.layer,Object.keys(ARMOR_LAYER_FIELDS),"armor layer")];
  choice(stock.facing,FACINGS,"armor facing");assertStockFits(actor.system.design,stock);
  const batch=Math.min(finite(stock.remainingPoints,"Remaining paid armor stock",{min:1,integer:true}),stock.batchSize??3);
  assertArmorDesign(designForArmor,armorWithAdded(actor,[{facing:stock.facing,layer:stock.layer,points:batch}]));
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  // Refuse a job the mechanic cannot attempt before rolling or spending time.
  maintenanceRequirements({skill,difficulty:installationProcedure({category:"armor"}).difficulty,tools,wounded});
  const result=resolvePaidModificationInstall({stock,skill,tools,wounded,dice:(await roll("2d6")).total,design:actor.system.design});
  service.minutes+=result.minutes;
  service.log.push({operation:"installArmor",target:`${stock.facing} ${stock.layer} armor`,mechanicId:person.id,tools,cost:0,appliedPoints:result.appliedPoints,success:result.success,threshold:result.threshold,total:result.total,minutes:result.minutes});
  const update={"system.service":service},logLength=service.log.length;
  const facingArmor=foundry.utils.deepClone(actor.system.armor[stock.facing]);
  const expectedRemaining=result.success?(result.remainingStock?.remainingPoints??0):stock.remainingPoints;
  if(result.success) {
    if(result.remainingStock)service.armorStock[index]=result.remainingStock;else service.armorStock.splice(index,1);
    facingArmor[maxField]+=result.appliedPoints;facingArmor[valueField]+=result.appliedPoints;
    update[`system.armor.${stock.facing}`]=facingArmor;
  }
  await confirmedUpdate(actor,update,
    ()=>{
      const saved=actor.system.armor[stock.facing],savedStock=actor.system.service?.armorStock?.find(entry=>entry.stockId===stock.stockId);
      return actor.system.service?.log?.length===logLength&&saved[maxField]===facingArmor[maxField]&&saved[valueField]===facingArmor[valueField]&&(savedStock?.remainingPoints??0)===expectedRemaining;
    },
    "The armor installation was not confirmed saved; the paid armor stays in stock. Review the vehicle record before trying again.");
  const left=result.remainingStock?`; ${result.remainingStock.remainingPoints} paid points remain in stock`:"";
  if(!result.success)return `Armor installation failed (${result.total} against ${result.threshold}); the paid armor stays in stock; ${result.minutes} service minutes.`;
  const report=`Installed ${result.appliedPoints} ${stock.layer} armor points on the ${stock.facing}${left}; ${result.minutes} service minutes.`;
  // The armor is already saved, so a refresh failure must not read as an
  // uncompleted installation.
  try {await recalculate?.();}
  catch(error) {return `${report} Refreshing speed and handling failed (${error.message}); refresh the vehicle before play.`;}
  return report;
}
