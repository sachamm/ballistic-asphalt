// SPDX-License-Identifier: GPL-3.0-only
import {BAYONET_RIFLES,bayonetBlade} from "../rules/personal-blades.mjs";
import {baseProfile} from "../rules/personal-rounds.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {chargeCampaign} from "./funds.mjs";
export async function attachBayonet(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change a bayonet.");
  if(state.active)throw new Error("Attach or detach bayonets between encounters.");
  const blade=actor.items.get(payload.itemId),rifle=payload.rifleId?actor.items.get(payload.rifleId):null;
  if(!blade?.system.personalMelee||!blade.system.personal||blade.system.storedIn||(blade.system.quantity??1)!==1)throw new Error("Choose an individual retrieved blade.");
  if(rifle&&!bayonetBlade(blade))throw new Error("Only a bayonet knife fits a rifle.");
  if(payload.rifleId&&(!rifle?.system.personal||!BAYONET_RIFLES.includes(baseProfile(rifle.system.personalProfile))||rifle.system.storedIn||(rifle.system.quantity??1)!==1))throw new Error("Choose an individual retrieved rifle.");
  if(rifle&&actor.items.some(item=>item.id!==blade.id&&item.system.personalMelee&&item.system.attachedTo===rifle.id))throw new Error("This rifle already has a bayonet.");
  const proposed=actor.items.map(item=>item.id===blade.id?{id:item.id,system:{...item.system,attachedTo:rifle?.id??""}}:item);
  assertCarriedLoadLegal(actor,proposed,{mode:"addition",geError:"Make room for the detached blade's one GE."});
  await blade.update({"system.attachedTo":rifle?.id??""});return `${actor.name}: ${blade.name} ${rifle?`attached to ${rifle.name}, adding no GE`:"detached, one GE"}; condition unchanged.`;
}
export async function addArmorSpikes(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to add armor spikes.");
  if(state.active)throw new Error("Modify body armor between encounters.");
  const armor=actor.items.get(payload.itemId);
  if(armor?.system.kind!=="personalArmor"||!armor.system.personal||armor.system.armorSpikes||(armor.system.quantity??1)!==1)throw new Error("Choose individual body armor without spikes.");
  if(paid)await chargeCampaign(actor,{cost:100,kind:"armorSpikes",name:armor.name,insufficient:"Armor spikes cost $100."});
  await armor.update({"system.armorSpikes":true,"system.cost":armor.system.cost+100});
  return `${actor.name}: spikes added to ${armor.name}${paid?" for $100":" during setup"}; protection and condition unchanged.`;
}
