// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,scene,saved,driver,vehicle,token,command,phases,owner,observer} from "./support/gameplay-fixture.mjs";
import {execute,phaseKey,encounter,designFor} from "../module/services/gameplay.mjs";
import {serviceBlocker} from "../module/rules/service-readiness.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {alarmResponses,motorRunning} from "../module/rules/anti-theft.mjs";

beforeEach(resetGameplay);
const add=async(car,preset)=>{await command("preset",car,{preset});return car.items.at(-1);};
async function setup({charges=["smokeDischarger"],outside=true,start=true,running=false}={}) {
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);
  const person=driver("Driver"),car=vehicle("Parked car",person);
  game.actors.push(person,car);
  const counter=token(car,400,400,0);
  if(outside)person.system.pedestrian={pace:"stationary"};
  const foot=outside?token(person,375,425,0):null;
  canvas.scene=scene;
  const unit=await add(car,"antiTheft"),weapons=[];
  for(const preset of charges) {
    const item=await add(car,preset);
    item.system.mount=weapons.length?"right":"left";
    weapons.push(item);
  }
  const connect=(members=weapons.map(item=>item.id),itemId=unit.id)=>command("configureAntiTheft",car,{itemId,members});
  const arm=(armed,itemId=unit.id)=>command("switchAntiTheft",car,{itemId,armed});
  const enter=(action="door",extra={})=>command(action,person,{targetUuid:counter.uuid,side:"left",open:true,harness:false,...extra});
  const trigger=(event="entry")=>command("intrusion",car,{event});
  if(start) {
    await connect();await command("build",car);await arm(true);await command("start");
    car.system.ignition={running};
    if(foot)Object.assign(foot,{x:375,y:425});
  }
  return {person,car,counter,foot,unit,weapons,connect,arm,enter,trigger};
}

test("the p. 87 controller must be connected to installed dischargers before building or arming",async()=>{
  const {car,unit,weapons:[charge],connect,arm}=await setup({start:false});
  assert.deepEqual(equipmentGateFor("antiTheft").readyActions,["antiTheft"]);
  assert.deepEqual([unit.system.cost,unit.system.weight,unit.system.spaces],[1000,0,0]);
  const gun=await add(car,"gun");
  for(const members of [[],null,["gone"],[gun.id],[charge.id,charge.id]])await assert.rejects(connect(members),/discharger/);
  await assert.rejects(command("build",car),/discharger/);
  await assert.rejects(arm(true),/discharger/);
  unit.system.onSidecar=true;
  assert.ok(designFor(car).errors.some(message=>message.includes("main vehicle")));
  unit.system.onSidecar=false;
  charge.system.location="cargo";
  assert.ok(designFor(car).errors.some(message=>message.includes("installed discharger")));
  await assert.rejects(connect(),/discharger/);
  charge.system.location="equipment";
  await connect();await arm(true);
  await assert.rejects(connect(),/Switch off/);
  await arm(false);
  assert.equal(unit.system.antiTheftArmed,false);
});

test("opening a door from outside fires each connected charge once and preserves the boarding clock",async()=>{
  const {car,person,weapons,enter,trigger}=await setup({charges:["smokeDischarger","oilDischarger"]});
  const report=await enter();
  assert.match(report,/anti-theft response/);
  assert.equal(person.system.boarding.at,5);
  assert.equal(scene.drawings.length,2);
  assert.deepEqual(weapons.map(item=>item.system.ammunition.value),[0,0]);
  assert.match(await trigger("dismantle"),/no live discharger/);
  await phases(5);
  assert.equal(car.system.doors.left,true);
});

test("a closed door refuses boarding before the signal, an open door allows a burst at phase end",async()=>{
  const {car,person,weapons:[charge],enter}=await setup({charges:["dartDischarger"]});
  await assert.rejects(enter("board"),/Open the door/);
  assert.equal(charge.system.ammunition.value,1);
  car.system.doors={left:true};
  const report=await enter("board");
  assert.match(report,/anti-theft response/);
  assert.equal(charge.system.ammunition.value,0);
  assert.equal(saved.grenades.filter(item=>item.charge===charge.id).length,1);
  await command("next");
  assert.ok(person.system.health.value<3);
});

test("a key holder can disarm before boarding, and opening from inside never trips the system",async()=>{
  for(const outside of [true,false]) {
    resetGameplay();
    const {weapons:[charge],enter,arm}=await setup({outside});
    if(outside)await arm(false);
    assert.doesNotMatch(await enter(),/anti-theft response/);
    assert.equal(charge.system.ammunition.value,1);
  }
});

test("the motor suspends a set alarm until stopped, even when the car is stationary",async()=>{
  const {car,person,unit,weapons:[charge],trigger,enter}=await setup({outside:false,running:true});
  assert.equal(motorRunning(car.system,car.items.contents),true);
  assert.match(await trigger("pry"),/no anti-theft response/);
  assert.equal(unit.system.antiTheftArmed,true);
  assert.equal(charge.system.ammunition.value,1);
  await enter("stopVehicle");
  const prior=person.system.lastFired;
  assert.match(await trigger("dismantle"),/anti-theft response/);
  assert.equal(person.system.lastFired,prior);
  assert.equal(charge.system.ammunition.value,0);
});

test("a missing or broken charge does not suppress another, and shared wiring cannot fire twice",async()=>{
  const {car,unit,weapons,connect,arm,trigger}=await setup({start:false,charges:["oilDischarger","smokeDischarger"]});
  const second=await add(car,"antiTheft");
  await connect();await connect([weapons[1].id],second.id);
  await command("build",car);await arm(true);await arm(true,second.id);await command("start");
  car.system.ignition={running:false};
  weapons[0].system.durability.value=0;
  assert.deepEqual(alarmResponses(car.system,car.items.contents),[weapons[1]]);
  unit.system.durability.value=0;second.system.durability.value=0;
  assert.match(await trigger(),/no anti-theft response/);
  second.system.durability.value=1;
  await trigger("pry");
  assert.equal(scene.drawings.length,1);
});

test("only the GM can record a separate intrusion and stale or unowned controls fail",async()=>{
  const {car,unit,weapons:[charge],connect,trigger}=await setup();
  const act=(action,user,extra={})=>execute({actorUuid:car.uuid,action,payload:{phase:phaseKey(encounter()),itemId:unit.id,armed:false,event:"pry",...extra}},user);
  await assert.rejects(connect(),/between encounters/);
  await assert.rejects(act("intrusion",owner),/GM/);
  await assert.rejects(act("switchAntiTheft",observer),/own/);
  await assert.rejects(act("switchAntiTheft",owner,{phase:"old"}),/current encounter/);
  await assert.rejects(trigger("other"),/intrusion/);
  assert.equal(charge.system.ammunition.value,1);
  await act("switchAntiTheft",owner);
  assert.equal(unit.system.antiTheftArmed,false);
});

test("without the key a Very Hard attempt charges time on failure and success, with salvage protected",async()=>{
  const {car,unit,person,weapons:[charge],connect,arm}=await setup({start:false});
  await connect();await command("build",car);await arm(true);
  car.system.ignition={running:false};
  const work=(operation,target)=>command("service",car,{operation,target,person:person.id,tools:"basic"});
  const attempt=()=>work("disarmAntiTheft",unit.id);
  await assert.rejects(work("salvage",charge.id),/disarm the anti-theft/);
  await assert.rejects(work("replaceAllArmor",""),/disarm the anti-theft/);
  person.system.mechanic=0;
  await assert.rejects(attempt(),/cannot be attempted/);
  person.system.mechanic=3;
  const before=car.system.service?.minutes??0;
  assert.match(await attempt(),/still armed.*6 against 11/);
  assert.equal(unit.system.antiTheftArmed,true);
  assert.equal(car.system.service.minutes,before+30);
  const Base=Roll;
  globalThis.Roll=class extends Base{async evaluate(){await super.evaluate();this.total=11;return this;}};
  try{assert.match(await attempt(),/disarmed/);}finally{globalThis.Roll=Base;}
  assert.equal(unit.system.antiTheftArmed,false);
  assert.equal(car.system.service.minutes,before+60);
  assert.deepEqual(car.system.service.log.slice(-2).map(entry=>entry.success),[false,true]);
  assert.equal(charge.system.ammunition.value,1);
  await assert.rejects(attempt(),/Choose an armed/);
});

test("a cancelled switch leaves the system armed and a cancelled discharge never claims a field",async()=>{
  const {unit,car,weapons:[charge],arm,trigger}=await setup();
  unit.update=async()=>undefined;
  await assert.rejects(arm(false),/not confirmed/);
  assert.equal(unit.system.antiTheftArmed,true);
  const update=car.update.bind(car);
  car.update=patch=>patch.items?undefined:update(patch);
  assert.match(await trigger(),/GM to check/);
  assert.equal(charge.system.ammunition.value,1);
  assert.equal(scene.drawings.length,0);
});

test("a dead power plant cannot suppress an armed controller",async()=>{
  const {car,trigger,weapons:[charge]}=await setup({running:true});
  car.items.find(item=>item.system.kind==="plant").system.durability.value=0;
  assert.match(await trigger(),/anti-theft response/);
  assert.equal(charge.system.ammunition.value,0);
});

test("the sheet wires only the checked discharger and sends the selected service mechanic",async t=>{
  const {unit,car,person,weapons:[charge]}=await setup({start:false});
  const applications=foundry.applications;
  t.after(()=>{foundry.applications=applications;});
  class Sheet {}
  foundry.applications={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:Sheet,ItemSheetV2:Sheet}};
  const {BallisticActorSheet}=await import("../module/sheets/record-sheet.mjs");
  const sheet={_command:(action,payload)=>command(action,car,payload),
    _input:key=>({mechanic:person.id,serviceTools:"basic"})[key]};
  const row={querySelectorAll:selector=>selector==="[data-alarm-charge]:checked"?[{value:charge.id}]:[]};
  const target={dataset:{itemId:unit.id,arm:"true"},closest:selector=>selector==="[data-anti-theft]"?row:null};
  const press=action=>BallisticActorSheet.DEFAULT_OPTIONS.actions[action].call(sheet,{},target);
  await press("configureAntiTheft");
  await command("build",car);
  await press("switchAntiTheft");
  assert.equal(unit.system.antiTheftArmed,true);
  person.system.mechanic=3;
  await press("disarmAntiTheft");
  assert.equal(car.system.service.log.at(-1).mechanicId,person.id);
});

test("a disabled publication hides the preset and prevents arming but still permits switching off",async()=>{
  const {unit,car,connect,arm}=await setup({start:false});
  await connect();await arm(true);
  const get=game.settings.get;
  game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?false:get(scope,key);
  await arm(false);
  assert.equal(unit.system.antiTheftArmed,false);
  await assert.rejects(arm(true),/does not allow/);
  await assert.rejects(connect(),/does not allow/);
  await assert.rejects(add(car,"antiTheft"),/does not allow/);
});

test("an automatic discharger keeps its schedule without a false GM warning",async()=>{
  const {weapons:[automatic,other],trigger}=await setup({charges:["oilDischarger","smokeDischarger"]});
  automatic.system.automatic=true;
  const report=await trigger();
  assert.match(report,/stays on automatic/);
  assert.doesNotMatch(report,/GM to check/);
  assert.equal(automatic.system.ammunition.value,1);
  assert.equal(other.system.ammunition.value,0);
});

test("a missing charge requires reconnecting the controller before a rebuild",async()=>{
  const {car,weapons:[charge],connect}=await setup({start:false});
  await connect();
  await car.deleteEmbeddedDocuments("Item",[charge.id]);
  await assert.rejects(command("build",car),/discharger is missing/);
  const replacement=await add(car,"oilDischarger");
  await connect([replacement.id]);
  await command("build",car);
  assert.equal(car.system.initialized,true);
});

test("a live alarm blocks removal of a spent launcher but allows its paid installation",async()=>{
  const {car,person,connect,arm,weapons:[live,spent]}=await setup({start:false,charges:["smokeDischarger","oilDischarger"]});
  await connect();
  await command("build",car);
  car.system.ignition={running:false};
  car.system.service={funds:500,minutes:0,log:[],salvaged:[],replacements:[]};
  person.system.mechanic=3;
  spent.system.ammunition.value=0;
  const request={operation:"replaceDisposable",target:spent.id,person:person.id,tools:"garage"};
  const replaceLauncher=()=>command("service",car,request);
  const preview=()=>serviceBlocker({...request,vehicle:car,user:owner,active:false,items:car.items.contents,
    system:car.system,mechanic:person,designFor:items=>designFor(car,items)});
  await arm(true);
  const before=structuredClone(car.system.service);
  await assert.rejects(replaceLauncher(),/disarm the anti-theft/);
  assert.match(preview().reason,/disarm the anti-theft/);
  assert.deepEqual(car.system.service,before);
  assert.equal(spent.system.durability.value,1);
  await arm(false);
  assert.equal(preview(),null);
  await replaceLauncher();
  assert.equal(car.system.service.log.at(-1).stage,"remove");
  assert.equal(car.system.service.replacements[0].itemId,spent.id);
  const paid=fundsBalance(car.system.service);
  await arm(true);
  // A pending replacement protects only the installation of that item.
  assert.match(serviceBlocker({...request,target:live.id,vehicle:car,user:owner,active:false,
    items:car.items.contents,system:car.system,mechanic:person}).reason,/disarm the anti-theft/);
  assert.equal(preview(),null);
  await replaceLauncher();
  assert.equal(car.system.service.log.at(-1).stage,"install");
  assert.equal(fundsBalance(car.system.service),paid);
  assert.equal(car.system.service.replacements.length,0);
  assert.equal(spent.system.ammunition.value,1);
  assert.equal(live.system.ammunition.value,1);
});
