// SPDX-License-Identifier: GPL-3.0-only
// The Equipment Catalogue window (UI/UX Workbench spec §6), here for a Driver's personal equipment. What it shows comes
// from view-models/catalogue-vm.mjs; what it adds goes through the shared WorkshopCoordinator, one install at a time.
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {personalTerms} from "../data/also-called.mjs";
import {GRENADE_RADIO_TRIGGER_SOURCE} from "../rules/grenades.mjs";
import {RADIO_SOURCE} from "../rules/radio-control.mjs";
import {encounter} from "../services/gameplay.mjs";
import {driverInstallLoad} from "../services/driver-install.mjs";
import {worldPublications} from "../services/publications.mjs";
import {characterUsesWeightEncumbrance} from "../services/weight-encumbrance.mjs";
import {canStartWorn} from "../rules/worn-gear.mjs";
import {enabled,navigateTabs} from "./apg-tabs.mjs";
import {SheetLifecycleMixin,announceLiveText} from "./sheet-lifecycle.mjs";
import {catalogueView,focusFallback,loadPreview} from "./view-models/catalogue-vm.mjs";
import {workshopCoordinator} from "./workshop-coordinator.mjs";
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
    actions:{chooseTab:EquipmentCatalogueApp.#chooseTab,choosePreset:EquipmentCatalogueApp.#choosePreset,togglePin:EquipmentCatalogueApp.#togglePin,
      toggleVariants:EquipmentCatalogueApp.#toggleVariants,addChosen:EquipmentCatalogueApp.#addChosen,reconcile:EquipmentCatalogueApp.#reconcile}
  };
  static PARTS={tabs:part("tabs"),search:part("search"),results:part("results"),footer:part("footer")};

  coordinator=workshopCoordinator;
  #tab="all";#query="";#selected="";#expanded=new Set();#pinned=[];#options={destination:"carried",fuse:"timer",delay:1};
  #uuid="";#vertical=false;#closedTarget=false;#opener=null;#focusKey=null;#rowsBefore=[];#dismissed="";#listening=false;

  /** Opens the one catalogue window on a Driver, or brings it to that Driver. `opener` gets the focus back on closing. */
  static open(actor,{opener=null}={}) {
    const app=foundry.applications.instances?.get(CATALOGUE_ID)??new EquipmentCatalogueApp();
    app.setTarget(actor,opener);
    app.render({force:true});
    return app;
  }
  // Kept here too: the coordinator lets go of a deleted record before this window hears of it.
  get actor(){return this.#uuid?fromUuidSync(this.#uuid):null;}
  get title(){return t("BA.Catalogue.Title");}
  setTarget(actor,opener=null) {
    this.#opener=opener;this.#closedTarget=false;
    this.#uuid=actor?.type==="driver"&&actor.testUserPermission(game.user,"OBSERVER")?actor.uuid:"";
    this.coordinator.lockTarget(this.#uuid);
  }

  // --- What is shown ----------------------------------------------------------------------------------------------------
  #target() {
    const actor=this.actor;
    if(!actor)return {state:this.#closedTarget?"closed":"none",name:""};
    const state=!actor.testUserPermission(game.user,"OWNER")?"observer":encounter().active?"locked":this.coordinator.hasDraft(actor.uuid)?"draft":"ready";
    return {state,name:actor.name};
  }
  #radioAllowed(){const allowed=worldPublications();return allowed.has(GRENADE_RADIO_TRIGGER_SOURCE.publication)&&allowed.has(RADIO_SOURCE.publication);}
  async _prepareContext(options) {
    const uuid=this.actor?this.#uuid:"";
    const view=catalogueView({t,sheetId:this.id,targetType:"driver",presets:PERSONAL_PRESETS,publications:worldPublications(),termsOf:personalTerms,
      tab:this.#tab,query:this.#query,selected:this.#selected,expanded:this.#expanded,pinned:this.#pinned,...this.#options,radioAllowed:this.#radioAllowed(),
      target:this.#target(),vertical:this.#vertical,
      queue:uuid?{entries:this.coordinator.entries(uuid),busy:this.coordinator.busy(uuid),block:this.coordinator.blockOf(uuid),canAccept:game.user.isGM}:undefined});
    this.#selected=view.selected;this.#pinned=view.pinned;
    return {...await super._prepareContext(options),...view};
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
    const root=this.element,on=(type,listener)=>this.domScope.on(root,type,listener);
    root.dataset.baAppRoot="";
    on("input",event=>{if(event.target.matches("[data-catalogue-search]"))this.#search(event.target.value);});
    on("change",event=>this.#optionChanged(event.target));
    on("keydown",event=>this.#keydown(event));
    on("pointerover",event=>this.#preview(event.target));
    on("focusin",event=>this.#preview(event.target));
    on("pointerleave",()=>this.#hidePreview());
    this.#keepFocus();
    this.#watch();
  }
  #watch() {
    if(this.#listening)return;
    this.#listening=true;
    const registry=this.hookRegistry,uuid=()=>this.#uuid,refresh=()=>void this.#redraw();
    const change=event=>{if(event.detail.targetUuid===uuid())registry.schedule(refresh);};
    const notice=event=>{if(event.detail.targetUuid===uuid())announceLiveText(this.element,event.detail.text);};
    this.coordinator.addEventListener("change",change);this.coordinator.addEventListener("notice",notice);
    registry.track(()=>{this.coordinator.removeEventListener("change",change);this.coordinator.removeEventListener("notice",notice);this.#listening=false;});
    // Losing the right to see the Driver is acted on at once, not with the next frame.
    registry.on("updateActor",actor=>{if(actor.uuid===uuid()){this.#checkAccess();registry.schedule(this.#redrawAll);}});
    registry.on("updateUser",user=>{if(user.id===game.user.id){this.#checkAccess();registry.schedule(refresh);}});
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
  #checkAccess(){const actor=this.actor;if(actor&&!actor.testUserPermission(game.user,"OBSERVER"))this.#closeTarget(actor.uuid);}
  // Everything about the Driver goes: the target, its queue, and what is on screen about it.
  #closeTarget(uuid) {
    this.#closedTarget=true;this.#uuid="";this.coordinator.forget(uuid);this.#hidePreview();
    const root=this.element;if(!root)return;
    for(const node of root.querySelectorAll("[data-target-private]"))node.remove();
    for(const node of root.querySelectorAll(`#${this.id}-heading,[data-target-state],[data-sheet-announcer],[data-sheet-alert]`))node.textContent="";
  }
  _onDisposeLifecycle() {
    clearTimeout(this.#searchTimer);
    this.#uuid="";this.coordinator.lockTarget("");
    // The window it was opened from may have been redrawn since, with a new button of the same id.
    const opener=this.#opener;this.#opener=null;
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
    this.#options[name]=name==="delay"?Number(field.value):field.value;
    this.#hidePreview();
    void this.#redraw();
  }
  #keydown(event) {
    const shown=this.#previewNode();
    if(event.key==="Escape"&&shown&&!shown.hidden) {
      event.preventDefault();event.stopPropagation();
      this.#dismissed=shown.dataset.presetKey;this.#hidePreview();
      return;
    }
    if(event.target.matches('[role="tab"]')&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(event.key))navigateTabs(event,event.target);
  }
  #previewNode(){return this.element?.querySelector("[data-catalogue-preview]")??null;}
  #hidePreview(){const node=this.#previewNode();if(node){node.hidden=true;node.textContent="";}}
  // The load after adding the entry pointed at or focused. It stays until another entry, Escape or leaving the window,
  // and the pointer may rest on it.
  #preview(target) {
    const row=target.closest?.("[data-card-key]"),node=this.#previewNode(),actor=this.actor;
    if(!node||!row||!actor?.testUserPermission(game.user,"OWNER"))return;
    const key=row.dataset.cardKey;
    if(key===this.#dismissed||!node.hidden&&node.dataset.presetKey===key)return;
    this.#dismissed="";
    const line=this.#loadLine(actor,key);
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
    await this.#redraw(["results"]);
  }
  static async #toggleVariants(event,target) {
    const key=target.dataset.presetKey;
    if(!this.#expanded.delete(key))this.#expanded.add(key);
    await this.#redraw(["results"]);
  }
  static #addChosen(event,target) {
    const uuid=this.#uuid,key=this.#selected,preset=PERSONAL_PRESETS[key];
    if(!uuid||!preset||!enabled(target))return;
    const {destination,fuse,delay}=this.#options,view=catalogueView({t,sheetId:this.id,presets:PERSONAL_PRESETS,publications:worldPublications(),selected:key,destination,fuse,delay,radioAllowed:this.#radioAllowed(),target:this.#target()});
    const options=!view.fuse?{}:view.fuse==="timer"?{grenadeDelay:delay}:{grenadeFuse:view.fuse};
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
