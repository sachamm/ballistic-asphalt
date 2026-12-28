// SPDX-License-Identifier: GPL-3.0-only
import {frozenBody} from "../rules/body-freezer.mjs";
import {plantItem,plantItemPrice,plantServiceRefusal} from "../rules/second-plant.mjs";
import {fittedFeed,sharedReload} from "../rules/shared-magazine.mjs";
import {retainedFittings} from "../rules/vehicle-mounts.mjs";
import {reloadRefusal,reloadedRounds,roundSelectors,ROUND_SELECTOR} from "../rules/mixed-loads.mjs";
import {surgeHeld} from "../rules/surge-protector.mjs";
import {metalRepairMultiplier,sectionMetalFinish} from "../rules/metal-finish.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {assertOwnedMechanic,assertRefitRequester} from "../rules/refit-access.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {jobMinutes,maintenanceAttempt,maintenanceRequirements,serviceDifficulty,serviceVenue,restoreDurability,linkReplacement,repairPartsCost,shopRepairCost,bayFee,armorRepairMultiplier} from "../rules/maintenance.mjs";
import {replaceAllArmor} from "./armor-replacement.mjs";
import {plantPrice} from "../rules/construction.mjs";
import {LASER_BATTERY,fuelTankItem,fuelTankPrice,isGasEngine} from "../rules/gasoline.mjs";
import {magazineFeeds} from "../rules/ammunition.mjs";
import {inventoryService,transferInventory} from "./inventory-service.mjs";
import {POWER_OPERATIONS,powerService} from "./power-supply.mjs";
import {capacitorDamage,capacitorRepair} from "../rules/capacitor.mjs";
import {removeSidecar} from "./sidecar-removal.mjs";
import {antiTheft,alarmServiceRefusal} from "../rules/anti-theft.mjs";
import {setFuseArming} from "./fuse-arming.mjs";
import {removeArmor} from "./armor-removal.mjs";
import {refreshHandlingEquipment} from "./equipment.mjs";
import {brokenLink,isLinkKind,BROKEN_LINK_MESSAGE} from "../rules/equipment.mjs";
import {mechanicWork} from "../rules/work-crew.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {removeEquipment} from "./wheelguards.mjs";
import {mechanicToolChoice} from "../rules/personal-tools.mjs";
import {assertPortableShop,resolvePortableShop} from "./portable-shop.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {facingArmorRepair,isFacingArmorTarget} from "../rules/armor-repair.mjs";
import {isPartArmorTarget,partArmorRepair} from "../rules/part-armor-repair.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";
import {reasonedError,gmNotice,failureText} from "./gm-notice.mjs";
import {DUELTRACK,tankRepairCost} from "../rules/engine-repair.mjs";
import {funnyCarRepairBonus} from "../rules/drag-racing.mjs";
import {repairEngineFault} from "./engine-repair.mjs";
import {worldPublications} from "./publications.mjs";
import {fillAmmoBox,fillAmmoBoxMagazines,reloadFromBox} from "./ammo-box.mjs";
import {replaceEjectionSeat} from "./escape-gear.mjs";
import {installMetalPlate,patchMetalArmor,salvageMetalPlate} from "./dueltrack-metal.mjs";
import {lowTechCampaignOn} from "./low-tech-campaign.mjs";
import {lowTechWeaponCostMultiplier} from "../rules/low-tech-campaign.mjs";
import {worldRuleset} from "./ruleset.mjs";

// What a service job is work on: a part, tire or armor facing. Armor jobs name their facing instead of a target, and an
// engine fault is work on its engine.
function serviceWorkTarget(action,payload) {
  if(["removeArmor","salvageMetalPlate","installMetalPlate","patchMetalArmor"].includes(action))
    return `${payload.section==="sidecar"||payload.section==="bedBox"?payload.section:"armor"}:${payload.facing}`;
  return payload.target;
}

export async function performService(actor,payload,state,user,roll,designFor,recalculate) {
  // Players run refit on their own cars (Sacha, 2026-12-24); the active GM's client checks, rolls and writes.
  assertRefitRequester(actor,user);
  if(state.active)throw new Error("Resolve service work between encounters.");
  // A burned-out wreck takes no service of any kind (Classic p. 52); only its stored parts can be handed over.
  const wreck=burnedWreckRefusal(actor.system,payload.operation);
  if(wreck)throw new Error(wreck);
  if(POWER_OPERATIONS.includes(payload.operation))return powerService(actor,payload,roll);
  // Rounds and hand-weapon magazines are bought into a bulk ammunition box without a mechanic (Compendium 1990 p. 88).
  if(payload.operation==="fillAmmoBox")return fillAmmoBox(actor,payload,{designFor,recalculate});
  if(payload.operation==="fillAmmoBoxMagazines")return fillAmmoBoxMagazines(actor,payload,{designFor,recalculate});
  // Compendium p. 85: $300 replaces a spent ejection seat rocket and breakaway roof panel.
  if(payload.operation==="replaceEjectionSeat"){assertSupportedRecord(actor);return replaceEjectionSeat(actor,payload);}
  const action=choice(payload.operation,["repair","juryRig","salvage","reload","replaceDisposable","installPart","salvageTire","replaceTire","transferStock","removeSidecar","removeArmor","repairFault","disarmAntiTheft","setFuseArming","reloadFromBox","replaceAllArmor","salvageMetalPlate","installMetalPlate","patchMetalArmor"],"service operation");
  const alarm=alarmServiceRefusal(actor.system,actor.items.contents,action,payload.target);
  if(alarm)throw new Error(alarm);
  if(action==="transferStock")return transferInventory(actor,payload,user);
  // A shop replaces the whole armor for its first price and a tenth (Classic p. 52): no mechanic, no roll.
  if(action==="replaceAllArmor"){assertSupportedRecord(actor);return replaceAllArmor(actor);}
  // Classic p. 52: a shop's repair needs no mechanic of the owner's; a hired bay gives the owner's mechanic its tools.
  const venue=serviceVenue(payload.venue,action),shop=venue==="shop",bay=venue==="bay";
  let person=null;
  if(shop)assertSupportedRecord(actor);
  else {
    person=game.actors.get(payload.person);
    if(person?.type!=="driver"||!conscious(person.system))throw new Error("Choose a conscious mechanic.");
    assertOwnedMechanic(person,user);
    assertSupportedRecord(actor);assertSupportedRecord(person);
    payload={...payload,tools:bay?"garage":mechanicToolChoice(person.items.contents,payload.tools)};
    assertPortableShop(actor,payload.tools);
  }
  // Inventory work names its own item; a removal already rolled only finishes its saves, so removeSidecar checks its crew.
  const inventoryJob=["installPart","salvageTire","replaceTire"].includes(action);
  // No more than three mechanics on one item at once (Classic p. 41), refused before anything is rolled.
  const crew=target=>mechanicWork(actor.system.service?.log,{target,mechanicId:person.id,minutes:jobMinutes(characterSkill(person.system,"mechanic")),newHour:payload.newHour===true});
  if(!shop&&!inventoryJob&&action!=="removeSidecar")payload={...payload,work:crew(serviceWorkTarget(action,payload))};
  if(inventoryJob)return inventoryService(actor,payload,person,roll,designFor,recalculate);
  if(action==="removeSidecar")return removeSidecar(actor,payload,person,roll,recalculate);
  if(action==="disarmAntiTheft")return disarmAntiTheft(actor,payload,person,roll);
  if(action==="setFuseArming")return setFuseArming(actor,payload,person,roll);
  if(action==="reloadFromBox")return reloadFromBox(actor,payload,person,roll,recalculate);
  if(action==="repairFault")return repairEngineFault(actor,payload,person,roll,recalculate);
  if(action==="removeArmor")return removeArmor(actor,payload,person,roll,recalculate,designFor);
  if(action==="salvageMetalPlate")return salvageMetalPlate(actor,payload,person,roll,recalculate);
  if(action==="installMetalPlate")return installMetalPlate(actor,payload,person,roll,designFor,recalculate);
  if(action==="patchMetalArmor")return patchMetalArmor(actor,payload,person,roll,recalculate);
  const guardTarget=payload.target?.startsWith("guard:")?payload.target.split(":"):null;
  if(guardTarget&&guardTarget.length!==3)throw new Error("Choose a wheel guard armor layer.");
  const partArmor=isPartArmorTarget(payload.target);
  const facingArmor=isFacingArmorTarget(payload.target)||partArmor,armor=Boolean(facingArmor||guardTarget);
  if(facingArmor&&action!=="repair")throw new Error("Armor supports repair only.");
  // Body or sidecar facing armor, plastic or metal (#275), bounded by the armor record; or the armor on a fitted part
  // (component armor, a hub, a pod or a car-top carrier, #592).
  let facing=null;
  // A refusal that names its remedy says it in the service's message too.
  const ruleset=worldRuleset();
  if(facingArmor)try{facing=partArmor?partArmorRepair(actor.items.contents,actor.system.design,payload.target):facingArmorRepair(actor.system,payload.target,{ruleset});}catch(error){if(typeof error?.remedy==="string"&&error.remedy)throw new Error(`${error.message} ${error.remedy}`);throw error;}
  const item=facingArmor?null:actor.items.get(guardTarget?guardTarget[1]:payload.target);
  if(!armor&&!item)throw new Error("Choose an installed component or armor facing.");
  // A part saved by a surge protector is only without power (Compendium 1990 p. 92): there is nothing to repair or replace.
  if(item&&surgeHeld(item))throw new Error(`${item.name} is only without power; the surge protector saved it, and it works again when a power plant does.`);
  const guardLayer=guardTarget?choice(guardTarget[2],["plastic","metal"],"wheel guard armor layer"):null;
  if(item?.system.kind==="amphibiousMod"&&actor.system.amphibious?.water&&action==="salvage")throw new Error("Retract the amphibious hull before removal.");
  if(guardTarget&&(!item||item.system.kind!=="wheelguard"||item.system.location==="cargo"))throw new Error("Choose installed wheel guard armor.");
  // A decoy shroud or hub (Compendium 1990 p. 86) is not mended, by its layer or as a part.
  if(item?.system.guardFake&&["repair","juryRig"].some(mend=>mend===action))throw new Error("A decoy has nothing to repair; take it off and fit a new one.");
  // A fired ejection seat's blown roof panel must be replaced ($300) before salvaging the seat (Compendium p. 85).
  if(item?.system.kind==="ejectionSeat"&&item.system.ejectionState?.spent===true&&action==="salvage")throw new Error("Replace the spent ejection seat rocket and breakaway roof panel ($300) before salvaging.");
  if(item&&plantItem(item)&&action==="salvage"){const refusal=plantServiceRefusal(actor.items.contents);if(refusal)throw new Error(refusal);}
  if(item&&frozenBody(item)&&action==="salvage")throw new Error(`Take the body out of ${item.name} first.`);
  if(armor&&action!=="repair")throw new Error("Armor supports repair only.");
  const guardResource=guardLayer==="metal"?"guardMetal":"guardArmor";
  const resource=guardTarget?item.system[guardResource]:facingArmor?facing.resource:item.system.durability;
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.replacements??=[];
  const funds=()=>fundsBalance(actor.system.service);
  const pending=service.replacements.find(replacement=>replacement.itemId===(facing?.item?.id??facing?.item?._id??item?.id??item?._id));
  if(pending&&action!=="replaceDisposable")throw new Error("Finish the pending launcher installation first.");
  let feed,cost=0;
  if(action==="reload"&&fittedFeed(item)){
    cost=Math.round(sharedReload(actor.items.contents,item)*lowTechWeaponCostMultiplier(item,{lowTech:lowTechCampaignOn()})*100)/100;
    if(funds()<cost)throw new Error(`Reloading requires $${cost} from the vehicle's service funds.`);
  }else if(action==="reload") {
    if(item.system.kind==="grenadeLauncher")throw new Error("Use the grenade launcher loading action to specify mixed grenade types and load order.");
    if(item.type!=="weapon"||item.system.kind==="laser"||item.system.disposable||(item.system.ammunition.max<=1&&!item.system.rocketMagazine))throw new Error("This weapon requires power or launcher replacement, not reloading.");
    if(item.system.durability.value<=0)throw new Error("The weapon is destroyed.");
    feed=magazineFeeds(item.system).find(feed=>feed.id===(item.system.selectedMagazine??""));
    if(!feed)throw new Error("The selected magazine is missing.");
    const missing=feed.ammunition.max-feed.ammunition.value;
    if(!missing)throw new Error("The selected magazine is full.");
    // Plain rounds are not put in with rounds that must stay alone (Compendium 1990 pp. 80-81).
    const alone=reloadRefusal(item.system,feed);if(alone)throw new Error(alone);
    cost=Math.round(missing*finite(item.system.ammoCost,"Ammunition unit cost",{min:Number.EPSILON})*lowTechWeaponCostMultiplier(item,{lowTech:lowTechCampaignOn()})*100)/100;
    if(cost>0&&funds()<cost)throw new Error(`Reloading requires $${cost} from the vehicle's service funds.`);
  }
  if(action==="replaceDisposable") {
    if(item.type!=="weapon"||!item.system.disposable)throw new Error("Choose a disposable launcher.");
    if(item.system.ammunition.value)throw new Error("This launcher still contains its round.");
    if(!pending)cost=Math.round(finite(item.system.cost,"Replacement cost",{min:Number.EPSILON})*lowTechWeaponCostMultiplier(item,{lowTech:lowTechCampaignOn()})*100)/100;
    if(cost>0&&funds()<cost)throw new Error(`Replacement requires $${cost} from service funds.`);
  }
  const job=action==="replaceDisposable"?(pending?"repair":"salvage"):action;
  // A link is mended by replacing it, broken or not (Classic p. 41); a broken one still cannot be jury-rigged.
  const newLink=action==="repair"&&!armor&&isLinkKind(item.system.kind);
  if(!newLink&&!["salvage","reload","replaceDisposable"].includes(action)&&brokenLink(item))throw new Error(BROKEN_LINK_MESSAGE);
  const tank=!armor&&fuelTankItem(item);
  const difficulty=serviceDifficulty({action:job,type:item?.type,kind:armor?"armor":item.system.kind,repairClass:item?.system.repairClass,tankRepair:worldPublications().has(DUELTRACK)});
  const restoration={...resource,juryRigged:item?.system.juryRigged??false,action,armor};
  if(!newLink&&!["salvage","reload","replaceDisposable"].includes(action))restoreDurability({...restoration,success:false});
  if(newLink) {
    if((item.system.quantity??1)!==1)throw new Error("Split grouped components into individual records before repairing them.");
    cost=linkReplacement({...resource,cost:item.system.cost,broken:brokenLink(item)}).cost;
    if(funds()<cost)throw new Error(`Repair parts require $${cost} from the vehicle's service funds.`);
  } else if(action==="repair") {
    if(item&&(item.system.quantity??1)!==1)throw new Error("Split grouped components into individual records before repairing them.");
    const originalCost=armor?0:plantItem(item)?plantItemPrice(item,plantPrice(actor.system.design.plant,actor.system.design.engineMods??[])):fuelTankItem(item)?fuelTankPrice(item):item.system.cost+(item.type==="weapon"?retainedFittings(item.system).cost:0)+(item.system.magazines?.length??0)*50+(item.system.magazineSwitch?250:0)+roundSelectors(item.system)*ROUND_SELECTOR.cost;
    const armorType=guardTarget?item.system.armorType:actor.system.design.armorType;
    const armorMultiplier=facing?facing.multiplier:guardLayer==="metal"?metalRepairMultiplier(sectionMetalFinish(actor.system.design,"body")):armorRepairMultiplier(armorType,{ruleset});
    // A fuel tank's point costs a tenth of the empty tank's price (Dueltrack p. 9), not the general repair price; a shop
    // charges that for every missing point.
    // The damage a surge capacitor did to its plant is repaired at half price (Compendium 1990 p. 51).
    cost=tank?Math.round(tankRepairCost(originalCost)*(shop?resource.max-resource.value:1)*100)/100
      :shop&&!armor?shopRepairCost({...resource,originalCost,discounted:capacitorDamage(item),share:capacitorRepair(item).share})
      :Math.round(repairPartsCost({...resource,armor,originalCost,armorMultiplier,armorType,shop,ruleset}).cost*(armor?1:capacitorRepair(item).share)*100)/100;
    if(cost>0&&funds()<cost)throw new Error(`Repair parts require $${cost} from the vehicle's service funds.`);
  }
  // The bay is hired for the job's time whatever the roll (p. 52: $50 an hour); its parts are paid only on a success.
  const fee=bay?bayFee(maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools:"garage",wounded:person.system.health.value===2}).minutes):0;
  // The sum is rounded to the cent, as the readiness check rounds it, so an exact balance is enough.
  const due=Math.round((cost+fee)*100)/100;
  if(fee>0&&funds()<due)throw new Error(`The bay hire ($${fee}) and the job's parts ($${cost}) require $${due} from the vehicle's service funds.`);
  const {tools,portableShop}=shop?{tools:null,portableShop:null}:await resolvePortableShop(actor,person,payload.tools,roll);
  // A shop's repair has no roll of the owner's and records none of the owner's time.
  // Compendium 1990 p. 75: a lift-body drag racer's hinged body shell grants +1 to mechanic repair rolls.
  const repairBonus=action==="repair"?funnyCarRepairBonus(actor.system.design.body):0;
  const attempt=shop?{success:true,threshold:null,total:null,minutes:0}:maintenanceAttempt({skill:characterSkill(person.system,"mechanic"),difficulty,tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2,bonus:repairBonus});
  service.minutes+=attempt.minutes;
  const entry={operation:action,stage:action==="replaceDisposable"?(pending?"install":"remove"):null,target:guardTarget?`${item.name}: ${guardLayer} armor`:facingArmor?facing.label:item.name,mechanicId:person?.id??null,...payload.work,tools,...(portableShop?{portableShop}:{}),...(venue!=="own"?{venue}:{}),...(bay?{bayFee:fee}:{}),cost:attempt.success?cost:0,...attempt};
  service.log.push(entry);
  // The service record, the payment (its keyed ledger entry) and the part's own change are one update of the vehicle, which
  // owns the part (#35): saved together or not at all. Only a salvaged part's deletion is a separate step, taken first.
  const actorEffects={},patches=[];let remove=false;
  if(attempt.success) {
    if(action==="replaceDisposable") {
      if(pending) {
        patches.push({_id:item.id,name:pending.item.name,system:pending.item.system,flags:pending.item.flags??{}});
        service.replacements=service.replacements.filter(replacement=>replacement.itemId!==item.id);
      } else {
        const spent=item.toObject();delete spent._id;delete spent.id;spent.inventoryId=`${foundry.utils.randomID()}-${service.log.length}`;service.salvaged.push(spent);
        const replacement=foundry.utils.deepClone(spent);
        Object.assign(replacement.system,{ammunition:{value:1,max:1},durability:{value:item.system.durability.max,max:item.system.durability.max},juryRigged:false,lastFired:"",sustained:0});
        if(replacement.system.rocketPod)replacement.system.rockets=6;
        service.replacements.push({itemId:item.id,name:item.name,costPaid:cost,item:replacement});
        patches.push(itemPatch(item,{"system.durability.value":0}));
      }
    } else if(action==="reload"&&fittedFeed(item)){
      patches.push(itemPatch(item,{"system.sharedMagazine.value":item.system.sharedMagazine.max}));
    } else if(action==="reload") {
      // A list of rounds (mixed loads, Compendium 1990 p. 84) is cut to the rounds that were there, so entries left
      // over from rounds already gone do not come back as the plain rounds just bought.
      const listed=feed.rounds?.length?{rounds:reloadedRounds(item.system,feed)}:{};
      if(feed.id==="")patches.push(itemPatch(item,{"system.ammunition.value":feed.ammunition.max,...(listed.rounds?{"system.rounds":listed.rounds}:{})}));
      else patches.push(itemPatch(item,{"system.magazines":item.system.magazines.map(magazine=>({...magazine,...(magazine.id===feed.id?listed:{}),ammunition:{...magazine.ammunition,value:magazine.id===feed.id?magazine.ammunition.max:magazine.ammunition.value}}))}));
    } else if(action==="salvage") {
      const saved=item.toObject();delete saved._id;delete saved.id;saved.inventoryId=`${foundry.utils.randomID()}-${service.log.length}`;
      service.salvaged.push(saved);entry.itemId=item.id;
      remove=true;
      // A beam battery takes its capacity with it (Compendium 1990 p. 83; issue #28).
      if(item.system.kind==="laserBattery"&&item.system.location!=="cargo"&&isGasEngine(actor.system.design.plant)) {
        const max=Math.max(0,(actor.system.power?.max??0)-LASER_BATTERY.powerUnits*(item.system.quantity??1));
        actorEffects["system.power.max"]=max;actorEffects["system.power.value"]=Math.min(actor.system.power?.value??0,max);
      }
    } else if(newLink) {
      // The new link works at once; one torn off with a sidecar has lost its settings and is set up again.
      patches.push(itemPatch(item,{"system.durability.value":resource.max,"system.linkBroken":false,"system.juryRigged":false}));
    } else {
      const result=restoreDurability({...restoration,success:true,shop});
      if(guardTarget)patches.push(itemPatch(item,{[`system.${guardResource}.value`]:result.value,"system.durability.value":result.value+item.system[guardLayer==="metal"?"guardArmor":"guardMetal"].value>0?1:0}));
      else if(facing?.patches)for(const {_id,...fields} of facing.patches(result.value))patches.push(itemPatch(actor.items.get(_id),fields));
      else if(armor)actorEffects[facing.path]=result.value;
      // A tank repaired to its full DP is whole again: a later loss of all its DP is a first breach (issue #28).
      else patches.push(itemPatch(item,{"system.durability.value":result.value,"system.juryRigged":result.juryRigged,...(action==="repair"&&capacitorDamage(item)?{"system.capacitor.damage":shop?0:capacitorRepair(item).left}:{}),...(tank&&action==="repair"&&result.value===resource.max&&item.system.gas?.breached===true?{"system.gas.breached":false}:{})}));
    }
  }
  const insufficient=fee>0?`The bay hire ($${fee})${attempt.success&&cost?` and the job's parts ($${cost})`:""} require $${Math.round((fee+(attempt.success?cost:0))*100)/100} from the vehicle's service funds.`
    :{reload:`Reloading requires $${cost} from the vehicle's service funds.`,replaceDisposable:`Replacement requires $${cost} from service funds.`,repair:`Repair parts require $${cost} from the vehicle's service funds.`}[action];
  const delta=Math.round(((attempt.success?-cost:0)-fee)*100)/100,name=item?.name??entry.target;
  // A salvaged part leaves the vehicle before its record is saved; a deletion that did not happen records nothing.
  // removeEquipment confirms the deletion itself and throws if the part is still installed; what could not follow it is in `notes`.
  const notes=[];
  if(remove)await removeEquipment(actor,item.id,state,{notes,refresh:false});
  const lost=reason=>`${name} was taken off ${actor.name}, but the service record could not be saved (${reason}). The part is not in the parts inventory: do not repeat the salvage; the GM adds the part by hand.${notes.length?` Also, ${notes.join("; ")}.`:""}`;
  const unsaved=reason=>`${entry.target}: the service work could not be saved (${reason}); nothing changed.`;
  let result;
  try{result=await applyFundsTransaction(actor,{delta,kind:`service-${action}`,label:entry.target,insufficient},{"system.service":service,...actorEffects,...(patches.length?{items:patches}:{})});}
  catch(error) {
    if(remove)throw Object.assign(reasonedError(error,lost),{committed:true});
    // An unconfirmed ledger entry means the one update was not saved: say that nothing changed.
    if(error?.code==="funds-unconfirmed")throw new Error(unsaved("the update was refused"),{cause:error});
    throw error;
  }
  if(result?.cancelled) {
    if(remove)throw Object.assign(new Error(lost("the update was refused")),{committed:true});
    throw new Error(unsaved("the update was refused"));
  }
  // The service is saved. Its figures are worked out from the saved record, so a refresh that fails is reported with the result
  // rather than thrown as if the service had failed (#35).
  try {
    if(attempt.success&&action==="salvage")await recalculate?.();
    await refreshHandlingEquipment(actor);
  } catch(error) {
    gmNotice(`${actor.name}: the refresh after service failed (${failureText(error)}).`);
    notes.push(`${actor.name}'s performance and handling figures could not be refreshed (the GM has the reason): the GM checks them`);
  }
  const saved=notes.length?` The service is saved, but ${[...new Set(notes)].join("; ")}.`:"";
  if(shop)return `${entry.target}: repaired in full by a shop at its price, with no roll${entry.cost?`; $${entry.cost} paid`:""}.${saved}`;
  return `${entry.target}: ${entry.stage??action} ${attempt.success?"succeeded":"failed"}; ${attempt.total} against ${attempt.threshold}; ${attempt.minutes} minutes recorded${bay?` in a hired bay with its garage tools; $${fee} bay hire`:""}${entry.cost?`; $${entry.cost} ${bay?"for parts":"paid"}`:""}${portableShopReport(portableShop)}.${saved}`;
}

// Compendium p. 87. Without the key, use the existing Very Hard job
// procedure. Save the time and any change of setting on the same vehicle.
async function disarmAntiTheft(actor,payload,person,roll) {
  const item=actor.items.get(payload.target);
  const eligible=()=>actor.items.get(payload.target)===item&&antiTheft(item)&&item.system.antiTheftArmed===true;
  if(!eligible())throw new Error("Choose an armed anti-theft system.");
  const job={skill:characterSkill(person.system,"mechanic"),wounded:person.system.health.value===2,difficulty:"veryHard"};
  maintenanceRequirements({...job,tools:payload.tools});
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({...job,tools,dice:(await roll("2d6")).total});
  if(!eligible())throw new Error("The anti-theft system changed during the attempt.");
  const service=foundry.utils.deepClone(actor.system.service??{});
  service.minutes=(service.minutes??0)+attempt.minutes;
  (service.log??=[]).push({operation:"disarmAntiTheft",target:item.name,itemId:item.id,mechanicId:person.id,...payload.work,
    tools,...(portableShop?{portableShop}:{}),cost:0,...attempt});
  const update={"system.service":service};
  if(attempt.success)update.items=[itemPatch(item,{"system.antiTheftArmed":false})];
  const saved=await applyFundsTransaction(actor,{delta:0,kind:"service-disarmAntiTheft",label:item.name},update);
  if(!saved||saved.cancelled||item.system.antiTheftArmed===attempt.success||actor.system.service.minutes!==service.minutes)
    throw new Error("The disarming attempt was not confirmed. Check the service log and the anti-theft setting.");
  return item.name+(attempt.success?" disarmed":" still armed")+" ("+attempt.total+" against "+attempt.threshold+
    "). Recorded "+attempt.minutes+" minutes"+portableShopReport(portableShop)+".";
}
