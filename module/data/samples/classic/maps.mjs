// SPDX-License-Identifier: GPL-3.0-only
import {SWITCHBANK_LANTERN} from "./maps-switchbank-lantern.mjs";
import {GLASSHOUSE_RELAY} from "./maps-glasshouse-relay.mjs";
import {CEDAR_SUBSIDENCE} from "./maps-cedar-subsidence.mjs";
import {GRAVITY} from "./maps-gravity.mjs";
import {STOPS} from "./maps-stops.mjs";
import {BASES} from "./maps-bases.mjs";
import {DOCK} from "./maps-dock.mjs";
import {UPLANDS} from "./maps-uplands.mjs";
import {WETLANDS} from "./maps-wetlands.mjs";

function freezeMap(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeMap(child);
    Object.freeze(value);
  }
  return value;
}

export const CLASSIC_MAPS = freezeMap([
  ...SWITCHBANK_LANTERN, ...GLASSHOUSE_RELAY, ...CEDAR_SUBSIDENCE, ...GRAVITY,
  ...STOPS, ...BASES, ...DOCK, ...UPLANDS, ...WETLANDS
]);
export const CLASSIC_MAP_BY_KEY = Object.freeze(Object.fromEntries(CLASSIC_MAPS.map(map => [map.key, map])));
