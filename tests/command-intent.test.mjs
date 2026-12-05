// SPDX-License-Identifier: GPL-3.0-only
// Binding/transport characterization; no gameplay, authentication or recovery.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {canonical} from "../experiments/architecture/effect-replay.mjs";
import {INTENT_LIMITS,prepareCommandIntent as prepare,admitCommandIntent as admit,compareCommandIntents as compare} from "../experiments/architecture/command-intent.mjs";
import {COMMAND_INTENT_ORACLE as oracle} from "./fixtures/command-intent-oracle.mjs";
const command=()=>structuredClone(oracle.command),copy=value=>structuredClone(value),reason=code=>error=>error.code===code;
function withCrypto(replacement,task) {
  const original=Object.getOwnPropertyDescriptor(globalThis,"crypto");Object.defineProperty(globalThis,"crypto",{value:replacement,configurable:true});
  return Promise.resolve().then(task).finally(()=>Object.defineProperty(globalThis,"crypto",original));
}
test("preimplementation canonical text, namespace and separate standard SHA-256 literal match",async()=>{
  assert.equal(oracle.candidateDidNotExist,true);assert.equal(Buffer.byteLength(oracle.canonicalText),445);
  assert.equal(createHash("sha256").update(oracle.canonicalText).digest("hex"),oracle.expectedDigest);
  const input=command(),before=JSON.stringify(input),result=await prepare(input,oracle.requesterId);
  assert.equal(result.key,oracle.expectedKey);assert.equal(result.digest,oracle.expectedDigest);assert.equal(JSON.stringify(input),before);assert.notEqual(result.command,input);
  assert(Object.isFrozen(result)&&Object.isFrozen(result.command)&&Object.isFrozen(result.command.context)&&Object.isFrozen(result.command.payload));
  assert.equal(await compare(result,await admit(result)),"matching");assert.deepEqual(await admit(JSON.parse(JSON.stringify(result))),result);
});
test("object key order is immaterial while array order and unnormalized Unicode remain bound",async()=>{
  const first=command();first.payload={z:["é","e\u0301","😀","\ud800","\n\"\\"],a:{b:2,a:1}};
  const second={payload:{a:{a:1,b:2},z:[...first.payload.z]},context:{...first.context},profile:first.profile,action:first.action,id:first.id,version:1};
  const a=await prepare(first,"owner"),b=await prepare(second,"owner");assert.equal(await compare(a,b),"matching");
  second.payload.z.reverse();await assert.rejects(compare(a,await prepare(second,"owner")),reason("intent-reuse"));
  const unicodeA=command(),unicodeB=command();unicodeA.payload={text:"é"};unicodeB.payload={text:"e\u0301"};
  await assert.rejects(compare(await prepare(unicodeA,"owner"),await prepare(unicodeB,"owner")),reason("intent-reuse"));
});
test("UTF-16 key ordering and ECMAScript escaping are explicit rather than locale sorting",async()=>{
  const input=command();input.payload=JSON.parse('{"\ue000":1,"😀":2,"10":3,"2":4,"lone":"\\ud800"}');
  const expectedPayload='{"10":3,"2":4,"lone":"\\ud800","😀":2,"\ue000":1}',expected=oracle.canonicalText.replace('{"distance":1,"kind":"straight"}',expectedPayload);
  assert.equal(canonical(input.payload),expectedPayload);assert.equal((await prepare(input,"owner")).digest,createHash("sha256").update(expected).digest("hex"));
});
test("literal method-like keys and null prototypes are copied as detached safe data",async()=>{
  const input=command();input.payload=Object.assign(Object.create(null),JSON.parse('{"__proto__":{"marker":true},"constructor":"saved","equals":"saved","toJSON":"saved"}'));
  const result=await prepare(input,"owner");assert.equal(Object.getPrototypeOf(result.command.payload),Object.prototype);assert(Object.hasOwn(result.command.payload,"__proto__"));assert.equal({}.marker,undefined);
  input.payload.__proto__.marker=false;assert.equal(result.command.payload.__proto__.marker,true);assert.equal(await compare(result,await admit(result)),"matching");
});
test("caller mutation immediately after preparation starts cannot change the closed intent",async()=>{
  const input=command(),pending=prepare(input,"owner");input.payload.distance=2;input.context.phase=2;input.id="new-id";
  const result=await pending;assert.equal(result.digest,oracle.expectedDigest);assert.equal(result.key,oracle.expectedKey);assert.deepEqual(result.command,oracle.command);
});
test("saved admission copies the whole record before hashing",async()=>{
  const mutable=copy(await prepare(command(),"owner")),pending=admit(mutable);mutable.command.payload.distance=2;mutable.digest="f".repeat(64);mutable.requesterId="other";
  const result=await pending;assert.equal(result.digest,oracle.expectedDigest);assert.deepEqual(result.command,oracle.command);assert.equal(result.requesterId,"owner");
});
test("comparison copies BOTH originals before either asynchronous hash starts",async()=>{
  const original=await prepare(command(),"owner"),first=copy(original),second=copy(original),native=globalThis.crypto.subtle;let calls=0,release;
  const gate=new Promise(resolve=>release=resolve);
  await withCrypto({subtle:{async digest(...args){calls++;await gate;return native.digest(...args);}}},async()=>{
    const pending=compare(first,second);assert.equal(calls,2);first.command.payload.distance=2;second.command.payload.distance=3;first.key="changed";second.digest="f".repeat(64);release();assert.equal(await pending,"matching");
  });
});
for(const [name,change]of [
  ["action",c=>c.action="other-action"],["payload",c=>c.payload.distance=2],["scene",c=>c.context.sceneId="other-scene"],
  ["turn",c=>c.context.turn=2],["phase",c=>c.context.phase=2],["actor",c=>c.context.actorUuid="Actor.other"],
  ["token",c=>c.context.tokenUuid="Scene.scene.Token.other"],["read set",c=>c.context.readSetDigest="f".repeat(64)],
  ["null actor",c=>c.context.actorUuid=null],["null token",c=>c.context.tokenUuid=null]
])test(`same namespace with changed ${name} conflicts after valid content construction`,async()=>{
  const input=command(),before=await prepare(input,"owner");change(input);const after=await prepare(input,"owner");assert.equal(before.key,after.key);assert.notEqual(before.digest,after.digest);await assert.rejects(compare(before,after),reason("intent-reuse"));
});
for(const [name,change,requester]of [
  ["world",c=>c.context.worldId="other-world","owner"],["encounter",c=>c.context.encounterId="other-duel","owner"],
  ["action id",c=>c.id="other-id","owner"],["requester",()=>{},"other"]
])test(`changed ${name} occupies a distinct namespace`,async()=>{
  const input=command(),before=await prepare(input,"owner");change(input);const after=await prepare(input,requester);assert.notEqual(before.key,after.key);assert.equal(await compare(before,after),"distinct");
});
test("payload author-like fields are inert data, never requester authority",async()=>{
  const input=command();input.payload={author:"gm",requesterId:"gm"};const result=await prepare(input,"owner");assert.equal(result.requesterId,"owner");assert(result.key.includes('"owner"'));assert.equal(result.command.payload.author,"gm");
  for(const field of ["author","requesterId"])await assert.rejects(prepare({...command(),[field]:"gm"},"owner"),reason("intent-shape"));
});
test("a self-consistent declared requester record proves no authentication",async()=>{
  const claimed=await prepare(command(),"gm"),admitted=await admit(claimed);assert.equal(admitted.requesterId,"gm");assert.equal(await compare(claimed,await prepare(command(),"owner")),"distinct");
});
test("requester identifiers reject boxed or coerced values without digest calls",async()=>{
  let calls=0;const value={toString(){calls++;return "owner";}};
  await withCrypto({subtle:{async digest(){calls++;return new ArrayBuffer(32);}}},async()=>{for(const id of [value,new String("owner"),undefined,null,1,""])await assert.rejects(prepare(command(),id),reason("intent-identity"));assert.equal(calls,0);});
});
test("exact identifier limits round trip and the next character rejects",async()=>{
  for(const [field,length]of [["id",128],["action",128],["worldId",64],["encounterId",64],["sceneId",64],["actorUuid",256],["tokenUuid",256],["requesterId",64]]){
    const input=command(),requester=field==="requesterId"?"a".repeat(length):"owner",target=["id","action"].includes(field)?input:input.context;
    if(field!=="requesterId")target[field]="a".repeat(length);
    const result=await prepare(input,requester);assert.deepEqual(await admit(result),result);
    if(field==="requesterId")await assert.rejects(prepare(input,requester+"a"),reason("intent-identity"));else{target[field]+="a";await assert.rejects(prepare(input,requester),reason("intent-identity"));}
  }
});
test("safe turn extremes phase edges and independently null document identifiers are explicit",async()=>{
  const input=command();input.context.turn=9007199254740991;input.context.phase=5;input.context.actorUuid=null;input.context.tokenUuid=null;const result=await prepare(input,"owner");assert.deepEqual(await admit(result),result);
  for(const [field,value,code]of [["turn",0,"intent-context"],["turn",-1,"intent-context"],["turn",9007199254740992,"intent-data"],["phase",0,"intent-context"]]){const c=command();c.context[field]=value;await assert.rejects(prepare(c,"owner"),reason(code));}
});
test("verified hash equality alone cannot make different canonical content match",async()=>{
  await withCrypto({subtle:{async digest(){return new ArrayBuffer(32);}}},async()=>{
    const input=command(),first=await prepare(input,"owner");input.payload.distance=2;const second=await prepare(input,"owner");assert.equal(first.digest,second.digest);await assert.rejects(compare(first,second),reason("intent-reuse"));
  });
});
for(const [name,change,code]of [
  ["format",c=>c.version=2,"intent-version"],["profile",c=>c.profile="classic-2014","intent-profile"],
  ["unknown root",c=>c.extension=true,"intent-shape"],["unknown context",c=>c.context.extension=true,"intent-shape"],
  ["missing field",c=>delete c.context.sceneId,"intent-shape"],["bad phase",c=>c.context.phase=6,"intent-context"],
  ["fractional turn",c=>c.context.turn=1.5,"intent-context"],["read-set syntax",c=>c.context.readSetDigest="A".repeat(64),"intent-context"],
  ["payload root",c=>c.payload=[],"intent-shape"],["bad identifier",c=>c.id="two words","intent-identity"],
  ["unsupported full rules field",c=>c.rules={},"intent-shape"]
])test(`unsupported ${name} rejects without input repair`,async()=>{const input=command();change(input);const before=JSON.stringify(input);await assert.rejects(prepare(input,"owner"),reason(code));assert.equal(JSON.stringify(input),before);});
for(const [name,value]of [["negative zero",-0],["unsafe integral",9007199254740992],["NaN",NaN],["infinity",Infinity],["undefined",undefined],["BigInt",1n],["symbol",Symbol("x")],["function",()=>1],["date",new Date()]])test(`unsupported payload ${name} rejects`,async()=>{const input=command();input.payload.value=value;await assert.rejects(prepare(input,"owner"),reason("intent-data"));assert.equal(input.payload.value,value);});
test("accessors, hidden/symbol fields and custom prototypes reject without callbacks",async()=>{
  let calls=0;const callback=()=>{calls++;return "saved";};
  const accessor={},hidden={},symbol={[Symbol("key")]:1},custom=Object.create({toJSON:callback});Object.defineProperty(accessor,"key",{enumerable:true,get:callback});Object.defineProperty(hidden,"key",{value:1});
  for(const value of [accessor,hidden,symbol,custom]){const input=command();input.payload.value=value;await assert.rejects(prepare(input,"owner"),reason("intent-data"));}
  const input=command();input.payload.value={toJSON:callback};await assert.rejects(prepare(input,"owner"),reason("intent-data"));assert.equal(calls,0);
});
test("sparse/extended arrays and cycles reject while repeated acyclic data is copied by value",async()=>{
  const sparse=Array(1),extended=[1];extended.extra=true;const cycle={};cycle.self=cycle;
  for(const value of [sparse,extended,cycle]){const input=command();input.payload.value=value;await assert.rejects(prepare(input,"owner"),reason("intent-data"));}
  const shared={x:1},input=command();input.payload={a:shared,b:shared};const result=await prepare(input,"owner");assert.deepEqual(result.command.payload.a,result.command.payload.b);assert.notEqual(result.command.payload.a,result.command.payload.b);assert.notEqual(result.command.payload.a,shared);
});
test("malformed second input rejects before ANY comparison digest, including distinct keys",async()=>{
  const first=await prepare(command(),"owner"),second=copy(first);second.requesterId="other";second.key='[1,"ba-p0-lab","other","duel","intent-1"]';let calls=0;Object.defineProperty(second.command.payload,"bad",{enumerable:true,get(){calls++;return 1;}});
  await withCrypto({subtle:{async digest(){calls++;return new ArrayBuffer(32);}}},async()=>{await assert.rejects(compare(first,second),reason("intent-data"));assert.equal(calls,0);});
});
for(const [name,change,code]of [
  ["key",r=>r.key="wrong","intent-key"],["digest",r=>r.digest="f".repeat(64),"intent-digest"],
  ["digest spelling",r=>r.digest="F".repeat(64),"intent-digest"],["saved version",r=>r.version=2,"intent-version"],
  ["saved extra status",r=>r.status="complete","intent-shape"],["saved requester",r=>r.requesterId="claimed","intent-key"],
  ["command body",r=>r.command.payload.distance=2,"intent-digest"]
])test(`tampered ${name} rejects whole saved-record admission`,async()=>{const input=copy(await prepare(command(),"owner"));change(input);const before=JSON.stringify(input);await assert.rejects(admit(input),reason(code));assert.equal(JSON.stringify(input),before);});
test("missing, throwing and malformed crypto results produce no fallback binding",async()=>{
  for(const crypto of [undefined,{subtle:{}},{subtle:{async digest(){throw Error("Injected failure");}}},{subtle:{async digest(){return new ArrayBuffer(31);}}}])await withCrypto(crypto,async()=>{const input=command(),before=JSON.stringify(input);await assert.rejects(prepare(input,"owner"),reason("intent-crypto"));assert.equal(JSON.stringify(input),before);});
});
test("command-root depth 32 round trips through saved admission while depth 33 rejects",async()=>{
  const input=command();let value="end";for(let index=0;index<30;index++)value={next:value};input.payload={branch:value};
  const result=await prepare(input,"owner");assert.deepEqual(await admit(result),result);input.payload.branch={next:input.payload.branch};await assert.rejects(prepare(input,"owner"),reason("intent-limit"));
});
test("exact command value budget survives saved wrapper overhead and counts each occurrence",async()=>{
  const input=command();input.payload={groups:[Array(1024).fill(0),Array(1024).fill(0),Array(1024).fill(0),Array(1004).fill(0)]};
  const result=await prepare(input,"owner");assert.deepEqual(await admit(result),result);input.payload.groups[3].push(0);await assert.rejects(prepare(input,"owner"),reason("intent-limit"));
  const shared=Array(1024).fill(0);input.payload={groups:[shared,shared,shared,shared]};await assert.rejects(prepare(input,"owner"),reason("intent-limit"));
});
test("record-field array-entry and string/key boundaries are exact and round-trip",async()=>{
  const cases=[{input:Object.fromEntries(Array.from({length:256},(_,i)=>["k"+i,0])),overflow:value=>value.extra=0},
    {input:{entries:Array(1024).fill(0)},overflow:value=>value.entries.push(0)},
    {input:{text:"x".repeat(1024)},overflow:value=>value.text+="x"},
    {input:{["x".repeat(1024)]:0},overflow:value=>value["y".repeat(1025)]=0}];
  for(const {input,overflow}of cases){const c=command();c.payload=input;const result=await prepare(c,"owner");assert.deepEqual(await admit(result),result);overflow(input);await assert.rejects(prepare(c,"owner"),reason("intent-limit"));}
});
test("full canonical UTF-8 binding accepts exactly 131072 bytes and rejects overflow",async()=>{
  for(const chunk of ["x".repeat(1024),"é".repeat(512)]){
    const input=command();input.payload={chunks:[...Array(127).fill(chunk),""]};
    const expectedText=()=>oracle.canonicalText.replace('{"distance":1,"kind":"straight"}',JSON.stringify(input.payload));
    const remaining=131072-Buffer.byteLength(expectedText());assert(remaining>=0&&remaining<=1024);input.payload.chunks[127]="a".repeat(remaining);assert.equal(Buffer.byteLength(expectedText()),131072);
    const result=await prepare(input,"owner");assert.equal(result.digest,createHash("sha256").update(expectedText()).digest("hex"));assert.deepEqual(await admit(result),result);
    input.payload.chunks[127]+="a";await assert.rejects(prepare(input,"owner"),reason("intent-limit"));
  }
});
test("declared resource limits are immutable experimental policy",()=>{assert.deepEqual(INTENT_LIMITS,{depth:32,values:4096,fields:256,entries:1024,text:1024,bytes:131072});assert(Object.isFrozen(INTENT_LIMITS));});
