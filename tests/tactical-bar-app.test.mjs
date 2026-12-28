// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {setImmediate as settle} from "node:timers/promises";
import {createTacticalBarClass, TacticalBarApp} from "../module/sheets/tactical-bar-app.mjs";
import {BODY_DOCK_CSS_VARS} from "../module/sheets/sheet-lifecycle.mjs";
import {CommandGate, SalvoComposer, OverrideLedger} from "../module/sheets/tactical-bar-state.mjs";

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
