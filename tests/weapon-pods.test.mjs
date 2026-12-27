// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 82-84: external weapon pods (#27 step 8). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,BODIES} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {POD_SOURCE,POD_KIND,POD_SIZES,POD_ARMOR_COST,POD_ARMOR_WEIGHT,POD_ARMOR_MAX,LONE_POD_HANDLING,bodyPodCapacity,podConstruction,podIntercept,podDamage,podTopSpeed,podErrors,podRows,podsTornOff,workingPodOn,workingPods,podHandlingLoss,POD_AIM_MODIFIER,POD_NEAR_MISS,podAimOutcome,podAimRefusal,POD_EJECTOR_COST,podEjectors,podEjectionRefusal,podsEjected,podEjectionGroup,POD_MOUNTS} from "../module/rules/weapon-pods.mjs";
import {ITEM_STAT_FIELDS} from "../module/rules/record-locks.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {execute} from "../module/services/gameplay.mjs";
import {POD_AFTER_BUILD} from "../module/services/equipment.mjs";
import {terrainRegionSources} from "../module/services/terrain-regions.mjs";
import {sceneTerrainRegions,terrainMovementPlan} from "../module/rules/terrain-scene.mjs";
import {detectTerrainRegions} from "../module/rules/terrain.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,owner,gm,saved,gun} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const pod=(side,size,armor=0,extra={})=>({id:`pod-${side}`,type:"component",system:{kind:POD_KIND,location:"equipment",mount:side,capacity:size,guardArmor:{value:armor,max:armor},quantity:1,durability:{value:1,max:1},...extra}});
const pair=(size,armor=0,extra={})=>[pod("left",size,armor,extra),pod("right",size,armor,extra)];
const weapon=(key,side,mount="front")=>({type:"weapon",system:{...structuredClone(PRESETS[key].system),mount,podSide:side}});

test("the four pod sizes, pod armor and the rocket pod's half price",()=>{
  assert.deepEqual(POD_SOURCE,{publication:BOOK,page:83});
  assert.deepEqual(POD_SIZES,{1:{cost:500,weight:150},2:{cost:1000,weight:250},3:{cost:2000,weight:400},4:{cost:3000,weight:600},5:{cost:4500,weight:750}});
  assert.deepEqual([POD_ARMOR_COST,POD_ARMOR_WEIGHT,POD_ARMOR_MAX,LONE_POD_HANDLING],[10,4,10,3]);
  assert.deepEqual(podConstruction(pod("left",2)),{cost:1000,weight:250});
  assert.deepEqual(podConstruction(pod("left",3,10)),{cost:2100,weight:440});
  assert.deepEqual(podConstruction(pod("left",2,0,{rocketOnly:true})),{cost:500,weight:125});
  assert.throws(()=>podConstruction(pod("left",2,11)),/exceeds its 40 lb limit/);
  assert.throws(()=>podConstruction(pod("left",2,1,{rocketOnly:true})),/carries no armor/);
  assert.deepEqual(podConstruction(pod("left",5,0,{rocketOnly:true})),{cost:2250,weight:375});
  assert.throws(()=>podConstruction(pod("left",6)),/Pod size/);
  for(const field of ["podSide","rocketOnly"])assert.ok(ITEM_STAT_FIELDS.includes(field));
});

test("each body takes the largest pod the table gives it",()=>{
  const expected={subcompact:1,compact:1,trikeLight:1,trikeMedium:1,trikeHeavy:1,midsize:2,sedan:2,luxury:2,wagon:2,pickup:2,trikeXL:2,camper:3,van:3,
    minibus:3,bus30:4,bus40:4,
    cabOverEngine:3,cabLongHood:3,tractorCabover:3,tractorLongnose:3,tractorSleeperCabover:3,tractorSleeperLongnose:3,funnyCar:0,
    trailer6Van:0,trailer6Flatbed:0,trailer10Van:0,trailer10Flatbed:0,trailer15Van:0,trailer15Flatbed:0,dragster:0,trailerMini:0,
    trailer20Van:0,trailer20Flatbed:0,trailer25Van:0,trailer25Flatbed:0,trailer30Van:0,trailer30Flatbed:0,semiFlatbed:0,
    semiDualFlatbed:0,semiVan:4,semiReefer:4,semiTanker:4,semiDumper:4,rowboat:0,dinghy:0,speedboat:0,cruiser:0,yacht:0,
    watercraftLight:0,watercraftMedium:0,watercraftHeavy:0,hoverOneMan:1,hoverSmall:1,hoverStandard:2,hoverLarge:3,
    hoverSmallCargo:4,hoverCargo:4,heliOneMan:1,heliSmall:2,heliStandard:3,heliTransport:4,
    cycleLight:1,cycleMedium:1,cycleHeavy:1,formulaOne:0,canAm:0,sprint:0};
  assert.deepEqual(Object.keys(BODIES).sort(),Object.keys(expected).sort());
  for(const [body,limit] of Object.entries(expected))assert.equal(bodyPodCapacity(body),limit,body);
  assert.equal(bodyPodCapacity("cabOverEngine"),3);
  assert.equal(bodyPodCapacity("cabLongHood"),3);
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
  assert.ok(errors(pair(1),"sprint").includes("This body cannot carry weapon pods."));
  assert.deepEqual(errors(pair(1),"cycleHeavy"),[]);
  assert.ok(errors(pair(2),"cycleHeavy").includes("Weapon pod size exceeded for this body."));
  assert.match(errors([pod("top",1)],"cycleHeavy").join(),/only as a pair/);
  assert.match(podErrors(pair(1),"cycleHeavy",{sidecar:"heavySidecar"}).join(),/with a sidecar/);
  assert.ok(errors([pod("left",1),pod("right",2)]).includes("The two weapon pods of a pair must be the same size and kind."));
  assert.ok(errors([pod("left",1),pod("right",1,0,{rocketOnly:true})]).includes("The two weapon pods of a pair must be the same size and kind."));
  assert.ok(errors([pod("left",1),pod("left",1)]).includes("Install only one weapon pod on each side."));
  assert.ok(errors([pod("front",1)]).includes("Mount a weapon pod on the left side, the right side or the top."));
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
  assert.deepEqual(podRows([...pair(2,4),weapon("gun","left")]),[{side:"left",id:"pod-left",size:2,rocketOnly:false,armor:4,armorMax:4,gone:false,ejector:false,used:1},{side:"right",id:"pod-right",size:2,rocketOnly:false,armor:4,armorMax:4,gone:false,ejector:false,used:0}]);
});

const dice=one=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?12:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};
const podsOf=actor=>[...actor.items.filter(item=>item.system.kind===POD_KIND)];
const added=async(actor,preset)=>{await command("preset",actor,{preset});return actor.items.at(-1);};

test("in play a pair of pods is fitted, changed and removed between encounters; only the GM can bypass a service order after the first build",async()=>{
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
  await assert.rejects(put(owner,third,"front"),/left pod, the right pod, the top pod or the inside/);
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
async function target(before) {
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);const mark=token(b,0,0,0);canvas.scene=scene;allow();
  await command("configureWeaponPods",b,{size:2,armor:3});
  const inside=await added(b,"gun"),outside=await added(b,"gun");
  inside.system.mount="left";
  await command("podWeapon",b,{itemId:outside.id,side:"left"});
  await before?.(b);
  await command("start");
  const hit=(side,amount)=>saved.pending.push({actorUuid:b.uuid,weapon:true,side,amount,travelHeading:0});
  return {b,token:mark,inside,outside,left:()=>podsOf(b).find(item=>item.system.mount==="left"),right:()=>podsOf(b).find(item=>item.system.mount==="right"),hit};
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

// Compendium 1990 p. 83: pods in collisions, in rolls, and as a target.
const twoDice=(two,one=1)=>{globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){this.total=this.formula==="2d6"?two:/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="1d6"?one:1;this.dice=/d/.test(this.formula)?[{results:[{result:this.total,active:true}]}]:[];return this;}};};

test("a torn-off pod no longer counts: no handling loss for the pair's survivor rule, no pod on that side",()=>{
  const items=[...pair(2,3),{id:"g",...weapon("gun","left")}];
  assert.deepEqual(podsTornOff(items,"left"),["pod-left","g"]);
  assert.deepEqual(podsTornOff(items,"top"),[]);
  items[0].system.durability.value=0;
  assert.deepEqual(podsTornOff(items,"left"),[],"already gone");
  assert.equal(workingPodOn(items,"left"),null);
  assert.equal(workingPods(items).length,1);
  assert.equal(podHandlingLoss(items),LONE_POD_HANDLING,"the one pod left is a lone pod");
  assert.deepEqual(podRows(items).map(row=>row.gone),[true,false]);
});

test("aiming at a pod: -2 from its own side; a miss by one or two strikes the side",()=>{
  assert.deepEqual([POD_AIM_MODIFIER,POD_NEAR_MISS],[-2,2]);
  assert.equal(podAimOutcome({hit:true,dice:7,total:7,required:7}),"pod");
  assert.equal(podAimOutcome({hit:false,dice:6,total:6,required:7}),"side");
  assert.equal(podAimOutcome({hit:false,dice:5,total:5,required:7}),"side");
  assert.equal(podAimOutcome({hit:false,dice:4,total:4,required:7}),"miss");
  assert.equal(podAimOutcome({hit:false,dice:2,total:6,required:7}),"miss","a natural 2 misses everything");
  assert.equal(podAimOutcome({hit:false,dice:6,total:6,required:7},false),"miss","a shot that could not hit strikes nothing");
  const items=pair(2,3);
  assert.equal(podAimRefusal(items,"left","left"),"");
  assert.match(podAimRefusal(items,"left","front"),/from its own side/);
  assert.match(podAimRefusal(items,"front","front"),/left or right/);
  assert.match(podAimRefusal([],"left","left"),/no weapon pod/);
  items[0].system.durability.value=0;
  assert.match(podAimRefusal(items,"left","left"),/no weapon pod/);
});

test("in play a collision on a pod's side always strikes the pod first, with no die",async()=>{
  const f=await target();dice(6);
  const report=String(await command("damage",f.b,{side:"left",amount:8,collision:true}));
  assert.doesNotMatch(report,/pod die/);
  assert.match(report,/the left pod is struck, its armor takes 3, 2 goes on to the side/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[0,0,18]);
});

test("in play a roll tears off the pod on the side that lands, with its weapon; the side takes the roll's damage",async()=>{
  const f=await target();dice(1);const t=f.token;
  f.b.system.speed=10;
  f.b.system.turnState.crash={kind:"roll",total:11,direction:-1,travelHeading:0,damage:"1d6",firePenalty:null};
  assert.match(await command("crash",f.b,{tokenUuid:t.uuid}),/Weapon pod obstacle placed on the vehicle's left/);
  assert.equal(scene.regions.size,1);
  assert.equal(scene.regions[0].flags["ballistic-asphalt"].producedBy.placement,"left");
  const points=scene.regions[0].source.shapes[0].points;
  assert.equal(t.rotation,270);
  assert.equal(Math.round(Math.min(...points.filter((_,i)=>i%2))),t.y+75,"left of the vehicle after its quarter-turn");
  assert.deepEqual([f.left().system.durability.value,f.outside.system.durability.value],[0,0]);
  assert.deepEqual([f.right().system.durability.value,f.inside.system.durability.value],[1,3]);
  assert.equal(f.left().system.guardArmor.value,3,"the pod's armor absorbed nothing: the pod is gone");
  assert.equal(f.b.system.armor.left.value,19);
  // A later hit on that side meets no pod.
  dice(1);f.hit("left",2);
  assert.doesNotMatch(String(await command("next")),/pod/);
});

async function duel(x,y,r) {
  let q,a,from,shot;
  const f=await target(async()=>{q=driver("Shooter");a=vehicle("Shooter car",q);game.actors.push(q,a);from=token(a,x,y,r);await gun(a);shot=a.items.at(-1);});
  return {...f,a,q,from,shot};
}
const aim=(f,extra={})=>command("attack",f.a,{itemId:f.shot.id,targetUuid:f.token.uuid,person:f.q.id,modifier:0,targetType:"pod",...extra});

test("in play a shot aimed at a pod is at -2 and, when it hits, strikes the pod with no die",async()=>{
  const f=await duel(-450,0,90);twoDice(8,6);
  const report=String(await aim(f));
  assert.match(report,/2d6 8, total 7 vs 7: the pod is hit/);assert.match(report,/"location":-2/);
  const end=String(await command("next"));
  assert.doesNotMatch(end,/pod die/);
  assert.match(end,/the left pod is struck, its armor takes 3, 0 goes on to the side/);
  assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value,f.b.system.armor.left.value],[0,0,20]);
});

test("in play a critical hit aimed at a pod passes its armor, so an empty magazine in it loses only the hit's damage",async()=>{
  for(const [amount,critical,armor,left] of [[1,{ignoresArmor:true,critical:"ignore"},3,1],[4,{},0,0]]) {
    resetGameplay();
    const f=await target();Object.assign(f.outside.system,{rocketMagazine:true,ammunition:{value:0,max:1},durability:{value:2,max:2}});
    f.hit("left",amount);Object.assign(saved.pending.at(-1),{pod:true,...critical});const report=String(await command("next"));
    assert.deepEqual([f.left().system.guardArmor.value,f.outside.system.durability.value],[armor,left],report);
  }
});

test("in play a shot aimed at a pod that misses by one or two strikes that side as an ordinary hit",async()=>{
  for(const two of [7,6]) {
    resetGameplay();const f=await duel(-450,0,90);twoDice(two,6);
    assert.match(String(await aim(f)),/the pod is missed and the side is struck/);
    // The side hit rolls for the pod like any other: a 6 misses a two-space pod.
    assert.match(String(await command("next")),/pod die 6: the pod is missed/);
    assert.deepEqual([f.left().system.guardArmor.value,f.b.system.armor.left.value],[3,14]);
  }
  resetGameplay();const f=await duel(-450,0,90);twoDice(5,6);
  assert.match(String(await aim(f)),/total 4 vs 7: miss/);
  assert.equal(saved.pending.length,0);
});

test("in play a pod is aimed at only from its own side, and only while it is on the vehicle",async()=>{
  const f=await duel(-450,0,90);twoDice(12,6);
  f.left().system.durability.value=0;
  await assert.rejects(aim(f),/no weapon pod on its left side/);
  resetGameplay();const g=await duel(0,400,0);twoDice(12,6);
  await assert.rejects(aim(g),/left or right side/);
  await assert.rejects(aim(g,{side:"left"}),/from its own side/);
});

// Compendium 1990 p. 83: the ejection system.
test("an ejection system is $250 a pod, fitted to both pods of a pair or to neither",()=>{
  assert.equal(POD_EJECTOR_COST,250);
  assert.deepEqual(podConstruction(pod("left",2,3,{ejector:true})),{cost:1280,weight:262});
  assert.deepEqual(podConstruction(pod("left",2,0,{rocketOnly:true,ejector:true})),{cost:750,weight:125});
  const items=[...pair(2,3,{ejector:true}),{id:"g",...weapon("gun","left")}];
  assert.deepEqual(podErrors(items,"midsize"),[]);
  assert.deepEqual(podsEjected(items),["pod-left","g","pod-right"]);
  assert.equal(podEjectionRefusal(items),"");
  assert.match(podEjectionRefusal(pair(2,3)),/no weapon pod with an ejection system/);
  items[1].system.ejector=false;
  assert.ok(podErrors(items,"midsize").some(error=>/or neither does/.test(error)));
  items[1].system.ejector=true;items[0].system.durability.value=0;
  assert.deepEqual(podEjectors(items).map(item=>item.id),["pod-right"],"a pod torn off is not ejected again");
  items[1].system.durability.value=0;
  assert.match(podEjectionRefusal(items),/already off the vehicle/);
  const built=construction({body:"midsize",items:pair(2,3,{ejector:true})}),plain=construction({body:"midsize",items:pair(2,3)});
  assert.equal(built.cost-plain.cost,500);assert.equal(built.weight,plain.weight);
});

test("in play the pair is fitted with ejection systems and ejected as one firing action, with its weapons",async()=>{
  const f=await target(async b=>{await command("configureWeaponPods",b,{size:2,armor:3,ejection:true});await command("build",b);});
  const p=game.actors.find(actor=>actor.name==="Driver");
  assert.deepEqual(podsOf(f.b).map(item=>item.system.ejector),[true,true]);
  const before=f.b.system.topSpeed;
  const report=String(await command("ejectPods",f.b,{person:p.id}));
  assert.match(report,/Driver ejects both weapon pods \(firing action\), with the weapons in them\. Weapon pod obstacle placed on the vehicle's left\. Weapon pod obstacle placed on the vehicle's right/);
  assert.equal(scene.regions.size,2);
  assert.notEqual(scene.regions[0].id,scene.regions[1].id);
  const {regions}=sceneTerrainRegions(terrainRegionSources(scene,f.token),100);
  assert.deepEqual(regions.map(region=>region.kind),["obstacle","obstacle"]);
  for(const x of [-0.25,0.75]) {
    const contact=detectTerrainRegions([{x,y:2,rotation:0},{x,y:0,rotation:0}],{length:1,width:0.5},regions);
    const {steps}=terrainMovementPlan(contact,{speed:20});
    assert.deepEqual(steps.map(step=>[step.type,step.difficulty]),[["tires",undefined],["hazard",3]]);
  }
  assert.deepEqual([f.left().system.durability.value,f.right().system.durability.value,f.outside.system.durability.value,f.inside.system.durability.value],[0,0,0,3]);
  assert.equal(podTopSpeed(f.b.system.topSpeed),before,"the tenth of top speed comes back");
  await assert.rejects(command("ejectPods",f.b,{person:p.id}),/already used this turn's firing action/);
  p.system.lastFired=null;
  await assert.rejects(command("ejectPods",f.b,{person:p.id}),/already off the vehicle/);
  assert.equal(scene.regions.size,2,"no extra counter after a repeated ejection");
  // A later hit on a side meets no pod.
  dice(1);f.hit("left",2);
  assert.doesNotMatch(String(await command("next")),/pod/);
});

test("a cancelled obstacle save leaves the other pod in play and reports the missing side",async()=>{
  const f=await target(b=>command("configureWeaponPods",b,{size:2,ejection:true}));
  const create=scene.createEmbeddedDocuments;
  scene.createEmbeddedDocuments=async(type,records,options)=>records[0].flags["ballistic-asphalt"].producedBy.placement==="left"?[]:create(type,records,options);
  const report=await command("ejectPods",f.b,{person:game.actors.find(actor=>actor.name==="Driver").id});
  assert.match(report,/GM: check for the left pod/);
  assert.match(report,/obstacle placed on the vehicle's right/);
  assert.equal(scene.regions.size,1);
  assert.equal(scene.regions[0].flags["ballistic-asphalt"].producedBy.placement,"right");
});

test("in play pods without an ejection system are not ejected, and a failed write gives the firing action back",async()=>{
  const plain=await target();const p=game.actors.find(actor=>actor.name==="Driver");
  await assert.rejects(command("ejectPods",plain.b,{person:p.id}),/no weapon pod with an ejection system/);
  assert.equal(p.system.lastFired||null,null);
  resetGameplay();
  const f=await target(b=>command("configureWeaponPods",b,{size:2,armor:3,ejection:true})),q=game.actors.find(actor=>actor.name==="Driver");
  const original=f.b.updateEmbeddedDocuments.bind(f.b);
  f.b.updateEmbeddedDocuments=async()=>{throw new Error("refused");};
  await assert.rejects(command("ejectPods",f.b,{person:q.id}),/was not saved/);
  f.b.updateEmbeddedDocuments=original;
  assert.equal(scene.regions.size,0);
  assert.equal(q.system.lastFired||null,null,"the firing action is still available");
  assert.deepEqual([f.left().system.durability.value,f.right().system.durability.value],[1,1]);
  await command("ejectPods",f.b,{person:q.id});
  assert.deepEqual([f.left().system.durability.value,f.right().system.durability.value],[0,0]);
});

// Compendium 1990 p. 83: one pod on top in place of a turret.
const topPod=(size,armor=0,extra={})=>pod("top",size,armor,extra);

test("a pod on top takes the place of a turret, costs the tenth of top speed and no handling",()=>{
  assert.deepEqual(POD_MOUNTS,["left","right","top"]);
  const items=[topPod(2,3),{id:"g",...weapon("gun","top")}];
  assert.deepEqual(podErrors(items,"midsize"),[]);
  assert.equal(podHandlingLoss(items),0,"the lone-pod loss is for a side pod without its match");
  assert.equal(podHandlingLoss([...items,pod("left",2)]),LONE_POD_HANDLING);
  assert.ok(podErrors([...items,{type:"component",system:structuredClone(PRESETS.turret2.system)}],"midsize").some(error=>/takes the place of a turret/.test(error)));
  assert.ok(podErrors([topPod(3)],"midsize").includes("Weapon pod size exceeded for this body."));
  assert.ok(podErrors([topPod(2),topPod(2)],"midsize").includes("Install only one weapon pod on each side."));
  // The top pod's weapons fire one way; the side pods' weapons another, if the owner likes.
  const mixed=[topPod(2),...pair(2),{id:"a",...weapon("gun","top","rear")},{id:"b",...weapon("gun","left","front")}];
  assert.deepEqual(podErrors(mixed,"midsize"),[]);
  assert.ok(podErrors([topPod(2),{id:"a",...weapon("gun","top","rear")},{id:"b",...weapon("gun","top","front")}],"van").some(error=>/top pod all fire the same way/.test(error)));
  const bare=construction({body:"midsize",items:[]}),fitted=construction({body:"midsize",items:[topPod(2,3)]});
  const sides=construction({body:"midsize",items:[pod("left",2,3)]});
  assert.deepEqual([fitted.cost-bare.cost,fitted.weight-bare.weight,fitted.topSpeed,fitted.handlingClass],[1030,262,sides.topSpeed,bare.handlingClass]);
  assert.ok(fitted.topSpeed<bare.topSpeed);assert.equal(sides.handlingClass,bare.handlingClass-LONE_POD_HANDLING);
  assert.deepEqual(fitted.errors,[]);
  // In a roll onto the top the pod is torn off; ejection groups keep the sides and the top apart.
  assert.deepEqual(podsTornOff(items,"top"),["pod-top","g"]);
  const both=[topPod(2,0,{ejector:true}),...pair(2,0,{ejector:true})];
  assert.equal(podEjectionGroup(both),"sides");assert.equal(podEjectionGroup([topPod(2,0,{ejector:true})]),"top");
  assert.deepEqual(podsEjected(both,"sides"),["pod-left","pod-right"]);assert.deepEqual(podsEjected(both,"top"),["pod-top"]);
  assert.match(podEjectionRefusal(pair(2,0,{ejector:true}),"top"),/no top weapon pod/);
});

async function topTarget(before) {
  let q,a,shot;
  const p=driver("Driver"),b=vehicle("Target car",p);game.actors.push(p,b);const mark=token(b,0,0,0);canvas.scene=scene;allow();
  await command("configureWeaponPods",b,{mount:"top",size:2,armor:3,ejection:true});
  const inside=await added(b,"gun"),outside=await added(b,"gun");
  await command("podWeapon",b,{itemId:outside.id,side:"top"});
  q=driver("Shooter");a=vehicle("Shooter car",q);game.actors.push(q,a);token(a,-400,0,90);await gun(a);shot=a.items.at(-1);
  await before?.(b);
  await command("start");
  return {b,p,q,a,shot,token:mark,inside,outside,top:()=>podsOf(b).find(item=>item.system.mount==="top")};
}

test("in play a top pod is fitted and removed on its own, and not beside a turret",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;allow();
  assert.match(String(await command("configureWeaponPods",a,{mount:"top",size:2,armor:3})),/a 2-space weapon pod on top, 3 points of armor/);
  await command("configureWeaponPods",a,{size:2});
  assert.deepEqual(podsOf(a).map(item=>item.system.mount).sort(),["left","right","top"]);
  const g=await added(a,"gun");await command("podWeapon",a,{itemId:g.id,side:"top"});
  // Taking the side pair off leaves the top pod and its weapon alone.
  await command("configureWeaponPods",a,{size:0});
  assert.deepEqual([podsOf(a).map(item=>item.system.mount),g.system.podSide],[["top"],"top"]);
  await assert.rejects(command("preset",a,{preset:"turret2"}).then(()=>command("build",a)),/takes the place of a turret/);
  await a.deleteEmbeddedDocuments("Item",a.items.filter(item=>item.system.kind==="turret").map(item=>item.id));
  assert.match(String(await command("configureWeaponPods",a,{mount:"top",size:0})),/top weapon pod removed/);
  assert.deepEqual([podsOf(a).length,g.system.podSide],[0,""]);
  await assert.rejects(command("configureWeaponPods",a,{mount:"top",size:0}),/no weapon pod on top/);
  await assert.rejects(command("configureWeaponPods",a,{mount:"front",size:1}),/on the sides or on top/);
});

test("in play a top pod is aimed at as a turret is: a hit strikes the pod, then the top armor",async()=>{
  const f=await topTarget();twoDice(8,6);
  const report=String(await command("attack",f.a,{itemId:f.shot.id,targetUuid:f.token.uuid,person:f.q.id,modifier:0,targetType:"turret"}));
  assert.match(report,/"location":-2/);
  const end=String(await command("next"));
  assert.doesNotMatch(end,/pod die/);
  assert.match(end,/the top pod is struck, its armor takes 3, 0 goes on to the top/);
  assert.deepEqual([f.top().system.guardArmor.value,f.outside.system.durability.value,f.inside.system.durability.value],[0,0,3]);
});

test("in play other fire on the top passes a top pod; a collision there goes through it; it is ejected on its own",async()=>{
  const f=await topTarget(),top=f.b.system.armor.top.value;
  dice(1);saved.pending.push({actorUuid:f.b.uuid,weapon:true,side:"top",amount:1,travelHeading:0});
  assert.doesNotMatch(String(await command("next")),/pod/);
  assert.deepEqual([f.top().system.guardArmor.value,f.b.system.armor.top.value],[3,top-1]);
  assert.match(String(await command("damage",f.b,{side:"top",amount:2,collision:true})),/the top pod is struck, its armor takes 2, 0 goes on to the top/);
  assert.equal(f.top().system.guardArmor.value,1);
  assert.match(String(await command("ejectPods",f.b,{person:f.p.id})),/ejects the top weapon pod \(firing action\), with the weapons in it\. Weapon pod obstacle placed behind the vehicle/);
  assert.equal(scene.regions.size,1);
  assert.equal(scene.regions[0].flags["ballistic-asphalt"].producedBy.placement,"rear");
  assert.equal(Math.min(...scene.regions[0].source.shapes[0].points.filter((_,i)=>i%2)),100);
  assert.deepEqual([f.top().system.durability.value,f.outside.system.durability.value],[0,0]);
  f.q.system.lastFired=null;
  await assert.rejects(command("attack",f.a,{itemId:f.shot.id,targetUuid:f.token.uuid,person:f.q.id,modifier:0,targetType:"turret"}),/no exposed installed turret/);
});

test("in play a pod that is off the vehicle takes no weapon, and refitting the pods replaces it whole",async()=>{
  const f=await target(async b=>{await command("configureWeaponPods",b,{size:2,armor:3,ejection:true});await command("build",b);});
  const p=game.actors.find(actor=>actor.name==="Driver");
  f.left().system.guardArmor.value=1;
  await command("ejectPods",f.b,{person:p.id});
  await command("end");
  assert.deepEqual(podRows(f.b.items.contents).map(row=>row.gone),[true,true]);
  await assert.rejects(command("podWeapon",f.b,{itemId:f.inside.id,side:"left"}),/off the vehicle; refit it first/);
  // A working weapon recorded in a pod that is gone is a design error.
  assert.ok(podErrors([...pair(2,0,{durability:{value:0,max:1}}),{id:"g",...weapon("gun","left")}],"midsize").includes("A working weapon is recorded in a pod that is off the vehicle."));
  assert.match(String(await command("configureWeaponPods",f.b,{size:2,armor:3,ejection:true})),/a pair of 2-space weapon pods/);
  assert.deepEqual(podsOf(f.b).map(item=>[item.system.durability.value,item.system.guardArmor.value]),[[1,3],[1,3]]);
  assert.equal(podEjectionRefusal(f.b.items.contents),"");
  f.inside.system.mount="front";
  await command("podWeapon",f.b,{itemId:f.inside.id,side:"left"});
  assert.equal(f.inside.system.podSide,"left");
});

test("in play a shot at a pod that strikes the side does not carry on as a miss",async()=>{
  const f=await duel(-450,0,90);await command("setBuildingScenario",null,{enabled:true});twoDice(7,6);
  const struck=String(await aim(f,{carryMiss:true}));
  assert.match(struck,/the pod is missed and the side is struck/);assert.doesNotMatch(struck,/The miss/);
  resetGameplay();const g=await duel(-450,0,90);await command("setBuildingScenario",null,{enabled:true});twoDice(5,6);
  assert.match(String(await aim(g,{carryMiss:true})),/The miss goes no further/);
});

test("an ejected top pod is named in the refusal",()=>{
  const top=[topPod(2,0,{ejector:true,durability:{value:0,max:1}})];
  assert.equal(podEjectionGroup(top),"top");
  assert.match(podEjectionRefusal(top,podEjectionGroup(top)),/top weapon pod is already off/);
  assert.equal(podEjectionGroup([]),"sides");
});

test("in play a 40-foot bus carries 4-space weapon pods and side hits on leftBack check the left pod",async()=>{
  allow();
  const busDriver=driver("Bus driver"),bus=vehicle("Coach",busDriver);
  Object.assign(bus.system.design,{body:"bus40",plant:"truckRegular",tire:"standard",wheels:10});
  bus.system.armor=Object.fromEntries(["front","rear","left","right","top","underbody","leftBack","rightBack","topBack","underbodyBack"].map(side=>[side,{value:10,max:10,metal:0,metalMax:0}]));
  const foeDriver=driver("Foe"),foe=vehicle("Foe car",foeDriver);
  game.actors.push(busDriver,bus,foeDriver,foe);
  await gun(bus);
  const busGun=bus.items.find(item=>item.type==="weapon");
  await command("configureWeaponPods",bus,{size:4,armor:4,ejection:true});
  await command("podWeapon",bus,{itemId:busGun.id,side:"left"});
  await command("build",bus);
  const foeGun=await gun(foe);
  await command("build",foe);
  const busToken=token(bus,1000,1000,0);busToken.height=8/3;
  // Foe stands on the left side opposite the back half of the bus, facing east toward the bus.
  token(foe,600,1150,90);
  canvas.scene=scene;
  await command("start");
  // Aiming at the bus's pod from the back half of its left side succeeds (leftBack normalizes to left).
  twoDice(10,5);
  const shot=String(await command("attack",foe,{itemId:foeGun.id,targetUuid:busToken.uuid,person:foeDriver.id,modifier:0,targetType:"pod",side:"leftBack"}));
  assert.match(shot,/hit/);
  const end=String(await command("next"));
  assert.match(end,/the left pod is struck, its armor takes 4/);
  // 5 damage: 4 absorbed by pod armor, 1 damages the pod gun (3 -> 2), 0 on leftBack armor.
  assert.equal(bus.items.find(item=>item.system.kind===POD_KIND&&item.system.mount==="left").system.guardArmor.value,0);
  assert.equal(busGun.system.durability.value,2);
  assert.equal(bus.system.armor.leftBack.value,10);
  // An ordinary side hit on leftBack rolls the pod die (4 <= 4 hits the 4-space pod) and overflows to leftBack armor.
  dice(4);
  const dmg=String(await command("damage",bus,{side:"leftBack",amount:5}));
  assert.match(dmg,/pod die 4: the left pod is struck, its armor takes 0, 3 goes on to the side/);
  assert.equal(busGun.system.durability.value,0);
  assert.equal(bus.system.armor.leftBack.value,7);
});
