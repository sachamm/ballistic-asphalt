// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 51: platinum catalysts and superconductors (#27 step 9). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,originalConstruction,performance} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {PLANT_BOOSTER_SOURCE,PLATINUM_CATALYSTS,SUPERCONDUCTORS,BOTH_BOOSTERS,BOOSTERS_LOCKED,plantBoost,boostedPlantCost,boostedPower} from "../module/rules/plant-boosters.mjs";
import {partPurchaseQuote,originalVehicleProfile} from "../module/rules/purchases.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

test("the page's figures: 20% for 5%, 50% for 10%, and 70% for 15% as a set",()=>{
  assert.deepEqual(PLANT_BOOSTER_SOURCE,{publication:BOOK,page:51});
  assert.deepEqual([PLATINUM_CATALYSTS,SUPERCONDUCTORS,BOTH_BOOSTERS],[{cost:0.2,power:0.05},{cost:0.5,power:0.1},{cost:0.7,power:0.15}]);
  assert.deepEqual(plantBoost({}),{cost:0,power:0});
  assert.equal(plantBoost({platinumCatalysts:true}),PLATINUM_CATALYSTS);
  assert.equal(plantBoost({superconductors:true}),SUPERCONDUCTORS);
  assert.equal(plantBoost({platinumCatalysts:true,superconductors:true}),BOTH_BOOSTERS);
  assert.deepEqual([boostedPlantCost(2000,{platinumCatalysts:true}),boostedPlantCost(2000,{superconductors:true}),boostedPlantCost(2000,{platinumCatalysts:true,superconductors:true}),boostedPlantCost(2000,{})],[2400,3000,3400,2000]);
  // Exact, with no drift: a figure that lands on a threshold stays on it.
  assert.deepEqual([boostedPower(2000,{platinumCatalysts:true,superconductors:true}),boostedPower(1600,{platinumCatalysts:true,superconductors:true}),boostedPower(1600,{superconductors:true}),boostedPower(800,{platinumCatalysts:true,superconductors:true}),boostedPower(700,{platinumCatalysts:true})],[2300,1840,1760,920,735]);
  assert.deepEqual(performance(boostedPower(1600,{platinumCatalysts:true,superconductors:true}),3680),{acceleration:10,topSpeed:120});
  assert.deepEqual(performance(boostedPower(1600,{platinumCatalysts:true,superconductors:true}),2000),{acceleration:10,topSpeed:172.5});
});

test("a design pays the share of its plant's price and gets the power; nothing else changes",()=>{
  for(const [plant,body] of [["car3","midsize"],["car5","luxury"],["cycle3","cycleMedium"]]) {
    const bare=construction({body,plant,items:[]});
    for(const [options,cost,power] of [[{platinumCatalysts:true},0.2,0.05],[{superconductors:true},0.5,0.1],[{platinumCatalysts:true,superconductors:true},0.7,0.15]]) {
      const fitted=construction({body,plant,...options,items:[]});
      assert.equal(fitted.cost-bare.cost,Math.round(PLANTS[plant][0]*cost),`${plant} ${JSON.stringify(options)}`);
      assert.equal(fitted.power,Math.round(PLANTS[plant][4]*(100+power*100))/100,plant);
      assert.deepEqual([fitted.weight,fitted.usedSpaces,fitted.plantDP,fitted.powerCapacity],[bare.weight,bare.usedSpaces,bare.plantDP,bare.powerCapacity],plant);
      const expected=performance(fitted.power,bare.weight);
      assert.deepEqual([fitted.acceleration,fitted.topSpeed],[expected.acceleration,expected.topSpeed],plant);
      assert.ok(fitted.topSpeed>=bare.topSpeed);
    }
  }
});

test("they do nothing for a combustion engine",()=>{
  const gas=construction({body:"midsize",plant:"gas200",items:[]}),ticked=construction({body:"midsize",plant:"gas200",platinumCatalysts:true,items:[]});
  assert.deepEqual([ticked.cost,ticked.power],[gas.cost,gas.power],"a combustion engine is never priced or powered by them");
  assert.deepEqual(construction({body:"midsize",plant:"gas200",platinumCatalysts:true,superconductors:true,items:[]}).errors,gas.errors);
});

test("a replacement plant for a boosted vehicle is priced with the same additions",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",armorType:"plastic",wheels:4};
  const armor=Object.fromEntries(["front","rear","left","right","top","underbody"].map(face=>[face,{value:10,max:10,metal:0,metalMax:0}]));
  const installed={name:"Power unit",type:"component",system:{kind:"plant",cost:0,durability:{value:10,max:10}}};
  const stock={name:"Replacement",type:"component",system:{kind:"plant",plant:"car3",cost:2000,durability:{value:10,max:10}}};
  const quote=extra=>{const built={...design,...extra};return partPurchaseQuote(stock,{design:built,armor,originalProfile:originalVehicleProfile({design:built,armor,items:[installed]}),installed:[]}).base;};
  assert.deepEqual([quote({}),quote({platinumCatalysts:true}),quote({platinumCatalysts:true,superconductors:true})],[2000,2400,3400]);
});

test("they are part of the original design: recorded at the first build and locked after it",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",wheels:4,superconductors:true};
  const first=originalConstruction(design);
  assert.deepEqual([first.boostersRecorded,first.platinumCatalysts,first.superconductors],[true,false,true]);
  assert.deepEqual(originalConstruction(design,first),first);
  assert.throws(()=>originalConstruction({...design,superconductors:false},first),error=>error.message===BOOSTERS_LOCKED);
  assert.throws(()=>originalConstruction({...design,platinumCatalysts:true},first),error=>error.message===BOOSTERS_LOCKED);
  // A vehicle built before they existed has neither, and cannot gain one by editing its design.
  const {boostersRecorded,platinumCatalysts,superconductors,...old}=originalConstruction({...design,superconductors:false});
  assert.deepEqual(originalConstruction({...design,superconductors:false},old),{...old,boostersRecorded:true,platinumCatalysts:false,superconductors:false});
  assert.throws(()=>originalConstruction(design,old),error=>error.message===BOOSTERS_LOCKED);
});

test("in play the first build needs the book and applies them; a built vehicle cannot gain them",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p),b=vehicle("B",driver("Other"));game.actors.push(p,a,b);token(a,0,400,0);token(b,0,800,0);canvas.scene=scene;
  await command("build",a);
  b.system.design.platinumCatalysts=true;b.system.design.superconductors=true;
  await assert.rejects(command("build",b),/Platinum catalysts/);
  allow();
  await command("build",b);
  assert.deepEqual([b.system.originalConstruction.boostersRecorded,b.system.originalConstruction.platinumCatalysts,b.system.originalConstruction.superconductors],[true,true,true]);
  assert.ok(b.system.topSpeed>a.system.topSpeed,`${a.system.topSpeed} -> ${b.system.topSpeed}`);
  a.system.design.superconductors=true;
  await assert.rejects(command("build",a),error=>error.message===BOOSTERS_LOCKED);
  b.system.design.superconductors=false;
  await assert.rejects(command("build",b),error=>error.message===BOOSTERS_LOCKED);
});
