// SPDX-License-Identifier: GPL-3.0-only
// The close-defense discharger (Compendium, second edition, 1990, p. 85; issue #27). Numbers were read from the page
// image. Sacha's rulings of December 25, 2026: a half rounds up, and armor takes the whole die. The fixture's die
// always shows 3, so a half is 2; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {isDischarger,burstChargeOf,BURST_CHARGES,DISCHARGER_WEIGHT} from "../module/rules/dischargers.mjs";
import {GRENADE_BLASTS,HAND_GRENADE_BLASTS,grenadeBlastDamage,blastPartScale,blastPartDamage} from "../module/rules/grenade-payloads.mjs";
import {GRENADE_PAYLOADS} from "../module/rules/grenade-readiness.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "../module/rules/grenade-launcher.mjs";
import {STRUCTURAL_BLAST_PAYLOADS} from "../module/rules/grenade-interactions.mjs";
import {fixedObstacleBlastReach} from "../module/rules/grenade-obstacles.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990",KEY="closeDefenseDischarger";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const walker=name=>{const person=driver(name);person.system.pedestrian={pace:"stationary"};person.system.bodyArmor={value:20,max:20};return person;};
const armor=actor=>Object.fromEntries(Object.entries(actor.system.armor).map(([side,face])=>[side,face.value]));
const tires=actor=>actor.system.tires.map(tire=>tire.value);
const FULL={front:20,rear:20,left:20,right:20,top:20,underbody:20};

test("the discharger carries its entry's numbers and its charge is no grenade anyone can carry",()=>{
  const preset=PRESETS[KEY],data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:85});
  assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.disposable],[100,DISCHARGER_WEIGHT,0,1,0,0,"1d6",true]);
  assert.deepEqual([isDischarger(data),burstChargeOf(data),weaponDeclarationClass(data)],[true,"closeDefense","droppedSolid"]);
  assert.deepEqual(BURST_CHARGES,["needles","closeDefense"]);
  assert.deepEqual(GRENADE_BLASTS.closeDefense,{personRadius:1,vehicleRadius:1,vehicleScale:1,tireScale:0.5,partScale:0.5,roundUp:true,chargeOnly:true});
  assert.deepEqual(HAND_GRENADE_BLASTS,["fragmentation","needles","thermal","smokeFire"]);
  assert.equal(GRENADE_PAYLOADS.includes("closeDefense"),false);
  assert.equal(Object.hasOwn(SUPPORTED_LAUNCHER_GRENADES,"closeDefense"),false);
  assert.equal(Object.values(PERSONAL_PRESETS).some(entry=>entry.system.grenadeType==="closeDefense"),false);
  assert.equal(STRUCTURAL_BLAST_PAYLOADS.includes("closeDefense"),true);
  // A fixed obstacle with DP is reached at 1 inch, as vehicles are.
  const post=x=>({id:"r",name:"Post",kind:"fixedObstacle",dp:5,points:[{x,y:-1},{x:x+1,y:-1},{x:x+1,y:1},{x,y:1}]});
  assert.deepEqual([0.9,1,1.1].map(x=>fixedObstacleBlastReach("closeDefense",{x:0,y:0},[post(x)]).length),[1,1,0]);
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.spaces-empty.spaces],[100,5,0]);
});

test("people and armor take the die; tires and parts take half, and the half rounds up",()=>{
  const dice=[1,2,3,4,5,6];
  assert.deepEqual(dice.map(die=>grenadeBlastDamage("closeDefense",die,"person")),dice);
  assert.deepEqual(dice.map(die=>grenadeBlastDamage("closeDefense",die,"vehicle")),dice);
  assert.deepEqual(dice.map(die=>grenadeBlastDamage("closeDefense",die,"tire")),[1,1,2,2,3,3]);
  assert.deepEqual([blastPartScale("closeDefense"),blastPartScale("fragmentation"),blastPartScale("unknown")],[0.5,1,1]);
  assert.deepEqual([0,1,2,3,4,5].map(past=>blastPartDamage(past,0.5)),[0,1,1,2,2,3]);
  assert.equal(blastPartDamage(5,1),5);
  assert.throws(()=>blastPartDamage(1.5,0.5),/whole number/);assert.throws(()=>blastPartDamage(-1,0.5),/whole number/);
  assert.throws(()=>blastPartDamage(3,0),/share/);assert.throws(()=>blastPartDamage(3,2),/share/);
  // The other payloads still round a half down.
  assert.deepEqual([grenadeBlastDamage("fragmentation",3,"tire"),grenadeBlastDamage("smokeFire",5,"vehicle")],[1,2]);
});

// Car A (x 0-50, y 400-500 px, or moved right by `x`) carries the discharger on `mount`. Its centre is (25, 450).
async function armed(mount,place,x=0) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,x,400,0);canvas.scene=scene;
  const extra=place?.()??{};
  await command("build",a);for(const other of extra.build??[])await command("build",other);
  await command("preset",a,{preset:KEY});const item=a.items.at(-1);item.system.mount=mount;
  await command("start");
  for(const actor of extra.join??[])encounter().participants.includes(actor.uuid)||encounter().participants.push(actor.uuid);
  extra.ready?.();
  return {a,p,item,...extra,fire:async()=>String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id})),next:async()=>String(await command("next"))};
}
// Car B, nose 0.2 inch behind A's tail: its front edge is 0.075 inch from a rear charge's burst point (25, 512.5).
const behind=()=>{const q=driver("Other"),b=vehicle("B",q);game.actors.push(q,b);token(b,0,520,0);return {q,b,build:[b],join:[b]};};

test("in play a rear charge does the die to its own rear armor, to people and to a car within 1 inch; that car's near tires take half",async()=>{
  const near=walker("Near"),far=walker("Far");let other;
  // Near stands 0.9 inch to the right of the burst point, level with the gap between the cars; Far is 1.6 inches away.
  const f=await armed("rear",()=>{other=behind();game.actors.push(near,far);token(near,90,460,0);token(far,160,460,0);return other;});
  const report=await f.fire();
  assert.match(report,/the charge on the rear goes off; its burst resolves at the end of this phase; ammunition 0/);
  assert.equal(encounter().grenades[0].type,"closeDefense");
  assert.deepEqual(armor(f.a),FULL,"nothing before the phase ends");
  const end=await f.next();
  assert.match(end,/discharger charge: 1d6 \[3\] = 3; /);
  assert.match(end,/A, rear: 3 queued/);assert.match(end,/B, front: 3 queued/);assert.match(end,/B, tire 1: 2 queued; B, tire 2: 2 queued/);
  assert.deepEqual(armor(f.a),{...FULL,rear:17});
  assert.deepEqual(tires(f.a),[9,9,9,9],"its own tires are outside the burst");
  assert.deepEqual(armor(other.b),{...FULL,front:17});
  assert.deepEqual(tires(other.b),[7,7,9,9],"the front tires are within 1 inch, the rear ones are not");
  assert.deepEqual([near.system.bodyArmor.value,far.system.bodyArmor.value],[17,20]);
  assert.equal(encounter().grenades.length,0);
  assert.doesNotMatch(await f.next(),/discharger charge/);assert.deepEqual(armor(f.a),{...FULL,rear:17});
  await assert.rejects(f.fire(),/./,"a spent discharger does not fire again");
});

test("in play a charge under the car strikes its underbody and its own tires; one on top strikes the top and no tire",async()=>{
  const under=await armed("underbody");await under.fire();const end=await under.next();
  assert.match(end,/A, underbody: 3 queued/);
  assert.deepEqual(armor(under.a),{...FULL,underbody:17});
  assert.deepEqual(tires(under.a),[7,7,7,7]);
  resetGameplay();
  const top=await armed("top");await top.fire();await top.next();
  assert.deepEqual(armor(top.a),{...FULL,top:17});
  assert.deepEqual(tires(top.a),[9,9,9,9]);
});

test("in play a side charge strikes that side of its own car, which shields whoever is beyond it",async()=>{
  const place=()=>{const left=walker("Left"),right=walker("Right");game.actors.push(left,right);token(left,230,400,0);token(right,340,400,0);return {left,right};};
  // The car is at x 300-350 and the burst point is (287.5, 450). Left and Right both stand within 1 inch of it,
  // Left in the open and Right beyond the car.
  const f=await armed("left",place,300);await f.fire();await f.next();
  assert.deepEqual(armor(f.a),{...FULL,left:17});assert.deepEqual(tires(f.a),[9,9,9,9]);
  assert.deepEqual([f.left.system.bodyArmor.value,f.right.system.bodyArmor.value],[17,20]);
});

test("in play only half of what gets past the armor, rounded up, reaches the parts inside",async()=>{
  // B's front armor has 2 points left: 1 of the 3 gets past, and its half rounds up to 1.
  let other;const f=await armed("rear",()=>{other=behind();return {...other,ready:()=>{other.b.system.armor.front.value=2;}};});
  await f.fire();const end=await f.next();
  assert.match(end,/B: 3 damage to front; armor absorbed 2; 1 penetrated/);
  assert.equal(other.b.system.armor.front.value,0);
  assert.deepEqual([...other.b.items].map(item=>[item.name,item.system.durability.value]),[["Power unit",9]]);
  resetGameplay();
  // With no front armor all 3 get past, and 2 go on.
  let bare;const g=await armed("rear",()=>{bare=behind();return {...bare,ready:()=>{bare.b.system.armor.front.value=0;}};});
  await g.fire();
  assert.match(await g.next(),/B: 3 damage to front; armor absorbed 0; 2 penetrated/);
  assert.deepEqual([...bare.b.items].map(item=>[item.name,item.system.durability.value]),[["Power unit",8]],"the power unit loses 2 of its 10");
});

test("a world that has not allowed the Compendium does not sell it",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);
  await assert.rejects(command("preset",a,{preset:KEY}),/./);
});

test("in play a cycle within 1 inch is struck as a vehicle: its armor takes the die, its tire half, and its rider is not struck apart from it",async()=>{
  const rider=driver("Rider"),c=vehicle("Cycle",rider);
  c.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  rider.system.bodyArmor={value:20,max:20};rider.system.onFoot=false;rider.system.seatedVehicle=c.uuid;
  // The cycle is to the right of the burst point, so it is struck on its left side.
  const f=await armed("rear",()=>{game.actors.push(rider,c);token(c,60,470,0);return {join:[c]};});
  await f.fire();const end=await f.next();
  assert.match(end,/Cycle, tire 1: 2 queued; Cycle, left: 3 queued/);assert.doesNotMatch(end,/exposed rider/);
  assert.deepEqual(armor(c),{...FULL,left:17});assert.deepEqual(tires(c),[7]);
  assert.equal(rider.system.bodyArmor.value,20);
});

// A fixed obstacle with DP, as a terrain Region of the scene (px).
function block(name,dp,x,y,size) {
  const region=new RegionDocument();
  region.name=name;region.documentName="Region";region.uuid=`Scene.scene.Region.${region.id}`;
  Object.assign(region.source,{name,shapes:[{type:"rectangle",x,y,width:size,height:size,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp}}}});
  region.update=async update=>{for(const [path,value]of Object.entries(update))mergePath(region.source,path,value);return region;};
  region.unsetFlag=async(scope,key)=>{delete region.source.flags?.[scope]?.[key];return region;};
  scene.regions.push(region);return region;
}
const dpOf=region=>region.source.flags["ballistic-asphalt"].terrain.dp;

test("in play a charge on top reaches a fixed obstacle beside its car; one on the far side is shielded by the car",async()=>{
  // The car is at x 300-350; the block starts 0.2 inch to its right, level with its centre.
  let post;const top=await armed("top",()=>{post=block("Post",10,370,440,20);return {};},300);
  await top.fire();assert.match(await top.next(),/Post: 3 structural damage, DP 10 to 7/);
  assert.equal(dpOf(post),7);
  resetGameplay();
  const left=await armed("left",()=>{post=block("Post",10,370,440,20);return {};},300);
  await left.fire();assert.doesNotMatch(await left.next(),/Post/);
  assert.equal(dpOf(post),10);
});
