// SPDX-License-Identifier: GPL-3.0-only
import {BOWL_PIT} from "./maps-bowl-pit.mjs";
import {OVAL_YARD} from "./maps-oval-yard.mjs";
import {OVERPASS_CANYON} from "./maps-overpass-canyon.mjs";
import {CROSSROADS} from "./maps-crossroads.mjs";
import {STOPS} from "./maps-stops.mjs";
import {MILITARY} from "./maps-military.mjs";
import {CROSSINGS} from "./maps-crossings.mjs";
import {FLATS_QUARRY} from "./maps-flats-quarry.mjs";

// Keep imported scene edits isolated from the catalog and later imports.
function freezeMap(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeMap(child);
    Object.freeze(value);
  }
  return value;
}

export const DELUXE_MAPS = freezeMap([
  ...BOWL_PIT, ...OVAL_YARD, ...OVERPASS_CANYON, ...CROSSROADS,
  ...STOPS, ...MILITARY, ...CROSSINGS, ...FLATS_QUARRY
]);
export const DELUXE_MAP_BY_KEY = Object.freeze(Object.fromEntries(DELUXE_MAPS.map(map => [map.key, map])));
