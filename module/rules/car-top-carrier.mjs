// SPDX-License-Identifier: GPL-3.0-only
import {occupiesTurretPosition} from "./turrets.mjs";
// Car-top carrier (Compendium 1990, p. 88; issue #27): a box of two, four or six cargo spaces on a car's roof,
// with plastic armor of its own on five sides. It can be aimed at as a target of its own: its armor on the side
// struck takes the damage, then the cargo inside it. Pure helpers only.
import {finite} from "./validation.mjs";
import {vehicleFamily,isRacingBody} from "./vehicles.mjs";

export const CARRIER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:88});
export const CARRIER_KIND="carTopCarrier";
// Price and weight of the carrier by its cargo spaces, and of one point of its plastic armor.
export const CARRIER_SIZES=Object.freeze({
  2:Object.freeze({cost:100,weight:50,armorCost:5,armorWeight:2}),
  4:Object.freeze({cost:200,weight:100,armorCost:7,armorWeight:3}),
  6:Object.freeze({cost:400,weight:150,armorCost:11,armorWeight:6})});
// The five sides that carry its armor. The book's "back" is the rear here.
export const CARRIER_FACES=Object.freeze(["front","rear","left","right","top"]);
// The sides a shot from the ground can be aimed at.
export const CARRIER_AIM_FACES=Object.freeze(["front","rear","left","right"]);
// A vehicle carrying one loses this share of its top speed.
export const CARRIER_SPEED_FACTOR=0.9;
export const CARRIER_BODIES=Object.freeze(["subcompact","compact","midsize","sedan","luxury","wagon","pickup","camper","van"]);

const data=item=>item?.system??item??{};
const count=item=>data(item).quantity??1;
export const isCarrier=item=>data(item).kind===CARRIER_KIND;
export const fittedCarriers=items=>items.filter(item=>isCarrier(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const fittedCarrier=items=>fittedCarriers(items)[0]??null;
// Cargo carried in the carrier, outside the body. Cargo that fell off a cargo rack is on neither.
export const inCarrier=item=>data(item).location==="cargo"&&data(item).inCarrier===true&&data(item).dropped!==true;
export const carrierCargo=items=>items.filter(inCarrier);
const spacesOf=item=>((Number(data(item).spaces)||0)+(data(item).magazines?.length??0))*count(item);
export const carrierSpacesUsed=items=>carrierCargo(items).reduce((total,item)=>total+spacesOf(item),0);
export const carrierArmor=(item,face)=>data(item).carrierArmor?.[face]?.value??0;
export const carrierArmorMax=(item,face)=>data(item).carrierArmor?.[face]?.max??0;
// The largest carrier a body takes: no more than a third of its spaces.
export function bodyCarrierCapacity(body,spaces) {
  if(!CARRIER_BODIES.includes(body)||vehicleFamily(body)==="cycle"||isRacingBody(body))return 0;
  return [6,4,2].find(size=>size<=finite(spaces,"Body spaces",{min:0})/3+1e-8)??0;
}
// The price and weight of a carrier with its armor.
export function carrierConstruction(item) {
  const record=data(item),size=CARRIER_SIZES[record.capacity];
  if(!size)throw new Error("A car-top carrier holds two, four or six spaces.");
  const points=CARRIER_FACES.reduce((total,face)=>total+finite(carrierArmorMax(record,face),"Carrier armor",{min:0,integer:true}),0);
  return {cost:size.cost+size.armorCost*points,weight:size.weight+size.armorWeight*points};
}
export const carrierTopSpeed=speed=>Math.floor(speed*CARRIER_SPEED_FACTOR/2.5+1e-8)*2.5;

// What is wrong with a design's carrier and the cargo in it; an empty list when nothing is.
// `spaces`: the body's own spaces; `streamlined`: the design's body option.
export function carrierErrors(items,{body,spaces,streamlined=false}={}) {
  const carriers=fittedCarriers(items),errors=[];
  if(items.some(item=>isCarrier(item)&&data(item).onSidecar&&data(item).location!=="cargo"))errors.push("A car-top carrier goes on a car's roof, not on a sidecar.");
  if(items.some(item=>data(item).inCarrier===true&&data(item).location!=="cargo"))errors.push("A car-top carrier holds only cargo.");
  if(items.some(item=>data(item).inCarrier===true&&data(item).onRack===true))errors.push("Cargo is in the car-top carrier or on the cargo rack, not both.");
  const carried=carrierCargo(items);
  if(!carriers.length) {
    if(carried.length)errors.push("Cargo is recorded in a car-top carrier the vehicle does not have.");
    return errors;
  }
  if(carriers.reduce((total,item)=>total+count(item),0)>1)errors.push("Install only one car-top carrier.");
  const carrier=carriers[0],limit=bodyCarrierCapacity(body,spaces);
  if(!limit)errors.push("Only a car carries a car-top carrier.");
  else if((data(carrier).capacity??0)>limit)errors.push("A car-top carrier holds no more than a third of the body's spaces.");
  if(streamlined)errors.push("A streamlined body cannot carry a car-top carrier.");
  if(items.some(occupiesTurretPosition))errors.push("A vehicle with a turret cannot carry a car-top carrier.");
  if(items.some(item=>data(item).kind==="weaponPod"&&data(item).mount==="top"&&data(item).location!=="cargo"))errors.push("A vehicle with a weapon pod on top cannot carry a car-top carrier.");
  try{carrierConstruction(carrier);}catch(error){errors.push(error.message);}
  if(CARRIER_FACES.some(face=>carrierArmor(carrier,face)>carrierArmorMax(carrier,face)))errors.push("Carrier armor exceeds the points it was built with.");
  if(carrierSpacesUsed(items)>(data(carrier).capacity??0)+1e-8)errors.push("Car-top carrier capacity exceeded.");
  return errors;
}
// Whether one more packed item fits in the carrier, or why not.
export function carrierLoadRefusal(items,item) {
  if(!item||data(item).location!=="cargo")return "Choose an item packed as cargo.";
  const carrier=fittedCarrier(items);
  if(!carrier)return "This vehicle has no car-top carrier.";
  if(!inCarrier(item)&&carrierSpacesUsed(items)+spacesOf(item)>(data(carrier).capacity??0)+1e-8)return `The car-top carrier holds ${data(carrier).capacity} spaces.`;
  return "";
}
// Why a carrier cannot be aimed at on a side, or "".
export function carrierAimRefusal(items,side) {
  if(!fittedCarrier(items))return "The target has no car-top carrier.";
  return CARRIER_AIM_FACES.includes(side)?"":"A car-top carrier is aimed at on its front, rear, left or right side.";
}
// Damage to the carrier on one side: its armor there first, then the cargo inside in the order listed. Whatever is
// left goes no further. `cargo`: [{id,value}] with each item's remaining damage points.
export function carrierDamage(amount,{armor=0,cargo=[]}={}) {
  let left=finite(amount,"Damage",{min:0,integer:true});
  const armorLost=Math.min(left,finite(armor,"Carrier armor",{min:0,integer:true}));left-=armorLost;
  const changes=[];
  for(const item of cargo) {
    if(!left)break;
    const taken=Math.min(left,Math.max(0,finite(item.value,"Cargo damage points",{integer:true})));
    if(taken){changes.push({id:item.id,from:item.value,value:item.value-taken});left-=taken;}
  }
  return {armorLost,changes,excess:left};
}
// The sheet's panel.
export function carrierPanel(items,{body,spaces}={}) {
  const carrier=fittedCarrier(items),max=bodyCarrierCapacity(body,spaces);
  const row=item=>({id:item.id??item._id,name:item.name,spaces:spacesOf(item)});
  const carried=carrierCargo(items).map(row);
  return {fitted:Boolean(carrier),max,sizes:Object.keys(CARRIER_SIZES).map(Number).filter(size=>size<=max).map(size=>({value:size,selected:size===(data(carrier).capacity??2)})),
    capacity:carrier?data(carrier).capacity:0,used:carrierSpacesUsed(items),
    faces:CARRIER_FACES.map(face=>({face,value:carrier?carrierArmor(carrier,face):0,max:carrier?carrierArmorMax(carrier,face):0})),
    carried,loose:carrier?items.filter(item=>data(item).location==="cargo"&&!inCarrier(item)&&data(item).onRack!==true&&data(item).dropped!==true).map(row):[]};
}
