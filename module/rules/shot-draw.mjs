// SPDX-License-Identifier: GPL-3.0-only
// Power drawn by a weapon that also fires ammunition (Compendium 1990, p. 76; issue #27): the magnetic needle gun
// spends a round on every shot and also takes half a unit of the vehicle's stored power. Pure helpers only.
//
// A vehicle's stored power is kept in whole units. A half unit drawn is kept as `powerOwed` on the vehicle (0 or
// 0.5): the next half drawn makes a whole unit, which then leaves the store. What the vehicle can still supply is
// its stored power less what it owes.
import {beamPowerWorking,beamPowerRefusal} from "./equipment.mjs";
import {shotPower} from "./twin-laser.mjs";

export const NEEDLE_GUN_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:76});
export const NEEDLE_GUN_DRAW=0.5;

// Power a weapon draws for each shot on top of its round; 0 for every other weapon.
export const shotDraw=data=>Number.isFinite(data?.shotDraw)&&data.shotDraw>0?data.shotDraw:0;
export const powerOwed=vehicle=>vehicle?.powerOwed===0.5?0.5:0;
// What the vehicle can still supply.
export const powerAvailable=vehicle=>Math.max(0,(vehicle?.power?.value??0)-powerOwed(vehicle));
// Power one shot of a weapon takes from the vehicle: a beam's own cost, or a drawing weapon's draw.
export const weaponPower=data=>data?.kind==="laser"?shotPower(data):shotDraw(data);
// The vehicle's stored power and what it owes after `cost` units are drawn. The caller has checked there is enough.
export function powerDrain(vehicle,cost) {
  const total=cost+powerOwed(vehicle),whole=Math.floor(total);
  return {value:Math.max(0,(vehicle?.power?.value??0)-whole),owed:total-whole};
}
// The update paths for a drain; empty when nothing is drawn.
export function powerDrainUpdate(vehicle,cost) {
  if(!(cost>0))return {};
  const {value,owed}=powerDrain(vehicle,cost);
  return {"system.power.value":value,"system.powerOwed":owed};
}
// Why a drawing weapon cannot fire, as [reason, remedy]; null when it can or draws nothing. `others` is power the
// same volley already takes.
export function drawRefusal(items,vehicle,data,others=0) {
  const draw=shotDraw(data);
  if(!draw)return null;
  if(!beamPowerWorking(items)){const [,remedy]=beamPowerRefusal(items);return ["This weapon draws power for every shot and has no working supply.",remedy];}
  if(draw+others>powerAvailable(vehicle))return [`This weapon draws ${draw===0.5?"half a power unit":`${draw} power units`} a shot; the vehicle has too little power left.`,"Recharge the power unit between encounters."];
  return null;
}
