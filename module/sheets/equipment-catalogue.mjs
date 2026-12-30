// SPDX-License-Identifier: GPL-3.0-only
// The Equipment Catalogue window (UI/UX Workbench spec §6) serves Drivers and vehicles. What it shows comes
// from view-models/catalogue-vm.mjs; what it adds goes through the shared WorkshopCoordinator, one install at a time.
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {personalTerms,vehicleTerms} from "../data/also-called.mjs";
import {canInspectEquipment} from "../rules/equipment.mjs";
import {vehicleDestinations,vehiclePreview,vehicleRequest,viewSnapshot} from "./catalogue-vehicle.mjs";
import {GRENADE_RADIO_TRIGGER_SOURCE} from "../rules/grenades.mjs";
import {RADIO_SOURCE} from "../rules/radio-control.mjs";
import {currentRuleset} from "../services/ruleset.mjs";
import {encounter} from "../services/gameplay.mjs";
import {driverInstallLoad} from "../services/driver-install.mjs";
import {worldPublications} from "../services/publications.mjs";
import {characterUsesWeightEncumbrance} from "../services/weight-encumbrance.mjs";
import {canStartWorn} from "../rules/worn-gear.mjs";
import {enabled,navigateTabs} from "./apg-tabs.mjs";
import {SheetLifecycleMixin,announceLiveText} from "./sheet-lifecycle.mjs";
import {catalogueView,focusFallback,loadPreview} from "./view-models/catalogue-vm.mjs";
import {workshopCoordinator} from "./workshop-coordinator.mjs";
export {catalogueDragSession,parseCatalogueDrop,CATALOGUE_DRAG_TYPE} from "./workshop-coordinator.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export const CATALOGUE_ID="ba-equipment-catalogue";
export const SEARCH_DELAY=80;
const part=name=>({template:`systems/ballistic-asphalt/templates/catalogue-${name}.hbs`});
const t=(key,data)=>data?game.i18n.format(key,data):game.i18n.localize(key);
const RESULTS=["results","footer"];

export class EquipmentCatalogueApp extends SheetLifecycleMixin(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS={
    id:CATALOGUE_ID,classes:["ballistic-asphalt","ba-catalogue-window"],position:{width:620,height:680},
    window:{title:"BA.Catalogue.Title",icon:"fa-solid fa-book-open",resizable:true,contentClasses:["ba-catalogue"]},
    actions:{returnBlueprint:function(){
      if(!this.#inspect||!canInspectEquipment(this.actor,game.user))return;
      const blueprint=this.#blueprint;
      if(blueprint?.rendered&&blueprint.document===this.actor){
        blueprint.bringToFront();
        blueprint.element.querySelector('[data-action="openCatalogue"]')?.focus();
      }
    },chooseTab:EquipmentCatalogueApp.#chooseTab,choosePreset:EquipmentCatalogueApp.#choosePreset,togglePin:EquipmentCatalogueApp.#togglePin,
      toggleVariants:EquipmentCatalogueApp.#toggleVariants,addChosen:EquipmentCatalogueApp.#addChosen,reconcile:EquipmentCatalogueApp.#reconcile}
  };
  static PARTS={tabs:part("tabs"),search:part("search"),results:part("results"),footer:part("footer")};

  coordinator=workshopCoordinator;
  #tab="all";#query="";#selected="";#expanded=new Set();#pinned=[];#options={destination:"carried",fuse:"timer",delay:1};
  #uuid="";#vertical=false;#closedTarget=false;#opener=null;#focusKey=null;#rowsBefore=[];#dismissed="";#listening=false;

  #blueprint=null;
  #vehicle=false;#inspect=false;#destinationId="";#editRequested=false;#shownDraft=null;#previewKey="";#generation=0;

  /** The registered editor owns the commit mode. An Edit opener never falls back to direct writes. */
  static open(actor,{opener=null,mode,destinationId,blueprint}={}) {
    const app=foundry.applications.instances?.get(CATALOGUE_ID)??new EquipmentCatalogueApp();
    app.setTarget(actor,opener,{mode,destinationId});
    app.#blueprint=blueprint??null;
    app.render({force:true});
    return app;
  }
  // Kept here too: the coordinator lets go of a deleted record before this window hears of it.
  get actor(){return this.#uuid?fromUuidSync(this.#uuid):null;}
  get title(){return t("BA.Catalogue.Title");}
  setTarget(actor,opener=null,{mode,destinationId}={}) {
    const vehicle=actor?.type==="vehicle"||!actor&&mode==="vehicle";
    const same=actor&&this.#uuid===actor.uuid;
    if(!same){
      this.#hidePreview();this.#shownDraft=null;
      this.#dismissed="";
    }
    if(vehicle!==this.#vehicle){
      this.#tab="all";this.#query="";this.#selected="";this.#expanded.clear();this.#pinned=[];
    }
    this.#generation++;this.#vehicle=vehicle;this.#editRequested=mode==="edit";
    this.#opener=opener;this.#closedTarget=false;
    this.#uuid=actor&&(vehicle||actor.type==="driver")&&(game.user.isGM||actor.testUserPermission(game.user,"OBSERVER"))?actor.uuid:"";
    this.#inspect=Boolean(this.#uuid&&vehicle&&canInspectEquipment(actor,game.user));
    if(vehicle&&!this.#inspect){this.#opener=null;this.#clearVehicleSelection();}
    this.#destinationId=this.#inspect?(destinationId??(same?this.#destinationId:"")):"";
    this.coordinator.lockTarget(vehicle&&!this.#inspect?"":this.#uuid);
  }

  // --- What is shown ----------------------------------------------------------------------------------------------------
  #target() {
    const actor=this.actor;
    if(!actor)return {state:this.#closedTarget?"closed":"none",name:""};
    if(this.#vehicle){
      const target=this.coordinator.vehicleTarget(actor);
      if(this.#editRequested&&target.state==="ready")target.state="draft";
      return target;
    }
    const state=!actor.testUserPermission(game.user,"OWNER")?"observer":encounter().active?"locked":this.coordinator.hasDraft(actor.uuid)?"draft":"ready";
    return {state,name:actor.name};
  }
  #radioAllowed(){const allowed=worldPublications();return allowed.has(GRENADE_RADIO_TRIGGER_SOURCE.publication)&&allowed.has(RADIO_SOURCE.publication);}
  async _prepareContext(options) {
    const context=await super._prepareContext(options);
    const target=this.#target(),vehicle=this.#vehicle,uuid=this.actor&&(!vehicle||target.inspect)?this.#uuid:"";
    const draft=vehicle&&uuid?this.coordinator.activeDraft(uuid):null;
    this.#shownDraft=draft;
    if(draft)this.#editRequested=false;
    let bays=[],incompatible=false;
    if(vehicle&&uuid){
      try{
        const snapshot=draft??viewSnapshot(this.actor);
        bays=vehicleDestinations(snapshot);
        if(this.#selected)snapshot.previewPreset(vehicleRequest(this.#selected,{destinationId:this.#destinationId}));
      }catch{incompatible=true;}
    }
    const source=vehicle?{targetType:"vehicle",presets:INSTALLABLE_PRESETS,termsOf:vehicleTerms,bays,incompatible,destinationId:this.#destinationId}:
      {targetType:"driver",presets:PERSONAL_PRESETS,termsOf:personalTerms};
    const view=catalogueView({t,sheetId:this.id,...source,publications:worldPublications(),ruleset:currentRuleset(encounter()),
      tab:this.#tab,query:this.#query,selected:this.#selected,expanded:this.#expanded,pinned:this.#pinned,...this.#options,radioAllowed:this.#radioAllowed(),
      target,vertical:this.#vertical,
      queue:uuid?{entries:this.coordinator.entries(uuid),busy:this.coordinator.busy(uuid),block:this.coordinator.blockOf(uuid),canAccept:game.user.isGM}:undefined});
    this.#selected=view.selected;this.#pinned=view.pinned;
    return {...context,...view,returnBlueprint:Boolean(uuid&&vehicle&&this.#blueprint?.rendered&&this.#blueprint.document===this.actor),generation:this.#generation};
  }
  render(options={}) {
    if(this.#vehicle&&this.coordinator.deferRender(this.#uuid,this,()=>{
      if(!this._disposed&&!this._closing&&this.rendered)this.render({force:true});
    }))return Promise.resolve(this);
    return super.render(options);
  }
  #redraw(parts=RESULTS){return this.rendered?this.render({parts}):undefined;}

  // --- Focus ------------------------------------------------------------------------------------------------------------
  async _preRender(context,options) {
    await super._preRender?.(context,options);
    const focused=this.element?.contains(this.element.ownerDocument.activeElement)?this.element.ownerDocument.activeElement:null;
    const place=focused?.closest("[data-card-key],[data-preset-key]");
    this.#focusKey=focused?place?.dataset.cardKey??place?.dataset.presetKey??this.#selected:null;
    this.#rowsBefore=this.#rows();
  }
  #rows(){return [...this.element?.querySelectorAll("[data-card-key]")??[]].filter(row=>!row.closest("[hidden]")).map(row=>row.dataset.cardKey);}
  // Foundry puts focus back on the same control. When that control is gone, the next entry takes it, else the search box.
  #keepFocus() {
    const root=this.element,active=root.ownerDocument.activeElement;
    if(this.#focusKey===null||root.contains(active)&&active!==root)return;
    const key=focusFallback(this.#rowsBefore,this.#rows(),this.#focusKey);
    (key&&root.querySelector(`[data-action="choosePreset"][data-preset-key="${CSS.escape(key)}"]`)||root.querySelector("[data-catalogue-search]"))?.focus();
  }

  // --- Listening --------------------------------------------------------------------------------------------------------
  async _onRender(context,options) {
    await super._onRender(context,options);
    if(!this.domScope.active)return;
    if(context.generation!==undefined&&context.generation!==this.#generation){
      this.#clearPrivateNodes();this.hookRegistry.schedule(this.#redrawAll);return;
    }
    const root=this.element,on=(type,listener)=>this.domScope.on(root,type,listener);
    root.dataset.baAppRoot="";
    on("input",event=>{if(event.target.matches("[data-catalogue-search]"))this.#search(event.target.value);});
    on("change",event=>this.#optionChanged(event.target));
    on("keydown",event=>this.#keydown(event));
    on("pointerover",event=>this.#preview(event.target));
    on("focusin",event=>this.#preview(event.target));
    on("pointerleave",()=>{if(!this.#vehicle)this.#hidePreview();});
    on("dragstart",event=>this.#startDrag(event));
    on("dragend",()=>this.coordinator.endDrag());
    if(this.#vehicle){
      this.domScope.on(root.ownerDocument,"keydown",event=>this.#dismissPreview(event),{capture:true});
      if(this.#previewKey)this.#showPreview(this.#previewKey);
    }
    this.#keepFocus();
    this.#watch();
  }
  #watch() {
    if(this.#listening)return;
    this.#listening=true;
    const registry=this.hookRegistry,uuid=()=>this.#uuid,refresh=()=>void this.#redraw();
    const change=event=>{if(event.detail.targetUuid===uuid())registry.schedule(refresh);};
    const notice=event=>{if(event.detail.targetUuid===uuid())announceLiveText(this.element,event.detail.text);};
    const controller=new AbortController(),{signal}=controller;
    this.coordinator.addEventListener("change",change,{signal});this.coordinator.addEventListener("notice",notice,{signal});
    this.coordinator.addEventListener("forget",event=>{
      if(this.#vehicle&&event.detail.targetUuid===uuid())this.#revoke();
    },{signal});
    this.coordinator.addEventListener("preview",({detail})=>{
      if(detail.targetUuid===uuid()&&detail.clear&&this.#previewKey){
        this.#dismissed=this.#previewKey;this.#previewKey="";this.#hidePreview();
      }
    },{signal});
    registry.track(()=>{controller.abort();this.#listening=false;});
    // Losing the right to see the Driver is acted on at once, not with the next frame.
    registry.on("updateActor",actor=>{if(actor.uuid===uuid()){this.#checkAccess();registry.schedule(this.#redrawAll);}});
    registry.on("updateUser",user=>{if(user.id===game.user.id){this.#checkAccess();registry.schedule(this.#redrawAll);}});
    registry.on("deleteActor",actor=>{if(actor.uuid===uuid()){this.#closeTarget(actor.uuid);registry.schedule(this.#redrawAll);}});
    registry.onMany(["createItem","updateItem","deleteItem"],refresh,{filter:item=>item.parent?.uuid===uuid(),coalesce:true});
    registry.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged","userConnected"],refresh,{coalesce:true});
    registry.observeResize(this.element,entries=>this.#resized(entries.at(-1)?.contentRect.width));
  }
  #redrawAll=()=>void this.#redraw(["tabs",...RESULTS]);
  #resized(width) {
    if(!width)return;
    const rem=parseFloat(this.element.ownerDocument.defaultView.getComputedStyle(this.element.ownerDocument.documentElement).fontSize)||16,vertical=width<32*rem;
    if(vertical===this.#vertical)return;
    this.#vertical=vertical;
    const list=this.element.querySelector('[role="tablist"]');
    if(vertical)list?.setAttribute("aria-orientation","vertical");else list?.removeAttribute("aria-orientation");
  }
  #checkAccess(){
    const actor=this.actor;
    if(!actor||!game.user.isGM&&!actor.testUserPermission(game.user,"OBSERVER")){
      if(this.#uuid)this.#closeTarget(this.#uuid);
    }else if(this.#vehicle){
      const inspect=canInspectEquipment(actor,game.user);
      if(this.#inspect&&!inspect)this.coordinator.forget(actor.uuid);
      if(!this.#inspect&&inspect){this.#inspect=true;this.coordinator.lockTarget(actor.uuid);}
    }
  }
  #revoke() {
    const actor=this.actor;
    if(!actor||!actor.testUserPermission(game.user,"OBSERVER")||canInspectEquipment(actor,game.user)){
      this.#closedTarget=true;this.#uuid="";
    }
    this.#purge();
    this.hookRegistry.schedule(this.#redrawAll);
  }
  #clearVehicleSelection(){
    this.#selected="";this.#pinned=[];this.#expanded.clear();this.#focusKey=null;this.#rowsBefore=[];
  }
  // Remove anything about the previous target before a scheduled redraw can run.
  #closeTarget(uuid) {
    this.#closedTarget=true;this.#uuid="";this.coordinator.forget(uuid);this.#purge();
  }
  #purge() {
    this.#generation++;this.#inspect=false;this.#shownDraft=null;this.#editRequested=false;
    if(this.#vehicle)this.#clearVehicleSelection();
    this.#destinationId="";this.#blueprint=null;this.#opener=null;this.#dismissed="";this.#hidePreview();
    clearTimeout(this.#searchTimer);
    this.#clearPrivateNodes();
  }
  #clearPrivateNodes() {
    const root=this.element;if(!root)return;
    if(this.#vehicle)for(const node of root.querySelectorAll(".ba-catalogue-results,.ba-catalogue-footer"))node.replaceChildren();
    for(const node of root.querySelectorAll("[data-target-private]"))node.remove();
    for(const node of root.querySelectorAll(`#${this.id}-heading,[data-target-state],[data-sheet-announcer],[data-sheet-alert]`))node.textContent="";
  }
  _onDisposeLifecycle() {
    clearTimeout(this.#searchTimer);
    this.#uuid="";this.#shownDraft=null;this.#previewKey="";this.coordinator.lockTarget("");
    // The window it was opened from may have been redrawn since, with a new button of the same id.
    this.#blueprint=null;const opener=this.#opener;this.#opener=null;
    if(opener)(opener.isConnected?opener:opener.id?opener.ownerDocument.getElementById(opener.id):null)?.focus();
  }

  // --- Input ------------------------------------------------------------------------------------------------------------
  #searchTimer=null;
  #search(value) {
    this.#query=value;clearTimeout(this.#searchTimer);
    this.#searchTimer=setTimeout(async()=>{
      await this.#redraw();
      const shown=this.element?.querySelector("[data-catalogue-empty],[data-catalogue-count]");
      if(shown)announceLiveText(this.element,(this.element.querySelector("[data-catalogue-empty]")??shown).textContent);
    },SEARCH_DELAY);
  }
  #optionChanged(field) {
    const name=field.dataset.catalogueOption;
    if(!name)return;
    if(name==="destinationId")this.#destinationId=field.value;
    else this.#options[name]=name==="delay"?Number(field.value):field.value;
    this.#hidePreview();
    void this.#redraw();
  }
  #startDrag(event) {
    if(!this.#vehicle)return;
    const row=event.target.closest?.("[data-card-key]");
    try{
      if(row?.draggable&&this.#modeMatches(row)&&this.#shownDraft===this.coordinator.activeDraft(this.#uuid)&&
        this.coordinator.startDrag(this.#uuid,row.dataset.cardKey,event.dataTransfer))return;
    }catch(error){this.#alert(error.message);}
    event.preventDefault();
  }
  #modeMatches(element) {
    const staged=element.dataset.catalogueStaged;
    return staged===undefined||(staged==="true")===Boolean(this.#shownDraft);
  }
  #dismissPreview(event) {
    const shown=this.#previewNode();
    if(event.key==="Escape"&&shown&&!shown.hidden) {
      event.preventDefault();event.stopPropagation();
      this.#dismissed=shown.dataset.presetKey;this.#hidePreview();
      return true;
    }
    return false;
  }
  #keydown(event) {
    if(this.#dismissPreview(event))return;
    if(event.target.matches('[role="tab"]')&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(event.key))navigateTabs(event,event.target);
  }
  #previewNode(){return this.element?.querySelector("[data-catalogue-preview]")??null;}
  #hidePreview(){
    const publishing=this.#vehicle&&this.#previewKey;
    this.#previewKey="";
    if(publishing)this.coordinator.clearPreview(this.#uuid);
    const node=this.#previewNode();if(node){node.hidden=true;node.textContent="";delete node.dataset.presetKey;}
  }
  // The load after adding the entry pointed at or focused. It stays until another entry, Escape or leaving the window,
  // and the pointer may rest on it.
  #preview(target) {
    const row=target.closest?.("[data-card-key]"),node=this.#previewNode(),actor=this.actor;
    if(!node||!row||!actor||!canInspectEquipment(actor,game.user))return;
    const key=row.dataset.cardKey;
    if(key===this.#dismissed||!node.hidden&&node.dataset.presetKey===key||this.#vehicle&&this.#pinned.includes(this.#previewKey))return;
    this.#dismissed="";
    this.#showPreview(key);
  }
  #showPreview(key) {
    const node=this.#previewNode(),actor=this.actor;
    if(!node||!actor||!canInspectEquipment(actor,game.user))return;
    let line;
    if(this.#vehicle){
      try{
        const request=vehicleRequest(key,{destinationId:this.#destinationId});
        line=vehiclePreview(this.coordinator.activeDraft(actor.uuid)??viewSnapshot(actor),request,t);
        this.#previewKey=key;
        this.coordinator.preview(actor.uuid,{...line,...request});
      }catch{this.#hidePreview();return;}
    }else line=this.#loadLine(actor,key);
    if(!line){this.#hidePreview();return;}
    node.dataset.presetKey=key;node.dataset.tone=line.tone;node.textContent=line.text;node.hidden=false;
  }
  #loadLine(actor,key) {
    const name=PERSONAL_PRESETS[key]?.name;
    if(!name)return null;
    try{
      // The place chosen in the footer, for an entry that can be worn at all. A fuse changes no load.
      const load=driverInstallLoad(actor,{key,destination:this.#options.destination==="worn"&&canStartWorn(PERSONAL_PRESETS[key].system)?"worn":"carried"});
      return characterUsesWeightEncumbrance(actor.system)?null:loadPreview(load,name,t);
    }catch(error){return loadPreview({refusal:error.message},name,t);}
  }
  #alert(text){const node=this.element?.querySelector("[data-sheet-alert]");if(node)node.textContent=text;}

  static async #chooseTab(event,target) {
    this.#tab=target.dataset.tabId;
    await this.#redraw(["tabs",...RESULTS]);
  }
  static async #choosePreset(event,target){this.#selected=target.dataset.presetKey;this.#alert("");await this.#redraw();}
  static async #togglePin(event,target) {
    const key=target.dataset.presetKey;
    this.#pinned=this.#pinned.includes(key)?this.#pinned.filter(other=>other!==key):[...this.#pinned,key];
    if(this.#vehicle&&this.#pinned.includes(key))this.#showPreview(key);
    await this.#redraw(["results"]);
  }
  static async #toggleVariants(event,target) {
    const key=target.dataset.presetKey;
    if(!this.#expanded.delete(key))this.#expanded.add(key);
    await this.#redraw(["results"]);
  }
  static #addChosen(event,target) {
    if(this.#vehicle){
      if(!enabled(target)||!this.#modeMatches(target)||!this.#selected||!this.#uuid||this.#editRequested&&!this.#shownDraft)return;
      this.#alert("");
      try{
        const request=vehicleRequest(this.#selected,{destinationId:this.#destinationId});
        this.coordinator.addVehicle(this.#uuid,request,this.#shownDraft);
      }catch(error){this.#alert(error.message);}
      return;
    }
    const uuid=this.#uuid,key=this.#selected,preset=PERSONAL_PRESETS[key];
    if(!uuid||!preset||!enabled(target))return;
    const view=catalogueView({t,sheetId:this.id,presets:PERSONAL_PRESETS,publications:worldPublications(),ruleset:currentRuleset(encounter()),
      selected:key,...this.#options,radioAllowed:this.#radioAllowed(),target:this.#target()});
    const options=!view.fuse?{}:view.fuse==="timer"?{grenadeDelay:view.delay}:{grenadeFuse:view.fuse};
    // The page may be a moment older than the record.
    this.#alert(view.footer.disabled?view.footer.reason:"");
    if(view.footer.disabled)return;
    try{this.coordinator.install(uuid,{presetKey:key,destinationId:view.destination,options,label:preset.name});}
    catch(error){this.#alert(error.message);}
  }
  static async #reconcile(event,target) {
    const uuid=this.#uuid;
    if(!uuid)return;
    this.#alert("");
    try{await this.coordinator.reconcile(uuid,target.dataset.mode);}
    catch(error){this.#alert(error.message);}
  }
}
