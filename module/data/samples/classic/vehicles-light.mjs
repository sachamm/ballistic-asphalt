// SPDX-License-Identifier: GPL-3.0-only
import { LOCAL } from "./vehicles-local.mjs";
import { RACING } from "./vehicles-racing.mjs";
import { FIELD } from "./vehicles-field.mjs";
import { PATROL } from "./vehicles-patrol.mjs";
import { CYCLES } from "./vehicles-cycles.mjs";
import { CLASSIC_VEHICLE_ROSTER } from "./catalog-roster.mjs";

function deepFreeze(value) {
  if (!value || typeof value !== "object") return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

const order = new Map(CLASSIC_VEHICLE_ROSTER.map((v, i) => [v.key, i]));
export const CLASSIC_LIGHT_VEHICLES = deepFreeze(
  [...LOCAL, ...RACING, ...FIELD, ...PATROL, ...CYCLES].sort((a, b) => order.get(a.key) - order.get(b.key))
);
export const CLASSIC_LIGHT_VEHICLE_BY_KEY = Object.freeze(
  Object.fromEntries(CLASSIC_LIGHT_VEHICLES.map(v => [v.key, v]))
);
