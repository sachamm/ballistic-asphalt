// SPDX-License-Identifier: GPL-3.0-only
// Lazy, hook-invalidated reverse lookup index from Driver IDs to owned vehicles
// and hired crew members. Ignores synthetic token Actors, breaks cycles safely,
// and filters results by OBSERVER permission.

const ACTOR_HOOKS=Object.freeze(["createActor","updateActor","deleteActor"]);

const isWorldActor=actor=>Boolean(actor&&typeof actor.id==="string"&&actor.id&&actor.isToken!==true&&!actor.parent);

const canObserve=(actor,user)=>{
  if(!actor||!user)return false;
  if(user.isGM===true)return true;
  return Boolean(actor.testUserPermission?.(user,"OBSERVER"));
};

function iterateActors(source) {
  if(!source)return [];
  if(Array.isArray(source))return source;
  if(Array.isArray(source.contents))return source.contents;
  if(typeof source.values==="function")return [...source.values()];
  if(typeof source[Symbol.iterator]==="function")return [...source];
  return [];
}

export function createDriverIndex({getActors=()=>globalThis.game?.actors,hooks=globalThis.Hooks}={}) {
  let cache=null;
  let registrations=[];

  function build() {
    const vehiclesByDriver=new Map();
    const crewByEmployer=new Map();
    const source=getActors();
    if(source==null)return {vehiclesByDriver,crewByEmployer};
    for(const actor of iterateActors(source)) {
      if(!isWorldActor(actor))continue;
      if(actor.type==="vehicle") {
        const ownerId=actor.system?.ownerDriverId;
        if(typeof ownerId==="string"&&ownerId) {
          let list=vehiclesByDriver.get(ownerId);
          if(!list){list=[];vehiclesByDriver.set(ownerId,list);}
          list.push(actor);
        }
      } else if(actor.type==="driver") {
        const employerId=actor.system?.employerId;
        if(typeof employerId==="string"&&employerId&&employerId!==actor.id) {
          let list=crewByEmployer.get(employerId);
          if(!list){list=[];crewByEmployer.set(employerId,list);}
          list.push(actor);
        }
      }
    }
    cache={vehiclesByDriver,crewByEmployer};
    return cache;
  }

  function ensure() {
    return cache??build();
  }

  function invalidate() {
    cache=null;
  }

  function vehiclesOf(driverId,user) {
    if(typeof driverId!=="string"||!driverId||!user)return [];
    const list=ensure().vehiclesByDriver.get(driverId)??[];
    return list.filter(actor=>canObserve(actor,user));
  }

  function teamOf(driverId,user) {
    if(typeof driverId!=="string"||!driverId||!user)return [];
    const {crewByEmployer}=ensure();
    const visited=new Set([driverId]);
    const queue=[driverId];
    const team=[];
    while(queue.length) {
      const current=queue.shift();
      for(const member of crewByEmployer.get(current)??[]) {
        if(visited.has(member.id))continue;
        visited.add(member.id);
        if(!canObserve(member,user))continue;
        team.push(member);
        queue.push(member.id);
      }
    }
    return team;
  }

  function registerHooks(targetHooks=hooks) {
    if(!targetHooks?.on||registrations.length)return ()=>disposeHooks();
    invalidate();
    registrations=ACTOR_HOOKS.map(event=>{
      const fn=()=>invalidate();
      const id=targetHooks.on(event,fn);
      return {targetHooks,event,id,fn};
    });
    return ()=>disposeHooks();
  }

  function disposeHooks() {
    for(const entry of registrations) {
      if(entry.targetHooks?.off)entry.targetHooks.off(entry.event,entry.id??entry.fn);
    }
    registrations=[];
    invalidate();
  }

  return {vehiclesOf,teamOf,invalidate,registerHooks,disposeHooks,isBuilt:()=>cache!==null};
}

const defaultIndex=createDriverIndex();

export function vehiclesOf(driverId,user) {
  return defaultIndex.vehiclesOf(driverId,user);
}

export function teamOf(driverId,user) {
  return defaultIndex.teamOf(driverId,user);
}

export function invalidateDriverIndex() {
  defaultIndex.invalidate();
}

export function registerDriverIndexHooks(hooks=globalThis.Hooks) {
  return defaultIndex.registerHooks(hooks);
}
