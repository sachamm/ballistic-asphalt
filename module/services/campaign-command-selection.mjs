// SPDX-License-Identifier: GPL-3.0-only
// Unregistered read-only selection. Administrative choice origin is a caller duty.
import {createPausedStoreCapture} from "./paused-store-capture.mjs";
import {decodeCommandStoreData,storeContext} from "../data-models/campaign-command-store.mjs";
import {admitCommandStore} from "./campaign-command-store.mjs";
import {viewUserStore} from "../data-models/campaign-user-store.mjs";
const selections=new WeakMap();
export class CommandStoreSelectionRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new CommandStoreSelectionRejection(code,message,field);};
const {capture,equalDependencies}=createPausedStoreCapture({flag:"campaignCommandStoreCandidate",decode:decodeCommandStoreData,view:(data,context)=>viewUserStore(data.store,context),entries:data=>data.store.entries,fail,errorPrefix:"command-selection"});
export async function selectPausedCommandStore(declaredChoice){
  // Native relationships, strict choice and full data are captured synchronously.
  const previous=capture(declaredChoice),verified=await admitCommandStore(previous.selection.store,storeContext(previous.selection.store.store));
  let next;try{next=capture(previous.snapshot.choice).snapshot;}catch{fail("command-selection-stale","The selected context changed while request digests were verified.");}
  if(previous.snapshot.text!==next.text||!equalDependencies(previous.snapshot,next))fail("command-selection-stale","A used selection dependency changed while verifying request digests.");
  const selection=Object.freeze({...previous.selection,store:verified});selections.set(selection,previous.snapshot);return selection;
}
export function assertCommandStoreSelectionCurrent(selection){
  const previous=selections.get(selection);if(!previous)fail("command-selection-token","Only the locally retained original command-store selection can be checked.");
  let next;try{next=capture(previous.choice).snapshot;}catch{fail("command-selection-stale","The selected command-store context or records are no longer supported.");}
  if(previous.text!==next.text||!equalDependencies(previous,next))fail("command-selection-stale","A used command-store selection dependency changed.");return selection;
}
// Expected-byte advancement only; equal current data cannot prove write causation.
export async function advanceCommandStoreSelection(selection,expectedText){
  const previous=selections.get(selection);if(!previous)fail("command-selection-token","Only the locally retained original command-store selection can advance.");
  let captured;try{captured=capture(previous.choice);}catch{fail("command-selection-stale","The expected command-store context or records are no longer supported.");}
  if(typeof expectedText!=="string"||captured.snapshot.text!==expectedText||!equalDependencies(previous,captured.snapshot))fail("command-selection-stale","The expected text or another used selection dependency differs.");
  const verified=await admitCommandStore(captured.selection.store,storeContext(captured.selection.store.store));
  let next;try{next=capture(previous.choice).snapshot;}catch{fail("command-selection-stale","The expected context changed while verifying the new request digests.");}
  if(next.text!==expectedText||!equalDependencies(captured.snapshot,next))fail("command-selection-stale","The expected text or a used dependency changed during advancement.");
  const advanced=Object.freeze({...captured.selection,store:verified});selections.set(advanced,captured.snapshot);return advanced;
}
