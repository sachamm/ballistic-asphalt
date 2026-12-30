// SPDX-License-Identifier: GPL-3.0-only
// A pending area-sweep casualty choice blocks the phase from ending; the sheet gives whoever must choose a control for it (#36).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {execute,encounter,phaseKey} from "../module/services/gameplay.mjs";
import {sweepCasualtyViews,sweepCasualtyPayload} from "../module/sheets/sweep-casualties.mjs";
import {scene,driver,vehicle,token,command,resetGameplay,gm,owner,observer} from "./support/gameplay-fixture.mjs";

beforeEach(()=>resetGameplay());
const sweep=(overrides={})=>({id:"s1",attackerUuid:"Actor.car",weaponName:"Laser",hits:2,perVictimDamage:7,victimDamage:{"t.1":7,"t.2":7,"t.3":4},contestedAuthorized:false,
  targets:[{id:"t.1",name:"Ped 1",ownerId:"owner"},{id:"t.2",name:"Ped 2",ownerId:"owner"},{id:"t.3",name:"Ped 3",ownerId:"owner"}],actors:{"t.1":"Actor.p1","t.2":"Actor.p2","t.3":"Actor.p3"},...overrides});
const views=(entry,actorUuid,{isGM=false,owned=["Actor.p1","Actor.p2","Actor.p3"]}={})=>sweepCasualtyViews({state:{active:true,pendingSweeps:[entry]},actorUuid,user:{isGM},owns:uuid=>owned.includes(uuid),prefix:"sheet"});

test("the owner of every swept pedestrian chooses on any of their sheets; each target shows its own damage",()=>{
  const [view]=views(sweep(),"Actor.p2");
  assert.equal(view.mode,"defender");assert.equal(view.choose,true);assert.equal(view.gm,false);assert.equal(view.canAuthorize,false);
  assert.deepEqual(view.targets,[{id:"t.1",name:"Ped 1",damage:7},{id:"t.2",name:"Ped 2",damage:7},{id:"t.3",name:"Ped 3",damage:4}]);
  assert.match(view.summary,/^Laser hit 2 of the 3 pedestrians standing together\. Choose exactly 2 pedestrians who stand next to each other; .* The phase cannot end until this is done\.$/);
  assert.equal(view.helpId,"sheet-s1-help");assert.equal(view.legend,"Casualties (2 of 3)");
  assert.deepEqual(sweepCasualtyPayload(view,["t.1","t.2"]),{sweepId:"s1",selectedTargetUuids:["t.1","t.2"]});
  assert.match(views(sweep({hits:1}),"Actor.p1")[0].summary,/Choose exactly 1 pedestrian; each/);
  // Names: the sweep's own record first, then the counter, then a neutral word.
  const bare=sweep({targets:[{id:"t.1",ownerId:"owner"},{id:"t.2",ownerId:"owner"}],names:{"t.1":"Saved name"}});
  assert.deepEqual(sweepCasualtyViews({state:{active:true,pendingSweeps:[bare]},actorUuid:"Actor.p1",user:{isGM:true},owns:()=>true,nameOf:id=>id==="t.2"?"Counter name":undefined})[0].targets.map(target=>target.name),["Saved name","Counter name"]);
  assert.deepEqual(views(sweep({targets:[{id:"t.1",ownerId:"owner"}]}),"Actor.p1")[0].targets.map(target=>target.name),["Pedestrian"]);
});

test("a sheet outside the sweep shows nothing; neither does an ended encounter or a malformed record",()=>{
  assert.deepEqual(views(sweep(),"Actor.other"),[]);
  assert.deepEqual(sweepCasualtyViews({state:{active:false,pendingSweeps:[sweep()]},actorUuid:"Actor.p1",user:gm,owns:()=>true}),[]);
  for(const bad of [null,{},{id:"s1"},{id:"s1",targets:[],actors:{}},{id:1,targets:[{id:"t.1"}],actors:{}}])assert.deepEqual(views(bad,"Actor.p1",{isGM:true}),[]);
  assert.deepEqual(sweepCasualtyViews({state:{active:true},actorUuid:"Actor.p1",user:gm,owns:()=>true}),[]);
});

test("pedestrians of different players: a player is told to agree, the GM chooses or lets the attacker choose",()=>{
  const mixed=sweep({targets:[{id:"t.1",name:"Ped 1",ownerId:"a"},{id:"t.2",name:"Ped 2",ownerId:"b"},{id:"t.3",name:"Ped 3",ownerId:"b"}]});
  const [player]=views(mixed,"Actor.p1",{owned:["Actor.p1"]});
  assert.equal(player.choose,false);assert.match(player.summary,/belong to different players: agree who is hit and ask the GM/);
  const [referee]=views(mixed,"Actor.p1",{isGM:true,owned:[]});
  assert.equal(referee.mode,"defender");assert.equal(referee.gm,true);assert.equal(referee.canAuthorize,true);
  assert.equal(views(sweep(),"Actor.p1",{isGM:true})[0].canAuthorize,false,"one owner: nothing to disagree about");
  assert.match(views({...mixed,contestedAuthorized:true},"Actor.p1",{owned:["Actor.p1"]})[0].summary,/the GM has let the attacker choose/);
  assert.match(views(sweep(),"Actor.p1",{owned:[]})[0].summary,/Waiting for the defender to choose/);
  const [waiting]=views(mixed,"Actor.car",{owned:["Actor.car"]});
  assert.equal(waiting.choose,false);assert.match(waiting.summary,/Waiting for the defender to choose/);
  const [attacker]=views({...mixed,contestedAuthorized:true},"Actor.car",{owned:["Actor.car"]});
  assert.equal(attacker.mode,"attacker");assert.match(attacker.summary,/owners could not agree, so the attacker chooses/);
  assert.deepEqual(sweepCasualtyPayload(attacker,["t.2","t.3"]),{sweepId:"s1",selectedTargetUuids:["t.2","t.3"],contested:true});
  assert.equal(views({...mixed,contestedAuthorized:true},"Actor.car",{isGM:true})[0].canAuthorize,false);
});

async function pendingSweep() {
  const gunner=driver("Sweeper"),peds=[driver("Ped 1"),driver("Ped 2"),driver("Ped 3")];
  for(const p of peds){p.system.pedestrian={pace:"stationary"};p.system.bodyArmor={value:20,max:20};}
  const car=vehicle("Car",gunner);car.system.power={value:50,max:50};
  await car.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:10,max:10}}},structuredClone(PRESETS.laser)]);
  game.actors.push(gunner,...peds,car);token(car,0,500,0);
  const targets=peds.map((p,index)=>token(p,index*30,200,0));canvas.scene=scene;
  await command("start");
  const original=globalThis.Roll,rolls=[{total:12,dice:[6,6]},{total:12,dice:[6,6]},{total:2,dice:[1,1]},{total:13,dice:[5,4,4]}];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const r=rolls.shift();this.total=r.total;this.dice=[{results:r.dice.map(result=>({result,active:true}))}];return this;}};
  try{await command("areaSweep",car,{itemId:car.items.at(-1).id,targetUuids:targets.map(t=>t.uuid)});}finally{globalThis.Roll=original;}
  return {peds,car,targets};
}

test("the view of a real pending sweep, sent as the player's own request, resolves it and lets the phase end",async()=>{
  const f=await pendingSweep();
  await assert.rejects(command("next"),/pending area-sweep casualty selection/);
  const owns=user=>uuid=>[...game.actors].find(actor=>actor.uuid===uuid)?.testUserPermission(user,"OWNER")===true;
  const view=sweepCasualtyViews({state:encounter(),actorUuid:f.peds[0].uuid,user:owner,owns:owns(owner)})[0];
  assert.equal(view.mode,"defender");assert.deepEqual(view.targets.map(target=>target.name),["Ped 1","Ped 2","Ped 3"]);assert.deepEqual(view.targets.map(target=>target.damage),[7,7,7]);
  // Someone who owns none of them gets no control, and the service refuses the same request from them.
  const stranger=sweepCasualtyViews({state:encounter(),actorUuid:f.peds[0].uuid,user:observer,owns:owns(observer)})[0];assert.equal(stranger.choose,false);
  const send=(user,payload)=>execute({action:"selectSweepCasualties",actorUuid:f.peds[0].uuid,payload:{phase:phaseKey(encounter()),...payload}},user);
  await assert.rejects(send(observer,sweepCasualtyPayload(view,[view.targets[0].id,view.targets[1].id])));
  // The service's own refusals reach the player: too few, then not adjacent.
  await assert.rejects(send(owner,sweepCasualtyPayload(view,[view.targets[0].id])),/Select exactly 2/);
  await assert.rejects(send(owner,sweepCasualtyPayload(view,[view.targets[0].id,view.targets[2].id])),/next to each other/);
  assert.match(await send(owner,sweepCasualtyPayload(view,[view.targets[1].id,view.targets[2].id])),/defender selected 2 adjacent victims/);
  assert.deepEqual(sweepCasualtyViews({state:encounter(),actorUuid:f.peds[0].uuid,user:owner,owns:owns(owner)}),[]);
  await command("next");
  assert.deepEqual(f.peds.map(p=>p.system.bodyArmor.value),[20,13,13]);
});

test("the panel uses native controls: a fieldset of checkboxes with a legend, described buttons, and GM-only extras",()=>{
  const template=readFileSync(new URL("../templates/driver-hub-health.hbs",import.meta.url),"utf8");
  const start=template.indexOf("{{#each sweepCasualties}}"),panel=template.slice(start,template.indexOf("</section>{{/each}}",start));
  assert.ok(start>=0);assert.equal(template.split("{{#each sweepCasualties}}").length-1,1);
  assert.match(panel,/<p id="\{\{helpId\}\}">\{\{summary\}\}<\/p>/);
  assert.match(panel,/<fieldset aria-describedby="\{\{helpId\}\}"><legend>\{\{legend\}\}<\/legend>\{\{#each targets\}\}<label><input type="checkbox" data-sweep-target="\{\{id\}\}"> \{\{name\}\} \(\{\{damage\}\} damage\)<\/label>\{\{\/each\}\}<\/fieldset>/);
  assert.match(panel,/<button type="button" data-action="selectSweepCasualties" data-sweep-id="\{\{id\}\}" aria-describedby="\{\{helpId\}\}">Confirm casualties<\/button>/);
  assert.match(panel,/\{\{#if canAuthorize\}\}<button type="button" data-action="authorizeSweepAttacker"/);assert.match(panel,/\{\{#if gm\}\}<button type="button" data-action="cancelSweep"/);
  // Nothing to choose: the sentence only.
  assert.ok(panel.indexOf("{{#if choose}}")<panel.indexOf("<fieldset"));
});
