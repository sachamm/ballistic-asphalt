// SPDX-License-Identifier: GPL-3.0-only

// Presentation state for the practice-duel dialog. The request posts one GM
// command that creates records, so a second activation while the first is in
// flight would create a duplicate arena. The state lives on the application
// rather than the DOM so a rerender cannot clear the guard.
const states=new WeakMap();
const SENDING="Sending the practice request to the GM client.";
const SENT="Practice request sent. The result appears in chat.";
const FALLBACK="The practice request could not be sent.";

export function practiceRequestState(app) {
  let state=states.get(app);
  if(!state){state={pending:false,sent:false,status:"",error:""};states.set(app,state);}
  return state;
}

// Mirror the state into an already rendered dialog without a rerender, which
// would otherwise replace the focused button.
export function applyPracticeRequestState(root,state) {
  if(!root)return;
  const section=root.querySelector("[data-practice-setup]"),button=root.querySelector('[data-action="create"]');
  const status=root.querySelector("[data-practice-status]"),error=root.querySelector("[data-practice-error]");
  const locked=state.pending||state.sent;
  if(section){if(state.pending)section.setAttribute("aria-busy","true");else section.removeAttribute("aria-busy");}
  if(button)button.disabled=locked;
  if(status)status.textContent=state.status;
  if(error)error.textContent=state.error;
}

// Return focus to the retry button unless the user already moved to an
// unrelated control while the request was pending.
function focusRetry(root) {
  const button=root?.querySelector('[data-action="create"]');
  if(!button||button.isConnected===false||button.disabled)return;
  const doc=root.ownerDocument,active=doc?.activeElement;
  if(active&&active!==doc.body&&active!==button&&!root.contains(active))return;
  button.focus();
}

// Returns true only when this call sent the request. A failed send leaves the
// dialog open with a persistent alert and returns focus to the retry button.
// Once a request was sent, a later close failure must not reopen the button:
// retrying would post a second practice command.
export async function runPracticeRequest(app,request) {
  const state=practiceRequestState(app);
  if(state.pending||state.sent)return false;
  Object.assign(state,{pending:true,status:SENDING,error:""});
  applyPracticeRequestState(app.element,state);
  try{await request();}
  catch(error){
    const message=typeof error?.message==="string"&&error.message.trim()?error.message.trim():FALLBACK;
    if(app.rendered===false){states.delete(app);return false;}
    Object.assign(state,{pending:false,status:"",error:message});
    applyPracticeRequestState(app.element,state);
    focusRetry(app.element);
    return false;
  }
  Object.assign(state,{pending:false,sent:true,status:SENT,error:""});
  applyPracticeRequestState(app.element,state);
  if(app.rendered===false){states.delete(app);return true;}
  try{await app.close();}catch{/* The request already went out; keep the dialog locked and reporting it. */}
  return true;
}

// A closed dialog starts fresh the next time it opens, so a deliberate second
// practice duel stays possible. A request still in flight keeps its guard.
export function resetPracticeRequestState(app) {
  if(!states.get(app)?.pending)states.delete(app);
}
