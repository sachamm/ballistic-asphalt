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
  const first=readEncounter(),second=readEncounter();
  first.collisionContacts=[{key:"a|b",note:"first"}];
  second.nightCombat=true;
  await saveEncounter(first);await saveEncounter(second);
  assert.deepEqual(live().collisionContacts,[{key:"a|b",note:"first"}]);assert.equal(live().nightCombat,true);
  assert.equal(live().revision,first.revision+1,"each save takes the next revision");
  assert.deepEqual(second.collisionContacts,live().collisionContacts,"the saved snapshot is brought up to date");
});

test("a new encounter set up while another save lands still starts",async()=>{
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);token(a,400,450,0);canvas.scene=scene;
  const update=a.update.bind(a);let done=false;
  a.update=async(...args)=>{if(!done){done=true;await mutateEncounter(state=>{state.nightCombat=true;});}return update(...args);};
  assert.match(await command("start"),/Encounter started/);
  assert.equal(live().active,true);assert.equal(live().nightCombat,true);
});

test("a stale snapshot cannot erase a newer contact record",async()=>{
  const stale=readEncounter(),current=readEncounter();
  current.collisionContacts=[...(current.collisionContacts??[]),{key:"x|y",status:"applying"}];await saveEncounter(current);
  stale.nightCombat=!stale.nightCombat;await saveEncounter(stale);
  assert.deepEqual(live().collisionContacts.map(record=>record.key),["x|y"]);
});

test("a stale snapshot may add entries but not remove ones it cannot identify",async()=>{
  const seed=readEncounter();seed.pending=[{actorUuid:"A",amount:1},{actorUuid:"B",amount:2}];await saveEncounter(seed);
  const stale=readEncounter(),current=readEncounter();
  current.pending.push({actorUuid:"C",amount:3});await saveEncounter(current);
  const adder=readEncounter();
  stale.pending.shift();
  await assert.rejects(saveEncounter(stale),/pending lost an entry that another save may have queued again/);
  adder.pending.push({actorUuid:"E",amount:5});await saveEncounter(adder);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A","B","C","E"]);
});

test("a hit consumed and queued again is not removed by a stale snapshot",async()=>{
  const seed=readEncounter();seed.pending=[{actorUuid:"A",amount:1}];await saveEncounter(seed);
  const stale=readEncounter();
  const consumer=readEncounter();consumer.pending.shift();await saveEncounter(consumer);
  const requeue=readEncounter();requeue.pending.push({actorUuid:"A",amount:1});await saveEncounter(requeue);
  stale.pending.shift();
  await assert.rejects(saveEncounter(stale),/lost an entry/);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
});

test("two snapshots claiming the same new record conflict even with equal content",async()=>{
  const seed=readEncounter();seed.collisionContacts=[];await saveEncounter(seed);
  const one=readEncounter(),two=readEncounter();
  one.collisionContacts.push({key:"a|b",status:"applying"});two.collisionContacts.push({key:"a|b",status:"applying"});
  await saveEncounter(one);
  await assert.rejects(saveEncounter(two),/collisionContacts \(a\|b\) was added by both saves/);
});

test("added entries keep the submitted order",async()=>{
  const seed=readEncounter();seed.pending=[{actorUuid:"A"}];await saveEncounter(seed);
  const stale=readEncounter(),other=readEncounter();
  other.pending.push({actorUuid:"X"});await saveEncounter(other);
  stale.pending=[{actorUuid:"A"},{actorUuid:"B"},{actorUuid:"A"}];await saveEncounter(stale);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A","X","B","A"]);
});

test("both changing the same value differently is refused and writes nothing",async()=>{
  const stale=readEncounter(),current=readEncounter();
  current.weather="rain";await saveEncounter(current);const before=JSON.stringify(live());
  stale.weather="snow";
  await assert.rejects(saveEncounter(stale),error=>error instanceof EncounterConflict&&/both changed weather\. Nothing was saved/.test(error.message));
  assert.equal(JSON.stringify(live()),before);
});

test("two records for the same pair from different snapshots are a conflict, not a duplicate",async()=>{
  const seed=readEncounter();seed.collisionContacts=[];await saveEncounter(seed);
  const stale=readEncounter(),current=readEncounter();
  current.collisionContacts=[{key:"a|b",status:"applying"}];await saveEncounter(current);
  stale.collisionContacts=[{key:"a|b",status:"applied"}];
  await assert.rejects(saveEncounter(stale),/collisionContacts \(a\|b\) was added by both saves/);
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
  const current=readEncounter();current.turn=3;await saveEncounter(current);
  const ghost={...readEncounter(),writeId:"never-read",turn:4};
  await assert.rejects(saveEncounter(ghost),/the state this action read is no longer known/);
  assert.equal(live().turn,3);
});

test("a record one save removed and the other changed is a conflict, in either order",async()=>{
  for(const removerFirst of [true,false]) {
    resetGameplay();
    const seed=readEncounter();seed.grenades=[{id:"g1",countdown:3}];await saveEncounter(seed);
    const remover=readEncounter(),changer=readEncounter();
    remover.grenades=[];changer.grenades[0].countdown=2;
    const [first,second]=removerFirst?[remover,changer]:[changer,remover];
    await saveEncounter(first);const before=JSON.stringify(live());
    await assert.rejects(saveEncounter(second),/grenades \(g1\) was changed by one save and removed by the other/);
    assert.equal(JSON.stringify(live()),before);
  }
});

test("the same change to a record from both saves is kept once, with unrelated additions",async()=>{
  const seed=readEncounter();seed.collisionContacts=[{key:"a|b",status:"applying"}];await saveEncounter(seed);
  const one=readEncounter(),two=readEncounter();
  one.collisionContacts[0].status="applied";one.collisionContacts.push({key:"c|d",status:"applying"});
  two.collisionContacts[0].status="applied";two.collisionContacts.push({key:"e|f",status:"applying"});
  await saveEncounter(one);await saveEncounter(two);
  assert.deepEqual(live().collisionContacts.map(record=>[record.key,record.status]),[["a|b","applied"],["c|d","applying"],["e|f","applying"]]);
});

test("two saves each creating a missing collection keep both entries",async()=>{
  const one=readEncounter(),two=readEncounter();
  assert.equal(one.collisionContacts,undefined);
  one.collisionContacts=[{key:"a|b",status:"applying"}];two.collisionContacts=[{key:"c|d",status:"applying"}];
  await saveEncounter(one);await saveEncounter(two);
  assert.deepEqual(live().collisionContacts.map(record=>record.key),["a|b","c|d"]);
});

test("two equal events added independently are both kept",async()=>{
  const one=readEncounter(),two=readEncounter();
  one.pending.push({actorUuid:"A",amount:1});two.pending.push({actorUuid:"A",amount:1});
  await saveEncounter(one);await saveEncounter(two);
  assert.equal(live().pending.length,2);
  // Saving the same snapshot again adds nothing.
  await saveEncounter(two);assert.equal(live().pending.length,2);
});

test("a command that read an encounter which has since been replaced cannot change the new one",async()=>{
  await mutateEncounter(state=>{state.id="first-encounter";state.active=true;});
  const old=readEncounter(),replacement=readEncounter();
  replacement.id="next-encounter";replacement.pending=[];await saveEncounter(replacement);
  for(const change of [state=>{state.grenades=[...(state.grenades??[]),{id:"late"}];},state=>{state.active=false;}]) {
    const stale=JSON.parse(JSON.stringify(old));change(stale);
    await assert.rejects(saveEncounter(stale),/ended or been replaced/);
  }
  assert.equal(live().id,"next-encounter");assert.equal(live().grenades?.some?.(grenade=>grenade.id==="late")??false,false);
});

test("a GM who stops being the active GM while a change awaits writes nothing",async()=>{
  const before=JSON.stringify(live()),users=game.users;
  await assert.rejects(mutateEncounter(async state=>{state.turn=9;game.users={...users,activeGM:{id:"another-gm"}};}),/Only the active GM saves encounter changes/);
  game.users=users;
  assert.equal(JSON.stringify(live()),before);
});

test("a different state saved under the same revision is not taken for the one a snapshot read",async()=>{
  const snapshot=readEncounter();
  // Another client saves a different state under the same revision.
  const other={...JSON.parse(JSON.stringify(live())),revision:snapshot.revision,writeId:"other-client",turn:8};
  await game.settings.set("ballistic-asphalt","encounter",other);
  const later=readEncounter();
  // The earlier snapshot cannot treat turn 8 as its own base.
  snapshot.nightCombat=true;
  await assert.rejects(saveEncounter(snapshot),/moved to another phase/);
  later.nightCombat=true;await saveEncounter(later);assert.equal(live().turn,8);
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

// Finds settings.set calls whose key argument is the encounter setting.
export function encounterWrites(source) {
  // Comments are ignored, so a commented argument cannot hide the key.
  const text=source.replace(/\/\*[\s\S]*?\*\//g," ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g,"$1");
  // Names bound to the "encounter" key in this file, such as KEY="encounter".
  const names=new Set([...text.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*(["'`])encounter\2/g)].map(match=>match[1]));
  const found=[];
  for(const match of text.matchAll(/settings\s*(?:\??\.\s*set|(?:\?\.\s*)?\[\s*(["'`])set\1\s*\])\s*(?:\?\.\s*)?\(/g)) {
    const args=text.slice(match.index+match[0].length,match.index+match[0].length+200);
    const second=/^(?:[^,()]|\([^()]*\))*,\s*([^,()]+)/.exec(args)?.[1]?.trim();
    if(second&&(/^(["'`])encounter\1$/.test(second)||names.has(second)))found.push(match.index);
  }
  return found;
}

test("the direct-write scanner flags encounter writes only",()=>{
  assert.equal(encounterWrites('await game.settings.set(ID,"encounter",state);').length,1);
  assert.equal(encounterWrites("game.settings.set( 'ballistic-asphalt' , `encounter` , value)").length,1);
  assert.equal(encounterWrites('const now=encounter();await game.settings.set(ID,"funds",value);').length,0);
  assert.equal(encounterWrites('game.settings.get(ID,"encounter")').length,0);
  assert.equal(encounterWrites('const KEY="encounter";await game.settings.set(ID,KEY,next,options);').length,1);
  assert.equal(encounterWrites('const KEY="funds";await game.settings.set(ID,KEY,next);').length,0);
  assert.equal(encounterWrites('game.settings.set(ID, /* encounter state */ "encounter", state);').length,1);
  assert.equal(encounterWrites('game.settings["set"](ID,"encounter",state);').length,1);
  assert.equal(encounterWrites('game.settings?.set(ID,"encounter",state);').length,1);
  assert.equal(encounterWrites('game.settings.set((ID),"encounter",state);').length,1);
  // The store itself is the one file that writes it.
  assert.equal(encounterWrites(fs.readFileSync("module/services/encounter-store.mjs","utf8")).length,1);
});

test("no module writes the encounter setting except the encounter store",()=>{
  const root=path.resolve("module"),offenders=[];
  const walk=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);
    if(entry.isDirectory())walk(file);
    else if(file.endsWith(".mjs")&&file!==path.join(root,"services","encounter-store.mjs")&&encounterWrites(fs.readFileSync(file,"utf8")).length)offenders.push(path.relative(root,file));
  }};
  walk(root);
  assert.deepEqual(offenders,[],"use mutateEncounter or saveEncounter from module/services/encounter-store.mjs");
});

test("a stale save is refused once the encounter it read has ended or moved to another phase",async()=>{
  await mutateEncounter(state=>{state.id="e1";state.active=true;state.turn=1;state.phase=1;state.grenades=[];});
  for(const move of [state=>{state.active=false;},state=>{state.phase=2;}]) {
    const stale=readEncounter(),other=readEncounter();
    move(other);await saveEncounter(other);
    stale.grenades.push({id:"late"});
    await assert.rejects(saveEncounter(stale),/moved to another phase, ended or been replaced/);
    assert.deepEqual(live().grenades,[]);
    await mutateEncounter(state=>{state.active=true;state.phase=1;});
  }
});

test("an edit made to a snapshot while its write is in progress is kept and saved by the next save",async()=>{
  const state=readEncounter(),set=game.settings.set,written=[];let release,entered;
  const gate=new Promise(resolve=>{release=resolve;}),started=new Promise(resolve=>{entered=resolve;});
  game.settings.set=async(scope,key,value,options)=>{written.push(value.pending.map(hit=>hit.actorUuid));entered();await gate;return set(scope,key,value,options);};
  state.pending.push({actorUuid:"A",amount:1});
  const first=saveEncounter(state);
  await started;// the first write has begun
  state.pending.push({actorUuid:"B",amount:2});
  const second=saveEncounter(state);
  release();await first;await second;game.settings.set=set;
  assert.deepEqual(written,[["A"],["A","B"]]);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A","B"]);
  assert.deepEqual(state.pending.map(hit=>hit.actorUuid),["A","B"]);
});

test("adding a field set to null is not mistaken for leaving it missing",async()=>{
  const stale=readEncounter(),other=readEncounter();
  other.turn=(other.turn??1)+0;other.nightCombat=true;await saveEncounter(other);
  stale.special=null;await saveEncounter(stale);
  assert.equal(live().special,null);assert.ok("special" in live());
});

test("a phase change or ending saved from a stale snapshot is refused",async()=>{
  await mutateEncounter(state=>{state.id="e1";state.active=true;state.turn=1;state.phase=1;state.pending=[];});
  for(const move of [state=>{state.phase=2;},state=>{state.active=false;}]) {
    const advancing=readEncounter(),other=readEncounter();
    other.pending.push({actorUuid:"A",amount:1});await saveEncounter(other);
    move(advancing);
    await assert.rejects(saveEncounter(advancing),/another save landed before this phase change, ending or new encounter/);
    assert.equal(live().phase,1);assert.equal(live().active,true);
    await mutateEncounter(state=>{state.pending=[];});
  }
});

test("a snapshot whose edits cannot be carried onto its save is retired, so nothing is duplicated",async()=>{
  await mutateEncounter(state=>{state.pending=[];state.grenades=[{id:"g1",countdown:3}];});
  const stale=readEncounter(),other=readEncounter();
  other.grenades[0].countdown=2;await saveEncounter(other);
  const set=game.settings.set;let entered;const started=new Promise(resolve=>{entered=resolve;});let release;const gate=new Promise(resolve=>{release=resolve;});
  game.settings.set=async(...args)=>{entered();await gate;return set(...args);};
  stale.pending.push({actorUuid:"A",amount:1});
  const saving=saveEncounter(stale);
  await started;stale.grenades[0].countdown=1;// conflicts with the other save's 2
  release();await saving;game.settings.set=set;
  assert.equal(live().pending.length,1);
  await assert.rejects(saveEncounter(stale),/no longer known/);
  assert.equal(live().pending.length,1,"the hit is not added twice");
});

test("a write that persists and then reports an error counts as saved; an uncertain one retires the snapshot",async()=>{
  const state=readEncounter(),set=game.settings.set;let calls=0;
  game.settings.set=async(...args)=>{await set(...args);if(++calls===1)throw new Error("Socket closed.");};
  state.pending.push({actorUuid:"A",amount:1});
  const first=saveEncounter(state),second=saveEncounter(state);
  await first;await second;game.settings.set=set;
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
  // A write whose outcome cannot be confirmed retires the snapshot.
  game.settings.set=async()=>{};
  state.pending.push({actorUuid:"B",amount:2});
  await assert.rejects(saveEncounter(state),error=>error.code==="encounter-unconfirmed");
  game.settings.set=set;
  await assert.rejects(saveEncounter(state),/no longer known/);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
});

test("a confirmation read that fails after the write retires the snapshot, so a retry adds nothing twice",async()=>{
  const state=readEncounter(),get=game.settings.get;let fail=false;
  const set=game.settings.set;game.settings.set=async(...args)=>{await set(...args);fail=true;};
  game.settings.get=(...args)=>{if(fail){fail=false;throw new Error("read failed");}return get(...args);};
  state.pending.push({actorUuid:"A",amount:1});
  try{await assert.rejects(saveEncounter(state),/read failed/);}
  finally{game.settings.get=get;game.settings.set=set;}
  await assert.rejects(saveEncounter(state),/no longer known/);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
});

test("a phase change made to a rebased snapshot during its write is not carried past the stale check",async()=>{
  await mutateEncounter(state=>{state.id="e1";state.active=true;state.turn=1;state.phase=1;state.pending=[];});
  const one=readEncounter(),two=readEncounter();
  one.pending.push({actorUuid:"A",amount:1});await saveEncounter(one);
  const set=game.settings.set;let entered;const started=new Promise(resolve=>{entered=resolve;});let release;const gate=new Promise(resolve=>{release=resolve;});
  game.settings.set=async(...args)=>{entered();await gate;return set(...args);};
  two.nightCombat=true;
  const saving=saveEncounter(two);
  await started;two.phase=2;
  release();await saving;game.settings.set=set;
  await assert.rejects(saveEncounter(two),/no longer known/);
  assert.equal(live().phase,1);assert.equal(live().nightCombat,true);
});

test("a snapshot save takes its queue place when called, ahead of later changes",async()=>{
  await mutateEncounter(state=>{state.id="e1";state.active=true;state.turn=1;state.phase=1;state.pending=[];});
  const state=readEncounter();state.pending.push({actorUuid:"A",amount:1});
  const saving=saveEncounter(state),advancing=mutateEncounter(fresh=>{fresh.phase=2;});
  await saving;await advancing;
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);assert.equal(live().phase,2);
});

test("an unkeyed entry removed during a rebased write is not carried past the stale-removal check",async()=>{
  const seed=readEncounter();seed.pending=[{actorUuid:"A",amount:1}];await saveEncounter(seed);
  const stale=readEncounter();
  const consumer=readEncounter();consumer.pending.shift();await saveEncounter(consumer);
  const requeue=readEncounter();requeue.pending.push({actorUuid:"A",amount:1});await saveEncounter(requeue);
  const set=game.settings.set;let entered;const started=new Promise(resolve=>{entered=resolve;});let release;const gate=new Promise(resolve=>{release=resolve;});
  game.settings.set=async(...args)=>{entered();await gate;return set(...args);};
  stale.nightCombat=true;const saving=saveEncounter(stale);
  await started;stale.pending.shift();
  release();await saving;game.settings.set=set;
  await assert.rejects(saveEncounter(stale),/no longer known/);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
});

test("an edit that cannot be saved, made during a write, retires the snapshot so a retry adds nothing twice",async()=>{
  const state=readEncounter(),set=game.settings.set;let entered;const started=new Promise(resolve=>{entered=resolve;});let release;const gate=new Promise(resolve=>{release=resolve;});
  game.settings.set=async(...args)=>{entered();await gate;return set(...args);};
  state.pending.push({actorUuid:"A",amount:1});const saving=saveEncounter(state);
  await started;state.loop={};state.loop.self=state.loop;
  release();await saving;game.settings.set=set;
  delete state.loop;
  await assert.rejects(saveEncounter(state),/no longer known/);
  assert.deepEqual(live().pending.map(hit=>hit.actorUuid),["A"]);
});

test("encounter setup stops at the next actor when another encounter starts meanwhile",async()=>{
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("First",p),b=vehicle("Second",q);game.actors.push(p,q,a,b);token(a,400,450,0);token(b,600,450,0);canvas.scene=scene;
  const update=a.update.bind(a);let done=false;
  a.update=async(...args)=>{if(!done){done=true;await mutateEncounter(state=>{state.active=true;state.id="other";});}return update(...args);};
  await assert.rejects(command("start"),/Another encounter started while this one was being set up/);
  assert.equal(live().id,"other");assert.equal(b.system.turnState?.phase,undefined,"the second vehicle was not set up");
});

test("a stale snapshot that replaces an object holding a list with null is refused",async()=>{
  const seed=readEncounter();seed.queue={hits:[{actorUuid:"A"}]};await saveEncounter(seed);
  const stale=readEncounter();
  const consumer=readEncounter();consumer.queue.hits.shift();await saveEncounter(consumer);
  const requeue=readEncounter();requeue.queue.hits.push({actorUuid:"A"});await saveEncounter(requeue);
  stale.queue=null;
  await assert.rejects(saveEncounter(stale),/queue\.hits lost an entry/);
  assert.deepEqual(live().queue.hits,[{actorUuid:"A"}]);
});

test("encounter setup stops when another encounter started and ended meanwhile",async()=>{
  const p=driver("Pilot"),q=driver("Other"),a=vehicle("First",p),b=vehicle("Second",q);game.actors.push(p,q,a,b);token(a,400,450,0);token(b,600,450,0);canvas.scene=scene;
  const update=a.update.bind(a);let done=false;
  a.update=async(...args)=>{if(!done){done=true;await mutateEncounter(state=>{state.active=false;state.id="started-and-ended";});}return update(...args);};
  await assert.rejects(command("start"),/Another encounter started while this one was being set up/);
  assert.equal(live().id,"started-and-ended");
});

test("encounter setup stops before the next driver's cleanup when the active GM changes",async()=>{
  const one=driver("One"),two=driver("Two"),car=vehicle("Car",one);game.actors.push(one,two,car);token(car,400,450,0);canvas.scene=scene;
  for(const person of [one,two])person.system.boarding={encounter:"old",action:"enter"};
  const users=game.users,update=one.update.bind(one);
  one.update=async(...args)=>{game.users={...users,activeGM:{id:"another-gm"}};return update(...args);};
  try{await assert.rejects(command("start"),/The active GM changed while the encounter was being set up/);}
  finally{game.users=users;}
  assert.equal(two.system.boarding.encounter,"old","the second driver was not cleaned up");
});

test("deleting a keyed record from a stale snapshot is refused when its nested list may hold a requeued entry",async()=>{
  const seed=readEncounter();seed.grenades=[{id:"g1",hits:[{actorUuid:"A"}]}];await saveEncounter(seed);
  const stale=readEncounter();
  const consumer=readEncounter();consumer.grenades[0].hits.shift();await saveEncounter(consumer);
  const requeue=readEncounter();requeue.grenades[0].hits.push({actorUuid:"A"});await saveEncounter(requeue);
  stale.grenades=[];
  await assert.rejects(saveEncounter(stale),/grenades \(g1\)\.hits lost an entry/);
  assert.deepEqual(live().grenades,[{id:"g1",hits:[{actorUuid:"A"}]}]);
});

test("a collection initialised from null by both saves keeps both additions and refuses a double claim",async()=>{
  const seed=readEncounter();seed.pending=null;seed.collisionContacts=null;await saveEncounter(seed);
  const one=readEncounter(),two=readEncounter();
  one.pending=[{actorUuid:"A",amount:1}];two.pending=[{actorUuid:"A",amount:1}];
  await saveEncounter(one);await saveEncounter(two);
  assert.equal(live().pending.length,2,"two equal independent hits are both kept");
  const three=readEncounter(),four=readEncounter();
  three.collisionContacts=[{key:"a|b",status:"applying"}];four.collisionContacts=[{key:"a|b",status:"applying"}];
  await saveEncounter(three);
  await assert.rejects(saveEncounter(four),/collisionContacts \(a\|b\) was added by both saves/);
});

test("off-road wear after the start stops when the active GM changes",async()=>{
  const p=driver("One"),q=driver("Two"),a=vehicle("First",p),b=vehicle("Second",q);game.actors.push(p,q,a,b);token(a,400,450,0);token(b,600,450,0);canvas.scene=scene;
  const users=game.users,set=game.settings.set;let started=false;
  game.settings.set=async(...args)=>{await set(...args);if(args[2]?.active&&!started){started=true;game.users={...users,activeGM:{id:"another-gm"}};}};
  try{await assert.rejects(command("start"),/The encounter started, but the active GM or the encounter changed before off-road wear was checked for First/);}
  finally{game.users=users;game.settings.set=set;}
  assert.equal(live().active,true);
});

test("encounter setup does not write a vehicle's turn state after the active GM changes during its reflex roll",async()=>{
  const p=driver("One"),a=vehicle("First",p);game.actors.push(p,a);token(a,400,450,0);canvas.scene=scene;
  const before=JSON.stringify(a.system.turnState),users=game.users,Previous=globalThis.Roll;let rolled=false;
  globalThis.Roll=class extends Previous{async evaluate(){await super.evaluate();if(!rolled){rolled=true;game.users={...users,activeGM:{id:"another-gm"}};}return this;}};
  try{await assert.rejects(command("start"),/The active GM changed while the encounter was being set up/);}
  finally{game.users=users;globalThis.Roll=Previous;}
  assert.ok(rolled,"the driver's reflex was rolled");
  assert.equal(JSON.stringify(a.system.turnState),before);
  assert.equal(live().active,false);
});

test("an uncontested save keeps nested objects, so a record held across it can still be edited",async()=>{
  const state=readEncounter();state.grenades=[{id:"g1",hits:[]}];await saveEncounter(state);
  const held=state.grenades[0];await saveEncounter(state);
  held.hits.push({actorUuid:"A"});await saveEncounter(state);
  assert.deepEqual(readEncounter().grenades[0].hits,[{actorUuid:"A"}]);
});
