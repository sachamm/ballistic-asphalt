// SPDX-License-Identifier: GPL-3.0-only
// The Vehicle Blueprint (UI/UX Workbench spec §4.3, §5.1–§5.3): the owner's view of a vehicle, or its Public Exterior.
// They are two parts with two templates, and a window only ever holds the one its viewer may have. Taking inspection
// away removes the owner's part at once, whatever the window is doing, and nothing typed or pending is saved.
// This window reads and asks: every change goes through the GM's client, apart from the GM's own Workshop lock.
import {bodyDisplayName} from "../data/stock-designs.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {canInspectEquipment} from "../rules/equipment.mjs";
import {mechanicRefusal} from "../rules/refit-access.mjs";
import {counterDimensions} from "../rules/vehicles.mjs";
import {designFor,encounter,requestGmQueryResult,tokenPose} from "../services/gameplay.mjs";
import {mayCreate} from "../services/owned-assets.mjs";
import {pendingPaidArmorPreview} from "../services/workshop.mjs";
import {WORKSHOP_POLICY_SETTING,effectiveWorkshopAccess} from "../services/workshop-access.mjs";
import {arcInsetSvg,wireframeFittings} from "./blueprint-svg.mjs";
import {EquipmentCatalogueApp} from "./equipment-catalogue.mjs";
import {FIRING_ARC_REACH,firingArcPlan} from "./firing-arc-overlay.mjs";
import {SheetLifecycleMixin,VEHICLE_REFIT_SHEET,announceLiveText} from "./sheet-lifecycle.mjs";
import {blueprintPublicView,blueprintView} from "./view-models/blueprint-view-vm.mjs";
import {buildPublicVehicleVM} from "./view-models/public-vehicle-vm.mjs";
import {buildVehicleSchematicVM} from "./view-models/vehicle-schematic-vm.mjs";
import {seesDecoys} from "./weapon-concealment.mjs";
import {workshopCoordinator} from "./workshop-coordinator.mjs";

export {VEHICLE_REFIT_SHEET};
const {HandlebarsApplicationMixin}=foundry.applications.api,{ActorSheetV2}=foundry.applications.sheets;
const ID="ballistic-asphalt",L="BA.Blueprint.",PRIVATE='[data-application-part="view"]';
const t=(key,data)=>data?game.i18n.format(key,data):game.i18n.localize(key);
const part=name=>({template:`systems/${ID}/templates/vehicle-blueprint-${name}.hbs`});
const plain=item=>({id:item.id,name:item.name,type:item.type,system:item.system});
const LIVE=["[data-sheet-announcer]","[data-sheet-alert]"];

export class VehicleBlueprintSheet extends SheetLifecycleMixin(HandlebarsApplicationMixin(ActorSheetV2)) {
  // Not a form: this window has no field of the record in it, so closing it has nothing to submit.
  static DEFAULT_OPTIONS={
    tag:"section",classes:[ID,"ba-blueprint-window"],position:{width:920,height:720},viewPermission:2,window:{resizable:true,contentClasses:["ba-blueprint"]},
    actions:{
      selectItem:function(event,{dataset}){return this._select({kind:"item",id:dataset.itemId});},
      selectFacing:function(event,{dataset}){return this._select({kind:"facing",key:dataset.facing});},
      openItem:function(event,{dataset}){if(this._private())this.document.items.get(dataset.itemId)?.sheet.render({force:true});},
      openCatalogue:function(event,target){if(this._private())EquipmentCatalogueApp.open(this.document,{opener:target});},
      toggleWorkshop:function(){return this._toggleWorkshop();},
      installArmor:function(event,{dataset}){const {mechanic,tools}=this._paidChoice();return this._run(()=>this._ask("installArmor",{stock:dataset.stock,person:mechanic,tools}));},
      previewClearArmor:function(event,{dataset}){return this._previewClear(dataset.stock);},
      confirmClearArmor:function(){return this._confirmClear();},
      cancelClearArmor:function(){this._clear=null;return this._redraw();},
      deployToken:function(){return this._run(()=>this._ask("deployOwnedToken",{}));}
    }
  };
  static PARTS={view:part("view"),public:part("public")};

  _selected=null;_paid={};_clear=null;_busy=false;_status="";_failed=false;_epoch=0;_shown=null;_decoys=false;_activeDrag=null;_deferredRender=false;_watched=null;
  get [VEHICLE_REFIT_SHEET](){return true;}

  // --- Which page ---------------------------------------------------------------------------------------------------------
  _audience(){return !this.document.testUserPermission(game.user,"OBSERVER")?"none":canInspectEquipment(this.document,game.user)?"view":"public";}
  _private(){return this._shown==="view"&&this._audience()==="view";}
  _canRender(options){return this.rendered&&!this.document.testUserPermission(game.user,"OBSERVER")?false:super._canRender(options);}
  _configureRenderOptions(options) {
    options.baAudience=this._audience();options.baEpoch=this._epoch;
    // Always the whole page, and only the one: a caller can't ask for the other part.
    delete options.parts;
    super._configureRenderOptions(options);
    this._shown=options.baAudience;
  }
  _configureRenderParts(options) {
    const parts=super._configureRenderParts(options),{baAudience}=options;
    return parts[baAudience]?{[baAudience]:parts[baAudience]}:{};
  }
  // Rights can go while a page is being drawn. What was prepared for them is dropped, not shown.
  _replaceHTML(result,content,options) {
    const current=options.baEpoch===this._epoch&&options.baAudience===this._audience();
    for(const old of content.querySelectorAll("[data-application-part]"))if(old.dataset.applicationPart!==this._audience()){old.remove();delete this.parts?.[old.dataset.applicationPart];}
    if(!current)return;
    // The two message lines are kept, so that what is written in them later is read out.
    const lines=LIVE.map(selector=>content.querySelector(selector));
    super._replaceHTML(result,content,options);
    LIVE.forEach((selector,index)=>{const line=content.querySelector(selector);if(line&&lines[index]&&line!==lines[index])line.replaceWith(lines[index]);});
  }

  // --- What is shown ------------------------------------------------------------------------------------------------------
  // The public page gets no document, Items or editing flags: its context holds the public view and nothing beside it.
  async _prepareContext(options) {
    this._gmConnected=Boolean(game.users?.activeGM);
    if((options?.baAudience??this._audience())!=="view")return {view:this._publicView()};
    return {...await super._prepareContext(options),view:this._ownerView()};
  }
  _seesDecoys() {
    const view=globalThis.canvas;
    return seesDecoys(this.document,{ready:Boolean(view?.ready&&view.scene?.id&&view.tokens),sceneId:view?.scene?.id,tokens:view?.tokens?.placeables??[]},tokenPose);
  }
  _publicView() {
    const {name,system}=this.document;
    this._decoys=this._seesDecoys();
    const vm=buildPublicVehicleVM({vehicle:{name,system},items:this.document.items.contents,state:encounter(),seesDecoysOverride:this._decoys});
    return blueprintPublicView({t,sheetId:this.id,bodyName:bodyDisplayName(vm.body),vm});
  }
  _access() {
    const actor=this.document,open=actor.flags?.[ID]?.workshopOpen===true;
    return {open,access:effectiveWorkshopAccess({policy:game.settings.get(ID,WORKSHOP_POLICY_SETTING),initialized:actor.system.initialized,encounterActive:encounter().active,role:game.user,ownership:actor.testUserPermission(game.user,"OWNER")?"OWNER":null,workshopOpenFlag:open})};
  }
  _ownerView() {
    const actor=this.document,{system}=actor,items=actor.items.contents.map(plain),{access,open}=this._access(),active=encounter().active===true;
    // A design that can't be worked out is still drawn; its view model says which totals are missing.
    let constructionResult=null;try{constructionResult=designFor(actor);}catch{/* The view model names the problem. */}
    const vm=buildVehicleSchematicVM({vehicle:{name:actor.name,system},items,constructionResult,mode:"view"}),selected=this._kept(vm,items);
    return blueprintView({t,sheetId:this.id,name:actor.name,bodyName:bodyDisplayName(vm.body),vm,items,selected,arc:this._arc(selected),fittings:wireframeFittings({vehicle:{system},items}),
      crewName:id=>game.actors.get(id)?.name??t(`${L}Crate.Nobody`),access,workshopOpen:open,gm:game.user.isGM,encounterActive:active,initialized:system.initialized===true,
      paid:{stock:system.service?.armorStock??[],log:system.service?.log??[],...this._paidChoice(),refusal:this._paidRefusal(active)},clear:this._clear,deploy:{refusal:this._deployRefusal(active,vm)},
      busy:this._busy,status:this._status,failed:this._failed});
  }
  // A selected Item or facing that is no longer there is let go.
  _kept(vm,items) {
    const now=this._selected;
    if(now?.kind==="item"&&!items.some(item=>item.id===now.id))this._selected=null;
    if(now?.kind==="facing") {
      const [board,face]=now.key.includes(":")?now.key.split(":"):["",now.key],rows=board==="sidecar"?vm.sidecarBoard?.facings:board==="bedBox"?vm.bedBoxBoard?.facings:vm.facings;
      if(!rows?.some(row=>row.facing===face))this._selected=null;
    }
    return this._selected;
  }
  // The selected weapon's arc around a counter of this body that stands at the origin and faces up.
  _arc(selected) {
    const actor=this.document,weapon=selected?.kind==="item"?actor.items.get(selected.id):null;
    if(weapon?.type!=="weapon")return null;
    const plan=firingArcPlan({actor,weapon,user:game.user,counter:{sceneId:"inset",scale:1,pose:{x:0,y:0,rotation:0},...counterDimensions(actor.system.design.body)}});
    return {svg:plan.ready?arcInsetSvg(plan.overlay,{reach:FIRING_ARC_REACH}):"",text:plan.text};
  }
  _paidChoice() {
    const mechanics=game.actors.contents.filter(actor=>actor.type==="driver"&&mechanicRefusal(actor,game.user)===null).map(({id,name})=>({id,name})).sort((a,b)=>a.name.localeCompare(b.name));
    return {mechanics,mechanic:mechanics.some(({id})=>id===this._paid.mechanic)?this._paid.mechanic:mechanics[0]?.id??"",tools:this._paid.tools??"basic"};
  }
  _paidRefusal(active) {
    if(!this.isEditable)return t(`${L}Paid.NotEditable`);
    if(active)return t(`${L}Paid.Encounter`);
    if(!this.document.system.initialized)return t(`${L}Paid.NotBuilt`);
    return burnedWreckRefusal(this.document.system,"refit")||(this._gmConnected?"":t(`${L}NoGm`));
  }
  _deployRefusal(active,vm) {
    const {document:actor}=this,{user}=game;
    return actor.isToken||!this.isEditable?t(`${L}Deploy.WorldOnly`):!actor.system.initialized||!vm.totals.valid?t(`${L}Deploy.NotBuilt`):!mayCreate(user,"TOKEN_CREATE")?t(`${L}Deploy.Off`)
      :active&&!user.isGM?t(`${L}Deploy.Encounter`):this._gmConnected?"":t(`${L}NoGm`);
  }

  // --- Listening ----------------------------------------------------------------------------------------------------------
  // Nothing can be dropped here or dragged from here; equipment is changed in the Builder.
  _canDragStart(){return false;}
  _canDragDrop(){return false;}
  async _onRender(context,options) {
    await super._onRender(context,options);
    if(this._closing||!this.rendered)return;
    this.element.dataset.baAppRoot="";
    this.domScope.on(this.element,"change",event=>{const key=event.target.dataset?.paidChoice;if(key)this._paid[key]=event.target.value;});
    this._watch();
    this._checkAccess();
  }
  _watch() {
    const hooks=this.hookRegistry;
    if(this._watched===hooks||hooks.disposed)return;
    this._watched=hooks;
    const redraw=()=>void this._redraw(),own=actor=>actor.uuid===this.document.uuid;
    // Rights that are taken away take effect now, not with the next drawing of the window.
    hooks.on("updateActor",actor=>{if(own(actor))this._checkAccess();});
    hooks.on("updateUser",user=>{if(user.id===game.user.id){this._checkAccess();hooks.schedule(redraw);}});
    hooks.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged"],redraw,{coalesce:true});
    hooks.onMany(["createActor","updateActor","deleteActor"],redraw,{filter:actor=>actor.type==="driver"&&this._shown==="view",coalesce:true});
    // A counter that comes within an inch, or leaves, changes what the public page may tell. Nothing else on the map does.
    hooks.onMany(["createToken","updateToken","deleteToken","sightRefresh","visibilityRefresh","canvasReady","canvasTearDown"],()=>{if(this._shown==="public"&&this._seesDecoys()!==this._decoys)redraw();},{coalesce:true});
  }
  // Open, or being redrawn: Foundry calls a window that is being redrawn "not rendered". A redraw asked for then waits its
  // turn, and one asked of a closed window does nothing. It isn't forced, which would bring the window to the front.
  _live(){return Boolean(this.element)&&!this._closing;}
  _redraw(){return this._live()?this.render():undefined;}
  /** Holds redraws while something is dragged over the window. Losing access ends the hold; see _purge. */
  holdRedraw(drag){this._activeDrag=drag??{};}
  releaseRedraw(){this._activeDrag=null;if(!this._deferredRender)return undefined;this._deferredRender=false;return this._redraw();}
  async render(...args) {
    if(this._activeDrag&&this._live()){this._deferredRender=true;return this;}
    return super.render(...args);
  }

  // --- Losing access ------------------------------------------------------------------------------------------------------
  /** Compares this user's rights with the page shown, and drops at once what they may no longer see. */
  _checkAccess() {
    const now=this._audience();
    if(now==="none")return this._purge(true);
    if(now==="public"&&this._shown==="view")return this._purge(false);
    if(now==="view"&&this._shown==="public")void this._redraw();
  }
  _purge(gone) {
    // A page being drawn and an answer still on its way both belong to the access that is gone.
    this._epoch++;this._shown=gone?"none":"public";
    this._selected=null;this._paid={};this._clear=null;this._busy=false;this._status="";this._failed=false;this._activeDrag=null;this._deferredRender=false;
    workshopCoordinator.forget(this.document.uuid);
    this._domScope?.abort();
    const root=this.element,tooltip=game.tooltip;
    if(root) {
      if(tooltip?.element&&root.contains(tooltip.element))tooltip.deactivate();
      for(const line of root.querySelectorAll(LIVE.join(",")))line.textContent="";
      for(const page of root.querySelectorAll(PRIVATE))page.remove();
    }
    for(const app of [...foundry.applications.instances?.values?.()??[]])if(app!==this&&app.document?.documentName==="Item"&&app.document.parent===this.document)void app.close({animate:false});
    if(!this._live())return;
    if(gone)void this.close({animate:false});else void this.render();
  }
  _onDisposeLifecycle(){this._watched=null;this._selected=null;this._clear=null;this._status="";this._failed=false;this._activeDrag=null;this._deferredRender=false;}

  // --- Commands -----------------------------------------------------------------------------------------------------------
  _alert(text){const line=this.element?.querySelector("[data-sheet-alert]");if(line)line.textContent=text;}
  async _select(next) {
    if(!this._private())return;
    const same=this._selected?.kind===next.kind&&(this._selected.id??this._selected.key)===(next.id??next.key);
    this._selected=same?null:next;
    await this._redraw();
    const heading=this.element?.querySelector("[data-inspector-heading]")?.textContent;
    if(!same&&heading)announceLiveText(this.element,t(`${L}Inspector.Shown`,{name:heading}));
  }
  // One at a time. The answer is shown and read out, a refusal as an alert. One that arrives after access was lost isn't.
  async _run(task) {
    if(this._busy||!this._private())return;
    const epoch=this._epoch;
    this._busy=true;this._status="";this._alert("");
    await this._redraw();
    let text="",failed=false;
    try{if(epoch!==this._epoch)return;text=await task();}catch(error){failed=true;text=error.message??String(error);}
    if(epoch!==this._epoch)return;
    this._busy=false;
    if(!this._live())return;
    this._status=text;this._failed=failed;
    await this._redraw();
    if(epoch!==this._epoch||!this._live())return;
    if(failed)this._alert(text);else announceLiveText(this.element,text);
  }
  async _ask(action,payload) {
    const {status,result}=await requestGmQueryResult(action,this.document.uuid,payload,{quiet:true}),text=typeof result==="string"?result:result?.text??"";
    if(["complete","partial"].includes(status))return text;
    throw Object.assign(new Error(text||t("BA.Hub.NoAnswer")),{unconfirmed:status==="unconfirmed"});
  }
  _toggleWorkshop() {
    return this._run(async()=>{
      const {open,access}=this._access();
      if(!access.canToggleWorkshopLock)throw new Error(access.reason??t(`${L}Workshop.GmOnly`));
      await this.document.update({[`flags.${ID}.workshopOpen`]:!open});
      return t(`${L}Workshop.${open?"Relocked":"Opened"}`);
    });
  }
  // The record is read here, so looking at it writes nothing. The version read is the one the GM's client compares.
  async _previewClear(stock) {
    if(this._busy||!this._private()||!game.user.isGM)return;
    try{this._clear={...pendingPaidArmorPreview(this.document,stock),operationId:foundry.utils.randomID(20)};}
    catch(error){this._clear=null;this._alert(error.message);return;}
    await this._redraw();
    this.element?.querySelector('[data-action="confirmClearArmor"]')?.focus();
  }
  // With no answer the same request is kept, so that asking again can't clear a second record.
  _confirmClear() {
    const pending=this._clear;
    if(!pending)return undefined;
    return this._run(async()=>{
      try{const text=await this._ask("clearPendingPaidArmor",{stock:pending.stock,confirm:true,operationId:pending.operationId,baseActorVersion:pending.baseActorVersion});this._clear=null;return text;}
      catch(error){if(!error.unconfirmed)this._clear=null;throw error;}
    });
  }
}
