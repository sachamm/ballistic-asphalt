// SPDX-License-Identifier: GPL-3.0-only
// Tank gun (Compendium, second edition, 1990, p. 77; issue #27). Its numbers are checked with the other weapons in
// tests/compendium-weapons.test.mjs; here are its mounts, its burst and its rounds.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS} from "../module/data/equipment.mjs";
import {tankGunMountRefusal,restrictedMountRefusal,isTankGun,TANK_GUN_SOURCE} from "../module/rules/restricted-mounts.mjs";
import {construction} from "../module/rules/construction.mjs";
import {mixRefusal} from "../module/rules/mixed-loads.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const gun=(extra={},key="tankGun")=>({type:"weapon",system:{...structuredClone(PRESETS[key].system),...extra}});

test("only an oversized vehicle takes one, fixed to face the front or the back",()=>{
  for(const body of ["bus30","tractorLongnose","cabLongHood"])for(const mount of ["front","rear"])assert.equal(tankGunMountRefusal(gun({mount}),body),"",`${body} ${mount}`);
  for(const body of ["van","luxury","pickup"])assert.match(tankGunMountRefusal(gun({mount:"front"}),body),/only an oversized vehicle/,body);
  for(const extra of [{mount:"left"},{mount:"right"},{mount:"turret"},{mount:"turretBack"},{mount:"top"},{mount:"front",pintle:true},{mount:"front",podSide:"left"},{mount:"rear",sponson:true}])
    assert.match(tankGunMountRefusal(gun(extra),"bus30"),/fixed to face the front or the back/,JSON.stringify(extra));
  assert.match(tankGunMountRefusal(gun({mount:"front",onSidecar:true}),"bus30"),/only an oversized vehicle/);
  assert.equal(tankGunMountRefusal(gun({location:"cargo",mount:"left"}),"van"),"","carried as cargo it is mounted nowhere");
  assert.equal(tankGunMountRefusal({type:"weapon",system:PRESETS.gun.system},"van"),"","no other weapon is held to it");
  assert.equal(restrictedMountRefusal(gun({mount:"front"}),"van"),tankGunMountRefusal(gun({mount:"front"}),"van"));
  assert.match(restrictedMountRefusal({type:"weapon",system:{...PRESETS.heavyRotary.system,mount:"left"}},"van"),/heavy rotary/);
});

test("construction refuses an illegal tank gun and prices a legal one",()=>{
  const van=construction({body:"van",items:[gun({mount:"front"})]}),side=construction({body:"bus30",items:[gun({mount:"left"})]}),front=construction({body:"bus30",items:[gun({mount:"front"})]}),empty=construction({body:"bus30"});
  assert.ok(van.errors.some(error=>/only an oversized vehicle/.test(error)));
  assert.ok(side.errors.some(error=>/fixed to face/.test(error)));
  assert.equal(front.errors.some(error=>/tank gun/i.test(error)),false);
  assert.deepEqual([front.cost-empty.cost,front.weight-empty.weight],[11000,1400]);
});

test("it bursts within 2 inches, can explode in a fire, and takes the three shells the list prints for it",()=>{
  const data=PRESETS.tankGun.system;
  assert.deepEqual(sourceOf(PRESETS.tankGun),TANK_GUN_SOURCE);assert.equal(isTankGun(PRESETS.tankGun),true);
  assert.deepEqual([burstSpecification(data).radius,data.explosive],[2,true]);
  const variants=Object.entries(AMMUNITION_VARIANTS).filter(([,spec])=>spec.weapons.includes("tankGun")).map(([key])=>key).sort();
  assert.deepEqual(variants,["sabot","shapedCharge","squashHead"]);
  for(const key of ["tankGunSabot","tankGunShapedCharge","tankGunSquashHead"])assert.equal(isTankGun(PRESETS[key]),true,key);
  assert.deepEqual([PRESETS.tankGunSabot.system.burst,PRESETS.tankGunShapedCharge.system.burst,PRESETS.tankGunSquashHead.system.metalLossFrom],[false,false,4]);
  assert.equal(mixRefusal(["tankGun","tankGunShapedCharge"]),"");
  assert.match(mixRefusal(["tankGun","tankGunSabot"]),/cannot share a magazine/);
});

test("a van cannot be built with one",async()=>{
  allow();
  const van=vehicle("Van",driver("Driver"));game.actors.push(van);van.system.design.body="van";
  await command("preset",van,{preset:"tankGun",mount:"front"});
  await assert.rejects(command("build",van),/only an oversized vehicle/);
});

for(const preset of ["tankGun","tankGunSabot"])test("in play a bus fires one "+preset,async()=>{
  allow();
  const p=driver("Bus driver"),q=driver("Other"),bus=vehicle("Bus",p),mark=vehicle("Target",q);
  Object.assign(bus.system.design,{body:"bus30",chassis:"standard",plant:"truckRegular",tire:"standard"});
  game.actors.push(p,q,bus,mark);
  token(bus,400,1200,0);const target=token(mark,400,600,0);canvas.scene=scene;
  await command("preset",bus,{preset,mount:"front"});const weapon=bus.items.at(-1);
  await command("start");
  const report=String(await command("attack",bus,{itemId:weapon.id,person:p.id,targetUuid:target.uuid,side:"rear",modifier:5}));
  assert.match(report,/vs 7: hit/);
  if(preset==="tankGun")assert.match(report,/2-inch burst radius/);
  else assert.doesNotMatch(report,/burst radius/);
  assert.equal(weapon.system.ammunition.value,9);
});
