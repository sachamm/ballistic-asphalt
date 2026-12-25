// SPDX-License-Identifier: GPL-3.0-only
// Racing slick tires in play (Compendium 1990 p. 54; issue #28). Their price, weight, DP and handling bonus are in
// construction.mjs (SLICK). Pure helpers only.
import {finite} from "./validation.mjs";

// Where the tire option is printed, for the publication a world may hide (#27).
export const SLICK_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:54});
// A maneuver or hazard on a slippery surface is made at this added difficulty in place of the surface's own.
export const SLICK_SLIPPERY_DIFFICULTY=4;
// Driving onto oil is a hazard of this difficulty by itself.
export const SLICK_OIL_HAZARD=3;
// Spikes, debris, obstacles and open country do this many times their damage to a slick.
export const SLICK_DAMAGE_FACTOR=2;

// What a slick adds to a check's difficulty. `slippery` is what oil, rain, snow or ice already add to this check;
// nothing is added on a surface that is not slippery, or one already at least as hard.
export function slickSlip(slick,slippery) {
  finite(slippery,"Surface difficulty",{min:0,integer:true});
  return slick&&slippery>0?Math.max(0,SLICK_SLIPPERY_DIFFICULTY-slippery):0;
}
// The hazard a road field gives a vehicle on slicks: oil of either kind, or ice, is at least D3.
export function slickFieldHazard(slick,kind,hazard) {
  finite(hazard,"Hazard",{min:0,integer:true});
  return slick&&(kind==="oil"||kind==="burningOil"||kind==="ice")?Math.max(SLICK_OIL_HAZARD,hazard):hazard;
}
// Tire damage from spikes, debris, an obstacle or open country, to a slick or another tire.
export function slickDamage(slick,damage) {
  finite(damage,"Tire damage",{min:0,integer:true});
  return slick?damage*SLICK_DAMAGE_FACTOR:damage;
}
