// SPDX-License-Identifier: GPL-3.0-only
// Where a car's or truck's three interior locations stand. Classic (2014) p. 29, in our words: the crew compartment, the
// power plant and the cargo space may be put in any order from front to back, never side by side. A shot through the
// front or the back works its way through them in that order; from any other side one of them is picked at random, so
// the order does not matter. A design that names no order keeps the one the system always used.
import {vehicleFamily} from "./vehicles.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {isSemiTrailer} from "./big-rigs.mjs";

export const INTERIOR_LOCATIONS=Object.freeze(["powerPlant","crew","cargo"]);
export const CLASSIC_INTERIOR="powerPlant-crew-cargo";
const NAMES={powerPlant:"Power plant",crew:"crew",cargo:"cargo"};
const permutations=list=>list.length<2?[list]:list.flatMap((entry,index)=>permutations(list.filter((_,at)=>at!==index)).map(rest=>[entry,...rest]));
export const INTERIOR_ORDERS=Object.freeze(permutations(INTERIOR_LOCATIONS).map(order=>order.join("-")));

// A cycle's hits use its own location table (Classic p. 26) and a trailer has neither crew nor power plant.
export const interiorOrderOffered=design=>vehicleFamily(design?.body)!=="cycle"&&!isCarTrailer(design?.body)&&!isSemiTrailer(design?.body);
// The design's three locations, front to back.
export function interiorOrder(design) {
  const chosen=design?.interiorOrder;
  return (interiorOrderOffered(design)&&INTERIOR_ORDERS.includes(chosen)?chosen:CLASSIC_INTERIOR).split("-");
}
export function interiorOrderLabel(order) {
  const text=order.split("-").map(location=>NAMES[location].toLowerCase()).join(", then ");
  return text[0].toUpperCase()+text.slice(1);
}
// The groups of parts a hit from the front meets. A rear power plant, where a design has one, stays behind the rest.
export const interiorGroups=(design,groups)=>[...interiorOrder(design).map(location=>groups[location]),groups.rearPlant].filter(group=>group?.length);
