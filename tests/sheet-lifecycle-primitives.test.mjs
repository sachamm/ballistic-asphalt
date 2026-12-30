// SPDX-License-Identifier: GPL-3.0-only
// Behavioral and static tests for Slice 0D lifecycle primitives and legacy sheet defect fixes (#842).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sheetListenerIssues} from "../scripts/sheet-listeners.mjs";
import {BODY_DOCK_CLASS,BODY_DOCK_CSS_VARS,DomBindingScope,HOOK_REGISTRY_DOM_CHANNELS,HOOK_REGISTRY_EVENTS,HookRegistry,SheetLifecycleMixin,announceLiveText} from "../module/sheets/sheet-lifecycle.mjs";
import {driverTemplates} from "./support/driver-templates.mjs";

const makeHooks=()=>{let s=0;const active=new Map(),removed=[];return {on(e,cb){const id=++s;active.set(id,{e,cb});return id;},off(e,id){removed.push({e,id});active.delete(id);},emit(e,...a){for(const r of [...active.values()])if(r.e===e)r.cb(...a);},active,removed};};
const makeRaf=()=>{let s=0;const queued=new Map(),cancelled=[];return {raf:cb=>{const id=++s;queued.set(id,cb);return id;},cancelRaf:id=>{if(queued.delete(id))cancelled.push(id);},flush(){const list=[...queued.entries()];queued.clear();for(const [,cb] of list)cb();},queued,cancelled};};

test("DomBindingScope scopes listeners via AbortSignal and runs cleanups on reset and dispose",()=>{
  const scope=new DomBindingScope(),target=new EventTarget();let clicks=0,cleaned=0,immediate=0;
  scope.on(target,"click",()=>{clicks++;});scope.add(()=>{cleaned++;});
  target.dispatchEvent(new Event("click"));assert.deepEqual([clicks,scope.active],[1,true]);
  const sig=scope.signal;scope.reset();
  assert.deepEqual([sig.aborted,cleaned,scope.active],[true,1,true]);
  target.dispatchEvent(new Event("click"));assert.equal(clicks,1);
  scope.on(target,"click",()=>{clicks++;});scope.add(()=>{cleaned++;});scope.dispose();
  assert.deepEqual([scope.disposed,scope.active,cleaned],[true,false,2]);
  target.dispatchEvent(new Event("click"));assert.equal(clicks,1);
  assert.equal(scope.on(target,"click",()=>{}),false);
  assert.equal(scope.add(()=>{immediate++;}),false);assert.equal(immediate,1);
});

test("HookRegistry exports the complete section 7.5 event inventory",()=>{
  for(const event of ["ballisticAsphaltEncounterChanged","ballisticAsphaltObstaclesChanged","ballisticAsphaltSettingsChanged","clientSettingChanged","renderChatInput","collapseSidebar","collapseSceneNavigation","renderSceneNavigation","renderCameraViews","closeCameraViews","controlToken","targetToken","createToken","updateToken","deleteToken","createRegion","updateRegion","deleteRegion","createRegionBehavior","updateRegionBehavior","deleteRegionBehavior","createWall","updateWall","deleteWall","createDrawing","updateDrawing","deleteDrawing","updateScene","createActor","updateActor","deleteActor","createItem","updateItem","deleteItem","updateUser","userConnected","sightRefresh","visibilityRefresh","canvasReady","canvasTearDown","updateChatMessage","deleteChatMessage"])assert.ok(HOOK_REGISTRY_EVENTS.includes(event),event);
  for(const ch of ["window.resize","matchMedia","#sidebar:transitionend","MutationObserver","ResizeObserver"])assert.ok(HOOK_REGISTRY_DOM_CHANNELS.includes(ch),ch);
});

test("HookRegistry coalesces hooks via rAF, cancels on suspend/dispose, and migrates to microtask when hidden or headless",async()=>{
  const hooks=makeHooks(),raf=makeRaf(),doc={hidden:false},reg=new HookRegistry({hooks,raf:raf.raf,cancelRaf:raf.cancelRaf,doc});
  let runs=0;reg.onMany(["updateToken","updateActor","sightRefresh"],()=>{runs++;},{coalesce:true});
  hooks.emit("updateToken");hooks.emit("updateActor");hooks.emit("sightRefresh");
  assert.deepEqual([raf.queued.size,runs],[1,0]);raf.flush();assert.equal(runs,1);
  hooks.emit("updateToken");reg.suspend();assert.deepEqual([raf.cancelled.length,raf.queued.size],[1,0]);
  hooks.emit("updateActor");raf.flush();assert.equal(runs,1);
  // Visible -> hidden migrates pending rAF to microtask.
  reg.resume();hooks.emit("updateToken");assert.equal(raf.queued.size,1);
  doc.hidden=true;hooks.emit("updateActor");
  assert.deepEqual([raf.queued.size,raf.cancelled.length],[0,2]);
  await Promise.resolve();assert.equal(runs,2);
  // Dispose before microtask flush suppresses execution.
  hooks.emit("sightRefresh");reg.dispose();await Promise.resolve();
  assert.deepEqual([runs,hooks.active.size,hooks.removed.length],[2,0,3]);
  reg.dispose();assert.equal(hooks.removed.length,3);
  // Headless (no rAF) uses microtask and guards suspend().
  const h2=makeHooks(),r2=new HookRegistry({hooks:h2,raf:null,cancelRaf:null,doc:{hidden:false}});let c2=0;
  r2.on("updateScene",()=>{c2++;},{coalesce:true});h2.emit("updateScene");h2.emit("updateScene");
  await Promise.resolve();assert.equal(c2,1);
  h2.emit("updateScene");r2.suspend();await Promise.resolve();assert.equal(c2,1);r2.dispose();
});

test("HookRegistry coalesces bursts from mediaQuery, MutationObserver, ResizeObserver, and style diffing, and disposes cleanly",async()=>{
  const raf=makeRaf(),win=new EventTarget(),mql=new EventTarget(),sidebar=new EventTarget(),muts=[],resizes=[];
  class MO{constructor(cb){this.cb=cb;this.q=[];this.takes=0;this.disconnected=false;muts.push(this);}observe(t,i){this.t=t;this.i=i;}disconnect(){this.disconnected=true;this.q.length=0;}takeRecords(){this.takes++;return this.q.splice(0);}trigger(r=[]){this.cb(r,this);}defer(r){this.q.push(...r);queueMicrotask(()=>{if(!this.disconnected&&this.q.length)this.cb(this.q.splice(0),this);});}}
  class RO{constructor(cb){this.cb=cb;this.disconnected=false;resizes.push(this);}observe(t){this.t=t;}disconnect(){this.disconnected=true;}trigger(e=[]){this.cb(e,this);}}
  const style=new Map([["--ui-scale","1"]]),body={style:{getPropertyValue:k=>style.get(k)??""}},iface={};
  const reg=new HookRegistry({raf:raf.raf,cancelRaf:raf.cancelRaf,doc:{hidden:false},win});
  let wc=0,mc=0,lastM=null,tc=0,sc=0,moc=0,mob=0,rc=0,lastR=null;
  reg.onWindowResize(()=>{wc++;});reg.onMediaQuery(mql,e=>{mc++;lastM=e;},{coalesce:true});reg.onDom(sidebar,"transitionend",()=>{tc++;},{coalesce:true});
  reg.observeMutations(iface,{attributes:true},r=>{moc++;mob=r.length;},{MutationObserver:MO});
  reg.observeStyleProperty(body,"--ui-scale",()=>{sc++;},{MutationObserver:MO,coalesce:false});
  reg.observeResize(iface,e=>{rc++;lastR=e;},{ResizeObserver:RO});
  win.dispatchEvent(new Event("resize"));win.dispatchEvent(new Event("resize"));
  const e1=new Event("change"),e2=new Event("change");mql.dispatchEvent(e1);mql.dispatchEvent(e2);
  sidebar.dispatchEvent(new Event("transitionend"));sidebar.dispatchEvent(new Event("transitionend"));
  muts[0].trigger([{a:1}]);muts[0].trigger([{b:2},{c:3}]);resizes[0].trigger([{w:1}]);resizes[0].trigger([{w:2}]);
  raf.flush();
  assert.deepEqual([wc,mc,tc,moc,mob,rc],[1,1,1,1,3,1]);assert.equal(lastM,e2);assert.deepEqual(lastR,[{w:2}]);
  // Suspended observer drains both JS buffer and native takeRecords() so deferred records do not replay across suspend/resume.
  muts[0].trigger([{stale:true}]);muts[0].defer([{queued:true}]);reg.suspend();reg.resume();await Promise.resolve();raf.flush();
  assert.equal(moc,1);assert.ok(muts[0].takes>=1);
  reg.suspend();muts[0].defer([{during:true}]);reg.resume();await Promise.resolve();raf.flush();assert.equal(moc,1);
  muts[0].defer([{fresh:true}]);await Promise.resolve();raf.flush();assert.deepEqual([moc,mob],[2,1]);
  muts[1].trigger();assert.equal(sc,0);style.set("--ui-scale","1.25");muts[1].trigger();assert.equal(sc,1);
  reg.dispose();assert.deepEqual([muts[0].disconnected,resizes[0].disconnected],[true,true]);
  win.dispatchEvent(new Event("resize"));mql.dispatchEvent(new Event("change"));sidebar.dispatchEvent(new Event("transitionend"));raf.flush();
  assert.deepEqual([wc,mc,tc,moc,rc],[1,1,1,2,1]);
});

test("SheetLifecycleMixin handles overlapping renders, failed close recovery, theme/dock cleanup, and post-dispose guards",async()=>{
  const hooks=makeHooks(),prev=globalThis.Hooks;globalThis.Hooks=hooks;
  try {
    const deferred=()=>{let resolve;return {promise:new Promise(r=>{resolve=r;}),resolve};};
    class BaseApp {
      static PARTS={view:{template:"v"},edit:{template:"e"}};
      constructor(){
        this.rendered=true;this.isEditable=true;this.form={};this.parts={edit:{}};this.events=[];this.renderCalls=[];this.gate=null;
        const cls=new Set(["ba-root","themed"]),bc=new Set(),bv=new Map();
        this.element={
          classList:{add:c=>cls.add(c),remove:c=>cls.delete(c),contains:c=>cls.has(c),[Symbol.iterator]:()=>cls[Symbol.iterator]()},
          ownerDocument:{hidden:false,body:{classList:{add:c=>bc.add(c),remove:c=>bc.delete(c),contains:c=>bc.has(c)},style:{setProperty:(k,v)=>bv.set(k,v),removeProperty:k=>bv.delete(k),has:k=>bv.has(k)}}}
        };
      }
      async _onRender(){const g=this.gate;this.gate=null;if(g)await g;this.events.push("render");}
      async submit(){this.events.push("submit");}
      async render(o){this.renderCalls.push(o);await this._onRender({},o);return this;}
      async close(){this.rendered=false;this._onClose({});this.events.push("close");return this;}
      _onClose(){this.events.push("_onClose");}
    }
    class Demo extends SheetLifecycleMixin(BaseApp){disposeCount=0;_onDisposeLifecycle(){this.disposeCount++;}}

    // Reverse-order overlapping renders: stale render aborts only its own scope.
    const ov=new Demo(),g1=deferred(),g2=deferred();
    ov.gate=g1.promise;const r1=ov._onRender({},{});const s1=ov.domScope;
    ov.gate=g2.promise;const r2=ov._onRender({},{});const s2=ov.domScope;
    assert.equal(s1.signal.aborted,true);g2.resolve();await r2;g1.resolve();await r1;assert.equal(s2.active,true);

    // Non-editable skips submit, disposes once, and post-dispose getters stay disposed.
    const rev=new Demo();rev.isEditable=false;await rev._onRender({},{});rev.hookRegistry.on("updateActor",()=>{});
    await rev.close();assert.deepEqual(rev.events,["render","_onClose","close"]);
    assert.deepEqual([rev.disposeCount,hooks.active.size,rev.hookRegistry.disposed,rev.domScope.disposed],[1,0,true,true]);
    assert.equal(rev.hookRegistry.on("updateActor",()=>{}),null);assert.equal(hooks.active.size,0);

    // Failed submit suspends/aborts before submit and rebinds active parts on catch.
    const fail=new Demo();await fail._onRender({},{});const sig=fail.domScope.signal;let fired=false;
    fail.hookRegistry.on("updateActor",()=>{fired=true;});
    fail.submit=async()=>{assert.deepEqual([sig.aborted,fail.hookRegistry.suspended],[true,true]);hooks.emit("updateActor");throw new Error("rejected");};
    await assert.rejects(fail.close(),/rejected/);
    assert.deepEqual([fired,fail.rendered,fail.domScope.active,fail.hookRegistry.suspended],[false,true,true,false]);
    assert.deepEqual(fail.renderCalls,[{force:true,parts:["edit"],rebindAfterFailedClose:true}]);

    // Dock cleanup removes body class/vars; theme cleanup preserves pre-existing `themed`.
    const body=fail.element.ownerDocument.body;body.classList.add(BODY_DOCK_CLASS);
    for(const v of BODY_DOCK_CSS_VARS)body.style.setProperty(v,"10px");
    fail._claimBodyDock(fail.element.ownerDocument);fail._syncCopiedThemeClasses({classList:["themed","theme-dark","other"]});
    assert.equal(fail.element.classList.contains("theme-dark"),true);
    fail.submit=async()=>{};await fail.close();
    assert.equal(body.classList.contains(BODY_DOCK_CLASS),false);
    for(const v of BODY_DOCK_CSS_VARS)assert.equal(body.style.has(v),false,v);
    assert.deepEqual([fail.element.classList.contains("theme-dark"),fail.element.classList.contains("themed"),fail.disposeCount],[false,true,1]);

    // Reopening resets _disposed.
    fail.rendered=true;await fail._onRender({},{});assert.equal(fail._disposed,false);
    await fail.close();assert.equal(fail.disposeCount,2);
  } finally {if(prev===undefined)delete globalThis.Hooks;else globalThis.Hooks=prev;}
});

test("direct sheet listeners require a signal in their own options", () => {
  const name = "module/sheets/example.mjs";
  const check = source => sheetListenerIssues(name, source);
  assert.deepEqual(check(`
    // tile.addEventListener("keydown", handler)
    this.domScope.on(tile, "click", handler);
    const shared = {capture:true, signal: controller.signal};
    tile.addEventListener("input", handler, shared);
    tile?.addEventListener?.("change", event => {
      save(event, read(a, b));
    }, {signal});
  `), []);
  for (const source of [
    'tile.addEventListener("keydown", handler)',
    'tile?.addEventListener?.("keydown", handler, options)',
    'function other() { const options = {signal}; } tile.addEventListener("keydown", handler, options)',
    'tile.addEventListener("keydown", handler, {nested:{signal}})',
    'tile.addEventListener("keydown", () => save({signal}), {once:true})',
    'tile.addEventListener("keydown", handler); tile.addEventListener("focus", handler, {signal})'
  ]) {
    const issues = check(source);
    assert.equal(issues.length, 1, source);
    assert.match(issues[0], /example\.mjs:1: addEventListener needs \{ signal \}/);
  }
  const sheet = "module/sheets/record-sheet.mjs";
  const source = readFileSync(new URL("../" + sheet, import.meta.url), "utf8");
  assert.deepEqual(sheetListenerIssues(sheet, source), []);
  assert.ok(sheetListenerIssues(sheet, source.replace("const listenerOptions={signal:this._controlListeners.signal}", "const listenerOptions={}")).length);
  assert.ok(sheetListenerIssues(sheet, source.replace("this._bindTripMass(listenerOptions)", "this._bindTripMass({})")).length);
});

test("registry subscriptions must keep their matching disposal callbacks", () => {
  for (const [file, cleanup] of [
    ["sheet-lifecycle", "target.removeEventListener(type,handler,options)"],
    ["sheet-lifecycle", 'list.removeEventListener("change",handler)']
  ]) {
    const name = "module/sheets/" + file + ".mjs";
    const source = readFileSync(new URL("../" + name, import.meta.url), "utf8");
    assert.deepEqual(sheetListenerIssues(name, source), []);
    assert.equal(sheetListenerIssues(name, source.replace(cleanup, "")).length, 1, cleanup);
  }
});

test("catalogue subscriptions share the lifetime of the hook registry",()=>{
  const name="module/sheets/equipment-catalogue.mjs",source=readFileSync(new URL("../"+name,import.meta.url),"utf8");
  assert.match(source,/registry\.track\(\(\)=>\{controller\.abort\(\)/);
  assert.equal(sheetListenerIssues(name,source.replace('("notice",notice,{signal})','("notice",notice)')).length,1);
});

function summaryKeys(hbs) {
  const keys = new Set();
  for (const [tag] of hbs.matchAll(/<summary\b[^>]*>/g)) {
    const key = tag.match(/\sdata-focus-key="([^"]+)"/)?.[1];
    assert.ok(key?.trim(), tag);
    assert.ok(!keys.has(key), "Duplicate summary key " + key);
    keys.add(key);
  }
  return keys;
}

test("record sheet and Driver Hub summaries have distinct focus keys", () => {
  const hbs = readFileSync(new URL("../templates/record-sheet.hbs", import.meta.url), "utf8");
  const sizes = [hbs, driverTemplates()].map(source => summaryKeys(source).size);
  assert.ok(sizes[0] >= 9 && sizes[1] >= 19, sizes.join());
  const repeated = '<summary data-focus-key="designer">Section</summary>';
  assert.throws(() => summaryKeys(repeated + repeated), /Duplicate summary key designer/);
});

test("static checks: quote listenerOptions, zero <output>, rescued craft controls, single announcer, and sheetId IDs",()=>{
  const sheetJs=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const prefix of ["tireChange","suspension","sidecarFrame"])assert.match(sheetJs,new RegExp(`querySelectorAll\\('\\[data-input\\^="${prefix}"\\]'\\)\\)input\\.addEventListener\\("change",announce,listenerOptions\\)`),prefix);
  assert.match(sheetJs,/wheelguards:vehicle\?concealWheelguardRows\(/);
  for(const p of ["record-sheet.hbs","terrain-region-config.hbs","practice-setup.hbs","fight-awards.hbs"])assert.doesNotMatch(readFileSync(new URL(`../templates/${p}`,import.meta.url),"utf8"),/<output\b/i,p);
  const hbs=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(hbs,/data-sheet-announcer role="status" aria-live="polite" aria-atomic="true"/);
  const s=hbs.indexOf('<summary data-focus-key="designer">Vehicle designer</summary>'),block=hbs.slice(s,hbs.indexOf("</fieldset></details>",s));
  for(const t of ["changeHull","boatStatus","hoverStatus","helicopterStatus","hasBombs","heliSystemToggle"]){assert.ok(hbs.includes(t),t);assert.equal(block.includes(t),false,t);}
  for(const p of ["practice-setup.hbs","fight-awards.hbs"]){
    const ids=[...readFileSync(new URL(`../templates/${p}`,import.meta.url),"utf8").matchAll(/(?<![-\w])id="([^"]+)"/g)].map(m=>m[1]);
    assert.ok(ids.length>=3);for(const id of ids)assert.match(id,/^\{\{(?:\.\.\/)*sheetId\}\}-/,`${p}: ${id}`);
  }
  // Rendered-template check: craft controls stay in vehicle context and enabled during an encounter.
  const runHbs=ctx=>{const get=(o,p)=>p.split(".").reduce((v,k)=>v?.[k],o),ok=v=>Array.isArray(v)?v.length>0:Boolean(v),st=[{on:true,hit:true}];let out="";for(const t of hbs.split(/({{[^}]*}})/)){const top=st.at(-1),m=t.startsWith("{{")&&t.match(/^{{#(if|unless|each|with) ([^}]+)}}$/);if(!t.startsWith("{{")){if(top.on)out+=t;}else if(m){const v=ok(get(ctx,m[2])),on=top.on&&(m[1]==="unless"?!v:v);st.push({p:top.on,on,hit:on});}else if(t==="{{else}}"){top.on=top.p&&!top.hit;top.hit=true;}else if(t.startsWith("{{else if ")){const v=ok(get(ctx,t.slice(10,-2)));top.on=top.p&&!top.hit&&v;if(v)top.hit=true;}else if(t.startsWith("{{/"))st.pop();else if(top.on&&!/^{{(!|localize )/.test(t))out+=String(get(ctx,t.slice(2,-2).trim())??"");}assert.equal(st.length,1);return out;};
  const fsDis=(h,m)=>{const x=h.indexOf(m);if(x<0)return null;const s=[];for(const r of h.slice(0,x).matchAll(/<(\/?)fieldset\b([^>]*)>/gi))if(r[1])s.pop();else s.push(/\bdisabled\b/i.test(r[2]));return s.some(Boolean);};
  const craft={hull:{timed:true},boatStatus:{seaLabel:"Calm",draft:1},hoverStatus:{thrustFansAlive:2,thrustFansTotal:2,liftFanAlive:true},hasBombs:true,hasBombBay:true,helicopterStatus:{flightPhase:"hover",altitude:2}};
  const active=runHbs({vehicle:true,editable:true,encounterActive:true,design:{},stats:{errors:[]},...craft}),nonVeh=runHbs({vehicle:false,editable:true,encounterActive:true,...craft}),ro=runHbs({vehicle:true,editable:false,encounterActive:true,design:{},stats:{errors:[]},...craft});
  const expect=['data-action="changeHull"','Water: Calm','Thrust fans: 2 / 2','To drop a bomb','data-action="heliSystemToggle" data-mode="open"','data-action="heliSystemToggle" data-mode="close"','Helicopter: hover'];
  for(const m of expect){assert.equal(fsDis(active,m),false,m);assert.equal(nonVeh.includes(m),false,m);}
  assert.doesNotMatch(active,/<button[^>]*data-action="(?:changeHull|heliSystemToggle)"[^>]*\bdisabled\b/);
  assert.equal(fsDis(active,'data-action="build"'),true);
  for(const b of ['data-action="changeHull"','data-action="heliSystemToggle" data-mode="open"'])assert.equal(fsDis(ro,b),true,b);
});

test("record-sheet persists _detailsState by data-focus-key and routes dynamic count/quote changes to the shared announcer",async()=>{
  class BaseSheet{constructor(){this.rendered=true;this.isEditable=true;this.form={};}async _onRender(){}async submit(){}async render(){return this;}async close(){this.rendered=false;return this;}}
  const saved={foundry:globalThis.foundry,game:globalThis.game,Option:globalThis.Option};
  globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:B=>B},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{getProperty:(o,p)=>p.split(".").reduce((v,k)=>v?.[k],o),deepClone:structuredClone}};
  globalThis.game={i18n:{localize:k=>k},settings:{get:()=>false}};globalThis.Option=class{constructor(label,value){Object.assign(this,{label,value});}};
  try {
    const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
    const summary={dataset:{focusKey:"designer"},textContent:"Vehicle designer"},details=Object.assign(new EventTarget(),{open:false,querySelector:sel=>sel==="summary"?summary:null});
    const announcer={textContent:""},quoteOut={textContent:""},purchase={disabled:false},mount=Object.assign(new EventTarget(),{value:"front"});
    const mk=()=>Object.assign(new EventTarget(),{value:"",dataset:{},replaceChildren(...o){this.options=o;this.value=o[0]?.value??"";}});
    const search=mk(),type=mk(),select=mk(),eqCount={textContent:""};
    const parts={"[data-sheet-announcer]":announcer,'[data-input="equipmentSearch"]':search,'[data-input="equipmentType"]':type,'[data-input="preset"]':select,"[data-equipment-count]":eqCount,'[data-action="purchaseWeapon"]':purchase,'[data-input="purchaseMount"]':mount,"[data-purchase-quote]":quoteOut};
    const sheet=new BallisticActorSheet();sheet.document={system:{design:{body:"midsize"},originalWeapons:{}},items:{contents:[]}};
    sheet.element={querySelectorAll:sel=>sel==="details"?[details]:[],querySelector:sel=>parts[sel]??null};
    await sheet._onRender({},{});
    assert.match(eqCount.textContent,/equipment choices$/);assert.equal(announcer.textContent,"");
    // Two searches with equal 1-item counts selecting different presets announce both count and updated quote.
    search.value="flamethrower";search.dispatchEvent(new Event("input"));
    const firstQuote=quoteOut.textContent;assert.ok(announcer.textContent.includes(eqCount.textContent));
    search.value="vulcan";search.dispatchEvent(new Event("input"));
    assert.notEqual(quoteOut.textContent,firstQuote);assert.ok(announcer.textContent.includes(quoteOut.textContent));
    assert.ok(announceLiveText(sheet.element,"Quote updated"));assert.equal(announcer.textContent,"Quote updated");
    details.open=true;details.dispatchEvent(new Event("toggle"));summary.textContent="Concepteur de vehicule";details.open=false;
    await sheet._onRender({},{});assert.equal(details.open,true);assert.equal(sheet._detailsState.has("designer"),true);
    await sheet.close();
  } finally {
    if(saved.foundry===undefined)delete globalThis.foundry;else globalThis.foundry=saved.foundry;
    if(saved.game===undefined)delete globalThis.game;else globalThis.game=saved.game;
    if(saved.Option===undefined)delete globalThis.Option;else globalThis.Option=saved.Option;
  }
});
