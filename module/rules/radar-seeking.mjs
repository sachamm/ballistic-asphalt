// SPDX-License-Identifier: GPL-3.0-only
// Radar-seeking rockets (Compendium 1990 p. 83; issue #27): any rocket built to home on radar, for a price a rocket.
// Joined to a radar detector and switched on, the weapon fires by itself at a radar source in its arc. Pure helpers
// only; our readings are in docs/rules-sources.md.
import {canBeGuided,guidancePriceField,guidedRocket} from "./laser-guidance.mjs";
import {guidedMissile} from "./guided-missiles.mjs";
import {radarLink,radarWeaponId} from "./radar.mjs";
import {finite} from "./validation.mjs";

export const SEEKER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:83});
export const SEEKER_COST=100;
// One better for each full step of range past the first step, up to the most.
export const SEEKER_STEP=4;
export const SEEKER_MAX=4;
// Fired by hand at something that sends out no radar.
export const NO_RADAR_PENALTY=-2;

const data=item=>item.system??item;
export const seekingRocket=item=>item?.type==="weapon"&&data(item).radarSeeking===true;
// A rocket guided another way cannot home on radar as well.
export const canSeekRadar=item=>canBeGuided(item)&&!guidedMissile(data(item))&&!guidedRocket(data(item));
// What the seeker adds to the weapon's prices: {field, amount}; a rocket pod pays for each of its rockets.
export function seekerPrice(item) {
  if(!canSeekRadar(item))throw new Error("Only a rocket weapon with no other guidance can home on radar.");
  const field=guidancePriceField(item),system=data(item);
  const rockets=field==="cost"&&system.rocketPod?Math.max(1,finite(system.rockets??1,"Rockets",{min:0,integer:true})):1;
  return {field,amount:SEEKER_COST*rockets};
}
export const seekerBonus=range=>Math.min(SEEKER_MAX,Math.max(0,Math.floor((finite(range,"Range",{min:0})-SEEKER_STEP)/SEEKER_STEP)));
// The working seeker weapons joined to the detector by a working link.
export function linkedSeekers(items) {
  const ids=new Set(items.filter(item=>radarLink(item)&&data(item).durability.value>0).map(radarWeaponId));
  return items.filter(item=>ids.has(item.id)&&seekingRocket(item)&&data(item).location!=="cargo"&&data(item).durability.value>0);
}
