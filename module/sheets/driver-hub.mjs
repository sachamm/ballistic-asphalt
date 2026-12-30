// SPDX-License-Identifier: GPL-3.0-only
// The Driver Hub (UI/UX Workbench spec §4.2, §5.3): one window for a Driver's team and garage, gear, health and notes. The
// gear, health and notes tabs keep the record sheet's controls, drafts and commands; the team tab is its own.
import {bodyDisplayName} from "../data/stock-designs.mjs";
import {canInspectEquipment} from "../rules/equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {carriedGE} from "../rules/personal-equipment.mjs";
import {pointerFieldFor,pointerUpdateRefusal} from "../services/driver-pointers.mjs";
import {teamOf,vehiclesOf} from "../services/driver-index.mjs";
import {rosterRepairs,setDriverLink} from "../services/driver-roster.mjs";
import {designFor,encounter,requestGmQueryResult} from "../services/gameplay.mjs";
import {mayCreate} from "../services/owned-assets.mjs";
import {seatsOf} from "../services/seat-guard.mjs";
import {navigateTabs} from "./apg-tabs.mjs";
import {EquipmentCatalogueApp} from "./equipment-catalogue.mjs";
import {BallisticActorSheet} from "./record-sheet.mjs";
import {DomBindingScope,HookRegistry,announceLiveText} from "./sheet-lifecycle.mjs";
import {HUB_TABS,gearView,hubTabs,teamView} from "./view-models/driver-hub-vm.mjs";
import {buildPublicVehicleVM} from "./view-models/public-vehicle-vm.mjs";

const part=name=>({template:`systems/ballistic-asphalt/templates/driver-hub-${name}.hbs`});
const t=(key,data)=>data?game.i18n.format(key,data):game.i18n.localize(key);
const may=(document,level)=>Boolean(document?.testUserPermission?.(game.user,level));
const seatRows=vehicle=>{
  const {crew,passengerId}=seatsOf(vehicle.system);
  return [...crew.map(row=>({id:row.slice(0,row.lastIndexOf(":")),role:row.slice(row.lastIndexOf(":")+1)})),...(passengerId?[{id:passengerId,role:"sidecarPassenger"}]:[])];
};
const byName=(a,b)=>a.name.localeCompare(b.name);

export class DriverHubSheet extends BallisticActorSheet {
  static DEFAULT_OPTIONS={
    classes:["ba-driver-hub-window"],position:{width:820,height:660},viewPermission:2,window:{resizable:true,contentClasses:["ba-driver-hub"]},
    actions:{
      chooseHubTab:function(event,target){this.showTab(target.dataset.tabId,{focus:true});},
      openCatalogue:function(event,target){EquipmentCatalogueApp.open(this.document,{opener:target});},
      openHubRecord:function(event,target){const record=fromUuidSync(target.dataset.uuid);if(record)record.sheet.render({force:true});},
      linkRecord:function(event,target){return this._link(this._input(target.dataset.source),this.document.id);},
      unlinkRecord:function(event,target){return this._link(target.dataset.uuid,"");},
      transferVehicle:function(event,target){return this._link(target.dataset.uuid,this._input(`hub-transfer-${target.dataset.vehicleId}`));},
      assignSeat:function(event,{dataset}){return this._ask("crew",dataset.uuid,{person:this._input(`hub-person-${dataset.vehicleId}`),role:this._input(`hub-role-${dataset.vehicleId}`)});},
      unseat:function(event,{dataset}){return this._ask("removeCrew",dataset.uuid,{person:dataset.person});},
      swapSeats:function(event,{dataset}){return this._ask("swapSeats",dataset.uuid,{person:this._input(`hub-swap-a-${dataset.vehicleId}`),other:this._input(`hub-swap-b-${dataset.vehicleId}`)});},
      placeCounter:function(event,{dataset}){return this._ask("deployOwnedToken",dataset.uuid,{});},
      createAsset:function(event,{dataset}){return this._create(dataset.asset);},
      checkRoster:function(){return this._checkRoster();},
      // The campaign entry has its own skill choice; the one on Health & Skills is for checks and training.
      recordCampaign:function(){return this._command("recordCampaign",{kind:this._input("campaignKind"),amount:this._input("campaignAmount",true),skill:this._input("campaignSkill"),note:this._input("campaignNote")});},
      applyRepairs:function(event,{dataset}){return this._applyRepairs(dataset.revision);}
    }
  };
  // Every tab's panel stays in the window, hidden, so the commands find their inputs and nothing typed is lost.
  static PARTS={head:part("head"),team:part("team"),gear:part("gear"),health:part("health"),notes:part("notes")};

  _hubTab="team";_hubBusy=false;_hubStatus="";_hubFailed=false;_hubRepair=false;_hubScope=null;_lifecycleHooks=null;_hubCreate=null;

  // --- What is shown ----------------------------------------------------------------------------------------------------
  async _prepareContext(options) {
    const context=await super._prepareContext(options),driver=this.document,sheetId=this.id;
    const hub={sheetId,driverUuid:driver.uuid,...hubTabs({t,sheetId,tab:this._hubTab})};
    const garage=this._garage(),team=teamOf(driver.id,game.user).sort(byName);
    hub.summary=t("BA.Hub.Summary",{vehicles:garage.length,people:team.length});
    hub.team=teamView(this._teamInput({sheetId,garage,team}));
    if(!context.editable)hub.gear=gearView({t,load:this._load(),capacity:personalCarryLimit(driver.system),items:driver.items.contents.map(item=>({name:item.name,quantity:item.system.quantity??1,worn:driver.system.wornArmor===item.id,stored:Boolean(item.system.storedIn)}))});
    else hub.gear={load:t("BA.Hub.Gear.Load",{load:this._load(),capacity:personalCarryLimit(driver.system)})};
    return {...context,hub};
  }
  _load(){return carriedGE(this.document.items.contents,personalCarryLimit(this.document.system));}
  // A counter's own Driver has no garage or team: links name world records.
  _garage(){return this.document.isToken?[]:vehiclesOf(this.document.id,game.user).sort(byName);}
  _teamInput({sheetId,garage,team}) {
    const driver=this.document,user=game.user,state=encounter(),owner=may(driver,"OWNER"),world=game.actors.contents;
    const drivers=world.filter(actor=>actor.type==="driver"&&may(actor,"OWNER")).sort(byName);
    const linkable=(actor,to)=>!pointerUpdateRefusal(actor,{[`system.${pointerFieldFor(actor)}`]:to.id},user,{},{actors:game.actors});
    const mine=owner&&!driver.isToken&&!state.active;
    const people=drivers.map(({id,name})=>({id,name}));
    return {t,sheetId,owner:owner&&!driver.isToken,locked:state.active===true,busy:this._hubBusy,status:this._hubStatus,failed:this._hubFailed,mayCreate:mayCreate(user,"ACTOR_CREATE"),mayPlace:mayCreate(user,"TOKEN_CREATE"),
      employer:this._employer(),
      team:team.map(person=>({id:person.id,uuid:person.uuid,name:person.name,owner:may(person,"OWNER"),direct:person.system.employerId===driver.id,...this._placeOf(person,world)})),
      garage:garage.map(vehicle=>this._vehicleCard(vehicle,state)),people,
      parentsOf:({id:vehicleId})=>{const vehicle=mine?game.actors.get(vehicleId):null;return vehicle?drivers.filter(actor=>actor.id!==driver.id&&linkable(vehicle,actor)).map(({id,name})=>({id,name})):[];},
      linkable:{vehicles:mine?world.filter(actor=>actor.type==="vehicle"&&may(actor,"OWNER")&&actor.system.ownerDriverId!==driver.id&&linkable(actor,driver)).sort(byName).map(({uuid,name})=>({id:uuid,name})):[],
        drivers:mine?drivers.filter(actor=>actor.id!==driver.id&&actor.system.employerId!==driver.id&&linkable(actor,driver)).map(({uuid,name})=>({id:uuid,name})):[]},
      repair:this._hubRepair&&mine?this._repairs():null};
  }
  _employer() {
    const id=this.document.system.employerId,actor=id?game.actors.get(id):null;
    return actor&&may(actor,"OBSERVER")?{uuid:actor.uuid,name:actor.name}:id&&may(this.document,"OWNER")?{uuid:"",name:t("BA.Hub.Unseen")}:null;
  }
  // Where someone is, naming only a vehicle whose crew this user may see.
  _placeOf(person,world) {
    const shown=vehicle=>vehicle&&canInspectEquipment(vehicle,game.user);
    if(person.system.onFoot===false&&person.system.seatedVehicle) {
      const vehicle=fromUuidSync(person.system.seatedVehicle);
      return shown(vehicle)?{place:"aboard",vehicle:vehicle.name}:{place:"aboard",vehicle:t("BA.Hub.Place.unseen")};
    }
    const kept=world.find(actor=>actor.type==="vehicle"&&shown(actor)&&seatRows(actor).some(row=>row.id===person.id));
    return kept?{place:"reserved",vehicle:kept.name}:{place:"foot"};
  }
  _vehicleCard(vehicle,state) {
    const {id,uuid,name,system}=vehicle,inspect=canInspectEquipment(vehicle,game.user),card={id,uuid,name,inspect,owner:may(vehicle,"OWNER"),body:bodyDisplayName(system.design.body),destroyed:system.destroyed===true};
    if(!inspect) {
      const view=buildPublicVehicleVM({vehicle,items:vehicle.items.contents,state,seesDecoysOverride:false,localize:t});
      return {...card,exterior:{sidecar:view.hasSidecar,known:view.knownWeapons.map(row=>row.displayLabel),fittings:view.fittings.map(row=>row.label)}};
    }
    let figures=system;
    if(!system.initialized)try{figures=designFor(vehicle);}catch{/* A design that can't be worked out yet shows the record's own figures. */}
    return {...card,handlingClass:figures.handlingClass,topSpeed:figures.topSpeed,sidecarSeat:Boolean(system.design.sidecar)&&system.sidecar?.attached!==false,
      crew:seatRows(vehicle).map(({id:person,role})=>({id:person,role,name:game.actors.get(person)?.name??t("BA.Hub.Seats.Nobody")}))};
  }
  // The preview names only what this user may see: a seat repair names crew, and a starting seat its vehicle. Any other
  // repair is mentioned without a name.
  _repairs() {
    const {repairs,kept,revision}=rosterRepairs(this.document),inside=uuid=>{const vehicle=fromUuidSync(uuid);return Boolean(vehicle)&&canInspectEquipment(vehicle,game.user);};
    const seen=({kind,documentUuid})=>{
      if(kind==="seats")return inside(documentUuid);
      const record=fromUuidSync(documentUuid),vehicle=kind==="starting-seat"?fromUuidSync(record?.system.seatedVehicle):null;
      return may(record,"OBSERVER")&&(!vehicle||may(vehicle,"OBSERVER"));
    };
    return {revision,repairs:repairs.map(row=>seen(row)?row:{...row,text:t("BA.Hub.Repair.Unseen")}),kept:kept.filter(row=>inside(row.vehicleUuid))};
  }

  // --- Tabs -------------------------------------------------------------------------------------------------------------
  showTab(id,{focus=false}={}) {
    if(!HUB_TABS.includes(id)||!this.element)return;
    this._hubTab=id;
    for(const tab of this.element.querySelectorAll('[role="tab"][data-tab-id]')) {
      const chosen=tab.dataset.tabId===id;
      tab.setAttribute("aria-selected",String(chosen));tab.tabIndex=chosen?0:-1;
      if(chosen&&focus)tab.focus();
    }
    for(const panel of this.element.querySelectorAll("[data-hub-panel]"))panel.hidden=panel.dataset.hubPanel!==id;
  }

  // Foundry disables every control of a sheet its viewer can't edit. Changing tabs and opening a listed record edit nothing.
  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    for(const button of this.element.querySelectorAll('[data-action="chooseHubTab"],[data-action="openHubRecord"]'))button.disabled=false;
  }

  // --- Listening --------------------------------------------------------------------------------------------------------
  async _onRender(context,options) {
    await super._onRender(context,options);
    if(this._closing||!this.rendered)return;
    const root=this.element;
    root.dataset.baAppRoot="";
    if(!this._hubScope||this._hubScope.disposed)this._hubScope=new DomBindingScope();else this._hubScope.reset();
    this._hubScope.on(root,"keydown",event=>{const tab=event.target.closest?.('[role="tab"][data-tab-id]');if(tab&&["ArrowLeft","ArrowRight","Home","End"].includes(event.key))navigateTabs(event,tab);});
    // The counts above the tabs follow a redraw of the team alone, which leaves the name field untouched.
    const summary=root.querySelector("[data-hub-summary]");if(summary&&context.hub)summary.textContent=context.hub.summary;
    this.showTab(this._hubTab);
    this._watchHub();
  }
  _watchHub() {
    if(this._lifecycleHooks&&!this._lifecycleHooks.disposed)return;
    const hooks=this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument}),own=actor=>actor.uuid===this.document.uuid;
    const all=()=>{if(this.rendered)void this.render({force:true});},team=()=>void this._redrawTeam();
    const roster=actor=>["driver","vehicle"].includes(actor?.type)&&!actor.isToken;
    // Rights that are taken away take effect now, not with the next drawing of the window.
    hooks.on("updateActor",actor=>{if(own(actor))this._checkAccess();});
    hooks.on("updateUser",user=>{if(user.id===game.user.id){this._checkAccess();hooks.schedule(all);}});
    hooks.onMany(["createActor","updateActor","deleteActor"],team,{filter:actor=>roster(actor),coalesce:true});
    hooks.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged"],all,{coalesce:true});
    hooks.on("ballisticAsphaltObstaclesChanged",all,{filter:people=>!people||people.some(own),coalesce:true});
  }
  /** Drops what this user may no longer see or edit, without saving anything typed. */
  _checkAccess() {
    if(!may(this.document,"OBSERVER"))return this._purge(true);
    if(this._hubOwner!==false&&!may(this.document,"OWNER"))this._purge(false);
    else this._hubOwner=may(this.document,"OWNER");
  }
  _purge(gone) {
    this._hubOwner=false;
    this._recordDrafts=undefined;this._controlValues=undefined;this._recordRenderedControls=new WeakSet();this._recordSaveErrors?.clear();this._recordInvalidFields?.clear();
    this._lastActionRequest=undefined;this._hubRepair=false;this._hubStatus="";
    for(const element of this.element?.querySelectorAll("[data-hub-private]")??[])element.remove();
    if(!this.rendered)return;
    if(gone){void this.close({animate:false});return;}
    void this.render({force:true});
  }
  async close(options={}) {
    const result=await super.close(options);
    this._lifecycleHooks?.dispose();this._hubScope?.dispose();
    this._hubStatus="";this._hubRepair=false;
    return result;
  }

  // --- Team and garage commands -----------------------------------------------------------------------------------------
  // One at a time. The answer is shown on the tab and read out, a refusal as an alert.
  async _run(task) {
    if(this._hubBusy)return;
    this._hubBusy=true;this._alert("");this._rememberControls();
    await this._redrawTeam();
    let text="",failed=false;
    try{text=await task();}catch(error){failed=true;text=error.message??String(error);}
    this._hubBusy=false;
    if(!this.rendered||!may(this.document,"OBSERVER"))return;
    this._hubStatus=text;this._hubFailed=failed;
    await this._redrawTeam();
    if(failed)this._alert(text);else announceLiveText(this.element,text);
  }
  _redrawTeam(){return this.rendered?this.render({parts:["team"]}):undefined;}
  _alert(text){const alert=this.element?.querySelector("[data-sheet-alert]");if(alert)alert.textContent=text;}
  _link(uuid,driverId) {
    return this._run(async()=>{
      const record=uuid?fromUuidSync(uuid):null;
      if(!record)throw new Error(t("BA.Hub.ChooseRecord"));
      return setDriverLink(record,driverId);
    });
  }
  _ask(action,uuid,payload) {
    return this._run(async()=>{
      const {status,result}=await requestGmQueryResult(action,uuid,payload,{quiet:true});
      const text=typeof result==="string"?result:result?.text??"";
      if(!["complete","partial"].includes(status))throw new Error(text||t("BA.Hub.NoAnswer"));
      return text;
    });
  }
  // A request that got no answer keeps its id, so pressing again finds the record it may have made.
  _create(assetType) {
    const key=`hub-new-${assetType}`,name=String(this._input(key)??"").trim();
    return this._run(async()=>{
      if(!name)throw new Error(t("BA.Hub.NameNeeded"));
      if(this._hubCreate?.assetType!==assetType||this._hubCreate?.name!==name)this._hubCreate={assetType,name,operationId:foundry.utils.randomID()};
      const {status,result}=await requestGmQueryResult("createOwnedDriverAsset",this.document.uuid,{assetType,name,driverId:this.document.id,operationId:this._hubCreate.operationId},{quiet:true});
      if(status==="unconfirmed")throw new Error(result?.text||t("BA.Hub.NoAnswer"));
      this._hubCreate=null;
      if(status!=="complete")throw new Error(result?.text||t("BA.Hub.NoAnswer"));
      this._controlValues?.delete(key);
      const input=this.element?.querySelector(`[data-input="${key}"]`);if(input)input.value="";
      return result.text;
    });
  }
  async _checkRoster(){this._hubRepair=true;this._hubStatus="";this._hubFailed=false;await this._redrawTeam();const count=this._repairs().repairs.length;announceLiveText(this.element,t(count?"BA.Hub.Repair.Found":"BA.Hub.Repair.Clean",{count}));}
  _applyRepairs(expectedRevision){return this._ask("repairRoster",this.document.uuid,{confirm:true,expectedRevision});}
}
