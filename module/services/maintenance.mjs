// SPDX-License-Identifier: GPL-3.0-only
import {choice} from "../rules/validation.mjs";
import {maintenanceAttempt,serviceDifficulty,restoreDurability} from "../rules/maintenance.mjs";
import {FACINGS} from "../rules/construction.mjs";

export async function performService(actor,payload,state,user,roll) {
  if(!user.isGM)throw new Error("The GM resolves campaign service attempts.");
  if(state.active)throw new Error("Resolve service work between encounters.");
  const action=choice(payload.operation,["repair","juryRig","salvage"],"service operation");
  const person=game.actors.get(payload.person);
  if(person?.type!=="driver"||person.system.health.value<2)throw new Error("Choose a conscious mechanic.");
  const armor=payload.target?.startsWith("armor:");
  const side=armor?choice(payload.target.slice(6),FACINGS,"armor facing"):null;
  const item=armor?null:actor.items.get(payload.target);
  if(!armor&&!item)throw new Error("Choose an installed component or armor facing.");
  if(armor&&action!=="repair")throw new Error("Armor supports repair only.");
  const resource=armor?actor.system.armor[side]:item.system.durability;
  const difficulty=serviceDifficulty({action,type:item?.type,kind:armor?"armor":item.system.kind,repairClass:item?.system.repairClass});
  const restoration={...resource,juryRigged:item?.system.juryRigged??false,action,armor};
  if(action!=="salvage")restoreDurability({...restoration,success:false});
  const attempt=maintenanceAttempt({skill:person.system.mechanic??-1,difficulty,tools:payload.tools,dice:(await roll("2d6")).total,wounded:person.system.health.value===2});
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.minutes+=attempt.minutes;
  const entry={operation:action,target:armor?`${side} armor`:item.name,mechanicId:person.id,...attempt};
  service.log.push(entry);
  if(attempt.success) {
    if(action==="salvage") {
      const saved=item.toObject();delete saved._id;delete saved.id;
      service.salvaged.push(saved);
      await actor.deleteEmbeddedDocuments("Item",[item.id]);
    } else {
      const result=restoreDurability({...restoration,success:true});
      if(armor)await actor.update({[`system.armor.${side}.value`]:result.value});
      else await item.update({"system.durability.value":result.value,"system.juryRigged":result.juryRigged});
    }
  }
  await actor.update({"system.service":service});
  return `${entry.target}: ${action} ${attempt.success?"succeeded":"failed"}; ${attempt.total} against ${attempt.target}; ${attempt.minutes} minutes recorded.`;
}
