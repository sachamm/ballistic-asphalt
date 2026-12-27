// SPDX-License-Identifier: GPL-3.0-only
// Weapons that only some vehicles, or only some mounts, can take.
// Pure helpers only: no Foundry globals.
// The tank gun (Compendium 1990 p. 77) goes on an oversized vehicle alone, fixed to face the front or the back.
import {heavyRotaryMountRefusal,isHeavyRotaryOversized} from "./heavy-rotary.mjs";

export const TANK_GUN_SOURCE = Object.freeze({publication: "compendium-2e-1990", page: 77});
export const isTankGun = itemOrData => (itemOrData?.system ?? itemOrData)?.tankGun === true;

// Why a tank gun cannot be fitted as it is on `body`, or "" when it can (or for any other item, or one in cargo).
export function tankGunMountRefusal(itemOrData, body) {
  const data = itemOrData?.system ?? itemOrData;
  if (!isTankGun(data) || data.location === "cargo") return "";
  if (data.onSidecar || !isHeavyRotaryOversized(body)) return "A tank gun fits only an oversized vehicle.";
  if (data.podSide || data.pintle || data.sponson || !["front", "rear"].includes(data.mount ?? "front")) return "A tank gun can only be fixed to face the front or the back, never in a turret or pod.";
  return "";
}

export const restrictedMountRefusal = (itemOrData, body) => heavyRotaryMountRefusal(itemOrData, body) || tankGunMountRefusal(itemOrData, body);
