// SPDX-License-Identifier: GPL-3.0-only
// Structural working-data admission. This is not a persistence codec or a
// sandbox for proxies/native document APIs.
export class MovementDataRejection extends Error {
  constructor(){super("Movement is unavailable because this vehicle has unsupported data.");this.code="movement-data";}
}
function copyValue(value,ancestors) {
  if(value===null||["undefined","boolean","number","string"].includes(typeof value))return value;
  if(typeof value!=="object"||ancestors.has(value))throw new MovementDataRejection();
  const array=Array.isArray(value),prototype=Object.getPrototypeOf(value);
  if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)throw new MovementDataRejection();
  const keys=Reflect.ownKeys(value),result=array?[]:Object.create(prototype);
  ancestors.add(value);
  try {
    if(array) {
      const length=Object.getOwnPropertyDescriptor(value,"length").value;
      if(keys.length!==length+1)throw new MovementDataRejection();
      for(let index=0;index<length;index++) {
        const descriptor=Object.getOwnPropertyDescriptor(value,String(index));
        if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))throw new MovementDataRejection();
        result.push(copyValue(descriptor.value,ancestors));
      }
    } else for(const key of keys) {
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if(typeof key!=="string"||!descriptor.enumerable||!Object.hasOwn(descriptor,"value"))throw new MovementDataRejection();
      Object.defineProperty(result,key,{value:copyValue(descriptor.value,ancestors),enumerable:true,writable:true,configurable:true});
    }
  }finally{ancestors.delete(value);}
  return result;
}
export function copyMovementData(value) {return copyValue(value,new WeakSet());}
function compareCopied(first,second) {
  if(Object.is(first,second))return true;
  if(first===null||second===null||typeof first!=="object"||typeof second!=="object"||Array.isArray(first)!==Array.isArray(second))return false;
  if(Array.isArray(first)&&first.length!==second.length)return false;
  const keys=Object.keys(first);
  return keys.length===Object.keys(second).length&&keys.every(key=>Object.hasOwn(second,key)&&compareCopied(first[key],second[key]));
}
export function sameMovementData(first,second) {
  // Validate both complete operands before identity shortcuts or comparison.
  return compareCopied(copyMovementData(first),copyMovementData(second));
}
