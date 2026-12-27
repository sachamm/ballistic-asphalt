// SPDX-License-Identifier: GPL-3.0-only
import {plantItem,plantItemPrice,plantServiceRefusal} from "./second-plant.mjs";
import {fittedFeed,sharedReload} from "./shared-magazine.mjs";
// Read-side explanation for the vehicle sheet's Campaign service command.
// serviceBlocker runs the checks performService, inventoryService and
// transferInventory make before rolling or writing anything, in the same
// order and with the same leaf rules, for one mechanic/target/operation/tools
// selection. It returns the service's own refusal as `reason`. A `remedy` is
// given only where these rules compute it exactly (a funds shortfall or the
// lowest Mechanic level that may attempt the job) or a leaf rule names the step
// that clears its refusal (error.remedy); otherwise it is empty.
// The service stays authoritative; this never permits or blocks a command.
// Record admission (rules profiles) is checked by the caller before this.
import {alarmServiceRefusal} from "./anti-theft.mjs";
import {reloadRefusal,roundSelectors,ROUND_SELECTOR} from "./mixed-loads.mjs";
import {metalRepairMultiplier,sectionMetalFinish} from "./metal-finish.mjs";
import {capacitorsCounted,capacitorDamage,capacitorRepair} from "./capacitor.mjs";
import {conscious} from "./personal-effects.mjs";
import {brokenLink,isLinkKind,BROKEN_LINK_MESSAGE} from "./equipment.mjs";
import {mechanicWork,stockWorkTarget} from "./work-crew.mjs";
import {burnedWreckRefusal} from "./burned-wreck.mjs";
import {mechanicRefusal,refitRefusal} from "./refit-access.mjs";
import {facingArmorRepair,isFacingArmorTarget} from "./armor-repair.mjs";
import {isPartArmorTarget,partArmorRepair} from "./part-armor-repair.mjs";
import {choice,finite} from "./validation.mjs";
import {jobMinutes,maintenanceRequirements,serviceDifficulty,serviceVenue,restoreDurability,linkReplacement,repairPartsCost,shopRepairCost,bayFee,ARMOR_REPAIR_MULTIPLIERS} from "./maintenance.mjs";
import {FACINGS,plantPrice} from "./construction.mjs";
import {fuelTankItem,fuelTankPrice} from "./gasoline.mjs";
import {DUELTRACK,tankRepairCost} from "./engine-repair.mjs";
import {checkTireBody,fitStoredTire} from "./tire-change.mjs";
import {magazineFeeds} from "./ammunition.mjs";
import {mechanicToolChoice} from "./personal-tools.mjs";
import {portableShopCases} from "./portable-shop.mjs";
import {characterSkill} from "./characters.mjs";
import {installationProcedure} from "./purchases.mjs";
import {validateRulesContext} from "./profiles.mjs";
import {guardPositionRefusal,seatedGuard} from "./wheelguards.mjs";
import {fundsBalance,FundsRefusal} from "./funds-ledger.mjs";

export const SERVICE_OPERATIONS=Object.freeze(["repair","juryRig","salvage","reload","replaceDisposable","installPart","salvageTire","replaceTire","transferStock"]);
// Untrained (-1) is never a remedy: if it could attempt the job, so could any level.
const MECHANIC_LEVELS=[0,1,2,3];

export class Refusal extends Error {
  constructor(reason,remedy=""){super(reason);this.remedy=remedy;}
}
export const refuse=(reason,remedy="")=>{throw new Refusal(reason,remedy);};
const money=value=>Math.round(value*100)/100;
// The service's funds refusals; the remedy is the exact shortfall.
// Takes the funds record and derives its ledger balance; a malformed ledger
// gives the same refusal the service raises when it reads the balance.
export function requireFunds(record,cost,reason) {
  if(!(cost>0))return;
  let funds;try{funds=fundsBalance(record);}catch(error){if(error instanceof FundsRefusal)refuse(error.message);throw error;}
  // A shortfall below one cent rounds away; the refusal stands without a remedy.
  if(funds<cost)refuse(reason,money(cost-funds)>0?`Add $${money(cost-funds)} to this vehicle's service funds.`:"");
}
const plain=item=>item?.toObject?.()??item;

// Mirrors assertPortableShop: only the portable-shop tool choice needs a case.
export function portableShop(items,tools) {
  if(tools!=="portable")return;
  if(!portableShopCases(items).intact)refuse("This vehicle carries no working portable shop case.","Choose other tools, or carry a working portable shop case on this vehicle.");
}

// Mirrors maintenanceAttempt's requirement check. When the job is beyond this
// mechanic, the remedy names the lowest level the same table allows. A wound
// changes only the roll modifier, never whether the table allows the job, and
// level -1 can never be the answer because the current level already failed.
export function mechanicCanAttempt(mechanic,difficulty,tools) {
  const skill=characterSkill(mechanic.system,"mechanic"),wounded=mechanic.system.health.value===2;
  try{maintenanceRequirements({skill,difficulty,tools,wounded});}
  catch(error) {
    if(error?.constructor!==Error)throw error;
    const level=MECHANIC_LEVELS.find(level=>{try{maintenanceRequirements({skill:level,difficulty,tools,wounded});return true;}catch{return false;}});
    refuse(error.message,level===undefined?"":`Choose a mechanic with Mechanic +${level} or better.`);
  }
}

function transferChecks({system,target,destination,vehicleUuid,user}) {
  if(destination?.type!=="vehicle"||destination.uuid===vehicleUuid||!destination.testUserPermission?.(user,"OWNER"))refuse("Choose another owned vehicle for the inventory transfer.");
  if(!target?.startsWith("stock:"))refuse("Choose a salvaged inventory entry.");
  const salvaged=(system.service?.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  const part=salvaged.find(part=>part.inventoryId===target.slice(6));
  if(!part)refuse("The salvaged inventory entry has changed; select it again.");
  if(part.system?.kind==="tire")checkTireBody(system);
  if(part.carried)refuse("Unload the spare before transferring it.");
  validateRulesContext(part.system.rules);
}

// inventoryService repeats the tool choice and portable-shop check already
// made by performService with the same inputs, so they are not repeated here.
function inventoryChecks({operation,target,tire:tireIndex,items,system,mechanic,tools,designFor,publications}) {
  const service=system.service??{minutes:0,log:[],salvaged:[]};
  const salvaged=(service.salvaged??[]).map((part,index)=>({...part,inventoryId:part.inventoryId??`legacy-${index}`}));
  const stats=designFor(),tires=system.tires;
  let difficulty="trivial";
  if(operation==="installPart") {
    if(!target?.startsWith("stock:"))refuse("Choose a salvaged inventory entry.");
    const stock=salvaged.find(part=>part.inventoryId===target.slice(6));
    if(!stock)refuse("The salvaged inventory entry has changed; select it again.");
    validateRulesContext(stock.system.rules);
    if(stock.system.kind==="rollCage")refuse("A roll cage cannot be retrofitted from salvage.");
    if(stock.system.durability.value<=0)refuse("A destroyed salvaged part must be replaced or jury-rigged before installation.");
    if(stock.system.kind==="tire") {
      const tire=tires[finite(tireIndex,"Destination tire",{min:0,max:tires.length-1,integer:true})];
      if(tire.wheelLost)refuse("The GM must adjudicate and record wheel replacement before fitting a tire.");
      if(!tire.missing)refuse("Salvage the installed tire before replacing it.");
      checkTireBody(system);
      const wheelTires=fitStoredTire(system.design,stock,tireIndex,publications);
      const proposed=designFor(undefined,{design:{wheelTires},stock:salvaged.filter(entry=>entry!==stock)});
      if(!proposed.valid)refuse(proposed.errors.join(" "));
    } else {
      difficulty=installationProcedure(stock).difficulty;
      {const full=stock.system.kind==="wheelguard"?guardPositionRefusal(system.design,items,stock.system.guardCorner):"";if(full)refuse(full);}
      if(stock.system.kind==="plant"&&plantServiceRefusal(items))refuse(plantServiceRefusal(items));
      if(stock.system.kind==="plant"&&items.some(item=>item.system.kind==="plant"))refuse("Salvage the installed power unit first.");
      if(stock.system.kind==="plant"&&stock.system.durability.max-capacitorsCounted(stock)!==stats.plantOwnDP)refuse("The salvaged power unit does not match the design.");
      const proposed=designFor([...items.map(plain),seatedGuard(system.design,items,stock)]);
      if(!proposed.valid)refuse(proposed.errors.join(" "));
    }
  } else {
    checkTireBody(system);
    if(!target?.startsWith("tire:"))refuse("Choose a tire position.");
    const tire=tires[finite(Number(target.slice(5)),"Tire position",{min:0,max:tires.length-1,integer:true})];
    if(tire.wheelLost)refuse("The GM must adjudicate and record wheel replacement before servicing a tire.");
    if(operation==="salvageTire"&&tire.missing)refuse("This tire was already removed.");
    if(operation==="replaceTire") {
      if(!tire.missing)refuse("Salvage the installed tire before replacing it.");
      const cost=stats.wheelProfiles[tires.indexOf(tire)].cost;
      requireFunds(service,cost,`A new matching tire requires $${cost}.`);
    }
  }
  mechanicCanAttempt(mechanic,difficulty,tools);
}

function componentChecks({action,target,items,system,mechanic,tools,venue="own",publications}) {
  let partsCost=0;
  const guardTarget=target?.startsWith("guard:")?target.split(":"):null;
  if(guardTarget&&guardTarget.length!==3)refuse("Choose a wheel guard armor layer.");
  const partArmor=isPartArmorTarget(target);
  const facingArmor=isFacingArmorTarget(target)||partArmor,armor=Boolean(facingArmor||guardTarget);
  if(facingArmor&&action!=="repair")refuse("Armor supports repair only.");
  const facing=facingArmor?(partArmor?partArmorRepair(items,system.design,target):facingArmorRepair(system,target)):null;
  const itemId=guardTarget?guardTarget[1]:target;
  const item=facingArmor?null:items.find(item=>(item.id??item._id)===itemId);
  if(!armor&&!item)refuse("Choose an installed component or armor facing.");
  const guardLayer=guardTarget?choice(guardTarget[2],["plastic","metal"],"wheel guard armor layer"):null;
  if(guardTarget&&(!item||item.system.kind!=="wheelguard"||item.system.location==="cargo"))refuse("Choose installed wheel guard armor.");
  if(item?.system.guardFake&&["repair","juryRig"].includes(action))refuse("A decoy has nothing to repair; take it off and fit a new one.");
  if(item&&plantItem(item)&&action==="salvage"&&plantServiceRefusal(items))refuse(plantServiceRefusal(items));
  if(armor&&action!=="repair")refuse("Armor supports repair only.");
  const guardResource=guardLayer==="metal"?"guardMetal":"guardArmor";
  const resource=guardTarget?item.system[guardResource]:facingArmor?facing.resource:item.system.durability;
  const fundsRecord=system.service;
  const pending=(system.service?.replacements??[]).find(replacement=>replacement.itemId===(facing?.item?.id??facing?.item?._id??item?.id??item?._id));
  if(pending&&action!=="replaceDisposable")refuse("Finish the pending launcher installation first.");
  if(action==="reload"&&fittedFeed(item)){
    const cost=sharedReload(items,item);
    requireFunds(fundsRecord,cost,`Reloading requires $${cost} from the vehicle's service funds.`);
    partsCost=cost;
  }else if(action==="reload") {
    if(item.system.kind==="grenadeLauncher")refuse("Use the grenade launcher loading action to specify mixed grenade types and load order.");
    if(item.type!=="weapon"||item.system.kind==="laser"||item.system.disposable||(item.system.ammunition.max<=1&&!item.system.rocketMagazine))refuse("This weapon requires power or launcher replacement, not reloading.");
    if(item.system.durability.value<=0)refuse("The weapon is destroyed.");
    const feed=magazineFeeds(item.system).find(feed=>feed.id===(item.system.selectedMagazine??""));
    if(!feed)refuse("The selected magazine is missing.");
    const missing=feed.ammunition.max-feed.ammunition.value;
    if(!missing)refuse("The selected magazine is full.");
    const alone=reloadRefusal(item.system,feed);if(alone)refuse(alone);
    const cost=missing*finite(item.system.ammoCost,"Ammunition unit cost",{min:Number.EPSILON});
    requireFunds(fundsRecord,cost,`Reloading requires $${cost} from the vehicle's service funds.`);
    partsCost=cost;
  }
  if(action==="replaceDisposable") {
    if(item.type!=="weapon"||!item.system.disposable)refuse("Choose a disposable launcher.");
    if(item.system.ammunition.value)refuse("This launcher still contains its round.");
    const cost=pending?0:finite(item.system.cost,"Replacement cost",{min:Number.EPSILON});
    requireFunds(fundsRecord,cost,`Replacement requires $${cost} from service funds.`);
    partsCost=cost;
  }
  const job=action==="replaceDisposable"?(pending?"repair":"salvage"):action;
  const newLink=action==="repair"&&!armor&&isLinkKind(item.system.kind);
  if(!newLink&&!["salvage","reload","replaceDisposable"].includes(action)&&brokenLink(item))refuse(BROKEN_LINK_MESSAGE);
  const difficulty=serviceDifficulty({action:job,type:item?.type,kind:armor?"armor":item.system.kind,repairClass:item?.system.repairClass,tankRepair:Boolean(publications?.has?.(DUELTRACK))});
  const restoration={...resource,juryRigged:item?.system.juryRigged??false,action,armor};
  if(!newLink&&!["salvage","reload","replaceDisposable"].includes(action))restoreDurability({...restoration,success:false});
  if(newLink) {
    if((item.system.quantity??1)!==1)refuse("Split grouped components into individual records before repairing them.");
    partsCost=linkReplacement({...resource,cost:item.system.cost,broken:brokenLink(item)}).cost;
    requireFunds(fundsRecord,partsCost,`Repair parts require $${partsCost} from the vehicle's service funds.`);
  } else if(action==="repair") {
    if(item&&(item.system.quantity??1)!==1)refuse("Split grouped components into individual records before repairing them.");
    const originalCost=armor?0:plantItem(item)?plantItemPrice(item,plantPrice(system.design.plant,system.design.engineMods??[])):fuelTankItem(item)?fuelTankPrice(item):item.system.cost+(item.system.magazines?.length??0)*50+(item.system.magazineSwitch?250:0)+roundSelectors(item.system)*ROUND_SELECTOR.cost;
    const armorType=guardTarget?item.system.armorType:system.design.armorType;
    const armorMultiplier=facing?facing.multiplier:guardLayer==="metal"?metalRepairMultiplier(sectionMetalFinish(system.design,"body")):ARMOR_REPAIR_MULTIPLIERS[armorType];
    // The damage a surge capacitor did to its plant is repaired at half price (Compendium 1990 p. 51).
    const shop=venue==="shop",tank=!armor&&fuelTankItem(item);
    const cost=tank?money(tankRepairCost(originalCost)*(shop?resource.max-resource.value:1))
      :shop&&!armor?shopRepairCost({...resource,originalCost,discounted:capacitorDamage(item),share:capacitorRepair(item).share})
      :Math.round(repairPartsCost({...resource,armor,originalCost,armorMultiplier,shop}).cost*(armor?1:capacitorRepair(item).share)*100)/100;
    requireFunds(fundsRecord,cost,`Repair parts require $${cost} from the vehicle's service funds.`);
    partsCost=cost;
  }
  // A shop's repair has no roll of the owner's mechanic (Classic p. 52).
  if(venue==="shop")return;
  // resolvePortableShop repeats the portable-shop check made earlier.
  mechanicCanAttempt(mechanic,difficulty,tools);
  // A hired bay is paid for the job's time whatever the roll ($50 an hour, p. 52).
  if(venue==="bay") {
    const fee=bayFee(maintenanceRequirements({skill:characterSkill(mechanic.system,"mechanic"),difficulty,tools:"garage",wounded:mechanic.system.health.value===2}).minutes);
    requireFunds(fundsRecord,money(partsCost+fee),`The bay hire ($${fee}) and the job's parts ($${partsCost}) require $${money(partsCost+fee)} from the vehicle's service funds.`);
  }
}

// No more than three mechanics on one item at once (Classic p. 41). A saved installation only finishes, with no job.
function crewChecks({system,target,mechanic,newHour}) {
  const saved=(system.service?.salvaged??[]).find((part,index)=>`stock:${part.inventoryId??`legacy-${index}`}`===target);
  if(saved?.installing)return;
  mechanicWork(system.service?.log,{target:stockWorkTarget(system.service,target),mechanicId:mechanic.id??mechanic._id,minutes:jobMinutes(characterSkill(mechanic.system,"mechanic")),newHour});
}

// Returns null when nothing these checks cover would refuse the selection, or
// {reason, remedy}. `vehicle` is the vehicle actor, `items` its embedded items and `system` its
// system data. `mechanic` is the selected person (actor-like: type, system,
// items), `destination` the selected transfer vehicle and `designFor(items?)`
// the service's design callback. `tire` is the zero-based destination tire.
export function serviceBlocker({vehicle,user,active,operation,target,tire,tools,newHour=false,venue="own",items=[],system,mechanic,destination,vehicleUuid,designFor,publications}) {
  try{
    // The vehicle's owner or the GM asks (Sacha, 2026-12-24): the service's own check, so the two can't drift.
    const notOwner=refitRefusal(vehicle,user);if(notOwner)refuse(notOwner);
    if(active)refuse("Resolve service work between encounters.","Service resumes once the encounter ends.");
    const action=choice(operation,SERVICE_OPERATIONS,"service operation");
    const alarm=alarmServiceRefusal(system,items,action,target);
    if(alarm)refuse(alarm);
    const wreck=burnedWreckRefusal(system,action);
    if(wreck)refuse(wreck);
    if(action==="transferStock"){transferChecks({system,target,destination,vehicleUuid,user});return null;}
    venue=serviceVenue(venue,action);
    if(venue!=="shop") {
      if(mechanic?.type!=="driver"||!conscious(mechanic.system))refuse("Choose a conscious mechanic.");
      const unowned=mechanicRefusal(mechanic,user);if(unowned)refuse(unowned);
      const mechanicItems=mechanic.items?.contents??mechanic.items??[];
      // A hired bay comes with the shop's garage tools.
      tools=venue==="bay"?"garage":mechanicToolChoice(mechanicItems,tools);
      portableShop(items,tools);
      crewChecks({system,target,mechanic,newHour});
    }
    if(["installPart","salvageTire","replaceTire"].includes(action))inventoryChecks({operation:action,target,tire,items,system,mechanic,tools,designFor,publications});
    else componentChecks({action,target,items,system,mechanic,tools,venue,publications});
    return null;
  }catch(error){
    if(error instanceof Refusal)return {reason:error.message,remedy:error.remedy};
    // The leaf rules' own refusals (Error or RangeError) are the service's
    // messages too. Anything else is a malformed record, reported on send.
    if(error?.constructor===Error||error?.constructor===RangeError)return {reason:error.message,remedy:typeof error.remedy==="string"?error.remedy:""};
    throw error;
  }
}
