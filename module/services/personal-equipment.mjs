// SPDX-License-Identifier: GPL-3.0-only
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {choice} from "../rules/validation.mjs";
export async function personalEquipment(actor,action,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change the loadout.");
  if(state.active)throw new Error("Change personal loadouts between encounters.");
  if(action==="removePersonal") {
    const item=actor.items.get(payload.itemId);if(!item?.system.personal)throw new Error("Choose a personal equipment record.");
    await actor.deleteEmbeddedDocuments("Item",[item.id]);return `${actor.name}: ${item.name} removed from the loadout; no sale proceeds credited.`;
  }
  const preset=foundry.utils.deepClone(PERSONAL_PRESETS[choice(payload.preset,Object.keys(PERSONAL_PRESETS),"personal equipment")]);
  if(personalLoad([...actor.items.contents,preset])>6)throw new Error("This loadout exceeds the six-GE carrying limit.");
  const price=preset.system.cost+preset.system.ammunition.max*preset.system.ammoCost;
  if(action==="buyPersonal") {
    const funds=actor.system.campaign?.funds??0;if(funds<price)throw new Error(`Insufficient campaign funds; loaded cost is $${price}.`);
    await actor.update({"system.campaign.funds":funds-price,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalPurchase",name:preset.name,amount:-price}]});
  }
  await actor.createEmbeddedDocuments("Item",[preset]);return `${actor.name}: ${preset.name} added${action==="buyPersonal"?` for $${price}`:" during loadout setup"}.`;
}
