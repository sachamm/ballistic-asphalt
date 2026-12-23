// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=false;}
  async close(){this.rendered=false;return this;}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}}};
const {BallisticActorSheet,personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");
const {resetGameplay,driver,vehicle,token,command,scene,saved}=await import("./support/gameplay-fixture.mjs");

function hooks() {
  const registered=new Map(),removed=[];let sequence=0;
  globalThis.Hooks={on:(event,callback)=>{const id=++sequence;registered.set(id,{event,callback});return id;},off:(event,id)=>{removed.push({event,id});registered.delete(id);}};
  const fire=async(event,document)=>{for(const row of registered.values())if(row.event===event)row.callback(document,{});await Promise.resolve();await Promise.resolve();};
  return {registered,removed,fire};
}

async function seatedDriver() {
  resetGameplay();
  const pilot=driver("Pilot"),otherPilot=driver("Other pilot"),car=vehicle("Car",pilot),other=vehicle("Other car",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);
  const target=token(car,0,400,0);token(other,800,800,0);canvas.scene=scene;
  await command("build",car);await command("build",other);await command("start");
  const {registered,removed,fire}=hooks();
  let renders=0;const sheet=new BallisticActorSheet();sheet.document=pilot;sheet.render=()=>{renders++;sheet._utilityHelpView();};
  sheet._utilityHelpView();
  return {pilot,car,other,target,sheet,registered,removed,fire,renders:()=>renders,payload:{targetUuid:target.uuid,side:"left"}};
}

test("an open character sheet re-renders when its occupied vehicle is switched off or started",async()=>{
  const f=await seatedDriver();
  assert.match(f.sheet._utilityHelpView().ignition.startUnavailable,/already running/);
  for(let i=0;i<5;i++)f.sheet._bindUtilityHelp();
  assert.deepEqual([...f.registered.values()].map(row=>row.event).sort(),["createItem","deleteItem","updateActor","updateItem"],"one set of hooks across renders");

  await command("stopVehicle",f.pilot,f.payload);await f.fire("updateActor",f.car);
  assert.equal(f.renders(),1,"switching off re-renders");
  assert.equal(f.sheet._utilityHelpView().ignition,null,"starting is now legal");
  await f.fire("updateActor",f.car);assert.equal(f.renders(),1,"an unchanged vehicle does not re-render");

  await command("startVehicle",f.pilot,f.payload);await f.fire("updateActor",f.car);
  assert.equal(f.renders(),2,"starting re-renders");
  assert.match(f.sheet._utilityHelpView().ignition.startUnavailable,/already starting/);

  // A plant item change on the occupied vehicle also refreshes.
  f.car.system.ignition={running:false,operation:{}};await f.fire("updateActor",f.car);
  assert.equal(f.renders(),3);
  const plant=f.car.items.find(item=>item.system.kind==="plant");plant.system.durability.value=0;plant.parent=f.car;
  await f.fire("updateItem",plant);
  assert.equal(f.renders(),4,"a destroyed power unit re-renders");
  assert.match(f.sheet._utilityHelpView().ignition.startUnavailable,/operational power unit/);
});

test("updates to unrelated actors and items do not re-render, and close removes the hooks",async()=>{
  const f=await seatedDriver();f.sheet._bindUtilityHelp();
  f.other.system.ignition={running:false,operation:{}};await f.fire("updateActor",f.other);
  const stray=f.other.items[0];stray.parent=f.other;await f.fire("updateItem",stray);
  await f.fire("updateActor",driver("Walker"));await f.fire("updateActor",undefined);await f.fire("updateItem",{parent:null});
  assert.equal(f.renders(),0,"unrelated vehicles, characters and orphan items are ignored");

  await f.sheet.close();
  assert.equal(f.registered.size,0);assert.equal(f.removed.length,4);
  f.car.system.ignition={running:false,operation:{}};await f.fire("updateActor",f.car);
  assert.equal(f.renders(),0,"a closed sheet stays closed");
});

test("a vehicle that seats the character becomes relevant, and vehicle sheets do not bind the character refresh",async()=>{
  const f=await seatedDriver();
  f.car.system.crew=[];f.sheet._utilityHelpView();f.sheet._bindUtilityHelp();
  assert.equal(f.sheet._utilityHelpView().ignition,null,"no occupied vehicle");
  f.other.system.crew.push({actorId:f.pilot.id,role:"driver"});await f.fire("updateActor",f.other);
  assert.equal(f.renders(),1,"seating the character in a running vehicle re-renders");
  assert.match(f.sheet._utilityHelpView().ignition.startUnavailable,/already running/);
  assert.equal(f.sheet._utilityHelpView().ignition.vehicleName,"Other car");

  let bound=0;globalThis.Hooks={on:()=>++bound,off:()=>{}};
  const vehicleSheet=new BallisticActorSheet();vehicleSheet.document=f.car;vehicleSheet._bindUtilityHelp();
  assert.equal(bound,0);
});

test("removing the character from one of two unrecorded seats refreshes the now-unambiguous ignition explanation",async()=>{
  const f=await seatedDriver();
  f.other.system.crew.push({actorId:f.pilot.id,role:"driver"});
  f.sheet._utilityHelpView();f.sheet._bindUtilityHelp();
  assert.equal(f.sheet._utilityHelpView().ignition,null,"two candidate vehicles and no recorded seat");
  f.other.system.crew=f.other.system.crew.filter(member=>member.actorId!==f.pilot.id);
  await f.fire("updateActor",f.other);
  assert.equal(f.renders(),1,"the crew removal re-renders");
  assert.equal(f.sheet._utilityHelpView().ignition.vehicleName,"Car");
  await f.fire("updateActor",f.other);
  assert.equal(f.renders(),1,"the former candidate is no longer relevant once nothing changes");
});

test("a crash on the occupied vehicle that stops aimed fire refreshes the seated character's grenade explanation (#199 review)",async()=>{
  resetGameplay();
  const wheelman=driver("Wheelman"),gunner=driver("Gunner"),car=vehicle("Grenade car",wheelman);car.system.crew.push({actorId:gunner.id,role:"gunner"});
  for(const person of [wheelman,gunner]){person.system.onFoot=false;person.system.seatedVehicle=car.uuid;}
  game.actors.push(wheelman,gunner,car);token(car,400,400,0);canvas.scene=scene;
  await command("setupPersonal",gunner,{preset:"smokeGrenade"});await command("start");
  const {fire}=hooks();
  let renders=0;const sheet=new BallisticActorSheet();sheet.document=gunner;sheet.render=()=>{renders++;sheet._utilityHelpView();};
  sheet._utilityHelpView();sheet._bindUtilityHelp();
  const grenade=gunner.items.at(-1);
  const throwText=()=>personalEquipmentRows(gunner,{id:sheet.id,state:saved,actors:game.actors}).find(row=>row.id===grenade.id).throwUnavailable;
  assert.equal(throwText(),"","the gunner may throw before the crash");
  car.system.turnState.firePenalty=null;await fire("updateActor",car);
  assert.equal(renders,1,"the crash re-renders the open character sheet");
  assert.equal(throwText(),"The crash prevents aimed fire this turn.");
  await fire("updateActor",car);assert.equal(renders,1,"an unchanged vehicle does not re-render");
});

// A seated gunner in a vehicle this viewer does not own (so no ignition
// explanation), carrying no grenades.
async function seatedGunner(presets) {
  resetGameplay();
  const wheelman=driver("Wheelman"),gunner=driver("Gunner"),car=vehicle("Gear car",wheelman);car.system.crew.push({actorId:gunner.id,role:"gunner"});
  for(const person of [wheelman,gunner]){person.system.onFoot=false;person.system.seatedVehicle=car.uuid;}
  game.actors.push(wheelman,gunner,car);token(car,400,400,0);canvas.scene=scene;
  const items=[];
  for(const preset of presets){await command("setupPersonal",gunner,{preset});const item=gunner.items.at(-1);items.push(item);if(preset==="vest")await command("changeVest",gunner,{itemId:item.id,mode:"worn"});}
  await command("start");car.testUserPermission=()=>false;
  const {fire}=hooks();
  const sheet=new BallisticActorSheet();sheet.document=gunner;let renders=0;sheet.render=()=>{renders++;sheet._utilityHelpView();};
  assert.equal(sheet._utilityHelpView().ignition,null);sheet._bindUtilityHelp();
  const rowOf=item=>personalEquipmentRows(gunner,{id:sheet.id,state:saved,actors:game.actors}).find(row=>row.id===item.id);
  return {car,items,fire,rowOf,renders:()=>renders};
}

test("every occupied-vehicle-dependent explanation feeds the refresh: a personal weapon's (#201 review)",async()=>{
  const f=await seatedGunner(["heavyPistol"]),[pistol]=f.items;
  assert.equal(f.rowOf(pistol).personalFireUnavailable,"");
  f.car.system.destroyed=true;await f.fire("updateActor",f.car);
  assert.equal(f.renders(),1,"destroying the occupied vehicle re-renders the open character sheet");
  assert.equal(f.rowOf(pistol).personalFireUnavailable,"Resolve escape from the destroyed vehicle first.");
  await f.fire("updateActor",f.car);assert.equal(f.renders(),1,"an unchanged vehicle does not re-render");
});

test("every occupied-vehicle-dependent explanation feeds the refresh: gear positions (#201 review)",async()=>{
  const f=await seatedGunner(["vest","gasMask"]),[,mask]=f.items;
  assert.match(f.rowOf(mask).gearHelp[0].text,/This equipment is already in that position\.$/);
  f.car.system.destroyed=true;await f.fire("updateActor",f.car);
  assert.equal(f.renders(),1,"destroying the occupied vehicle re-renders the open character sheet");
  assert.match(f.rowOf(mask).gearHelp[0].text,/Record an available occupied vehicle before using a vest\.$/);
  await f.fire("updateActor",f.car);assert.equal(f.renders(),1,"an unchanged vehicle does not re-render");
});
