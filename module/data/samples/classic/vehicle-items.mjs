// SPDX-License-Identifier: GPL-3.0-only
import { INSTALLABLE_PRESETS } from "../../equipment.mjs";
import { fuelTankPart } from "../../../rules/gasoline.mjs";
import { fitMagazineHardware } from "../../../rules/purchases.mjs";

const fields = [
  "mount", "location", "quantity", "onSidecar", "armorType", "guardConfigured",
  "aimingPosition", "guardCorner", "guardArmor", "retractable"
];

// Each import gets independent item data, including nested armor and ammunition.
export function resolveClassicVehicleItem(spec) {
  if (spec.preset === "fuelTank") return fuelTankPart(spec.tank, spec.gallons);
  if (!Object.hasOwn(INSTALLABLE_PRESETS, spec.preset)) {
    throw new Error("Unknown Classic sample equipment preset " + spec.preset);
  }
  const item = structuredClone(INSTALLABLE_PRESETS[spec.preset]);
  for (const key of fields) {
    if (spec[key] !== undefined) item.system[key] = structuredClone(spec[key]);
  }
  if (spec.system) item.system = { ...item.system, ...structuredClone(spec.system) };
  if (spec.extraMag) item.system = fitMagazineHardware(item, "magazine", "mag-1");
  return item;
}
