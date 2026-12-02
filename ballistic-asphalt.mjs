// SPDX-License-Identifier: GPL-3.0-only
import { VehicleData, DriverData, WeaponData, ComponentData } from "./module/data-models/records.mjs";
import { BallisticActorSheet, BallisticItemSheet } from "./module/sheets/record-sheet.mjs";

export const SYSTEM_ID = "ballistic-asphalt";

Hooks.once("init", () => {
  Object.assign(CONFIG.Actor.dataModels, { vehicle: VehicleData, driver: DriverData });
  Object.assign(CONFIG.Item.dataModels, { weapon: WeaponData, component: ComponentData });

  foundry.documents.collections.Actors.registerSheet(SYSTEM_ID, BallisticActorSheet, {
    types: ["vehicle", "driver"], makeDefault: true, label: "BA.Sheet"
  });
  foundry.documents.collections.Items.registerSheet(SYSTEM_ID, BallisticItemSheet, {
    types: ["weapon", "component"], makeDefault: true, label: "BA.Sheet"
  });
});
