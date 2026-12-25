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
// Extra power cells (same page): a second bank of cells in an electric plant. Shares of the plant's price, weight,
// damage points and spaces, each rounded up, and of its power units.
export const EXTRA_CELLS=Object.freeze({cost:0.25,weight:0.25,dp:0.1,spaces:0.1,powerUnits:0.5});
export const EXTRA_CELLS_NAME="Extra power cells";
export const builtCells=design=>({extraCells:Boolean(design?.extraCells)});
// Rounded up, in whole hundredths so 10 damage points become exactly 11.
const raised=(value,share)=>Math.ceil(value*Math.round((1+share)*100)/100-1e-9);
// The plant's weight, spaces and damage points with the cells in.
export const cellsPlant=({weight,spaces,dp},design)=>builtCells(design).extraCells?{weight:raised(weight,EXTRA_CELLS.weight),spaces:raised(spaces,EXTRA_CELLS.spaces),dp:raised(dp,EXTRA_CELLS.dp)}:{weight,spaces,dp};
// Its power units: half as many again as the plant alone holds, to the whole unit below.
export const cellsCapacity=(capacity,design)=>builtCells(design).extraCells?Math.floor(capacity*(1+EXTRA_CELLS.powerUnits)+1e-9):capacity;
// The plant's own units, from the full charge of a vehicle with the cells in: what a mile's use is worked from.
export const ownCapacity=(capacity,design)=>builtCells(design).extraCells?Math.ceil(capacity/(1+EXTRA_CELLS.powerUnits)-1e-9):capacity;
// A full recharge with the cells in costs and takes twice the plant's own, for half as many units again.
export const CELLS_RECHARGE=2;
// The boosters' share and the cells' share are both of the plant's own price; with the cells the total is rounded up.
export const boostedPlantCost=(cost,design)=>builtCells(design).extraCells?raised(cost,plantBoost(design).cost+EXTRA_CELLS.cost):scaled(cost,plantBoost(design).cost);
export const CELLS_LOCKED="After the first build, extra power cells cannot be added to or taken out of this vehicle here; they are part of the original design.";
export const boostedPower=(power,design)=>scaled(power,plantBoost(design).power);
export const BOOSTERS_LOCKED="After the first build, platinum catalysts and superconductors cannot be added to or taken off this vehicle; they are part of the original design.";
