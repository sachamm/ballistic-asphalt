// SPDX-License-Identifier: GPL-3.0-only
// Armored hubs (Compendium 1990, p. 85; issue #27): armor on the outside of one wheel. A shot at the tire from the
// vehicle's side may be stopped by the hub before the tire is harmed. A hub does not change handling.
// Pure helpers only.
import {finite} from "./validation.mjs";
import {vehicleFamily,wheelPositions} from "./vehicles.mjs";
import {DECOY_GUARD,isDecoyGuard} from "./wheelguards.mjs";
import {facingSurface} from "./armor-locations.mjs";
import {metalFactors} from "./metal-finish.mjs";

export const HUB_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:85});
export const HUB_KIND="wheelHub";
// For each point of hub armor, before the armor type's own factors.
export const HUB_COST=10;
export const HUB_WEIGHT=4;
// The most one hub's armor may weigh.
export const HUB_WEIGHT_LIMIT=40;
// The hub takes the damage first when the die shows this or less.
export const HUB_INTERCEPTION=4;

const data=item=>item.system??item;
// The side of the vehicle a wheel position faces; null for a wheel on the centre line.
export const hubSide=corner=>typeof corner!=="string"?null:corner.endsWith("-left")?"left":corner.endsWith("-right")?"right":null;
// A cycle's wheels sit on the centre line and show both sides: each takes a hub on its left and one on its right
// (p. 85: a cycle buys two, one for each side).
export const CYCLE_HUB_POSITIONS=Object.freeze(["front-left","front-right","rear-left","rear-right"]);
const isCycle=design=>vehicleFamily(design?.body??"midsize")==="cycle";
// The wheel positions of a design that can carry a hub: each outside wheel that faces a side.
export function hubPositions(design) {
  const family=vehicleFamily(design.body),wheels=design.wheels??(family==="cycle"?2:family==="trike"?3:4);
  return family==="cycle"?[...CYCLE_HUB_POSITIONS]:[...new Set(wheelPositions(design,wheels))].filter(corner=>hubSide(corner));
}
// The tire a hub at `corner` covers: the first tire at that position, or on a cycle the centre-line wheel at that end.
// Only a vehicle whose wheels are all on the centre line is read as a cycle here: a trike's single wheel takes no hub.
export function hubTireIndex(tires,corner) {
  const own=tires.findIndex(tire=>tire.corner===corner);
  if(own>=0||!hubSide(corner)||tires.some(tire=>hubSide(tire.corner)))return own;
  return tires.findIndex(tire=>tire.corner===corner.replace(/-(left|right)$/,""));
}
// The most points one hub can carry in an armor type with weight factor `weightFactor`.
export const hubMaxPoints=(weightFactor=1)=>Math.floor(HUB_WEIGHT_LIMIT/(HUB_WEIGHT*weightFactor)+1e-8);
// A hub is made of the vehicle's plastic armor type or of its metal armor, never both. Metal takes the metal finish's
// price and weight factors, as a wheelguard's metal does (p. 87).
export const isMetalHub=item=>(data(item).guardMetal?.max??0)>0;
// The {value, max} of the layer a hub is made of, and the update path of that layer.
export const hubArmor=item=>(isMetalHub(item)?data(item).guardMetal:data(item).guardArmor)??{value:0,max:0};
export const hubArmorPath=item=>isMetalHub(item)?"system.guardMetal":"system.guardArmor";
export const metalHubMax=design=>hubMaxPoints(metalFactors(design?.metalFinish)[1]);

// The price and weight of one hub. `factors`: the armor type's [cost, weight] factors.
export function hubConstruction(design,item,factors=[1,1]) {
  const record=data(item);
  if(!hubPositions(design).includes(record.guardCorner))throw new Error("Fit the armored hub to an outside wheel that faces the vehicle's side.");
  // A decoy hub (p. 86) has a fixed price and weight and need not be of the vehicle's armor type.
  if(isDecoyGuard(record)) {
    if((record.guardArmor?.max??0)!==1)throw new Error("A decoy hub carries no armor.");
    return {weight:DECOY_GUARD.weight,cost:DECOY_GUARD.cost};
  }
  const metal=isMetalHub(record);
  if(metal&&(record.guardArmor?.max??0)>0)throw new Error("An armored hub is plastic or metal, not both.");
  if(!metal&&(record.armorType??"plastic")!==(design.armorType??"plastic"))throw new Error("Hub armor must match the vehicle armor material.");
  if(metal)factors=metalFactors(design.metalFinish);
  const points=finite(hubArmor(record).max??0,"Hub armor",{min:1,integer:true}),weight=HUB_WEIGHT*points*factors[1];
  if(weight>HUB_WEIGHT_LIMIT+1e-8)throw new Error(`Hub armor exceeds its ${HUB_WEIGHT_LIMIT} lb limit.`);
  return {weight,cost:HUB_COST*points*factors[0]};
}

export const isHub=item=>data(item).kind===HUB_KIND;
export const installedHubs=items=>items.filter(item=>isHub(item)&&data(item).location!=="cargo");
export const workingHubs=items=>installedHubs(items).filter(item=>(hubArmor(item).value??0)>0);
// The hub that covers tire `index`: at a paired position only the first tire listed there is the outside one.
// A cycle's centre-line wheel has a hub on each side: the one facing `side` covers it, or with no side given (a
// cloud all around the wheel) the first that still has armor.
export function hubForTire(items,tires,index,side) {
  const corner=tires[index]?.corner;
  if(typeof corner!=="string"||tires.findIndex(tire=>tire.corner===corner)!==index)return null;
  const hubs=workingHubs(items).filter(item=>!data(item).onSidecar);
  if(hubSide(corner))return hubs.find(item=>data(item).guardCorner===corner)??null;
  const own=hubs.filter(item=>hubSide(data(item).guardCorner)&&hubTireIndex(tires,data(item).guardCorner)===index);
  return (side===undefined?own[0]:own.find(item=>hubSide(data(item).guardCorner)===side))??null;
}
// A hub stops damage only when the shot comes from the side its wheel faces.
// On a long vehicle the back half of a side is the same side.
export const hubFaces=(corner,side)=>hubSide(corner)!==null&&hubSide(corner)===facingSurface(side);
export function hubIntercept(dice) {
  finite(dice,"Hub interception die",{min:1,max:6,integer:true});
  return dice<=HUB_INTERCEPTION;
}

// The sheet's rows: one for each wheel that can carry a hub, and one for any fitted hub the design no longer has a
// place for (after a change of body or wheel layout), which can only be taken off (`max` 0).
// A metal hub's row says so; its limit is `metalMax` from metalHubMax.
export function hubRows(design,items,weightFactor=1) {
  const hubs=installedHubs(items).filter(item=>!data(item).onSidecar),places=hubPositions(design),max=hubMaxPoints(weightFactor);
  const corners=[...places,...new Set(hubs.map(item=>data(item).guardCorner).filter(corner=>!places.includes(corner)))];
  return corners.map(corner=>{const hub=hubs.find(item=>data(item).guardCorner===corner);return {corner,decoy:Boolean(hub&&isDecoyGuard(hub)),fitted:hub?hubArmor(hub).max??0:0,left:hub?hubArmor(hub).value??0:0,max:places.includes(corner)?max:0,...(hub&&isMetalHub(hub)?{metal:true}:{})};});
}

// What is wrong with a design's hubs beyond each hub's own construction; an empty list when nothing is.
export function hubErrors(items,design) {
  const hubs=installedHubs(items),errors=[];
  // A cycle's wheel takes two hubs, one for each side (p. 85).
  if(isCycle(design)&&["front","rear"].some(end=>new Set(hubs.filter(item=>!data(item).onSidecar&&[`${end}-left`,`${end}-right`].includes(data(item).guardCorner)).map(item=>data(item).guardCorner)).size===1))errors.push("A cycle's wheel needs an armored hub on each side: fit the other side or take this one off.");
  if(hubs.some(item=>(data(item).quantity??1)!==1))errors.push("Record each armored hub as a separate item.");
  if(hubs.some(item=>data(item).onSidecar))errors.push("Armored hubs on a sidecar are not supported yet.");
  const corners=hubs.map(item=>data(item).guardCorner);
  if(new Set(corners).size!==corners.length)errors.push("Install only one armored hub at each wheel position.");
  return errors;
}
