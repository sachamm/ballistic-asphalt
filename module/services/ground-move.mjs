// SPDX-License-Identifier: GPL-3.0-only
// The two document writes of an ordinary ground move (issue #98). The vehicle's
// turn state and its counter are separate documents and cannot be saved in one
// update, so each write is judged by reading the saved value back: an update
// can resolve without saving anything (a hook cancelled it), save something
// other than requested, or save and still reject.
import {confirmedWrite,sameSnapshot} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {failureText} from "./gm-notice.mjs";

// Both comparisons are exact, and rest on what is saved verbatim:
// - the counter patch is already what the Token document saves (whole pixels,
//   rotation in [0,360)): the move plan cleans it and verifyTokenPosition
//   checks it against the installed fields before any write. A saved position
//   that differs at all was changed by something else.
// - system.turnState is a plain ObjectField (data-models/records.mjs): no
//   defaults are filled and no value is cast, so it reads back as written.
// Saved values as plain data, without undefined keys.
const facts=value=>JSON.parse(JSON.stringify(value??null));
// A caught failure's own text reaches only the executing GM's error notice;
// the chat card says the GM has it (see gm-notice.mjs).
const UNSAVED="the update was not saved as requested";
const stop=(failure,build,marks={})=>Object.assign(new Error(build(failure==null?UNSAVED:failureText(failure))),{publicMessage:build(failure==null?UNSAVED:"the GM has the reason")},marks);

// The turn state is written and confirmed first, then the counter moves, and
// the counter's saved position decides the outcome:
// - at the intended position: the move is saved
// - still at the original position: the previous turn state is restored and
//   confirmed, so nothing is spent and the move can be made again
// - anywhere else: the turn state keeps the whole move, so a second attempt is
//   not granted extra movement, and the error is marked `adjusted` for the GM
//   to reconcile the counter
// A turn state saved other than requested is put back before anything moves.
// Nothing is replayed: a failure either leaves the vehicle as it was or says
// what is saved. An error marked `partial` or `adjusted` left something saved.
// An on-foot step (issue #35) is judged the same way. Its counter patch is not cleaned beforehand, so it passes samePosition, which allows for the
// Token's whole-pixel rounding, and where, which words its positions; subject names the mover in the texts.
export async function moveOnGround({name,readTurn,turnState,saveTurn,restoreTurn,moveToken,readToken,original,intended,subject="vehicle",samePosition=sameSnapshot,where=at=>`x ${at.x}, y ${at.y}, rotation ${at.rotation}`}) {
  const prior=facts(readTurn()),wanted=facts(turnState);
  const restored=async()=>{
    if(sameFacts(facts(readTurn()),prior))return true;
    try{await restoreTurn();}catch(error){console.warn("ballistic-asphalt | move turn state restore failed",error);}
    return sameFacts(facts(readTurn()),prior);
  };
  const turn=await confirmedWrite(saveTurn,()=>sameFacts(facts(readTurn()),wanted));
  if(!turn.saved) {
    if(!await restored())throw stop(turn.error,reason=>`${name}: the move's turn state was saved other than requested (${reason}) and could not be put back; the counter was not moved. Do not repeat the move: the GM reviews this ${subject}'s movement this phase first.`,{partial:true});
    throw stop(turn.error,reason=>`${name}: the move was not saved (${reason}); nothing was spent and the counter was not moved. Try the move again.`);
  }
  if(turn.error)console.warn("ballistic-asphalt | move turn state saved with an error",turn.error);
  let failure=null;
  try{await moveToken();}catch(error){failure=error??new Error("unknown error");}
  const at=readToken();
  if(samePosition(at,intended)) {
    if(failure)console.warn("ballistic-asphalt | counter moved with an error",failure);
    return;
  }
  if(!samePosition(at,original))throw stop(failure,reason=>`${name}: the counter was saved at ${where(at)} instead of ${where(intended)} (${reason}). The whole move is spent and no road effect along it was resolved. Do not repeat the move: the GM reconciles the counter's position first.`,{adjusted:true});
  if(!await restored())throw stop(failure,reason=>`${name}: the counter did not move (${reason}), and the movement spent could not be put back. Do not repeat the move: the GM reviews this ${subject}'s movement this phase first.`,{partial:true});
  throw stop(failure,reason=>`${name}: the counter did not move (${reason}); nothing was spent. Try the move again.`);
}

// Poses in tabletop inches, for moves whose counter patch is not cleaned to whole pixels beforehand (#35): the same position within the Token's
// pixel rounding, and the same heading.
export const nearPose=tolerance=>(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<=tolerance&&Math.abs((((a.rotation??0)-(b.rotation??0))%360+540)%360-180)<=1e-6;
const thousandth=value=>Math.round(value*1000)/1000;
export const poseText=at=>`${thousandth(at.x)} in, ${thousandth(at.y)} in, heading ${thousandth(at.rotation??0)}`;

// A forced move whose record depends on effects resolved after it (crash movement on the ground, #35). Only the counter is judged here, and before
// anything else is written: unless it is saved where intended, nothing of the move is applied and `pending` (what is being resolved) stays pending.
// An error marked `adjusted` left the counter somewhere else for the GM to put right.
export async function moveCounter({name,pending,moveToken,readToken,original,intended,samePosition=sameSnapshot,where=at=>`x ${at.x}, y ${at.y}, rotation ${at.rotation}`}) {
  let failure=null;
  try{await moveToken();}catch(error){failure=error??new Error("unknown error");}
  const at=readToken();
  if(samePosition(at,intended)) {
    if(failure)console.warn("ballistic-asphalt | counter moved with an error",failure);
    return;
  }
  if(samePosition(at,original))throw stop(failure,reason=>`${name}: the counter did not move (${reason}); nothing else was applied and ${pending} is still pending. Resolve it again.`);
  throw stop(failure,reason=>`${name}: the counter was saved at ${where(at)} instead of ${where(intended)} (${reason}). Nothing else was applied and ${pending} is still pending. Do not resolve it again yet: it would be worked out afresh from where the counter stands, so the GM first puts the counter back at ${where(original)}.`,{adjusted:true});
}
