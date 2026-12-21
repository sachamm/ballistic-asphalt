// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";

class BaseSheet {
  constructor(){this.rendered=true;this.isEditable=false;}
  async close(){this.rendered=false;return this;}
}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}}};
const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
const {resetGameplay,driver,vehicle,token,command,scene}=await import("./support/gameplay-fixture.mjs");
const {registerGameplay}=await import("../module/services/gameplay.mjs");

test("open vehicle sheets re-render when the assigned driver's update changes a movement explanation",async()=>{
  resetGameplay();
  const pilot=driver("Pilot"),stranger=driver("Stranger"),car=vehicle("Car",pilot);game.actors.push(pilot,stranger,car);car.system.speed=10;
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  token(car,0,400,0);canvas.scene=scene;await command("start");
  const registered=new Map(),removed=[];let sequence=0,renders=0;
  globalThis.Hooks={on:(event,callback)=>{const id=++sequence;registered.set(id,{event,callback});return id;},off:(event,id)=>{removed.push({event,id});registered.delete(id);}};
  const fire=async actor=>{for(const row of registered.values())if(row.event==="updateActor")row.callback(actor,{});await Promise.resolve();await Promise.resolve();};
  const sheet=new BallisticActorSheet();sheet.document=car;sheet.render=()=>{renders++;};
  assert.equal(sheet._movementAvailabilityView().speedUnavailable,"","a ready driver needs no explanation");
  for(let i=0;i<5;i++)sheet._bindMovementAvailability();
  assert.equal(registered.size,1,"one hook across renders");

  stranger.system.health.value=0;await fire(stranger);assert.equal(renders,0,"other actors are ignored");
  await fire(pilot);assert.equal(renders,0,"an unchanged driver does not re-render");
  pilot.system.health.value=0;await fire(pilot);
  assert.equal(renders,1,"incapacitation re-renders");assert.match(sheet._movementAvailabilityView().speedUnavailable,/cannot act/);
  await fire(pilot);await fire(pilot);assert.equal(renders,1,"repeated identical updates do not re-render");
  pilot.system.health.value=3;await fire(pilot);
  assert.equal(renders,2,"recovery re-renders");assert.equal(sheet._movementAvailabilityView().speedUnavailable,"");

  await sheet.close();
  assert.equal(registered.size,0);assert.deepEqual(removed,[{event:"updateActor",id:1}]);
  pilot.system.health.value=0;await fire(pilot);assert.equal(renders,2,"a closed sheet stays closed");
});

test("item and non-vehicle sheets do not bind the driver refresh",()=>{
  resetGameplay();
  let bound=0;globalThis.Hooks={on:()=>++bound,off:()=>{}};
  const sheet=new BallisticActorSheet();sheet.document=driver("Walker");sheet._bindMovementAvailability();
  assert.equal(bound,0);assert.deepEqual(sheet._movementAvailabilityView(),{});
});

test("malformed crew data yields no driver without throwing during render or a driver update",async()=>{
  resetGameplay();
  const pilot=driver("Pilot"),car=vehicle("Car",pilot);game.actors.push(pilot,car);
  await car.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  token(car,0,400,0);canvas.scene=scene;await command("start");
  const registered=[];let renders=0;globalThis.Hooks={on:(event,callback)=>{registered.push(callback);return registered.length;},off:()=>{}};
  const sheet=new BallisticActorSheet();sheet.document=car;sheet.render=()=>{renders++;};sheet._bindMovementAvailability();
  for(const crew of [null,undefined,{role:"driver",actorId:pilot.id},[null],[undefined,{role:"driver"}],[{role:"driver",actorId:null}]]) {
    car.system.crew=crew;
    assert.equal(sheet._assignedDriver(),null,JSON.stringify(crew));
    assert.doesNotThrow(()=>sheet._movementAvailabilityView());
    await assert.doesNotReject(async()=>{for(const callback of registered)callback(pilot,{});await Promise.resolve();});
  }
  car.system.crew=[null,{role:"driver",actorId:pilot.id}];
  assert.equal(sheet._assignedDriver(),pilot,"a valid driver after a null entry is still found");
});

test("another participant's movement updates an open sheet's speed explanation through the encounter refresh",async()=>{
  resetGameplay();
  const pilot=driver("Pilot"),car=vehicle("Car",pilot),rivalPilot=driver("Rival pilot"),rival=vehicle("Rival",rivalPilot);
  game.actors.push(pilot,car,rivalPilot,rival);car.system.speed=10;rival.system.speed=20;
  for(const vehicleRecord of [car,rival])await vehicleRecord.createEmbeddedDocuments("Item",[{name:"Power unit",type:"component",system:{kind:"plant",durability:{value:10,max:10}}}]);
  const own=token(car,0,400,0),other=token(rival,800,800,0);canvas.scene=scene;game.items=[];
  globalThis.Hooks={on:()=>0,off:()=>{}};
  // Foundry calls a world setting's onChange after it is stored.
  let onChange;game.settings.register=(scope,key,config)=>{if(key==="encounter")onChange=config.onChange;};registerGameplay();
  const store=game.settings.set;game.settings.set=async(...args)=>{await store(...args);onChange?.();};
  await command("start");
  const sheet=new BallisticActorSheet();let renders=0;sheet.document=car;sheet.render=()=>{renders++;sheet._movementAvailabilityView();};car.apps={sheet};
  assert.equal(sheet._movementAvailabilityView().speedUnavailable,"");
  const before=structuredClone({car:car.system,pilot:pilot.system}),rendersBefore=renders;
  await command("move",rival,{tokenUuid:other.uuid,kind:"straight",distance:1});
  assert.equal(game.settings.get("ballistic-asphalt","encounter").movementStarted,true);assert.deepEqual({car:car.system,pilot:pilot.system},before,"no local vehicle or driver update");
  assert.ok(renders>rendersBefore,"the encounter update re-rendered the open sheet");
  const started=sheet._movementAvailabilityView();
  assert.equal(started.speedUnavailable,"Change speed before movement starts in this phase. Change speed at the start of a phase, before any counter moves.");
  await assert.rejects(command("speed",car,{speed:15}),/Change speed before movement starts in this phase\./);
  await command("move",car,{tokenUuid:own.uuid,kind:"straight",distance:1});
  const rendersBeforeNext=renders;await command("next");
  assert.ok(renders>rendersBeforeNext,"the next phase re-rendered the open sheet");
  assert.equal(game.settings.get("ballistic-asphalt","encounter").movementStarted,false);assert.equal(sheet._movementAvailabilityView().speedUnavailable,"","the explanation clears at the next phase");
});
