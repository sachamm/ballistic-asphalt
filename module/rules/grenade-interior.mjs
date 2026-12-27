// SPDX-License-Identifier: GPL-3.0-only
import {insideCargo} from "./cargo-racks.mjs";
import {sealFitted} from "./crew-seal.mjs";
import {plantItem} from "./second-plant.mjs";
// A grenade that goes off inside the vehicle it was thrown from (Classic p. 35:
// a natural 2 or 3 drops it inside). Classic gives no outcome; Sacha decided it
// on 2026-12-23 (docs/rules-sources.md): every occupant takes the payload's
// personal damage with no vehicle armor between, and for blast-damage payloads
// every interior component takes the full damage roll.
import {GRENADE_BLASTS} from "./grenade-payloads.mjs";
import {die} from "./validation.mjs";
import {componentArmorShield,componentArmorSplit} from "./component-armor.mjs";

// Whether a payload does blast damage (the GRENADE_BLASTS payloads). Smoke,
// paint, burning oil and the inert device do none, so no interior damage.
export const interiorBlastPayload=type=>Object.hasOwn(GRENADE_BLASTS,type);

// The components inside the body that a blast there reaches: the body's weapons
// (not turret weapons, which sit in the turret), its power plants and its cargo.
// Sidecar items are outside the body. These are the item components the
// existing interior-damage path can damage; crew take their own personal hits.
// Cargo hung on a cargo rack, or fallen off with it, is not inside (Catalog from Hell 1992, p. 79).
export function interiorComponents(items) {
  return items.filter(item=>!item.system.onSidecar&&Number.isSafeInteger(item.system.durability?.value)&&(insideCargo(item)||(item.type==="weapon"&&!item.system.pintle&&!["turret","turretBack"].includes(item.system.mount))||plantItem(item)||item.system.kind==="fuelTank"||sealFitted(item)));
}

// Every interior component loses the full roll from its DP; a rocket pod loses
// two rockets per DP lost, as for any other interior hit. Components already
// at 0 DP are unchanged and left out.
export function interiorComponentDamage(components,roll) {
  die(roll);
  return components.filter(item=>item.system.durability.value>0).map(item=>{
    // Component armor stops the blast before the part (Compendium 1990 p. 85).
    const before=item.system.durability.value,armor=componentArmorShield(item.system),left=componentArmorSplit(before,armor,before+armor-roll),after=left.durability,pod=Boolean(item.system.rocketPod),rockets=item.system.rockets??0;
    return {id:item.id,name:item.name,from:{durability:before,...(pod?{rockets}:{}),...(armor?{armor}:{})},to:{durability:after,...(pod?{rockets:Math.max(0,rockets-2*(before-after))}:{}),...(armor?{armor:left.armor}:{})}};
  });
}
