// SPDX-License-Identifier: GPL-3.0-only
import {projectTokenPosition} from "../rules/token-position.mjs";

export function readTokenGeometry(token) {
  const source=token.toObject(true),grid=token.parent.grid;
  return {sceneId:token.parent.id,x:source.x,y:source.y,rotation:source.rotation,width:source.width,height:source.height,gridSize:grid.size,gridDistance:grid.distance};
}
export function verifyTokenGeometry(token,expected) {
  const current=readTokenGeometry(token);
  if(Object.keys(current).some(key=>current[key]!==expected[key]))throw new Error("The vehicle's position, size or scene changed during preparation; preview again.");
}

function positionFields(token) {
  const fields=foundry.data.fields,schema=token.constructor.schema;
  const x=schema?.getField("x"),y=schema?.getField("y"),rotation=schema?.getField("rotation");
  const stock=field=>field&&field.required===true&&field.nullable===false&&field.readonly===false&&field.gmOnly===false&&field.choices===undefined&&field.options?.validate===undefined;
  const ordinary=field=>field?.constructor===fields.NumberField&&field.integer===true&&field.positive===false&&field.min===undefined&&field.max===undefined&&field.step===undefined;
  if(![x,y,rotation].every(stock)||!ordinary(x)||!ordinary(y)||rotation?.constructor!==fields.AngleField||rotation.integer!==false||rotation.normalize!==true||rotation.positive!==false||rotation.min!==0||rotation.max!==360||rotation.step!==undefined)throw new Error("This Token position schema is unsupported; movement was not applied.");
  return {x,y,rotation};
}
export function captureTokenPosition(token,geometry) {
  positionFields(token);
  return {version:1,kind:"integer-pixel-position",scale:geometry.scale,offsetX:geometry.offsetX,offsetY:geometry.offsetY};
}
export function verifyTokenPosition(token,continuousPreview,projection,patch) {
  const fields=positionFields(token),projected=projectTokenPosition(continuousPreview,projection);
  for(const key of ["x","y","rotation"]) {
    // Clean copied finite scalars using the installed public API. Never mutate a
    // live document or construct a synthetic Token as a preview side effect.
    const cleaned=fields[key].clean(projected.raw[key],{migrate:false});
    if(cleaned!==patch[key]||patch[key]!==projected.patch[key]||fields[key].clean(patch[key],{migrate:false})!==patch[key])throw new Error("Token position cleaning changed; preview the movement again.");
    if(fields[key].validate(cleaned))throw new Error("Token position validation failed; movement was not applied.");
  }
}
