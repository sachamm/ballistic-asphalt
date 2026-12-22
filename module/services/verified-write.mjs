// SPDX-License-Identifier: GPL-3.0-only
// One verified write for every document change a hit makes (armor, items,
// airfoils, dependents, the handling refresh, injuries and their
// interceptions). It runs the caller's guard (a keyed hit's resolver check)
// just before sending, sends a deep copy of the payload, and reads back every
// field of it against a copy taken before the write. A write a hook cancels,
// drops a field from, or edits in place is therefore never taken as saved.
// recover: a write that throws but reads back as saved is confirmed (a keyed
// hit's write, whose retry would otherwise hold a change it made); otherwise
// the throw stands, since some callers throw on purpose after a write lands.
const Replacement=()=>globalThis.foundry?.data?.operators?.ForcedReplacement;
const isReplacement=value=>{const type=Replacement();return Boolean(type)&&value instanceof type;};
// A replaced object's own value (ForcedReplacement), else the value itself.
export const unwrap=value=>isReplacement(value)?value.value??value:value;
const copy=value=>isReplacement(value)?new (Replacement())(structuredClone(unwrap(value))):structuredClone(value);
// Whether a saved value holds every expected field (extra fields the data
// model adds are fine), whatever the key order.
const covers=(saved,value)=>value!==null&&typeof value==="object"?saved!==null&&typeof saved==="object"&&Object.keys(value).every(field=>covers(saved[field],value[field])):saved===value;
const read=(document,path)=>path.split(".").reduce((target,part)=>target?.[part],document);
// Whether every path of an expected payload reads back on the document.
export const payloadSaved=(document,expected)=>Boolean(document)&&Object.entries(expected).every(([path,value])=>covers(read(document,path),unwrap(value)));
// The payload to send and the values expected back, both copies of data.
function prepare(data) {
  const sent={},expected={};
  for(const [path,value] of Object.entries(data)){sent[path]=copy(value);expected[path]=structuredClone(unwrap(value));}
  return {sent,expected};
}
// Settles one write: a throw stands unless recovering and the payload reads
// back as saved; confirm (the caller's own read-back, with its own message)
// runs next, then the payload check, whose failure is the caller's failure text.
async function settle(write,saved,{confirm,failure,recover}) {
  let error=null;
  try{await write();}catch(caught){error=caught;}
  if(error) {
    if(!recover||!saved())throw error;
    try{confirm?.();}catch{throw error;}
  }
  confirm?.();
  if(!saved())throw new Error(typeof failure==="function"?failure():failure);
}
// also: fields sent with the write but not read back by it (a legacy flag
// marker, which its caller's confirm checks: values saved without their
// marker still count as applied, so a retry never applies them again).
export async function verifiedUpdate(document,data,{guard=()=>{},failure,confirm=null,recover=false,also={}}) {
  const {sent,expected}=prepare(data);
  guard();
  await settle(()=>document.update({...sent,...prepare(also).sent}),()=>payloadSaved(document,expected),{confirm,failure,recover});
  return expected;
}
// Embedded item rows ({_id, ...paths}) on an actor, each read back on its item.
export async function verifiedItemUpdates(actor,rows,{guard=()=>{},failure,confirm=null,recover=false}) {
  const prepared=rows.map(({_id,...data})=>({_id,...prepare(data)}));
  guard();
  await settle(()=>actor.updateEmbeddedDocuments("Item",prepared.map(({_id,sent})=>({_id,...sent}))),()=>prepared.every(({_id,expected})=>payloadSaved(actor.items.get(_id),expected)),{confirm,failure,recover});
  return prepared.map(({_id,expected})=>({_id,...expected}));
}
