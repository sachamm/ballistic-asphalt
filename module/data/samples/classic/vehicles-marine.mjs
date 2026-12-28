// SPDX-License-Identifier: GPL-3.0-only
import { CLASSIC_VEHICLE_ROSTER } from "./catalog-roster.mjs";
import { PWC } from "./vehicles-marine-pwc.mjs";
import { SOUNDING } from "./vehicles-marine-sounding.mjs";
import { FEN } from "./vehicles-marine-fen.mjs";
import { MARSH } from "./vehicles-marine-marsh.mjs";
import { ICE } from "./vehicles-marine-ice.mjs";

function deepFreeze(value) {
  if (!value || typeof value !== "object") return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

const order = new Map(CLASSIC_VEHICLE_ROSTER.map((v, i) => [v.key, i]));
export const CLASSIC_MARINE_VEHICLES = deepFreeze(
  [...PWC, ...SOUNDING, ...FEN, ...MARSH, ...ICE].sort((a, b) => order.get(a.key) - order.get(b.key))
);
export const CLASSIC_MARINE_VEHICLE_BY_KEY = Object.freeze(
  Object.fromEntries(CLASSIC_MARINE_VEHICLES.map(v => [v.key, v]))
);
