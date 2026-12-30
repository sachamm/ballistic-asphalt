// SPDX-License-Identifier: GPL-3.0-only
// The active GM's rules-edition window (#828): the first choice for a world, and a change between encounters with what
// it would touch listed first. The choice itself is services/ruleset.mjs; nothing here converts a record.
import {DELUXE_RULESET,RULESETS,rulesetLabel} from "../rules/ruleset.mjs";
import {designFor,encounter} from "../services/gameplay.mjs";
import {readEncounter} from "../services/encounter-store.mjs";
import {failureText,gmNotice} from "../services/gm-notice.mjs";
import {activeRuleset,applyWorldRuleset,isRulesetConfigured,worldRuleset} from "../services/ruleset.mjs";
import {rulesetImpact,rulesetSetupView} from "./ruleset-view.mjs";
import {SheetLifecycleMixin,announceLiveText} from "./sheet-lifecycle.mjs";
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;

export const RULESET_SETUP_ID="ba-ruleset-setup";
const SYSTEM="ballistic-asphalt",FIELD=`[name="${SYSTEM}.ruleset"]`,FIRE_TABLE=`[name="${SYSTEM}.deluxeFireTable"]`;
const t=(key,data)=>data?game.i18n.format(`BA.Ruleset.${key}`,data):game.i18n.localize(`BA.Ruleset.${key}`);
const list=collection=>[...(collection?.contents??collection??[])];
const isActiveGM=()=>game.users?.activeGM?game.users.activeGM.id===game.user?.id:game.user?.isGM===true;

/** A running encounter saved before editions were recorded: it has no edition of its own and follows the world's. */
export const legacyEncounter=(state=readEncounter())=>Boolean(state?.active&&!state.rules?.ruleset);

// A counter with its own copy of the record: one that only repeats its actor is not listed twice.
const ownCopy=token=>{const delta=token.delta?._source??{};return !token.baseActor||Object.keys(delta.system??{}).length>0||(delta.items?.length??0)>0;};
/** Every vehicle and character of the world, and the counters on its scenes that carry a changed copy. */
export function rulesetRecords({actors=game.actors,scenes=game.scenes}={}) {
  const audited=actor=>["vehicle","driver"].includes(actor?.type);
  return [...list(actors).filter(audited).map(actor=>({actor})),
    ...list(scenes).flatMap(scene=>list(scene.tokens).filter(token=>!token.actorLink&&audited(token.actor)&&ownCopy(token)).map(token=>({actor:token.actor,place:t("RowPlace",{scene:scene.name})})))];
}
const evaluate=(actor,items,ruleset)=>designFor(actor,items.map(item=>item.toObject?.()??item),{ruleset});

export class RulesetSetup extends SheetLifecycleMixin(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS={id:RULESET_SETUP_ID,classes:["ballistic-asphalt"],window:{title:"BA.Ruleset.Title",icon:"fa-solid fa-scale-balanced",resizable:true},position:{width:560},
    actions:{applyRuleset:RulesetSetup.#apply,openAudited:function(event,{dataset}){foundry.utils.fromUuidSync(dataset.uuid)?.sheet?.render({force:true});}}};
  static PARTS={main:{template:"systems/ballistic-asphalt/templates/ruleset-setup.hbs"}};

  #target=null;#onConfigured=null;#sending=false;#error="";#announce="";

  /** Opens the one window, for the active GM. */
  static open({onConfigured}={}) {
    if(!isActiveGM()){ui.notifications?.warn(t("NotActiveGM"));return null;}
    const app=foundry.applications.instances?.get(RULESET_SETUP_ID)??new this();
    if(onConfigured)app.#onConfigured=onConfigured;
    void app.render({force:true});
    return app;
  }
  get title(){return t(isRulesetConfigured()?"Title":"TitleFirst");}
  _canRender(options){if(!isActiveGM())return false;return super._canRender?.(options);}

  async _prepareContext(options) {
    const state=encounter(),current=worldRuleset(),first=!isRulesetConfigured();
    // First launch proposes the edition in use; a change proposes the other one.
    const target=this.#target??=first?current:RULESETS.find(id=>id!==current);
    return {...await super._prepareContext(options),...rulesetSetupView({t,sheetId:this.id||RULESET_SETUP_ID,first,current,target,running:state.active===true?activeRuleset(state):null,legacy:legacyEncounter(),
      impact:state.active===true||!first&&target===current?null:rulesetImpact(rulesetRecords(),target,{evaluate}),sending:this.#sending,error:this.#error})};
  }
  async _onRender(context,options) {
    await super._onRender(context,options);
    if(!this.domScope.active)return;
    for(const radio of this.element.querySelectorAll('[data-input="ruleset"]'))this.domScope.on(radio,"change",event=>{
      if(!RULESETS.includes(event.target.value)||this.#sending)return;
      this.#target=event.target.value;this.#error="";this.#announce="audit";
      void this.render();
    });
    if(this.#announce)announceLiveText(this.element,context.audit?.summary);
    this.#announce="";
    if(!this.hookRegistry.hookCount)this.hookRegistry.onMany(["ballisticAsphaltEncounterChanged","ballisticAsphaltSettingsChanged","createActor","updateActor","deleteActor","createItem","updateItem","deleteItem","updateToken","deleteToken","userConnected"],
      ()=>{if(this.rendered&&!this.#sending)void this.render();},{coalesce:true});
  }
  static async #apply() {
    if(this.#sending)return;
    const target=this.#target;
    this.#sending=true;this.#error="";
    const button=this.element?.querySelector('[data-action="applyRuleset"]');
    if(button)button.disabled=true;
    try {
      if(!isActiveGM())throw new Error(t("NotActiveGM"));
      const first=!isRulesetConfigured();
      await applyWorldRuleset(target,{encounter});
      if(first)void this.#onConfigured?.();
      ui.notifications?.info(t("Applied",{label:rulesetLabel(target)}));
      this.#sending=false;
      await this.close();
    } catch(error) {
      this.#sending=false;this.#error=t("Failed",{reason:failureText(error)});
      if(this.rendered)await this.render();
    }
  }
}

/** On ready, for the active GM: asks for the edition of a world that has not chosen, and names a fight without one. */
export function maybeOpenRulesetSetup({onConfigured}={}) {
  if(!isActiveGM())return null;
  if(legacyEncounter())gmNotice(t("LegacyEncounter",{label:rulesetLabel(activeRuleset(encounter()))}));
  return isRulesetConfigured()?null:RulesetSetup.open({onConfigured});
}

const bound=new WeakMap();
/**
 * The edition's own fields on Foundry's settings form: the Deluxe fire table shows only beside Deluxe, a running
 * encounter closes the choice, and a change made elsewhere replaces what the open form shows.
 */
export function syncRulesetSettings(root) {
  const select=root?.querySelector?.(FIELD);
  if(!select)return false;
  const saved=worldRuleset(),locked=encounter().active===true,known=bound.get(select);
  if(known&&known.saved!==saved)select.value=saved;
  const showFireTable=()=>{const row=root.querySelector(FIRE_TABLE)?.closest(".form-group");if(row)row.hidden=select.value!==DELUXE_RULESET;};
  if(known)known.saved=saved;
  else {
    const scope=new AbortController();
    bound.set(select,{saved,scope});
    select.addEventListener("change",showFireTable,{signal:scope.signal});
  }
  select.disabled=locked;
  let note=root.querySelector("[data-ruleset-settings-note]");
  if(!note) {
    note=select.ownerDocument.createElement("p");
    note.className="hint";note.dataset.rulesetSettingsNote="";
    select.closest(".form-group")?.append(note);
  }
  note.textContent=locked?t("SettingsLocked"):t("SettingsMore",{button:t("MenuLabel")});
  showFireTable();
  return true;
}
/** The same for a settings form that is already open. */
export function refreshRulesetSettings() {
  for(const app of foundry.applications.instances?.values?.()??[])if(app?.rendered&&app.element?.querySelector?.(FIELD))syncRulesetSettings(app.element);
}
