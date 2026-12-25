// SPDX-License-Identifier: GPL-3.0-only
// Cargo rack for a pickup (Catalog from Hell 1992, p. 79; issue #27): eight more cargo spaces carried outside the
// body. The rack is a target of its own at -4, and when it is destroyed everything on it falls behind the vehicle.
// Pure helpers only.
import {finite} from "./validation.mjs";

export const RACK_SOURCE=Object.freeze({publication:"catalog-from-hell-1992",page:79});
export const RACK_KIND="cargoRack";
export const RACK_BODIES=Object.freeze(["pickup"]);
// Cargo spaces the rack adds.
export const RACK_SPACES=8;
// Aiming at the rack.
export const RACK_AIM_MODIFIER=-4;

const data=item=>item?.system??item??{};
const count=item=>data(item).quantity??1;
export const isRack=item=>data(item).kind===RACK_KIND;
// A rack is fitted to the vehicle itself: one packed as cargo or put on a sidecar carries nothing.
export const fittedRacks=items=>items.filter(item=>isRack(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const rackWorking=item=>isRack(item)&&(data(item).durability?.value??0)>0;
export const workingRack=items=>fittedRacks(items).find(rackWorking)??null;
// Cargo that has fallen off with its rack is no longer on the vehicle; it stays on the record until the GM or the
// owner takes it off or loads it again.
export const droppedCargo=item=>data(item).location==="cargo"&&data(item).dropped===true;
// Cargo hung on the rack, outside the body.
export const onRack=item=>data(item).location==="cargo"&&data(item).onRack===true&&!droppedCargo(item);
export const rackCargo=items=>items.filter(onRack);
// The cargo spaces one packed item takes: its own, and one for each extra magazine packed with it.
export const cargoSpacesOf=item=>((Number(data(item).spaces)||0)+(data(item).magazines?.length??0))*count(item);
export const rackSpacesUsed=items=>rackCargo(items).reduce((total,item)=>total+cargoSpacesOf(item),0);
// Cargo inside the body: what an interior hit can reach. Cargo in a car-top carrier (Compendium 1990 p. 88) is outside too.
export const insideCargo=item=>data(item).location==="cargo"&&!onRack(item)&&!droppedCargo(item)&&data(item).inCarrier!==true;

// What is wrong with a design's rack and the cargo on it; an empty list when nothing is.
export function rackErrors(items,body) {
  const racks=fittedRacks(items),errors=[];
  if(items.some(item=>isRack(item)&&data(item).onSidecar&&data(item).location!=="cargo"))errors.push("A cargo rack is fitted to the pickup itself, not to a sidecar.");
  if(racks.length&&!RACK_BODIES.includes(body))errors.push("A cargo rack fits only a pickup.");
  if(racks.reduce((total,item)=>total+count(item),0)>1)errors.push("Install only one cargo rack.");
  const carried=rackCargo(items);
  if(carried.length&&!workingRack(items))errors.push("Cargo is recorded on a cargo rack the vehicle does not have.");
  else if(rackSpacesUsed(items)>RACK_SPACES+1e-8)errors.push("Cargo rack capacity exceeded.");
  if(items.some(item=>data(item).onRack===true&&data(item).location!=="cargo"))errors.push("Only cargo is carried on a cargo rack.");
  return errors;
}
// Whether one more item fits on the rack, or why not.
export function rackLoadRefusal(items,item) {
  if(!item||data(item).location!=="cargo")return "Choose an item packed as cargo.";
  if(!workingRack(items))return "This vehicle has no working cargo rack.";
  if(!onRack(item)&&rackSpacesUsed(items)+cargoSpacesOf(item)>RACK_SPACES+1e-8)return `The cargo rack holds ${RACK_SPACES} spaces.`;
  return "";
}
// Shooting the rack: its DP takes the damage. The page sends the excess nowhere, so it is reported, not applied.
export function rackDamage({durability,amount}) {
  finite(durability,"Cargo rack DP",{min:0,integer:true});
  finite(amount,"Cargo rack damage",{min:0,integer:true});
  const value=Math.max(0,durability-amount);
  return {value,absorbed:durability-value,excess:Math.max(0,amount-durability),destroyed:durability>0&&value===0};
}
// The sheet's panel: the rack, what hangs on it, what lies on the road and what could be hung on it.
export function rackPanel(items) {
  const rack=workingRack(items)??fittedRacks(items)[0]??null;
  const row=item=>({id:item.id??item._id,name:item.name,spaces:cargoSpacesOf(item)});
  // Cargo still recorded on a rack that has been taken off is shown too, so that it can be brought inside.
  const fallen=items.filter(droppedCargo).map(row),carried=rackCargo(items).map(row);
  if(!rack&&!fallen.length&&!carried.length)return null;
  return {fitted:Boolean(rack),working:Boolean(rack&&rackWorking(rack)),durability:rack?`${data(rack).durability.value} / ${data(rack).durability.max} DP`:"",used:rackSpacesUsed(items),capacity:RACK_SPACES,
    carried,loose:items.filter(insideCargo).map(row),fallen};
}
