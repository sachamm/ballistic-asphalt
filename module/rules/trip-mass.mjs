// SPDX-License-Identifier: GPL-3.0-only
import {damageModifier} from "./collision.mjs";
import {legacyRules,validateRulesContext} from "./profiles.mjs";
const plain=value=>value&&typeof value==="object"&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const exactKeys=(value,keys)=>plain(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const fail=()=>{throw new Error("Unsupported departure-mass data; preserve/export this record for GM review.");};
export function readTripMass(value,rules) {
  const current=validateRulesContext(rules);
  if(value===undefined)return null;
  if(plain(value)&&Reflect.ownKeys(value).length===0)return null;
  if(!exactKeys(value,["version","id","mass","rules"])||value.version!==1)fail();
  if(typeof value.id!=="string"||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value.id))fail();
  if(!Number.isSafeInteger(value.mass)||value.mass<=0)fail();
  const keys=Object.keys(legacyRules());if(!exactKeys(value.rules,keys))fail();
  const saved=validateRulesContext(value.rules);
  if(keys.some(key=>saved[key]!==current[key]))fail();
  return Object.freeze({version:1,id:value.id,mass:value.mass,rules:Object.freeze({...saved})});
}
export function createTripMass({id,mass},rules) {
  return readTripMass({version:1,id,mass,rules:validateRulesContext(rules)},rules);
}
export function collisionMass(system,legacyWeight) {
  const trip=readTripMass(system.tripMass,system.rules),mass=trip?trip.mass:legacyWeight();
  return {mass,modifier:damageModifier(mass),origin:trip?"recorded-departure":"legacy-design-estimate",tripId:trip?.id??null};
}
