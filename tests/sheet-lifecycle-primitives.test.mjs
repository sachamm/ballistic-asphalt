// SPDX-License-Identifier: GPL-3.0-only
// The listener scope and hook registry a sheet's parts share (issue #821). Neither needs Foundry to load.
import {test} from "node:test";
import assert from "node:assert/strict";
import {DomBindingScope,HookRegistry} from "../module/sheets/sheet-lifecycle.mjs";

test("a binding scope's listeners all end with it, and a caller's signal only ends its own sooner",()=>{
  const scope=new DomBindingScope(),target=new EventTarget(),other=new EventTarget(),heard=[];
  assert.equal(scope.on(target,"change",()=>heard.push("change")),true);
  assert.equal(scope.on(other,"input",()=>heard.push("capture"),true),true);
  const early=new AbortController();
  assert.equal(scope.on(target,"click",()=>heard.push("click"),{signal:early.signal}),true);
  assert.equal(scope.on(target,"click",()=>heard.push("once"),{once:true}),true);
  for(const type of ["change","click","click"])target.dispatchEvent(new Event(type));
  other.dispatchEvent(new Event("input"));
  assert.deepEqual(heard,["change","click","once","click","capture"]);
  early.abort();target.dispatchEvent(new Event("click"));target.dispatchEvent(new Event("change"));
  assert.deepEqual(heard.slice(5),["change"]);assert.equal(scope.disposed,false);
  scope.dispose();scope.dispose();assert.equal(scope.disposed,true);assert.equal(scope.signal.aborted,true);
  target.dispatchEvent(new Event("change"));other.dispatchEvent(new Event("input"));
  assert.equal(heard.length,6);
});

test("a binding scope adds nothing to a missing target or once disposed, and never drops its own signal",()=>{
  const scope=new DomBindingScope(),seen=[];
  for(const target of [null,undefined,{}])assert.equal(scope.on(target,"change",()=>{}),false);
  const target={addEventListener:(type,handler,options)=>seen.push(options)};
  // An option object that names another signal, or none, still carries the scope's.
  const options={passive:true};scope.on(target,"scroll",()=>{},options);
  assert.equal(seen[0].signal,scope.signal);assert.equal(seen[0].passive,true);assert.equal(options.signal,undefined);
  const caller=new AbortController();scope.on(target,"scroll",()=>{},{signal:caller.signal});
  assert.equal(seen[1].signal.aborted,false);scope.dispose();assert.equal(seen[1].signal.aborted,true);
  assert.equal(scope.on(target,"scroll",()=>{}),false);assert.equal(seen.length,2);
});

// A stand-in for Foundry's Hooks: ids, and what is registered now.
function hooks() {
  const live=new Map();let next=1;
  return {live,on(event,fn){const id=next++;live.set(id,{event,fn});return id;},off(event,id){assert.equal(live.get(id)?.event,event);live.delete(id);},
    call(event,...args){return [...live.values()].filter(entry=>entry.event===event).map(entry=>entry.fn(...args));},count(event){return [...live.values()].filter(entry=>entry.event===event).length;}};
}
const tick=()=>new Promise(resolve=>queueMicrotask(resolve));

test("the hook registry asks for Foundry's hooks only when something subscribes, one hook an event",()=>{
  const host=hooks();let asked=0;
  const registry=new HookRegistry({hooks:()=>{asked++;return host;}});
  assert.equal(asked,0);assert.deepEqual(registry.events,[]);assert.equal(host.live.size,0);
  const stops=[registry.on("updateActor",()=>{}),registry.on("updateActor",()=>{}),registry.on("updateToken",()=>{})];
  assert.equal(host.count("updateActor"),1);assert.equal(host.count("updateToken"),1);
  assert.deepEqual(registry.events,["updateActor","updateToken"]);assert.equal(registry.subscribers("updateActor"),2);
  // The hook stays until its last subscriber leaves; leaving twice is harmless.
  stops[0]();stops[0]();assert.equal(host.count("updateActor"),1);assert.equal(registry.subscribers("updateActor"),1);
  stops[1]();assert.equal(host.count("updateActor"),0);assert.deepEqual(registry.events,["updateToken"]);
  // A later subscriber registers the hook again.
  registry.on("updateActor",()=>{});assert.equal(host.count("updateActor"),1);
  registry.clear();assert.equal(host.live.size,0);assert.deepEqual(registry.events,[]);assert.equal(registry.subscribers("updateToken"),0);
});

test("a burst of firings runs each subscriber once, with the last firing that concerned it",async()=>{
  const host=hooks(),registry=new HookRegistry({hooks:()=>host}),heard=[];
  registry.on("updateActor",(actor,change)=>heard.push(["all",actor.id,change]));
  registry.on("updateActor",actor=>heard.push(["mine",actor.id]),{when:actor=>actor.id==="a"});
  registry.on("updateActor",actor=>heard.push(["now",actor.id]),{immediate:true,when:actor=>actor.id==="b"});
  // The registry's hook never cancels the operation that fired it.
  assert.deepEqual(host.call("updateActor",{id:"a"},1),[undefined]);
  host.call("updateActor",{id:"b"},2);host.call("updateActor",{id:"c"},3);
  assert.deepEqual(heard,[["now","b"]]);
  await tick();
  assert.deepEqual(heard,[["now","b"],["all","c",3],["mine","a"]]);
  // The next burst is its own; one that concerns nobody waiting schedules nothing.
  host.call("updateActor",{id:"a"},4);await tick();
  assert.deepEqual(heard.slice(3),[["all","a",4],["mine","a"]]);
  let scheduled=0;const counted=new HookRegistry({hooks:()=>host,schedule:run=>{scheduled++;queueMicrotask(run);}});
  counted.on("updateToken",()=>{},{when:()=>false});host.call("updateToken",{});host.call("updateToken",{});assert.equal(scheduled,0);
  counted.on("updateToken",()=>{});host.call("updateToken",{});host.call("updateToken",{});assert.equal(scheduled,1);
});

test("a subscriber that leaves, or a cleared registry, hears nothing from a burst still waiting",async()=>{
  const host=hooks(),registry=new HookRegistry({hooks:()=>host}),heard=[];
  const stop=registry.on("updateItem",()=>heard.push("left"));registry.on("updateItem",()=>heard.push("stayed"));
  host.call("updateItem",{});stop();await tick();
  assert.deepEqual(heard,["stayed"]);
  host.call("updateItem",{});registry.clear();await tick();
  assert.deepEqual(heard,["stayed"]);assert.equal(host.live.size,0);
});

test("one subscriber's error is reported and stops neither the others nor the hook",async()=>{
  const host=hooks(),registry=new HookRegistry({hooks:()=>host}),heard=[],reported=[],error=console.error;
  console.error=(...args)=>reported.push(args);
  try{
    registry.on("updateActor",()=>{throw new Error("first");});
    registry.on("updateActor",()=>heard.push("second"));
    registry.on("updateActor",()=>heard.push("third"),{when:()=>{throw new Error("filter");}});
    registry.on("updateActor",()=>{throw new Error("now");},{immediate:true});
    assert.doesNotThrow(()=>host.call("updateActor",{}));await tick();
  }finally{console.error=error;}
  assert.deepEqual(heard,["second"]);
  assert.deepEqual(reported.map(([,cause])=>cause.message).sort(),["filter","first","now"]);
  assert.ok(reported.every(([text])=>text.includes("updateActor")));
});

test("with no Foundry hooks the registry keeps its subscribers and registers nothing",()=>{
  const saved=globalThis.Hooks;delete globalThis.Hooks;
  try{
    const registry=new HookRegistry(),stop=registry.on("updateActor",()=>{});
    assert.equal(registry.subscribers("updateActor"),1);assert.deepEqual(registry.events,[]);
    stop();registry.clear();assert.equal(registry.subscribers("updateActor"),0);
    // The default source is the global, read at the first subscription and not when the module loads.
    const host=hooks();globalThis.Hooks=host;
    const late=new HookRegistry();late.on("updateActor",()=>{});assert.equal(host.count("updateActor"),1);late.clear();assert.equal(host.live.size,0);
  }finally{if(saved===undefined)delete globalThis.Hooks;else globalThis.Hooks=saved;}
});
