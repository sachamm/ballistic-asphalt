// SPDX-License-Identifier: GPL-3.0-only
// The GM's practice window (UI/UX Workbench spec §7.5): makes a duel, says what it still needs, and starts it.
import {DEFAULT_PRACTICE_DESIGN,stockDesignChoices} from "../data/stock-designs.mjs";
import {encounter,requestAction,requestGmQueryResult} from "../services/gameplay.mjs";
import {practiceScenes,practiceState} from "../services/practice.mjs";
import {worldPublications} from "../services/publications.mjs";
import {worldRuleset} from "../services/ruleset.mjs";
import {rulesetContext} from "./ruleset-view.mjs";
import {applyPracticeRequestState,practiceRequestState,resetPracticeRequestState,runPracticeRequest} from "./practice-request.mjs";
import {HookRegistry} from "./sheet-lifecycle.mjs";
import {launcherInput} from "./tactical-bar-context.mjs";
import {buildInactiveLauncherContext} from "./tactical-bar-vm.mjs";
import {practiceArena} from "./view-models/practice-vm.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
const t=(key,data)=>data?game.i18n.format(key,data):game.i18n.localize(key);
const notify=message=>ui.notifications?.error(message);
const needGM=()=>{if(!game.users.activeGM)throw new Error("An active GM is required to resolve shared gameplay actions.");};
const SIDES=["First","Second"];

export class PracticeSetup extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS={id:"ba-practice-setup",classes:["ballistic-asphalt"],window:{title:"BA.Practice.Title"},position:{width:460},actions:{
    create:async function(){
      const value=key=>this.element?.querySelector(`[data-input="${key}"]`)?.value||"",[first,second,a,b]=["practiceFirst","practiceSecond","practiceFirstOwner","practiceSecondOwner"].map(value);
      const payload={...(first?{first}:{}),...(second?{second}:{}),...(a||b?{owners:[a,b]}:{})},key=JSON.stringify(payload);
      // A request that got no answer keeps its id, so sending it again finds the duel it may have made.
      if(this._practiceSent?.key!==key)this._practiceSent={key,operationId:foundry.utils.randomID()};
      const {operationId}=this._practiceSent;
      if(await this._send("practice",{...payload,operationId}))this._practiceSent=null;
    },
    restoreCounters:function(event,{dataset}){return this._send("restorePractice",{sceneId:dataset.sceneId});},
    viewArena:async function(event,{dataset}){await game.scenes.get(dataset.sceneId)?.view();this._refresh();},
    startPractice:async function(event,{dataset}){
      await runPracticeRequest(this,async()=>{
        needGM();
        // The encounter runs on the scene the resolving GM is viewing (#158).
        if(!this._viewed(dataset.sceneId))throw new Error(t("BA.Practice.ViewFirst"));
        await requestAction("start",null,{});return t("BA.Practice.Started");
      },{notify,keepOpen:true});
      this._refresh();
    },
    openBar:function(){return game.ballisticAsphalt.openTacticalBar();},
    openRecord:function(event,{dataset}){fromUuidSync(dataset.uuid)?.sheet.render({force:true});}
  }};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/practice-setup.hbs"}};

  _practiceSent=null;_lifecycleHooks=null;
  _canRender(options){if(game.user?.isGM===false)return false;return super._canRender?.(options);}
  async _send(action,payload) {
    const sent=await runPracticeRequest(this,async()=>{
      needGM();
      const {status,result}=await requestGmQueryResult(action,null,payload,{quiet:true}),text=typeof result==="string"?result:result?.text??"";
      if(status!=="complete"){if(status==="failed"&&action==="practice")this._practiceSent=null;throw new Error(text);}
      return text;
    },{notify,keepOpen:true});
    this._refresh();
    return sent;
  }
  _viewed(sceneId){const gm=game.users.activeGM;return sceneId===(gm&&gm.id!==game.user.id?gm.viewedScene:canvas?.scene?.id);}
  _arena() {
    const all=practiceScenes(),scene=all.find(entry=>this._viewed(entry.id))??all.at(-1);
    if(!scene)return null;
    const {vehicles,missing,lost}=practiceState(scene),state=encounter(),viewed=this._viewed(scene.id);
    const launcher=viewed&&!state.active?buildInactiveLauncherContext({state,user:game.user,scene,...launcherInput(scene,new Map(game.actors.contents.map(actor=>[actor.id,actor])))}):null;
    return practiceArena({t,scene:{id:scene.id,name:scene.name},viewed,running:state.active===true,lost,launcher,missing:missing.map(vehicle=>vehicle.name),vehicles:vehicles.map(({uuid,name})=>({uuid,name}))});
  }
  async _prepareContext(options) {
    const state=practiceRequestState(this),sheetId=this.id||"ba-practice-setup",kept=key=>this.element?.querySelector?.(`[data-input="${key}"]`)?.value;
    const designs=stockDesignChoices({allowed:worldPublications()}),players=[...(game.users?.contents??game.users??[])].filter(user=>user&&!user.isGM);
    const sides=SIDES.map(slot=>{
      const designInput=`practice${slot}`,ownerInput=`${designInput}Owner`,design=kept(designInput)??DEFAULT_PRACTICE_DESIGN,owner=kept(ownerInput)??"";
      return {label:t(`BA.Practice.${slot}`),slot:slot.toLowerCase(),designInput,ownerInput,
        designs:designs.map(entry=>({...entry,selected:entry.value===design})),owners:[{value:"",label:t("BA.Practice.GMOnly"),selected:!owner},...players.map(({id,name})=>({value:id,label:name,selected:id===owner}))]};
    });
    return {...await super._prepareContext(options),...rulesetContext(worldRuleset()),sheetId,sides,arena:this._arena(),practice:{...state,locked:state.pending||state.sent}};
  }
  _refresh(){if(this.rendered&&!practiceRequestState(this).pending)void this.render?.();}
  async _onRender(context,options) {
    await super._onRender(context,options);
    applyPracticeRequestState(this.element,practiceRequestState(this));
    if(this._lifecycleHooks&&!this._lifecycleHooks.disposed)return;
    const hooks=this._lifecycleHooks=new HookRegistry({doc:this.element?.ownerDocument}),refresh=()=>this._refresh();
    hooks.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged","createToken","deleteToken","updateActor","deleteActor","createItem","updateItem","deleteItem","updateScene","deleteScene","canvasReady","userConnected"],refresh,{coalesce:true});
  }
  _onClose(options) {
    super._onClose(options);
    this._lifecycleHooks?.dispose();
    resetPracticeRequestState(this);
  }
}
