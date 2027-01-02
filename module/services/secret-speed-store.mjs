// SPDX-License-Identifier: GPL-3.0-only
// Unrevealed choices stay on this GM client. Foundry replicates document flags.
const memory=new Map();
const prefix="ballistic-asphalt:secret-speeds:";
let queue;

const plain=value=>value!==null&&typeof value==="object"&&Object.getPrototypeOf(value)===Object.prototype;
function read(scope) {
  const cached=memory.get(scope);
  // A failed write leaves storage stale. Keep using this tab's newer copy.
  if(cached?.unsaved)return cached.records;
  try {
    const storage=globalThis.localStorage;
    if(storage) {
      const records=JSON.parse(storage.getItem(prefix+scope)??"{}");
      if(plain(records)&&Object.values(records).every(turn=>plain(turn)&&Object.values(turn).every(plain))) {
        memory.set(scope,{records});
        return records;
      }
    }
  } catch { /* Storage can be disabled or unreadable. */ }
  return cached?.records??{};
}

function write(scope,records) {
  const entry={records,unsaved:true};
  memory.set(scope,entry);
  try {
    const storage=globalThis.localStorage;
    if(!storage)return;
    if(Object.keys(records).length)storage.setItem(prefix+scope,JSON.stringify(records));
    else storage.removeItem(prefix+scope);
    entry.unsaved=false;
  } catch { /* This tab can still reveal from memory. */ }
}

function serial(task) {
  return (queue??=new foundry.utils.Semaphore(1)).add(async()=>{
    if(!game.user?.id||game.users?.activeGM?.id!==game.user.id)throw new Error("Only the active GM can access locked speeds.");
    const scope=`${game.world?.id??"world"}:${game.user.id}`;
    return task(scope,read(scope));
  });
}

export const saveSecretSpeed=(turnKey,actorUuid,choice)=>serial((scope,records)=>{
  const turn={...records[turnKey],[actorUuid]:structuredClone(choice)};
  write(scope,{...records,[turnKey]:turn});
});

export const readSecretSpeeds=turnKey=>serial((scope,records)=>
  Object.hasOwn(records,turnKey)?structuredClone(records[turnKey]):{});

export const clearSecretSpeeds=(turnKey,uuids=null)=>serial((scope,records)=>{
  if(!Object.hasOwn(records,turnKey))return;
  const turn=records[turnKey];
  if(uuids!==null)for(const uuid of uuids)delete turn[uuid];
  if(uuids===null||!Object.keys(turn).length)delete records[turnKey];
  write(scope,records);
});

export function resetSecretSpeedStore({preserveStorage=false}={}) {
  if(!preserveStorage)for(const scope of memory.keys()) {
    try{globalThis.localStorage?.removeItem(prefix+scope);}catch{}
  }
  memory.clear();
  queue=undefined;
}
