// SPDX-License-Identifier: GPL-3.0-only
// The GM-only hit store: a flag on a hidden journal entry whose default
// ownership is none, so it stays off players' screens. That hides it from
// view, as Foundry hides concealed equipment; it is not a security boundary.
// Foundry v14.371's server sends every world document, flags included, to
// every user (dist/packages/world.mjs World load and server-document.mjs
// static dump, with no ownership filter; server-backend.mjs broadcasts each
// modifyDocument result to the world room; _getDocuments has no permission
// check), so a player inspecting their client's data can read it. The encounter setting,
// which every client reads, keeps only the entry's id (hitStore). The store
// holds the queue head's record alone, {hitId, actor, steps, inputs?, rolls?}
// (component-hits.mjs), so writing a record drops any record left by a hit
// that settled. Writes go one at a time through Foundry's FIFO semaphore
// (common/utils/semaphore.mjs), local to the resolving GM's client.
import {readEncounter,mutateEncounter} from "./encounter-store.mjs";
import {isText,plain,pendingHitKey} from "./component-hits.mjs";
const ID="ballistic-asphalt",NONE=0;
let lock;
// Only the active GM, who resolves the queue, writes the store.
const serial=fn=>(lock??=new foundry.utils.Semaphore(1)).add(async()=>{
  if(!game.user?.id||game.users?.activeGM?.id!==game.user.id)throw new Error("Only the active GM resolves queued hits; nothing was applied.");
  return fn();
});

const missing=()=>new Error("The GM-only hit store is missing or no longer GM-only; nothing was applied. The hit stays pending: restore the journal entry, or discard the hit.");
// No ownership above none but a GM's: no player sees it in the UI or may edit it.
const gmOnly=entry=>Object.entries(entry.ownership??{}).every(([id,level])=>level<=NONE||(id!=="default"&&game.users?.get(id)?.isGM===true));
// The store the encounter names; null before one is made. A named store that
// is gone, readable by a player or without its records stops every hit that
// needs it, so a lost record is never taken as a hit not yet started.
const validStore=id=>{const entry=game.journal?.get(id);return entry&&gmOnly(entry)&&entry.getFlag(ID,"hitStore")===true&&plain(entry.getFlag(ID,"hits"))?entry:null;};
function store() {
  const id=readEncounter().hitStore;
  if(id===undefined||id===null)return null;
  const entry=validStore(id);
  if(!entry)throw missing();
  return entry;
}
async function write(entry,hits) {
  const result=await entry.update({[`flags.${ID}.hits`]:new foundry.data.operators.ForcedReplacement(hits)});
  if(result===undefined)throw new Error("The hit store's update was cancelled (a hook or the server refused it); nothing was applied. The hit stays pending: advance again to retry, or discard the hit.");
}
const malformed=()=>new Error("The hit store's record for this hit is malformed; nothing was applied. The hit stays pending for GM review (discard the hit).");

// Makes the store and names it in the encounter when none is named (or the
// named one is lost while no hit is queued); true when it did. A phase
// advance runs it before any effect and reads the encounter again, so its
// saves never rebase over this one.
export const ensureHitStore=()=>serial(async()=>{
  try{if(store())return false;}catch(error){if(readEncounter().pending?.length)throw error;}
  const encounterId=readEncounter().id;
  const entry=await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[ID]:{hitStore:true,hits:{}}}});
  if(!entry)throw new Error("The GM-only hit store could not be made (its creation was cancelled); nothing was applied.");
  // Named only in the same encounter, and never over a valid store another
  // GM session named meanwhile (whose records may already hold progress).
  let bound=false;
  try{await mutateEncounter(draft=>{if(draft.id!==encounterId||(draft.hitStore&&draft.hitStore!==entry.id&&validStore(draft.hitStore)))return;draft.hitStore=entry.id;bound=true;});}
  // Removed only if the encounter does not name it (a save may land and still throw).
  catch(error){let named=false;try{named=readEncounter().hitStore===entry.id;}catch{}if(!named)await Promise.resolve(entry.delete?.()).catch(()=>{});throw error;}
  if(!bound) {
    await Promise.resolve(entry.delete?.()).catch(()=>{});
    if(readEncounter().id!==encounterId)throw new Error("The encounter changed while the hit store was made; nothing was applied. Refresh before advancing.");
  }
  return true;
});
// The queue head's record, made with a new hitId and a random token for each
// of its foreseeable steps, and saved when it has none.
const token=()=>foundry.utils.randomID(16);
// A write for a hit no longer at the queue head (one discarded meanwhile)
// changes nothing.
const headOf=state=>state.active&&state.pending?.length?pendingHitKey(state):null;
function assertHead(key) {
  if(headOf(readEncounter())!==key)throw new Error("This hit is no longer the queue head; nothing was applied. Refresh and advance again.");
}
export const hitRecord=(key,actorUuid,steps=[])=>serial(async()=>{
  assertHead(key);
  const entry=store();
  if(!entry)throw missing();
  const found=entry.getFlag(ID,"hits")[key];
  // A head marked started (hitStarted, in the encounter) whose record is
  // gone may be partly applied: a new record would hide its markers.
  if(found===undefined&&readEncounter().hitStarted===key)throw new Error(`The record of hit ${key}, which had started, is missing from the GM-only hit store; nothing was applied. Check what the hit already applied, then discard it.`);
  if(found!==undefined) {
    if(!plain(found)||!isText(found.hitId)||!found.hitId||found.actor!==actorUuid||!plain(found.steps)||!Object.values(found.steps).every(value=>isText(value)&&value)||(found.results!==undefined&&!plain(found.results)))throw malformed();
    // A token it was made with that is missing would hide a saved marker, so
    // the record is malformed (a crew member's injury may be added later).
    if(steps.some(step=>!step.startsWith("injury-")&&!found.steps[step]))throw malformed();
    return structuredClone(found);
  }
  const record={hitId:token(),actor:actorUuid,steps:Object.fromEntries(steps.map(step=>[step,token()]))};
  await write(entry,{[key]:record});
  return record;
});
// Gives a step the record did not foresee its token and, with result, keeps
// what the step worked out (its rolls, events or shares) in the record: saved
// before the step writes, so a retry never reads them from a marker an owner
// can edit.
export async function addStepToken(progress,step,result) {
  const record=progress.record,results=plain(record.results)?record.results:{};
  const next={...record,steps:record.steps[step]?record.steps:{...record.steps,[step]:token()},...(result!==undefined?{results:{...results,[step]:structuredClone(result)}}:{})};
  await saveHitRecord(progress.key,next);progress.record=next;
}
// Keeps a result in the record with no step token (dice, a location roll).
export async function keepRecordResult(progress,name,result) {
  const record=progress.record,results=plain(record.results)?record.results:{};
  const next={...record,results:{...results,[name]:structuredClone(result)}};
  await saveHitRecord(progress.key,next);progress.record=next;
}
// Saves the queue head's record whole (an armor hit's inputs and rolls).
// A plan (inputs and rolls) already saved for this hit is kept: a record
// that would replace or drop it, or one for another hit id, is refused.
export const saveHitRecord=(key,record)=>serial(async()=>{
  assertHead(key);
  const entry=store();
  if(!entry)throw missing();
  const found=entry.getFlag(ID,"hits")[key];
  if(plain(found)&&(found.hitId!==record.hitId||((found.inputs!==undefined||found.rolls!==undefined)&&(JSON.stringify(found.inputs)!==JSON.stringify(record.inputs)||JSON.stringify(found.rolls)!==JSON.stringify(record.rolls)))))throw new Error("Another attempt already saved this hit's damage plan; nothing was applied. Advance again to apply it from that plan.");
  await write(entry,{[key]:structuredClone(record)});
});
// Clears the store once its hits have left the queue, keeping the record of
// the hit now at its head (one a newer resolution may have begun). A record
// that stays (if this write fails) names a key never used again and goes with
// the next write.
export const clearHitRecords=()=>serial(async()=>{
  let entry;
  try{entry=store();}catch{return;}
  if(!entry)return;
  const now=readEncounter(),hits=entry.getFlag(ID,"hits");let head=null;
  try{if(now.pending?.length)head=pendingHitKey(now);}catch{}
  const kept=head&&hits[head]!==undefined?{[head]:hits[head]}:{};
  if(Object.keys(hits).length!==Object.keys(kept).length)await write(entry,kept);
  // A settled hit's stop reason leaves with its record.
  const stops=entry.getFlag(ID,"stops");
  if(plain(stops)&&Object.keys(stops).some(key=>key!==head))await entry.update({[`flags.${ID}.stops`]:new foundry.data.operators.ForcedReplacement(head&&isText(stops[head])?{[head]:stops[head]}:{})});
});
// A stopped hit's details (its reason may name crew, damage or concealed
// equipment) are kept here for the GM; the shared encounter note stays generic.
// Only the queue head's are kept. Best effort: the GM also gets the error itself.
// True when saved; false when there is no store to hold it (missing, not
// GM-only, never made) or the write failed.
export const saveStopDetail=(key,text)=>serial(async()=>{
  // A delayed failure of an earlier hit never replaces the current head's detail.
  let head=null;try{head=headOf(readEncounter());}catch{}
  if(head!==key)return false;
  const entry=store();
  if(!entry)return false;
  return await entry.update({[`flags.${ID}.stops`]:new foundry.data.operators.ForcedReplacement({[key]:text})})!==undefined;
}).catch(()=>false);
// The stored stop details, for the GM's record sheet.
export function stopDetails() {
  try{const stops=store()?.getFlag(ID,"stops");return plain(stops)?stops:{};}catch{return {};}
}
// Whether an id names a valid GM-only store (a new encounter keeps only one).
export const isValidStore=id=>Boolean(id&&validStore(id));
// After a discard over a missing store: the next hit makes a new one.
export function forgetMissingStore(state) {
  try{store();}catch{state.hitStore=null;}
}
// Whether the store holds a record for this key (a gone target's hit may then
// be partly applied). A missing store stops the hit for the GM.
export function hasHitRecord(key) {
  const entry=store();
  return Boolean(entry)&&entry.getFlag(ID,"hits")[key]!==undefined;
}
