// SPDX-License-Identifier: GPL-3.0-only
// Heavy rotary machine gun rules (Catalog from Hell 1992, p. 20; #27 Pack V2).
// Pure helpers only: no Foundry globals.
// - Turret mounting is restricted to oversized vehicles (buses, ten-wheel
//   trucks, tractors, 40-foot trailers, and oversized hovercraft).
// - Non-oversized vehicles may mount the weapon only on the front or rear.
// - Each shot fired by a non-oversized vehicle imposes a cumulative D1 hazard.
import {isOversizedBody} from "./oversized.mjs";
import {isOversizedHover} from "./hovercraft.mjs";
import {isTurretMount} from "./turrets.mjs";
import {finite} from "./validation.mjs";

export const HEAVY_ROTARY_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 20});
export const HEAVY_ROTARY_HAZARD = 1;

export const isHeavyRotary = itemOrData => Boolean((itemOrData?.system ?? itemOrData)?.heavyRotary === true);
export const isHeavyRotaryOversized = body => isOversizedBody(body) || isOversizedHover(body);

// Returns a refusal sentence when a heavy rotary machine gun is placed on an
// illegal mount for `body`, or "" when allowed (or for any other item / cargo).
export function heavyRotaryMountRefusal(itemOrData, body) {
  const data = itemOrData?.system ?? itemOrData;
  if (!data || data.location === "cargo" || !isHeavyRotary(data)) return "";
  if (isHeavyRotaryOversized(body)) return "";
  const mount = data.mount ?? "front";
  if (isTurretMount(mount)) return "A heavy rotary machine gun can only be turret-mounted on oversized vehicles.";
  if (data.podSide || data.pintle || !["front", "rear"].includes(mount)) {
    return "On a non-oversized vehicle, a heavy rotary machine gun can only be mounted on the front or rear.";
  }
  return "";
}

// Cumulative firing hazard for `shots` heavy rotary machine guns fired by a
// vehicle with `body` (0 on oversized vehicles, D1 per weapon on all others).
export function heavyRotaryFireHazard(body, shots = 1) {
  const count = finite(shots, "Heavy rotary shots", {min: 0, integer: true});
  if (!count || isHeavyRotaryOversized(body)) return 0;
  return count * HEAVY_ROTARY_HAZARD;
}
