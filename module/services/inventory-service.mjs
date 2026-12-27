// SPDX-License-Identifier: GPL-3.0-only
import {requireCraftFit} from "../rules/craft-equipment.mjs";
import {finite} from "../rules/validation.mjs";
import {guardPositionRefusal,seatedGuard} from "../rules/wheelguards.mjs";
// A stored wheelguard goes back on its own pair of wheels, or the first at its corner that has none (issue #28).
const guardSeated=(actor,data)=>seatedGuard(actor.system.design,actor.items.contents,data);
import {jobMinutes,maintenanceAttempt} from "../rules/maintenance.mjs";
import {mechanicWork,stockWorkTarget} from "../rules/work-crew.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {MAGAZINE_HARDWARE_KINDS,fitMagazineHardware,hardwareOfKind,installationProcedure,installedPlantCharge,originalEnginePlan,sidecarFrameDesign,suspensionKitDesign,suspensionUpgradeQuote} from "../rules/purchases.mjs";
import {SIDECAR_FRAMES} from "../rules/cycles-trikes.mjs";
import {builtSidecarSide,PLASTIC_CORE} from "../rules/construction.mjs";
import {plantServiceRefusal} from "../rules/second-plant.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {capacitorsCounted} from "../rules/capacitor.mjs";
import {terrainHandling} from "../rules/conditions.mjs";
import {LINK_KINDS,installedWorking,equipmentHandling} from "../rules/equipment.mjs";
import {LASER_BATTERY,isGasEngine} from "../rules/gasoline.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop,resolvePortableShop} from "./portable-shop.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {validateRulesContext} from "../rules/profiles.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance,withoutFunds} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {inventorySaleQuote,saleVehicle} from "../rules/inventory-sale.mjs";
import {DUELTRACK} from "../rules/engine-repair.mjs";
import {worldPublications} from "./publications.mjs";
import {STORED_ARMOR_KIND} from "../rules/armor-type-change.mjs";
import {assertRefitRequester} from "../rules/refit-access.mjs";
import {installStoredArmor} from "./armor-removal.mjs";
import {REMOVAL_PENDING,refitPartIds} from "../rules/sidecar-removal.mjs";
import {tireSize,wheelSpec,wheelSpecs} from "../rules/tire-fit.mjs";
import {builtTires,checkTireBody,fitStoredTire,removedTireEntry,tireRecord} from "../rules/tire-change.mjs";
import {tireLabel} from "./design-labels.mjs";
import {armorRecord,assertArmorWithinRecord,sectionRecord} from "../rules/record-locks.mjs";
// The vehicle's armor record, or its current armor for a vehicle not yet recorded.
const installedArmorOf=actor=>actor.system.installedArmor?.recorded?foundry.utils.deepClone(actor.system.installedArmor):armorRecord(actor.system);
import {failureText,gmNotice,privately} from "./gm-notice.mjs";

// Installation and transfer each write more than one document (an embedded Item and the vehicle, or two vehicles).
// The GM resolves them one at a time (serialGM in gameplay.mjs), and each keeps one crash-recovery marker on the
// inventory entry, so a run stopped between writes is finished by running it again (docs/architecture.md, Trust
// boundary). An installation's marker is `installing` (the id its item is created under); a transfer's is
// `transfer` (its id and destination), and the destination's log entry naming that id shows the delivery.

// A purchased part's receipt: its payment's ledger entry, on this vehicle (txId) or on the vehicle that paid for it
// before a transfer (paidOn, found by UUID so an unlinked Token's vehicle counts). Parts bought before receipts carry none.
// When the paying vehicle or its entry is gone (deleted, token removed, ledger pruned), the payment as it was when the
// part was sent stands for it: paidOn.payment, or payment on a part back on the vehicle that paid for it.
async function assertPaid(actor,stock) {
  if(stock.txId==null&&stock.paidOn==null)return;
  const payer=stock.txId!=null?actor:typeof stock.paidOn?.vehicleUuid==="string"?await fromUuid(stock.paidOn.vehicleUuid):null;
  const paid=(payer?.type==="vehicle"?payer.system.service?.ledger?.[stock.txId??stock.paidOn.txId]:undefined)??(stock.txId==null?stock.paidOn.payment:stock.payment);
  if(paid?.kind!=="purchase"||paid.delta!==-stock.purchaseCost)throw new Error(`${stock.name} has no matching purchase payment in its paying vehicle's funds ledger; resolve it before installing it.`);
}

// A bought power unit names its type (system.plant; Sacha, 2026-12-23, a type change). Its installation is checked
// against the design with that type, and finishing it sets the design's type. Older entries name none: the design's.
// A combustion engine, bought or taken out, names its engine in system.gas, and is checked and fitted with its own
// modifications (issue #28).
const plantTypeOf=stock=>stock?.system?.kind!=="plant"?null:typeof stock.system.plant==="string"&&stock.system.plant?stock.system.plant:isGasEngine(stock.system.gas?.engine)?stock.system.gas.engine:null;
const plantMods=stock=>isGasEngine(plantTypeOf(stock))&&Array.isArray(stock.system.gas?.mods)?[...stock.system.gas.mods]:[];
const plantOptions=stock=>plantTypeOf(stock)?{plant:plantTypeOf(stock),design:{engineMods:plantMods(stock)}}:undefined;
// Fitting any power unit changes the design's engine and modifications, so the original combustion engine is
// written into the recorded original accessory plan first, in the same update (issue #28): it is read from the
// design as it stands before the change. A plan not yet recorded is read from the vehicle when a purchase needs it.
function originalEngineRecord(actor) {
  const plan=actor.system.originalAccessories;
  if(!plan?.recorded)return {};
  const next=originalEnginePlan(foundry.utils.deepClone(plan),actor.system.design,actor.system.originalPlant||actor.system.installedPlant||actor.system.design.plant);
  return next.slots.length===plan.slots.length?{}:{"system.originalAccessories":next};
}
// A beam battery fitted to a combustion-engined vehicle adds its capacity; one that was bought arrives charged.
function batteryFitting(actor,stock) {
  if(stock?.system?.kind!=="laserBattery"||stock.system.location==="cargo"||!isGasEngine(actor.system.design.plant))return {};
  const added=LASER_BATTERY.powerUnits*(stock.system.quantity??1),{value=0,max=0}=actor.system.power??{};
  return {"system.power.max":max+added,"system.power.value":value+(stock.purchaseCost===undefined?0:added)};
}

// A sidecar frame (issue #23) is not an item: fitting it sets the design's sidecar fields and the sidecar's live
// record, and records it as the built sidecar, all in the one update that releases its entry. An ordinary bought frame has no
// armor and nothing mounted; a sidecar taken off a cycle (sidecar-removal.mjs) brings back its armor, with its damage,
// and its mounted parts, which are created first under ids derived from the installation's saved id.
const isSidecarFrame=stock=>stock?.system?.kind==="sidecarFrame";
const FACES=["front","rear","left","right","top","underbody"];
const storedSidecarArmor=stock=>Object.fromEntries(FACES.map(face=>{const facing=stock.system.sidecarArmor?.[face]??{};return [face,{value:facing.value??0,max:facing.max??0,metal:facing.metal??0,metalMax:facing.metalMax??0}];}));
const mountedParts=stock=>Array.isArray(stock.system.mountedParts)?stock.system.mountedParts:[];
const refitParts=(stock,itemId)=>{const parts=mountedParts(stock),ids=refitPartIds(itemId,parts.length);return parts.map((part,index)=>({...foundry.utils.deepClone(part),_id:ids[index]}));};
function sidecarFitting(actor,stock) {
  const design=sidecarFrameDesign(stock);
  return {
    ...Object.fromEntries(Object.entries(design).map(([key,value])=>[`system.design.${key}`,value])),
    "system.sidecar":{attached:true,detachedSpeed:0,passengerId:"",frame:design.sidecar,side:design.sidecarSide,spaces:SIDECAR_FRAMES[design.sidecar].spaces},
    "system.sidecarArmor":storedSidecarArmor(stock),
    // Its armor material and metal finish are the sidecar's built ones (the #241 armor type lock).
    "system.armorTypes.sidecar":design.sidecarArmorType,"system.armorTypes.sidecarMetal":design.sidecarMetalFinish,
    // The paid fitting is now the built sidecar (Sacha, 2026-12-23).
    "system.originalConstruction.sidecarRecorded":true,"system.originalConstruction.sidecar":design.sidecar,"system.originalConstruction.sidecarSuspension":design.sidecarSuspension,
    "system.originalConstruction.sidecarSideRecorded":true,"system.originalConstruction.sidecarSide":builtSidecarSide(design),
    // Its armor (none for a bought frame, the stored points for a refit) is what is built and paid for.
    "system.installedArmor":{...installedArmorOf(actor),sidecar:sectionRecord(storedSidecarArmor(stock))},
    // A cycle built without a sidecar had no original fitting; recording that keeps a bought frame from being taken
    // for one later (build and encounter start record an unrecorded sidecar as original).
    ...(actor.system.originalSidecarArmor?.recorded?{}:{"system.originalSidecarArmor":{recorded:true,origin:"none-original",frame:"",armorType:"",facings:Object.fromEntries(FACES.map(face=>[face,{plastic:0,metal:0}]))}})
  };
}
// A cycle or sidecar suspension kit (issue #23; Sacha's 2026-12-23 house rule) is not an item either: fitting it sets
// the design's suspension and the built-construction record together, in the update that releases its entry.
const isSuspensionKit=stock=>stock?.system?.kind==="suspensionKit";
const isDesignFitting=stock=>isSidecarFrame(stock)||isSuspensionKit(stock);
function suspensionFitting(stock) {
  const [[field,value]]=Object.entries(suspensionKitDesign(stock));
  return {[`system.design.${field}`]:value,[`system.originalConstruction.${field}`]:value};
}
// The design a stored part is checked against before it is bought or installed.
export function proposedInstallDesign(actor,stock,designFor) {
  if(isSidecarFrame(stock)) {
    // Its mounted parts not yet created (a rerun finds the ones it made) are checked with it.
    const made=stock.installing?refitParts(stock,stock.installing.itemId):mountedParts(stock);
    const parts=made.filter(part=>!part._id||!actor.items.get(part._id));
    return designFor([...actor.items.contents.map(item=>item.toObject()),...parts],{design:sidecarFrameDesign(stock),sidecarAttached:true,sidecarArmor:storedSidecarArmor(stock)});
  }
  if(isSuspensionKit(stock))return designFor(undefined,{design:suspensionKitDesign(stock)});
  return designFor([...actor.items.contents.map(item=>item.toObject()),guardSeated(actor,stock)],plantOptions(stock));
}

// The item an inventory entry becomes, without its inventory bookkeeping.
function installedItem(stock) {
  const data=foundry.utils.deepClone(stock);
  for(const key of ["_id","id","inventoryId","originActorUuid","purchaseCost","txId","paidOn","payment","installing","transfer","arrivesCharged"])delete data[key];
  if(data.system.kind==="plant")delete data.system.plant;
  if(["damageSensor","deadmanSwitch"].includes(data.system.kind))Object.assign(data.system,{watchTarget:"",linkMembers:[]});
  if(data.system.kind==="bumperTrigger")Object.assign(data.system,{linkMembers:[],triggerArmed:false});
  if(data.system.kind==="antiTheft")Object.assign(data.system,{linkMembers:[],antiTheftArmed:false});
  if(data.system.kind==="laserWeb")data.system.webDeployments=[];
  if(data.system.kind==="laserWeb"||data.system.kind==="gunnerResponse"||data.system.kind==="radarLink"||LINK_KINDS.includes(data.system.kind))Object.assign(data.system,{linkMembers:[],linkAimedWeapon:""});
  return data;
}

// Finishes a saved successful installation: creates its item under the saved id unless it exists, then releases the
// entry. Running it again after a stop neither rolls again nor makes a second item. A bought power unit's full charge
// (Sacha, 2026-12-23) is saved with the release, as a value rather than an addition, so a rerun sets it only once.
// Magazine hardware (Classic p. 57) is fitted to the weapon it was bought for: the feed takes the saved id, so a
// rerun finds it already fitted; a selector is a flag, set once.
const isHardware=stock=>MAGAZINE_HARDWARE_KINDS.includes(stock?.system?.kind);
const hardwareWeapon=(actor,stock)=>actor.items.get(stock.system.weaponId);
function hardwareFitted(actor,stock) {
  const data=hardwareWeapon(actor,stock)?.system;
  return hardwareOfKind(stock.system.kind)==="selector"?data?.magazineSwitch===true:Boolean(data?.magazines?.some(feed=>feed?.id===stock.installing.itemId));
}
const installedAlready=(actor,stock)=>isDesignFitting(stock)?false:isHardware(stock)?hardwareFitted(actor,stock):Boolean(actor.items.get(stock.installing.itemId));

async function completeInstallation(actor,inventoryId,recalculate,stats) {
  const salvaged=foundry.utils.deepClone(actor.system.service?.salvaged??[]),index=salvaged.findIndex(part=>part?.inventoryId===inventoryId),stock=salvaged[index];
  const itemId=stock.installing.itemId,again="its successful roll is saved: install it again to finish, without another roll";
  if(isHardware(stock)) {
    if(!hardwareFitted(actor,stock)) {
      const weapon=hardwareWeapon(actor,stock),data=fitMagazineHardware(weapon,hardwareOfKind(stock.system.kind),itemId);
      const fields=hardwareOfKind(stock.system.kind)==="selector"?{"system.magazineSwitch":true}:{"system.magazines":data.magazines,"system.durability.value":data.durability.value,"system.durability.max":data.durability.max};
      await privately(`${stock.name} was not fitted; ${again}`,()=>weapon.update(fields));
      if(!hardwareFitted(actor,stock))throw new Error(`${stock.name} was not fitted (the weapon update was cancelled); ${again}.`);
    }
  } else if(isSidecarFrame(stock)) {
    const parts=refitParts(stock,itemId).filter(part=>!actor.items.get(part._id));
    if(parts.length) {
      const created=await privately(`${stock.name}: its mounted parts were not created; ${again}`,()=>actor.createEmbeddedDocuments("Item",parts,{keepId:true}));
      if(parts.some(part=>!created?.some(item=>item?.id===part._id)))throw new Error(`${stock.name}: its mounted parts were not created (their creation was cancelled); ${again}.`);
    }
  } else if(!isSuspensionKit(stock)&&!actor.items.get(itemId)) {
    const created=await privately(`${stock.name} was not created; ${again}`,()=>actor.createEmbeddedDocuments("Item",[{...guardSeated(actor,installedItem(stock)),_id:itemId}],{keepId:true}));
    if(!created?.some(item=>item?.id===itemId))throw new Error(`${stock.name} was not created (its creation was cancelled); ${again}.`);
  }
  salvaged.splice(index,1);
  const charge=installedPlantCharge(stock,stats?.powerCapacity),plantType=plantTypeOf(stock);
  // An engine that replaces an electric plant leaves no power units: the electric plant's went with it, and no beam
  // battery can have been fitted beside it yet (issue #28).
  const electricToGas=isGasEngine(plantType??"")&&!isGasEngine(actor.system.design.plant);
  // The new type is saved with the release, so the design, the charge and the entry change together.
  const release={"system.service.salvaged":salvaged,...(charge===null?{}:{"system.power.value":charge,"system.power.max":charge}),...(electricToGas?{"system.power.value":0,"system.power.max":0}:{}),...batteryFitting(actor,stock),...(plantType?{...originalEngineRecord(actor),"system.design.engineMods":plantMods(stock),"system.design.plant":plantType,"system.installedPlant":plantType,"system.originalPlant":actor.system.originalPlant||actor.system.installedPlant||actor.system.design.plant}:{}),...(isSidecarFrame(stock)?sidecarFitting(actor,stock):{}),...(isSuspensionKit(stock)?suspensionFitting(stock):{})};
  const released=await privately(isDesignFitting(stock)?`${stock.name} was not fitted; ${again}`:`${stock.name} was installed, but its inventory entry was not released; install it again to finish`,()=>actor.update(release));
  if(!released)throw new Error(isDesignFitting(stock)?`${stock.name} was not fitted (the update was cancelled); ${again}.`:`${stock.name} was installed, but releasing its inventory entry was cancelled. Install it again to finish.`);
  const charged=charge===null?"":` The new power unit is fully charged (${charge} power units).`;
  // Saved: a refresh failure is only a warning, its reason kept to the GM's notice.
  try{await recalculate?.();}
  catch(error){gmNotice(`Refreshing ${actor.name}'s speed and handling after installing ${stock.name} failed: ${failureText(error)}.`);return `${charged} Refreshing speed and handling failed (the GM has the reason); refresh the vehicle before play.`;}
  return charged;
}

// Whether a stored part can be installed on the vehicle as it is now.
async function assertInstallable(actor,stock,stats,designFor) {
  requireCraftFit(stock,actor.system.design,worldPublications());
  validateRulesContext(stock.system.rules);
  if(isSidecarFrame(stock)) {
    if(!String(actor.system.design.body??"").startsWith("cycle"))throw new Error(`${stock.name} fits only a cycle.`);
    if(actor.system.design.sidecar)throw new Error(`This cycle already has a sidecar; ${stock.name} can be fitted once it is removed.`);
    // The last sidecar's parts may still be on the cycle.
    if((actor.system.service?.salvaged??[]).some(entry=>entry?.removing))throw new Error(`Finish the last sidecar's removal (run Remove sidecar again) before fitting ${stock.name}.`);
    const proposed=proposedInstallDesign(actor,stock,designFor);
    if(!proposed.valid)throw new Error(proposed.errors.join(" "));
    return assertPaid(actor,stock);
  }
  if(isSuspensionKit(stock)) {
    // Still a change this vehicle can take (the quote's checks), with the design passing on the new suspension.
    const quote=suspensionUpgradeQuote({design:actor.system.design,target:stock.system.suspensionTarget,suspension:stock.system.suspension,sidecarAttached:actor.system.sidecar?.attached!==false});
    // A kit is priced for the frame it was bought for, so it fits only a frame of that cost (a transfer may move it).
    if(stock.system.frameCost!==undefined&&stock.system.frameCost!==quote.frameCost)throw new Error(`${stock.name} was bought for a $${stock.system.frameCost} frame and does not fit this $${quote.frameCost} frame.`);
    const proposed=proposedInstallDesign(actor,stock,designFor);
    if(!proposed.valid)throw new Error(proposed.errors.join(" "));
    return assertPaid(actor,stock);
  }
  if(stock.system.kind==="rollCage")throw new Error("A roll cage cannot be retrofitted from salvage.");
  // Stored armor goes back on through its own installation (installStoredArmor), never as an item.
  if(stock.system.kind===STORED_ARMOR_KIND)throw new Error("Stored armor goes back on as armor points; install it from the parts inventory.");
  if(stock.system.durability.value<=0)throw new Error("A destroyed salvaged part must be replaced or jury-rigged before installation.");
  if(stock.system.kind==="tire")return;
  if(stock.system.onSidecar&&(!actor.system.design.sidecar||actor.system.sidecar?.attached===false))throw new Error(`${stock.name} is for the sidecar, which is detached or gone; install it once the sidecar is attached.`);
  {const full=stock.system.kind==="wheelguard"?guardPositionRefusal(actor.system.design,actor.items.contents,stock.system.guardCorner):"";if(full)throw new Error(full);}
  if(stock.system.kind==="plant"&&plantServiceRefusal(actor.items.contents))throw new Error(plantServiceRefusal(actor.items.contents));
  if(stock.system.kind==="plant"&&actor.items.some(item=>item.system.kind==="plant"))throw new Error("Salvage the installed power unit first.");
  if(stock.system.kind==="plant"&&stock.system.durability.max-capacitorsCounted(stock)!==stats.plantOwnDP)throw new Error("The salvaged power unit does not match the design.");
  if(isHardware(stock)) {
    const weapon=hardwareWeapon(actor,stock);
    if(!weapon)throw new Error(`The weapon ${stock.name} was bought for is no longer on this vehicle; remove this entry.`);
    const data=fitMagazineHardware(weapon,hardwareOfKind(stock.system.kind),stock.installing?.itemId??"install-check");
    const proposed=designFor(actor.items.contents.map(item=>item.id===weapon.id?{...item.toObject(),system:data}:item.toObject()));
    if(!proposed.valid)throw new Error(proposed.errors.join(" "));
    return assertPaid(actor,stock);
  }
  const proposed=proposedInstallDesign(actor,stock,designFor);
  if(!proposed.valid)throw new Error(proposed.errors.join(" "));
  await assertPaid(actor,stock);
}

// A saved successful roll is finished only if the part still fits the vehicle as it is now (another part may have
// taken its place meanwhile); otherwise it stops for the GM. Once its item exists, only the release is left.
async function resumeInstallation(actor,stock,stats,designFor,recalculate) {
  if(!installedAlready(actor,stock)) {
    try{
      // An item created by this run and then salvaged (its id logged) is not created again.
      if((actor.system.service?.log??[]).some(record=>record?.operation==="salvage"&&record.success&&record.itemId===stock.installing.itemId))throw new Error("Its item was already created and later salvaged; remove this entry instead of installing it again");
      await assertInstallable(actor,stock,stats,designFor);
    }
    catch(error) {
      gmNotice(`${actor.name}: the saved installation of ${stock.name} can't be finished: ${failureText(error)}. Resolve it (for example, remove the entry or the conflicting part) before installing again.`);
      throw Object.assign(new Error(`${stock.name}: its saved installation can't be finished: ${failureText(error)}.`),{publicMessage:`${stock.name}: its saved installation can't be finished (the GM has the reason).`,cause:error});
    }
  }
  return `${stock.name}: installation finished from its saved successful roll.${await completeInstallation(actor,stock.inventoryId,recalculate,stats)}`;
}

export async function inventoryService(actor,payload,person,roll,designFor,recalculate) {
  assertSupportedRecord(actor);assertSupportedRecord(person);
  payload={...payload,tools:mechanicToolChoice(person.items.contents,payload.tools)};
  assertPortableShop(actor,payload.tools);
  const operation=payload.operation,skill=characterSkill(person.system,"mechanic");
  // No more than three mechanics on one part or tire at once (Classic p. 41). A saved roll that only finishes has no job.
  const waiting=(actor.system.service?.salvaged??[]).find((part,position)=>`stock:${part.inventoryId??`legacy-${position}`}`===payload.target);
  if(!waiting?.installing)payload.work=mechanicWork(actor.system.service?.log,{target:stockWorkTarget(actor.system.service,payload.target),mechanicId:person.id,minutes:jobMinutes(skill),newHour:payload.newHour===true});
  // Tire service fits the installed tire type, so an edited design's tires are refused first (the tire lock, #23).
  if(actor.system.initialized)builtTires(actor.system.design,actor.system.installedTires);
  // Nor does any service start from armor typed in over its record (the armor record, #23).
  assertArmorWithinRecord(actor.system);
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.salvaged=service.salvaged.map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  let stats=designFor();const tires=foundry.utils.deepClone(actor.system.tires);
  let fittedDesign=actor.system.design;
  let stock,index,tire,cost=0,difficulty="trivial";
  if(operation==="installPart") {
    if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
    index=service.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6));
    if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
    stock=service.salvaged[index];
    // A power unit of another type is checked, charged and installed with that type's values.
    if(plantTypeOf(stock))stats=designFor(undefined,plantOptions(stock));
    if(stock.transfer)throw new Error(`${stock.name} is being transferred to another vehicle; transfer it again to finish before installing it.`);
    if(stock.removing)throw new Error(REMOVAL_PENDING(stock));
    // Stored armor points go back on the facing they came from (issue #23; Sacha, 2026-12-24).
    if(stock.system?.kind===STORED_ARMOR_KIND)return installStoredArmor(actor,payload,person,roll,designFor,recalculate);
    if(stock.installing)return resumeInstallation(actor,stock,stats,designFor,recalculate);
    await assertInstallable(actor,stock,stats,designFor);
    if(stock.system.kind==="tire") {
      const target=finite(payload.tire,"Destination tire",{min:0,max:tires.length-1,integer:true});tire=tires[target];
      if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before fitting a tire.");
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      checkTireBody(actor.system);
      const wheelTires=fitStoredTire(actor.system.design,stock,target,worldPublications());
      fittedDesign={...actor.system.design,wheelTires};
      stats=designFor(undefined,{design:{wheelTires},stock:service.salvaged.filter(entry=>entry!==stock)});
      if(!stats.valid)throw new Error(stats.errors.join(" "));
    }
    // Classic p. 41: installing a part uses the same roll as repairing it.
    else difficulty=installationProcedure(stock).difficulty;
  } else {
    checkTireBody(actor.system);
    if(!payload.target?.startsWith("tire:"))throw new Error("Choose a tire position.");
    index=finite(Number(payload.target.slice(5)),"Tire position",{min:0,max:tires.length-1,integer:true});tire=tires[index];
    if(tire.wheelLost)throw new Error("The GM must adjudicate and record wheel replacement before servicing a tire.");
    if(operation==="salvageTire"&&tire.missing)throw new Error("This tire was already removed.");
    if(operation==="replaceTire") {
      if(!tire.missing)throw new Error("Salvage the installed tire before replacing it.");
      cost=stats.wheelProfiles[index].cost;if(fundsBalance(actor.system.service)<cost)throw new Error(`A new matching tire requires $${cost}.`);
    }
  }
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty,tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
  service.minutes+=attempt.minutes;
  service.log.push({operation,target:stock?.name??tire.label,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),cost:attempt.success?cost:0,...attempt});
  // The service record, tire changes and payment are one actor update with the
  // keyed ledger entry. Only a new tire is paid, and it has no item effect. A
  // part's successful roll is saved as its entry's installing marker first.
  const actorEffects={};let itemId=null;
  if(attempt.success) {
    if(operation==="salvageTire") {
      service.salvaged.push(removedTireEntry(tire,fittedDesign,foundry.utils.randomID()+"-"+service.log.length,tireLabel(wheelSpec(fittedDesign,index).tire),index));
      tire.value=0;tire.missing=true;tire.burning=false;
    } else if(operation==="replaceTire") {tire.value=tire.max=stats.wheelProfiles[index].dp;tire.missing=false;tire.burning=false;}
    else {
      if(stock.system.kind==="tire") {tire.value=stock.system.durability.value;tire.max=stock.system.durability.max;tire.missing=false;tire.burning=false;service.salvaged.splice(index,1);
        actorEffects["system.design.wheelTires"]=fittedDesign.wheelTires;
        actorEffects["system.installedTires"]={...tireRecord(fittedDesign),wheelTires:fittedDesign.wheelTires};
      }
      else {itemId=foundry.utils.randomID(16);service.salvaged[index]={...stock,installing:{itemId}};}
    }
    if(tire) {
      const activeSuspension=installedWorking(actor.items.contents,"activeSuspension");
      const handlingClass=stats.handlingClass-tireCondition(tires,{activeSuspension,plasticCore:wheelSpecs(fittedDesign).map(spec=>spec.tire===PLASTIC_CORE)}).penalty+terrainHandling(fittedDesign,actor.system.conditions);
      Object.assign(actorEffects,{"system.equipmentHandling":equipmentHandling(actor.items.contents,actor.system.conditions,actor.system.speed,fittedDesign),"system.activeSuspension":activeSuspension,"system.tires":tires,"system.handlingClass":handlingClass,"system.handling":Math.max(-6,handlingClass),"system.turnState.driverPenalty":0});
    }
  }
  const label=stock?.name??tire.label;
  const saved=await privately(`${label}: the ${operation} attempt was not saved, so it changed nothing`,()=>applyFundsTransaction(actor,{delta:attempt.success?-cost:0,kind:`service-${operation}`,label,insufficient:`A new matching tire requires $${cost}.`},{"system.service":service,...actorEffects}));
  if(!saved||saved.cancelled)throw new Error(`${label}: the ${operation} attempt was cancelled before it was saved, so it changed nothing.`);
  const report=`${label}: ${operation} ${attempt.success?"succeeded":"failed"}; ${attempt.minutes} service minutes${portableShopReport(portableShop)}.`;
  if(attempt.success&&stock?.system.kind==="tire")await recalculate?.();
  if(!itemId)return report;
  return report+await completeInstallation(actor,stock.inventoryId,recalculate,stats);
}

// The part as the destination receives it: without the transfer marker, its origin kept, and a purchase receipt
// pointing back to the paying vehicle (restored when the part returns there).
function sentPart(entry,source,destination) {
  const part=foundry.utils.deepClone(entry);delete part.transfer;
  if(part.system?.kind==="tire"&&part.tireSpec)part.tireSpec.size??=tireSize(source.system.design.body);
  part.originActorUuid??=source.uuid;
  if(part.txId!=null){const paid=source.system.service?.ledger?.[part.txId];part.paidOn={vehicleUuid:source.uuid,txId:part.txId,payment:paid?{kind:paid.kind,delta:paid.delta,label:paid.label,at:paid.at}:part.payment??null};delete part.txId;delete part.payment;}
  // Back on the paying vehicle, the receipt is local again and keeps the payment copy.
  if(part.paidOn?.vehicleUuid===destination.uuid){part.txId=part.paidOn.txId;if(part.paidOn.payment)part.payment=part.paidOn.payment;delete part.paidOn;}
  return part;
}
const serviceCopy=actor=>{const service=withoutFunds(foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]}));service.salvaged.forEach((part,index)=>{part.inventoryId??=`legacy-${index}`;});return service;};

// Three writes: mark the source entry (the marker), deliver to the destination with a log entry naming the transfer,
// release the source entry. Transferring the marked entry again resumes at the first step not yet saved.
export async function transferInventory(actor,payload,user) {
  // A marked entry resumes toward the destination its marker names.
  const source=serviceCopy(actor),index=payload.target?.startsWith("stock:")?source.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6)):-1;
  const entry=source.salvaged[index],resuming=entry?.transfer;
  const destination=await fromUuid(resuming?.destinationUuid??payload.destinationUuid);
  // A missing destination may have received the part and passed it on, so the marker stays until the GM clears it.
  if(resuming&&!destination) {
    gmNotice(`${actor.name}: ${entry.name} is marked for a transfer to ${resuming.destinationUuid}, which no longer exists. Check where the part went (it may have been delivered and moved on), then clear the stuck transfer if it should stay here.`);
    throw Object.assign(new Error(`${entry.name}: its transfer's destination no longer exists; the GM must check it and clear the stuck transfer.`),{publicMessage:`${entry.name}: its transfer can't be finished (the GM has the reason).`});
  }
  if(destination?.type!=="vehicle"||destination.uuid===actor.uuid||!destination.testUserPermission(user,"OWNER"))throw new Error("Choose another owned vehicle for the inventory transfer.");
  assertSupportedRecord(actor);assertSupportedRecord(destination);
  if(!payload.target?.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
  if(resuming&&payload.destinationUuid&&payload.destinationUuid!==resuming.destinationUuid)throw new Error(`${entry.name} is already being transferred to ${destination.name}; transfer it there to finish.`);
  if(entry.system?.kind==="tire")checkTireBody(actor.system);
  if(entry.carried)throw new Error("Unload the spare before transferring it.");
  if(entry.installing)throw new Error(`${entry.name} has a saved installation; install it again to finish before transferring it.`);
  if(entry.removing)throw new Error(REMOVAL_PENDING(entry));
  if(isHardware(entry))throw new Error(`${entry.name} was bought for a weapon on this vehicle; install it here or remove the entry.`);
  validateRulesContext(entry.system.rules);
  const transferId=resuming?.id??foundry.utils.randomID(16);
  if(!resuming) {
    source.salvaged[index]={...entry,transfer:{id:transferId,destinationUuid:destination.uuid}};
    const marked=await privately(`The transfer of ${entry.name} was not started, so nothing moved`,()=>actor.update({"system.service":source}));
    if(!marked)throw new Error(`The transfer of ${entry.name} was cancelled before it started, so nothing moved.`);
  }
  const target=serviceCopy(destination);
  let delivered=target.log.find(record=>record?.operation==="transferIn"&&record.transferId===transferId);
  if(!delivered) {
    const part=sentPart(entry,actor,destination);
    let key=part.inventoryId;
    for(let suffix=0;target.salvaged.some(other=>other.inventoryId===key);suffix++)key=`${foundry.utils.randomID()}-${target.log.length}-${suffix}`;
    part.inventoryId=key;
    delivered={operation:"transferIn",success:true,minutes:0,transferId,inventoryId:key,target:part.name,sourceUuid:actor.uuid};
    target.salvaged.push(part);target.log.push(delivered);
    const again=`it stays marked for this transfer here: transfer it again to finish`;
    const saved=await privately(`${entry.name} was not delivered to ${destination.name}; ${again}`,()=>destination.update({"system.service":target}));
    if(!saved)throw new Error(`Delivering ${entry.name} to ${destination.name} was cancelled; ${again}.`);
  }
  source.salvaged.splice(index,1);
  source.log.push({operation:"transferOut",success:true,minutes:0,transferId,target:entry.name,destinationUuid:destination.uuid,part:{...sentPart(entry,actor,destination),inventoryId:delivered.inventoryId}});
  const released=await privately(`${entry.name} was delivered to ${destination.name}, but its entry here was not released; transfer it again to finish`,()=>actor.update({"system.service":source}));
  if(!released)throw new Error(`${entry.name} was delivered to ${destination.name}, but releasing its entry here was cancelled. Transfer it again to finish.`);
  return `${entry.name}: transferred from ${actor.name} to ${destination.name}.`;
}

// GM only: removes a transfer marker on purpose, after the GM has checked where the part went. Refused once the
// destination shows the delivery, which transferring again finishes.
export async function clearStuckTransfer(actor,payload,user) {
  if(!user.isGM)throw new Error("Only the GM clears a stuck transfer.");
  assertSupportedRecord(actor);
  const source=serviceCopy(actor),index=payload.target?.startsWith("stock:")?source.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6)):-1,entry=source.salvaged[index];
  if(!entry?.transfer)throw new Error("This inventory entry has no transfer to clear.");
  const {transfer,...kept}=entry,destination=await fromUuid(transfer.destinationUuid);
  if((destination?.system?.service?.log??[]).some(record=>record?.operation==="transferIn"&&record.transferId===transfer.id))throw new Error(`${entry.name} was already delivered to ${destination.name}; transfer it again to finish instead.`);
  source.salvaged[index]=kept;source.log.push({operation:"clearTransfer",success:true,minutes:0,transferId:transfer.id,target:entry.name,destinationUuid:transfer.destinationUuid});
  const saved=await privately(`The stuck transfer of ${entry.name} was not cleared`,()=>actor.update({"system.service":source}));
  if(!saved)throw new Error(`Clearing the stuck transfer of ${entry.name} was cancelled.`);
  return `${entry.name}: stuck transfer cleared; the part stays in ${actor.name}'s parts inventory.`;
}

export async function carrySpare(actor,payload,state,user,designFor,refresh) {
  assertRefitRequester(actor,user);
  if(actor?.type!=="vehicle")throw new Error("Choose a vehicle to carry a spare.");
  assertSupportedRecord(actor);
  if(!actor.system.initialized||state.active)throw new Error("Load or unload spares between encounters on a built vehicle.");
  const {salvaged}=serviceCopy(actor),entry=salvaged.find(part=>part.inventoryId===payload.stock);
  if(entry?.system?.kind!=="tire"||entry.installing||entry.transfer||entry.removing)throw new Error("Choose an available stored tire.");
  validateRulesContext(entry.system.rules);
  if(typeof payload.carry!=="boolean"||Boolean(entry.carried)===payload.carry)throw new Error("The spare's location changed. Check the inventory.");
  // A spare aboard a burned-out wreck burned with it (Classic p. 52), and none is loaded onto one.
  const wreck=burnedWreckRefusal(actor.system,"refit");
  if(wreck)throw new Error(wreck);
  checkTireBody(actor.system);
  builtTires(actor.system.design,actor.system.installedTires);
  entry.carried=payload.carry;
  if(entry.tireSpec)entry.tireSpec.size??=tireSize(actor.system.design.body);
  const stats=designFor(actor,undefined,{stock:salvaged});
  if(entry.carried&&!stats.valid)throw new Error(stats.errors.join(" "));
  const saved=await actor.update({"system.service.salvaged":salvaged});
  if(!saved||actor.system.service.salvaged.find(part=>part.inventoryId===entry.inventoryId)?.carried!==payload.carry)throw new Error("The spare's location could not be confirmed.");
  await refresh(actor);
  return entry.name+(entry.carried?" loaded as cargo (one space).":" returned to storage.");
}

// The vehicle's owner or the GM, between encounters: sells one inventory entry for half its salvage value, its list price
// less the shop price of its repair (Classic p. 52; inventorySaleQuote). The credit's ledger entry, the entry's removal and the sale's log record are one actor
// update, so the sale is its own idempotency marker: once saved, the entry is gone and a repeat is refused. Entries
// being installed or transferred are refused. Resolved on the GM query queue, one command at a time.
export async function sellInventory(actor,payload,state,user) {
  // The vehicle's owner sells from its inventory too (Sacha, 2026-12-24); the GM's client prices and pays the sale.
  assertRefitRequester(actor,user);
  if(actor?.type!=="vehicle")throw new Error("Choose a vehicle to sell from its parts inventory.");
  if(state?.active)throw new Error("Sell parts between encounters.");
  if(!actor.system.initialized)throw new Error("Complete the original design before selling parts from its inventory.");
  assertSupportedRecord(actor);
  if(typeof payload.target!=="string"||!payload.target.startsWith("stock:"))throw new Error("Choose a salvaged inventory entry.");
  const source=serviceCopy(actor),index=source.salvaged.findIndex(part=>part.inventoryId===payload.target.slice(6));
  if(index<0)throw new Error("The salvaged inventory entry has changed; select it again.");
  const entry=source.salvaged[index];
  const {listPrice,condition,repairCost,salvageValue,price,lines}=inventorySaleQuote(entry,saleVehicle(actor,{tankRepair:worldPublications().has(DUELTRACK)}));
  // A stored sidecar sells as the sum of its frame, armor and mounted parts; each line is logged.
  const worth=({listPrice,repairCost})=>repairCost===null?"nothing, as it is destroyed":repairCost?`$${listPrice} list price less $${repairCost} repair`:`$${listPrice} list price`;
  const lineText=line=>`${line.label} $${line.price} (half of ${worth(line)}${line.condition.rated?`, ${line.condition.value}/${line.condition.max} ${line.unit}`:""})`;
  const conditionText=lines?`combined: ${lines.map(lineText).join("; ")}`:condition.rated?`${condition.value}/${condition.max} DP`:"no DP rating";
  const txId=nextTransactionId();
  source.salvaged.splice(index,1);
  source.log.push({operation:"sale",success:true,minutes:0,target:entry.name,inventoryId:entry.inventoryId,txId,listPrice,repairCost,salvageValue,condition:conditionText,...(lines?{lines}:{}),amount:price,part:entry});
  const result=await privately(`The sale of ${entry.name} was not saved, so nothing was credited`,()=>applyFundsTransaction(actor,{txId,delta:price,kind:"sale",label:entry.name},{"system.service.salvaged":source.salvaged,"system.service.log":source.log}));
  if(result?.cancelled)throw new Error(`The sale of ${entry.name} was cancelled; nothing was credited.`);
  if(lines)return `${actor.name}: sold ${entry.name} for $${price}, half of each piece's list price less its repair: ${lines.map(lineText).join("; ")}; service funds $${result.after}.`;
  return `${actor.name}: sold ${entry.name} for $${price} (half of ${worth({listPrice,repairCost})}${condition.rated?`, at ${condition.value}/${condition.max} DP`:", no DP rating"}); service funds $${result.after}.`;
}
