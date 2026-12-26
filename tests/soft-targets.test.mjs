// SPDX-License-Identifier: GPL-3.0-only
// The dart-stream gun (Compendium, second edition, 1990, p. 76; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {areaEffectWeapon} from "../module/rules/area-sweeps.mjs";
import {eligibleTripodPresets,tripodWeapon} from "../module/rules/personal-tripods.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {SOFT_SOURCE,softOnly,softReach,softCycleLocation} from "../module/rules/soft-targets.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases,retractableGuards} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const turn=async()=>{const reports=[];for(let i=0;i<5;i++)reports.push(String(await command("next")));return reports.join("\n");};

test("the gun carries its entry's numbers and totals to the loaded cost and weight",()=>{
  const preset=PRESETS.dartGun,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:76});assert.deepEqual(SOFT_SOURCE,{publication:BOOK,page:76});
  assert.deepEqual([data.toHit,data.damage,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight],[6,"1d6+1",2,700,100,1,20,10,2.5]);
  assert.equal(data.cost+data.ammunition.max*data.ammoCost,900);
  assert.equal(data.weight+data.ammunition.max*data.ammoWeight,150);
  assert.deepEqual([data.kind,data.areaEffect,data.softOnly,data.burst],["projectile",true,true,undefined]);
  assert.equal(areaEffectWeapon(data),true);
  assert.equal(weaponDeclarationClass(data),"smallBore");
  assert.deepEqual([...equipmentGateFor("dartGun").readyActions],["standardFire"]);
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight],[900,150]);
  // On a tripod it keeps its rule.
  assert.ok(eligibleTripodPresets().includes("dartGun"));
  assert.equal(tripodWeapon("dartGun").system.softOnly,true);
  // No other weapon has the rule.
  assert.deepEqual(Object.keys(PRESETS).filter(key=>softOnly(PRESETS[key].system)),["dartGun"]);
});

test("it harms a person on foot or a tire, a cycle by its location roll, and nothing else",()=>{
  assert.equal(softReach({pedestrian:true}),"full");
  assert.equal(softReach({tire:true}),"full");
  assert.equal(softReach({tire:true,cycle:true}),"full");
  assert.equal(softReach({cycle:true}),"cycle");
  assert.equal(softReach({cycle:true,sidecar:true}),"none");
  assert.equal(softReach({cycle:true,part:true}),"none");
  assert.equal(softReach({}),"none");
  assert.deepEqual(["driver","tire","plant","weapon","armor"].map(softCycleLocation),[true,true,false,false,false]);
});

// The gunner's car, 4 inches from a target car that shows it the side `side`.
async function range(side="front",{hub=0,guards=false,body=null}={}) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const [weapon]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.dartGun)]);
  if(hub)await command("configureWheelHub",b,{corner:"front-left",points:hub});
  if(guards)await retractableGuards(b);
  if(body)b.system.design={...b.system.design,body};
  const source=token(a,400,1200,0),target=token(b,400,800,{left:270,right:90,front:180}[side]);canvas.scene=scene;await command("start");
  return {a,b,p,weapon,fire:extra=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side,modifier:20,...extra})};
}
const armorOf=actor=>Object.values(actor.system.armor).reduce((sum,face)=>sum+face.value+(face.metal??0),0);

test("in play a shot at a car's armor does nothing, and its round is spent",async()=>{
  const f=await range(),before=armorOf(f.b),parts=f.b.items.contents.map(item=>item.system.durability?.value);
  const report=String(await f.fire());
  assert.match(report,/hit; .*no damage: the flechettes harm only people and tires/);
  await turn();
  assert.equal(armorOf(f.b),before);
  assert.deepEqual(f.b.items.contents.map(item=>item.system.durability?.value),parts);
  assert.equal(f.weapon.system.ammunition.value,19);
});

test("in play a shot at a tire does its damage",async()=>{
  const f=await range("left"),before=f.b.system.tires[0].value;
  // Each die shows 3: 1d6+1 is 4.
  await f.fire({targetType:"tire",tire:0});await turn();
  assert.equal(before-f.b.system.tires[0].value,Math.min(before,4));
});

test("in play an armored hub that meets the shot stops it and is not harmed",async()=>{
  const f=await range("left",{hub:3}),before=f.b.system.tires[0].value,hub=()=>f.b.items.contents.find(item=>item.system.kind==="wheelHub");
  await f.fire({targetType:"tire",tire:0});const report=await turn();
  assert.match(report,/hub intercepted \(3\); the flechettes harm only people and tires/);
  assert.equal(f.b.system.tires[0].value,before);
  assert.equal(hub().system.guardArmor.value,3);
  assert.doesNotMatch(report,/hazard|control/i,"a shot that did nothing gives no hazard");
});

test("in play a wheelguard that meets the shot stops it and is not harmed",async()=>{
  const f=await range("left",{guards:true}),before=f.b.system.tires[0].value,guard=()=>f.b.items.contents.find(item=>item.system.kind==="wheelguard"&&item.system.guardCorner==="front-left");
  await f.fire({targetType:"tire",tire:0});const report=await turn();
  assert.match(report,/wheel guard intercepted \(3\); the flechettes harm only people and tires/);
  assert.equal(f.b.system.tires[0].value,before);
  assert.doesNotMatch(report,/hazard|control/i);
  assert.equal(guard().system.guardArmor.value,5);
});

test("in play a shot at a trike's body does nothing",async()=>{
  const f=await range("front",{body:"trikeMedium"}),before=[armorOf(f.b),f.b.system.tires.map(tire=>tire.value)];
  assert.match(String(await f.fire()),/no damage: the flechettes harm only people and tires/);
  await turn();
  assert.deepEqual([armorOf(f.b),f.b.system.tires.map(tire=>tire.value)],before);
});

test("in play a tripod-mounted gun follows the same rule",async()=>{
  allow();
  const operator=driver("Operator"),walker=driver("Walker"),q=driver("Pilot"),car=vehicle("Car",q);
  operator.system.campaign={funds:5000,log:[]};operator.system.pedestrian={pace:"stationary"};
  walker.system.pedestrian={pace:"stationary"};walker.system.bodyArmor={value:6,max:6};
  game.actors.push(operator,walker,q,car);
  token(operator,0,3000,0);const onFoot=token(walker,0,0,0),parked=token(car,300,0,180);canvas.scene=scene;
  await command("buyTripod",operator,{preset:"dartGun"});const tripod=operator.items.at(-1);
  assert.equal(tripod.system.softOnly,true);
  await command("changeTripod",operator,{itemId:tripod.id,mode:"laidDown"});
  await command("start");
  const before=armorOf(car);
  assert.match(String(await command("fireTripod",operator,{itemId:tripod.id,targetUuid:parked.uuid,modifier:20})),/the flechettes harm only people and tires/);
  await phases(5);
  assert.equal(armorOf(car),before);
  await command("fireTripod",operator,{itemId:tripod.id,targetUuid:onFoot.uuid,modifier:20});await phases(5);
  assert.equal(walker.system.bodyArmor.value,2);
});

test("in play a person on foot is hit as by any shot, body armor and all",async()=>{
  allow();
  const p=driver("Gunner"),w=driver("Walker"),a=vehicle("Gun car",p);
  w.system.pedestrian={pace:"stationary"};w.system.bodyArmor={value:6,max:6};
  game.actors.push(p,w,a);token(a,0,500,0);const walker=token(w,0,200,0);canvas.scene=scene;
  const [weapon]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.dartGun)]);
  await command("start");
  await command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:walker.uuid,targetType:"pedestrian",modifier:20});await phases(5);
  assert.deepEqual([w.system.bodyArmor.value,w.system.health.value],[2,3]);
});

// A cycle with a rider in body armor; the shooter is at its left side or dead ahead of it.
async function cycleRange(side) {
  allow();
  const p=driver("Gunner"),r=driver("Rider"),a=vehicle("Shooter",p),c=vehicle("Cycle",r);
  r.system.bodyArmor={value:10,max:10};
  c.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  c.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
  await c.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",durability:{value:4,max:4}}}]);
  const [weapon]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS.dartGun)]);
  game.actors.push(p,r,a,c);
  const source=token(a,400,1200,0),target=token(c,400,800,{left:270,front:180}[side]);canvas.scene=scene;await command("start");
  const state=()=>({armor:armorOf(c),plant:c.items.contents.find(item=>item.system.kind==="plant").system.durability.value,rider:r.system.bodyArmor.value,tires:c.system.tires.map(tire=>tire.value)});
  // The dice in order: to hit, damage (4), then the cycle's location roll.
  const fire=async location=>{
    const rolls=[{total:12,dice:[6,6]},{total:4,dice:[3]},{total:location,dice:[location]}],Original=globalThis.Roll;
    globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const next=rolls.shift()??{total:6,dice:[3,3]};this.total=next.total;this.dice=[{results:next.dice.map(result=>({result,active:true}))}];return this;}};
    try{await command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side,modifier:20});return String(await command("next"));}finally{globalThis.Roll=Original;}
  };
  return {c,state,fire};
}

test("in play a shot at a cycle's side harms the rider, and does nothing to the power plant",async()=>{
  let f=await cycleRange("left"),before=f.state();
  await f.fire(4);
  assert.deepEqual(f.state(),{...before,rider:before.rider-4},"the side table gives the rider");
  resetGameplay();
  f=await cycleRange("left");before=f.state();
  assert.match(await f.fire(6),/struck the power plant; the flechettes harm only people and tires/);
  assert.deepEqual(f.state(),before);
});

test("in play a shot at a cycle's front harms its wheel on 11 or 12, and is stopped by the armor otherwise",async()=>{
  let f=await cycleRange("front"),before=f.state();
  assert.match(await f.fire(7),/front armor struck; the flechettes harm only people and tires/);
  assert.deepEqual(f.state(),before);
  resetGameplay();
  f=await cycleRange("front");before=f.state();
  await f.fire(11);
  assert.deepEqual(f.state(),{...before,tires:[0,4]});
  // With no front armor left the shot goes on to the side table (the next roll there is 6: the power plant).
  resetGameplay();
  f=await cycleRange("front");f.c.system.armor.front.value=0;f.c.system.armor.front.metal=0;before=f.state();
  assert.match(await f.fire(7),/struck the power plant; the flechettes harm only people and tires/);
  assert.deepEqual(f.state(),before);
});
