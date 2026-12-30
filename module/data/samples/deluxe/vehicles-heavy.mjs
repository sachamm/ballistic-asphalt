// SPDX-License-Identifier: GPL-3.0-only
// Deluxe 1985 heavy and air samples in canonical roster order (#894).
import {HEAVY_ROAD} from "./vehicles-heavy-road.mjs";
import {HEAVY_TRAILERS} from "./vehicles-heavy-trailers.mjs";
import {HEAVY_RIGS} from "./vehicles-heavy-rigs.mjs";
import {HEAVY_AIR} from "./vehicles-heavy-air.mjs";

// Both catalogs use the same installable presets and equipment overrides.
import {resolveLightVehicleItem} from "./vehicles-light.mjs";
export const resolveHeavyVehicleItem = resolveLightVehicleItem;

function freezeCatalog(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeCatalog(child);
    Object.freeze(value);
  }
  return value;
}

export const DELUXE_HEAVY_VEHICLES = freezeCatalog([
  ...HEAVY_ROAD, ...HEAVY_TRAILERS, ...HEAVY_RIGS, ...HEAVY_AIR
].map(vehicle => ({
  ...vehicle,
  tokenImage: `systems/ballistic-asphalt/assets/samples/deluxe/tokens/vehicles/${vehicle.key}.png`
})));
export const DELUXE_HEAVY_VEHICLE_BY_KEY = Object.freeze(
  Object.fromEntries(DELUXE_HEAVY_VEHICLES.map(vehicle => [vehicle.key, vehicle]))
);
