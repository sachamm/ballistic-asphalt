// SPDX-License-Identifier: GPL-3.0-only
import { ROOKIE } from "./drivers-rookie.mjs";
import { REGULAR } from "./drivers-regular.mjs";
import { PRO } from "./drivers-pro.mjs";
import { VETERAN } from "./drivers-veteran.mjs";
import { ACE } from "./drivers-ace.mjs";

function deepFreeze(value) {
  if (!value || typeof value !== "object") return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const CLASSIC_DRIVERS_BY_TIER = deepFreeze({
  rookie: ROOKIE.map(d => ({...d, tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/drivers/${d.key}.png`})),
  regular: REGULAR.map(d => ({...d, tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/drivers/${d.key}.png`})),
  pro: PRO.map(d => ({...d, tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/drivers/${d.key}.png`})),
  veteran: VETERAN.map(d => ({...d, tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/drivers/${d.key}.png`})),
  ace: ACE.map(d => ({...d, tokenImage: `systems/ballistic-asphalt/assets/samples/classic/tokens/drivers/${d.key}.png`}))
});
export const CLASSIC_DRIVERS = Object.freeze(Object.values(CLASSIC_DRIVERS_BY_TIER).flat());
export const CLASSIC_DRIVER_BY_KEY = Object.freeze(
  Object.fromEntries(CLASSIC_DRIVERS.map(driver => [driver.key, driver]))
);
