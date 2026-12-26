// SPDX-License-Identifier: GPL-3.0-only
// Explosive rounds for the two machine guns (Compendium, second edition, 1990, p. 80; issue #27): twice the price
// and weight of a shot, the same damage, and a burst of half a die around the point struck. Sacha ruled on
// 2026-12-25 that the half die rounds up and that these rounds do not change what a hit takes from metal armor.
// Our other readings are in docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";
export const EXPLOSIVE_ROUND_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:80});
// The burst's reach, in inches, from the page's text.
export const EXPLOSIVE_ROUND_RADIUS=0.5;
export const explosiveRound=data=>data?.halfBurst===true;
// Half of the die shown, rounded up.
export const halfBurstDamage=die=>Math.ceil(finite(die,"Burst die",{min:1,max:6,integer:true})/2);
