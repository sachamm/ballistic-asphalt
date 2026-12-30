// SPDX-License-Identifier: GPL-3.0-only
// What the Equipment Catalogue and the sheets it serves share on one client (UI/UX Workbench spec §6.3, #965): the locked
// target, who holds an unsaved draft of it, and the queue of installs that are saved immediately. One install per target
// is sent at a time. Each waits for the GM's answer and is sent against the version that answer names, so a broadcast
// that has not arrived yet is no conflict, while a change by anyone else stops the queue.
import {encounter,requestGmQueryResult} from "../services/gameplay.mjs";
import {actorVersion,blockingReceipt} from "../services/operation-receipts.mjs";
import {LOADOUT_LOCKED,NOT_YOUR_DRIVER} from "../services/driver-install.mjs";

const DEFAULTS={
  send:(action,uuid,payload)=>requestGmQueryResult(action,uuid,payload,{quiet:true}),
  resolve:uuid=>fromUuidSync(uuid),
  version:actorVersion,
  newId:()=>foundry.utils.randomID(20),
  // Why nothing may be installed on this record now, or "". The GM's client decides again on every request.
  refusal:actor=>!actor?"This record no longer exists.":!actor.testUserPermission(game.user,"OWNER")?NOT_YOUR_DRIVER:encounter().active?LOADOUT_LOCKED:""
};
export const DRAFT_HELD="Save or discard the unsaved draft of this record before installing equipment immediately.";
const text=(value,fallback)=>typeof value==="string"&&value?value:fallback;

/**
 * Events: "change" (detail.targetUuid) after anything here changes; "notice" (detail.targetUuid, text, tone) at most once
 * for each install that is saved and once when the queue stops.
 */
export class WorkshopCoordinator extends EventTarget {
  #deps;#targets=new Map();#targetUuid="";#hooks=[];
  constructor(deps={}){super();this.#deps={...DEFAULTS,...deps};}

  // --- Target -----------------------------------------------------------------------------------------------------------
  get targetUuid(){return this.#targetUuid;}
  lockTarget(uuid=""){if(uuid===this.#targetUuid)return;const before=this.#targetUuid;this.#targetUuid=uuid;this.#changed(before);this.#changed(uuid);}
  #state(uuid) {
    let state=this.#targets.get(uuid);
    if(!state){state={entries:[],running:false,block:null,reconciling:null,chain:null,drafts:new Set(),draftRevision:0};this.#targets.set(uuid,state);}
    return state;
  }
  #changed(targetUuid){this.dispatchEvent(new CustomEvent("change",{detail:{targetUuid}}));}
  #notice(targetUuid,message,tone){this.dispatchEvent(new CustomEvent("notice",{detail:{targetUuid,text:message,tone}}));}

  // --- Drafts -----------------------------------------------------------------------------------------------------------
  // Counts unsaved local edits and discards only. A saved install never changes it.
  activeDraftRevision(uuid){return this.#targets.get(uuid)?.draftRevision??0;}
  hasDraft(uuid){return (this.#targets.get(uuid)?.drafts.size??0)>0;}
  touchDraft(uuid,holder){const state=this.#state(uuid);state.drafts.add(holder);state.draftRevision++;this.#cancelQueued(state,DRAFT_HELD);this.#changed(uuid);}
  discardDraft(uuid,holder){const state=this.#state(uuid);if(!state.drafts.delete(holder))return;state.draftRevision++;this.#changed(uuid);}

  // --- Queue ------------------------------------------------------------------------------------------------------------
  entries(uuid){return (this.#targets.get(uuid)?.entries??[]).map(entry=>({...entry}));}
  busy(uuid){return this.#targets.get(uuid)?.running===true;}
  // The earlier change that has to be checked, finished or accepted first: this client's own unanswered or partly saved
  // request, or one that the record itself shows.
  blockOf(uuid) {
    const state=this.#targets.get(uuid);
    const known=state?.block??state?.reconciling;
    if(known)return {...known};
    if(state?.running)return null;
    const actor=this.#deps.resolve(uuid),receipt=actor?blockingReceipt(actor):null;
    return receipt?{operationId:receipt.operationId,status:"partial",text:`${actor.name}: ${receipt.label} was only partly saved.`}:null;
  }
  refusalFor(uuid){return this.hasDraft(uuid)?DRAFT_HELD:this.blockOf(uuid)?.text??this.#deps.refusal(this.#deps.resolve(uuid));}
  /**
   * Adds one install to the target's queue and resolves with its final entry. `install`: {presetKey, variant, options,
   * hostItemId, destinationId, label}. Throws, adding nothing, when nothing may be installed now.
   */
  install(uuid,{label="",targetType="driver",...install}) {
    const refusal=this.refusalFor(uuid);
    if(refusal)throw new Error(refusal);
    const state=this.#state(uuid),{promise,resolve}=Promise.withResolvers();
    const entry={operationId:this.#deps.newId(),label:label||install.presetKey,targetType,install,status:"queued",text:""};
    // Finished entries of an earlier run make way; the present run stays listed.
    if(!state.running)state.entries=[];
    state.entries.push(entry);state.settle??=new Map();state.settle.set(entry.operationId,resolve);
    this.#changed(uuid);
    if(!state.running)void this.#run(uuid,state);
    return promise;
  }
  #end(state,entry,status,message) {
    Object.assign(entry,{status,text:message});
    state.settle?.get(entry.operationId)?.({...entry});state.settle?.delete(entry.operationId);
  }
  #cancelQueued(state,reason) {
    const waiting=state.entries.filter(entry=>entry.status==="queued");
    for(const entry of waiting)this.#end(state,entry,"cancelled",reason);
    return waiting.length;
  }
  // The version to send with the first install of a run. Right after an install the record here may still be the older
  // one: then the answer's own version is the current one.
  #startVersion(uuid,state) {
    const local=this.#deps.version(this.#deps.resolve(uuid));
    if(state.chain&&!state.chain.older.has(local))state.chain=null;
    return state.chain?.version??local;
  }
  #advance(state,sent,version) {
    if(!version)return;
    const older=state.chain?.older??new Set();
    older.add(sent);older.delete(version);state.chain={version,older};
  }
  async #run(uuid,state) {
    state.running=true;
    let expected=null;
    try{
      for(let entry;(entry=state.entries.find(row=>row.status==="queued"));) {
        const refusal=this.#deps.refusal(this.#deps.resolve(uuid));
        if(refusal){this.#end(state,entry,"failed",refusal);this.#halt(uuid,state,entry);break;}
        expected??=this.#startVersion(uuid,state);
        entry.status="sending";this.#changed(uuid);
        const answer=await this.#send(uuid,entry,expected);
        // Forgotten while it was sent (access lost, record deleted): nothing here is shown or continued.
        if(this.#targets.get(uuid)!==state){this.#end(state,entry,answer.status,"");return;}
        this.#end(state,entry,answer.status,answer.text);
        if(answer.status!=="complete") {
          if(["partial","unconfirmed"].includes(answer.status))state.block={operationId:entry.operationId,status:answer.status,text:answer.text};
          // The record may have moved on: the next run reads it again.
          else state.chain=null;
          this.#halt(uuid,state,entry);break;
        }
        this.#advance(state,expected,answer.version);expected=answer.version;
        this.#notice(uuid,answer.text,"done");this.#changed(uuid);
      }
    }finally{state.running=false;this.observe(uuid);this.#changed(uuid);}
  }
  async #send(uuid,entry,baseActorVersion) {
    const {operationId,targetType,install}=entry;
    try{
      const {status,result}=await this.#deps.send("installCataloguePreset",uuid,{...install,targetActorUuid:uuid,targetType,operationId,baseActorVersion,draftRevision:this.activeDraftRevision(uuid)});
      return {status:["complete","partial","unconfirmed"].includes(status)?status:"failed",text:text(result?.text,`${entry.label}: ${status}.`),version:result?.resultingActorVersion};
    }catch(error){
      // Not the GM's answer: whether the change was made is not known.
      console.error("ballistic-asphalt | install request",error);
      return {status:"unconfirmed",text:`${entry.label}: no answer was received. The change may still have been made.`};
    }
  }
  #halt(uuid,state,entry) {
    const cancelled=this.#cancelQueued(state,"Not sent: an earlier install did not finish.");
    this.#notice(uuid,cancelled?`${entry.text} ${cancelled===1?"1 waiting install was":`${cancelled} waiting installs were`} cancelled.`:entry.text,"stopped");
  }

  /** Checks, finishes or (GM) accepts the change that blocks this target. Returns the GM's answer. */
  async reconcile(uuid,mode="check") {
    const block=this.blockOf(uuid);
    if(!block)return null;
    const state=this.#state(uuid);
    if(state.running)throw new Error("Wait for the current install to finish.");
    // A block read from the record stays one until the answer is in, though a running queue hides it otherwise.
    state.running=true;state.reconciling=block;this.#changed(uuid);
    try{
      const {status,result}=await this.#deps.send("reconcileInstall",uuid,{operationId:block.operationId,mode});
      if(this.#targets.get(uuid)!==state)return null;
      if(status==="complete"){state.block=null;state.chain=null;}
      else if(status==="partial")state.block={...block,status:"partial",text:text(result?.text,block.text)};
      this.#notice(uuid,text(result?.text,block.text),status==="complete"?"done":"stopped");
      return result;
    }finally{state.running=false;state.reconciling=null;this.#changed(uuid);}
  }

  // --- Records changing -------------------------------------------------------------------------------------------------
  // Once this client has the version an answer named, later changes are compared with the record itself again.
  observe(uuid) {
    const state=this.#targets.get(uuid);
    if(!state?.chain||state.running)return;
    const actor=this.#deps.resolve(uuid);
    if(!actor||!state.chain.older.has(this.#deps.version(actor)))state.chain=null;
  }
  // Drops everything held about a record: it was deleted, or this user may no longer see it.
  forget(uuid) {
    const state=this.#targets.get(uuid);
    this.#targets.delete(uuid);
    if(state)this.#cancelQueued(state,"");
    if(this.#targetUuid===uuid)this.#targetUuid="";
    this.#changed(uuid);
  }
  registerHooks(hooks=globalThis.Hooks) {
    if(this.#hooks.length||!hooks?.on)return;
    const on=(event,callback)=>this.#hooks.push([event,hooks.on(event,callback)]);
    on("updateActor",actor=>this.observe(actor.uuid));
    for(const event of ["createItem","updateItem","deleteItem"])on(event,item=>{if(item.parent)this.observe(item.parent.uuid);});
    on("deleteActor",actor=>{if(this.#targets.has(actor.uuid)||this.#targetUuid===actor.uuid)this.forget(actor.uuid);});
  }
}

export const workshopCoordinator=new WorkshopCoordinator();
