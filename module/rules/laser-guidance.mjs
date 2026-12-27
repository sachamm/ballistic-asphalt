// SPDX-License-Identifier: GPL-3.0-only
// Laser guidance (Compendium 1990, pp. 78 and 83; issue #27): a laser tuned to guide rockets, and rockets built to
// follow its beam. Fired together through a link at one target, the laser is aimed; if it hits, each guided rocket
// hits on an unmodified 4 or more on two dice. Without the beam on the target a guided rocket cannot hit.
// Pure helpers only.
import {finite} from "./validation.mjs";

export const GUIDANCE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:83});
// Tuning one laser to guide, and building one rocket to be guided.
export const GUIDANCE_LASER_COST=500;
export const GUIDED_ROCKET_COST=200;
// A guided rocket hits on this or more, on two dice with no modifiers.
export const GUIDED_HIT=4;

const data=item=>item.system??item;
export const guidingLaser=system=>system?.kind==="laser"&&system.guidanceLink===true&&system.pulse!==true;
export const guidedRocket=system=>system?.laserGuided===true;
// An installed vehicle laser can be tuned; an installed rocket weapon can be built guided.
// A pulse laser cannot guide (p. 78).
export const canGuide=item=>item.type==="weapon"&&data(item).kind==="laser"&&data(item).personal!==true&&data(item).pulse!==true;
export const canBeGuided=item=>item.type==="weapon"&&data(item).repairClass==="rocket"&&data(item).personal!==true&&data(item).kind!=="laser"&&data(item).radarSeeking!==true;

// What fitting guidance adds to the item's prices: {field, amount}. A laser pays once. A launcher that is reloaded
// pays on each round; a rocket that is fired once and gone pays on itself, a pod for each rocket it holds.
export function guidancePrice(item) {
  const system=data(item);
  if(canGuide(item))return {field:"cost",amount:GUIDANCE_LASER_COST};
  if(!canBeGuided(item))throw new Error("Laser guidance fits a vehicle laser or a rocket weapon.");
  if(system.disposable===true||!(system.ammoCost>0))return {field:"cost",amount:GUIDED_ROCKET_COST*(system.rocketPod?Math.max(1,finite(system.rockets??1,"Rockets",{min:0,integer:true})):1)};
  return {field:"ammoCost",amount:GUIDED_ROCKET_COST};
}
// The field a fitted item's guidance price sits in, to take it off again.
export const guidancePriceField=item=>canGuide(item)||data(item).disposable===true||!(data(item).ammoCost>0)?"cost":"ammoCost";

// One guided rocket's attack. `beam`: the guiding laser hit the same target in this volley. `dice`: its two dice,
// rolled only when there is a beam. `bonus`: optional homing-beacon modifier (+2, 2036 Catalog p. 33).
export function guidedAttack({beam,dice=null,inArc=true,range=0,maxRange=Infinity,bonus=0}) {
  if(!beam)return {dice:null,modifiers:{},total:null,required:GUIDED_HIT,guided:true,beam:false,hit:false};
  finite(dice,"Guidance roll",{min:2,max:12,integer:true});
  finite(bonus,"Guidance bonus");
  const total=dice+bonus,modifiers=bonus?{limpetBeacon:bonus}:{};
  return {dice,modifiers,total,required:GUIDED_HIT,guided:true,beam:true,hit:inArc&&range<=maxRange&&dice!==2&&total>=GUIDED_HIT};
}
