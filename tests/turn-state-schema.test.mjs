// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";

// Phase-end turret hits tag their fire effect with the hit's key and read it back
// to confirm the write (issue #9). That relies on system.turnState being an
// unstructured ObjectField, which keeps keys a SchemaField would strip.
test("VehicleData stores turnState as an unstructured ObjectField, keeping a fire effect's hit id",async()=>{
  class Field{constructor(opts={}){this.opts=opts;}}
  class ObjectField extends Field{}
  class SchemaField extends Field{constructor(fields,opts={}){super(opts);this.fields=fields;}}
  class ArrayField extends Field{constructor(element,opts={}){super(opts);this.element=element;}}
  const previous=globalThis.foundry;
  globalThis.foundry={...(previous??{}),abstract:{TypeDataModel:class{}},data:{...(previous?.data??{}),fields:{NumberField:Field,StringField:Field,SchemaField,ArrayField,BooleanField:Field,ObjectField,AnyField:Field}}};
  try {
    const {VehicleData}=await import("../module/data-models/records.mjs");
    const turnState=VehicleData.defineSchema().turnState;
    assert.ok(turnState instanceof ObjectField,"turnState must stay an ObjectField");
    assert.ok(!(turnState instanceof SchemaField),"a SchemaField would strip the fire effect's hit id");
  } finally {globalThis.foundry=previous;}
});
