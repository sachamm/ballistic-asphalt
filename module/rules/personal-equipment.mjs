// SPDX-License-Identifier: GPL-3.0-only
import {attachedRifle} from "./personal-blades.mjs";
import {portableKitItem,portableKitBulk,validatePortableKits} from "./personal-gear.mjs";
import {validatePersonalStorage,containerItem,containerBulk} from "./personal-storage.mjs";
import {tripodItem,tripodMagazineItem,tripodCarryBulk} from "./personal-tripods.mjs";
import {finite,choice} from "./validation.mjs";
import {validateGrenadeRounds} from "./grenade-launcher.mjs";
import {PERSONAL_LAUNCHER_CAPACITY,personalLauncherClipCost} from "./personal-grenade-launcher.mjs";
import {characterSkill} from "./characters.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {baseProfile} from "./personal-rounds.mjs";
export const EXTENDED_CLIPS=["smg","rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","heavyPistol","lightPistol","machinePistol","gaussRifle","gaussPistol"];
// `rounds` is the ordered load of a hand-held launcher's clip (Classic p. 45:
// $50 plus its grenades, one GE); other clips are described full.
// Compendium p. 48 prices these launchers' rockets one at a time and lists no spare load to carry.
export const NO_SPARE_LOAD=Object.freeze(["portableRocketLauncher","portableMicroLauncher"]);
export function personalClip(profile,type="standard",{rounds=[]}={}) {
  const weapon=PERSONAL_PRESETS[choice(profile,Object.keys(PERSONAL_PRESETS),"weapon profile")];
  if(NO_SPARE_LOAD.includes(profile))throw new Error("No spare load is listed for this launcher. Refill it between encounters.");
  if(profile==="grenadeLauncher") {
    // p. 45 gives an extended launcher clip a bulk but leaves launchers off the
    // list of weapons that have one, so it is not offered (issue #16).
    if(choice(type,["standard","extended"],"clip type")==="extended")throw new Error("This weapon has no extended clip in the selected profile.");
    const load=validateGrenadeRounds(rounds,PERSONAL_LAUNCHER_CAPACITY);
    return {name:`Standard clip: ${weapon.name}`,type:"component",img:weapon.img,flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalClip",personalProfile:profile,clipType:type,ge:1,cost:personalLauncherClipCost(load),ammunition:{value:load.length,max:PERSONAL_LAUNCHER_CAPACITY},grenadeRounds:load,durability:{value:1,max:1}}};
  }
  if(weapon.type!=="weapon"||weapon.system.kind!=="personalWeapon"||weapon.system.personalBeam||weapon.system.personalMelee)throw new Error("This equipment does not use ammunition clips.");
  if(weapon.system.disposable)throw new Error("Replace disposable weapons rather than reloading them.");
  choice(type,["standard","extended"],"clip type");
  if(type==="extended"&&!EXTENDED_CLIPS.includes(baseProfile(profile)))throw new Error("This weapon has no extended clip in the selected profile.");
  const variant=baseProfile(profile)!==profile,shell=profile==="bazooka",capacity=weapon.system.ammunition.max*(type==="extended"?2:1),cost=(shell?0:type==="extended"?80:50)+capacity*weapon.system.ammoCost;
  return {name:shell?"Spare three-die anti-armor shell":`${type==="extended"?"Extended":"Standard"} clip: ${weapon.name}`,type:"component",img:weapon.img,flags:{"ballistic-asphalt":{source:variant?structuredClone(weapon.flags["ballistic-asphalt"].source):{publication:"classic-2014",page:shell?47:45}}},system:{personal:true,kind:shell?"personalShell":"personalClip",personalProfile:profile,clipType:type,ge:shell?1:(baseProfile(profile)==="smg"?1:0.5)*(type==="extended"?2:1),cost,ammunition:{value:capacity,max:capacity},durability:{value:1,max:1}}};
}
export const installedClipBulk=(profile,type)=>type==="extended"?(baseProfile(profile)==="smg"?1:0.5):0;
export const personalPresetAmmoNote=system=>system.ammunition?.value>0?" loaded":system.ammunition?.max>0?" empty":"";
export const personalLoadedPrice=preset=>preset.system.cost+(preset.system.ammunition?.max??0)*(preset.system.ammoCost??0);
// 2039 Catalog Update p. 38: one derringer has no bulk; each one after the first is 1/4 GE.
export const DERRINGER_EXTRA_BULK=0.25;
export function personalLoad(items,capacity=6) {
  finite(capacity,"Carrying capacity",{min:0});
  validatePersonalStorage(items);validatePortableKits(items);for(const item of items)attachedRifle(item,items);
  const derringers=items.filter(item=>item.system.personal&&!item.system.storedIn&&item.system.personalProfile==="derringer").reduce((sum,item)=>sum+finite(item.system.quantity??1,"Quantity",{min:1,integer:true}),0);
  return Math.max(0,derringers-1)*DERRINGER_EXTRA_BULK+items.filter(item=>item.system.personal&&!item.system.storedIn&&!item.system.attachedTo).reduce((sum,item)=>sum+(containerItem(item)?containerBulk(item):portableKitItem(item)?portableKitBulk(item.system.wearMode??"carried"):tripodItem(item)||tripodMagazineItem(item)?tripodCarryBulk(item):item.system.fullLoad?capacity:finite(item.system.ge??0,"Equipment bulk",{min:0}))*finite(item.system.quantity??1,"Quantity",{min:1,integer:true}),0);
}
export function personalGunnery(system) {
  const level=characterSkill(system,"handgunner");return (level<0?-2:level)-(system.health.value===2?2:0);
}
// `antipersonnel`: the round doubles what a person on foot takes and is normal against everything else (Compendium 1990, p. 80).
export function personalDamage(amount,{target="pedestrian",vehicleEffect="none",pointBlankStationary=false,antipersonnel=false}={}) {
  finite(amount,"Damage",{min:0,integer:true});choice(target,["pedestrian","tire","vehicle"],"personal weapon target");
  choice(vehicleEffect,["none","half","full"],"vehicle damage effect");
  if(target==="pedestrian")return Math.max(1,amount)*(antipersonnel?2:1);
  if(target==="tire")return amount;
  return Math.max(pointBlankStationary?1:0,vehicleEffect==="full"?amount:vehicleEffect==="half"?Math.floor(amount/2):0);
}
