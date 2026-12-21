// SPDX-License-Identifier: GPL-3.0-only
// The serialised, revision-checked encounter writer (issue #149).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {readEncounter,saveEncounter,mutateEncounter,EncounterConflict} from "../module/services/encounter-store.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";

beforeEach(resetGameplay);
const live=()=>game.settings.get("ballistic-asphalt","encounter");

test("two overlapping snapshot saves both survive",async()=>{
  await command("start").catch(()=>{});
  const first=readEncounter(),second=readEncounter();
  first.collisionContacts=[{key:"a|b",note:"first"}];
  second.nightCombat=true;
  await saveEncounter(first);await saveEncounter(second);
  assert.deepEqual(live().collisionContacts,[{key:"a|b",note:"first"}]);assert.equal(live().nightCombat,true);
  assert.equal(live().revision,first.revision+1,"each save takes the next revision");
  assert.deepEqual(second.collisionContacts,live().collisionContacts,"the saved snapshot is brought up to date");
});

test("a stale snapshot cannot erase a newer contact record",async()=>{
  const stale=readEncounter(),current=readEncounter();
  current.collisionContacts=[...(current.collisionContacts??[]),{key:"x|y",status:"applying"}];await saveEncounter(current);
  stale.nightCombat=!stale.nightCombat;await saveEncounter(stale);
  assert.deepEqual(live().collisionContacts.map(record=>record.key),["x|y"]);
});

test("a stale snapshot removes only what it removed itself",async()=>{
  const seed=readEncounter();seed.pending=[{actorUuid:"A",amount:1},{actorUuid:"B",amount:2}];await saveEncounter(seed);
  const stale=readEncounter(),current=readEncounter();
  current.pending.push({actorUuid:"C",amount:3});await saveEncounter(current);
  stale.pending.shift();await saveEncounter(stale);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["B","C"]);
});

test("both changing the same value differently is refused and writes nothing",async()=>{
  const stale=readEncounter(),current=readEncounter();
  current.turn=5;await saveEncounter(current);const before=JSON.stringify(live());
  stale.turn=7;
  await assert.rejects(saveEncounter(stale),error=>error instanceof EncounterConflict&&/both changed turn\. Nothing was saved/.test(error.message));
  assert.equal(JSON.stringify(live()),before);
});

test("two records for the same pair from different snapshots are a conflict, not a duplicate",async()=>{
  const seed=readEncounter();seed.collisionContacts=[];await saveEncounter(seed);
  const stale=readEncounter(),current=readEncounter();
  current.collisionContacts=[{key:"a|b",status:"applying"}];await saveEncounter(current);
  stale.collisionContacts=[{key:"a|b",status:"applied"}];
  await assert.rejects(saveEncounter(stale),/both changed collisionContacts \(a\|b\)/);
  assert.deepEqual(live().collisionContacts,[{key:"a|b",status:"applying"}]);
});

test("mutations run one at a time, each against the state its predecessor saved",async()=>{
  const order=[];
  await Promise.all([1,2,3].map(n=>mutateEncounter(async state=>{order.push(`start ${n}`);await new Promise(resolve=>setTimeout(resolve,5));state.marks=[...(state.marks??[]),n];order.push(`end ${n}`);})));
  assert.deepEqual(live().marks,[1,2,3]);
  assert.deepEqual(order,["start 1","end 1","start 2","end 2","start 3","end 3"]);
});

test("only the active GM saves, and a save that does not persist is reported",async()=>{
  const user=game.user;game.user={...user,id:"someone-else"};
  try{await assert.rejects(mutateEncounter(state=>{state.turn=2;}),/Only the active GM saves encounter changes/);}
  finally{game.user=user;}
  const set=game.settings.set;game.settings.set=async()=>{};
  try{await assert.rejects(mutateEncounter(state=>{state.turn=2;}),error=>error.code==="encounter-unconfirmed");}
  finally{game.settings.set=set;}
});

test("a save from a snapshot whose base is no longer known is refused",async()=>{
  const ghost={...readEncounter(),revision:9999};
  await assert.rejects(saveEncounter(ghost),EncounterConflict);
});

// Through the real command path.
async function tbone() {
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Rammer",p),b=vehicle("Crossing car",q);game.actors.push(p,q,a,b);
  const source=token(a,400,450,0),target=token(b,400,380,90);canvas.scene=scene;await command("start");
  a.system.speed=40;b.system.speed=20;a.system.handling=6;b.system.handling=6;
  return {a,payload:{tokenUuid:source.uuid,targetUuid:target.uuid,type:"auto",sideA:"auto",sideB:"auto"}};
}

test("a vehicle collision's contact record survives an encounter save made while it resolves",async()=>{
  const {a,payload}=await tbone();
  // Another writer saves from a snapshot taken before the collision recorded anything.
  const other=readEncounter();
  const Previous=globalThis.Roll;let done=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(!done){done=true;other.nightCombat=true;await saveEncounter(other);}return this;}};
  try{await command("collision",a,payload);}finally{globalThis.Roll=Previous;}
  assert.equal(saved.nightCombat,true);assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"]);
});

test("a stale encounter save after a vehicle collision keeps its contact record",async()=>{
  const {a,payload}=await tbone();
  const stale=readEncounter();
  await command("collision",a,payload);
  stale.nightCombat=true;await saveEncounter(stale);
  assert.deepEqual(saved.collisionContacts.map(record=>record.status),["applied"],"a repeat is still continued contact");
  await assert.rejects(command("collision",a,payload),/remained in contact/);
});

test("no module writes the encounter setting except the encounter store",()=>{
  const root=path.resolve("module"),offenders=[];
  const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(file.endsWith(".mjs")&&!file.endsWith(`${path.sep}encounter-store.mjs`)){
    const text=fs.readFileSync(file,"utf8");
    if(/settings\s*\.\s*set\s*\(/.test(text)&&/["'`]encounter["'`]/.test(text))offenders.push(path.relative(root,file));
    if(/settings\s*\.\s*set\s*\(\s*[^,]+,\s*["'`]encounter["'`]/.test(text))offenders.push(path.relative(root,file));
  }}};
  walk(root);
  assert.deepEqual([...new Set(offenders)],[],"use mutateEncounter or saveEncounter from module/services/encounter-store.mjs");
});
