// SPDX-License-Identifier: GPL-3.0-only
// Weapon pods on a cycle (Compendium, second edition, 1990, pp. 82-83; issue #27). Numbers were read from the page
// images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {saved,scene,driver,vehicle,token,command,resetGameplay} from "./support/gameplay-fixture.mjs";
import {construction} from "../module/rules/construction.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";

beforeEach(resetGameplay);
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey("compendium-2e-1990")?true:get(scope,key);};
// The dice of one attack: `one` for a single die, `two` for a pair.
const dice=(one,two)=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?two:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=[{results:[{result:this.total}]}];return this;}};};

async function cycle(armor=3) {
  allow();
  const p=driver("Rider"),a=vehicle("Cycle",p);game.actors.push(p,a);
  Object.assign(a.system.design,{body:"cycleHeavy",wheels:2,plant:"cycle3"});
  a.system.tires=["front","rear"].map(corner=>({label:corner,corner,value:9,max:9}));
  token(a,400,1200,0);canvas.scene=scene;
  await command("configureWeaponPods",a,{size:1,armor});
  await a.createEmbeddedDocuments("Item",[{name:"Plant",type:"component",system:{kind:"plant",location:"frontPlant",durability:{value:10,max:10}}}]);
  await command("preset",a,{preset:"gun"});const inside=a.items.at(-1);inside.system.mount="front";
  await command("preset",a,{preset:"gun"});const outside=a.items.at(-1);outside.system.mount="front";
  await command("podWeapon",a,{itemId:outside.id,side:"left"});
  await command("start");
  const left=a.items.contents.find(item=>item.system.kind==="weaponPod"&&item.system.mount==="left");
  return {p,a,inside,outside,left,plant:a.items.contents.find(item=>item.system.kind==="plant"),
    hit:async(amount,extra={})=>{saved.pending.push({actorUuid:a.uuid,weapon:true,side:"left",amount,travelHeading:0,...extra});return String(await command("next"));}};
}

test("a cycle's pods cost and weigh what any do, take no room inside, and slow it by a tenth",()=>{
  const pod=mount=>({type:"component",system:{kind:"weaponPod",location:"equipment",mount,capacity:1,guardArmor:{value:0,max:0},quantity:1,durability:{value:1,max:1}}});
  const build=items=>construction({body:"cycleHeavy",wheels:2,plant:"cycle3",items});
  const bare=build([]),fitted=build([pod("left"),pod("right")]);
  assert.deepEqual([fitted.cost-bare.cost,fitted.usedSpaces-bare.usedSpaces],[1000,0]);
  assert.ok(fitted.topSpeed<bare.topSpeed);
  assert.doesNotMatch(fitted.errors.join(),/pod/);
  assert.match(construction({body:"cycleHeavy",wheels:2,plant:"cycle3",sidecar:"heavySidecar",items:[pod("left"),pod("right")]}).errors.join(),/sidecar cannot carry weapon pods/);
});

test("fire on the side strikes the pod on a 1: its armor, then its weapon, then the cycle",async()=>{
  const f=await cycle();dice(1,6);
  // Three stop in the armor and three in the gun; the last two reach the power plant on a side roll of 6.
  const report=await f.hit(8);
  assert.match(report,/pod die 1: the left pod is struck, its armor absorbs 3, then Machine gun \(3 damage\)/);
  assert.match(report,/side 2d6=6 hit power plant \(2 damage\)/);
  assert.deepEqual([f.left.system.guardArmor.value,f.outside.system.durability.value,f.plant.system.durability.value,f.inside.system.durability.value],[0,0,8,3]);
});

test("a small hit ends in the pod, and a die above 1 misses it",async()=>{
  const f=await cycle();dice(1,6);
  const report=await f.hit(2);
  assert.match(report,/its armor absorbs 2/);assert.doesNotMatch(report,/power plant/);
  assert.deepEqual([f.left.system.guardArmor.value,f.plant.system.durability.value],[1,10]);
  dice(2,6);
  assert.match(await f.hit(2),/pod die 2: the left pod is missed; side 2d6=6 hit power plant \(2 damage\)/);
  assert.deepEqual([f.left.system.guardArmor.value,f.plant.system.durability.value],[1,8]);
});

test("the side table's weapon is never one in a pod, and the ends and the rider are not behind one",async()=>{
  const f=await cycle();dice(6,8);
  assert.match(await f.hit(1),/side 2d6=8 hit Machine gun \(1 damage\)/);
  assert.deepEqual([f.inside.system.durability.value,f.outside.system.durability.value],[2,3]);
  dice(1,6);
  assert.doesNotMatch(await f.hit(1,{side:"front"}),/pod/);
  assert.doesNotMatch(await f.hit(1,{rider:true}),/pod/);
  assert.equal(f.left.system.guardArmor.value,3);
});

test("an empty rocket magazine in a pod is lost once the pod's armor is breached",async()=>{
  const f=await cycle(1);
  await command("end");
  Object.assign(f.outside.system,{rocketMagazine:true,ammunition:{value:0,max:1},durability:{value:2,max:2}});
  await command("start");dice(1,6);
  await f.hit(1);
  assert.equal(f.outside.system.durability.value,2,"the armor held");
  assert.match(await f.hit(1),/the empty .* is lost/);
  assert.equal(f.outside.system.durability.value,0);
});

test("a critical hit on the side goes past the cycle's own armor and not the pod's too; one aimed at the pod goes past the pod's",async()=>{
  const f=await cycle();dice(1,6);
  assert.doesNotMatch(await f.hit(2,{ignoresArmor:true}),/pod/);
  assert.deepEqual([f.left.system.guardArmor.value,f.outside.system.durability.value],[3,3]);
  await f.hit(2,{ignoresArmor:true,pod:true});
  assert.deepEqual([f.left.system.guardArmor.value,f.outside.system.durability.value],[3,1]);
  // Its armor was passed and not breached, so an empty magazine in it loses only what the hit does.
  Object.assign(f.outside.system,{rocketMagazine:true,ammunition:{value:0,max:1},durability:{value:3,max:3}});
  assert.doesNotMatch(await f.hit(1,{ignoresArmor:true,pod:true}),/is lost/);
  assert.equal(f.outside.system.durability.value,2);
  Object.assign(f.outside.system,{rocketMagazine:false,ammunition:{value:1,max:1},durability:{value:1,max:3}});
  // Under a closed wind shell the shell is the layer passed, and the pod's armor holds.
  Object.assign(f.a.system.design,{windShell:true,windShellArmor:1});
  await f.hit(2,{ignoresArmor:true,pod:true});
  assert.deepEqual([f.a.system.design.windShell,f.left.system.guardArmor.value,f.outside.system.durability.value],[true,1,1]);
  // The same shot at the side, not at the pod, still meets the pod on its die.
  assert.match(await f.hit(1,{ignoresArmor:true}),/pod die 1: the left pod is struck, its armor absorbs 1/);
  assert.deepEqual([f.a.system.design.windShell,f.left.system.guardArmor.value],[true,0]);
});
test("a shot aimed at the pod strikes it with no die, and darts do nothing to it",async()=>{
  const f=await cycle();dice(6,6);
  assert.match(await f.hit(2,{pod:true}),/cycle: the left pod is struck, its armor absorbs 2/);
  dice(1,6);
  await f.hit(2,{softOnly:true});
  assert.equal(f.left.system.guardArmor.value,1);
});
