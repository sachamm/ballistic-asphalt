// SPDX-License-Identifier: GPL-3.0-only
// Foundry drops any system field a data model does not declare, so every field a catalogue entry sets must be
// declared on the model for that entry's type.
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";

test("every field a catalogue entry sets is declared on its data model",async()=>{
  const previous=globalThis.foundry;
  class Field{constructor(options={}){this.options=options;}}
  class SchemaField extends Field{constructor(fields,options={}){super(options);this.fields=fields;}}
  class ArrayField extends Field{constructor(element,options={}){super(options);this.element=element;}}
  globalThis.foundry={...(previous??{}),abstract:{TypeDataModel:class{}},
    data:{...(previous?.data??{}),fields:{NumberField:Field,StringField:Field,SchemaField,ArrayField,BooleanField:Field,ObjectField:Field,AnyField:Field}}};
  try {
    const {WeaponData,ComponentData}=await import("../module/data-models/records.mjs");
    const schemas={weapon:WeaponData.defineSchema(),component:ComponentData.defineSchema()};
    const missing=[];
    for(const [key,preset] of Object.entries(PRESETS)) {
      const schema=schemas[preset.type];
      assert.ok(schema,`${key}: ${preset.type}`);
      for(const field of Object.keys(preset.system))if(!(field in schema))missing.push(`${key}.${field}`);
    }
    assert.deepEqual(missing,[]);
    assert.ok("rocketMagazine" in schemas.weapon);
    assert.ok("rocketPlatform" in schemas.component);
  } finally {
    globalThis.foundry=previous;
  }
});
