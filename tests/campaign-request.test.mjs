// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {admitCampaignRequest as admit,bindCampaignRequest as bind,admitCampaignRequestBinding as binding,encodeCampaignRequestBinding as encode,decodeCampaignRequestBinding as decode,campaignRequestKey as key,matchRetainedCampaignRequest as match,CAMPAIGN_REQUEST_LIMITS} from "../module/data-models/campaign-request.mjs";
import {digestCampaignRequest as digest,CAMPAIGN_REQUEST_DIGEST_DOMAIN as domain} from "../module/services/campaign-request-digest.mjs";
import {CAMPAIGN_REQUEST as request,CAMPAIGN_REQUEST_SUBJECT as subject,CAMPAIGN_REQUEST_BINDING as saved,CAMPAIGN_REQUEST_TEXT as text,CAMPAIGN_REQUEST_KEY as scopeKey,CAMPAIGN_REQUEST_DIGEST as expectedDigest,CAMPAIGN_REQUEST_DIGEST_PREFIX as prefix,CAMPAIGN_REQUEST_DIGEST_VARIANTS as variants,CAMPAIGN_REQUEST_CASES as cases,CAMPAIGN_REQUEST_LIMIT as limit} from "./fixtures/campaign-request.mjs";
const reason=code=>error=>error.code===code;
const mutateVariant=(input,field,value)=>{if(field==="requesterId")input.requesterId=value;else if(["periodId","expectedStateRevision","expectedWorkRevision"].includes(field))input.request.payload[field]=value;else input.request[field]=value;return input;};
async function withCrypto(value,fn){const previous=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{configurable:true,value});try{return await fn();}finally{if(previous)Object.defineProperty(globalThis,"crypto",previous);else delete globalThis.crypto;}}
for(const c of cases)test(`prepared campaign request: ${c.case}`,async()=>{
  const value=structuredClone(saved);let calls=0;
  switch(c.case){
    case "valid-declared-binding":assert.deepEqual(bind(request,subject),saved);assert.equal(encode(value),text);assert.deepEqual(decode(text),saved);break;
    case "null-prototype-own-data":Object.setPrototypeOf(value,null);Object.setPrototypeOf(value.request,null);Object.setPrototypeOf(value.request.payload,null);assert.equal(encode(value),text);break;
    case "reordered-object-own-keys":{const reversed=Object.fromEntries(Object.entries(value).reverse());reversed.request=Object.fromEntries(Object.entries(value.request).reverse());reversed.request.payload=Object.fromEntries(Object.entries(value.request.payload).reverse());assert.equal(encode(reversed),text);break;}
    case "deep-frozen-detached-output":{const actual=binding(value);value.request.payload.periodId="changed";assert.equal(actual.request.payload.periodId,request.payload.periodId);for(const v of [actual,actual.request,actual.request.payload])assert.equal(Object.isFrozen(v),true);assert.notEqual(actual,value);assert.notEqual(actual.request.payload,value.request.payload);break;}
    case "maximum-identifiers-and-safe-revisions":Object.assign(value.request,{id:"a".repeat(128),worldId:"a".repeat(64),namespaceId:"b".repeat(64),calendarId:"c".repeat(64),expectedStoreRevision:Number.MAX_SAFE_INTEGER});Object.assign(value.request.payload,{periodId:"z".repeat(128),expectedStateRevision:Number.MAX_SAFE_INTEGER,expectedWorkRevision:Number.MAX_SAFE_INTEGER});assert.deepEqual(binding(value),value);assert.ok(encode(value).length<limit);break;
    case "matching-retained-binding":assert.deepEqual(match(value,structuredClone(value)),saved);assert.equal(Object.isFrozen(match(value,value)),true);break;
    case "different-subject-distinct-scope-key":value.requesterId="NU5wyoRbnaYVDABp";assert.notEqual(key(value),scopeKey);break;
    case "storage-relocation-keeps-logical-key":value.request.storageUserUuid="User.NU5wyoRbnaYVDABp";assert.equal(key(value),scopeKey);assert.notEqual(encode(value),text);assert.throws(()=>match(saved,value),reason("campaign-request-reuse"));break;
    case "namespace-is-only-declared-not-continuity-proof":value.request.namespaceId="another-declared-namespace";assert.equal(binding(value).request.namespaceId,value.request.namespaceId);assert.notEqual(key(value),key(saved));break;
    case "declared-binding-is-not-authentication":value.requesterId="Z000000000000002";assert.equal(binding(value).requesterId,value.requesterId);break;
    case "same-specific-record-different-subject":value.requesterId="NU5wyoRbnaYVDABp";assert.throws(()=>match(saved,value),reason(c.expected));break;
    case "same-id-different-actor":case "same-id-different-calendar":case "same-id-different-period":case "same-id-different-store-revision":case "same-id-different-state-revision":case "same-id-different-work-revision":case "same-id-different-world":case "same-id-different-namespace":case "same-id-different-storage-user":{
      const field={"same-id-different-actor":"actorUuid","same-id-different-calendar":"calendarId","same-id-different-period":"periodId","same-id-different-store-revision":"expectedStoreRevision","same-id-different-state-revision":"expectedStateRevision","same-id-different-work-revision":"expectedWorkRevision","same-id-different-world":"worldId","same-id-different-namespace":"namespaceId","same-id-different-storage-user":"storageUserUuid"}[c.case],variant=variants.find(v=>v.field===field);mutateVariant(value,field,variant.value);assert.throws(()=>match(saved,value),reason(c.expected));break;
    }
    case "incoming-claimed-requester":value.request.requesterId=subject;assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-claimed-author":value.request.author=subject;assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-claimed-user-id":value.request.userId=subject;assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-extra-payload-field":value.request.payload.fundsDollars="6000.25";assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-symbol-field":value.request[Symbol("claim")]=1;assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-accessor-field":Object.defineProperty(value.request,"id",{enumerable:true,get(){calls++;return request.id;}});assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-inherited-shape":Object.setPrototypeOf(value.request,{});assert.throws(()=>binding(value),reason(c.expected));break;
    case "incoming-array-shape":value.request=Object.assign([],value.request);assert.throws(()=>binding(value),reason(c.expected));break;
    case "missing-required-field":delete value.request.payload.expectedWorkRevision;assert.throws(()=>binding(value),reason(c.expected));break;
    case "unknown-request-version":value.request.version=2;assert.throws(()=>binding(value),reason(c.expected));break;
    case "unknown-command-action":value.request.action="otherAction";assert.throws(()=>binding(value),reason(c.expected));break;
    case "unknown-bound-version":value.version=2;assert.throws(()=>binding(value),reason(c.expected));break;
    case "unknown-bound-kind":value.kind="different";assert.throws(()=>binding(value),reason(c.expected));break;
    case "invalid-subject-id":value.requesterId=`User.${subject}`;assert.throws(()=>binding(value),reason(c.expected));break;
    case "invalid-complete-user-uuid":value.request.storageUserUuid=subject;assert.throws(()=>binding(value),reason(c.expected));break;
    case "invalid-complete-actor-uuid":value.request.actorUuid="Scene.ABCDEFGHIJKLMN12.Token.QRSTUVWXYZabcd34.Actor.ABCDEFGHIJKLMN12";assert.throws(()=>binding(value),reason(c.expected));break;
    case "invalid-context-token":value.request.worldId="not a token";assert.throws(()=>binding(value),reason(c.expected));break;
    case "overlong-context-token":value.request.namespaceId="a".repeat(65);assert.throws(()=>binding(value),reason(c.expected));break;
    case "overlong-action-id":value.request.id="a".repeat(129);assert.throws(()=>binding(value),reason(c.expected));break;
    case "overlong-period-id":value.request.payload.periodId="a".repeat(129);assert.throws(()=>binding(value),reason(c.expected));break;
    case "subject-coercion-not-invoked":value.requesterId={toString(){calls++;return subject;}};assert.throws(()=>binding(value),reason(c.expected));break;
    case "malformed-revision-on-known-id":for(const field of ["expectedStoreRevision","expectedStateRevision","expectedWorkRevision"])for(const bad of [-0,-1,1.5,NaN,Infinity,-Infinity,Number.MAX_SAFE_INTEGER+1,"0",null,undefined,true,0n]){const badBinding=mutateVariant(structuredClone(saved),field,bad);assert.throws(()=>match(saved,badBinding),reason(c.expected));}break;
    case "malformed-retained-side-on-known-id":value.request.payload.extra=1;assert.throws(()=>match(value,saved),reason(c.expected));break;
    case "malformed-incoming-side-on-known-id":value.request.payload.extra=1;assert.throws(()=>match(saved,value),reason(c.expected));break;
    case "raw-duplicate-key":case "raw-reordered-key":case "raw-escaped-key-alias":case "raw-whitespace":case "raw-malformed":case "raw-over-limit":{
      const raw={"raw-duplicate-key":()=>text.replace('"version":1','"version":2,"version":1'),"raw-reordered-key":()=>JSON.stringify(Object.fromEntries(Object.entries(value).reverse())),"raw-escaped-key-alias":()=>text.replace('"version"','"\\u0076ersion"'),"raw-whitespace":()=>text+"\n","raw-malformed":()=>"{broken","raw-over-limit":()=>"x".repeat(limit+1)}[c.case](),before=raw;
      assert.throws(()=>decode(raw),reason(c.expected));assert.equal(raw,before);break;
    }
    case "digest-identical-canonical-bytes":value.request=Object.fromEntries(Object.entries(value.request).reverse());assert.equal(await digest(value),expectedDigest);break;
    case "digest-includes-subject-and-all-revisions":case "digest-includes-every-variable-request-field":{
      const first=["requesterId","expectedStoreRevision","expectedStateRevision","expectedWorkRevision"];
      for(const v of variants.filter(v=>first.includes(v.field)===(c.case==="digest-includes-subject-and-all-revisions"))){const actual=await digest(mutateVariant(structuredClone(saved),v.field,v.value));assert.equal(actual,v.digest);assert.notEqual(actual,expectedDigest);}break;
    }
    case "digest-held-caller-mutation":{
      let release,encoded;await withCrypto({subtle:{digest(name,bytes){calls++;assert.equal(name,"SHA-256");encoded=Buffer.from(bytes);return new Promise(resolve=>{release=()=>{const hash=createHash("sha256").update(encoded).digest();resolve(hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength));};});}}},async()=>{
        const pending=digest(value);assert.equal(calls,1);assert.equal(encoded.toString("utf8"),prefix+text);value.request.expectedStoreRevision=99;value.request.payload.periodId="mutated";value.requesterId="NU5wyoRbnaYVDABp";release();assert.equal(await pending,expectedDigest);
      });calls=0;break;
    }
    case "digest-native-unavailable":for(const unavailable of [undefined,{}, {subtle:{}}])await withCrypto(unavailable,async()=>assert.rejects(digest(saved),reason(c.expected)));break;
    case "digest-native-rejected":{const error=Error("Native crypto rejection");await withCrypto({subtle:{digest:()=>Promise.reject(error)}},async()=>assert.rejects(digest(saved),e=>e===error));break;}
    case "digest-native-invalid-result":for(const result of [undefined,null,new ArrayBuffer(0),new ArrayBuffer(31),new ArrayBuffer(33),new Uint8Array(32),{byteLength:32}])await withCrypto({subtle:{digest:async()=>result}},async()=>assert.rejects(digest(saved),reason(c.expected)));break;
    default:assert.fail(`Missing prepared case ${c.case}`);
  }
  assert.equal(calls,0);
});
test("prepared text, key, domain and digest literals are complete and deeply frozen",async()=>{
  assert.deepEqual(admit(request),request);assert.equal(key(saved),scopeKey);assert.equal(encode(saved),text);assert.equal(domain,prefix);assert.equal(CAMPAIGN_REQUEST_LIMITS.maxTextLength,limit);assert.equal(await digest(saved),expectedDigest);
  assert.equal(expectedDigest,"sha256-v1:"+createHash("sha256").update(prefix+text,"utf8").digest("hex"));
  const frozen=value=>{if(value&&typeof value==="object"){assert.equal(Object.isFrozen(value),true);Object.values(value).forEach(frozen);}};[request,saved,cases,variants].forEach(frozen);assert.equal(new Set(cases.map(c=>c.case)).size,cases.length);assert.equal(variants.length,11);
});
test("untrusted own serializers/accessors and primitive coercion are never used",()=>{
  let calls=0;
  for(const mutate of [b=>Object.defineProperty(b,"toJSON",{get(){calls++;return ()=>{};}}),b=>Object.defineProperty(b.request.payload,"periodId",{enumerable:true,get(){calls++;return "bad";}}),b=>{b.request.namespaceId={toString(){calls++;return request.namespaceId;}};},b=>{b.request.expectedStoreRevision={valueOf(){calls++;return 0;}};}]){const b=structuredClone(saved);mutate(b);assert.throws(()=>encode(b));}
  assert.equal(calls,0);
});
test("unsupported raw binding inputs never coerce, default or silently upgrade",()=>{
  let calls=0;for(const raw of [undefined,null,true,1,{},new String(text),{toString(){calls++;return text;}}])assert.throws(()=>decode(raw),reason("campaign-request-text"));assert.equal(calls,0);
  for(const patch of [{version:"1"},{action:"mechanicstage"},{worldId:""},{calendarId:"-bad"},{actorUuid:request.actorUuid+"x"}])assert.throws(()=>bind({...request,...patch},subject));
});
test("pure request operations do not consult Foundry globals or verify declared provenance",async()=>{
  const names=["game","canvas","Hooks","fromUuid"],previous=names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]);
  for(const name of names)Object.defineProperty(globalThis,name,{configurable:true,get(){throw Error(`Unexpected global ${name}`);}});
  try{assert.equal(encode(bind(request,subject)),text);assert.equal(await digest(saved),expectedDigest);assert.equal(match(saved,saved).requesterId,subject);}
  finally{for(const [name,d]of previous)if(d)Object.defineProperty(globalThis,name,d);else delete globalThis[name];}
});
