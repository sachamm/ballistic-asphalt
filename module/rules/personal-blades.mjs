// SPDX-License-Identifier: GPL-3.0-only
import {choice,die,finite} from "./validation.mjs";
import {characterSkill} from "./characters.mjs";
import {martialArts} from "./melee.mjs";
import {baseProfile} from "./personal-rounds.mjs";
import {underRifleItem} from "./gyrosluggers.mjs";
export const BAYONET_RIFLES=["rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","laserRifle","gaussRifle"];
export function attachedRifle(blade,items) {
  if(!blade.system.attachedTo||underRifleItem(blade))return null;
  const rifle=items.find(item=>item.id===blade.system.attachedTo);
  const duplicate=items.some(item=>item!==blade&&!(item.id&&blade.id&&item.id===blade.id)&&bayonetBlade(item)&&item.system?.attachedTo===blade.system.attachedTo);
  if(!bayonetBlade(blade)||blade.system.storedIn||(blade.system.quantity??1)!==1||!rifle?.system.personal||!BAYONET_RIFLES.includes(baseProfile(rifle.system.personalProfile))||rifle.system.attachedTo||(rifle.system.quantity??1)!==1||duplicate)throw new Error("Repair the invalid bayonet attachment before using this loadout.");
  return rifle;
}
export function bladeAvailable(blade,items) {
  const rifle=attachedRifle(blade,items);
  return !blade.system.storedIn&&blade.system.durability.value>0&&(!rifle||!rifle.system.storedIn&&rifle.system.durability.value>0);
}
// Hand-to-hand weapons whose entry gives them more than numbers (Catalog from Hell 1992, p. 133): the axe and the
// hatchet also damage vehicles, and the chain saw breaks when its to-hit roll is a natural 2.
export const MELEE_TRAITS=Object.freeze({axe:Object.freeze({vehicle:true}),hatchet:Object.freeze({vehicle:true}),chainsaw:Object.freeze({breaksOn:2})});
const traits=item=>MELEE_TRAITS[item?.system?.personalProfile]??{};
export const bladeStrikesVehicles=item=>traits(item).vehicle===true;
export const bladeBreaksOn=item=>traits(item).breaksOn??null;
// Only the knife sold as a bayonet fits a rifle. A vest's knife slot is decided in personal-storage.mjs.
// The bat, the two chains and the pike are Dueltrack's (1986, p. 16).
export const HAND_TO_HAND_ONLY=Object.freeze(["axe","hatchet","chainsaw","knife","machete","spear","sword","compendiumSword","bat","heavyChain","cycleChain","pike"]);
export const bayonetBlade=item=>Boolean(item?.system?.personalMelee)&&!HAND_TO_HAND_ONLY.includes(item.system.personalProfile);
export const bladeReachSquares=item=>item?.system?.personalProfile==="pike"?2:1;
// Every blade damages people and tires (Classic p. 47; Catalog from Hell p. 133). Vehicle armor takes damage only
// from the ones whose entry says vehicles.
export function bladeTargetAllowed(targetType,blade=null) {
  const target=choice(targetType,["pedestrian","vehicle","tire"],"blade target");
  return target!=="vehicle"||bladeStrikesVehicles(blade);
}
export function bladeSkillModifier(system,{includeWound=true,useBladeSkill=false}={}) {
  const martialToHit=martialArts(characterSkill(system,"martialArts")).toHit;
  const woundPenalty=includeWound&&system?.health?.value===2?-2:0;
  if(useBladeSkill) {
    const bladeLevel=characterSkill(system,"blade");
    if(bladeLevel>=0)return {martialToHit,blade:bladeLevel,handgunner:0,woundPenalty,total:martialToHit+bladeLevel+woundPenalty};
  }
  const handgunnerLevel=characterSkill(system,"handgunner");
  const handgunner=handgunnerLevel<0?-2:handgunnerLevel;
  return {martialToHit,handgunner,woundPenalty,total:martialToHit+handgunner+woundPenalty};
}
// One die with the weapon's own modifier ("1d6-2" for the bayonet knife). A person hit takes at least 1 (Classic
// p. 45), with Martial Arts and armor spikes added; a tire or vehicle armor takes the bare result, which can be 0.
export function bladeDamage(roll,{martialDamage=0,armorSpikes=false,formula="1d6-2",object=false}={}) {
  die(roll);finite(martialDamage,"Martial damage",{min:0,integer:true});
  const match=/^1d6([+-]\d{1,2})?$/.exec(formula);
  if(!match)throw new Error("A hand-to-hand weapon's damage is one die with a fixed modifier.");
  const base=roll+Number(match[1]??0);
  return object?Math.max(0,base):Math.max(1,base+martialDamage+(armorSpikes?1:0));
}
