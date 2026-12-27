// SPDX-License-Identifier: GPL-3.0-only
// A cover over one weapon's firing port (Compendium, second edition, 1990, p. 82; issue #27): it hides the port until
// the weapon's first shot blows it away. Pure helpers only; our readings are in docs/rules-sources.md.
import {isBomb} from "./aerial-ordnance.mjs";
import {requireAllowedSource} from "./publications.mjs";

export const PORT_PATCH_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:82});
export const PORT_PATCH=Object.freeze({cost:100,weight:10});
export const PORT_PATCH_STATES=Object.freeze(["","whole","blown"]);

const data=item=>item?.system??item;
export const portPatched=weapon=>weapon?.portPatch==="whole";
// A port in the vehicle's own skin: not a gun on a pintle, a weapon carried by hand, or ordnance slung outside.
export function patchCandidate(item) {
  const weapon=data(item);
  return item?.type==="weapon"&&!weapon.pintle&&!weapon.personal&&weapon.location!=="cargo"&&(weapon.quantity??1)===1&&!isBomb(weapon);
}
// What the cover adds to the vehicle. As with ammunition that has been fired, one that is blown away still counts.
export const patchLoad=weapon=>({cost:weapon?.portPatch?PORT_PATCH.cost:0,weight:weapon?.portPatch?PORT_PATCH.weight:0});
export const installedPatch=weapon=>weapon?.location==="cargo"?{cost:0,weight:0}:patchLoad(weapon);
// Added to the one update that spends a shot.
export const blownPatch=weapon=>portPatched(weapon)?{"system.portPatch":"blown"}:{};

export function patchChange(item,job,publications) {
  if(!item||!["fitPortPatch","removePortPatch"].includes(job))throw new Error("Choose an installed weapon.");
  if(job==="removePortPatch") {
    if(!data(item).portPatch)throw new Error("This weapon has no cover over its firing port.");
    return {portPatch:""};
  }
  if(!patchCandidate(item))throw new Error("Choose one weapon installed in the vehicle.");
  if(portPatched(data(item)))throw new Error("This weapon's firing port is already covered.");
  requireAllowedSource("Firing-port cover",PORT_PATCH_SOURCE,publications);
  return {portPatch:"whole"};
}
