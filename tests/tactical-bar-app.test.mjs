// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {setImmediate as settle} from "node:timers/promises";
import {createTacticalBarClass, TacticalBarApp} from "../module/sheets/tactical-bar-app.mjs";
import {BODY_DOCK_CSS_VARS} from "../module/sheets/sheet-lifecycle.mjs";
import {CommandGate, SalvoComposer, OverrideLedger} from "../module/sheets/tactical-bar-state.mjs";
import {createTacticalBarDispatch} from "../module/sheets/tactical-bar-actions.mjs";
import {encounterRules} from "../module/rules/profiles.mjs";
import {createTacticalBarInput} from "../module/sheets/tactical-bar-context.mjs";
import {FIRING_ARC_NOTE} from "../module/sheets/firing-arc-overlay.mjs";
import {WEAPON_CONCEALMENT_NOTICE} from "../module/sheets/weapon-concealment.mjs";

const camel = name => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
class Element extends EventTarget {
  constructor(doc, tag = "div") {
    super();
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.attrs = {};
    this.classList = new Set();
    this.classList.contains = name => this.classList.has(name);
    this.classList.remove = name => this.classList.delete(name);
    const props = new Map();
    this.style = {setProperty: (k,v) => props.set(k,v), getPropertyValue: k => props.get(k) ?? "",
      removeProperty: k => props.delete(k)};
  }
  get firstChild() { return this.children[0]; }
  get isConnected() { return this.ownerDocument.body.contains(this); }
  setAttribute(k,v) {
    this.attrs[k] = String(v);
    if (k.startsWith("data-")) this.dataset[camel(k.slice(5))] = String(v);
  }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  matches(selector) {
    return selector.split(/,\s*/).some(s => {
      if (s === "[hidden]") return !!this.hidden;
      if (s === ":disabled") return !!this.disabled;
      if (s.startsWith("#")) return this.id === s.slice(1);
      if (s.startsWith(".")) return this.classList.has(s.slice(1));
      if (!s.startsWith("[")) return s.toUpperCase() === this.tagName;
      const attrs = [...s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
      return attrs.length && attrs.every(([,k,v]) => k in this.attrs && (v === undefined || this.attrs[k] === v));
    });
  }
  closest(s) { return this.matches(s) ? this : this.parentElement?.closest(s) ?? null; }
  contains(el) { return this === el || this.children.some(c => c.contains(el)); }
  querySelectorAll(s) {
    return this.children.flatMap(c => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]);
  }
  querySelector(s) {
    if (s.includes(" ") && !s.includes(",")) {
      const [first,...rest] = s.split(" ");
      return this.querySelector(first)?.querySelector(rest.join(" ")) ?? null;
    }
    return this.querySelectorAll(s)[0] ?? null;
  }
  appendChild(el) { return this.insertBefore(el, null); }
  insertBefore(el, ref) {
    el.remove();
    this.children.splice(ref ? this.children.indexOf(ref) : this.children.length, 0, el);
    el.parentElement = this;
    return el;
  }
  remove() {
    if (!this.parentElement) return;
    if (this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);
    this.parentElement = null;
  }
  replaceChildren(...children) {
    for (const child of [...this.children]) child.remove();
    for (const child of children) this.appendChild(child);
  }
  focus() {
    if (this.isConnected && !this.disabled && !this.closest("[hidden]") &&
        (this.matches("button, input, select, textarea, summary, [tabindex]") || Number.isInteger(this.tabIndex))) {
      this.ownerDocument.activeElement = this;
    }
  }
  getBoundingClientRect() { return this.rect ?? {width:0, height:0}; }
  add(tag, attrs = {}) {
    const el = this.appendChild(new Element(this.ownerDocument, tag));
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    return el;
  }
}

function emit(root, target, type = "click", props = {}) {
  const e = Object.assign(new Event(type, {cancelable:true}), {button:0}, props);
  Object.defineProperty(e, "target", {value:target});
  root.dispatchEvent(e);
  return e;
}

function fixture(t) {
  const doc = new EventTarget();
  const oldDocument = globalThis.document;
  globalThis.document = doc;
  t.after(() => { globalThis.document = oldDocument; });
  const win = Object.assign(new EventTarget(), {innerWidth:1280, innerHeight:720,
    getComputedStyle: el => ({direction: el.dir ?? "ltr", fontSize:"16px", opacity:"1"})});
  doc.defaultView = win;
  doc.createElement = tag => new Element(doc, tag);
  doc.createDocumentFragment = () => doc.createElement("fragment");
  doc.documentElement = doc.createElement("html");
  doc.body = doc.documentElement.add("body");
  doc.querySelector = s => doc.body.querySelector(s);
  doc.activeElement = doc.body;
  const mount = id => Object.assign(doc.body.add("div"), {id});
  const bottom = mount("ui-bottom"), column = mount("ui-right-column-1");
  const hotbar = bottom.add("div");
  hotbar.id = "hotbar";
  const hooks = new Map();
  const old = globalThis.Hooks;
  globalThis.Hooks = {
    on(name,fn) { const set = hooks.get(name) ?? new Set(); hooks.set(name,set); set.add(fn); return fn; },
    off(name,fn) { hooks.get(name).delete(fn); }
  };
  const calls = [];
  const actor = {uuid:"Actor.a", id:"a", type:"vehicle", name:"A", tokenUuid:"Scene.s.Token.a",
    system:{design:{body:'midsize'},speed:10,crew:[{actorId:"d",role:"driver"},{actorId:"e",role:"gunner"}]}};
  const live = {state:{id:"enc",active:true,turn:1,phase:1,participants:[actor.uuid]},actor,
    participants:[actor], actors:[actor,...["d","e"].map(id => ({type:"driver", id, uuid:"Actor."+id, name:id,
      system:{health:{value:3,max:3},skills:{driving:1,gunner:1},onFoot:false,seatedVehicle:"Actor.a"}}))],user:{id:"gm",isGM:true},isVehicleOwner:true};

  // Model the v14 part replacement boundary. Use the production VM, layout and drawer.
  class Base {
    async _prepareContext() { return {}; }
    async _renderFrame() { return doc.createElement("div"); }
    async render(options = {}) {
      const context = await this._prepareContext(options);
      await this._preRender(context, options);
      if (!this.element) {
        this.element = await this._renderFrame(options);
        this._insertElement(this.element);
      }
      this.element.querySelector(".ba-tactical-bar-part")?.remove();
      const part = this.element.add("div");
      part.classList.add("ba-tactical-bar-part");
      const panel = part.add("div", {"data-ba-dock-panel":""});
      panel.hidden = !context.showPanelContainer;
      panel.add("h2", {"data-ba-panel-heading":"", tabindex:"-1"});
      panel.add("div", {"data-drawer-slot":""});
      const bar = part.add("div", {"data-ba-dock-bar":""});
      const rows = context.collapsedDockBar ? panel : bar;
      if (context.collapsedDockBar) bar.add("button", {"data-action":"barToggleDockPanel","data-ba-dock-restore":""});
      if (context.spaceRecovery.canMinimizeCameraDock) panel.add("button", {"data-action":"barMinimizeCameraDock"});
      for (const action of ["barToggleOrder","barToggleMore","barCommitMove","barOpenTraySection"]) {
        rows.add("button", {"data-action":action, "data-tray-section":"move"});
      }
      if (context.trayOpen) panel.add("button", {"data-action":"barCloseTray"});
      const {fire} = context.tray;
      if (context.showTraySection && context.tray.isFire) {
        if (fire.concealed) panel.add("p", {"data-weapon-concealment":""}).text = fire.concealmentNotice;
        for (const weapon of fire.weapons) {
          if (weapon.canShowArc) panel.add("button", {"data-action":"barToggleFiringArc","data-weapon-id":weapon.id,"aria-pressed":weapon.arcPressed});
          if (weapon.arcPressed) panel.add("p", {"data-firing-arc-readout":""}).text = weapon.arcText;
        }
      }
      const list = rows.add("div", {role:"tablist"});
      for (const tab of context.row2.crewTabs.visibleTabs) {
        list.add("button", {role:"tab","data-action":"barSelectCrew","data-crew-id":tab.id,"aria-selected":tab.selected});
      }
      rows.add("div", {"data-verb-bar":""});
      this.rendered = true;
      await this._onRender(context, options);
      return this;
    }
    async close(options) {
      this.closedWith = options;
      this.rendered = false;
      this.element?.remove();
      this._onClose(options);
      this.element = null;
      return this;
    }
  }
  const Bar = createTacticalBarClass(Base);
  const app = Bar.getInstance({getInput: async () => live, dispatch: async data => calls.push(data)});
  t.after(async () => { await app.close(); globalThis.Hooks = old; });
  const button = name => app.element.querySelector('[data-action="' + name + '"]');
  return {Bar, app, win, doc, bottom, column, hooks, calls, live, button, mount};
}

test("singleton, production part and fresh single dispatch after repeated replacement", async t => {
  const {Bar,app,live,calls,button,bottom} = fixture(t);
  assert.equal(Bar.getInstance(), app);
  assert.equal(new Bar(), app);
  assert.deepEqual(TacticalBarApp.DEFAULT_OPTIONS.window, {frame:false,positioned:false});
  assert.match(Bar.PARTS.barContent.template, /templates\/tactical-bar.hbs$/);
  await Bar.open();
  assert.equal(bottom.firstChild, app.element);
  for (let i=0;i<3;i++) await app.refresh();
  const target = button("barCommitMove");
  const svg = target.add("svg");
  live.state = {...live.state, phase:2};
  emit(app.element, svg);
  emit(app.element, svg, "auxclick", {button:1});
  emit(app.element, app.element.add("button", {"data-action":"close"}));
  const child = app.element.add("div", {"data-ba-app-root":""});
  emit(app.element, child.add("button", {"data-action":"barCommitMove"}));
  await settle();
  assert.equal(calls.length, 1);
  const call = calls[0];
  assert.equal(call.target, target);
  assert.equal(call.action, "barCommitMove");
  assert.equal(call.input.state.phase, 2);
  assert.equal(call.app, app);
  assert.equal(call.ui, app.ui);
  assert.ok(call.ui.commandGate instanceof CommandGate);
  assert.ok(call.ui.salvoComposer instanceof SalvoComposer);
  assert.ok(call.ui.overrideLedger instanceof OverrideLedger);
  assert.equal(call.context.row1.actorUuid, live.actor.uuid);
  child.remove();
  await call.refresh();
  const input = app.element.add("input", {"data-action":"barChangeSpeed"});
  emit(app.element,input);
  emit(app.element,input,"change");
  await settle();
  assert.deepEqual(calls.map(c=>c.action), ["barCommitMove","barChangeSpeed"]);
  app.ui.moveDraft = {skid:1};
  app.ui.salvoComposer.addGroup({targetUuid:"Actor.secret"});
  live.actor = {...live.actor, uuid:"Actor.other"};
  emit(app.element, button("barCommitMove"));
  await settle();
  assert.equal(calls.length,2);
  assert.equal(app.context.row1.actorUuid,"Actor.other",app._actorScope);
  assert.equal(app.ui.moveDraft,undefined);
  assert.equal(app.ui.salvoComposer.groups.length,1);
  await app.close();
  assert.equal(Bar.instance,null);
  assert.equal(app.closedWith.animate,false);
});

test("drawer ownership, focus, repeated rendering, two crossings and disposal", async t => {
  const {app,win,doc,column,button,calls,hooks} = fixture(t);
  await app.render();
  button("barToggleOrder").focus();
  emit(app.element,button("barToggleOrder"));
  await settle();
  const drawer = app.drawer;
  assert.equal(drawer.element.parentElement,column);
  assert.equal(button("barToggleOrder").getAttribute("aria-expanded"),"true");
  const row = drawer.element.querySelector('[data-action="drawerFocus"]');
  row.focus();
  for (let i=0;i<3;i++) await app.refresh();
  win.innerHeight = 650;
  win.dispatchEvent(new Event("resize"));
  await settle();
  assert.equal(app.drawer,drawer);
  assert.equal(app.element.parentElement,doc.body);
  assert.ok(doc.body.classList.has("ba-bar-docked"));
  assert.equal(drawer.element.parentElement,app.element.querySelector("[data-drawer-slot]"));
  assert.equal(doc.activeElement.dataset.drawerFocusKey,row.dataset.drawerFocusKey);
  emit(app.element,doc.activeElement);
  assert.equal(calls.length,0);
  win.innerHeight = 720;
  win.dispatchEvent(new Event("resize"));
  await settle();
  assert.equal(drawer.element.parentElement,column);
  assert.equal(doc.activeElement.dataset.drawerFocusKey,row.dataset.drawerFocusKey);
  const escape = emit(drawer.element,doc.activeElement,"keydown",{key:"Escape"});
  assert.equal(escape.defaultPrevented,true);
  await settle();
  assert.equal(app.drawer,null);
  assert.equal(doc.activeElement,button("barToggleOrder"));
  win.innerWidth = 320;
  win.innerHeight = 256;
  await app.refresh();
  await app.toggleDrawer();
  assert.equal(app.context.collapsedDockBar,true);
  assert.equal(doc.body.style.getPropertyValue("--ba-resting-bar-height"),"44px");
  const old = app.drawer;
  await app.close();
  assert.equal(old.rendered,false);
  assert.ok([...hooks.values()].every(set => set.size === 0));
  assert.ok(!doc.body.classList.has("ba-bar-docked"));
  for (const name of BODY_DOCK_CSS_VARS) assert.equal(doc.body.style.getPropertyValue(name),"");
});

test("manual activation, RTL tab wrap, native keys, tray return and picker isolation", async t => {
  const {app,button,doc,calls} = fixture(t);
  await app.render();
  const root = app.element;
  let tabs = root.querySelectorAll('[role="tab"]');
  assert.equal(tabs.length,2);
  tabs[0].parentElement.dir = "rtl";
  tabs[0].focus();
  emit(root,tabs[0],"keydown",{key:"ArrowRight"});
  assert.equal(doc.activeElement,tabs[1]);
  assert.equal(app.ui.actingCrewId,undefined);
  await app.refresh();
  tabs = root.querySelectorAll('[role="tab"]');
  assert.equal(doc.activeElement,tabs[1]);
  assert.deepEqual(tabs.map(tab=>tab.tabIndex),[-1,0]);
  for (const [key,code] of [[" ","Space"],["Tab","Tab"],["Enter","Enter"]]) {
    assert.equal(emit(root,tabs[1],"keydown",{key,code}).defaultPrevented,false);
  }
  emit(root,tabs[1]);
  await settle();
  assert.equal(app.ui.actingCrewId,"e");
  assert.equal(doc.activeElement.dataset.crewId,"e");
  emit(root,button("barOpenTraySection"));
  await settle();
  assert.equal(app.context.trayOpen,true);
  assert.equal(doc.activeElement,button("barCloseTray"));
  assert.equal(emit(root,doc.activeElement,"keydown",{key:"Escape"}).defaultPrevented,true);
  await settle();
  assert.equal(app.context.trayOpen,false);
  assert.equal(doc.activeElement,button("barOpenTraySection"));
  assert.equal(calls.length,0);
  const picker = root.add("div",{"data-point-picker":"ground"});
  const nudge = picker.add("button",{"data-action":"barPointNudge","data-direction":"up"});
  picker.add("button",{"data-action":"barPointCancel"});
  emit(root,nudge,"keydown",{key:"ArrowUp",shiftKey:true});
  emit(root,nudge,"keydown",{key:"Escape"});
  await settle();
  assert.deepEqual(calls.map(c=>c.action),["barPointNudge","barPointCancel"]);
  assert.equal(calls[0].event.shiftKey,true);
});

test("choosing a counter from the list acts for it and ignores one that is not offered", async t => {
  const {app,live} = fixture(t);
  app.ui.actingChoices = live.actingChoices = [{value:"Scene.s.Token.a",tokenUuid:"Scene.s.Token.a",label:"A"}];
  live.actor = null;
  await app.render();
  const root = app.element, picker = root.add("select", {"data-field":"counter"});
  picker.value = "Scene.s.Token.other";
  emit(root,picker,"change");
  await settle();
  assert.equal(app.ui.actingTokenUuid,undefined);
  picker.value = "Scene.s.Token.a";
  emit(root,picker,"change");
  await settle();
  assert.equal(app.ui.actingTokenUuid,"Scene.s.Token.a");
  // A vehicle without a counter is acted for by its record, and the map selection is let go so it cannot take over.
  const oldCanvas = globalThis.canvas, controlled = [];
  controlled.push({release: () => controlled.pop()});
  globalThis.canvas = {tokens: {controlled, placeables: []}};
  t.after(() => { globalThis.canvas = oldCanvas; });
  app.ui.actingChoices = live.actingChoices = [...live.actingChoices,{value:"Actor.b",actorUuid:"Actor.b",label:"B"}];
  await app.render();
  picker.value = "Actor.b";
  emit(root,picker,"change");
  await settle();
  assert.equal(app.ui.actingActorUuid,"Actor.b");
  assert.equal(app.ui.actingTokenUuid,undefined);
  assert.equal(controlled.length,0);
});

test("the collision drawing follows the GM's open collision tray and leaves with the bar", async t => {
  const {app,live} = fixture(t), shown = [], overlay = {sceneId:"s"};
  app.showCollision = value => shown.push(value);
  live.collision = {contact:"Actor.a|Actor.b",tokenAUuid:"Scene.s.Token.a",tokenBUuid:"Scene.s.Token.b",plan:{text:"Plan",overlay}};
  Object.assign(app.ui, {trayOpen:true,activePanel:"tray",activeTraySection:"collision"});
  await app.render();
  assert.equal(shown.at(-1),overlay);
  Object.assign(app.ui, {trayOpen:false,activePanel:null});
  await app.render();
  assert.equal(shown.at(-1),null);
  Object.assign(app.ui, {trayOpen:true,activePanel:"tray"});
  await app.render();
  assert.equal(shown.at(-1),overlay);
  await app.close();
  assert.equal(shown.at(-1),null);
});

test("same-size camera changes, camera recovery and collapse on external focus", async t => {
  const {app,win,doc,button,mount,hooks} = fixture(t);
  win.innerHeight = 256;
  win.innerWidth = 320;
  const camera = mount("camera-views");
  camera.rect = {left:0,top:31,width:320,height:225};
  const history = [];
  const {game,ui} = globalThis;
  t.after(()=>Object.assign(globalThis,{game,ui}));
  globalThis.game = {webrtc:{settings:{set:async (...args)=>history.push(args)}}};
  globalThis.ui = {webrtc:{render:async ()=>{camera.rect = {left:0,top:176,width:320,height:80};}}};
  await app.render();
  emit(app.element,button("barToggleDockPanel"));
  await settle();
  assert.equal(app.context.spaceRecovery.canMinimizeCameraDock,true);
  assert.equal(doc.activeElement,app.element.querySelector("[data-ba-panel-heading]"));
  emit(app.element,button("barMinimizeCameraDock"));
  await settle();
  assert.deepEqual(history,[["client","hideDock",true]]);
  assert.equal(doc.body.style.getPropertyValue("--ba-expanded-bottom-offset"),"124px");
  camera.rect.top = 0;
  for (const listener of hooks.get("renderCameraViews")) listener();
  await settle();
  assert.equal(doc.body.style.getPropertyValue("--ba-expanded-bottom-offset"),"44px");
  const chat = mount("chat-message");
  chat.tabIndex = 0;
  chat.focus();
  emit(doc,chat,"focusin");
  await settle();
  assert.equal(app.context.panelOpen,false);
  assert.equal(doc.activeElement,chat);
  assert.equal(hooks.get("renderCameraViews").size,1);
});

test("hidden drawer rows, revoked access and late events fail closed", async t => {
  const {app,live,button,doc,calls,win} = fixture(t);
  win.innerWidth = 500;
  live.user.isGM = false;
  live.participants.push({...live.actor,uuid:"Actor.secret",name:"Secret",hidden:true});
  await app.render();
  await app.toggleDrawer();
  assert.deepEqual(app.drawer._lastContext.rows.map(r=>r.name),["A"]);
  assert.ok(doc.body.classList.has("ba-bar-docked"));
  live.state = {active:false};
  await app.refresh();
  assert.equal(app.element.hidden,true);
  assert.equal(app.drawer,null);
  assert.ok(!doc.body.classList.has("ba-bar-docked"));
  const root = app.element, target = button("barCommitMove");
  await app.close();
  emit(root,target);
  await settle();
  assert.equal(calls.length,0);
});

test("drawer targeting revalidates token visibility and keeps pending salvo groups", async t => {
  const {app,live} = fixture(t);
  const prior = globalThis.canvas;
  t.after(() => { globalThis.canvas = prior; });
  const targets = [];
  const token = {actor:live.actor, document:{uuid:live.actor.tokenUuid,id:"a"},visible:true};
  globalThis.canvas = {tokens:{placeables:[token],setTargets:ids=>targets.push(ids)}};
  live.user.isGM = false;
  await app.render();
  const composer = app.ui.salvoComposer;
  composer.setPrimaryAim({targetUuid:"Actor.primary"});
  composer.armTargetPick({mode:"add"});
  await app.toggleDrawer();
  const root = app.drawer.element;
  let target = root.querySelector('[data-action="drawerTarget"]');
  live.state.id = "second";
  emit(root,target);
  await settle();
  assert.deepEqual(targets,[]);
  assert.equal(app._renderedEncounterId,"second");
  target = root.querySelector('[data-action="drawerTarget"]');
  const replacement = app.ui.salvoComposer;
  replacement.setPrimaryAim({targetUuid:"Actor.primary"});
  replacement.armTargetPick({mode:"add"});
  token.visible = false;
  emit(root,target);
  await settle();
  assert.deepEqual(targets,[]);
  assert.equal(replacement.groups.length,1);
  token.visible = true;
  emit(root,target);
  await settle();
  assert.deepEqual(targets,[["a"]]);
  assert.deepEqual(replacement.groups.map(g=>g.targetUuid),["Actor.primary",live.actor.tokenUuid]);
  assert.equal(app.drawer,null);
  assert.equal(app.ui.activeTraySection,"fire");
});

test("in-place encounter replacement only refreshes and restores live launcher data", async t => {
  const {app,live,calls,button} = fixture(t);
  live.launcher = {checklistExpanded:false};
  app.ui.launcher = {checklistExpanded:true};
  await app.render();
  assert.equal(app._input.launcher.checklistExpanded,true);
  live.state.id = "replacement";
  emit(app.element,button("barCommitMove"));
  await settle();
  assert.equal(calls.length,0);
  assert.equal(app._input.launcher.checklistExpanded,false);
  emit(app.element,button("barCommitMove"));
  await settle();
  assert.equal(calls.length,1);
  app.ui.launcher = {checklistExpanded:true};
  emit(app.element,app.element.querySelector('[data-crew-id="e"]'));
  await settle();
  assert.equal(app.ui.actingCrewId,"e");
  assert.equal(app._input.launcher.checklistExpanded,false);
});

test("a refresh cannot transfer a delayed drawer click to the next encounter", async t => {
  const {app,live} = fixture(t);
  const prior = globalThis.canvas;
  t.after(() => { globalThis.canvas = prior; });
  const calls = [];
  const uuid = live.actor.uuid, tokenUuid = live.actor.tokenUuid;
  const token = {actor:live.actor, document:{uuid:tokenUuid,id:"a"}, visible:true,
    isOwner:true, control:()=>calls.push("control")};
  globalThis.canvas = {tokens:{placeables:[token], setTargets:()=>calls.push("target")}};
  await app.render();
  await app.toggleDrawer();
  for (const targeting of [true,false]) {
    const delayed = Promise.withResolvers();
    app.getInput = () => delayed.promise;
    const action = app._participant({uuid,tokenUuid}, targeting);
    app.getInput = async () => live;
    live.state.id += "-new";
    await app.refresh();
    assert.equal(app._renderedEncounterId,live.state.id);
    delayed.resolve(live);
    await action;
    assert.deepEqual(calls,[]);
  }
});

test("a late drawer render is disposed after its bar closes", async t => {
  const {app,column} = fixture(t);
  const started = Promise.withResolvers(), resume = Promise.withResolvers();
  app.Drawer = class extends app.Drawer {
    async render(options) {
      started.resolve(this);
      await resume.promise;
      return super.render(options);
    }
  };
  await app.render();
  const opening = app.toggleDrawer();
  const drawer = await started.promise;
  await app.close();
  resume.resolve();
  await opening;
  assert.equal(app.drawer,null);
  assert.equal(drawer.rendered,false);
  assert.ok(!drawer.element || !column.contains(drawer.element));
});

// The bar over its real input provider, with one car the player owns, one they do not, and a map that records drawings.
function arcFixture(t, {isGM = false} = {}) {
  const f = fixture(t), {app} = f, drawn = [], owned = new Set(["Actor.a","Actor.c"]);
  const old = {canvas: globalThis.canvas, PIXI: globalThis.PIXI};
  t.after(() => Object.assign(globalThis, old));
  const layer = () => ({children: [], addChild(child) { child.parent = this; this.children.push(child); }});
  class Graphics {
    constructor() { this.children = []; drawn.push(this); }
    lineStyle() {} beginFill() {} endFill() {} drawPolygon() {} moveTo() {} lineTo() {}
    addChild(child) { this.children.push(child); }
    destroy(options) {
      this.destroyed = true;
      this.destroyOptions = options;
      this.parent.children.splice(this.parent.children.indexOf(this),1);
    }
  }
  globalThis.PIXI = {Graphics, Text: class { constructor(text) { this.text = text; this.position = {set() {}}; } }};
  const user = {id:"u", name:"U", isGM, active:true, targets:new Set()}, actors = new Map(), users = new Map([["u",user]]);
  users.activeGM = isGM ? user : {id:"g", isGM:true, active:true, viewedScene:"s"};
  const scene = {id:"s", name:"Street", tokens:new Map(), grid:{size:100,distance:15}, width:1200, height:1200};
  const canvas = globalThis.canvas = {scene, ready:true, controls:layer(), tokens:{placeables:[],controlled:[]}};
  const state = {active:true, id:"e", turn:1, phase:1, participants:[], pending:[]};
  const write = () => { throw new Error("a preview wrote a document"); };
  const add = (id, y) => {
    const system = {design:{body:"midsize"}, speed:0, built:true, crew:[], turnState:{}, handling:3, acceleration:10, topSpeed:100, tires:[]};
    const actor = {id, uuid:"Actor."+id, name:"Car "+id, type:"vehicle", system, update:write, updateEmbeddedDocuments:write,
      testUserPermission: (_, level) => level === "OWNER" && owned.has("Actor."+id)};
    const weapon = (key, name, mount) => ({id:key, uuid:actor.uuid+".Item."+key, type:"weapon", name, parent:actor, update:write,
      system:{kind:"laser", mount, location:"equipment", maxRange:1000, durability:{value:3,max:3}}});
    actor.items = {contents: [weapon("w1","Prow laser","front"), weapon("w2","Tail laser","rear")]};
    actors.set(id, actor);
    const document = {id:"t"+id, uuid:"Scene.s.Token.t"+id, parent:scene, actor, name:"Counter "+id, documentName:"Token", displayName:50,
      x:300, y, update:write, testUserPermission:actor.testUserPermission,
      toObject() { return {x:this.x, y:this.y, width:.5, height:1, rotation:0}; }};
    scene.tokens.set(document.id, document);
    const token = {document, actor, isVisible:true, isOwner:owned.has(actor.uuid)};
    canvas.tokens.placeables.push(token);
    state.participants.push(actor.uuid);
    return token;
  };
  const a = add("a",500), b = add("b",100), c = add("c",800);
  canvas.tokens.controlled = [a];
  app.getInput = createTacticalBarInput({getGame: () => ({user, actors, users}), getCanvas: () => canvas, encounter: () => state,
    displayModes:{ALWAYS:50}, phaseDebrisStatus: () => ({status:"fresh"}), boundaryCollisionPreview: () => null});
  const fire = async () => {
    Object.assign(app.ui, {trayOpen:true, activePanel:"tray", activeTraySection:"fire"});
    await app.render();
  };
  const toggle = id => app.element.querySelectorAll('[data-action="barToggleFiringArc"]').find(el => el.dataset.weaponId === id);
  const press = async id => { emit(app.element, toggle(id)); for (let i = 0; i < 4; i++) await settle(); };
  const hook = async name => { for (const fn of [...f.hooks.get(name) ?? []]) fn({},{}); for (let i = 0; i < 4; i++) await settle(); };
  const readout = () => app.element?.querySelector("[data-firing-arc-readout]")?.text;
  return {...f, canvas, layer, state, drawn, owned, a, b, c, fire, toggle, press, hook, readout};
}

test("each weapon's firing arc is off until asked for, is one inert drawing with its readout, and writes nothing (#955)", async t => {
  for (const isGM of [false, true]) await t.test(isGM ? "GM" : "owner", async t => {
    const {app,canvas,drawn,a,fire,toggle,press,hook,hooks,readout,doc} = arcFixture(t, {isGM});
    await fire();
    assert.deepEqual(["w1","w2"].map(id => toggle(id).getAttribute("aria-pressed")), ["false","false"]);
    assert.equal(drawn.length,0);
    assert.equal(readout(),undefined);
    const listeners = () => [...hooks.values()].reduce((sum,set) => sum + set.size, 0), before = listeners();
    toggle("w1").focus();
    await press("w1");
    assert.equal(toggle("w1").getAttribute("aria-pressed"),"true");
    assert.equal(doc.activeElement,toggle("w1"));
    assert.ok(readout().startsWith(FIRING_ARC_NOTE));
    assert.match(readout(),/Prow laser, front/);
    assert.equal(canvas.controls.children.length,1);
    assert.equal(drawn[0].eventMode,"none");
    assert.equal(drawn[0].children[0].eventMode,"none");
    // An unrelated refresh keeps the same drawing; a moved counter gets a new one.
    await app.refresh();
    assert.equal(drawn.length,1);
    a.document.x = 350;
    await hook("updateToken");
    assert.equal(drawn.length,2);
    assert.equal(canvas.controls.children.length,1);
    // Another weapon replaces it. Pressing the shown weapon again hides it.
    await press("w2");
    assert.deepEqual(["w1","w2"].map(id => toggle(id).getAttribute("aria-pressed")), ["false","true"]);
    assert.match(readout(),/Tail laser, rear/);
    assert.deepEqual(canvas.controls.children,[drawn.at(-1)]);
    await press("w2");
    assert.equal(toggle("w2").getAttribute("aria-pressed"),"false");
    assert.equal(readout(),undefined);
    assert.equal(canvas.controls.children.length,0);
    assert.ok(drawn.every(graphic => graphic.destroyed && graphic.destroyOptions.children));
    assert.equal(listeners(),before);
  });
});

test("a firing arc leaves the canvas with its mode, tray, weapon, counter, scene, canvas and bar, and does not come back (#955)", async t => {
  const leaves = {
    "the mode changes": async f => { f.a.actor.system.speed = 30; await f.hook("updateActor"); },
    "another tray opens": async f => {
      f.button("barOpenTraySection").dataset.traySection = "gm-queue";
      emit(f.app.element, f.button("barOpenTraySection")); for (let i = 0; i < 4; i++) await settle();
      assert.equal(f.app.context.tray.isGmQueue,true);
      await f.fire();
    },
    "the tray closes": async f => { emit(f.app.element, f.button("barCloseTray")); for (let i = 0; i < 4; i++) await settle(); await f.fire(); },
    "the weapon is gone": async f => { f.a.actor.items.contents.shift(); await f.hook("deleteItem"); },
    "another counter acts": async f => { f.canvas.tokens.controlled = [f.c]; await f.hook("controlToken"); await f.fire(); },
    "the encounter ends": async f => { f.state.active = false; await f.hook("ballisticAsphaltEncounterChanged"); },
    "the scene changes": async f => {
      const {scene} = f.canvas;
      f.canvas.scene = {id:"elsewhere", tokens:new Map()};
      await f.hook("canvasReady");
      f.canvas.scene = scene;
      await f.hook("canvasReady");
    },
    "the canvas is torn down": async f => {
      // Gone within the hook itself, before the bar is drawn again.
      for (const fn of [...f.hooks.get("canvasTearDown")]) fn();
      assert.equal(f.canvas.controls.children.length,0);
      f.canvas.controls = f.layer();
      await f.hook("canvasReady");
    },
    "the bar closes": async f => { await f.app.close(); assert.equal([...f.hooks.values()].reduce((sum,set) => sum + set.size, 0),0); }
  };
  for (const [name,leave] of Object.entries(leaves)) await t.test(name, async t => {
    // Only a GM has a second tray to open once movement is done.
    const f = arcFixture(t, {isGM: name === "another tray opens"});
    await f.fire();
    await f.press("w1");
    assert.equal(f.canvas.controls.children.length,1);
    const [graphic] = f.drawn;
    await leave(f);
    assert.equal(graphic.destroyed,true);
    assert.deepEqual(graphic.destroyOptions,{children:true});
    assert.equal(f.canvas.controls.children.length,0);
    assert.equal(f.app.ui.arcWeaponId,undefined);
    assert.equal(f.readout(),undefined);
    assert.equal(f.drawn.length,1,"nothing is drawn again");
  });
});

test("a viewer who may not inspect the vehicle gets the notice and nothing about its weapons (#955)", async t => {
  const f = arcFixture(t), {app,canvas,drawn,owned,b} = f;
  await f.fire();
  const stale = f.toggle("w1");
  await f.press("w1");
  assert.equal(canvas.controls.children.length,1);
  // Ownership is lost while the arc is shown: the plan is refused and the drawing goes.
  owned.delete("Actor.a");
  await f.hook("updateActor");
  assert.equal(canvas.controls.children.length,0);
  assert.equal(f.readout(),undefined);
  assert.equal(f.toggle("w1"),undefined);
  // Neither someone else's counter nor a control kept from before shows anything.
  canvas.tokens.controlled = [b];
  await f.hook("controlToken");
  await f.fire();
  assert.equal(f.toggle("w1"),undefined);
  app.element.appendChild(stale);
  emit(app.element,stale);
  for (let i = 0; i < 4; i++) await settle();
  assert.equal(drawn.length,1);

  // The provider's own refusal reaches the tray as the notice alone.
  const get = app.getInput;
  owned.add("Actor.a");
  canvas.tokens.controlled = [f.a];
  stale.remove();
  // A new acting counter starts with its tray closed.
  await f.hook("controlToken");
  await f.fire();
  app.getInput = async args => ({...await get(args), firingArc: args.ui.arcWeaponId ? {weaponId:args.ui.arcWeaponId, concealed:true, ready:false, text:WEAPON_CONCEALMENT_NOTICE, overlay:null} : null});
  await f.press("w1");
  assert.equal(app.element.querySelector("[data-weapon-concealment]").text,WEAPON_CONCEALMENT_NOTICE);
  assert.equal(f.toggle("w1"),undefined);
  assert.equal(drawn.length,1);
  assert.deepEqual(app.context.tray.fire.weapons,[]);
  assert.doesNotMatch(JSON.stringify(app.context.tray.fire),/Prow|Tail|Mount:|"w1"|"w2"/);
  // The refused arc is off, so it does not come back by itself.
  assert.equal(app.ui.arcWeaponId,undefined);
  app.getInput = get;
  await app.refresh();
  assert.equal(f.toggle("w1").getAttribute("aria-pressed"),"false");
  assert.equal(drawn.length,1);
});

test("a handle on the map drafts through the Move tray's own commands, one at a time, and commits nothing (#980)", async t => {
  const {app,live,button} = fixture(t);
  const shown = [], sent = [];
  let draftFromMap;
  app.showGizmo = (plan, options) => { shown.push(plan); draftFromMap = options?.onChange ?? draftFromMap; };
  const previews = [];
  const real = createTacticalBarDispatch({runViewerSafePreview: ({payload}) => (previews.push(payload), {ok:true}), requestAction: () => assert.fail("nothing is committed")});
  app.dispatch = args => (sent.push([args.action, args.target.dataset, args.target.value]), real(args));
  live.scene = {id:"s"};
  live.state = {...live.state,rules:encounterRules([],{ruleset:"classic-2014"})};
  Object.assign(live.actor.system,{speed:50,turnState:{}});
  live.actingToken = {uuid:live.actor.tokenUuid, actorUuid:live.actor.uuid, scale:100, length:1, width:.5, pose:{x:3,y:5,rotation:0}};
  live.gizmo = {others:[],sightline:null};
  live.previewSnapshot = {};
  await app.render();
  assert.equal(shown.at(-1),null,"nothing without an open tray");
  emit(app.element,button("barOpenTraySection"));
  await settle();
  assert.equal(shown.at(-1).move.verb,"straight");
  assert.equal(shown.at(-1).tokenUuid,live.actor.tokenUuid);
  await Promise.all([draftFromMap({verb:"straight",value:.5}),draftFromMap({verb:"bend",value:-30}),draftFromMap({verb:"skid",value:.25})]);
  assert.deepEqual(sent.map(([action,data,value]) => [action,Object.values(data)[0],value]),[["barChange","distance","0.5"],
    ["barSelectMoveSlot","bend",undefined],["barChange","angle","-30"],["barSelectSkid","0.25",undefined]]);
  assert.equal(app.ui.moveDraft.kind,"bend");
  assert.equal(app.ui.moveDraft.angle,-30);
  assert.equal(app.ui.moveDraft.skid,.25);
  assert.equal(previews.at(-1).angle,-30);
  await app.refresh();
  assert.deepEqual([shown.at(-1).move.verb,shown.at(-1).move.angle,shown.at(-1).move.skid],["bend",-30,.25]);
  // The encounter moved on before the handle was let go.
  const count = sent.length;
  live.state = {...live.state,id:"next"};
  await draftFromMap({verb:"straight",value:1});
  assert.equal(sent.length,count);
  await app.close();
  assert.equal(shown.at(-1),null);
});

test("a map draft stays with the counter and encounter it was made for, even mid-way (#980)", async t => {
  const {app,live,button} = fixture(t);
  const sent = [];
  let onMap, held;
  app.showGizmo = (plan, options) => { if (plan) onMap = options.onChange; };
  app.dispatch = async ({action, context}) => {
    sent.push([action, context.row1.actorUuid]);
    if (action === "barSelectMoveSlot") await held?.promise;
    return {ok:true};
  };
  const first = live.actor, second = {...first, uuid:"Actor.b", id:"b", name:"B", tokenUuid:"Scene.s.Token.b"};
  const show = async actor => {
    Object.assign(live, {scene:{id:"s"}, gizmo:{others:[],sightline:null}, actor, participants:[first,second],
      actingToken:{uuid:actor.tokenUuid, actorUuid:actor.uuid, scale:100, length:1, width:.5, pose:{x:3,y:5,rotation:0}}});
    await app.refresh();
    if (!app.context.showTraySection) { emit(app.element,button("barOpenTraySection")); await settle(); }
    assert.ok(app.context.showTraySection && app.context.tray.isMove);
    assert.equal(app.context.row1.actorUuid, actor.uuid);
  };
  live.state = {...live.state, rules:encounterRules([],{ruleset:"classic-2014"}), participants:[first.uuid,second.uuid]};
  Object.assign(first.system, {speed:50,turnState:{}});
  await app.render();
  await show(first);
  held = Promise.withResolvers();
  const drafts = [onMap({verb:"bend",value:-30}), onMap({verb:"straight",value:.5})];
  await settle();
  assert.deepEqual(sent, [["barSelectMoveSlot","Actor.a"]]);
  await show(second);
  held.resolve();
  await Promise.all(drafts);
  assert.deepEqual(sent, [["barSelectMoveSlot","Actor.a"]], "neither the rest of the first draft nor the queued one reaches B");
  await onMap({verb:"straight",value:.5});
  assert.deepEqual(sent.slice(1), [["barChange","Actor.b"]], "B's own handles still work");
  // The same counter in another encounter.
  held = Promise.withResolvers();
  const last = onMap({verb:"bend",value:30});
  await settle();
  live.state = {...live.state, id:"next"};
  await show(second);
  held.resolve();
  await last;
  assert.deepEqual(sent.slice(2), [["barSelectMoveSlot","Actor.b"]]);
});

test("a hidden bar without its first row still has a place to compare (#980)", t => {
  const {app} = fixture(t);
  assert.equal(app._mapPlace({}, {hidden:true}), app._mapPlace({state:null}, {hidden:true,row1:{}}));
  assert.notEqual(app._mapPlace({}, {hidden:true}), app._mapPlace({}, {row1:{actorUuid:"Actor.a"}}));
});

test("the side view is put away from its own button and comes back when the ground changes (#980)", async t => {
  const {app,live,button,doc} = fixture(t);
  const ramp = {id:"r",kind:"ramp",from:1,to:2,angle:30};
  live.elevation = {counter:"t",length:1,reach:3,features:[ramp]};
  await app.render();
  emit(app.element,button("barOpenTraySection"));
  await settle();
  assert.equal(app.context.tray.elevation.dismissed,false);
  emit(app.element,app.element.add("button",{"data-action":"barDismissElevation"}));
  await settle();
  assert.equal(app.context.tray.elevation.dismissed,true);
  assert.equal(doc.activeElement,button("barCloseTray"));
  live.elevation = {...live.elevation,features:[ramp,{id:"w",kind:"water",from:2,to:3,depthFeet:1}]};
  await app.refresh();
  assert.equal(app.context.tray.elevation.dismissed,false);
  // Put away during a jump, it is back for the next one.
  const jump = {counter:"t",length:1,reach:3,features:[],flight:{kind:"jump",feet:10}};
  live.elevation = jump;
  await app.refresh();
  emit(app.element,app.element.add("button",{"data-action":"barDismissElevation"}));
  await settle();
  live.elevation = {...jump,flight:{kind:"jump",feet:5}};
  await app.refresh();
  assert.equal(app.context.tray.elevation.dismissed,true,"the same jump, lower");
  live.elevation = {...jump,flight:null};
  await app.refresh();
  assert.equal(app.context.tray.elevation,null);
  live.elevation = jump;
  await app.refresh();
  assert.equal(app.context.tray.elevation.dismissed,false);
});

test("switching departure vehicles discards only the vehicle form", async t => {
  const {app,live} = fixture(t);
  Object.assign(live, {state:{active:false}, actor:null, actingToken:null, hasActiveGM:true,
    user:{id:"gm",isGM:true}, departure:{name:"Car",uuid:"Actor.a",canWeigh:true,units:[],transfers:[]}});
  const first = await app._prepareContext({});
  const key = first.specialized.find(row => row.id === "recordTripMass").key;
  app.ui.specialDraft = {key,values:new Map([["mass","3500"]])};
  app.ui.launcher = {checklistExpanded:true};
  app.ui.exactOpen = {specialized:true};
  assert.equal((await app._prepareContext({})).specialized[0].fields[0].value,"3500");
  live.departure.uuid = "Actor.b";
  await app._prepareContext({});
  assert.equal(app.ui.specialDraft,undefined);
  assert.equal(app.ui.launcher.checklistExpanded,true);
  assert.equal(app.ui.exactOpen.specialized,true);
});

test("editing a specialized checkbox saves a draft without routing a generic field change",async t=>{
  const {app,calls}=fixture(t);
  await app.render();
  const box=app.element.add("input",{"data-special-field":"tieBreak","data-special-owner":"race"});
  box.type="checkbox";
  box.checked=true;
  emit(app.element,box,"input");
  emit(app.element,box,"change");
  await settle();
  assert.equal(app.ui.specialDraft.key,"race");
  assert.equal(app.ui.specialDraft.values.get("tieBreak"),true);
  assert.equal(calls.length,0);
});

test("the drawer follows the GM queue while locked speeds block phase advance",async t=>{
  const {app,live}=fixture(t);
  live.actor.system.speed=0;
  live.state.rules={ruleset:"deluxe-1985"};
  live.state.accStage={turn:"enc:1",open:true,locked:{[live.actor.uuid]:true}};
  await app.render();
  await app.toggleDrawer();
  const chart=()=>app.drawer._lastContext.phaseChart;
  assert.equal(chart().canRevealSpeeds,true);
  assert.equal(chart().canNextPhase,false);
  assert.equal(chart().canSkipEmpty,false);
  live.state.accStage={turn:"enc:1",open:false,revealedTurn:"enc:1",locked:{}};
  await app.refresh();
  assert.equal(chart().canNextPhase,true);
  assert.equal(chart().canRevealSpeeds,false);
});

test("measured dock height is retained with the corrected expanded panel",async t=>{
  const {app,win,doc}=fixture(t);
  win.innerHeight=650;
  await app.render();
  const original=app.context.layout.docked.restingBarHeightPx;
  const measured=original+20;
  app.element.querySelector("[data-ba-dock-bar]").rect={height:measured};
  app._applyLayout(app.context);
  assert.equal(app.context.layout.docked.restingBarHeightPx,original);
  assert.equal(app._layout.docked.restingBarHeightPx,measured);
  assert.equal(app._layout.docked.expandedPanel.restingHeightPx,measured);
  assert.equal(doc.body.style.getPropertyValue("--ba-resting-bar-height"),measured+"px");
  await app.close();
});
