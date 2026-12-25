// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 50: the charge an electric power unit uses on a trip, and what a recharge costs. Pure rules.
import {finite} from "./validation.mjs";
import {gasEngineOf} from "./gasoline.mjs";
import {installedWorking} from "./equipment.mjs";
import {CELLS_RECHARGE,EXTRA_CELLS,HIGH_OUTPUT} from "./plant-boosters.mjs";

export const RECHARGE_MINUTES=10;
// With extra power cells (Compendium 1990 p. 51) the set of cells takes as long again as the plant.
// High-output cells (2036 Catalog p. 22) double the time again; the price of a recharge is not changed by them.
export const rechargeMinutes=(cells=false,highOutput=false)=>RECHARGE_MINUTES*(cells?CELLS_RECHARGE:1)*(highOutput?HIGH_OUTPUT.recharge:1);
// $1 for every five units, to the cent. With extra power cells a full recharge costs twice the plant's own for
// half as many units again, so each unit costs a third more.
export function rechargeCost({value,max,cells=false}) {
  finite(value,"Charge",{min:0,integer:true});finite(max,"Full charge",{min:0,integer:true});
  const missing=Math.max(0,max-value);
  return cells?Math.round(missing*20*CELLS_RECHARGE/(1+EXTRA_CELLS.powerUnits))/100:missing*20/100;
}
// Each mile uses full charge x speed / (top speed x 100). A whole trip's use is rounded up to a unit. With extra
// power cells, `max` is the plant's own full charge: the cells add units, not use.
export function tripPower({max,topSpeed,speed,miles}) {
  finite(max,"Full charge",{min:1,integer:true});finite(topSpeed,"Top speed",{min:Number.EPSILON});finite(miles,"Miles",{min:Number.EPSILON});
  finite(speed,"Speed",{min:Number.EPSILON});
  if(speed>topSpeed)throw new RangeError("Travel at the vehicle's top speed or slower.");
  // The tiny allowance keeps an exact whole number from rounding up.
  return Math.max(1,Math.ceil(max*speed*miles/(topSpeed*100)-1e-9));
}
// How many whole miles the charge left lasts at a speed.
export const powerRange=({value,max,topSpeed,speed})=>Math.floor(value*topSpeed*100/(max*speed)+1e-9);
// Why this vehicle can't use either, or null.
export function powerSupplyRefusal(vehicle,items) {
  if(gasEngineOf(items))return "A combustion engine runs on fuel, not on a power unit's charge.";
  if(!installedWorking(items,"plant")||!(vehicle.power?.max>0))return "This vehicle has no working power unit.";
  return null;
}
