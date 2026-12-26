// SPDX-License-Identifier: GPL-3.0-only
// The names a player reads for a design's power plant and tire type, from the language file. The keys are what a
// record saves; one with no name in the language file is shown as it is.
import {PLANTS} from "../rules/construction.mjs";

function label(group,key) {
  const path=`BA.${group}.${key}`,text=globalThis.game?.i18n?.localize?.(path);
  return typeof text==="string"&&text&&text!==path?text:String(key);
}
export const plantLabel=key=>label("PowerPlant",key);
export const tireLabel=key=>label("TireType",key);
// A power plant in the designer's list, with its table price and power factors.
export const plantChoiceLabel=key=>`${plantLabel(key)} · $${PLANTS[key][0]} · ${PLANTS[key][4]} power factors`;
// An inventory entry's name as shown. One saved before these names existed carries the key in brackets; the saved
// entry itself is left as it is.
export function partLabel(entry) {
  const name=entry?.name,kind=entry?.system?.kind,key=kind==="plant"?entry.system.plant:kind==="tire"?entry.tireSpec?.tire:null;
  if(!key||typeof name!=="string"||!name.endsWith(` (${key})`))return name;
  return `${name.slice(0,-key.length-2)}(${kind==="plant"?plantLabel(key):tireLabel(key)})`;
}
