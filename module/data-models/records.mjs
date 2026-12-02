// SPDX-License-Identifier: GPL-3.0-only
const { NumberField, StringField, SchemaField } = foundry.data.fields;

const number = (options = {}) => new NumberField({
  required: true, nullable: false, initial: 0, ...options
});
const count = () => number({ integer: true, min: 0 });
const text = () => new StringField({ required: true, nullable: false, initial: "", blank: true });
const resource = () => new SchemaField({ value: count(), max: count() });

export class VehicleData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      speed: number(),
      handling: number({ integer: true }),
      armor: new SchemaField(Object.fromEntries(
        ["front", "rear", "left", "right", "top", "underbody"].map(side => [side, resource()])
      )),
      notes: text()
    };
  }
}

export class DriverData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      driving: number({ integer: true }),
      gunnery: number({ integer: true }),
      health: resource(),
      notes: text()
    };
  }
}

function equipmentFields() {
  return {
    weight: number({ min: 0 }),
    cost: number({ min: 0 }),
    spaces: number({ min: 0 }),
    durability: resource(),
    notes: text()
  };
}

export class WeaponData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { ...equipmentFields(), damage: text(), ammunition: resource() };
  }
}

export class ComponentData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return equipmentFields();
  }
}
