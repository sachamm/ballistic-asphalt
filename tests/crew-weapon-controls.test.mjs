// SPDX-License-Identifier: GPL-3.0-only
// Issue #36: starting an area sweep, and loading and firing a vehicle grenade
// launcher, worked only by command. These tests hold the sheet's controls and
// their explanations to the services' own behavior.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {areaSweepBlocker,vehicleLauncherBlocker,vehicleLauncherLoadBlocker} from "../module/rules/crew-weapon-readiness.mjs";
import {areaSweepContext,sweepCandidates,sweepTargets,SWEEP_GONE,SWEEP_TOO_FEW} from "../module/sheets/area-sweep-controls.mjs";
import {vehicleLauncherContext} from "../module/sheets/vehicle-launcher.mjs";
import {attackNumberKeys} from "../module/sheets/attack-inputs.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");

async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}
// A car facing two walkers who stand within one inch of each other.
async function fixture({preset="gun",start=true}={}) {
  const crew=driver("Crew"),car=vehicle("Car",crew),walkers=[driver("Walker A"),driver("Walker B")];
  for(const walker of walkers){walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:30,max:30};}
  car.system.service={funds:500,minutes:0,log:[],salvaged:[],replacements:[]};
  game.actors.push(crew,car,...walkers);
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}},structuredClone(PRESETS[preset])]);
  const weapon=car.items.at(-1);
  token(car,0,500,0);const marks=[token(walkers[0],0,200,0),token(walkers[1],30,200,0)];canvas.scene=scene;
  if(preset==="grenadeLauncher")await command("loadGrenadeLauncher",car,{itemId:weapon.id,rounds:["smoke:impact","inert"]});
  if(start)await command("start");
  const view=()=>({weapon,items:car.items.contents,system:car.system,state:saved});
  return {crew,car,walkers,weapon,marks,view,
    sweep:()=>command("areaSweep",car,{itemId:weapon.id,targetUuids:marks.map(mark=>mark.uuid),modifier:10}),
    launch:(extra={})=>command("fireGrenadeLauncher",car,{itemId:weapon.id,x:0.25,y:2,modifier:0,...extra})};
}
const shared=[
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;}],
  ["detached sidecar",f=>{f.weapon.system.onSidecar=true;}],
  ["grouped record",f=>{f.weapon.system.quantity=2;}],
  ["no turret",f=>{f.weapon.system.mount="turret";}],
  ["maneuver",f=>{f.car.system.speed=20;f.car.system.turnState={...f.car.system.turnState,specialAimBlocked:true};}],
  ["crash",f=>{f.car.system.turnState={...f.car.system.turnState,firePenalty:null};}],
  // The services keep a crash's hold until the turn ends or it is cleared, whatever phase it was recorded in.
  ["crash recorded in an earlier phase",f=>{f.car.system.turnState={...f.car.system.turnState,phase:`${saved.id}:0:5`,firePenalty:null};}],
  ["destroyed weapon",f=>{f.weapon.system.durability.value=0;}],
  ["fired this turn",f=>{f.weapon.system.lastFired=`${saved.id}:${saved.turn}`;}]
];

test("sweep explanations are the service's refusals, and a ready weapon has none",async()=>{
  const ready=await fixture();assert.equal(areaSweepBlocker(ready.view()),null);assert.match(await ready.sweep(),/hits/);
  for(const [label,arrange] of [...shared,["automatic fire on",f=>{f.weapon.system.automatic=true;}],["empty",f=>{f.weapon.system.ammunition.value=0;}]]) {
    resetGameplay();const f=await fixture();arrange(f);await sameRefusal(areaSweepBlocker(f.view()),f.sweep,label);
  }
  for(const [label,arrange] of [["no plant",f=>{f.car.items.find(item=>item.system.kind==="plant").system.durability.value=0;}],["flat",f=>{f.car.system.power.value=0;}]]) {
    resetGameplay();const f=await fixture({preset:"laser"});arrange(f);await sameRefusal(areaSweepBlocker(f.view()),f.sweep,label);
  }
});

test("launch explanations are the service's refusals, and a loaded launcher has none",async()=>{
  const ready=await fixture({preset:"grenadeLauncher"});assert.equal(vehicleLauncherBlocker(ready.view()),null);
  assert.match(await ready.launch({fuse:"impact"}),/launched smoke grenade/);
  for(const [label,arrange] of [...shared,["cargo",f=>{f.weapon.system.location="cargo";}],["empty",f=>{f.weapon.system.ammunition.value=0;f.weapon.system.grenadeRounds=[];}],["load out of step",f=>{f.weapon.system.ammunition.value=1;}]]) {
    resetGameplay();const f=await fixture({preset:"grenadeLauncher"});arrange(f);await sameRefusal(vehicleLauncherBlocker(f.view()),f.launch,label);
  }
});

test("loading explanations are the service's refusals, and a listed load is bought from service funds",async()=>{
  for(const [label,arrange] of [["destroyed weapon",f=>{f.weapon.system.durability.value=0;}],["grouped record",f=>{f.weapon.system.quantity=2;}]]) {
    resetGameplay();const f=await fixture({preset:"grenadeLauncher",start:false});arrange(f);
    await sameRefusal(vehicleLauncherLoadBlocker(f.view()),()=>command("loadGrenadeLauncher",f.car,{itemId:f.weapon.id,rounds:["smoke"],paid:true}),label);
  }
  resetGameplay();const f=await fixture({preset:"grenadeLauncher",start:false});assert.equal(vehicleLauncherLoadBlocker(f.view()),null);
  const calls=[],sheet=new BallisticActorSheet();sheet._input=key=>({[`launcherRounds-${f.weapon.id}`]:" smoke, fragmentation:impact ,",[`launcherFeed-${f.weapon.id}`]:""})[key];sheet._command=(...args)=>calls.push(args);
  const actions=BallisticActorSheet.DEFAULT_OPTIONS.actions;
  actions.loadGrenadeLauncher.call(sheet,null,{dataset:{itemId:f.weapon.id,paid:"true"}});
  assert.deepEqual(calls,[["loadGrenadeLauncher",{itemId:f.weapon.id,magazineId:"",paid:true,rounds:["smoke","fragmentation:impact"]}]]);
  const before=fundsBalance(f.car.system.service);await command(calls[0][0],f.car,calls[0][1]);
  assert.deepEqual(f.weapon.system.grenadeRounds.slice(-1),["fragmentation:impact"]);assert.equal(f.weapon.system.ammunition.value,4);assert.ok(fundsBalance(f.car.system.service)<before);
});

test("the launcher row states the load in firing order, the next grenade and the fuse",async()=>{
  const f=await fixture({preset:"grenadeLauncher"}),row=vehicleLauncherContext({sheetId:"s",...f.view(),inEncounter:true});
  assert.equal(row.launcherFeeds[0].rounds,"smoke (impact), inert");assert.equal(row.launcherNext,"smoke (impact)");assert.equal(row.launcherFuse,"impact");assert.equal(row.launcherUnavailable,"");assert.equal(row.launcherSeveral,false);
  assert.deepEqual(vehicleLauncherContext({sheetId:"s",...f.view(),weapon:f.car.items[0]}),{});
  f.weapon.system.ammunition.value=0;f.weapon.system.grenadeRounds=[];
  assert.match(vehicleLauncherContext({sheetId:"s",...f.view(),inEncounter:true}).launcherUnavailable,/Load grenades between encounters/);
});

test("Launch sends the ground point and fuse; a timer is sent and checked only for a timer fuse",()=>{
  const calls=[],sheet=new BallisticActorSheet(),values={firer:"p",groundX:3,groundY:4,modifier:1,grenadeDelay:2};
  sheet._input=key=>values[key];sheet._command=(...args)=>calls.push(args);
  const fire=BallisticActorSheet.DEFAULT_OPTIONS.actions.fireGrenadeLauncher;
  for(const fuse of ["impact","timer"])fire.call(sheet,null,{dataset:{itemId:"w",fuse}});
  assert.deepEqual(calls.map(([action,payload])=>[action,payload]),[["fireGrenadeLauncher",{itemId:"w",person:"p",x:3,y:4,modifier:1,fuse:"impact"}],["fireGrenadeLauncher",{itemId:"w",person:"p",x:3,y:4,modifier:1,fuse:"timer",delay:2}]]);
  assert.deepEqual(attackNumberKeys("fireGrenadeLauncher",{fuse:"impact"}),["groundX","groundY","modifier"]);
  assert.deepEqual(attackNumberKeys("fireGrenadeLauncher",{fuse:"timer"}),["groundX","groundY","modifier","grenadeDelay"]);
  assert.deepEqual(attackNumberKeys("areaSweep",{}),["modifier"]);
});

// The scene as the sheet sees it: one placed token per document in the fixture.
const placed=()=>({ready:true,sceneId:"scene",targeted:[],isGM:false,displayModes:{ALWAYS:50},tokens:[...scene.tokens].map(mark=>({isVisible:mark.isVisible!==false,isOwner:false,actor:mark.actor,
  document:{id:mark.id,uuid:mark.uuid,parent:{id:"scene"},name:mark.actor.name,displayName:50,x:mark.x,y:mark.y}}))});

test("the sweep list offers only visible participants on foot, and refuses too few or departed choices",async()=>{
  const f=await fixture(),[a,b]=f.marks,state=encounter();
  assert.deepEqual(new Set(sweepCandidates(placed(),state).map(row=>row.value)),new Set([a.uuid,b.uuid]),"the car is not offered");
  assert.deepEqual(new Set(sweepTargets([b.uuid,a.uuid],placed(),state)),new Set([a.uuid,b.uuid]));
  assert.throws(()=>sweepTargets([a.uuid],placed(),state),{message:SWEEP_TOO_FEW});
  b.isVisible=false;assert.deepEqual(sweepCandidates(placed(),state).map(row=>row.value),[a.uuid]);
  assert.throws(()=>sweepTargets([a.uuid,b.uuid],placed(),state),{message:SWEEP_GONE});
  b.isVisible=true;assert.equal(sweepCandidates(placed(),{...state,participants:[f.car.uuid]}).length,0);
  const view=areaSweepContext({sheetId:"s",items:f.car.items.contents,system:f.car.system,state,inEncounter:true});
  assert.equal(view.weapons.length,1);assert.equal(view.weapons[0].unavailable,"");
  assert.equal(areaSweepContext({sheetId:"s",items:f.car.items.contents,system:f.car.system,state}),null);
});

// Just enough of a DOM for the checkbox list.
function listDom() {
  const dom={activeElement:null,createElement:tag=>({tag,dataset:{},children:[],append(...nodes){this.children.push(...nodes);},focus(){dom.activeElement=this;}})};
  const list={ownerDocument:dom,rows:[],listeners:{},focus(){dom.activeElement=this;},replaceChildren(...rows){this.rows=rows;},querySelectorAll(){return this.rows.map(row=>row.children[0]);},contains(node){return node===this||this.querySelectorAll().includes(node);},addEventListener(type,run){this.listeners[type]=run;}};
  return {dom,list,empty:{hidden:false}};
}
test("the sheet's list keeps ticks and focus as the scene changes and across a re-render, and sends the ticked counters",async()=>{
  const f=await fixture(),[a,b]=f.marks,sheet=new BallisticActorSheet(),calls=[],errors=[];
  const mount=()=>{const parts=listDom();sheet.element={querySelector:selector=>({"[data-sweep-candidates]":parts.list,"[data-sweep-empty]":parts.empty})[selector]??null,querySelectorAll:()=>parts.list.querySelectorAll()};return parts;};
  sheet._sceneTargetState=placed;sheet._actionControlsWritable=()=>true;sheet._input=key=>key==="firer"?"p":0;sheet._command=(...args)=>calls.push(args);ui.notifications.error=text=>errors.push(text);
  let parts=mount();sheet._bindSweepCandidates({});
  const box=uuid=>parts.list.querySelectorAll().find(input=>input.dataset.sweepCandidate===uuid);
  assert.equal(parts.empty.hidden,true);
  const run=()=>BallisticActorSheet.DEFAULT_OPTIONS.actions.areaSweep.call(sheet,null,{dataset:{itemId:f.weapon.id}});
  box(a.uuid).checked=true;box(a.uuid).focus();parts.list.listeners.change();
  run();assert.deepEqual(errors,[SWEEP_TOO_FEW]);assert.equal(calls.length,0);
  b.isVisible=false;sheet._refreshSweepCandidates();
  assert.equal(parts.list.rows.length,1);assert.equal(box(a.uuid).checked,true);assert.equal(parts.dom.activeElement,box(a.uuid));
  // Another open sheet's box for the same counter keeps the focus.
  const elsewhere={dataset:{sweepCandidate:a.uuid}};parts.dom.activeElement=elsewhere;
  b.isVisible=true;sheet._refreshSweepCandidates();assert.equal(parts.dom.activeElement,elsewhere);box(b.uuid).checked=true;parts.list.listeners.change();
  parts=mount();sheet._bindSweepCandidates({});assert.equal(box(a.uuid).checked&&box(b.uuid).checked,true);
  run();assert.equal(calls[0][0],"areaSweep");assert.deepEqual(new Set(calls[0][1].targetUuids),new Set([a.uuid,b.uuid]));
  assert.match(await command("areaSweep",f.car,{...calls[0][1],person:undefined,modifier:10}),/hits/);
});

test("every new control is a native button described by its explanation, and the launcher has no ordinary Fire",()=>{
  for(const action of ["areaSweep","loadGrenadeLauncher","fireGrenadeLauncher"])assert.match(template,new RegExp(`<button type="button" data-action="${action}"[^>]*aria-describedby=`),action);
  assert.match(template,/\{\{#unless vehicleLauncher\}\}\{\{#if fireUnavailable\}\}/);
  assert.match(template,/<fieldset aria-describedby="\{\{areaSweep\.helpId\}\}"><legend>/);
});
