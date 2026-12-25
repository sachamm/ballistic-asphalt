// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 85: component armor (#27 step 5). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {COMPONENT_ARMOR_COST,COMPONENT_ARMOR_WEIGHT,COMPONENT_ARMOR_MAX,COMPONENT_ARMOR_SPACE,COMPONENT_ARMOR_SOURCE,componentArmorBuild,componentArmorSplit,componentArmorShield,componentArmorFitted,componentArmorLeft,componentArmorFits,componentArmorErrors} from "../module/rules/component-armor.mjs";
import {interiorComponentDamage} from "../module/rules/grenade-interior.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {COMPONENT_ARMOR_AFTER_BUILD} from "../module/services/equipment.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command,owner,gm} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("armor is $5 and 2 lb a point for each space of the part, up to 10 points, and takes a space",()=>{
  assert.deepEqual([COMPONENT_ARMOR_COST,COMPONENT_ARMOR_WEIGHT,COMPONENT_ARMOR_MAX,COMPONENT_ARMOR_SPACE],[5,2,10,1]);
  assert.deepEqual(COMPONENT_ARMOR_SOURCE,{publication:BOOK,page:85});
  // The page's two examples: a six-space plant is $30 and 12 lb a point, a two-space laser $10 and 4 lb.
  assert.deepEqual(componentArmorBuild(1,6),{cost:30,weight:12,space:1,covered:6});
  assert.deepEqual(componentArmorBuild(1,2),{cost:10,weight:4,space:1,covered:2});
  assert.deepEqual(componentArmorBuild(4,2),{cost:40,weight:16,space:1,covered:2});
  // A part of less than one space, or none, is priced as one space.
  assert.deepEqual(componentArmorBuild(3,1/3),{cost:15,weight:6,space:1,covered:1});
  assert.deepEqual(componentArmorBuild(3,0),{cost:15,weight:6,space:1,covered:1});
  assert.deepEqual(componentArmorBuild(0,4),{cost:0,weight:0,space:0,covered:0});
});

test("the armor is lost before the part, and a destroyed part's armor protects nothing",()=>{
  assert.deepEqual(componentArmorSplit(3,4,7),{durability:3,armor:4});
  assert.deepEqual(componentArmorSplit(3,4,5),{durability:3,armor:2});
  assert.deepEqual(componentArmorSplit(3,4,3),{durability:3,armor:0});
  assert.deepEqual(componentArmorSplit(3,4,1),{durability:1,armor:0});
  assert.deepEqual(componentArmorSplit(3,4,-2),{durability:0,armor:0});
  assert.deepEqual(componentArmorSplit(3,0,2),{durability:2,armor:0});
  const part=(durability,value,max)=>({durability:{value:durability,max:3},componentArmor:{value,max}});
  assert.deepEqual([componentArmorFitted(part(3,2,4)),componentArmorLeft(part(3,2,4)),componentArmorShield(part(3,2,4))],[4,2,2]);
  assert.equal(componentArmorShield(part(0,2,4)),0);
  assert.equal(componentArmorLeft(part(3,9,4)),4,"never more than was fitted");
  assert.deepEqual([componentArmorFitted({}),componentArmorLeft({}),componentArmorShield({durability:{value:3}})],[0,0,0]);
});

const weapon=(mount,points,extra={})=>({type:"weapon",system:{kind:"projectile",mount,location:"equipment",spaces:1,quantity:1,durability:{value:3,max:3},componentArmor:{value:points,max:points},...extra}});
const plant=points=>({type:"component",system:{kind:"plant",location:"frontPlant",spaces:0,durability:{value:10,max:10},componentArmor:{value:points,max:points}}});
test("a design may armor the plant and one weapon on each mount",()=>{
  assert.deepEqual(componentArmorErrors([weapon("front",0),plant(0)]),[]);
  assert.deepEqual(componentArmorErrors([weapon("front",5),weapon("rear",5),weapon("turret",5),plant(10)]),[]);
  assert.deepEqual(componentArmorErrors([weapon("front",5),weapon("front",5)]),["Only one weapon on the front mount can carry component armor."]);
  assert.deepEqual(componentArmorErrors([weapon("front",5),weapon("front",0)]),[],"an unarmored weapon beside it is fine");
  assert.deepEqual(componentArmorErrors([weapon("front",11)]),["A part carries at most 10 points of component armor."]);
  assert.deepEqual(componentArmorErrors([weapon("front",5,{location:"cargo"})]),["Component armor fits an installed part, not one packed as cargo."]);
  assert.deepEqual(componentArmorErrors([weapon("front",5,{onSidecar:true})]),["Component armor on a sidecar's parts is not supported yet."]);
  assert.deepEqual(componentArmorErrors([weapon("front",5,{quantity:2})]),["Record each armored part as a separate item."]);
  assert.deepEqual(componentArmorErrors([weapon("rear",5,{discharger:true})]),["Component armor fits an installed weapon or the power plant."]);
  assert.deepEqual(componentArmorErrors([{type:"component",system:{kind:"extinguisher",location:"equipment",componentArmor:{value:2,max:2}}}]),["Component armor fits an installed weapon or the power plant."]);
  assert.deepEqual(componentArmorErrors([weapon("front",5)],{cycle:true}),["Component armor on a cycle is not supported yet."]);
  assert.equal(componentArmorFits(weapon("front",0)),true);assert.equal(componentArmorFits(plant(0)),true);
  for(const field of ["componentArmor.value","componentArmor.max"])assert.ok(ITEM_STAT_FIELDS.includes(field));
});

test("construction adds the armor's price, weight and one space, by the part's own space",()=>{
  const armored=(preset,points,extra={})=>({...structuredClone(preset),system:{...structuredClone(preset.system),location:"equipment",componentArmor:{value:points,max:points},...extra}});
  const bare=construction({body:"midsize",items:[PRESETS.gun]}),gunArmor=construction({body:"midsize",items:[armored(PRESETS.gun,5)]});
  assert.deepEqual([gunArmor.cost-bare.cost,gunArmor.weight-bare.weight,gunArmor.usedSpaces-bare.usedSpaces],[25,10,1],"a one-space gun");
  // Its extra magazine is armored with it: two spaces.
  const feed={id:"m1",ammunition:{value:20,max:20}},fed=construction({body:"midsize",items:[armored(PRESETS.gun,0,{magazines:[feed]})]}),fedArmor=construction({body:"midsize",items:[armored(PRESETS.gun,5,{magazines:[feed]})]});
  assert.deepEqual([fedArmor.cost-fed.cost,fedArmor.weight-fed.weight,fedArmor.usedSpaces-fed.usedSpaces],[50,20,1]);
  // A third-of-a-space rocket is priced as one space.
  const rocket=construction({body:"midsize",items:[PRESETS.miniRocket]}),rocketArmor=construction({body:"midsize",items:[armored(PRESETS.miniRocket,2)]});
  assert.deepEqual([rocketArmor.cost-rocket.cost,rocketArmor.weight-rocket.weight,Math.round((rocketArmor.usedSpaces-rocket.usedSpaces)*1e6)/1e6],[10,4,1]);
  // The plant: a five-space unit, six with a one-space part fixed to it.
  const none=construction({body:"midsize",plant:"car3"}),unit=construction({body:"midsize",plant:"car3",items:[plant(4)]});
  assert.deepEqual([unit.cost-none.cost,unit.weight-none.weight,unit.usedSpaces-none.usedSpaces],[100,40,1]);
  const fixed={type:"component",system:{kind:"laserBattery",location:"equipment",spaces:1,cost:0,weight:0,quantity:1,durability:{value:1,max:1}}};
  const withFixed=construction({body:"midsize",plant:"car3",items:[fixed]}),unitFixed=construction({body:"midsize",plant:"car3",items:[fixed,plant(4)]});
  assert.deepEqual([unitFixed.cost-withFixed.cost,unitFixed.weight-withFixed.weight],[120,48]);
  assert.ok(construction({body:"midsize",items:[armored(PRESETS.gun,5),armored(PRESETS.gun,5)]}).errors.includes("Only one weapon on the front mount can carry component armor."));
  assert.deepEqual(gunArmor.errors,bare.errors);
});

test("a blast inside the vehicle wears the armor down first; an unarmored part's record is unchanged",()=>{
  const item=(id,durability,armor,extra={})=>({id,name:id,system:{durability:{value:durability,max:durability},...(armor?{componentArmor:{value:armor,max:armor}}:{}),...extra}});
  assert.deepEqual(interiorComponentDamage([item("a",3,0)],2),[{id:"a",name:"a",from:{durability:3},to:{durability:1}}]);
  assert.deepEqual(interiorComponentDamage([item("a",3,4)],2),[{id:"a",name:"a",from:{durability:3,armor:4},to:{durability:3,armor:2}}]);
  assert.deepEqual(interiorComponentDamage([item("a",3,1)],3),[{id:"a",name:"a",from:{durability:3,armor:1},to:{durability:1,armor:0}}]);
  assert.deepEqual(interiorComponentDamage([item("pod",3,1,{rocketPod:true,rockets:6})],3),[{id:"pod",name:"pod",from:{durability:3,rockets:6,armor:1},to:{durability:1,rockets:2,armor:0}}],"two rockets for each DP the pod itself loses");
});

// Every d6 shows `one`; 2d6 always hits.
const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};

test("in play the armor is fitted between encounters, in a world that allows the book",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const first=await gun(a);await gun(a);const second=a.items.filter(item=>item.type==="weapon")[1];
  await assert.rejects(command("configureComponentArmor",a,{itemId:first.id,points:4}),/Compendium|publication|allow/i);
  allow();
  assert.match(await command("configureComponentArmor",a,{itemId:first.id,points:4}),/4 points of component armor fitted/);
  assert.deepEqual(first.system.componentArmor,{value:4,max:4});
  await assert.rejects(command("configureComponentArmor",a,{itemId:second.id,points:2}),/Only one weapon on the front mount/);
  await assert.rejects(command("configureComponentArmor",a,{itemId:first.id,points:11}),/Component armor points/);
  await assert.rejects(command("configureComponentArmor",a,{itemId:"missing",points:1}),/Choose an installed weapon or the power plant/);
  // Refitted to fewer points, worn armor keeps no more than it had left.
  first.system.componentArmor.value=1;
  await command("configureComponentArmor",a,{itemId:first.id,points:3});
  assert.deepEqual(first.system.componentArmor,{value:1,max:3});
  assert.match(await command("configureComponentArmor",a,{itemId:first.id,points:0}),/component armor removed/);
  assert.deepEqual(first.system.componentArmor,{value:0,max:0});
  await command("configureComponentArmor",a,{itemId:first.id,points:2});
  await command("start");
  await assert.rejects(command("configureComponentArmor",a,{itemId:first.id,points:5}),/between encounters/);
});

// The gunner's car shoots the bare front of a car 4 inches away; its front gun is the first part reached.
async function range(points) {
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);weapon.system.damage="2";
  b.system.armor.front.value=0;
  const part=await gun(b);if(points)part.system.componentArmor={value:points,max:points};
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  return {b,part,fire:async()=>{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:5});return turn();}};
}

test("in play a shot that gets inside is stopped by a weapon's component armor before the weapon is harmed",async()=>{
  const f=await range(3);dice(6);
  await f.fire();
  assert.deepEqual([f.part.system.componentArmor.value,f.part.system.durability.value],[1,3]);
  await f.fire();
  assert.deepEqual([f.part.system.componentArmor.value,f.part.system.durability.value],[0,2],"one point of armor left, then the gun");
  await f.fire();
  assert.deepEqual([f.part.system.componentArmor.value,f.part.system.durability.value],[0,0]);
});

test("in play an unarmored weapon is harmed as before",async()=>{
  const f=await range(0);dice(6);
  await f.fire();
  assert.equal(f.part.system.durability.value,1);
  assert.equal(f.part.system.componentArmor,undefined);
});

test("a turret weapon's armor takes its space in the turret, not the body",()=>{
  const turretGun=points=>({...structuredClone(PRESETS.gun),system:{...structuredClone(PRESETS.gun.system),location:"equipment",mount:"turret",...(points?{componentArmor:{value:points,max:points}}:{})}});
  const full="Turret capacity exceeded or no suitable turret is installed.";
  const bare=construction({body:"midsize",items:[PRESETS.turret2,turretGun(0)]}),armored=construction({body:"midsize",items:[PRESETS.turret2,turretGun(5)]});
  assert.deepEqual([armored.cost-bare.cost,armored.weight-bare.weight,armored.usedSpaces-bare.usedSpaces],[25,10,0]);
  assert.equal(armored.errors.includes(full),false,"one space of gun and one of armor fill a two-space turret");
  assert.equal(construction({body:"midsize",items:[PRESETS.turret1,turretGun(0)]}).errors.includes(full),false);
  assert.ok(construction({body:"midsize",items:[PRESETS.turret1,turretGun(5)]}).errors.includes(full),"a one-space turret has no room for it");
});

test("after the vehicle's first build only the GM fits, changes or removes the armor",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);allow();
  const part=await gun(a),as=(user,points)=>execute({action:"configureComponentArmor",actorUuid:a.uuid,payload:{itemId:part.id,points}},user);
  assert.match(await as(owner,2),/2 points of component armor fitted/,"a design in progress is its owner's to change");
  await command("build",a);
  for(const points of [4,0])await assert.rejects(as(owner,points),error=>error.message===COMPONENT_ARMOR_AFTER_BUILD);
  assert.deepEqual(part.system.componentArmor,{value:2,max:2});
  assert.match(await as(gm,4),/4 points of component armor fitted/);
  assert.deepEqual(part.system.componentArmor,{value:2,max:4},"worn or not, a refit never adds points to armor already there");
});

test("a record holding more armor than was fitted counts only what was fitted",async()=>{
  const f=await range(2);f.part.system.componentArmor={value:9,max:2};dice(6);
  await f.fire();
  assert.deepEqual([f.part.system.componentArmor.value,f.part.system.durability.value],[0,3],"two points stop the two damage");
});

test("in play a vehicle fire's point each turn wears the armor before the part",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const part=await gun(a);part.system.componentArmor={value:1,max:1};
  await command("start");a.system.burning=true;dice(6);
  await turn();
  assert.deepEqual([part.system.componentArmor.value,part.system.durability.value],[0,3]);
  await turn();
  assert.deepEqual([part.system.componentArmor.value,part.system.durability.value],[0,2]);
});
