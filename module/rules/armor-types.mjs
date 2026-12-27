// SPDX-License-Identifier: GPL-3.0-only
// The kinds of plastic armor, for every sort of vehicle: [price factor, weight factor] against ordinary plastic.
// Radar-proof armor (Compendium 1990 p. 50; issue #27) costs twice as much as plain armor of the same weight, plain
// or fireproof; there is no reflective or metal version. What it does is in module/rules/radar-hiding.mjs.
export const RADAR_PROOF_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:50});
export const ARMOR=Object.freeze(Object.assign(Object.create(null),{
  plastic:Object.freeze([1,1]),
  fireproof:Object.freeze([2,1]),
  reflective:Object.freeze([1.1,1.1]),
  reflectiveFireproof:Object.freeze([2.5,1.1]),
  radarproof:Object.freeze([2,1]),
  fireproofRadarproof:Object.freeze([4,1])
}));
export const ARMOR_TYPES=Object.freeze(Object.keys(ARMOR));
export const RADAR_PROOF_TYPES=Object.freeze(["radarproof","fireproofRadarproof"]);
export const radarProofType=type=>RADAR_PROOF_TYPES.includes(type);
// The types a list offers: the radar-proof ones where their book is allowed, or where one is already chosen.
export const offeredArmorTypes=(current,allowed)=>ARMOR_TYPES.filter(type=>allowed||type===current||!radarProofType(type));
