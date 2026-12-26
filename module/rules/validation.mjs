// SPDX-License-Identifier: GPL-3.0-only
export function finite(value, name, { min = -Infinity, max = Infinity, integer = false } = {}) {
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new RangeError(`${name} must be ${integer ? "an integer" : "a number"} from ${min} to ${max}.`);
  }
  return value;
}
export function choice(value, values, name) {
  if (!values.includes(value)) throw new RangeError(`Invalid ${name}: ${value}`);
  return value;
}
export function die(value, sides = 6) { return finite(value, "Die", { min: 1, max: sides, integer: true }); }
export function nonnegative(value, name) { return finite(value, name, { min: 0 }); }
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
