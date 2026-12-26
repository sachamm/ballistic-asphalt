// SPDX-License-Identifier: GPL-3.0-only
// Overdrive and the heavy-duty transmission (Compendium, second edition, 1990, pp. 89-90; issue #27). Overdrive is
// bought for every wheel and switched on and off in play: more top speed for less acceleration. The transmission
// lets a plant move twice the load, at a truck's slow acceleration. Our readings are in docs/rules-sources.md.
// Pure rules.
import {finite,nonnegative} from "./validation.mjs";

const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const dataOf=item=>item?.system??item;
const fitted=(items,kind)=>items.some(item=>dataOf(item)?.kind===kind&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&(dataOf(item).durability?.value??1)>0);

export const OVERDRIVE_KIND="overdrive";
export const OVERDRIVE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
// $100 a wheel; 20 mph more top speed and 5 mph less acceleration, never under 2.5; 15 mph a turn lost once it is
// switched off above the vehicle's own top speed.
export const OVERDRIVE=Object.freeze({perWheel:100,topSpeed:20,acceleration:5,leastAcceleration:2.5,slowing:15});
export const overdriveCost=wheels=>OVERDRIVE.perWheel*finite(wheels,"Wheels",{min:2,max:10,integer:true});
export const overdriveFitted=items=>fitted(items,OVERDRIVE_KIND);
// The record is {encounter, on}. `on` true: engaged. `on` false: switched off above the vehicle's own top speed and
// still slowing to it. Anything else, or another encounter's record: off.
export const overdriveEngaged=(record,encounter)=>plain(record)&&record.encounter===encounter&&record.on===true;
export const overdriveSlowingDue=(record,encounter)=>plain(record)&&record.encounter===encounter&&record.on===false;
// The acceleration and top speed with overdrive engaged. A vehicle that cannot accelerate gains only the top speed.
export function overdriveLimits({acceleration,topSpeed}) {
  nonnegative(acceleration,"Acceleration");nonnegative(topSpeed,"Top speed");
  return {acceleration:acceleration>0?Math.max(OVERDRIVE.leastAcceleration,acceleration-OVERDRIVE.acceleration):0,topSpeed:topSpeed+OVERDRIVE.topSpeed};
}
// The top speed in the direction of travel: reverse is a fifth of it.
const directionLimit=(speed,topSpeed)=>speed<0?nonnegative(topSpeed,"Top speed")/5:nonnegative(topSpeed,"Top speed");
// With overdrive off, a vehicle above its own top speed for its direction loses 15 mph a turn until it is at or
// under it. Returns the new speed, or null when nothing is due.
export function overdriveSlowing({speed,topSpeed}) {
  const size=Math.abs(finite(speed,"Speed"));
  if(size<=directionLimit(speed,topSpeed))return null;
  const next=Math.max(0,size-OVERDRIVE.slowing);
  return next?Math.sign(speed)*next:0;
}
// Why overdrive cannot be switched now, or "".
export function overdriveRefusal({fitted:has,engaged,on}) {
  if(!has)return "This vehicle has no working overdrive.";
  if(on===engaged)return on?"Overdrive is already engaged.":"Overdrive is not engaged.";
  return "";
}

export const TRANSMISSION_KIND="heavyTransmission";
export const TRANSMISSION_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:89});
// 300 lb and 2 spaces (on the item); the plant counts double for the load it can move; acceleration is 2.5 mph a
// turn below 25 mph and 5 mph a turn from there.
export const TRANSMISSION=Object.freeze({weight:300,spaces:2,powerFactor:2,slowBelow:25,slowAcceleration:2.5,acceleration:5});
export const TRANSMISSION_CHASSIS=Object.freeze(["heavy","extraHeavy"]);
// The largest car plant cannot take one.
export const TRANSMISSION_BARRED_PLANTS=Object.freeze(["car6"]);
export const transmissionFitted=items=>fitted(items,TRANSMISSION_KIND);
// Its price: the body's price with the chassis's addition. `bodyCost` is the price the chassis is worked from.
export const transmissionCost=(bodyCost,chassisFactor)=>nonnegative(bodyCost,"Body price")*(1+finite(chassisFactor,"Chassis price factor",{min:-1}));
// Why a design cannot take one, or "".
export function transmissionRefusal({family,chassis,plant}) {
  if(family!=="car")return "A heavy-duty transmission fits only a car.";
  if(!TRANSMISSION_CHASSIS.includes(chassis))return "A heavy-duty transmission needs a heavy or extra-heavy chassis.";
  if(TRANSMISSION_BARRED_PLANTS.includes(plant))return "A heavy-duty transmission cannot be used with the largest car power plant.";
  return "";
}
// The design's acceleration with one: the plant moves a load as if it had twice its power factors, at the fixed rate.
export function transmissionAcceleration(power,weight) {
  nonnegative(power,"Power factors");finite(weight,"Weight",{min:Number.EPSILON});
  return power*TRANSMISSION.powerFactor<weight/3?0:TRANSMISSION.acceleration;
}
// This turn's acceleration with one, from the vehicle's own figure and its speed.
export function transmissionLimit(acceleration,speed) {
  nonnegative(acceleration,"Acceleration");finite(speed,"Speed");
  return acceleration>0&&Math.abs(speed)<TRANSMISSION.slowBelow?Math.min(acceleration,TRANSMISSION.slowAcceleration):acceleration;
}
