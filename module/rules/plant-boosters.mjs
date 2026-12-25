// SPDX-License-Identifier: GPL-3.0-only
// Platinum catalysts and superconductors (Compendium 1990, p. 51; issue #27): two additions to an electric power
// plant that raise its power factors for a share of the plant's price. Pure helpers only.
export const PLANT_BOOSTER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:51});
// [share of the plant's price, share of power factors added]
export const PLATINUM_CATALYSTS=Object.freeze({cost:0.2,power:0.05});
export const SUPERCONDUCTORS=Object.freeze({cost:0.5,power:0.1});
// Fitted together the set has its own figures.
export const BOTH_BOOSTERS=Object.freeze({cost:0.7,power:0.15});
export const BOOSTER_NAMES=Object.freeze({platinumCatalysts:"Platinum catalysts",superconductors:"Superconductors"});
export const builtBoosters=design=>({platinumCatalysts:Boolean(design?.platinumCatalysts),superconductors:Boolean(design?.superconductors)});
// What the fitted boosters add: shares of the plant's price and of its power factors.
export function plantBoost(design) {
  const {platinumCatalysts,superconductors}=builtBoosters(design);
  return platinumCatalysts&&superconductors?BOTH_BOOSTERS:platinumCatalysts?PLATINUM_CATALYSTS:superconductors?SUPERCONDUCTORS:{cost:0,power:0};
}
// Worked in whole hundredths, so 1,600 power factors with both give exactly 1,840.
const scaled=(value,share)=>value*Math.round((1+share)*100)/100;
export const boostedPlantCost=(cost,design)=>scaled(cost,plantBoost(design).cost);
export const boostedPower=(power,design)=>scaled(power,plantBoost(design).power);
export const BOOSTERS_LOCKED="After the first build, platinum catalysts and superconductors cannot be added to or taken off this vehicle; they are part of the original design.";
