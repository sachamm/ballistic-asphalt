// SPDX-License-Identifier: GPL-3.0-only
// Foundry starts a nested object at every dot in an object key it saves in a document or a flag: at any depth, in a
// list, on creation, and under ForcedReplacement (14.371, checked live for #186). A record keyed by a uuid or an update
// path is then never found again. Keep such a record as a list, or escape its keys: packKeys as it is saved, unpackKeys
// as it is read. A world setting is saved as JSON text and keeps its keys. See docs/architecture.md, "Records keyed by
// data".
const plain=value=>value!==null&&typeof value==="object"&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const rekeyed=(value,rename)=>Array.isArray(value)?value.map(entry=>rekeyed(entry,rename)):plain(value)?Object.fromEntries(Object.entries(value).map(([key,entry])=>[rename(key),rekeyed(entry,rename)])):value;
export const packKeys=record=>rekeyed(record,key=>key.replace(/[%.]/g,char=>char==="."?"%2E":"%25"));
export const unpackKeys=record=>rekeyed(record,key=>key.replace(/%(2E|25)/g,(match,code)=>code==="2E"?".":"%"));
