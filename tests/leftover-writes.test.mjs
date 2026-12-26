// SPDX-License-Identifier: GPL-3.0-only
// The last unchecked writes from the #35 audit: a grenade's field on a repeated detonation, the end of a reload,
// removing equipment, and the refresh after a saved service.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {scene,driver,vehicle,token,gun,command,phases,resetGameplay,saved,gmNotices} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const failure=async promise=>{try{await promise;}catch(error){return error;}assert.fail("the action was reported as done");};
const quiet=async task=>{const warn=console.warn;console.warn=()=>{};try{return await task();}finally{console.warn=warn;}};

test("a grenade that goes off again after an unsaved phase end keeps the field it placed",async()=>{
  const p=driver("Grenadier");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"smokeGrenade"});const item=p.items.at(-1);
  await command("start");await command("throwGrenade",p,{itemId:item.id,x:0.25,y:2.5});
  for(let i=0;i<20&&!scene.drawings.length;i++)await phases(1);
  assert.equal(scene.drawings.length,1);
  // As after a phase end whose encounter save failed: the field exists, and the grenade is still recorded as live.
  const again=structuredClone(saved.grenadeHistory.at(-1));delete again.completedAt;saved.grenades=[again];
  const report=await phases(1);
  assert.match(report,/smoke grenade: its 1-inch field was already placed\./);assert.equal(scene.drawings.length,1);assert.equal(saved.grenades.length,0);
});

async function reloading(preset) {
  const p=driver("Loader");p.system.pedestrian={pace:"stationary"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const weapon=p.items.at(-1);
  await command("setupPersonalClip",p,{itemId:weapon.id});const clip=p.items.at(-1);
  if(preset==="bazooka")weapon.system.ammunition.value=0;else weapon.system.ammunition.value=1;
  await command("start");await command("reloadPersonal",p,{itemId:weapon.id,clipId:clip.id});
  const finish=async()=>{let report="";for(let i=0;i<12&&!/reload/.test(report);i++)report=await phases(1);return report;};
  return {p,weapon,clip,finish};
}

test("a finished reload that cannot be cleared changes nothing and is tried again, so the clips never change places twice",async()=>{
  const f=await reloading("heavyPistol"),update=f.p.update,full=f.clip.system.ammunition.value;
  f.p.update=async()=>undefined;
  assert.match(await f.finish(),/Loader: the end of the reload could not be saved \(the update was refused\); it stays pending and is tried again at the next phase end\./);
  assert.equal(f.weapon.system.ammunition.value,1);assert.equal(f.clip.system.ammunition.value,full);assert.ok(f.p.system.personalOperation.encounter);
  f.p.update=update;
  assert.match(await phases(1),/Loader: reload completed/);
  assert.equal(f.weapon.system.ammunition.value,full);assert.equal(f.clip.system.ammunition.value,1);assert.deepEqual(f.p.system.personalOperation,{});
  // Later phase ends find nothing to finish.
  assert.doesNotMatch(await phases(2),/reload/);assert.equal(f.weapon.system.ammunition.value,full);
});

async function guarded() {
  const m=driver("Mechanic"),car=vehicle("Car",m);m.system.mechanic=3;game.actors.push(m,car);
  car.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  return {m,car};
}

test("equipment whose deletion is refused is not removed, and an actuator's wheelguards are left as they were",async()=>{
  const {car}=await guarded();
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.wheelguard),structuredClone(PRESETS.wheelguard)]);
  const guards=car.items.filter(item=>item.system.kind==="wheelguard");
  await car.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.guardActuator),system:{...structuredClone(PRESETS.guardActuator.system),guardMembers:guards.map(guard=>guard.id)}}]);
  const actuator=car.items.find(item=>item.system.kind==="guardActuator");
  for(const guard of guards)guard.system.guardRaised=false;
  const remove=car.deleteEmbeddedDocuments;
  car.deleteEmbeddedDocuments=async()=>[];
  const error=await failure(command("removeEquipment",car,{itemId:actuator.id}));
  assert.match(error.message,/ could not be removed from Car \(the deletion was refused\); nothing changed\.$/);
  assert.ok(car.items.get(actuator.id));assert.deepEqual([...guards].map(guard=>guard.system.guardRaised),[false,false]);
  // Removed, but the wheelguards cannot be recorded as raised: the removal stands and the report names them.
  car.deleteEmbeddedDocuments=remove;car.updateEmbeddedDocuments=async()=>[];
  const report=await command("removeEquipment",car,{itemId:actuator.id});
  assert.match(report,/ removed from Car\. But its wheel guards could not be recorded as raised \(the update was refused\): the GM raises them\.$/);
  assert.equal(car.items.get(actuator.id),undefined);
});

test("a salvage or repair that is saved reports a failed refresh instead of failing",async()=>{
  const {m,car}=await guarded(),weapon=await gun(car);weapon.system.durability.value=1;
  const gm=gmNotices(),update=car.update;
  // Only the refresh (handling fields, no service record) fails.
  car.update=async function(change,...rest){if(Object.hasOwn(change,"system.equipmentHandling"))throw new Error("secret hook detail");return update.call(this,change,...rest);};
  car.system.equipmentHandling=5;
  const report=await quiet(()=>command("service",car,{operation:"repair",target:weapon.id,person:m.id,tools:"basic"}));
  assert.match(report,/repair succeeded; .* The service is saved, but Car's performance and handling figures could not be refreshed \(the GM has the reason\): the GM checks them\.$/);
  assert.doesNotMatch(report,/secret hook detail/);assert.equal(weapon.system.durability.value,2);assert.equal(car.system.service.log.length,1);
  assert.ok(gm.some(text=>/the refresh after service failed \(secret hook detail\)/.test(text)),gm.join("\n"));
  // A salvage whose removal is followed by a failed refresh still stores the part.
  car.system.equipmentHandling=5;
  const salvage=await quiet(()=>command("service",car,{operation:"salvage",target:weapon.id,person:m.id,tools:"basic"}));
  assert.match(salvage,/salvage succeeded; .* The service is saved, but /);
  assert.equal(car.items.get(weapon.id),undefined);assert.equal(car.system.service.salvaged.length,1);
  assert.equal(salvage.match(/could not be refreshed/g).length,1);
});

test("a salvaged actuator whose record is not saved still names the wheelguards that were not raised",async()=>{
  const {m,car}=await guarded();
  await car.createEmbeddedDocuments("Item",[structuredClone(PRESETS.wheelguard),structuredClone(PRESETS.wheelguard)]);
  const guards=car.items.filter(item=>item.system.kind==="wheelguard");for(const guard of guards)guard.system.guardRaised=false;
  await car.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.guardActuator),system:{...structuredClone(PRESETS.guardActuator.system),guardMembers:[...guards].map(guard=>guard.id)}}]);
  const actuator=car.items.find(item=>item.system.kind==="guardActuator");
  car.updateEmbeddedDocuments=async()=>[];car.update=async()=>undefined;
  const error=await failure(command("service",car,{operation:"salvage",target:actuator.id,person:m.id,tools:"basic"}));
  assert.match(error.message,/ was taken off Car, but the service record could not be saved \(the update was refused\)\. .* the GM adds the part by hand\. Also, its wheel guards could not be recorded as raised \(the update was refused\): the GM raises them\.$/);
  assert.equal(error.committed,true);assert.equal(car.items.get(actuator.id),undefined);
});
