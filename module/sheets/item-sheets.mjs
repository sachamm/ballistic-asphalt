// SPDX-License-Identifier: GPL-3.0-only
import {boxWeapon} from "../rules/ammo-box.mjs";
import {offeredArmorTypes,RADAR_PROOF_SOURCE} from "../rules/armor-types.mjs";
import {AERO_KINDS,DROPPED_KINDS,STATUS_KINDS,itemConcealedFrom} from "../rules/equipment.mjs";
import {joinRefusal} from "../rules/computer-gunner.mjs";
import {underRifleHostEligible,underRifleItem} from "../rules/gyrosluggers.mjs";
import {bayonetBlade,BAYONET_RIFLES} from "../rules/personal-blades.mjs";
import {baseProfile} from "../rules/personal-rounds.mjs";
import {validateRulesContext} from "../rules/profiles.mjs";
import {sourceLabel} from "../rules/publications.mjs";
import {PORT_CLASSES} from "../rules/weapon-declaration.mjs";
import {burstSpecification} from "../rules/weapon-effects.mjs";
import {designFor,encounter,phaseKey,requestAction,requestGmQueryResult,requestGmQueryReport,usesGmQuery} from "../services/gameplay.mjs";
import {worldPublications} from "../services/publications.mjs";
import {configurationPayload,itemConfigurations,itemGroups,personalItemGroups} from "./item-fields.mjs";
import {RecordFormMixin,recordFormActions} from "./record-form.mjs";
import {SheetLifecycleMixin,announceLiveText} from "./sheet-lifecycle.mjs";
import {turretElevationText} from "./turret-elevation.mjs";
import {WEAPON_CONCEALMENT_NOTICE,weaponConcealedFrom} from "./weapon-concealment.mjs";

export const CONCEALED_ITEM_SHEET=Symbol("ballistic-asphalt.itemSheet");
export const concealmentNotice=(item,user)=>itemConcealedFrom(item,user)
  ?"Only a close inspection shows how this ram plate is built."
  :weaponConcealedFrom(item,user)?WEAPON_CONCEALMENT_NOTICE:"";

const {HandlebarsApplicationMixin}=foundry.applications.api;
const {ItemSheetV2}=foundry.applications.sheets;
const t=key=>game.i18n.localize(key);
const choices={
  mount:["front","rear","left","right","leftBack","rightBack","cabBack","top","underbody","turret","turretBack","frontLeft","frontRight","rearLeft","rearRight"],
  location:["equipment","cargo","frontPlant","rearPlant"],
  repairClass:["standard","rocket","laser","radio","computer","tire","plant"],
  portClass:["",...PORT_CLASSES]
};
const bodyKinds=new Set([...AERO_KINDS,"rollCage","heavyBrakes","heavyShocks","tireChains","lightTireChains","overdrive",
  "heavyTransmission","ramplate","decoyRamplate","bumperSpikes","bodyBlades","wheelguard","radarCoat"]);

function optionsFor(values,current="") {
  const options=values.map(value=>({value,label:t(value?"BA.Item.Choice."+value:"BA.Item.None"),selected:value===current}));
  // Never normalize an unrecognized value to the browser's first option.
  if(!values.includes(current))options.push({value:current,label:current||t("BA.Item.None"),selected:true});
  return options;
}

function supported(item) {
  try {validateRulesContext(item.system.rules);return true;}
  catch {return false;}
}

function priceContribution(item) {
  const vehicle=item.parent;
  if(vehicle?.type!=="vehicle"||!supported(vehicle))return null;
  const full=designFor(vehicle);
  const without=designFor(vehicle,vehicle.items.contents.filter(other=>other.id!==item.id).map(other=>other.toObject()));
  return {cost:full.cost-without.cost,weight:full.weight-without.weight};
}

// hostItemId is a UI selection, not a field in equipmentFields(). Use the same
// commands as the parent sheets so assignment checks and hardware costs apply.
function hostView(item) {
  const {parent,system:data}=item;
  if(!parent||parent.visible===false)return null;
  const items=parent.items?.contents??[...parent.items?.values?.()??[]];
  let command,eligible;
  if(parent.type==="driver"&&underRifleItem(item)){
    command="attachUnderRifle";eligible=underRifleHostEligible;
  }else if(parent.type==="driver"&&bayonetBlade(item)){
    command="attachBayonet";eligible=weapon=>weapon.system.personal&&BAYONET_RIFLES.includes(baseProfile(weapon.system.personalProfile));
  }else if(parent.type==="vehicle"&&data.kind==="computerGunner"){
    command="linkComputerGunner";eligible=weapon=>!joinRefusal(items,item,weapon);
  }else if(parent.type==="vehicle"&&["singleComputer","neuralAim"].includes(data.kind)){
    command="assignAiming";eligible=weapon=>weapon.system.location!=="cargo"&&!weapon.system.personal&&!DROPPED_KINDS.includes(weapon.system.kind);
  }
  const hostItemId=data.attachedTo||data.assignedWeapon||data.linkMembers?.[0]||"";
  const linked=new Set([hostItemId,...(data.linkMembers??[])]);
  const weapons=items.filter(other=>other.type==="weapon"&&other.id!==item.id&&other.visible!==false&&!concealmentNotice(other,game.user));
  if(data.kind==="ammoBox"&&data.ammoStore?.weapon){
    for(const other of weapons)if(boxWeapon(other)?.weapon===data.ammoStore.weapon)linked.add(other.id);
  }
  const host=weapons.find(other=>other.id===hostItemId)??weapons.find(other=>linked.has(other.id));
  const options=weapons.filter(other=>linked.has(other.id)||eligible?.(other))
    .map(other=>({value:other.id,label:other.name,selected:other===host}));
  if(!command&&!options.length)return null;
  if(command&&(!host||command!=="assignAiming"))options.unshift({value:"",label:t("BA.Item.None"),selected:!host});
  return {hostItemId:host?.id??"",name:host?.name,options,command,needsCrew:command==="assignAiming"&&!data.assignedCrew};
}

function editableStats(item) {
  return game.user.isGM||!(item.parent?.type==="vehicle"&&item.parent.system.initialized);
}
const worn=item=>item.system.personal&&item.system.kind==="personalArmor"&&item.parent?.system.wornArmor===item.id;

class ItemSheetBase extends RecordFormMixin(SheetLifecycleMixin(HandlebarsApplicationMixin(ItemSheetV2))) {
  [CONCEALED_ITEM_SHEET]=true;
  static DEFAULT_OPTIONS={
    classes:["ballistic-asphalt","record-sheet","ba-item-sheet"],tag:"form",position:{width:520,height:640},
    window:{resizable:true},viewPermission:2,form:{submitOnChange:true,closeOnSubmit:false},
    actions:{
      ...recordFormActions,
      openParent(){const parent=this.document.parent;if(parent?.visible!==false)return parent?.sheet?.render({force:true});},
      openHost(){return this._openHost();},
      applyConfiguration(event,target){return this._applyConfiguration(target);},
      async assignHost(){
        try{await this._assignHost();}
        catch(error){
          if(this._mayWrite()&&!this._disposed){
            const message=error.message||t("BA.Item.HostFailed");
            announceLiveText(this.element,message,{selector:"[data-sheet-alert]"});
            ui.notifications?.warn(message);
          }
        }
      }
    }
  };
  static PARTS={item:{template:"systems/ballistic-asphalt/templates/item-sheet.hbs",scrollable:[""]}};

  _canRender(options) {
    const notice=concealmentNotice(this.document,game.user);
    if(!notice)return super._canRender?.(options);
    if(this.rendered&&!this._closing)this.close({animate:false});
    else if(!this.rendered&&options?.force&&this.isVisible!==false&&super._canRender?.(options)!==false)ui.notifications?.warn(notice);
    return false;
  }

  _mayWrite() {
    return this.isEditable&&this.isVisible!==false&&supported(this.document)&&!concealmentNotice(this.document,game.user);
  }

  // Core can create an embedded ActiveEffect on drop independently of the form.
  _canDragDrop(selector){return this._mayWrite()&&super._canDragDrop(selector);}
  async _onDropDocument(event,document){
    return this._mayWrite()?super._onDropDocument(event,document):null;
  }

  _permittedRecordNames(root) {
    if(!this._mayWrite())return new Set();
    const allowed=super._permittedRecordNames(root),item=this.document,active=encounter().active;
    for(const name of allowed){
      if(name==="name"||name==="system.notes")continue;
      if(!editableStats(item)||active&&!game.user.isGM||worn(item)&&name.startsWith("system.durability.")
        ||active&&["system.armorType","system.aeroMetal"].includes(name))allowed.delete(name);
    }
    return allowed;
  }

  _processFormData(...args){return this._mayWrite()?super._processFormData(...args):{};}
  async _processSubmitData(...args){return this._mayWrite()?super._processSubmitData(...args):{};}

  _onChangeForm(config,event) {
    if(!this._mayWrite())return;
    if(event.target?.dataset?.configField)return;
    if(event.target?.matches?.("[data-host-item-id]")){
      const button=this.element.querySelector("[data-action=openHost]");
      if(button)button.disabled=!event.target.value;
      this._pendingHost={value:event.target.value,original:hostView(this.document)?.hostItemId};
      return;
    }
    return super._onChangeForm(config,event);
  }

  _configurations() {
    const item=this.document,parent=item.parent;
    if(!this._mayWrite()||this._disposed||this._closing||encounter().active||!editableStats(item)
      ||parent?.type!=="vehicle"||parent.visible===false||!supported(parent)||!parent.testUserPermission(game.user,"OWNER")
      ||parent.items.get(item.id)!==item)return [];
    return itemConfigurations(item);
  }

  async _applyConfiguration(target) {
    if(this._assigning)return;
    const root=target.closest("[data-item-config]"),item=this.document;
    const current=()=>this._configurations().find(view=>view.key===root?.dataset.itemConfig);
    const view=current();
    if(!view)return;
    this._assigning=true;
    const alert=this.element?.querySelector?.("[data-sheet-alert]");
    if(alert)alert.textContent="";
    try {
      const payload=configurationPayload(view,root,item.system);
      await this.submit();
      if(this.document!==item||this._isDocumentDeleted()||JSON.stringify(current())!==JSON.stringify(view))return;
      const args=[view.command,item.parent.uuid,{...payload,itemId:item.id,phase:phaseKey(encounter())}];
      if(usesGmQuery(view.command)){
        const {status,result,messageError}=await requestGmQueryResult(...args,{quiet:true});
        if(messageError)throw messageError;
        if(status!=="complete")throw new Error(result?.text||t("BA.Item.Config.stale"));
      }else await requestAction(...args);
      if(this._mayWrite()&&!this._disposed)announceLiveText(this.element,t("BA.Item.Config.requested"));
    }catch(error){
      if(this._mayWrite()&&!this._disposed){
        const message=error.message||t("BA.Item.Config.stale");
        announceLiveText(this.element,message,{selector:"[data-sheet-alert]"});
        ui.notifications?.warn(message);
      }
    }finally{this._assigning=false;}
  }

  _selectedHost() {
    const view=hostView(this.document);
    const id=this.element?.querySelector?.("[data-host-item-id]")?.value??view?.hostItemId;
    return view?.options.some(option=>option.value===id)?{...view,id}:null;
  }

  _openHost() {
    if(this.isVisible===false||concealmentNotice(this.document,game.user))return;
    const host=this._selectedHost();
    if(host?.id)return this.document.parent.items.get(host.id)?.sheet.render({force:true});
  }

  async _assignHost() {
    if(!this._mayWrite()||encounter().active||!editableStats(this.document)||this._assigning)return;
    const selection=this._selectedHost();
    if(!selection?.command||selection.needsCrew||!selection.id&&selection.command==="assignAiming")return;
    if(!selection.id&&!this.document.system.attachedTo&&!this.document.system.assignedWeapon)return;
    this._assigning=true;
    try {
      await this.submit();
      const state=encounter(),item=this.document,view=hostView(item);
      if(!this._mayWrite()||this._closing||this._disposed||this._isDocumentDeleted()||state.active||!editableStats(item)
        ||view?.command!==selection.command||view.needsCrew||!view.options.some(option=>option.value===selection.id))return;
      const {command,id}=selection;
      const payload=command==="attachUnderRifle"?{hostId:id}:command==="attachBayonet"?{rifleId:id}
        :command==="assignAiming"?{person:item.system.assignedCrew,weaponId:id}:{weaponId:id};
      await (usesGmQuery(command)?requestGmQueryReport:requestAction)(command,item.parent.uuid,{...payload,itemId:item.id,phase:phaseKey(state)});
      if(this._mayWrite()&&!this._disposed)announceLiveText(this.element,t("BA.Item.HostRequested"));
    }finally{this._assigning=false;}
  }

  async _prepareContext(options) {
    const context=await super._prepareContext(options),item=this.document,{system:data,parent}=item;
    if(this.isVisible===false||concealmentNotice(item,game.user))return {sheetId:this.id,editable:false};
    this._rulesSupported=supported(item);
    const editable=this._mayWrite(),active=Boolean(encounter().active),weapon=item.type==="weapon"&&!data.personal;
    const partStatsLocked=!editableStats(item),resourcesLocked=!editable||active&&!game.user.isGM||partStatsLocked;
    const configuration=STATUS_KINDS.includes(data.kind),bodyPriced=bodyKinds.has(data.kind);
    const aerodynamicItem=AERO_KINDS.includes(data.kind),wornArmorItem=worn(item);
    const groups=(data.personal?personalItemGroups(item):itemGroups[item.type])
      .filter(group=>!configuration||group.label!=="BA.Durability").map(group=>({
        label:t(group.label),
        fields:group.rows.filter(([path])=>!bodyPriced||!["weight","cost"].includes(path)).map(([path,label,type,min,step])=>{
          const value=foundry.utils.getProperty(data,path);
          const options=Object.hasOwn(choices,path)?optionsFor(choices[path],value):null;
          return {name:"system."+path,label:t(options?"BA.Item.Field."+path:label),type,min,step,value,options,
            display:options?.find(option=>option.selected)?.label??value,locked:resourcesLocked||wornArmorItem&&path.startsWith("durability.")};
        })
      }));
    const flags=weapon?["automatic","explosive","burst","disposable","infrared","rocketPod","onSidecar","sponson"]:data.personal?[]:["onSidecar"];
    const burst=item.type==="weapon"&&this._rulesSupported?burstSpecification(data):null;
    const fakeWeapon=item.type==="component"&&data.kind==="fakeWeapon";
    const host=hostView(item),hostLocked=!editable||active||partStatsLocked;
    const pending=this._pendingHost;
    if(!hostLocked&&pending&&host&&host.hostItemId===pending.original&&host.options.some(option=>option.value===pending.value)){
      for(const option of host.options)option.selected=option.value===pending.value;
    }else this._pendingHost=undefined;
    if(host)host.hasSelection=host.options.some(option=>option.selected&&option.value);
    return {...context,sheetId:this.id,editable,weapon,groups,partStatsLocked,resourcesLocked,encounterActive:active,
      profileLabel:this._rulesSupported?"BA.Profile.Legacy":"BA.Profile.Unsupported",name:item.name,notes:data.notes,
      rulesReference:sourceLabel(item.getFlag?.("ballistic-asphalt","source")),
      parentLabel:parent&&parent.visible!==false?t(parent.type==="vehicle"?"BA.Item.Blueprint":"BA.Item.Hub"):null,
      host,hostLocked,configurations:this._configurations(),
      itemFlags:flags.map(name=>({name,label:t("BA.Item.Field."+name),checked:Boolean(data[name])})),
      fakeTurret:data.kind==="fakeTurret",fakePorts:fakeWeapon?optionsFor(choices.portClass,data.portClass):null,
      hardwareStatus:configuration&&!data.personal?t(data.durability?.value>0?"BA.Item.Installed":"BA.Item.Disabled"):null,
      turretElevation:turretElevationText(data),wornArmorItem,personalFullLoad:data.personal&&data.fullLoad,
      burstReference:burst?.radius?`${burst.radius}″ · ${burst.reference?sourceLabel(burst.reference):t("BA.Item.Entered")}`:null,
      magazines:weapon&&data.magazines?.length?[{id:"",ammunition:data.ammunition},...data.magazines].map((feed,index)=>
        ({number:index+1,...feed.ammunition,selected:feed.id===(data.selectedMagazine??"")})):[],
      bodyPriced,bodyPrice:bodyPriced&&this._rulesSupported?priceContribution(item):null,
      guardNeedsConfiguration:data.kind==="wheelguard"&&!data.guardConfigured,
      aerodynamicItem,aeroMetal:data.aeroMetal,aeroMaterials:aerodynamicItem?
        optionsFor(offeredArmorTypes(data.armorType,worldPublications().has(RADAR_PROOF_SOURCE.publication)),data.armorType):null};
  }

  async _preRender(context,options) {
    if(this._mayWrite())this._rememberRecordDrafts();
    else this._discardDrafts();
    return super._preRender(context,options);
  }

  _discardDrafts() {
    this._pendingHost=undefined;
    this._recordDrafts=this._recordBaselines=this._renderedRecordValues=this._recordRenderedControls=undefined;
    this._recordSaveErrors=this._recordInvalidFields=this._recordSaveStatus=undefined;
  }

  _purgeEditor() {
    this._discardDrafts();
    this.domScope.abort();
    this.element.querySelector(".record-body")?.replaceChildren();
  }

  async _onRender(context,options) {
    await super._onRender(context,options);
    if(this._closing||this._disposed||!this.domScope.active)return;
    if(this.isVisible===false||concealmentNotice(this.document,game.user))return this.close({animate:false});
    if(context.editable&&!this._mayWrite()){
      this._purgeEditor();
      return this.render();
    }
    if(context.editable)this._bindRecordForm({signal:this.domScope.signal});
    // Core disables every form button for observers, including navigation.
    if(!this.isEditable)for(const button of this.element.querySelectorAll("[data-action=openParent],[data-action=openHost]"))button.disabled=false;
    if(!this.hookRegistry.hookCount){
      const refresh=()=>{
        if(this.isVisible===false||concealmentNotice(this.document,game.user))return this.close({animate:false});
        if(!this._mayWrite()&&this.element.querySelector("[data-item-editor]"))this._purgeEditor();
        this.render();
      };
      this.hookRegistry.on("updateActor",refresh,{filter:actor=>actor===this.document.parent});
      this.hookRegistry.on("updateUser",refresh,{filter:user=>user.id===game.user.id});
      this.hookRegistry.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged"],refresh);
      this.hookRegistry.onMany(["createItem","updateItem","deleteItem"],refresh,
        {filter:item=>item!==this.document&&item.parent&&item.parent===this.document.parent,coalesce:true});
    }
  }

  async close({concealed=false,...options}={}) {
    this._rulesSupported=supported(this.document);
    if(concealed||!this._mayWrite()){
      this._discardDrafts();
      this._rulesSupported=false;
      if(concealed||this.isVisible===false||concealmentNotice(this.document,game.user))this.element?.querySelector?.(".record-body")?.replaceChildren();
    }else if(!this._isDocumentDeleted()){
      this._rememberRecordDrafts();
      this._checkRecordClose();
    }
    return super.close(options);
  }
  _onDisposeLifecycle(){this._discardDrafts();}
}

export class WeaponSheet extends ItemSheetBase {}
export class ComponentSheet extends ItemSheetBase {}
