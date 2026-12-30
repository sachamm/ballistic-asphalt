// SPDX-License-Identifier: GPL-3.0-only
import { CLASSIC_VEHICLE_ROSTER } from "./catalog-roster.mjs";
import { CLASSIC_LIGHT_VEHICLES } from "./vehicles-light.mjs";
import { CLASSIC_HEAVY_VEHICLES } from "./vehicles-heavy.mjs";
import { CLASSIC_MARINE_VEHICLES } from "./vehicles-marine.mjs";

const fleet = [...CLASSIC_LIGHT_VEHICLES, ...CLASSIC_HEAVY_VEHICLES, ...CLASSIC_MARINE_VEHICLES].map(v => Object.freeze({
  ...v,
  tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/vehicles/${v.key}.png`
}));
export const CLASSIC_VEHICLE_BY_KEY = Object.freeze(Object.fromEntries(fleet.map(v => [v.key, v])));
export const CLASSIC_VEHICLES = Object.freeze(
  CLASSIC_VEHICLE_ROSTER.map(plan => CLASSIC_VEHICLE_BY_KEY[plan.key])
);
