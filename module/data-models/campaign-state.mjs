// SPDX-License-Identifier: GPL-3.0-only
// Pure paused/public snapshot candidate; no Foundry registration or live authority.
import {admitDollarText,DollarTextRejection} from "../rules/dollar-text.mjs";
export const CAMPAIGN_SKILLS_V1=Object.freeze(["driving","gunnery","cyclist","handgunner","mechanic","running","climbing","areaKnowledge","computerTech","fastTalk","luck","martialArts","paramedic","security","streetwise"]);
export const CAMPAIGN_STATE_LIMITS=Object.freeze({version:1,definitionVersion:1,maxTextLength:65536});
const skillKeys=new Set(CAMPAIGN_SKILLS_V1),rulesKeys=["schemaVersion","profileId","profileVersion","conformance","equipmentVersion"];
const legacyContext=()=>({schemaVersion:1,profileId:"legacy-alpha",profileVersion:1,conformance:"unverified",equipmentVersion:0});
export class CampaignStateRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CampaignStateRejection(code,message,field);};
function fields(value,names,field=null) {
  if(value===null||typeof value!=="object"||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail("campaign-data","An ordinary campaign data record is required.",field);
  const keys=Reflect.ownKeys(value);
  if(keys.length!==names.length||keys.some(key=>typeof key!=="string"||!names.includes(key)))fail("campaign-data","Unsupported campaign data fields.",field);
  const result={};
  for(const key of keys){const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("campaign-data","Campaign fields require enumerable data.",field);result[key]=descriptor.value;}
  return result;
}
function integer(value,field,min=0) {
  if(!Number.isSafeInteger(value)||Object.is(value,-0)||value<min)fail("campaign-number","Unsupported whole-count campaign value.",field);
}
export function admitCampaignBinding(value) {
  const data=fields(value,["worldId","namespaceId","actorUuid"],"binding");
  for(const key of ["worldId","namespaceId"])if(typeof data[key]!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(data[key]))fail("campaign-identity","Unsupported declared campaign identity.",`binding.${key}`);
  if(typeof data.actorUuid!=="string"||!/^Actor\.[A-Za-z0-9]{16}$/.test(data.actorUuid))fail("campaign-identity","An explicit world Actor UUID is required.","binding.actorUuid");
  return Object.freeze({worldId:data.worldId,namespaceId:data.namespaceId,actorUuid:data.actorUuid});
}

function rulesCopy(value) {
  const data=fields(value,rulesKeys,"rules"),expected=legacyContext();
  for(const key of rulesKeys)if(!Object.is(data[key],expected[key]))fail("campaign-rules","Unsupported campaign rules context; retain the raw record for review.",`rules.${key}`);
  return Object.freeze(expected);
}
function skillRows(value,valueKey,min) {
  const field=`resources.${valueKey==="level"?"skills":"skillPoints"}`;
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||value.length!==CAMPAIGN_SKILLS_V1.length||Reflect.ownKeys(value).length!==value.length+1)fail("campaign-data","Every candidate skill requires one dense data row.",field);
  const rows=new Map();
  for(let index=0;index<value.length;index++){
    const descriptor=Object.getOwnPropertyDescriptor(value,String(index));
    if(!descriptor?.enumerable||!Object.hasOwn(descriptor,"value"))fail("campaign-data","Skill rows require dense enumerable data.",field);
    const row=fields(descriptor.value,["key",valueKey],field);
    if(typeof row.key!=="string"||!skillKeys.has(row.key)||rows.has(row.key))fail("campaign-definition","Unknown or repeated campaign skill identity.",field);
    integer(row[valueKey],`${field}.${row.key}.${valueKey}`,min);rows.set(row.key,row[valueKey]);
  }
  return Object.freeze(CAMPAIGN_SKILLS_V1.map(key=>Object.freeze({key,[valueKey]:rows.get(key)})));
}
function resourcesCopy(value) {
  const data=fields(value,["fundsDollars","general","availableMonths","prestige","clock","skills","skillPoints"],"resources");
  try{admitDollarText(data.fundsDollars);}catch(error){if(!(error instanceof DollarTextRejection))throw error;fail("campaign-money",error.message,"resources.fundsDollars");}
  for(const key of ["general","availableMonths"])integer(data[key],`resources.${key}`);
  integer(data.prestige,"resources.prestige",-Number.MAX_SAFE_INTEGER);
  const clock=fields(data.clock,["turn","phase"],"resources.clock");integer(clock.turn,"resources.clock.turn",1);integer(clock.phase,"resources.clock.phase",1);
  if(clock.phase>5)fail("campaign-clock","Unsupported retained clock phase.","resources.clock.phase");
  return Object.freeze({fundsDollars:data.fundsDollars,general:data.general,availableMonths:data.availableMonths,prestige:data.prestige,clock:Object.freeze({turn:clock.turn,phase:clock.phase}),skills:skillRows(data.skills,"level",-1),skillPoints:skillRows(data.skillPoints,"points",0)});
}
export function admitCampaignState(input,expectedBinding) {
  const expected=admitCampaignBinding(expectedBinding),data=fields(input,["version","kind","definitionVersion","binding","rules","informationMode","status","revision","resources"]);
  if(data.version!==1||data.kind!=="campaign-state-candidate")fail("campaign-version","Unsupported campaign record format; retain raw data for review.");
  if(data.definitionVersion!==1)fail("campaign-definition","Unsupported campaign skill definition version.","definitionVersion");
  const binding=admitCampaignBinding(data.binding);
  for(const key of ["worldId","namespaceId","actorUuid"])if(binding[key]!==expected[key])fail("campaign-binding","The snapshot differs from the expected declared binding.",`binding.${key}`);
  const rules=rulesCopy(data.rules);
  if(data.informationMode!=="public")fail("campaign-mode","This candidate admits public information only.","informationMode");
  if(data.status!=="paused")fail("campaign-paused","This snapshot candidate has no action-admission protocol.","status");
  integer(data.revision,"revision");
  return Object.freeze({version:1,kind:"campaign-state-candidate",definitionVersion:1,binding,rules,informationMode:"public",status:"paused",revision:data.revision,resources:resourcesCopy(data.resources)});
}
export function createCampaignState(binding,resources) {
  return admitCampaignState({version:1,kind:"campaign-state-candidate",definitionVersion:1,binding,rules:legacyContext(),informationMode:"public",status:"paused",revision:0,resources},binding);
}
export function encodeCampaignState(input,expectedBinding) {
  const text=JSON.stringify(admitCampaignState(input,expectedBinding));
  if(text.length>CAMPAIGN_STATE_LIMITS.maxTextLength)fail("campaign-text","The campaign text exceeds its candidate bound.");
  return text;
}
export function decodeCampaignState(text,expectedBinding) {
  if(typeof text!=="string"||text.length>CAMPAIGN_STATE_LIMITS.maxTextLength)fail("campaign-text","A bounded canonical campaign text record is required.");
  let parsed;try{parsed=JSON.parse(text);}catch{fail("campaign-text","Malformed campaign text; preserve it for review.");}
  const state=admitCampaignState(parsed,expectedBinding);
  if(JSON.stringify(state)!==text)fail("campaign-canonical","Noncanonical campaign text, including possible duplicate keys; preserve it for review.");
  return state;
}
