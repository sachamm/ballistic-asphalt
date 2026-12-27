// SPDX-License-Identifier: GPL-3.0-only
// Plant-shorting rocket (Compendium, second edition, 1990, pp. 34 and 77; issue #27). Numbers were read from the
// page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {burstSpecification} from "../module/rules/weapon-effects.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {platformRocket} from "../module/rules/turrets.mjs";
import {PLANT_SHORT_SOURCE,plantShorting,plantShorted} from "../module/rules/plant-short.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,driver,vehicle,command,token,phases,scene,gun} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("the rocket carries its entry's numbers and is a single-shot rocket like the others",()=>{
  const preset=PRESETS.plantShortRocket,data=preset.system;
  assert.deepEqual(PLANT_SHORT_SOURCE,{publication:BOOK,page:77});assert.deepEqual(sourceOf(preset),PLANT_SHORT_SOURCE);
  assert.deepEqual([data.toHit,data.damage,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight],[9,"1d6-1",1,500,40,1,1,0,0]);
  assert.deepEqual([data.burst,data.disposable,data.repairClass,data.explosive],[true,true,"rocket",true]);
  assert.deepEqual(burstSpecification(data),{radius:1,reference:{publication:BOOK,page:34,fields:["burstRadius"]}});
  assert.equal(weaponDeclarationClass(data),"rocket");assert.equal(platformRocket({type:"weapon",system:data}),true);
  assert.equal(plantShorting(data),true);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>plantShorting(PRESETS[key].system)),["plantShortRocket",...[1,2,3].map(size=>`plantShortRocketMagazine${size}`)]);
  const weapons=Object.values(PRESETS).filter(entry=>entry.type==="weapon");
  assert.equal(new Set(weapons.map(entry=>weaponType(entry.system))).size,weapons.length);
});

test("only this rocket shorts a plant, only an electric one, and only when it damages it",()=>{
  const hit={plantShort:true},change=(id,from,to)=>({id,from:{durability:from},to:{durability:to}});
  assert.equal(plantShorted(hit,[change("p",10,9)],"p"),true,"a single point is enough");
  assert.equal(plantShorted(hit,[change("p",10,0)],"p"),true);
  assert.equal(plantShorted(hit,[change("p",10,10)],"p"),false,"reached but not damaged");
  assert.equal(plantShorted(hit,[change("w",3,0)],"p"),false,"another part took it");
  assert.equal(plantShorted(hit,[change("p",10,9)],null),false,"a combustion engine has no electric plant to short");
  assert.equal(plantShorted({},[change("p",10,9)],"p"),false,"any other weapon");
  assert.equal(plantShorted(hit,[],"p"),false);assert.equal(plantShorted(hit,undefined,"p"),false);assert.equal(plantShorted(undefined,[change("p",10,9)],"p"),false);
});

// The gunner's car shoots the front of a car 4 inches away; its power plant is behind that armor.
async function range({weapon:key="plantShortRocket",armor=0,engine=false}={}) {
  resetGameplay();allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=key==="gun"?await gun(a):(await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS[key])]))[0];
  b.system.armor.front.value=armor;b.system.power={value:60,max:100};
  await b.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10},...(engine?{gas:{engine:"gas100"}}:{})}}]);
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  return {b,plant:b.items.contents.find(item=>item.system.kind==="plant"),fire:()=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5})};
}
// 2d6 always hits; a rocket's 1d6-1 comes to 2; every other die shows 3.
const dice=()=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:this.formula==="1d6-1"?2:/^\d+$/.test(this.formula)?Number(this.formula):3;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};

test("in play a rocket that damages the electric plant empties it of power, and the report says so",async()=>{
  const f=await range();
  await f.b.createEmbeddedDocuments("Item",[structuredClone(PRESETS.electricLaserBattery)]);
  const cell=f.b.items.at(-1);
  cell.system.power.value=39;
  dice();await f.fire();
  assert.equal(f.b.system.power.value,60,"nothing until the damage is resolved");
  const report=String(await phases(1));
  assert.equal(f.plant.system.durability.value,8);assert.equal(f.b.system.power.value,0);
  assert.match(report,/the power plant is shorted and loses all its power/);
  assert.equal(f.b.system.power.max,100,"it can be recharged as usual");
  assert.equal(cell.system.power.value,39,"shorting the plant leaves the battery alone");
});

test("in play a rocket the armor stops shorts nothing",async()=>{
  const f=await range({armor:5});dice();await f.fire();
  const report=String(await phases(1));
  assert.equal(f.plant.system.durability.value,10);assert.equal(f.b.system.power.value,60);
  assert.doesNotMatch(report,/shorted/);
});

test("in play an ordinary weapon that damages the plant leaves its power alone",async()=>{
  const f=await range({weapon:"gun"});dice();await f.fire();
  const report=String(await phases(1));
  assert.ok(f.plant.system.durability.value<10,"the shot reached the plant");
  assert.equal(f.b.system.power.value,60);assert.doesNotMatch(report,/shorted/);
});

test("in play a rocket that damages a combustion engine leaves the vehicle's power alone",async()=>{
  const f=await range({engine:true});dice();await f.fire();
  const report=String(await phases(1));
  assert.ok(f.plant.system.durability.value<10,"the rocket reached the engine");
  assert.equal(f.b.system.power.value,60);assert.doesNotMatch(report,/shorted/);
});

// A cycle's hits take their own route (Classic p. 26): the side table's 6 is the power plant.
test("in play a rocket that damages a cycle's electric plant empties it too",async()=>{
  allow();
  const p=driver("Gunner"),q=driver("Cyclist"),a=vehicle("Shooter",p),cycle=vehicle("Heavy cycle",q);
  const [rocket]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.plantShortRocket)]);
  cycle.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  cycle.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  cycle.system.power={value:40,max:60};
  await cycle.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:4,max:4}}}]);
  const plant=cycle.items.find(item=>item.system.kind==="plant");
  game.actors.push(p,q,a,cycle);token(a,0,500,90);const target=token(cycle,200,500,0);canvas.scene=scene;
  await command("start");
  const BaseRoll=globalThis.Roll,rolls=[{total:12,dice:[6,6]},{total:2,dice:[3]},{total:6,dice:[3,3]}];
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const next=rolls.shift()??{total:6,dice:[3,3]};this.total=next.total;this.dice=[{results:next.dice.map(result=>({result}))}];return this;}};
  let report;
  try{await command("attack",a,{itemId:rocket.id,targetUuid:target.uuid,modifier:10});report=String(await command("next"));}finally{globalThis.Roll=BaseRoll;}
  assert.equal(plant.system.durability.value,2,"the rocket reached the plant");
  assert.equal(cycle.system.power.value,0);
  assert.match(report,/hit power plant \(2 damage\); the power plant is shorted and loses all its power/);
});

test("in play the rocket fired from a tripod carries its shorting effect to the hit",async()=>{
  allow();
  const operator=driver("Tripod operator");operator.system.campaign={funds:3000,log:[]};operator.system.pedestrian={pace:"stationary"};
  const q=driver("Target pilot"),b=vehicle("Target",q);
  game.actors.push(operator,q,b);token(operator,400,1200,0);const target=token(b,400,800,180);canvas.scene=scene;
  await command("buyTripod",operator,{preset:"plantShortRocket"});
  const tripod=operator.items.at(-1);
  await command("changeTripod",operator,{itemId:tripod.id,mode:"laidDown"});
  await command("start");dice();
  await command("fireTripod",operator,{itemId:tripod.id,targetUuid:target.uuid,side:"front",modifier:10});
  assert.deepEqual(saved.pending.filter(hit=>hit.actorUuid===b.uuid).map(hit=>hit.plantShort),[true]);
});
