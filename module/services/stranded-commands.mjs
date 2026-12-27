// SPDX-License-Identifier: GPL-3.0-only
// Gameplay requests a GM page left half-resolved (issue #35). A request runs in the resolving GM's page, so a reload or a crash in the middle of one
// strands it: part of it may be saved, and its chat card would say "awaiting GM resolution" for good. When a GM's page loads, it closes the cards that
// GM user left running, with one update each. Nothing is resumed or replayed: the GM reviews what was saved (docs/architecture.md, "Interrupted requests").
//
// Deliberately narrow. A page closes only its own user's running cards, and only as it loads, when it cannot be resolving anything itself. It
// concludes nothing about other GM users (one reported as disconnected may still have a live page) and leaves waiting requests alone (another page
// may still hold them, and one never started has saved nothing).
import {refusalCard} from "./chat-cards.mjs";

const ID="ballistic-asphalt";
export const INTERRUPTED_TEXT=action=>`${action}: the GM's client stopped while it resolved this request. Part of it may have been saved, and it is not repeated automatically. Check the current records with the GM before sending it again.`;
// Whether the loading page closes this card: marked running by this GM user, and not finished meanwhile by another tab of this browser.
// status, resolver: the card's flags (resolver is the GM user who marked it running; cards from before this change have none and are left alone).
// finishedHere: a tab of this browser finished resolving it, though this page's copy of the card may not show that yet.
export const interruptedHere=({status,resolver,finishedHere},me)=>status==="running"&&typeof me==="string"&&me!==""&&resolver===me&&!finishedHere;
// Closes every such card among messages. Each card is read immediately before its one update, with no await between.
// finished: ids a tab of this browser finished resolving, or null when that cannot be read (nothing is closed then).
// Returns {stopped:[id],unsaved:[id]}; unsaved are updates a hook or the server refused, or that failed.
export async function closeInterruptedCommands(messages,{me,finished,escape}) {
  const stopped=[],unsaved=[];
  if(!finished)return {stopped,unsaved};
  for(const message of messages) {
    const command=message?.getFlag?.(ID,"command");
    if(!command||!interruptedHere({status:message.getFlag(ID,"status"),resolver:message.getFlag(ID,"resolver"),finishedHere:finished.has(message.id)},me))continue;
    const action=typeof command.action==="string"&&command.action?command.action:"request";
    let saved;
    try{saved=await message.update({content:refusalCard(INTERRUPTED_TEXT(action),{interrupted:true,escape}),[`flags.${ID}.status`]:"failed",[`flags.${ID}.interrupted`]:true});}
    catch(error){console.error("Ballistic Asphalt interrupted request",error);}
    (saved===undefined?unsaved:stopped).push(message.id);
  }
  return {stopped,unsaved};
}
// What the GM is told, or "" with nothing to report.
export function interruptedNotice({stopped,unsaved}) {
  const count=stopped.length,parts=[];
  if(count)parts.push(`${count} gameplay request${count===1?" was":"s were"} interrupted while this GM's client resolved ${count===1?"it":"them"} and may be partly saved: check ${count===1?"its report":"their reports"} in Chat and the current records before anyone sends ${count===1?"it":"them"} again.`);
  if(unsaved.length)parts.push(`${unsaved.length} interrupted request${unsaved.length===1?"":"s"} could not be marked as stopped in Chat.`);
  return parts.join(" ");
}
