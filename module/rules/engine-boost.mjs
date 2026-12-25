// SPDX-License-Identifier: GPL-3.0-only
// What changes a combustion engine's acceleration and top speed from turn to turn (issue #28): turbo lag and the
// boost bottle (Compendium, second edition, 1990, pp. 52-53), and the combined turbocharger and supercharger's extra
// acceleration at speed (2036 Catalog Update, 1986, p. 37). Our readings are in docs/rules-sources.md. Pure rules.
import {finite,nonnegative} from "./validation.mjs";
import {ENGINE_MODS,NITROUS} from "./gasoline.mjs";

const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const SPEED_STEP=5;
const dataOf=item=>item?.system??item;

// The boost bottle as a new item (p. 53): a separate one-space part, used once and refilled.
export const BOOST_BOTTLE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:53});
export const BOOST_REFILL=Object.freeze({cost:200,source:Object.freeze({publication:"dueltrack-1986",page:7})});
export const boostBottlePart=()=>({name:"Boost bottle",type:"component",flags:{"ballistic-asphalt":{source:{...BOOST_BOTTLE_SOURCE}}},
  system:{kind:"boostBottle",location:"equipment",cost:NITROUS.cost,weight:NITROUS.weight,spaces:NITROUS.spaces,durability:{value:1,max:1},gas:{spent:false}}});
export const boostBottleItem=item=>dataOf(item)?.kind==="boostBottle";
export const bottleSpent=item=>dataOf(item)?.gas?.spent===true;
// The installed, working bottles that are still full.
export const fullBottles=items=>items.filter(item=>boostBottleItem(item)&&dataOf(item).location!=="cargo"&&!dataOf(item).onSidecar&&dataOf(item).durability?.value>0&&!bottleSpent(item));

// Turbo lag. The record is {encounter, turn}: the last turn the vehicle spent at full acceleration. A plain
// turbocharger gives its bonus on the turn after one.
export const turboSpooled=(record,{encounter,turn})=>plain(record)&&record.encounter===encounter&&record.turn===turn-1;
// The boost record is {encounter, opened}: the turn a bottle was opened. It lasts that turn and the four after it.
export function boostPhase(record,{encounter,turn}) {
  if(!plain(record)||record.encounter!==encounter||!Number.isSafeInteger(record.opened))return "none";
  return turn<record.opened+NITROUS.turns?"active":"over";
}
export const boostTurnsLeft=(record,{turn})=>Math.max(0,record.opened+NITROUS.turns-turn);

// The acceleration and top speed for this turn's speed change. `acceleration` and `topSpeed` are the vehicle's own
// figures; an engine that cannot accelerate at all gains nothing.
export function boostedLimits({acceleration,topSpeed,speed=0,mods=[],spooled=false,boosting=false}) {
  nonnegative(acceleration,"Acceleration");nonnegative(topSpeed,"Top speed");finite(speed,"Speed");
  const notes=[];let gain=0;
  if(acceleration>0) {
    if(mods.includes("turbo")&&spooled){gain+=ENGINE_MODS.turbo.acceleration;notes.push(`turbocharger +${ENGINE_MODS.turbo.acceleration} mph`);}
    const combined=ENGINE_MODS.turboSupercharger;
    if(mods.includes("turboSupercharger")&&Math.abs(speed)>=combined.fastFrom){gain+=combined.fastAcceleration;notes.push(`combined unit at ${combined.fastFrom} mph or more +${combined.fastAcceleration} mph`);}
    if(boosting){gain+=NITROUS.acceleration;notes.push(`boost bottle +${NITROUS.acceleration} mph`);}
  }
  return {acceleration:acceleration+gain,topSpeed:boosting?topSpeed*NITROUS.topSpeedFactor:topSpeed,notes};
}
// Whether a speed change is a turn at full acceleration: it gains all the limits allow.
export function fullAcceleration({speed,target,acceleration,topSpeed}) {
  const gain=Math.abs(target)-Math.abs(speed),limit=target<0?topSpeed/5:topSpeed;
  return gain>0&&(gain>=acceleration||Math.abs(target)+SPEED_STEP>limit);
}
// The top speed in the direction of travel: reverse is a fifth of it.
export const directionLimit=(speed,topSpeed)=>speed<0?nonnegative(topSpeed,"Top speed")/5:nonnegative(topSpeed,"Top speed");
// After the boost, a vehicle above its own top speed for its direction loses 10 mph a turn until it is back at or
// under it. Returns the new speed, or null when nothing is due.
export function boostSlowing({speed,topSpeed}) {
  const size=Math.abs(finite(speed,"Speed"));
  return size>directionLimit(speed,topSpeed)?Math.sign(speed)*Math.max(0,size-NITROUS.slowing):null;
}
// Why a bottle cannot be opened now, or "".
export function boostRefusal({bottles,phase,fuel,running}) {
  if(!bottles)return "This vehicle has no full boost bottle installed.";
  if(phase==="active")return "A boost bottle is already open; only one works at a time.";
  if(!running)return "The engine must be running to use a boost bottle.";
  if(fuel<NITROUS.fuel)return `A boost bottle burns ${NITROUS.fuel} gallon of fuel; the tanks hold less.`;
  return "";
}
