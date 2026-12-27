// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {createDriverIndex} from "../module/services/driver-index.mjs";

const makeActor=(id,type,system={},options={})=>({
  id,
  type,
  system,
  isToken:Boolean(options.isToken),
  parent:options.parent??null,
  testUserPermission:(user,level)=>{
    if(!user)return false;
    if(user.isGM)return true;
    const rank={NONE:0,LIMITED:1,OBSERVER:2,OWNER:3};
    const have=rank[options.perms?.[user.id]??"NONE"]??0;
    return have>=(rank[level]??2);
  }
});

const makeHooks=()=>{
  const listeners=new Map();
  return {
    on(event,fn){const set=listeners.get(event)??new Set();set.add(fn);listeners.set(event,set);return fn;},
    off(event,fn){listeners.get(event)?.delete(fn);},
    emit(event,...args){for(const fn of [...(listeners.get(event)??[])])fn(...args);}
  };
};

test("driver-index builds lazily and invalidates on createActor, updateActor and deleteActor",()=>{
  const gm={id:"gm",isGM:true};
  const actors=[
    makeActor("d1","driver"),
    makeActor("v1","vehicle",{ownerDriverId:"d1"})
  ];
  const hooks=makeHooks();
  const idx=createDriverIndex({getActors:()=>actors,hooks});
  const dispose=idx.registerHooks();

  assert.equal(idx.isBuilt(),false);
  assert.deepEqual(idx.vehiclesOf("d1",gm).map(a=>a.id),["v1"]);
  assert.equal(idx.isBuilt(),true);

  actors.push(makeActor("v2","vehicle",{ownerDriverId:"d1"}));
  hooks.emit("createActor");
  assert.equal(idx.isBuilt(),false);
  assert.deepEqual(idx.vehiclesOf("d1",gm).map(a=>a.id),["v1","v2"]);

  actors[1].system.ownerDriverId="d2";
  hooks.emit("updateActor");
  assert.deepEqual(idx.vehiclesOf("d1",gm).map(a=>a.id),["v2"]);

  actors.pop();
  hooks.emit("deleteActor");
  assert.deepEqual(idx.vehiclesOf("d1",gm).map(a=>a.id),[]);

  // Disposing invalidates cache; changes while unsubscribed are picked up after re-registering.
  dispose();
  assert.equal(idx.isBuilt(),false);
  actors.push(makeActor("v3","vehicle",{ownerDriverId:"d1"}));
  const dispose2=idx.registerHooks();
  assert.equal(idx.isBuilt(),false);
  assert.deepEqual(idx.vehiclesOf("d1",gm).map(a=>a.id),["v3"]);
  dispose2();
});

test("driver-index ignores synthetic token Actors and breaks employer cycles safely",()=>{
  const gm={id:"gm",isGM:true};
  const actors=[
    makeActor("dA","driver",{employerId:"dB"}),
    makeActor("dB","driver",{employerId:"dA"}),
    makeActor("dSelf","driver",{employerId:"dSelf"}),
    makeActor("dC","driver",{employerId:"dB"}),
    makeActor("dSynth","driver",{employerId:"dA"},{isToken:true}),
    makeActor("vSynth","vehicle",{ownerDriverId:"dA"},{isToken:true}),
    makeActor("vParent","vehicle",{ownerDriverId:"dA"},{parent:{id:"tok1"}}),
    makeActor("vReal","vehicle",{ownerDriverId:"dA"})
  ];
  const idx=createDriverIndex({getActors:()=>actors,hooks:makeHooks()});

  assert.deepEqual(idx.vehiclesOf("dA",gm).map(a=>a.id),["vReal"]);
  assert.deepEqual(idx.teamOf("dA",gm).map(a=>a.id),["dB","dC"]);
  assert.deepEqual(idx.teamOf("dB",gm).map(a=>a.id),["dA","dC"]);
  assert.deepEqual(idx.teamOf("dSelf",gm).map(a=>a.id),[]);
});

test("driver-index filters vehiclesOf and teamOf strictly by OBSERVER permission",()=>{
  const gm={id:"gm",isGM:true};
  const alice={id:"alice",isGM:false};
  const bob={id:"bob",isGM:false};
  const actors=[
    makeActor("boss","driver"),
    makeActor("g1","driver",{employerId:"boss"},{perms:{alice:"OBSERVER",bob:"LIMITED"}}),
    makeActor("g2","driver",{employerId:"boss"},{perms:{alice:"OWNER",bob:"NONE"}}),
    makeActor("v1","vehicle",{ownerDriverId:"boss"},{perms:{alice:"OBSERVER",bob:"LIMITED"}}),
    makeActor("v2","vehicle",{ownerDriverId:"boss"},{perms:{alice:"NONE",bob:"OWNER"}})
  ];
  const idx=createDriverIndex({getActors:()=>actors,hooks:makeHooks()});

  assert.deepEqual(idx.teamOf("boss",gm).map(a=>a.id),["g1","g2"]);
  assert.deepEqual(idx.teamOf("boss",alice).map(a=>a.id),["g1","g2"]);
  assert.deepEqual(idx.teamOf("boss",bob).map(a=>a.id),[]);
  assert.deepEqual(idx.teamOf("boss",null),[]);

  assert.deepEqual(idx.vehiclesOf("boss",gm).map(a=>a.id),["v1","v2"]);
  assert.deepEqual(idx.vehiclesOf("boss",alice).map(a=>a.id),["v1"]);
  assert.deepEqual(idx.vehiclesOf("boss",bob).map(a=>a.id),["v2"]);

  // Hidden intermediate manager cannot leak an observable subordinate via teamOf.
  actors.push(
    makeActor("mgr","driver",{employerId:"boss"},{perms:{alice:"NONE"}}),
    makeActor("sub","driver",{employerId:"mgr"},{perms:{alice:"OBSERVER"}})
  );
  idx.invalidate();
  assert.deepEqual(idx.teamOf("boss",alice).map(a=>a.id),["g1","g2"]);
  assert.deepEqual(idx.teamOf("boss",gm).map(a=>a.id),["g1","g2","mgr","sub"]);

  // Null/undefined actor source does not poison cache.
  let source=null;
  const late=createDriverIndex({getActors:()=>source,hooks:makeHooks()});
  assert.deepEqual(late.vehiclesOf("boss",gm),[]);
  assert.equal(late.isBuilt(),false);
  source=[makeActor("v9","vehicle",{ownerDriverId:"boss"})];
  assert.deepEqual(late.vehiclesOf("boss",gm).map(a=>a.id),["v9"]);
  assert.equal(late.isBuilt(),true);
});
