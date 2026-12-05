// SPDX-License-Identifier: GPL-3.0-only
// Read-only local selection. Caller must establish administrative choice origin.
import {decodeUserStore,viewUserStore} from "../data-models/campaign-user-store.mjs";
import {createPausedStoreCapture} from "./paused-store-capture.mjs";
const selections=new WeakMap();
export class UserStoreSelectionRejection extends Error {
  constructor(code,message,field=null){super(message);this.code=code;this.field=field;}
}
const fail=(code,message,field=null)=>{throw new UserStoreSelectionRejection(code,message,field);};
const {capture,equalDependencies}=createPausedStoreCapture({flag:"campaignUserStoreCandidate",decode:decodeUserStore,view:viewUserStore,entries:store=>store.entries,fail,errorPrefix:"user-selection"});
export function selectPausedUserStore(choice) {
  const {selection,snapshot}=capture(choice);selections.set(selection,snapshot);return selection;
}
export function assertUserStoreSelectionCurrent(selection) {
  const previous=selections.get(selection);if(!previous)fail("user-selection-token","Only the locally retained original selection can be checked.");
  let next;try{next=capture(previous.choice).snapshot;}catch{fail("user-selection-stale","The selected store context or records are no longer supported; select again.");}
  if(previous.text!==next.text||!equalDependencies(previous,next))fail("user-selection-stale","An observed selection dependency changed; select again.");return selection;
}
// Expected readset advancement only: this cannot authenticate who wrote bytes.
export function advanceUserStoreSelection(selection,expectedText) {
  const previous=selections.get(selection);if(!previous)fail("user-selection-token","Only the locally retained original selection can be advanced.");
  let next;try{next=capture(previous.choice);}catch{fail("user-selection-stale","The selected store context or records are no longer supported.");}
  if(typeof expectedText!=="string"||next.snapshot.text!==expectedText||!equalDependencies(previous,next.snapshot))fail("user-selection-stale","The expected text or another selected dependency differs.");
  selections.set(next.selection,next.snapshot);return next.selection;
}
