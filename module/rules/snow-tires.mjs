// SPDX-License-Identifier: GPL-3.0-only
// Snow tires (Catalog from Hell, 1992, p. 85; issue #27): a tire option. Each tire costs more; snow and ice make a
// maneuver or hazard D2 less hard than they otherwise would; a patch laid by an ice dropper is a D1 hazard. Not
// for racing slicks. Our readings are in docs/rules-sources.md. Pure rules.
import {finite} from "./validation.mjs";

export const SNOW_TIRE_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:85});
// Added to each tire's price, after every other tire option.
export const SNOW_TIRE_COST=100;
export const SNOW_TIRE_OFFROAD_COST=50;
// How much of the difficulty snow or ice adds the tires take off.
export const SNOW_TIRE_EASE=2;
// The hazard of driving onto a dropped ice patch.
export const SNOW_TIRE_PATCH_HAZARD=1;
export const SNOW_NOT_SLICK="A racing slick cannot be a snow tire.";
export const snowTireCost=(offroad=false)=>offroad?SNOW_TIRE_OFFROAD_COST:SNOW_TIRE_COST;
// The hazard a dropped ice patch gives a vehicle, on snow tires or not.
export function snowPatchHazard(snowTire,kind,hazard) {
  finite(hazard,"Hazard",{min:0,integer:true});
  return snowTire&&kind==="ice"?Math.min(hazard,SNOW_TIRE_PATCH_HAZARD):hazard;
}
