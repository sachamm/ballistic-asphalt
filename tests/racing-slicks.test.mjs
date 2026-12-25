// SPDX-License-Identifier: GPL-3.0-only
// Racing slick tires (Compendium 1990 pp. 15, 54; issue #28).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {construction,SLICK} from "../module/rules/construction.mjs";
import {tireKey,tireSpecKey,tireUnitProfile} from "../module/rules/purchases.mjs";
import {builtTires,tireRecord,tireTypeChange,TIRE_SPEC_KEYS} from "../module/rules/tire-change.mjs";
import {offroadTireWear,terrainHandling,weatherDifficulty} from "../module/rules/conditions.mjs";
import {slickDamage,slickFieldHazard,slickSlip,SLICK_SOURCE} from "../module/rules/racing-slicks.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};

test("a slick costs four times the tire, weighs twice as much, has one more DP and adds two handling classes",()=>{
  const plain=construction(base),slick=construction({...base,slick:true});
  assert.deepEqual(SLICK,{cost:4,weight:2,dp:1,handling:2});
  // Four standard tires: $50, 30 lb, 4 DP each.
  assert.equal(slick.cost-plain.cost,4*150);assert.equal(slick.weight-plain.weight,4*30);
  assert.equal(slick.tireDP,5);assert.equal(slick.handlingClass,plain.handlingClass+2);
  // Steelbelting comes first, fireproofing last: 50 x 1.5 x 4 x 2 dollars, 30 x 1.5 x 2 lb, floor(4 x 1.25) + 1 DP.
  const both=construction({...base,slick:true,steelbelt:true,tireFireproof:true});
  assert.equal(both.tireCost,600);assert.equal(both.tireWeight,90);assert.equal(both.tireDP,6);
  // The unit price a purchase uses agrees with the design.
  assert.deepEqual(tireUnitProfile({...base,slick:true,steelbelt:true,tireFireproof:true}),{cost:600,weight:90,dp:6,spec:{tire:"standard",steelbelt:true,radial:false,offroad:false,tireFireproof:true,slick:true,cycle:false}});
  for(const other of ["radial","offroad"]) {
    assert.ok(construction({...base,slick:true,[other]:true}).errors.includes("A racing slick cannot also be a radial or an off-road tire."));
    assert.throws(()=>tireUnitProfile({...base,slick:true,[other]:true}),/racing slick cannot also be/);
    assert.throws(()=>tireTypeChange(base,[{value:4,max:4}],{tire:"standard",slick:true,[other]:true}),/racing slick cannot also be/);
  }
});

test("tire keys saved before slicks existed still match; a slick has its own key",()=>{
  assert.equal(tireSpecKey(base),JSON.stringify(["standard",false,false,false,false,false]));
  assert.equal(tireKey({tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false}),tireSpecKey(base));
  assert.equal(tireSpecKey({...base,slick:true}),JSON.stringify(["standard",false,false,false,false,false,"slick"]));
  // A tire record saved without the option reads as no slick: the design still matches it.
  assert.ok(TIRE_SPEC_KEYS.includes("slick"));
  const old={tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false};
  assert.deepEqual(builtTires(base,old),tireRecord(base));
  assert.throws(()=>builtTires({...base,slick:true},old),/tire type and tire options change only through a paid tire type change/);
  // The paid change fits or removes slicks like any other option.
  assert.equal(tireTypeChange(base,[{value:4,max:4},{value:4,max:4}],{tire:"standard",slick:true}).total,400);
  assert.equal(tireTypeChange({...base,slick:true},[{value:5,max:5}],{tire:"standard"}).spec.slick,false);
});

test("the handling a slick gives does not count in open country, and it wears twice as fast there",()=>{
  const offroad={surface:"offroad"};
  assert.equal(terrainHandling(base,offroad),-3);
  assert.equal(terrainHandling({...base,slick:true},offroad),-5);
  assert.equal(terrainHandling({...base,radial:true},offroad),-4);
  assert.equal(terrainHandling({...base,slick:true},{surface:"paved"}),0);
  // A reversed trike stops at class 3: only the part of the bonus it was given is taken back.
  const trike=suspension=>({body:"trikeMedium",reversed:true,suspension,slick:true});
  assert.equal(terrainHandling(trike("light"),offroad),-1-2);
  assert.equal(terrainHandling(trike("improved"),offroad),-1-1);
  assert.equal(terrainHandling(trike("heavy"),offroad),-1);
  assert.equal(terrainHandling({...trike("improved"),slick:false,radial:true},offroad),-1-1);
  assert.equal(terrainHandling({...trike("heavy"),slick:false,radial:true},offroad),-1);
  assert.equal(offroadTireWear(base),1);assert.equal(offroadTireWear({...base,slick:true}),2);
});

test("slippery ground is D4 harder on slicks, oil is a D3 hazard and rough objects do double damage",()=>{
  // Oil alone adds 2 and ice 4: a slick makes any slippery surface add 4 in all.
  assert.equal(slickSlip(true,2),2);assert.equal(slickSlip(true,1),3);assert.equal(slickSlip(true,4),0);assert.equal(slickSlip(true,6),0);
  assert.equal(slickSlip(true,0),0);assert.equal(slickSlip(false,2),0);
  assert.deepEqual(["dry","lightRain","heavyRain","lightSnow","heavySnow","ice"].map(weather=>weatherDifficulty({weather})),[0,1,2,2,3,4]);
  assert.equal(slickFieldHazard(true,"oil",0),3);assert.equal(slickFieldHazard(true,"burningOil",1),3);
  assert.equal(slickFieldHazard(false,"oil",0),0);assert.equal(slickFieldHazard(false,"burningOil",1),1);assert.equal(slickFieldHazard(true,"spikes",0),0);
  assert.equal(slickDamage(true,3),6);assert.equal(slickDamage(false,3),3);assert.equal(slickDamage(true,0),0);
  assert.equal(validSource(SLICK_SOURCE),true);
});

test("slicks are built only where the GM allows the publication, and an older vehicle is untouched",async()=>{
  const person=driver("Driver"),car=vehicle("Racer",person);game.actors.push(person,car);
  car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.slick=true;
  await assert.rejects(command("build",car),/A racing slick tire comes from Compendium, second edition \(1990\), which this world does not allow/);
  allow(true);
  assert.match(await command("build",car),/Initialized Racer/);
  assert.equal(car.system.installedTires.slick,true);
  assert.equal(car.system.handlingClass,construction({...car.system.design,slick:false,armor:{},items:[]}).handlingClass+2);
  assert.ok(car.system.tires.every(tire=>tire.max===construction({...car.system.design,armor:{},items:[]}).tireDP));
  allow(false);
  assert.match(await command("build",car),/Recalculated Racer/);
});

test("in play open country takes two points from a slick where it takes one from another tire",async()=>{
  for(const [slick,left] of [[false,3],[true,2]]) {
    resetGameplay();
    const person=driver("Pilot"),car=vehicle("A",person);game.actors.push(person,car);car.system.speed=12.5;
    car.system.design.slick=slick;
    for(const tire of car.system.tires)tire.value=4;
    await command("conditions",car,{surface:"offroad"});
    const BaseRoll=Roll;
    globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=4;return this;}};
    const report=await command("start");
    globalThis.Roll=BaseRoll;
    assert.equal(Math.min(...car.system.tires.map(tire=>tire.value)),left,report);
    assert.match(report,slick?/two points of wear/:/one point wear/);
  }
});

test("a tire stored before slicks existed is still an ordinary tire on a vehicle that now wears slicks",async()=>{
  const {sameTireSpec,tireChangeOffer}=await import("../module/rules/tire-change.mjs");
  const onSlicks={...base,slick:true};
  // Its saved specification has no slick entry: it prices as what it is, and a radial is not refused.
  const plain={tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false};
  assert.equal(tireUnitProfile(onSlicks,plain).cost,50);assert.equal(tireUnitProfile(onSlicks,plain).spec.slick,false);
  assert.equal(tireUnitProfile(onSlicks,{...plain,radial:true}).cost,125);
  assert.equal(tireUnitProfile(onSlicks,{...plain,offroad:true}).cost,60);
  assert.equal(tireKey(tireUnitProfile(onSlicks,plain).spec),tireSpecKey(base));
  // An empty specification still means the vehicle's own tires.
  assert.equal(tireUnitProfile(onSlicks,{}).cost,200);
  // It fits a vehicle with the same tires and no slicks, and does not fit one on slicks.
  const current=design=>({tire:design.tire,steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:Boolean(design.slick),cycle:false});
  assert.equal(sameTireSpec(plain,current(base)),true);
  assert.equal(sameTireSpec(plain,current(onSlicks)),false);
  assert.equal(sameTireSpec({...plain,slick:true},current(onSlicks)),true);
  assert.equal(sameTireSpec({...plain,tire:"solid"},current(base)),false);
  assert.equal(sameTireSpec(undefined,current(base)),false);
  // A world that hides the publication offers slicks only to a vehicle already on them.
  const keys=offer=>offer.options.map(option=>option.key);
  assert.equal(keys(tireChangeOffer(base,[{value:4,max:4}],{slickAllowed:false})).includes("slick"),false);
  assert.equal(keys(tireChangeOffer(base,[{value:4,max:4}],{slickAllowed:true})).includes("slick"),true);
  assert.equal(keys(tireChangeOffer(onSlicks,[{value:5,max:5}],{slickAllowed:false})).includes("slick"),true);
});

test("an off-road build on slicks has no handling bonus, and coming back to the road restores exactly two classes",async()=>{
  const person=driver("Pilot"),car=vehicle("Racer",person);game.actors.push(person,car);
  const plain=car.system.handlingClass;
  car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.slick=true;allow(true);
  await command("build",car);
  const road=car.system.handlingClass;
  await command("conditions",car,{surface:"offroad"});
  const off=car.system.handlingClass;
  assert.equal(off,road-5);
  await command("build",car);
  assert.equal(car.system.handlingClass,off);
  await command("conditions",car,{surface:"paved"});
  assert.equal(car.system.handlingClass,road);
  assert.ok(Number.isFinite(plain));
});

test("in play a bend in light rain costs a slick car D4 for the wet road where it costs another car D1",async()=>{
  const {token}=await import("./support/gameplay-fixture.mjs");
  const after={};
  for(const slick of [false,true]) {
    resetGameplay();
    const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);token(car,0,400,0);
    await command("start");
    car.system.design.slick=slick;car.system.speed=30;car.system.handling=9;
    car.system.conditions={surface:"paved",weather:"lightRain",bank:"flat"};
    await command("move",car,{kind:"bend",angle:15,distance:1});
    after[slick]=car.system.handling;
  }
  // A 15 degree bend is D1: 9 - (1 + 1) on ordinary tires, 9 - (1 + 4) on slicks.
  assert.deepEqual(after,{false:7,true:4});
});

test("in play a braking hazard in heavy rain is D4 harder on slicks in place of D2",async()=>{
  const {token}=await import("./support/gameplay-fixture.mjs");
  const after={};
  for(const slick of [false,true]) {
    resetGameplay();
    const person=driver("Pilot"),car=vehicle("Car",person);game.actors.push(person,car);token(car,0,400,0);
    await command("start");
    car.system.design.slick=slick;car.system.speed=35;car.system.handling=9;
    car.system.conditions={surface:"paved",weather:"heavyRain",bank:"flat"};
    await command("speed",car,{speed:0});
    after[slick]=car.system.handling;
  }
  assert.equal(after.false-after.true,2);
});
