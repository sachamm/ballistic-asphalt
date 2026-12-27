// SPDX-License-Identifier: GPL-3.0-only
// Fire insulation (Compendium 1990, p. 86; issue #27): a fire-resistant jacket around one internal part of a
// vehicle. The part takes no damage from a vehicle fire and half from flame weapons, and an insulated weapon
// cannot set the vehicle on fire or make it explode. It gives the part no extra DP.
// Pure helpers only.
import {gasEngineItem,fuelTankItem,tankSpaces} from "./gasoline.mjs";
import {componentArmorFitted} from "./component-armor.mjs";
import {plantItem} from "./second-plant.mjs";

export const FIRE_INSULATION_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:86});
// For each space of the part it protects.
export const FIRE_INSULATION_COST=150;
export const FIRE_INSULATION_WEIGHT=25;
// The insulation itself takes this much room in the vehicle.
export const FIRE_INSULATION_SPACE=1;

export const fireInsulated=data=>data?.fireInsulated===true;
// A box built fireproof (the armored coolers and small safes, pp. 85-86): a vehicle fire does not burn it. It is
// not insulation: it costs nothing more, and flame weapons damage it as they do anything else.
export const fireproofCase=data=>data?.fireproofCase===true;
// The parts that can be insulated here: an installed weapon, an electric power plant or a fuel tank. A combustion
// engine cannot be; a discharger is outside the vehicle and a hand weapon is not part of it.
export const fireInsulationFits=item=>{const data=item.system??item;return (item.type==="weapon"&&!data.pintle&&data.discharger!==true&&data.personal!==true)||(plantItem(item)&&!data.plantType&&!gasEngineItem(item))||fuelTankItem(item);};
// The space of the part the insulation is priced by: a weapon with its extra magazines, the plant, or a tank's own share.
export function fireInsulationCovered(item,{plantSpaces=0}={}) {
  const data=item.system??item;
  if(fuelTankItem(item))return Number.isSafeInteger(data.gas?.gallons)&&data.gas.gallons>0?tankSpaces(data.gas.gallons):0;
  if(data.kind==="plant")return plantSpaces;
  const spaces=Number.isFinite(data.spaces)&&data.spaces>0?data.spaces:0;
  return spaces+(Array.isArray(data.magazines)?data.magazines.length:0);
}
// The price, weight and room of insulation around a part of `spaces` spaces.
export function fireInsulationBuild(spaces) {
  const covered=Number.isFinite(spaces)&&spaces>0?spaces:0;
  return {cost:FIRE_INSULATION_COST*covered,weight:FIRE_INSULATION_WEIGHT*covered,space:FIRE_INSULATION_SPACE,covered};
}

// Flame damage to an insulated part is halved, rounded up. A hit works through the part as if it had twice its
// DP (`insulatedValue`); what is left of that gives the DP it keeps (`insulatedDurability`).
export const insulatedValue=durability=>2*Math.max(0,durability);
export const insulatedDurability=(durability,left)=>Math.max(0,Math.min(durability,Math.floor(Math.max(0,left)/2)));
// A flame weapon's hit: a flamethrower, burning oil on the road or a burning flame cloud.
export const flameHit=hit=>hit?.flamethrower===true||hit?.flamingOil===true||hit?.flameCloud===true;

// What is wrong with a design's fire insulation; an empty list when nothing is.
// `items`: item records ({type, system}); `cycle`: a cycle body.
export function fireInsulationErrors(items,{cycle=false}={}) {
  const data=item=>item.system??item,insulated=items.filter(item=>fireInsulated(data(item))),errors=[];
  if(!insulated.length)return errors;
  if(cycle)errors.push("Fire insulation on a cycle is not supported yet.");
  if(insulated.some(item=>data(item).kind==="plant"&&gasEngineItem(item)))errors.push("A combustion engine cannot be insulated.");
  if(insulated.some(item=>!(data(item).kind==="plant"&&gasEngineItem(item))&&!fireInsulationFits(item)))errors.push("Fire insulation fits an installed weapon, an electric power plant or a fuel tank.");
  if(insulated.some(item=>data(item).location==="cargo"))errors.push("Fire insulation fits an installed part, not one packed as cargo.");
  if(insulated.some(item=>data(item).onSidecar))errors.push("Fire insulation on a sidecar's parts is not supported yet.");
  if(insulated.some(item=>(data(item).quantity??1)!==1))errors.push("Record each insulated part as a separate item.");
  if(insulated.some(item=>componentArmorFitted(data(item))>0))errors.push("A part carries fire insulation or component armor, not both.");
  return errors;
}
