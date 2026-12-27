// SPDX-License-Identifier: GPL-3.0-only
// Platinum catalysts and superconductors (Compendium 1990, p. 51; issue #27): two additions to an electric power
// plant that raise its power factors for a share of the plant's price. Pure helpers only.
import {isGasEngine} from "./gasoline.mjs";
import {isHelicopterPlant} from "./helicopters.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {vehicleFamily} from "./vehicles.mjs";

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
export const CELLS_LOCKED="After the first build, a mechanic adds extra power cells (Vehicle fittings); they cannot be taken out.";
// The vehicle's own electric plant, or null.
export const electricPlant=items=>items.find(({system:data})=>data.kind==="plant"&&data.location!=="cargo"&&!data.gas?.engine)??null;
// Why a finished vehicle's plant takes no extra cells, or "".
export function cellsRefusal(system,items) {
  const {body,plant}=system.design;
  if(builtCells(system.design).extraCells||system.originalConstruction?.extraCells)return "The power plant already has extra power cells.";
  if(!["car","cycle","trike"].includes(vehicleFamily(body))||isOversizedBody(body)||isGasEngine(plant)||isHelicopterPlant(plant)||!electricPlant(items))return "Extra power cells fit only a car's, cycle's or trike's electric power plant.";
  if(items.some(({system:data})=>data.plantType&&data.location!=="cargo"))return "A vehicle with a second power plant takes no extra power cells.";
  return electricPlant(items).system.durability.value>0?"":"Repair or replace the power plant first.";
}
export const boostedPower=(power,design)=>scaled(power,plantBoost(design).power);
// High-output cells for a cycle's or a trike's electric plant (2036 Catalog Update, 1986, p. 22; issue #27): twice the
// plant's price, 25 lb and 1 damage point more, 50 mph on the top speed, and a recharge that takes twice as long.
// Spaces, power factors and the price of a recharge do not change.
export const HIGH_OUTPUT_SOURCE=Object.freeze({publication:"catalog-2036-1986",page:22});
export const HIGH_OUTPUT=Object.freeze({cost:2,weight:25,dp:1,topSpeed:50,recharge:2});
export const HIGH_OUTPUT_NAME="High-output cells";
export const builtHighOutput=design=>({highOutputCells:Boolean(design?.highOutputCells)});
// What the cells add to a plant whose own price is `cost`: nothing when they are not fitted.
export const highOutputPlant=(cost,design)=>builtHighOutput(design).highOutputCells?{cost:cost*HIGH_OUTPUT.cost,weight:HIGH_OUTPUT.weight,dp:HIGH_OUTPUT.dp,topSpeed:HIGH_OUTPUT.topSpeed}:{cost:0,weight:0,dp:0,topSpeed:0};
export const HIGH_OUTPUT_FAMILY="High-output cells fit only the electric power plant of a cycle or a trike.";
export const HIGH_OUTPUT_LOCKED="After the first build, high-output cells cannot be added to or taken out of this vehicle here; they are part of the original design.";
export const BOOSTERS_LOCKED="After the first build, platinum catalysts and superconductors cannot be added to or taken off this vehicle; they are part of the original design.";
