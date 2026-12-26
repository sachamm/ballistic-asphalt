// SPDX-License-Identifier: GPL-3.0-only
// Power drawn by a weapon that also fires ammunition (Compendium 1990, p. 76; issue #27): the magnetic needle gun
// spends a round on every shot and also takes half a unit of the vehicle's stored power. Pure helpers only.
//
// A vehicle's stored power is kept in whole units. When a half unit is needed and none is in hand, a whole unit
// leaves the store and the other half is kept on the vehicle as `powerCredit` (0 or 0.5) for the next draw. The
// store therefore never claims more power than the vehicle has, and beams, trips and recharges keep working in
// whole units.
import {electronicsDrain,electronicsPower} from "./laser-reserve.mjs";
import {beamPowerWorking,beamPowerRefusal} from "./equipment.mjs";
import {shotPower} from "./twin-laser.mjs";

export const NEEDLE_GUN_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:76});
export const NEEDLE_GUN_DRAW=0.5;

// Power a weapon draws for each shot on top of its round; 0 for every other weapon.
// A beam has its own power cost and never a draw on top of it.
export const shotDraw=data=>data?.kind!=="laser"&&Number.isFinite(data?.shotDraw)&&data.shotDraw>0?data.shotDraw:0;
export const powerCredit=vehicle=>vehicle?.powerCredit===0.5?0.5:0;
// Power one shot of a weapon takes from the vehicle: a beam's own cost, or a drawing weapon's draw.
export const weaponPower=data=>data?.kind==="laser"?shotPower(data):shotDraw(data);
// Whole units that must leave the store to supply `cost` (whole units and halves), after the half in hand.
export const powerNeeded=(vehicle,cost)=>Math.max(0,Math.ceil(cost-powerCredit(vehicle)));
export const powerShort=(vehicle,cost,items=[])=>cost>0&&powerNeeded(vehicle,cost)>electronicsPower(vehicle,items);

// A half-unit credit belongs to the weapons bus. It cannot propel the
// vehicle or raise the displayed charge of a battery.
export function weaponDrain(vehicle,items,cost) {
  const needed=powerNeeded(vehicle,cost),plan=electronicsDrain(vehicle,items,needed);
  if(cost>0) {
    const credit=powerCredit(vehicle)+needed-cost;
    plan.fields["system.powerCredit"]=credit;
    plan.rows.push([null,"system.powerCredit",credit]);
  }
  return plan;
}
// The vehicle's stored power and the half in hand after `cost` is drawn. The caller has checked there is enough.
export function powerDrain(vehicle,cost) {
  const needed=powerNeeded(vehicle,cost);
  return {value:Math.max(0,(vehicle?.power?.value??0)-needed),credit:powerCredit(vehicle)+needed-cost};
}
// The update paths for a drain; empty when nothing is drawn.
export function powerDrainUpdate(vehicle,cost) {
  if(!(cost>0))return {};
  const {value,credit}=powerDrain(vehicle,cost);
  return {"system.power.value":value,"system.powerCredit":credit};
}
// Why a drawing weapon cannot fire, as [reason, remedy]; null when it can or draws nothing. `others` is power the
// same volley already takes.
export function drawRefusal(items,vehicle,data,others=0) {
  const draw=shotDraw(data);
  if(!draw)return null;
  if(!beamPowerWorking(items)){const [,remedy]=beamPowerRefusal(items);return ["This weapon draws power for every shot and has no working supply.",remedy];}
  if(powerShort(vehicle,draw+others,items))return [`This weapon draws ${draw===0.5?"half a power unit":`${draw} power units`} a shot; the vehicle has too little power left.`,"Recharge the power unit between encounters."];
  return null;
}
