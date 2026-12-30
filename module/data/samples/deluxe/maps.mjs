// SPDX-License-Identifier: GPL-3.0-only
import {BOWL_PIT} from "./maps-bowl-pit.mjs";
import {OVAL_YARD} from "./maps-oval-yard.mjs";
import {OVERPASS_CANYON} from "./maps-overpass-canyon.mjs";
import {CROSSROADS} from "./maps-crossroads.mjs";
import {STOPS} from "./maps-stops.mjs";
import {MILITARY} from "./maps-military.mjs";
import {CROSSINGS} from "./maps-crossings.mjs";
import {FLATS_QUARRY} from "./maps-flats-quarry.mjs";
import {LARGE_MAPS} from "./maps-large.mjs";
import {PANORAMIC_MAPS} from "./maps-panoramic.mjs";
import {GRAND_SQUARE_MAPS} from "./maps-grand-square.mjs";
import {COLOSSAL_MAPS} from "./maps-colossal.mjs";
import {MEGA_MAPS} from "./maps-mega.mjs";
import {GRAND_CORRIDOR_MAPS} from "./maps-grand-corridor.mjs";
import {TITAN_MAPS} from "./maps-titan.mjs";

// Keep imported scene edits isolated from the catalog and later imports.
function freezeMap(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeMap(child);
    Object.freeze(value);
  }
  return value;
}

export const DELUXE_EXPANDED_MAPS = freezeMap([
  ...LARGE_MAPS, ...PANORAMIC_MAPS, ...GRAND_SQUARE_MAPS, ...COLOSSAL_MAPS,
  ...MEGA_MAPS, ...GRAND_CORRIDOR_MAPS, ...TITAN_MAPS
]);

export const DELUXE_MAPS = freezeMap([
  ...BOWL_PIT, ...OVAL_YARD, ...OVERPASS_CANYON, ...CROSSROADS,
  ...STOPS, ...MILITARY, ...CROSSINGS, ...FLATS_QUARRY,
  ...DELUXE_EXPANDED_MAPS
]);
export const DELUXE_MAP_BY_KEY = Object.freeze(Object.fromEntries(DELUXE_MAPS.map(map => [map.key, map])));
