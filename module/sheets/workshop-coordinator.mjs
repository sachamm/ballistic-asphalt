// SPDX-License-Identifier: GPL-3.0-only
// What the Equipment Catalogue and the sheets it serves share on one client (UI/UX Workbench spec §6.3, #965): the locked
// target, who holds an unsaved draft of it, and the queue of installs that are saved immediately. One install per target
// is sent at a time. Each waits for the GM's answer and is sent against the version that answer names, so a broadcast
// that has not arrived yet is no conflict, while a change by anyone else stops the queue.
import {encounter,requestGmQueryResult} from "../services/gameplay.mjs";
import {actorVersion,blockingReceipt} from "../services/operation-receipts.mjs";
import {LOADOUT_LOCKED,NOT_YOUR_DRIVER} from "../services/driver-install.mjs";
import {effectiveWorkshopAccess,WORKSHOP_POLICY_SETTING} from "../services/workshop-access.mjs";
import {canInspectEquipment} from "../rules/equipment.mjs";
import {vehicleRequest,viewSnapshot} from "./catalogue-vehicle.mjs";

export let catalogueDragSession=null;
export const CATALOGUE_DRAG_TYPE="application/x-ballistic-asphalt-preset";

export function vehicleAccess(actor) {
  return effectiveWorkshopAccess({policy:game.settings.get("ballistic-asphalt",WORKSHOP_POLICY_SETTING),
    initialized:actor.system.initialized,encounterActive:encounter().active,role:game.user,
    ownership:actor.testUserPermission(game.user,"OWNER")?"OWNER":null,
    workshopOpenFlag:actor.flags?.["ballistic-asphalt"]?.workshopOpen});
}

// Never accept an external drag, arbitrary Item data or a change of target, variant or label.
export function parseCatalogueDrop(raw,session=catalogueDragSession) {
  if(!session||typeof raw!=="string"||raw.length>4096)return null;
  try {
    const data=JSON.parse(raw);
    if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).length!==Object.keys(session).length)return null;
    return Object.keys(session).every(key=>Object.hasOwn(data,key)&&data[key]===session[key])?session:null;
  } catch {return null;}
}

const DEFAULTS={
  send:(action,uuid,payload)=>requestGmQueryResult(action,uuid,payload,{quiet:true}),
  resolve:uuid=>fromUuidSync(uuid),
  version:actorVersion,
  newId:()=>foundry.utils.randomID(20),
  // Why nothing may be installed on this record now, or "". The GM's client decides again on every request.
  refusal:actor=>!actor?"This record no longer exists.":actor.type==="vehicle"?vehicleAccess(actor).reason??"":
    !actor.testUserPermission(game.user,"OWNER")?NOT_YOUR_DRIVER:encounter().active?LOADOUT_LOCKED:""
};
export const DRAFT_HELD="Save or discard the unsaved draft of this record before installing equipment immediately.";
const text=(value,fallback)=>typeof value==="string"&&value?value:fallback;

/**
 * Events: "change" (detail.targetUuid) after anything here changes; "notice" (detail.targetUuid, text, tone) at most once
 * for each install that is saved and once when the queue stops.
 */
export class WorkshopCoordinator extends EventTarget {
  #deps;#targets=new Map();#targetUuid="";#hooks=[];#drag=null;#deferred=new Map();#surfaces=new Map();
  constructor(deps={}){super();this.#deps={...DEFAULTS,...deps};}

  // --- Target -----------------------------------------------------------------------------------------------------------
  get targetUuid(){return this.#targetUuid;}
  lockTarget(uuid=""){
    if(uuid===this.#targetUuid)return;
    const before=this.#targetUuid;
    this.endDrag();this.clearPreview(before);
    this.#targetUuid=uuid;this.#changed(before);this.#changed(uuid);
  }
  vehicleTarget(actor) {
    if(!canInspectEquipment(actor,game.user))return {state:"observer",name:""};
    const access=vehicleAccess(actor),staging=Boolean(this.activeDraft(actor.uuid));
    return {state:!access.allowed?"locked":this.hasDraft(actor.uuid)?"draft":"ready",name:actor.name,
      staging,reason:access.reason,inspect:true};
  }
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
  hasDraft(uuid){const state=this.#targets.get(uuid);return Boolean(state?.editor||state?.drafts.size);}
  touchDraft(uuid,holder){const state=this.#state(uuid);state.drafts.add(holder);state.draftRevision++;this.#cancelQueued(state,DRAFT_HELD);this.#changed(uuid);}
  discardDraft(uuid,holder){const state=this.#state(uuid);if(!state.drafts.delete(holder))return;state.draftRevision++;this.#changed(uuid);}

  // Attach on entering Edit, even before the first edit. Only one editor may receive catalogue work.
  buildRecovery(uuid){return this.#targets.get(uuid)?.buildRecovery??null;}
  attachDraft(uuid,holder,draft,onStage) {
    const actor=this.#deps.resolve(uuid),state=this.#state(uuid);
    if(actor?.type!=="vehicle"||!canInspectEquipment(actor,game.user)||!holder||!draft?.stage||
      state.editor&&state.editor.holder!==holder||state.buildRecovery&&state.buildRecovery.draft!==draft||
      [...state.drafts].some(other=>other!==holder))throw new Error(DRAFT_HELD);
    delete state.buildRecovery;
    state.editor={holder,draft,onStage};
    if(this.#cancelQueued(state,DRAFT_HELD))this.#notice(uuid,DRAFT_HELD,"stopped");
    this.#changed(uuid);
  }
  detachDraft(uuid,holder,pending=null) {
    const state=this.#targets.get(uuid);
    if(!state?.editor||state.editor.holder!==holder)return;
    // Closing a disconnected editor releases the window. Keep its frozen proposal
    // on this client until the next editor resumes it or forget() revokes access.
    if(pending)state.buildRecovery={draft:state.editor.draft,pending};
    delete state.editor;state.drafts.delete(holder);this.#changed(uuid);
  }
  activeDraft(uuid){return this.#targets.get(uuid)?.editor?.draft??null;}
  stagePreset(uuid,request) {
    const state=this.#targets.get(uuid),editor=state?.editor;
    if(!editor||[...state.drafts].some(other=>other!==editor.holder))throw new Error(DRAFT_HELD);
    const refusal=this.#deps.refusal(this.#deps.resolve(uuid))||this.blockOf(uuid)?.text;
    if(refusal)throw new Error(refusal);
    const blocked=editor.holder.stagingRefusal?.();
    if(blocked)throw new Error(blocked);
    const {presetKey,variant,hostItemId,destinationId,label}=vehicleRequest(request.variant||request.presetKey,request);
    if(request.variant&&request.presetKey!==presetKey)throw new Error("Choose a variant of this preset.");
    const install={presetKey,variant,hostItemId,destinationId};
    editor.draft.stage(install);
    this.touchDraft(uuid,editor.holder);
    this.#notice(uuid,game.i18n.format("BA.Catalogue.Staged",{label}),"done");
    editor.onStage?.(install);
    return install;
  }

  // Add and Drop must still mean what the badge said when the action started.
  addVehicle(uuid,request,draft) {
    const actor=this.#deps.resolve(uuid);
    if(uuid!==this.targetUuid||actor?.type!=="vehicle"||!canInspectEquipment(actor,game.user)||draft!==this.activeDraft(uuid))
      throw new Error(DRAFT_HELD);
    if(draft)return this.stagePreset(uuid,request);
    viewSnapshot(actor).previewPreset(request);
    return this.install(uuid,request);
  }

  // --- Shared drag and preview lifecycle ----------------------------------------------------------------------------------
  startDrag(uuid,key,transfer) {
    const actor=this.#deps.resolve(uuid);
    if(!transfer||uuid!==this.targetUuid||actor?.type!=="vehicle"||this.#deps.refusal(actor)||this.blockOf(uuid)||
      this.hasDraft(uuid)&&!this.activeDraft(uuid))return false;
    this.endDrag();
    const {presetKey,variant,targetType,label}=vehicleRequest(key);
    const session=Object.freeze({presetKey,variant,targetUuid:uuid,targetType,label});
    transfer.setData(CATALOGUE_DRAG_TYPE,JSON.stringify(session));
    transfer.effectAllowed="copy";
    this.#drag={session,draft:this.activeDraft(uuid)};
    catalogueDragSession=session;
    return true;
  }
  dragFor(uuid) {
    const drag=this.#drag;
    return drag&&drag.session.targetUuid===uuid&&drag.session===catalogueDragSession&&!drag.dropped&&
      drag.draft===this.activeDraft(uuid)&&!this.#deps.refusal(this.#deps.resolve(uuid))?drag.session:null;
  }
  dropPreset(uuid,transfer,destination) {
    const session=this.dragFor(uuid);
    if(!session||!parseCatalogueDrop(transfer?.getData(CATALOGUE_DRAG_TYPE),session))return false;
    this.#drag.dropped=true;
    return this.addVehicle(uuid,vehicleRequest(session.variant||session.presetKey,destination),this.#drag.draft);
  }
  // At most one pending redraw per surface. Call at the start of the sheet's render method.
  deferRender(uuid,holder,redraw) {
    if(!this.#drag||this.#drag.session.targetUuid!==uuid)return false;
    this.#deferred.set(holder,redraw);
    return true;
  }
  endDrag() {
    if(!this.#drag)return;
    if(this.#drag.session===catalogueDragSession)catalogueDragSession=null;
    const uuid=this.#drag.session.targetUuid;
    this.#drag=null;
    // Clear bay highlighting independently of a pinned Catalogue preview.
    this.dispatchEvent(new CustomEvent("clearHighlights",{detail:{targetUuid:uuid}}));
    const callbacks=[...this.#deferred.values()];this.#deferred.clear();
    for(const redraw of callbacks)redraw();
  }
  preview(uuid,detail) {
    if(!uuid||uuid!==this.targetUuid||!canInspectEquipment(this.#deps.resolve(uuid),game.user))return;
    this.dispatchEvent(new CustomEvent("preview",{detail:{...detail,targetUuid:uuid}}));
  }
  clearPreview(uuid) {
    if(uuid)this.dispatchEvent(new CustomEvent("preview",{detail:{targetUuid:uuid,clear:true}}));
  }
  // Register the Blueprint once per DOM scope. Its ordinary hook redraws use deferRender too.
  bindBlueprint(uuid,holder,{root,signal,redraw,purge,onPreview,onDrag,onError}) {
    if(signal.aborted)return;
    this.#surfaces.set(holder,uuid);
    const cleanup=new AbortController();
    signal.addEventListener("abort",()=>{
      this.#surfaces.delete(holder);this.#deferred.delete(holder);cleanup.abort();
    },{signal:cleanup.signal});
    this.addEventListener("change",({detail})=>{
      if(detail.targetUuid===uuid&&!this.deferRender(uuid,holder,redraw))redraw();
    },{signal});
    this.addEventListener("forget",({detail})=>{if(detail.targetUuid===uuid)purge();},{signal});
    this.addEventListener("clearHighlights",({detail})=>{if(detail.targetUuid===uuid)onDrag?.(null);},{signal});
    let previewing=false;
    this.addEventListener("preview",({detail})=>{
      if(detail.targetUuid!==uuid)return;
      previewing=!detail.clear;
      onPreview?.(detail.clear?null:detail);
    },{signal});
    root.ownerDocument?.addEventListener("keydown",event=>{
      if(event.key!=="Escape"||!previewing||event.defaultPrevented)return;
      event.preventDefault();event.stopPropagation();this.clearPreview(uuid);
    },{signal,capture:true});
    const bay=event=>event.target.closest?.("[data-catalogue-destination]");
    root.addEventListener("dragover",event=>{
      const session=this.dragFor(uuid),target=bay(event);
      if(!session)return;
      onDrag?.(session,target?.dataset.catalogueDestination);
      if(!target)return;
      event.preventDefault();event.dataTransfer.dropEffect="copy";
    },{signal});
    root.addEventListener("drop",event=>{
      const target=bay(event);
      if(!this.dragFor(uuid)||!target)return;
      event.preventDefault();event.stopPropagation();
      try{
        const result=this.dropPreset(uuid,event.dataTransfer,{destinationId:target.dataset.catalogueDestination,hostItemId:target.dataset.hostItemId});
        if(result===false)onError?.(game.i18n.localize("BA.Blueprint.Builder.BadDrop"));
      }
      catch(error){onError?.(error.message);}
    },{signal});
  }

  // --- Queue ------------------------------------------------------------------------------------------------------------
  entries(uuid){return (this.#targets.get(uuid)?.entries??[]).map(entry=>({...entry}));}
  busy(uuid){return this.#targets.get(uuid)?.running===true;}
  // The earlier change that has to be checked, finished or accepted first: this client's own unanswered or partly saved
  // request, or one that the record itself shows.
  blockOf(uuid) {
    const state=this.#targets.get(uuid);
    const pending=state?.buildRecovery?.pending;
    if(pending)return {operationId:pending.payload.operationId,status:pending.partial?"partial":"unconfirmed",text:pending.text};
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
      const pending=state.buildRecovery?.pending;
      const unresolved=pending?.partial&&["refused","not-found"].includes(result?.outcome);
      if(status==="complete"&&!unresolved){
        delete state.buildRecovery;
        state.block=null;state.chain=null;
      }
      else if(status==="partial"){
        const message=text(result?.text,block.text);
        if(pending)Object.assign(pending,{partial:true,text:message});
        else state.block={...block,status:"partial",text:message};
      }
      this.#notice(uuid,text(result?.text,block.text),status==="complete"&&!unresolved?"done":"stopped");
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
    if(this.#drag?.session.targetUuid===uuid){
      this.#deferred.clear();this.endDrag();
    }
    this.clearPreview(uuid);
    this.dispatchEvent(new CustomEvent("forget",{detail:{targetUuid:uuid}}));
    this.#changed(uuid);
  }
  #tracked(){return new Set([...this.#targets.keys(),...this.#surfaces.values(),...(this.targetUuid?[this.targetUuid]:[])]);}
  #checkRecord(uuid,actor=this.#deps.resolve(uuid)) {
    if(!actor||actor.type==="vehicle"&&!canInspectEquipment(actor,game.user))this.forget(uuid);
    else this.observe(uuid);
  }
  registerHooks(hooks=globalThis.Hooks) {
    if(this.#hooks.length||!hooks?.on)return;
    const on=(event,callback)=>this.#hooks.push([event,hooks.on(event,callback)]);
    on("updateActor",actor=>{if(this.#tracked().has(actor.uuid))this.#checkRecord(actor.uuid,actor);});
    on("updateUser",user=>{if(user.id===game.user.id)for(const uuid of this.#tracked())this.#checkRecord(uuid);});
    for(const event of ["createItem","updateItem","deleteItem"])on(event,item=>{if(item.parent)this.observe(item.parent.uuid);});
    on("deleteActor",actor=>{if(this.#tracked().has(actor.uuid))this.forget(actor.uuid);});
  }
}

export const workshopCoordinator=new WorkshopCoordinator();
