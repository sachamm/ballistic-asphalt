// SPDX-License-Identifier: GPL-3.0-only
// Local promise accounting only. No runtime registration, persistence or fencing.
export const LOCAL_WRITE_LIMIT=1024;
export class LocalDrainRejection extends Error {
  constructor(code,message){super(message);this.code=code;}
}
const fail=(code,message)=>{throw new LocalDrainRejection(code,message);};

export class LocalWriteDrain {
  #writes=new Map();
  #closed=false;
  #drained=null;
  #resolve=null;

  snapshot() {
    const states={pending:[],acknowledged:[],uncertain:[]};
    for(const [id,status]of this.#writes)states[status].push(id);
    return Object.freeze({version:1,admission:this.#closed?"closed":"open",...Object.fromEntries(Object.entries(states).map(([status,ids])=>[status,Object.freeze(ids)]))});
  }

  #settle(id,status) {
    this.#writes.set(id,status);
    // Rejection cannot establish whether the underlying write applied. Stop
    // admitting callbacks immediately; retain every other outstanding promise.
    if(status==="uncertain")this.#close();
    this.#notify();
  }

  #notify() {
    if(this.#resolve&&![...this.#writes.values()].includes("pending")) {
      const resolve=this.#resolve;this.#resolve=null;resolve(this.snapshot());
    }
  }

  #close() {
    this.#closed=true;
    this.#drained??=new Promise(resolve=>{this.#resolve=resolve;});
    this.#notify();
  }

  run(id,operation) {
    if(this.#closed)fail("local-drain-closed","Local write admission is closed.");
    if(typeof id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/.test(id))fail("local-drain-id","A bounded local operation ID is required.");
    if(typeof operation!=="function")fail("local-drain-operation","A local write callback is required.");
    if(this.#writes.has(id))fail("local-drain-reuse","A local operation ID cannot be reused.");
    if(this.#writes.size>=LOCAL_WRITE_LIMIT)fail("local-drain-limit","This local write ledger is full.");
    // Register before invoking the callback, including synchronous exceptions
    // and reentrant drain calls. Promise assimilation follows returned thenables.
    this.#writes.set(id,"pending");
    let result;
    try{result=operation();}
    catch(error){this.#settle(id,"uncertain");return Promise.reject(error);}
    // Promise.resolve can return a decorated native Promise unchanged, exposing
    // its own .then or constructor hooks to our bookkeeping. A fresh wrapper
    // assimilates the returned object with the native once-only resolution rule.
    return new Promise(resolve=>resolve(result)).then(value=>{this.#settle(id,"acknowledged");return value;},error=>{this.#settle(id,"uncertain");throw error;});
  }

  drain() {
    this.#close();
    // Fulfillment means only that this instance's registered promises settled.
    // Inspect uncertain IDs and persisted state; this never authorizes replay,
    // reopening, other writers or a replacement resolver.
    return this.#drained;
  }
}
