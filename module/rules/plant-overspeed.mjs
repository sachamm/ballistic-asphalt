// SPDX-License-Identifier: GPL-3.0-only
// Deliberate forward overspeed. Compendium 1990 pp. 53-54 and Classic p. 50.
import {podded} from "./weapon-pods.mjs";
import {finite,die} from "./validation.mjs";

export const OVERSPEED_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:53});

// A started band risks damage. Only a complete band costs charge.
// The gas modifier uses road speed, not the excess over the rating.
export function plantStrain(speed,limit,gas,slowing) {
  const excess=finite(speed,"Speed",{max:300})-finite(limit,"Rated speed",{min:0});
  if(excess<=0)return null;
  if(gas)return {power:0,dice:0,modifier:slowing?0:Math.ceil(speed/20)};
  return {power:Math.floor(excess/10),dice:slowing?0:Math.ceil(excess/10),modifier:0};
}

export function strainDamage(dice) {
  return dice.filter(value=>die(value)>=3).length;
}

// The vehicle model places the plant beside the crew and one weapon bank.
// A sidecar, pod, cargo hold or external discharger is outside that compartment.
export function adjacentWeapons(items,plant) {
  const bank=plant.system.location==="rearPlant"?"rear":"front";
  return items.filter(item=>{
    const s=item.system;
    return item.type==="weapon"&&s.mount===bank&&s.location!=="cargo"&&!s.onSidecar&&
      !s.discharger&&!s.dropped&&!s.inCarrier&&!s.onRack&&!podded(item)&&s.durability?.value>0;
  });
}
