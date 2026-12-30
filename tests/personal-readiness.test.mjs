// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {personalFireBlocker,personalReloadBlocker,personalSkillCheckBlocker,personalTurnKey,personalFiringVehicles,personalReloadVehicles} from "../module/rules/personal-readiness.mjs";
import {personalWeaponAvailabilityContext,skillCheckAvailabilityContext} from "../module/sheets/personal-availability.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved} from "./support/gameplay-fixture.mjs";
import {driverTemplates} from "./support/driver-templates.mjs";
beforeEach(resetGameplay);

// The sheet offers these spares for a weapon (record-sheet personalReloadSpares).
const sparesFor=(person,weapon)=>person.items.filter(clip=>!clip.system.storedIn&&["personalClip","personalShell"].includes(clip.system.kind)&&clip.system.personalProfile===weapon.system.personalProfile&&clip.system.ammunition.value>0);
const fire=(person,weapon)=>personalFireBlocker({person,weapon,items:person.items,state:saved,actors:game.actors});
const reload=(person,weapon)=>personalReloadBlocker({person,weapon,spares:sparesFor(person,weapon),state:saved,actors:game.actors});
const skill=person=>personalSkillCheckBlocker({person,state:saved});
// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}
async function fixture({preset="heavyPistol",start=true}={}) {
  const p=driver("Shooter"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);
  token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset});const weapon=p.items.at(-1);
  if(start)await command("start");
  const shoot=(item=weapon,extra={})=>command("personalAttack",p,{itemId:item.id,targetUuid:target.uuid,modifier:10,...extra});
  return {p,q,weapon,target,shoot};
}
async function withSpare(f) {
  await command("end");await command("setupPersonalClip",f.p,{itemId:f.weapon.id});const clip=f.p.items.at(-1);await command("start");
  return {...f,clip,load:()=>command("reloadPersonal",f.p,{itemId:f.weapon.id,clipId:clip.id})};
}

test("the turn key and vehicle lookups match the services' encounter turn and seats",()=>{
  assert.equal(personalTurnKey({id:"enc",turn:3,phase:2}),"enc:3");
  const p=driver("Rider"),pilot=driver("Pilot"),car=vehicle("Car",pilot),sidecar=vehicle("Cycle",pilot);
  car.system.crew.push({actorId:p.id,role:"gunner"});Object.assign(sidecar.system,{design:{...sidecar.system.design,sidecar:true},sidecar:{attached:true,passengerId:p.id}});
  const state={participants:[car.uuid,sidecar.uuid]},actors=[p,pilot,car,sidecar];
  assert.deepEqual(personalFiringVehicles(p,state,actors).map(v=>v.name),["Car","Cycle"]);
  assert.deepEqual(personalReloadVehicles(p,state,actors).map(v=>v.name),["Car"],"reload counts crew seats only");
  p.system.seatedVehicle=sidecar.uuid;
  assert.deepEqual(personalFiringVehicles(p,state,actors).map(v=>v.name),["Cycle"]);
});

test("a ready character shows no explanations and the commands succeed",async()=>{
  const f=await withSpare(await fixture());f.weapon.system.ammunition.value=3;
  assert.equal(fire(f.p,f.weapon),null);assert.equal(reload(f.p,f.weapon),null);assert.equal(skill(f.p),null);
  await command("skillCheck",f.p,{skill:"running"});
  await f.load();
  resetGameplay();const g=await fixture();assert.equal(fire(g.p,g.weapon),null);await g.shoot();
});

const characterCases=[
  ["unconscious",f=>{f.p.system.health.value=1;},/conscious/],
  ["pending equipment action",f=>{f.p.system.personalOperation={encounter:saved.id,owner:f.p.uuid,at:phaseStamp(saved)+5};},/completes/],
  ["boarding",f=>{f.p.system.boarding={encounter:saved.id};},/completes/],
  ["standing up",f=>{f.p.system.pedestrian.standingUntil=phaseStamp(saved)+5;},/completes/],
  ["resting",f=>{Object.assign(f.p.system.pedestrian,{pace:"rest",sprintPhases:4,restPhases:0});},/completes/],
];

test("character-level refusals of Fire personal weapon match the service",async()=>{
  const cases=[...characterCases,
    ["overloaded",f=>{f.weapon.system.ge=99;},/Remove or drop/],
    ["sprinting",f=>{f.p.system.pedestrian.pace="sprint";},/pace other than/],
    ["crawling",f=>{f.p.system.pedestrian.pace="crawl";},/pace other than/],
    ["pedestrian outside the encounter",f=>{f.p.system.pedestrian.encounter=saved.id;saved.participants=saved.participants.filter(uuid=>uuid!==f.p.uuid);},/add this character/],
    ["seat not recorded",f=>{f.p.system.onFoot=false;},/exactly one encounter vehicle/],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await fixture();setup(f);
    const explained=fire(f.p,f.weapon);await sameRefusal(explained,()=>f.shoot(),label);assert.match(explained.remedy,remedy,label);
  }
});

test("a destroyed occupied vehicle blocks hand-weapon fire from it",async()=>{
  const p=driver("Gunner"),pilot=driver("Pilot"),q=driver("Target"),car=vehicle("Car",pilot);car.system.crew.push({actorId:p.id,role:"gunner"});
  p.system.onFoot=false;q.system.pedestrian={pace:"stationary"};game.actors.push(p,pilot,q,car);token(car,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"heavyPistol"});const weapon=p.items.at(-1);await command("start");
  assert.equal(fire(p,weapon),null,"a recorded seat is ready");
  car.system.destroyed=true;
  await sameRefusal(fire(p,weapon),()=>command("personalAttack",p,{itemId:weapon.id,targetUuid:target.uuid}),"destroyed carrier");
});

test("weapon-level refusals of Fire personal weapon match the service and say what would make it legal",async()=>{
  const cases=[
    ["tripod weapon",f=>{f.weapon.system.kind="tripodWeapon";},/^$/],
    ["grouped records",f=>{f.weapon.system.quantity=2;},/one record each/],
    ["bad damage formula",f=>{f.weapon.system.damage="lots";},/item sheet/],
    ["destroyed weapon",f=>{f.weapon.system.durability.value=0;},/Repair or replace/],
    ["empty weapon",f=>{f.weapon.system.ammunition.value=0;},/Start a reload/],
    ["spent disposable",f=>{Object.assign(f.weapon.system,{disposable:true,ammunition:{value:0,max:1}});},/cannot fire again/],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await fixture();setup(f);
    const explained=fire(f.p,f.weapon);await sameRefusal(explained,()=>f.shoot(),label);assert.match(explained.remedy,remedy,label);
  }
});

test("weapons in a backpack and invalid storage records are explained as the service refuses them",async()=>{
  const f=await fixture({start:false});await command("setupPersonal",f.p,{preset:"backpack"});const pack=f.p.items.at(-1);
  await command("changeBackpack",f.p,{itemId:pack.id,mode:"laidDown"});await command("movePersonalStorage",f.p,{itemId:f.weapon.id,packId:pack.id});await command("start");
  const stored=fire(f.p,f.weapon);await sameRefusal(stored,()=>f.shoot(),"stored weapon");assert.match(stored.remedy,/Move equipment/);
  f.weapon.system.storedIn="missing";
  await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"invalid storage record");
});

test("blades point to the melee action",async()=>{
  const f=await fixture();f.weapon.system.personalMelee=true;
  await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"blade");
});

test("one firing action per turn is explained for the weapon and for the character",async()=>{
  const f=await fixture({start:false});await command("setupPersonal",f.p,{preset:"lightPistol"});const second=f.p.items.at(-1);
  await command("start");await f.shoot();
  const again=fire(f.p,f.weapon);await sameRefusal(again,()=>f.shoot(),"weapon already fired");assert.match(again.remedy,/next turn/);
  const other=fire(f.p,second);await sameRefusal(other,()=>f.shoot(second),"character already fired");assert.match(other.remedy,/one firing action per turn/);
});

test("power refusals are explained only when no power pack could supply a shot",async()=>{
  const magnetic=await fixture({preset:"gaussPistol"});
  const explained=fire(magnetic.p,magnetic.weapon);await sameRefusal(explained,()=>magnetic.shoot(),"magnetic without pack");assert.match(explained.remedy,/Personal weapon power/);
  resetGameplay();const drained=await fixture({preset:"gaussPistol",start:false});
  await command("setupPersonal",drained.p,{preset:"powerPack"});const flat=drained.p.items.at(-1);flat.system.power.value=2;await command("start");
  const insufficient=fire(drained.p,drained.weapon);
  await sameRefusal(insufficient,()=>drained.shoot(drained.weapon,{powerPackId:flat.id}),"magnetic with a depleted pack");assert.match(insufficient.remedy,/enough charge/);
  resetGameplay();const beam=await fixture({preset:"laserRifle"});
  assert.equal(fire(beam.p,beam.weapon),null,"internal beam charge is enough");
  beam.weapon.system.personalPower.value=0;
  await sameRefusal(fire(beam.p,beam.weapon),()=>beam.shoot(),"beam without charge");
  resetGameplay();const packed=await fixture({preset:"laserRifle"});packed.weapon.system.personalPower.value=0;
  await command("end");await command("setupPersonal",packed.p,{preset:"powerPack"});const pack=packed.p.items.at(-1);await command("start");
  assert.equal(fire(packed.p,packed.weapon),null,"a charged pack can be chosen, so the choice is checked when sent");
  await packed.shoot(packed.weapon,{powerPackId:pack.id});
});

test("Start reload refusals match the reload service",async()=>{
  const cases=[...characterCases,
    ["fired this turn",async f=>{await f.shoot();},/Reload next turn/],
    ["seat not recorded",f=>{f.p.system.onFoot=false;},/exactly one encounter vehicle/],
    ["stored in a backpack",f=>{f.weapon.system.storedIn="pack";},/Move equipment/],
    ["destroyed weapon",f=>{f.weapon.system.durability.value=0;},/destroyed/],
  ];
  for(const [label,setup,remedy] of cases){
    resetGameplay();const f=await withSpare(await fixture());await setup(f);
    const explained=reload(f.p,f.weapon);await sameRefusal(explained,f.load,label);assert.match(explained.remedy,remedy,label);
  }
});

test("a loaded anti-armor tube explains its refusal only when a compatible shell is offered",async()=>{
  const f=await fixture({preset:"bazooka"});
  assert.equal(reload(f.p,f.weapon),null,"without a spare the sheet's own spare check applies");
  const g=await withSpare(f);
  const explained=reload(g.p,g.weapon);await sameRefusal(explained,g.load,"loaded tube");assert.match(explained.remedy,/Fire it/);
  g.weapon.system.ammunition.value=0;assert.equal(reload(g.p,g.weapon),null);await g.load();
});

test("Roll skill check refusals match the character service, in and out of encounters",async()=>{
  const cases=[
    ["pending equipment action",f=>{f.p.system.personalOperation={encounter:saved.id,owner:f.p.uuid,at:phaseStamp(saved)+5};}],
    ["boarding",f=>{f.p.system.boarding={encounter:saved.id};}],
    ["standing up",f=>{f.p.system.pedestrian.standingUntil=phaseStamp(saved)+5;}],
    ["resting",f=>{Object.assign(f.p.system.pedestrian,{pace:"rest",sprintPhases:4,restPhases:0});}],
    ["unconscious",f=>{f.p.system.health.value=1;}],
  ];
  for(const [label,setup] of cases){
    resetGameplay();const f=await fixture();setup(f);
    const explained=skill(f.p);await sameRefusal(explained,()=>command("skillCheck",f.p,{skill:"running"}),label);assert.ok(explained.remedy,label);
  }
  resetGameplay();const idle=await fixture({start:false});idle.p.system.pedestrian.standingUntil=99;
  assert.equal(skill(idle.p),null,"standing only matters to encounter participants");
  idle.p.system.health.value=1;await sameRefusal(skill(idle.p),()=>command("skillCheck",idle.p,{skill:"running"}),"unconscious between encounters");
  // Stunned characters can still make skill checks other than vehicle and weapon controls.
  resetGameplay();const stunned=await fixture();stunned.p.system.personalEffects={stunned:5};
  assert.equal(skill(stunned.p),null);await command("skillCheck",stunned.p,{skill:"running"});
});

test("sheet contexts give stable unique description ids and stay empty outside encounters",async()=>{
  const f=await withSpare(await fixture());f.p.system.health.value=1;
  const context=personalWeaponAvailabilityContext({sheetId:"sheet-1",person:f.p,weapon:f.weapon,items:f.p.items,spares:sparesFor(f.p,f.weapon),state:saved,actors:game.actors,reloadable:true});
  assert.equal(context.personalFireUnavailable,"This character cannot act. The character must be conscious and not stunned.");
  assert.equal(context.personalFireHelpId,`sheet-1-personal-fire-unavailable-${f.weapon.id}`);
  assert.match(context.reloadUnavailable,/^Choose a conscious character\. /);assert.equal(context.reloadHelpId,`sheet-1-reload-unavailable-${f.weapon.id}`);
  assert.notEqual(context.personalFireHelpId,context.reloadHelpId);
  assert.equal(personalWeaponAvailabilityContext({sheetId:"sheet-1",person:f.p,weapon:f.weapon,items:f.p.items,state:saved,actors:game.actors}).reloadUnavailable,"","no reload text without reload controls");
  assert.deepEqual(skillCheckAvailabilityContext({sheetId:"sheet-1",person:f.p,state:saved}),{skillCheckUnavailable:"An unconscious character cannot attempt this check. The character must regain consciousness first.",skillCheckHelpId:"sheet-1-skill-check-unavailable"});
  const idle=personalWeaponAvailabilityContext({sheetId:"sheet-1",person:f.p,weapon:f.weapon,items:f.p.items,state:{...saved,active:false},actors:game.actors,reloadable:true});
  assert.deepEqual(idle,{personalFireUnavailable:"",personalFireHelpId:"",reloadUnavailable:"",reloadHelpId:""});
});

test("the explanations read records without changing them",async()=>{
  const f=await withSpare(await fixture());f.weapon.system.ammunition.value=0;f.p.system.lastFired=personalTurnKey(saved);
  const before=JSON.stringify([f.p.system,f.p.items.map(item=>item.system),saved]);
  fire(f.p,f.weapon);reload(f.p,f.weapon);skill(f.p);
  assert.equal(JSON.stringify([f.p.system,f.p.items.map(item=>item.system),saved]),before);
});

test("the template links each explanation to its button with escaped text",()=>{
  const template=driverTemplates();
  for(const [flag,id,action] of [["personalFireUnavailable","personalFireHelpId","personalAttack"],["reloadUnavailable","reloadHelpId","reloadPersonal"],["skillCheckUnavailable","skillCheckHelpId","skillCheck"]]){
    assert.match(template,new RegExp(`\\{\\{#if ${flag}\\}\\}<p id="\\{\\{${id}\\}\\}" class="ba-action-unavailable"[^>]*>[^<]*\\{\\{${flag}\\}\\}</p>\\{\\{/if\\}\\}`),flag);
    assert.match(template,new RegExp(`data-action="${action}"[^>]*\\{\\{#if ${flag}\\}\\} aria-describedby="\\{\\{${id}\\}\\}"\\{\\{/if\\}\\}`),action);
    assert.doesNotMatch(template,new RegExp(`\\{\\{\\{${flag}\\}\\}\\}`),`${flag} is escaped`);
  }
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  assert.match(sheet,/personalWeaponAvailabilityContext\(\{sheetId:id,person:document,weapon:item,items:document\.items\.contents,spares,state,actors,reloadable:!data\.disposable&&!data\.personalBeam\}\)/);
});
