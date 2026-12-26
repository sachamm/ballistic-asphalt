// SPDX-License-Identifier: GPL-3.0-only
// Spare clips and the one-turn reload for the hand-held grenade launcher (Classic p. 45).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {personalClip,personalLoad} from "../module/rules/personal-equipment.mjs";
import {vestSlot} from "../module/rules/personal-storage.mjs";
import {personalReloadBlocker} from "../module/rules/personal-readiness.mjs";
import {personalLauncherHasRoom,personalLauncherSummary} from "../module/rules/personal-grenade-launcher.mjs";
import {saved,scene,driver,vehicle,token,command,phases,resetGameplay} from "./support/gameplay-fixture.mjs";
import {actorFunds} from "../module/services/funds.mjs";

beforeEach(resetGameplay);
const FIVE=["smoke","paint:impact","thermal","inert","fragmentation"];

async function grenadier({funds=0,seated=false}={}) {
  const p=driver("Clip grenadier");p.system.campaign={funds,log:[]};p.system.pedestrian={pace:"stationary"};
  if(seated){const a=vehicle("Launcher car",p);p.system.onFoot=false;p.system.seatedVehicle=a.uuid;game.actors.push(p,a);token(a,400,400,0);}
  else {game.actors.push(p);token(p,0,400,0);}
  canvas.scene=scene;await command("setupPersonal",p,{preset:"grenadeLauncher"});return {p,item:p.items.at(-1)};
}

test("a launcher clip is $50 plus its grenades, one GE, and takes a vest's magazine slot",()=>{
  const clip=personalClip("grenadeLauncher","standard",{rounds:FIVE});
  assert.equal(clip.system.cost,50+20+(20+50)+100+5+25);assert.equal(clip.system.ge,1);assert.equal(personalLoad([clip]),1);
  assert.deepEqual(clip.system.ammunition,{value:5,max:5});assert.deepEqual(clip.system.grenadeRounds,FIVE);
  assert.equal(vestSlot(clip),"magazine");assert.equal(clip.flags["ballistic-asphalt"].source.page,45);
  assert.throws(()=>personalClip("grenadeLauncher","standard",{rounds:[...FIVE,"smoke"]}),/at most 5/);
});

test("an extended launcher clip is $80 plus ten grenades and two GE (Sacha, #16 1A)",async()=>{
  const TEN=[...FIVE,...FIVE],clip=personalClip("grenadeLauncher","extended",{rounds:TEN});
  assert.equal(clip.system.cost,80+2*220);assert.equal(clip.system.ge,2);assert.equal(personalLoad([clip]),2);assert.deepEqual(clip.system.ammunition,{value:10,max:10});assert.match(clip.name,/^Extended clip/);
  assert.throws(()=>personalClip("grenadeLauncher","extended",{rounds:[...TEN,"smoke"]}),/at most 10/);
  const {p,item}=await grenadier({funds:1000});
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["inert"]});
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:Array(6).fill("smoke")}),/at most 5/);
  await assert.rejects(command("buyPersonalClip",p,{itemId:item.id,clipType:"extended",rounds:FIVE}),/List the clip's 10 grenades/);assert.equal(actorFunds(p),1000);
  assert.match(await command("buyPersonalClip",p,{itemId:item.id,clipType:"extended",rounds:TEN}),/added for \$520/);assert.equal(actorFunds(p),480);const spare=p.items.at(-1);
  const load=()=>personalLoad(p.items.contents),before=load();
  await command("start");await command("reloadPersonal",p,{itemId:item.id,clipId:spare.id});await phases(5);
  assert.deepEqual(item.system.grenadeRounds,TEN);assert.deepEqual(item.system.ammunition,{value:10,max:10});assert.equal(item.system.clipType,"extended");assert.equal(item.system.ge,3);
  assert.deepEqual(spare.system.grenadeRounds,["inert"]);assert.deepEqual(spare.system.ammunition,{value:1,max:5});assert.equal(spare.system.ge,1);assert.equal(spare.system.cost,55);assert.equal(load(),before);
  await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});assert.deepEqual(item.system.grenadeRounds,TEN.slice(1));assert.deepEqual(item.system.ammunition,{value:9,max:10});
  await command("next");await phases(4);await command("reloadPersonal",p,{itemId:item.id,clipId:spare.id});await phases(5);
  assert.equal(item.system.ge,2);assert.equal(item.system.ammunition.max,5);assert.deepEqual(item.system.grenadeRounds,["inert"]);assert.equal(spare.system.ge,2);assert.equal(spare.system.cost,80+440-20);
  await command("end");await command("loadPersonalGrenadeLauncher",p,{itemId:spare.id,rounds:["smoke"],paid:true});
  assert.equal(spare.system.ammunition.value,10);assert.equal(spare.system.cost,520);
  item.system.ammunition.max=10;assert.match(personalLauncherSummary(item.system),/Invalid launcher record/);
});

test("the clip buttons send the chosen clip size, with a launcher's grenades",async()=>{
  const {readFileSync}=await import("node:fs"),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8"),body=sheet.match(/_clipInput\(target\) \{(.*)\}\n/)[1];
  const send=new Function("target",body),context={_input:()=>"extended",_launcherRounds:()=>["smoke"]};
  assert.deepEqual(send.call(context,{dataset:{itemId:"a",launcher:"true"}}),{itemId:"a",clipType:"extended",rounds:["smoke"]});
  assert.deepEqual(send.call(context,{dataset:{itemId:"b"}}),{itemId:"b",clipType:"extended"});
});

test("a component record keeps a launcher clip's grenades in Foundry's schema",async()=>{
  const {readFileSync}=await import("node:fs"),source=readFileSync(new URL("../module/data-models/records.mjs",import.meta.url),"utf8");
  assert.match(source.slice(source.indexOf("class ComponentData")),/grenadeRounds:new ArrayField\(new StringField\(\{blank:false\}\)\)/);
});

test("buying a clip needs its full ordered load and charges it once",async()=>{
  const {p,item}=await grenadier({funds:300});
  await assert.rejects(command("buyPersonalClip",p,{itemId:item.id,rounds:["smoke"]}),/List the clip's 5 grenades in load order/);
  await assert.rejects(command("buyPersonalClip",p,{itemId:item.id}),/List the clip's 5 grenades/);
  await assert.rejects(command("buyPersonalClip",p,{itemId:item.id,rounds:Array(5).fill("napalm")}),/grenade payload/);
  assert.equal(actorFunds(p),300);assert.equal(p.items.length,1);
  assert.match(await command("buyPersonalClip",p,{itemId:item.id,rounds:FIVE}),/added for \$270/);
  assert.equal(actorFunds(p),30);assert.deepEqual(p.items.at(-1).system.grenadeRounds,FIVE);
  await assert.rejects(command("buyPersonalClip",p,{itemId:item.id,rounds:FIVE}),/Insufficient campaign funds/);assert.equal(p.items.length,2);
});

for(const seated of [false,true])test(`a one-turn reload swaps the clip and its order ${seated?"in a vehicle":"on foot"}, and the removed clip keeps its grenades`,async()=>{
  const {p,item}=await grenadier({seated});
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["inert","smoke:impact"]});
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  await command("start");await command("reloadPersonal",p,{itemId:item.id,clipId:clip.id});
  await phases(4);assert.deepEqual(item.system.grenadeRounds,["inert","smoke:impact"]);assert.ok(p.system.personalOperation.encounter);
  await command("next");
  assert.deepEqual(p.system.personalOperation,{});
  assert.deepEqual(item.system.grenadeRounds,FIVE);assert.deepEqual(item.system.ammunition,{value:5,max:5});assert.equal(item.system.ge,2);
  assert.deepEqual(clip.system.grenadeRounds,["inert","smoke:impact"]);assert.deepEqual(clip.system.ammunition,{value:2,max:5});
  assert.equal(clip.system.cost,50+5+70);assert.equal(clip.system.ge,1);
  if(!seated){await command("firePersonalGrenadeLauncher",p,{itemId:item.id,x:0.25,y:2.5});assert.equal(saved.grenades[0].type,"smoke");assert.deepEqual(item.system.grenadeRounds,FIVE.slice(1));}
});

test("an empty launcher can be reloaded, and its emptied clip bought full again",async()=>{
  const {p,item}=await grenadier({funds:100});
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  await command("start");await command("reloadPersonal",p,{itemId:item.id,clipId:clip.id});await phases(5);
  assert.deepEqual(clip.system.grenadeRounds,[]);assert.equal(clip.system.ammunition.value,0);
  await assert.rejects(command("reloadPersonal",p,{itemId:item.id,clipId:clip.id}),/compatible loaded spare/);
  await command("end");
  await assert.rejects(command("refillPersonal",p,{itemId:clip.id}),/loading action/);
  assert.match(await command("loadPersonalGrenadeLauncher",p,{itemId:clip.id,rounds:["smoke","paint"],paid:true}),/\(\$40 paid\)/);
  assert.equal(actorFunds(p),60);assert.deepEqual(clip.system.grenadeRounds,["smoke","paint"]);assert.equal(clip.system.ammunition.value,2);assert.equal(clip.system.cost,90);
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:clip.id,rounds:Array(4).fill("smoke"),paid:true}),/5-round capacity/);
  await command("loadPersonalGrenadeLauncher",p,{itemId:clip.id,rounds:[]});assert.equal(clip.system.cost,50);assert.equal(clip.system.ammunition.value,0);
  await command("loadPersonalGrenadeLauncher",p,{itemId:item.id,rounds:["smoke"]});assert.equal(item.system.cost,300);
});

test("a clip cannot be fired, loaded while stored, or swapped when either load order is damaged",async()=>{
  const {p,item}=await grenadier();
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  await command("setupPersonal",p,{preset:"vest",initialMode:"worn"});const vest=p.items.at(-1);
  clip.system.storedIn=vest.id;await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:clip.id,rounds:["smoke"]}),/Retrieve this clip/);clip.system.storedIn="";
  await command("start");
  await assert.rejects(command("firePersonalGrenadeLauncher",p,{itemId:clip.id,x:0.25,y:2.5}),/Choose a hand-held grenade launcher/);
  clip.system.grenadeRounds=FIVE.slice(1);
  await assert.rejects(command("reloadPersonal",p,{itemId:item.id,clipId:clip.id}),/exact grenade load order/);
  clip.system.grenadeRounds=[...FIVE];item.system.ammunition.value=1;
  assert.match(personalReloadBlocker({person:p,weapon:item,spares:[clip],state:saved,actors:game.actors}).reason,/exact grenade load order/);
  await assert.rejects(command("reloadPersonal",p,{itemId:item.id,clipId:clip.id}),/exact grenade load order/);
  assert.equal(p.system.lastFired,"");
});

test("an encounter that starts while a clip is loaded restores its grenades and its value",async()=>{
  const {p,item}=await grenadier();
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1),update=clip.update.bind(clip);let first=true;
  clip.update=async changes=>{const result=await update(changes);if(first){first=false;const {setSaved}=await import("./support/gameplay-fixture.mjs");setSaved({...saved,active:true});}return result;};
  await assert.rejects(command("loadPersonalGrenadeLauncher",p,{itemId:clip.id,rounds:["smoke"]}),/encounter started/);
  assert.deepEqual(clip.system.grenadeRounds,FIVE);assert.equal(clip.system.cost,270);
});

test("a launcher takes only a launcher clip, and an equal-count exchange that was dropped is reported",async()=>{
  const {p,item}=await grenadier();
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  clip.system.kind="personalShell";await command("start");
  await assert.rejects(command("reloadPersonal",p,{itemId:item.id,clipId:clip.id}),/compatible loaded spare/);await command("end");
  await command("setupPersonal",p,{preset:"rifle"});const rifle=p.items.at(-1);
  await command("setupPersonalClip",p,{itemId:rifle.id,clipType:"extended"});const spare=p.items.at(-1);spare.system.ammunition.value=rifle.system.ammunition.value;
  await command("start");await command("reloadPersonal",p,{itemId:rifle.id,clipId:spare.id});p.updateEmbeddedDocuments=async()=>[];
  const type=rifle.system.clipType||"standard";await phases(4);
  assert.match(await command("next"),/reload cancelled; the clip exchange was not confirmed saved/);assert.equal(rifle.system.clipType||"standard",type);
});

test("clip exchanges are one write, and a rejected or dropped write reports without moving grenades",async()=>{
  const {p,item}=await grenadier();
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  await command("start");
  const original=p.updateEmbeddedDocuments;let writes=[];
  for(const reject of [true,false]) {
    writes=[];p.updateEmbeddedDocuments=async(type,rows)=>{writes.push(rows.map(row=>row._id));if(reject)throw new Error("database offline");return [];};
    await command("reloadPersonal",p,{itemId:item.id,clipId:clip.id});await phases(5);
    assert.deepEqual(writes,[[item.id,clip.id]]);
    assert.deepEqual(item.system.grenadeRounds,[]);assert.deepEqual(clip.system.grenadeRounds,FIVE);assert.deepEqual(p.system.personalOperation,{});
  }
  p.updateEmbeddedDocuments=original;
});

test("the sheet offers clips and reloading for the launcher and loading for its clips",async()=>{
  foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
  const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");
  const {p,item}=await grenadier();
  await command("setupPersonalClip",p,{itemId:item.id,rounds:FIVE});const clip=p.items.at(-1);
  const rows=personalEquipmentRows(p,{id:"sheet",state:saved,actors:game.actors}),launcher=rows.find(row=>row.id===item.id),spare=rows.find(row=>row.id===clip.id);
  assert.equal(launcher.reloadable,true);assert.equal(launcher.weapon,false);assert.deepEqual(launcher.spares.map(entry=>entry.value),[clip.id]);
  assert.equal(spare.launcher,false);assert.equal(spare.launcherLoad,true);assert.equal(spare.refillable,false);assert.equal(spare.launcherUsable,true);assert.equal(spare.launcherPurchasable,false);assert.ok(spare.launcherLoadLabel);
  assert.equal(spare.resource,personalLauncherSummary(clip.system));assert.match(spare.resource,/smoke.*paint:impact/);
  clip.system.grenadeRounds=["smoke"];clip.system.ammunition.value=1;assert.equal(personalLauncherHasRoom(clip.system),true);
  assert.equal(launcher.clipsOffered,true);
  for(const change of [{storedIn:"pack"},{quantity:2},{durability:{value:0,max:1}}]) {
    const before={...item.system};Object.assign(item.system,change);
    // The rounds input is not shown for this launcher, so the clip buttons that read it are not either.
    const row=personalEquipmentRows({...p,uuid:p.uuid,system:p.system,items:Object.assign([item],{contents:[item],get:id=>id===item.id?item:undefined})},{id:"sheet",state:saved,actors:game.actors})[0];
    assert.equal(row.launcherUsable,false);assert.equal(row.clipsOffered,false);item.system=before;
  }
  const {readFileSync}=await import("node:fs"),template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  // The reload controls are no longer nested in the ordinary firearm's block, which the launcher does not show.
  assert.match(template,/Fire personal weapon<\/button>\{\{\/if\}\}\{\{#if reloadable\}\}<label>Loaded spare/);
  assert.match(template,/data-action="buyPersonalClip" data-item-id="\{\{id\}\}"\{\{#if launcher\}\} data-launcher="true"\{\{\/if\}\}/);
});
