// SPDX-License-Identifier: GPL-3.0-only
// The hand-held two-way radio (Classic p. 47) as carried gear (issue #16).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {STATUS_KINDS} from "../module/rules/equipment.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {packable,vestSlot} from "../module/rules/personal-storage.mjs";
import {saved,scene,driver,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {actorFunds} from "../module/services/funds.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");

test("the radio carries the p. 47 price and bulk and fits no weapon container",()=>{
  const {radio}=PERSONAL_PRESETS;
  assert.equal(radio.system.cost,250);assert.equal(radio.system.ge,1);assert.equal(personalLoad([radio]),1);
  assert.equal(radio.flags["ballistic-asphalt"].source.page,47);
  assert.ok(STATUS_KINDS.includes("personalRadio"));
  // p. 45: a backpack takes hand weapons, and a vest only its listed slots.
  assert.equal(packable(radio),false);assert.equal(vestSlot(radio),null);
});

test("a radio is bought once from campaign funds, counts against the load and shows its range",async()=>{
  const p=driver("Radio operator");p.system.campaign={funds:300,log:[]};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  assert.match(await command("buyPersonal",p,{preset:"radio"}),/two-way radio added for \$250/);
  assert.equal(actorFunds(p),50);const item=p.items.at(-1);
  await assert.rejects(command("buyPersonal",p,{preset:"radio"}),/Insufficient campaign funds/);assert.equal(p.items.length,1);
  const row=personalEquipmentRows(p,{id:"sheet",state:saved,actors:game.actors}).find(entry=>entry.id===item.id);
  assert.equal(row.resource,"Voice contact within 3 miles");assert.equal(row.ge,1);assert.equal(row.ready,true);
  assert.equal(row.weapon,false);assert.equal(row.refillable,false);assert.equal(row.packable,false);
  await command("setupPersonal",p,{preset:"assaultRifle"});await command("setupPersonal",p,{preset:"rifle"});
  await assert.rejects(command("setupPersonal",p,{preset:"radio"}),/six-GE carrying limit/);
});
