// SPDX-License-Identifier: GPL-3.0-only
import {afterEach,test} from "node:test";
import assert from "node:assert/strict";
import {registerTacticalBar} from "../module/sheets/tactical-bar-register.mjs";
import {driverTemplates,shippedTemplates} from "./support/driver-templates.mjs";

const before={game:globalThis.game,ui:globalThis.ui};
afterEach(()=>{globalThis.game=before.game;globalThis.ui=before.ui;});

function setup({isGM=true,active=false,built=true}={}) {
  const events=new Map(),notes=[],keys=new Map(),opened=[];
  const hooks={on(name,run){events.set(name,[...(events.get(name)??[]),run]);return events.size;},off(){}};
  const fire=(name,...args)=>(events.get(name)??[]).map(run=>run(...args));
  const state={active,scene:"s",participants:["Actor.car"]},menus=new Map();
  const game={user:{id:"u",isGM},settings:{registerMenu:(scope,key,data)=>menus.set(key,data)},
    keybindings:{register:(scope,action,data)=>keys.set(action,data)}};
  globalThis.game=game;
  globalThis.ui={notifications:{info:text=>notes.push(text),warn:text=>notes.push(text),error:text=>notes.push(text)}};
  const App={instance:null};
  const bar={rendered:false,element:{hidden:false},ui:{preview:{}},focused:0,drawers:0,
    async render(options){opened.push(options);this.rendered=true;return this;},async close(){this.rendered=false;},
    toggleDrawer(){this.drawers++;},focusBar(){this.focused++;},focusNextMover(){}};
  const api=registerTacticalBar({hooks,App,gameRef:game,state:()=>state,create:()=>App.instance=bar});
  const canvas={scene:{tokens:[{actor:{type:"vehicle",system:{initialized:built}}}]}};
  return {api,bar,fire,state,menus,keys,notes,opened,canvas,game};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test("the GM's launcher opens by itself on a scene with a built vehicle, and stays closed once dismissed",async()=>{
  const f=setup();
  f.fire("canvasReady",f.canvas);await settle();
  assert.equal(f.api.isOpen(),true);
  await f.api.closeBar();
  f.fire("canvasReady",f.canvas);await settle();
  assert.equal(f.api.isOpen(),false,"closing the launcher is remembered");
  await f.api.toggleBar();
  assert.equal(f.api.isOpen(),true);
  const kit=setup({built:false});
  kit.fire("canvasReady",kit.canvas);await settle();
  assert.equal(kit.api.isOpen(),false);
});

test("a player's bar opens when the encounter starts; before that the controls say so and open nothing",async()=>{
  const f=setup({isGM:false});
  f.fire("canvasReady",f.canvas);await settle();
  await f.api.toggleBar();
  const Menu=f.menus.get("tacticalBar").type;
  assert.equal(await new Menu().render(true),null);
  assert.equal(f.opened.length,0);
  assert.equal(f.notes.length,2);
  assert.match(f.notes[0],/when the GM starts an encounter/);
  f.state.active=true;
  f.fire("ballisticAsphaltEncounterChanged",f.state);await settle();
  assert.equal(f.api.isOpen(),true);
  // The bar hides itself for a player when the encounter ends, and is then not shown as open.
  f.bar.element.hidden=true;
  assert.equal(f.api.isOpen(),false);
});

test("the Scene Controls, the settings menu and the keyboard reach the same bar",async()=>{
  const f=setup({active:true}),controls={tokens:{tools:{select:{name:"select",order:0}}}};
  f.fire("getSceneControlButtons",controls);
  assert.equal(controls.tokens.tools.tacticalBar.toggle,true);
  assert.equal(f.menus.get("tacticalBar").restricted,false,"players may open it too");
  assert.equal(f.keys.get("focusTacticalBar").onDown(),false,"a closed bar leaves the key to others");
  await new (f.menus.get("tacticalBar").type)().render(true);
  assert.equal(f.api.isOpen(),true);
  f.keys.get("focusTacticalBar").onDown();f.keys.get("toggleParticipantDrawer").onDown();
  assert.deepEqual([f.bar.focused,f.bar.drawers],[1,1]);
  f.bar.element.hidden=true;
  for(const key of ["focusTacticalBar","toggleParticipantDrawer"])assert.equal(f.keys.get(key).onDown(),false,"a hidden bar leaves the key to others");
  assert.deepEqual([f.bar.focused,f.bar.drawers],[1,1]);
  f.bar.element.hidden=false;
  f.keys.get("toggleTacticalBar").onDown();await settle();
  assert.equal(f.api.isOpen(),false);
});

test("a player's drag of an encounter counter is refused and a saved change drops the drawn preview",async()=>{
  const f=setup({isGM:false,active:true}),token={uuid:"Scene.s.Token.car",parent:{id:"s"},actor:{uuid:"Actor.car"}};
  assert.ok(f.fire("preMoveToken",token,{},{},"u").includes(false));
  assert.ok(f.fire("preUpdateToken",token,{rotation:45},{},"u").includes(false));
  assert.match(f.notes[0],/Use the Tactical Bar/);
  assert.ok(!f.fire("preMoveToken",{...token,actor:{uuid:"Actor.other"}},{},{},"u").includes(false));
  await f.api.openBar();
  f.fire("ballisticAsphaltEncounterChanged",f.state);
  assert.equal(f.bar.ui.preview,null);
});

test("a sheet's button opens the bar, and never closes one that is open",async()=>{
  const f=setup({active:true});
  await f.api.showBar();assert.equal(f.api.isOpen(),true);
  await f.api.showBar();assert.equal(f.api.isOpen(),true);
  const early=setup({isGM:false});
  assert.equal(await early.api.showBar(),null);assert.match(early.notes[0],/when the GM starts an encounter/);

  // Driving is played from the bar: the Driver Hub has its opener, and no live sheet repeats its commands.
  const hub=driverTemplates(),sheets=hub+shippedTemplates().filter(([name])=>/^(?:vehicle-blueprint|item-sheet)/.test(name)).map(([,text])=>text).join("\n");
  assert.match(hub,/<button type="button" data-action="openTacticalBar">/);
  for(const action of ["speed","move","preview","clearPreview","crash","skipMovement","holdMovement","takeControl","collision"])
    assert(!sheets.includes(`data-action="${action}"`),`${action} is played from the bar`);
});
