// SPDX-License-Identifier: GPL-3.0-only
// The Vehicle Blueprint (UI/UX Workbench spec §4.3, §5.1–§5.3): the owner's view of a vehicle, or its Public Exterior.
// They have separate templates, and a window only ever holds the one its viewer may have. Taking inspection
// away removes the owner's part at once, whatever the window is doing, and nothing typed or pending is saved.
// This window reads and asks: every change goes through the GM's client, apart from the GM's own Workshop lock.
import {INSTALLABLE_PRESETS} from "../data/equipment.mjs";
import {interiorOrder,interiorOrderOffered} from "../rules/interior-layout.mjs";
import {actorVersion} from "../services/operation-receipts.mjs";
import {worldPublications} from "../services/publications.mjs";
import {currentRuleset,worldRuleset} from "../services/ruleset.mjs";
import {lowTechCampaignOn} from "../services/low-tech-campaign.mjs";
import {assertPaidArmorReserved} from "../services/purchases.mjs";
import {checkBuildSources} from "../services/workshop-build.mjs";
import {BlueprintDraft} from "./blueprint-draft.mjs";
import {blueprintEditView,designFields,designPatch,dropState,moveCrate} from "./view-models/blueprint-edit-vm.mjs";
import {bodyDisplayName} from "../data/stock-designs.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {canInspectEquipment} from "../rules/equipment.mjs";
import {mechanicRefusal} from "../rules/refit-access.mjs";
import {counterDimensions} from "../rules/vehicles.mjs";
import {designFor,encounter,requestAction,requestGmQueryResult,tokenPose,usesGmQuery} from "../services/gameplay.mjs";
import {configurationRows,readConfiguration} from "./view-models/blueprint-config.mjs";
import {mayCreate} from "../services/owned-assets.mjs";
import {pendingPaidArmorPreview} from "../services/workshop.mjs";
import {arcInsetSvg,wireframeFittings} from "./blueprint-svg.mjs";
import {EquipmentCatalogueApp} from "./equipment-catalogue.mjs";
import {FIRING_ARC_REACH,firingArcPlan} from "./firing-arc-overlay.mjs";
import {SheetLifecycleMixin,VEHICLE_REFIT_SHEET,announceLiveText} from "./sheet-lifecycle.mjs";
import {blueprintPublicView,blueprintView} from "./view-models/blueprint-view-vm.mjs";
import {buildPublicVehicleVM} from "./view-models/public-vehicle-vm.mjs";
import {buildVehicleSchematicVM} from "./view-models/vehicle-schematic-vm.mjs";
import {seesDecoys} from "./weapon-concealment.mjs";
import {vehicleAccess,workshopCoordinator} from "./workshop-coordinator.mjs";

export {VEHICLE_REFIT_SHEET};
const {HandlebarsApplicationMixin}=foundry.applications.api,{ActorSheetV2}=foundry.applications.sheets;
const ID="ballistic-asphalt",L="BA.Blueprint.",B=L+"Builder.",PRIVATE='[data-application-part="view"],[data-application-part="edit"]';
const t=(key,data)=>data?game.i18n.format(key,data):game.i18n.localize(key);
const part=name=>({template:`systems/${ID}/templates/vehicle-blueprint-${name}.hbs`});
const plain=item=>({id:item.id,name:item.name,type:item.type,system:item.system});
const LIVE=["[data-sheet-announcer]","[data-sheet-alert]"];

export class VehicleBlueprintSheet extends SheetLifecycleMixin(HandlebarsApplicationMixin(ActorSheetV2)) {
  // Draft inputs never submit to Foundry. Only the explicit Workshop command writes.
  static DEFAULT_OPTIONS={
    tag:"section",classes:[ID,"ba-blueprint-window"],position:{width:920,height:720},viewPermission:2,window:{resizable:true,contentClasses:["ba-blueprint"]},
    actions:{
      configureVehicle:function(event,target){return this._configureVehicle(target);},
      selectItem:function(event,{dataset}){return this._select({kind:"item",id:dataset.itemId});},
      selectFacing:function(event,{dataset}){return this._select({kind:"facing",key:dataset.facing});},
      openItem:function(event,{dataset}){if(this._private())this.document.items.get(dataset.itemId)?.sheet.render({force:true});},
      openCatalogue:function(event,target){return this._openCatalogue(target);},
      editBuild:function(){return this._enterEdit();},
      builderStep:function(event,{dataset}){return this._go(Number(dataset.step),dataset.focus);},
      acceptBody:function(){return this._changeDraft(draft=>draft.accept());},
      cancelBody:function(){if(this._editing()){this._draft.cancel();this._proposedBody=null;return this._go(1,"body");}},
      moveCrate:function(event,{dataset}){return this._moveCrate(dataset);},
      removeInstall:function(event,{dataset}){return this._changeDraft(draft=>draft.removeInstall(Number(dataset.index)));},
      undoBuild:function(){return this._changeDraft(draft=>draft.undo());},
      discardBuild:function(){return this._discardBuild();},
      saveBuild:function(){return this._saveBuild();},
      resetBuild:function(){return this._saveBuild(true);},
      recoverBuild:function(event,{dataset}){return this._recoverBuild(dataset.mode);},
      toggleWorkshop:function(){return this._toggleWorkshop();},
      installArmor:function(event,{dataset}){const {mechanic,tools}=this._paidChoice();return this._run(()=>this._ask("installArmor",{stock:dataset.stock,person:mechanic,tools}));},
      previewClearArmor:function(event,{dataset}){return this._previewClear(dataset.stock);},
      confirmClearArmor:function(){return this._confirmClear();},
      cancelClearArmor:function(){this._clear=null;return this._redraw();},
      deployToken:function(){return this._run(()=>this._ask("deployOwnedToken",{}));}
    }
  };
  static PARTS={view:part("view"),edit:part("edit"),public:part("public")};

  _selected=null;_paid={};_clear=null;_busy=false;_status="";_failed=false;_epoch=0;_shown=null;_decoys=false;_watched=null;
  get [VEHICLE_REFIT_SHEET](){return true;}

  // --- Which page ---------------------------------------------------------------------------------------------------------
  _audience(){return !this.document.testUserPermission(game.user,"OBSERVER")?"none":!canInspectEquipment(this.document,game.user)?"public":this._draft?"edit":"view";}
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
    const audience=this._audience();
    if(!["view","edit"].includes(audience)||options?.baAudience&&options.baAudience!==audience)return {view:this._publicView()};
    const context=await super._prepareContext(options);
    if(this._audience()!==audience)return {view:this._publicView()};
    return {...context,view:audience==="edit"?this._editView():this._ownerView()};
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
  _access(){return {open:this.document.flags?.[ID]?.workshopOpen===true,access:vehicleAccess(this.document)};}
  _ownerView() {
    const actor=this.document,{system}=actor,items=actor.items.contents.map(plain),{access,open}=this._access(),state=encounter(),active=state.active===true;
    // A design that can't be worked out is still drawn; its view model says which totals are missing.
    let constructionResult=null;try{constructionResult=designFor(actor);}catch{/* The view model names the problem. */}
    const vm=buildVehicleSchematicVM({vehicle:{name:actor.name,system},items,constructionResult,mode:"view"}),selected=this._kept(vm,items);
    const view=blueprintView({t,sheetId:this.id,ruleset:currentRuleset(state),name:actor.name,bodyName:bodyDisplayName(vm.body),vm,items,selected,arc:this._arc(selected),fittings:wireframeFittings({vehicle:{system},items}),
      crewName:id=>game.actors.get(id)?.name??t(`${L}Crate.Nobody`),access,workshopOpen:open,gm:game.user.isGM,encounterActive:active,initialized:system.initialized===true,
      paid:{stock:system.service?.armorStock??[],log:system.service?.log??[],...this._paidChoice(),refusal:this._paidRefusal(active)},clear:this._clear,deploy:{refusal:this._deployRefusal(active,vm)},
      busy:this._busy,status:this._status,failed:this._failed});
    if(this.isEditable&&workshopCoordinator.buildRecovery(actor.uuid))view.editLabel=t(B+"Resume");
    else if(access.allowed&&this.isEditable)view.editLabel=t(B+(this._return?"Return":"Edit"));
    if(this._canConfigure()){
      view.configuration=this._configuration(constructionResult?.spaces);
      view.configVersion=actorVersion(actor);
    }
    return view;
  }
  _canConfigure(){
    const actor=this.document;
    return this._private()&&this.isEditable&&game.users?.activeGM&&!encounter().active&&
      vehicleAccess(actor).allowed&&!workshopCoordinator.hasDraft(actor.uuid)&&!workshopCoordinator.blockOf(actor.uuid)&&
      !burnedWreckRefusal(actor.system,"refit");
  }
  _configuration(spaces){
    try{
      return configurationRows({actor:this.document,actors:game.actors.contents,user:game.user,
        publications:worldPublications(),ruleset:worldRuleset(),spaces,t});
    }catch(error){
      console.warn("Ballistic Asphalt | Vehicle setup unavailable",error);
      return [];
    }
  }
  _configureVehicle(target){
    if(this._busy||!this._canConfigure())return;
    const root=target.closest("[data-config-row]"),key=root?.dataset.configRow;
    const version=actorVersion(this.document);
    if(root?.dataset.version!==version)return this._alert(t(L+"Config.changed"));
    let spaces;
    try{spaces=designFor(this.document).spaces;}catch{/* Other configuration can repair a broken design. */}
    const row=this._configuration(spaces).find(r=>r.key===key);
    if(!row)return this._alert(t(L+"Config.changed"));
    let payload;
    try{payload=readConfiguration(row,root,t);}
    catch(error){this._alert(error.message);return;}
    return this._run(async()=>{
      if(!this._canConfigure()||version!==actorVersion(this.document)||!this._configuration(spaces).some(r=>r.key===key))
        throw new Error(t(L+"Config.changed"));
      if(usesGmQuery(row.action))return this._ask(row.action,payload);
      const message=await requestAction(row.action,this.document.uuid,payload);
      if(!message)throw new Error(t("BA.Hub.NoAnswer"));
      return t(L+"Config.sent");
    });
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
    if(workshopCoordinator.buildRecovery(actor.uuid))return t(B+"Waiting");
    return actor.isToken||!this.isEditable?t(`${L}Deploy.WorldOnly`):!actor.system.initialized||!vm.totals.valid?t(`${L}Deploy.NotBuilt`):!mayCreate(user,"TOKEN_CREATE")?t(`${L}Deploy.Off`)
      :active&&!user.isGM?t(`${L}Deploy.Encounter`):this._gmConnected?"":t(`${L}NoGm`);
  }

  // --- Listening ----------------------------------------------------------------------------------------------------------
  // Only the Catalogue binding handles drops. Never run the base sheet’s Item drop handler.
  _canDragStart(){return false;}
  _canDragDrop(){return false;}
  async _onRender(context,options) {
    await super._onRender(context,options);
    if(this._closing||!this.rendered)return;
    this.element.dataset.baAppRoot="";
    this.domScope.on(this.element,"change",event=>{const key=event.target.dataset?.paidChoice;if(key)this._paid[key]=event.target.value;});
    if(this._private()||this._editing()){
      this._bindCatalogue();
      if(this._editing())this.domScope.on(this.element,"change",event=>this._fieldChange(event.target));
    }
    this._watch();
    this._checkAccess();
    if(this._focusAfterReview){
      this._focusAfterReview=false;
      if(this._editing())this.element.ownerDocument?.getElementById(this.id+"-heading")?.focus();
    }
  }
  _watch() {
    const hooks=this.hookRegistry;
    if(this._watched===hooks||hooks.disposed)return;
    this._watched=hooks;
    const redraw=()=>void this._redraw(),token=this.document.isToken?this.document.token:null;
    // Rights that are taken away take effect now, not with the next drawing of the window.
    // A counter with its own copy of the vehicle takes its rights from the vehicle it was copied from, which has the same id,
    // or from the counter itself.
    hooks.on("updateActor",actor=>{if(actor.id===this.document.id){this._checkAccess();if(this._draft)hooks.schedule(redraw);}});
    if(token)hooks.on("updateToken",changed=>{if(changed.uuid===token.uuid)this._checkAccess();});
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
  // While something from the Catalogue is dragged for this vehicle, a redraw waits for the drop. Losing access ends the
  // drag and forgets the wait; see _purge.
  async render(...args) {
    if(this._live()&&["view","edit"].includes(this._shown)&&["public","none"].includes(this._audience())){
      this._purge(this._audience()==="none");return this;
    }
    if(this._live()&&workshopCoordinator.deferRender(this.document.uuid,this,()=>void this._redraw()))return this;
    return super.render(...args);
  }

  // --- Losing access ------------------------------------------------------------------------------------------------------
  /** Compares this user's rights with the page shown, and drops at once what they may no longer see. */
  _checkAccess() {
    const now=this._audience();
    if(now==="none")return this._purge(true);
    if(now==="public"&&(this._draft||this._shown==="view"))return this._purge(false);
    if(now==="view"&&this._shown==="public")void this._redraw();
  }
  _purge(gone,forgotten=false,closing=false) {
    // A page being drawn and an answer still on its way both belong to the access that is gone.
    this._epoch++;this._shown=gone?"none":"public";
    this._selected=null;this._paid={};this._clear=null;this._busy=false;this._status="";this._failed=false;
    // Ends a drag for this vehicle too, and drops the redraws that waited for it.
    this._domScope?.abort();
    this._cancelBuilder();
    if(!forgotten)workshopCoordinator.forget(this.document.uuid);
    const root=this.element,tooltip=game.tooltip;
    if(root) {
      if(tooltip?.element&&root.contains(tooltip.element))tooltip.deactivate();
      for(const line of root.querySelectorAll(LIVE.join(",")))line.textContent="";
      for(const page of root.querySelectorAll(PRIVATE)){page.remove();delete this.parts?.[page.dataset.applicationPart];}
    }
    for(const app of [...foundry.applications.instances?.values?.()??[]])if(app!==this&&app.document?.documentName==="Item"&&app.document.parent===this.document)void app.close({animate:false});
    if(!this._live()||closing)return;
    if(gone)void this.close({animate:false});else void this.render();
  }
  _cancelBuilder(preserve=false){
    const prompt=this._prompt;this._prompt=null;
    if(prompt?.dialog)void prompt.dialog.close({animate:false});
    this._detach(false,preserve?this._pending:null);this._return=false;this._preview=null;this._dragPaint=null;
  }
  _onDisposeLifecycle(){
    this._epoch++;this._busy=false;
    this._cancelBuilder(Boolean(this._pending&&this._audience()==="edit"&&!this._isDocumentDeleted()));
    this._watched=null;this._selected=null;this._clear=null;this._status="";this._failed=false;
  }

  // --- Local construction -------------------------------------------------------------------------------------------------
  _draft=null;_step=1;_proposedBody=null;_pending=null;_return=false;_prompt=null;_preview=null;_dragPaint=null;
  _editing(){return this._draft&&this._audience()==="edit"&&!this._closing;}
  _writable(){return this._editing()&&this.isEditable&&vehicleAccess(this.document).allowed;}
  stagingRefusal(){
    return !this._writable()||this._busy||this._pending||this._prompt||this._draft.review?t(B+"Waiting"):"";
  }
  async _enterEdit(){
    const actor=this.document;
    if(!this._private()||this._busy||!this.isEditable)return;
    const recovery=workshopCoordinator.buildRecovery(actor.uuid);
    if(!vehicleAccess(actor).allowed&&!recovery)return;
    const draft=recovery?.draft??new BlueprintDraft({vehicle:actor.toObject(),items:actor.items.contents.map(item=>item.toObject()),
      baseActorVersion:actorVersion(actor),context:{ruleset:worldRuleset(),lowTech:lowTechCampaignOn()},publications:worldPublications()});
    this._draft=draft;this._pending=recovery?.pending??null;this._step=recovery?6:1;this._clear=null;this._status="";this._failed=false;
    try{
      workshopCoordinator.attachDraft(actor.uuid,this,draft,()=>{this._step=5;this._status="";});
    }catch(error){this._draft=null;this._pending=null;this._alert(error.message);return;}
    await this._go(this._step);
  }
  _detach(discard=false,pending=null){
    if(!this._draft)return;
    const {uuid}=this.document;
    if(discard){
      this._draft.discard();
      workshopCoordinator.discardDraft(uuid,this);
    }
    this._draft=null;this._proposedBody=null;this._pending=null;this._preview=null;this._dragPaint=null;
    workshopCoordinator.detachDraft(uuid,this,pending);
  }
  _fieldInput(){
    return {system:this._draft.system,access:vehicleAccess(this.document),t,publications:worldPublications(),ruleset:currentRuleset(encounter())};
  }
  _projections(){
    const draft=this._draft,system=draft.system,errors=[];
    let items=[],stats=null,reservationError="";
    try{
      items=draft.virtualItems;
      stats=draft.validate();
      errors.push(...stats.errors);
      if(system.service?.armorStock?.length){
        try{
          assertPaidArmorReserved({system},(armor,sidecarArmor,bedBoxArmor,sidecarAttached)=>
            designFor(this.document,items,{design:system.design,armor,sidecarArmor,bedBoxArmor,sidecarAttached}),this.document.system.design);
        }catch(error){reservationError=error.message;errors.push(reservationError);}
      }
      checkBuildSources(system.design,system.initialized?this.document.system.design:{},items,worldPublications());
    }catch(error){errors.push(error.message);}
    return {vehicle:{system},items,constructionResult:stats,errors,reservationError};
  }
  _editView(){
    const input=this._fieldInput(),{access}=input,draft=this._draft,projection=this._projections();
    const vm=buildVehicleSchematicVM({...projection,mode:"edit"});
    const block=workshopCoordinator.blockOf(this.document.uuid),pending=this._pending;
    const recovery=pending?{label:t(B+(pending.partial?"Partial":"Unknown")),text:pending.text,
      retry:!pending.partial&&access.allowed,finish:pending.partial&&access.allowed}:null;
    return blueprintEditView({...input,sheetId:this.id,name:this.document.name,vm,step:this._step,
      changes:draft.changes,dirty:draft.dirty,review:draft.review,proposedBody:this._proposedBody,
      names:new Map(this.document.items.contents.map(item=>[item.id,item.name])),
      crewName:id=>game.actors.get(id)?.name??t(L+"Crate.Nobody"),
      status:this._status,failed:this._failed,busy:this._busy,recovery,
      blocked:access.reason||(!this.isEditable?t(L+"Paid.NotEditable"):!pending&&block?.text||""),
      errors:projection.errors,reservationError:projection.reservationError,usedSpaces:vm.totals.usedSpaces,spaces:vm.totals.spaces});
  }
  async _go(step,focus="heading"){
    if(!this._editing()||!Number.isInteger(step)||step<1||step>6||this._draft.review&&step!==1)return;
    this._step=step;
    await this._redraw();
    if(!this._editing())return;
    const find=key=>this.element.ownerDocument?.getElementById(this.id+"-"+key);
    const target=find(focus);
    (target&&!target.disabled?target:find("heading"))?.focus();
  }
  _changeDraft(change){
    if(!this._writable()||this._busy||this._pending||this._prompt||workshopCoordinator.blockOf(this.document.uuid))return;
    const draft=this._draft;
    try{
      const reviewing=Boolean(draft.review),changed=change(draft);
      this._alert("");
      if(changed===false)return;
      this._status="";this._failed=false;
      if(draft.review)return this._go(1,"review");
      this._focusAfterReview=reviewing;
      workshopCoordinator.touchDraft(this.document.uuid,this);
    }catch(error){this._alert(error.message);}
  }
  _fieldChange(field){
    const {design:key,armor,face,layer}=field.dataset;
    if(!key&&!armor)return;
    return this._changeDraft(draft=>{
      if(field.validity?.valid===false)throw new Error(t(B+"BadNumber"));
      const input=this._fieldInput(),d=input.system.design;
      if(armor){
        const n=field.valueAsNumber;
        if(!Number.isSafeInteger(n)||n<0)throw new Error(t(B+"BadNumber"));
        return draft.setArmor(armor,face,{[layer]:n});
      }
      const spec=designFields(input).find(row=>row.key===key&&row.step===this._step);
      if(!spec||spec.locked)return false;
      const value=spec.options?spec.options.find(row=>String(row.value)===field.value)?.value:spec.flag?field.checked:field.valueAsNumber;
      if(value===undefined||typeof value==="number"&&(!Number.isSafeInteger(value)||value<0))throw new Error(t(B+"BadNumber"));
      const patch=designPatch(d,spec,value);
      if(key==="body"){
        draft.proposeBody(value,patch);this._proposedBody=value;
      }else draft.editDesign(patch);
    });
  }
  _moveCrate({index,delta}){
    this._changeDraft(draft=>{
      const {design}=draft.system;
      if(!interiorOrderOffered(design))return false;
      const next=moveCrate(interiorOrder(design),Number(index),Number(delta));
      if(!next)return false;
      draft.editDesign({interiorOrder:next});
    });
  }

  // --- Cross-window preview -----------------------------------------------------------------------------------------------
  _openCatalogue(target){
    if(!this._private()&&this.stagingRefusal())return;
    return EquipmentCatalogueApp.open(this.document,{opener:target,blueprint:this,mode:this._draft?"edit":"view",destinationId:target.dataset.destination});
  }
  _bindCatalogue(){
    const root=this.element,{uuid}=this.document,{signal}=this.domScope;
    workshopCoordinator.bindBlueprint(uuid,this,{root,signal,
      redraw:()=>this.hookRegistry.schedule(this._coordinatorRedraw),
      purge:()=>this._purge(!this.document.testUserPermission(game.user,"OBSERVER")||this._isDocumentDeleted(),true),
      onDrag:(session,hovered)=>this._paintBays(session,hovered),
      onPreview:detail=>{this._preview=detail;this._paintBays();},onError:message=>this._alert(message)});
    this._dragPaint=null;
    if(this._preview)this._paintBays();
  }
  _coordinatorRedraw=()=>void this._redraw();
  // During a drag neither window may replace its DOM. Recompute compatibility once
  // per candidate and only change the bay classes as the pointer moves.
  _paintBays(session=null,hovered=this._preview?.destinationId){
    if(!this._private()&&!this._editing())return;
    const candidate=session??this._preview;
    const preset=candidate&&INSTALLABLE_PRESETS[candidate.variant||candidate.presetKey];
    const note=this.element.querySelector("[data-blueprint-preview]");
    if(note){note.hidden=!this._preview;note.textContent=this._preview?.text??"";}
    if(!preset)this._dragPaint=null;
    else if(this._dragPaint?.candidate!==candidate){
      const projection=this._draft?this._projections():{vehicle:this.document,items:this.document.items.contents.map(plain)};
      if(!this._draft){
        try{projection.constructionResult=designFor(this.document);}catch{/* The schematic handles an incomplete design. */}
      }
      const vm=buildVehicleSchematicVM({...projection,mode:"edit",activeDrag:session?{preset}:null,hoveredPreset:session?null:preset});
      this._dragPaint={candidate,pools:new Map(vm.pools.map(pool=>[pool.destinationId,pool]))};
    }
    for(const node of this.element.querySelectorAll("[data-catalogue-destination]")){
      const pool=this._dragPaint?.pools.get(node.dataset?.catalogueDestination);
      const state=pool?dropState(pool,hovered):{};
      node.classList?.toggle("ba-bay--drag-valid",Boolean(state.valid));
      node.classList?.toggle("ba-bay--drag-invalid",Boolean(state.invalid));
      node.classList?.toggle("ba-bay--hover",Boolean(state.hovered));
    }
  }

  // --- Explicit decisions and recovery ------------------------------------------------------------------------------------
  async _decision(message,actions){
    if(this._prompt)return null;
    const token=this._prompt={};
    try{
      const answer=await foundry.applications.api.DialogV2.wait({
        window:{title:t(L+"Title")},content:t(B+message),
        buttons:actions.map(action=>({action,label:t(B+action),default:action===actions.at(-1),callback:()=>action})),
        render:(_event,dialog)=>{if(this._prompt===token)token.dialog=dialog;else void dialog.close({animate:false});}
      });
      return this._prompt===token?answer:null;
    }finally{if(this._prompt===token)this._prompt=null;}
  }
  async _discardBuild(){
    if(!this._editing()||this._busy||this._pending)return;
    if(this._draft.dirty&&await this._decision("ConfirmDiscard",["Discard","Cancel"])!=="Discard")return;
    if(!this._editing())return;
    this._status="";this._detach(true);
    await this._redraw();
  }
  async _saveBuild(reset=false,confirmed=false){
    if(this.stagingRefusal()||workshopCoordinator.blockOf(this.document.uuid))return false;
    const draft=this._draft;
    if(reset&&!vehicleAccess(this.document).canResetBuild)return false;
    if(!reset&&this._projections().errors.length){await this._go(6);return false;}
    const action=reset?"workshopResetBuild":"workshopSave",choice=reset?"Reset":this.document.system.initialized?"Save":"Build";
    const operationId=foundry.utils.randomID(20);
    const payload=reset?{operationId,baseActorVersion:actorVersion(this.document)}:draft.payload(operationId);
    if(!confirmed&&await this._decision(reset?"ConfirmReset":"ConfirmSave",[choice,"Cancel"])!==choice)return false;
    if(draft!==this._draft||this.stagingRefusal()||reset&&!vehicleAccess(this.document).canResetBuild)return false;
    return this._sendBuild({action,payload});
  }
  async _recoverBuild(mode){
    const pending=this._pending;
    if(!pending||!this._editing()||this._busy||!["check","finish","retry"].includes(mode))return;
    if(mode!=="check"&&!this._writable()||mode==="retry"&&pending.partial||mode==="finish"&&!pending.partial)return;
    if(mode==="finish"&&await this._decision("ConfirmSave",["Finish","Cancel"])!=="Finish")return;
    if(this._pending!==pending||mode==="finish"&&!this._writable())return;
    return this._sendBuild(pending,mode);
  }
  async _sendBuild(request,mode){
    const epoch=this._epoch,{action,payload}=request;
    this._busy=true;this._failed=false;this._status="";
    await this._redraw();
    if(epoch!==this._epoch||!this._editing())return false;
    if(mode!=="check"&&!this._writable()){this._busy=false;await this._redraw();return false;}
    let answer;
    try{
      const reconcile=mode==="check"||mode==="finish";
      answer=await requestGmQueryResult(reconcile?"reconcileInstall":action,this.document.uuid,
        reconcile?{operationId:payload.operationId,mode}:payload,{quiet:true});
    }catch{answer={status:"unconfirmed"};}
    if(epoch!==this._epoch||!this._editing())return false;
    this._busy=false;
    const {status,result}=answer,text=typeof result==="string"?result:result?.text||t("BA.Hub.NoAnswer");
    const resolved=status==="complete",saved=resolved&&!["not-found","refused"].includes(result?.outcome);
    if(saved){
      this._return=true;this._detach();
    }else if(request.partial||status==="partial"||status==="unconfirmed"||mode&&!resolved){
      // A refused recovery request cannot turn an interrupted write into a clean failure.
      this._pending={action,payload,partial:status==="partial"||Boolean(request.partial),text};
    }else this._pending=null;
    this._status=this._pending?"":text;this._failed=!saved;
    await this._redraw();
    if(epoch!==this._epoch||!this._live())return false;
    if(saved)announceLiveText(this.element,text);else this._alert(text);
    return saved;
  }
  async close(options={}){
    if((this._draft||this._shown==="view")&&["public","none"].includes(this._audience()))this._purge(true,false,true);
    if(this._editing()&&this.isEditable&&!this._isDocumentDeleted()){
      if(this._busy||this._prompt)return this;
      if(this._pending){
        if(await this._decision("PauseRecovery",["ClosePending","Stay"])!=="ClosePending")return this;
      }else if(!this._writable()&&(this._draft.dirty||this._draft.review)){
        if(await this._decision("ConfirmDiscard",["Discard","Stay"])!=="Discard")return this;
      }else if(this._writable()&&(this._draft.dirty||this._draft.review)){
        const answer=await this._decision("Dirty",["SaveClose","Discard","Stay"]);
        if(!this._editing()||!this._writable())return this;
        if(answer==="SaveClose"){
          if(this._draft.review){await this._go(1,"review");this._alert(t(B+"FinishReview"));return this;}
          if(!await this._saveBuild(false,true))return this;
        }else if(answer!=="Discard")return this;
      }
    }
    return super.close(options);
  }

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
