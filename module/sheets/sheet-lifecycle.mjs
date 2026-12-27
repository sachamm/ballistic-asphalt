// SPDX-License-Identifier: GPL-3.0-only
// What a sheet listens to, and how all of it stops when the sheet does (issue #821). It imports nothing and reads
// Foundry's hook registry only when something subscribes, so it loads and runs in a plain Node test.

// DOM listeners that all end together. Every listener added through a scope carries the scope's abort signal, so one
// that is forgotten cannot outlive the part or window it was bound for.
export class DomBindingScope {
  #controller=new AbortController();

  get signal() {return this.#controller.signal;}
  get disposed() {return this.#controller.signal.aborted;}

  // Listens until the scope is disposed. A caller's own signal ends the listener early; it never replaces the scope's.
  // A missing target or a disposed scope adds nothing. Returns whether a listener was added.
  on(target,type,handler,options={}) {
    if(this.disposed||typeof target?.addEventListener!=="function")return false;
    const own=typeof options==="boolean"?{capture:options}:{...options};
    own.signal=own.signal?AbortSignal.any([own.signal,this.signal]):this.signal;
    target.addEventListener(type,handler,own);
    return true;
  }

  // Removes every listener added through this scope. Safe to call again.
  dispose() {this.#controller.abort();}
}

// One Foundry hook for each event, however many parts of a sheet follow it. The hook is registered when the first
// subscriber for that event arrives and removed when the last one leaves, so a sheet that follows nothing registers
// nothing. Several firings in one burst (a batch of token or actor updates) run each subscriber once, in a microtask.
//
// A subscriber cannot veto: the registry's own hook never returns false. Keep a `pre…` hook that may cancel its
// operation as a hook of its own.
export class HookRegistry {
  #hooks;
  #schedule;
  #events=new Map();

  // `hooks` gives the hook registry when it is first needed; with none (a unit test that sets up no Foundry globals)
  // subscribers are kept and nothing is registered.
  constructor({hooks=()=>globalThis.Hooks,schedule=queueMicrotask}={}) {this.#hooks=hooks;this.#schedule=schedule;}

  // The events that hold a Foundry hook now.
  get events() {return [...this.#events].filter(([,entry])=>entry.id!==undefined).map(([event])=>event);}
  subscribers(event) {return this.#events.get(event)?.subscribers.size??0;}

  // Follows `event`. `handler` runs once after a burst, with the arguments of the burst's last matching firing.
  // `when` is asked at each firing, with that firing's arguments, whether it concerns this subscriber. With
  // `immediate`, the handler instead runs during every matching firing. Returns the function that stops following.
  on(event,handler,{when,immediate=false}={}) {
    let entry=this.#events.get(event);
    if(!entry){entry={id:undefined,subscribers:new Set(),queued:false};this.#events.set(event,entry);}
    const subscriber={handler,when,immediate,pending:null};
    entry.subscribers.add(subscriber);
    if(entry.id===undefined) {
      const hooks=this.#hooks();
      if(typeof hooks?.on==="function")entry.id=hooks.on(event,(...args)=>{this.#fired(event,entry,args);});
    }
    return ()=>{
      if(!entry.subscribers.delete(subscriber))return;
      if(!entry.subscribers.size&&this.#events.get(event)===entry)this.#remove(event,entry);
    };
  }

  // Stops following everything. A burst still waiting for its microtask reaches no subscriber.
  clear() {
    for(const [event,entry] of [...this.#events]){entry.subscribers.clear();this.#remove(event,entry);}
  }

  #remove(event,entry) {
    this.#events.delete(event);
    if(entry.id!==undefined)this.#hooks()?.off?.(event,entry.id);
    entry.id=undefined;
  }

  #fired(event,entry,args) {
    let wait=false;
    for(const subscriber of [...entry.subscribers]) {
      // An earlier subscriber in this firing may have stopped this one.
      if(!entry.subscribers.has(subscriber))continue;
      if(!this.#run(event,()=>!subscriber.when||subscriber.when(...args)))continue;
      if(subscriber.immediate)this.#run(event,()=>subscriber.handler(...args));
      else{subscriber.pending=args;wait=true;}
    }
    if(!wait||entry.queued)return;
    entry.queued=true;
    this.#schedule(()=>{
      entry.queued=false;
      for(const subscriber of [...entry.subscribers]) {
        const pending=subscriber.pending;
        // One that left, or was cleared, between the firing and this microtask is skipped.
        if(!pending||!entry.subscribers.has(subscriber))continue;
        subscriber.pending=null;
        this.#run(event,()=>subscriber.handler(...pending));
      }
    });
  }

  // One subscriber's error is reported and does not stop the others, or the operation that fired the hook.
  #run(event,call) {
    try{return call();}
    catch(error){console.error(`Ballistic Asphalt: a ${event} subscriber failed.`,error);return false;}
  }
}
