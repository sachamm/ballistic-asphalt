// SPDX-License-Identifier: GPL-3.0-only
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {personalLoad,personalClip,personalLoadedPrice} from "../rules/personal-equipment.mjs";
import {grenadeFuseConfig} from "../rules/grenades.mjs";
import {choice} from "../rules/validation.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {armoredVestCompatible} from "../rules/personal-vests.mjs";
export async function personalEquipment(actor,action,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change the loadout.");
  if(state.active)throw new Error("Change personal loadouts between encounters.");
  if(action==="recordPersonalCharge") {
    if(!user.isGM||!String(payload.note??"").trim())throw new Error("The GM records recharging with a reason after adjudicating access, time and cost.");
    const item=actor.items.get(payload.itemId),path=item?.system.kind==="personalPowerPack"?"power":item?.system.personalBeam?"personalPower":null;
    if(!path)throw new Error("Choose a personal power pack or beam rifle.");
    await item.update({[`system.${path}.value`]:item.system[path].max});
    await actor.update({"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalRecharge",name:item.name,note:payload.note}]});return `${actor.name}: ${item.name} recharge recorded by GM: ${payload.note}.`;
  }
  if(["setupPersonalClip","buyPersonalClip"].includes(action)) {
    const weapon=actor.items.get(payload.itemId);if(weapon?.type!=="weapon"||!weapon.system.personal)throw new Error("Select a personal weapon for the spare clip.");
    const clip=personalClip(weapon.system.personalProfile,payload.clipType??"standard");
    if(personalLoad([...actor.items.contents,clip],personalCarryLimit(actor.system))>personalCarryLimit(actor.system))throw new Error(`The spare exceeds the ${personalCarryLimit(actor.system)}-GE carrying limit.`);
    if(action==="buyPersonalClip") {
      const funds=actor.system.campaign?.funds??0;if(funds<clip.system.cost)throw new Error(`Insufficient campaign funds; loaded spare costs $${clip.system.cost}.`);
      await actor.update({"system.campaign.funds":funds-clip.system.cost,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalPurchase",name:clip.name,amount:-clip.system.cost}]});
    }
    await actor.createEmbeddedDocuments("Item",[clip]);return `${actor.name}: ${clip.name} added${action==="buyPersonalClip"?` for $${clip.system.cost}`:" during setup"}.`;
  }
  if(action==="refillPersonal") {
    const item=actor.items.get(payload.itemId),data=item?.system,preset=PERSONAL_PRESETS[data?.personalProfile];
    if(data?.kind==="personalGrenadeLauncher")throw new Error("Use the grenade launcher loading action to buy rounds in load order.");
    if(!data?.personal||!preset||preset.system.disposable||!data.ammunition?.max)throw new Error("Choose a reusable personal weapon or spare clip.");
    const missing=data.ammunition.max-data.ammunition.value,cost=missing*preset.system.ammoCost,funds=actor.system.campaign?.funds??0;
    if(missing<=0)throw new Error("This weapon or clip is already full.");if(funds<cost)throw new Error(`Insufficient campaign funds; ammunition costs $${cost}.`);
    await actor.update({"system.campaign.funds":funds-cost,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalAmmunition",name:item.name,amount:-cost}]});
    await item.update({"system.ammunition.value":data.ammunition.max});return `${actor.name}: ${missing} rounds purchased for $${cost}.`;
  }
  if(action==="removePersonal") {
    const item=actor.items.get(payload.itemId);if(!item?.system.personal)throw new Error("Choose a personal equipment record.");
    if(item.system.attachedTo||actor.items.some(other=>other.system.attachedTo===item.id))throw new Error("Detach the bayonet before removing either equipment record.");
    if(item.system.storedIn||actor.items.some(other=>other.system.storedIn===item.id))throw new Error("Empty the backpack and retrieve this item before removing its record.");
    if(["personalBackpack","personalVest"].includes(item.system.kind)&&item.system.wearMode!=="carried")throw new Error("Carry this empty container before removing its record.");
    if(["tripodWeapon","tripodMagazine"].includes(item.system.kind)&&item.system.wearMode!=="carried")throw new Error("Pick up this deployed tripod equipment before removing its record.");
    if(item.id===actor.system.wornArmor)throw new Error("Remove worn armor before removing its loadout record.");
    if(item.id===actor.system.wornFireSuit)throw new Error("Take off this fire suit before removing its loadout record.");
    if(item.system.personalVision&&item.system.wearMode==="worn")throw new Error("Remove this face equipment before removing its loadout record.");
    if(item.system.kind==="personalPortableMedikit"&&item.system.wearMode==="worn")throw new Error("Take off this portable medical kit before removing its loadout record.");
    await actor.deleteEmbeddedDocuments("Item",[item.id]);return `${actor.name}: ${item.name} removed from the loadout; no sale proceeds credited.`;
  }
  const preset=foundry.utils.deepClone(PERSONAL_PRESETS[choice(payload.preset,Object.keys(PERSONAL_PRESETS),"personal equipment")]);
  if(preset.system.kind==="personalGrenade") {const config=grenadeFuseConfig({fuse:payload.impactFuse===true?"impact":"timer",delay:payload.grenadeDelay??1,baseCost:preset.system.cost});preset.system.grenadeDelay=config.delay;preset.system.grenadeFuse=config.fuse;preset.system.cost=config.totalCost;}
  if(["personalBackpack","personalVest","personalPortableMedikit"].includes(preset.system.kind)&&payload.initialMode==="worn") {
    if(actor.items.some(item=>item.system.kind===preset.system.kind&&item.system.wearMode==="worn"))throw new Error("This profile permits one worn item of this kind.");
    if(preset.system.vestArmored&&!armoredVestCompatible(actor.system))throw new Error("An armored vest cannot be worn over heavy or impact body armor.");
    preset.system.wearMode="worn";preset.system.ge=preset.system.kind==="personalBackpack"?0:3;
  }
  if(personalLoad([...actor.items.contents,preset],personalCarryLimit(actor.system))>personalCarryLimit(actor.system))throw new Error(`This loadout exceeds the ${personalCarryLimit(actor.system)===6?"six":5}-GE carrying limit.`);
  const price=personalLoadedPrice(preset);
  if(action==="buyPersonal") {
    const funds=actor.system.campaign?.funds??0;if(funds<price)throw new Error(`Insufficient campaign funds; loaded cost is $${price}.`);
    await actor.update({"system.campaign.funds":funds-price,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalPurchase",name:preset.name,amount:-price}]});
  }
  await actor.createEmbeddedDocuments("Item",[preset]);return `${actor.name}: ${preset.name} added${action==="buyPersonal"?` for $${price}`:" during loadout setup"}.`;
}
