// SPDX-License-Identifier: GPL-3.0-only
import {BAYONET_RIFLES} from "../rules/personal-blades.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
export async function attachBayonet(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change a bayonet.");
  if(state.active)throw new Error("Attach or detach bayonets between encounters.");
  const blade=actor.items.get(payload.itemId),rifle=payload.rifleId?actor.items.get(payload.rifleId):null;
  if(!blade?.system.personalMelee||!blade.system.personal||blade.system.storedIn||(blade.system.quantity??1)!==1)throw new Error("Choose an individual retrieved blade.");
  if(payload.rifleId&&(!rifle?.system.personal||!BAYONET_RIFLES.includes(rifle.system.personalProfile)||rifle.system.storedIn||(rifle.system.quantity??1)!==1))throw new Error("Choose an individual retrieved rifle.");
  if(rifle&&actor.items.some(item=>item.id!==blade.id&&item.system.attachedTo===rifle.id))throw new Error("This rifle already has a bayonet.");
  const proposed=actor.items.map(item=>item.id===blade.id?{id:item.id,system:{...item.system,attachedTo:rifle?.id??""}}:item),capacity=personalCarryLimit(actor.system);
  if(personalLoad(proposed,capacity)>capacity)throw new Error("Make room for the detached blade's one GE.");
  await blade.update({"system.attachedTo":rifle?.id??""});return `${actor.name}: ${blade.name} ${rifle?`attached to ${rifle.name}, adding no GE`:"detached, one GE"}; condition unchanged.`;
}
export async function addArmorSpikes(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to add armor spikes.");
  if(state.active)throw new Error("Modify body armor between encounters.");
  const armor=actor.items.get(payload.itemId);
  if(armor?.system.kind!=="personalArmor"||!armor.system.personal||armor.system.armorSpikes||(armor.system.quantity??1)!==1)throw new Error("Choose individual body armor without spikes.");
  if(paid) {
    const funds=actor.system.campaign?.funds??0;if(funds<100)throw new Error("Armor spikes cost $100.");
    await actor.update({"system.campaign.funds":funds-100,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"armorSpikes",name:armor.name,amount:-100}]});
  }
  await armor.update({"system.armorSpikes":true,"system.cost":armor.system.cost+100});
  return `${actor.name}: spikes added to ${armor.name}${paid?" for $100":" during setup"}; protection and condition unchanged.`;
}
