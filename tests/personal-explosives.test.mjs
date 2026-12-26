// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 46-47 and 89-90: limpet mine,
// plastique, shaped plastique, detonators, plunger and contact wire (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {
  plastiqueBlastRadius,blastDiceCount,plastiqueTargetDamage,
  plastiqueQuarters,plastiqueBlastPoints,cutPlastiquePlan,
  availableWireLength,spendWirePlan
} from "../module/rules/personal-explosives.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,RegionDocument,mergePath} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const fixedRoll=value=>{
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const m=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
      const count=m?Number(m[1]):1,sides=m?Number(m[2]):6,mod=Number(m?.[3]??0);
      const values=Array(count).fill(Math.min(value,sides));
      this.total=values.reduce((a,b)=>a+b,0)+mod;
      this.dice=[{results:values.map(result=>({result,active:true}))}];
      return this;
    }
  };
};

beforeEach(resetGameplay);

test("Compendium presets carry exact printed values and are gated behind Compendium",async()=>{
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.limpetMine),{publication:BOOK,page:46});
  assert.deepEqual([PERSONAL_PRESETS.limpetMine.system.cost,PERSONAL_PRESETS.limpetMine.system.ge],[60,1]);
  assert.deepEqual([PERSONAL_PRESETS.plastique.system.cost,PERSONAL_PRESETS.plastique.system.ge,PERSONAL_PRESETS.plastique.system.weight,PERSONAL_PRESETS.plastique.system.spaces],[3000,1,5,0.1]);
  assert.deepEqual([PERSONAL_PRESETS.shapedPlastique.system.cost,PERSONAL_PRESETS.shapedPlastique.system.ge,PERSONAL_PRESETS.shapedPlastique.system.plastiqueState.shaped],[4500,1,true]);
  assert.deepEqual([PERSONAL_PRESETS.detonator.system.cost,PERSONAL_PRESETS.detonator.system.ge,PERSONAL_PRESETS.detonator.system.weight,PERSONAL_PRESETS.detonator.system.spaces],[50,0,0,0]);
  assert.deepEqual([PERSONAL_PRESETS.plunger.system.cost,PERSONAL_PRESETS.plunger.system.ge],[100,1]);
  assert.deepEqual([PERSONAL_PRESETS.contactWire.system.cost,PERSONAL_PRESETS.contactWire.system.ge,PERSONAL_PRESETS.contactWire.system.charges.max],[25,1,20]);

  const sapper=driver("Sapper");game.actors.push(sapper);
  await assert.rejects(command("setupPersonal",sapper,{preset:"limpetMine"}),/which this world does not allow/);
  await assert.rejects(command("setupPersonal",sapper,{preset:"plastique"}),/which this world does not allow/);
});

test("Blast Points radius, dice bands and target scaling match Compendium pp. 47 and 89-90",()=>{
  // 1 BP (half brick): 2" radius; 4d <= 1/4", 2d <= 1/2", 1d out to 2" (printed p. 89-90 example)
  assert.equal(plastiqueBlastRadius(1),2);
  assert.equal(blastDiceCount(1,0),4);
  assert.equal(blastDiceCount(1,0.25),4);
  assert.equal(blastDiceCount(1,0.5),2);
  assert.equal(blastDiceCount(1,1),1);
  assert.equal(blastDiceCount(1,2),1);
  assert.equal(blastDiceCount(1,2.1),0);

  // 2 BP (full brick): 4" radius; 8d <= 1/4", 4d <= 1/2", 2d <= 1", 1d out to 4"
  assert.equal(plastiqueBlastRadius(2),4);
  assert.equal(blastDiceCount(2,0.25),8);
  assert.equal(blastDiceCount(2,0.5),4);
  assert.equal(blastDiceCount(2,1),2);
  assert.equal(blastDiceCount(2,2),1);
  assert.equal(blastDiceCount(2,4),1);
  assert.equal(blastDiceCount(2,4.1),0);

  // 0.5 BP (quarter brick): 1" radius; 2d <= 1/4", 1d <= 1"
  assert.equal(plastiqueBlastRadius(0.5),1);
  assert.equal(blastDiceCount(0.5,0.25),2);
  assert.equal(blastDiceCount(0.5,0.5),1);
  assert.equal(blastDiceCount(0.5,1),1);
  assert.equal(blastDiceCount(0.5,1.1),0);

  // Shaped plastique: radius halved, 1.5x damage within burst, full 1.5x to placed vehicle
  assert.equal(plastiqueBlastRadius(2,{shaped:true}),2);
  assert.equal(blastDiceCount(2,2,{shaped:true}),1);
  assert.equal(blastDiceCount(2,2.1,{shaped:true}),0);
  assert.equal(plastiqueTargetDamage(10,{target:"person",shaped:false}),10);
  assert.equal(plastiqueTargetDamage(10,{target:"vehicle",shaped:false}),5);
  assert.equal(plastiqueTargetDamage(10,{target:"tire",shaped:false}),5);
  assert.equal(plastiqueTargetDamage(10,{target:"person",shaped:true}),15);
  assert.equal(plastiqueTargetDamage(10,{target:"vehicle",shaped:true,placedOnVehicle:false}),7);
  assert.equal(plastiqueTargetDamage(10,{target:"vehicle",shaped:true,placedOnVehicle:true}),15);
});

test("cutting a plastique brick into halves and quarters preserves total bulk and rejects quarter cuts",async()=>{
  allow();
  const sapper=driver("Sapper");game.actors.push(sapper);
  await command("setupPersonal",sapper,{preset:"plastique"});
  const brick=sapper.items.at(-1);
  assert.equal(plastiqueBlastPoints(brick),2);
  assert.equal(personalLoad(sapper.items.contents),1);

  await command("cutPlastique",sapper,{itemId:brick.id,pieces:2});
  const halves=sapper.items.contents.filter(item=>item.system.kind==="personalPlastique");
  assert.equal(halves.length,2);
  assert.deepEqual(halves.map(plastiqueQuarters),[2,2]);
  assert.deepEqual(halves.map(plastiqueBlastPoints),[1,1]);
  assert.equal(personalLoad(sapper.items.contents),1);

  await command("cutPlastique",sapper,{itemId:halves[0].id,pieces:2});
  const all=sapper.items.contents.filter(item=>item.system.kind==="personalPlastique");
  assert.equal(all.length,3);
  assert.deepEqual(all.map(plastiqueQuarters).sort(),[1,1,2]);
  assert.equal(personalLoad(sapper.items.contents),1);

  const quarter=all.find(item=>plastiqueQuarters(item)===1);
  assert.throws(()=>cutPlastiquePlan(quarter,2),/cannot be cut smaller/);
});

test("limpet mine can be thrown like an explosive grenade without sticking",async()=>{
  allow();
  const sapper=driver("Sapper"),bystander=driver("Bystander");
  game.actors.push(sapper,bystander);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,200,200,0);
  token(bystander,300,200,0);
  canvas.scene=scene;
  fixedRoll(4);
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",bystander);
  const report=await command("throwGrenade",sapper,{itemId:mine.id,x:3,y:2,modifier:0});
  assert.match(report,/Limpet mine thrown/);
  assert.equal(mine.system.charges.value,0);
  assert.equal(mine.system.ge,0);
});

test("emplaced limpet mine rides with a vehicle and deals 2-inch burst plus 1d6+1 to armor below",async()=>{
  allow();
  const sapper=driver("Sapper"),pilot=driver("Pilot"),bystander=driver("Bystander");
  const car=vehicle("Target Car",pilot);
  car.system.armor.front={value:20,max:20,metal:0,metalMax:0};
  game.actors.push(sapper,pilot,bystander,car);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,240,120,0);
  const carToken=token(car,240,200,0);
  token(bystander,250,120,0);
  canvas.scene=scene;
  fixedRoll(4);
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",bystander);
  const placed=await command("emplaceExplosive",sapper,{itemId:mine.id,targetVehicleUuid:car.uuid,side:"front",delay:1});
  assert.match(placed,/emplaced Limpet mine on Target Car's front armor; 1-second timer/);
  assert.equal(mine.system.charges.value,0);

  // Move car slightly while timer ticks: mine rides along with the vehicle
  carToken.x=250;
  for(let i=0;i<5;i++)await command("next");

  // Front armor takes 1d6+1 = 5 damage (20 -> 15); bystander within 2" takes 1d6 = 4 (3 HP -> -1 -> 0 or injured)
  assert.equal(car.system.armor.front.value,15);
  assert.ok(bystander.system.health.value<3,"bystander within 2 inches took blast damage");
});

test("emplaced limpet mine on a weapon port damages the weapon directly, bypassing outer armor",async()=>{
  allow();
  const sapper=driver("Sapper"),pilot=driver("Pilot");
  const car=vehicle("Gun Car",pilot);
  car.system.armor.front={value:30,max:30,metal:0,metalMax:0};
  game.actors.push(sapper,pilot,car);
  await command("preset",car,{preset:"gun",mount:"front"});
  const gun=car.items.contents.find(item=>item.type==="weapon"&&item.system.mount==="front");
  assert.ok(gun,"front weapon installed");
  const startDp=gun.system.durability.value;

  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,240,120,0);
  token(car,240,200,0);
  canvas.scene=scene;
  fixedRoll(2); // direct 1d6+1 = 3 damage
  await command("start");
  await command("finishPedestrianMove",sapper);

  await command("emplaceExplosive",sapper,{itemId:mine.id,targetVehicleUuid:car.uuid,side:"front",targetItemId:gun.id,delay:1});
  for(let i=0;i<5;i++)await command("next");

  // Outer armor untouched; weapon takes direct 3 damage (3 -> 0)
  assert.equal(car.system.armor.front.value,30);
  assert.equal(gun.system.durability.value,Math.max(0,startDp-3));
});

test("plastique requires a detonator, deals full damage to pedestrians and half to vehicles",async()=>{
  allow();
  const sapper=driver("Sapper"),pilot=driver("Pilot"),bystander=driver("Bystander");
  const car=vehicle("Armored Van",pilot);
  car.system.armor.front={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.left={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.right={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.rear={value:40,max:40,metal:0,metalMax:0};
  game.actors.push(sapper,pilot,bystander,car);
  await command("setupPersonal",sapper,{preset:"plastique"});
  const brick=sapper.items.at(-1);
  token(sapper,200,200,0);
  token(car,260,200,0);
  token(bystander,220,200,0);
  canvas.scene=scene;
  fixedRoll(3);
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",bystander);

  // Fails without a detonator
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:brick.id,trigger:"timer",delay:1}),/requires an available unstored detonator/);

  // Restart with a detonator
  await command("end");
  await command("setupPersonal",sapper,{preset:"detonator"});
  const det=sapper.items.at(-1);
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",bystander);
  await command("emplaceExplosive",sapper,{itemId:brick.id,trigger:"timer",delay:1});
  assert.equal(det.system.charges.value,0);

  for(let i=0;i<5;i++)await command("next");
  // Full brick = 2 BP. Car edge at ~0.1" (<= 0.25") -> 8d6 @ 3 = 24 -> half to vehicle = 12 damage on struck facing
  const armorLost=(40-car.system.armor.front.value)+(40-car.system.armor.rear.value)+(40-car.system.armor.left.value)+(40-car.system.armor.right.value);
  assert.equal(armorLost,12);
  assert.equal(bystander.system.health.value,-21,"pedestrian within 1/4 inch took full 24 damage (3 - 24 = -21)");
});

test("shaped plastique on a vehicle deals full 1.5x damage via limpet-mine rules and wired plunger triggers with no roll",async()=>{
  allow();
  const sapper=driver("Sapper"),pilot=driver("Pilot");
  const car=vehicle("Target Van",pilot);
  car.system.armor.rear={value:50,max:50,metal:0,metalMax:0};
  game.actors.push(sapper,pilot,car);

  await command("setupPersonal",sapper,{preset:"shapedPlastique"});
  const shaped=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"detonator"});
  await command("setupPersonal",sapper,{preset:"plunger"});
  await command("setupPersonal",sapper,{preset:"contactWire"});
  assert.equal(availableWireLength(sapper.items.contents),20);
  assert.equal(spendWirePlan(sapper.items.contents,15).updates[0].left,5);

  const sapperToken=token(sapper,240,270,0);
  token(car,240,200,0);
  canvas.scene=scene;
  fixedRoll(3); // Full brick 2 BP -> 8d6 @ 3 = 24 -> shaped 1.5x = 36 full damage to rear armor!
  await command("start");
  await command("finishPedestrianMove",sapper);

  const emplaced=await command("emplaceExplosive",sapper,{itemId:shaped.id,targetVehicleUuid:car.uuid,side:"rear",trigger:"wired",wireLength:15});
  assert.match(emplaced,/wired for plunger \(15" wire\)/);
  assert.equal(availableWireLength(sapper.items.contents),5);

  // Move sapper to 10" away (within 15" wire) on next turn and trigger plunger
  sapperToken.x=1200;
  for(let i=0;i<5;i++)await command("next");
  await command("finishPedestrianMove",sapper);
  const chargeId=game.settings.get("ballistic-asphalt","encounter").explosives[0].id;
  const fired=await command("triggerPlunger",sapper,{chargeId});
  assert.match(fired,/triggered plunger/);
  // Resolve queued hit at phase end
  await command("next");
  assert.equal(car.system.armor.rear.value,50-36);
});

test("plunger refuses detonation when operator moves beyond laid contact wire length",async()=>{
  allow();
  const sapper=driver("Sapper");
  game.actors.push(sapper);
  await command("setupPersonal",sapper,{preset:"plastique"});
  const brick=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"detonator"});
  await command("setupPersonal",sapper,{preset:"plunger"});
  await command("setupPersonal",sapper,{preset:"contactWire"});

  const sapperToken=token(sapper,200,200,0);
  canvas.scene=scene;
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("emplaceExplosive",sapper,{itemId:brick.id,trigger:"wired",wireLength:10});
  for(let i=0;i<5;i++)await command("next");
  await command("finishPedestrianMove",sapper);
  const chargeId=game.settings.get("ballistic-asphalt","encounter").explosives[0].id;

  // 15" away exceeds 10" laid wire
  sapperToken.x=1700;
  await assert.rejects(command("triggerPlunger",sapper,{chargeId}),/contact wire does not reach/);
});

test("plunger rejects a different character, timer bounds and weapon-port rules are enforced, and cutPlastique refuses active play",async()=>{
  allow();
  const sapper=driver("Sapper"),intruder=driver("Intruder"),pilot=driver("Pilot");
  const car=vehicle("Armed Car",pilot);
  car.system.armor.front={value:40,max:40,metal:0,metalMax:0};
  game.actors.push(sapper,intruder,pilot,car);
  await command("preset",car,{preset:"gun",mount:"front"});
  const gun=car.items.contents.find(item=>item.type==="weapon"&&item.system.mount==="front");

  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"plastique"});
  const plainBrick=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"shapedPlastique"});
  const shapedBrick=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"detonator"});
  await command("setupPersonal",sapper,{preset:"detonator"});
  await command("setupPersonal",sapper,{preset:"contactWire"});
  await command("setupPersonal",sapper,{preset:"plunger"});
  await command("setupPersonal",intruder,{preset:"plunger"});

  token(sapper,240,120,0);
  token(intruder,210,120,0);
  token(car,240,200,0);
  canvas.scene=scene;
  fixedRoll(3);
  await command("start");
  await command("pedestrianPace",intruder,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",intruder);

  // Cutting refused during active encounter
  await assert.rejects(command("cutPlastique",sapper,{itemId:plainBrick.id,pieces:2}),/between encounters/);
  // Timer upper bounds: 901 s refused for limpet mine, 86401 s refused for detonator
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:mine.id,targetVehicleUuid:car.uuid,side:"front",delay:901}),/Explosive timer delay/);
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:plainBrick.id,trigger:"timer",delay:86401}),/Explosive timer delay/);
  // Unshaped plastique cannot target a weapon port directly
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:plainBrick.id,targetVehicleUuid:car.uuid,side:"front",targetItemId:gun.id,trigger:"timer",delay:1}),/Only a limpet mine or shaped plastique/);
  // Insufficient wire refused
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:plainBrick.id,trigger:"wired",wireLength:25}),/Not enough contact wire/);

  // Emplacing on the opposite/far facing (rear while standing in front) is refused
  await assert.rejects(command("emplaceExplosive",sapper,{itemId:mine.id,targetVehicleUuid:car.uuid,side:"rear",delay:1}),/Move within 1\/2 inch of the vehicle's rear facing/);
  // Emplace wired shaped plastique directly on front weapon port
  await command("emplaceExplosive",sapper,{itemId:shapedBrick.id,targetVehicleUuid:car.uuid,side:"front",targetItemId:gun.id,trigger:"wired",wireLength:10});
  const chargeId=game.settings.get("ballistic-asphalt","encounter").explosives[0].id;

  // Intruder carrying a plunger cannot detonate Sapper's wired charge
  await assert.rejects(command("triggerPlunger",intruder,{chargeId}),/Only the character who laid this wired explosive/);

  // Next turn, Sapper triggers shaped plastique on the weapon port: outer armor stays 40, weapon is destroyed directly
  for(let i=0;i<5;i++)await command("next");
  await command("finishPedestrianMove",sapper);
  await command("triggerPlunger",sapper,{chargeId});
  await command("next");
  assert.equal(car.system.armor.front.value,40,"shaped plastique on weapon port bypasses outer armor");
  assert.equal(gun.system.durability.value,0,"shaped plastique on weapon port destroys the weapon directly");
});

test("ground-emplaced limpet mine deals standard 1d6 burst to fixed obstacles, not direct 1d6+1",async()=>{
  allow();
  const sapper=driver("Sapper");
  game.actors.push(sapper);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,200,200,0);
  canvas.scene=scene;
  const block=new RegionDocument();
  block.name="Concrete block";block.documentName="Region";block.uuid=`Scene.scene.Region.${block.id}`;
  Object.assign(block.source,{name:"Concrete block",shapes:[{type:"rectangle",x:200,y:200,width:50,height:50,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}],flags:{"ballistic-asphalt":{terrain:{kind:"fixedObstacle",dp:10}}}});
  block.update=async update=>{for(const [path,value] of Object.entries(update))mergePath(block.source,path,value);return block;};
  block.unsetFlag=async(scope,key)=>{delete block.source.flags?.[scope]?.[key];return block;};
  scene.regions.push(block);

  fixedRoll(3); // burst = 3 (NOT 1d6+1 = 4)
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("emplaceExplosive",sapper,{itemId:mine.id,delay:1});
  for(let i=0;i<5;i++)await command("next");
  assert.equal(block.source.flags["ballistic-asphalt"].terrain.dp,7,"fixed obstacle takes standard 1d6=3 structural damage, not direct 1d6+1=4");
});

test("vehicle-attached explosive detonates from the chosen facing edge and the vehicle body shields the opposite side",async()=>{
  allow();
  const sapper=driver("Sapper"),pilot=driver("Pilot"),rearPed=driver("Rear"),frontPed=driver("Front");
  const car=vehicle("Sedan",pilot);
  car.system.armor.rear={value:50,max:50,metal:0,metalMax:0};
  game.actors.push(sapper,pilot,rearPed,frontPed,car);
  await command("setupPersonal",sapper,{preset:"plastique"});
  const brick=sapper.items.at(-1);
  await command("setupPersonal",sapper,{preset:"detonator"});

  // Car at (200, 200) rotation 0 (facing north/up: front edge y=200, rear edge y=300, center x=225, y=250).
  token(car,200,200,0);
  // Sapper & Rear pedestrian right behind the rear edge (y ~ 310 -> center at y=360? Wait: token height=100, so top y=260 -> center y=310 -> 0.1" behind rear edge y=300!)
  token(sapper,200,270,0);
  token(rearPed,200,270,0);
  // Front pedestrian right in front of the front edge (y=140 -> center y=190, shielded by car body!)
  token(frontPed,200,140,0);
  canvas.scene=scene;
  fixedRoll(3); // Full brick 2 BP: band 0 (<= 0.25") = 8d6 @ 3 = 24
  await command("start");
  await command("pedestrianPace",rearPed,{pace:"stationary"});
  await command("pedestrianPace",frontPed,{pace:"stationary"});
  await command("finishPedestrianMove",sapper);
  await command("finishPedestrianMove",rearPed);
  await command("finishPedestrianMove",frontPed);

  await command("emplaceExplosive",sapper,{itemId:brick.id,targetVehicleUuid:car.uuid,side:"rear",trigger:"timer",delay:1});
  for(let i=0;i<5;i++)await command("next");

  // Rear pedestrian (within 0.25" of rear facing) takes full band-0 24 damage (3 - 24 = -21);
  // Front pedestrian on opposite side of vehicle is shielded by the vehicle body and stays at 3 HP!
  assert.equal(rearPed.system.health.value,-21,"pedestrian behind rear facing takes full band-0 damage");
  assert.equal(frontPed.system.health.value,3,"pedestrian on opposite side of vehicle is shielded by vehicle body");
});

test("live emplaced explosives are reported on encounter end and carried over into the next encounter on the same scene",async()=>{
  allow();
  const sapper=driver("Sapper");
  game.actors.push(sapper);
  await command("setupPersonal",sapper,{preset:"limpetMine"});
  const mine=sapper.items.at(-1);
  token(sapper,200,200,0);
  canvas.scene=scene;
  await command("start");
  await command("finishPedestrianMove",sapper);
  await command("emplaceExplosive",sapper,{itemId:mine.id,delay:60});
  await command("next"); // advance 1 phase (now turn 1 phase 2, stamp 1)

  const ended=await command("end");
  assert.match(ended,/1 emplaced explosive remains active/);
  await command("start");
  const carried=game.settings.get("ballistic-asphalt","encounter").explosives;
  assert.equal(carried.length,1,"live explosive carried over into new encounter");
  assert.equal(carried[0].detonatesAt,298,"remaining timer phases preserved across encounter restart");

  // Starting an encounter on a different scene preserves Scene A's charge dormant and restores it upon return
  await command("end");
  const otherScene={...scene,id:"otherScene",tokens:scene.tokens};
  canvas.scene=otherScene;
  await command("start");
  const dormant=game.settings.get("ballistic-asphalt","encounter").explosives;
  assert.equal(dormant.length,1,"off-scene explosive preserved rather than dropped");
  assert.equal(dormant[0].remainingPhases,298);
  await command("finishPedestrianMove",sapper);
  await command("next");
  assert.equal(game.settings.get("ballistic-asphalt","encounter").explosives.length,1,"off-scene explosive does not detonate on another scene");
  await command("end");
  canvas.scene=scene;
  await command("start");
  const restored=game.settings.get("ballistic-asphalt","encounter").explosives;
  assert.equal(restored.length,1,"explosive restored when returning to its scene");
  assert.equal(restored[0].detonatesAt,298,"remaining phases restored intact after intervening scene");
});
