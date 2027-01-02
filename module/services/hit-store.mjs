// SPDX-License-Identifier: GPL-3.0-only
// The GM-only hit store: a flag on a hidden journal entry (default ownership none). That hides it from view; it is not a security boundary, since Foundry v14 sends every world document to every user. The encounter keeps only its id (hitStore); it holds the queue head's record alone, {hitId, actor, steps, inputs?, rolls?}, and writes go through a FIFO semaphore local to the resolving GM's client.
import {packKeys,unpackKeys} from "./flag-keys.mjs";
import {readEncounter,mutateEncounter} from "./encounter-store.mjs";
import {isText,plain,pendingHitKey,RECONCILE,sameFacts} from "./component-hits.mjs";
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
// The store the encounter names; null before one is made. One gone, player-readable or without records stops every hit that needs it, so a lost record never reads as not started.
const validStore=id=>{const entry=game.journal?.get(id);return entry&&gmOnly(entry)&&entry.getFlag(ID,"hitStore")===true&&plain(entry.getFlag(ID,"hits"))?entry:null;};
function store() {
  const id=readEncounter().hitStore;
  if(id===undefined||id===null)return null;
  const entry=validStore(id);
  if(!entry)throw missing();
  return entry;
}
// A step's plan is keyed by the paths it writes ("system.armor.front.value"), so record keys are escaped on the way in and
// restored on the way out (flag-keys.mjs); a retry then reads the plan it saved, not a nested copy of it.
// The saved records as the rest of this module reads them.
const hitsOf=entry=>unpackKeys(entry.getFlag(ID,"hits"));
async function write(entry,hits) {
  const result=await entry.update({[`flags.${ID}.hits`]:new foundry.data.operators.ForcedReplacement(packKeys(hits))});
  if(result===undefined)throw new Error("The hit store's update was cancelled (a hook or the server refused it); nothing was applied. The hit stays pending: advance again to retry, or discard the hit.");
}
const malformed=()=>new Error("The hit store's record for this hit is malformed; nothing was applied. The hit stays pending for GM review (discard the hit).");

// Makes and names the store when none is (or the named one is lost with no hit queued); true when it did. An advance runs it before any effect and rereads the encounter.
export const ensureHitStore=()=>serial(async()=>{
  // A lost store is replaced when no queued hit has started (hitStarted names the head only once its first effect may land).
  try{if(store())return false;}catch(error){const now=readEncounter();let head=null;try{head=now.pending?.length?pendingHitKey(now):null;}catch{throw error;}if(head&&now.hitStarted===head)throw error;}
  const encounterId=readEncounter().id;
  const entry=await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[ID]:{hitStore:true,hits:{}}}});
  if(!entry)throw new Error("The GM-only hit store could not be made (its creation was cancelled); nothing was applied.");
  // Named only in the same encounter, never over a valid store another GM session named meanwhile.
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
// The queue head's record, made with a new hitId and a random token per foreseeable step, saved when it has none.
const token=()=>foundry.utils.randomID(16);
// A write for a hit no longer at the queue head changes nothing.
const headOf=state=>state.active&&state.pending?.length?pendingHitKey(state):null;
function assertHead(key) {
  if(headOf(readEncounter())!==key)throw new Error("This hit is no longer the queue head; nothing was applied. Refresh and advance again.");
}
// hit: the queued hit itself, kept in the record so a retry of a hit since changed (amount, target, any damage field) stops.
export const hitRecord=(key,actorUuid,steps=[],hit=null)=>serial(async()=>{
  assertHead(key);
  const entry=store();
  if(!entry)throw missing();
  const found=hitsOf(entry)[key];
  // A head marked started (hitStarted) whose record is gone may be partly applied: a new record would hide its markers.
  if(found===undefined&&readEncounter().hitStarted===key)throw new Error(`The record of hit ${key}, which had started, is missing from the GM-only hit store; nothing was applied. Check what the hit already applied. ${RECONCILE}`);
  if(found!==undefined) {
    if(!plain(found)||!isText(found.hitId)||!found.hitId||found.actor!==actorUuid||!plain(found.steps)||!Object.values(found.steps).every(value=>isText(value)&&value)||(found.results!==undefined&&!plain(found.results)))throw malformed();
    // A missing original token would hide a saved marker, so the record is malformed (crew injuries and tire corners may be added later).
    if(steps.some(step=>!/^(injury|tireHazard)-/.test(step)&&!found.steps[step]))throw malformed();
    if(!sameFacts(found.hit,hit))throw new Error(`Hit ${key} changed since its record was made (its amount, target or another damage field); nothing more was applied. ${RECONCILE}`);
    return structuredClone(found);
  }
  const record={hitId:token(),actor:actorUuid,hit:structuredClone(hit),steps:Object.fromEntries(steps.map(step=>[step,token()]))};
  await write(entry,{[key]:record});
  return record;
});
// Gives an unforeseen step its token and, with result, keeps what it worked out in the record before it writes, so a retry never reads it from an editable marker.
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
// Saves the queue head's record whole; one that would replace or drop a saved plan, or names another hit id, is refused.
export const saveHitRecord=(key,record)=>serial(async()=>{
  assertHead(key);
  const entry=store();
  if(!entry)throw missing();
  const found=hitsOf(entry)[key];
  if(plain(found)&&(found.hitId!==record.hitId||((found.inputs!==undefined||found.rolls!==undefined)&&(!sameFacts(found.inputs,record.inputs)||!sameFacts(found.rolls,record.rolls)))))throw new Error("Another attempt already saved this hit's damage plan; nothing was applied. Advance again to apply it from that plan.");
  await write(entry,{[key]:structuredClone(record)});
});
// Clears the store once its hits have left the queue, keeping the current head's record; a record left by a failed write names an unused key and goes with the next write.
export const clearHitRecords=()=>serial(async()=>{
  let entry;
  try{entry=store();}catch{return;}
  if(!entry)return;
  const now=readEncounter(),hits=hitsOf(entry);let head=null;
  try{if(now.pending?.length)head=pendingHitKey(now);}catch{}
  const kept=head&&hits[head]!==undefined?{[head]:hits[head]}:{};
  if(Object.keys(hits).length!==Object.keys(kept).length)await write(entry,kept);
  // A settled hit's stop reason leaves with its record.
  const stops=entry.getFlag(ID,"stops");
  if(plain(stops)&&Object.keys(stops).some(key=>key!==head))await entry.update({[`flags.${ID}.stops`]:new foundry.data.operators.ForcedReplacement(head&&isText(stops[head])?{[head]:stops[head]}:{})});
});
// Keeps a stopped head's details (which may name crew, damage or concealed equipment) for the GM; best effort. True when saved; false with no GM-only store or a failed write.
export const saveStopDetail=(key,text)=>serial(async()=>{
  // A delayed failure of an earlier hit never replaces the current head's detail.
  let head=null;try{head=headOf(readEncounter());}catch{}
  if(head!==key)return false;
  const entry=store();
  if(!entry)return false;
  // An identical detail already stored is stored (its write would change nothing).
  const stops=entry.getFlag(ID,"stops");if(plain(stops)&&Object.keys(stops).length===1&&stops[key]===text)return true;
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
// Whether the store holds a record for this key (a gone target's hit may be partly applied); a missing store stops the hit.
export function hasHitRecord(key) {
  const entry=store();
  return Boolean(entry)&&entry.getFlag(ID,"hits")[key]!==undefined;
}

// GM-only secret speed choices for Deluxe 1985 start-of-turn simultaneous reveal (pp. 8-9, #1029).
// Stored on the hidden GM-only journal entry so shared encounter state holds only boolean locked markers.
const secretSpeedsOf=entry=>{
  const raw=entry.getFlag(ID,"secretSpeeds");
  return plain(raw)?unpackKeys(raw):{};
};
async function writeSecretSpeeds(entry,records) {
  const result=await entry.update({[`flags.${ID}.secretSpeeds`]:new foundry.data.operators.ForcedReplacement(packKeys(records))});
  if(result===undefined)throw new Error("The GM-only speed store update was cancelled; nothing was saved.");
}
export const saveSecretSpeed=(turnKey,actorUuid,choice)=>serial(async()=>{
  if(!store()) {
    const encounterId=readEncounter().id;
    const created=await JournalEntry.create({name:"Ballistic Asphalt hit progress (GM only)",ownership:{default:NONE},flags:{[ID]:{hitStore:true,hits:{},secretSpeeds:{}}}});
    if(!created)throw new Error("The GM-only store could not be made (its creation was cancelled); nothing was saved.");
    let bound=false;
    try{await mutateEncounter(draft=>{if(draft.id!==encounterId||(draft.hitStore&&draft.hitStore!==created.id&&validStore(draft.hitStore)))return;draft.hitStore=created.id;bound=true;});}
    catch(error){let named=false;try{named=readEncounter().hitStore===created.id;}catch{}if(!named)await Promise.resolve(created.delete?.()).catch(()=>{});throw error;}
    if(!bound){await Promise.resolve(created.delete?.()).catch(()=>{});if(readEncounter().id!==encounterId)throw new Error("The encounter changed while saving the speed choice; try again.");}
  }
  const entry=store();
  if(!entry)throw missing();
  const all=secretSpeedsOf(entry);
  const forTurn=plain(all[turnKey])?{...all[turnKey]}:{};
  forTurn[actorUuid]=structuredClone(choice);
  await writeSecretSpeeds(entry,{...all,[turnKey]:forTurn});
});
export const readSecretSpeeds=turnKey=>serial(async()=>{
  const entry=store();
  if(!entry)return {};
  const all=secretSpeedsOf(entry);
  return plain(all[turnKey])?structuredClone(all[turnKey]):{};
});
export const clearSecretSpeeds=(turnKey,uuids=null)=>serial(async()=>{
  const entry=store();
  if(!entry)return;
  const all=secretSpeedsOf(entry);
  if(!plain(all[turnKey]))return;
  if(uuids===null) {
    const next={...all};
    delete next[turnKey];
    await writeSecretSpeeds(entry,next);
    return;
  }
  const forTurn={...all[turnKey]};
  for(const uuid of uuids)delete forTurn[uuid];
  const next={...all};
  if(Object.keys(forTurn).length)next[turnKey]=forTurn;else delete next[turnKey];
  await writeSecretSpeeds(entry,next);
});
