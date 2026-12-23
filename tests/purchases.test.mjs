// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {
  accessoryDesignKey,
  accessoryPlan,
  armorPlan,
  armorPurchaseQuote,
  assertOriginalProfile,
  createPaidModificationStock,
  installationProcedure,
  originalVehicleProfile,
  partPurchaseQuote,
  resolvePaidModificationInstall,
  tireSpecKey,
  weaponPlan,
  weaponPurchaseQuote
} from "../module/rules/purchases.mjs";
import {CYCLE_ACCESSORIES,PRESETS} from "../module/data/equipment.mjs";

const midsizeDesign=(overrides={})=>({
  body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",
  tire:"resistant",armorType:"plastic",wheels:4,
  steelbelt:false,radial:false,offroad:false,tireFireproof:false,reversed:false,sidecar:"",
  ...overrides
});

const sampleArmor=()=>({
  front:{value:20,max:20,metal:0,metalMax:0},
  rear:{value:15,max:15,metal:0,metalMax:0},
  left:{value:15,max:15,metal:0,metalMax:0},
  right:{value:15,max:15,metal:0,metalMax:0},
  top:{value:10,max:10,metal:0,metalMax:0},
  underbody:{value:10,max:10,metal:0,metalMax:0}
});

test("retrofit quotes distinguish original slots, extra weapons and changed mounts",()=>{
  const gun=structuredClone(PRESETS.gun);gun.system.mount="front";
  const plan=weaponPlan([gun]);
  assert.deepEqual(weaponPurchaseQuote(gun,plan,[]),{base:1000,ammunition:500,surcharge:0,originalMatch:true,total:1500});
  assert.deepEqual(weaponPurchaseQuote(gun,plan,[gun]),{base:1000,ammunition:500,surcharge:100,originalMatch:false,total:1600});
  const side=structuredClone(gun);side.system.mount="left";assert.equal(weaponPurchaseQuote(side,plan,[]).total,1600);
  const renamed=structuredClone(gun);renamed.name="Original custom gun label";assert.equal(weaponPurchaseQuote(renamed,plan,[]).surcharge,0);
});

test("grouped original weapons retain slot counts while cargo spares do not create slots",()=>{
  const rocket=structuredClone(PRESETS.miniRocket);rocket.system.quantity=3;
  const cargo=structuredClone(PRESETS.gun);cargo.system.location="cargo";
  const plan=weaponPlan([rocket,cargo],{legacy:true});assert.equal(plan.origin,"legacy-current");assert.equal(plan.slots.length,1);assert.equal(plan.slots[0].count,3);
  const single=structuredClone(PRESETS.miniRocket);assert.equal(weaponPurchaseQuote(single,plan,[]).total,50);assert.equal(weaponPurchaseQuote(single,plan,[rocket]).total,55);
  assert.throws(()=>weaponPurchaseQuote(rocket,plan,[]),/one separately/);
});

test("original vehicle profile locks body, chassis and suspension and records armor and accessory slots",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const spoiler=structuredClone(PRESETS.spoiler);
  const cargoSpoiler=structuredClone(PRESETS.spoiler);cargoSpoiler.system.location="cargo";
  const profile=originalVehicleProfile({design,armor,items:[spoiler,cargoSpoiler]});
  assert.equal(profile.origin,"first-build");
  assert.equal(profile.construction.body,"midsize");
  assert.equal(profile.armor.facings.front.plastic,20);
  assert.equal(profile.accessories.slots.length,1);
  assert.equal(profile.accessories.slots[0].count,1);
  assert.doesNotThrow(()=>assertOriginalProfile(design,profile));
  assert.throws(()=>assertOriginalProfile({...design,chassis:"heavy"},profile),/original chassis and suspension/);
  assert.throws(()=>assertOriginalProfile({...design,suspension:"offroad"},profile),/original chassis and suspension/);
  assert.throws(()=>assertOriginalProfile({...design,body:"sedan"},profile),/original vehicle body/);
  assert.throws(()=>armorPlan(midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2}),{front:10,left:5}),/front and rear armor/);
});

test("armor modification quotes split original-slot restoration from retrofit surcharge and handle materials",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // Restoring 5 stripped points back up to original 20 incurs no retrofit surcharge.
  const restore=armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:15,originalProfile:profile});
  assert.deepEqual(
    {base:restore.base,surcharge:restore.surcharge,total:restore.total,originalMatch:restore.originalMatch,originalSlotPoints:restore.originalSlotPoints,retrofitPoints:restore.retrofitPoints,weight:restore.weight,difficulty:restore.difficulty,batchSize:restore.batchSize,minimumAttempts:restore.minimumAttempts},
    {base:80,surcharge:0,total:80,originalMatch:true,originalSlotPoints:5,retrofitPoints:0,weight:40,difficulty:"medium",batchSize:3,minimumAttempts:2}
  );
  // Adding 5 points from 18 to 23 splits 2 original-slot points (0%) and 3 retrofit points (10%).
  const split=armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:18,originalProfile:profile});
  assert.equal(split.originalSlotPoints,2);assert.equal(split.retrofitPoints,3);assert.equal(split.originalMatch,false);
  assert.equal(split.base,80);assert.equal(split.surcharge,4.8);assert.equal(split.total,84.8);
  // Metal armor uses 2.5x cost ($40/pt on midsize) and 5x weight (40 lb/pt on midsize), with 10% retrofit surcharge.
  const metal=armorPurchaseQuote({design,facing:"front",layer:"metal",points:4,currentArmor:0,originalProfile:profile});
  assert.equal(metal.unitCost,40);assert.equal(metal.unitWeight,40);assert.equal(metal.base,160);assert.equal(metal.surcharge,16);assert.equal(metal.total,176);assert.equal(metal.weight,160);
  // Fireproof plastic armor uses 2x cost ($32/pt) and incurs 10% retrofit when original profile was standard plastic.
  const fireDesign=midsizeDesign({armorType:"fireproof"});
  const fire=armorPurchaseQuote({design:fireDesign,facing:"front",layer:"plastic",points:3,currentArmor:0,originalProfile:profile});
  assert.equal(fire.unitCost,32);assert.equal(fire.originalSlotPoints,0);assert.equal(fire.surcharge,9.6);assert.equal(fire.total,105.6);
  // Rejects mismatched plastic material, cycle side armor, and changed chassis/suspension.
  assert.throws(()=>armorPurchaseQuote({design,facing:"front",layer:"plastic",points:2,armorType:"fireproof",originalProfile:profile}),/installed armor material/);
  assert.throws(()=>armorPurchaseQuote({design:midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2}),facing:"left",points:2}),/front and rear armor/);
  assert.throws(()=>armorPurchaseQuote({design:{...design,chassis:"heavy"},facing:"front",points:2,originalProfile:profile}),/original chassis and suspension/);
});

test("dynamic-cost armor accessories compute Classic prices, original slots and verified medium installation",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const ram=structuredClone(PRESETS.ramplate);
  const spoiler=structuredClone(PRESETS.spoiler);
  const guard=structuredClone(PRESETS.wheelguard);
  guard.system.guardCorner="front-left";guard.system.guardArmor={value:10,max:10};guard.system.guardMetal={value:0,max:0};
  const emptyProfile=originalVehicleProfile({design,armor,items:[]});
  // Ramplate on 20 plastic front armor (midsize $16/pt, 8 lb/pt): base = 1.5*320 = 480, weight = 80, surcharge = 48.
  const ramQuote=partPurchaseQuote(ram,{design,armor,originalProfile:emptyProfile});
  assert.equal(ramQuote.base,480);assert.equal(ramQuote.surcharge,48);assert.equal(ramQuote.total,528);assert.equal(ramQuote.weight,80);
  assert.equal(ramQuote.installDifficulty,"medium");assert.equal(ramQuote.installSupported,true);
  // Spoiler on midsize plastic: base = 25*16 = 400, weight = 10*8 = 80; metal spoiler is 2.5x cost, 5x weight.
  const spoilerQuote=partPurchaseQuote(spoiler,{design,armor,originalProfile:emptyProfile});
  assert.equal(spoilerQuote.base,400);assert.equal(spoilerQuote.surcharge,40);assert.equal(spoilerQuote.total,440);assert.equal(spoilerQuote.weight,80);assert.equal(spoilerQuote.installDifficulty,"medium");
  const metalSpoiler=structuredClone(spoiler);metalSpoiler.system.aeroMetal=true;
  const metalSpoilerQuote=partPurchaseQuote(metalSpoiler,{design,armor,originalProfile:emptyProfile});
  assert.equal(metalSpoilerQuote.base,1000);assert.equal(metalSpoilerQuote.weight,400);assert.equal(metalSpoilerQuote.total,1100);
  // Wheelguard (10 plastic on car front-left): base = 10*10 = 100, weight = 40, surcharge = 10.
  const guardQuote=partPurchaseQuote(guard,{design,armor,originalProfile:emptyProfile});
  assert.equal(guardQuote.base,100);assert.equal(guardQuote.surcharge,10);assert.equal(guardQuote.total,110);assert.equal(guardQuote.weight,40);assert.equal(guardQuote.installDifficulty,"medium");
  // Original-slot match ignores cosmetic rename and avoids retrofit surcharge.
  const fullProfile=originalVehicleProfile({design,armor,items:[ram,spoiler,guard]});
  const renamedSpoiler=structuredClone(spoiler);renamedSpoiler.name="Custom tail wing";
  assert.equal(accessoryDesignKey(renamedSpoiler),accessoryDesignKey(spoiler));
  assert.equal(partPurchaseQuote(renamedSpoiler,{design,armor,originalProfile:fullProfile,installed:[]}).surcharge,0);
  assert.equal(partPurchaseQuote(ram,{design,armor,originalProfile:fullProfile,installed:[]}).surcharge,0);
  assert.equal(partPurchaseQuote(guard,{design,armor,originalProfile:fullProfile,installed:[]}).surcharge,0);
  // Changing wheelguard corner incurs retrofit surcharge.
  const rearGuard=structuredClone(guard);rearGuard.system.guardCorner="rear-left";
  assert.equal(partPurchaseQuote(rearGuard,{design,armor,originalProfile:fullProfile,installed:[]}).surcharge,10);
});

test("plants and tires follow construction pricing, original-profile checks and verified installation tiers",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  // Gameplay-initialized plant items carry cost: 0 and omit system.plant; canonicalize from design.plant.
  const gameplayPlant={name:"Power unit",type:"component",system:{kind:"plant",cost:0,durability:{value:10,max:10}}};
  const profile=originalVehicleProfile({design,armor,items:[gameplayPlant]});
  // Explicit replacement of the same plant model matches the original slot with no retrofit surcharge.
  const replacementPlant={name:"Replacement car3",type:"component",system:{kind:"plant",plant:"car3",cost:2000,durability:{value:10,max:10}}};
  const samePlant=partPurchaseQuote(replacementPlant,{design,armor,originalProfile:profile,installed:[]});
  assert.equal(samePlant.base,2000);assert.equal(samePlant.surcharge,0);assert.equal(samePlant.originalMatch,true);assert.equal(samePlant.installDifficulty,"hard");assert.equal(samePlant.installSupported,true);
  // Upgraded plant -> 10% retrofit surcharge.
  const upgradedPlant={name:"Upgraded power unit",type:"component",system:{kind:"plant",plant:"car4",cost:3000,durability:{value:12,max:12}}};
  const upgradeQuote=partPurchaseQuote(upgradedPlant,{design,armor,originalProfile:profile,installed:[]});
  assert.equal(upgradeQuote.base,3000);assert.equal(upgradeQuote.surcharge,300);assert.equal(upgradeQuote.total,3300);assert.equal(upgradeQuote.installDifficulty,"hard");
  // Matching tire -> no surcharge, Trivial installation; steelbelted upgrade -> 10% surcharge.
  const matchingTire={name:"Matching tire",type:"component",system:{kind:"tire",durability:{value:9,max:9}}};
  const tireQuote=partPurchaseQuote(matchingTire,{design,armor,originalProfile:profile});
  assert.equal(tireQuote.base,200);assert.equal(tireQuote.surcharge,0);assert.equal(tireQuote.installDifficulty,"trivial");
  const steelTire={name:"Steelbelt tire",type:"component",system:{kind:"tire",tireSpec:{steelbelt:true},durability:{value:11,max:11}}};
  const steelQuote=partPurchaseQuote(steelTire,{design,armor,originalProfile:profile});
  assert.equal(steelQuote.base,300);assert.equal(steelQuote.surcharge,30);assert.equal(steelQuote.total,330);assert.equal(steelQuote.installDifficulty,"trivial");
  // Inventory-service tire records store tireSpec at the top level; read it rather than substituting design.tire.
  const salvagedSolidTire={name:"Front Left (solid)",type:"component",tireSpec:{tire:"solid",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false},system:{kind:"tire",durability:{value:12,max:12}}};
  const solidQuote=partPurchaseQuote(salvagedSolidTire,{design,armor,originalProfile:profile});
  assert.equal(solidQuote.base,500);assert.equal(solidQuote.weight,75);assert.equal(solidQuote.originalMatch,false);assert.equal(solidQuote.surcharge,50);assert.equal(solidQuote.total,550);
  const cycleTire={name:"Front (solid)",type:"component",tireSpec:{tire:"solid",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:true},system:{kind:"tire",durability:{value:12,max:12}}};
  assert.throws(()=>partPurchaseQuote(cycleTire,{design,armor,originalProfile:profile}),/does not match the vehicle family/);
});

test("weapon modification quotes account for extra magazines, switches and grenade-launcher feed prices and weights",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // Standard gun ($1000, 150 lb) + 20 rounds ($500, 50 lb) + 1 extra 20-round magazine ($50 + $500, 15 + 50 lb).
  const gunWithMag=structuredClone(PRESETS.gun);
  gunWithMag.system.magazines=[{id:"mag1",ammunition:{value:20,max:20}}];
  const gunQuote=partPurchaseQuote(gunWithMag,{design,armor,originalProfile:profile});
  assert.equal(gunQuote.base,1050);assert.equal(gunQuote.ammunition,1000);assert.equal(gunQuote.surcharge,105);assert.equal(gunQuote.total,2155);assert.equal(gunQuote.weight,265);
  // Adding a $250 magazine switch increases hardware base to $1300 and retrofit surcharge to $130.
  const gunWithSwitch=structuredClone(gunWithMag);gunWithSwitch.system.magazineSwitch=true;
  const switchQuote=partPurchaseQuote(gunWithSwitch,{design,armor,originalProfile:profile});
  assert.equal(switchQuote.base,1300);assert.equal(switchQuote.ammunition,1000);assert.equal(switchQuote.surcharge,130);assert.equal(switchQuote.total,2430);
  // Empty grenade-launcher preset ($1000, 200 lb, 0 loaded rounds) charges $0 ammo and stays 200 lb.
  const emptyLauncher=structuredClone(PRESETS.grenadeLauncher);
  const emptyQuote=partPurchaseQuote(emptyLauncher,{design,armor,originalProfile:profile});
  assert.equal(emptyQuote.base,1000);assert.equal(emptyQuote.ammunition,0);assert.equal(emptyQuote.surcharge,100);assert.equal(emptyQuote.total,1100);assert.equal(emptyQuote.weight,200);
  // Loaded grenade launcher (smoke $20 + frag $25 + paint $20 = $65, 12 lb) + extra mag ($50, 15 lb; inert $5 + smoke:impact $70 = $75, 8 lb).
  const loadedLauncher=structuredClone(PRESETS.grenadeLauncher);
  loadedLauncher.system.ammunition={value:3,max:10};
  loadedLauncher.system.grenadeRounds=["smoke","fragmentation","paint"];
  loadedLauncher.system.magazines=[{id:"mag1",ammunition:{value:2,max:10},grenadeRounds:["inert","smoke:impact"]}];
  const loadedQuote=partPurchaseQuote(loadedLauncher,{design,armor,originalProfile:profile});
  assert.equal(loadedQuote.base,1050);assert.equal(loadedQuote.ammunition,140);assert.equal(loadedQuote.surcharge,105);assert.equal(loadedQuote.total,1295);assert.equal(loadedQuote.weight,235);
});

test("prohibited retrofits, invalid vehicle-family constraints and unverified installation tiers reject cleanly",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // Integral roll frames cannot be retrofitted.
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.rollCage),{design,armor,originalProfile:profile}),/roll frame cannot be retrofitted/);
  assert.throws(()=>installationProcedure(structuredClone(PRESETS.rollCage)),/roll frame cannot be retrofitted/);
  // Personal gear is rejected from vehicle modification.
  assert.throws(()=>partPurchaseQuote({name:"Carry kit",type:"component",system:{kind:"personalMiniTools",personal:true,cost:100,durability:{value:1,max:1}}},{design,armor}),/character loadouts/);
  // Vehicle family constraints.
  const trike=midsizeDesign({body:"trikeMedium",plant:"cycle3",wheels:3,reversed:false});
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.ramplate),{design:trike,armor}),/reversed trikes/);
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.airdam),{design:trike,armor}),/reversed trikes/);
  const cycle=midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2});
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.safetySeat),{design:cycle,armor:{front:10,rear:10}}),/Cycles cannot carry/);
  assert.throws(()=>partPurchaseQuote(structuredClone(CYCLE_ACCESSORIES.cycleBlades),{design,armor}),/only be installed on cycles/);
  assert.throws(()=>partPurchaseQuote(structuredClone(CYCLE_ACCESSORIES.jettisonJoining),{design:cycle,armor:{front:10,rear:10}}),/attached sidecar/);
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.turret3),{design,armor}),/Turret capacity/);
  const metalGuard=structuredClone(PRESETS.wheelguard);
  metalGuard.system.guardCorner="front-left";metalGuard.system.guardArmor={value:0,max:0};metalGuard.system.guardMetal={value:2,max:2};
  assert.throws(()=>partPurchaseQuote(metalGuard,{design,armor}),/Metal wheelguards require metal armor/);
  // Accessories with no repair difficulty install at their salvage difficulty (Sacha, 2026-12-23): Easy, or Medium for a computer.
  const extQuote=partPurchaseQuote(structuredClone(PRESETS.extinguisher),{design,armor,originalProfile:profile});
  assert.equal(extQuote.base,300);assert.equal(extQuote.surcharge,30);assert.equal(extQuote.total,330);
  assert.equal(extQuote.installDifficulty,"easy");assert.equal(extQuote.installSupported,true);
  const compQuote=partPurchaseQuote(structuredClone(PRESETS.aimComputer),{design,armor,originalProfile:profile});
  assert.equal(compQuote.base,1000);assert.equal(compQuote.surcharge,100);assert.equal(compQuote.installDifficulty,"medium");assert.equal(compQuote.installSupported,true);
  // Smart links still need the GM's adjudication, so they quote without a difficulty and cannot be stocked for installation.
  const smartQuote=partPurchaseQuote(structuredClone(PRESETS.smartLink),{design,armor,originalProfile:profile});
  assert.equal(smartQuote.installDifficulty,null);assert.equal(smartQuote.installSupported,false);
  assert.throws(()=>installationProcedure(structuredClone(PRESETS.smartLink)),/no verified installation difficulty/);
  assert.throws(()=>createPaidModificationStock(smartQuote,structuredClone(PRESETS.smartLink)),/no verified installation difficulty/);
});

test("failed paid installations preserve armor and accessory stock across retries without double charging",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // 5-point armor purchase: 1 failed attempt + 2 successful attempts (3 pts then 2 pts).
  const armorQuote=armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:20,originalProfile:profile});
  const armorStock=createPaidModificationStock(armorQuote);
  assert.equal(armorStock.purchaseCost,88);assert.equal(armorStock.remainingPoints,5);
  const failArmor=resolvePaidModificationInstall({stock:armorStock,skill:0,tools:"basic",dice:6,design,originalProfile:profile});
  assert.equal(failArmor.success,false);assert.equal(failArmor.minutes,60);assert.equal(failArmor.appliedPoints,0);
  assert.equal(failArmor.stockRetained,true);assert.equal(failArmor.remainingStock.remainingPoints,5);
  const firstBatch=resolvePaidModificationInstall({stock:failArmor.remainingStock,skill:3,tools:"basic",dice:6,design,originalProfile:profile});
  assert.equal(firstBatch.success,true);assert.equal(firstBatch.minutes,30);assert.equal(firstBatch.appliedPoints,3);
  assert.equal(firstBatch.stockRetained,true);assert.equal(firstBatch.remainingStock.remainingPoints,2);assert.equal(firstBatch.remainingStock.installedPoints,3);
  const finalBatch=resolvePaidModificationInstall({stock:firstBatch.remainingStock,skill:3,tools:"basic",dice:6,design,originalProfile:profile});
  assert.equal(finalBatch.success,true);assert.equal(finalBatch.appliedPoints,2);assert.equal(finalBatch.stockRetained,false);assert.equal(finalBatch.remainingStock,null);
  // Accessory stock (wheelguard): failed attempt retains paid stock, retry installs it.
  const guard=structuredClone(PRESETS.wheelguard);
  guard.system.guardCorner="front-left";guard.system.guardArmor={value:10,max:10};guard.system.guardMetal={value:0,max:0};
  const guardQuote=partPurchaseQuote(guard,{design,armor,originalProfile:profile});
  const guardStock=createPaidModificationStock(guardQuote,guard);
  const failGuard=resolvePaidModificationInstall({stock:guardStock,skill:0,tools:"basic",dice:5,design,originalProfile:profile});
  assert.equal(failGuard.success,false);assert.equal(failGuard.stockRetained,true);assert.equal(failGuard.installedItem,null);assert.equal(failGuard.remainingStock.purchaseCost,110);
  const okGuard=resolvePaidModificationInstall({stock:failGuard.remainingStock,skill:2,tools:"garage",dice:7,design,originalProfile:profile});
  assert.equal(okGuard.success,true);assert.equal(okGuard.stockRetained,false);assert.equal(okGuard.remainingStock,null);assert.equal(okGuard.installedItem.system.guardCorner,"front-left");
  // Untrained mechanic cannot attempt Medium installation; changed chassis/suspension rejects before rolling.
  assert.throws(()=>resolvePaidModificationInstall({stock:guardStock,skill:-1,tools:"basic",dice:12,design,originalProfile:profile}),/cannot be attempted/);
  assert.throws(()=>resolvePaidModificationInstall({stock:guardStock,skill:3,tools:"basic",dice:12,design:{...design,suspension:"light"},originalProfile:profile}),/original chassis and suspension/);
});

test("metal aero, wheelguard material, empty plant, ammunition, 0-capacity turret, durability-free stock, legacy profiles and radio/trike edge cases",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  // Metal aero with non-plastic armorType does not compound plastic multipliers and matches metal original slots.
  const originalMetalSpoiler=structuredClone(PRESETS.spoiler);
  originalMetalSpoiler.system.aeroMetal=true;originalMetalSpoiler.system.armorType="plastic";
  const fireMetalSpoiler=structuredClone(PRESETS.spoiler);
  fireMetalSpoiler.system.aeroMetal=true;fireMetalSpoiler.system.armorType="fireproof";
  const emptyProfile=originalVehicleProfile({design,armor});
  const metalAeroQuote=partPurchaseQuote(fireMetalSpoiler,{design,armor,originalProfile:emptyProfile});
  assert.equal(metalAeroQuote.base,1000);assert.equal(metalAeroQuote.weight,400);assert.equal(metalAeroQuote.surcharge,100);
  const metalAeroProfile=originalVehicleProfile({design,armor,items:[originalMetalSpoiler]});
  assert.equal(accessoryDesignKey(fireMetalSpoiler),accessoryDesignKey(originalMetalSpoiler));
  assert.equal(partPurchaseQuote(fireMetalSpoiler,{design,armor,originalProfile:metalAeroProfile,installed:[]}).surcharge,0);
  // Wheelguard material resolves consistently from design.armorType when omitted on the item.
  const fireDesign=midsizeDesign({armorType:"fireproof"});
  const explicitFireGuard=structuredClone(PRESETS.wheelguard);
  explicitFireGuard.system.guardCorner="front-left";explicitFireGuard.system.armorType="fireproof";explicitFireGuard.system.guardArmor={value:5,max:5};
  const implicitFireGuard=structuredClone(PRESETS.wheelguard);
  implicitFireGuard.system.guardCorner="front-left";delete implicitFireGuard.system.armorType;implicitFireGuard.system.guardArmor={value:5,max:5};
  const fireProfile=originalVehicleProfile({design:fireDesign,armor,items:[explicitFireGuard]});
  const fireGuardQuote=partPurchaseQuote(implicitFireGuard,{design:fireDesign,armor,originalProfile:fireProfile,installed:[]});
  assert.equal(fireGuardQuote.base,100);assert.equal(fireGuardQuote.surcharge,0);assert.equal(fireGuardQuote.originalMatch,true);
  // Empty-string system.plant falls back cleanly to design.plant.
  const emptyPlantField={name:"Power plant",type:"component",system:{kind:"plant",plant:"",cost:0,durability:{value:10,max:10}}};
  const plantProfile=originalVehicleProfile({design,armor,items:[emptyPlantField]});
  const emptyPlantQuote=partPurchaseQuote(emptyPlantField,{design,armor,originalProfile:plantProfile,installed:[]});
  assert.equal(emptyPlantQuote.base,2000);assert.equal(emptyPlantQuote.surcharge,0);assert.equal(emptyPlantQuote.originalMatch,true);
  // Ammunition components pay normal price with $0 retrofit surcharge and trivial installation.
  const ammoPack={name:"20mm shells",type:"component",system:{kind:"ammunition",cost:250,weight:25}};
  const ammoQuote=partPurchaseQuote(ammoPack,{design,armor,originalProfile:emptyProfile});
  assert.deepEqual({base:ammoQuote.base,ammunition:ammoQuote.ammunition,surcharge:ammoQuote.surcharge,total:ammoQuote.total,originalMatch:ammoQuote.originalMatch,installDifficulty:ammoQuote.installDifficulty},
    {base:0,ammunition:250,surcharge:0,total:250,originalMatch:true,installDifficulty:"trivial"});
  // Durability-free magazine and ammunition components stock and install cleanly.
  const ammoStock=createPaidModificationStock(ammoQuote,ammoPack);
  const ammoInstall=resolvePaidModificationInstall({stock:ammoStock,skill:-1,tools:"basic",dice:2,design,originalProfile:emptyProfile});
  assert.equal(ammoInstall.success,true);assert.equal(ammoInstall.difficulty,"trivial");assert.equal(ammoInstall.stockRetained,false);
  const magItem={name:"Extra magazine",type:"component",system:{kind:"magazine",cost:50,weight:15}};
  const magQuote=partPurchaseQuote(magItem,{design,armor,originalProfile:emptyProfile});
  assert.equal(magQuote.installDifficulty,"trivial");
  const magStock=createPaidModificationStock(magQuote,magItem);
  const magInstall=resolvePaidModificationInstall({stock:magStock,skill:-1,tools:"basic",dice:2,design,originalProfile:emptyProfile});
  assert.equal(magInstall.success,true);assert.equal(magInstall.difficulty,"trivial");
  // Radio components use Hard installation.
  const radioItem={name:"Vehicle transceiver",type:"component",system:{kind:"radio",cost:200,weight:10,durability:{value:1,max:1}}};
  assert.deepEqual(installationProcedure(radioItem),{difficulty:"hard",batchSize:1});
  const radioQuote=partPurchaseQuote(radioItem,{design,armor,originalProfile:emptyProfile});
  assert.equal(radioQuote.installDifficulty,"hard");assert.equal(radioQuote.total,220);
  // 0-capacity turrets are rejected even on cycles and subcompacts.
  const zeroTurret={name:"Zero turret",type:"component",system:{kind:"turret",capacity:0,cost:500,durability:{value:1,max:1}}};
  assert.throws(()=>partPurchaseQuote(zeroTurret,{design:midsizeDesign({body:"subcompact"}),armor}),/Turret capacity/);
  assert.throws(()=>partPurchaseQuote(zeroTurret,{design:midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2}),armor:{front:10,rear:10}}),/Turret capacity/);
  // Legacy profile recording preserves legacy-current origin across sub-records.
  const legacyProfile=originalVehicleProfile({design,armor,items:[originalMetalSpoiler]},{legacy:true});
  assert.equal(legacyProfile.origin,"legacy-current");
  assert.equal(legacyProfile.construction.origin,"legacy-current");
  assert.equal(legacyProfile.armor.origin,"legacy-current");
  assert.equal(legacyProfile.weapons.origin,"legacy-current");
  assert.equal(legacyProfile.accessories.origin,"legacy-current");
  // Trike tires use cycle: false (matching inventory-service.mjs) and halved small-vehicle tire weight.
  const trikeDesign=midsizeDesign({body:"trikeMedium",plant:"cycle3",wheels:3});
  const trikeProfile=originalVehicleProfile({design:trikeDesign,armor});
  const trikeTire={name:"Rear Left (resistant)",type:"component",tireSpec:{tire:"resistant",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false},system:{kind:"tire",durability:{value:9,max:9}}};
  const trikeTireQuote=partPurchaseQuote(trikeTire,{design:trikeDesign,armor,originalProfile:trikeProfile});
  assert.equal(trikeTireQuote.base,200);assert.equal(trikeTireQuote.weight,25);assert.equal(trikeTireQuote.surcharge,0);assert.equal(trikeTireQuote.originalMatch,true);
});

test("cycles reject ramplates and aero, personal weapons reject everywhere, metal armor/wheelguard/aero harden and weapons stock/install by tier",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // Cycles cannot mount ramplates, spoilers, or airdams.
  const cycle=midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2});
  const cycleArmor={front:{value:10,max:10,metal:0,metalMax:0},rear:{value:10,max:10,metal:0,metalMax:0}};
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.ramplate),{design:cycle,armor:cycleArmor}),/Cycles cannot carry/);
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.spoiler),{design:cycle,armor:cycleArmor}),/Cycles cannot carry/);
  assert.throws(()=>partPurchaseQuote(structuredClone(PRESETS.airdam),{design:cycle,armor:cycleArmor}),/Cycles cannot carry/);
  // Personal weapons are rejected in partPurchaseQuote, installationProcedure, createPaidModificationStock and resolvePaidModificationInstall.
  const personalPistol={name:"Handgun",type:"weapon",system:{kind:"personalWeapon",personal:true,cost:200,weight:2,durability:{value:1,max:1},ammunition:{value:6,max:6},ammoCost:5,ammoWeight:0.1}};
  assert.throws(()=>partPurchaseQuote(personalPistol,{design,armor,originalProfile:profile}),/character loadouts/);
  assert.throws(()=>installationProcedure(personalPistol),/character loadouts/);
  assert.throws(()=>createPaidModificationStock({category:"weapon",total:200,surcharge:0,originalMatch:true},personalPistol),/character loadouts/);
  assert.throws(()=>resolvePaidModificationInstall({stock:{category:"weapon",paid:true,item:personalPistol},skill:3,tools:"basic",dice:12}),/character loadouts/);
  // Metal armor quotes accept armorType: "metal" and stamp armorType: "metal" even on fireproof vehicles; malformed armor quotes reject at stock creation.
  const fireDesign=midsizeDesign({armorType:"fireproof"});
  const metalQuoteImplicit=armorPurchaseQuote({design:fireDesign,facing:"front",layer:"metal",points:2});
  assert.equal(metalQuoteImplicit.armorType,"metal");assert.equal(metalQuoteImplicit.base,80);
  const metalQuoteExplicit=armorPurchaseQuote({design:fireDesign,facing:"front",layer:"metal",armorType:"metal",points:2});
  assert.equal(metalQuoteExplicit.armorType,"metal");assert.equal(metalQuoteExplicit.total,88);
  assert.throws(()=>createPaidModificationStock({category:"armor",facing:"invalid",layer:"plastic",points:2,total:32}),/armor facing/);
  // Empty-string armorType on aero falls back to plastic.
  const blankAero=structuredClone(PRESETS.spoiler);blankAero.system.armorType="";
  const blankAeroQuote=partPurchaseQuote(blankAero,{design,armor,originalProfile:profile});
  assert.equal(blankAeroQuote.base,400);assert.equal(blankAeroQuote.weight,80);
  // Metal-only wheelguards key as "metal" regardless of vehicle plastic armorType.
  const metalOnlyGuard=structuredClone(PRESETS.wheelguard);
  metalOnlyGuard.system.guardCorner="front-left";metalOnlyGuard.system.guardArmor={value:0,max:0};metalOnlyGuard.system.guardMetal={value:2,max:2};
  const metalArmor={...sampleArmor(),front:{value:20,max:20,metal:4,metalMax:4}};
  const guardKeyPlastic=accessoryDesignKey(metalOnlyGuard,design);
  const guardKeyFire=accessoryDesignKey({...metalOnlyGuard,system:{...metalOnlyGuard.system,armorType:"fireproof"}},fireDesign);
  assert.equal(guardKeyPlastic,guardKeyFire);
  const metalGuardProfile=originalVehicleProfile({design,armor:metalArmor,items:[metalOnlyGuard]});
  assert.equal(partPurchaseQuote({...metalOnlyGuard,system:{...metalOnlyGuard.system,armorType:"fireproof"}},{design:fireDesign,armor:metalArmor,originalProfile:metalGuardProfile,installed:[]}).surcharge,0);
  // Weapon quotes, stocking and installation follow Medium (standard) vs Hard (laser/rocket) tiers and retain stock on failure.
  const gun=structuredClone(PRESETS.gun);
  const gunQuote=partPurchaseQuote(gun,{design,armor,originalProfile:profile});
  assert.equal(gunQuote.installDifficulty,"medium");assert.equal(gunQuote.batchSize,1);
  const gunStock=createPaidModificationStock(gunQuote,gun);
  const gunFail=resolvePaidModificationInstall({stock:gunStock,skill:0,tools:"basic",dice:6,design,originalProfile:profile});
  assert.equal(gunFail.success,false);assert.equal(gunFail.stockRetained,true);assert.equal(gunFail.installedItem,null);
  const gunOk=resolvePaidModificationInstall({stock:gunFail.remainingStock,skill:2,tools:"garage",dice:7,design,originalProfile:profile});
  assert.equal(gunOk.success,true);assert.equal(gunOk.stockRetained,false);assert.equal(gunOk.installedItem.name,gun.name);
  const laser=structuredClone(PRESETS.laser);
  const laserQuote=partPurchaseQuote(laser,{design,armor,originalProfile:profile});
  assert.equal(laserQuote.installDifficulty,"hard");assert.equal(laserQuote.batchSize,1);
  const laserStock=createPaidModificationStock(laserQuote,laser);
  const laserFail=resolvePaidModificationInstall({stock:laserStock,skill:1,tools:"basic",dice:9,design,originalProfile:profile});
  assert.equal(laserFail.success,false);assert.equal(laserFail.stockRetained,true);
  const laserOk=resolvePaidModificationInstall({stock:laserFail.remainingStock,skill:3,tools:"basic",dice:7,design,originalProfile:profile});
  assert.equal(laserOk.success,true);assert.equal(laserOk.difficulty,"hard");assert.equal(laserOk.installedItem.system.kind,"laser");
});

test("unrecorded nested profiles, armor stock install compatibility, metal-only wheelguard armorType, stacked parts and direct originalArmor body checks",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  // Unrecorded nested construction profile returns null without falsely locking body.
  const unrecorded={recorded:false,construction:{recorded:false,body:"sedan",chassis:"",suspension:""}};
  assert.equal(assertOriginalProfile(design,unrecorded),null);
  // Armor stock installation rejects mismatched plastic armorType, cycle side facings, and invalid facing/layer before rolling.
  const plasticQuote=armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:20,originalProfile:profile});
  const plasticStock=createPaidModificationStock(plasticQuote);
  const fireDesign=midsizeDesign({armorType:"fireproof"});
  assert.throws(()=>resolvePaidModificationInstall({stock:plasticStock,skill:3,tools:"basic",dice:12,design:fireDesign,originalProfile:profile}),/installed armor material/);
  const sideStock={...plasticStock,body:"cycleHeavy",facing:"left"};
  const cycleDesign=midsizeDesign({body:"cycleHeavy",plant:"cycle3",wheels:2});
  assert.throws(()=>resolvePaidModificationInstall({stock:sideStock,skill:3,tools:"basic",dice:12,design:cycleDesign}),/front and rear armor/);
  assert.throws(()=>resolvePaidModificationInstall({stock:{...plasticStock,facing:"bogus"},skill:3,tools:"basic",dice:12}),/armor facing/);
  assert.throws(()=>resolvePaidModificationInstall({stock:{...plasticStock,layer:"ceramic"},skill:3,tools:"basic",dice:12}),/armor layer/);
  // Metal-only wheelguard explicitly carrying armorType: "metal" quotes cleanly.
  const metalOnlyGuard=structuredClone(PRESETS.wheelguard);
  metalOnlyGuard.system.guardCorner="front-left";metalOnlyGuard.system.armorType="metal";
  metalOnlyGuard.system.guardArmor={value:0,max:0};metalOnlyGuard.system.guardMetal={value:2,max:2};
  const metalArmor={...sampleArmor(),front:{value:20,max:20,metal:4,metalMax:4}};
  const metalGuardQuote=partPurchaseQuote(metalOnlyGuard,{design,armor:metalArmor,originalProfile:profile});
  assert.equal(metalGuardQuote.base,50);assert.equal(metalGuardQuote.weight,40);assert.equal(metalGuardQuote.surcharge,5);
  // Stacked parts, invalid part quote total, and missing/invalid armorType are rejected in stock creation/installation.
  const stackedGun=structuredClone(PRESETS.gun);stackedGun.system.quantity=2;
  assert.throws(()=>createPaidModificationStock({category:"weapon",total:1600,surcharge:100,originalMatch:false},stackedGun),/one separately/);
  assert.throws(()=>createPaidModificationStock({category:"weapon",total:-10,surcharge:0,originalMatch:true},structuredClone(PRESETS.gun)),/Part modification cost/);
  assert.throws(()=>createPaidModificationStock({category:"armor",facing:"front",layer:"plastic",points:2,total:32}),/armor type/);
  assert.throws(()=>resolvePaidModificationInstall({stock:{category:"weapon",paid:true,item:stackedGun},skill:3,tools:"basic",dice:12}),/one separately/);
  // Direct originalArmor plan without originalProfile still enforces body immutability.
  const directArmorPlan=armorPlan(design,armor);
  assert.throws(()=>armorPurchaseQuote({design:midsizeDesign({body:"sedan"}),facing:"front",layer:"plastic",points:2,originalArmor:directArmorPlan}),/original vehicle body/);
});

test("unrecorded profiles/sub-plans never lock body or waive surcharges, accessoryPlan excludes non-slots, tireSpecKey validates body and armor stock checks body",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const gun=structuredClone(PRESETS.gun);
  const spoiler=structuredClone(PRESETS.spoiler);
  const tire={name:"Matching tire",type:"component",system:{kind:"tire",durability:{value:9,max:9}}};
  const unrecordedProfile={
    recorded:false,
    construction:{recorded:false,body:"sedan",chassis:"heavy",suspension:"light"},
    armor:{recorded:true,body:"sedan",armorType:"plastic",facings:{front:{plastic:50,metal:0}}},
    tireSpec:tireSpecKey(design),
    weapons:{recorded:true,slots:weaponPlan([gun]).slots},
    accessories:{recorded:true,slots:accessoryPlan([spoiler]).slots}
  };
  // Unrecorded originalProfile neither throws body mismatch nor waives 10% retrofit surcharge.
  const armorQ=armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:10,originalProfile:unrecordedProfile});
  assert.equal(armorQ.body,"midsize");assert.equal(armorQ.originalMatch,false);assert.equal(armorQ.surcharge,8);
  const gunQ=partPurchaseQuote(gun,{design,armor,originalProfile:unrecordedProfile});
  assert.equal(gunQ.originalMatch,false);assert.equal(gunQ.surcharge,100);
  const spoilerQ=partPurchaseQuote(spoiler,{design,armor,originalProfile:unrecordedProfile});
  assert.equal(spoilerQ.originalMatch,false);assert.equal(spoilerQ.surcharge,40);
  const tireQ=partPurchaseQuote(tire,{design,armor,originalProfile:unrecordedProfile});
  assert.equal(tireQ.originalMatch,false);assert.equal(tireQ.surcharge,20);
  // Individual unrecorded sub-plans are also ignored.
  const unrecordedArmor={recorded:false,body:"sedan",armorType:"plastic",facings:{front:{plastic:50,metal:0}}};
  assert.equal(armorPurchaseQuote({design,facing:"front",layer:"plastic",points:5,currentArmor:10,originalArmor:unrecordedArmor}).surcharge,8);
  assert.equal(partPurchaseQuote(gun,{design,armor,originalWeapons:{recorded:false,slots:weaponPlan([gun]).slots}}).surcharge,100);
  assert.equal(partPurchaseQuote(spoiler,{design,armor,originalAccessories:{recorded:false,slots:accessoryPlan([spoiler]).slots}}).surcharge,40);
  // Missing/invalid design.body fails cleanly in partPurchaseQuote and tireSpecKey.
  assert.throws(()=>partPurchaseQuote(spoiler,{armor}),/body/);
  assert.throws(()=>tireSpecKey({tire:"resistant"}),/body/);
  // accessoryPlan excludes tire, ammunition, and personal components from slots.
  const ammoPack={name:"20mm shells",type:"component",system:{kind:"ammunition",cost:250,weight:25}};
  const personalTool={name:"Mini tools",type:"component",system:{kind:"personalMiniTools",personal:true,cost:100,weight:1}};
  const filteredPlan=accessoryPlan([spoiler,tire,ammoPack,personalTool],{design});
  assert.equal(filteredPlan.slots.length,1);assert.equal(filteredPlan.slots[0].key,accessoryDesignKey(spoiler,design));
  // Armor stock records body and rejects installation onto a different vehicle body.
  const armorStock=createPaidModificationStock(armorQ);
  assert.equal(armorStock.body,"midsize");
  assert.throws(()=>resolvePaidModificationInstall({stock:armorStock,skill:3,tools:"basic",dice:12,design:midsizeDesign({body:"sedan"})}),/does not match the vehicle body/);
});

test("personal items are excluded from weapon plans and installed slot counts, missing design.body fails cleanly, and cycle armor stock rejects side facings",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const gun=structuredClone(PRESETS.gun);
  const personalGun=structuredClone(PRESETS.gun);personalGun.system.personal=true;
  const spoiler=structuredClone(PRESETS.spoiler);
  const personalSpoiler=structuredClone(PRESETS.spoiler);personalSpoiler.system.personal=true;
  // Personal weapon creates no original weapon slot in weaponPlan / originalVehicleProfile.
  const personalOnlyProfile=originalVehicleProfile({design,armor,items:[personalGun]});
  assert.equal(personalOnlyProfile.weapons.slots.length,0);
  // weaponPurchaseQuote rejects personal weapons directly and ignores personal weapons in installed.
  const gunProfile=originalVehicleProfile({design,armor,items:[gun]});
  assert.throws(()=>weaponPurchaseQuote(personalGun,gunProfile.weapons,[]),/character loadouts/);
  assert.equal(weaponPurchaseQuote(gun,gunProfile.weapons,[personalGun]).surcharge,0);
  // partPurchaseQuote ignores personal components in installed when counting vacant accessory slots.
  const spoilerProfile=originalVehicleProfile({design,armor,items:[spoiler]});
  assert.equal(partPurchaseQuote(spoiler,{design,armor,originalProfile:spoilerProfile,installed:[personalSpoiler]}).surcharge,0);
  // Missing design fails cleanly with body validation in armorPurchaseQuote, armorPlan, and originalVehicleProfile.
  assert.throws(()=>armorPurchaseQuote({facing:"front",layer:"plastic",points:2,originalProfile:gunProfile}),/body/);
  assert.throws(()=>armorPlan(undefined,armor),/body/);
  assert.throws(()=>originalVehicleProfile({armor}),/body/);
  // createPaidModificationStock rejects cycle armor quotes on non-front/rear facings.
  assert.throws(()=>createPaidModificationStock({category:"armor",body:"cycleHeavy",facing:"left",layer:"plastic",armorType:"plastic",points:2,total:24}),/front and rear armor/);
});

test("weapon links install at the Classic easy tier, computers at Medium and other unnamed parts at Easy; smart links stay with the GM",()=>{
  const design=midsizeDesign(),armor=sampleArmor();
  const profile=originalVehicleProfile({design,armor});
  assert.deepEqual(installationProcedure(structuredClone(PRESETS.weaponLink)),{difficulty:"easy",batchSize:1});
  const linkQuote=partPurchaseQuote(structuredClone(PRESETS.weaponLink),{design,armor,originalProfile:profile});
  assert.equal(linkQuote.base,50);assert.equal(linkQuote.surcharge,5);assert.equal(linkQuote.total,55);
  assert.equal(linkQuote.installDifficulty,"easy");assert.equal(linkQuote.installSupported,true);
  const stock=createPaidModificationStock(linkQuote,structuredClone(PRESETS.weaponLink));
  assert.equal(stock.difficulty,"easy");
  // Mechanic 0 with basic tools needs 9 for an easy job (Classic p. 41 chart).
  const failed=resolvePaidModificationInstall({stock,skill:0,dice:8});
  assert.equal(failed.success,false);assert.equal(failed.stockRetained,true);assert.equal(failed.installedItem,null);
  const installed=resolvePaidModificationInstall({stock,skill:0,dice:9});
  assert.equal(installed.success,true);assert.equal(installed.installedItem.system.kind,"weaponLink");assert.equal(installed.remainingStock,null);
  assert.equal(partPurchaseQuote(structuredClone(PRESETS.smartLink),{design,armor,originalProfile:profile}).installSupported,false);
  assert.throws(()=>installationProcedure(structuredClone(PRESETS.smartLink)),/no verified installation difficulty/);
  for(const [key,difficulty] of [["aimComputer","medium"],["precisionSingleComputer","medium"],["neuralAim","medium"],["vehicleComputer","medium"],["extinguisher","easy"],["turret1","easy"],["safetySeat","easy"],["portableShopCase","easy"],["bumperSpikesFront","easy"]]) {
    assert.deepEqual(installationProcedure(structuredClone(PRESETS[key])),{difficulty,batchSize:1},key);
    if(PRESETS[key].system.cost>0)assert.equal(partPurchaseQuote(structuredClone(PRESETS[key]),{design,armor,originalProfile:profile}).installDifficulty,difficulty,key);
  }
});
