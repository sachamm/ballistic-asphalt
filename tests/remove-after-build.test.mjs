// SPDX-License-Identifier: GPL-3.0-only
// Issue #236 (Sacha, 2026-12-23): the record sheet's Remove button. Before a vehicle's first build it is a design
// tool for anyone who may edit the vehicle. After the first build only the GM may use it, as a correction that
// deletes outright (nothing is stored). Players take parts off with the maintenance salvage action, which stores them.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {execute} from "../module/services/gameplay.mjs";
import {REMOVE_AFTER_BUILD,mayRemoveEquipment} from "../module/services/wheelguards.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {resetGameplay,driver,vehicle,command,owner,gm} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

async function carWithGun({build=true}={}) {
  const p=driver("Pilot"),a=vehicle("Car",p);game.actors.push(p,a);
  await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.gun)]);
  if(build)await command("build",a);
  a.system.service={funds:0,minutes:0,log:[],salvaged:[],replacements:[]};
  return {a,gun:a.items.find(item=>item.type==="weapon")};
}
const remove=(a,gun,user)=>execute({action:"removeEquipment",actorUuid:a.uuid,payload:{itemId:gun.id}},user);

test("after the first build a player's Remove is refused and points to salvage; nothing changes",async()=>{
  const {a,gun}=await carWithGun();
  await assert.rejects(remove(a,gun,owner),error=>error.message===REMOVE_AFTER_BUILD);
  assert.match(REMOVE_AFTER_BUILD,/maintenance salvage action/);
  assert.ok(a.items.get(gun.id));assert.equal(a.system.service.salvaged.length,0);
  assert.equal(mayRemoveEquipment(a,owner),false);
});

test("after the first build the GM may still remove a part outright, and nothing goes to the inventory",async()=>{
  const {a,gun}=await carWithGun();
  assert.match(await remove(a,gun,gm),/removed from Car/);
  assert.equal(a.items.get(gun.id),undefined);assert.equal(a.system.service.salvaged.length,0);
  assert.equal(mayRemoveEquipment(a,gm),true);
});

test("before the first build anyone who may edit the vehicle can use Remove",async()=>{
  const {a,gun}=await carWithGun({build:false});
  assert.ok(!a.system.initialized);assert.equal(mayRemoveEquipment(a,owner),true);
  assert.match(await remove(a,gun,owner),/removed from Car/);
  assert.equal(a.items.get(gun.id),undefined);
  const again=await carWithGun({build:false});
  assert.match(await remove(again.a,again.gun,gm),/removed from Car/);
});

test("the sheet shows the Remove button only to someone the service would allow",async()=>{
  const {readFileSync}=await import("node:fs");
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/\{\{#if \.\.\/removeAllowed\}\}<button type="button" data-action="removeItem" data-item-id="\{\{id\}\}">Remove<\/button>\{\{\/if\}\}/);
  assert.equal(template.match(/data-action="removeItem"/g).length,1);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/removeAllowed:mayRemoveEquipment\(document,game\.user\)/);
});
