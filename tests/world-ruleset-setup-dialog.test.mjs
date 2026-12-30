// SPDX-License-Identifier: GPL-3.0-only
// The rules-edition window (#828): who may open it, what it lists before a change, and what it does and does not write.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {beforeEach,test} from "node:test";
import {driver,vehicle,token,scene,gm,owner,resetGameplay,setRuleset,setSaved,saved,gmNotices,Collection} from "./support/gameplay-fixture.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET,RULESET_CONFIGURED_SETTING,RULESET_SETTING} from "../module/rules/ruleset.mjs";
import {designImpact,impactText,rulesetImpact,rulesetSetupView} from "../module/sheets/ruleset-view.mjs";

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),"utf8"),STRINGS=JSON.parse(read("lang/en.json"));
const words=(key,data={})=>{
  const value=key.split(".").reduce((at,part)=>at?.[part],STRINGS);
  assert.equal(typeof value,"string",`${key} has a text`);
  return value.replace(/\{(\w+)\}/g,(match,name)=>{assert.ok(name in data,`${key} is given ${name}`);return String(data[name]);});
};
const t=(key,data)=>words(`BA.Ruleset.${key}`,data);

class Base {
  static DEFAULT_OPTIONS={};
  rendered=true;renders=0;closes=0;element=null;
  get id(){return "ba-ruleset-setup";}
  async _prepareContext(){return {};}
  async _onRender(){}
  _onClose(){}
  async render(){this.renders++;return this;}
  async close(){this.closes++;this.rendered=false;return this;}
}
resetGameplay();
foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class},instances:new Map()};
const {RULESET_SETUP_ID,RulesetSetup,legacyEncounter,maybeOpenRulesetSetup,refreshRulesetSettings,rulesetRecords,syncRulesetSettings}=await import("../module/sheets/ruleset-setup.mjs");
const apply=RulesetSetup.DEFAULT_OPTIONS.actions.applyRuleset,select=async(app,target)=>{
  // The window's own change listener picks the edition, as a radio button does.
  const radio=new EventTarget();radio.value=target;radio.dataset={};
  app.element={querySelectorAll:selector=>selector==='[data-input="ruleset"]'?[radio]:[],querySelector:()=>null,ownerDocument:{activeElement:null,body:null},isConnected:true,contains:()=>false};
  await app._onRender({},{});radio.dispatchEvent(new Event("change"));
};
let notes;
function world(options={}) {
  resetGameplay({ruleset:DELUXE_RULESET,...options});
  foundry.applications={api:{ApplicationV2:Base,HandlebarsApplicationMixin:Class=>Class},instances:new Map()};
  game.i18n={localize:key=>words(key),format:(key,data)=>words(key,data)};
  game.scenes=new Collection();
  Hooks.off=()=>{};
  notes=[];ui.notifications.info=text=>notes.push(["info",text]);ui.notifications.warn=text=>notes.push(["warn",text]);
}
beforeEach(()=>world());
const stored=key=>game.settings.get("ballistic-asphalt",key);
const unchosen=()=>world({rulesetConfigured:false});
const fight=(rules={ruleset:DELUXE_RULESET})=>setSaved({...saved,active:true,id:"e",rules:{...saved.rules,...rules}});
const legacyFight=()=>{const {ruleset,...rules}=saved.rules;setSaved({...saved,active:true,id:"e",rules});};

// --- Opening ----------------------------------------------------------------------------------------------------------
test("only the active GM opens the window, and one window serves every opening",()=>{
  const app=RulesetSetup.open();
  assert.ok(app instanceof RulesetSetup);assert.equal(app.renders,1);assert.notEqual(app._canRender({}),false);
  foundry.applications.instances.set(RULESET_SETUP_ID,app);assert.equal(RulesetSetup.open(),app);
  for(const [user,activeGM] of [[owner,gm],[{id:"gm2",isGM:true},gm]]) {
    game.user=user;game.users.activeGM=activeGM;notes.length=0;
    assert.equal(RulesetSetup.open(),null);assert.equal(app._canRender({}),false);assert.deepEqual(notes,[["warn",t("NotActiveGM")]]);
  }
});

test("a world that has not chosen asks its active GM on ready, and a chosen one does not",()=>{
  assert.equal(maybeOpenRulesetSetup(),null);
  unchosen();assert.ok(maybeOpenRulesetSetup() instanceof RulesetSetup);
  game.user=owner;assert.equal(maybeOpenRulesetSetup(),null);assert.deepEqual(notes,[]);
});

test("a fight saved without an edition is named to the GM, and one with an edition is not",()=>{
  fight();assert.equal(legacyEncounter(),false);
  let list=gmNotices();maybeOpenRulesetSetup();assert.deepEqual(list,[]);
  legacyFight();assert.equal(legacyEncounter(),true);
  list=gmNotices();maybeOpenRulesetSetup();
  assert.equal(list.length,1);assert.equal(list[0],t("LegacyEncounter",{label:"Original (Deluxe 1985)"}));
  assert.equal(legacyEncounter({active:false}),false);
});

// --- What it shows ----------------------------------------------------------------------------------------------------
test("the first launch proposes the edition in use and lists what it would touch; a change proposes the other",async()=>{
  unchosen();
  const first=await new RulesetSetup()._prepareContext({});
  assert.equal(first.first,true);assert.equal(first.heading,t("HeadingFirst"));assert.equal(first.canApply,true);assert.equal(first.current,"");
  assert.deepEqual(first.choices.map(row=>[row.id,row.selected,row.phases]).sort(),[[CLASSIC_RULESET,false,5],[DELUXE_RULESET,true,10]]);
  world();
  const change=await new RulesetSetup()._prepareContext({});
  assert.equal(change.first,false);assert.equal(change.choices.find(row=>row.selected).id,CLASSIC_RULESET);
  assert.equal(change.current,t("InUse",{label:"Original (Deluxe 1985)"}));assert.equal(change.canApply,true);
});

test("choosing the edition in use lists nothing and cannot be applied",()=>{
  const view=rulesetSetupView({t,sheetId:"s",current:DELUXE_RULESET,target:DELUXE_RULESET});
  assert.equal(view.canApply,false);assert.equal(view.audit.summary,t("AuditSame"));assert.deepEqual(view.audit.rows,[]);
  assert.equal(rulesetSetupView({t,sheetId:"s",current:DELUXE_RULESET,target:CLASSIC_RULESET,sending:true}).canApply,false);
});

test("a running encounter closes the choice and says under which edition it runs",async()=>{
  fight();
  const view=await new RulesetSetup()._prepareContext({});
  assert.equal(view.locked,true);assert.equal(view.canApply,false);assert.equal(view.audit,null,"no design is worked out for a closed choice");assert.equal(view.legacyText,"");
  assert.equal(view.lockedText,t("Locked",{label:"Original (Deluxe 1985)"}));
  legacyFight();assert.equal((await new RulesetSetup()._prepareContext({})).legacyText,t("LegacyEncounter",{label:"Original (Deluxe 1985)"}));
});

function records() {
  const pat=driver("Pat"),plain=vehicle("Plain car",pat),sedan=vehicle("Sedan",pat);
  sedan.system.design.body="sedan";pat.system.pedestrian={restPhases:7};
  game.actors.push(pat,plain,sedan);
  return {pat,plain,sedan};
}
test("the audit names the records an edition would touch and changes none of them",async()=>{
  setRuleset(CLASSIC_RULESET);
  const {pat,plain,sedan}=records(),before=JSON.stringify([pat.system,plain.system,sedan.system]);
  const {audit}=await new RulesetSetup()._prepareContext({}),row=name=>audit.rows.find(entry=>entry.name===name);
  assert.equal(row("Sedan").blocked,true);assert.equal(row("Sedan").verdict,t("RowBlocked"));assert.equal(row("Sedan").uuid,sedan.uuid);
  assert.ok(row("Sedan").notices.some(notice=>notice.code==="disallowed-body"));
  assert.equal(audit.summary,t("AuditCount",{checked:3,rows:audit.rows.length}));
  assert.equal(JSON.stringify([pat.system,plain.system,sedan.system]),before);
  assert.equal(stored(RULESET_SETTING),CLASSIC_RULESET);
});

test("a saved phase counter is reported with its number kept and the length of the new turn",()=>{
  assert.equal(impactText({code:"phase-counter",field:"restPhases",value:7},DELUXE_RULESET),"Resting time is saved as 7 phases. The number stays and will count at 10 phases a turn.");
  assert.equal(impactText({code:"phase-counter",field:"airPhases",value:1,itemName:"Air tank"},CLASSIC_RULESET),"Air supply on Air tank is saved as 1 phase. The number stays and will count at 5 phases a turn.");
});

test("counters with their own changed copy are audited too; linked and unchanged ones are not listed twice",()=>{
  const {plain,sedan}=records(),place=(actor,extra)=>Object.assign(token(actor,0,0,0),extra),arena={name:"Arena",tokens:[
    place(sedan,{actorLink:true}),
    place(plain,{actorLink:false,baseActor:plain,delta:{_source:{}}}),
    place(sedan,{actorLink:false,baseActor:sedan,delta:{_source:{system:{speed:10}}}})]};
  game.scenes.push(arena);
  const rows=rulesetRecords();
  assert.equal(rows.length,4);assert.deepEqual(rows.filter(row=>row.place).map(row=>[row.actor.name,row.place]),[["Sedan","counter on Arena"]]);
});

test("the audit reports only what the change does, and a record it cannot work out still gets a row",()=>{
  const now={errors:["Too heavy."],topSpeed:100,acceleration:5,handlingClass:3,powerCapacity:250},then={...now,errors:["Too heavy.","Not sold."],topSpeed:90};
  const found=designImpact({initialized:true,topSpeed:105,power:{max:250}},now,then);
  assert.deepEqual(found.errors,["Not sold."]);assert.equal(found.topSpeed,90);assert.ok(!("acceleration" in found));
  const {plain}=records();
  const broken=rulesetImpact([{actor:plain}],DELUXE_RULESET,{evaluate(){throw new Error("bad design");}});
  assert.ok(broken.rows[0].notices.some(notice=>notice.code==="unreadable"));assert.ok(!JSON.stringify(broken).includes("bad design"));
  assert.equal(rulesetImpact([],DELUXE_RULESET).compatible,true);
});

// Exercise the actual ready hook. Stop at the seeder's Foundry availability check before it creates any documents.
test("ready defers only the first seed, which runs after the GM saves the selected edition",async context=>{
  let ready;
  Hooks.once=(event,fn)=>{if(event==="ready")ready=fn;};
  foundry.abstract={TypeDataModel:class {}};
  foundry.data.fields.AnyField=class {};
  foundry.applications.sheets={ActorSheetV2:Base,ItemSheetV2:Base};
  await import("../ballistic-asphalt.mjs");
  const renders=context.mock.method(Base.prototype,"render");
  const seeds=[];
  const previous=Object.getOwnPropertyDescriptor(globalThis,"Folder");
  context.after(()=>{if(previous)Object.defineProperty(globalThis,"Folder",previous);else delete globalThis.Folder;});
  Object.defineProperty(globalThis,"Folder",{configurable:true,get(){
    seeds.push([stored(RULESET_SETTING),stored(RULESET_CONFIGURED_SETTING)]);return null;
  }});
  async function launch(configured,seeded){
    world({rulesetConfigured:configured});
    const get=game.settings.get;
    game.settings.get=(scope,key)=>key==="samplesSeeded"?seeded:get(scope,key);
    ready();await new Promise(setImmediate);
  }
  await launch(false,"");
  const app=renders.mock.calls.at(-1).this;
  await app._prepareContext({});await select(app,CLASSIC_RULESET);
  assert.deepEqual(seeds,[]);
  await apply.call(app);await new Promise(setImmediate);
  assert.deepEqual(seeds,[[CLASSIC_RULESET,true]]);
  await launch(true,"");
  await launch(false,"skipped-existing");
  assert.deepEqual(seeds,[[CLASSIC_RULESET,true],[DELUXE_RULESET,true],[DELUXE_RULESET,false]]);
});

// --- Applying ---------------------------------------------------------------------------------------------------------
test("applying saves the edition once, marks the world as chosen and closes the window",async()=>{
  unchosen();
  const app=new RulesetSetup();await app._prepareContext({});await select(app,CLASSIC_RULESET);
  await apply.call(app);
  assert.equal(stored(RULESET_SETTING),CLASSIC_RULESET);assert.equal(stored(RULESET_CONFIGURED_SETTING),true);
  assert.equal(app.closes,1);assert.deepEqual(notes,[["info",t("Applied",{label:"Classic (2014)"})]]);
});

test("keeping the proposed edition on first launch still marks the world as chosen",async()=>{
  unchosen();
  const app=new RulesetSetup();await app._prepareContext({});await apply.call(app);
  assert.equal(stored(RULESET_SETTING),DELUXE_RULESET);assert.equal(stored(RULESET_CONFIGURED_SETTING),true);assert.equal(maybeOpenRulesetSetup(),null);
});

test("an encounter begun while the window was open refuses the change, says so and saves nothing",async()=>{
  const app=new RulesetSetup();await app._prepareContext({});await select(app,CLASSIC_RULESET);
  fight();await apply.call(app);
  assert.equal(stored(RULESET_SETTING),DELUXE_RULESET);assert.equal(app.closes,0);
  assert.match((await app._prepareContext({})).error,/^The rules edition was not changed: .*encounter is active/);
});

test("someone who is no longer the active GM cannot apply, and a failed save leaves the window open to try again",async()=>{
  const app=new RulesetSetup();await app._prepareContext({});await select(app,CLASSIC_RULESET);
  game.users.activeGM={id:"gm2",isGM:true};await apply.call(app);
  assert.equal(stored(RULESET_SETTING),DELUXE_RULESET);
  game.users.activeGM=gm;
  const {set}=game.settings;game.settings.set=async()=>{throw new Error("disk full");};await apply.call(app);
  assert.match((await app._prepareContext({})).error,/disk full$/);assert.equal(app.closes,0);
  game.settings.set=set;await apply.call(app);assert.equal(stored(RULESET_SETTING),CLASSIC_RULESET);assert.equal(app.closes,1);
});

// --- Foundry's settings form ------------------------------------------------------------------------------------------
function settingsForm(value=DELUXE_RULESET) {
  const row=()=>({hidden:false,children:[],append(node){this.children.push(node);}}),editionRow=row(),fireRow=row();
  const select=Object.assign(new EventTarget(),{value,disabled:false,closest:()=>editionRow,ownerDocument:{createElement:()=>({dataset:{},className:"",textContent:""})}});
  const fire={closest:()=>fireRow};
  const root={querySelector:selector=>selector.includes("deluxeFireTable")?fire:selector.includes("ballistic-asphalt.ruleset")?select:selector==="[data-ruleset-settings-note]"?editionRow.children[0]??null:null};
  return {root,select,editionRow,fireRow};
}
test("the settings form shows the fire table beside Deluxe only, and an encounter closes its edition field",()=>{
  const form=settingsForm();
  assert.equal(syncRulesetSettings(form.root),true);assert.equal(form.fireRow.hidden,false);assert.equal(form.select.disabled,false);
  assert.equal(form.editionRow.children[0].textContent,t("SettingsMore",{button:t("MenuLabel")}));
  form.select.value=CLASSIC_RULESET;form.select.dispatchEvent(new Event("change"));assert.equal(form.fireRow.hidden,true);
  syncRulesetSettings(form.root);assert.equal(form.select.value,CLASSIC_RULESET,"an unsaved choice is kept");assert.equal(form.editionRow.children.length,1);
  fight();foundry.applications.instances.set("settings",{rendered:true,element:form.root});refreshRulesetSettings();
  assert.equal(form.select.disabled,true);assert.equal(form.editionRow.children[0].textContent,t("SettingsLocked"));
  assert.equal(syncRulesetSettings({querySelector:()=>null}),false);
});
test("a change made in the window replaces what an open settings form shows",()=>{
  const form=settingsForm();syncRulesetSettings(form.root);
  setRuleset(CLASSIC_RULESET);syncRulesetSettings(form.root);
  assert.equal(form.select.value,CLASSIC_RULESET);assert.equal(form.fireRow.hidden,true);
});

// --- Wiring and markup ------------------------------------------------------------------------------------------------
test("the entry point registers the GM's menu, asks on ready and keeps the settings form in step",()=>{
  const entry=read("ballistic-asphalt.mjs");
  assert.match(entry,/registerMenu\(SYSTEM_ID,"rulesetManager",\{[^}]*restricted:true\}/);
  assert.match(entry,/Hooks\.on\("renderSettingsConfig",/);
  for(const key of ["MenuName","MenuLabel","MenuHint"])assert.ok(t(key).length>0);
  assert.match(read("scripts/check-foundry.mjs"),/ruleset-setup\.hbs/);
});
test("the window's markup has one polite and one urgent region, prefixed ids and texts for every key",()=>{
  const source=read("templates/ruleset-setup.hbs");
  assert.match(source.split("\n")[0],/SPDX-License-Identifier: GPL-3\.0-only/);
  assert.equal([...source.matchAll(/data-sheet-announcer/g)].length,1);assert.equal([...source.matchAll(/data-sheet-alert/g)].length,1);
  assert.doesNotMatch(source,/<output|style=/);
  for(const [,id] of source.matchAll(/\sid="([^"]*)"/g))assert.match(id,/^\{\{(\.\.\/)?sheetId\}\}-/);
  for(const [,key] of source.matchAll(/localize '([\w.]+)'/g))words(key);
  for(const [tag] of source.matchAll(/<(?:button|summary)\b[^>]*>/g))assert.match(tag,/data-keyboard-focus="true"/);
});
