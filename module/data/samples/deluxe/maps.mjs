// SPDX-License-Identifier: GPL-3.0-only
import {BOWL_PIT} from "./maps-bowl-pit.mjs";
import {OVAL_YARD} from "./maps-oval-yard.mjs";
import {OVERPASS_CANYON} from "./maps-overpass-canyon.mjs";
import {CROSSROADS} from "./maps-crossroads.mjs";

// Keep imported scene edits isolated from the catalog and later imports.
function freezeMap(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeMap(child);
    Object.freeze(value);
  }
  return value;
}

export const DELUXE_MAPS = freezeMap([...BOWL_PIT, ...OVAL_YARD, ...OVERPASS_CANYON, ...CROSSROADS]);
export const DELUXE_MAP_BY_KEY = Object.freeze(Object.fromEntries(DELUXE_MAPS.map(map => [map.key, map])));
