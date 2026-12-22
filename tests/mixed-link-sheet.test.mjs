// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 57: a mixed ordinary link fires its weapons and starts its
// deployment mechanisms (p. 58) with one firing action. These tests press the
// sheet's own fire buttons and run the request they send through the GM's
// command path, so the sheet's preflight and the service agree end to end.
// Only the sheet's rendering shell (form inputs, counter pickers, save,
// feedback) is stubbed; the button handler, attack-input checks, target
// detection and the action request are the sheet's own code.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";

class BaseSheet {}
globalThis.foundry={applications:{api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:BaseSheet,ItemSheetV2:BaseSheet}},utils:{}};
const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
// The fixture reassigns its scene and encounter on reset: read them live.
const fixture=await import("./support/gameplay-fixture.mjs");
const {driver,vehicle,token,gun,command,phases,resetGameplay,gm}=fixture;
const {execute}=await import("../module/services/gameplay.mjs");
beforeEach(resetGameplay);

async function setup({guns=1,oil=false,projector=false,turret=false}={}){
 const p=driver("Sheet gunner"),a=vehicle("Sheet car",p),q=driver("Sheet target pilot"),b=vehicle("Sheet target",q);
 p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a,q,b);
 const guards=[];
 for(const side of ["left","right"]){await command("preset",a,{preset:"wheelguard"});const guard=a.items.at(-1);guards.push(guard);await command("configureWheelguard",a,{itemId:guard.id,corner:"front-"+side,plastic:5,metal:0});}
 await command("preset",a,{preset:"guardActuator"});const actuator=a.items.at(-1);await command("configureGuardPair",a,{itemId:actuator.id,members:guards.map(g=>g.id),raised:true});
 const weapons=[];for(let i=0;i<guns;i++){await gun(a);weapons.push(a.items.at(-1));}
 if(projector){await command("preset",a,{preset:"spikeProjector"});weapons.push(a.items.at(-1));}
 let popup=null;if(turret){await command("preset",a,{preset:"popup1"});popup=a.items.at(-1);await command("configureTurret",a,{itemId:popup.id,raised:true});}
 let dropper=null;if(oil){await command("preset",a,{preset:"oil"});dropper=a.items.at(-1);}
 await command("preset",a,{preset:"weaponLink"});const link=a.items.at(-1);
 await command("configureLink",a,{itemId:link.id,members:[...weapons.map(w=>w.id),...(dropper?[dropper.id]:[]),actuator.id,...(popup?[popup.id]:[])]});
 await command("build",a);
 const source=token(a,0,400,0),target=token(b,0,0,180);canvas.scene=fixture.scene;await command("start");
 return {a,p,b,link,weapons,dropper,actuator,popup,guards,source,target};
}

// The sheet as rendered for the vehicle: its form values, the selected source
// counter and the user's map target. Requests are captured, then resolved.
function sheetFor(f,{values={},targeted=true}={}){
 const inputs={firer:f.p.id,facing:"front",targetType:"body",modifier:"10",...values};
 const input=key=>key in inputs?{value:String(inputs[key]),validity:{valid:true,badInput:false},matches:()=>false}:null;
 const sent=[],errors=[];
 globalThis.ChatMessage={create:async data=>{sent.push(data.flags["ballistic-asphalt"].command);return {id:`m${sent.length}`};}};
 ui.notifications.error=message=>errors.push(message);
 const targetToken={document:f.target,actor:f.b,isVisible:true};
 game.user.targets={first:()=>targeted?targetToken:undefined,[Symbol.iterator]:function*(){if(targeted)yield targetToken;}};
 const sheet=Object.assign(Object.create(BallisticActorSheet.prototype),{
  document:f.a,rendered:false,element:{querySelector:selector=>input(/data-input="([^"]+)"/.exec(selector)?.[1])},
  _input:(key,numeric)=>key in inputs?(numeric?Number(inputs[key]):inputs[key]):undefined,
  _sceneTargetState:()=>({ready:true,sceneId:fixture.scene.id,tokens:[targetToken],targeted:targeted?[targetToken]:[],isGM:true,displayModes:{}}),
  _requireSourceCounter:()=>f.source.uuid,
  _refreshActionFeedback(){},_refreshAttackErrors(){},_rememberControls(){},_rememberRecordDrafts(){},_permittedRecordNames:()=>new Set(),
  submit:async()=>{},_presentActionError:()=>false
 });
 // Presses a button on the link row (Fire by default); `raised` is its data-raised.
 const press=async(raised,button="fire")=>{
  await BallisticActorSheet.DEFAULT_OPTIONS.actions[button].call(sheet,{},{dataset:{itemId:f.link.id,...(raised===undefined?{}:{raised:String(raised)})},closest:()=>({querySelector:()=>null})});
  assert.deepEqual(errors,[],"the sheet's preflight sends the request");assert.equal(sent.length,1);
  const {action,actorUuid,payload}=sent[0];
  return execute({action,actorUuid,payload},gm);
 };
 return {sheet,sent,errors,press};
}

test("Fire link and lower mechanisms on the sheet fires the weapon and starts the guards",async()=>{
 const f=await setup(),ammo=f.weapons[0].system.ammunition.value,{sent,press}=sheetFor(f);
 const report=await press(false);
 assert.equal(sent[0].payload.raised,false);assert.equal(sent[0].payload.targetUuid,f.target.uuid);
 assert.match(report,/hit|miss/);assert.match(report,/1 linked mechanism started lowering with this firing action/);
 assert.equal(f.weapons[0].system.ammunition.value,ammo-1);assert.equal(f.p.system.lastFired,`${fixture.saved.id}:1`);
 await phases(5);assert(f.guards.every(guard=>guard.system.guardRaised===false));
});

// Projected spikes are the weapon with a ground effect.
test("Fire link and raise mechanisms on the sheet at a ground point needs no map target",async()=>{
 const f=await setup({guns:0,projector:true});f.actuator.system.guardMembers.forEach(id=>{f.a.items.get(id).system.guardRaised=false;});
 const ammo=f.weapons[0].system.ammunition.value,{sent,press}=sheetFor(f,{targeted:false,values:{targetType:"ground",groundX:"0.5",groundY:"2.5"}});
 const report=await press(true);
 assert.equal(sent[0].payload.targetType,"ground");assert.equal(sent[0].payload.targetUuid,undefined);
 assert.match(report,/1 linked mechanism started raising with this firing action/);
 assert.equal(f.weapons[0].system.ammunition.value,ammo-1);assert.equal(f.actuator.system.guardOperation.raised,true);
});

test("a dropped-only mixed link fires from the sheet with no map target",async()=>{
 const f=await setup({guns:0,oil:true}),ammo=f.dropper.system.ammunition.value,drawings=fixture.scene.drawings.length,{sent,press}=sheetFor(f,{targeted:false});
 const report=await press(false);
 assert.equal(sent[0].payload.targetUuid,undefined);
 assert.match(report,/placed oil field/);assert.match(report,/1 linked mechanism started lowering with this firing action/);
 assert.equal(f.dropper.system.ammunition.value,ammo-1);assert.equal(fixture.scene.drawings.length,drawings+1);
});

test("the sheet still needs a map target for a mixed link's aimed weapon",async()=>{
 const f=await setup(),{sheet,sent,errors}=sheetFor(f,{targeted:false});
 await BallisticActorSheet.DEFAULT_OPTIONS.actions.fire.call(sheet,{},{dataset:{itemId:f.link.id,raised:"false"},closest:()=>({querySelector:()=>null})});
 assert.equal(sent.length,0);assert.deepEqual(errors,["Choose one visible scene target first."]);
});

test("Lower all linked mechanisms on the sheet starts a deployment-only link",async()=>{
 const f=await setup({guns:0,turret:true}),{sent,press}=sheetFor(f,{targeted:false});
 const report=await press(false,"deployEquipmentLink");
 assert.equal(sent[0].action,"deployEquipmentLink");assert.match(report,/linked mechanisms started together/);
 assert.equal(f.actuator.system.guardOperation.raised,false);assert.equal(f.popup.system.turretOperation.raised,false);assert.equal(f.p.system.lastFired,`${fixture.saved.id}:1`);
});

test("Lower all linked mechanisms on a mixed link is refused by the service and spends nothing",async()=>{
 const f=await setup(),{press}=sheetFor(f,{targeted:false});
 await assert.rejects(press(false,"deployEquipmentLink"),/also fires weapons/);
 assert.deepEqual(f.actuator.system.guardOperation,{});assert.equal(f.p.system.lastFired,"");
});
