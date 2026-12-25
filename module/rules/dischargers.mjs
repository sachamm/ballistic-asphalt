// SPDX-License-Identifier: GPL-3.0-only
// One-shot dischargers (Compendium 1990, p. 85; issue #27): a single dropped-weapon charge fixed to the outside of
// one facing. It takes no space, is used up when fired, and can be knocked off when its facing is hit.
// Pure helpers only.
import {counterSize,vehicleFamily} from "./vehicles.mjs";

// One discharger for each 7.5 feet of the facing it is on.
export const DISCHARGER_SPACING_FEET=7.5;
export const DISCHARGER_WEIGHT=5;
// A weapon hit on the facing knocks one off on this roll of one die.
export const DISCHARGER_LOSS_ROLL=1;
export const DISCHARGER_FACINGS=Object.freeze(["front","rear","left","right","top","underbody"]);

export const isDischarger=data=>data?.discharger===true;

// How many dischargers each facing holds: the facing's length over 7.5 feet. The front and rear are as wide as the
// counter, the sides, top and underbody as long. A cycle has front and rear mounts only.
export function dischargerCapacity(body) {
  const size=counterSize(body,1),across=Math.floor(size.width/DISCHARGER_SPACING_FEET),along=Math.floor(size.height/DISCHARGER_SPACING_FEET),cycle=vehicleFamily(body)==="cycle";
  return Object.freeze({front:across,rear:across,left:cycle?0:along,right:cycle?0:along,top:cycle?0:along,underbody:cycle?0:along});
}

// What is wrong with a design's dischargers; an empty list when nothing is. `items`: item records or their system data.
export function dischargerErrors(items,body) {
  const mounted=items.map(item=>item.system??item).filter(data=>isDischarger(data)&&data.location!=="cargo"),errors=[];
  if(!mounted.length)return errors;
  if(mounted.some(data=>data.onSidecar))errors.push("Mount dischargers on the main vehicle, not a sidecar.");
  if(mounted.some(data=>!data.onSidecar&&!DISCHARGER_FACINGS.includes(data.mount)))errors.push("A discharger is fixed to one facing: front, rear, left, right, top or underbody.");
  if(mounted.some(data=>(data.quantity??1)!==1))errors.push("Record each discharger as a separate item.");
  const capacity=dischargerCapacity(body);
  for(const facing of DISCHARGER_FACINGS) {
    const count=mounted.filter(data=>data.mount===facing&&!data.onSidecar).length;
    if(count>capacity[facing])errors.push(capacity[facing]?`The ${facing} holds ${capacity[facing]} ${capacity[facing]===1?"discharger":"dischargers"}; ${count} are mounted there.`:`This vehicle cannot mount a discharger on its ${facing}.`);
  }
  return errors;
}

// The dischargers a hit on their facing destroys. `ids`: the working dischargers there, in a fixed order.
// A collision or roll destroys them all; a weapon hit destroys the first on a die roll of 1.
export function dischargersLost(ids,{collision=false,die=null}={}) {
  if(!ids.length)return [];
  if(collision)return [...ids];
  if(!Number.isInteger(die)||die<1||die>6)throw new Error("A discharger's loss needs one die.");
  return die===DISCHARGER_LOSS_ROLL?[ids[0]]:[];
}
