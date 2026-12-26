// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 85: one-shot dischargers (#27 step 4). Numbers were read from the page
// image. The fixture's scene is 100 pixels to the inch; its car is 1/2 inch wide and 1 inch long.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {DISCHARGER_WEIGHT,DISCHARGER_LOSS_ROLL,isDischarger,dischargerCapacity,dischargerErrors,dischargersLost} from "../module/rules/dischargers.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [price, the dispenser whose counter it lays, field it lays]
const DISCHARGERS={
  oilDischarger:[50,"oil","oil"],burningOilDischarger:[100,"burningOil","burningOil"],iceDischarger:[75,"iceDropper","ice"],
  paintDischarger:[40,"paint","paint"],glowPaintDischarger:[160,"paintGlowPaint","paint"],smokeDischarger:[50,"smoke","smoke"],tearGasDischarger:[75,"tearGasSmoke","irritant"]
};

test("each discharger carries the page's price: 5 lb, no space, one shot that is not reloaded",()=>{
  assert.equal(DISCHARGER_WEIGHT,5);
  for(const [key,[cost,like]] of Object.entries(DISCHARGERS)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[like].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:85},key);
    assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.disposable,data.discharger,data.mount],[cost,5,0,1,0,0,true,true,"rear"],key);
    assert.deepEqual([data.kind,data.damage,data.gasLoad,data.fieldLoad,data.fireModifier,data.burnDuration,data.heavyField],[base.kind,base.damage,base.gasLoad,base.fieldLoad,base.fireModifier,base.burnDuration,undefined],`${key} lays what ${like} lays`);
    assert.equal(weaponDeclarationClass(data),weaponDeclarationClass(base),key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],[...equipmentGateFor(like).readyActions],key);
    assert.equal(isDischarger(data),true);
  }
  // The flame cloud discharger is checked in tests/flame-clouds.test.mjs, the dart-burst one in tests/dart-discharger.test.mjs, and Catalog from Hell dischargers in tests/catalog-foam-dischargers.test.mjs.
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.discharger&&sourceOf(PRESETS[key]).publication===BOOK&&PRESETS[key].system.kind!=="flameCloud"&&!PRESETS[key].system.burstCharge).sort(),Object.keys(DISCHARGERS).sort());
  assert.equal(PRESETS.burningOilDischarger.system.explosive,undefined,"it is outside the vehicle, not one of the weapons that make a fire explode");
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
  for(const field of ["discharger","training","smokeLine","lineKind","flare"])assert.ok(ITEM_STAT_FIELDS.includes(field),`${field} is a part's own setting`);
});

test("a facing holds one discharger for each 7.5 feet: one front and rear, two on each other face of a car",()=>{
  assert.deepEqual({...dischargerCapacity("midsize")},{front:1,rear:1,left:2,right:2,top:2,underbody:2});
  assert.deepEqual({...dischargerCapacity("van")},{front:1,rear:1,left:2,right:2,top:2,underbody:2});
  assert.deepEqual({...dischargerCapacity("trikeMedium")},{front:1,rear:1,left:2,right:2,top:2,underbody:2});
  assert.deepEqual({...dischargerCapacity("cycleMedium")},{front:1,rear:1,left:0,right:0,top:0,underbody:0});
});

const at=(mount,extra={})=>({...structuredClone(PRESETS.smokeDischarger.system),mount,...extra});
test("a design with too many on a facing, one in a turret, on a sidecar or grouped is refused",()=>{
  assert.deepEqual(dischargerErrors([],"midsize"),[]);
  assert.deepEqual(dischargerErrors([at("front"),at("rear"),at("left"),at("left"),at("right"),at("right"),at("top"),at("top"),at("underbody"),at("underbody")],"midsize"),[],"the page's own example");
  assert.deepEqual(dischargerErrors([at("rear"),at("rear")],"midsize"),["The rear holds 1 discharger; 2 are mounted there."]);
  assert.deepEqual(dischargerErrors([at("left"),at("left"),at("left")],"midsize"),["The left holds 2 dischargers; 3 are mounted there."]);
  assert.deepEqual(dischargerErrors([at("rear"),at("rear",{location:"cargo"})],"midsize"),[],"a spare in cargo is not mounted");
  assert.deepEqual(dischargerErrors([at("turret")],"midsize"),["A discharger is fixed to one facing: front, rear, left, right, top or underbody."]);
  assert.deepEqual(dischargerErrors([at("rear",{onSidecar:true})],"cycleMedium"),["Mount dischargers on the main vehicle, not a sidecar."]);
  assert.deepEqual(dischargerErrors([at("rear"),at("rear",{onSidecar:true}),at("left",{onSidecar:true})],"cycleMedium"),["Mount dischargers on the main vehicle, not a sidecar."],"sidecar ones are not counted against the cycle");
  assert.deepEqual(dischargerErrors([at("rear",{quantity:2})],"midsize"),["Record each discharger as a separate item."]);
  assert.deepEqual(dischargerErrors([at("top")],"cycleMedium"),["This vehicle cannot mount a discharger on its top."]);
  // Other weapons on the facing do not count.
  assert.deepEqual(dischargerErrors([at("rear"),structuredClone(PRESETS.smoke.system)],"midsize"),[]);
});

test("construction adds a discharger's price and 5 lb, no space, and reports a crowded facing",()=>{
  const empty=construction({body:"midsize"}),one=construction({body:"midsize",items:[PRESETS.iceDischarger]});
  assert.deepEqual([one.cost-empty.cost,one.weight-empty.weight,one.usedSpaces-empty.usedSpaces],[75,5,0]);
  assert.deepEqual(one.errors,empty.errors);
  const crowded=construction({body:"midsize",items:[PRESETS.iceDischarger,PRESETS.oilDischarger]});
  assert.ok(crowded.errors.includes("The rear holds 1 discharger; 2 are mounted there."));
});

test("a weapon hit knocks off the first discharger on a 1; a collision or roll takes every one",()=>{
  assert.equal(DISCHARGER_LOSS_ROLL,1);
  assert.deepEqual(dischargersLost(["a","b"],{die:1}),["a"]);
  for(const die of [2,3,4,5,6])assert.deepEqual(dischargersLost(["a","b"],{die}),[]);
  assert.deepEqual(dischargersLost(["a","b"],{collision:true}),["a","b"]);
  assert.deepEqual(dischargersLost([],{collision:true}),[]);assert.deepEqual(dischargersLost([],{}),[]);
  assert.throws(()=>dischargersLost(["a"],{}),/needs one die/);
});

// Every report of the next five phase ends.
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};
// Every d6 shows `one`; 2d6 always hits.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};

test("in play a discharger lays its dispenser's counter behind the car, once",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"tearGasDischarger"});const item=a.items.at(-1);
  await command("start");
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  assert.match(report,/placed tear gas field/);
  const drawing=scene.drawings.at(-1);
  assert.deepEqual([drawing.x,drawing.y,drawing.shape.width,drawing.shape.height,drawing.getFlag(ID,"hazard").kind],[0,500,50,100,"irritant"]);
  assert.equal(item.system.ammunition.value,0);
  await phases(5);
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id}),/empty/);
  assert.equal(scene.drawings.length,1);
});

// The gunner's car shoots the front of a car 4 inches away that carries a front discharger and, behind the armor,
// a front gun.
async function range({armor=20}={}) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="2";
  b.system.armor.front.value=armor;
  await b.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.smokeDischarger),name:"Front charge",system:{...structuredClone(PRESETS.smokeDischarger.system),mount:"front",location:"equipment"}},{...structuredClone(PRESETS.oilDischarger),name:"Rear charge",system:{...structuredClone(PRESETS.oilDischarger.system),mount:"rear",location:"equipment"}}]);
  const [front,rear]=b.items.filter(item=>item.system.discharger);
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  return {p,a,b,front,rear,weapon,fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5})};
}

test("in play a hit on the facing knocks its discharger off on a 1, and leaves the other facing's alone",async()=>{
  const f=await range();dice(1);await f.fire();
  const text=await turn();
  assert.match(text,/discharger check on the front 1d6 \[1\] = 1: Front charge destroyed/);
  assert.deepEqual([f.front.system.durability.value,f.rear.system.durability.value],[0,1]);
  assert.equal(f.b.system.armor.front.value,18,"the armor took the shot");
});

test("in play a roll of 2 or more loses nothing, and a destroyed discharger is not checked again",async()=>{
  const f=await range();dice(2);await f.fire();
  assert.match(await turn(),/discharger check on the front 1d6 \[2\] = 2: none lost/);
  assert.equal(f.front.system.durability.value,1);
  f.front.system.durability.value=0;
  dice(1);await f.fire();
  assert.doesNotMatch(await turn(),/discharger check/);
});

test("in play a shot through bare armor reaches the interior, never the discharger outside it",async()=>{
  const f=await range({armor:0});
  await gun(f.b);const inside=f.b.items.find(item=>item.type==="weapon"&&!item.system.discharger);inside.system.mount="front";
  dice(6);await f.fire();const text=await turn();
  assert.equal(f.front.system.durability.value,1,text);
  assert.ok(inside.system.durability.value<inside.system.durability.max,`the front gun behind the armor took it: ${inside.system.durability.value}/${inside.system.durability.max} ${text}`);
});

test("in play a collision destroys every discharger on the facing it strikes",async()=>{
  const p=driver("Pilot A"),q=driver("Pilot B"),a=vehicle("Car A",p),b=vehicle("Car B",q);game.actors.push(p,q,a,b);
  for(const actor of [a,b])await actor.createEmbeddedDocuments("Item",[{type:"component",name:"Fixture ballast",system:{kind:"cargo",location:"cargo",weight:500,spaces:0,cost:0,durability:{value:1,max:1}}}]);
  const charge=(name,mount)=>({...structuredClone(PRESETS.smokeDischarger),name,system:{...structuredClone(PRESETS.smokeDischarger.system),mount,location:"equipment"}});
  await b.createEmbeddedDocuments("Item",[charge("Front charge","front"),charge("Left one","left"),charge("Left two","left")]);
  const [front,one,two]=b.items.filter(item=>item.system.discharger);
  const source=token(a,400,400,0),target=token(b,400,400,90);canvas.scene=scene;
  await command("start");
  a.system.speed=20;b.system.speed=0;
  dice(4);
  const report=await command("collision",a,{tokenUuid:source.uuid,targetUuid:target.uuid,type:"t-bone",sideA:"front",sideB:"left"});
  assert.deepEqual([front.system.durability.value,one.system.durability.value,two.system.durability.value],[1,0,0],String(report));
});

test("in play a fired discharger is left out: the live one beside it is the one a 1 knocks off, and spent ones need no check",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="2";
  b.system.armor.right.value=30;
  const charge=name=>({...structuredClone(PRESETS.smokeDischarger),name,system:{...structuredClone(PRESETS.smokeDischarger.system),mount:"right",location:"equipment"}});
  await b.createEmbeddedDocuments("Item",[charge("Fired charge"),charge("Live charge")]);
  const [fired,live]=b.items.filter(item=>item.system.discharger);
  fired.system.ammunition.value=0;
  // The target faces right across the scene, so its right side faces the shooter below it.
  const source=token(a,400,1200,0),target=token(b,400,800,90);canvas.scene=scene;await command("start");
  const fire=()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"right",modifier:5});
  dice(1);await fire();
  assert.match(await turn(),/discharger check on the right 1d6 \[1\] = 1: Live charge destroyed/);
  assert.deepEqual([fired.system.durability.value,live.system.durability.value],[1,0]);
  dice(1);await fire();
  assert.doesNotMatch(await turn(),/discharger check/);
  assert.equal(fired.system.durability.value,1);
});

test("in play a hit on a cycle's front checks the discharger there",async()=>{
  const p=driver("Gunner"),q=driver("Rider"),a=vehicle("Shooter",p),b=vehicle("Cycle",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="2";
  b.system.design.body="cycleMedium";b.system.design.wheels=2;b.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));
  b.system.armor.front.value=20;
  await b.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.smokeDischarger),name:"Front charge",system:{...structuredClone(PRESETS.smokeDischarger.system),mount:"front",location:"equipment"}}]);
  const front=b.items.find(item=>item.system.discharger);
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  dice(1);await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5});
  assert.match(await turn(),/discharger check on the front 1d6 \[1\] = 1: Front charge destroyed/);
  assert.equal(front.system.durability.value,0);
  // Through bare armor, the shot goes on to the cycle's parts, never to a live discharger outside it.
  const spare=(await b.createEmbeddedDocuments("Item",[{...structuredClone(PRESETS.oilDischarger),name:"Second charge",system:{...structuredClone(PRESETS.oilDischarger.system),mount:"front",location:"equipment"}}]),b.items.find(item=>item.name==="Second charge"));
  b.system.armor.front.value=0;
  await turn();dice(6);await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5});await turn();
  assert.equal(spare.system.durability.value,1);
});
