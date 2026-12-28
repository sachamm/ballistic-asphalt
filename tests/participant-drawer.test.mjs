// SPDX-License-Identifier: GPL-3.0-only
// Behavioral, isolation, focus, lifecycle, redaction and static tests for Slice 1E ParticipantDrawerApp (#868).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {findBrowser,launch} from "../scripts/rendered-sheet/cdp.mjs";
import {
  DRAWER_APP_ID,
  DRAWER_APP_ROOT_ATTR,
  DRAWER_DEFAULT_REGION_LABEL,
  DRAWER_RESERVED_ACTIONS,
  ParticipantDrawerApp,
  buildParticipantDrawerContext,
  closeDrawerSafely,
  createParticipantDrawerClass,
  isOwnedAppEvent,
  placeDrawerElement,
  syncDrawerOpener
} from "../module/sheets/participant-drawer.mjs";
import {HIDDEN_MOVER_NOTICE,projectPhaseObligations} from "../module/sheets/view-models/encounter-actions.mjs";

// Minimal DOM double with event bubbling, selector matching, focus tracking and simulated Foundry KeyboardManager.
function splitSelectorParts(selector) {
  return selector.trim().split(/\s+/).filter(Boolean);
}

function matchSimpleSelector(el,simple) {
  if(!el||el.nodeType!==1)return false;
  let rest=simple;
  const tagMatch=/^[a-zA-Z][a-zA-Z0-9-]*/.exec(rest);
  if(tagMatch) {
    if(el.tagName!==tagMatch[0].toUpperCase())return false;
    rest=rest.slice(tagMatch[0].length);
  }
  while(rest.length) {
    if(rest[0]==="#") {
      const m=/^#([A-Za-z0-9_-]+)/.exec(rest);
      if(!m||el.id!==m[1])return false;
      rest=rest.slice(m[0].length);
    } else if(rest[0]===".") {
      const m=/^\.([A-Za-z0-9_-]+)/.exec(rest);
      if(!m||!el.classList.contains(m[1]))return false;
      rest=rest.slice(m[0].length);
    } else if(rest[0]==="[") {
      const m=/^\[([^=\]]+)(?:="([^"]*)")?\]/.exec(rest);
      if(!m)return false;
      const attr=m[1],expected=m[2];
      if(!el.hasAttribute(attr))return false;
      if(expected!==undefined&&el.getAttribute(attr)!==expected)return false;
      rest=rest.slice(m[0].length);
    } else if(rest.startsWith(":disabled")) {
      if(!el.disabled&&!el.hasAttribute("disabled"))return false;
      rest=rest.slice(":disabled".length);
    } else if(rest.startsWith(":not(")) {
      const end=rest.indexOf(")");
      const inner=rest.slice(5,end);
      if(matchSimpleSelector(el,inner))return false;
      rest=rest.slice(end+1);
    } else {
      return false;
    }
  }
  return true;
}

function matchSelector(el,selectorList) {
  for(const raw of selectorList.split(",")) {
    const parts=splitSelectorParts(raw);
    if(!parts.length)continue;
    if(!matchSimpleSelector(el,parts.at(-1)))continue;
    let cursor=el.parentElement,matched=true;
    for(let i=parts.length-2;i>=0;i--) {
      while(cursor&&!matchSimpleSelector(cursor,parts[i]))cursor=cursor.parentElement;
      if(!cursor){matched=false;break;}
      cursor=cursor.parentElement;
    }
    if(matched)return true;
  }
  return false;
}

function kebabToCamel(name) {
  return name.replace(/-([a-z])/g,(_,ch)=>ch.toUpperCase());
}
function camelToKebab(name) {
  return name.replace(/[A-Z]/g,ch=>`-${ch.toLowerCase()}`);
}

class MiniEvent {
  constructor(type,{bubbles=true,cancelable=true,button=0,key="",code="",shiftKey=false,keyCode=0,windowsVirtualKeyCode=0}={}) {
    this.type=type;
    this.bubbles=bubbles;
    this.cancelable=cancelable;
    this.button=button;
    this.key=key;
    this.code=code;
    this.shiftKey=shiftKey;
    this.keyCode=keyCode;
    this.windowsVirtualKeyCode=windowsVirtualKeyCode;
    this.target=null;
    this.currentTarget=null;
    this.defaultPrevented=false;
    this.propagationStopped=false;
    this.immediatePropagationStopped=false;
  }
  preventDefault(){if(this.cancelable)this.defaultPrevented=true;}
  stopPropagation(){this.propagationStopped=true;}
  stopImmediatePropagation(){this.propagationStopped=true;this.immediatePropagationStopped=true;}
}

class MiniElement {
  constructor(tag,ownerDocument) {
    this.nodeType=1;
    this.tagName=tag.toUpperCase();
    this.ownerDocument=ownerDocument;
    this.parentElement=null;
    this.children=[];
    this._attrs=new Map();
    this._classes=new Set();
    this._styles=new Map();
    this._listeners=new Map();
    this._textContent="";
    this.disabled=false;
    this.hidden=false;
    this.open=false;
    this.tabIndex=tag.toLowerCase()==="button"||tag.toLowerCase()==="summary"?0:-1;
    const self=this;
    this.classList={
      add(...names){for(const n of names)if(n)self._classes.add(n);},
      remove(...names){for(const n of names)self._classes.delete(n);},
      contains:n=>self._classes.has(n),
      [Symbol.iterator]:()=>self._classes[Symbol.iterator]()
    };
    this.style=new Proxy({
      setProperty(k,v){self._styles.set(k,String(v));},
      removeProperty(k){self._styles.delete(k);self._styles.delete(kebabToCamel(k));},
      getPropertyValue(k){return self._styles.get(k)??self._styles.get(kebabToCamel(k))??"";}
    },{
      get(target,prop){return prop in target?target[prop]:(self._styles.get(String(prop))??self._styles.get(camelToKebab(String(prop)))??"");},
      set(target,prop,value){const k=String(prop);if(value===""||value===null||value===undefined){self._styles.delete(k);self._styles.delete(camelToKebab(k));}else{self._styles.set(k,String(value));}return true;}
    });
    this.dataset=new Proxy({},{
      get(_,prop){return self._attrs.get(`data-${camelToKebab(String(prop))}`);},
      set(_,prop,value){self._attrs.set(`data-${camelToKebab(String(prop))}`,String(value));return true;},
      deleteProperty(_,prop){self._attrs.delete(`data-${camelToKebab(String(prop))}`);return true;}
    });
  }
  get id(){return this._attrs.get("id")??"";}
  set id(value){this._attrs.set("id",String(value));}
  get firstChild(){return this.children[0]??null;}
  get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(""):this._textContent;}
  set textContent(value){this.children=[];this._textContent=String(value??"");}
  get nextElementSibling() {
    if(!this.parentElement)return null;
    const idx=this.parentElement.children.indexOf(this);
    return idx>=0?this.parentElement.children[idx+1]??null:null;
  }
  get isConnected() {
    let cur=this;
    while(cur){if(cur===this.ownerDocument.body)return true;cur=cur.parentElement;}
    return false;
  }
  setAttribute(name,value){
    this._attrs.set(name,String(value));
    if(name==="disabled")this.disabled=true;
    if(name==="open")this.open=true;
    if(name==="tabindex")this.tabIndex=Number(value);
  }
  getAttribute(name){return this._attrs.has(name)?this._attrs.get(name):null;}
  hasAttribute(name){return this._attrs.has(name);}
  removeAttribute(name){
    this._attrs.delete(name);
    if(name==="disabled")this.disabled=false;
    if(name==="open")this.open=false;
  }
  _detachIfNeeded(child) {
    if(child.parentElement) {
      const wasFocused=child.contains(this.ownerDocument.activeElement);
      const list=child.parentElement.children;
      const idx=list.indexOf(child);
      if(idx>=0)list.splice(idx,1);
      child.parentElement=null;
      // Mirror real browser behavior: detaching/moving a focused subtree resets activeElement to body.
      if(wasFocused)this.ownerDocument.activeElement=this.ownerDocument.body;
    }
  }
  appendChild(child) {
    this._detachIfNeeded(child);
    child.parentElement=this;
    this.children.push(child);
    return child;
  }
  insertBefore(child,reference) {
    if(!reference)return this.appendChild(child);
    this._detachIfNeeded(child);
    const idx=this.children.indexOf(reference);
    if(idx<0)return this.appendChild(child);
    child.parentElement=this;
    this.children.splice(idx,0,child);
    return child;
  }
  removeChild(child) {
    const idx=this.children.indexOf(child);
    if(idx>=0) {
      const wasFocused=child.contains(this.ownerDocument.activeElement);
      this.children.splice(idx,1);
      child.parentElement=null;
      if(wasFocused)this.ownerDocument.activeElement=this.ownerDocument.body;
    }
    return child;
  }
  replaceChildren(...nodes) {
    for(const existing of [...this.children])this.removeChild(existing);
    for(const node of nodes)if(node)this.appendChild(node);
  }
  remove(){if(this.parentElement)this.parentElement.removeChild(this);}
  contains(node){
    let cur=node;
    while(cur){if(cur===this)return true;cur=cur.parentElement;}
    return false;
  }
  matches(selector){return matchSelector(this,selector);}
  closest(selector){
    let cur=this;
    while(cur){if(cur.matches(selector))return cur;cur=cur.parentElement;}
    return null;
  }
  querySelectorAll(selector) {
    const out=[];
    const visit=node=>{
      for(const child of node.children) {
        if(child.matches(selector))out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
  addEventListener(type,fn,options={}) {
    if(options?.signal?.aborted)return;
    let list=this._listeners.get(type);
    if(!list){list=[];this._listeners.set(type,list);}
    const entry={fn,options};
    list.push(entry);
    options?.signal?.addEventListener?.("abort",()=>{
      const idx=list.indexOf(entry);
      if(idx>=0)list.splice(idx,1);
    },{once:true});
  }
  removeEventListener(type,fn) {
    const list=this._listeners.get(type);
    if(!list)return;
    const idx=list.findIndex(e=>e.fn===fn);
    if(idx>=0)list.splice(idx,1);
  }
  dispatchEvent(event) {
    event.target=this;
    const path=[];
    let cur=this;
    while(cur){path.push(cur);cur=cur.parentElement;}
    path.push(this.ownerDocument);
    for(const node of path) {
      event.currentTarget=node;
      const list=[...(node._listeners?.get(event.type)??[])];
      for(const entry of list) {
        entry.fn.call(node,event);
        if(event.immediatePropagationStopped)break;
      }
      if(!event.bubbles||event.propagationStopped)break;
    }
    return !event.defaultPrevented;
  }
  focus() {
    if(this.disabled||this.hidden||!this.isConnected)return;
    this.ownerDocument.activeElement=this;
    this.dispatchEvent(new MiniEvent("focusin",{bubbles:true,cancelable:false}));
  }
}

class MiniDocument {
  constructor() {
    this.hidden=false;
    this._listeners=new Map();
    this.body=new MiniElement("body",this);
    this.activeElement=this.body;
  }
  createElement(tag){return new MiniElement(tag,this);}
  querySelector(selector){return this.body.querySelector(selector);}
  querySelectorAll(selector){return this.body.querySelectorAll(selector);}
  addEventListener(type,fn,options={}) {
    let list=this._listeners.get(type);
    if(!list){list=[];this._listeners.set(type,list);}
    list.push({fn,options});
  }
  removeEventListener(type,fn) {
    const list=this._listeners.get(type);
    if(!list)return;
    const idx=list.findIndex(e=>e.fn===fn);
    if(idx>=0)list.splice(idx,1);
  }
  focusables() {
    return this.body.querySelectorAll("button,summary,[tabindex]").filter(el=>!el.disabled&&!el.hidden&&el.tabIndex>=0);
  }
}

function buildWorkbenchDom() {
  const doc=new MiniDocument();
  const rightCol=doc.createElement("div");
  rightCol.id="ui-right-column-1";
  const chatNotifications=doc.createElement("section");
  chatNotifications.id="chat-notifications";
  rightCol.appendChild(chatNotifications);
  doc.body.appendChild(rightCol);

  const barRoot=doc.createElement("div");
  barRoot.id="ba-tactical-bar";
  barRoot.classList.add("ballistic-asphalt","ba-tactical-bar");
  barRoot.setAttribute(DRAWER_APP_ROOT_ATTR,"");

  const dockBar=doc.createElement("div");
  dockBar.setAttribute("data-ba-dock-bar","");
  const openerBtn=doc.createElement("button");
  openerBtn.setAttribute("type","button");
  openerBtn.setAttribute("data-action","barToggleOrder");
  openerBtn.setAttribute("data-keyboard-focus","true");
  openerBtn.setAttribute("aria-expanded","false");
  openerBtn.textContent="Order";
  dockBar.appendChild(openerBtn);

  const dockPanel=doc.createElement("div");
  dockPanel.setAttribute("data-ba-dock-panel","");
  const drawerSlot=doc.createElement("div");
  drawerSlot.setAttribute("data-drawer-slot","");
  dockPanel.appendChild(drawerSlot);

  barRoot.appendChild(dockBar);
  barRoot.appendChild(dockPanel);
  doc.body.appendChild(barRoot);

  // Simulated Foundry v14 KeyboardManager global listeners (keyboard-manager.mjs:188, client-keybindings.mjs:323).
  const coreSideEffects={dismiss:0,pause:0,canvasCycle:0,move:0};
  doc.addEventListener("keydown",event=>{
    if(event.defaultPrevented)return;
    if(event.key==="Escape") {
      coreSideEffects.dismiss++;
      return;
    }
    // Core KeyboardManager yields ONLY when activeElement is inside an element with data-keyboard-focus="true".
    const active=doc.activeElement;
    const yields=Boolean(active&&active.closest?.('[data-keyboard-focus="true"]'));
    if(yields)return;
    if(event.key===" "||event.code==="Space"||event.windowsVirtualKeyCode===32)coreSideEffects.pause++;
    else if(event.key==="Tab")coreSideEffects.canvasCycle++;
    else if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d"].includes(event.key))coreSideEffects.move++;
  });

  // Simulate realistic browser keyboard dispatch on the currently focused element:
  // native Enter/Space activates a focused <button> by firing a bubbling click event when not preventDefault()ed;
  // native Tab / Shift+Tab advances focus through connected tabbable elements when not preventDefault()ed.
  function pressKey(init) {
    const target=doc.activeElement??doc.body;
    const event=new MiniEvent("keydown",{bubbles:true,cancelable:true,...init});
    target.dispatchEvent(event);
    const isSpace=event.key===" "||event.code==="Space"||event.windowsVirtualKeyCode===32;
    if(!event.defaultPrevented&&target.tagName==="BUTTON"&&!target.disabled&&(event.key==="Enter"||isSpace)) {
      target.dispatchEvent(new MiniEvent("click",{bubbles:true,cancelable:true,button:0}));
    }
    if(!event.defaultPrevented&&event.key==="Tab") {
      const list=doc.focusables();
      const idx=list.indexOf(target);
      if(list.length) {
        const nextIdx=event.shiftKey?(idx<=0?list.length-1:idx-1):(idx<0||idx>=list.length-1?0:idx+1);
        list[nextIdx].focus();
      }
    }
    return event;
  }

  return {doc,rightCol,chatNotifications,barRoot,dockBar,dockPanel,drawerSlot,openerBtn,coreSideEffects,pressKey};
}

function makeVehicle(uuid,name,speed,{hidden=false,spent=0,destroyed=false,tokenUuid=`Scene.s.Token.${uuid.split(".").at(-1)}`}={}) {
  return {
    uuid,
    name,
    type:"vehicle",
    hidden,
    tokenUuid,
    system:{
      speed,
      destroyed,
      turnState:{phase:"enc1:1:1",spent,maneuvered:false}
    },
    driver:{system:{skills:{driving:1}}}
  };
}

test("buildParticipantDrawerContext strictly redacts hidden participants (name, count, position) for non-GM while preserving GM visibility",()=>{
  const state={active:true,id:"enc1",turn:1,phase:1,participants:["Actor.h1","Actor.v1","Actor.v2","Actor.h2"]};
  const participants=[
    makeVehicle("Actor.h1","Secret Ambush Car",60,{hidden:true}),
    makeVehicle("Actor.v1","Sedan Alpha",50,{hidden:false}),
    makeVehicle("Actor.v2","Runner",30,{hidden:false}),
    makeVehicle("Actor.h2","Stealth Tail",0,{hidden:true})
  ];

  // Non-GM view: faster hidden mover blocks visible movers, including unflagged blocker referencing hidden name.
  const playerCtx=buildParticipantDrawerContext({
    state,
    participants,
    viewerIsGM:false,
    blockers:[
      {id:"b-hidden",summary:"Secret Ambush Car waits",hidden:true},
      {id:"b-unflagged",summary:"Secret Ambush Car still owes movement",actionable:true,action:"openMove",actionLabel:"Focus Secret Ambush Car"}
    ]
  });
  const serialized=JSON.stringify(playerCtx);
  assert.equal(playerCtx.visibleCount,2);
  assert.equal(playerCtx.owedCount,2);
  assert.deepEqual(playerCtx.rows.map(r=>[r.position,r.name]),[[1,"Sedan Alpha"],[2,"Runner"]]);
  assert.equal(playerCtx.showHiddenNotice,true);
  assert.equal(playerCtx.hiddenNotice,HIDDEN_MOVER_NOTICE);
  assert.equal(playerCtx.nextOwedMover,null,"non-GM cannot jump ahead when hidden mover acts first");
  assert.notEqual(playerCtx.blocker.summary,HIDDEN_MOVER_NOTICE,"blocker bar avoids duplicating the dedicated hidden-mover notice");
  for(const forbidden of ["Secret Ambush Car","Actor.h1","Stealth Tail","Actor.h2","60"]) {
    assert.equal(serialized.includes(forbidden),false,`must not leak ${forbidden}`);
  }
  assert.equal(playerCtx.rows.every(r=>r.hidden===false),true);

  // Non-GM fallback when precomputed GM obligations are passed without participant records:
  // must still redact hidden rows, waitsFor names, and nextPhaseBlocker reason!
  const gmProjected=projectPhaseObligations({state,participants,viewerIsGM:true});
  const redactedFallback=buildParticipantDrawerContext({state,obligations:gmProjected,viewerIsGM:false});
  const fallbackJson=JSON.stringify(redactedFallback);
  assert.equal(redactedFallback.visibleCount,2);
  assert.deepEqual(redactedFallback.rows.map(r=>[r.position,r.name]),[[1,"Sedan Alpha"],[2,"Runner"]]);
  assert.equal(redactedFallback.showHiddenNotice,true);
  assert.equal(redactedFallback.hiddenNotice,HIDDEN_MOVER_NOTICE);
  assert.equal(redactedFallback.nextOwedMover,null);
  assert.equal(redactedFallback.rows[0].waitsForHidden,true);
  assert.equal(redactedFallback.rows[0].waitsFor.includes("Secret Ambush Car"),false);
  assert.equal(fallbackJson.includes("Secret Ambush Car"),false);
  assert.equal(fallbackJson.includes("Actor.h1"),false);
  assert.notEqual(redactedFallback.blocker.summary,HIDDEN_MOVER_NOTICE);

  // Mixed visibility metadata: participant record lacks hidden flag, while precomputed GM obligations mark it hidden.
  const mixedParticipants=[
    makeVehicle("Actor.h1","Secret Ambush Car",60,{hidden:false}),
    makeVehicle("Actor.v1","Sedan Alpha",50,{hidden:false})
  ];
  const mixedCtx=buildParticipantDrawerContext({
    state,
    participants:mixedParticipants,
    obligations:gmProjected,
    viewerIsGM:false,
    blockers:[{id:"b-mixed",summary:"Waiting on Secret Ambush Car"}]
  });
  const mixedJson=JSON.stringify(mixedCtx);
  assert.equal(mixedCtx.visibleCount,1);
  assert.deepEqual(mixedCtx.rows.map(r=>[r.position,r.name]),[[1,"Sedan Alpha"]]);
  assert.equal(mixedJson.includes("Secret Ambush Car"),false);
  assert.equal(mixedJson.includes("Actor.h1"),false);
  assert.equal(mixedCtx.showHiddenNotice,true);

  // Non-GM view when visible mover is faster than hidden mover: visible mover is nextOwedMover, still zero leaks.
  const visibleFirst=[
    makeVehicle("Actor.v1","Lead Car",60,{hidden:false}),
    makeVehicle("Actor.h1","Shadow Bike",30,{hidden:true})
  ];
  const leadCtx=buildParticipantDrawerContext({state,participants:visibleFirst,viewerIsGM:false});
  assert.equal(leadCtx.visibleCount,1);
  assert.deepEqual(leadCtx.rows.map(r=>[r.position,r.name]),[[1,"Lead Car"]]);
  assert.equal(leadCtx.nextOwedMover?.uuid,"Actor.v1");
  assert.equal(leadCtx.showHiddenNotice,true);
  assert.equal(leadCtx.hiddenNotice,HIDDEN_MOVER_NOTICE);
  assert.equal(JSON.stringify(leadCtx).includes("Shadow Bike"),false);
  assert.equal(JSON.stringify(leadCtx).includes("Actor.h1"),false);

  // Non-GM view when hidden participant owes 0 movement: no notice and zero leaks.
  const quietHidden=[
    makeVehicle("Actor.v1","Roadster",50,{hidden:false}),
    makeVehicle("Actor.h1","Parked Ghost",0,{hidden:true})
  ];
  const quietCtx=buildParticipantDrawerContext({state,participants:quietHidden,viewerIsGM:false});
  assert.equal(quietCtx.visibleCount,1);
  assert.equal(quietCtx.showHiddenNotice,false);
  assert.equal(quietCtx.hiddenNotice,"");
  assert.equal(JSON.stringify(quietCtx).includes("Parked Ghost"),false);

  // GM view: sees every participant including hidden ones in exact sorted order, no redaction notice.
  const gmCtx=buildParticipantDrawerContext({state,participants,viewerIsGM:true});
  assert.equal(gmCtx.visibleCount,4);
  assert.equal(gmCtx.owedCount,3);
  assert.deepEqual(gmCtx.rows.map(r=>[r.position,r.name,r.hidden]),[
    [1,"Secret Ambush Car",true],
    [2,"Sedan Alpha",false],
    [3,"Runner",false],
    [4,"Stealth Tail",true]
  ]);
  assert.equal(gmCtx.showHiddenNotice,false);
  assert.equal(gmCtx.hiddenNotice,"");
  assert.equal(gmCtx.nextOwedMover?.uuid,"Actor.h1");
  assert.match(gmCtx.blocker.summary,/Secret Ambush Car/);
});

test("lifecycle across 3 re-renders and 2 desktop<->narrow breakpoint crossings maintains single element, ARIA sync, focus identity, Escape isolation, and clean animate:false close",async()=>{
  const env=buildWorkbenchDom();
  const state={active:true,id:"enc1",turn:1,phase:1,participants:["Actor.v1","Actor.v2"]};
  let participants=[
    makeVehicle("Actor.v1","Sedan Alpha",50),
    makeVehicle("Actor.v2","Runner",30)
  ];
  const focusCalls=[],targetCalls=[],blockerCalls=[],toggleCalls=[],closeReasons=[];
  const drawer=new ParticipantDrawerApp({
    document:env.doc,
    openerButton:env.openerBtn,
    layoutMode:"desktop",
    getData:()=>({
      state,
      participants,
      viewerIsGM:false,
      blockers:[
        {id:"b1",summary:"Sedan Alpha owes 1\" movement.",actionable:true,action:"openMove",actionLabel:"Open move"},
        {id:"b2",summary:"Runner owes 0.5\" movement."}
      ]
    }),
    onFocusParticipant:d=>focusCalls.push(d),
    onTargetParticipant:d=>targetCalls.push(d),
    onResolveBlocker:d=>blockerCalls.push(d),
    onToggleBlocker:d=>toggleCalls.push(d.expanded),
    onClose:d=>closeReasons.push(d.reason)
  });

  // Closed initial opener state: aria-expanded="false" and aria-controls omitted.
  syncDrawerOpener(env.openerBtn,drawer);
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"false");
  assert.equal(env.openerBtn.hasAttribute("aria-controls"),false);

  // Open on desktop.
  await drawer.render({force:true,focusOnOpen:true});
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.rightCol);
  assert.equal(drawer.element.nextElementSibling,env.chatNotifications,"inserted ahead of #chat-notifications");
  assert.equal(drawer.element.style.order,"99");
  assert.equal(drawer.element.style.flex,"1");
  assert.equal(drawer.element.style.minWidth,"0");
  assert.equal(drawer.element.classList.contains("application"),false,"must never carry .application");
  assert.equal(drawer.element.hasAttribute(DRAWER_APP_ROOT_ATTR),true);
  assert.equal(drawer.element.getAttribute("role"),"region");
  assert.equal(drawer.element.getAttribute("aria-label"),DRAWER_DEFAULT_REGION_LABEL);
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"true");
  assert.equal(env.openerBtn.getAttribute("aria-controls"),DRAWER_APP_ID);

  // Switching opener while open clears the previous opener's aria-expanded/aria-controls cleanly.
  const altOpener=env.doc.createElement("button");
  altOpener.setAttribute("type","button");
  env.dockBar.appendChild(altOpener);
  drawer.setOpener(altOpener);
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"false");
  assert.equal(env.openerBtn.hasAttribute("aria-controls"),false);
  assert.equal(altOpener.getAttribute("aria-expanded"),"true");
  assert.equal(altOpener.getAttribute("aria-controls"),DRAWER_APP_ID);
  drawer.setOpener(env.openerBtn);
  assert.equal(altOpener.getAttribute("aria-expanded"),"false");
  assert.equal(altOpener.hasAttribute("aria-controls"),false);
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"true");
  assert.equal(env.openerBtn.getAttribute("aria-controls"),DRAWER_APP_ID);

  // Focus a specific participant/action button: Runner's Target button.
  const runnerTarget=drawer.element.querySelector('[data-drawer-focus-key="row:Actor.v2:drawerTarget"]');
  assert.ok(runnerTarget);
  runnerTarget.focus();
  assert.equal(env.doc.activeElement,runnerTarget);

  // 3 re-renders + 2 full desktop <-> narrow breakpoint crossings.
  // Crossing 1: desktop -> narrow -> desktop, with re-renders in between.
  await drawer.render({force:true}); // re-render 1
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget");

  drawer.reparent("narrow");
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.drawerSlot);
  assert.equal(drawer.element.style.order,"");
  assert.equal(drawer.element.style.flex,"");
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget");
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"true");
  assert.equal(env.openerBtn.getAttribute("aria-controls"),DRAWER_APP_ID);

  await drawer.render({force:true}); // re-render 2 (while narrow)
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.drawerSlot);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget");

  drawer.reparent("desktop");
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.rightCol);
  assert.equal(drawer.element.nextElementSibling,env.chatNotifications);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget");

  // Crossing 2: desktop -> narrow -> desktop, with re-render 3 while removing Runner to verify deterministic fallback!
  drawer.reparent("narrow");
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.drawerSlot);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget");

  participants=[makeVehicle("Actor.v1","Sedan Alpha",50)];
  await drawer.render({force:true}); // re-render 3 (Runner removed -> deterministic fallback to Next owed mover)
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"drawerNextMover");

  // Exercise drawerNextMover, drawerResolveBlocker, drawerToggleBlocker, and announce().
  const nextBtn=drawer.element.querySelector('[data-action="drawerNextMover"]');
  nextBtn.dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  assert.equal(focusCalls.length,1);
  assert.equal(focusCalls[0].uuid,"Actor.v1");
  assert.equal(focusCalls[0].source,"drawerNextMover");
  const resolveBtn=drawer.element.querySelector('[data-action="drawerResolveBlocker"]');
  resolveBtn.dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  assert.deepEqual(blockerCalls.map(c=>[c.blockerId,c.action]),[["b1","openMove"]]);
  const detailsEl=drawer.element.querySelector("[data-drawer-blocker-details]");
  const summaryEl=drawer.element.querySelector('[data-drawer-focus-key="drawerToggleBlocker"]');
  assert.equal(summaryEl.getAttribute("data-keyboard-focus"),"true");
  detailsEl.open=true;
  detailsEl.dispatchEvent(new MiniEvent("toggle",{bubbles:false}));
  detailsEl.dispatchEvent(new MiniEvent("toggle",{bubbles:false})); // duplicate same-state toggle ignored
  detailsEl.open=false;
  detailsEl.dispatchEvent(new MiniEvent("toggle",{bubbles:false}));
  assert.equal(drawer._blockerExpanded,false);
  assert.deepEqual(toggleCalls,[true,false],"native toggle invokes onToggleBlocker once per state change");
  assert.equal(drawer.announce("Turn order updated"),true);
  assert.equal(drawer.element.querySelector("[data-sheet-announcer]").textContent,"Turn order updated");

  drawer.reparent("desktop");
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  assert.equal(drawer.element.parentElement,env.rightCol);
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"drawerNextMover");

  // Escape consumes key (preventDefault + stopPropagation), restores focus to opener, and triggers 0 core dismiss!
  const escEvent=env.pressKey({key:"Escape",code:"Escape"});
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(escEvent.defaultPrevented,true);
  assert.equal(escEvent.propagationStopped,true);
  assert.equal(env.coreSideEffects.dismiss,0,"Escape must not reach core dismiss");
  assert.equal(drawer.rendered,false);
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,0);
  assert.equal(env.doc.activeElement,env.openerBtn,"focus returns to invoking Order button");
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"false");
  assert.equal(env.openerBtn.hasAttribute("aria-controls"),false,"aria-controls omitted when closed");
  assert.deepEqual(closeReasons,["escape"]);

  // Reopen and verify direct close({ animate: false }) + redundant closeDrawerSafely() produce zero rejections.
  await drawer.render({force:true});
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,1);
  const closeResult=await Promise.all([drawer.close({animate:false}),closeDrawerSafely(drawer)]);
  assert.equal(closeResult.length,2);
  assert.equal(drawer.rendered,false);
  assert.equal(env.doc.querySelectorAll(".ba-participant-drawer").length,0);
  assert.equal(env.openerBtn.getAttribute("aria-expanded"),"false");
  assert.equal(env.openerBtn.hasAttribute("aria-controls"),false);
  assert.equal(focusCalls.length,1);
  assert.equal(targetCalls.length,0);
});

test("nested frameless app isolation dispatches click, descendant SVG click, auxclick, Enter, Space, Tab and Shift+Tab exactly once on owner and 0 times on sibling with 0 core side effects",async()=>{
  const env=buildWorkbenchDom();
  const state={active:true,id:"enc1",turn:1,phase:1,participants:["Actor.v1"]};
  const participants=[makeVehicle("Actor.v1","Sedan Alpha",50)];

  let barClicks=0,barAuxClicks=0,barKeydowns=0;
  // Register sibling TacticalBarApp handlers with the matching [data-ba-app-root] guard.
  env.barRoot.addEventListener("click",event=>{
    if(!isOwnedAppEvent(event,env.barRoot))return;
    barClicks++;
  });
  env.barRoot.addEventListener("auxclick",event=>{
    if(!isOwnedAppEvent(event,env.barRoot))return;
    barAuxClicks++;
  });
  env.barRoot.addEventListener("keydown",event=>{
    if(!isOwnedAppEvent(event,env.barRoot))return;
    barKeydowns++;
  });

  // Also test with a Foundry-like ApplicationV2 base that invokes action handlers on click BEFORE _onRender listeners!
  class FoundryLikeBase {
    static DEFAULT_OPTIONS={};
    static PARTS={};
    constructor(options={}) {
      const defaults=this.constructor.DEFAULT_OPTIONS??{};
      this.options={...defaults,...options,classes:[...(defaults.classes??[])],window:{...(defaults.window??{})},actions:{...(defaults.actions??{})}};
      this.id=this.options.id;
      this.rendered=false;
      this.element=null;
      this.parts={};
      this._document=options.document;
    }
    async _prepareContext(){return {};}
    async _preRender(){}
    async _renderFrame() {
      const el=this._document.createElement("div");
      el.id=this.id;
      for(const c of this.options.classes)el.classList.add(c);
      // Foundry ApplicationV2 attaches click/auxclick/contextmenu action listeners before _onRender runs.
      const dispatchFrame=event=>{
        const actionEl=event.target?.closest?.("[data-action]");
        if(!actionEl)return;
        const name=actionEl.getAttribute("data-action");
        const entry=this.options.actions[name];
        const fn=typeof entry==="function"?entry:entry?.handler;
        const buttons=Array.isArray(entry?.buttons)?entry.buttons:[0];
        if(typeof fn==="function"&&buttons.includes(event.button??0))fn.call(this,event,actionEl);
      };
      el.addEventListener("click",dispatchFrame);
      el.addEventListener("auxclick",dispatchFrame);
      el.addEventListener("contextmenu",dispatchFrame);
      return el;
    }
    async _onRender(){}
    _onClose(){}
    _insertElement(el){this._document.body.appendChild(el);return el;}
    async render(options={}) {
      const ctx=await this._prepareContext(options);
      await this._preRender(ctx,options);
      if(!this.element){this.element=await this._renderFrame(options);this._insertElement(this.element);}
      // Render Drawer DOM with descendant <svg><path/></svg> inside Focus/Control to test SVG clicks!
      const wrap=this._document.createElement("div");
      const focusBtn=this._document.createElement("button");
      focusBtn.setAttribute("type","button");
      focusBtn.setAttribute("data-action","drawerFocus");
      focusBtn.setAttribute("data-participant-uuid",ctx.rows[0].uuid);
      focusBtn.setAttribute("data-token-uuid",ctx.rows[0].tokenUuid);
      focusBtn.setAttribute("data-drawer-focus-key",`row:${ctx.rows[0].uuid}:drawerFocus`);
      focusBtn.setAttribute("data-keyboard-focus","true");
      const svg=this._document.createElement("svg");
      const path=this._document.createElement("path");
      svg.appendChild(path);
      focusBtn.appendChild(svg);

      const targetBtn=this._document.createElement("button");
      targetBtn.setAttribute("type","button");
      targetBtn.setAttribute("data-action","drawerTarget");
      targetBtn.setAttribute("data-participant-uuid",ctx.rows[0].uuid);
      targetBtn.setAttribute("data-token-uuid",ctx.rows[0].tokenUuid);
      targetBtn.setAttribute("data-drawer-focus-key",`row:${ctx.rows[0].uuid}:drawerTarget`);
      targetBtn.setAttribute("data-keyboard-focus","true");
      targetBtn.textContent="Target";

      const closeBtn=this._document.createElement("button");
      closeBtn.setAttribute("type","button");
      closeBtn.setAttribute("data-action","drawerClose");
      closeBtn.setAttribute("data-drawer-focus-key","drawerClose");
      closeBtn.setAttribute("data-keyboard-focus","true");
      closeBtn.textContent="Close";

      wrap.appendChild(focusBtn);
      wrap.appendChild(targetBtn);
      wrap.appendChild(closeBtn);
      this.element.replaceChildren(wrap);
      this.rendered=true;
      await this._onRender(ctx,options);
      return this;
    }
    async close(options={}){this.rendered=false;this.element?.remove();this._onClose(options);this.element=null;return this;}
  }

  const FoundryDrawer=createParticipantDrawerClass(FoundryLikeBase);
  const drawerFocusCalls=[],drawerTargetCalls=[];
  const drawer=new FoundryDrawer({
    document:env.doc,
    openerButton:env.openerBtn,
    layoutMode:"narrow",
    getData:()=>({state,participants,viewerIsGM:false}),
    onFocusParticipant:d=>drawerFocusCalls.push(d),
    onTargetParticipant:d=>drawerTargetCalls.push(d)
  });

  // Render nested inside TacticalBarApp, then run 3 re-renders and 2 breakpoint crossings back to nested!
  await drawer.render({force:true});
  drawer.reparent("desktop");
  await drawer.render({force:true});
  drawer.reparent("narrow");
  await drawer.render({force:true});
  drawer.reparent("desktop");
  drawer.reparent("narrow");
  await drawer.render({force:true});
  assert.equal(drawer.element.parentElement,env.drawerSlot,"nested inside TacticalBarApp [data-drawer-slot]");
  assert.equal(env.barRoot.contains(drawer.element),true);

  const focusBtn=drawer.element.querySelector('[data-action="drawerFocus"]');
  const svgPath=focusBtn.querySelector("path");
  const targetBtn=drawer.element.querySelector('[data-action="drawerTarget"]');
  const closeBtn=drawer.element.querySelector('[data-action="drawerClose"]');

  // 1. Primary click on Drawer button -> 1 Drawer, 0 TacticalBar.
  focusBtn.dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  assert.deepEqual([drawerFocusCalls.length,barClicks],[1,0]);

  // 2. Descendant SVG path click inside Drawer button -> 1 Drawer, 0 TacticalBar.
  svgPath.dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  assert.deepEqual([drawerFocusCalls.length,barClicks],[2,0]);

  // 3. Supported auxiliary clicks (middle button=1, right button=2) on drawerTarget -> 1 each on Drawer, 0 on TacticalBar.
  targetBtn.dispatchEvent(new MiniEvent("auxclick",{bubbles:true,button:1}));
  assert.deepEqual([drawerTargetCalls.length,barAuxClicks],[1,0]);
  targetBtn.dispatchEvent(new MiniEvent("auxclick",{bubbles:true,button:2}));
  assert.deepEqual([drawerTargetCalls.length,barAuxClicks],[2,0]);
  // Companion contextmenu (button=2) stops propagation, prevents default, and never double-dispatches drawerTarget.
  const ctxEvent=new MiniEvent("contextmenu",{bubbles:true,cancelable:true,button:2});
  let barContextMenus=0;
  env.barRoot.addEventListener("contextmenu",()=>{barContextMenus++;});
  targetBtn.dispatchEvent(ctxEvent);
  assert.equal(ctxEvent.defaultPrevented,true);
  assert.deepEqual([drawerTargetCalls.length,barAuxClicks,barContextMenus],[2,0,0]);
  // Right-click on drawerFocus (auxclick + contextmenu) also invokes exactly once under frame contextmenu dispatch.
  focusBtn.dispatchEvent(new MiniEvent("auxclick",{bubbles:true,button:2}));
  const focusCtx=new MiniEvent("contextmenu",{bubbles:true,cancelable:true,button:2});
  focusBtn.dispatchEvent(focusCtx);
  assert.equal(focusCtx.defaultPrevented,true);
  assert.equal(drawerFocusCalls.length,3);
  // Unsupported button=3 on drawerTarget and auxclick button=2 on drawerClose -> 0 invocations on both.
  targetBtn.dispatchEvent(new MiniEvent("auxclick",{bubbles:true,button:3}));
  closeBtn.dispatchEvent(new MiniEvent("auxclick",{bubbles:true,button:2}));
  assert.deepEqual([drawerTargetCalls.length,drawer.rendered,barAuxClicks],[2,true,0]);

  // 4. Native Enter on focused Drawer button -> 1 Drawer, 0 TacticalBar, 0 core side effects.
  focusBtn.focus();
  env.pressKey({key:"Enter",code:"Enter",keyCode:13,windowsVirtualKeyCode:13});
  assert.deepEqual([drawerFocusCalls.length,barClicks,barKeydowns],[4,0,0]);

  // 5. Native physical Space (key: " ", code: "Space", windowsVirtualKeyCode: 32) -> 1 Drawer, 0 TacticalBar, 0 pause!
  targetBtn.focus();
  env.pressKey({key:" ",code:"Space",keyCode:32,windowsVirtualKeyCode:32});
  assert.deepEqual([drawerTargetCalls.length,barClicks,barKeydowns],[3,0,0]);
  assert.deepEqual(env.coreSideEffects,{dismiss:0,pause:0,canvasCycle:0,move:0});

  // 6. Tab and Shift+Tab inside Drawer -> focus moves cleanly, 0 core canvas-cycle/pause/move, 0 sibling dispatches.
  focusBtn.focus();
  env.pressKey({key:"Tab",code:"Tab",keyCode:9,windowsVirtualKeyCode:9});
  assert.equal(env.doc.activeElement,targetBtn);
  env.pressKey({key:"Tab",code:"Tab",keyCode:9,windowsVirtualKeyCode:9,shiftKey:true});
  assert.equal(env.doc.activeElement,focusBtn);
  assert.deepEqual(env.coreSideEffects,{dismiss:0,pause:0,canvasCycle:0,move:0});
  assert.deepEqual([barClicks,barAuxClicks,barKeydowns],[0,0,0]);

  // 7. Click on sibling TacticalBarApp button -> 1 TacticalBar, 0 Drawer.
  env.openerBtn.dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  assert.deepEqual([barClicks,drawerFocusCalls.length,drawerTargetCalls.length],[1,4,3]);

  await drawer.close({animate:false});
});

test("static contracts on module/sheets/participant-drawer.mjs and templates/participant-drawer.hbs",()=>{
  const js=readFileSync(new URL("../module/sheets/participant-drawer.mjs",import.meta.url),"utf8");
  const hbs=readFileSync(new URL("../templates/participant-drawer.hbs",import.meta.url),"utf8");

  // SPDX headers in first 5 lines.
  assert.ok(js.split("\n",5).some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only")));
  assert.ok(hbs.split("\n",5).some(line=>line.includes("SPDX-License-Identifier: GPL-3.0-only")));

  // Direct named ESM exports only.
  assert.doesNotMatch(js,/export\s*\{|export\s*\*|export\s+default/);

  // Frameless window config & zero .application class.
  assert.deepEqual(ParticipantDrawerApp.DEFAULT_OPTIONS.window,{frame:false,positioned:false});
  assert.deepEqual(ParticipantDrawerApp.DEFAULT_OPTIONS.classes,["ballistic-asphalt","ba-participant-drawer"]);
  assert.equal(ParticipantDrawerApp.DEFAULT_OPTIONS.classes.includes("application"),false);

  // Every action & part ID prefixed with drawer*; zero reserved Foundry action names.
  const actionNames=Object.keys(ParticipantDrawerApp.DEFAULT_OPTIONS.actions);
  assert.ok(actionNames.length>=5);
  for(const name of actionNames) {
    assert.ok(name.startsWith("drawer"),`action ${name} must start with drawer`);
    assert.equal(DRAWER_RESERVED_ACTIONS.includes(name),false,`reserved action ${name} forbidden`);
  }
  const partNames=Object.keys(ParticipantDrawerApp.PARTS);
  assert.ok(partNames.length>=1);
  for(const part of partNames)assert.ok(part.startsWith("drawer"),`part ${part} must start with drawer`);

  // _renderFrame assigns data-ba-app-root and handlers guard closest("[data-ba-app-root]") !== this.element.
  assert.match(js,/_renderFrame\([\s\S]*?setAttribute\?\.\(DRAWER_APP_ROOT_ATTR,""\)/);
  assert.match(js,/event\?\.target\?\.closest\?\.\("\[data-ba-app-root\]"\)\s*!==\s*this\.element/);

  // Template root count: HandlebarsApplicationMixin requires exactly 1 root element per part.
  const stripped=hbs.replace(/\{\{!--[\s\S]*?--\}\}/g,"").replace(/\{\{[^{}]*\}\}/g,"").trim();
  let depth=0,topElements=0;
  for(const match of stripped.matchAll(/<(\/?)([a-z][a-z0-9-]*)\b[^>]*?(\/?)>/gi)) {
    const [,closing,tag,selfClosing]=match;
    const isVoid=["input","br","hr","img","meta","link"].includes(tag.toLowerCase());
    if(closing){depth--;}
    else {if(depth===0)topElements++;if(!selfClosing&&!isVoid)depth++;}
  }
  assert.equal(topElements,1,"templates/participant-drawer.hbs must have exactly 1 root element for Foundry HandlebarsApplicationMixin");
  assert.equal(depth,0,"templates/participant-drawer.hbs tags must be balanced");

  // Template hygiene: zero <output>, single polite [data-sheet-announcer], data-keyboard-focus="true" on all interactive elements.
  assert.doesNotMatch(hbs,/<output\b/i);
  assert.equal((hbs.match(/data-sheet-announcer/g)??[]).length,1);
  assert.match(hbs,/data-sheet-announcer role="status" aria-live="polite" aria-atomic="true"/);

  const interactiveTags=[...hbs.matchAll(/<(button|summary)\b[^>]*>/gi)];
  assert.ok(interactiveTags.length>=5);
  for(const [tag] of interactiveTags) {
    assert.match(tag,/data-keyboard-focus="true"/,`interactive tag must set data-keyboard-focus="true": ${tag}`);
  }
  for(const [,action] of hbs.matchAll(/data-action="([^"]+)"/g)) {
    assert.ok(action.startsWith("drawer"),`template action ${action} must start with drawer`);
    assert.equal(DRAWER_RESERVED_ACTIONS.includes(action),false,`template action ${action} must not use reserved name`);
  }

  // Persistent blocker bar and fixed hidden-mover notice sit OUTSIDE ul.ba-drawer-list.
  const listStart=hbs.indexOf('<ul class="ba-drawer-list"');
  const blockerStart=hbs.indexOf('class="ba-drawer-blocker"');
  const hiddenStart=hbs.indexOf('data-drawer-hidden-notice');
  assert.ok(listStart>0&&blockerStart>0&&hiddenStart>0);
  assert.ok(blockerStart<listStart,"blocker summary bar sits outside ul.ba-drawer-list");
  assert.ok(hiddenStart<listStart,"hidden-mover notice sits outside ul.ba-drawer-list");

  // WCAG 2.5.3 Label-in-Name: buttons with aria-label contain their visible text verbatim.
  assert.match(hbs,/aria-label="Close turn order"[^>]*>\s*Close\s*<\/button>/);
  assert.match(hbs,/aria-label="Focus\/Control \{\{name\}\}"[^>]*>\s*Focus\/Control\s*<\/button>/);
  assert.match(hbs,/aria-label="Target \{\{name\}\}"[^>]*>\s*Target\s*<\/button>/);
});

test("defaultFocusParticipant and defaultTargetParticipant resolve explicit tokenUuid first when two linked tokens share an actor UUID, and hidden notice renders exactly once",async()=>{
  const env=buildWorkbenchDom();
  const state={active:true,id:"enc1",turn:1,phase:1,participants:["Actor.h1","Actor.shared"]};
  const participants=[
    makeVehicle("Actor.h1","Hidden Lead",60,{hidden:true}),
    makeVehicle("Actor.shared","Linked Car",40,{hidden:false,tokenUuid:"Scene.s.Token.second"})
  ];
  const controlled=[],panned=[],targeted=[];
  const firstToken={id:"first",isOwner:true,center:{x:10,y:20},actor:{uuid:"Actor.shared"},document:{id:"first",uuid:"Scene.s.Token.first"},control:opts=>controlled.push(["first",opts])};
  const secondToken={id:"second",isOwner:true,center:{x:300,y:400},actor:{uuid:"Actor.shared"},document:{id:"second",uuid:"Scene.s.Token.second"},control:opts=>controlled.push(["second",opts])};
  const prevCanvas=globalThis.canvas;
  globalThis.canvas={
    tokens:{placeables:[firstToken,secondToken],setTargets:(ids,opts)=>targeted.push([ids,opts])},
    animatePan:pos=>panned.push(pos)
  };
  try {
    // Explicit tokenUuid takes precedence over shared actorUuid for isActive and isTargeted indicators.
    const linkedCtx=buildParticipantDrawerContext({
      state,
      participants,
      viewerIsGM:false,
      activeTokenUuid:"Scene.s.Token.first",
      activeActorUuid:"Actor.shared",
      targetedTokenUuid:"Scene.s.Token.first",
      targetedActorUuid:"Actor.shared"
    });
    assert.equal(linkedCtx.rows[0].isActive,false,"must not highlight second token when first linked token is active");
    assert.equal(linkedCtx.rows[0].isTargeted,false,"must not highlight second token when first linked token is targeted");
    const matchingCtx=buildParticipantDrawerContext({
      state,
      participants,
      viewerIsGM:false,
      activeTokenUuid:"Scene.s.Token.second",
      activeActorUuid:"Actor.shared",
      targetedTokenUuid:"Scene.s.Token.second",
      targetedActorUuid:"Actor.shared"
    });
    assert.equal(matchingCtx.rows[0].isActive,true);
    assert.equal(matchingCtx.rows[0].isTargeted,true);

    const drawer=new ParticipantDrawerApp({
      document:env.doc,
      openerButton:env.openerBtn,
      getData:()=>({state,participants,viewerIsGM:false})
    });
    await drawer.render({force:true});

    // Rendered hidden notice must appear exactly once across the entire drawer (never duplicated in blocker bar).
    const fullText=drawer.element.textContent;
    const noticeHits=fullText.split(HIDDEN_MOVER_NOTICE).length-1;
    assert.equal(noticeHits,1,"HIDDEN_MOVER_NOTICE must render exactly once");

    // Clicking Focus/Control and Target selects the second linked token by explicit tokenUuid, not the first!
    drawer.element.querySelector('[data-action="drawerFocus"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
    drawer.element.querySelector('[data-action="drawerTarget"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
    assert.deepEqual(controlled,[["second",{releaseOthers:true}]]);
    assert.deepEqual(panned,[{x:300,y:400}]);
    assert.deepEqual(targeted,[[["second"],{mode:"replace"}]]);

    // Missing explicit tokenUuid must NOT fall back to the wrong linked token.
    participants[1]=makeVehicle("Actor.shared","Linked Car",40,{hidden:false,tokenUuid:"Scene.s.Token.missing"});
    await drawer.render({force:true});
    drawer.element.querySelector('[data-action="drawerFocus"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
    drawer.element.querySelector('[data-action="drawerTarget"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
    assert.equal(controlled.length,1);
    assert.equal(targeted.length,1);

    await drawer.close({animate:false});
  } finally {
    if(prevCanvas===undefined)delete globalThis.canvas;
    else globalThis.canvas=prevCanvas;
  }
});

// Minimal Handlebars + HTML parser for exercising the real production templates/participant-drawer.hbs in Node.
function renderProductionHbs(templateSource,context) {
  const get=(scopes,path)=>{
    const parts=path.trim().split(".");
    for(let i=scopes.length-1;i>=0;i--) {
      let cur=scopes[i],ok=true;
      for(const part of parts){if(cur&&typeof cur==="object"&&part in cur)cur=cur[part];else{ok=false;break;}}
      if(ok)return cur;
    }
    return undefined;
  };
  const truthy=v=>Array.isArray(v)?v.length>0:Boolean(v);
  const clean=templateSource.replace(/\{\{!--[\s\S]*?--\}\}/g,"");
  function evalBlock(src,scopes) {
    let out="",i=0;
    while(i<src.length) {
      const open=src.indexOf("{{",i);
      if(open<0){out+=src.slice(i);break;}
      out+=src.slice(i,open);
      const close=src.indexOf("}}",open);
      const expr=src.slice(open+2,close).trim();
      i=close+2;
      if(expr.startsWith("#if ")||expr.startsWith("#unless ")||expr.startsWith("#each ")) {
        const kind=expr.slice(1,expr.indexOf(" "));
        const key=expr.slice(expr.indexOf(" ")+1).trim();
        const blockStack=[kind];
        let cursor=i,elseAt=-1;
        while(blockStack.length>0) {
          const nextOpen=src.indexOf("{{",cursor);
          if(nextOpen<0)throw new Error(`Unclosed Handlebars block #${blockStack.at(-1)}`);
          const nextClose=src.indexOf("}}",nextOpen);
          if(nextClose<0)throw new Error("Unclosed Handlebars tag");
          const token=src.slice(nextOpen+2,nextClose).trim();
          const openMatch=/^#(if|unless|each)\s/.exec(token);
          if(openMatch)blockStack.push(openMatch[1]);
          else if(token===`/${blockStack.at(-1)}`)blockStack.pop();
          else if(token==="else"&&blockStack.length===1)elseAt=nextOpen;
          cursor=nextClose+2;
          if(blockStack.length===0) {
            const bodyEnd=elseAt>=0?elseAt:nextOpen;
            const mainBody=src.slice(i,bodyEnd);
            const elseBody=elseAt>=0?src.slice(src.indexOf("}}",elseAt)+2,nextOpen):"";
            const val=get(scopes,key);
            if(kind==="each") {
              if(Array.isArray(val)&&val.length)for(const item of val)out+=evalBlock(mainBody,[...scopes,item]);
              else out+=evalBlock(elseBody,scopes);
            } else {
              const cond=kind==="unless"?!truthy(val):truthy(val);
              out+=evalBlock(cond?mainBody:elseBody,scopes);
            }
            i=cursor;
          }
        }
      } else {
        const val=get(scopes,expr);
        if(val!==undefined&&val!==null)out+=String(val);
      }
    }
    return out;
  }
  return evalBlock(clean,[context]).trim();
}

function parseHtmlIntoMiniDom(doc,html) {
  const roots=[],stack=[];
  const tokenRe=/<(\/?)([a-z][a-z0-9-]*)([^>]*)>|([^<]+)/gi;
  for(const match of html.matchAll(tokenRe)) {
    const [,closing,tag,rawAttrs,text]=match;
    if(text!==undefined) {
      const trimmed=text.replace(/\s+/g," ");
      if(trimmed.trim()&&stack.length)stack.at(-1)._textContent+=(stack.at(-1)._textContent?"":"")+trimmed.trim();
      continue;
    }
    if(closing){stack.pop();continue;}
    const el=doc.createElement(tag);
    for(const attr of rawAttrs.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:="([^"]*)")?/g)) {
      const name=attr[1],val=attr[2]??"";
      if(name==="class")for(const c of val.split(/\s+/).filter(Boolean))el.classList.add(c);
      else el.setAttribute(name,val);
    }
    if(stack.length)stack.at(-1).appendChild(el);
    else roots.push(el);
    if(!rawAttrs.trim().endsWith("/"))stack.push(el);
  }
  return roots;
}

test("behavioral workflow rendered directly from production templates/participant-drawer.hbs verifies single root, action dispatch, focus restoration, and single hidden notice",async()=>{
  const env=buildWorkbenchDom();
  const hbs=readFileSync(new URL("../templates/participant-drawer.hbs",import.meta.url),"utf8");
  const state={active:true,id:"enc1",turn:2,phase:3,participants:["Actor.h1","Actor.v1","Actor.v2"]};
  const participants=[
    makeVehicle("Actor.v1","Lead Sedan",50,{hidden:false}),
    makeVehicle("Actor.h1","Hidden Car",30,{hidden:true}),
    makeVehicle("Actor.v2","Rear Car",20,{hidden:false})
  ];
  let renderedRootCount=0;
  class ProductionHbsBase {
    static DEFAULT_OPTIONS={};
    static PARTS={};
    constructor(options={}) {
      const defaults=this.constructor.DEFAULT_OPTIONS??{};
      this.options={...defaults,...options,classes:[...(defaults.classes??[])],window:{...(defaults.window??{})},actions:{...(defaults.actions??{})}};
      this.id=this.options.id;this.rendered=false;this.element=null;this.parts={};this._document=options.document;
    }
    async _prepareContext(){return {};}
    async _preRender(){}
    async _renderFrame(){const el=this._document.createElement("div");el.id=this.id;for(const c of this.options.classes)el.classList.add(c);return el;}
    _insertElement(el){this._document.body.appendChild(el);return el;}
    async _onRender(){}
    _onClose(){}
    async render(options={}) {
      const ctx=await this._prepareContext(options);
      await this._preRender(ctx,options);
      if(!this.element){this.element=await this._renderFrame(options);this._insertElement(this.element);}
      const html=renderProductionHbs(hbs,ctx);
      const roots=parseHtmlIntoMiniDom(this._document,html);
      renderedRootCount=roots.length;
      this.element.replaceChildren(...roots);
      this.parts={drawerContent:roots[0]};
      this.rendered=true;
      await this._onRender(ctx,options);
      return this;
    }
    async close(options={}){this.rendered=false;this.element?.remove();this._onClose(options);this.element=null;return this;}
  }

  const ProductionDrawer=createParticipantDrawerClass(ProductionHbsBase);
  const focused=[],targeted=[],toggled=[],resolved=[];
  const drawer=new ProductionDrawer({
    document:env.doc,
    openerButton:env.openerBtn,
    getData:()=>({
      state,
      participants,
      viewerIsGM:false,
      blockers:[
        {id:"b1",summary:"Lead Sedan owes movement.",actionable:true,action:"openMove",actionLabel:"Open move"},
        {id:"b2",summary:"Rear Car owes movement."}
      ]
    }),
    onFocusParticipant:d=>focused.push(d),
    onTargetParticipant:d=>targeted.push(d),
    onToggleBlocker:d=>toggled.push(d.expanded),
    onResolveBlocker:d=>resolved.push(d)
  });

  await drawer.render({force:true});
  assert.equal(renderedRootCount,1,"production .hbs template renders a single root element");
  assert.equal(drawer.element.textContent.split(HIDDEN_MOVER_NOTICE).length-1,1,"production .hbs template renders HIDDEN_MOVER_NOTICE exactly once");

  const rearTarget=drawer.element.querySelector('[data-drawer-focus-key="row:Actor.v2:drawerTarget"]');
  assert.ok(rearTarget);
  rearTarget.focus();
  await drawer.render({force:true});
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"row:Actor.v2:drawerTarget","focus restores on real .hbs markup");

  drawer.element.querySelector('[data-action="drawerNextMover"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  drawer.element.querySelector('[data-drawer-focus-key="row:Actor.v2:drawerTarget"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  drawer.element.querySelector('[data-action="drawerResolveBlocker"]').dispatchEvent(new MiniEvent("click",{bubbles:true,button:0}));
  const details=drawer.element.querySelector("[data-drawer-blocker-details]");
  details.open=true;
  details.dispatchEvent(new MiniEvent("toggle",{bubbles:false}));
  assert.deepEqual(focused.map(f=>[f.uuid,f.source]),[["Actor.v1","drawerNextMover"]]);
  assert.deepEqual(targeted.map(t=>t.uuid),["Actor.v2"]);
  assert.deepEqual(resolved.map(r=>[r.blockerId,r.action]),[["b1","openMove"]]);
  assert.deepEqual(toggled,[true]);

  await drawer.close({animate:false});
});

test("placeDrawerElement handles missing desktop/narrow containers gracefully",()=>{
  const doc=new MiniDocument();
  const el=doc.createElement("div");
  const placed=placeDrawerElement(el,{mode:"narrow",doc});
  assert.equal(placed.container,doc.body);
  assert.equal(el.parentElement,doc.body);
  // Desktop flex styles are cleared when narrow mode falls back to doc.body.
  el.style.order="99";el.style.flex="1";el.style.minWidth="0";
  placeDrawerElement(el,{mode:"narrow",doc});
  assert.deepEqual([el.style.order,el.style.flex,el.style.minWidth],["","",""]);
});

test("review regressions: world-actor selection fallback, inactive hidden gating, and non-row focus fallback",async()=>{
  // 1. World actor row with tokenUuid: "" matches via actorUuid when tokenUuid is also supplied,
  // while distinct tokenUuid rows preserve strict tokenUuid precedence.
  const state={active:true,id:"enc-sel",turn:1,phase:1,participants:["Actor.world","Actor.linked"]};
  const worldRow=makeVehicle("Actor.world","World Car",30,{hidden:false,tokenUuid:""});
  const linkedRow=makeVehicle("Actor.linked","Linked Car",20,{hidden:false,tokenUuid:"Scene.s.Token.second"});
  const selCtx=buildParticipantDrawerContext({
    state,
    participants:[worldRow,linkedRow],
    viewerIsGM:false,
    activeTokenUuid:"Scene.s.Token.world-tok",
    activeActorUuid:"Actor.world",
    targetedTokenUuid:"Scene.s.Token.first",
    targetedActorUuid:"Actor.linked"
  });
  const wOut=selCtx.rows.find(r=>r.uuid==="Actor.world");
  const lOut=selCtx.rows.find(r=>r.uuid==="Actor.linked");
  assert.equal(wOut.isActive,true,"undecorated world actor falls back to activeActorUuid");
  assert.equal(wOut.isTargeted,false);
  assert.equal(lOut.isActive,false);
  assert.equal(lOut.isTargeted,false,"distinct tokenUuid overrides shared actorUuid");

  // 2. Inactive encounters (state null or active: false) suppress hidden notice and blockers.
  for(const inactive of [null,{active:false,id:"idle",turn:1,phase:1,participants:["Actor.h"]}]) {
    const idleCtx=buildParticipantDrawerContext({
      state:inactive,
      participants:[makeVehicle("Actor.h","Ghost",40,{hidden:true})],
      blockers:[{id:"b-hidden",summary:"Ghost owes movement.",hidden:true}],
      viewerIsGM:false
    });
    assert.equal(idleCtx.showHiddenNotice,false);
    assert.equal(idleCtx.hiddenNotice,"");
    assert.equal(idleCtx.blocker.summary,"No active encounter.");
  }

  // 3. Moving focus from a participant row to drawerResolveBlocker clears stale participant UUID,
  // so removing that blocker falls back to drawerNextMover rather than the old row; and when no
  // rows/nextMover/resolveBlocker remain, fallback lands on [data-drawer-focus-key="drawerToggleBlocker"].
  const env=buildWorkbenchDom();
  let phaseBlockers=[
    {id:"b1",summary:"Fix jam",actionable:true,action:"fixJam",actionLabel:"Fix jam"},
    {id:"b2",summary:"Secondary note"}
  ];
  let rows=[makeVehicle("Actor.v1","Lead",40,{hidden:false})];
  let encState={active:true,id:"enc-foc",turn:1,phase:1,participants:["Actor.v1"]};
  const drawer=new ParticipantDrawerApp({
    document:env.doc,
    openerButton:env.openerBtn,
    getData:()=>({state:encState,participants:rows,blockers:phaseBlockers,viewerIsGM:false})
  });
  await drawer.render({force:true});
  const rowBtn=drawer.element.querySelector('[data-drawer-focus-key="row:Actor.v1:drawerTarget"]');
  rowBtn.focus();
  rowBtn.dispatchEvent(new MiniEvent("focusin",{bubbles:true}));
  const resolveBtn=drawer.element.querySelector('[data-drawer-focus-key="drawerResolveBlocker"]');
  resolveBtn.focus();
  resolveBtn.dispatchEvent(new MiniEvent("focusin",{bubbles:true}));
  phaseBlockers=[{id:"b2",summary:"Secondary note"}];
  await drawer.render({force:true});
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"drawerNextMover","non-row focus clears stale participant fallback");

  // Disable nextMover by removing owed rows while retaining expandable blocker details.
  rows=[];
  encState={active:true,id:"enc-foc",turn:1,phase:1,participants:[]};
  phaseBlockers=[{id:"b1",summary:"Note 1"},{id:"b2",summary:"Note 2"}];
  drawer.element.querySelector('[data-drawer-focus-key="drawerNextMover"]').focus();
  await drawer.render({force:true});
  assert.equal(env.doc.activeElement?.getAttribute("data-drawer-focus-key"),"drawerToggleBlocker","fallback lands on summary focus key");
  await drawer.close({animate:false});
});

test("Codex PR #877 regressions: hidden movement dependencies use movesBefore predicates and desktop .ba-drawer-part constrains .ba-drawer-list scrolling",async()=>{
  // 1. Precomputed GM obligations (with participants AND obligations-only): equal-speed unrecorded reflexes
  // never mark visible car as waiting merely because a hidden mover sorts earlier.
  const state={active:true,id:"enc-ord",turn:1,phase:1,participants:["Actor.h40","Actor.v40"]};
  const h40=makeVehicle("Actor.h40","Hidden Twin",40,{hidden:true});
  const v40=makeVehicle("Actor.v40","Visible Twin",40,{hidden:false});
  const eqObligations={
    movers:[
      {uuid:"Actor.h40",tokenUuid:"Scene.s.Token.h40",name:"Hidden Twin",onFoot:false,hidden:true,speed:40,allowance:1,spent:0,remaining:1,reflexes:"unrecorded",held:false,waitsFor:[],waitsForHidden:false},
      {uuid:"Actor.v40",tokenUuid:"Scene.s.Token.v40",name:"Visible Twin",onFoot:false,hidden:false,speed:40,allowance:1,spent:0,remaining:1,reflexes:"unrecorded",held:false,waitsFor:[],waitsForHidden:false}
    ],
    hiddenBlocking:true
  };
  const directEq=buildParticipantDrawerContext({state,participants:[h40,v40],viewerIsGM:false});
  for(const list of [[h40,v40],[]]) {
    const ctx=buildParticipantDrawerContext({state,participants:list,obligations:eqObligations,viewerIsGM:false});
    assert.equal(ctx.rows[0].waitsForHidden,false,"equal speed unrecorded reflexes do not wait on hidden mover");
    assert.equal(ctx.nextOwedMover?.uuid,"Actor.v40");
    assert.equal(ctx.nextOwedMover?.uuid,directEq.nextOwedMover?.uuid);
  }

  // Faster hidden mover and higher non-held reflexes block visible mover; held higher reflexes do not.
  const cases=[
    [{speed:60,reflexes:"unrecorded",held:false},{speed:40,reflexes:"unrecorded",held:false},true,null],
    [{speed:40,reflexes:9,held:false},{speed:40,reflexes:3,held:false},true,null],
    [{speed:40,reflexes:9,held:true},{speed:40,reflexes:3,held:false},false,"Actor.v40"]
  ];
  for(const [hOrd,vOrd,expectWait,expectNext] of cases) {
    const ob={
      movers:[
        {uuid:"Actor.h40",tokenUuid:"Scene.s.Token.h40",name:"Hidden",onFoot:false,hidden:true,allowance:1,spent:0,remaining:1,waitsFor:[],waitsForHidden:false,...hOrd},
        {uuid:"Actor.v40",tokenUuid:"Scene.s.Token.v40",name:"Visible",onFoot:false,hidden:false,allowance:1,spent:0,remaining:1,waitsFor:[],waitsForHidden:false,...vOrd}
      ],
      hiddenBlocking:true
    };
    const ctx=buildParticipantDrawerContext({state,participants:[],obligations:ob,viewerIsGM:false});
    assert.equal(ctx.rows[0].waitsForHidden,expectWait);
    assert.equal(ctx.nextOwedMover?.uuid??null,expectNext);
  }
  // Falsy empty UUIDs do not collide; mixed hidden flags across participants + obligations redact both.
  const emptyUuidCtx=buildParticipantDrawerContext({
    state:{active:true,id:"enc-falsy",turn:1,phase:1,participants:[]},
    participants:[makeVehicle("","Hidden Blank",40,{hidden:true}),makeVehicle("","Visible Blank",20,{hidden:false})],
    viewerIsGM:false
  });
  assert.deepEqual(emptyUuidCtx.rows.map(r=>r.name),["Visible Blank"]);
  const mixedCtx=buildParticipantDrawerContext({
    state:{active:true,id:"enc-mix",turn:1,phase:1,participants:["Actor.a","Actor.b","Actor.c"]},
    participants:[makeVehicle("Actor.a","Hidden In List",50,{hidden:true}),makeVehicle("Actor.b","Hidden In Ob",40,{hidden:false}),makeVehicle("Actor.c","Visible C",20,{hidden:false})],
    obligations:{movers:[{uuid:"Actor.b",name:"Hidden In Ob",hidden:true,speed:40,allowance:1,spent:0,remaining:1}]},
    viewerIsGM:false
  });
  assert.deepEqual(mixedCtx.rows.map(r=>r.name),["Visible C"]);
  // Prototype getters (Foundry Actor.uuid/id/token) survive obligations-only hidden overlay for GM & non-GM.
  class ProtoActor {
    constructor(name,speed,system){this.name=name;this.type="vehicle";this.system=system;}
    get id(){return "proto1";}
    get uuid(){return "Actor.proto1";}
    get token(){return {uuid:"Scene.s.Token.proto1"};}
  }
  const protoActor=new ProtoActor("Proto Hidden",40,{speed:40,destroyed:false,turnState:{phase:"enc-proto:1:1",spent:0,maneuvered:false}});
  assert.equal(Object.hasOwn(protoActor,"uuid"),false);
  const protoInput={
    state:{active:true,id:"enc-proto",turn:1,phase:1,participants:["Actor.a","Actor.proto1","Actor.c"]},
    participants:[makeVehicle("Actor.a","Hidden A",50,{hidden:true}),protoActor,makeVehicle("Actor.c","Visible C",20,{hidden:false})],
    obligations:{movers:[{uuid:"Actor.proto1",name:"Proto Hidden",hidden:true,speed:40,allowance:1,spent:0,remaining:1}]},
    blockers:[{id:"b-proto",summary:"Blocked on Scene.s.Token.proto1"}],
    activeTokenUuid:"Scene.s.Token.proto1",
    targetedTokenUuid:"Scene.s.Token.proto1"
  };
  const gmProto=buildParticipantDrawerContext({...protoInput,viewerIsGM:true});
  const gmProtoRow=gmProto.rows.find(r=>r.uuid==="Actor.proto1");
  assert.ok(gmProtoRow,"GM row preserves prototype uuid getter");
  assert.deepEqual([gmProtoRow.tokenUuid,gmProtoRow.isActive,gmProtoRow.isTargeted,gmProtoRow.hidden],["Scene.s.Token.proto1",true,true,true]);
  assert.match(gmProtoRow.statusLabel,/^Hidden · /);
  const playerProto=buildParticipantDrawerContext({...protoInput,viewerIsGM:false});
  assert.deepEqual(playerProto.rows.map(r=>r.name),["Visible C"]);
  assert.equal(playerProto.showHiddenNotice,true);
  assert.equal(playerProto.blocker.items.length,0,"blocker referencing proto token UUID is redacted");

  // 2. CSS contract and live Chromium check: desktop .ba-drawer-part constrains .ba-drawer-list so it scrolls.
  const css=readFileSync(new URL("../styles/tactical-bar.css",import.meta.url),"utf8");
  const tokensCss=readFileSync(new URL("../styles/tokens.css",import.meta.url),"utf8");
  const hbs=readFileSync(new URL("../templates/participant-drawer.hbs",import.meta.url),"utf8");
  assert.match(css,/\.ballistic-asphalt\s+\.ba-drawer-part\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*min-height:\s*0;[^}]*overflow:\s*hidden auto;/);
  assert.match(css,/body\.ba-bar-docked\s+\[data-ba-dock-panel\]\s+\.ba-drawer-part\s*\{\s*overflow:\s*visible;\s*\}/);

  const many=Array.from({length:20},(_,i)=>makeVehicle(`Actor.r${i+1}`,`Car ${i+1}`,60-i*2.5,{hidden:false}));
  const drawerCtx=buildParticipantDrawerContext({
    state:{active:true,id:"enc-scroll",turn:1,phase:1,participants:many.map(a=>a.uuid)},
    participants:many,
    viewerIsGM:false
  });
  const htmlBody=renderProductionHbs(hbs,drawerCtx);
  const exe=findBrowser();
  assert.ok(exe,"Chromium browser available for drawer scroll verification");
  const browser=await launch(exe);
  try {
    await browser.send("Emulation.setDeviceMetricsOverride",{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await browser.load(`<!doctype html><html><head><style>${tokensCss}\n${css}</style></head><body class="theme-dark"><div id="interface" style="position:fixed;inset:0;display:flex;flex-direction:column;"><div id="ui-right-column-1" style="position:fixed;right:0;top:0;bottom:0;width:300px;display:flex;flex-direction:column;"><div id="ba-participant-drawer" class="ballistic-asphalt ba-participant-drawer" data-ba-app-root>${htmlBody}</div></div></div></body></html>`);
    const m=await browser.evaluate(`(()=>{
      const drawer=document.getElementById("ba-participant-drawer").getBoundingClientRect();
      const header=document.querySelector(".ba-drawer-header").getBoundingClientRect();
      const blocker=document.querySelector(".ba-drawer-blocker").getBoundingClientRect();
      const list=document.querySelector(".ba-drawer-list");
      return {
        listClientHeight:list.clientHeight,
        listScrollHeight:list.scrollHeight,
        headerBottom:header.bottom,
        blockerBottom:blocker.bottom,
        drawerBottom:drawer.bottom
      };
    })()`);
    assert.ok(m.listClientHeight>0,`list clientHeight ${m.listClientHeight} > 0`);
    assert.ok(m.listScrollHeight>m.listClientHeight,`list scrolls (${m.listScrollHeight} > ${m.listClientHeight})`);
    assert.ok(m.headerBottom<=m.drawerBottom+1,"header stays within drawer bounds");
    assert.ok(m.blockerBottom<=m.drawerBottom+1,"blocker stays within drawer bounds");
  } finally {
    await browser.close();
  }
});
