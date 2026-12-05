// SPDX-License-Identifier: GPL-3.0-only
import {assertCampaignReviewContext,campaignReviewChoices,readCampaignReview} from "../services/campaign-review.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
const SKILL_LABELS=Object.freeze({driving:"Driving",gunnery:"Gunnery",cyclist:"Cyclist",handgunner:"Handgunner",mechanic:"Mechanic",running:"Running",climbing:"Climbing",areaKnowledge:"Area knowledge",computerTech:"Computer technology",fastTalk:"Fast talk",luck:"Luck",martialArts:"Martial arts",paramedic:"Paramedic",security:"Security",streetwise:"Streetwise"});
export class CampaignReview extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"ba-campaign-review-{id}",classes:["ballistic-asphalt","campaign-review"],tag:"form",window:{title:"Campaign record review",resizable:true},position:{width:680,height:700},form:{submitOnChange:false,closeOnSubmit:false,handler:function(){return this._reviewRecord();}},actions:{
    reviewRecord:function(){return this._reviewRecord();},
    downloadReview:function(){return this._downloadReview();}
  }};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/campaign-review.hbs"}};
  _generation=0;
  _closed=false;
  _choice={storageUserUuid:"",namespaceId:""};
  _review=null;
  _attempted=false;
  _errors={};
  _message="Choose a storage account and its declared namespace, then review the loaded record.";
  _allowed(){if(this._closed)return false;try{assertCampaignReviewContext();return true;}catch{this._generation++;this._clearReview();return false;}}
  _clearReview(){this._review=null;this._attempted=false;this.element?.querySelector("[data-review-result]")?.replaceChildren();}
  _canRender(options){try{assertCampaignReviewContext();}catch(error){this._generation++;this._clearReview();throw error;}return !this._closed&&super._canRender(options);}
  async _prepareContext(options){
    assertCampaignReviewContext();const generation=this._generation,base=await super._prepareContext(options);options.campaignReviewGeneration=generation;
    const choices=campaignReviewChoices().map(row=>({...row,selected:row.uuid===this._choice.storageUserUuid})),review=this._review;
    if(/^User\.[A-Za-z0-9]{16}$/.test(this._choice.storageUserUuid)&&!choices.some(row=>row.selected))choices.push({uuid:this._choice.storageUserUuid,label:`Unavailable saved selection (${this._choice.storageUserUuid})`,selected:true});
    const entries=review?.entries.map(entry=>({...entry,relationshipText:{driver:"Loaded driver",missing:"Actor is missing; its saved record is retained.",nondriver:"Actor is not a driver; its saved record is retained.",unavailable:"Actor identity is unavailable; its saved record is retained."}[entry.relationship],skills:entry.state.resources.skills.map(row=>({label:SKILL_LABELS[row.key],level:row.level,untrained:row.level===-1,points:entry.state.resources.skillPoints.find(p=>p.key===row.key).points}))}));
    return {...base,ids:{storage:`${this.id}-storage`,namespace:`${this.id}-namespace`,storageError:`${this.id}-storage-error`,namespaceError:`${this.id}-namespace-error`,namespaceHelp:`${this.id}-namespace-help`,result:`${this.id}-result`,raw:`${this.id}-raw`,downloadHelp:`${this.id}-download-help`},choices,choice:this._choice,errors:this._errors,message:this._message,hasOutcome:this._attempted,review:review?{...review,supported:review.status==="supported",hasText:review.rawText!==null,jsonDownload:review.download?.format==="json-string",entries}:null};
  }
  _replaceHTML(result,content,options){
    if(options.campaignReviewGeneration!==this._generation||!this._allowed())return;
    // Keep the established live region outside the replaceable template part.
    let status=content.querySelector("[data-review-status]");
    if(!status){status=content.ownerDocument.createElement("p");status.dataset.reviewStatus="";status.className="ba-campaign-review-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.setAttribute("aria-atomic","true");content.prepend(status);}
    this._controlListeners?.abort();this._syncingReviewFocus=true;
    try{super._replaceHTML(result,content,options);if(status.textContent!==this._message||(this._attempted&&this._announcedGeneration!==this._generation))status.textContent=this._message;this._announcedGeneration=this._generation;}finally{this._syncingReviewFocus=false;}
  }
  _bindChoices(options){
    if(options.campaignReviewGeneration!==this._generation||!this._allowed()||!this.rendered)return;
    this._controlListeners?.abort();this._controlListeners=new AbortController();const {signal}=this._controlListeners;
    for(const input of this.element.querySelectorAll("[data-review-choice]"))input.addEventListener("input",()=>this._changeChoice(),{signal});
  }
  async _onRender(context,options){
    // Replacement controls are connected before the base hook's first await.
    this._bindChoices(options);await super._onRender(context,options);this._bindChoices(options);
  }
  _rememberChoice(){
    const root=this.element;if(!root)return;
    this._choice={storageUserUuid:root.querySelector('[data-review-choice="storageUserUuid"]')?.value??this._choice.storageUserUuid,namespaceId:root.querySelector('[data-review-choice="namespaceId"]')?.value??this._choice.namespaceId};
  }
  _changeChoice(){
    this._rememberChoice();this._generation++;this._clearReview();this._errors={};this._message="Choices changed. Review the selected record.";
    for(const field of this.element.querySelectorAll("[data-review-choice]"))field.removeAttribute("aria-invalid");
    for(const error of this.element.querySelectorAll("[data-review-field-error]"))error.textContent="";
    const status=this.element.querySelector("[data-review-status]");if(status&&status.textContent!==this._message)status.textContent=this._message;
  }
  async _reviewRecord(){
    if(this._closed)return;
    this._rememberChoice();const generation=++this._generation,document=this.element?.ownerDocument,previousFocus=document?.activeElement;
    this._clearReview();this._attempted=true;this._errors={};let field=null;
    try{this._review=readCampaignReview(this._choice);this._message=this._review.message;}
    catch(error){this._message=error.message;if(error.field){this._errors[error.field]=error.message;field=error.field;}}
    // Denied contexts cannot render or reuse a captured export.
    if(!this._allowed()){const status=this.element?.querySelector("[data-review-status]");if(status)status.textContent=this._message;return;}
    let newerFocus=false;const focusEvents=new AbortController();
    document?.addEventListener("focusin",()=>{if(!this._syncingReviewFocus)newerFocus=true;},{signal:focusEvents.signal});
    try{await this.render();}
    catch{
      // Core action dispatch does not await its handler: retain a readable refusal
      // instead of leaking a rejected action promise or a previously captured export.
      if(generation===this._generation){
        this._generation++;this._clearReview();this._errors={};this._message="The review could not be displayed. The saved record remains unchanged.";
        try{assertCampaignReviewContext();}catch(error){this._message=error.message;}
        const status=this.element?.querySelector("[data-review-status]");if(status)status.textContent=this._message;
      }
      return;
    }finally{focusEvents.abort();}
    if(generation!==this._generation||!this._allowed()||!this.rendered)return;
    const active=document?.activeElement,reviewButton=this.element.querySelector('[data-action="reviewRecord"]');
    if(newerFocus&&active&&active!==document.body&&active.isConnected)return;
    const restoredPrior=previousFocus?.id&&active?.id===previousFocus.id;
    if(active&&active!==document.body&&active!==previousFocus&&!restoredPrior&&active!==reviewButton&&active.isConnected)return;
    const target=field?this.element.querySelector(`[data-review-choice="${field}"]`):this.element.querySelector("[data-review-heading]");
    target?.focus({preventScroll:true});target?.scrollIntoView({block:"nearest"});
  }
  _downloadReview(){
    try{assertCampaignReviewContext();if(this._closed||!this._review?.download)return;this._rememberChoice();if(this._choice.storageUserUuid!==this._review.storageUserUuid||this._choice.namespaceId!==this._review.namespaceId){this._changeChoice();return;}const {text,mime,filename}=this._review.download;foundry.utils.saveDataToFile(text,mime,filename);}
    catch(error){this._generation++;this._clearReview();this._message=error.message;const status=this.element?.querySelector("[data-review-status]");if(status)status.textContent=this._message;}
  }
  async close(options){this._closed=true;this._generation++;this._controlListeners?.abort();this._clearReview();return super.close(options);}
}
