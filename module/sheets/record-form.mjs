// SPDX-License-Identifier: GPL-3.0-only
// Shared scalar drafts, conflict resolution and failed-save recovery for document sheets.
import {validateRulesContext} from "../rules/profiles.mjs";
import {setCraftWheels} from "./craft-designer.mjs";
import {assignRecordFocusIds,restoreRecordFocus} from "./record-focus.mjs";
import {announceLiveText} from "./sheet-lifecycle.mjs";
import {RecordDrafts} from "./record-drafts.mjs";

export const recordFormActions={
  async retryRecordSave() {
    if(!this.isEditable||this._rulesSupported===false||this._recordSavePending)return;
    for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]"))if(!input.matches(":disabled")&&this._recordDrafts?.entries.has(input.name)&&!input.checkValidity()){this._recordInvalidFields??=new Set();this._recordInvalidFields.add(input.name);this._markRecordSaveFailure({});input.reportValidity();return;}
    try{await this.submit();}catch{/* The save path retains the field-associated recovery notice. */}
  },
  async restoreRecordField(event,target) {
    if(!this.isEditable||this._rulesSupported===false||this._recordSavePending)return;
    const name=target.dataset.field,input=[...this.element.querySelectorAll("input[name],select[name],textarea[name]")].find(input=>input.name===name);
    if(!input||input.disabled||input.closest("fieldset[disabled]"))return;
    const saved=foundry.utils.getProperty(this.document,name);
    this._recordDrafts?.resolve(name,saved,false);this._recordSaveErrors?.delete(name);this._recordInvalidFields?.delete(name);
    if(input.type==="checkbox")input.checked=Boolean(saved);else input.value=saved??"";
    this._recordBaselines?.set(name,saved);this._renderedRecordValues?.set(name,input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value);
    input.setCustomValidity("");
    await this.render({force:true});
  },
  async resolveRecordDraft(event,target) {
    if(!this.isEditable||this._rulesSupported===false||!this._recordDrafts)return;
    const name=target.dataset.field;
    this._recordDrafts.resolve(name,foundry.utils.getProperty(this.document,name),target.dataset.keep==="true");
    const input=[...this.element.querySelectorAll("[name]")].find(input=>input.name===name);
    if(input){input.setCustomValidity("");if(target.dataset.keep!=="true"){const saved=foundry.utils.getProperty(this.document,name);if(input.type==="checkbox")input.checked=saved;else input.value=saved??"";}}
    const permitted=this._permittedRecordNames();
    if(!this._recordDrafts.changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name)).conflicts.length)await this.submit();
    await this.render({force:true});
  },
};

export function RecordFormMixin(Base) {
  return class extends Base {
    _checkRecordClose() {
      const permitted=this._permittedRecordNames();
      if(this._recordDrafts?.changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name)).conflicts.length){this.element.querySelector("[data-record-conflicts] button")?.focus();throw new Error(game.i18n.localize("BA.Drafts.Resolve"));}
      for(const input of this.element?.querySelectorAll("input[name],select[name],textarea[name]")??[])if(permitted.has(input.name)&&this._recordDrafts?.entries.has(input.name)&&input.checkValidity&&!input.checkValidity()){this._recordInvalidFields??=new Set();this._recordInvalidFields.add(input.name);this._markRecordSaveFailure({});input.reportValidity();throw new Error(game.i18n.localize("BA.Drafts.Invalid"));}
    }

    _bindRecordForm({signal}) {
      this._recordDrafts??=new RecordDrafts();this._recordBaselines=new Map();this._renderedRecordValues=new Map();this._recordRenderedControls=new WeakSet();
      const conflicts=[];
      for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]")) {
        const {saved,draft}=this._projectRecordInput(input);
        if(draft.conflict){input.setCustomValidity(game.i18n.localize("BA.Drafts.Resolve"));conflicts.push({input,saved});}
        input.addEventListener("input",()=>this._onRecordInput(input),{signal});
      }
      const notice=this.element.querySelector("[data-record-conflicts]");
      if(notice) {
        const dom=this.element.ownerDocument;notice.replaceChildren();
        for(const {input,saved}of conflicts) {
          const row=dom.createElement("div"),text=dom.createElement("p");
          text.id=`${this.id}-conflict-${input.name}`;input.setAttribute("aria-describedby",text.id);input.setAttribute("aria-invalid","true");
          const group=input.closest("fieldset")?.querySelector(":scope > legend")?.textContent.trim(),label=input.closest("label")?.textContent.trim()||input.name;
          text.textContent=game.i18n.format("BA.Drafts.Conflict",{field:group?`${group}: ${label}`:label,saved:String(saved),draft:String(input.type==="checkbox"?input.checked:input.value)});row.append(text);
          for(const [keep,key]of [[false,"UseSaved"],[true,"KeepEdit"]]){const button=dom.createElement("button");button.type="button";button.dataset.keyboardFocus="true";button.dataset.action="resolveRecordDraft";button.dataset.field=input.name;button.dataset.keep=String(keep);button.textContent=game.i18n.localize(`BA.Drafts.${key}`);button.setAttribute("aria-describedby",text.id);row.append(button);}
          notice.append(row);
        }
      }
      this._refreshRecordSaveRecovery();
    }

    _rememberRecordDrafts() {
      if(!this.element||!this.isEditable||this._rulesSupported===false)return;
      this._recordDrafts??=new RecordDrafts();
      for(const input of this.element.querySelectorAll("input[name],select[name],textarea[name]")) {
        // A queued write can resume after core replaces the part but before
        // _onRender projects local drafts. Raw saved markup is not user intent.
        if(!this._recordRenderedControls?.has(input)||input.disabled||input.closest("fieldset[disabled]"))continue;
        const value=input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value;
        if(this._renderedRecordValues?.has(input.name)&&(this._recordDrafts.entries.has(input.name)||this._recordDrafts.pending.has(input.name)||!Object.is(value,this._renderedRecordValues.get(input.name))))this._recordDrafts.remember(input.name,value,this._recordBaselines.get(input.name));
      }
    }

    _permittedRecordNames(root=this.element) {
      return new Set(this.isEditable&&this._rulesSupported!==false?[...root?.querySelectorAll("input[name],select[name],textarea[name]")??[]].filter(input=>!input.disabled&&!input.closest("fieldset[disabled]")).map(input=>input.name):[]);
    }

    _projectRecordInput(input) {
      const saved=foundry.utils.getProperty(this.document,input.name),draft=this.isEditable&&this._rulesSupported!==false&&!input.disabled&&!input.closest("fieldset[disabled]")?this._recordDrafts.project(input.name,saved):{value:saved,conflict:false};
      this._recordBaselines.set(input.name,saved);
      if(input.type==="checkbox")input.checked=Boolean(draft.value);
      else if(draft.value!==undefined)input.value=draft.value??"";
      this._renderedRecordValues.set(input.name,input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value);
      this._recordRenderedControls.add(input);return {saved,draft};
    }

    _onRecordInput(input) {
      this._rememberRecordDrafts();this._recordSelection=null;this._recordInvalidFields?.delete(input.name);
      if(input.dataset.recordSaveInvalid){input.removeAttribute("aria-invalid");delete input.dataset.recordSaveInvalid;}
      if(this._recordSaveErrors?.has(input.name))this._refreshRecordSaveRecovery();
    }

    _processFormData(event,form,formData) {
      validateRulesContext(this.document.system.rules);
      this._rememberRecordDrafts();
      const permitted=this._permittedRecordNames(form),{changes,conflicts}=(this._recordDrafts??=new RecordDrafts()).changes(path=>foundry.utils.getProperty(this.document,path),name=>permitted.has(name));
      if(conflicts.length)throw new Error(game.i18n.localize("BA.Drafts.Resolve"));
      // Submit only changed, currently permitted form controls. A stale form must
      // never resubmit untouched fields over a remote document update.
      return super._processFormData(event,form,{object:Object.fromEntries(Object.entries(changes).filter(([name])=>permitted.has(name)&&Object.hasOwn(formData.object,name)))});
    }

    _prepareSubmitData(event,form,formData,updateData) {
      try{return super._prepareSubmitData(event,form,formData,updateData);}
      catch(error){this._markRecordSaveFailure(error,Object.fromEntries([...this._recordDrafts?.entries??[]].map(([name,draft])=>[name,draft.value])));throw error;}
    }

    _markRecordSaveFailure(error,attempted={}) {
      this._recordSaveErrors??=new Set();this._recordInvalidFields??=new Set();
      for(const name of this._recordDrafts?.entries.keys()??[])this._recordSaveErrors.add(name);
      // Validation errors expose field paths. Never parse messages or serialize
      // their potentially sensitive invalidValue/stack into the sheet.
      for(const name of Object.keys(error.getAllFailures?.()??{}))if(Object.hasOwn(attempted,name)&&Object.is(this._recordDrafts?.entries.get(name)?.value,attempted[name]))this._recordInvalidFields.add(name);
      this._refreshRecordSaveRecovery();
    }

    _refreshRecordSaveRecovery() {
      if(!this.element||!this.rendered||this._closing)return;
      this._recordSaveErrors??=new Set();
      for(const name of this._recordSaveErrors)if(!this._recordDrafts?.entries.has(name)){this._recordSaveErrors.delete(name);this._recordInvalidFields?.delete(name);}
      const notice=this.element.querySelector("[data-record-save-errors]"),status=this.element.querySelector("[data-record-save-status]");
      if(!notice||!status)return;
      const dom=this.element.ownerDocument,active=dom.activeElement,editable=this.isEditable&&this._rulesSupported!==false;
      const focus=notice.contains(active)&&active.id?{selector:`#${CSS.escape(active.id)}`,field:active.dataset.field,expected:dom.body}:null;
      const hadErrors=this._recordHadSaveErrors||notice.childElementCount>0,inputs=[...this.element.querySelectorAll("input[name],select[name],textarea[name]")];
      notice.replaceChildren();
      for(const input of inputs){const ownId=`${this.id}-save-error-${input.name}`,description=(input.getAttribute("aria-describedby")??"").split(/\s+/).filter(id=>id&&id!==ownId);if(description.length)input.setAttribute("aria-describedby",description.join(" "));else input.removeAttribute("aria-describedby");if(input.dataset.recordSaveInvalid){input.removeAttribute("aria-invalid");delete input.dataset.recordSaveInvalid;}}
      const failed=editable?inputs.filter(input=>!input.matches(":disabled")&&this._recordSaveErrors.has(input.name)):[];
      this._recordHadSaveErrors=failed.length>0;
      for(const input of failed) {
        const row=dom.createElement("div"),text=dom.createElement("p"),button=dom.createElement("button"),group=input.closest("fieldset")?.querySelector(":scope > legend")?.textContent.trim(),labelElement=input.closest("label"),label=labelElement?.querySelector(":scope > span")?.textContent.trim()||[...labelElement?.childNodes??[]].filter(node=>node.nodeType===3).map(node=>node.textContent).join(" ").trim()||input.name;
        text.id=`${this.id}-save-error-${input.name}`;text.textContent=game.i18n.format("BA.Drafts.SaveField",{field:group?`${group}: ${label}`:label,saved:String(foundry.utils.getProperty(this.document,input.name)??""),draft:String(input.type==="checkbox"?input.checked:input.value)});
        input.setAttribute("aria-describedby",[input.getAttribute("aria-describedby"),text.id].filter(Boolean).join(" "));
        if(this._recordInvalidFields?.has(input.name)&&input.getAttribute("aria-invalid")!=="true"){input.setAttribute("aria-invalid","true");input.dataset.recordSaveInvalid="true";}
        button.type="button";button.dataset.keyboardFocus="true";button.dataset.action="restoreRecordField";button.dataset.field=input.name;button.disabled=Boolean(this._recordSavePending);button.textContent=game.i18n.localize("BA.Drafts.UseSaved");button.setAttribute("aria-describedby",text.id);row.append(text,button);notice.append(row);
      }
      if(failed.length){const retry=dom.createElement("button");retry.type="button";retry.dataset.action="retryRecordSave";retry.dataset.field=failed[0].name;retry.disabled=Boolean(this._recordSavePending);retry.textContent=game.i18n.localize("BA.Drafts.Retry");notice.append(retry);}
      const message=failed.length?game.i18n.localize(this._recordSavePending?"BA.Drafts.Saving":"BA.Drafts.SaveFailed"):editable&&!this._recordSaveErrors.size&&this._recordSaveStatus?game.i18n.localize("BA.Drafts.Resolved"):"";
      // Full values stay outside the live region. Suppress unchanged notices
      // when Foundry replaces the part during a synchronized render.
      if(this.element.querySelector("[data-sheet-alert]")){
        if(message&&message!==this._recordSaveStatus)announceLiveText(this.element,message,{selector:failed.length?"[data-sheet-alert]":"[data-sheet-announcer]"});
      }else status.setAttribute("aria-live",message===this._recordSaveStatus?"off":"polite");
      if(status.textContent!==message)status.textContent=message;
      this._recordSaveStatus=message;
      assignRecordFocusIds(this.element,this.id);
      restoreRecordFocus(this.element,focus);
      if((failed.length||hadErrors)&&active&&this.element.contains(active)){const port=this.element.querySelector(".record-body"),a=active.getBoundingClientRect(),p=port?.getBoundingClientRect();if(p&&(a.top<p.top||a.bottom>p.bottom))active.scrollIntoView({block:"nearest"});}
    }

    async _processSubmitData(event,form,submitData,options={}) {
      const save=async()=>{
        if(!this.isEditable||this._rulesSupported===false)return {};
        validateRulesContext(this.document.system.rules);this._rememberRecordDrafts();
        const read=path=>foundry.utils.getProperty(this.document,path),drafts=this._recordDrafts??=new RecordDrafts(),controls=this.element??form,permitted=this._permittedRecordNames(controls),{changes,conflicts}=drafts.changes(read,name=>permitted.has(name));
        if(conflicts.length)throw new Error(game.i18n.localize("BA.Drafts.Resolve"));
        const submitted=Object.fromEntries(Object.entries(changes).filter(([name])=>permitted.has(name)));
        if(!Object.keys(submitted).length)return {};
        try{const patch=foundry.utils.expandObject(submitted);
        if(this.document.type==="vehicle"&&!this.document.system.initialized)setCraftWheels(this.document.system.design,patch.system?.design);
        this.document.validate?.({changes:patch,clean:{addTypes:true,copy:false},fallback:false});
        const canonical=Object.fromEntries(Object.keys(submitted).map(name=>[name,foundry.utils.getProperty(patch,name)]));drafts.begin(submitted,canonical);
        const result=await super._processSubmitData(event,form,patch,options);drafts.acknowledge(submitted,read,canonical);for(const [name,value]of Object.entries(canonical))if(Object.is(read(name),value)){this._recordBaselines?.set(name,value);const input=[...controls.querySelectorAll("input[name],select[name],textarea[name]")].find(input=>input.name===name);if(input){const current=input.type==="checkbox"?input.checked:input.type==="number"&&input.value!==""?Number(input.value):input.value;if(Object.is(current,submitted[name]))this._renderedRecordValues?.set(name,current);}}if(Object.entries(canonical).some(([name,value])=>!Object.is(read(name),value)))throw new Error(game.i18n.localize("BA.Drafts.NotSaved"));return result;}
        catch(error){drafts.fail(submitted);this._markRecordSaveFailure(error,submitted);throw error;}
      };
      this._recordSavePending=(this._recordSavePending??0)+1;this._refreshRecordSaveRecovery();
      const result=(this._recordSave??Promise.resolve()).catch(()=>{}).then(save).catch(error=>{this._markRecordSaveFailure(error);throw error;}).finally(()=>{this._recordSavePending--;this._refreshRecordSaveRecovery();});this._recordSave=result;return result;
    }

  };
}
