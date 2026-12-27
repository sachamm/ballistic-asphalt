// SPDX-License-Identifier: GPL-3.0-only
// Requests a GM page left half-resolved are closed on their chat card when that GM's page next loads, never resumed (issue #35).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {interruptedHere,closeInterruptedCommands,interruptedNotice,INTERRUPTED_TEXT} from "../module/services/stranded-commands.mjs";
import {withCommandLock,createCommandGate,finishedCommands} from "../module/services/command-lock.mjs";
import {gm,owner,driver,resetGameplay,mergePath} from "./support/gameplay-fixture.mjs";
import {registerGameplay} from "../module/services/gameplay.mjs";

const ID="ballistic-asphalt";
const escape=text=>String(text).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll("'","&#39;");
// A chat card as Foundry keeps it: update merges dotted paths and returns the document.
function card(id,status,{resolver,action="fire",update}={}) {
  const flags={status,command:{version:1,action,actorUuid:"Actor.a",payload:{}},...(resolver?{resolver}:{})};
  const message={id,content:"<p class=\"ba-command\">fire: awaiting GM resolution</p>",flags,updates:[],getFlag:(scope,key)=>scope===ID?flags[key]:undefined,
    update:update??(async changes=>{message.updates.push(changes);for(const [path,value] of Object.entries(changes)){if(path==="content")message.content=value;else mergePath(flags,path.split(".").at(-1),value);}return message;})};
  return message;
}
const scan=(messages,options={})=>closeInterruptedCommands(messages,{me:"gm",finished:new Set(),escape,...options});

test("a page closes only cards its own GM user left running",()=>{
  assert.equal(interruptedHere({status:"running",resolver:"gm"},"gm"),true);
  // Finished by another tab of this browser, though this copy of the card does not show it yet.
  assert.equal(interruptedHere({status:"running",resolver:"gm",finishedHere:true},"gm"),false);
  // Another GM's card, or one with no resolver named (from before this change): their page may be alive.
  assert.equal(interruptedHere({status:"running",resolver:"gm2"},"gm"),false);
  assert.equal(interruptedHere({status:"running"},"gm"),false);
  assert.equal(interruptedHere({status:"running",resolver:undefined},undefined),false);
  assert.equal(interruptedHere({status:"running",resolver:""},""),false);
  // A waiting request has saved nothing and another page may still hold it; finished ones are finished.
  for(const status of ["pending","complete","failed","blocked",undefined,"unknown"])assert.equal(interruptedHere({status,resolver:"gm"},"gm"),false);
});

test("interrupted requests are closed with one update each; every other card is untouched",async()=>{
  const interrupted=card("m1","running",{resolver:"gm",action:"attack"}),theirs=card("m2","running",{resolver:"gm2"}),waiting=card("m3","pending"),done=card("m4","complete"),failed=card("m5","failed"),blocked=card("m6","blocked"),unnamed=card("m7","running");
  const other={id:"m8",getFlag:()=>undefined,update:async()=>{throw new Error("not a command card");}};
  const report=await scan([interrupted,theirs,waiting,done,failed,blocked,unnamed,other,null]);
  assert.deepEqual(report,{stopped:["m1"],unsaved:[]});
  assert.deepEqual(interrupted.updates,[{content:`<div class="ballistic-asphalt ba-card ba-card--interrupted"><p class="ba-error">${escape(INTERRUPTED_TEXT("attack"))}</p></div>`,[`flags.${ID}.status`]:"failed",[`flags.${ID}.interrupted`]:true}]);
  assert.match(interrupted.content,/may have been saved/);assert.match(interrupted.content,/not repeated automatically/);
  for(const message of [theirs,waiting,done,failed,blocked,unnamed])assert.deepEqual(message.updates,[]);
  // A second scan finds nothing left to close.
  assert.deepEqual(await scan([interrupted]),{stopped:[],unsaved:[]});
});

test("the action name on the card is escaped, and a card without one still gets a text",async()=>{
  const hostile=card("m1","running",{resolver:"gm",action:"<img src=x onerror='1'>"}),nameless=card("m2","running",{resolver:"gm",action:42});
  await scan([hostile,nameless]);
  assert.doesNotMatch(hostile.content,/<img/);assert.match(hostile.content,/&lt;img/);
  assert.match(nameless.content,/>request: the GM&#39;s client stopped/);
});

test("a refused or failed card update is reported, not counted as closed",async()=>{
  const refused=card("m1","running",{resolver:"gm",update:async()=>undefined}),broken=card("m2","running",{resolver:"gm",update:async()=>{throw new Error("Database unavailable");}}),fine=card("m3","running",{resolver:"gm"});
  const logged=[],old=console.error;console.error=(...args)=>logged.push(args);
  let report;
  try{report=await scan([refused,broken,fine]);}finally{console.error=old;}
  assert.deepEqual(report,{stopped:["m3"],unsaved:["m1","m2"]});
  assert.equal(refused.flags.status,"running");assert.equal(logged.length,1);
  assert.equal(interruptedNotice(report),"1 gameplay request was interrupted while this GM's client resolved it and may be partly saved: check its report in Chat and the current records before anyone sends it again. 2 interrupted requests could not be marked as stopped in Chat.");
  assert.equal(interruptedNotice({stopped:[],unsaved:[]}),"");
  assert.match(interruptedNotice({stopped:["a","b"],unsaved:["c"]}),/^2 gameplay requests were interrupted .* resolved them .* their reports .* sends them again\. 1 interrupted request could not be marked/);
});

// Two tabs of one browser: they share Web Locks and storage, but each has its own copy of a chat card.
function browser() {
  let queue=Promise.resolve();
  const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const locks={request(name,task){const run=queue.then(task);queue=run.catch(()=>{});return run;}};
  return {locks,storage,world:"w",user:"gm"};
}
test("a tab that loads while another resolves a command waits, then leaves that card alone though its own copy still reads running",async()=>{
  const shared=browser(),stale=card("m1","running",{resolver:"gm"}),crashed=card("m0","running",{resolver:"gm"});
  let release;const held=new Promise(resolve=>{release=resolve;});
  // Tab one resolves m1; its card update has not reached tab two when the lock passes on.
  const resolving=createCommandGate(shared)("m1",async()=>{await held;});
  const second=withCommandLock(shared,()=>scan([stale,crashed],{finished:finishedCommands(shared)}));
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(stale.updates,[]);assert.deepEqual(crashed.updates,[]);
  release();await resolving;
  // m0 was left by an earlier page load that never finished it.
  assert.deepEqual(await second,{stopped:["m0"],unsaved:[]});assert.equal(stale.flags.status,"running");
  assert.deepEqual([...finishedCommands(shared)],["m1"]);
});

test("only a command whose task returned is recorded as finished; the record is bounded; unreadable storage closes nothing",async()=>{
  const shared=browser(),gate=createCommandGate(shared);
  // A task that throws may have left its card running: the next page load must still close it.
  await assert.rejects(gate("bad",async()=>{throw new Error("stopped");}),/stopped/);
  assert.deepEqual([...finishedCommands(shared)],[]);
  const left=card("bad","running",{resolver:"gm"});
  assert.deepEqual(await scan([left],{finished:finishedCommands(shared)}),{stopped:["bad"],unsaved:[]});
  for(let i=0;i<300;i++)await gate(`m${i}`,async()=>{});
  const finished=finishedCommands(shared);
  assert.equal(finished.size,256);assert.equal(finished.has("m299"),true);assert.equal(finished.has("m43"),false);
  // A repeated id is not run again and adds nothing.
  let ran=0;await gate("m299",async()=>{ran++;});assert.equal(ran,0);assert.equal(finishedCommands(shared).size,256);
  // No storage at all (the gate keeps no record either): nothing is known to be finished.
  assert.deepEqual([...finishedCommands({...shared,storage:undefined})],[]);
  // Storage that cannot be read or holds something else: the page cannot tell, so it closes nothing.
  assert.equal(finishedCommands({...shared,storage:{getItem:()=>{throw new Error("blocked");}}}),null);
  assert.equal(finishedCommands({...shared,storage:{getItem:()=>"{}"}}),null);
  const mine=card("m1","running",{resolver:"gm"});
  assert.deepEqual(await scan([mine],{finished:null}),{stopped:[],unsaved:[]});assert.deepEqual(mine.updates,[]);
  // A finished record that cannot be saved does not fail the command.
  assert.equal(await createCommandGate({...shared,storage:{getItem:shared.storage.getItem,setItem:(key,value)=>{if(key.endsWith(":finished"))throw new Error("full");shared.storage.setItem(key,value);}}})("late",async()=>"done"),"done");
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
  game.messages={contents:[]};gm.isGM=true;
});
const setup=(id,person,options={})=>{const request=card(id,"pending",{action:"setupPersonal",...options});request.flags.command.actorUuid=person.uuid;request.flags.command.payload={preset:"heavyPistol"};return request;};

test("on ready, a GM's page closes the request its earlier page load left running, tells the GM and runs nothing",async()=>{
  const notices=[];ui.notifications.warn=(text,options)=>notices.push({text,options});
  const interrupted=card("m1","running",{resolver:gm.id,action:"attack"}),waiting=card("m2","pending"),theirs=card("m3","running",{resolver:"gm2"}),done=card("m4","complete");
  game.messages.contents.push(interrupted,waiting,theirs,done);
  registerGameplay();fire("ready");await settle();
  assert.equal(interrupted.flags.status,"failed");assert.equal(interrupted.flags.interrupted,true);
  for(const message of [waiting,theirs,done])assert.deepEqual(message.updates,[]);
  assert.equal(notices.length,1);assert.match(notices[0].text,/^1 gameplay request was interrupted/);assert.deepEqual(notices[0].options,{permanent:true});
  fire("ready");await settle();assert.equal(notices.length,1);
});

test("a GM who is not the active GM still closes their own; a player's client closes nothing; a disconnection closes nothing",async()=>{
  ui.notifications.warn=()=>{};
  const mine=card("m1","running",{resolver:gm.id});game.messages.contents.push(mine);
  registerGameplay();
  game.user=owner;fire("ready");await settle();assert.deepEqual(mine.updates,[]);
  game.user=gm;fire("userConnected",{id:gm.id,isGM:true},false);await settle();assert.deepEqual(mine.updates,[]);
  game.users.activeGM={id:"another-gm"};fire("ready");await settle();assert.equal(mine.flags.status,"failed");
});

test("a resolved request names its resolver in the same update that marks it running, and is not closed by the scan",async()=>{
  const person=driver("Queued setup");game.actors.push(person);
  const request=setup("m1",person);game.messages.contents.push(request);
  registerGameplay();fire("ready");fire("createChatMessage",request,{},gm.id);await settle();
  assert.equal(request.flags.status,"complete");assert.equal(request.flags.interrupted,undefined);assert.equal(person.items.length,1);
  assert.deepEqual(request.updates[0],{[`flags.${ID}.status`]:"running",[`flags.${ID}.resolver`]:gm.id});
  fire("ready");await settle();assert.equal(request.flags.status,"complete");
});

test("a request whose page died partway is closed at the next load and never run again",async()=>{
  ui.notifications.warn=()=>{};
  const person=driver("Half done");game.actors.push(person);
  const request=setup("m1",person);game.messages.contents.push(request);
  registerGameplay();
  // The page dies after the mark: the card is left running, named for this GM.
  request.flags.status="running";request.flags.resolver=gm.id;
  fire("ready");await settle();
  assert.equal(request.flags.status,"failed");assert.equal(person.items.length,0);
  // The card arriving again (a late duplicate event) starts nothing.
  fire("createChatMessage",request,{},gm.id);await settle();assert.equal(person.items.length,0);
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

test("two tabs of one browser loading together close an interrupted card once, though the second tab's copy still reads running",async()=>{
  const shared=browser(),before={storage:Object.getOwnPropertyDescriptor(globalThis,"localStorage"),navigator:Object.getOwnPropertyDescriptor(globalThis,"navigator")};
  Object.defineProperty(globalThis,"localStorage",{value:shared.storage,configurable:true});
  Object.defineProperty(globalThis,"navigator",{value:{locks:shared.locks},configurable:true});
  try {
    const notices=[];ui.notifications.warn=text=>notices.push(text);
    const first=card("m1","running",{resolver:gm.id}),second=card("m1","running",{resolver:gm.id});
    registerGameplay();
    game.messages.contents=[first];fire("ready");await settle();
    assert.equal(first.flags.status,"failed");
    // The second tab scans before the first tab's update reaches it.
    game.messages.contents=[second];fire("ready");await settle();
    assert.deepEqual(second.updates,[]);assert.equal(notices.length,1);
  } finally {
    for(const [name,descriptor] of [["localStorage",before.storage],["navigator",before.navigator]]){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}
  }
});
