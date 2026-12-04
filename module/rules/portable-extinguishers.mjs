// SPDX-License-Identifier: GPL-3.0-only
import {choice,die} from "./validation.mjs";

export const PORTABLE_FIRE_SOURCES=Object.freeze(["standard","gas-burner"]);

export function portableFireSource(value) {
  return choice(value,PORTABLE_FIRE_SOURCES,"fire source; choose ordinary vehicle fire or gas burner");
}

export function portableExtinguisherSuccess(fireType,result) {
  portableFireSource(fireType);
  die(result);
  return result<=(fireType==="gas-burner"?1:2);
}
