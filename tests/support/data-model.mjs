// SPDX-License-Identifier: GPL-3.0-only
// What a save and reload does to a record, for tests without Foundry: the JSON that is stored, read back through the
// real data models' schemas. Undeclared fields are dropped, missing ones take their initial value and a value the
// schema refuses throws. It is a narrow stand-in for Foundry's own cleaning, not evidence about Foundry.
const missing=value=>value===undefined;
class Field {
  constructor(options={}){this.options=options;}
  initial(){const value=this.options.initial;return typeof value==="function"?value():structuredClone(value);}
  read(value,path){
    if(missing(value))return this.initial();
    if(value===null&&this.options.nullable!==true)throw new Error(`${path} may not be null.`);
    if(value!==null&&this.options.choices&&!this.options.choices.includes(value))throw new Error(`${path} is not one of its choices.`);
    return value;
  }
}
class NumberField extends Field {
  read(value,path){
    const number=super.read(value,path),{min,max,integer}=this.options;
    if(number===null||number===undefined)return number;
    if(!Number.isFinite(number)||(integer&&!Number.isInteger(number))||number<min||number>max)throw new Error(`${path} does not accept ${number}.`);
    return number;
  }
}
class SchemaField extends Field {
  constructor(fields,options={}){super(options);this.fields=fields;}
  read(value,path=""){return Object.fromEntries(Object.entries(this.fields).map(([key,field])=>[key,field.read(value?.[key],path?`${path}.${key}`:key)]));}
}
class ArrayField extends Field {
  constructor(element,options={}){super(options);this.element=element;}
  read(value,path){return missing(value)?[]:value.map((entry,i)=>this.element.read(entry,`${path}.${i}`));}
}

let models;
async function schemas() {
  if(models)return models;
  const previous=globalThis.foundry;
  globalThis.foundry={...previous,abstract:{TypeDataModel:class{}},data:{...previous?.data,fields:{NumberField,StringField:Field,SchemaField,ArrayField,BooleanField:Field,ObjectField:Field,AnyField:Field}}};
  try {
    const {VehicleData,DriverData,WeaponData,ComponentData}=await import("../../module/data-models/records.mjs");
    models={vehicle:new SchemaField(VehicleData.defineSchema()),driver:new SchemaField(DriverData.defineSchema()),weapon:new SchemaField(WeaponData.defineSchema()),component:new SchemaField(ComponentData.defineSchema())};
  } finally {globalThis.foundry=previous;}
  return models;
}

// The system data a record of this type has after it is stored and opened again.
export async function reopened(type,system) {return (await schemas())[type].read(JSON.parse(JSON.stringify(system)),"");}
