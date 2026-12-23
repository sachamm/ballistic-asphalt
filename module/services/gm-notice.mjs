// SPDX-License-Identifier: GPL-3.0-only
// Keeping failure reasons out of public reports (issues #188, #190). A report
// or chat card is shown to every player, and a caught error's text (a rejected
// document write, a failed read) can carry GM-only diagnostics. Public text
// stays generic ("the GM has the reason"); the reason goes to the executing
// (active GM's) client in this notice. A thrown error keeps its full message,
// which that client's error notice shows, and carries a generic publicMessage
// for the chat card. Foundry still sends world data to every client: this
// keeps reasons out of what the UI shows, it does not make them confidential.

// The executing (active GM's) client's notice: a reason kept out of public reports.
export const gmNotice=text=>{ui.notifications?.warn?.(text,{permanent:true});console.warn(`Ballistic Asphalt: ${text}`);};

// The text of a caught error or rejection, without a closing full stop. It
// never throws: a value that cannot be turned into text reads "unknown error".
export const failureText=failure=>{
  try {
    const message=failure instanceof Error?failure.message||String(failure):typeof failure?.message==="string"&&failure.message?failure.message:failure;
    return String(message??"unknown error").replace(/\.$/,"");
  } catch {return "unknown error";}
};

// A failed write or read's own text goes to the GM's notice; the error passed
// on names only `label` (what was not done), so the reports and messages built
// from it stay generic. The original is kept as its cause.
export function privateFailure(failure,label) {
  gmNotice(`${label}: ${failureText(failure)}.`);
  return Object.assign(new Error(`${label} (the GM has the reason)`),{cause:failure});
}

// Runs a write or read whose failure would reach a report or message: a
// failure becomes privateFailure(failure,label).
export async function privately(label,write) {
  try{return await write();}catch(error){throw privateFailure(error,label);}
}

// A thrown error whose message names a caught failure's reason: text(reason)
// builds the message, and its public message is text("the GM has the reason").
export const reasonedError=(failure,text)=>Object.assign(new Error(text(failureText(failure))),{publicMessage:text("the GM has the reason"),cause:failure});

// Applies a wrapper's added context to an error's message and, when it has
// one, its public message, so the context reaches both and the reason neither
// leaks nor is dropped; returns the error to throw. `generic`, when given, is
// the public text a failure without a public message starts from: on paths
// where the failure may be a rejected write, the card then shows the context
// but not the failure's own text. A rejection that is not an Error, or an
// Error that cannot be changed (frozen, or a read-only message), is replaced
// by a new Error with both texts, its own properties and the original as cause.
export function amendError(error,edit,generic) {
  if(!(error instanceof Error))return Object.assign(new Error(edit(failureText(error))),{publicMessage:edit(generic??"The action stopped (the GM has the reason)."),cause:error});
  const message=edit(error.message),publicMessage=typeof error.publicMessage==="string"?edit(error.publicMessage):generic?edit(generic):undefined;
  try {
    if(publicMessage!==undefined)error.publicMessage=publicMessage;
    error.message=message;
    if(error.message===message&&error.publicMessage===publicMessage)return error;
  } catch {}
  const own=Object.fromEntries(Object.entries(error).filter(([key])=>!["message","publicMessage","stack"].includes(key)));
  return Object.assign(new Error(message,{cause:error}),own,publicMessage===undefined?{}:{publicMessage});
}
