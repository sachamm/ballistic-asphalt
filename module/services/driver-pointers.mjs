// SPDX-License-Identifier: GPL-3.0-only
// Pointer validation and lifecycle guards for VehicleData.ownerDriverId and DriverData.employerId (spec §4.1, #841).
// A pointer is valid iff "" or a world "driver" Actor owned by the acting user, with no self-reference or employer cycle.
// _preCreate clears invalid pointers while preserving valid Hub creates; _preUpdate retains the stored pointer on
// Import Data (recursive: false) / noHook updates and enforces ownership, target validity, cycle checks and encounter
// locks on ordinary updates.

const SYSTEM_ID="ballistic-asphalt";

export const POINTER_FIELDS=Object.freeze({vehicle:"ownerDriverId",driver:"employerId"});
export const POINTER_CLEARED_ON_CREATE="Cleared an invalid driver link on the new record.";
export const POINTER_RETAINED_ON_IMPORT="Imported data keeps this record's existing driver link.";
export const POINTER_INVALID_TARGET="Choose a world Driver you own, or leave blank.";
export const POINTER_SELF_REFERENCE="A Driver cannot be their own employer.";
export const POINTER_CYCLE="Employer assignment cannot form a cycle.";
export const POINTER_REQUIRES_OWNER="Requires edit access to the record and both linked Drivers.";
export const POINTER_LOCKED_IN_ENCOUNTER="Cannot change this link while participating in an active encounter.";
export const POINTER_UNSUPPORTED_REPLACEMENT="Cannot replace system data in a way that drops this record's driver link.";

const plain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const isReplacementOperator=value=>{
  if(!value||typeof value!=="object"||plain(value))return false;
  const Ctor=globalThis.foundry?.data?.operators?.ForcedReplacement;
  return (typeof Ctor==="function"&&value instanceof Ctor)||(Object.hasOwn(value,"value")&&value.constructor?.name==="ForcedReplacement");
};
const isDeletionOperator=value=>{
  if(!value||typeof value!=="object"||plain(value))return false;
  const Ctor=globalThis.foundry?.data?.operators?.ForcedDeletion;
  return (typeof Ctor==="function"&&value instanceof Ctor)||value.constructor?.name==="ForcedDeletion";
};
const unwrapScalar=value=>isDeletionOperator(value)?"":isReplacementOperator(value)?value.value:value;
const storedPointer=(actor,field)=>actor?._source?.system?.[field]??actor?.system?.[field]??"";
const isOwner=(doc,user)=>Boolean(user?.isGM||(user&&doc?.testUserPermission?.(user,"OWNER")));
const userOf=user=>typeof user==="string"?globalThis.game?.users?.get?.(user)??globalThis.game?.user:user??globalThis.game?.user;

function readEncounterSafe() {
  try{return globalThis.game?.settings?.get?.(SYSTEM_ID,"encounter")??null;}
  catch{return null;}
}

export function pointerFieldFor(actor) {
  return POINTER_FIELDS[actor?.type]??null;
}

export function validatePointerTarget(actor,targetId,user,{actors,pendingEmployers}={}) {
  const field=pointerFieldFor(actor);
  if(!field)return null;
  if(targetId==="")return null;
  if(typeof targetId!=="string")return POINTER_INVALID_TARGET;
  if(actor?.id&&targetId===actor.id)return actor.type==="driver"?POINTER_SELF_REFERENCE:POINTER_INVALID_TARGET;
  const worldActors=actors??globalThis.game?.actors;
  const target=worldActors?.get?.(targetId);
  if(!target||target.type!=="driver"||target.isToken)return POINTER_INVALID_TARGET;
  if(!isOwner(target,userOf(user)))return POINTER_INVALID_TARGET;
  if(actor?.type==="driver") {
    const visiting=new Set(actor?.id?[actor.id]:[]);
    const visited=new Set();
    const stack=[[target.id,null]];
    while(stack.length) {
      const frame=stack.at(-1);
      const [nodeId,edges]=frame;
      if(edges===null) {
        if(visiting.has(nodeId))return POINTER_CYCLE;
        if(visited.has(nodeId)){stack.pop();continue;}
        visiting.add(nodeId);
        const node=worldActors?.get?.(nodeId);
        const next=[];
        const stored=node?(node._source?.system?.employerId??node.system?.employerId??""):"";
        if(stored&&typeof stored==="string")next.push(stored);
        if(pendingEmployers?.has(nodeId)) {
          const pendingValue=pendingEmployers.get(nodeId);
          const candidates=typeof pendingValue==="string"?[pendingValue]:(pendingValue&&typeof pendingValue[Symbol.iterator]==="function"?[...pendingValue]:[]);
          for(const candidate of candidates) {
            if(candidate&&typeof candidate==="string"&&!next.includes(candidate))next.push(candidate);
          }
        }
        frame[1]=next;
      } else if(edges.length) {
        const nextId=edges.pop();
        if(visiting.has(nextId))return POINTER_CYCLE;
        if(!visited.has(nextId))stack.push([nextId,null]);
      } else {
        visiting.delete(nodeId);
        visited.add(nodeId);
        stack.pop();
      }
    }
  }
  return null;
}

function pendingBatchEmployers(options,worldActors) {
  if(!Array.isArray(options?.updates)||!options.updates.length)return null;
  const pending=new Map();
  for(const entry of options.updates) {
    if(!entry||typeof entry!=="object"||typeof entry._id!=="string"||!entry._id)continue;
    const doc=worldActors?.get?.(entry._id);
    if(doc?.type!=="driver")continue;
    const {touched,candidates}=readPointerChange(entry,"employerId");
    if(!touched)continue;
    let set=pending.get(doc.id);
    if(!set){set=new Set();pending.set(doc.id,set);}
    for(const value of candidates)if(value&&typeof value==="string")set.add(value);
  }
  return pending.size?pending:null;
}

function isSeatedActiveCrew(actor,state,worldActors) {
  if(!state?.active||actor?.type!=="driver")return false;
  const participants=Array.isArray(state.participants)?state.participants:[];
  if(!participants.length)return false;
  if(actor.system?.onFoot===true)return false;
  const seatedUuid=actor._source?.system?.seatedVehicle??actor.system?.seatedVehicle??"";
  if(seatedUuid)return participants.includes(seatedUuid);
  if(actor.system?.onFoot!==false)return false;
  const allActors=worldActors?[...worldActors]:[];
  return allActors.some(vehicle=>{
    if(vehicle?.type!=="vehicle"||!participants.includes(vehicle.uuid))return false;
    const crew=vehicle.system?.crew??[];
    if(crew.some(member=>member?.actorId===actor.id))return true;
    return Boolean(vehicle.system?.design?.sidecar&&!vehicle.system?.sidecar?.detached&&vehicle.system?.sidecar?.passengerId===actor.id);
  });
}

function retainPointerInSystemObject(target,field,current,{replaceWhole=false}={}) {
  if(!plain(target))return false;
  let changed=false;
  const hasBare=Object.hasOwn(target,field);
  const bareRaw=hasBare?target[field]:undefined;
  let sawPrefixed=false;
  for(const prefix of ["==","-="]) {
    const prefixed=`${prefix}${field}`;
    if(!Object.hasOwn(target,prefixed))continue;
    sawPrefixed=true;
    const incoming=prefix==="-="?"" : unwrapScalar(target[prefixed]);
    delete target[prefixed];
    if(incoming!==current&&(current!==""||(incoming!==""&&incoming!==undefined)))changed=true;
  }
  if(hasBare) {
    const incoming=unwrapScalar(bareRaw);
    if(bareRaw!==current) {
      target[field]=current;
      if(incoming!==current&&(current!==""||(incoming!==""&&incoming!==undefined)))changed=true;
    }
  } else if(sawPrefixed||(replaceWhole&&current!=="")) {
    target[field]=current;
    if(replaceWhole&&current!=="")changed=true;
  }
  return changed;
}

function unsupportedImportReplacement(changes,current) {
  if(current==="")return false;
  if(Object.hasOwn(changes,"-=system"))return true;
  for(const sysKey of ["system","==system"]) {
    if(!Object.hasOwn(changes,sysKey))continue;
    const value=changes[sysKey];
    if(plain(value))continue;
    if(isReplacementOperator(value)&&plain(value.value))continue;
    return true;
  }
  return false;
}

// Import Data (recursive: false) and noHook updates retain the stored pointer rather than overwriting or breaking it.
export function retainPointerOnImport(actor,changes,options={}) {
  if(!options||!(options.recursive===false||options.noHook===true))return false;
  const field=pointerFieldFor(actor);
  if(!field||!changes||typeof changes!=="object")return false;
  const current=storedPointer(actor,field),replaceWhole=options.recursive===false;
  let changed=false;
  for(const sysKey of ["system","==system"]) {
    if(!Object.hasOwn(changes,sysKey))continue;
    const value=changes[sysKey],whole=replaceWhole||sysKey==="==system";
    if(plain(value)&&retainPointerInSystemObject(value,field,current,{replaceWhole:whole}))changed=true;
    else if(isReplacementOperator(value)&&plain(value.value)&&retainPointerInSystemObject(value.value,field,current,{replaceWhole:true}))changed=true;
  }
  const bareKey=`system.${field}`;
  const hasBare=Object.hasOwn(changes,bareKey);
  const bareRaw=hasBare?changes[bareKey]:undefined;
  let sawPrefixed=false;
  for(const key of Object.keys(changes)) {
    if(key===bareKey)continue;
    const rawParts=key.split(".");
    const parts=rawParts.map(part=>part.replace(/^(==|-=)/,""));
    if(parts.length===2&&parts[0]==="system"&&parts[1]===field) {
      sawPrefixed=true;
      const incoming=rawParts[1].startsWith("-=")?"" : unwrapScalar(changes[key]);
      delete changes[key];
      if(incoming!==current&&(current!==""||(incoming!==""&&incoming!==undefined)))changed=true;
    }
  }
  if(hasBare) {
    const incoming=unwrapScalar(bareRaw);
    if(bareRaw!==current) {
      changes[bareKey]=current;
      if(incoming!==current&&(current!==""||(incoming!==""&&incoming!==undefined)))changed=true;
    }
  } else if(sawPrefixed) {
    changes[bareKey]=current;
  }
  return changed;
}

function readPointerFromSystemObject(body,field,{replaceWhole=false}={}) {
  let touched=replaceWhole,next="",writes=0;
  const candidates=[];
  for(const [k,v] of Object.entries(body)) {
    if(k===`-=${field}`){touched=true;next="";writes++;candidates.push("");}
    else if(k===`==${field}`){touched=true;next=unwrapScalar(v);writes++;candidates.push(next);}
    else if(k===field){touched=true;next=unwrapScalar(v);writes++;candidates.push(next);}
  }
  if(replaceWhole&&!writes)candidates.push("");
  return {touched,next,writes,candidates};
}

function readPointerChange(changes,field) {
  let touched=false,next="",writes=0;
  const candidates=[];
  if(!changes||typeof changes!=="object")return {touched,next,conflict:false,candidates};
  for(const [key,value] of Object.entries(changes)) {
    if(key==="-=system"){touched=true;next="";writes++;candidates.push("");continue;}
    if(key==="==system") {
      const body=isReplacementOperator(value)?value.value:value;
      if(plain(body)) {
        const res=readPointerFromSystemObject(body,field,{replaceWhole:true});
        touched=true;next=res.next;writes+=Math.max(1,res.writes);candidates.push(...res.candidates);
      } else {
        touched=true;next=isDeletionOperator(value)?"":value;writes++;candidates.push(next);
      }
      continue;
    }
    if(key==="system") {
      if(plain(value)) {
        const res=readPointerFromSystemObject(value,field);
        if(res.touched){touched=true;next=res.next;writes+=res.writes;candidates.push(...res.candidates);}
      } else if(isDeletionOperator(value)) {
        touched=true;next="";writes++;candidates.push("");
      } else if(isReplacementOperator(value)&&plain(value.value)) {
        const res=readPointerFromSystemObject(value.value,field,{replaceWhole:true});
        touched=true;next=res.next;writes+=Math.max(1,res.writes);candidates.push(...res.candidates);
      } else {
        touched=true;next=value;writes++;candidates.push(next);
      }
      continue;
    }
    const rawParts=key.split(".");
    const parts=rawParts.map(part=>part.replace(/^(==|-=)/,""));
    if(parts.length===2&&parts[0]==="system"&&parts[1]===field) {
      touched=true;
      next=rawParts[1].startsWith("-=")?"" : unwrapScalar(value);
      writes++;
      candidates.push(next);
    }
  }
  return {touched,next,conflict:writes>1,candidates};
}

export function pointerUpdateRefusal(actor,changes,user,options={},{actors,encounter}={}) {
  const field=pointerFieldFor(actor);
  if(!field)return null;
  const current=storedPointer(actor,field);
  const {touched,next,conflict}=readPointerChange(changes,field);
  if(!touched)return null;
  if(!conflict&&next===current)return null;
  const requester=userOf(user);
  const worldActors=actors??globalThis.game?.actors;
  if(!isOwner(actor,requester))return POINTER_REQUIRES_OWNER;
  if(current!=="") {
    const prevParent=worldActors?.get?.(current);
    if(prevParent&&!isOwner(prevParent,requester))return POINTER_REQUIRES_OWNER;
  }
  const pendingEmployers=actor.type==="driver"?pendingBatchEmployers(options,worldActors):null;
  const targetError=validatePointerTarget(actor,next,requester,{actors:worldActors,pendingEmployers});
  if(targetError)return targetError;
  // Deletion recovery bypasses the encounter lock only for a GM clearing a link whose referenced Driver was deleted.
  const authorizedDeletionRecovery=options?.[SYSTEM_ID]?.deletionRecovery===true
    &&requester?.isGM===true
    &&next===""
    &&!conflict
    &&(!current||!worldActors?.get?.(current));
  if(!authorizedDeletionRecovery) {
    const state=encounter!==undefined?encounter:readEncounterSafe();
    if(state?.active===true) {
      if(actor.type==="vehicle"&&Array.isArray(state.participants)&&state.participants.includes(actor.uuid))return POINTER_LOCKED_IN_ENCOUNTER;
      if(actor.type==="driver"&&isSeatedActiveCrew(actor,state,worldActors))return POINTER_LOCKED_IN_ENCOUNTER;
    }
  }
  if(conflict)return POINTER_INVALID_TARGET;
  return null;
}

export function sanitizeCreatedPointer(actor,user,context={}) {
  const field=pointerFieldFor(actor);
  if(!field)return false;
  const current=storedPointer(actor,field);
  if(current==="")return false;
  const error=validatePointerTarget(actor,current,user,context);
  if(!error)return false;
  actor.updateSource({[`system.${field}`]:""});
  globalThis.ui?.notifications?.info?.(POINTER_CLEARED_ON_CREATE);
  return true;
}

export function checkActorPointerSave(actor,changes,options,user,context={}) {
  if(options?.recursive===false||options?.noHook===true) {
    const field=pointerFieldFor(actor);
    if(field&&changes&&typeof changes==="object"&&unsupportedImportReplacement(changes,storedPointer(actor,field))) {
      globalThis.ui?.notifications?.warn?.(POINTER_UNSUPPORTED_REPLACEMENT);
      return false;
    }
    if(retainPointerOnImport(actor,changes,options))globalThis.ui?.notifications?.info?.(POINTER_RETAINED_ON_IMPORT);
    return true;
  }
  const reason=pointerUpdateRefusal(actor,changes,user,options,context);
  if(!reason)return true;
  globalThis.ui?.notifications?.warn?.(reason);
  return false;
}
