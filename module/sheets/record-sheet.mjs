// SPDX-License-Identifier: GPL-3.0-only
const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;

const resourceRows = path => [
  [`${path}.value`, "BA.Current", "number", 0, 1],
  [`${path}.max`, "BA.Maximum", "number", 0, 1]
];
const equipmentGroups = [
  { label: "BA.Construction", rows: [
    ["weight", "BA.Weight", "number", 0, "any"],
    ["cost", "BA.Cost", "number", 0, "any"],
    ["spaces", "BA.Spaces", "number", 0, "any"]
  ] },
  { label: "BA.Durability", rows: resourceRows("durability") }
];
const groupsByType = {
  vehicle: [
    { label: "BA.Movement", rows: [
      ["speed", "BA.Speed", "number", undefined, "any"],
      ["handling", "BA.Handling", "number", undefined, 1]
    ] },
    ...["front", "rear", "left", "right", "top", "underbody"].map(side => ({
      label: `BA.Armor.${side}`, rows: resourceRows(`armor.${side}`)
    }))
  ],
  driver: [
    { label: "BA.Skills", rows: [
      ["driving", "BA.Driving", "number", undefined, 1],
      ["gunnery", "BA.Gunnery", "number", undefined, 1]
    ] },
    { label: "BA.Health", rows: resourceRows("health") }
  ],
  weapon: [
    ...equipmentGroups,
    { label: "BA.Weapon", rows: [["damage", "BA.Damage", "text"]] },
    { label: "BA.Ammunition", rows: resourceRows("ammunition") }
  ],
  component: equipmentGroups
};

function recordSheet(Base) {
  return class extends HandlebarsApplicationMixin(Base) {
    static DEFAULT_OPTIONS = {
      classes: ["ballistic-asphalt", "record-sheet"],
      tag: "form",
      position: { width: 560, height: 700 },
      form: { submitOnChange: true, closeOnSubmit: false },
      actions: {
        editItem(event, target) {
          this.document.items?.get(target.dataset.itemId)?.sheet.render({ force: true });
        }
      }
    };

    static PARTS = {
      record: { template: "systems/ballistic-asphalt/templates/record-sheet.hbs" }
    };

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      const document = this.document;
      return {
        ...context,
        editable: this.isEditable,
        name: document.name,
        notes: document.system.notes,
        groups: (groupsByType[document.type] ?? []).map(group => ({
          label: game.i18n.localize(group.label),
          fields: group.rows.map(([path, label, type, min, step]) => ({
            name: `system.${path}`, label: game.i18n.localize(label), type, min, step,
            value: foundry.utils.getProperty(document.system, path)
          }))
        })),
        hasEquipment: document.documentName === "Actor" && document.type === "vehicle",
        equipment: document.items?.contents.map(item => ({ id: item.id, name: item.name })) ?? []
      };
    }
  };
}

export class BallisticActorSheet extends recordSheet(ActorSheetV2) {}
export class BallisticItemSheet extends recordSheet(ItemSheetV2) {}
