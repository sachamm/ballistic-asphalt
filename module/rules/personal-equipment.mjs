// SPDX-License-Identifier: GPL-3.0-only
import {attachedRifle} from "./personal-blades.mjs";
import {portableKitItem,portableKitBulk,validatePortableKits} from "./personal-gear.mjs";
import {swimFinsItem,swimFinsBulk,validateSwimFins} from "./swim-fins.mjs";
import {attachedUnderRifle,underRifleItem} from "./gyrosluggers.mjs";
import {validatePersonalStorage,containerItem,containerBulk} from "./personal-storage.mjs";
import {tripodGearItem,tripodCarryBulk,tripodMembers,tripodAmmoLoad} from "./personal-tripods.mjs";
import {pedestrianDischargerItem,pedestrianDischargerBulk} from "./pedestrian-dischargers.mjs";
import {finite,choice} from "./validation.mjs";
import {validateGrenadeRounds} from "./grenade-launcher.mjs";
import {personalLauncherClipCapacity,personalLauncherClipCost} from "./personal-grenade-launcher.mjs";
import {characterSkill} from "./characters.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {baseProfile} from "./personal-rounds.mjs";
import {isAvCrossbow,lowTechSpareSpec} from "./dueltrack-weapons.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_PFT_SPEC} from "./deluxe/combat.mjs";
export const EXTENDED_CLIPS=["smg","rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","heavyPistol","lightPistol","machinePistol","gaussRifle","gaussPistol"];
// `rounds` is the ordered load of a hand-held launcher's clip (Classic p. 45:
// $50 plus its grenades, one GE; extended, $80 and two GE); other clips are described full.
// Compendium p. 48 prices these launchers' rockets one at a time and lists no spare load to carry.
export const NO_SPARE_LOAD=Object.freeze(["portableRocketLauncher","portableMicroLauncher"]);
export const spareForProfile=profile=>profile==="linedSpear"?"speargun":profile;
export function personalClip(profile,type="standard",{rounds=[]}={}) {
  const weapon=PERSONAL_PRESETS[choice(profile,Object.keys(PERSONAL_PRESETS),"weapon profile")];
  if(NO_SPARE_LOAD.includes(profile))throw new Error("No spare load is listed for this launcher. Refill it between encounters.");
  if(profile==="portableFlamethrower")throw new Error("Refill a portable flamethrower between encounters rather than carrying spare clips.");
  if(profile==="underRifleGrenadeLauncher")throw new Error("An under-rifle grenade launcher holds one grenade loaded by hand rather than clips.");
  if(profile==="stunGun")throw new Error("A stun gun has unlimited charges and uses no spare clips.");
  if(profile==="grenadeLauncher") {
    choice(type,["standard","extended"],"clip type");
    const extended=type==="extended",max=personalLauncherClipCapacity(type),load=validateGrenadeRounds(rounds,max);
    return {name:`${extended?"Extended":"Standard"} clip: ${weapon.name}`,type:"component",img:weapon.img,flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalClip",personalProfile:profile,clipType:type,ge:extended?2:1,cost:personalLauncherClipCost(load,type),ammunition:{value:load.length,max},grenadeRounds:load,durability:{value:1,max:1}}};
  }
  if(weapon.type!=="weapon"||(!isAvCrossbow(profile)&&weapon.system.kind!=="personalWeapon")||weapon.system.personalBeam||weapon.system.personalMelee)throw new Error("This equipment does not use ammunition clips.");
  if(weapon.system.disposable)throw new Error("Replace disposable weapons rather than reloading them.");
  choice(type,["standard","extended"],"clip type");
  if(type==="extended"&&!EXTENDED_CLIPS.includes(baseProfile(profile)))throw new Error("This weapon has no extended clip in the selected profile.");
  const lowTech=lowTechSpareSpec(profile);
  if(lowTech) {
    return {name:lowTech.name,type:"component",img:weapon.img,flags:{"ballistic-asphalt":{source:structuredClone(weapon.flags["ballistic-asphalt"].source)}},system:{personal:true,kind:"personalShell",personalProfile:profile,clipType:"standard",ge:lowTech.ge,cost:lowTech.cost,ammunition:{value:1,max:1},durability:{value:1,max:1}}};
  }
  const variant=baseProfile(profile)!==profile,bazooka=profile==="bazooka",spear=profile==="speargun",shell=bazooka||spear,capacity=weapon.system.ammunition.max*(type==="extended"?2:1),cost=(shell?0:type==="extended"?80:50)+capacity*weapon.system.ammoCost;
  return {name:bazooka?"Spare bazooka shell":spear?"Spare spear":`${type==="extended"?"Extended":"Standard"} clip: ${weapon.name}`,type:"component",img:weapon.img,flags:{"ballistic-asphalt":{source:variant||spear?structuredClone(weapon.flags["ballistic-asphalt"].source):{publication:"classic-2014",page:bazooka?47:45}}},system:{personal:true,kind:shell?"personalShell":"personalClip",personalProfile:profile,clipType:type,ge:bazooka?1:spear?1/3:(baseProfile(profile)==="smg"?1:0.5)*(type==="extended"?2:1),cost,ammunition:{value:capacity,max:capacity},durability:{value:1,max:1}}};
}
export const installedClipBulk=(profile,type)=>type==="extended"?(["smg","grenadeLauncher"].includes(baseProfile(profile))?1:0.5):0;
export const personalPresetAmmoNote=system=>system.ammunition?.value>0?" loaded":system.ammunition?.max>0?" empty":"";
export const personalLoadedPrice=({system:data})=>data.cost+(data.tripodLinked?.length?tripodAmmoLoad(tripodMembers(data),{full:true}).cost:(data.ammunition?.max??0)*(data.ammoCost??0));
// 2039 Catalog Update p. 38: one derringer has no bulk; each one after the first is 1/4 GE.
export const DERRINGER_EXTRA_BULK=0.25;
// Display and swimming need the carried GE even if a switch back to Classic
// left a backpack over capacity. Keep structural and attachment checks.
export const carriedGE=(items,capacity)=>personalLoad(items,capacity,{checkBackpackGE:()=>false});
export function personalLoad(items,capacity=6,{checkBackpackGE=pack=>pack.system.wearMode!=="laidDown"}={}) {
  finite(capacity,"Carrying capacity",{min:0});
  validatePersonalStorage(items,{checkBackpackGE});validatePortableKits(items);validateSwimFins(items);for(const item of items){attachedRifle(item,items);attachedUnderRifle(item,items);}
  const derringers=items.filter(item=>item.system.personal&&!item.system.storedIn&&item.system.personalProfile==="derringer").reduce((sum,item)=>sum+finite(item.system.quantity??1,"Quantity",{min:1,integer:true}),0);
  // A bayonet attached to a rifle adds 0 GE; an under-rifle launcher adds its own GE to the host weapon (Compendium p. 48 note d).
  const total=Math.max(0,derringers-1)*DERRINGER_EXTRA_BULK+items.filter(item=>item.system.personal&&!item.system.storedIn&&(!item.system.attachedTo||underRifleItem(item))).reduce((sum,item)=>sum+(containerItem(item)?containerBulk(item):portableKitItem(item)?portableKitBulk(item.system.wearMode??"carried"):swimFinsItem(item)?swimFinsBulk(item.system.wearMode??"carried"):tripodGearItem(item)?tripodCarryBulk(item):pedestrianDischargerItem(item)?pedestrianDischargerBulk(item):item.system.fullLoad?capacity:finite(item.system.ge??0,"Equipment bulk",{min:0}))*finite(item.system.quantity??1,"Quantity",{min:1,integer:true}),0);
  return Math.round(total*1e9)/1e9;
}
export function personalGunnery(system,{ruleset=CLASSIC_RULESET}={}) {
  const level=characterSkill(system,"handgunner",{ruleset});return (level<0?-2:level)-(system.health.value===2?2:0);
}
// `antipersonnel`: the round doubles what a person on foot takes and is normal against everything else (Compendium 1990, p. 80).
// `hollowPoint`: adds +1 damage against pedestrians and tires (Compendium 1990, p. 46).
export function personalDamage(amount,{target="pedestrian",vehicleEffect="none",pointBlankStationary=false,antipersonnel=false,hollowPoint=false,profile="",ruleset=CLASSIC_RULESET}={}) {
  finite(amount,"Damage",{min:0,integer:true});choice(target,["pedestrian","tire","vehicle"],"personal weapon target");
  const effectiveVehicle=isDeluxeRuleset(ruleset)&&profile==="portableFlamethrower"?DELUXE_PFT_SPEC.vehicleDamage:vehicleEffect;
  choice(effectiveVehicle,["none","half","full"],"vehicle damage effect");
  if(target==="pedestrian")return Math.max(1,amount)*(antipersonnel?2:1)+(hollowPoint?1:0);
  if(target==="tire")return amount+(hollowPoint?1:0);
  return Math.max(pointBlankStationary?1:0,effectiveVehicle==="full"?amount:effectiveVehicle==="half"?Math.floor(amount/2):0);
}
