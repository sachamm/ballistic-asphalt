// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {admitCampaignState as admit,createCampaignState as create,encodeCampaignState as encode,decodeCampaignState as decode,CAMPAIGN_SKILLS_V1 as skills} from "../module/data-models/campaign-state.mjs";
import {offeredSkills} from "../module/rules/characters.mjs";
import {legacyRules} from "../module/rules/profiles.mjs";
import {CAMPAIGN_STATE_FIXTURE as fixture,CAMPAIGN_BINDING_FIXTURE as binding,CAMPAIGN_RESOURCE_FIXTURE as resources} from "./fixtures/campaign-state.mjs";
const copy=()=>structuredClone(fixture),reason=(code,field)=>error=>error.code===code&&(field===undefined||error.field===field);

test("preimplementation envelope and current explicit definitions round-trip without defaults",()=>{
  // Version 1 of the candidate record holds the base publication's skills only.
  assert.deepEqual(skills,offeredSkills());assert.deepEqual(fixture.rules,legacyRules());
  assert.deepEqual(create(binding,resources),fixture);assert.deepEqual(admit(fixture,binding),fixture);assert.equal(encode(fixture,binding),JSON.stringify(fixture));assert.deepEqual(decode(JSON.stringify(fixture),binding),fixture);
});
test("admission copies and deeply freezes every resource without mutating the caller",()=>{
  const value=copy(),before=structuredClone(value),state=admit(value,binding);assert.deepEqual(value,before);value.resources.skills[0].level=9;value.binding.namespaceId="different";assert.equal(state.resources.skills[0].level,0);assert.equal(state.binding.namespaceId,binding.namespaceId);
  const inspect=value=>{if(value&&typeof value==="object"){assert(Object.isFrozen(value));for(const child of Object.values(value))inspect(child);}};inspect(state);
});
test("explicit encoding orders data without treating order changes as a stored-text migration",()=>{
  const value=copy();value.resources.skills.reverse();value.resources.skillPoints.reverse();value.resources.clock={phase:3,turn:2};const root=Object.fromEntries(Object.entries(value).reverse());
  assert.equal(encode(root,binding),JSON.stringify(fixture));assert.throws(()=>decode(JSON.stringify(root),binding),reason("campaign-canonical"));
});
test("unverified source-ineligible values are retained instead of normalized or certified",()=>{
  const value=copy();value.resources.skills.find(row=>row.key==="mechanic").level=4;value.resources.skills.find(row=>row.key==="running").level=-1;value.resources.skillPoints.find(row=>row.key==="running").points=99;
  const result=decode(encode(value,binding),binding);assert.equal(result.resources.skills.find(row=>row.key==="mechanic").level,4);assert.equal(result.resources.skills.find(row=>row.key==="running").level,-1);assert.equal(result.resources.skillPoints.find(row=>row.key==="running").points,99);assert.equal(result.rules.conformance,"unverified");assert.equal(result.status,"paused");
});
for(const key of ["worldId","namespaceId","actorUuid"])test(`binding mismatch refuses ${key} without ambient context`,()=>{
  const expected={...binding,[key]:key==="actorUuid"?"Actor.QRSTUVWXYZabcd34":"different"};assert.throws(()=>admit(fixture,expected),reason("campaign-binding",`binding.${key}`));assert.throws(()=>admit(fixture),reason("campaign-data","binding"));
});
for(const mutate of [v=>{v.version=2;},v=>{v.kind="future";}])test("unknown envelope formats stop without replacement",()=>{const value=copy();mutate(value);assert.throws(()=>admit(value,binding),reason("campaign-version"));});
test("new definitions, private information and ready status are not admitted",()=>{
  for(const [key,value,code]of [["definitionVersion",2,"campaign-definition"],["informationMode","private","campaign-mode"],["status","ready","campaign-paused"]])assert.throws(()=>admit({...copy(),[key]:value},binding),reason(code,key));
});
test("all rules metadata must be explicit; default filling and future semantics are unavailable",()=>{
  for(const rules of [{},{schemaVersion:1},{...fixture.rules,extra:true},null])assert.throws(()=>admit({...copy(),rules},binding),reason("campaign-data","rules"));
  for(const [key,value]of [["schemaVersion",2],["profileId","classic-2014"],["profileVersion",2],["conformance","verified"],["equipmentVersion",1]])assert.throws(()=>admit({...copy(),rules:{...fixture.rules,[key]:value}},binding),reason("campaign-rules",`rules.${key}`));
});
test("exact rules metadata does not silently normalize negative zero",()=>{
  const value=copy();value.rules.equipmentVersion=-0;
  assert.throws(()=>admit(value,binding),reason("campaign-rules","rules.equipmentVersion"));
  assert.throws(()=>encode(value,binding),reason("campaign-rules","rules.equipmentVersion"));
  assert(Object.is(value.rules.equipmentVersion,-0));
  const raw=JSON.stringify(fixture).replace('"equipmentVersion":0','"equipmentVersion":-0');
  assert.throws(()=>decode(raw,binding),reason("campaign-rules","rules.equipmentVersion"));
});
for(const rowSet of ["skills","skillPoints"])test(`dense exact per-skill coverage required for ${rowSet}`,()=>{
  for(const mutate of [a=>a.pop(),a=>{a[1]={...a[0]};},a=>{a[0].key="future";},a=>{delete a[0];},a=>{a.extra=true;},a=>{a[Symbol("hidden")]=1;},a=>Object.defineProperty(a,"0",{get(){throw Error("Getter must not run");},enumerable:true})]){const value=copy();mutate(value.resources[rowSet]);assert.throws(()=>admit(value,binding));}
});
test("whole-count and money representation limits do not coerce or round",()=>{
  for(const field of ["revision","general","availableMonths","prestige"]){for(const number of [NaN,Infinity,-0,1.5,Number.MAX_SAFE_INTEGER+1,"10",null]){const value=copy();if(field==="revision")value.revision=number;else value.resources[field]=number;assert.throws(()=>admit(value,binding),reason("campaign-number"));}}
  for(const fundsDollars of [0.25,"1.0","1e3","-1","9223372036854775808"])assert.throws(()=>admit({...copy(),resources:{...resources,fundsDollars}},binding),reason("campaign-money","resources.fundsDollars"));
  const value=copy();value.revision=Number.MAX_SAFE_INTEGER;value.resources.prestige=-Number.MAX_SAFE_INTEGER;value.resources.general=Number.MAX_SAFE_INTEGER;assert.equal(admit(value,binding).revision,Number.MAX_SAFE_INTEGER);
});
test("clock bounds are declared technical context rather than an implicit new calendar",()=>{
  for(const clock of [{turn:0,phase:1},{turn:1,phase:0},{turn:1,phase:6},{turn:1,phase:1,year:3}])assert.throws(()=>admit({...copy(),resources:{...resources,clock}},binding));
});
test("canonical decoding rejects duplicate/escaped keys and alternate numeric spellings",()=>{
  const text=JSON.stringify(fixture);
  for(const raw of [text.replace('"version":1','"version":2,"version":1'),text.replace('"version":1','"version":1,"version":1'),text.replace('"version":1','"ver\\u0073ion":1'),text.replace('"revision":0','"revision":0e0'),text+'\n',' '+text])assert.throws(()=>decode(raw,binding),reason("campaign-canonical"));
});
test("malformed/oversized/nontext and unknown raw records never produce a fallback snapshot",()=>{
  for(const text of ["{","null","[]","",0,{}," ".repeat(65537)])assert.throws(()=>decode(text,binding));
  const newer=JSON.stringify({...fixture,version:2});assert.throws(()=>decode(newer,binding),reason("campaign-version"));
});
test("own-data admission refuses accessors and foreign metadata without invoking methods",()=>{
  let reads=0;for(const field of ["binding","rules","resources"]){const value=copy();Object.defineProperty(value,field,{get(){reads++;return null;},enumerable:true});assert.throws(()=>admit(value,binding),reason("campaign-data"));}
  const value=copy();Object.defineProperty(value.resources.skills[0],"level",{get(){reads++;return 0;},enumerable:true});assert.throws(()=>admit(value,binding),reason("campaign-data"));
  const coercion={toString(){reads++;return "ba-p0-lab";}};assert.throws(()=>admit(fixture,{...binding,worldId:coercion}),reason("campaign-identity"));assert.equal(reads,0);
});
test("null-prototype records have the same explicit admitted data",()=>{
  const value=Object.assign(Object.create(null),copy());value.binding=Object.assign(Object.create(null),value.binding);value.rules=Object.assign(Object.create(null),value.rules);value.resources=Object.assign(Object.create(null),value.resources);assert.deepEqual(admit(value,binding),fixture);
});
