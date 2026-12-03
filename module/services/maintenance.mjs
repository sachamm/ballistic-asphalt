// SPDX-License-Identifier: GPL-3.0-only
import {choice,finite} from "../rules/validation.mjs";
import {maintenanceAttempt,serviceDifficulty,restoreDurability,repairPartsCost,ARMOR_REPAIR_MULTIPLIERS} from "../rules/maintenance.mjs";
import {FACINGS,PLANTS} from "../rules/construction.mjs";
import {magazineFeeds} from "../rules/ammunition.mjs";
import {inventoryService,transferInventory} from "./inventory-service.mjs";

export async function performService(actor,payload,state,user,roll,designFor) {
  if(!user.isGM)throw new Error("The GM resolves campaign service attempts.");
  if(state.active)throw new Error("Resolve service work between encounters.");
  const action=choice(payload.operation,["repair","juryRig","salvage","reload","replaceDisposable","installPart","salvageTire","replaceTire","transferStock"],"service operation");
  if(action==="transferStock")return transferInventory(actor,payload,user);
  const person=game.actors.get(payload.person);
  if(person?.type!=="driver"||person.system.health.value<2)throw new Error("Choose a conscious mechanic.");
  if(["installPart","salvageTire","replaceTire"].includes(action))return inventoryService(actor,payload,person,roll,designFor);
  const armor=payload.target?.startsWith("armor:");
  const side=armor?choice(payload.target.slice(6),FACINGS,"armor facing"):null;
  const item=armor?null:actor.items.get(payload.target);
  if(!armor&&!item)throw new Error("Choose an installed component or armor facing.");
  if(armor&&action!=="repair")throw new Error("Armor supports repair only.");
  const resource=armor?actor.system.armor[side]:item.system.durability;
  const service=foundry.utils.deepClone(actor.system.service??{funds:0,minutes:0,log:[],salvaged:[]});
  service.funds??=0;
  service.replacements??=[];
  const pending=service.replacements.find(replacement=>replacement.itemId===item?.id);
  if(pending&&action!=="replaceDisposable")throw new Error("Finish the pending launcher installation first.");
  let feed,cost=0;
  if(action==="reload") {
    if(item.type!=="weapon"||item.system.kind==="laser"||item.system.disposable||item.system.ammunition.max<=1)throw new Error("This weapon requires power or launcher replacement, not reloading.");
    if(item.system.durability.value<=0)throw new Error("The weapon is destroyed.");
    feed=magazineFeeds(item.system).find(feed=>feed.id===(item.system.selectedMagazine??""));
    if(!feed)throw new Error("The selected magazine is missing.");
    const missing=feed.ammunition.max-feed.ammunition.value;
    if(!missing)throw new Error("The selected magazine is full.");
    cost=missing*finite(item.system.ammoCost,"Ammunition unit cost",{min:Number.EPSILON});
    if(service.funds<cost)throw new Error(`Reloading requires $${cost} from the vehicle's service funds.`);
  }
  if(action==="replaceDisposable") {
    if(item.type!=="weapon"||!item.system.disposable)throw new Error("Choose a disposable launcher.");
    if(item.system.ammunition.value)throw new Error("This launcher still contains its round.");
    if(!pending)cost=finite(item.system.cost,"Replacement cost",{min:Number.EPSILON});
    if(service.funds<cost)throw new Error(`Replacement requires $${cost} from service funds.`);
  }
  const job=action==="replaceDisposable"?(pending?"repair":"salvage"):action;
  const difficulty=serviceDifficulty({action:job,type:item?.type,kind:armor?"armor":item.system.kind,repairClass:item?.system.repairClass});
  const restoration={...resource,juryRigged:item?.system.juryRigged??false,action,armor};
  if(!["salvage","reload","replaceDisposable"].includes(action))restoreDurability({...restoration,success:false});
  if(action==="repair") {
    if(item&&(item.system.quantity??1)!==1)throw new Error("Split grouped components into individual records before repairing them.");
    const originalCost=armor?0:item.system.kind==="plant"?PLANTS[actor.system.design.plant][0]:item.system.cost+(item.system.magazines?.length??0)*50+(item.system.magazineSwitch?250:0);
    const armorMultiplier=ARMOR_REPAIR_MULTIPLIERS[actor.system.design.armorType];
    cost=repairPartsCost({...resource,armor,originalCost,armorMultiplier}).cost;
    if(service.funds<cost)throw new Error(`Repair parts require $${cost} from the vehicle's service funds.`);
  }
  const attempt=maintenanceAttempt({skill:person.system.mechanic??-1,difficulty,tools:payload.tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
  service.minutes+=attempt.minutes;
  const entry={operation:action,stage:action==="replaceDisposable"?(pending?"install":"remove"):null,target:armor?`${side} armor`:item.name,mechanicId:person.id,cost:attempt.success?cost:0,...attempt};
  service.log.push(entry);
  if(attempt.success) {
    service.funds=Math.round((service.funds-cost)*100)/100;
    if(action==="replaceDisposable") {
      if(pending) {
        await item.update({name:pending.item.name,system:pending.item.system,flags:pending.item.flags??{}});
        service.replacements=service.replacements.filter(replacement=>replacement.itemId!==item.id);
      } else {
        const spent=item.toObject();delete spent._id;delete spent.id;spent.inventoryId=`${foundry.utils.randomID()}-${service.log.length}`;service.salvaged.push(spent);
        const replacement=foundry.utils.deepClone(spent);
        Object.assign(replacement.system,{ammunition:{value:1,max:1},durability:{value:item.system.durability.max,max:item.system.durability.max},juryRigged:false,lastFired:"",sustained:0});
        if(replacement.system.rocketPod)replacement.system.rockets=6;
        service.replacements.push({itemId:item.id,name:item.name,costPaid:cost,item:replacement});
        await item.update({"system.durability.value":0});
      }
    } else if(action==="reload") {
      if(feed.id==="")await item.update({"system.ammunition.value":feed.ammunition.max});
      else await item.update({"system.magazines":item.system.magazines.map(magazine=>({...magazine,ammunition:{...magazine.ammunition,value:magazine.id===feed.id?magazine.ammunition.max:magazine.ammunition.value}}))});
    } else if(action==="salvage") {
      const saved=item.toObject();delete saved._id;delete saved.id;saved.inventoryId=`${foundry.utils.randomID()}-${service.log.length}`;
      service.salvaged.push(saved);
      await actor.deleteEmbeddedDocuments("Item",[item.id]);
    } else {
      const result=restoreDurability({...restoration,success:true});
      if(armor)await actor.update({[`system.armor.${side}.value`]:result.value});
      else await item.update({"system.durability.value":result.value,"system.juryRigged":result.juryRigged});
    }
  }
  await actor.update({"system.service":service});
  return `${entry.target}: ${entry.stage??action} ${attempt.success?"succeeded":"failed"}; ${attempt.total} against ${attempt.threshold}; ${attempt.minutes} minutes recorded${entry.cost?`; $${entry.cost} paid`:""}.`;
}
