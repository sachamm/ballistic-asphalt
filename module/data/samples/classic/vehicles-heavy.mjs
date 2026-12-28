// SPDX-License-Identifier: GPL-3.0-only
import { CLASSIC_VEHICLE_ROSTER } from "./catalog-roster.mjs";
import { ROAD } from "./vehicles-heavy-road.mjs";
import { AIR } from "./vehicles-heavy-air.mjs";
import { MAIL } from "./vehicles-heavy-mail.mjs";
import { BRIDGE } from "./vehicles-heavy-bridge.mjs";
import { EXPEDITION } from "./vehicles-heavy-expedition.mjs";

function deepFreeze(value) {
  if (!value || typeof value !== "object") return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

const order = new Map(CLASSIC_VEHICLE_ROSTER.map((v, i) => [v.key, i]));
export const CLASSIC_HEAVY_VEHICLES = deepFreeze(
  [...ROAD, ...AIR, ...MAIL, ...BRIDGE, ...EXPEDITION].sort((a, b) => order.get(a.key) - order.get(b.key))
);
export const CLASSIC_HEAVY_VEHICLE_BY_KEY = Object.freeze(
  Object.fromEntries(CLASSIC_HEAVY_VEHICLES.map(v => [v.key, v]))
);

// Each trailer is a separate load. Attach one at a time to its assigned tractor.
export const CLASSIC_TRACTOR_BY_TRAILER = Object.freeze({
  "cv-folio": "cv-tally",
  "cv-leaf": "cv-quire",
  "cv-binding": "cv-quire",
  "cv-index": "cv-spine",
  "cv-atlas": "cv-spine"
});
