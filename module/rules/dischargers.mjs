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
// A discharger whose charge bursts where it sits and lays no field (p. 85). `burstCharge` names the grenade
// payload it bursts as (module/rules/grenade-payloads.mjs): needles reach people on foot and exposed cycle riders
// within 2 inches and harm no tire or vehicle part; the close-defense charge does its die to everything within 1 inch.
export const BURST_CHARGES=Object.freeze(["needles","closeDefense"]);
export const burstChargeOf=data=>isDischarger(data)&&BURST_CHARGES.includes(data?.burstCharge)?data.burstCharge:"";
// The charge sits just outside its facing: this far from the counter's edge, in inches.
export const CHARGE_STANDOFF=0.125;
// Where a charge bursts, in inches forward and to the right of the counter's centre: just outside the middle of a
// side facing, or at the centre for one on the top or underbody.
export function burstChargeOffset(mount,length,width) {
  if(!DISCHARGER_FACINGS.includes(mount))throw new Error("A discharger is fixed to one facing: front, rear, left, right, top or underbody.");
  if(mount==="front"||mount==="rear")return {forward:(mount==="front"?1:-1)*(length/2+CHARGE_STANDOFF),right:0};
  if(mount==="left"||mount==="right")return {forward:0,right:(mount==="right"?1:-1)*(width/2+CHARGE_STANDOFF)};
  return {forward:0,right:0};
}
// A charge on the top or underbody bursts over or under its own vehicle, which then shields no one from it.
export const chargeClearsOwnVehicle=mount=>mount==="top"||mount==="underbody";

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
