// SPDX-License-Identifier: GPL-3.0-only
// Issue #36: a tripod weapon could be fired, deployed and reloaded by command
// only. These tests hold the sheet's controls and their explanations to the
// tripod services' own behavior.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {tripodFireBlocker,tripodChangeBlocker,tripodReloadBlocker,tripodReloadMagazines,tripodReloadable,personalFireBlocker,personalTurnKey} from "../module/rules/personal-readiness.mjs";
import {tripodRowContext,tripodPurchaseContext,tripodPurchase,tripodSelection} from "../module/sheets/tripod-controls.mjs";
import {eligibleTripodPresets,TRIPOD_GUNSHIELD_MAX_POINTS} from "../module/rules/personal-tripods.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {sidecarConstruction} from "../module/rules/cycles-trikes.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {attackNumberKeys} from "../module/sheets/attack-inputs.mjs";
import {phaseStamp} from "../module/rules/hazards.mjs";
import {resetGameplay,driver,vehicle,token,command,scene,saved,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);
resetGameplay();
foundry.applications??={api:{HandlebarsApplicationMixin:Base=>Base},sheets:{ActorSheetV2:class{},ItemSheetV2:class{}}};
const {personalEquipmentRows}=await import("../module/sheets/record-sheet.mjs");

const fire=(person,weapon)=>tripodFireBlocker({person,weapon,items:person.items,state:saved,actors:game.actors});
const move=(person,item,mode)=>tripodChangeBlocker({person,item,mode,items:person.items,state:saved});
const reload=(person,weapon)=>tripodReloadBlocker({person,weapon,items:person.items,state:saved});
// The explanation's reason must be the service's own refusal for the same state.
async function sameRefusal(explained,run,label) {
  assert.ok(explained,`${label}: an explanation is shown`);
  await assert.rejects(run(),error=>{assert.equal(error.message,explained.reason,label);return true;});
}
// An operator on foot with a tripod machine gun and one external magazine, 4 inches from a target.
async function fixture({preset="gun",deployed=true,start=true,magazine=true}={}) {
  const p=driver("Operator"),q=driver("Target");p.system.pedestrian={pace:"stationary"};q.system.pedestrian={pace:"stationary"};game.actors.push(p,q);
  token(p,0,400,0);const target=token(q,0,0,0);canvas.scene=scene;
  await command("setupTripod",p,{preset});const weapon=p.items.at(-1);
  if(deployed)await command("changeTripod",p,{itemId:weapon.id,mode:"laidDown"});
  let mag=null;
  if(magazine){await command("setupTripodMagazine",p,{itemId:weapon.id,initialMode:"laidDown"});mag=p.items.at(-1);}
  if(start)await command("start");
  return {p,q,weapon,mag,target,
    shoot:(extra={})=>command("fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,modifier:10,...extra}),
    change:(item,mode)=>command("changeTripod",p,{itemId:item.id,mode}),
    load:()=>command("reloadTripod",p,{itemId:weapon.id,magazineId:mag?.id})};
}

test("linked purchase charges once for both loads and the link and makes one deployable item",async()=>{
  const p=driver("Buyer");
  p.system.campaign={funds:4000,log:[]};
  game.actors.push(p);
  const values={tripodPreset:"gun",tripodGunshield:5},sheet={_input:key=>values[key]??""};
  assert.deepEqual(tripodPurchase(sheet),{preset:"gun",gunshieldArmor:5});
  values.tripodLinked_3="gun";
  assert.deepEqual(tripodPurchase(sheet),{preset:["gun","gun"],gunshieldArmor:5});
  await assert.rejects(command("buyTripod",p,{preset:["gun","rotary"]}),/at most two spaces/);
  assert.equal(fundsBalance(p.system.campaign),4000);
  const before=p.items.length;
  await command("buyTripod",p,tripodPurchase(sheet));
  assert.equal(p.items.length,before+1);
  assert.equal(fundsBalance(p.system.campaign),700);
  const weapon=p.items.at(-1);
  assert.equal(weapon.system.ge,6);
  assert.equal(weapon.system.tripodShield.value,5);
  const offered=tripodPurchaseContext({allowed:item=>item===PRESETS.gun});
  assert.deepEqual(offered.tripodOptions.map(entry=>entry.value),["gun"]);
  assert.deepEqual(offered.tripodSlots,[2,3,4,5,6]);
});

test("the whole linked set must be ready before rolling, then both guns fire for one action",async()=>{
  const f=await fixture({preset:["gun","gun"]});
  const data=f.weapon.system;
  data.tripodLinked[0].rounds=0;
  let rolls=0;
  const Base=Roll;
  globalThis.Roll=class extends Base {async evaluate(){rolls++;return super.evaluate();}};
  try {
    await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"empty second barrel");
    assert.equal(rolls,0);
    assert.equal(data.ammunition.value,20);
    assert.equal(saved.pending.length,0);
    data.tripodLinked[0].rounds=12;
    const report=await f.shoot();
    assert.equal(rolls,4);
    assert.equal(report.match(/2d6 /g).length,2);
    assert.equal(saved.pending.filter(hit=>hit.weapon).length,2);
    assert.equal(f.weapon.system.ammunition.value,19);
    const [other]=f.weapon.system.tripodLinked;
    assert.equal(other.rounds,11);
    assert.equal(other.lastFired,f.p.system.lastFired);
    assert.equal(other.sustained,1);
    assert.equal(other.lastTarget,f.target.uuid);
    await assert.rejects(f.shoot(),/already/);
    assert.equal(rolls,4);
  } finally {globalThis.Roll=Base;}
});

for(const {second,weight,cost,remaining} of [
  {second:"gun",weight:400,cost:3250,remaining:395},
  // 20 rounds at $25 and 2.5 lb, plus 10 at $5 and 1 lb. One round leaves each gun.
  {second:"scatterGun",weight:300,cost:2745,remaining:296.5}
])test(`linked gun + ${second} cargo counts full loads in designs and remaining loads on the sheet`,async()=>{
  if(second==="scatterGun") {
    const get=game.settings.get;
    game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:get(scope,key);
  }
  const f=await fixture({preset:["gun",second],magazine:false});
  const resource=()=>tripodRowContext({sheetId:"s",person:f.p,item:f.weapon,items:f.p.items,state:saved,actors:game.actors}).resource;
  const checkDesign=()=>{
    const cargo={type:"weapon",system:{...f.weapon.system,location:"cargo"}};
    for(const design of [items=>construction({body:"van",items}),items=>sidecarConstruction({body:"cycleHeavy",frame:"heavySidecar",items})]) {
      const base=design([]),loaded=design([cargo]);
      assert.equal(loaded.weight-base.weight,weight);
      assert.equal(loaded.cost-base.cost,cost);
    }
  };
  checkDesign();
  assert.ok(resource().endsWith(` ${weight} lb`));
  await f.shoot();
  assert.ok(resource().endsWith(` ${remaining} lb`));
  checkDesign();
});

test("a mixed volley applies the called tire and manual modifier only to the aimed weapon",async()=>{
  const p=driver("Operator"),drv=driver("Driver"),targetVehicle=vehicle("Target",drv);
  p.system.pedestrian={pace:"stationary"};
  game.actors.push(p,drv,targetVehicle);
  token(p,0,400,0);
  const target=token(targetVehicle,0,0,0);
  canvas.scene=scene;
  await command("setupTripod",p,{preset:["gun","microLauncher"],initialMode:"laidDown"});
  const weapon=p.items.at(-1);
  await command("start");
  const report=await command("fireTripod",p,{itemId:weapon.id,targetUuid:target.uuid,targetType:"tire",tire:0,modifier:10});
  const modifiers=[...report.matchAll(/modifiers (\{[^}]*\})/g)].map(match=>JSON.parse(match[1]));
  assert.deepEqual(modifiers.map(({location,other})=>[location,other]),[[-3,10],[0,0]]);
  assert.equal(saved.pending.filter(hit=>hit.wheelDamage).length,1);
});

test("a magazine addresses one numbered member, including two of the same type",async()=>{
  const f=await fixture({preset:["gun","gun"],start:false});
  f.weapon.system.ammunition.value=16;
  f.weapon.system.tripodLinked[0].rounds=8;
  const row=tripodRowContext({sheetId:"s",person:f.p,item:f.weapon,items:f.p.items,state:saved});
  assert.match(row.resource,/16 \/ 20 rounds.*8 \/ 20 rounds/);
  assert.equal(row.tripodFeeds.length,2);
  assert.notEqual(row.tripodFeeds[0].suffix,row.tripodFeeds[1].suffix);
  const payload=tripodSelection({dataset:{itemId:f.weapon.id,member:"1"}});
  await command("reloadTripod",f.p,{...payload,magazineId:f.mag.id});
  assert.equal(f.weapon.system.ammunition.value,16);
  assert.equal(f.weapon.system.tripodLinked[0].rounds,20);
  assert.equal(f.mag.system.ammunition.value,8);
  await assert.rejects(command("setupTripodMagazine",f.p,{...payload,member:2}),/Tripod weapon number/);
});

test("every numbered reload reflects the shared mount's condition",async()=>{
  const f=await fixture({preset:["gun","gun"],start:false});
  f.weapon.system.durability.value=0;
  f.weapon.system.tripodLinked[0].rounds=1;
  const row=tripodRowContext({sheetId:"s",person:f.p,item:f.weapon,items:f.p.items,state:saved});
  assert.equal(row.tripodFeeds.length,2);
  for(const feed of row.tripodFeeds)assert.match(feed.tripodReloadUnavailable,/destroyed/);
  await assert.rejects(command("reloadTripod",f.p,{itemId:f.weapon.id,member:1,magazineId:f.mag.id}),/operational tripod/);
});

test("smoke blocking the second weapon cancels the entire mixed volley",async()=>{
  const f=await fixture({preset:["gun","lightLaser"],magazine:false});
  await f.p.createEmbeddedDocuments("Item",[{name:"Battery",type:"component",system:{
    kind:"tripodBattery",personal:true,wearMode:"carried",ge:3,power:{value:3,max:12},durability:{value:2,max:2}
  }}]);
  roadDrawing({x:-150,y:180,rotation:0,shape:{width:400,height:100},flags:{"ballistic-asphalt":{hazard:{kind:"smoke",created:1,checked:[]}}}});
  await assert.rejects(f.shoot(),/cloud blocks this laser/);
  assert.equal(f.p.items.at(-1).system.power.value,3);
  assert.equal(f.weapon.system.ammunition.value,20);
  assert.notEqual(f.p.system.lastFired,personalTurnKey(saved));
  assert.equal(saved.pending.length,0);
});

test("a mixed set buys the correct magazine and only the aimed type gets the gunner's bonuses",async()=>{
  const f=await fixture({preset:["gun","microLauncher"],start:false});
  f.p.system.gunnery=2;
  const member={itemId:f.weapon.id,member:1};
  f.weapon.system.tripodLinked[0].rounds=8;
  await assert.rejects(command("reloadTripod",f.p,{...member,magazineId:f.mag.id}),/does not match/);
  await command("setupTripodMagazine",f.p,member);
  const mag=f.p.items.at(-1);
  assert.equal(mag.system.personalProfile,"microLauncher");
  await command("reloadTripod",f.p,{...member,magazineId:mag.id});
  await command("start");
  const report=await f.shoot();
  assert.match(report,/"skill":2.*\(unaimed\).*"skill":0/);
  assert.equal(f.weapon.system.tripodLinked[0].rounds,9);
  assert.equal(f.weapon.system.tripodLinked[0].sustained,0);
});

test("linked beams need and spend the combined draw on the selected battery",async()=>{
  const f=await fixture({preset:["lightLaser","lightLaser"],magazine:false});
  await f.p.createEmbeddedDocuments("Item",[{name:"Battery",type:"component",system:{
    kind:"tripodBattery",personal:true,wearMode:"carried",ge:3,power:{value:1,max:12},durability:{value:2,max:2}
  }}]);
  const battery=f.p.items.at(-1);
  await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"combined draw");
  assert.equal(battery.system.power.value,1);
  battery.system.power.value=3;
  await f.shoot({batteryId:battery.id});
  assert.equal(battery.system.power.value,1);
  assert.equal(saved.pending.filter(hit=>hit.laser).length,2);
});

test("the gap: the hand-weapon action refuses a tripod weapon, and the sheet now offers the tripod action instead",async()=>{
  const f=await fixture();
  await assert.rejects(command("personalAttack",f.p,{itemId:f.weapon.id,targetUuid:f.target.uuid}),/Use the tripod firing action/);
  assert.match(personalFireBlocker({person:f.p,weapon:f.weapon,items:f.p.items,state:saved,actors:game.actors}).reason,/Use the tripod firing action/);
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  // The three commands have handlers.
  for(const action of ["fireTripod","changeTripod","reloadTripod"])assert.match(sheet,new RegExp(`\\n        ${action}: function\\(event,target\\) \\{return this\\._command\\("${action}",`),action);
  // Fire uses the map target and the shared aim inputs, as hand weapons do.
  assert.match(sheet,/\["meleeAttack","personalAttack","fireTripod",/);
  assert.deepEqual(attackNumberKeys("fireTripod",{targetType:"body"}),["personalModifier"]);
  assert.deepEqual(attackNumberKeys("fireTripod",{targetType:"tire"}),["personalModifier","personalTire"]);
});

test("a ready operator sees no explanations and all three commands succeed",async()=>{
  const f=await fixture();f.weapon.system.ammunition.value=15;
  assert.equal(fire(f.p,f.weapon),null);assert.equal(reload(f.p,f.weapon),null);assert.equal(move(f.p,f.weapon,"carried"),null);
  assert.match(await f.shoot(),/hit/);
  resetGameplay();const g=await fixture();g.weapon.system.ammunition.value=15;
  assert.match(await g.load(),/loaded 5 rounds/);
  resetGameplay();const h=await fixture({magazine:false});
  assert.match(await h.change(h.weapon,"carried"),/now carried; firing action used/);
});

test("Fire tripod weapon explanations are the service's refusals, on foot",async()=>{
  const cases=[
    ["unconscious",f=>{f.p.system.health.value=1;},/conscious/],
    ["pending equipment action",f=>{f.p.system.personalOperation={encounter:saved.id,owner:f.p.uuid,at:phaseStamp(saved)+5};},/completes/],
    ["boarding",f=>{f.p.system.boarding={encounter:saved.id};},/completes/],
    ["standing up",f=>{f.p.system.pedestrian.standingUntil=phaseStamp(saved)+5;},/completes/],
    ["sprinting",f=>{f.p.system.pedestrian.pace="sprint";},/pace/],
    ["not deployed",f=>{f.weapon.system.wearMode="carried";},/Deploy tripod/],
    ["grouped record",f=>{f.weapon.system.quantity=2;},/one record each/],
    ["bad damage",f=>{f.weapon.system.damage="lots";},/item sheet/],
    ["empty",f=>{f.weapon.system.ammunition.value=0;},/external tripod magazine/],
    ["destroyed",f=>{f.weapon.system.durability.value=0;},/between encounters/],
    ["weapon already fired",f=>{f.weapon.system.lastFired=personalTurnKey(saved);},/next turn/],
    ["character already fired",f=>{f.p.system.lastFired=personalTurnKey(saved);},/next turn/],
  ];
  for(const [label,arrange,remedy] of cases) {
    resetGameplay();const f=await fixture();arrange(f);
    const explained=fire(f.p,f.weapon);
    await sameRefusal(explained,()=>f.shoot(),label);
    assert.match(explained.remedy,remedy,`${label}: says what would make it legal`);
  }
});

test("a powered tripod weapon explains a missing or flat battery on foot",async()=>{
  const f=await fixture({preset:"lightLaser",magazine:false});
  await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"no battery");
  await f.p.createEmbeddedDocuments("Item",[{name:"Tripod battery",type:"component",system:{personal:true,kind:"tripodBattery",ge:0,wearMode:"laidDown",storagePose:f.weapon.system.storagePose,power:{value:0,max:5},durability:{value:1,max:1}}}]);
  const battery=f.p.items.at(-1);
  await sameRefusal(fire(f.p,f.weapon),()=>f.shoot(),"flat battery");
  battery.system.power.value=5;
  assert.equal(fire(f.p,f.weapon),null);assert.match(await f.shoot(),/Operator/);
  assert.equal(tripodReloadable(f.weapon),false,"a beam tripod takes no magazine");
  assert.equal(tripodRowContext({sheetId:"s",person:f.p,item:f.weapon,items:f.p.items,state:saved,actors:game.actors}).tripodReloads,false);
});

test("Fire tripod weapon explanations are the service's refusals, aboard a vehicle",async()=>{
  const drv=driver("Driver"),pax=driver("Passenger"),foe=driver("Foe");foe.system.pedestrian={pace:"stationary"};
  const van=vehicle("Van",drv);van.system.design.body="van";van.system.crew.push({actorId:pax.id,role:"passenger"});
  pax.system.onFoot=false;pax.system.seatedVehicle=van.uuid;game.actors.push(drv,pax,foe,van);
  token(van,0,400,0);const target=token(foe,400,400,0);canvas.scene=scene;
  await command("setupTripod",pax,{preset:"gun"});const tripod=pax.items.at(-1);
  const shoot=()=>command("fireTripod",pax,{itemId:tripod.id,targetUuid:target.uuid,firingSide:"right",modifier:10});
  await command("start");
  await sameRefusal(fire(pax,tripod),shoot,"ordinary passenger");
  await command("end");await command("crew",van,{person:pax.id,role:"tripodGunner"});await command("start");
  tripod.system.wearMode="laidDown";tripod.system.storagePose={scene:scene.id,x:0,y:4,scale:100};
  await sameRefusal(fire(pax,tripod),shoot,"left on the ground");
  tripod.system.wearMode="carried";tripod.system.storagePose={};
  van.system.destroyed=true;await sameRefusal(fire(pax,tripod),shoot,"destroyed vehicle");van.system.destroyed=false;
  pax.system.seatedVehicle="Actor.elsewhere";await sameRefusal(fire(pax,tripod),shoot,"no recorded seat");pax.system.seatedVehicle=van.uuid;
  assert.equal(fire(pax,tripod),null);assert.match(await shoot(),/hit/);
});

test("Deploy and Pick up explanations are the service's refusals",async()=>{
  const f=await fixture({deployed:false,magazine:false});
  assert.equal(move(f.p,f.weapon,"laidDown"),null);
  f.p.system.pedestrian.pace="sprint";await sameRefusal(move(f.p,f.weapon,"laidDown"),()=>f.change(f.weapon,"laidDown"),"sprinting");f.p.system.pedestrian.pace="stationary";
  f.p.system.lastFired=personalTurnKey(saved);await sameRefusal(move(f.p,f.weapon,"laidDown"),()=>f.change(f.weapon,"laidDown"),"firing action used");f.p.system.lastFired="";
  f.weapon.system.durability.value=0;await sameRefusal(move(f.p,f.weapon,"laidDown"),()=>f.change(f.weapon,"laidDown"),"destroyed");f.weapon.system.durability.value=f.weapon.system.durability.max;
  await sameRefusal(move(f.p,f.weapon,"carried"),()=>f.change(f.weapon,"carried"),"already carried");
  assert.match(await f.change(f.weapon,"laidDown"),/now deployed; firing action used/);
  // Picking it up again must fit the carrying limit: a second carried tripod leaves no room.
  await command("end");await command("setupTripod",f.p,{preset:"gun"});
  await sameRefusal(move(f.p,f.weapon,"carried"),()=>f.change(f.weapon,"carried"),"over the carrying limit");
});

test("Reload tripod weapon explanations are the service's refusals",async()=>{
  const f=await fixture();
  await sameRefusal(reload(f.p,f.weapon),f.load,"already full");
  f.weapon.system.ammunition.value=10;assert.equal(reload(f.p,f.weapon),null);
  f.p.system.lastFired=personalTurnKey(saved);await sameRefusal(reload(f.p,f.weapon),f.load,"firing action used");f.p.system.lastFired="";
  f.weapon.system.wearMode="carried";await sameRefusal(reload(f.p,f.weapon),f.load,"not deployed");f.weapon.system.wearMode="laidDown";
  f.weapon.system.durability.value=0;await sameRefusal(reload(f.p,f.weapon),f.load,"destroyed");f.weapon.system.durability.value=f.weapon.system.durability.max;
  f.mag.system.ammunition.value=0;
  assert.equal(tripodReloadMagazines(f.weapon,f.p.items).length,0);
  assert.match(reload(f.p,f.weapon).reason,/Choose an available external tripod magazine/);
  await assert.rejects(f.load(),/magazine is empty/);
  f.mag.system.ammunition.value=20;
  assert.match(await f.load(),/loaded 10 rounds/);
});

test("the row view names one position change, lists matching magazines and gives unique description ids",async()=>{
  const f=await fixture();f.weapon.system.ammunition.value=10;f.p.system.health.value=1;
  const row=tripodRowContext({sheetId:"sheet-1",person:f.p,item:f.weapon,items:f.p.items,state:saved,actors:game.actors,labels:new Map([[f.weapon.id,"Tripod machine gun, weapon 1 of 1"]])});
  assert.equal(row.tripod,true);assert.equal(row.tripodMagazine,false);assert.equal(row.tripodPosition,"deployed");
  assert.deepEqual([row.tripodMoveMode,row.tripodMoveText,row.tripodMoveLabel],["carried","Pick up tripod","Pick up tripod: Tripod machine gun, weapon 1 of 1"]);
  assert.equal(row.tripodFireUnavailable,"This character cannot act. The character must be conscious and not stunned.");
  assert.deepEqual([...row.tripodMagazines],[{value:f.mag.id,label:`${f.mag.name} · 20 rounds · deployed`}]);
  const ids=[row.tripodFireHelpId,row.tripodMoveHelpId,row.tripodReloadHelpId];
  assert.deepEqual(ids,[`sheet-1-tripod-fire-unavailable-${f.weapon.id}`,`sheet-1-tripod-move-unavailable-${f.weapon.id}`,`sheet-1-tripod-reload-unavailable-${f.weapon.id}`]);
  const mag=tripodRowContext({sheetId:"sheet-1",person:f.p,item:f.mag,items:f.p.items,state:saved,actors:game.actors});
  assert.equal(mag.tripodMagazine,true);assert.equal(mag.tripod,false);assert.equal(mag.tripodMoveText,"Pick up tripod magazine");assert.equal(mag.tripodReloads,false);
  assert.notEqual(mag.tripodMoveHelpId,row.tripodMoveHelpId);
  f.p.system.health.value=f.p.system.health.max;
  // Between encounters there is no Fire explanation, and gear moves freely.
  const idle=tripodRowContext({sheetId:"sheet-1",person:f.p,item:f.weapon,items:f.p.items,state:{...saved,active:false},actors:game.actors});
  assert.deepEqual([idle.tripodFireUnavailable,idle.tripodMoveUnavailable,idle.tripodReloadUnavailable],["","",""]);
  // Any other item gets nothing.
  assert.deepEqual(tripodRowContext({sheetId:"sheet-1",person:f.p,item:{id:"x",type:"weapon",name:"Pistol",system:{personal:true,kind:"personalWeapon"}},items:f.p.items,state:saved}),{});
});

test("the sheet's rows give tripod gear the tripod controls and none of the hand-weapon ones",async()=>{
  const f=await fixture();f.weapon.system.ammunition.value=10;
  await command("end");await command("setupTripodMagazine",f.p,{itemId:f.weapon.id,initialMode:"laidDown"});await command("setupPersonal",f.p,{preset:"heavyPistol"});await command("start");
  const rows=personalEquipmentRows(f.p,{id:"sheet-1",state:saved,actors:game.actors});
  const row=rows.find(entry=>entry.id===f.weapon.id),mags=rows.filter(entry=>entry.tripodMagazine),pistol=rows.find(entry=>!entry.tripod&&!entry.tripodMagazine);
  // Fire personal weapon, Start reload, spare clips and Refill all refuse a tripod, so none is offered.
  assert.deepEqual([row.tripod,row.weapon,row.reloadable,row.clipsOffered,row.refillable],[true,false,false,false,false]);
  assert.equal(row.personalFireUnavailable,undefined);assert.equal(row.tripodFireUnavailable,"");assert.equal(row.tripodReloads,true);
  assert.equal(mags.length,2);
  // A magazine's row shows its rounds, as a spare clip's does.
  for(const mag of mags)assert.equal(mag.resource,"20 / 20 rounds");assert.equal(row.resource,"10 / 20 rounds");
  for(const mag of mags)assert.deepEqual([mag.weapon,mag.reloadable,mag.clipsOffered,mag.refillable],[false,false,false,false]);
  // Two magazines with the same name are told apart in the list and on their buttons.
  assert.equal(new Set(row.tripodMagazines.map(option=>option.label)).size,2);
  assert.match(row.tripodMagazines[0].label,/Magazine 1 of 2 · 20 rounds · deployed$/);
  assert.equal(new Set(mags.map(mag=>mag.tripodMoveLabel)).size,2);
  // A hand weapon keeps its own controls and gets no tripod ones.
  assert.deepEqual([pistol.weapon,pistol.reloadable,pistol.tripod],[true,true,undefined]);
  // A beam tripod takes no magazine and shows no reload control of either kind.
  resetGameplay();const g=await fixture({preset:"lightLaser",magazine:false});
  const beam=personalEquipmentRows(g.p,{id:"sheet-1",state:saved,actors:game.actors}).find(entry=>entry.id===g.weapon.id);
  assert.deepEqual([beam.tripod,beam.weapon,beam.reloadable,beam.tripodReloads],[true,false,false,false]);
});

test("an empty tripod weapon that takes no magazine is not told to reload, and a beam tripod aboard needs vehicle power",async()=>{
  const f=await fixture({magazine:false});f.weapon.system.ammunition.value=0;f.weapon.system.disposable=true;
  const empty=fire(f.p,f.weapon);await sameRefusal(empty,()=>f.shoot(),"empty disposable");assert.doesNotMatch(empty.remedy,/magazine/);
  resetGameplay();
  const drv=driver("Driver"),pax=driver("Gunner"),foe=driver("Foe");foe.system.pedestrian={pace:"stationary"};
  const van=vehicle("Van",drv);van.system.design.body="van";van.system.crew.push({actorId:pax.id,role:"tripodGunner"});
  pax.system.onFoot=false;pax.system.seatedVehicle=van.uuid;game.actors.push(drv,pax,foe,van);
  token(van,0,400,0);const target=token(foe,400,400,0);canvas.scene=scene;
  await command("setupTripod",pax,{preset:["lightLaser","lightLaser"]});const laser=pax.items.at(-1);
  van.items.unshift({id:"broken-plant",type:"component",system:{kind:"plant",location:"equipment",durability:{value:0,max:10}}});
  await command("start");
  await sameRefusal(fire(pax,laser),()=>command("fireTripod",pax,{itemId:laser.id,targetUuid:target.uuid,firingSide:"right"}),"no vehicle beam power");
  van.items[0].system.durability.value=10;
  van.system.power.value=1;
  const volley=()=>command("fireTripod",pax,{itemId:laser.id,targetUuid:target.uuid,firingSide:"right",modifier:10});
  await sameRefusal(fire(pax,laser),volley,"insufficient shared plant power");
  assert.equal(van.system.power.value,1);
  van.system.power.value=3;
  await volley();
  assert.equal(van.system.power.value,1);
});

test("the explanations read records without changing them",async()=>{
  const f=await fixture();f.weapon.system.ammunition.value=0;
  const before=JSON.stringify([f.p.system,f.p.items.map(item=>item.system),saved]);
  fire(f.p,f.weapon);reload(f.p,f.weapon);move(f.p,f.weapon,"carried");tripodRowContext({sheetId:"s",person:f.p,item:f.weapon,items:f.p.items,state:saved,actors:game.actors});
  assert.equal(JSON.stringify([f.p.system,f.p.items.map(item=>item.system),saved]),before);
});

test("the template gives each tripod command a native button tied to its explanation",()=>{
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const [flag,id,action] of [["tripodFireUnavailable","tripodFireHelpId","fireTripod"],["tripodReloadUnavailable","tripodReloadHelpId","reloadTripod"],["tripodMoveUnavailable","tripodMoveHelpId","changeTripod"]]) {
    assert.match(template,new RegExp(`\\{\\{#if ${flag}\\}\\}<p id="\\{\\{${id}\\}\\}" class="ba-action-unavailable"[^>]*>[^<]*\\{\\{${flag}\\}\\}</p>\\{\\{/if\\}\\}`),flag);
    assert.match(template,new RegExp(`<button type="button" data-action="${action}"[^>]*\\{\\{#if ${flag}\\}\\} aria-describedby="\\{\\{${id}\\}\\}"\\{\\{/if\\}\\}>`),action);
    assert.doesNotMatch(template,new RegExp(`\\{\\{\\{${flag}\\}\\}\\}`),`${flag} is escaped`);
  }
  // Fire shows only during an encounter; the magazine choice is a labelled native select.
  assert.match(template,/\{\{#if tripod\}\}.*\{\{#if \.\.\/encounterActive\}\}.*data-action="fireTripod"/);
  assert.match(template,/<label>External magazine<select data-input="tripodMagazine_\{\{suffix\}\}" aria-label="External magazine for \{\{tripodLabel\}\}">/);
  assert.match(template,/data-action="changeTripod" data-item-id="\{\{id\}\}" data-mode="\{\{tripodMoveMode\}\}" aria-label="\{\{tripodMoveLabel\}\}"/);
});

// Getting a tripod at all: setupTripod, buyTripod and the two magazine commands had no control either.
test("the tripod and magazine purchase commands have handlers and native controls between encounters",()=>{
  const sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8"),template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8");
  for(const action of ["setupTripod","buyTripod"]) {
    assert.match(sheet,new RegExp(`\\n        ${action}: function\\(\\) \\{return this\\._command\\("${action}",tripodPurchase\\(this\\)\\);\\},`),action);
    assert.match(template,new RegExp(`<button type="button" data-action="${action}">`),action);
  }
  for(const action of ["setupTripodMagazine","buyTripodMagazine"]) {
    assert.match(sheet,new RegExp(`\\n        ${action}: function\\(event,target\\) \\{return this\\._command\\("${action}",tripodSelection\\(target\\)\\);\\},`),action);
    assert.match(template,new RegExp(`<button type="button" data-action="${action}" data-item-id="\\{\\{id\\}\\}" data-member="\\{\\{member\\}\\}" data-suffix="\\{\\{suffix\\}\\}" aria-label="[^"]*\\{\\{tripodLabel\\}\\}">`),action);
  }
  // Both lists are labelled native selects, offered only between encounters; magazines only for weapons that take one.
  assert.match(template,/\{\{#unless encounterActive\}\}.*\{\{#if tripodPresets\.length\}\}.*<label>Tripod weapon<select data-input="tripodPreset">.*<label>Tripod gunshield armor<select data-input="tripodGunshield">.*\{\{\/if\}\}\{\{else\}\}/);
  assert.match(template,/\{\{#each tripodFeeds\}\}.*\{\{#unless \.\.\/\.\.\/encounterActive\}\}(?:\{\{#if tripodMagazineNote\}\}<p>\{\{tripodMagazineNote\}\}<\/p>\{\{\/if\}\})<div class="ba-buttons"><button type="button" data-action="setupTripodMagazine"/);
  // A spoken visible label must be found in the accessible name: every aria-label on a tripod button starts with the button's text.
  const named=[...template.matchAll(/<button type="button" data-action="(?:\w*Tripod\w*)"[^>]*aria-label="([^"]*)"[^>]*>([^<]+)<\/button>/g)];
  assert.ok(named.length>=5);
  for(const [,label,text] of named)assert.ok(label.startsWith(text.startsWith("{{")?text.replace(/Text}}$/,""):`${text}: `),`"${label}" begins with "${text}"`);
});

test("the purchase list offers each allowed tripod weapon at the price the service charges",async()=>{
  const view=tripodPurchaseContext();
  assert.deepEqual(view.tripodPresets.map(option=>option.value).sort(),eligibleTripodPresets().sort());
  assert.deepEqual(view.tripodShields.map(option=>option.value),Array.from({length:TRIPOD_GUNSHIELD_MAX_POINTS+1},(_,points)=>points));
  assert.equal(view.tripodShields[0].label,"No gunshield");assert.equal(view.tripodShields[5].label,"5 points · +$50 · +20 lb · +1 GE");assert.match(view.tripodShields[1].label,/^1 point · /);
  // The list follows the world's publications and uses the sheet's own labels.
  const narrowed=tripodPurchaseContext({allowed:preset=>preset===PRESETS.gun,labelOf:preset=>`[${preset.name}]`});
  assert.equal(narrowed.tripodPresets.length,1);assert.match(narrowed.tripodPresets[0].label,/^\[.*\] · 5 GE · \$\d+$/);
  // A beam weapon says it needs a battery on foot.
  assert.match(view.tripodPresets.find(option=>option.value==="lightLaser").label,/needs a tripod battery on foot$/);
  // The listed price is what Buy loaded tripod takes from the character's funds, with no gunshield.
  const buyer=driver("Buyer");buyer.system.campaign={funds:9000,log:[]};game.actors.push(buyer);
  const listed=Number(/\$(\d+)/.exec(view.tripodPresets.find(option=>option.value==="gun").label)[1]);
  await command("buyTripod",buyer,{preset:"gun",gunshieldArmor:Number(view.tripodShields[0].value)});
  assert.equal(9000-fundsBalance(buyer.system.campaign),listed);
  // Setup with a gunshield takes the select's number, and a magazine can then be added from the row's buttons.
  const other=driver("Other");game.actors.push(other);
  await command("setupTripod",other,{preset:"gun",gunshieldArmor:Number(view.tripodShields[5].value)});
  const tripod=other.items.at(-1);assert.equal(tripod.system.tripodShield.value,5);
  // A gunshield's listed surcharge is what the service adds to the price.
  const shielded=driver("Shielded");shielded.system.campaign={funds:9000,log:[]};game.actors.push(shielded);
  await command("buyTripod",shielded,{preset:"gun",gunshieldArmor:Number(view.tripodShields[5].value)});
  assert.equal(9000-fundsBalance(shielded.system.campaign),listed+Number(/\+\$(\d+)/.exec(view.tripodShields[5].label)[1]));
  // Buy loaded magazine charges for the magazine, once the deployed tripod leaves room to carry it.
  token(shielded,300,400,0);canvas.scene=scene;const bought=shielded.items.at(-1);
  await command("changeTripod",shielded,{itemId:bought.id,mode:"laidDown"});
  const before=fundsBalance(shielded.system.campaign);
  // The row states the magazine's price and bulk before the buttons, and that price is what is charged.
  const note=tripodRowContext({sheetId:"s",person:shielded,item:bought,items:shielded.items,state:{...saved,active:false}}).tripodMagazineNote;
  assert.match(note,/^A loaded magazine holds 20 rounds, costs \$\d+ to buy and is 2 GE while carried\.$/);
  assert.match(await command("buyTripodMagazine",shielded,{itemId:bought.id}),/added for \$\d+/);
  assert.equal(shielded.items.at(-1).system.cost,Number(/costs \$(\d+)/.exec(note)[1]));
  assert.equal(before-fundsBalance(shielded.system.campaign),shielded.items.at(-1).system.cost);
  // Deployed, it leaves room to add a magazine from the row's buttons.
  token(other,0,400,0);canvas.scene=scene;
  await command("changeTripod",other,{itemId:tripod.id,mode:"laidDown"});
  assert.match(await command("setupTripodMagazine",other,{itemId:tripod.id}),/added during loadout setup/);
});
