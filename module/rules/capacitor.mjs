// SPDX-License-Identifier: GPL-3.0-only
// The surge capacitor (Compendium, second edition, 1990, pp. 51-52; issue #27): a one-space part that gives an
// electric vehicle a short burst of acceleration and top speed at a cost in damage to its own plant. Our readings
// are in docs/rules-sources.md. Pure rules.
import {finite,nonnegative} from "./validation.mjs";

const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const dataOf=item=>item?.system??item;
export const CAPACITOR_KIND="capacitor";
export const CAPACITOR_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:51});
// plantDp: what each adds to the plant's damage points. damageShare: the plant takes its full damage points
// divided by this, rounded down, for each one triggered. repairShare: that damage costs this share to repair.
export const CAPACITOR=Object.freeze({cost:500,weight:75,spaces:1,plantDp:1,acceleration:5,topSpeed:20,turns:3,most:3,slowing:10,damageShare:3,repairShare:0.5,rechargeCost:10,rechargeMinutes:2});
export const capacitorItem=item=>dataOf(item)?.kind===CAPACITOR_KIND;
const fitted=item=>capacitorItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar;
// How many are installed in the main vehicle, working or not: each adds to the plant's damage points.
export const capacitorsFitted=items=>items.filter(fitted).reduce((count,item)=>count+(dataOf(item).quantity??1),0);
export const capacitorSpent=item=>dataOf(item)?.capacitor?.spent===true;
// The installed, working ones that still hold their charge, and the working ones that have used it.
export const chargedCapacitors=items=>items.filter(item=>fitted(item)&&dataOf(item).durability?.value>0&&!capacitorSpent(item));
export const spentCapacitors=items=>items.filter(item=>fitted(item)&&dataOf(item).durability?.value>0&&capacitorSpent(item));

// The surge record is {encounter, opened, count}: the turn the capacitors were triggered and how many. It lasts
// that turn and the two after it.
export function surgePhase(record,{encounter,turn}) {
  if(!plain(record)||record.encounter!==encounter||!Number.isSafeInteger(record.opened)||!Number.isSafeInteger(record.count)||record.count<1||record.count>CAPACITOR.most)return "none";
  return turn<record.opened+CAPACITOR.turns?"active":"over";
}
export const surgeTurnsLeft=(record,{turn})=>Math.max(0,record.opened+CAPACITOR.turns-turn);
// The acceleration and top speed with `count` capacitors' surge running. A vehicle that cannot accelerate at all
// gains only the top speed.
export function surgeLimits({acceleration,topSpeed},count) {
  nonnegative(acceleration,"Acceleration");nonnegative(topSpeed,"Top speed");finite(count,"Capacitors",{min:1,max:CAPACITOR.most,integer:true});
  return {acceleration:acceleration>0?acceleration+CAPACITOR.acceleration*count:0,topSpeed:topSpeed+CAPACITOR.topSpeed*count};
}
// The damage the plant takes when `count` are triggered: a third of its full damage points, rounded down, for each.
export function surgeDamage(plantDp,count) {
  finite(plantDp,"Plant damage points",{min:1,integer:true});finite(count,"Capacitors",{min:1,max:CAPACITOR.most,integer:true});
  return Math.floor(plantDp/CAPACITOR.damageShare)*count;
}
// After the surge, a vehicle above its top speed for its direction loses 10 mph a turn until it is at or under it.
// Returns the new speed, or null when nothing is due. `limit` is that top speed, already for the direction.
export function surgeSlowing({speed,limit}) {
  const size=Math.abs(finite(speed,"Speed"));
  if(size<=nonnegative(limit,"Top speed"))return null;
  const next=Math.max(0,size-CAPACITOR.slowing);
  return next?Math.sign(speed)*next:0;
}
// Why capacitors cannot be triggered now, or "".
export function surgeRefusal({electric,plantWorking,charged,count,phase}) {
  if(!electric)return "An acceleration capacitor works only with an electric power plant.";
  if(!charged)return "This vehicle has no charged acceleration capacitor installed.";
  if(!plantWorking)return "The power plant must be working to take a capacitor's surge.";
  if(phase==="active")return "A surge is already running; wait until it is over.";
  if(!Number.isSafeInteger(count)||count<1)return "Choose how many capacitors to trigger.";
  if(count>CAPACITOR.most)return `No more than ${CAPACITOR.most} capacitors can be triggered together.`;
  if(count>charged)return charged===1?"Only 1 charged capacitor is installed.":`Only ${charged} charged capacitors are installed.`;
  return "";
}
// A plant keeps count of the damage its capacitors did, which is repaired at half price. Never more than is missing.
export function capacitorDamage(plant) {
  const data=dataOf(plant),recorded=Number(data?.capacitor?.damage),missing=(data?.durability?.max??0)-(data?.durability?.value??0);
  return data?.kind==="plant"&&Number.isSafeInteger(recorded)&&recorded>0?Math.max(0,Math.min(recorded,missing)):0;
}
// One repaired point of a plant: the price share and the count left. Capacitor damage is repaired first.
export function capacitorRepair(plant) {
  const damage=capacitorDamage(plant);
  return damage?{share:CAPACITOR.repairShare,left:damage-1}:{share:1,left:0};
}
// A plant records how many capacitors its damage points already count. When that number changes, the point comes and
// goes with the capacitor: a working plant gains one for each added and loses one for each taken out, so the damage
// it carries stays the same. A destroyed plant gains nothing. `full` is the new full figure.
// Returns the plant's new damage points and count.
export const capacitorsCounted=plant=>{const counted=Number(dataOf(plant)?.capacitor?.fitted);return Number.isSafeInteger(counted)&&counted>0?counted:0;};
export function plantDpChange(plant,fittedNow,full) {
  const {value,max}=dataOf(plant).durability,added=fittedNow-capacitorsCounted(plant);
  full??=max+added*CAPACITOR.plantDp;
  return {max:full,value:Math.max(0,Math.min(full,added>0&&value<=0?value:value+added*CAPACITOR.plantDp)),fitted:fittedNow};
}
