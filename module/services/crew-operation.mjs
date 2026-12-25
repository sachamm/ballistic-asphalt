// SPDX-License-Identifier: GPL-3.0-only
// A timed crew operation (raising a turret, moving a wheelguard pair) saves two documents: the mechanism's operation (an Item) and the crew
// member's action for the turn (an Actor). Each write is judged by reading it back, as a ground move is (#98, #35): the mechanism first, and
// if the action then cannot be recorded the operation is cancelled again, so the request either starts whole or leaves both as they were.
// Nothing is replayed. An error marked `partial` left the operation started without the action recorded.
import {confirmedWrite} from "./evening-out.mjs";
import {reasonedError,gmNotice,failureText} from "./gm-notice.mjs";

const UNSAVED="the update was not saved as requested";
const stop=(failure,text,marks={})=>Object.assign(failure?reasonedError(failure,text):new Error(text(UNSAVED)),marks);
// name: the mechanism, for the texts. start/started: write the operation and read whether it is saved. cancel/idle: clear it and read that it is clear.
// spend/spent: record the crew member's action and read whether it is saved.
export async function startCrewOperation({name,start,started,cancel,idle,spend,spent}) {
  const begun=await confirmedWrite(start,started);
  if(!begun.saved)throw stop(begun.error,reason=>`${name}: the operation was not started (${reason}); nothing changed and no action was spent. Try again.`);
  if(begun.error)console.warn("ballistic-asphalt | crew operation started with an error",begun.error);
  const acted=await confirmedWrite(spend,spent);
  if(acted.saved) {
    if(acted.error)console.warn("ballistic-asphalt | crew action recorded with an error",acted.error);
    return;
  }
  const undone=await confirmedWrite(cancel,idle);
  if(undone.error)console.warn("ballistic-asphalt | crew operation cancel failed",undone.error);
  if(undone.saved)throw stop(acted.error,reason=>`${name}: the crew member's action could not be recorded (${reason}), so the operation was cancelled; nothing changed. Try again.`);
  throw stop(acted.error,reason=>`${name}: the operation started, but the crew member's action could not be recorded (${reason}) and the operation could not be cancelled. Do not repeat it: the GM reviews the mechanism and this crew member's action this turn.`,{partial:true});
}

// One write that completes or sets up a mechanism, judged by reading it back. Returns "" when saved; otherwise a public sentence fragment
// ("could not be saved (the GM has the reason)"), with the failure's own text sent to the GM's notice.
export async function mechanismWrite(name,write,saved) {
  const result=await confirmedWrite(write,saved);
  if(result.saved) {
    if(result.error)console.warn("ballistic-asphalt | mechanism saved with an error",result.error);
    return "";
  }
  if(result.error)gmNotice(`${name}: its update failed (${failureText(result.error)}).`);
  return result.error?"could not be saved (the GM has the reason)":"could not be saved (its update was refused)";
}
