// SPDX-License-Identifier: GPL-3.0-only
// Isolated declared-binding consistency; not authentication, execution or storage.
import {canonical} from "./effect-replay.mjs";
export const INTENT_LIMITS=Object.freeze({depth:32,values:4096,fields:256,entries:1024,text:1024,bytes:131072});
const domain="ballistic-asphalt.experimental-intent.v1",profile="legacy-alpha-unverified";
export class IntentRejection extends Error {constructor(code,message){super(message);this.code=code;}}
const fail=(code,message)=>{throw new IntentRejection(code,message);};
const plain=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
function fields(record,names) {
  if(!plain(record))fail("intent-shape","Unsupported intent record shape.");
  const keys=Reflect.ownKeys(record);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("intent-shape","Unsupported intent fields.");
  const values={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(record,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("intent-data","Intent metadata requires enumerable data fields.");values[key]=descriptor.value;}
  return values;
}
function copyData(value,depth,budget,ancestors) {
  if(depth>INTENT_LIMITS.depth||++budget.values>INTENT_LIMITS.values)fail("intent-limit","The intent exceeds its command-tree limits.");
  if(value===null||typeof value==="boolean")return value;
  if(typeof value==="string"){if(value.length>INTENT_LIMITS.text)fail("intent-limit","Intent text exceeds its transport limit.");return value;}
  if(typeof value==="number"){
    if(!Number.isFinite(value)||Object.is(value,-0)||Number.isInteger(value)&&!Number.isSafeInteger(value))fail("intent-data","Unsupported intent numeric data.");return value;
  }
  if(typeof value!=="object"||ancestors.has(value))fail("intent-data","Unsupported intent data or cycle.");
  const array=Array.isArray(value),prototype=Object.getPrototypeOf(value);
  if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)fail("intent-data","Unsupported intent data prototype.");
  const result=array?[]:{},length=array?Object.getOwnPropertyDescriptor(value,"length").value:0;
  if(array&&length>INTENT_LIMITS.entries)fail("intent-limit","Intent arrays exceed their transport limit.");
  const keys=Reflect.ownKeys(value);
  if(array?keys.length!==length+1:keys.length>INTENT_LIMITS.fields)fail(array?"intent-data":"intent-limit","Unsupported intent field or array layout.");
  ancestors.add(value);
  try{
    if(array){
      for(let index=0;index<length;index++){const descriptor=Object.getOwnPropertyDescriptor(value,String(index));if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("intent-data","Intent arrays must contain dense enumerable data.");result.push(copyData(descriptor.value,depth+1,budget,ancestors));}
    }else for(const key of keys){
      if(typeof key!=="string")fail("intent-data","Intent symbols are unsupported.");
      if(key.length>INTENT_LIMITS.text)fail("intent-limit","Intent keys exceed their transport limit.");
      const descriptor=Object.getOwnPropertyDescriptor(value,key);
      if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("intent-data","Intent values must be enumerable data fields.");
      Object.defineProperty(result,key,{value:copyData(descriptor.value,depth+1,budget,ancestors),enumerable:true,writable:true,configurable:true});
    }
  }finally{ancestors.delete(value);}
  return result;
}
function identifier(value,kind) {
  const maximum=kind==="uuid"?256:kind==="command"?128:64;
  const pattern=kind==="uuid"?/^[A-Za-z][A-Za-z0-9._:-]*$/:kind==="command"?/^[A-Za-z0-9][A-Za-z0-9._:-]*$/:/^[A-Za-z0-9][A-Za-z0-9_-]*$/;
  if(typeof value!=="string"||value.length>maximum||!pattern.test(value))fail("intent-identity","Unsupported intent identifier.");
  return value;
}
function hexDigest(value,code) {if(typeof value!=="string"||value.length!==64||! /^[a-f0-9]{64}$/.test(value))fail(code,"Unsupported intent digest representation.");return value;}
function freeze(value){if(value!==null&&typeof value==="object"){for(const key of Object.keys(value))freeze(value[key]);Object.freeze(value);}return value;}
function commandCopy(input) {
  // Budgets always start here, regardless of a surrounding saved-record wrapper.
  const copy=copyData(input,0,{values:0},new WeakSet()),command=fields(copy,["version","id","action","profile","context","payload"]);
  if(command.version!==1)fail("intent-version","Unsupported experimental intent version.");
  if(command.profile!==profile)fail("intent-profile","Unsupported experimental intent profile label.");
  identifier(command.id,"command");identifier(command.action,"command");
  const context=fields(command.context,["worldId","encounterId","sceneId","turn","phase","actorUuid","tokenUuid","readSetDigest"]);
  for(const key of ["worldId","encounterId","sceneId"])identifier(context[key],"scope");
  if(!Number.isSafeInteger(context.turn)||context.turn<1||!Number.isInteger(context.phase)||context.phase<1||context.phase>5)fail("intent-context","Unsupported intent turn or phase.");
  for(const key of ["actorUuid","tokenUuid"])if(context[key]!==null)identifier(context[key],"uuid");
  hexDigest(context.readSetDigest,"intent-context");
  if(!plain(command.payload))fail("intent-shape","Intent payload must be an inert data record.");
  return freeze(copy);
}
function binding(requesterId,command) {
  const key=canonical([1,command.context.worldId,requesterId,command.context.encounterId,command.id]),text=canonical({domain,requesterId,command}),bytes=new TextEncoder().encode(text);
  if(bytes.byteLength>INTENT_LIMITS.bytes)fail("intent-limit","The canonical intent exceeds its byte limit.");
  return {key,text,bytes};
}
function savedCopy(input) {
  // Validate fixed metadata separately; never add its wrapper to command budgets.
  const saved=fields(input,["version","requesterId","command","key","digest"]);
  if(saved.version!==1)fail("intent-version","Unsupported saved intent version.");
  const requesterId=identifier(saved.requesterId,"scope"),command=commandCopy(saved.command),bound=binding(requesterId,command);
  if(typeof saved.key!=="string"||saved.key.length>INTENT_LIMITS.text||saved.key!==bound.key)fail("intent-key","The saved intent namespace does not match its command.");
  const digest=hexDigest(saved.digest,"intent-digest");return {requesterId,command,digest,...bound};
}
async function digest(bytes) {
  try{
    const subtle=globalThis.crypto?.subtle;
    if(typeof subtle?.digest!=="function")throw Error("Unavailable Web Crypto");
    const hashed=await subtle.digest("SHA-256",bytes);
    if(!(hashed instanceof ArrayBuffer)||hashed.byteLength!==32)throw Error("Unexpected digest result");
    return [...new Uint8Array(hashed)].map(value=>value.toString(16).padStart(2,"0")).join("");
  }catch{fail("intent-crypto","Intent hashing is unavailable or failed; no binding was produced.");}
}
const record=(snapshot,hash)=>Object.freeze({version:1,requesterId:snapshot.requesterId,command:snapshot.command,key:snapshot.key,digest:hash});
async function verify(snapshot) {
  const hash=await digest(snapshot.bytes);if(hash!==snapshot.digest)fail("intent-digest","The saved intent digest does not match its content.");return record(snapshot,hash);
}
export async function prepareCommandIntent(input,authenticatedRequesterId) {
  const requesterId=identifier(authenticatedRequesterId,"scope"),command=commandCopy(input),snapshot={requesterId,command,...binding(requesterId,command)};
  return record(snapshot,await digest(snapshot.bytes));
}
export async function admitCommandIntent(input) {const snapshot=savedCopy(input);return verify(snapshot);}
export async function compareCommandIntents(first,second) {
  // Copy BOTH operands before either hash starts, including on distinct keys.
  const a=savedCopy(first),b=savedCopy(second);await Promise.all([verify(a),verify(b)]);
  if(a.key!==b.key)return "distinct";
  if(a.digest!==b.digest||a.text!==b.text)fail("intent-reuse","This intent identity is bound to different command content.");
  return "matching";
}
