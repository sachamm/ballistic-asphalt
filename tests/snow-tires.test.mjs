// SPDX-License-Identifier: GPL-3.0-only
// Snow tires (Catalog from Hell, 1992, p. 85; issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command,token,roadDrawing,scene} from "./support/gameplay-fixture.mjs";
import {construction,tireOptionRefusal} from "../module/rules/construction.mjs";
import {tireKey,tireSpecKey,tireUnitProfile} from "../module/rules/purchases.mjs";
import {builtTires,tireRecord,tireTypeChange,tireChangeOffer,sameTireSpec,currentTireSpec,TIRE_SPEC_KEYS} from "../module/rules/tire-change.mjs";
import {conditionDifficulty,weatherDifficulty} from "../module/rules/conditions.mjs";
import {SNOW_TIRE_SOURCE,SNOW_TIRE_COST,SNOW_TIRE_OFFROAD_COST,SNOW_TIRE_EASE,SNOW_TIRE_PATCH_HAZARD,SNOW_NOT_SLICK,snowTireCost,snowPatchHazard} from "../module/rules/snow-tires.mjs";
import {validSource} from "../module/rules/publications.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
beforeEach(resetGameplay);

const ID="ballistic-asphalt";
const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-catalog-from-hell-1992"?on:get(scope,key);};

test("a snow tire costs $100 more, $50 on an off-road tire, with the same weight, DP and handling",()=>{
  assert.deepEqual([SNOW_TIRE_COST,SNOW_TIRE_OFFROAD_COST,SNOW_TIRE_EASE,SNOW_TIRE_PATCH_HAZARD],[100,50,2,1]);
  assert.deepEqual(SNOW_TIRE_SOURCE,{publication:"catalog-from-hell-1992",page:85});
  assert.equal(validSource(SNOW_TIRE_SOURCE),true);
  assert.deepEqual([snowTireCost(false),snowTireCost(true)],[100,50]);
  const plain=construction(base),snow=construction({...base,snowTire:true});
  assert.deepEqual([snow.cost-plain.cost,snow.weight-plain.weight,snow.tireDP-plain.tireDP,snow.handlingClass-plain.handlingClass],[400,0,0,0]);
  const rough=construction({...base,offroad:true}),roughSnow=construction({...base,offroad:true,snowTire:true});
  assert.equal(roughSnow.cost-rough.cost,200);
  // The sum is added after every other option: a fireproof tire's doubling does not double it.
  assert.equal(construction({...base,tireFireproof:true,snowTire:true}).cost-construction({...base,tireFireproof:true}).cost,400);
  const unit=tireUnitProfile(base,{}),snowUnit=tireUnitProfile({...base,snowTire:true},{});
  assert.deepEqual([snowUnit.cost-unit.cost,snowUnit.weight,snowUnit.dp,snowUnit.spec.snowTire],[100,unit.weight,unit.dp,true]);
  assert.equal("snowTire" in unit.spec,false,"a specification without the option is recorded as before");
  assert.equal(tireUnitProfile({...base,offroad:true,snowTire:true},{}).cost-tireUnitProfile({...base,offroad:true},{}).cost,50);
});

test("a racing slick cannot be a snow tire",()=>{
  assert.equal(tireOptionRefusal({tire:"standard",slick:true,snowTire:true}),SNOW_NOT_SLICK);
  assert.equal(tireOptionRefusal({tire:"standard",snowTire:true,radial:true}),"");
  assert.ok(construction({...base,slick:true,snowTire:true}).errors.includes(SNOW_NOT_SLICK));
  assert.equal(construction({...base,snowTire:true}).errors.includes(SNOW_NOT_SLICK),false);
  assert.throws(()=>tireUnitProfile({...base,slick:true,snowTire:true},{}),/cannot be a snow tire/);
  assert.throws(()=>tireTypeChange(base,[{value:4,max:4}],{tire:"standard",slick:true,snowTire:true}),/cannot be a snow tire/);
});

test("records and keys saved before snow tires existed still match; a snow tire has its own key",()=>{
  assert.equal(tireSpecKey(base),JSON.stringify(["standard",false,false,false,false,false]));
  assert.equal(tireSpecKey({...base,snowTire:true}),JSON.stringify(["standard",false,false,false,false,false,"snowTire"]));
  assert.equal(tireKey({tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,cycle:false,slick:true,snowTire:true}),JSON.stringify(["standard",false,false,false,false,false,"slick","snowTire"]));
  assert.ok(TIRE_SPEC_KEYS.includes("snowTire"));
  const old={tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false};
  assert.deepEqual(builtTires(base,old),tireRecord(base));
  assert.throws(()=>builtTires({...base,snowTire:true},old),/change only through a paid tire type change/);
  // A stored tire with no snow entry is an ordinary tire: it matches a plain vehicle, not one on snow tires.
  const stored={tire:"standard",steelbelt:false,radial:false,offroad:false,tireFireproof:false,slick:false,cycle:false};
  assert.equal(sameTireSpec(stored,currentTireSpec(base)),true);
  assert.equal(sameTireSpec(stored,currentTireSpec({...base,snowTire:true})),false);
  // The paid change fits or removes them like any other option.
  assert.equal(tireTypeChange(base,[{value:4,max:4},{value:4,max:4}],{tire:"standard",snowTire:true}).total,300);
  assert.equal(tireTypeChange({...base,snowTire:true},[{value:4,max:4}],{tire:"standard"}).spec.snowTire,false);
  // Hidden where the book is not allowed, except on a vehicle already wearing them.
  const offered=(design,snowAllowed)=>tireChangeOffer(design,[{value:4,max:4}],{snowAllowed}).options.map(option=>option.key).includes("snowTire");
  assert.deepEqual([offered(base,true),offered(base,false),offered({...base,snowTire:true},false)],[true,false,true]);
});

test("snow and ice add D2 less on snow tires, D5 less with chains as well; a dropped ice patch is a D1 hazard",()=>{
  const eased=(weather,marks)=>[conditionDifficulty({weather,...marks}),weatherDifficulty({weather,...marks})];
  assert.deepEqual(eased("ice",{snowTires:true}),[2,2]);
  assert.deepEqual(eased("heavySnow",{snowTires:true}),[1,1]);
  assert.deepEqual(eased("lightSnow",{snowTires:true}),[0,0]);
  assert.deepEqual(eased("heavyRain",{snowTires:true}),[2,2]);
  assert.deepEqual(eased("ice",{snowTires:true,chains:true}),[0,0]);
  assert.deepEqual(eased("ice",{}),[4,4]);
  assert.deepEqual([snowPatchHazard(true,"ice",2),snowPatchHazard(false,"ice",2),snowPatchHazard(true,"oil",2),snowPatchHazard(true,"ice",0)],[1,2,2,0]);
});

test("snow tires are built only where the GM allows the publication, and an older vehicle is untouched",async()=>{
  const person=driver("Driver"),car=vehicle("Plough",person);game.actors.push(person,car);
  car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.snowTire=true;
  await assert.rejects(command("build",car),/A snow tire comes from .*which this world does not allow/);
  allow(true);
  assert.match(await command("build",car),/Initialized Plough/);
  assert.equal(car.system.installedTires.snowTire,true);
  allow(false);
  assert.match(await command("build",car),/Recalculated Plough/);
});

async function car(snowTire,weather="dry") {
  resetGameplay();
  const person=driver("Pilot"),a=vehicle("Car",person);game.actors.push(person,a);token(a,0,400,0);canvas.scene=scene;
  await command("start");
  a.system.design.snowTire=snowTire;a.system.speed=30;a.system.handling=9;a.system.conditions={surface:"paved",weather,bank:"flat"};
  return a;
}

test("in play a hazard and a maneuver on ice cost two less handling on snow tires, and the same in rain",async()=>{
  const left={};
  for(const weather of ["ice","heavyRain"])for(const snow of [false,true]) {
    let a=await car(snow,weather);
    await command("hazard",a,{difficulty:1});
    left[`hazard:${weather}:${snow}`]=9-a.system.handling;
    assert.equal("snowTires" in a.system.conditions,false,"the mark is never saved with the conditions");
    a=await car(snow,weather);
    await command("move",a,{kind:"drift",drift:0.25,distance:1});
    left[`drift:${weather}:${snow}`]=9-a.system.handling;
  }
  assert.equal(left["hazard:ice:false"]-left["hazard:ice:true"],2);
  assert.equal(left["drift:ice:false"]-left["drift:ice:true"],2);
  assert.equal(left["hazard:heavyRain:false"],left["hazard:heavyRain:true"]);
  assert.equal(left["drift:heavyRain:false"],left["drift:heavyRain:true"]);
});

test("in play driving onto a dropped ice patch is a D1 hazard on snow tires where it is D2 on others",async()=>{
  const left={};
  for(const snow of [false,true]) {
    const a=await car(snow);
    roadDrawing({x:0,y:250,rotation:0,shape:{width:50,height:100},flags:{[ID]:{hazard:{kind:"ice",expiresPhase:2000,checked:[]}}}});
    await command("move",a,{kind:"straight",distance:1});
    left[snow]=9-a.system.handling;
  }
  assert.deepEqual(left,{false:2,true:1});
});

// The fixture's 2d6 always rolls 6: a Mechanic+3 passes a Trivial job with basic tools.
async function garage() {
  const p=driver("Mechanic"),a=vehicle("Car",p);p.system.mechanic=3;game.actors.push(p,a);
  a.system.design={...a.system.design,tire:"standard"};
  await command("build",a);
  a.system.service={funds:5000,minutes:0,log:[],salvaged:[],replacements:[]};
  return {a,payload:{person:p.id,tools:"basic"}};
}

test("in play the paid tire change fits and removes snow tires, and buys them only where the book is allowed",async()=>{
  const {a,payload}=await garage();
  await assert.rejects(command("changeTireType",a,{...payload,tire:"standard",snowTire:true}),/A snow tire comes from .*which this world does not allow/);
  assert.equal(a.system.design.snowTire??false,false);
  allow(true);
  const funds=fundsBalance(a.system.service);
  const report=String(await command("changeTireType",a,{...payload,tire:"standard",snowTire:true}));
  assert.match(report,/standard tires, snow/);
  assert.deepEqual([a.system.design.snowTire,a.system.installedTires.snowTire],[true,true]);
  assert.equal(funds-fundsBalance(a.system.service),a.system.tires.length*tireUnitProfile(a.system.design,{}).cost);
  // Where the book is no longer allowed, a new snow set of another type is refused; taking the set off is not.
  allow(false);
  await assert.rejects(command("changeTireType",a,{...payload,tire:"reinforced",snowTire:true}),/A snow tire comes from .*which this world does not allow/);
  assert.deepEqual([a.system.design.tire,a.system.design.snowTire],["standard",true]);
  await command("changeTireType",a,{...payload,tire:"reinforced"});
  assert.deepEqual([a.system.design.tire,a.system.design.snowTire,a.system.installedTires.snowTire],["reinforced",false,false]);
});
