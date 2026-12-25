// SPDX-License-Identifier: GPL-3.0-only
// Gameplay requests a GM client left unfinished (issue #35). A request waits in a queue that lives in the resolving GM's page, so a reload, a crash or a
// lost connection strands it: its chat card would say "awaiting GM resolution" for good. When a GM's page loads, it stops each stranded request with one
// update of its card. Nothing is resumed or replayed: an interrupted request may be partly saved, and the GM reviews it (docs/architecture.md,
// "Unfinished requests"). The scan runs only at page load: a page that has just loaded holds no queue, and a GM user Foundry reports as disconnected may
// still have a live page, so nothing is concluded from a disconnection.
const ID="ballistic-asphalt";
export const STRANDED_TEXT={
  running:action=>`${action}: the GM's client stopped while it resolved this request. Part of it may have been saved, and it is not repeated automatically. Check the current records with the GM before sending it again.`,
  pending:action=>`${action}: no GM client took up this request before it reloaded or disconnected. It was not started and will not run late. Send it again if it is still wanted.`
};
// The action a card names, for its texts.
export const actionName=message=>{const action=message?.getFlag?.(ID,"command")?.action;return typeof action==="string"&&action?action:"request";};
// The kind of stranded request this is for the scanning GM page, or null to leave it alone.
// status, resolver: the card's flags (resolver is the GM user who marked it running; cards from before this change have none).
// queuedHere: this page's own queue holds it. finishedHere: a tab of this browser finished resolving it (its card may not show that here yet).
// me: the scanning user's id. primary: the scanning user is the active GM. otherGMs: ids of the other GM users connected now.
export function strandedKind({status,resolver,queuedHere,finishedHere},{me,primary,otherGMs}) {
  if(queuedHere||(status!=="running"&&status!=="pending"))return null;
  // Marked by this user, and this page has only just loaded: an earlier page load left it. Any GM closes their own.
  if(status==="running"&&resolver===me)return finishedHere?null:"running";
  if(!primary)return null;
  // A request waiting, or marked by nobody we can name, may sit in another connected GM's page.
  if(status==="pending"||typeof resolver!=="string"||!resolver)return otherGMs.length?null:status;
  // Marked by another GM: stranded once that user is gone.
  return otherGMs.includes(resolver)?null:"running";
}
// One update that closes a card as stranded; the saved document, or undefined when the update was refused.
export const closeCard=(message,kind,escape)=>message.update({content:`<div class="ballistic-asphalt"><p class="ba-error">${escape(STRANDED_TEXT[kind](actionName(message)))}</p></div>`,[`flags.${ID}.status`]:"failed",[`flags.${ID}.stranded`]:kind});
// Stops every stranded request among messages. context() is read again before each write, with no await between that read and the update.
// finished: ids a tab of this browser finished resolving, or null when that cannot be read (this user's own running cards are then left alone).
// Returns {stopped:[{id,kind}],unsaved:[id]}; unsaved are updates a hook or the server refused, or that failed.
export async function stopStrandedCommands(messages,{queued,finished,context,escape}) {
  const stopped=[],unsaved=[];
  for(const message of messages) {
    if(!message?.getFlag?.(ID,"command"))continue;
    const kind=strandedKind({status:message.getFlag(ID,"status"),resolver:message.getFlag(ID,"resolver"),queuedHere:queued.has(message.id),finishedHere:!finished||finished.has(message.id)},context());
    if(!kind)continue;
    let saved;
    try{saved=await closeCard(message,kind,escape);}
    catch(error){console.error("Ballistic Asphalt unfinished request",error);}
    (saved===undefined?unsaved:stopped).push(saved===undefined?message.id:{id:message.id,kind});
  }
  return {stopped,unsaved};
}
// What the scanning GM is told, or "" with nothing to report.
export function strandedNotice({stopped,unsaved}) {
  const interrupted=stopped.filter(entry=>entry.kind==="running").length,waiting=stopped.length-interrupted,parts=[];
  if(interrupted)parts.push(`${interrupted} gameplay request${interrupted===1?" was":"s were"} interrupted while a GM client resolved ${interrupted===1?"it":"them"} and may be partly saved: check ${interrupted===1?"its report":"their reports"} in Chat and the current records before anyone sends ${interrupted===1?"it":"them"} again.`);
  if(waiting)parts.push(`${waiting} gameplay request${waiting===1?" was":"s were"} never started and ${waiting===1?"has":"have"} been closed; ${waiting===1?"it":"they"} can be sent again.`);
  if(unsaved.length)parts.push(`${unsaved.length} unfinished request${unsaved.length===1?"":"s"} could not be marked as stopped in Chat.`);
  return parts.join(" ");
}
