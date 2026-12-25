// SPDX-License-Identifier: GPL-3.0-only
// Requests a GM client left unfinished are stopped on their chat card, never resumed (issue #35).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {strandedKind,stopStrandedCommands,strandedNotice,STRANDED_TEXT,DISCONNECT_GRACE_MS} from "../module/services/stranded-commands.mjs";
import {withCommandLock,createCommandGate} from "../module/services/command-lock.mjs";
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
const alone=()=>({active:true,me:"gm",otherGMs:[]});

test("a request is stranded only when no connected GM page can still hold it",()=>{
  const me={me:"gm",otherGMs:[]},withOther={me:"gm",otherGMs:["gm2"]};
  assert.equal(strandedKind({status:"running",resolver:"gm"},me),"running");
  assert.equal(strandedKind({status:"pending"},me),"pending");
  for(const status of ["complete","failed","blocked",undefined,"unknown"])assert.equal(strandedKind({status,resolver:"gm"},me),null);
  // This page's own queue still holds it.
  assert.equal(strandedKind({status:"pending",queuedHere:true},me),null);
  assert.equal(strandedKind({status:"running",resolver:"gm",queuedHere:true},me),null);
  // Another connected GM may hold a waiting request, or one it marked, or one nobody is named for.
  assert.equal(strandedKind({status:"pending"},withOther),null);
  assert.equal(strandedKind({status:"running",resolver:"gm2"},withOther),null);
  assert.equal(strandedKind({status:"running"},withOther),null);
  assert.equal(strandedKind({status:"running",resolver:7},withOther),null);
  // Its resolver is gone, or was this user before a reload: it is stranded even with another GM connected.
  assert.equal(strandedKind({status:"running",resolver:"gm3"},withOther),"running");
  assert.equal(strandedKind({status:"running",resolver:"gm"},withOther),"running");
  assert.equal(strandedKind({status:"running"},me),"running");
});

test("stranded requests are stopped with one update each; finished and queued ones are untouched",async()=>{
  const interrupted=card("m1","running",{resolver:"gm",action:"attack"}),waiting=card("m2","pending",{action:"speed"}),queued=card("m3","pending"),done=card("m4","complete"),failed=card("m5","failed"),blocked=card("m6","blocked");
  const other={id:"m7",getFlag:()=>undefined,update:async()=>{throw new Error("not a command card");}};
  const report=await stopStrandedCommands([interrupted,waiting,queued,done,failed,blocked,other,null],{queued:new Set(["m3"]),context:alone,escape});
  assert.deepEqual(report,{stopped:[{id:"m1",kind:"running"},{id:"m2",kind:"pending"}],unsaved:[]});
  assert.deepEqual(interrupted.updates,[{content:`<div class="ballistic-asphalt"><p class="ba-error">${escape(STRANDED_TEXT.running("attack"))}</p></div>`,[`flags.${ID}.status`]:"failed",[`flags.${ID}.stranded`]:"running"}]);
  assert.match(interrupted.content,/may have been saved/);assert.match(interrupted.content,/not repeated automatically/);
  assert.equal(waiting.flags.status,"failed");assert.equal(waiting.flags.stranded,"pending");assert.match(waiting.content,/was not started and will not run late/);
  for(const message of [queued,done,failed,blocked])assert.deepEqual(message.updates,[]);
  // A second scan finds nothing left to stop.
  assert.deepEqual(await stopStrandedCommands([interrupted,waiting],{queued:new Set(),context:alone,escape}),{stopped:[],unsaved:[]});
});

test("the action name on the card is escaped, and a card without one still gets a text",async()=>{
  const hostile=card("m1","running",{resolver:"gm",action:"<img src=x onerror='1'>"}),nameless=card("m2","pending",{action:42});
  await stopStrandedCommands([hostile,nameless],{queued:new Set(),context:alone,escape});
  assert.doesNotMatch(hostile.content,/<img/);assert.match(hostile.content,/&lt;img/);
  assert.match(nameless.content,/>request: no GM client/);
});

test("authority and the other GMs are read again before each write",async()=>{
  const first=card("m1","pending"),second=card("m2","pending"),third=card("m3","running",{resolver:"gm"});
  let reads=0;
  // A second GM connects after the first write: the waiting request may now be in their queue.
  const joined=await stopStrandedCommands([first,second,third],{queued:new Set(),escape,context:()=>({active:true,me:"gm",otherGMs:reads++?["gm2"]:[]})});
  assert.deepEqual(joined,{stopped:[{id:"m1",kind:"pending"},{id:"m3",kind:"running"}],unsaved:[]});
  assert.equal(second.flags.status,"pending");
  // This client stops being the active GM: the scan ends.
  const a=card("a1","pending"),b=card("a2","pending");let active=true;
  a.update=async changes=>{active=false;a.flags.status=changes[`flags.${ID}.status`];return a;};
  assert.deepEqual(await stopStrandedCommands([a,b],{queued:new Set(),escape,context:()=>({active,me:"gm",otherGMs:[]})}),{stopped:[{id:"a1",kind:"pending"}],unsaved:[]});
  assert.equal(b.flags.status,"pending");
});

test("a refused or failed card update is reported, not counted as stopped",async()=>{
  const refused=card("m1","running",{resolver:"gm",update:async()=>undefined}),broken=card("m2","pending",{update:async()=>{throw new Error("Database unavailable");}}),fine=card("m3","pending");
  const logged=[],old=console.error;console.error=(...args)=>logged.push(args);
  let report;
  try{report=await stopStrandedCommands([refused,broken,fine],{queued:new Set(),context:alone,escape});}finally{console.error=old;}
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

test("the scan waits for the command lock, so a command another tab is resolving finishes first",async()=>{
  let queue=Promise.resolve();const order=[];
  const locks={request(name,task){order.push(name);const run=queue.then(task);queue=run.catch(()=>{});return run;}},values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const message=card("m1","running",{resolver:"gm"});
  let release;const held=new Promise(resolve=>{release=resolve;});
  const resolving=createCommandGate({locks,storage,world:"w",user:"gm"})("m1",async()=>{await held;message.flags.status="complete";});
  const scan=withCommandLock({locks,world:"w",user:"gm"},()=>stopStrandedCommands([message],{queued:new Set(),context:alone,escape}));
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(message.updates,[]);
  release();await resolving;
  assert.deepEqual(await scan,{stopped:[],unsaved:[]});assert.equal(message.flags.status,"complete");
  assert.deepEqual(order,["ballistic-asphalt:commands:w:gm","ballistic-asphalt:commands:w:gm"]);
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

test("on ready, the active GM stops requests left by an earlier page load and is told",async()=>{
  const notices=[];ui.notifications.warn=(text,options)=>notices.push({text,options});
  const interrupted=card("m1","running",{resolver:gm.id,action:"attack"}),waiting=card("m2","pending"),done=card("m3","complete");
  game.messages.contents.push(interrupted,waiting,done);
  registerGameplay();fire("ready");await settle();
  assert.equal(interrupted.flags.status,"failed");assert.equal(interrupted.flags.stranded,"running");
  assert.equal(waiting.flags.status,"failed");assert.equal(waiting.flags.stranded,"pending");assert.deepEqual(done.updates,[]);
  assert.equal(notices.length,1);assert.match(notices[0].text,/1 gameplay request was interrupted.*1 gameplay request was never started/);assert.deepEqual(notices[0].options,{permanent:true});
  // Nothing was run: the waiting request's actor is unchanged, and a second ready finds nothing.
  fire("ready");await settle();assert.equal(notices.length,1);
});

test("a client that is not the active GM stops nothing",async()=>{
  const waiting=card("m1","pending");game.messages.contents.push(waiting);
  registerGameplay();game.users.activeGM={id:"another-gm"};fire("ready");fire("userConnected",{id:"x",isGM:true},false);await settle();
  assert.deepEqual(waiting.updates,[]);
});

test("a request this page has queued is resolved, not stopped, when the scan runs first",async()=>{
  const person=driver("Queued setup");game.actors.push(person);
  const request=card("m1","pending",{action:"setupPersonal"});request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};
  game.messages.contents.push(request);
  registerGameplay();
  // Ready fires and the request arrives in the same tick: the scan runs first on the queue, while the request is still pending behind it.
  fire("ready");fire("createChatMessage",request,{},gm.id);await settle();
  assert.equal(request.flags.status,"complete");assert.equal(request.flags.stranded,undefined);assert.equal(person.items.length,1);
  // Its card names the GM who resolved it.
  assert.equal(request.flags.resolver,gm.id);
  assert.deepEqual(request.updates[0],{[`flags.${ID}.status`]:"running",[`flags.${ID}.resolver`]:gm.id});
});

test("when another GM disconnects, the active GM stops the requests they left after the grace period, but not on a connection or a player's departure",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  ui.notifications.warn=()=>{};
  const theirs=card("m1","running",{resolver:"gm-gone"}),waiting=card("m2","pending");game.messages.contents.push(theirs,waiting);
  registerGameplay();
  fire("userConnected",{id:"gm-gone",isGM:true},true);fire("userConnected",{id:owner.id,isGM:false},false);t.mock.timers.tick(DISCONNECT_GRACE_MS);await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);
  // Their page may still be alive and reconnect: nothing is closed until Foundry would have reloaded it.
  fire("userConnected",{id:"gm-gone",isGM:true,active:false},false);await settle();t.mock.timers.tick(DISCONNECT_GRACE_MS-1);await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);
  t.mock.timers.tick(1);await settle();
  assert.equal(theirs.flags.status,"failed");assert.equal(waiting.flags.status,"failed");
});

test("with another GM still connected, their running request and waiting requests are left alone",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  ui.notifications.warn=()=>{};
  const second={id:"gm2",isGM:true,active:true};game.users.contents.push(second);
  const theirs=card("m1","running",{resolver:"gm2"}),waiting=card("m2","pending"),mine=card("m3","running",{resolver:gm.id});game.messages.contents.push(theirs,waiting,mine);
  registerGameplay();fire("ready");await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);assert.equal(mine.flags.status,"failed");
  // Once they disconnect, both are stranded.
  second.active=false;fire("userConnected",second,false);t.mock.timers.tick(DISCONNECT_GRACE_MS);await settle();
  assert.equal(theirs.flags.status,"failed");assert.equal(waiting.flags.status,"failed");
});

test("a GM whose connection only dropped for a moment keeps their requests",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  ui.notifications.warn=()=>{};
  const second={id:"gm2",isGM:true,active:true};game.users.contents.push(second);
  const theirs=card("m1","running",{resolver:"gm2"}),waiting=card("m2","pending");game.messages.contents.push(theirs,waiting);
  registerGameplay();
  second.active=false;fire("userConnected",second,false);t.mock.timers.tick(2000);
  // Back within Foundry's no-reload window: their page still holds its queue.
  second.active=true;fire("userConnected",second,true);t.mock.timers.tick(DISCONNECT_GRACE_MS);await settle();
  assert.deepEqual(theirs.updates,[]);assert.deepEqual(waiting.updates,[]);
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
    const first=card("m1","pending",{action:"setupPersonal"}),second=card("m2","pending",{action:"setupPersonal"});
    for(const request of [first,second]){request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};}
    registerGameplay();
    // Both are queued, then the connection drops before either starts. Another GM's scan may have closed them meanwhile, unseen here.
    fire("createChatMessage",first,{},gm.id);fire("createChatMessage",second,{},gm.id);link.drop();if(back)link.restore();await settle();
    assert.equal(person.items.length,0);
    for(const request of [first,second]){assert.equal(request.flags.status,"failed");assert.equal(request.flags.stranded,"pending");assert.equal(request.flags.resolver,undefined);}
    assert.equal(errors.length,2);assert.match(errors[0],/lost its connection after a setupPersonal request was queued; the request was not started\. It can be sent again\./);
    // A request that arrives after the connection is back is resolved as usual.
    link.restore();const later=card("m3","pending",{action:"setupPersonal"});later.flags.command.actorUuid=person.uuid;later.flags.command.payload={preset:"heavyPistol"};
    fire("createChatMessage",later,{},gm.id);await settle();
    assert.equal(later.flags.status,"complete");assert.equal(person.items.length,1);
  }finally{console.error=old;}
});

test("a dropped request whose card cannot be closed says so",async()=>{
  const errors=[];ui.notifications.error=text=>errors.push(text);const old=console.error;console.error=()=>{};
  try {
    const link=socket(),person=driver("Dropped");game.actors.push(person);
    const request=card("m1","pending",{action:"setupPersonal",update:async()=>undefined});request.flags.command.actorUuid=person.uuid;
    registerGameplay();fire("createChatMessage",request,{},gm.id);link.drop();await settle();
    assert.equal(person.items.length,0);assert.match(errors[0],/was not started, and its card could not be closed\. It can be sent again\./);
  }finally{console.error=old;}
});

test("a request whose running mark is refused is not started",async()=>{
  const errors=[];ui.notifications.error=text=>errors.push(text);const old=console.error;console.error=()=>{};
  try {
    const person=driver("Refused mark");game.actors.push(person);
    const request=card("m1","pending",{action:"setupPersonal",update:async()=>undefined});request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};
    registerGameplay();fire("createChatMessage",request,{},gm.id);await settle();
    assert.equal(person.items.length,0);assert.equal(request.flags.status,"pending");
    assert.equal(errors.length,1);assert.match(errors[0],/could not be marked as running.*was not started/);
  }finally{console.error=old;}
});

test("a card saved as running by an update that returns no document still starts its request",async()=>{
  const person=driver("Quiet save");game.actors.push(person);
  const request=card("m1","pending",{action:"setupPersonal"});request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};
  const save=request.update;request.update=async changes=>{await save(changes);};
  registerGameplay();fire("createChatMessage",request,{},gm.id);await settle();
  assert.equal(person.items.length,1);assert.equal(request.flags.status,"complete");assert.equal(request.flags.resolver,gm.id);
});
