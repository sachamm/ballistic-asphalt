// SPDX-License-Identifier: GPL-3.0-only
// Structural working-data admission. This is not a persistence codec or a
// sandbox for proxies/native document APIs.
export class MovementDataRejection extends Error {
  constructor(){super("Movement is unavailable because this vehicle has unsupported data.");this.code="movement-data";}
}
const plainRecord=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
function ownData(value,key) {
  if(!plainRecord(value))return;
  const descriptor=Object.getOwnPropertyDescriptor(value,key);
  return descriptor?.enumerable&&Object.hasOwn(descriptor,"value")?descriptor:undefined;
}
function documentContext(value,kind) {
  const stats=ownData(value,"_stats")?.value,system=ownData(value,"system")?.value,start=ownData(value,"start");
  return {kind,exportSource:ownData(stats,"exportSource"),changes:ownData(system,"changes"),start};
}
function nativeShim(key,descriptor,context) {
  if(descriptor.enumerable||!descriptor.configurable||typeof descriptor.get!=="function"||Object.hasOwn(descriptor,"value"))return false;
  const writable=typeof descriptor.set==="function",readOnly=descriptor.set===undefined;
  if(context?.kind==="flags")return key==="exportSource"&&readOnly&&Boolean(context.canonical);
  if(context?.kind==="effect")return key==="changes"&&writable&&Array.isArray(context.changes?.value);
  if(context?.kind==="change")return key==="mode"&&writable&&typeof context.type?.value==="string";
  if(context?.kind!=="duration")return false;
  if(["seconds","rounds","turns"].includes(key))return readOnly&&Boolean(context.value&&context.units);
  const targets={combat:"combat",startTime:"time",startRound:"round",startTurn:"turn"},target=Object.hasOwn(targets,key)?targets[key]:undefined;
  if(!target||!writable||!context.start)return false;
  return context.start.value===null?key!=="combat":Boolean(ownData(context.start.value,target));
}
function childContext(value,key,context) {
  if(context?.kind==="item"||context?.kind==="effect") {
    if(key==="flags")return {kind:"flags",canonical:context.exportSource};
    if(context.kind==="item"&&key==="effects")return {kind:"effects"};
    if(context.kind==="effect"&&key==="system")return {kind:"effect-system"};
    if(context.kind==="effect"&&key==="duration")return {kind:"duration",start:context.start,value:ownData(value,"value"),units:ownData(value,"units")};
  }
  if(context?.kind==="effect-system"&&key==="changes")return {kind:"changes"};
  return null;
}
function copyValue(value,ancestors,context=null) {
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
        const child=context?.kind==="effects"?documentContext(descriptor.value,"effect"):context?.kind==="changes"?{kind:"change",type:ownData(descriptor.value,"type")}:null;
        result.push(copyValue(descriptor.value,ancestors,child));
      }
    } else for(const key of keys) {
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if(typeof key==="string"&&nativeShim(key,descriptor,context))continue;
      if(typeof key!=="string"||!descriptor.enumerable||!Object.hasOwn(descriptor,"value"))throw new MovementDataRejection();
      Object.defineProperty(result,key,{value:copyValue(descriptor.value,ancestors,childContext(descriptor.value,key,context)),enumerable:true,writable:true,configurable:true});
    }
  }finally{ancestors.delete(value);}
  return result;
}
export function copyMovementData(value) {return copyValue(value,new WeakSet());}
// Item.toObject() adds non-serialized compatibility accessors in Foundry14.
// Only known reserved aliases are omitted; canonical data is copied normally.
export function copyMovementItemData(value) {
  if(!plainRecord(value))throw new MovementDataRejection();
  return copyValue(value,new WeakSet(),documentContext(value,"item"));
}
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
