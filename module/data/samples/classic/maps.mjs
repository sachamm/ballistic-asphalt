// SPDX-License-Identifier: GPL-3.0-only
import {SWITCHBANK_LANTERN} from "./maps-switchbank-lantern.mjs";
import {GLASSHOUSE_RELAY} from "./maps-glasshouse-relay.mjs";
import {CEDAR_SUBSIDENCE} from "./maps-cedar-subsidence.mjs";
import {GRAVITY} from "./maps-gravity.mjs";

function freezeMap(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeMap(child);
    Object.freeze(value);
  }
  return value;
}

export const CLASSIC_MAPS = freezeMap([
  ...SWITCHBANK_LANTERN, ...GLASSHOUSE_RELAY, ...CEDAR_SUBSIDENCE, ...GRAVITY
]);
export const CLASSIC_MAP_BY_KEY = Object.freeze(Object.fromEntries(CLASSIC_MAPS.map(map => [map.key, map])));
