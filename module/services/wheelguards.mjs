// SPDX-License-Identifier: GPL-3.0-only
import {workingWheelguards,wheelguardIntercept} from "../rules/wheelguards.mjs";
import {penetrateArmor} from "../rules/combat.mjs";
import {refreshHandlingEquipment} from "./equipment.mjs";

export async function interceptWheelguard(actor,index,hit,roll) {
  const guard=workingWheelguards(actor.items.contents).find(item=>item.system.guardCorner===actor.system.tires[index].corner);
  if(!guard||!hit.wheelDamage||hit.amount===0)return {amount:hit.amount,summary:""};
  const dice=(await roll("1d6")).total;
  if(!wheelguardIntercept(actor.system.design,guard.system.guardCorner,dice))return {amount:hit.amount,summary:`shroud bypassed (${dice})`};
  const data=guard.system,result=penetrateArmor({amount:hit.amount,plastic:data.guardArmor.value,metal:data.guardMetal.value,laser:hit.laser,reflective:data.armorType.startsWith("reflective"),dice:hit.dice??[],burst:hit.burst});
  await guard.update({"system.guardArmor.value":result.plastic,"system.guardMetal.value":result.metal,"system.durability.value":result.plastic+result.metal>0?1:0});
  await refreshHandlingEquipment(actor);
  return {amount:result.remaining,summary:`shroud intercepted (${dice}), absorbed ${result.absorbed}`};
}

export async function burnWheelguards(actor) {
  const updates=actor.items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.durability.value>0).map(item=>{
    const plastic=Math.max(0,item.system.guardArmor.value-1),metal=item.system.guardMetal.value;
    return {_id:item.id,"system.guardArmor.value":plastic,"system.durability.value":plastic+metal>0?1:0};
  });
  if(updates.length)await actor.updateEmbeddedDocuments("Item",updates);
}
