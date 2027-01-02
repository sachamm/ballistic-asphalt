// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 47-48: gyrosluggers (GS1/GS2),
// seven rocket shell types, and under-rifle launchers (URGL/URGS) (#27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {GYRO_SHELLS,gyroFlareDamage,planGyroLoad} from "../module/rules/gyrosluggers.mjs";
import {personalLoad} from "../module/rules/personal-equipment.mjs";
import {foldingStockClass} from "../module/rules/folding-stock.mjs";
import {canFitLaserScope} from "../module/rules/laser-scope.mjs";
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

test("presets carry printed Compendium pp. 47-48 stats, gating, folding stock & laser scope eligibility",async()=>{
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.gyroslugger1),{publication:BOOK,page:47});
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.gyroslugger2),{publication:BOOK,page:47});
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.underRifleGrenadeLauncher),{publication:BOOK,page:47});
  assert.deepEqual(sourceOf(PERSONAL_PRESETS.underRifleGyroslugger),{publication:BOOK,page:47});
  assert.deepEqual([PERSONAL_PRESETS.gyroslugger1.system.cost,PERSONAL_PRESETS.gyroslugger1.system.ge,PERSONAL_PRESETS.gyroslugger1.system.toHit,PERSONAL_PRESETS.gyroslugger1.system.ammunition.max],[1200,2,8,1]);
  assert.deepEqual([PERSONAL_PRESETS.gyroslugger2.system.cost,PERSONAL_PRESETS.gyroslugger2.system.ge,PERSONAL_PRESETS.gyroslugger2.system.toHit,PERSONAL_PRESETS.gyroslugger2.system.ammunition.max],[1500,3,8,2]);
  assert.deepEqual([PERSONAL_PRESETS.underRifleGrenadeLauncher.system.cost,PERSONAL_PRESETS.underRifleGrenadeLauncher.system.ge,PERSONAL_PRESETS.underRifleGrenadeLauncher.system.toHit,PERSONAL_PRESETS.underRifleGrenadeLauncher.system.ammunition.max],[200,1,7,1]);
  assert.deepEqual([PERSONAL_PRESETS.underRifleGyroslugger.system.cost,PERSONAL_PRESETS.underRifleGyroslugger.system.ge,PERSONAL_PRESETS.underRifleGyroslugger.system.toHit,PERSONAL_PRESETS.underRifleGyroslugger.system.ammunition.max],[1200,1,8,1]);

  assert.equal(foldingStockClass(PERSONAL_PRESETS.gyroslugger1),"longArm");
  assert.equal(foldingStockClass(PERSONAL_PRESETS.gyroslugger2),"longArm");
  assert.equal(canFitLaserScope(PERSONAL_PRESETS.gyroslugger1),true);
  assert.equal(canFitLaserScope(PERSONAL_PRESETS.underRifleGyroslugger),true);
  assert.equal(canFitLaserScope(PERSONAL_PRESETS.underRifleGrenadeLauncher),true);

  // Shell pricing & half-die flare rounding
  assert.deepEqual(Object.fromEntries(Object.entries(GYRO_SHELLS).map(([k,v])=>[k,v.cost])),{standard:100,ap:150,hesh:250,incendiary:300,flare:50,smoke:50,paint:100});
  assert.deepEqual([1,2,3,4,5,6].map(gyroFlareDamage),[1,1,2,2,3,3]);

  const shooter=driver("Shooter");game.actors.push(shooter);
  await assert.rejects(command("setupPersonal",shooter,{preset:"gyroslugger1"}),/which this world does not allow/);
  await assert.rejects(command("setupPersonal",shooter,{preset:"underRifleGrenadeLauncher"}),/which this world does not allow/);
});

test("under-rifle attachment adds GE to host, coexists with bayonet, enforces rifle exclusion and allows GS+URGS paired fire",async()=>{
  allow();
  const trooper=driver("Trooper"),pilot=driver("Pilot");
  trooper.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:3}],log:[]};
  const car=vehicle("Target Van",pilot);
  car.system.armor.front={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.left={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.right={value:40,max:40,metal:0,metalMax:0};
  car.system.armor.rear={value:40,max:40,metal:0,metalMax:0};
  game.actors.push(trooper,pilot,car);

  // Rifle (2 GE) + bayonet (0 GE attached) + URGL (1 GE attached) = 3 GE total
  await command("setupPersonal",trooper,{preset:"rifle"});
  const rifle=trooper.items.at(-1);
  await command("setupPersonal",trooper,{preset:"blade"});
  const blade=trooper.items.at(-1);
  await command("setupPersonal",trooper,{preset:"underRifleGrenadeLauncher"});
  const urgl=trooper.items.at(-1);
  await command("attachBayonet",trooper,{itemId:blade.id,rifleId:rifle.id});
  await command("attachUnderRifle",trooper,{itemId:urgl.id,hostId:rifle.id});
  assert.equal(personalLoad(trooper.items.contents),3,"bayonet adds 0 GE while attached URGL adds +1 GE");

  // Cannot attach URGL to a pistol
  await command("setupPersonal",trooper,{preset:"heavyPistol"});
  const pistol=trooper.items.at(-1);
  await command("attachUnderRifle",trooper,{itemId:urgl.id,hostId:""});
  await assert.rejects(command("attachUnderRifle",trooper,{itemId:urgl.id,hostId:pistol.id}),/available rifle or rocket-shell pistol/);

  // Attach URGL back to rifle, load 1 grenade, confirm firing rifle blocks URGL in same turn
  await command("attachUnderRifle",trooper,{itemId:urgl.id,hostId:rifle.id});
  await command("loadPersonalGrenadeLauncher",trooper,{itemId:urgl.id,paid:false,rounds:["smoke"]});
  token(trooper,200,200,0);
  const carTok=token(car,450,200,0);
  canvas.scene=scene;
  fixedRoll(5);
  await command("start");
  await command("finishPedestrianMove",trooper);
  await command("personalAttack",trooper,{itemId:rifle.id,targetUuid:carTok.uuid});
  await assert.rejects(command("firePersonalGrenadeLauncher",trooper,{itemId:urgl.id,x:4,y:2}),/already used this turn's firing action/);

  // Now test GS1 + attached URGS paired fire exception (p. 48 note d)
  await command("end");
  const trooper2=driver("Rocketeer");
  trooper2.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:3}],log:[]};
  game.actors.push(trooper2);
  await command("setupPersonal",trooper2,{preset:"gyroslugger1"});
  const gs1=trooper2.items.at(-1);
  await command("setupPersonal",trooper2,{preset:"underRifleGyroslugger"});
  const urgs=trooper2.items.at(-1);
  await command("attachUnderRifle",trooper2,{itemId:urgs.id,hostId:gs1.id});
  assert.equal(personalLoad(trooper2.items.contents),3,"GS1 (2 GE) + attached URGS (1 GE) = 3 GE");
  await command("loadGyroslugger",trooper2,{itemId:gs1.id,paid:false,shells:["ap"]});
  await command("loadGyroslugger",trooper2,{itemId:urgs.id,paid:false,shells:["ap"]});
  token(trooper2,200,300,0);

  await command("start");
  await command("pedestrianPace",trooper,{pace:"stationary"});
  await command("finishPedestrianMove",trooper);
  await command("finishPedestrianMove",trooper2);
  // Both GS1 and its attached URGS fire in the same turn!
  const shot1=await command("fireGyroslugger",trooper2,{itemId:gs1.id,targetUuid:carTok.uuid,side:"left"});
  const shot2=await command("fireGyroslugger",trooper2,{itemId:urgs.id,targetUuid:carTok.uuid,side:"left"});
  assert.match(shot1,/hit/);
  assert.match(shot2,/hit/);
  assert.equal(gs1.system.ammunition.value,0);
  assert.equal(urgs.system.ammunition.value,0);
  // Phase end applies both AP hits (each 2d6+2 @ 5 = 12, total 24 damage to left armor: 40 -> 16)
  await command("next");
  assert.equal(car.system.armor.left.value,40-24);
});

test("all 7 gyroslugger shell types resolve their printed rules and break-open reload takes 1 s per shell",async()=>{
  allow();
  const gunner=driver("Gunner"),pilot=driver("Pilot"),bystander=driver("Bystander");
  gunner.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:3}],log:[]};
  const car=vehicle("Metal Car",pilot);
  car.system.armor.front={value:20,max:20,metal:5,metalMax:5};
  car.system.armor.left={value:20,max:20,metal:5,metalMax:5};
  car.system.armor.right={value:20,max:20,metal:5,metalMax:5};
  car.system.armor.rear={value:20,max:20,metal:5,metalMax:5};
  game.actors.push(gunner,pilot,bystander,car);

  await command("setupPersonal",gunner,{preset:"gyroslugger2"});
  const gs2=gunner.items.at(-1);
  // Paid loading charges exact shell cost ($250 HESH + $100 Standard = $350)
  const loadReport=await command("loadGyroslugger",gunner,{itemId:gs2.id,paid:true,shells:["hesh","standard"]});
  assert.match(loadReport,/\$350 paid/);
  assert.deepEqual(gs2.system.rounds,["hesh","standard"]);

  // Buy two 1/2-GE spare shells (incendiary $300 + paint $100) -> 3 + 0.5 + 0.5 = 4 GE
  await command("buyGyroShell",gunner,{shellType:"incendiary"});
  const spareInc=gunner.items.at(-1);
  await command("buyGyroShell",gunner,{shellType:"paint"});
  const sparePaint=gunner.items.at(-1);
  assert.equal(personalLoad(gunner.items.contents),4);

  token(gunner,100,200,0);
  const carTok=token(car,400,200,0);
  token(bystander,460,200,0); // within 1" of car for burst check
  canvas.scene=scene;
  fixedRoll(4); // HESH rolls [4, 4]: metalLossFrom=4 removes 2 points of metal armor (5 -> 3) AND hits plastic!
  await command("start");
  await command("pedestrianPace",bystander,{pace:"stationary"});
  await command("finishPedestrianMove",gunner);
  await command("finishPedestrianMove",bystander);

  // Turn 1: fire HESH shell (2d6 @ 4 = 8; two 4s strip 2 metal armor -> 3 metal left!)
  await command("fireGyroslugger",gunner,{itemId:gs2.id,targetUuid:carTok.uuid,side:"left"});
  for(let i=0;i<10;i++)await command("next");
  assert.equal(car.system.armor.left.metal,3,"HESH strips metal armor on 4s (5 -> 3)");
  assert.equal(bystander.system.health.value,3,"HESH has no burst effect");

  // Turn 2: fire Standard shell (2d6 @ 4 = 8 + 1" burst to bystander!)
  await command("finishPedestrianMove",gunner);
  await command("fireGyroslugger",gunner,{itemId:gs2.id,targetUuid:carTok.uuid,side:"left"});
  for(let i=0;i<10;i++)await command("next");
  assert.ok(bystander.system.health.value<3,"Standard shell burst hits nearby bystander");

  // Turn 3: break-open reload inserting BOTH spare shells takes 10 phases (2 seconds)
  await command("finishPedestrianMove",gunner);
  const reloading=await command("reloadGyroslugger",gunner,{itemId:gs2.id,shellIds:[spareInc.id,sparePaint.id]});
  assert.match(reloading,/completes in 10 phases/);
  for(let i=0;i<9;i++)await command("next");
  assert.equal(gs2.system.ammunition.value,0,"still reloading after 9 phases");
  await command("next");
  assert.deepEqual(gs2.system.rounds,["incendiary","paint"],"both shells loaded after 10 phases");
  assert.equal(gunner.items.get(spareInc.id),undefined,"spare shells consumed");
  assert.equal(gunner.items.get(sparePaint.id),undefined);

  // Turn 5: fire Incendiary (fireMod 2 / burn 1), then next turn fire Paint shell at car (paint coating + cloud)
  await command("finishPedestrianMove",gunner);
  const incReport=await command("fireGyroslugger",gunner,{itemId:gs2.id,targetUuid:carTok.uuid,side:"left"});
  assert.match(incReport,/Incendiary shell/);
  for(let i=0;i<10;i++)await command("next");

  await command("finishPedestrianMove",gunner);
  const paintReport=await command("fireGyroslugger",gunner,{itemId:gs2.id,targetUuid:carTok.uuid,side:"left"});
  assert.match(paintReport,/coated Metal Car with paint/);
  assert.match(paintReport,/1" x 1" paint cloud placed/);
});

test("smoke preset distance cloud and flare light shells work cleanly",async()=>{
  allow();
  const scout=driver("Lookout");
  game.actors.push(scout);
  await command("setupPersonal",scout,{preset:"gyroslugger2"});
  const gs2=scout.items.at(-1);
  await command("loadGyroslugger",scout,{itemId:gs2.id,paid:false,shells:["smoke","flare"]});
  token(scout,200,200,0);
  canvas.scene=scene;
  await command("start");
  await command("finishPedestrianMove",scout);

  // Preset-distance smoke cloud (no roll)
  const smokeReport=await command("fireGyroslugger",scout,{itemId:gs2.id,ground:true,preset:true,x:5,y:2});
  assert.match(smokeReport,/preset distance burst; 1" x 1" smoke cloud placed/);

  // Next turn: flare shell fired for light (20" radius within 15")
  for(let i=0;i<10;i++)await command("next");
  await command("finishPedestrianMove",scout);
  const flareReport=await command("fireGyroslugger",scout,{itemId:gs2.id,mode:"light",x:6,y:2});
  assert.match(flareReport,/flare shell fired for light.*lights 20" radius/);
});

test("detached UR weapons cannot fire, attached URGL fires cleanly, packing host with UR is refused, and refill/gating guards hold",async()=>{
  const shooter=driver("GuardTest");
  game.actors.push(shooter);
  // Spare shells require the Compendium publication setting
  await assert.rejects(command("setupGyroShell",shooter,{shellType:"standard"}),/which this world does not allow/);

  allow();
  await command("setupPersonal",shooter,{preset:"rifle"});
  const rifle=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"underRifleGrenadeLauncher"});
  const urgl=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"underRifleGyroslugger"});
  const urgs=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"backpack",initialMode:"worn"});
  const pack=shooter.items.at(-1);

  await command("loadPersonalGrenadeLauncher",shooter,{itemId:urgl.id,paid:false,rounds:["smoke"]});
  await command("loadGyroslugger",shooter,{itemId:urgs.id,paid:false,shells:["standard"]});

  // Generic refillPersonal refuses gyrosluggers
  await assert.rejects(command("refillPersonal",shooter,{itemId:urgs.id}),/rocket-shell loading action/);

  // Packing a host while an under-rifle weapon is attached is refused; a second UR on the same host is also refused
  await command("attachUnderRifle",shooter,{itemId:urgl.id,hostId:rifle.id});
  await assert.rejects(command("attachUnderRifle",shooter,{itemId:urgs.id,hostId:rifle.id}),/at most one under-rifle weapon/);
  await assert.rejects(command("movePersonalStorage",shooter,{itemId:rifle.id,containerId:pack.id,mode:"store"}),/Detach the under-rifle weapon/);
  await command("attachUnderRifle",shooter,{itemId:urgl.id,hostId:""});

  // Detached URGS and URGL both refuse to fire during an encounter
  const target=driver("TargetPed");
  game.actors.push(target);
  token(shooter,200,200,0);
  const targetTok=token(target,400,200,0);
  canvas.scene=scene;
  fixedRoll(5);
  await command("start");
  await command("pedestrianPace",target,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",target);
  await assert.rejects(command("fireGyroslugger",shooter,{itemId:urgs.id,targetUuid:targetTok.uuid}),/Attach this under-rifle weapon to a rifle or rocket-shell pistol first/);
  await assert.rejects(command("firePersonalGrenadeLauncher",shooter,{itemId:urgl.id,x:4,y:2}),/Attach this under-rifle weapon to a rifle or rocket-shell pistol first/);

  // Attach URGL to rifle between encounters and verify it fires cleanly (to-hit 7, 1 round)
  await command("end");
  await command("attachUnderRifle",shooter,{itemId:urgl.id,hostId:rifle.id});
  await command("start");
  await command("pedestrianPace",target,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",target);
  const launchReport=await command("firePersonalGrenadeLauncher",shooter,{itemId:urgl.id,x:4,y:2});
  assert.match(launchReport,/launched smoke grenade.*to hit 7/);
  assert.equal(urgl.system.ammunition.value,0);
  for(let i=0;i<10;i++)await command("next");

  // Invalid paired fire: URGL attached to a GS1 cannot fire in the same turn as GS1
  await command("end");
  const trooper=driver("PairedCheck");
  game.actors.push(trooper);
  await command("setupPersonal",trooper,{preset:"gyroslugger1"});
  const gs1=trooper.items.at(-1);
  await command("setupPersonal",trooper,{preset:"underRifleGrenadeLauncher"});
  const gsUrgl=trooper.items.at(-1);
  await command("attachUnderRifle",trooper,{itemId:gsUrgl.id,hostId:gs1.id});
  await command("loadGyroslugger",trooper,{itemId:gs1.id,paid:false,shells:["standard"]});
  await command("loadPersonalGrenadeLauncher",trooper,{itemId:gsUrgl.id,paid:false,rounds:["smoke"]});
  token(trooper,200,300,0);
  await command("start");
  await command("pedestrianPace",shooter,{pace:"stationary"});
  await command("pedestrianPace",target,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",target);
  await command("finishPedestrianMove",trooper);
  // Mismatched fire modes (flare light or ground cloud when next shell is standard) are refused and spend nothing
  await assert.rejects(command("fireGyroslugger",trooper,{itemId:gs1.id,mode:"light",x:4,y:2,targetUuid:targetTok.uuid}),/not a flare/);
  await assert.rejects(command("fireGyroslugger",trooper,{itemId:gs1.id,ground:true,x:4,y:2,targetUuid:targetTok.uuid}),/not smoke or paint/);
  assert.equal(gs1.system.ammunition.value,1,"refused mode mismatch spends no shell");
  await command("fireGyroslugger",trooper,{itemId:gs1.id,targetUuid:targetTok.uuid});
  await assert.rejects(command("firePersonalGrenadeLauncher",trooper,{itemId:gsUrgl.id,x:4,y:2}),/already used this turn's firing action/);
});

test("direct fire enforces pedestrian eligibility, hidden facings, point-blank roll, front riot shield, sustained reset, cloud commit order, and UR-before-bayonet order",async()=>{
  allow();
  const shooter=driver("Marksman"),shieldPed=driver("Shielded"),seatedPilot=driver("SeatedPilot");
  shooter.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:0}],log:[]};
  const car=vehicle("Armored Car",seatedPilot);
  seatedPilot.system.onFoot=false;
  seatedPilot.system.seatedVehicle=car.uuid;
  game.actors.push(shooter,shieldPed,seatedPilot,car);

  // 1. UR attached BEFORE bayonet on the same rifle must still allow attaching the bayonet!
  await command("setupPersonal",shooter,{preset:"rifle"});
  const rifle=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"underRifleGrenadeLauncher"});
  const urgl=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"blade"});
  const blade=shooter.items.at(-1);
  await command("attachUnderRifle",shooter,{itemId:urgl.id,hostId:rifle.id});
  await command("attachBayonet",shooter,{itemId:blade.id,rifleId:rifle.id});
  assert.equal(blade.system.attachedTo,rifle.id,"bayonet attaches even after URGL is already attached");
  await command("attachBayonet",shooter,{itemId:blade.id,rifleId:""});
  await command("attachUnderRifle",shooter,{itemId:urgl.id,hostId:""});
  await command("removePersonal",shooter,{itemId:blade.id});
  await command("removePersonal",shooter,{itemId:urgl.id});
  await command("removePersonal",shooter,{itemId:rifle.id});

  // Equip GS2 + riot shield on Shielded pedestrian
  await command("setupPersonal",shooter,{preset:"gyroslugger2"});
  const gs2=shooter.items.at(-1);
  await command("loadGyroslugger",shooter,{itemId:gs2.id,paid:false,shells:["ap","smoke"]});
  await command("setupPersonal",shieldPed,{preset:"riotShield"});
  const shield=shieldPed.items.at(-1);

  token(shooter,200,200,0);
  // Place Shielded pedestrian within 1" (50 px = 0.5" south) facing north (rotation 0) toward shooter
  const pedTok=token(shieldPed,200,250,0);
  const seatedTok=token(seatedPilot,260,240,0);
  const carTok=token(car,450,200,0); // car facing north: shooter at x=200 is on car's left, right is hidden
  canvas.scene=scene;

  await command("start");
  await command("pedestrianPace",shieldPed,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shieldPed);

  // 2. Seated character token is rejected as a pedestrian target
  await assert.rejects(command("fireGyroslugger",shooter,{itemId:gs2.id,targetUuid:seatedTok.uuid}),/on-foot encounter participant/);

  // 3. Hidden armor facing (right side of car facing north from shooter on left) is rejected
  await assert.rejects(command("fireGyroslugger",shooter,{itemId:gs2.id,targetUuid:carTok.uuid,side:"right"}),/armor facing is hidden/);

  // 4. Stationary pedestrian within 1" does NOT auto-hit (roll 2d6 = 2 misses to-hit 8!)
  fixedRoll(1);
  const missClose=await command("fireGyroslugger",shooter,{itemId:gs2.id,targetUuid:pedTok.uuid});
  assert.match(missClose,/2d6 2.*miss/,"close pedestrian still requires attack roll");

  // 5. Commit shot BEFORE creating direct-hit cloud (smoke shell)
  const beforeDrawings=scene.drawings.contents.length;
  const origUpdate=shooter.update.bind(shooter);
  shooter.update=async()=>undefined; // simulate cancelled actor update
  fixedRoll(6);
  for(let i=0;i<5;i++)await command("next");
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shieldPed);
  await assert.rejects(command("fireGyroslugger",shooter,{itemId:gs2.id,targetUuid:carTok.uuid,side:"left"}),/could not be saved|not confirmed|cancelled/i);
  assert.equal(scene.drawings.contents.length,beforeDrawings,"failed actor save creates no free cloud drawing");
  shooter.update=origUpdate;

  // 6. Sustained fire resets after a skipped turn + front-arc riot shield intercepts gyroslugger hit
  const shooter2=driver("Marksman2");
  shooter2.system.campaign={general:0,fundsBase:5000,ledger:{},ledgerVersion:1,prestige:0,months:0,skillPoints:[],skills:[{key:"handgunner",level:0}],log:[]};
  game.actors.push(shooter2);
  await command("end");
  await command("setupPersonal",shooter2,{preset:"gyroslugger2"});
  const gs2b=shooter2.items.at(-1);
  await command("loadGyroslugger",shooter2,{itemId:gs2b.id,paid:false,shells:["ap","ap"]});
  token(shooter2,200,200,0);
  await command("start");
  await command("pedestrianPace",shooter,{pace:"stationary"});
  await command("pedestrianPace",shieldPed,{pace:"stationary"});
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shooter2);
  await command("finishPedestrianMove",shieldPed);
  // Roll 5 on attack (2d6=10, hits), 2 on damage (2d6+2=6), 2 on riot shield intercept (1d6=2 <= 4 -> intercepted!)
  let call=0;
  globalThis.Roll=class{
    constructor(formula){this.formula=formula;}
    async evaluate(){
      call++;
      const m=/^(\d+)d(\d+)([+-]\d+)?$/.exec(this.formula);
      const count=m?Number(m[1]):1,mod=Number(m?.[3]??0);
      const dieVal=call===1?5:call===2?2:2;
      const values=Array(count).fill(dieVal);
      this.total=values.reduce((a,b)=>a+b,0)+mod;
      this.dice=[{results:values.map(result=>({result,active:true}))}];
      return this;
    }
  };
  await command("fireGyroslugger",shooter2,{itemId:gs2b.id,targetUuid:pedTok.uuid});
  await command("next"); // phase end resolves queued hit against Shielded
  assert.ok(shield.system.durability.value<7,"front gyroslugger hit is intercepted by riot shield (fromFront preserved)");
  assert.equal(shieldPed.system.health.value,3,"pedestrian unharmed when riot shield intercepts");

  // Skip turn 2 without firing, then fire on turn 3 -> sustained must reset to 0 (then become 1)
  for(let i=0;i<9;i++)await command("next"); // advance to turn 3
  await command("finishPedestrianMove",shooter);
  await command("finishPedestrianMove",shooter2);
  await command("finishPedestrianMove",shieldPed);
  fixedRoll(5);
  await command("fireGyroslugger",shooter2,{itemId:gs2b.id,targetUuid:pedTok.uuid});
  assert.equal(gs2b.system.sustained,1,"sustained fire reset after skipping turn 2 (0 -> 1, not 2)");
});
