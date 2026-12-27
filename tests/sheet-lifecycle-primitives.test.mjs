// SPDX-License-Identifier: GPL-3.0-only
// Behavioral and static tests for Slice 0D lifecycle primitives and legacy
// sheet defect fixes (issue #842; UI/UX Workbench Spec v10.1 §§1.2, 2.6, 7.4, 7.5).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  BODY_DOCK_CLASS,
  BODY_DOCK_CSS_VARS,
  DomBindingScope,
  HOOK_REGISTRY_DOM_CHANNELS,
  HOOK_REGISTRY_EVENTS,
  HookRegistry,
  SheetLifecycleMixin
} from "../module/sheets/sheet-lifecycle.mjs";

function makeHooksMock() {
  let seq=0;
  const active=new Map(),removed=[];
  const hooks={
    on(event,callback){const id=++seq;active.set(id,{event,callback});return id;},
    off(event,id){removed.push({event,id});active.delete(id);},
    emit(event,...args){for(const entry of [...active.values()])if(entry.event===event)entry.callback(...args);},
    active,removed
  };
  return hooks;
}

function makeRafMock() {
  let seq=0;
  const queued=new Map(),cancelled=[];
  const raf=callback=>{const id=++seq;queued.set(id,callback);return id;};
  const cancelRaf=id=>{if(queued.delete(id))cancelled.push(id);};
  const flush=()=>{const list=[...queued.entries()];queued.clear();for(const [,cb] of list)cb();};
  return {raf,cancelRaf,queued,cancelled,flush};
}

test("DomBindingScope scopes listeners via AbortSignal and runs tracked cleanups on reset and dispose",()=>{
  const scope=new DomBindingScope(),target=new EventTarget();
  let clicks=0,cleaned=0;
  scope.on(target,"click",()=>{clicks++;});
  scope.add(()=>{cleaned++;});
  target.dispatchEvent(new Event("click"));
  assert.equal(clicks,1);
  assert.equal(scope.active,true);

  const firstSignal=scope.signal;
  scope.reset();
  assert.equal(firstSignal.aborted,true);
  assert.equal(cleaned,1);
  assert.equal(scope.active,true);
  target.dispatchEvent(new Event("click"));
  assert.equal(clicks,1,"old listener removed on reset");

  scope.on(target,"click",()=>{clicks++;});
  scope.add(()=>{cleaned++;});
  scope.dispose();
  assert.equal(scope.disposed,true);
  assert.equal(scope.active,false);
  assert.equal(cleaned,2);
  target.dispatchEvent(new Event("click"));
  assert.equal(clicks,1,"listener removed on dispose");
  assert.equal(scope.on(target,"click",()=>{clicks++;}),false,"post-dispose bindings are ignored");
  let immediate=0;
  assert.equal(scope.add(()=>{immediate++;}),false);
  assert.equal(immediate,1,"cleanup added after dispose executes immediately");
});

test("HookRegistry exports the complete section 7.5 event inventory",()=>{
  const expected=[
    "ballisticAsphaltEncounterChanged","ballisticAsphaltObstaclesChanged","ballisticAsphaltSettingsChanged",
    "clientSettingChanged","renderChatInput","collapseSidebar","collapseSceneNavigation","renderSceneNavigation",
    "renderCameraViews","closeCameraViews","controlToken","targetToken",
    "createToken","updateToken","deleteToken","createRegion","updateRegion","deleteRegion",
    "createRegionBehavior","updateRegionBehavior","deleteRegionBehavior",
    "createWall","updateWall","deleteWall","createDrawing","updateDrawing","deleteDrawing",
    "updateScene","createActor","updateActor","deleteActor","createItem","updateItem","deleteItem",
    "updateUser","userConnected","sightRefresh","visibilityRefresh",
    "canvasReady","canvasTearDown","updateChatMessage","deleteChatMessage"
  ];
  for(const event of expected)assert.ok(HOOK_REGISTRY_EVENTS.includes(event),`Missing §7.5 hook: ${event}`);
  for(const channel of ["window.resize","matchMedia","#sidebar:transitionend","MutationObserver","ResizeObserver"]){
    assert.ok(HOOK_REGISTRY_DOM_CHANNELS.includes(channel),`Missing §7.5 DOM channel: ${channel}`);
  }
});

test("HookRegistry coalesces callbacks via rAF and cancels pending frames on suspend and dispose",()=>{
  const hooks=makeHooksMock(),rafMock=makeRafMock();
  const registry=new HookRegistry({hooks,raf:rafMock.raf,cancelRaf:rafMock.cancelRaf,doc:{hidden:false}});
  let runs=0;
  registry.onMany(["updateToken","updateActor","sightRefresh"],()=>{runs++;},{coalesce:true});
  assert.equal(registry.hookCount,3);

  hooks.emit("updateToken");
  hooks.emit("updateActor");
  hooks.emit("sightRefresh");
  assert.equal(rafMock.queued.size,1,"burst coalesced into a single animation frame");
  assert.equal(runs,0);
  rafMock.flush();
  assert.equal(runs,1);

  // Suspend cancels the scheduled animation frame and drops pending work.
  hooks.emit("updateToken");
  assert.equal(rafMock.queued.size,1);
  registry.suspend();
  assert.equal(rafMock.cancelled.length,1);
  assert.equal(rafMock.queued.size,0);
  hooks.emit("updateActor");
  assert.equal(rafMock.queued.size,0,"events ignored while suspended");
  rafMock.flush();
  assert.equal(runs,1);

  // Resume re-enables delivery; dispose cancels any pending frame and unhooks everything.
  registry.resume();
  hooks.emit("updateToken");
  assert.equal(rafMock.queued.size,1);
  registry.dispose();
  assert.equal(rafMock.cancelled.length,2);
  assert.equal(hooks.active.size,0);
  assert.equal(hooks.removed.length,3);
  registry.dispose();
  assert.equal(hooks.removed.length,3,"dispose is idempotent");
});

test("HookRegistry falls back to queueMicrotask when rAF is absent or document.hidden is true and guards suspended/disposed state",async()=>{
  // 1. rAF absent -> queueMicrotask fallback.
  const hooksA=makeHooksMock();
  const regA=new HookRegistry({hooks:hooksA,raf:null,cancelRaf:null,doc:{hidden:false}});
  let runsA=0;
  regA.on("updateScene",()=>{runsA++;},{coalesce:true});
  hooksA.emit("updateScene");
  hooksA.emit("updateScene");
  assert.equal(runsA,0);
  await Promise.resolve();
  assert.equal(runsA,1);

  // Suspending before microtask flush suppresses execution.
  hooksA.emit("updateScene");
  regA.suspend();
  await Promise.resolve();
  assert.equal(runsA,1,"callback skipped when suspended before microtask flush");
  regA.dispose();

  // 2. document.hidden === true -> bypasses rAF and uses queueMicrotask.
  const hooksB=makeHooksMock(),rafMock=makeRafMock();
  const regB=new HookRegistry({hooks:hooksB,raf:rafMock.raf,cancelRaf:rafMock.cancelRaf,doc:{hidden:true}});
  let runsB=0;
  regB.on("canvasReady",()=>{runsB++;},{coalesce:true});
  hooksB.emit("canvasReady");
  assert.equal(rafMock.queued.size,0,"hidden document must not block on rAF");
  await Promise.resolve();
  assert.equal(runsB,1);

  // Disposing before microtask flush suppresses execution.
  hooksB.emit("canvasReady");
  regB.dispose();
  await Promise.resolve();
  assert.equal(runsB,1,"callback skipped when disposed before microtask flush");
});

test("HookRegistry cleans up DOM listeners, matchMedia, MutationObserver, style diffing, and ResizeObserver on dispose",()=>{
  const rafMock=makeRafMock();
  const win=new EventTarget();
  const mql=new EventTarget();
  const sidebar=new EventTarget();
  const observedMutations=[],observedResizes=[];
  class FakeMutationObserver {
    constructor(cb){this.cb=cb;this.disconnected=false;observedMutations.push(this);}
    observe(target,init){this.target=target;this.init=init;}
    disconnect(){this.disconnected=true;}
    trigger(records=[]){this.cb(records,this);}
  }
  class FakeResizeObserver {
    constructor(cb){this.cb=cb;this.disconnected=false;observedResizes.push(this);}
    observe(target){this.target=target;}
    disconnect(){this.disconnected=true;}
    trigger(entries=[]){this.cb(entries,this);}
  }
  const styleProps=new Map([["--ui-scale","1"]]);
  const body={style:{getPropertyValue:k=>styleProps.get(k)??""}};
  const iface={};

  const registry=new HookRegistry({raf:rafMock.raf,cancelRaf:rafMock.cancelRaf,doc:{hidden:false},win});
  let resizes=0,mediaChanges=0,transitions=0,scaleChanges=0,ifaceResizes=0;
  registry.onWindowResize(()=>{resizes++;});
  registry.onMediaQuery(mql,()=>{mediaChanges++;});
  registry.onDom(sidebar,"transitionend",()=>{transitions++;});
  registry.observeStyleProperty(body,"--ui-scale",()=>{scaleChanges++;},{MutationObserver:FakeMutationObserver,coalesce:false});
  registry.observeResize(iface,()=>{ifaceResizes++;},{ResizeObserver:FakeResizeObserver});

  win.dispatchEvent(new Event("resize"));
  rafMock.flush();
  assert.equal(resizes,1);

  mql.dispatchEvent(new Event("change"));
  assert.equal(mediaChanges,1);

  sidebar.dispatchEvent(new Event("transitionend"));
  assert.equal(transitions,1);

  // Unchanged --ui-scale write (e.g. BA setting --ba-dock-height) must not trigger.
  observedMutations[0].trigger();
  assert.equal(scaleChanges,0);
  styleProps.set("--ui-scale","1.25");
  observedMutations[0].trigger();
  assert.equal(scaleChanges,1);

  observedResizes[0].trigger();
  rafMock.flush();
  assert.equal(ifaceResizes,1);

  registry.dispose();
  assert.equal(observedMutations[0].disconnected,true);
  assert.equal(observedResizes[0].disconnected,true);
  win.dispatchEvent(new Event("resize"));
  mql.dispatchEvent(new Event("change"));
  sidebar.dispatchEvent(new Event("transitionend"));
  rafMock.flush();
  assert.deepEqual([resizes,mediaChanges,transitions,scaleChanges,ifaceResizes],[1,1,1,1,1]);
});

test("SheetLifecycleMixin skips submit when not editable, rebinds active parts on failed close, and disposes idempotently",async()=>{
  const hooks=makeHooksMock();
  const previousHooks=globalThis.Hooks;
  globalThis.Hooks=hooks;
  try {
    class BaseApp {
      static PARTS={view:{template:"v"},edit:{template:"e"}};
      constructor(){
        this.rendered=true;
        this.isEditable=true;
        this.form={};
        this.parts={edit:{}};
        this.events=[];
        this.renderCalls=[];
        this.element=this.#makeElement();
      }
      #makeElement(){
        const classes=new Set(["ba-root"]);
        const bodyClasses=new Set();
        const bodyVars=new Map();
        return {
          classList:{
            add:c=>classes.add(c),
            remove:c=>classes.delete(c),
            has:c=>classes.has(c),
            [Symbol.iterator]:()=>classes[Symbol.iterator]()
          },
          ownerDocument:{
            hidden:false,
            body:{
              classList:{
                add:c=>bodyClasses.add(c),
                remove:c=>bodyClasses.delete(c),
                contains:c=>bodyClasses.has(c)
              },
              style:{
                setProperty:(k,v)=>bodyVars.set(k,v),
                removeProperty:k=>bodyVars.delete(k),
                has:k=>bodyVars.has(k)
              }
            }
          }
        };
      }
      async _onRender(){this.events.push("base:_onRender");}
      async submit(){this.events.push("submit");if(this.failSubmit)throw new Error("save rejected");}
      async render(options){this.renderCalls.push(options);await this._onRender({},options);return this;}
      async close(){this.rendered=false;this._onClose({});this.events.push("base:close");return this;}
      _onClose(){this.events.push("base:_onClose");}
    }

    class DemoSheet extends SheetLifecycleMixin(BaseApp) {
      disposeCount=0;
      _onDisposeLifecycle(){this.disposeCount++;}
    }

    // 1. Non-editable (e.g. revoked ownership) skips submit and disposes once.
    const revoked=new DemoSheet();
    revoked.isEditable=false;
    await revoked._onRender({},{});
    revoked.hookRegistry.on("updateActor",()=>{});
    await revoked.close();
    assert.deepEqual(revoked.events,["base:_onRender","base:_onClose","base:close"]);
    assert.equal(revoked.disposeCount,1,"idempotent teardown runs once across _onClose and post-super.close");
    assert.equal(hooks.active.size,0);

    // 2. Editable sheet with failed submit suspends hooks & aborts domScope before submit,
    //    then re-renders explicit active parts with rebindAfterFailedClose: true.
    const failing=new DemoSheet();
    failing.failSubmit=true;
    await failing._onRender({},{});
    const initialSignal=failing.domScope.signal;
    let hookFiredDuringSubmit=false;
    failing.hookRegistry.on("updateActor",()=>{hookFiredDuringSubmit=true;});
    failing.submit=async()=>{
      assert.equal(initialSignal.aborted,true,"domScope aborted before submit");
      assert.equal(failing.hookRegistry.suspended,true,"hooks suspended before submit");
      hooks.emit("updateActor");
      throw new Error("save rejected");
    };
    await assert.rejects(failing.close(),/save rejected/);
    assert.equal(hookFiredDuringSubmit,false);
    assert.equal(failing.rendered,true);
    assert.deepEqual(failing.renderCalls,[{force:true,parts:["edit"],rebindAfterFailedClose:true}]);
    assert.equal(failing.domScope.active,true,"fresh domScope active after failed-close re-render");
    assert.equal(failing.hookRegistry.suspended,false,"hooks resumed after failed-close re-render");

    // 3. Docked owner clears body.ba-bar-docked, all 7 --ba-* CSS vars, and copied theme classes.
    const body=failing.element.ownerDocument.body;
    body.classList.add(BODY_DOCK_CLASS);
    for(const v of BODY_DOCK_CSS_VARS)body.style.setProperty(v,"10px");
    failing._claimBodyDock(failing.element.ownerDocument);
    failing._syncCopiedThemeClasses({classList:["themed","theme-dark","other-class"]});
    assert.equal(failing.element.classList.has("themed"),true);
    assert.equal(failing.element.classList.has("theme-dark"),true);
    assert.equal(failing.element.classList.has("other-class"),false);

    failing.submit=async()=>{failing.events.push("submit");};
    await failing.close();
    assert.equal(body.classList.contains(BODY_DOCK_CLASS),false);
    for(const v of BODY_DOCK_CSS_VARS)assert.equal(body.style.has(v),false,`${v} removed on dispose`);
    assert.equal(failing.element.classList.has("themed"),false);
    assert.equal(failing.element.classList.has("theme-dark"),false);
    assert.equal(failing.disposeCount,1);

    // 4. Subsequent re-render resets _disposed so future close disposes again cleanly.
    failing.rendered=true;
    await failing._onRender({},{});
    assert.equal(failing._disposed,false);
    await failing.close();
    assert.equal(failing.disposeCount,2);
  } finally {
    if(previousHooks===undefined)delete globalThis.Hooks;else globalThis.Hooks=previousHooks;
  }
});

test("static regression checks: quote listeners pass listenerOptions, zero <output> tags, rescued craft controls, stable disclosure keys, and sheetId-prefixed modal IDs",()=>{
  const sheetJs=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const prefix of ["tireChange","suspension","sidecarFrame"]) {
    assert.match(
      sheetJs,
      new RegExp(`querySelectorAll\\('\\[data-input\\^="${prefix}"\\]'\\)\\)input\\.addEventListener\\("change",requote,listenerOptions\\)`),
      `${prefix} quote listener must pass listenerOptions ({ signal })`
    );
  }
  assert.doesNotMatch(sheetJs,/guardFake\?\(item\.system\.guardArmor\?\.value\?"decoy, whole":"decoy, destroyed"\):.*\}\)\)\)/);
  assert.match(sheetJs,/wheelguards:vehicle\?concealWheelguardRows\(/);

  // Zero <output> elements across shipped templates.
  for(const path of ["record-sheet.hbs","terrain-region-config.hbs","practice-setup.hbs","fight-awards.hbs"]) {
    const template=readFileSync(new URL(`../templates/${path}`,import.meta.url),"utf8");
    assert.doesNotMatch(template,/<output\b/i,`${path} must contain zero <output> elements`);
  }

  // Every <summary> in record-sheet.hbs has a stable data-focus-key.
  const recordHbs=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  const summaries=[...recordHbs.matchAll(/<summary\b[^>]*>/g)];
  assert.ok(summaries.length>=21);
  for(const match of summaries)assert.match(match[0],/data-focus-key="/,`Missing data-focus-key on ${match[0]}`);

  // Active craft controls must sit outside the disabled Vehicle designer <fieldset>.
  const designerStart=recordHbs.indexOf('<summary data-focus-key="designer">Vehicle designer</summary>');
  assert.ok(designerStart>0);
  const designerEnd=recordHbs.indexOf("</fieldset></details>",designerStart);
  assert.ok(designerEnd>designerStart);
  const designerBlock=recordHbs.slice(designerStart,designerEnd);
  for(const token of ["changeHull","boatStatus","hoverStatus","helicopterStatus","hasBombs","heliSystemToggle"]) {
    assert.ok(recordHbs.includes(token),`${token} must remain present in record-sheet.hbs`);
    assert.equal(designerBlock.includes(token),false,`${token} must not be trapped inside the disabled designer <fieldset>`);
  }

  // PracticeSetup and FightAwards templates prefix all DOM IDs with {{sheetId}}.
  for(const path of ["practice-setup.hbs","fight-awards.hbs"]) {
    const template=readFileSync(new URL(`../templates/${path}`,import.meta.url),"utf8");
    const ids=[...template.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
    assert.ok(ids.length>=3,`${path} should expose headed/status IDs`);
    for(const id of ids)assert.ok(id.startsWith("{{sheetId}}-"),`${path} static id must be prefixed with {{sheetId}}: ${id}`);
  }
});

test("record-sheet _detailsState persists disclosure state by data-focus-key even if summary text changes",async()=>{
  class BaseSheet {
    constructor(){this.rendered=true;this.isEditable=true;this.form={};}
    async _onRender(){}
    async submit(){}
    async render(){return this;}
    async close(){this.rendered=false;return this;}
  }
  const saved={foundry:globalThis.foundry,game:globalThis.game};
  globalThis.foundry={
    applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},
    utils:{getProperty:(obj,path)=>path.split(".").reduce((v,k)=>v?.[k],obj)}
  };
  globalThis.game={i18n:{localize:key=>key}};
  try {
    const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
    const summary={dataset:{focusKey:"designer"},textContent:"Vehicle designer"};
    const details=Object.assign(new EventTarget(),{open:false,querySelector:sel=>sel==="summary"?summary:null});
    const sheet=new BallisticActorSheet();
    sheet.element={querySelectorAll:sel=>sel==="details"?[details]:[],querySelector:()=>null};
    await sheet._onRender({},{});
    details.open=true;
    details.dispatchEvent(new Event("toggle"));
    // Simulate re-render with translated/changed summary textContent.
    summary.textContent="Concepteur de vehicule";
    details.open=false;
    await sheet._onRender({},{});
    assert.equal(details.open,true,"disclosure open state survives summary text change via data-focus-key");
    assert.equal(sheet._detailsState.has("designer"),true);
    await sheet.close();
  } finally {
    if(saved.foundry===undefined)delete globalThis.foundry;else globalThis.foundry=saved.foundry;
    if(saved.game===undefined)delete globalThis.game;else globalThis.game=saved.game;
  }
});
