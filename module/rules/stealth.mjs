// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), p. 92. The smaller fitting serves both cycles and trikes.
import {vehicleFamily} from "./vehicles.mjs";
import {isOversizedBody} from "./oversized.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

const part=item=>item.system??item;
const kits=items=>items.map(part).filter(data=>["stealthCar","stealthCycle"].includes(data.kind)&&data.location!=="cargo");
const kindFor=body=>!body||isOversizedBody(body)?null:vehicleFamily(body)==="car"?"stealthCar":"stealthCycle";

export function stealthRefusal(items,body,{ruleset=CLASSIC_RULESET}={}) {
  const fitted=kits(items);
  if(!fitted.length)return "";
  if(!kindFor(body))return "Oversized vehicles cannot use stealth.";
  if(fitted.some(data=>data.onSidecar))return "Fit stealth on the vehicle itself.";
  if(!isDeluxeRuleset(ruleset)&&fitted.some(data=>data.kind!==kindFor(body)))return "Choose the stealth equipment for this body type.";
  if(fitted.length!==1||(fitted[0].quantity??1)!==1)return "Fit only one set of stealth equipment.";
  return "";
}

export function stealthFitted(actor) {
  const items=actor.items.contents;
  return kits(items).some(data=>data.durability?.value>0)&&!stealthRefusal(items,actor.system.design.body);
}
export const stealthOn=(actor,state)=>Boolean(state?.id&&actor.system.turnState?.stealth===state.id&&stealthFitted(actor));

// Halve the result after the transmission, overdrive and temporary power changes.
export const stealthLimits=({topSpeed,acceleration})=>({topSpeed:topSpeed/2,acceleration:acceleration/2});

// Drive noise and tire noise have separate sources. A high-D maneuver can be heard farther than the drive.
export const driveNoise="Drive noise carries up to 2 inches in the open. A wall or closed door blocks it.";
export function tireNoise(difficulty,antiLock=false) {
  const reach=difficulty-(antiLock?1:0);
  return reach>0?`; tire noise carries ${reach} ${reach===1?"inch":"inches"}`:"";
}
