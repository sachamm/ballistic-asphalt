// SPDX-License-Identifier: GPL-3.0-only
import {gearWorn,divingGear,fullTank} from "../rules/aquatic-gear.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {isAvCrossbow,isFireBomb} from "../rules/dueltrack-weapons.mjs";
import {requireAllowedPreset,requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {characterUsesWeightEncumbrance,weightAdditionRefusal} from "./weight-encumbrance.mjs";
import {personalLoad,personalClip,personalLoadedPrice} from "../rules/personal-equipment.mjs";
import {grenadeFuseConfig,GRENADE_RADIO_TRIGGER_SOURCE} from "../rules/grenades.mjs";
import {RADIO_SOURCE} from "../rules/radio-control.mjs";
import {personalLauncherItem,personalLauncherClip} from "../rules/personal-grenade-launcher.mjs";
import {gyrosluggerItem} from "../rules/gyrosluggers.mjs";
import {tripodGearItem} from "../rules/personal-tripods.mjs";
import {choice} from "../rules/validation.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {armoredVestCompatible} from "../rules/personal-vests.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch,addPersonItem,removePersonItem} from "./person-update.mjs";
import {worldRuleset} from "./ruleset.mjs";
// A catalogue entry as this character would add it: allowed in the world, with its options set, and within the carried load.
export function personalPresetItem(actor,payload) {
  const preset=foundry.utils.deepClone(requireAllowedPreset(PERSONAL_PRESETS[choice(payload.preset,Object.keys(PERSONAL_PRESETS),"personal equipment")],worldPublications()));
  if(divingGear(preset))Object.assign(preset.system,fullTank(worldRuleset()));
  if(preset.system.kind==="personalGrenade"&&!isFireBomb(preset)) {
    const wantImpact=payload.impactFuse===true||payload.grenadeFuse==="impact";
    const wantRadio=payload.radioTrigger===true||payload.grenadeFuse==="radio";
    if(wantImpact&&wantRadio)throw new Error("Choose either an impact fuse or a radio trigger, not both.");
    if(wantRadio) {
      const allowed=worldPublications();
      requireAllowedSource("Radio trigger for grenade",GRENADE_RADIO_TRIGGER_SOURCE,allowed);
      requireAllowedSource("Radio detonator",RADIO_SOURCE,allowed);
    }
    const config=grenadeFuseConfig({fuse:wantRadio?"radio":wantImpact?"impact":"timer",delay:payload.grenadeDelay??1,baseCost:preset.system.cost,ruleset:worldRuleset()});
    preset.system.grenadeDelay=config.delay;preset.system.grenadeFuse=config.fuse;preset.system.cost=config.totalCost;
  }
  if(["personalBackpack","personalVest","personalPortableMedikit","personalFieldRadio","personalSwimFins","diverSled"].includes(preset.system.kind)&&payload.initialMode==="worn") {
    if(actor.items.some(item=>item.system.kind===preset.system.kind&&item.system.wearMode==="worn"))throw new Error("This profile permits one worn item of this kind.");
    if(preset.system.vestArmored&&!armoredVestCompatible(actor.system))throw new Error("An armored vest cannot be worn over heavy or impact body armor.");
    preset.system.wearMode="worn";preset.system.ge=preset.system.kind==="diverSled"?(["surface","diving"].includes(actor.system.waterExposure?.mode)?2:6):["personalBackpack","personalSwimFins"].includes(preset.system.kind)?0:3;
  }
  if(characterUsesWeightEncumbrance(actor.system)) {
    const refusal=weightAdditionRefusal(actor,preset);
    if(refusal)throw new Error(refusal);
  } else if(personalLoad([...actor.items.contents,preset],personalCarryLimit(actor.system))>personalCarryLimit(actor.system)) {
    throw new Error(`This loadout exceeds the ${personalCarryLimit(actor.system)===6?"six":5}-GE carrying limit.`);
  }
  return preset;
}
export async function personalEquipment(actor,action,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to change the loadout.");
  if(state.active)throw new Error("Change personal loadouts between encounters.");
  if(action==="recordPersonalCharge") {
    if(!user.isGM||!String(payload.note??"").trim())throw new Error("The GM records recharging with a reason after adjudicating access, time and cost.");
    const item=actor.items.get(payload.itemId),path=["personalPowerPack","tripodBattery"].includes(item?.system.kind)?"power":item?.system.personalBeam?"personalPower":null;
    if(!path)throw new Error("Choose a personal power pack, tripod battery or laser rifle.");
    if(item.system.disposable)throw new Error("A one-shot laser tube cannot be recharged. Replace it.");
    const log=[...(actor.system.campaign?.log??[]),{kind:"personalRecharge",name:item.name,note:payload.note}],full=item.system[path].max;
    // The charge and its log entry in one update of the character, read back (#35).
    await savePerson(actor,{"system.campaign.log":log,items:[itemPatch(item,{[`system.${path}.value`]:full})]},()=>item.system[path].value===full&&(actor.system.campaign?.log?.length??0)===log.length,`the recharge of ${item.name}`);return `${actor.name}: ${item.name} recharge recorded by GM: ${payload.note}.`;
  }
  if(["setupPersonalClip","buyPersonalClip"].includes(action)) {
    const weapon=actor.items.get(payload.itemId);if(weapon?.type!=="weapon"||!weapon.system.personal)throw new Error("Select a personal weapon for the spare clip.");
    // A tripod launcher shares the hand launcher's profile name, not its clips. The AV crossbow uses single bolts.
    if(tripodGearItem(weapon)&&!isAvCrossbow(weapon))throw new Error("Use the tripod magazine buttons for a weapon on a tripod.");
    // A launcher clip is priced with a full load (Classic p. 45), so every grenade is named in firing order.
    const launcher=personalLauncherItem(weapon),clip=personalClip(weapon.system.personalProfile,payload.clipType??"standard",{rounds:payload.rounds??[]});
    if(launcher&&clip.system.ammunition.value!==clip.system.ammunition.max)throw new Error(`List the clip's ${clip.system.ammunition.max} grenades in load order.`);
    if(characterUsesWeightEncumbrance(actor.system)) {
      const refusal=weightAdditionRefusal(actor,clip);
      if(refusal)throw new Error(refusal);
    } else if(personalLoad([...actor.items.contents,clip],personalCarryLimit(actor.system))>personalCarryLimit(actor.system)) {
      throw new Error(`The spare exceeds the ${personalCarryLimit(actor.system)}-GE carrying limit.`);
    }
    if(action==="buyPersonalClip")await chargeCampaign(actor,{cost:clip.system.cost,kind:"personalPurchase",name:clip.name,insufficient:`Insufficient campaign funds; loaded spare costs $${clip.system.cost}.`});
    await addPersonItem(actor,clip,action==="buyPersonalClip"?clip.system.cost:0);return `${actor.name}: ${clip.name} added${action==="buyPersonalClip"?` for $${clip.system.cost}`:" during setup"}.`;
  }
  if(action==="refillPersonal") {
    const item=actor.items.get(payload.itemId),data=item?.system,preset=PERSONAL_PRESETS[data?.personalProfile];
    if(tripodGearItem(item)&&!isAvCrossbow(item))throw new Error("Tripod weapons are loaded from their own magazines, or grenade by grenade for a launcher.");
    if(personalLauncherItem(item)||personalLauncherClip(item))throw new Error("Use the grenade launcher loading action to buy rounds in load order.");
    if(gyrosluggerItem(item))throw new Error("Use the rocket-shell loading action to load shells by type.");
    if(!data?.personal||!preset||preset.system.disposable||!data.ammunition?.max)throw new Error("Choose a reusable personal weapon or spare clip.");
    const missing=data.ammunition.max-data.ammunition.value,cost=missing*preset.system.ammoCost;
    if(missing<=0)throw new Error("This weapon or clip is already full.");
    await chargeCampaign(actor,{cost,kind:"personalAmmunition",name:item.name,insufficient:`Insufficient campaign funds; ammunition costs $${cost}.`});
    // The funds are already charged (their own keyed write), so a refused refill says so instead of reporting rounds (#35).
    const unsaved=await tryPerson(actor,{items:[itemPatch(item,{"system.ammunition.value":data.ammunition.max})]},()=>item.system.ammunition.value===data.ammunition.max);
    if(unsaved)throw new Error(`${actor.name}: $${cost} was charged, but the ${missing} rounds for ${item.name} ${unsaved.replace("could not be saved","could not be added")}. Do not buy them again: the GM adds the rounds or refunds the charge.`);
    return `${actor.name}: ${missing} rounds purchased for $${cost}.`;
  }
  if(action==="removePersonal") {
    const item=actor.items.get(payload.itemId);if(!item?.system.personal)throw new Error("Choose a personal equipment record.");
    if(item.system.attachedTo||actor.items.some(other=>other.system.attachedTo===item.id))throw new Error("Detach the bayonet before removing either equipment record.");
    if(item.system.storedIn||actor.items.some(other=>other.system.storedIn===item.id))throw new Error("Empty the backpack and retrieve this item before removing its record.");
    if(["personalBackpack","personalVest"].includes(item.system.kind)&&item.system.wearMode!=="carried")throw new Error("Carry this empty container before removing its record.");
    if(["tripodWeapon","tripodMagazine","tripodBattery","pedestrianDischarger"].includes(item.system.kind)&&item.system.wearMode!=="carried")throw new Error("Pick up this deployed tripod equipment before removing its record.");
    if(gearWorn(item,actor.system))throw new Error("Take off worn water gear before removing it.");
    if(item.id===actor.system.wornArmor)throw new Error("Remove worn armor before removing its loadout record.");
    if(item.id===actor.system.wornFireSuit)throw new Error("Take off this fire suit before removing its loadout record.");
    if(item.system.personalVision&&item.system.wearMode==="worn")throw new Error("Remove this face equipment before removing its loadout record.");
    if(item.system.kind==="personalPortableMedikit"&&item.system.wearMode==="worn")throw new Error("Take off this portable medical kit before removing its loadout record.");
    if(item.system.kind==="personalFieldRadio"&&item.system.wearMode==="worn")throw new Error("Take off this field radio before removing its loadout record.");
    if(item.system.kind==="personalSwimFins"&&item.system.wearMode==="worn")throw new Error("Remove these swim fins before removing their loadout record.");
    await removePersonItem(actor,item);return `${actor.name}: ${item.name} removed from the loadout; no sale proceeds credited.`;
  }
  const preset=personalPresetItem(actor,payload);
  const price=personalLoadedPrice(preset);
  if(action==="buyPersonal")await chargeCampaign(actor,{cost:price,kind:"personalPurchase",name:preset.name,insufficient:`Insufficient campaign funds; loaded cost is $${price}.`});
  await addPersonItem(actor,preset,action==="buyPersonal"?price:0);return `${actor.name}: ${preset.name} added${action==="buyPersonal"?` for $${price}`:" during loadout setup"}.`;
}
