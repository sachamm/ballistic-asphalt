// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 82-84: external weapon pods (#27 step 8). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {POD_SOURCE,POD_KIND,POD_SIZES,POD_ARMOR_COST,POD_ARMOR_WEIGHT,POD_ARMOR_MAX,LONE_POD_HANDLING,bodyPodCapacity,podConstruction,podIntercept,podDamage,podTopSpeed,podErrors,podRows} from "../module/rules/weapon-pods.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {POD_AFTER_BUILD} from "../module/services/equipment.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,owner,gm,saved} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const pod=(side,size,armor=0,extra={})=>({id:`pod-${side}`,type:"component",system:{kind:POD_KIND,location:"equipment",mount:side,capacity:size,guardArmor:{value:armor,max:armor},quantity:1,durability:{value:1,max:1},...extra}});
const pair=(size,armor=0,extra={})=>[pod("left",size,armor,extra),pod("right",size,armor,extra)];
const weapon=(key,side,mount="front")=>({type:"weapon",system:{...structuredClone(PRESETS[key].system),mount,podSide:side}});

test("the four pod sizes, pod armor and the rocket pod's half price",()=>{
  assert.deepEqual(POD_SOURCE,{publication:BOOK,page:83});
  assert.deepEqual(POD_SIZES,{1:{cost:500,weight:150},2:{cost:1000,weight:250},3:{cost:2000,weight:400},4:{cost:3000,weight:600}});
  assert.deepEqual([POD_ARMOR_COST,POD_ARMOR_WEIGHT,POD_ARMOR_MAX,LONE_POD_HANDLING],[10,4,10,3]);
  assert.deepEqual(podConstruction(pod("left",2)),{cost:1000,weight:250});
  assert.deepEqual(podConstruction(pod("left",3,10)),{cost:2100,weight:440});
  assert.deepEqual(podConstruction(pod("left",2,0,{rocketOnly:true})),{cost:500,weight:125});
  assert.throws(()=>podConstruction(pod("left",2,11)),/exceeds its 40 lb limit/);
  assert.throws(()=>podConstruction(pod("left",2,1,{rocketOnly:true})),/carries no armor/);
  assert.throws(()=>podConstruction(pod("left",5)),/Pod size/);
  for(const field of ["podSide","rocketOnly"])assert.ok(ITEM_STAT_FIELDS.includes(field));
});

test("each body takes the largest pod the table gives it",()=>{
  const expected={subcompact:1,compact:1,trikeLight:1,trikeMedium:1,trikeHeavy:1,midsize:2,sedan:2,luxury:2,wagon:2,pickup:2,trikeXL:2,camper:3,van:3,
    cycleLight:0,cycleMedium:0,cycleHeavy:0,formulaOne:0,canAm:0,sprint:0};
  assert.deepEqual(Object.keys(BODIES).sort(),Object.keys(expected).sort());
  for(const [body,limit] of Object.entries(expected))assert.equal(bodyPodCapacity(body),limit,body);
  assert.equal(bodyPodCapacity(undefined),0);
});

test("the pod is struck on its spaces or less; its armor, then its weapons, then the side take the damage",()=>{
  for(const [die,size,hit] of [[1,1,true],[2,1,false],[2,2,true],[3,2,false],[4,4,true],[5,4,false],[6,3,false]])assert.equal(podIntercept(die,size),hit,`${die}/${size}`);
  assert.throws(()=>podIntercept(0,2));
  assert.deepEqual(podDamage(2,{armor:5,weapons:[{id:"item:a",value:3}]}),{armorLost:2,changes:[],remaining:0});
  assert.deepEqual(podDamage(7,{armor:5,weapons:[{id:"item:a",value:3},{id:"item:b",value:2}]}),{armorLost:5,changes:[{id:"item:a",value:1}],remaining:0});
  assert.deepEqual(podDamage(12,{armor:5,weapons:[{id:"item:a",value:3},{id:"item:b",value:2}]}),{armorLost:5,changes:[{id:"item:a",value:0},{id:"item:b",value:0}],remaining:2});
  assert.deepEqual(podDamage(4,{armor:0,weapons:[{id:"item:a",value:0},{id:"item:b",value:2}]}),{armorLost:0,changes:[{id:"item:b",value:0}],remaining:2});
  assert.deepEqual(podDamage(0,{armor:3,weapons:[]}),{armorLost:0,changes:[],remaining:0});
});

test("a design pays for both pods; pod weapons take no room inside and none of a facing's share",()=>{
  const bare=construction({body:"midsize",items:[]});
  const fitted=construction({body:"midsize",items:pair(2,4)});
  assert.deepEqual(fitted.errors,[]);
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.usedSpaces-bare.usedSpaces],[2*(1000+40),2*(250+16),0]);
  const gun=PRESETS.gun.system,armed=construction({body:"midsize",items:[...pair(2,4),weapon("gun","left"),weapon("gun","left"),weapon("gun","right"),weapon("gun","right")]});
  assert.deepEqual(armed.errors,[]);
  assert.equal(armed.usedSpaces,bare.usedSpaces);
  assert.equal(armed.cost-fitted.cost,4*(gun.cost+gun.ammunition.max*gun.ammoCost));
  // The same four guns inside would break the one-third rule for the front.
  const inside=construction({body:"midsize",items:[1,2,3,4,5].map(()=>weapon("gun",""))});
  assert.ok(inside.errors.some(error=>/one third/.test(error)));
});

test("any pod takes a tenth off the top speed; one pod alone costs three handling classes",()=>{
  assert.deepEqual([podTopSpeed(100),podTopSpeed(120),podTopSpeed(137.5),podTopSpeed(62.5)],[90,107.5,122.5,55]);
  const bare=construction({body:"midsize",items:[]}),both=construction({body:"midsize",items:pair(1)}),one=construction({body:"midsize",items:[pod("left",1)]});
  assert.equal(both.topSpeed,podTopSpeed(construction({body:"midsize",items:[{type:"component",system:{kind:"accessory",weight:300,cost:0,spaces:0}}]}).topSpeed));
  assert.ok(both.topSpeed<bare.topSpeed);
  assert.equal(both.handlingClass,bare.handlingClass);
  assert.deepEqual(one.errors,[]);
  assert.equal(one.handlingClass,bare.handlingClass-3);
});

test("what a design's pods may not be",()=>{
  const errors=(items,body="midsize")=>podErrors(items,body);
  assert.deepEqual(errors(pair(2,10)),[]);
  assert.deepEqual(errors([]),[]);
  assert.ok(errors(pair(3)).includes("Weapon pod size exceeded for this body."));
  assert.deepEqual(errors(pair(3),"van"),[]);
  assert.ok(errors(pair(1),"cycleHeavy").includes("This body cannot carry weapon pods."));
  assert.ok(errors([pod("left",1),pod("right",2)]).includes("The two weapon pods of a pair must be the same size and kind."));
  assert.ok(errors([pod("left",1),pod("right",1,0,{rocketOnly:true})]).includes("The two weapon pods of a pair must be the same size and kind."));
  assert.ok(errors([pod("left",1),pod("left",1)]).includes("Install only one weapon pod on each side."));
  assert.ok(errors([pod("front",1)]).includes("Mount a weapon pod on the left or the right side."));
  assert.ok(errors(pair(2,11)).includes("Pod armor exceeds its 40 lb limit."));
  assert.ok(errors([...pair(1),weapon("gun","left"),weapon("gun","left")]).includes("Weapon pod capacity exceeded."));
  assert.ok(errors([weapon("gun","left")]).includes("A weapon is recorded in a pod the vehicle does not have."));
  assert.ok(errors([...pair(2),weapon("gun","left","left")]).includes("A weapon in a pod fires to the front or to the rear."));
  assert.ok(errors([...pair(2),weapon("gun","left","front"),weapon("gun","right","rear")]).includes("All pod weapons on a vehicle fire the same way."));
  assert.deepEqual(errors([...pair(2),weapon("gun","left","rear"),weapon("gun","right","rear")]),[]);
  // A rocket pod holds single rockets only.
  const rockets=pair(2,0,{rocketOnly:true});
  assert.deepEqual(errors([...rockets,weapon("rocket","left"),weapon("mediumRocket","left")]),[]);
  assert.ok(errors([...rockets,weapon("gun","left")]).includes("A rocket pod holds only rockets that are fired once."));
  assert.ok(errors([...rockets,weapon("mediumRocketMagazine2","left")]).includes("A rocket pod holds only rockets that are fired once."));
  // A weapon stowed as cargo is not in a pod.
  const stowed=weapon("gun","left");stowed.system.location="cargo";
  assert.deepEqual(errors([stowed]),[]);
  assert.deepEqual(podRows([...pair(2,4),weapon("gun","left")]),[{side:"left",id:"pod-left",size:2,rocketOnly:false,armor:4,armorMax:4,used:1},{side:"right",id:"pod-right",size:2,rocketOnly:false,armor:4,armorMax:4,used:0}]);
});

const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const podsOf=actor=>[...actor.items.filter(item=>item.system.kind===POD_KIND)];
const added=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};

test("in play a pair of pods is fitted, changed and removed between encounters; after the first build only by the GM",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  const as=(user,payload)=>execute({action:"configureWeaponPods",actorUuid:a.uuid,payload},user);
  const put=(user,item,side)=>execute({action:"podWeapon",actorUuid:a.uuid,payload:{itemId:item.id,side}},user);
  await assert.rejects(as(owner,{size:2,armor:3}),/Compendium|publication|allow/i);
  allow();
  assert.match(await as(owner,{size:2,armor:3}),/a pair of 2-space weapon pods, 3 points of armor each\./);
  assert.deepEqual(podsOf(a).map(item=>[item.system.mount,item.system.capacity,item.system.guardArmor,item.system.location]),[["left",2,{value:3,max:3},"equipment"],["right",2,{value:3,max:3},"equipment"]]);
  assert.deepEqual(podsOf(a)[0].flags["ballistic-asphalt"].source,{publication:BOOK,page:83});
  await assert.rejects(as(owner,{size:3,armor:0}),/size exceeded for this body/);
  await assert.rejects(as(owner,{size:2,armor:11}),/Pod armor points/);
  await assert.rejects(as(owner,{size:2,armor:2,rocketOnly:true}),/carries no armor/);
  const first=await added(a,"gun"),second=await added(a,"gun"),third=await added(a,"gun");
  assert.match(await put(owner,first,"left"),/in the left pod \(1 there\)/);
  await put(owner,second,"left");
  await assert.rejects(put(owner,third,"left"),/capacity exceeded/);
  await assert.rejects(put(owner,third,"top"),/left pod, the right pod or the inside/);
  third.system.mount="left";
  await assert.rejects(put(owner,third,"right"),/fires to the front or to the rear/);
  third.system.mount="rear";
  await assert.rejects(put(owner,third,"right"),/fire the same way/);
  assert.equal(third.system.podSide??"","");
  // The pair cannot shrink below what is in it, or become rocket pods around guns.
  await assert.rejects(as(owner,{size:1,armor:3}),/capacity exceeded/);
  await assert.rejects(as(owner,{size:2,armor:0,rocketOnly:true}),/only rockets that are fired once/);
  // A worn pod refitted keeps the damage it has taken; points added are whole.
  podsOf(a)[0].system.guardArmor.value=1;
  await as(owner,{size:2,armor:6});
  assert.deepEqual(podsOf(a).map(item=>item.system.guardArmor),[{value:4,max:6},{value:6,max:6}]);
  await as(owner,{size:2,armor:2});
  assert.deepEqual(podsOf(a).map(item=>item.system.guardArmor),[{value:2,max:2},{value:2,max:2}]);
  podsOf(a)[1].system.guardArmor.value=0;
  await as(owner,{size:2,armor:2});
  assert.deepEqual(podsOf(a).map(item=>item.system.guardArmor),[{value:2,max:2},{value:0,max:2}],"saving the same armor repairs nothing");
  assert.match(await put(owner,second,""),/back inside the vehicle/);
  assert.equal(second.system.podSide,"");
  await a.deleteEmbeddedDocuments("Item",[second.id,third.id]);
  await as(owner,{size:1,armor:0});
  await command("build",a);
  await assert.rejects(as(owner,{size:2,armor:1}),error=>error.message===POD_AFTER_BUILD);
  await assert.rejects(put(owner,first,""),error=>error.message===POD_AFTER_BUILD);
  // Rocket pods made into armored weapon pods get their new armor whole, and the new name.
  await put(gm,first,"");
  await as(gm,{size:1,armor:0,rocketOnly:true});
  assert.deepEqual(podsOf(a).map(item=>[item.name,item.system.rocketOnly]),[["Rocket pod (left)",true],["Rocket pod (right)",true]]);
  await as(gm,{size:1,armor:5});
  assert.deepEqual(podsOf(a).map(item=>[item.name,item.system.rocketOnly,item.system.guardArmor]),[["Weapon pod (left)",false,{value:5,max:5}],["Weapon pod (right)",false,{value:5,max:5}]]);
  await put(gm,first,"left");
  // Removal ignores whatever the armor box holds.
  assert.match(await as(gm,{size:0,armor:99}),/weapon pods removed/);
  assert.equal(podsOf(a).length,0);
  assert.equal(first.system.podSide,"","its weapon comes back inside");
  await assert.rejects(as(gm,{size:0}),/no weapon pods/);
  await command("start");
  await assert.rejects(as(gm,{size:1,armor:0}),/between encounters/);
  await assert.rejects(put(gm,first,"left"),/between encounters/);
});

// A car with a pair of two-space pods, three points of armor each, and one machine gun in the left pod.
async function target() {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);token(b,0,0,0);canvas.scene=scene;allow();
  await command("configureWeaponPods",b,{size:2,armor:3});
  const inside=await added(b,"gun"),outside=await added(b,"gun");
  inside.system.mount="left";
  await command("podWeapon",b,{itemId:outside.id,side:"left"});
  await command("start");
  const hit=(side,amount)=>saved.pending.push({actorUuid:b.uuid,weapon:true,side,amount,travelHeading:0});
  return {b,inside,outside,left:()=>podsOf(b).find(item=>item.system.mount==="left"),right:()=>podsOf(b).find(item=>item.system.mount==="right"),hit};
}

test("in play a side hit rolls for the pod: struck, its armor then its weapon take the damage before the side",async()=>{
  const f=await target();dice(2);f.hit("left",8);
  const report=String(await command("next"));
  assert.match(report,/8 damage to left; pod die 2: the left pod is struck, its armor takes 3, 2 goes on to the side; armor absorbed 2; 0 penetrated/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value,f.inside.system.durability.value],[0,0,18,3]);
  assert.deepEqual(f.right().system.guardArmor,{value:3,max:3});
});

test("in play a die above the pod's spaces misses the pod and the side takes it all",async()=>{
  const f=await target();dice(3);f.hit("left",8);
  const report=String(await command("next"));
  assert.match(report,/pod die 3: the pod is missed; armor absorbed 8/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[3,3,12]);
});

test("in play a small hit stops in the pod's armor",async()=>{
  const f=await target();dice(1);f.hit("left",2);
  const report=String(await command("next"));
  assert.match(report,/its armor takes 2, 0 goes on to the side; armor absorbed 0/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[1,3,20]);
});

test("in play a hit from the front or on the side with no pod weapon inside is not rolled for the other pod",async()=>{
  const f=await target();dice(1);f.hit("front",5);
  const report=String(await command("next"));
  assert.doesNotMatch(report,/pod/);
  assert.equal(f.b.system.armor.front.value,15);
  // The right pod is empty: struck, its armor takes the damage and the rest goes on.
  f.hit("right",5);
  assert.match(String(await command("next")),/the right pod is struck, its armor takes 3, 2 goes on to the side/);
  assert.deepEqual([f.right().system.guardArmor.value,f.b.system.armor.right.value],[0,18]);
});

test("in play damage that breaks through the side never reaches a pod weapon from inside",async()=>{
  const f=await target();dice(6);f.b.system.armor.left.value=0;f.hit("left",2);
  await command("next");
  assert.equal(f.outside.system.durability.value,3,"the pod was missed and its weapon is outside the armor");
  assert.equal(f.inside.system.durability.value,1,"the weapon behind the left armor takes it");
});

test("in play a pod hit interrupted after its damage saved is not applied twice",async()=>{
  const f=await target();dice(2);f.hit("left",8);
  const original=f.b.update.bind(f.b);let armed=true;
  f.b.update=async update=>{if(armed&&"system.handling" in update&&!("system.tires" in update)&&!("system.equipmentHandling" in update)){armed=false;throw new Error("control hook failed");}return original(update);};
  await assert.rejects(command("next"),/control hook failed/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[0,0,18]);
  assert.match(String(await command("next")),/8 damage to left was already recorded; pod die 2: the left pod is struck, its armor takes 3, 2 goes on to the side; armor absorbed 2/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[0,0,18]);
  assert.equal(saved.pending.length,0);
});

test("in play a pod changed after the hit's record was saved stops the retry",async()=>{
  const f=await target();dice(2);f.hit("left",8);
  const original=f.b.update.bind(f.b);let armed=true;
  // The damage write is cancelled, then the pod's armor is changed before the retry.
  f.b.update=async update=>{if(armed&&"system.armor.left.value" in update){armed=false;return undefined;}return original(update);};
  await assert.rejects(command("next"));
  f.left().system.guardArmor.value=1;
  await assert.rejects(command("next"),/changed since it struck|moved, reconfigured/);
  assert.equal(f.b.system.armor.left.value,20);
});
