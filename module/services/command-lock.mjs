// SPDX-License-Identifier: GPL-3.0-only
// Web Locks serialize same-origin GM tabs; only message IDs are retained locally.
const lockKey=(world,user)=>`ballistic-asphalt:commands:${world}:${user}`;
// Runs task while no other same-origin tab of this GM user resolves a command (the gate below holds the same lock). Without Web Locks it just runs.
export function withCommandLock({locks,world,user},task) {
  return locks?.request?locks.request(lockKey(world,user),()=>task()):task();
}
// Ids of commands a tab of this browser finished resolving. The gate records each one whose task returned, before it releases the lock, so a tab
// that takes the lock next knows the command is over even if its own copy of the chat card has not caught up. A task that threw is not recorded:
// its card may have been left running. null when the record cannot be read.
const finishedKey=(world,user)=>`${lockKey(world,user)}:finished`;
export function finishedCommands({storage,world,user}) {
  if(!storage)return new Set();
  try{const list=JSON.parse(storage.getItem(finishedKey(world,user))??"[]");return Array.isArray(list)?new Set(list.filter(id=>typeof id==="string")):null;}
  catch{return null;}
}
// Adds ids to that record (the last 256 are kept). Call it while holding the command lock. Returns false if it could not be saved.
export function recordFinished({storage,world,user},ids) {
  if(!storage||!ids.length)return true;
  try{storage.setItem(finishedKey(world,user),JSON.stringify([...(finishedCommands({storage,world,user})??[]),...ids].slice(-256)));return true;}
  catch{return false;}
}
export function createCommandGate({locks,storage,world,user}) {
  const key=lockKey(world,user);
  return async (messageId,task)=>{
    // Foundry also works on insecure LAN origins, where Web Locks may be absent.
    // Those origins retain the documented single-GM-client requirement.
    if(!locks?.request||!storage||!messageId)return task();
    return locks.request(key,async()=>{
      let attempted;
      try {attempted=JSON.parse(storage.getItem(key)??"[]");}
      catch {throw new Error("Command protection could not read browser storage; no command was executed.");}
      if(!Array.isArray(attempted)||attempted.some(id=>typeof id!=="string"))throw new Error("Command protection found invalid browser storage; no command was executed.");
      if(attempted.includes(messageId))return;
      // Claim before the first document mutation. Interrupted actions must be
      // reviewed by the GM, never automatically repeated after a reload.
      try {storage.setItem(key,JSON.stringify([...attempted.slice(-255),messageId]));}
      catch {throw new Error("Command protection could not save its claim; no command was executed.");}
      const result=await task();
      // Unsaved, a tab loading next may close this card as interrupted; the claim above still prevents a second run.
      recordFinished({storage,world,user},[messageId]);
      return result;
    });
  };
}
