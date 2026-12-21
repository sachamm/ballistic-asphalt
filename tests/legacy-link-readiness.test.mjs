// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legacyLinkFireBlocker} from "../module/rules/link-readiness.mjs";
import {legacyLinkAvailabilityContext} from "../module/sheets/link-availability.mjs";
import {saved,scene,driver,vehicle,token,gun,command,resetGameplay,setSaved} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

// Two identical front guns sharing a Linked fire group name, a target dead
// ahead, encounter started. The row's Fire linked group button sends the
// attack command for the first gun without `single`.
async function groupFixture() {
  const pilot=driver("Group gunner"),otherPilot=driver("Group target driver"),car=vehicle("Group car",pilot),other=vehicle("Group target",otherPilot);
  game.actors.push(pilot,otherPilot,car,other);
  const first=await gun(car);await gun(car);const second=car.items.at(-1);
  first.system.link=second.system.link="Alpha";
  const source=token(car,0,400,0),target=token(other,0,0,180);canvas.scene=scene;await command("start");
  const payload={itemId:first.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:pilot.id,side:"front",modifier:10};
  return {pilot,car,first,second,payload};
}
const input=f=>({weapon:f.first,items:f.car.items.contents,vehicle:f.car.system,state:saved});
const fireGroup=f=>()=>command("attack",f.car,f.payload);

// The explanation's reason must be the service's own refusal for the same
// state, and a refused command must not spend the crew member's action.
async function sameRefusal(explained,run,f,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
  assert.equal(f.pilot.system.lastFired,"",`${label}: the crew action is not spent`);
}

test("a ready linked fire group has no explanation and fires both weapons",async()=>{
  const f=await groupFixture();
  assert.equal(legacyLinkFireBlocker(input(f)),null);
  await command("attack",f.car,f.payload);
  assert.equal(f.pilot.system.lastFired,`${saved.id}:${saved.turn}`);
  assert.equal(f.second.system.lastFired,`${saved.id}:${saved.turn}`,"the volley used the second group member");
  const again=legacyLinkFireBlocker(input(f));
  assert.equal(again.reason,"This weapon has already fired this turn.");
  assert.equal(again.memberId,f.first.id);assert.match(again.remedy,/next turn/);
});

const DROPPED={kind:"mine",mount:"rear"};
const cases=[
  ["destroyed vehicle",f=>{f.car.system.destroyed=true;},/^$/,""],
  ["only one weapon in the group",f=>{f.second.system.link="Beta";},/at least two weapons with the same group name/,""],
  ["packed group member",f=>{f.second.system.location="cargo";},/Install the packed weapon/,"second"],
  ["dropped row weapon with a direct-fire member",f=>{Object.assign(f.first.system,DROPPED);},/direct-fire weapon in the group/,""],
  ["aimed weapons at different locations",f=>{f.second.system.mount="rear";},/smart link/,""],
  ["empty later member",f=>{f.second.system.ammunition.value=0;},/loaded magazine/,"second"],
  ["destroyed member",f=>{f.second.system.durability.value=0;},/Repair or replace/,"second"],
  ["member already fired",f=>{f.second.system.lastFired=`${saved.id}:${saved.turn}`;},/next turn/,"second"],
  ["automatic aimed member",f=>{f.second.system.automatic=true;},/Stop auto/,"second"],
  ["crash prevents aimed fire",f=>{f.car.system.turnState.firePenalty=null;},/next turn/,"first"],
];
for(const [label,prepare,remedy,member] of cases)test(`Fire linked group explains the volley refusal: ${label}`,async()=>{
  const f=await groupFixture();await prepare(f);
  const explained=legacyLinkFireBlocker(input(f));
  assert.match(explained?.remedy??"",remedy);
  assert.equal(explained?.memberId,member?f[member].id:"");
  await sameRefusal(explained,fireGroup(f),f,label);
});

test("a weapon without a group name has no group explanation",async()=>{
  const f=await groupFixture();f.first.system.link=f.second.system.link="";
  assert.equal(legacyLinkFireBlocker(input(f)),null);
});

test("the row weapon's type is aimed, so a mixed group explains its unaimed member",async()=>{
  const f=await groupFixture();
  f.second.system.damage="2d6";f.second.system.mount="turret";
  const explained=legacyLinkFireBlocker(input(f));
  assert.equal(explained.memberId,f.second.id);
  await sameRefusal(explained,fireGroup(f),f,"unaimed turret member");
});

test("the row context names the affected weapon, uses unique help ids, and appears only in this vehicle's encounter",async()=>{
  const f=await groupFixture();f.second.system.ammunition.value=0;
  const labels=new Map([[f.second.id,{label:"Test gun (2 of 2)"}]]);
  const view=(sheetId="sheet",state=saved,weapon=f.first)=>legacyLinkAvailabilityContext({sheetId,weapon,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state,labels});
  assert.deepEqual(view(),{groupFireUnavailable:"The weapon is empty. Affected weapon: Test gun (2 of 2). Select a loaded magazine, or reload between encounters.",groupFireHelpId:`sheet-group-fire-unavailable-${f.first.id}`});
  assert.notEqual(view("other").groupFireHelpId,view().groupFireHelpId,"ids are unique per open sheet");
  assert.notEqual(view("sheet",saved,f.second).groupFireHelpId,view().groupFireHelpId,"ids are unique per row");
  assert.equal(view("sheet",{...saved,active:false}).groupFireUnavailable,"","no commands between encounters");
  assert.equal(view("sheet",{...saved,participants:[]}).groupFireUnavailable,"","not in this encounter");
  f.first.system.link="";
  assert.equal(view().groupFireUnavailable,"","no group name, no button");
  f.first.system.link="Alpha";f.car.system.design=undefined;
  assert.equal(view().groupFireUnavailable,"","malformed records are left to the service");
});

test("a nonparticipant vehicle gets no explanation and the service refuses for its own reason",async()=>{
  const f=await groupFixture();setSaved({...saved,participants:[]});
  assert.equal(legacyLinkAvailabilityContext({sheetId:"sheet",weapon:f.first,items:f.car.items.contents,vehicle:f.car.system,vehicleUuid:f.car.uuid,state:saved}).groupFireUnavailable,"");
  await assert.rejects(fireGroup(f)(),/including this vehicle/);
});

test("the weapon row links Fire linked group to its visible explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  assert.match(template,/Start auto unavailable: \{\{automaticUnavailable\}\}<\/p>\{\{\/if\}\}\{\{#if legacyLink\}\}\{\{#if groupFireUnavailable\}\}<p id="\{\{groupFireHelpId\}\}" class="ba-action-unavailable" data-group-fire-unavailable>Fire linked group unavailable now: \{\{groupFireUnavailable\}\}<\/p>\{\{\/if\}\}\{\{\/if\}\}<button type="button" data-action="fire" data-single/);
  assert.match(template,/\{\{#if legacyLink\}\}<button type="button" data-action="fire" data-item-id="\{\{id\}\}" aria-label="Fire linked group: \{\{weaponActionLabel\}\}"\{\{#if groupFireUnavailable\}\} aria-describedby="\{\{groupFireHelpId\}\}"\{\{\/if\}\}>Fire linked group<\/button>/);
  assert.doesNotMatch(template,/\{\{\{groupFire/,"explanations stay escaped");
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/\.\.\.\(weapon&&vehicle&&active&&item\.system\.link\?legacyLinkAvailabilityContext\(\{sheetId:this\.id,weapon:item,items:document\.items\.contents,vehicle:document\.system,vehicleUuid:document\.uuid,state,labels:equipmentLabels\}\):\{\}\),/);
});

test("the service still gathers the row's group the way the explanation does",()=>{
  const gameplay=readFileSync(new URL("../module/services/gameplay.mjs",import.meta.url),"utf8");
  assert.ok(gameplay.includes(`const legacyMembers=!explicitLink&&selected.system.link&&!payload.single?actor.items.filter(item=>item.type==="weapon"&&item.system.link===selected.system.link):null;`));
  assert.ok(gameplay.includes(`aimedWeaponId:payload.aimedWeaponId||(legacyRoot?selected.id:undefined)`));
  assert.ok(gameplay.includes(`system:{kind:"weaponLink",durability:{value:1},linkMembers:legacyMembers.map(item=>item.id)}`));
});
