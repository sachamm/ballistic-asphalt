// SPDX-License-Identifier: GPL-3.0-only
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,owner,observer,token,scene} from "./support/gameplay-fixture.mjs";
import {execute,designFor,resolveGmQuery} from "../module/services/gameplay.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {catalogFittings,suppressorPrice} from "../module/rules/catalog-refits.mjs";
import {worldPublications} from "../module/services/publications.mjs";
import {catalogueKey,loadableRounds} from "../module/rules/mixed-loads.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {turretElevationLimit} from "../module/rules/turrets.mjs";
import {itemUpdateRefusal} from "../module/rules/record-locks.mjs";
import {armorPurchaseQuote} from "../module/rules/purchases.mjs";

let allowed;
beforeEach(()=>{
  resetGameplay();ui.notifications.warn=()=>{};
  const get=game.settings.get;
  allowed=true;
  game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?true:key.startsWith("publication-catalog-203")?allowed:get(scope,key);
});

async function setup(preset,{draft=false,body="midsize",armorType="plastic"}={}) {
  const p=driver("Mechanic"),a=vehicle("Car",p);
  p.system.mechanic=3;game.actors.push(p,a);
  Object.assign(a.system.design,{body,armorType,plant:"car4"});
  for(const face of Object.values(a.system.armor))face.max=face.value=5;
  if(preset)await command("preset",a,{preset});
  const item=a.items[0];
  if(!draft)await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  const order=(job,extra={},user=owner)=>execute({action:"refitGear",actorUuid:a.uuid,payload:{person:p.id,tools:"basic",itemId:item?.id,job,...extra}},user);
  return {a,p,item,order,balance:()=>fundsBalance(a.system.service),rows:()=>catalogFittings(a.system,a.items.contents,worldPublications())};
}

for(const [armorType,price,weight] of [["plastic",500,200],["reflective",550,220],["fireproof",1000,200],["reflectiveFireproof",1250,220]]) {
  test("pickup refit preserves the existing frame and damage with "+armorType+" armor",async()=>{
    const {a,order,balance,rows}=await setup(null,{body:"pickup",armorType});
    const before=designFor(a);
    a.system.armor.front.value=2;
    assert.equal(rows()[0].job,"fitCamper");
    await order("fitCamper",{quoted:price});
    const after=designFor(a);
    assert.equal(balance(),5000-price);
    assert.equal(a.system.design.body,"camper");
    assert.equal(a.system.originalArmor.body,"camper");
    assert.equal(a.system.originalArmor.armorType,armorType);
    assert.equal(a.system.armorTypes.body,armorType);
    assert.equal(a.system.armor.front.value,2);
    assert.equal(after.maxLoad,before.maxLoad);
    assert.equal(after.spaces,17);assert.equal(after.cargoSpaces,7);
    assert.equal(after.weight-before.weight,weight+30*3*weight/200);
    assert.equal(after.cost-before.cost,price+30*8*price/500);
    assert.equal(armorPurchaseQuote({design:a.system.design,originalArmor:a.system.originalArmor,originalProfile:a.system.originalConstruction,facing:"front",points:1}).unitCost,30*price/500);
    await assert.rejects(order("fitCamper"),/pickup/);
    await command("build",a);
    assert.deepEqual(designFor(a),after);
  });
}

test("a converted pickup keeps its original armor material when the installed type changes",async()=>{
  const {a,p,order}=await setup(null,{body:"pickup",armorType:"reflective"});
  await order("fitCamper");
  await command("changeArmorType",a,{person:p.id,tools:"basic",section:"body",armorType:"fireproof"});
  assert.equal(a.system.originalArmor.body,"camper");
  assert.equal(a.system.originalArmor.armorType,"reflective");
  assert.equal(a.system.armorTypes.body,"fireproof");
  assert.equal(designFor(a).camperShellCost,1000);
});

test("ineligible, hidden and overloaded conversions never charge",async()=>{
  const car=await setup();
  await assert.rejects(car.order("fitCamper"),/pickup/);
  const {a,order,balance,rows}=await setup(null,{body:"pickup"});
  allowed=false;assert.deepEqual(rows().filter(row=>row.job!=="fitExtraCells"),[]);
  await assert.rejects(order("fitCamper"),/2035/);
  allowed=true;
  await a.createEmbeddedDocuments("Item",[{type:"component",name:"Payload",system:{kind:"cargo",location:"cargo",weight:4000,spaces:8,cost:0}}]);
  await assert.rejects(order("fitCamper"),/weight|load|plant/i);
  assert.equal(a.system.design.body,"pickup");assert.equal(balance(),5000);
});

test("draft conversion orders cannot bypass the campaign purchase check",async()=>{
  const {order,balance}=await setup("turret1",{draft:true,body:"pickup"});
  for(const job of ["raiseElevation","fitCamper"])await assert.rejects(order(job),/original design/);
  assert.equal(balance(),5000);
});

test("cargo beyond the seven enclosed spaces uses available interior space",async()=>{
  const {a,order}=await setup(null,{body:"pickup"});
  await a.createEmbeddedDocuments("Item",[{type:"component",name:"Payload",system:{kind:"cargo",location:"cargo",weight:5,spaces:8,cost:0}}]);
  assert.equal(designFor(a).cargoSpaces,11);
  await order("fitCamper");
  const stats=designFor(a);
  assert.equal(stats.cargoUsed,8);assert.equal(stats.cargoSpaces,7);
  assert.equal(stats.valid,true);
});

test("high-angle refit charges the printed installed price once and keeps the same turret",async()=>{
  const {item,order,balance,rows,a}=await setup("turret1");
  const before=designFor(a);
  assert.equal(rows()[0].job,"raiseElevation");
  await assert.rejects(order("raiseElevation",{quoted:1000}),/price/);
  await assert.rejects(order("raiseElevation",{},observer),/own/);
  allowed=false;await assert.rejects(order("raiseElevation"),/2035/);allowed=true;
  await order("raiseElevation",{quoted:1500});
  assert.equal(balance(),3500);
  assert.equal(turretElevationLimit(item),90);
  assert.equal(item.system.cost,PRESETS.universalTurret1.system.cost);
  assert.equal(designFor(a).cost-before.cost,1000);
  assert.equal(designFor(a).weight,before.weight);
  await assert.rejects(order("raiseElevation"),/universal/);
});

test("rocket platforms take the refit while cargo and manned or broken turrets do not",async()=>{
  const {item,order,balance}=await setup("rocketPlatform1");
  for(const [key,value] of [["manned",true],["location","cargo"],["durability",{value:0,max:1}]]) {
    const old=item.system[key];item.system[key]=value;
    await assert.rejects(order("raiseElevation"),/working/);
    item.system[key]=old;
  }
  await order("raiseElevation");
  assert.equal(balance(),3500);
  assert.equal(item.system.universal,true);
  assert.equal(item.system.rocketPlatform,true);
});

test("a built vehicle's owner cannot type either fitting into an item",()=>{
  const item={parent:{type:"vehicle",system:{initialized:true}}};
  for(const field of ["silencer","universal"])assert.match(itemUpdateRefusal(item,{["system."+field]:true},owner),/refit|install|buy/i);
});

test("draft suppressors leave feed identity and weight intact, including special ammunition",async()=>{
  for(const preset of ["gun","rotary","gunIncendiary"]) {
    const {a,order,item,rows}=await setup(preset,{draft:true});
    const before=designFor(a),rounds=loadableRounds(item.system);
    assert.equal(rows()[0].job,"fitSuppressor");
    await assert.rejects(order("fitSuppressor",{},observer),/own/);
    await order("fitSuppressor");
    assert.equal(catalogueKey(item.system),preset);
    assert.deepEqual(loadableRounds(item.system),rounds);
    assert.equal(designFor(a).cost-before.cost,preset==="rotary"?1000:500);
    assert.equal(designFor(a).weight,before.weight);
    assert.equal(designFor(a).usedSpaces,before.usedSpaces);
    await order("removeSuppressor");assert.deepEqual(designFor(a),before);
  }
  assert.equal(suppressorPrice(PRESETS.cannon.system),0);
});

test("draft edits cannot strand a suppressor on a gun that is no longer eligible",async()=>{
  for(const change of [{location:"cargo"},{quantity:2},{durability:{value:0,max:3}}]) {
    allowed=true;
    const {a,order,item,rows}=await setup("gun",{draft:true});
    await order("fitSuppressor");
    Object.assign(item.system,change);
    allowed=false;
    const fitted=designFor(a);
    assert.equal(rows()[0].job,"removeSuppressor");
    await assert.rejects(order("removeSuppressor",{},observer),/own/);
    await order("removeSuppressor");
    assert.equal(item.system.silencer,false);
    assert.equal(fitted.cost-designFor(a).cost,500*(change.quantity??1));
    allowed=true;
    await assert.rejects(order("fitSuppressor"),/working, installed/);
  }
});

test("paid rotary suppressor uses the campaign fee and cannot be toggled like a draft",async()=>{
  const {order,balance,a,rows}=await setup("rotary");
  const before=designFor(a);
  await order("fitSuppressor",{quoted:1100});
  assert.equal(balance(),3900);
  assert.equal(designFor(a).cost-before.cost,1000);
  assert.equal(rows()[0].job,undefined);
  await assert.rejects(order("removeSuppressor"),/supported fitting/);
});

for(const [preset,parts,credit] of [["gun",500,750],["rotary",1000,1500]]) {
  test(preset+" salvage sells attached suppressor at hardware value without labor or ammunition",async()=>{
    const {a,p,item,order,balance}=await setup(preset);
    await order("fitSuppressor");
    allowed=false;
    await command("service",a,{operation:"salvage",target:item.id,person:p.id,tools:"basic"});
    const [entry]=a.system.service.salvaged;
    assert.equal(entry.system.silencer,true);
    assert.equal(catalogueKey(entry.system),preset);
    assert.equal(entry.system.cost,PRESETS[preset].system.cost);
    const before=balance();
    await resolveGmQuery({action:"sellInventory",actorUuid:a.uuid,payload:{target:"stock:"+entry.inventoryId}},{user:owner});
    assert.equal(balance()-before,credit);
    assert.equal(a.system.service.log.at(-1).listPrice,PRESETS[preset].system.cost+parts);
    assert.equal(a.system.service.salvaged.length,0);
  });
}

test("paid suppressor survives a publication change and reports both distance limits on fire",async()=>{
  const {a,p,item,order,balance,rows}=await setup("gun");
  allowed=false;await assert.rejects(order("fitSuppressor"),/2036/);allowed=true;
  await order("fitSuppressor",{quoted:550});
  await assert.rejects(order("fitSuppressor"),/change/);
  assert.equal(balance(),4450);
  allowed=false;assert.match(rows()[0].note,/Suppressed/);
  const q=driver("Other"),b=vehicle("Target",q);game.actors.push(q,b);
  token(a,400,800,0);const target=token(b,400,400,0);canvas.scene=scene;
  await command("build",b);await command("start");
  await assert.rejects(order("fitSuppressor"),/between encounters/);
  const report=await command("attack",a,{itemId:item.id,person:p.id,targetUuid:target.uuid,side:"rear"});
  assert.match(report,/Sound reaches 1″ and flash reaches ½″/);
  assert.equal(item.system.ammunition.value,19);
});
