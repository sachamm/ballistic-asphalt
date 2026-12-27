// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell pp. 48–49, 52–53. The mount and weapon keep their
// ordinary facing so penetrating fire uses the vehicle's existing plate.
import {accessoryPrice,emptyFeeds} from "./combat-accessories.mjs";
import {DROPPED_KINDS} from "./equipment.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {catalogueKey,roundWeapon} from "./mixed-loads.mjs";
import {isNapalmField} from "./napalm-mines.mjs";
import {isBackHalf,bodyFacings} from "./armor-locations.mjs";
import {magazineFeeds} from "./ammunition.mjs";

export const MOUNT_BOOK="catalog-from-hell-1992";
export const SIDE_POSITIONS=["left","right","rear"];
export const PROTECTED_STORAGE={publication:MOUNT_BOOK,page:52,military:true,cost:300};
export const volatileRound=data=>data.explosive||isNapalmField({kind:data.kind,load:data.fieldLoad});
export const inBody=data=>!data.personal&&!data.onSidecar&&!data.podSide&&!data.pintle&&!data.discharger&&data.location!=="cargo"&&(data.quantity??1)===1;
export const rotatingGun=data=>inBody(data)&&!DROPPED_KINDS.includes(data.kind)&&SIDE_POSITIONS.includes(data.mount)&&!data.automatic&&!data.universal;
export function storageWeight(data) {
  const base=PRESETS[roundWeapon(catalogueKey(data))]?.system;
  if(!inBody(data)||!volatileRound(data)||!base?.ammoWeight||!data.ammunition?.max)return null;
  return magazineFeeds(data).reduce((sum,feed)=>sum+feed.ammunition.max,0)*base.ammoWeight/2;
}

// A salvaged weapon keeps its fittings even while stored as cargo.
export function retainedFittings(data) {
  const gun=data.location==="cargo"?{...data,location:"installed"}:data;
  const gear=accessoryPrice(gun,{retained:true});
  if(gun.protectedAmmo) {
    gear.cost+=PROTECTED_STORAGE.cost;
    gear.weight+=storageWeight(gun)??0;
  }
  return gear;
}

// A back-half installation vents through its own roof section. The
// turn's ordinary fire damage is already in the pending update.
export function ventRoof(body,mount) {
  return bodyFacings(body).includes("topBack")&&(mount==="rear"||mount==="turretBack"||isBackHalf(mount))?"topBack":"top";
}
export function ventDamage(roof,count,fire=1) {
  const plastic=Math.max(0,roof.value-fire),loss=10*count;
  return {value:Math.max(0,plastic-loss),metal:Math.max(0,(roof.metal??0)-Math.max(0,loss-plastic))};
}
export const ventsOn=(fire,gas,exposed,die)=>Boolean(fire.damage&&!fire.exploded&&!exposed&&die===(gas.explosive?gas.explosionChance+1:1));

// Protect one weapon and all its feeds together, including rounds that
// were never selected. Count actual dice, ignoring flat damage modifiers.
export function ventedLoad(data) {
  let dice=0;
  for(const feed of magazineFeeds(data)) {
    const count=feed.ammunition.value,rounds=(feed.rounds??[]).slice(0,count);
    const strength=damage=>Number(/^(\d+)d6/.exec(damage)?.[1]??0);
    dice+=strength(data.damage)*(count-rounds.length);
    for(const key of rounds)dice+=strength(PRESETS[key]?.system.damage);
  }
  return {dice,patch:emptyFeeds(data)};
}

export function mountChange(item,job,allowed) {
  if(item?.type!=="weapon")throw new Error("Choose an installed weapon.");
  const data=item.system;
  if(job==="unmountSide"&&data.sponson)return {sponson:false};
  if(job==="mountSide"&&allowed&&!data.sponson&&rotatingGun(data))return {sponson:true};
  const fit=job==="protectAmmo";
  if((fit&&allowed&&!data.protectedAmmo&&storageWeight(data)!==null||job==="unprotectAmmo"&&data.protectedAmmo)&&data.durability.value===data.durability.max) {
    const dp=data.durability.max+(fit?2:-2);
    if(dp>0)return {protectedAmmo:fit,"durability.max":dp,"durability.value":dp};
  }
  throw new Error("Choose an eligible weapon in good repair and enable its publication.");
}
