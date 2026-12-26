// SPDX-License-Identifier: GPL-3.0-only
// The GM's records of timed personal actions (issue #15): a reload, a grenade's timer, a medical kit or radio, backpack
// access and a grenade from cargo. A world setting, which only GMs can write, holds each action; the character's
// `personalOperation` is a copy for display and for the checks that they are busy. Editing, forging or clearing the copy
// can't start, speed up, change, finish or cancel anything. Moving an obstacle keeps its own records (obstacle-carrying.mjs).
import {confirmedWrite} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {tryPerson} from "./person-update.mjs";
import {failureText,gmNotice,privateFailure} from "./gm-notice.mjs";
const ID="ballistic-asphalt";
export const PERSONAL_OPERATIONS="personalOperations";
const replace=value=>new foundry.data.operators.ForcedReplacement(value),facts=value=>JSON.parse(JSON.stringify(value??null));
const UNSAVED="The GM's record of this action could not be saved";

export function registerPersonalOperations() {
  game.settings.register(ID,PERSONAL_OPERATIONS,{scope:"world",config:false,type:Object,default:{}});
}
// {encounter, entries: [{person, operation}]}; a list, because a UUID has dots. Null for a world that has none yet.
function readStore() {
  let raw;
  try{raw=game.settings.get(ID,PERSONAL_OPERATIONS);}catch(error){throw privateFailure(error,"The GM's records of personal actions could not be read");}
  return typeof raw?.encounter==="string"&&Array.isArray(raw.entries)?facts(raw):null;
}
async function writeStore(store) {
  const next=facts(store),{saved,error}=await confirmedWrite(()=>game.settings.set(ID,PERSONAL_OPERATIONS,next),()=>sameFacts(readStore(),next));
  if(!saved)throw error?privateFailure(error,UNSAVED):new Error(UNSAVED);
}
const entriesOf=state=>{const store=readStore();return store&&store.encounter===state.id?store.entries:[];};
// The character's copy of an action kept here (an obstacle's is not).
const shown=person=>{const copy=person?.system.personalOperation;return copy?.encounter&&copy.kind!=="obstacleCarry"?copy:null;};

/** The action the GM's record has for this person in this encounter, or null. */
export const heldOperation=(person,state)=>entriesOf(state).find(entry=>entry.person===person?.uuid)?.operation??null;
/** The people with a record in this encounter, by UUID. */
export const heldPeople=state=>entriesOf(state).map(entry=>entry.person);

/** A new encounter starts with no actions; the last one's are dropped. */
export const resetOperations=state=>writeStore({encounter:state.id,entries:[]});
/**
 * An encounter started before these records existed has its actions only on the characters: they are taken over as they
 * are, once. Every later copy without a record means nothing.
 */
export async function adoptOperations(state,people) {
  if(!state.active||!state.id||readStore()?.encounter===state.id)return;
  const entries=[];
  for(const person of await people()) {
    const copy=shown(person);
    if(copy?.encounter===state.id&&!entries.some(entry=>entry.person===person.uuid))entries.push({person:person.uuid,operation:facts(copy)});
  }
  await writeStore({encounter:state.id,entries});
}

/** What starting an action changes on these people, to take back if the GM's record can't be saved. */
export const beforeOperation=people=>people.map(person=>({person,lastFired:person.system.lastFired??"",pace:person.system.pedestrian?.pace}));
/**
 * Records an action that the people's own copies already show. Until this is saved nothing has started: the copies are
 * taken back, and one that stays is cleared at the next phase end.
 */
export async function holdOperation(before,operation,state) {
  const people=before.map(entry=>entry.person.uuid);
  try{await writeStore({encounter:state.id,entries:[...entriesOf(state).filter(entry=>!people.includes(entry.person)),...people.map(person=>({person,operation}))]});}
  catch(error) {
    const stuck=[];
    for(const {person,lastFired,pace} of before) {
      const unsaved=await tryPerson(person,{"system.personalOperation":replace({}),"system.lastFired":lastFired,...(pace===undefined?{}:{"system.pedestrian.pace":pace})},()=>!shown(person)&&(person.system.lastFired??"")===lastFired);
      if(unsaved)stuck.push(person.name);
    }
    const text=`${UNSAVED}; ${stuck.length?`the action did not start, but ${stuck.join(" and ")} still shows it until the next phase end and has used this turn's firing action`:"nothing changed"}.`;
    throw Object.assign(new Error(`${text} (${failureText(error)})`,{cause:error}),{publicMessage:text});
  }
}

/** A new encounter: takes an unfinished action off the character. Nothing it would have done is applied. */
export const clearCopy=async person=>shown(person)?tryPerson(person,{"system.personalOperation":replace({})},()=>!shown(person)):"";

/** Puts back a person's copy that was edited or cleared while their action is under way. */
export async function restoreCopy(person,state) {
  const operation=person?.type==="driver"?heldOperation(person,state):null;
  if(!operation||sameFacts(facts(person.system.personalOperation),operation))return;
  const unsaved=await tryPerson(person,{"system.personalOperation":replace(facts(operation))},()=>sameFacts(facts(person.system.personalOperation),operation));
  if(unsaved)throw new Error(`${person.name} has an unfinished personal action, and their record of it ${unsaved}. Try again.`);
}

/** The same for everyone with an action, before any command: a vehicle's crew too. One that can't be put back is told to the GM. */
export async function restoreCopies(state) {
  for(const uuid of heldPeople(state))try{await restoreCopy(await fromUuid(uuid),state);}catch(error){gmNotice(failureText(error));}
}

/**
 * Phase end for one person. `finish(operation)` does the work and gives its report, or {pending} when nothing was saved
 * and it should be tried again. The record is taken out first, so an action never runs twice, and put back if pending.
 */
export async function runOperation(person,state,due,finish) {
  const entries=entriesOf(state),operation=entries.find(entry=>entry.person===person.uuid)?.operation;
  if(!operation) {
    if(!shown(person))return "";
    const unsaved=await clearCopy(person);
    return `${person.name}: a personal action with no GM record ${unsaved||"was cleared"}.`;
  }
  if(!due(operation)){await restoreCopy(person,state).catch(error=>gmNotice(failureText(error)));return "";}
  // A helper's part belongs to the reloader's action and ends with it, or here if the reloader is gone.
  const helping=operation.owner!==person.uuid;
  if(helping&&entries.some(entry=>entry.person===operation.owner)&&await Promise.resolve().then(()=>fromUuid(operation.owner)).catch(()=>null))return "";
  const own=entries.filter(entry=>entry.person===person.uuid||entry.operation.owner===operation.owner);
  try{await writeStore({encounter:state.id,entries:entries.filter(entry=>!own.some(({person:uuid})=>uuid===entry.person))});}
  catch(error){gmNotice(failureText(error));return `${person.name}: the end of a personal action could not be recorded (the GM has the reason); it stays pending and is tried again at the next phase end.`;}
  const result=helping?await clearCopy(person).then(unsaved=>`${person.name}: helping with a reload ended, since the reloader is gone${unsaved?`; their record of it ${unsaved} and is cleared at the next phase end`:""}.`):await finish(operation);
  if(typeof result?.pending!=="string")return result??"";
  try{await writeStore({encounter:state.id,entries:[...entriesOf(state),...own]});return result.pending;}
  catch(error){gmNotice(`${person.name}: ${failureText(error)}`);return `${person.name}: a personal action could not be finished or kept pending; it is cancelled, and the GM checks their equipment.`;}
}
