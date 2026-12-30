// SPDX-License-Identifier: GPL-3.0-only

// Presentation state for the practice-duel dialog. The request posts one GM
// command that creates records, so a second activation while the first is in
// flight would create a duplicate arena. The state lives on the application
// rather than the DOM so a rerender cannot clear the guard. Each settings-menu
// click may construct a new dialog, so one module-level flag also stops a
// second dialog from sending while another request is still in flight.
const states=new WeakMap();
let inFlight=false;
const SENDING="Sending the practice request to the GM client.";
const SENT="Practice request sent. The result appears in chat.";
const FALLBACK="The practice request could not be sent.";
const ELSEWHERE="A practice request is already being sent. Wait for it to finish.";

export function practiceRequestState(app) {
  let state=states.get(app);
  if(!state){state={pending:false,sent:false,status:"",error:""};states.set(app,state);}
  return state;
}

// Mirror the state into an already rendered dialog without a rerender, which
// would otherwise replace the focused button. aria-busy marks only the controls
// wrapper: live regions inside a busy subtree may not be announced.
export function applyPracticeRequestState(root,state) {
  if(!root)return;
  const busy=root.querySelector("[data-practice-busy]"),button=root.querySelector('[data-action="create"]');
  const status=root.querySelector("[data-practice-status]"),error=root.querySelector("[data-practice-error]");
  const locked=state.pending||state.sent;
  if(busy){if(state.pending)busy.setAttribute("aria-busy","true");else busy.removeAttribute("aria-busy");}
  for(const selector of ['[data-input="practiceFirst"]','[data-input="practiceSecond"]','[data-input="practiceFirstOwner"]','[data-input="practiceSecondOwner"]']) {
    const select=root.querySelector(selector);
    if(select)select.disabled=locked;
  }
  if(button) {
    // A disabled button loses keyboard focus to the page, where Foundry takes
    // Tab for the canvas while a scene is on view. Hold focus on the status
    // line, inside the window, until the request settles (#186).
    const held=locked&&!button.disabled&&root.ownerDocument?.activeElement===button;
    button.disabled=locked;
    if(held&&status){status.tabIndex=-1;status.focus?.({preventScroll:true});}
  }
  if(status)status.textContent=state.status;
  if(error)error.textContent=state.error;
}

// Return focus to the retry button unless the user already moved to an
// unrelated control while the request was pending.
function focusRetry(root) {
  const button=root?.querySelector('[data-action="create"]');
  if(!button||button.isConnected===false||button.disabled)return;
  const doc=root.ownerDocument,active=doc?.activeElement;
  if(active&&active!==doc.body&&active!==doc.documentElement&&active!==button&&!root.contains(active))return;
  button.focus();
}

// A dialog replaced by a newer instance with the same id stays "rendered" but
// its element is detached, so it is treated like a closed one.
const mounted=app=>app.rendered!==false&&Boolean(app.element)&&app.element.isConnected!==false;

// Returns true only when this call sent the request. A failed send leaves the
// dialog open with a persistent alert and returns focus to the retry button.
// Once a request was sent, a later close failure must not reopen the button:
// retrying would post a second practice command. A failure that arrives after
// the dialog closed goes to notify, since no alert remains to show it.
export async function runPracticeRequest(app,request,{notify,keepOpen=false}={}) {
  const state=practiceRequestState(app);
  if(state.pending||state.sent)return false;
  if(inFlight){Object.assign(state,{status:ELSEWHERE,error:""});applyPracticeRequestState(app.element,state);return false;}
  inFlight=true;
  Object.assign(state,{pending:true,status:SENDING,error:""});
  applyPracticeRequestState(app.element,state);
  let answer;
  try{answer=await request();}
  catch(error){
    inFlight=false;
    const message=typeof error?.message==="string"&&error.message.trim()?error.message.trim():FALLBACK;
    if(!mounted(app)){states.delete(app);try{notify?.(message);}catch{/* Reporting must not mask the original failure. */}return false;}
    Object.assign(state,{pending:false,status:"",error:message});
    applyPracticeRequestState(app.element,state);
    focusRetry(app.element);
    return false;
  }
  inFlight=false;
  // A window that stays open shows the answer and may send its next request.
  if(keepOpen){
    if(!mounted(app)){states.delete(app);return true;}
    Object.assign(state,{pending:false,status:String(answer??""),error:""});
    applyPracticeRequestState(app.element,state);
    focusRetry(app.element);
    return true;
  }
  Object.assign(state,{pending:false,sent:true,status:SENT,error:""});
  applyPracticeRequestState(app.element,state);
  if(!mounted(app)){states.delete(app);return true;}
  try{await app.close();}catch{/* The request already went out; keep the dialog locked and reporting it. */}
  return true;
}

// A closed dialog starts fresh the next time it opens, so a deliberate second
// practice duel stays possible. A request still in flight keeps its guard.
export function resetPracticeRequestState(app) {
  if(!states.get(app)?.pending)states.delete(app);
}
