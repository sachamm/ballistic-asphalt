// SPDX-License-Identifier: GPL-3.0-only
// Hollow-point ammunition and folding stock (Compendium, second edition, 1990, p. 46; issue #27).
// Numbers read from page image 047.png.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {HOLLOW_POINT_HAND_WEAPONS,hollowPointProfile,baseProfile} from "../module/rules/personal-rounds.mjs";
import {personalDamage,personalClip,personalLoad} from "../module/rules/personal-equipment.mjs";
import {vestSlot,storageMove} from "../module/rules/personal-storage.mjs";
import {FOLDING_STOCK_SOURCE,FOLDING_STOCK_COST,FOLDING_STOCK_PISTOLS,FOLDING_STOCK_LONG_ARMS,foldingStockClass,hasFoldingStock,foldingStockToHitModifier,planFoldingStockFit,planFoldingStockToggle,foldingStockSummary} from "../module/rules/folding-stock.mjs";
import {boxMagazineSpec} from "../module/rules/ammo-box.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("hollow-point presets cover the five printed weapons at double shot cost and page 46 source",()=>{
  assert.deepEqual([...HOLLOW_POINT_HAND_WEAPONS].sort(),["assaultRifle","heavyPistol","lightPistol","rifle","smg"]);
  for(const key of HOLLOW_POINT_HAND_WEAPONS) {
    const base=PERSONAL_PRESETS[key],preset=PERSONAL_PRESETS[hollowPointProfile(key)],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:46},key);
    assert.deepEqual([data.ammoCost,data.hollowPoint,data.personalProfile,baseProfile(data.personalProfile)],[base.system.ammoCost*2,true,hollowPointProfile(key),key],key);
    assert.equal(data.cost,base.system.cost,key);
    assert.equal(data.ge,base.system.ge,key);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>PERSONAL_PRESETS[key].system.hollowPoint).sort(),HOLLOW_POINT_HAND_WEAPONS.map(hollowPointProfile).sort());
  // Base profile preserves vest slots, clips, and bulk box clip specs.
  for(const key of ["lightPistol","heavyPistol"])assert.equal(vestSlot(PERSONAL_PRESETS[hollowPointProfile(key)]),"pistol",key);
  assert.equal(personalClip("rifleHollowPoint","standard").system.cost,50+20*2);
  assert.equal(personalClip("smgHollowPoint","extended").system.ge,2);
  assert.equal(boxMagazineSpec("assaultRifleHollowPoint","standard").weight,2.4);
});

test("hollow-point rounds add +1 damage to pedestrians and tires, not vehicle body armor",()=>{
  assert.equal(personalDamage(1,{target:"pedestrian",hollowPoint:true}),2);
  assert.equal(personalDamage(3,{target:"pedestrian",hollowPoint:true}),4);
  assert.equal(personalDamage(2,{target:"tire",hollowPoint:true}),3);
  assert.equal(personalDamage(4,{target:"vehicle",vehicleEffect:"half",hollowPoint:true}),2);
  assert.equal(personalDamage(4,{target:"vehicle",vehicleEffect:"full",hollowPoint:true}),4);
  assert.equal(personalDamage(4,{target:"vehicle",vehicleEffect:"none",hollowPoint:true}),0);
});

test("in play, hollow-point fire queues +1 damage on pedestrians and tires, and unchanged damage on vehicle armor",async()=>{
  allow();
  const shooter=driver("Shooter"),targetPed=driver("TargetPed"),carDriver=driver("CarDriver"),car=vehicle("Car",carDriver);
  shooter.system.onFoot=true;targetPed.system.onFoot=true;
  shooter.system.campaign={skills:[{key:"handgunner",level:3}],log:[]};
  game.actors.push(shooter,targetPed,carDriver,car);
  const sTok=token(shooter,0,0,0),pTok=token(targetPed,200,0,0),cTok=token(car,0,200,0);
  canvas.scene=scene;
  await command("setupPersonal",shooter,{preset:"lightPistolHollowPoint"});
  const pistol=shooter.items.at(-1);
  await command("setupPersonal",shooter,{preset:"smgHollowPoint"});
  const smg=shooter.items.at(-1);
  await command("start");
  // Force high to-hit roll (10) and damage roll (2 for SMG, 1 for light pistol).
  globalThis.Roll=class{constructor(formula){this.formula=formula;}async evaluate(){const fixed=/^\d+$/.test(this.formula)?Number(this.formula):this.formula==="2d6"?10:2;this.total=fixed;this.dice=/d/.test(this.formula)?[{results:[{result:this.formula==="2d6"?5:2,active:true}]}]:[];return this;}};
  await command("finishPedestrianMove",shooter);await command("finishPedestrianMove",targetPed);await command("skipMovement",car);
  const pedReport=String(await command("personalAttack",shooter,{itemId:pistol.id,targetUuid:pTok.uuid,targetType:"pedestrian"}));
  assert.match(pedReport,/2 damage queued/);
  // Next turn: phase 1 applies the 2 damage (knocking TargetPed from 3 to 1 HP, unconscious), then fire SMG hollow-point at a vehicle tire (roll 2 + 1 = 3).
  await command("next");
  assert.equal(targetPed.system.health.value,1,"2 damage applied to pedestrian (3 -> 1 HP)");
  for(let i=0;i<4;i++) {
    await command("finishPedestrianMove",shooter);await command("skipMovement",car);
    await command("next");
  }
  await command("finishPedestrianMove",shooter);await command("skipMovement",car);
  const tireReport=String(await command("personalAttack",shooter,{itemId:smg.id,targetUuid:cTok.uuid,targetType:"tire",tire:0}));
  assert.match(tireReport,/3 damage queued/);
  // Next turn: fire SMG hollow-point at vehicle body (half vehicleEffect: floor(2/2) = 1, no +1 bonus).
  for(let i=0;i<5;i++) {
    await command("next");
    if(i<4){await command("finishPedestrianMove",shooter);await command("skipMovement",car);}
  }
  await command("finishPedestrianMove",shooter);await command("skipMovement",car);
  const bodyReport=String(await command("personalAttack",shooter,{itemId:smg.id,targetUuid:cTok.uuid,targetType:"body"}));
  assert.match(bodyReport,/1 damage queued/);
});

test("folding stock rules: eligible classes, GE change, and to-hit modifiers",()=>{
  assert.deepEqual(FOLDING_STOCK_SOURCE,{publication:BOOK,page:46});
  assert.equal(FOLDING_STOCK_COST,10);
  const pistol={id:"p1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.heavyPistol.system)}};
  const rifle={id:"r1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.rifleHollowPoint.system)}};
  const bazooka={id:"b1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.bazooka.system)}};
  const derringer={id:"d1",type:"weapon",system:{...structuredClone(PERSONAL_PRESETS.derringer.system)}};
  assert.equal(foldingStockClass(pistol),"pistol");
  assert.equal(foldingStockClass(rifle),"longArm");
  assert.equal(foldingStockClass(bazooka),null);
  assert.equal(foldingStockClass(derringer),null);
  assert.ok(FOLDING_STOCK_PISTOLS.includes("gaussPistol"));
  assert.ok(FOLDING_STOCK_LONG_ARMS.includes("doubleShotgun"));
  assert.throws(()=>planFoldingStockFit(bazooka),/pistols, rifles, shotguns, gyrosluggers and submachine guns only/);
  // Pistol starts unfolded: +1 GE (1->2), +1 to hit.
  const fitPistol=planFoldingStockFit(pistol);
  assert.deepEqual([fitPistol.folded,fitPistol.ge,fitPistol.cost],[false,2,110]);
  pistol.system.foldingStock=true;pistol.system.stockFolded=fitPistol.folded;pistol.system.ge=fitPistol.ge;
  assert.equal(hasFoldingStock(pistol),true);
  assert.equal(foldingStockToHitModifier(pistol),1);
  assert.equal(foldingStockSummary(pistol),"Folding stock: unfolded (+1 to hit)");
  // Folding pistol: back to 1 GE, 0 to hit.
  const foldPistol=planFoldingStockToggle(pistol,true);
  assert.deepEqual([foldPistol.folded,foldPistol.ge,foldPistol.modifier],[true,1,0]);
  assert.throws(()=>planFoldingStockToggle(pistol,false),/already unfolded/);
  // Long arm starts folded: -1 GE (2->1), -1 to hit.
  const fitRifle=planFoldingStockFit(rifle);
  assert.deepEqual([fitRifle.folded,fitRifle.ge,fitRifle.cost],[true,1,130]);
  rifle.system.foldingStock=true;rifle.system.stockFolded=fitRifle.folded;rifle.system.ge=fitRifle.ge;
  assert.equal(foldingStockToHitModifier(rifle),-1);
  assert.equal(foldingStockSummary(rifle),"Folding stock: folded (-1 to hit)");
  // Unfolding rifle: back to 2 GE, 0 to hit.
  const unfoldRifle=planFoldingStockToggle(rifle,false);
  assert.deepEqual([unfoldRifle.folded,unfoldRifle.ge,unfoldRifle.modifier],[false,2,0]);
  // Battle vest refuses a pistol with an unfolded stock, accepts it once folded.
  const vest={id:"v1",type:"component",system:{...structuredClone(PERSONAL_PRESETS.vest.system),wearMode:"worn",ge:3}};
  assert.throws(()=>storageMove([vest,pistol],"p1","v1"),/Fold the pistol's stock/);
  pistol.system.stockFolded=true;pistol.system.ge=1;
  assert.doesNotThrow(()=>storageMove([vest,pistol],"p1","v1"));
});

test("folding stock commands: publication gating, buying, carrying limit, combat firing action and to-hit modifiers",async()=>{
  const p=driver("Gunfighter"),target=driver("Target");
  p.system.onFoot=true;target.system.onFoot=true;
  p.system.campaign={...p.system.campaign,fundsBase:100,ledger:{},ledgerVersion:1};
  game.actors.push(p,target);
  token(p,0,0,0);const tTok=token(target,200,0,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"heavyPistol"});
  const pistol=p.items.at(-1);
  await command("setupPersonal",p,{preset:"rifle"});
  const rifle=p.items.at(-1);
  // Disallowed without Compendium.
  await assert.rejects(command("setupFoldingStock",p,{itemId:pistol.id}),/does not allow/);
  allow();
  // Buy folding stock on pistol ($10): unfolded, 2 GE, +1 to hit.
  const buyReport=String(await command("buyFoldingStock",p,{itemId:pistol.id}));
  assert.match(buyReport,/folding stock fitted to Heavy pistol for \$10 \(unfolded, 2 GE\)/);
  assert.deepEqual([pistol.system.foldingStock,pistol.system.stockFolded,pistol.system.ge,pistol.system.cost,fundsBalance(p.system.campaign)],[true,false,2,110,90]);
  // Setup folding stock on rifle (free): folded, 1 GE, -1 to hit.
  await command("setupFoldingStock",p,{itemId:rifle.id});
  assert.deepEqual([rifle.system.foldingStock,rifle.system.stockFolded,rifle.system.ge],[true,true,1]);
  assert.equal(personalLoad(p.items.contents),3);
  // Toggle freely between encounters.
  await command("toggleFoldingStock",p,{itemId:rifle.id});
  assert.deepEqual([rifle.system.stockFolded,rifle.system.ge],[false,2]);
  await command("toggleFoldingStock",p,{itemId:rifle.id});
  assert.deepEqual([rifle.system.stockFolded,rifle.system.ge],[true,1]);
  // Carrying limit blocks unfolding if at 6 GE.
  await command("setupPersonal",p,{preset:"grenadeLauncher"});
  await command("setupPersonal",p,{preset:"smokeGrenade"});
  assert.equal(personalLoad(p.items.contents),6);
  await assert.rejects(command("toggleFoldingStock",p,{itemId:rifle.id}),/exceeds the 6-GE carrying limit/);
  // Remove the smoke grenade so unfolding fits (5 GE).
  await command("removePersonal",p,{itemId:p.items.at(-1).id});
  // Start encounter: firing folded rifle includes foldingStock: -1; firing unfolded pistol includes foldingStock: 1.
  await command("start");
  await assert.rejects(command("setupFoldingStock",p,{itemId:pistol.id}),/between encounters/);
  await command("finishPedestrianMove",p);await command("finishPedestrianMove",target);
  const foldedShot=String(await command("personalAttack",p,{itemId:rifle.id,targetUuid:tTok.uuid,targetType:"pedestrian"}));
  assert.match(foldedShot,/"foldingStock":-1/);
  // Already used firing action this turn: cannot toggle folding stock.
  await assert.rejects(command("toggleFoldingStock",p,{itemId:rifle.id}),/already used this turn's firing action/);
  // Next turn: unfold rifle as firing action (spends lastFired), then cannot fire same turn.
  for(let i=0;i<5;i++) {
    await command("next");
    if(i<4){await command("finishPedestrianMove",p);await command("finishPedestrianMove",target);}
  }
  await command("finishPedestrianMove",p);await command("finishPedestrianMove",target);
  const toggleReport=String(await command("toggleFoldingStock",p,{itemId:rifle.id}));
  assert.match(toggleReport,/Rifle stock unfolded \(2 GE\); firing action spent/);
  assert.deepEqual([rifle.system.stockFolded,rifle.system.ge],[false,2]);
  await assert.rejects(command("personalAttack",p,{itemId:rifle.id,targetUuid:tTok.uuid,targetType:"pedestrian"}),/already fired this turn/);
  // Next turn: fire unfolded pistol -> foldingStock: +1.
  for(let i=0;i<5;i++) {
    await command("next");
    if(i<4){await command("finishPedestrianMove",p);await command("finishPedestrianMove",target);}
  }
  await command("finishPedestrianMove",p);await command("finishPedestrianMove",target);
  const pistolShot=String(await command("personalAttack",p,{itemId:pistol.id,targetUuid:tTok.uuid,targetType:"pedestrian"}));
  assert.match(pistolShot,/"foldingStock":1/);
  // Template & sheet wiring checks.
  const template=readFileSync(new URL("../templates/record-sheet.hbs",import.meta.url),"utf8"),sheet=readFileSync(new URL("../module/sheets/record-sheet.mjs",import.meta.url),"utf8");
  for(const part of ["data-folding-stock",'data-action="toggleFoldingStock"','data-action="setupFoldingStock"','data-action="buyFoldingStock"'])assert.equal(template.includes(part),true,part);
  assert.match(sheet,/toggleFoldingStock: function/);
});
