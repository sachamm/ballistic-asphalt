// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 31, 48-49: one-shot anti-aircraft
// shoulder missile launcher and portable flamethrower (PFT) (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {personalTerms} from "../module/data/also-called.mjs";
import {personalLoadedPrice,personalClip} from "../module/rules/personal-equipment.mjs";
import {packable} from "../module/rules/personal-storage.mjs";
import {pftCargoWeight,pftInterception,pftExplosionHeading,antiAircraftTargetToHit} from "../module/rules/anti-aircraft-pft.mjs";
import {jumpTakeoff} from "../module/rules/airborne.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const fixedRoll=value=>{
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      if(/^\d+$/.test(this.formula)){this.total=Number(this.formula);this.dice=[];return this;}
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

test("anti-aircraft launcher and PFT presets carry printed Compendium pp. 31, 48-49 values, gating, aliases and clip rules",async()=>{
  const aa=PERSONAL_PRESETS.antiAircraftMissile,pft=PERSONAL_PRESETS.portableFlamethrower;
  assert.deepEqual(sourceOf(aa),{publication:BOOK,page:48});
  assert.deepEqual(sourceOf(pft),{publication:BOOK,page:48});
  assert.deepEqual([aa.system.ge,aa.system.damage,aa.system.toHit,aa.system.cost,aa.system.ammunition.max,aa.system.ammoCost,aa.system.vehicleEffect,aa.system.disposable,aa.system.burst],[5,"4d6",7,1000,1,0,"full",true,true]);
  assert.equal(personalLoadedPrice(aa),1000);
  assert.deepEqual([pft.system.ge,pft.system.damage,pft.system.toHit,pft.system.cost,pft.system.ammunition.max,pft.system.ammoCost,pft.system.maxRange,pft.system.durability.max,pft.system.fireModifier,pft.system.burnDuration,pft.system.spaces],[5,"1d6",6,750,5,25,5,2,3,2,1]);
  assert.equal(personalLoadedPrice(pft),875);
  assert.equal(pftCargoWeight(pft),75,"loaded PFT weighs 75 lb as cargo");
  assert.equal(pftCargoWeight({system:{ammunition:{value:0}}}),50,"empty PFT weighs 50 lb as cargo");
  assert.equal(packable(pft),false,"PFT is worn as a backpack and cannot be packed inside another backpack");

  assert.deepEqual(personalTerms("portableFlamethrower",pft),["PFT"]);
  assert.equal(antiAircraftTargetToHit({aerial:true}),7);
  assert.equal(antiAircraftTargetToHit({aerial:false}),11);
  assert.throws(()=>personalClip("antiAircraftMissile"),/disposable/);
  assert.throws(()=>personalClip("portableFlamethrower"),/Refill a portable flamethrower/);
  assert.equal(pftExplosionHeading(1),0);
  assert.equal(pftExplosionHeading(4),90);

  const trooper=driver("Trooper");game.actors.push(trooper);
  await assert.rejects(command("setupPersonal",trooper,{preset:"antiAircraftMissile"}),/which this world does not allow/);
  await assert.rejects(command("setupPersonal",trooper,{preset:"portableFlamethrower"}),/which this world does not allow/);
});

test("anti-aircraft launcher uses to-hit 11 vs grounded targets, 7 vs airborne targets, deals 4d6 full vehicle damage + 2-inch burst, and is one-shot",async()=>{
  allow();
  const shooter=driver("AA Gunner"),pilot=driver("Pilot"),bystander=driver("Bystander");
  shooter.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:0}],log:[]};
  const car=vehicle("Target Car",pilot);
  car.system.armor.left={value:40,max:40,metal:0,metalMax:0};
  game.actors.push(shooter,pilot,car,bystander);

  await command("setupPersonal",shooter,{preset:"antiAircraftMissile"});
  const launcher=shooter.items.at(-1);
  token(shooter,100,200,0);
  const carTok=token(car,400,200,0); // 3" away
  token(bystander,550,200,0); // 1.5" from car -> inside 2" burst
  canvas.scene=scene;

  // Against grounded car: 2d6 = 8 (4+4), range 3" -> 0, total 8 vs 11 -> MISS!
  fixedRoll(4);
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",bystander);
  const groundedMiss=await command("personalAttack",shooter,{itemId:launcher.id,targetUuid:carTok.uuid,side:"left"});
  assert.match(groundedMiss,/vs 11: miss/,"anti-aircraft launcher requires to-hit 11 against grounded targets");
  assert.equal(launcher.system.ammunition.value,0,"one-shot launcher is expended");
  await command("end");
  await assert.rejects(command("refillPersonal",shooter,{itemId:launcher.id}),/reusable personal weapon/);

  // Against airborne vehicle: 2d6 = 8 (4+4) vs 7 -> HIT, 4d6 @ 4 = 16 vehicle damage + 2" burst hits bystander!
  const shooter2=driver("AA Gunner 2");
  shooter2.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:0}],log:[]};
  game.actors.push(shooter2);
  await command("setupPersonal",shooter2,{preset:"antiAircraftMissile"});
  const launcher2=shooter2.items.at(-1);
  token(shooter2,100,300,0);
  await command("start");
  car.system.turnState={airborne:jumpTakeoff({speed:30,angle:30,at:{turn:1,phase:1}})};
  await command("pedestrianPace",shooter,{pace:"stationary"});
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shooter2);
  await command("finishPedestrianMove",bystander);
  const aerialHit=await command("personalAttack",shooter2,{itemId:launcher2.id,targetUuid:carTok.uuid,side:"left"});
  assert.match(aerialHit,/vs 7: hit/,"anti-aircraft launcher uses to-hit 7 against aerial targets");
  assert.match(aerialHit,/16 damage queued/,"4d6 @ 4 = 16 full vehicle damage");
  assert.match(aerialHit,/Burst:/,"launcher triggers 2-inch burst");
  await command("next");
  assert.equal(car.system.armor.left.value,40-16);
  assert.ok(bystander.system.health.value<3,"2-inch burst injures nearby bystander");
});

test("PFT enforces 5-inch range, lays adjacent smoke toward target, sets vehicle fire modifier 3/2, and halves pedestrian speed",async()=>{
  allow();
  const flamer=driver("Flamer"),pilot=driver("Pilot"),victim=driver("Victim");
  flamer.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:2}],log:[]};
  const car=vehicle("Target Car",pilot);
  game.actors.push(flamer,pilot,car,victim);

  await command("setupPersonal",flamer,{preset:"portableFlamethrower"});
  const pft=flamer.items.at(-1);
  token(flamer,100,200,0);
  const farCarTok=token(car,800,200,0); // 7" away (> 5" PFT max range)
  const nearPedTok=token(victim,400,200,0); // 3" away (within 5" range)
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",victim,{pace:"stationary"});
  await command("finishPedestrianMove",victim);

  // Phase 1: halved to 5 mph -> 1 square in phase 1, 0 squares in phase 2 (unhalved 12.5 mph moves every phase!)
  const paceReport=await command("pedestrianPace",flamer,{pace:"run",speed:12.5});
  assert.match(paceReport,/5 mph.*halved by portable flamethrower/);
  const step1=await command("movePedestrian",flamer,{dx:1,dy:0});
  assert.match(step1,/carrying a portable flamethrower halves pedestrian speed/);
  await command("next"); // phase 2: halved 5 mph gets 0 steps!
  await assert.rejects(command("movePedestrian",flamer,{dx:1,dy:0}),/halves pedestrian speed/);

  // 7" target exceeds PFT 5" range
  await assert.rejects(command("personalAttack",flamer,{itemId:pft.id,targetUuid:farCarTok.uuid,side:"left"}),/maximum range/);

  // 3" target hits, deals 1d6, and lays a standard smoke cloud toward target
  const drawingsBefore=scene.drawings.contents.length;
  fixedRoll(5);
  const fireReport=await command("personalAttack",flamer,{itemId:pft.id,targetUuid:nearPedTok.uuid});
  assert.match(fireReport,/hit/);
  assert.match(fireReport,/smoke cloud lies along the line of fire/);
  assert.equal(pft.system.ammunition.value,4);
  assert.equal(scene.drawings.contents.length,drawingsBefore+1,"PFT lays one standard smoke cloud");
  assert.equal(scene.drawings.contents.at(-1).flags["ballistic-asphalt"].hazard.kind,"smoke");

  // Also test PFT hitting a vehicle queues fireModifier 3 / burnDuration 2 even with 0 armor DP damage
  farCarTok.x=350;farCarTok.y=200; // 2.5" away
  for(let i=0;i<5;i++)await command("next"); // turn 2
  await command("pedestrianPace",flamer,{pace:"stationary"});
  await command("finishPedestrianMove",flamer);
  const carHit=await command("personalAttack",flamer,{itemId:pft.id,targetUuid:farCarTok.uuid,side:"left"});
  assert.match(carHit,/hit/);
  const pending=game.settings.get("ballistic-asphalt","encounter").pending;
  assert.equal(pending.at(-1).fireModifier,3);
  assert.equal(pending.at(-1).burnDuration,2);
  assert.equal(pending.at(-1).flamethrower,true);
});

test("PFT wearer-hit rolls 1-2 to strike 2 DP pack, and 1 on second die explodes fatally with random smoke cloud",async()=>{
  assert.deepEqual(pftInterception({amount:3,pftDP:2,strikeDie:3,explodeDie:1}),{hit:false,exploded:false,fatal:false,pftDamage:0,remainingPftDP:2,overflow:3});
  assert.deepEqual(pftInterception({amount:3,pftDP:2,strikeDie:2,explodeDie:2}),{hit:true,exploded:false,fatal:false,pftDamage:2,remainingPftDP:0,overflow:1});
  assert.deepEqual(pftInterception({amount:1,pftDP:2,strikeDie:1,explodeDie:1}),{hit:true,exploded:true,fatal:true,pftDamage:2,remainingPftDP:0,overflow:0});
  assert.deepEqual(pftInterception({amount:1,pftDP:2,strikeDie:1,explodeDie:1,hasFuel:false}),{hit:true,exploded:false,fatal:false,pftDamage:1,remainingPftDP:1,overflow:0});

  allow();
  const shooter=driver("Sniper"),flamer=driver("FuelPack");
  shooter.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:4}],log:[]};
  game.actors.push(shooter,flamer);
  await command("setupPersonal",shooter,{preset:"rifle"});
  const rifle=shooter.items.at(-1);
  await command("setupPersonal",flamer,{preset:"portableFlamethrower"});
  const pft=flamer.items.at(-1);

  token(shooter,100,200,0);
  const flamerTok=token(flamer,300,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",flamer,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",flamer);

  // Shooter hits FuelPack with rifle (3 damage); during phase end:
  // 1st die = 2 (PFT struck), 2nd die = 1 (PFT explodes!), 3rd die = 4 (1d6 -> 90 deg smoke cloud)
  fixedRoll(5);
  await command("personalAttack",shooter,{itemId:rifle.id,targetUuid:flamerTok.uuid});
  const rolls=[2,1,4];let idx=0;
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      const v=rolls[idx++]??3;
      this.total=v;this.dice=[{results:[{result:v,active:true}]}];return this;
    }
  };
  const drawingsBefore=scene.drawings.contents.length;
  const endReport=await command("next");
  assert.match(endReport,/explodes fatally/);
  assert.match(endReport,/Random smoke cloud placed at 90°/);
  assert.equal(pft.system.durability.value,0,"exploded PFT has 0 DP");
  assert.equal(pft.system.ammunition.value,0,"exploded PFT has 0 shots");
  assert.equal(flamer.system.medical.dead,true,"PFT explosion is instantly fatal");
  assert.ok(flamer.system.health.value<0);
  assert.equal(scene.drawings.contents.length,drawingsBefore+1,"explosion places a randomly aligned smoke cloud");
  assert.equal(scene.drawings.contents.at(-1).rotation,90);
});

test("outer-layer absorption prevents PFT explosion and smoke; empty PFT takes DP damage without exploding",async()=>{
  allow();
  const shooter=driver("Sniper2"),shielded=driver("ShieldedPft"),emptyCarrier=driver("EmptyPft");
  shooter.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:4}],log:[]};
  game.actors.push(shooter,shielded,emptyCarrier);
  await command("setupPersonal",shooter,{preset:"rifle"});
  const rifle=shooter.items.at(-1);

  // ShieldedPft wears a portable medical kit (3 GE worn? No, use armor? Actually riotShield + PFT = 8 GE > 6 GE;
  // use a carried armored battle vest (worn = 3 GE? 5+3=8 > 6); OR put riotShield with 8 GE? Wait: tripod gunshield or
  // body armor? Better: test via GM setup or worn backpack? Actually riotShield is 3 GE + PFT 5 GE = 8 GE; instead
  // test via a worn flak jacket (0 GE? Let's check!) or add riotShield directly to verify outer-layer absorption!
  await command("setupPersonal",shielded,{preset:"portableFlamethrower"});
  const pft1=shielded.items.at(-1);
  // Equip a riot shield directly (simulating front-arc interception before the PFT layer)
  await shielded.createEmbeddedDocuments("Item",[structuredClone(PERSONAL_PRESETS.riotShield)]);
  const shield=shielded.items.at(-1);
  // EmptyPft carries a PFT with 0 shots remaining
  await command("setupPersonal",emptyCarrier,{preset:"portableFlamethrower"});
  const pft2=emptyCarrier.items.at(-1);
  pft2.system.ammunition.value=0;

  token(shooter,200,200,0);
  const shieldedTok=token(shielded,200,250,0); // south of shooter, facing north (0) -> front arc!
  const emptyTok=token(emptyCarrier,350,200,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",shielded,{pace:"stationary"});
  await command("pedestrianPace",emptyCarrier,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shielded);
  await command("finishPedestrianMove",emptyCarrier);

  // Turn 1: hit ShieldedPft from the front (3 damage). Dice: riotShield=1 (absorbs all 3!), pft=1, pftExplode=1, pftHeading=3.
  // Because riotShield absorbed all 3 damage (overflow=0), PFT MUST NOT explode and NO smoke cloud is placed!
  fixedRoll(5);
  // Temporarily allow 8 GE loadout check on shooter (only shooter's load is checked when shooter fires!)
  await command("personalAttack",shooter,{itemId:rifle.id,targetUuid:shieldedTok.uuid});
  const rolls1=[1,1,1,3];let i1=0;
  globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=rolls1[i1++]??3;this.total=v;this.dice=[{results:[{result:v,active:true}]}];return this;}};
  const drawingsBefore=scene.drawings.contents.length;
  const r1=await command("next");
  assert.doesNotMatch(r1,/explodes fatally|Random smoke cloud/);
  assert.equal(shield.system.durability.value,7,"riot shield stopped rifle hit with 0 vehicular armor damage");
  assert.equal(pft1.system.durability.value,2,"PFT untouched when outer layer absorbs all damage");
  assert.equal(shielded.system.health.value,3,"wearer unharmed");
  assert.equal(scene.drawings.contents.length,drawingsBefore,"no smoke cloud placed when PFT did not explode");

  // Turn 2: hit EmptyPft (0 shots). Die: pft=1 (hits pack, absorbs 2 DP, 1 overflow -> wounded, NO explosion, NO smoke!).
  for(let i=0;i<4;i++)await command("next");
  await command("finishPedestrianMove",shooter);
  fixedRoll(5);
  await command("personalAttack",shooter,{itemId:rifle.id,targetUuid:emptyTok.uuid});
  const rolls2=[1];let i2=0;
  globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=rolls2[i2++]??1;this.total=v;this.dice=[{results:[{result:v,active:true}]}];return this;}};
  const r2=await command("next");
  assert.doesNotMatch(r2,/explodes fatally|Random smoke cloud/);
  assert.equal(pft2.system.durability.value,0,"empty PFT absorbed 2 DP");
  assert.equal(emptyCarrier.system.health.value,2,"wearer took 1 overflow damage and survived");
  assert.equal(scene.drawings.contents.length,drawingsBefore,"empty PFT produces no explosion smoke cloud");
});

test("Codex P2 regressions: direct-hit pedestrian keeps burst hit, vehicle burst centers on perimeter impact, and GM injurePerson lays PFT explosion smoke",async()=>{
  allow();
  const shooter=driver("AA Shooter"),targetPed=driver("DirectPed"),pilot=driver("BusPilot"),nearFront=driver("NearFront"),farRear=driver("FarRear"),gmFlamer=driver("GmFlamer");
  shooter.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:4}],log:[]};
  const car=vehicle("WideCar",pilot);
  car.system.armor.left={value:40,max:40,metal:0,metalMax:0};
  game.actors.push(shooter,targetPed,pilot,car,nearFront,farRear,gmFlamer);

  await command("setupPersonal",shooter,{preset:"antiAircraftMissile"});
  const aa1=shooter.items.at(-1);
  await command("setupPersonal",gmFlamer,{preset:"portableFlamethrower"});
  const gmPft=gmFlamer.items.at(-1);

  token(shooter,100,200,0);
  const directPedTok=token(targetPed,300,200,0);
  const gmFlamerTok=token(gmFlamer,100,500,0);
  canvas.scene=scene;
  await command("start");
  await command("pedestrianPace",targetPed,{pace:"stationary"});
  await command("pedestrianPace",gmFlamer,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",targetPed);
  await command("finishPedestrianMove",gmFlamer);

  // 1. Direct hit on pedestrian retains BOTH direct hit AND burst hit in state.pending
  fixedRoll(6);
  const pedShot=await command("personalAttack",shooter,{itemId:aa1.id,targetUuid:directPedTok.uuid});
  assert.match(pedShot,/Burst:/);
  const pendingPed=game.settings.get("ballistic-asphalt","encounter").pending.filter(h=>h.actorUuid===targetPed.uuid);
  assert.equal(pendingPed.length,2,"directly hit pedestrian receives both direct hit and burst hit");

  // 2. GM injurePerson command exploding a PFT places the random smoke cloud too
  const drawingsBefore=scene.drawings.contents.length;
  const gmRolls=[1,1,3];let gi=0;
  globalThis.Roll=class{constructor(f){this.formula=f;}async evaluate(){const v=gmRolls[gi++]??1;this.total=v;this.dice=[{results:[{result:v,active:true}]}];return this;}};
  const gmReport=await command("injurePerson",gmFlamer,{amount:1,kind:"ordinary"});
  assert.match(gmReport,/explodes fatally/);
  assert.match(gmReport,/Random smoke cloud placed at 60°/);
  assert.equal(gmPft.system.durability.value,0);
  assert.equal(scene.drawings.contents.length,drawingsBefore+1,"GM injurePerson places explosion smoke cloud");
  assert.equal(scene.drawings.contents.at(-1).rotation,60);

  // 3. Vehicle burst centers on perimeter impact point (not center)
  // Car at x=400 (center x=4.25", left edge x=4.0", right edge x=4.5"), shooter at x=100 (left side -> strikes left edge x=4.0").
  // NearFront at x=210 (center x=2.35", 1.65" from left edge <= 2" burst, 1.90" from center -> hit),
  // FarRear at x=615 (center x=6.40", 2.40" from left edge > 2" burst, whereas only 2.15" from center -> NOT hit!).
  await command("next"); // clear pending
  await command("end");
  const shooter2=driver("AA Perimeter");
  shooter2.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:4}],log:[]};
  game.actors.push(shooter2);
  await command("setupPersonal",shooter2,{preset:"antiAircraftMissile"});
  const aa2=shooter2.items.at(-1);
  token(shooter2,100,800,0);
  const carTok=token(car,400,800,0);
  token(nearFront,200,800,0); // 1.75" from left edge (inside 2" from perimeter, would be >2" from center x=4.25!)
  token(farRear,600,800,0);   // 2.25" from left edge (outside 2" from perimeter, would be <=2" from center x=4.25!)
  await command("start");
  await command("pedestrianPace",nearFront,{pace:"stationary"});
  await command("pedestrianPace",farRear,{pace:"stationary"});
  await command("finishPedestrianMove",shooter2);
  await command("finishPedestrianMove",nearFront);
  await command("finishPedestrianMove",farRear);
  fixedRoll(6);
  await command("personalAttack",shooter2,{itemId:aa2.id,targetUuid:carTok.uuid,side:"left"});
  const pendingVeh=game.settings.get("ballistic-asphalt","encounter").pending;
  assert.ok(pendingVeh.some(h=>h.actorUuid===nearFront.uuid),"pedestrian within 2 inches of struck perimeter is hit by burst");
  assert.ok(!pendingVeh.some(h=>h.actorUuid===farRear.uuid),"pedestrian past 2 inches from struck perimeter (even if within 2 inches of center) is not hit");
});
