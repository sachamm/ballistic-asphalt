// SPDX-License-Identifier: GPL-3.0-only
// Catalog from Hell (1992): foam rockets (pp. 31-32) and new one-shot dischargers
// (p. 54: chaff, fake/dummy, foam, hot smoke, sand). Pure deterministic helpers only.
import {die, finite} from "./validation.mjs";

export const FOAM_ROCKET_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 31});
export const FOAM_DISCHARGER_SOURCE = Object.freeze({publication: "catalog-from-hell-1992", page: 54});
export const FOAM_KIND = "foam";
export const FAKE_DISCHARGER_KIND = "fakeDischarger";
export const FOAM_MAX_THRESHOLD = 5;

// Counter dimensions (length, width in inches) for foam rockets (p. 31):
// 1d rockets -> 1/2" x 1/2", 2d rockets -> 1" x 1", 3d+ rockets -> 1" x 2".
export const FOAM_SIZES = Object.freeze({
  small: Object.freeze({length: 0.5, width: 0.5}),
  medium: Object.freeze({length: 1, width: 1}),
  large: Object.freeze({length: 2, width: 1})
});

export function foamSizeForDice(dice) {
  const count = finite(dice, "Rocket dice", {min: 1, integer: true});
  if (count <= 1) return "small";
  if (count === 2) return "medium";
  return "large";
}

export const isFoamRocket = data => typeof data?.foamSize === "string" && Object.hasOwn(FOAM_SIZES, data.foamSize);
export const isFakeDischarger = data => data?.discharger === true && data?.kind === FAKE_DISCHARGER_KIND;

export function foamFieldSize(data) {
  if (isFoamRocket(data)) return FOAM_SIZES[data.foamSize];
  return FOAM_SIZES.small;
}

// Foam puts out any fire on a 1 on 1d6; each additional foam hit on that fire adds +1, up to a maximum of 1-5 (p. 31).
export function foamExtinguishThreshold(priorHits = 0) {
  const prior = finite(priorHits, "Prior foam hits", {min: 0, integer: true});
  return Math.min(FOAM_MAX_THRESHOLD, 1 + prior);
}

export function foamExtinguishRoll({roll, priorHits = 0}) {
  const rolled = die(roll);
  const threshold = foamExtinguishThreshold(priorHits);
  return {roll: rolled, threshold, extinguished: rolled <= threshold};
}
