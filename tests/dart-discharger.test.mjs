// SPDX-License-Identifier: GPL-3.0-only
// The dart-burst discharger (Compendium, second edition, 1990, p. 85; issue #27). Numbers were read from the page
// image. The fixture's die always shows 3; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {isDischarger,burstChargeOf,burstChargeOffset,chargeClearsOwnVehicle,CHARGE_STANDOFF,DISCHARGER_WEIGHT} from "../module/rules/dischargers.mjs";
import {GRENADE_BLASTS} from "../module/rules/grenade-payloads.mjs";
import {grenadePickupRefusal} from "../module/rules/grenade-pickup.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {encounter} from "../module/services/gameplay.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const walker=name=>{const person=driver(name);person.system.pedestrian={pace:"stationary"};person.system.bodyArmor={value:20,max:20};return person;};

test("the discharger carries its entry's numbers and bursts as needles: 2 inches, people only",()=>{
  const preset=PRESETS.dartDischarger,data=preset.system;
  assert.deepEqual(sourceOf(preset),{publication:BOOK,page:85});
  assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.disposable],[50,DISCHARGER_WEIGHT,0,1,0,0,"1d6",true]);
  assert.deepEqual([isDischarger(data),burstChargeOf(data)],[true,"needles"]);
  assert.deepEqual(GRENADE_BLASTS.needles,{personRadius:2,vehicleRadius:0,vehicleScale:0,tireScale:0});
  assert.notEqual(weaponType(data),weaponType(PRESETS.smokeDischarger.system));
  assert.deepEqual([weaponDeclarationClass(data),weaponDeclarationClass(PRESETS.smokeDischarger.system)],["droppedSolid","droppedGas"]);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>burstChargeOf(PRESETS[key].system)),["dartDischarger","closeDefenseDischarger"]);
  assert.deepEqual([burstChargeOf(PRESETS.smokeDischarger.system),burstChargeOf({burstCharge:"needles"}),burstChargeOf({discharger:true,burstCharge:"other"}),burstChargeOf(undefined)],["","","",""]);
  const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight,built.spaces-empty.spaces],[50,5,0]);
});

test("the charge bursts just outside the middle of its facing, or at the centre from the top or underbody",()=>{
  const s=CHARGE_STANDOFF;
  assert.deepEqual(["front","rear","left","right","top","underbody"].map(mount=>burstChargeOffset(mount,1,0.5)),
    [{forward:0.5+s,right:0},{forward:-(0.5+s),right:0},{forward:0,right:-(0.25+s)},{forward:0,right:0.25+s},{forward:0,right:0},{forward:0,right:0}]);
  assert.throws(()=>burstChargeOffset("turret",1,0.5),/fixed to one facing/);
  assert.deepEqual(["front","left","top","underbody"].map(chargeClearsOwnVehicle),[false,false,true,true]);
  assert.match(grenadePickupRefusal({charge:"w1",status:"landed",fuse:"timer",scene:"s",position:{x:0,y:0}},{scene:"s",center:{x:0,y:0}}),/cannot be picked up/);
});

// Car A (x 0-50, y 400-500 px, or moved right by `x`) carries the discharger on `mount`. Its centre is (25, 450).
async function armed(mount,place,x=0) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,x,400,0);canvas.scene=scene;
  const extra=place?.()??{};
  await command("build",a);await command("preset",a,{preset:"dartDischarger"});const item=a.items.at(-1);item.system.mount=mount;
  await command("start");
  for(const actor of extra.join??[])encounter().participants.includes(actor.uuid)||encounter().participants.push(actor.uuid);
  return {a,item,...extra,fire:async()=>String(await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id})),next:async()=>String(await command("next"))};
}
const armor=actor=>Object.values(actor.system.armor).map(face=>face.value);

test("in play the charge on the rear bursts at the end of the phase: 1d to people within 2 inches, nothing to the car",async()=>{
  const near=walker("Near"),far=walker("Far"),ahead=walker("Ahead");
  // Burst point: (25, 512.5). Near is 1.5 inches behind it, Far 2.5 inches, Ahead 1.2 inches in front of the car's nose.
  const f=await armed("rear",()=>{game.actors.push(near,far,ahead);token(near,25,662.5,0);token(far,25,762.5,0);token(ahead,25,330,0);return {};});
  const before=armor(f.a),tires=f.a.system.tires.map(tire=>tire.value),drawings=scene.drawings.length;
  const report=await f.fire();
  assert.match(report,/the charge on the rear goes off; its burst resolves at the end of this phase; ammunition 0/);
  assert.equal(f.item.system.ammunition.value,0);assert.equal(scene.drawings.length,drawings,"no field is laid");
  assert.equal(encounter().grenades.length,1);assert.equal(encounter().grenades[0].type,"needles");
  assert.equal(near.system.bodyArmor.value,20,"nothing before the phase ends");
  const end=await f.next();
  assert.match(end,/discharger charge: 1d6 \[3\] = 3; Near: 3 personal damage queued/);
  assert.deepEqual([near.system.bodyArmor.value,far.system.bodyArmor.value,ahead.system.bodyArmor.value],[17,20,20],"Far is out of reach; the car shields Ahead");
  assert.deepEqual([armor(f.a),f.a.system.tires.map(tire=>tire.value)],[before,tires]);
  assert.equal(encounter().grenades.length,0);
  assert.doesNotMatch(await f.next(),/discharger charge/);assert.equal(near.system.bodyArmor.value,17);
  await assert.rejects(f.fire(),/./,"a spent discharger does not fire again");
});

test("in play a side charge is shielded by its own car; one on the top is not",async()=>{
  const place=people=>()=>{const [left,right]=people;game.actors.push(left,right);token(left,200,400,0);token(right,400,400,0);return {left,right};};
  // The car is at x 300-350; the walkers' counters are centred 1 inch to each side of its centre line.
  const side=await armed("left",place([walker("Left"),walker("Right")]),300);await side.fire();await side.next();
  assert.deepEqual([side.left.system.bodyArmor.value,side.right.system.bodyArmor.value],[17,20]);
  resetGameplay();
  const top=await armed("top",place([walker("Left"),walker("Right")]),300);await top.fire();await top.next();
  assert.deepEqual([top.left.system.bodyArmor.value,top.right.system.bodyArmor.value],[17,17]);
});

test("in play an exposed cycle rider within 2 inches takes the die; the cycle and its tires take nothing",async()=>{
  const rider=driver("Rider"),c=vehicle("Cycle",rider);
  c.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  rider.system.bodyArmor={value:20,max:20};rider.system.onFoot=false;rider.system.seatedVehicle=c.uuid;
  const f=await armed("rear",()=>{game.actors.push(rider,c);token(c,0,600,0);return {join:[c]};});
  const before=armor(c),tires=c.system.tires.map(tire=>tire.value);
  await f.fire();
  assert.match(await f.next(),/Rider \(exposed rider, Cycle\): 3 personal damage queued/);
  assert.equal(rider.system.bodyArmor.value,17);
  assert.deepEqual([armor(c),c.system.tires.map(tire=>tire.value)],[before,tires]);
});

test("in play a cycle that fires one has its own exposed rider in the burst",async()=>{
  allow();
  const rider=driver("Rider"),c=vehicle("Cycle",rider);
  c.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0};
  rider.system.bodyArmor={value:20,max:20};rider.system.onFoot=false;rider.system.seatedVehicle=c.uuid;
  game.actors.push(rider,c);const t=token(c,300,400,0);canvas.scene=scene;
  const [item]=await c.createEmbeddedDocuments("Item",[structuredClone(PRESETS.dartDischarger)]);
  await command("start");const before=armor(c);
  await command("attack",c,{tokenUuid:t.uuid,itemId:item.id,person:rider.id});
  assert.match(String(await command("next")),/Rider \(exposed rider, Cycle\): 3 personal damage queued/);
  assert.equal(rider.system.bodyArmor.value,17);assert.deepEqual(armor(c),before);
});

test("in play a charge whose burst point is off the scene is left to the GM",async()=>{
  const f=await armed("left");await f.fire();
  assert.match(await f.next(),/discharger charge detonated outside the scene; GM resolves off-scene effects/);
});

test("a world that has not allowed the Compendium does not sell it",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);
  await assert.rejects(command("preset",a,{preset:"dartDischarger"}),/./);
});
