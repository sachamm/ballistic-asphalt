// SPDX-License-Identifier: GPL-3.0-only
// Requests a GM client left unfinished are stopped on their chat card when a GM's page loads, never resumed (issue #35).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {strandedKind,stopStrandedCommands,strandedNotice,STRANDED_TEXT} from "../module/services/stranded-commands.mjs";
import {withCommandLock,createCommandGate,finishedCommands} from "../module/services/command-lock.mjs";
import {gm,owner,driver,resetGameplay} from "./support/gameplay-fixture.mjs";
import {registerGameplay} from "../module/services/gameplay.mjs";

const ID="ballistic-asphalt";
const escape=text=>String(text).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll("'","&#39;");
// A chat card as Foundry keeps it: update merges dotted paths and returns the document.
function card(id,status,{resolver,action="fire",update}={}) {
  const flags={status,command:{version:1,action,actorUuid:"Actor.a",payload:{}},...(resolver?{resolver}:{})};
  const message={id,content:"<p class=\"ba-command\">fire: awaiting GM resolution</p>",flags,updates:[],getFlag:(scope,key)=>scope===ID?flags[key]:undefined,
    update:update??(async changes=>{message.updates.push(changes);for(const [path,value] of Object.entries(changes)){if(path==="content")message.content=value;else flags[path.split(".").at(-1)]=value;}return message;})};
  return message;
}
const alone=()=>({me:"gm",primary:true,otherGMs:[]});
const scan=(messages,options={})=>stopStrandedCommands(messages,{queued:new Set(),finished:new Set(),context:alone,escape,...options});

test("a request is stranded only when no connected GM page can still hold it",()=>{
  const me={me:"gm",primary:true,otherGMs:[]},withOther={me:"gm",primary:true,otherGMs:["gm2"]},second={me:"gm",primary:false,otherGMs:["gm2"]};
  assert.equal(strandedKind({status:"running",resolver:"gm"},me),"running");
  assert.equal(strandedKind({status:"pending"},me),"pending");
  for(const status of ["complete","failed","blocked",undefined,"unknown"])assert.equal(strandedKind({status,resolver:"gm"},me),null);
  // This page's own queue still holds it, or a tab of this browser has just finished it.
  assert.equal(strandedKind({status:"pending",queuedHere:true},me),null);
  assert.equal(strandedKind({status:"running",resolver:"gm",queuedHere:true},me),null);
  assert.equal(strandedKind({status:"running",resolver:"gm",finishedHere:true},me),null);
  // Another connected GM may hold a waiting request, or one it marked, or one nobody is named for.
  assert.equal(strandedKind({status:"pending"},withOther),null);
  assert.equal(strandedKind({status:"running",resolver:"gm2"},withOther),null);
  assert.equal(strandedKind({status:"running"},withOther),null);
  assert.equal(strandedKind({status:"running",resolver:7},withOther),null);
  // Its resolver is gone, or was this user before a reload: it is stranded even with another GM connected.
  assert.equal(strandedKind({status:"running",resolver:"gm3"},withOther),"running");
  assert.equal(strandedKind({status:"running",resolver:"gm"},withOther),"running");
  assert.equal(strandedKind({status:"running"},me),"running");
  // A GM who is not the active GM closes only what their own earlier page load left running.
  assert.equal(strandedKind({status:"running",resolver:"gm"},second),"running");
  assert.equal(strandedKind({status:"running",resolver:"gm3"},second),null);
  assert.equal(strandedKind({status:"pending"},{...second,otherGMs:[]}),null);
});

test("stranded requests are stopped with one update each; finished and queued ones are untouched",async()=>{
  const interrupted=card("m1","running",{resolver:"gm",action:"attack"}),waiting=card("m2","pending",{action:"speed"}),queued=card("m3","pending"),done=card("m4","complete"),failed=card("m5","failed"),blocked=card("m6","blocked");
  const other={id:"m7",getFlag:()=>undefined,update:async()=>{throw new Error("not a command card");}};
  const report=await scan([interrupted,waiting,queued,done,failed,blocked,other,null],{queued:new Set(["m3"])});
  assert.deepEqual(report,{stopped:[{id:"m1",kind:"running"},{id:"m2",kind:"pending"}],unsaved:[]});
  assert.deepEqual(interrupted.updates,[{content:`<div class="ballistic-asphalt"><p class="ba-error">${escape(STRANDED_TEXT.running("attack"))}</p></div>`,[`flags.${ID}.status`]:"failed",[`flags.${ID}.stranded`]:"running"}]);
  assert.match(interrupted.content,/may have been saved/);assert.match(interrupted.content,/not repeated automatically/);
  assert.equal(waiting.flags.status,"failed");assert.equal(waiting.flags.stranded,"pending");assert.match(waiting.content,/was not started and will not run late/);
  for(const message of [queued,done,failed,blocked])assert.deepEqual(message.updates,[]);
  // A second scan finds nothing left to stop.
  assert.deepEqual(await scan([interrupted,waiting]),{stopped:[],unsaved:[]});
});

test("the action name on the card is escaped, and a card without one still gets a text",async()=>{
  const hostile=card("m1","running",{resolver:"gm",action:"<img src=x onerror='1'>"}),nameless=card("m2","pending",{action:42});
  await scan([hostile,nameless]);
  assert.doesNotMatch(hostile.content,/<img/);assert.match(hostile.content,/&lt;img/);
  assert.match(nameless.content,/>request: no GM client/);
});

test("who is connected is read again before each write",async()=>{
  const first=card("m1","pending"),second=card("m2","pending"),third=card("m3","running",{resolver:"gm"});
  let reads=0;
  // A second GM connects after the first write: the waiting request may now be in their queue.
  const joined=await scan([first,second,third],{context:()=>({me:"gm",primary:true,otherGMs:reads++?["gm2"]:[]})});
  assert.deepEqual(joined,{stopped:[{id:"m1",kind:"pending"},{id:"m3",kind:"running"}],unsaved:[]});
  assert.equal(second.flags.status,"pending");
});

test("a refused or failed card update is reported, not counted as stopped",async()=>{
  const refused=card("m1","running",{resolver:"gm",update:async()=>undefined}),broken=card("m2","pending",{update:async()=>{throw new Error("Database unavailable");}}),fine=card("m3","pending");
  const logged=[],old=console.error;console.error=(...args)=>logged.push(args);
  let report;
  try{report=await scan([refused,broken,fine]);}finally{console.error=old;}
  assert.deepEqual(report,{stopped:[{id:"m3",kind:"pending"}],unsaved:["m1","m2"]});
  assert.equal(refused.flags.status,"running");assert.equal(logged.length,1);
  assert.match(strandedNotice(report),/1 gameplay request was never started.*2 unfinished requests could not be marked as stopped/);
});

test("the GM's notice separates interrupted requests from ones never started",()=>{
  assert.equal(strandedNotice({stopped:[],unsaved:[]}),"");
  assert.equal(strandedNotice({stopped:[{id:"a",kind:"running"}],unsaved:[]}),"1 gameplay request was interrupted while a GM client resolved it and may be partly saved: check its report in Chat and the current records before anyone sends it again.");
  const mixed=strandedNotice({stopped:[{id:"a",kind:"running"},{id:"b",kind:"running"},{id:"c",kind:"pending"},{id:"d",kind:"pending"}],unsaved:["e"]});
  assert.match(mixed,/^2 gameplay requests were interrupted .* resolved them .* their reports .* sends them again\. 2 gameplay requests were never started and have been closed; they can be sent again\. 1 unfinished request could not be marked/);
});

// Two tabs of one browser: they share Web Locks and storage, but each has its own copy of a chat card.
function browser() {
  let queue=Promise.resolve();
  const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const locks={request(name,task){const run=queue.then(task);queue=run.catch(()=>{});return run;}};
  return {locks,storage,world:"w",user:"gm"};
}
test("a scan in a second tab leaves alone a command the first tab has just finished, though its own copy of the card still reads running",async()=>{
  const shared=browser(),stale=card("m1","running",{resolver:"gm"}),crashed=card("m0","running",{resolver:"gm"});
  let release;const held=new Promise(resolve=>{release=resolve;});
  // Tab one resolves m1; its card update has not reached tab two when the lock passes on.
  const resolving=createCommandGate(shared)("m1",async()=>{await held;});
  const second=withCommandLock(shared,()=>scan([stale,crashed],{finished:finishedCommands(shared)}));
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(stale.updates,[]);assert.deepEqual(crashed.updates,[]);
  release();await resolving;
  // m0 was left by an earlier page load that never finished it.
  assert.deepEqual(await second,{stopped:[{id:"m0",kind:"running"}],unsaved:[]});assert.equal(stale.flags.status,"running");
  assert.deepEqual([...finishedCommands(shared)],["m1"]);
});

test("the finished record is kept when the command fails, bounded, and unreadable storage leaves this user's running cards alone",async()=>{
  const shared=browser(),gate=createCommandGate(shared);
  await assert.rejects(gate("bad",async()=>{throw new Error("stopped");}),/stopped/);
  for(let i=0;i<300;i++)await gate(`m${i}`,async()=>{});
  const finished=finishedCommands(shared);
  assert.equal(finished.size,256);assert.equal(finished.has("m299"),true);assert.equal(finished.has("bad"),false);
  // A repeated id is not run again and adds nothing.
  let ran=0;await gate("m299",async()=>{ran++;});assert.equal(ran,0);
  assert.deepEqual([...finishedCommands({...shared,storage:undefined})],[]);
  const broken={...shared,storage:{getItem:()=>{throw new Error("blocked");},setItem:()=>{}}};
  assert.equal(finishedCommands(broken),null);
  assert.equal(finishedCommands({...shared,storage:{getItem:()=>"{}"}}),null);
  const mine=card("m1","running",{resolver:"gm"}),theirs=card("m2","running",{resolver:"gone"});
  assert.deepEqual(await scan([mine,theirs],{finished:null}),{stopped:[{id:"m2",kind:"running"}],unsaved:[]});
  // Without Web Locks (an insecure origin) the scan still runs.
  assert.equal(await withCommandLock({locks:undefined,world:"w",user:"gm"},()=>"ran"),"ran");
});

// The wiring in registerGameplay, with every handler of a hook kept.
let fire;
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(resolve=>setImmediate(resolve));};
beforeEach(()=>{
  resetGameplay();
  const registered={};
  globalThis.Hooks={on:(name,callback)=>{(registered[name]??=[]).push(callback);}};
  fire=(name,...args)=>(registered[name]??[]).map(callback=>callback(...args));
  game.messages={contents:[]};game.users.contents=[gm,owner];gm.active=true;gm.isGM=true;
});
const setup=(id,person,options={})=>{const request=card(id,"pending",{action:"setupPersonal",...options});request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};return request;};

test("on ready, the active GM stops requests left by an earlier page load and is told",async()=>{
  const notices=[];ui.notifications.warn=(text,options)=>notices.push({text,options});
  const interrupted=card("m1","running",{resolver:gm.id,action:"attack"}),waiting=card("m2","pending"),done=card("m3","complete");
  game.messages.contents.push(interrupted,waiting,done);
  registerGameplay();fire("ready");await settle();
  assert.equal(interrupted.flags.status,"failed");assert.equal(interrupted.flags.stranded,"running");
  assert.equal(waiting.flags.status,"failed");assert.equal(waiting.flags.stranded,"pending");assert.deepEqual(done.updates,[]);
  assert.equal(notices.length,1);assert.match(notices[0].text,/1 gameplay request was interrupted.*1 gameplay request was never started/);assert.deepEqual(notices[0].options,{permanent:true});
  fire("ready");await settle();assert.equal(notices.length,1);
});

test("a GM's disconnection alone closes nothing: their page may still be alive",async()=>{
  const second={id:"gm2",isGM:true,active:true};game.users.contents.push(second);
  const theirs=card("m1","running",{resolver:"gm2"}),waiting=card("m2","pending");game.messages.contents.push(theirs,waiting);
  registerGameplay();second.active=false;fire("userConnected",second,false);await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);
  // The next GM page load, with that user still away, closes them.
  ui.notifications.warn=()=>{};fire("ready");await settle();
  assert.equal(theirs.flags.status,"failed");assert.equal(waiting.flags.status,"failed");
});

test("a player's client stops nothing, and a GM who is not the active GM stops only their own interrupted request",async()=>{
  ui.notifications.warn=()=>{};
  const mine=card("m1","running",{resolver:gm.id}),theirs=card("m2","running",{resolver:"gm-gone"}),waiting=card("m3","pending");game.messages.contents.push(mine,theirs,waiting);
  registerGameplay();
  game.user=owner;fire("ready");await settle();
  for(const message of [mine,theirs,waiting])assert.deepEqual(message.updates,[]);
  game.user=gm;game.users.activeGM={id:"another-gm"};fire("ready");await settle();
  assert.equal(mine.flags.status,"failed");assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);
});

test("with another GM connected, their running request and waiting requests are left alone",async()=>{
  ui.notifications.warn=()=>{};
  game.users.contents.push({id:"gm2",isGM:true,active:true});
  const theirs=card("m1","running",{resolver:"gm2"}),waiting=card("m2","pending"),mine=card("m3","running",{resolver:gm.id});game.messages.contents.push(theirs,waiting,mine);
  registerGameplay();fire("ready");await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);assert.equal(mine.flags.status,"failed");
});

test("a request this page has queued is resolved, not stopped, when the scan runs first",async()=>{
  const person=driver("Queued setup");game.actors.push(person);
  const request=setup("m1",person);game.messages.contents.push(request);
  registerGameplay();
  // Ready fires and the request arrives in the same tick: the scan runs first on the queue, while the request is still pending behind it.
  fire("ready");fire("createChatMessage",request,{},gm.id);await settle();
  assert.equal(request.flags.status,"complete");assert.equal(request.flags.stranded,undefined);assert.equal(person.items.length,1);
  // Its card names the GM who resolved it.
  assert.equal(request.flags.resolver,gm.id);
  assert.deepEqual(request.updates[0],{[`flags.${ID}.status`]:"running",[`flags.${ID}.resolver`]:gm.id});
});

test("a request whose running mark is refused is not started",async()=>{
  const errors=[];ui.notifications.error=text=>errors.push(text);const old=console.error;console.error=()=>{};
  try {
    const person=driver("Refused mark");game.actors.push(person);
    const request=setup("m1",person,{update:async()=>undefined});
    registerGameplay();fire("createChatMessage",request,{},gm.id);await settle();
    assert.equal(person.items.length,0);assert.equal(request.flags.status,"pending");
    assert.equal(errors.length,1);assert.match(errors[0],/could not be marked as running.*was not started/);
  }finally{console.error=old;}
});

test("a card saved as running by an update that returns no document still starts its request",async()=>{
  const person=driver("Quiet save");game.actors.push(person);
  const request=setup("m1",person);
  const save=request.update;request.update=async changes=>{await save(changes);};
  registerGameplay();fire("createChatMessage",request,{},gm.id);await settle();
  assert.equal(person.items.length,1);assert.equal(request.flags.status,"complete");assert.equal(request.flags.resolver,gm.id);
});

// This page's own connection, as Foundry's socket reports it.
function socket() {
  const handlers={};game.socket={connected:true,on:(event,handler)=>{handlers[event]=handler;}};
  return {drop:()=>{game.socket.connected=false;handlers.disconnect?.();},restore:()=>{game.socket.connected=true;}};
}
for(const back of [true,false])test(`a request queued before this page lost its connection is not started ${back?"after it reconnects":"while it is away"}, and its card is closed`,async()=>{
  const errors=[];ui.notifications.error=text=>errors.push(text);const old=console.error;console.error=()=>{};
  try {
    const link=socket(),person=driver("Dropped");game.actors.push(person);
    const first=setup("m1",person),second=setup("m2",person);
    registerGameplay();
    // Both are queued, then the connection drops before either starts. A GM page loaded meanwhile may have closed them, unseen here.
    fire("createChatMessage",first,{},gm.id);fire("createChatMessage",second,{},gm.id);link.drop();if(back)link.restore();await settle();
    assert.equal(person.items.length,0);
    for(const request of [first,second]){assert.equal(request.flags.status,"failed");assert.equal(request.flags.stranded,"pending");assert.equal(request.flags.resolver,undefined);}
    assert.equal(errors.length,2);assert.match(errors[0],/lost its connection after a setupPersonal request was queued; the request was not started\. It can be sent again\./);
    // A request that arrives after the connection is back is resolved as usual.
    link.restore();const later=setup("m3",person);
    fire("createChatMessage",later,{},gm.id);await settle();
    assert.equal(later.flags.status,"complete");assert.equal(person.items.length,1);
  }finally{console.error=old;}
});

test("a dropped request whose card cannot be closed says so",async()=>{
  const errors=[];ui.notifications.error=text=>errors.push(text);const old=console.error;console.error=()=>{};
  try {
    const link=socket(),person=driver("Dropped");game.actors.push(person);
    const request=setup("m1",person,{update:async()=>undefined});
    registerGameplay();fire("createChatMessage",request,{},gm.id);link.drop();await settle();
    assert.equal(person.items.length,0);assert.match(errors[0],/was not started, and its card could not be closed\. It can be sent again\./);
  }finally{console.error=old;}
});
