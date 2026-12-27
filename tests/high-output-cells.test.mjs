// SPDX-License-Identifier: GPL-3.0-only
// 2036 Catalog Update (1986), p. 22: high-output cells for a cycle's or a trike's plant (#27). Numbers were read from
// the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,originalConstruction} from "../module/rules/construction.mjs";
import {PLANTS} from "../module/rules/power-plants.mjs";
import {HIGH_OUTPUT,HIGH_OUTPUT_SOURCE,HIGH_OUTPUT_NAME,HIGH_OUTPUT_FAMILY,HIGH_OUTPUT_LOCKED,builtHighOutput,highOutputPlant} from "../module/rules/plant-boosters.mjs";
import {rechargeMinutes,rechargeCost,RECHARGE_MINUTES} from "../module/rules/power-supply.mjs";
import {partPurchaseQuote,originalVehicleProfile} from "../module/rules/purchases.mjs";
import {GAS_ENGINES} from "../module/rules/gasoline.mjs";
import {publicationSettingKey,validSource} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="catalog-2036-1986";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const cycle={body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armor:{}};
const trike={body:"trikeMedium",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armor:{}};
const car={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};

test("the page's figures: twice the plant's price, 25 lb, 1 DP, 50 mph, and twice the recharge time",()=>{
  assert.deepEqual(HIGH_OUTPUT,{cost:2,weight:25,dp:1,topSpeed:50,recharge:2});
  assert.deepEqual(HIGH_OUTPUT_SOURCE,{publication:BOOK,page:22});assert.equal(validSource(HIGH_OUTPUT_SOURCE),true);
  assert.equal(HIGH_OUTPUT_NAME,"High-output cells");
  assert.deepEqual([builtHighOutput({highOutputCells:true}),builtHighOutput({}),builtHighOutput(undefined)],[{highOutputCells:true},{highOutputCells:false},{highOutputCells:false}]);
  assert.deepEqual(highOutputPlant(1000,{highOutputCells:true}),{cost:2000,weight:25,dp:1,topSpeed:50});
  assert.deepEqual(highOutputPlant(1000,{}),{cost:0,weight:0,dp:0,topSpeed:0});
  // The time doubles, with or without extra power cells; the price of a recharge does not change.
  assert.deepEqual([rechargeMinutes(),rechargeMinutes(false,true),rechargeMinutes(true,true)],[RECHARGE_MINUTES,RECHARGE_MINUTES*2,RECHARGE_MINUTES*4]);
  assert.equal(rechargeCost({value:0,max:100}),20);
});

test("a cycle or trike pays twice its plant's price again, and gains 25 lb, 1 plant DP and 50 mph; nothing else changes",()=>{
  for(const design of [cycle,trike]) {
    const plain=construction(design),fitted=construction({...design,highOutputCells:true}),plantCost=PLANTS[design.plant][0];
    assert.deepEqual([fitted.cost-plain.cost,fitted.weight-plain.weight,fitted.plantDP-plain.plantDP,fitted.plantOwnDP-plain.plantOwnDP],[plantCost*2,25,1,1],design.body);
    // The 50 mph is added to the top speed the plant gives at the vehicle's weight, which the cells' 25 lb are part of.
    const weighted=construction({...design,items:[{type:"component",system:{kind:"cargo",location:"cargo",weight:25,cost:0,spaces:0,durability:{value:1,max:1}}}]});
    assert.equal(weighted.weight,fitted.weight,design.body);
    assert.equal(fitted.topSpeed,weighted.topSpeed+50,design.body);
    assert.deepEqual([fitted.usedSpaces,fitted.acceleration,fitted.spaces],[plain.usedSpaces,plain.acceleration,plain.spaces],design.body);
    assert.deepEqual(fitted.errors,plain.errors,design.body);
  }
});

test("they are not for a car, nor for a combustion engine",()=>{
  const plain=construction(car),fitted=construction({...car,highOutputCells:true});
  assert.ok(fitted.errors.includes(HIGH_OUTPUT_FAMILY));
  assert.deepEqual([fitted.cost,fitted.weight,fitted.plantDP,fitted.topSpeed],[plain.cost,plain.weight,plain.plantDP,plain.topSpeed],"a car gets nothing from the flag");
  assert.equal(construction(cycle).errors.includes(HIGH_OUTPUT_FAMILY),false);
  assert.equal(construction({...cycle,highOutputCells:true}).errors.includes(HIGH_OUTPUT_FAMILY),false);
  // On a combustion engine they do nothing and are no error, so a cycle built with them and later given an engine
  // keeps working.
  const engine=Object.keys(GAS_ENGINES)[0];
  const gasPlain=construction({...cycle,plant:engine}),gasFitted=construction({...cycle,plant:engine,highOutputCells:true});
  assert.deepEqual([gasFitted.cost,gasFitted.weight,gasFitted.plantDP,gasFitted.topSpeed,gasFitted.errors],[gasPlain.cost,gasPlain.weight,gasPlain.plantDP,gasPlain.topSpeed,gasPlain.errors]);
});

test("a vehicle too heavy to move gets no top speed from them",()=>{
  const heavy={...cycle,plant:"cycle1",items:[{type:"component",system:{kind:"cargo",location:"cargo",weight:5000,cost:0,spaces:0,durability:{value:1,max:1}}}]};
  const stuck=construction({...heavy,highOutputCells:true});
  assert.equal(stuck.acceleration,0);
  assert.equal(stuck.topSpeed,construction({...heavy,items:[...heavy.items,{type:"component",system:{kind:"cargo",location:"cargo",weight:25,cost:0,spaces:0,durability:{value:1,max:1}}}]}).topSpeed);
});

test("a replacement plant for a vehicle built with them is priced and weighed with them",()=>{
  const design={body:"cycleMedium",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2};
  const [plantCost,plantWeight]=PLANTS.cycle3;
  const installed={name:"Power unit",type:"component",system:{kind:"plant",cost:0,durability:{value:5,max:5}}};
  const stock={name:"Replacement",type:"component",system:{kind:"plant",plant:"cycle3",cost:plantCost,durability:{value:5,max:5}}};
  const quote=extra=>{const built={...design,...extra};return partPurchaseQuote(stock,{design:built,armor:{},originalProfile:originalVehicleProfile({design:built,armor:{},items:[installed]}),installed:[]});};
  assert.deepEqual([quote({}).base,quote({highOutputCells:true}).base],[plantCost,plantCost*3]);
  assert.deepEqual([quote({}).weight,quote({highOutputCells:true}).weight],[plantWeight,plantWeight+25]);
});

test("they are part of the original design: recorded at the first build and locked after it",()=>{
  const design={body:"cycleMedium",chassis:"standard",suspension:"heavy",wheels:2,highOutputCells:true};
  const first=originalConstruction(design);
  assert.deepEqual([first.highOutputRecorded,first.highOutputCells],[true,true]);
  assert.deepEqual(originalConstruction(design,first),first);
  assert.throws(()=>originalConstruction({...design,highOutputCells:false},first),error=>error.message===HIGH_OUTPUT_LOCKED);
  // A vehicle built before they existed has none, and cannot gain them by editing its design.
  const {highOutputRecorded,highOutputCells,...old}=originalConstruction({...design,highOutputCells:false});
  assert.deepEqual(originalConstruction({...design,highOutputCells:false},old),{...old,highOutputRecorded:true,highOutputCells:false});
  assert.throws(()=>originalConstruction(design,old),error=>error.message===HIGH_OUTPUT_LOCKED);
});

test("in play the first build needs the book and applies them; a built vehicle cannot gain them",async()=>{
  const p=driver("Rider"),q=driver("Other"),a=vehicle("A",p),b=vehicle("B",q);game.actors.push(p,q,a,b);token(a,0,400,0);token(b,0,800,0);canvas.scene=scene;
  const FACINGS=["front","rear","left","right","top","underbody"];
  for(const bike of [a,b]) {
    bike.system.design={body:"cycleHeavy",chassis:"standard",suspension:"heavy",plant:"cycle3",tire:"standard",armorType:"plastic",wheels:2,budget:0,sidecar:"",sidecarSide:"right",sidecarSuspension:"light",sidecarArmorType:"plastic"};
    bike.system.tires=[{label:"Tire 1",corner:"front",value:4,max:4},{label:"Tire 2",corner:"rear",value:4,max:4}];
    bike.system.armor=Object.fromEntries(FACINGS.map(side=>[side,{value:["front","rear"].includes(side)?10:0,max:["front","rear"].includes(side)?10:0,metal:0,metalMax:0}]));
    bike.system.sidecarArmor=Object.fromEntries(FACINGS.map(side=>[side,{value:0,max:0,metal:0,metalMax:0}]));
  }
  await command("build",a);
  b.system.design.highOutputCells=true;
  await assert.rejects(command("build",b),/High-output cells/);
  allow();
  await command("build",b);
  assert.deepEqual([b.system.originalConstruction.highOutputRecorded,b.system.originalConstruction.highOutputCells],[true,true]);
  assert.ok(b.system.topSpeed-a.system.topSpeed>=40,`${a.system.topSpeed} -> ${b.system.topSpeed}`);
  assert.equal(b.items.find(item=>item.system.kind==="plant").system.durability.max-a.items.find(item=>item.system.kind==="plant").system.durability.max,1);
  a.system.design.highOutputCells=true;
  await assert.rejects(command("build",a),error=>error.message===HIGH_OUTPUT_LOCKED);
  // Given a combustion engine later, the vehicle still recalculates: the cells do nothing.
  b.system.design.plant=Object.keys(GAS_ENGINES)[0];
  assert.equal(construction({...b.system.design,items:[]}).errors.includes(HIGH_OUTPUT_FAMILY),false);
});
