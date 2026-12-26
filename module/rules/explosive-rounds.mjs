// SPDX-License-Identifier: GPL-3.0-only
// Explosive rounds for the machine guns (Compendium, second edition, 1990, p. 80; Catalog from Hell, 1992, p. 28;
// issue #27): twice the price and weight of a shot, the same damage, and a burst of half a die around the point
// struck. Sacha ruled on 2026-12-25 that the half die rounds up, and later that day that every explosive round, for
// every gun, takes metal armor off on a 5 or 6. Our other readings are in docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";
export const EXPLOSIVE_ROUND_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:80});
// The burst's reach, in inches, from the page's text.
export const EXPLOSIVE_ROUND_RADIUS=0.5;
export const explosiveRound=data=>data?.halfBurst===true;
// Half of the die shown, rounded up.
export const halfBurstDamage=die=>Math.ceil(finite(die,"Burst die",{min:1,max:6,integer:true})/2);
// The lowest damage die that costs metal armor a point: 5 for an explosive round, as for a burst weapon. It is read
// from the round when it is fired, so a gun saved before the ruling follows it without being rewritten. A threshold
// set on the weapon itself still governs; 0 leaves the usual rule.
export const EXPLOSIVE_ROUND_METAL_LOSS_FROM=5;
export const metalLossThreshold=data=>data?.metalLossFrom||(explosiveRound(data)?EXPLOSIVE_ROUND_METAL_LOSS_FROM:0);
