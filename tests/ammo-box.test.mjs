// SPDX-License-Identifier: GPL-3.0-only
// Bulk ammunition box (Compendium, second edition, 1990, p. 88; issue #27). Numbers were read from the page image.
// The fixture's die always shows 3, so a mechanic's 2d6 is 6.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PRESETS} from "../module/data/equipment.mjs";
import {AMMO_BOX_SOURCE,AMMO_BOX,AMMO_BOX_MAGAZINE_GE,AMMO_BOX_MAGAZINE_KIND,PERSONAL_WEAPON_WEIGHTS,clipWeight,boxMagazineSpec,eligibleBoxMagazines,isAmmoBox,boxStore,storedRounds,storedMagazines,storedMagazineGe,boxCapacity,boxFields,usableBox,reachableMagazineBoxes,scatteredVolatile,boxWeapon,planBoxFill,planBoxDraw,planBoxMagazineFill,planBoxMagazineTake,magazineBoxTakeRows,ammoBoxView} from "../module/rules/ammo-box.mjs";
import {fireproofCase} from "../module/rules/fire-insulation.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {publicationSettingKey,sourceOf,presetAllowed,allowedPublications} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

const boxItem=(store={},extra={})=>({id:"box",name:"Bulk ammunition box",type:"component",system:{...structuredClone(PRESETS.ammoBox.system),location:"equipment",...extra,ammoStore:{box:true,weapon:"",rounds:[],...store}}});
const weaponItem=(key,extra={})=>({id:key,name:PRESETS[key].name,type:"weapon",system:{...structuredClone(PRESETS[key].system),location:"front",...extra}});

test("the page's numbers: $50, 10 lb, 1 space, 5 damage points, fireproof, two loads",()=>{
  assert.deepEqual(AMMO_BOX_SOURCE,{publication:BOOK,page:88});
  assert.deepEqual(AMMO_BOX,{cost:50,weight:10,spaces:1,dp:5,loads:2});
  const preset=PRESETS.ammoBox,data=preset.system;
  assert.deepEqual(sourceOf(preset),AMMO_BOX_SOURCE);
  assert.deepEqual([preset.type,data.kind,data.cost,data.weight,data.spaces,data.durability,fireproofCase(data)],["component","carriedGear",50,10,1,{value:5,max:5},true]);
  assert.deepEqual(data.ammoStore,{box:true,weapon:"",rounds:[]});
  assert.equal(isAmmoBox({type:"component",system:data}),true);
  assert.equal(isAmmoBox({type:"component",system:PRESETS.smallSafe.system}),false);
  assert.equal(presetAllowed(preset,allowedPublications({})),false,"sold only where the Compendium is allowed");
  assert.equal(ITEM_STAT_FIELDS.includes("ammoStore"),true,"a built vehicle's box is filled by buying, not by typing");
});

test("a box holds two full loads of the weapon as the catalogue sells it",()=>{
  assert.deepEqual(["gun","cannon","antiArmor","mine","oil"].map(boxCapacity),[40,20,20,20,50]);
  // Sold with another round, a weapon is still the same weapon to a box.
  assert.deepEqual(boxWeapon(weaponItem("gunIncendiary")).weapon,"gun");
  assert.equal(boxWeapon(weaponItem("gun")).takes.length,7);
  assert.deepEqual(boxWeapon(weaponItem("oil")),{own:"oil",weapon:"oil",takes:["oil"]});
  // Lasers, single rockets, rocket magazines, the grenade launcher and one-shot dischargers are not served.
  for(const key of ["laser","rocket","rocketMagazine1","grenadeLauncher","smokeDischarger"])assert.equal(boxWeapon(weaponItem(key)),null,key);
  assert.equal(boxWeapon({type:"component",system:{}}),null);
});

test("buying rounds adds their price and weight to the box and sets its weapon",()=>{
  const first=planBoxFill(boxItem(),weaponItem("gun"),{count:20});
  assert.deepEqual(first.fields,{ammoStore:{box:true,weapon:"gun",rounds:[{key:"gun",count:20}]},cost:50+20*25,weight:10+20*2.5});
  assert.deepEqual([first.cost,first.weight,first.key,first.count],[500,50,"gun",20]);
  // A second kind of round shares the box, as it could share the magazine.
  const box=boxItem(first.fields.ammoStore),mixed=planBoxFill(box,weaponItem("gun"),{round:"incendiary",count:20});
  assert.deepEqual(mixed.fields.ammoStore.rounds,[{key:"gun",count:20},{key:"gunIncendiary",count:20}]);
  assert.equal(mixed.cost,20*PRESETS.gunIncendiary.system.ammoCost);
  assert.equal(storedRounds(boxStore({system:mixed.fields})),40);
  // A weapon sold with incendiary rounds buys its own kind when no round is named.
  assert.equal(planBoxFill(boxItem(),weaponItem("gunIncendiary"),{count:1}).key,"gunIncendiary");
  assert.deepEqual(boxFields({box:true,weapon:"",rounds:[]}),{ammoStore:{box:true,weapon:"",rounds:[]},cost:50,weight:10});
});

test("a box refuses more than two loads, another weapon's rounds, and rounds the weapon does not take",()=>{
  const gun=weaponItem("gun"),half=boxItem({weapon:"gun",rounds:[{key:"gun",count:30}]});
  assert.throws(()=>planBoxFill(half,gun,{count:11}),/two full loads, 40 rounds; it has room for 10 more/);
  assert.equal(planBoxFill(half,gun,{count:10}).fields.ammoStore.rounds[0].count,40);
  assert.throws(()=>planBoxFill(half,weaponItem("cannon"),{count:1}),/This box is for the Machine gun/);
  assert.throws(()=>planBoxFill(boxItem(),gun,{round:"sabot",count:1}),/"sabot" is not a round for this weapon/);
  assert.throws(()=>planBoxFill(boxItem(),weaponItem("laser"),{count:1}),/this weapon is not one/);
  for(const count of [0,-1,1.5,NaN])assert.throws(()=>planBoxFill(boxItem(),gun,{count}),/Rounds to buy/,String(count));
  assert.throws(()=>planBoxFill(boxItem({},{durability:{value:0,max:5}}),gun,{count:1}),/destroyed/);
  assert.throws(()=>planBoxFill(boxItem({},{dropped:true}),gun,{count:1}),/dropped/);
  // One record is one box.
  assert.throws(()=>planBoxFill(boxItem({},{quantity:2}),gun,{count:1}),/Split grouped bulk ammunition boxes/);
  assert.throws(()=>planBoxDraw(boxItem({weapon:"gun",rounds:[{key:"gun",count:1}]},{quantity:2}),weaponItem("gun",{ammunition:{value:0,max:20}}),{}),/Split grouped bulk ammunition boxes/);
  // Rounds that cannot share a magazine cannot share a box.
  assert.throws(()=>planBoxFill(boxItem({weapon:"antiArmor",rounds:[{key:"antiArmor",count:1}]}),weaponItem("antiArmor"),{round:"sabot",count:1}),/cannot share a magazine with other rounds\. They cannot share a box either/);
  // A typed round name may carry stray spaces; only spaces means the weapon's own kind.
  assert.equal(planBoxFill(boxItem(),gun,{round:" incendiary ",count:1}).key,"gunIncendiary");
  assert.equal(planBoxFill(boxItem(),gun,{round:"  ",count:1}).key,"gun");
  assert.throws(()=>planBoxFill({type:"component",system:PRESETS.smallSafe.system},gun,{count:1}),/Choose a bulk ammunition box/);
  // An emptied box keeps its weapon.
  assert.throws(()=>planBoxFill(boxItem({weapon:"gun",rounds:[]}),weaponItem("cannon"),{count:1}),/This box is for the Machine gun/);
});

test("a saved box with damaged contents reads as what can be trusted",()=>{
  assert.deepEqual(boxStore(boxItem({weapon:"nothing",rounds:[{key:"gun",count:3}]})),{box:true,weapon:"",rounds:[]});
  assert.deepEqual(boxStore(boxItem({weapon:"gun",rounds:[{key:"gun",count:3},{key:"cannon",count:2},{key:"gun",count:-1},{key:"gunIncendiary",count:1.5},null]})).rounds,[{key:"gun",count:3}]);
});

test("rounds move from the box to a weapon's selected feed, as many as fit unless a number is given",()=>{
  const box=boxItem({weapon:"gun",rounds:[{key:"gun",count:12},{key:"gunIncendiary",count:4}]});
  const gun=weaponItem("gun",{ammunition:{value:5,max:20},rounds:[]});
  const all=planBoxDraw(box,gun,{});
  assert.deepEqual([all.moved,all.key,all.feedId],[12,"gun",""]);
  assert.equal(all.weaponPatch["system.ammunition"].value,17);
  assert.deepEqual(all.fields.ammoStore.rounds,[{key:"gunIncendiary",count:4}]);
  assert.deepEqual([all.fields.cost,all.fields.weight],[50+4*PRESETS.gunIncendiary.system.ammoCost,10+4*PRESETS.gunIncendiary.system.ammoWeight]);
  const some=planBoxDraw(box,gun,{round:"incendiary",count:3});
  assert.equal(some.weaponPatch["system.ammunition"].value,8);
  assert.deepEqual(some.weaponPatch["system.rounds"].slice(-3),["gunIncendiary","gunIncendiary","gunIncendiary"]);
  assert.deepEqual(some.fields.ammoStore.rounds,[{key:"gun",count:12},{key:"gunIncendiary",count:1}]);
  assert.throws(()=>planBoxDraw(box,gun,{round:"incendiary",count:5}),/The box holds 4 incendiary/);
  assert.throws(()=>planBoxDraw(box,gun,{count:16}),/The box holds 12/);
  assert.throws(()=>planBoxDraw(boxItem({weapon:"gun",rounds:[{key:"gun",count:40}]}),gun,{count:16}),/15 empty places/);
  assert.throws(()=>planBoxDraw(box,gun,{round:"tracer"}),/The box holds no tracer/);
  assert.throws(()=>planBoxDraw(box,weaponItem("gun"),{}),/magazine is full/);
  assert.throws(()=>planBoxDraw(box,weaponItem("cannon",{ammunition:{value:0,max:10}}),{}),/This box is for the Machine gun/);
  assert.throws(()=>planBoxDraw(boxItem(),gun,{}),/The box is empty/);
  assert.throws(()=>planBoxDraw(boxItem({weapon:"gun",rounds:[{key:"gun",count:1}]},{durability:{value:0,max:5}}),gun,{}),/scattered and cannot be used/);
  assert.throws(()=>planBoxDraw(box,weaponItem("gun",{ammunition:{value:0,max:20},durability:{value:0,max:3}}),{}),/working installed weapon/);
  assert.throws(()=>planBoxDraw(box,weaponItem("gun",{ammunition:{value:0,max:20},location:"cargo"}),{}),/working installed weapon/);
});

test("an extra magazine is filled when it is the one chosen",()=>{
  const box=boxItem({weapon:"gun",rounds:[{key:"gun",count:30}]});
  const gun=weaponItem("gun",{selectedMagazine:"m1",magazines:[{id:"m1",ammunition:{value:2,max:20},rounds:[]}]});
  const plan=planBoxDraw(box,gun,{count:5});
  assert.equal(plan.feedId,"m1");
  assert.equal(plan.weaponPatch["system.magazines"][0].ammunition.value,7);
  assert.equal(plan.weaponPatch["system.ammunition"].value,20,"the weapon's own magazine is untouched");
  const jet=weaponItem("oil",{magazines:[{id:"m1",ammunition:{value:0,max:25}}]});
  const single=planBoxDraw(boxItem({weapon:"oil",rounds:[{key:"oil",count:30}]}),jet,{magazineId:"m1"});
  assert.deepEqual(single.weaponPatch,{"system.magazines":[{id:"m1",ammunition:{value:25,max:25}}]});
  assert.throws(()=>planBoxDraw(box,gun,{magazineId:"none"}),/selected magazine is missing/);
});

test("a weapon that takes one kind of round only counts them",()=>{
  const box=boxItem({weapon:"oil",rounds:[{key:"oil",count:30}]}),jet=weaponItem("oil",{ammunition:{value:10,max:25}});
  const plan=planBoxDraw(box,jet,{});
  assert.deepEqual(plan.weaponPatch,{"system.ammunition":{value:25,max:25}});
  assert.deepEqual(plan.fields.ammoStore.rounds,[{key:"oil",count:15}]);
});

test("a destroyed box's volatile rounds count as a volatile load in a fire; an intact box's never do",()=>{
  const volatile=Object.keys(PRESETS).find(key=>PRESETS[key].system.explosive===true&&boxWeapon({type:"weapon",system:PRESETS[key].system}));
  const weapon=boxWeapon({type:"weapon",system:PRESETS[volatile].system}).weapon;
  const whole=boxItem({weapon,rounds:[{key:volatile,count:2}]}),broken=boxItem({weapon,rounds:[{key:volatile,count:2}]},{durability:{value:0,max:5}});
  assert.equal(usableBox(whole),true);assert.equal(usableBox(broken),false);
  assert.equal(scatteredVolatile([whole]),false);
  assert.equal(scatteredVolatile([broken]),true);
  assert.equal(scatteredVolatile([boxItem({weapon:"gun",rounds:[{key:"gun",count:2}]},{durability:{value:0,max:5}})]),PRESETS.gun.system.explosive===true);
  assert.equal(scatteredVolatile([boxItem({},{durability:{value:0,max:5}})]),false);
  // A destroyed box that fell from a rack is not aboard to burn.
  assert.equal(scatteredVolatile([boxItem({weapon,rounds:[{key:volatile,count:2}]},{durability:{value:0,max:5},dropped:true})]),false);
  assert.equal(scatteredVolatile([boxItem({weapon:"mine",rounds:[{key:"mineNapalmMines",count:1}]},{durability:{value:0,max:5}})]),true);
});

test("the sheet lists each box, what it holds and the weapons it could serve",()=>{
  assert.equal(ammoBoxView([weaponItem("gun")]),null);
  const view=ammoBoxView([boxItem({weapon:"gun",rounds:[{key:"gun",count:12},{key:"gunIncendiary",count:4}]}),boxItem({},{durability:{value:0,max:5}}),weaponItem("gun"),weaponItem("laser")]);
  assert.deepEqual(view.weapons.map(row=>row.name),["Machine gun"]);
  assert.deepEqual(view.boxes.map(row=>[row.name,row.destroyed,row.weapon,row.held,row.capacity]),[["Bulk ammunition box 1",false,"Machine gun",16,40],["Bulk ammunition box 2",true,"",0,0]]);
  assert.match(view.boxes[0].contents,/^12 .*, 4 incendiary/);
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const part of ["data-ammo-boxes","data-ammo-box-controls",'data-action="fillAmmoBox"','data-action="reloadFromBox"','data-input="ammoBox"','data-input="ammoBoxWeapon"','data-input="ammoBoxRound"','data-input="ammoBoxCount"'])assert.equal(template.includes(part),true,part);
  assert.match(sheet,/fillAmmoBox: function\(\) \{return this\._command\("service",\{operation:"fillAmmoBox"/);
  assert.match(sheet,/reloadFromBox: function\(\) \{return this\._command\("service",\{operation:"reloadFromBox"/);
});

// A built car with a box and a machine gun, $1,000 in service funds and a Mechanic.
async function workshop(mechanic=3,weapon="gun") {
  allow();
  const p=driver("Mechanic"),a=vehicle("A",p);p.system.mechanic=mechanic;game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("preset",a,{preset:"ammoBox"});const box=a.items.at(-1);
  await command("preset",a,{preset:weapon});const gun=a.items.at(-1);
  await command("build",a);
  a.system.service={funds:1000,minutes:0,log:[],salvaged:[]};
  return {p,a,box,gun,
    fill:(count,extra={})=>command("service",a,{operation:"fillAmmoBox",target:box.id,weapon:gun.id,count,...extra}),
    reload:(extra={})=>command("service",a,{operation:"reloadFromBox",box:box.id,target:gun.id,person:p.id,tools:"basic",...extra})};
}

test("between fights rounds are bought into a box from the service funds, with no mechanic",async()=>{
  const f=await workshop();
  const report=String(await f.fill(10,{round:"incendiary"}));
  const price=10*PRESETS.gunIncendiary.system.ammoCost,weight=10*PRESETS.gunIncendiary.system.ammoWeight;
  assert.match(report,new RegExp(`bought 10 incendiary rounds for the Machine gun into Bulk ammunition box for \\$${price}`));
  assert.deepEqual(f.box.system.ammoStore,{box:true,weapon:"gun",rounds:[{key:"gunIncendiary",count:10}]});
  assert.deepEqual([f.box.system.cost,f.box.system.weight,fundsBalance(f.a.system.service),f.a.system.service.minutes],[50+price,10+weight,1000-price,0]);
  assert.deepEqual(f.a.system.service.log.at(-1),{operation:"fillAmmoBox",target:"10 incendiary rounds for the Machine gun",itemId:f.box.id,cost:price,minutes:0,success:true});
  // The page's own count: no more than two loads.
  await assert.rejects(f.fill(31),/room for 30 more/);
  // Not enough money: nothing changes.
  f.a.system.service.funds=10;
  await assert.rejects(f.fill(1),/cost \$25 from the vehicle's service funds/);
  assert.equal(storedRounds(boxStore(f.box)),10);
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBox",target:f.gun.id,weapon:f.gun.id,count:1}),/Choose a bulk ammunition box/);
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBox",target:f.box.id,weapon:f.box.id,count:1}),/Choose the vehicle weapon/);
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBox",target:f.box.id,weapon:f.gun.id}),/Rounds to buy/);
});

test("rounds that would overload the vehicle are refused",async()=>{
  const f=await workshop(3,"cannon");
  f.a.system.service.funds=100000;
  // Fill one box after another until the load limit refuses; a refusal leaves the box as it was.
  let refused=null;
  for(let i=0;i<60&&!refused;i++) {
    await command("preset",f.a,{preset:"ammoBox"}).catch(()=>{});
    const box=f.a.items.contents.filter(isAmmoBox).at(-1);
    try{await command("service",f.a,{operation:"fillAmmoBox",target:box.id,weapon:f.gun.id,count:20});}catch(error){refused={error,box};}
  }
  assert.ok(refused,"a car cannot carry sixty boxes of cannon shells");
  assert.match(refused.error.message,/would take the vehicle over its maximum load \(\d+ lb > \d+ lb\)/);
  assert.deepEqual(boxStore(refused.box),{box:true,weapon:"",rounds:[]});
  assert.equal(refused.box.system.weight,10);
});

test("a mechanic reloads the weapon from the box as a trivial job, free",async()=>{
  const f=await workshop();
  await f.fill(10,{round:"incendiary"});await f.fill(10);
  const funds=fundsBalance(f.a.system.service);
  f.gun.system.ammunition.value=4;f.gun.system.rounds=["gun","gun","gun","gun"];
  const report=String(await f.reload({round:"incendiary",count:6}));
  assert.match(report,/Machine gun: 6 incendiary rounds moved from Bulk ammunition box; 6 against 1; 30 minutes recorded/);
  assert.equal(f.gun.system.ammunition.value,10);
  assert.deepEqual(f.gun.system.rounds,["gun","gun","gun","gun",...Array(6).fill("gunIncendiary")]);
  assert.deepEqual(f.box.system.ammoStore.rounds,[{key:"gunIncendiary",count:4},{key:"gun",count:10}]);
  assert.deepEqual([fundsBalance(f.a.system.service),f.a.system.service.minutes],[funds,30]);
  assert.equal(f.box.system.weight,10+4*PRESETS.gunIncendiary.system.ammoWeight+10*2.5);
  const entry=f.a.system.service.log.at(-1);
  assert.deepEqual([entry.operation,entry.itemId,entry.mechanicId,entry.rounds,entry.cost,entry.success,entry.difficulty??"trivial"],["reloadFromBox",f.gun.id,f.p.id,"6 incendiary rounds",0,true,"trivial"]);
  // With no number, as many as fit and are there.
  await f.reload();
  assert.equal(f.gun.system.ammunition.value,20);
  assert.deepEqual(f.box.system.ammoStore.rounds,[{key:"gunIncendiary",count:4}]);
  await assert.rejects(f.reload(),/The box holds no/);
  await assert.rejects(f.reload({round:"incendiary"}),/magazine is full/);
  await assert.rejects(command("service",f.a,{operation:"reloadFromBox",box:f.gun.id,target:f.gun.id,person:f.p.id,tools:"basic"}),/Choose a bulk ammunition box/);
  await assert.rejects(command("service",f.a,{operation:"reloadFromBox",box:f.box.id,target:f.box.id,person:f.p.id,tools:"basic"}),/Choose the vehicle weapon to reload/);
});

test("an unskilled hand can do the trivial job too, in an hour",async()=>{
  const f=await workshop(-1);
  await f.fill(5);f.gun.system.ammunition.value=0;
  assert.match(String(await f.reload()),/5 .*moved from Bulk ammunition box; .* 60 minutes recorded/);
  assert.equal(f.gun.system.ammunition.value,5);
});

test("a failed job moves nothing but its time is recorded",async()=>{
  const f=await workshop(-1);
  await f.fill(5);f.gun.system.ammunition.value=0;
  // Untrained and with improvised tools, snake eyes is not enough even for a trivial job.
  const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="2d6"){this.total=2;for(const result of this.dice[0].results)result.result=1;}return this;}};
  const before=structuredClone(f.box.system.ammoStore),funds=fundsBalance(f.a.system.service);
  const report=String(await f.reload({tools:"improvised"}));
  assert.match(report,/Machine gun: the job failed, and nothing was moved from Bulk ammunition box; 0 against 2; 60 minutes recorded/);
  assert.deepEqual([f.gun.system.ammunition.value,f.box.system.ammoStore,fundsBalance(f.a.system.service),f.a.system.service.minutes],[0,before,funds,60]);
  const entry=f.a.system.service.log.at(-1);
  assert.deepEqual([entry.operation,entry.success,entry.cost],["reloadFromBox",false,0]);
});

test("a destroyed box gives up nothing, and neither job runs during an encounter",async()=>{
  const f=await workshop();
  await f.fill(10);f.gun.system.ammunition.value=0;
  f.box.system.durability.value=0;
  await assert.rejects(f.reload(),/scattered and cannot be used/);
  await assert.rejects(f.fill(1),/destroyed/);
  assert.equal(f.gun.system.ammunition.value,0);
  f.box.system.durability.value=5;
  await command("start");
  await assert.rejects(f.reload(),/encounter/i);
  await assert.rejects(f.fill(1),/encounter/i);
});

test("a world without the Compendium is not sold a round from it",async()=>{
  const f=await workshop();
  const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?false:get(scope,key);
  const later=Object.keys(PRESETS).find(key=>boxWeapon(f.gun).takes.includes(key)&&sourceOf(PRESETS[key])?.publication===BOOK);
  assert.ok(later,"the machine gun has a round from the Compendium");
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBox",target:f.box.id,weapon:f.gun.id,round:later,count:1}),/./);
  assert.equal(storedRounds(boxStore(f.box)),0);
});

test("hand-weapon magazines: up to 12 GE in a box, priced and weighed from Compendium pp. 49 and 88",()=>{
  assert.equal(AMMO_BOX_MAGAZINE_GE,12);
  assert.equal(AMMO_BOX_MAGAZINE_KIND,"ammoBoxMagazine");
  assert.equal(PERSONAL_WEAPON_WEIGHTS.rifle,10);
  assert.deepEqual([clipWeight("rifle","standard"),clipWeight("rifle","extended"),clipWeight("smg","standard"),clipWeight("smg","extended")],[2,3,1.8,2.7]);
  const rifleStd=boxMagazineSpec("rifle","standard");
  assert.deepEqual([rifleStd.ge,rifleStd.cost,rifleStd.weight],[0.5,70,2]);
  const smgExt=boxMagazineSpec("smg","extended");
  assert.deepEqual([smgExt.ge,smgExt.cost,smgExt.weight],[2,320,2.7]);
  // Grenade launchers, bazooka shells, lasers and disposable tubes are refused.
  assert.throws(()=>boxMagazineSpec("grenadeLauncher","standard"),/cargo box of 12 grenades/);
  assert.throws(()=>boxMagazineSpec("bazooka","standard"),/not single bazooka shells/);
  assert.throws(()=>boxMagazineSpec("laserRifle","standard"),/does not use ammunition clips/);
  assert.throws(()=>boxMagazineSpec("shotgun","extended"),/no extended clip/);
  assert.ok(eligibleBoxMagazines().some(entry=>entry.value==="rifle"&&entry.extended));
  assert.ok(!eligibleBoxMagazines().some(entry=>["grenadeLauncher","bazooka","laserRifle"].includes(entry.value)));
  // Mixing different hand-weapon magazines up to 12 GE.
  const first=planBoxMagazineFill(boxItem(),{profile:"smg",clipType:"extended",count:5});
  assert.deepEqual([first.ge,first.cost,first.weight],[10,5*320,13.5]);
  assert.deepEqual(first.fields,{ammoStore:{box:true,mode:"hand",weapon:"",rounds:[],magazines:[{profile:"smg",clipType:"extended",count:5}]},cost:50+5*320,weight:23.5});
  const half=boxItem(first.fields.ammoStore);
  const full=planBoxMagazineFill(half,{profile:"rifle",clipType:"standard",count:4});
  assert.equal(storedMagazineGe(full.fields.ammoStore),12);
  assert.equal(storedMagazines(full.fields.ammoStore),9);
  assert.throws(()=>planBoxMagazineFill(boxItem(full.fields.ammoStore),{profile:"lightPistol",clipType:"standard",count:1}),/12 GE of hand-weapon magazines; it has room for 0 GE more/);
  assert.throws(()=>planBoxMagazineFill(half,{profile:"smg",clipType:"standard",count:3}),/room for 2 GE more/);
  // Mode exclusivity: a hand-magazine box refuses vehicle rounds, and a vehicle box refuses hand magazines.
  assert.throws(()=>planBoxFill(half,weaponItem("gun"),{count:1}),/hand-weapon magazines cannot hold vehicle weapon rounds/);
  assert.throws(()=>planBoxDraw(half,weaponItem("gun",{ammunition:{value:0,max:20}}),{}),/not vehicle weapon rounds/);
  assert.throws(()=>planBoxMagazineFill(boxItem({weapon:"gun",rounds:[{key:"gun",count:1}]}),{profile:"rifle",count:1}),/This box is for the Machine gun/);
  // Emptied hand-magazine box keeps its mode.
  const emptied=boxItem({mode:"hand",magazines:[]});
  assert.throws(()=>planBoxFill(emptied,weaponItem("gun"),{count:1}),/hand-weapon magazines/);
  // Defensive read drops corrupt magazine entries.
  assert.deepEqual(boxStore(boxItem({mode:"hand",magazines:[{profile:"rifle",clipType:"standard",count:2},{profile:"bazooka",clipType:"standard",count:1},{profile:"rifle",clipType:"standard",count:0},null]})).magazines,[{profile:"rifle",clipType:"standard",count:2}]);
  // Exterior boxes (on rack or in carrier) are not reachable from inside.
  const interior=boxItem(first.fields.ammoStore,{location:"cargo"});
  const racked=boxItem(first.fields.ammoStore,{location:"cargo",onRack:true});
  const roof=boxItem(first.fields.ammoStore,{location:"cargo",inCarrier:true});
  assert.equal(reachableMagazineBoxes([interior,racked,roof]).length,1);
  assert.throws(()=>planBoxMagazineTake(racked,{profile:"smg",clipType:"extended"}),/packed inside the vehicle/);
  assert.throws(()=>planBoxMagazineTake(roof,{profile:"smg",clipType:"extended"}),/packed inside the vehicle/);
  assert.throws(()=>planBoxMagazineTake(boxItem(first.fields.ammoStore,{durability:{value:0,max:5}}),{profile:"smg",clipType:"extended"}),/scattered and cannot be used/);
});

test("hand-weapon magazines in a bulk box: sheet view, buying, overload check, and taking out between encounters",async()=>{
  const f=await workshop();
  f.a.system.service={fundsBase:5000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  const report=String(await command("service",f.a,{operation:"fillAmmoBoxMagazines",target:f.box.id,profile:"rifle",clipType:"standard",count:4}));
  assert.match(report,/bought 4 × Standard clip: Rifle into Bulk ammunition box for \$280; the box and its magazines now weigh 18 lb/);
  assert.deepEqual([f.box.system.cost,f.box.system.weight,fundsBalance(f.a.system.service)],[330,18,5000-280]);
  assert.equal(f.a.system.service.log.at(-1).operation,"fillAmmoBoxMagazines");
  // Antipersonnel variant clip requires the Compendium; disallowed world refuses it.
  const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?false:get(scope,key);
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBoxMagazines",target:f.box.id,profile:"rifleAntipersonnel",clipType:"standard",count:1}),/./);
  game.settings.get=get;allow();
  // Sheet view and character sheet rows show the hand-weapon magazines.
  const view=ammoBoxView(f.a.items.contents);
  assert.equal(view.boxes[0].hand,true);
  assert.deepEqual([view.boxes[0].geHeld,view.boxes[0].geCapacity],[2,12]);
  assert.match(view.boxes[0].contents,/4 × Standard clip: Rifle/);
  const rows=magazineBoxTakeRows([f.a]);
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].magazines,[{profile:"rifle",clipType:"standard",count:4,ge:0.5,label:"Standard clip: Rifle"}]);
  // Template & sheet wiring checks.
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const part of ["data-ammo-box-magazine-controls",'data-action="fillAmmoBoxMagazines"','data-input="ammoBoxMagBox"','data-input="ammoBoxMagProfile"','data-input="ammoBoxMagType"','data-input="ammoBoxMagCount"',"data-box-magazines",'data-action="takeMagazineFromBox"'])assert.equal(template.includes(part),true,part);
  assert.match(sheet,/fillAmmoBoxMagazines: function\(\)/);
  assert.match(sheet,/takeMagazineFromBox: function\(/);
  // Character aboard takes one magazine out between encounters: immediately added to character, box updated.
  const takeReport=String(await command("takeMagazineFromBox",f.p,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"rifle",clipType:"standard"}));
  assert.match(takeReport,/Standard clip: Rifle taken from Bulk ammunition box in A/);
  assert.equal(f.box.system.ammoStore.magazines[0].count,3);
  assert.deepEqual([f.box.system.cost,f.box.system.weight],[50+3*70,16]);
  const clip=f.p.items.contents.find(item=>item.system.kind==="personalClip"&&item.system.personalProfile==="rifle");
  assert.ok(clip,"character received the rifle clip");
  assert.deepEqual([clip.system.ge,clip.system.ammunition.value,clip.system.ammunition.max],[0.5,20,20]);
  // Someone not aboard cannot take from the box.
  const outsider=driver("Outsider");game.actors.push(outsider);
  await assert.rejects(command("takeMagazineFromBox",outsider,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"rifle",clipType:"standard"}),/Only someone aboard/);
  // Carrying limit respected: fill the remaining 5.5 GE (portable medikit is 5 GE carried, plus one 0.5 GE clip = 6 GE).
  await command("setupPersonal",f.p,{preset:"portableMedikit"});
  await command("takeMagazineFromBox",f.p,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"rifle",clipType:"standard"});
  await assert.rejects(command("takeMagazineFromBox",f.p,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"rifle",clipType:"standard"}),/Make room in the carried load/);
  // Vehicle maximum load limit respected when buying magazines into a box.
  const heavy=await workshop();
  heavy.a.system.service={fundsBase:100000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  let overloaded=null;
  for(let i=0;i<60&&!overloaded;i++) {
    await command("preset",heavy.a,{preset:"ammoBox"}).catch(()=>{});
    const box=heavy.a.items.contents.filter(isAmmoBox).at(-1);
    try{await command("service",heavy.a,{operation:"fillAmmoBoxMagazines",target:box.id,profile:"heavyAntiVehicleRifle",clipType:"standard",count:24});}catch(error){overloaded={error,box};}
  }
  assert.ok(overloaded,"a car cannot carry unlimited boxes of heavy AV rifle clips");
  assert.match(overloaded.error.message,/would take the vehicle over its maximum load \(\d+(\.\d+)? lb > \d+ lb\)/);
  assert.deepEqual(boxStore(overloaded.box),{box:true,weapon:"",rounds:[]});
});

test("taking a hand-weapon magazine during an encounter takes five phases and completes at phase end",async()=>{
  const f=await workshop();
  f.a.system.service={fundsBase:5000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  await command("service",f.a,{operation:"fillAmmoBoxMagazines",target:f.box.id,profile:"smg",clipType:"extended",count:2});
  await command("start");
  // Cannot buy into the box during an encounter.
  await assert.rejects(command("service",f.a,{operation:"fillAmmoBoxMagazines",target:f.box.id,profile:"rifle",count:1}),/between encounters/i);
  await command("skipMovement",f.a);
  const started=String(await command("takeMagazineFromBox",f.p,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"smg",clipType:"extended"}));
  assert.match(started,/taking Extended clip: Submachine gun from Bulk ammunition box in A; it is in hand in five phases/);
  assert.equal(f.p.system.personalOperation.kind,AMMO_BOX_MAGAZINE_KIND);
  assert.equal(f.box.system.ammoStore.magazines[0].count,2,"not removed until the five phases finish");
  // Advance five phases; each phase skip movement first.
  for(let i=0;i<5;i++) {
    await command("next");
    if(i<4)await command("skipMovement",f.a);
  }
  assert.equal(f.p.system.personalOperation?.encounter,undefined);
  assert.equal(f.box.system.ammoStore.magazines[0].count,1);
  const clip=f.p.items.contents.find(item=>item.system.kind==="personalClip"&&item.system.personalProfile==="smg"&&item.system.clipType==="extended");
  assert.ok(clip,"extended SMG clip delivered at phase end");
  assert.deepEqual([clip.system.ge,clip.system.ammunition.value,clip.system.ammunition.max],[2,20,20]);
});

test("taking a magazine cancels at phase end if the box was destroyed before completion",async()=>{
  const f=await workshop();
  f.a.system.service={fundsBase:5000,ledger:{},ledgerVersion:1,minutes:0,log:[],salvaged:[]};
  await command("service",f.a,{operation:"fillAmmoBoxMagazines",target:f.box.id,profile:"rifle",clipType:"standard",count:1});
  await command("start");
  await command("skipMovement",f.a);
  await command("takeMagazineFromBox",f.p,{vehicleUuid:f.a.uuid,itemId:f.box.id,profile:"rifle",clipType:"standard"});
  f.box.system.durability.value=0;
  let lastReport="";
  for(let i=0;i<5;i++) {
    lastReport=String(await command("next"));
    if(i<4)await command("skipMovement",f.a);
  }
  assert.match(lastReport,/no magazine was taken from cargo.*scattered and cannot be used/);
  assert.equal(f.p.items.contents.filter(item=>item.system.kind==="personalClip").length,0);
});
