// SPDX-License-Identifier: GPL-3.0-only
import {requireCraftFit,fixedCraftMount} from "../rules/craft-equipment.mjs";
import {sizeConvertible} from "../rules/construction.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {assertOwnedMechanic,assertRefitRequester} from "../rules/refit-access.mjs";
import {campaignPreset,INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {requireAllowedPreset,requireAllowedSource} from "../rules/publications.mjs";
import {turretFrame,SIDECAR_TURRET_SOURCE} from "../rules/sidecar-turrets.mjs";
import {worldPublications} from "./publications.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {plantServiceRefusal} from "../rules/second-plant.mjs";
import {FACINGS,originalConstruction,installedPlantType,BOTTLE_NOT_FOR_TRUCK_ENGINE} from "../rules/construction.mjs";
import {isTruckCab} from "../rules/oversized.mjs";
import {isFlatbedTrailer} from "../rules/car-trailers.mjs";
import {isSemiFlatbed} from "../rules/big-rigs.mjs";
import {bodyFacings} from "../rules/armor-locations.mjs";
import {vehiclePurchaseMounts} from "../rules/turrets.mjs";
import {guardPositionRefusal,freeGuardSlot} from "../rules/wheelguards.mjs";
// A section's armor places: a long body's ten or truck's twelve for the body (Compendium 1990 pp. 61-63), six otherwise.
const sectionFacings=(design,section)=>section==="body"?bodyFacings(design?.body):FACINGS;
import {ENGINE_MODS,ENGINE_MOD_NAMES,GAS_SOURCE,beamBatteryPart,engineModSource,engineRuined,fuelTankItem,fuelTankPart,gasEngineOf,gasEngineSource,isGasEngine,isTruckEngine} from "../rules/gasoline.mjs";
import {engineModChange} from "../rules/engine-mod-change.mjs";
import {boostBottlePart} from "../rules/engine-boost.mjs";
import {MAGAZINE_HARDWARE,MAGAZINE_HARDWARE_KINDS,fitMagazineHardware,magazineHardwareKey,magazinePlan,magazinePurchaseQuote,accessoryPlan,armorPlan,armorPurchaseQuote,bedBoxArmorPlan,bedBoxArmorPurchaseQuote,createPaidModificationStock,installationProcedure,originalEnginePlan,partPurchaseQuote,purchasedPlantPart,resolvePaidModificationInstall,sidecarArmorPlan,sidecarArmorPurchaseQuote,sidecarFramePart,sidecarFrameQuote,suspensionKitPart,suspensionUpgradeQuote,weaponPlan,weaponPurchaseQuote} from "../rules/purchases.mjs";
import {jobMinutes,maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {mechanicWork} from "../rules/work-crew.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {plantLabel,tireLabel} from "./design-labels.mjs";
import {wheelSpec} from "../rules/tire-fit.mjs";
import {builtTires,checkTireSources,removedTireEntry,tireTypeChange} from "../rules/tire-change.mjs";
import {armorRecordWith as armorRecordWithCells,assertArmorWithinRecord} from "../rules/record-locks.mjs";

const armorRecordWith=(actor,cells)=>armorRecordWithCells(actor.system,cells);
import {inventoryService,proposedInstallDesign} from "./inventory-service.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop,resolvePortableShop} from "./portable-shop.mjs";
import {damagedPurchase} from "../rules/inventory-sale.mjs";
import {DUELTRACK} from "../rules/engine-repair.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {RADAR_PROOF_SOURCE,radarProofType} from "../rules/armor-types.mjs";
import {armorTypeChangePlan,builtArmorTypes,changeKeys,storedArmorEntry} from "../rules/armor-type-change.mjs";
import {sectionMetalFinish} from "../rules/metal-finish.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {failureText,gmNotice,privately} from "./gm-notice.mjs";
import {worldRuleset} from "./ruleset.mjs";
import {activeFacingsFor} from "../sheets/view-models/vehicle-schematic-vm.mjs";

// Tires, ammunition and magazines have their own replacement and reload services.
const SEPARATE_SERVICE_KINDS=["tire","ammunition","magazine"];

// Players run refit on their own cars (Sacha, 2026-12-24): the vehicle's owner or the GM asks, and the active GM's
// client prices, rolls and writes (module/rules/refit-access.mjs).
export function purchaseContext(actor,payload,state,user) {
  assertRefitRequester(actor,user);
  if(state.active)throw new Error("Purchase and install campaign equipment between encounters.");
  if(!actor.system.initialized)throw new Error("Complete the original design before purchasing campaign modifications.");
  const wreck=burnedWreckRefusal(actor.system,"refit");
  if(wreck)throw new Error(wreck);
  originalConstruction(actor.system.design,actor.system.originalConstruction,true);
  installedPlantType(actor.system.design,actor.system.installedPlant);
  builtArmorTypes(actor.system.design,actor.system.armorTypes);
  builtTires(actor.system.design,actor.system.installedTires);
  assertArmorWithinRecord(actor.system);
  const person=game.actors.get(payload.person);
  if(person?.type!=="driver"||!conscious(person.system))throw new Error("Choose a conscious mechanic.");
  assertOwnedMechanic(person,user);
  assertSupportedRecord(actor);assertSupportedRecord(person);
  const tools=mechanicToolChoice(person.items.contents,payload.tools);
  // Refuse a missing shop before the purchase is debited and stocked.
  assertPortableShop(actor,tools);
  return {person,tools};
}

// The original design's power unit type: recorded at the first build or before the first type change, otherwise the
// installed (or design's) type, which no type change has replaced yet.
export const originalPlantType=actor=>actor.system.originalPlant||actor.system.installedPlant||actor.system.design.plant;

export function originalAccessoryPlan(actor) {
  const plan=actor.system.originalAccessories?.recorded?foundry.utils.deepClone(actor.system.originalAccessories):accessoryPlan(actor.items.contents,{legacy:true,design:actor.system.design});
  // The original combustion engine joins the plan before a paid change can alter the design's modifications (#28).
  return originalEnginePlan(plan,actor.system.design,originalPlantType(actor));
}

// A part bought for the sidecar (Classic p. 53) is marked onSidecar; the design check then applies the sidecar's
// mounting, space and load rules. It needs the sidecar present and attached, at purchase and at installation.
function mountOnSidecar(actor,part,payload) {
  if(payload.sidecar!==true&&payload.sidecar!=="true")return part;
  if(!actor.system.design.sidecar)throw new Error("This vehicle has no sidecar.");
  if(actor.system.sidecar?.attached===false)throw new Error("The sidecar is detached; buy parts for it once it is attached again.");
  part.system.onSidecar=true;
  return part;
}

// Prepares a component preset for a campaign purchase. Wheelguards take the
// chosen wheel position and the vehicle's armor material, as design setup does.
export function accessoryPurchasePart(actor,payload) {
  const part=foundry.utils.deepClone(requireAllowedPreset(INSTALLABLE_PRESETS[choice(payload.preset,Object.keys(INSTALLABLE_PRESETS).filter(campaignPreset),"equipment preset")],worldPublications()));
  requireCraftFit(part,actor.system.design,worldPublications());
  if(part.type!=="component")throw new Error("Choose a supported accessory preset for campaign installation.");
  if(SEPARATE_SERVICE_KINDS.includes(part.system.kind))throw new Error("Use the tire, reload or ammunition services for this part.");
  part.system.location="equipment";
  if(payload.sidecar===true||payload.sidecar==="true") {
    // A wheelguard belongs to a built wheel position; no source rule fits one to the sidecar's wheel.
    if(part.system.kind==="wheelguard")throw new Error("Wheel guards are bought for one of the vehicle's wheel positions, not for the sidecar.");
    mountOnSidecar(actor,part,payload);
  }
  if(part.system.kind==="wheelguard") {
    const design=actor.system.design,corner=choice(payload.corner,[...new Set((actor.system.tires??[]).map(tire=>tire.corner))],"wheel position");
    {const refusal=guardPositionRefusal(design,actor.items.contents,corner);if(refusal)throw new Error(refusal);}
    Object.assign(part.system,{guardCorner:corner,guardSlot:freeGuardSlot(design,actor.items.contents,corner),armorType:design.armorType??"plastic",guardConfigured:true});
  }
  return sizeConvertible(part,actor.system.design);
}

export function accessoryPurchaseQuote(actor,part) {
  return partPurchaseQuote(part,{design:actor.system.design,armor:actor.system.armor,originalAccessories:originalAccessoryPlan(actor),installed:actor.items.contents,originalPlant:originalPlantType(actor),ruleset:worldRuleset()});
}

// The work record of a job on what is already fitted: refused for a fourth mechanic in the same hour (Classic p. 41).
const workOn=(actor,person,target,payload)=>mechanicWork(actor.system.service?.log,{target,mechanicId:person.id,minutes:jobMinutes(characterSkill(person.system,"mechanic")),newHour:payload.newHour===true});

async function stockAndInstall(actor,part,quote,{person,tools},extraUpdate,roll,designFor,recalculate) {
  // A power unit of another type, or a sidecar frame, is checked against the design it makes, before anything is charged.
  const proposed=proposedInstallDesign(actor,part,designFor);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  const {difficulty}=installationProcedure(part);
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools,wounded:person.system.health.value===2});
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[],replacements:[]});
  const insufficient=`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`;
  if(fundsBalance(actor.system.service)<quote.total)throw new Error(insufficient);
  // The part carries its payment's ledger id as its receipt.
  const txId=nextTransactionId();
  part.inventoryId=`purchase-${foundry.utils.randomID()}-${service.log.length}`;part.purchaseCost=quote.total;part.txId=txId;
  service.salvaged.push(part);service.log.push({operation:"purchase",target:part.name,inventoryId:part.inventoryId,txId,mechanicId:person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,ammunitionCost:quote.ammunition,originalMatch:quote.originalMatch,...(quote.dpLost?{dpLost:quote.dpLost,listPrice:quote.listPrice}:{}),success:true,minutes:0});
  // Save the purchased part before installation. A failed attempt leaves paid
  // stock that can be installed later through the normal inventory service.
  // The payment's ledger entry is written in the same update as the stock.
  await privately(`The purchase of ${part.name} was not saved, so nothing was charged`,()=>applyFundsTransaction(actor,{txId,delta:-quote.total,kind:"purchase",label:part.name,insufficient},{"system.service":service,...extraUpdate}));
  const head=`Purchased ${part.name}${quote.dpLost?` damaged (${quote.dpLost} DP lost), at its salvage value`:""}: $${quote.total}, including $${quote.surcharge} retrofit surcharge.`;
  // Paid: an installation that stops is reported with the purchase, not thrown.
  try{return `${head} ${await inventoryService(actor,{operation:"installPart",target:`stock:${part.inventoryId}`,tools},person,roll,designFor,recalculate)}`;}
  catch(error) {
    const waiting=(actor.system.service?.salvaged??[]).some(entry=>entry?.inventoryId===part.inventoryId&&!entry.installing);
    return `${head} Installation was not completed: ${error.publicMessage??error.message}${waiting?" The part stays in the parts inventory for a later installation.":""}`;
  }
}

// A part bought damaged, at its salvage value (Classic p. 52), when the buyer names the DP it has lost.
export const usedPart=(part,quote,payload)=>damagedPurchase(part,quote,payload.dpLost,{tankRepair:worldPublications().has(DUELTRACK)});

export async function purchaseWeapon(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const part=foundry.utils.deepClone(requireAllowedPreset(INSTALLABLE_PRESETS[choice(payload.preset,Object.keys(INSTALLABLE_PRESETS).filter(campaignPreset),"weapon preset")],worldPublications()));
  if(part.type!=="weapon")throw new Error("Choose a supported weapon preset for campaign installation.");
  part.system.mount=fixedCraftMount(part.system.kind)??choice(payload.mount,vehiclePurchaseMounts(actor.system.design.body,actor.system.design.bed),"weapon mount");part.system.location="equipment";
  requireCraftFit(part,actor.system.design,worldPublications());
  mountOnSidecar(actor,part,payload);
  const original=actor.system.originalWeapons?.recorded?foundry.utils.deepClone(actor.system.originalWeapons):weaponPlan(actor.items.contents,{legacy:true});
  const bought=usedPart(part,weaponPurchaseQuote(part,original,actor.items.contents),payload);
  return stockAndInstall(actor,bought.part,bought.quote,context,{"system.originalWeapons":original},roll,designFor,recalculate);
}

export async function purchaseAccessory(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const part=accessoryPurchasePart(actor,payload);
  const quote=accessoryPurchaseQuote(actor,part);
  if(!quote.installSupported)throw new Error("This accessory has no verified installation difficulty; GM adjudication is required.");
  const bought=usedPart(part,quote,payload);
  return stockAndInstall(actor,bought.part,bought.quote,context,{"system.originalAccessories":originalAccessoryPlan(actor)},roll,designFor,recalculate);
}

// A sidecar frame for a cycle (issue #23; Sacha, 2026-12-23): the p. 52 price with the retrofit charge unless it
// refills the original sidecar fitting, checked against the design before any money moves, then the ordinary
// purchase and resumable Easy installation. One frame waits in the inventory at a time.
export function sidecarFrameRequest(actor,payload={}) {
  if(turretFrame(payload.frame))requireAllowedSource("A turret sidecar",SIDECAR_TURRET_SOURCE,worldPublications());
  if(radarProofType(payload.armorType))requireAllowedSource("Radar-proof armor",RADAR_PROOF_SOURCE,worldPublications());
  const quote=sidecarFrameQuote({design:actor.system.design,frame:payload.frame,suspension:payload.suspension||"light",side:payload.side||"right",armorType:payload.armorType||"plastic",originalSidecarArmor:actor.system.originalSidecarArmor});
  return {quote,part:sidecarFramePart(quote)};
}
export async function purchaseSidecar(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  if((actor.system.service?.salvaged??[]).some(entry=>entry?.system?.kind==="sidecarFrame"))throw new Error("A sidecar frame is already waiting in the parts inventory; install it instead.");
  const {quote,part}=sidecarFrameRequest(actor,payload);
  return stockAndInstall(actor,part,quote,context,{},roll,designFor,recalculate);
}

// A cycle or sidecar suspension upgrade (issue #23; Sacha's 2026-12-23 house rule, departing from p. 52): the new
// suspension's p. 53 percentage of the frame cost plus the retrofit charge, checked against the design before any
// money moves, then the ordinary purchase and resumable Easy installation. One kit waits in the inventory at a time.
export function suspensionUpgradeRequest(actor,payload={}) {
  const quote=suspensionUpgradeQuote({design:actor.system.design,target:payload.target,suspension:payload.suspension,sidecarAttached:actor.system.sidecar?.attached!==false});
  return {quote,part:suspensionKitPart(quote)};
}
export async function purchaseSuspension(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  if((actor.system.service?.salvaged??[]).some(entry=>entry?.system?.kind==="suspensionKit"))throw new Error("A suspension kit is already waiting in the parts inventory; install it instead.");
  const {quote,part}=suspensionUpgradeRequest(actor,payload);
  return stockAndInstall(actor,part,quote,context,{},roll,designFor,recalculate);
}

// Magazine hardware (Classic p. 57) bought for one installed weapon: paid stock bound to that weapon, installed by the
// ordinary inventory installation, which fits it to the weapon rather than creating an item.
export function originalMagazinePlan(actor) {
  return actor.system.originalMagazines?.recorded?foundry.utils.deepClone(actor.system.originalMagazines):magazinePlan(actor.items.contents,{legacy:true});
}

export function magazinePurchaseRequest(actor,payload,designFor=null) {
  const weapon=actor.items.get(payload.itemId);
  if(weapon?.type!=="weapon"||weapon.system.location==="cargo"||weapon.system.personal)throw new Error("Choose an installed weapon.");
  const hardware=choice(payload.hardware,Object.keys(MAGAZINE_HARDWARE),"magazine hardware"),spec=MAGAZINE_HARDWARE[hardware];
  // Entries whose weapon is gone can never be installed, so they claim no original slot.
  const waiting=(actor.system.service?.salvaged??[]).filter(entry=>MAGAZINE_HARDWARE_KINDS.includes(entry?.system?.kind)&&actor.items.get(entry.system.weaponId));
  if(hardware==="selector"&&waiting.some(entry=>entry.system.kind===spec.kind&&entry.system.weaponId===weapon.id))throw new Error("A magazine selector for this weapon is already waiting in the parts inventory; install it instead.");
  const original=originalMagazinePlan(actor),key=magazineHardwareKey(weapon,hardware);
  const quote=magazinePurchaseQuote(weapon,hardware,{original,installed:actor.items.contents,pending:waiting.filter(entry=>entry.system.hardwareKey===key).length});
  if(designFor&&hardware==="magazine") {
    // Every magazine already bought for this weapon counts toward the design with the new one. A selector has no
    // weight or space, so it needs no design check.
    const feeds=waiting.filter(entry=>entry.system.kind==="magazine"&&entry.system.weaponId===weapon.id).length+1;
    let data=weapon.toObject().system;
    for(let n=0;n<feeds;n++)data=fitMagazineHardware({type:"weapon",system:data},"magazine",`check-${n}`);
    const proposed=designFor(actor.items.contents.map(item=>item.id===weapon.id?{...item.toObject(),system:data}:item.toObject()));
    if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  }
  const part={name:`${spec.label} for ${weapon.name}`,type:"component",system:{kind:spec.kind,weaponId:weapon.id,hardwareKey:key,location:"equipment",weight:spec.weight,cost:spec.cost,spaces:spec.spaces,durability:{value:1,max:1}}};
  return {weapon,hardware,original,quote,part};
}

export async function purchaseMagazine(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const {original,quote,part}=magazinePurchaseRequest(actor,payload,designFor);
  // The stock is a weightless marker for the design check below; the weapon carries the hardware once installed.
  return stockAndInstall(actor,part,quote,context,{"system.originalMagazines":original},roll,items=>designFor(items?.filter(item=>item!==part)),recalculate);
}

// A power unit (Classic p. 49 price, p. 52 retrofit charge, p. 41 Hard job), bought only once the old unit is out and
// installed through the same paid stock and resumable installation as other parts. Sacha, 2026-12-23: it may be the
// design's type or another (`payload.plant`), and it arrives charged to its own full capacity; the old unit's charge
// leaves with it (set when its installation finishes, with the new type). The design must pass with the new type.
// The active GM resolves it on the one queue (GM_QUERY_ACTIONS in gameplay.mjs).
export function plantPurchaseRequest(actor,payload={}) {
  const switched=plantServiceRefusal(actor.items.contents);if(switched)throw new Error(switched);
  if(actor.items.some(item=>item.system.kind==="plant"))throw new Error("Salvage the installed power unit before buying a replacement.");
  if((actor.system.service?.salvaged??[]).some(entry=>entry?.system?.kind==="plant"&&entry.arrivesCharged===true))throw new Error("A bought power unit is already waiting in the parts inventory; install it instead.");
  const design=actor.system.design,plant=payload.plant||design.plant;
  if(!isGasEngine(plant))return quoted(actor,purchasedPlantPart(design,plant,[],plantLabel(plant)));
  // A combustion engine (Compendium 1990 pp. 52-53; issue #28), with the modifications asked for. A replacement of
  // the design's own engine keeps the design's modifications unless others are named.
  requireAllowedSource("A combustion engine",gasEngineSource(plant),worldPublications());
  // An electric vehicle is changed to combustion in two steps: its fuel tank first, then the engine. The design
  // needs the tank before the engine passes.
  if(!isGasEngine(design.plant)&&!actor.items.some(item=>fuelTankItem(item)&&item.system.location!=="cargo"))throw new Error(ELECTRIC_NEEDS_TANK);
  const mods=engineModList(payload.mods,plant===design.plant?design.engineMods??[]:[]);
  // A modification from another book needs that book too, unless the design already carries it.
  for(const mod of mods)if(engineModSource(mod)&&!(design.engineMods??[]).includes(mod))requireAllowedSource(ENGINE_MOD_NAMES[mod],engineModSource(mod),worldPublications());
  return quoted(actor,purchasedPlantPart(design,plant,mods));
}
const quoted=(actor,part)=>({part,quote:accessoryPurchaseQuote(actor,part)});
// The modifications named for a bought engine: a list, or names separated by commas; none named gives `fallback`.
export function engineModList(mods,fallback=[]) {
  if(mods===undefined||mods===null)return [...fallback];
  const list=(Array.isArray(mods)?mods:String(mods).split(",")).map(mod=>String(mod).trim()).filter(Boolean);
  return list.map(mod=>mod==="none"?null:choice(mod,Object.keys(ENGINE_MODS),"engine modification")).filter(Boolean);
}

// A fuel tank or a beam battery for a combustion-engined vehicle (Compendium 1990 pp. 52 and 83; issue #28), bought
// and installed like any accessory. A tank is priced empty and arrives empty; fuel is bought by the gallon.
export const ELECTRIC_NEEDS_TANK="Fit a fuel tank first: an electric vehicle is changed to a combustion engine by buying its tank, then the engine.";
export function enginePartRequest(actor,payload={}) {
  const kind=choice(payload.part,["fuelTank","beamBattery","boostBottle"],"engine part");
  // A fuel tank may go into an electric vehicle, as the first step of changing it to combustion. A beam battery and
  // a boost bottle work only beside an engine.
  if(!isGasEngine(actor.system.design.plant)&&kind!=="fuelTank")throw new Error("Laser batteries and boost bottles are fitted only to a combustion-engined vehicle.");
  if(kind==="boostBottle"&&isTruckEngine(actor.system.design.plant))throw new Error(BOTTLE_NOT_FOR_TRUCK_ENGINE);
  const part=kind==="fuelTank"?fuelTankPart(payload.tank,finite(Number(payload.gallons),"Tank capacity",{min:1,integer:true})):kind==="boostBottle"?boostBottlePart():beamBatteryPart();
  requireAllowedSource(kind==="fuelTank"?"A fuel tank":kind==="boostBottle"?"A boost bottle":"A laser battery",part.flags["ballistic-asphalt"].source,worldPublications());
  if(kind==="fuelTank")part.system.gas.fuel=0;
  return quoted(actor,part);
}
export async function purchaseEnginePart(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const {part,quote}=enginePartRequest(actor,payload);
  return stockAndInstall(actor,part,quote,context,{"system.originalAccessories":originalAccessoryPlan(actor)},roll,designFor,recalculate);
}

export async function purchasePlant(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const request=plantPurchaseRequest(actor,payload),{part,quote}=usedPart(request.part,request.quote,payload);
  return stockAndInstall(actor,part,quote,context,{"system.originalAccessories":originalAccessoryPlan(actor)},roll,designFor,recalculate);
}

// Paid armor points (Classic pp. 41, 49 and 52): bought per facing and layer, held as paid stock, installed three
// points per successful Medium roll. The active GM resolves both steps on one queue (serialGM in gameplay.mjs), so
// each step reads the vehicle and saves its result in one update, with no other routed write in between.
// A sidecar's armor (p. 52) is bought and installed the same way; its stock entries carry section "sidecar".
const ARMOR_LAYER_FIELDS={plastic:["value","max"],metal:["metal","metalMax"]};
const ARMOR_SECTIONS={body:"armor",sidecar:"sidecarArmor",bedBox:"bedBoxArmor"};
const sectionOf=entry=>choice(entry?.section??"body",Object.keys(ARMOR_SECTIONS),"armor section");
const sectionPrefix=section=>section==="sidecar"?"sidecar ":section==="bedBox"?"armored box ":"";
const sectionPossessive=section=>section==="sidecar"?"sidecar's ":section==="bedBox"?"armored box's ":"";

// A plan recorded before metal finishes existed gets the current finish: until a paid finish change, which records
// the original finish in the plan, the finish is the one the vehicle was built with.
export function originalArmorPlan(actor) {
  const plan=actor.system.originalArmor?.recorded?foundry.utils.deepClone(actor.system.originalArmor):armorPlan(actor.system.design,actor.system.armor,{legacy:true});
  return {...plan,metalFinish:plan.metalFinish||sectionMetalFinish(actor.system.design,"body")};
}

export function originalSidecarArmorPlan(actor) {
  const plan=actor.system.originalSidecarArmor?.recorded?foundry.utils.deepClone(actor.system.originalSidecarArmor):sidecarArmorPlan(actor.system.design,actor.system.sidecarArmor,{legacy:true});
  return {...plan,metalFinish:plan.metalFinish||sectionMetalFinish(actor.system.design,"sidecar")};
}

export function originalBedBoxArmorPlan(actor) {
  const plan=actor.system.originalBedBoxArmor?.recorded?foundry.utils.deepClone(actor.system.originalBedBoxArmor):bedBoxArmorPlan(actor.system.design,actor.system.bedBoxArmor,{legacy:true});
  return {...plan,metalFinish:plan.metalFinish||sectionMetalFinish(actor.system.design,"body")};
}

// Sidecar armor is worked on only while the vehicle has its sidecar attached.
function assertSidecarPresent(actor) {
  if(!actor.system.design.sidecar)throw new Error("This vehicle has no sidecar.");
  if(actor.system.sidecar?.attached===false)throw new Error("The sidecar is detached; buy or install its armor once it is attached again.");
}

const hasArmoredBox=design=>Boolean(design?.bedBox)&&((isTruckCab(design?.body)&&design?.bed==="open")||isFlatbedTrailer(design?.body)||isSemiFlatbed(design?.body));
function assertBedBoxPresent(actor) {
  const design=actor.system.design;
  if(!hasArmoredBox(design))throw new Error(isFlatbedTrailer(design?.body)||isSemiFlatbed(design?.body)?"This flatbed trailer has no armored box.":"This vehicle has no open-bed armored box.");
}

// Stock bought before the body or armor material changed cannot be fitted.
function assertStockFits(design,stock) {
  const section=sectionOf(stock);
  choice(stock?.facing,sectionFacings(design,section),"armor facing");choice(stock.layer,Object.keys(ARMOR_LAYER_FIELDS),"armor layer");
  const total=finite(stock.totalPoints,"Purchased paid armor points",{min:1,integer:true});
  finite(stock.remainingPoints,"Remaining paid armor stock",{min:1,max:total,integer:true});
  if(stock.batchSize!==undefined&&stock.batchSize!==installationProcedure({category:"armor"}).batchSize)throw new Error("Paid armor stock records a different installation batch; resolve it before buying or installing armor.");
  if(!stock.body||design.body!==stock.body)throw new Error("Paid armor stock does not match the vehicle body; resolve it before buying or installing armor.");
  if(stock.layer==="metal"&&((stock.armorType!==undefined&&stock.armorType!=="metal")||
    (stock.metalFinish!==undefined&&stock.metalFinish!==sectionMetalFinish(design,section))))
    throw new Error("Paid metal armor stock must match the installed metal finish.");
  if(section==="sidecar") {
    if(!design.sidecar||design.sidecar!==stock.frame)throw new Error("Paid sidecar armor stock does not match the vehicle's sidecar; resolve it before buying or installing armor.");
    if(stock.layer==="plastic"&&stock.armorType!==(design.sidecarArmorType??"plastic"))throw new Error("Paid plastic sidecar armor stock must match the sidecar's armor material; resolve it before buying or installing armor.");
    return;
  }
  if(section==="bedBox") {
    if(!hasArmoredBox(design))throw new Error("Paid armored box armor stock requires a ten-wheel truck with an open bed or a flatbed trailer with an armored box; resolve it before buying or installing armor.");
    if(stock.layer==="plastic"&&stock.armorType!==(design.armorType??"plastic"))throw new Error("Paid plastic armor stock must match the vehicle's installed armor material; resolve it before buying or installing armor.");
    return;
  }
  if(design.body?.startsWith("cycle")&&!["front","rear"].includes(stock.facing))throw new Error("Cycles use front and rear armor facings only.");
  if(stock.layer==="plastic"&&stock.armorType!==(design.armorType??"plastic"))throw new Error("Paid plastic armor stock must match the vehicle's installed armor material; resolve it before buying or installing armor.");
}

// A batch's ledger label names its facing, layer and points.
const armorLabel=entry=>`${sectionPrefix(sectionOf(entry))}${entry.facing} ${entry.layer} armor (${entry.totalPoints} points)`;
// Every pending entry must still fit: it counts toward the design's weight and the vacant original armor.
function validatedStock(actor) {
  const stock=foundry.utils.deepClone(actor.system.service?.armorStock??[]),ids=new Set();
  for(const entry of stock) {
    if(typeof entry?.stockId!=="string"||!entry.stockId||ids.has(entry.stockId))throw new Error("Paid armor stock has a missing or repeated stock id; resolve it before buying or installing armor.");
    ids.add(entry.stockId);assertStockFits(actor.system.design,entry);
  }
  return stock;
}

// Paid points not yet installed count as fitted, so two purchases can't both claim one waiver.
function pendingArmorPoints(stock,facing,layer,section="body") {
  return stock.filter(entry=>sectionOf(entry)===section&&entry.facing===facing&&entry.layer===layer).reduce((sum,entry)=>sum+entry.remainingPoints,0);
}

// The body's, sidecar's and open-bed armored box's armor with the given points added.
function armorWithAdded(actor,additions) {
  const armor={body:foundry.utils.deepClone(actor.system.armor),sidecar:foundry.utils.deepClone(actor.system.sidecarArmor),bedBox:foundry.utils.deepClone(actor.system.bedBoxArmor)};
  for(const {section="body",facing,layer,points}of additions) {
    const [value,max]=ARMOR_LAYER_FIELDS[layer];
    armor[section][facing][max]+=points;armor[section][facing][value]+=points;
  }
  return armor;
}

function assertArmorDesign(designForArmor,armor) {
  const proposed=designForArmor(armor.body,armor.sidecar,armor.bedBox);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
}

// Reserve all remaining batches together, including other sections and layers. The caller supplies
// the proposed vehicle (with its staged equipment) and the design before the edit for legacy stock.
export function assertPaidArmorReserved(actor,designForArmor,previousDesign=actor.system.design) {
  const stock=validatedStock(actor);
  if(!stock.length)return;
  const additions=stock.map(entry=>{
    const section=sectionOf(entry);
    if(entry.layer==="metal"&&entry.metalFinish===undefined&&
      sectionMetalFinish(previousDesign,section)!==sectionMetalFinish(actor.system.design,section))
      throw new Error("Pending paid metal armor must keep its original finish.");
    if((section==="body"&&!activeFacingsFor(actor.system.design).includes(entry.facing))||
      !actor.system[ARMOR_SECTIONS[section]]?.[entry.facing])throw new Error("Pending paid armor requires an available facing.");
    return {section,facing:entry.facing,layer:entry.layer,points:entry.remainingPoints};
  });
  assertArmorDesign(designForArmor,armorWithAdded(actor,additions));
}

// Refuses a mechanic who can't attempt the installation with these tools.
const assertCanInstall=(person,tools)=>maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty:installationProcedure({category:"armor"}).difficulty,tools,wounded:person.system.health.value===2});

// With designForArmor, the order must fit the design together with any armor still in stock (the sheet's quote checks it too).
export function armorPurchaseRequest(actor,payload,stock=validatedStock(actor),designForArmor=null) {
  const section=choice(payload.section||"body",Object.keys(ARMOR_SECTIONS),"armor section");
  const facing=choice(payload.facing,sectionFacings(actor.system.design,section),"armor facing"),layer=choice(payload.layer??"plastic",Object.keys(ARMOR_LAYER_FIELDS),"armor layer");
  const points=finite(Number(payload.points),"Armor modification points",{min:1,max:100,integer:true});
  const [,max]=ARMOR_LAYER_FIELDS[layer];
  if(section==="sidecar")assertSidecarPresent(actor);
  if(section==="bedBox")assertBedBoxPresent(actor);
  const currentArmor=(actor.system[ARMOR_SECTIONS[section]]?.[facing]?.[max]??0)+pendingArmorPoints(stock,facing,layer,section);
  const original=section==="sidecar"?originalSidecarArmorPlan(actor):section==="bedBox"?originalBedBoxArmorPlan(actor):originalArmorPlan(actor);
  const quote=section==="sidecar"
    ?sidecarArmorPurchaseQuote({design:actor.system.design,facing,layer,points,currentArmor,originalSidecarArmor:original})
    :section==="bedBox"
      ?bedBoxArmorPurchaseQuote({design:actor.system.design,facing,layer,points,currentArmor,originalBedBoxArmor:original})
      :armorPurchaseQuote({design:actor.system.design,facing,layer,points,currentArmor,originalArmor:original});
  if(designForArmor)assertArmorDesign(designForArmor,armorWithAdded(actor,[...stock.map(entry=>({section:sectionOf(entry),facing:entry.facing,layer:entry.layer,points:entry.remainingPoints})),{section,facing,layer,points}]));
  return {section,facing,layer,points,original,quote};
}

export async function purchaseArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const stock=validatedStock(actor),log=foundry.utils.deepClone(actor.system.service?.log??[]);
  const {section,facing,layer,points,original,quote}=armorPurchaseRequest(actor,payload,stock,designForArmor);
  assertCanInstall(context.person,context.tools);
  const insufficient=`Purchase requires $${quote.total} from the vehicle's service funds ($${quote.surcharge} retrofit surcharge).`;
  if(fundsBalance(actor.system.service)<quote.total)throw new Error(insufficient);
  const base=`armor-${foundry.utils.randomID()}`;let stockId=base;for(let n=1;stock.some(entry=>entry.stockId===stockId);n++)stockId=`${base}-${n}`;
  const txId=nextTransactionId(),purchased={...createPaidModificationStock(quote),stockId,txId};
  if(layer==="metal")purchased.metalFinish=sectionMetalFinish(actor.system.design,section);
  stock.push(purchased);
  log.push({operation:"purchase",stockId,txId,target:armorLabel(purchased),mechanicId:context.person.id,cost:quote.total,retrofitCost:quote.surcharge,baseCost:quote.base,originalMatch:quote.originalMatch,success:true,minutes:0});
  const planField=section==="sidecar"?"system.originalSidecarArmor":section==="bedBox"?"system.originalBedBoxArmor":"system.originalArmor";
  // Stock, log and the original profile it was priced from are saved with the payment's ledger entry, which
  // applyFundsTransaction confirms: a cancelled or rejected save charges nothing and is reported.
  await privately("The armor purchase was not saved, so nothing was charged",()=>applyFundsTransaction(actor,{txId,delta:-quote.total,kind:"purchase",label:armorLabel(purchased),insufficient},{"system.service.armorStock":stock,"system.service.log":log,[planField]:original}));
  const head=`Purchased ${points} ${layer} armor points for the ${sectionPossessive(section)}${facing}: $${quote.total}, including $${quote.surcharge} retrofit surcharge.`;
  // Paid: an installation that stops is reported, and the armor stays in stock.
  try {return `${head} ${await installArmor(actor,{...payload,stock:stockId},state,user,roll,designForArmor,recalculate)}`;}
  catch(error) {return `${head} Installation was not completed: ${error.message} The paid armor stays in stock for a later installation.`;}
}

// The selected stock checked against the vehicle as it is now.
function installPlan(actor,stockId,designForArmor) {
  const stock=validatedStock(actor),index=stock.findIndex(entry=>entry.stockId===stockId);
  if(typeof stockId!=="string"||index<0)throw new Error("The paid armor stock entry is not on the vehicle; select it again.");
  const entry=stock[index],section=sectionOf(entry),batch=Math.min(entry.remainingPoints,installationProcedure({category:"armor"}).batchSize);
  if(section==="sidecar")assertSidecarPresent(actor);
  if(section==="bedBox")assertBedBoxPresent(actor);
  assertArmorDesign(designForArmor,armorWithAdded(actor,[{section,facing:entry.facing,layer:entry.layer,points:batch}]));
  return {stock,index,entry};
}

export async function installArmor(actor,payload,state,user,roll,designForArmor,recalculate) {
  const {person,tools}=purchaseContext(actor,payload,state,user);
  const planned=installPlan(actor,payload.stock,designForArmor).entry;
  // Refuse a job the mechanic can't do before rolling or spending time.
  assertCanInstall(person,tools);
  const plannedSection=sectionOf(planned),work=workOn(actor,person,`${plannedSection==="body"?"armor":plannedSection}:${planned.facing}`,payload);
  // A partial portable shop searches for the part first (1d100).
  const {tools:used,portableShop}=await resolvePortableShop(actor,person,tools,roll);
  const dice=(await roll("2d6")).total;
  // Read again after the rolls; the update below is built from this read with no wait before it is saved.
  const {stock,index,entry}=installPlan(actor,payload.stock,designForArmor);
  assertArmorWithinRecord(actor.system);
  const result=resolvePaidModificationInstall({stock:entry,skill:characterSkill(person.system,"mechanic"),tools:used,wounded:person.system.health.value===2,dice,design:actor.system.design});
  const entrySection=sectionOf(entry);
  const log=[...foundry.utils.deepClone(actor.system.service?.log??[]),{operation:"installArmor",stockId:entry.stockId,txId:entry.txId,target:`${sectionPrefix(entrySection)}${entry.facing} ${entry.layer} armor`,mechanicId:person.id,...work,tools:used,...(portableShop?{portableShop}:{}),cost:0,appliedPoints:result.appliedPoints,success:result.success,threshold:result.threshold,total:result.total,minutes:result.minutes}];
  const update={"system.service.minutes":(actor.system.service?.minutes??0)+result.minutes,"system.service.log":log};
  if(result.success) {
    const [valueField,maxField]=ARMOR_LAYER_FIELDS[entry.layer],field=ARMOR_SECTIONS[entrySection],facing=actor.system[field][entry.facing];
    if(result.remainingStock)stock[index]=result.remainingStock;else stock.splice(index,1);
    update["system.service.armorStock"]=stock;
    update[`system.${field}.${entry.facing}.${maxField}`]=facing[maxField]+result.appliedPoints;
    // The paid points join the record of armor built and paid for, in the same write (issue #23). The cell becomes the
    // facing's new points rather than the old record plus these: a GM's correction downward stays lowered.
    update["system.installedArmor"]=armorRecordWith(actor,[[entrySection,entry.facing,entry.layer,facing[maxField]+result.appliedPoints]]);
    update[`system.${field}.${entry.facing}.${valueField}`]=facing[valueField]+result.appliedPoints;
  }
  // The log always changes, so a save that returns nothing was cancelled by a hook. Armor keeps no saved roll:
  // a retry rolls again.
  const saved=await privately("The armor installation was not saved, so it changed nothing on the vehicle",()=>actor.update(update));
  if(!saved)throw new Error("The armor installation was cancelled before it was saved, so it changed nothing on the vehicle.");
  const shop=portableShopReport(portableShop);
  if(!result.success)return `Armor installation failed (${result.total} against ${result.threshold}); ${result.minutes} service minutes${shop}. The paid armor (${entry.remainingPoints} points) stays in stock for a later installation.`;
  const left=result.remainingStock?`; ${result.remainingStock.remainingPoints} paid points remain in stock`:"";
  const report=`Installed ${result.appliedPoints} ${entry.layer} armor points on the ${sectionPossessive(entrySection)}${entry.facing}${left}; ${result.minutes} service minutes${shop}.`;
  // Saved: a refresh failure is only a warning, its reason kept to the GM's notice.
  try {await recalculate?.();}
  catch(error) {gmNotice(`Refreshing ${actor.name}'s speed and handling after an armor installation failed: ${failureText(error)}.`);return `${report} Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.`;}
  return report;
}

// A plastic armor type change (issue #23; Sacha, 2026-12-23, Classic p. 49): the whole plastic layer of the body
// or of the sidecar becomes the new type. Every check comes first (p. 49's one-type rule, nothing of that section
// in stock, the design with the new type, the mechanic, the funds). Then one funds-ledger update, keyed by the
// payment's id, saves: the section's new type and its recorded type, every facing's plastic points at 0, one paid
// stock entry per facing for all its points of the new type (marked with the change, `refit`), each facing's old
// points stored in the parts inventory with their damage, the original armor plan and the log. The points then go
// on by the ordinary armor installation; starting an encounter is refused until they are all on. A retry finds
// the type already changed and is refused. Resolved by the active GM on the one-at-a-time query queue.
export function armorTypeChangeRequest(actor,payload,stock=validatedStock(actor)) {
  const section=choice(payload.section||"body",["body","sidecar"],"armor section");
  if(section==="sidecar")assertSidecarPresent(actor);
  if(payload.layer!=="metal"&&radarProofType(payload.armorType)&&payload.armorType!==actor.system.design[section==="sidecar"?"sidecarArmorType":"armorType"])requireAllowedSource("Radar-proof armor",RADAR_PROOF_SOURCE,worldPublications());
  const original=section==="sidecar"?originalSidecarArmorPlan(actor):originalArmorPlan(actor);
  const hasBedBox=section==="body"&&hasArmoredBox(actor.system.design);
  const originalBedBox=hasBedBox?originalBedBoxArmorPlan(actor):null;
  const plan=armorTypeChangePlan({design:actor.system.design,section,layer:payload.layer||"plastic",armorType:payload.armorType,armor:actor.system[ARMOR_SECTIONS[section]],bedBoxArmor:actor.system.bedBoxArmor,items:actor.items.contents,stock,original,originalBedBox});
  return {plan,original,originalBedBox};
}

export async function changeArmorType(actor,payload,state,user,roll,designFor,recalculate) {
  const context=purchaseContext(actor,payload,state,user);
  const stock=validatedStock(actor),{plan,original,originalBedBox}=armorTypeChangeRequest(actor,payload,stock);
  const keys=changeKeys(plan.section,plan.layer),typeField=keys.design,metal=plan.layer==="metal",change=metal?"metal finish change":"armor type change";
  const proposed=designFor(undefined,{design:{[typeField]:plan.to}});
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  if(plan.facings.length)assertCanInstall(context.person,context.tools);
  const where=plan.section==="sidecar"?"sidecar ":"",label=`${where}${change} to ${plan.to} (${plan.points} points)`;
  const insufficient=`The ${change} requires $${plan.total} from the vehicle's service funds ($${plan.surcharge} retrofit surcharge).`;
  if(fundsBalance(actor.system.service)<plan.total)throw new Error(insufficient);
  const txId=nextTransactionId(),service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=(service.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));service.log??=[];
  const added=plan.quotes.map(quote=>{const sec=quote.section??plan.section;return {...createPaidModificationStock(quote),...(metal?{metalFinish:plan.to}:{}),stockId:`refit-${txId}-${sec}-${quote.facing}`,txId,refit:txId};});
  const stored=plan.facings.map(({section:sec=plan.section,facing,points,value,unit})=>storedArmorEntry({design:actor.system.design,section:sec,layer:plan.layer,facing,armorType:plan.from,points,value,unit:unit??plan.storedUnit,inventoryId:`armor-${txId}-${sec}-${facing}`}));
  service.armorStock=[...stock,...added];service.salvaged.push(...stored);
  service.log.push({operation:"changeArmorType",target:label,section:plan.section,layer:plan.layer,from:plan.from,to:plan.to,txId,mechanicId:context.person.id,cost:plan.total,retrofitCost:plan.surcharge,baseCost:plan.base,stock:added.map(entry=>entry.stockId),stored:stored.map(entry=>entry.inventoryId),success:true,minutes:0});
  const effects={[`system.design.${typeField}`]:plan.to,"system.armorTypes":{...builtArmorTypes(actor.system.design,actor.system.armorTypes),[keys.record]:plan.to},[plan.section==="sidecar"?"system.originalSidecarArmor":"system.originalArmor"]:original,...(originalBedBox?{"system.originalBedBoxArmor":originalBedBox}:{})};
  const [maxKey,valueKey]=metal?["metalMax","metal"]:["max","value"];
  for(const {section:sec=plan.section,facing}of plan.facings){const field=ARMOR_SECTIONS[sec];effects[`system.${field}.${facing}.${maxKey}`]=0;effects[`system.${field}.${facing}.${valueKey}`]=0;}
  // The old points are off, so the record holds none for those facings until the new ones are installed.
  // Every facing of the layer: the plan's facings are those with points, and each other facing has none to record.
  const zeroed=sectionFacings(actor.system.design,plan.section).map(facing=>[plan.section,facing,plan.layer,0]);
  if(plan.hasBedBox)zeroed.push(...FACINGS.map(facing=>["bedBox",facing,plan.layer,0]));
  effects["system.installedArmor"]=armorRecordWith(actor,zeroed);
  await privately(`The ${change} was not saved, so nothing was charged`,()=>applyFundsTransaction(actor,{txId,delta:plan.total?-plan.total:0,kind:"purchase",label,insufficient},{"system.service":service,...effects}));
  const head=metal?`Changed the ${plan.section==="sidecar"?"sidecar's":"vehicle's"} metal armor finish from ${plan.from} to ${plan.to}: $${plan.total} for ${plan.points} points, including $${plan.surcharge} retrofit surcharge.${plan.facings.length?" The old metal is stored in the parts inventory; the new metal is in stock, and the vehicle can't start an encounter until it is all installed.":" It carried no metal points, so nothing was stored or stocked."}`:`Changed the ${plan.section==="sidecar"?"sidecar's":"vehicle's"} plastic armor from ${plan.from} to ${plan.to}: $${plan.total} for ${plan.points} points, including $${plan.surcharge} retrofit surcharge.${plan.facings.length?" The old points are stored in the parts inventory; the new points are in stock, and the vehicle can't start an encounter until they are all installed.":" It carried no plastic points, so nothing was stored or stocked."}`;
  if(!added.length) {
    try{await recalculate?.();}catch(error){gmNotice(`Refreshing ${actor.name}'s speed and handling after a ${change} failed: ${failureText(error)}.`);return `${head} Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.`;}
    return head;
  }
  // The first batch is attempted at once, as for any armor purchase; the rest go on from the sheet.
  try {return `${head} ${await installArmor(actor,{...payload,stock:added[0].stockId},state,user,roll,(armor,sidecarArmor,bedBoxArmor)=>designFor(undefined,{armor,sidecarArmor,bedBoxArmor}),recalculate)}`;}
  catch(error) {return `${head} Installation was not completed: ${error.message} The paid armor stays in stock for a later installation.`;}
}

// One modification of the installed engine fitted or taken off (Compendium 1990 pp. 52-53; issue #28). The dice are
// rolled first, the vehicle is read again, and the design, the engine item, the log and the payment are one update.
export function engineModChangeRequest(actor,payload={}) {
  const design=actor.system.design,engine=gasEngineOf(actor.items.contents);
  if(!isGasEngine(design.plant)||!engine)throw new Error("Engine modifications are changed on an installed combustion engine.");
  if(engineRuined(engine)||engine.system.durability.value<=0)throw new Error("Repair or replace the engine before changing its modifications.");
  const mods=Array.isArray(engine.system.gas.mods)?engine.system.gas.mods:[];
  // The engine the vehicle was built with, when this is still that engine.
  const slot=originalAccessoryPlan(actor).slots?.find(entry=>entry.key.startsWith('["plant",')),named=slot?JSON.parse(slot.key):null;
  const plan=engineModChange({engine:engine.system.gas.engine,mods,mod:payload.mod,fit:payload.fit!==false&&payload.fit!=="false",original:named?.[1]===engine.system.gas.engine?named.slice(2):null});
  return {plan,engine};
}
export async function changeEngineMod(actor,payload,state,user,roll,designFor,recalculate) {
  const {person,tools}=purchaseContext(actor,payload,state,user);
  requireAllowedSource("An engine modification",GAS_SOURCE,worldPublications());
  const {plan}=engineModChangeRequest(actor,payload);
  // A modification from another book needs that book too, to be fitted.
  if(plan.fit&&engineModSource(plan.mod))requireAllowedSource(ENGINE_MOD_NAMES[plan.mod],engineModSource(plan.mod),worldPublications());
  const proposed=designFor(undefined,{design:{engineMods:plan.mods}});
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  maintenanceRequirements({skill,difficulty:plan.difficulty,tools,wounded});
  const insufficient=`To ${plan.label} costs $${plan.total} from the vehicle's service funds.`;
  if(fundsBalance(actor.system.service)<plan.total)throw new Error(insufficient);
  const work=workOn(actor,person,engineModChangeRequest(actor,payload).engine.id,payload);
  const {tools:used,portableShop}=await resolvePortableShop(actor,person,tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty:plan.difficulty,tools:used,dice:(await roll("2d6")).total,wounded});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const {plan:again,engine}=engineModChangeRequest(actor,payload);
  if(again.total!==plan.total||again.mods.join()!==plan.mods.join())throw new Error("The engine changed while the job was being rolled; nothing was changed. Try again.");
  const checked=designFor(undefined,{design:{engineMods:again.mods}});
  if(!checked.valid)throw new Error(`The vehicle changed while the job was being rolled, and the design no longer passes; nothing was changed. ${checked.errors.join(" ")}`);
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];service.minutes=(service.minutes??0)+attempt.minutes;
  const txId=nextTransactionId(),label=`Engine: ${again.label}`;
  const entry={operation:"changeEngineMod",target:label,mechanicId:person.id,...work,tools:used,...(portableShop?{portableShop}:{}),success:attempt.success,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes};
  service.log.push(attempt.success?{...entry,txId,cost:again.total,unitCost:again.base,retrofitCost:again.surcharge}:{...entry,cost:0});
  // The original engine is written into the plan before its modifications change.
  const effects=attempt.success?{"system.design.engineMods":again.mods,"system.originalAccessories":originalAccessoryPlan(actor),items:[{_id:engine.id,system:{gas:{mods:again.mods}}}]}:{};
  const saved=await privately("The engine job was not saved, so nothing was charged",()=>applyFundsTransaction(actor,{txId,delta:attempt.success?-again.total:0,kind:"purchase",label,insufficient},{"system.service":service,...effects}));
  if(!saved||saved.cancelled)throw new Error("The engine job was cancelled before it was saved, so nothing was charged.");
  const shop=portableShopReport(portableShop);
  if(!attempt.success)return `The job to ${again.label} failed (${attempt.total} against ${attempt.threshold}); ${attempt.minutes} service minutes${shop}. Nothing was charged.`;
  await recalculate();
  return `Engine: ${again.label}, for $${again.total}${again.surcharge?`, including $${again.surcharge} retrofit surcharge`:""}; ${attempt.minutes} service minutes${shop}.`;
}

// A paid change replaces the selected wheels and stores each old tire with its damage in the same ledger write.
export async function changeTireType(actor,payload,state,user,roll,designFor,recalculate) {
  const {person,tools}=purchaseContext(actor,payload,state,user);
  const plan=tireTypeChange(actor.system.design,actor.system.tires,payload);
  // Slicks are bought only where their publication is allowed; a set already fitted may always be taken off (#27, #28).
  checkTireSources(plan.spec,worldPublications());
  const proposed=designFor(undefined,{design:plan.layout});
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty:"trivial",tools,wounded:person.system.health.value===2});
  const insufficient=`The new set of ${plan.count} tires costs $${plan.total} from the vehicle's service funds.`;
  if(fundsBalance(actor.system.service)<plan.total)throw new Error(insufficient);
  const work=workOn(actor,person,"tires",payload);
  const {tools:used,portableShop}=await resolvePortableShop(actor,person,tools,roll);
  const attempt=maintenanceAttempt({skill:characterSkill(person.system,"mechanic"),difficulty:"trivial",tools:used,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const again=tireTypeChange(actor.system.design,actor.system.tires,payload);
  if(again.total!==plan.total||again.count!==plan.count)throw new Error("The vehicle's tires changed while the change was being rolled; nothing was changed. Try again.");
  const checked=designFor(undefined,{design:again.layout});
  if(!checked.valid)throw new Error(`The vehicle changed while the change was being rolled, and the design no longer passes with these tires; nothing was changed. ${checked.errors.join(" ")}`);
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=(service.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  service.log??=[];service.minutes=(service.minutes??0)+attempt.minutes;
  const label=`${again.count} ${tireLabel(again.spec.tire).toLocaleLowerCase()} tires${["steelbelt","radial","offroad","tireFireproof","slick","snowTire"].filter(key=>again.spec[key]).map(key=>`, ${{steelbelt:"steelbelted",radial:"radial",offroad:"off-road",tireFireproof:"fireproof",slick:"racing slick",snowTire:"snow"}[key]}`).join("")}`;
  const txId=nextTransactionId(),effects={};
  if(attempt.success) {
    const stored=again.removed.map(({tire,index},position)=>removedTireEntry(tire,actor.system.design,`tires-${txId}-${position}`,tireLabel(wheelSpec(actor.system.design,index).tire),index));
    service.salvaged.push(...stored);
    for(const [key,value] of Object.entries(again.layout))effects[`system.design.${key}`]=value;
    // The new set is the installed one (the tire lock, issue #23).
    effects["system.installedTires"]=again.layout;
    effects["system.tires"]=actor.system.tires.map((tire,index)=>!again.positions.includes(index)?(tire.toObject?.()??tire):({...(tire.toObject?.()??tire),value:again.unit.dp,max:again.unit.dp,missing:false,wheelLost:false,burning:false}));
    service.log.push({operation:"changeTires",target:label,txId,mechanicId:person.id,...work,tools:used,...(portableShop?{portableShop}:{}),cost:again.total,unitCost:again.unit.cost,retrofitCost:0,stored:stored.map(entry=>entry.inventoryId),success:true,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes});
  } else service.log.push({operation:"changeTires",target:label,mechanicId:person.id,...work,tools:used,...(portableShop?{portableShop}:{}),cost:0,success:false,threshold:attempt.threshold,total:attempt.total,minutes:attempt.minutes});
  const saved=await privately(`The tire change was not saved, so nothing was charged`,()=>applyFundsTransaction(actor,{txId,delta:attempt.success?-again.total:0,kind:"purchase",label,insufficient},{"system.service":service,...effects}));
  if(!saved||saved.cancelled)throw new Error("The tire change was cancelled before it was saved, so nothing was charged.");
  const shop=portableShopReport(portableShop);
  if(!attempt.success)return `Changing to ${label} failed (${attempt.total} against ${attempt.threshold}); ${attempt.minutes} service minutes${shop}. Nothing was charged.`;
  const report=`Fitted ${label} for $${again.total} ($${again.unit.cost} each, no retrofit charge); ${again.removed.length} old tire${again.removed.length===1?"":"s"} stored in the parts inventory; ${attempt.minutes} service minutes${shop}.`;
  try {await recalculate?.();}
  catch(error) {gmNotice(`Refreshing ${actor.name}'s speed and handling after a tire change failed: ${failureText(error)}.`);return `${report} Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.`;}
  return report;
}
