// SPDX-License-Identifier: GPL-3.0-only
// Synthetic public-information persistence probe; not a campaign adapter.
import {planPointAdvancement} from "../../module/rules/skill-advancement.mjs";
import {canonical,prepareReplay} from "./effect-replay.mjs";
function fields(value) {
  const names=["id","targetUuid","input"];
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError("A plain settlement probe record is required.");
  const keys=Reflect.ownKeys(value);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))throw new TypeError("Unsupported settlement probe fields.");
  const result={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))throw new TypeError("The settlement probe requires enumerable data fields.");result[key]=descriptor.value;}
  return result;
}
const freeze=value=>{if(value&&typeof value==="object"){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
export function prepareSkillSettlementProbe(value) {
  const {id,targetUuid,input}=fields(value);
  if(typeof id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/.test(id))throw new TypeError("A bounded settlement probe ID is required.");
  if(typeof targetUuid!=="string"||!/^Actor\.[A-Za-z0-9]{16}$/.test(targetUuid))throw new TypeError("The probe requires one explicit world Actor UUID.");
  const settlement=planPointAdvancement(input),encode=state=>canonical({version:1,kind:"point-advancement-persistence-probe",targetUuid,skill:settlement.skill,state});
  const before={"system.notes":encode(settlement.before)},after={"system.notes":encode(settlement.after)};
  const replay=prepareReplay({id,initial:{[targetUuid]:before},effects:[{target:targetUuid,before,after}],random:[],result:{kind:"synthetic-settlement-persistence-only",settlement}});
  return freeze({settlement,replay,pathsByTarget:{[targetUuid]:["system.notes"]}});
}
