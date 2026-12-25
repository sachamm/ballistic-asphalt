// SPDX-License-Identifier: GPL-3.0-only
// The plastic-core tire (Compendium 1990 pp. 9, 33, 54; issue #27).
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {resetGameplay,driver,vehicle,command} from "./support/gameplay-fixture.mjs";
import {construction,TIRES,PLASTIC_CORE,PLASTIC_CORE_SOURCE,PLASTIC_CORE_PLAIN,tireOptionRefusal} from "../module/rules/construction.mjs";
import {tireUnitProfile} from "../module/rules/purchases.mjs";
import {tireTypeChange,tireChangeOffer,offeredTireTypes,TIRE_TYPE_LABELS} from "../module/rules/tire-change.mjs";
import {tireCondition,tireLossEvents,tireStripped,PLASTIC_CORE_STRIP} from "../module/rules/tires.mjs";
import {zoneEffect} from "../module/rules/hazards.mjs";
import {jumpLanding} from "../module/rules/jumping.mjs";
import {validSource} from "../module/rules/publications.mjs";
beforeEach(resetGameplay);

const base={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"standard",armor:{front:10,rear:10,left:10,right:10,top:5,underbody:5}};
const core={...base,tire:PLASTIC_CORE};
const allow=on=>{const get=game.settings.get;game.settings.get=(scope,key)=>key==="publication-compendium-2e-1990"?on:get(scope,key);};
const set=values=>values.map((value,index)=>({corner:["frontLeft","frontRight","rearLeft","rearRight"][index],value,max:25}));

test("a plastic-core tire is $1,000, 150 lb and 25 DP, and names its page",()=>{
  assert.deepEqual(TIRES.plasticCore,[1000,150,25]);
  assert.equal(validSource(PLASTIC_CORE_SOURCE),true);assert.equal(PLASTIC_CORE_SOURCE.page,54);
  const plain=construction(base),built=construction(core);
  assert.equal(built.valid,plain.valid);
  assert.equal(built.tireCost,1000);assert.equal(built.tireWeight,150);assert.equal(built.tireDP,25);
  // Four tires in place of four standard ones at $50 and 30 lb.
  assert.equal(built.cost-plain.cost,4*950);assert.equal(built.weight-plain.weight,4*120);
  assert.equal(built.handlingClass,plain.handlingClass);
  // Fireproofing doubles its price like any tire's; a cycle's weighs half.
  assert.deepEqual(tireUnitProfile({...core,tireFireproof:true}),{cost:2000,weight:150,dp:25,spec:{tire:"plasticCore",steelbelt:false,radial:false,offroad:false,tireFireproof:true,slick:false,cycle:false}});
  assert.equal(tireUnitProfile({...core,body:"cycleMedium"}).weight,75);
});

test("it cannot be steelbelted, radial or off-road, in a design, a price or a tire change",()=>{
  for(const option of ["steelbelt","radial","offroad"]) {
    assert.ok(construction({...core,[option]:true}).errors.includes(PLASTIC_CORE_PLAIN),option);
    assert.throws(()=>tireUnitProfile({...core,[option]:true}),/cannot be steelbelted, radial or off-road/);
    assert.throws(()=>tireTypeChange(base,set([4,4,4,4]),{tire:"plasticCore",[option]:true}),/cannot be steelbelted, radial or off-road/);
    assert.equal(tireOptionRefusal({tire:"solid",[option]:true}),"");
  }
  assert.equal(construction({...core,tireFireproof:true}).errors.includes(PLASTIC_CORE_PLAIN),false);
  // The other types' refusals are unchanged.
  assert.equal(tireOptionRefusal({tire:"standard",radial:true,offroad:true}),"Radial and off-road tire options cannot be combined.");
  assert.match(tireOptionRefusal({tire:"standard",slick:true,radial:true}),/racing slick cannot also be/);
  // The paid change fits a full set at the listed price.
  assert.equal(tireTypeChange(base,set([4,4,4,4]),{tire:"plasticCore"}).total,4000);
});

test("four points of damage strip the rubber, and one stripped tire costs a handling class until it is replaced",()=>{
  assert.equal(PLASTIC_CORE_STRIP,4);
  assert.equal(tireStripped({value:22,max:25}),false);
  assert.equal(tireStripped({value:21,max:25}),true);
  assert.equal(tireStripped({value:0,max:25}),true);
  // A wheel shot off stays counted; a position whose tire was taken off whole does not.
  assert.equal(tireStripped({value:0,max:25,missing:true,wheelLost:true}),true);
  assert.equal(tireStripped({value:0,max:25,missing:true}),false);
  const options={plasticCore:true};
  assert.equal(tireCondition(set([25,25,25,22]),options).penalty,0);
  assert.equal(tireCondition(set([25,25,25,21]),options).penalty,1);
  // Two stripped tires cost the same single class.
  assert.equal(tireCondition(set([21,21,25,25]),options).penalty,1);
  // Another tire type with the same damage is unaffected.
  assert.equal(tireCondition(set([21,21,25,25]),{}).penalty,0);
  assert.equal(tireCondition(set([21,21,25,25]),{}).stripped,false);
  // The class is lost when the fourth point lands, and no hazard or handling reset comes with it.
  const events=tireLossEvents(set([25,25,25,22]),set([25,25,25,21]),options);
  assert.deepEqual(events,{stripped:true,classChange:-1,handlingLost:false,hazards:[],forcedCrash:false});
  assert.equal(tireLossEvents(set([25,25,25,21]),set([25,25,25,19]),options).classChange,0);
  assert.equal(tireLossEvents(set([25,25,25,21]),set([25,25,25,19]),options).stripped,false);
  // A stripped tire that is then destroyed adds the bare corner's two classes to the one already lost.
  const gone=tireLossEvents(set([25,25,25,1]),set([25,25,25,0]),options);
  assert.equal(gone.classChange,-2);assert.equal(tireCondition(set([25,25,25,0]),options).penalty,3);
  // A fresh tire in its place gives the class back.
  assert.equal(tireCondition(set([25,25,25,25]),options).penalty,0);
});

test("spikes do it half damage, explosive spikes their full damage, and a jump landing does not hurt it",()=>{
  assert.equal(zoneEffect("spikes",{roll:1,plasticCore:true}).tireHalf,true);
  assert.equal(zoneEffect("spikes",{roll:1,solid:true}).tireHalf,true);
  assert.equal(zoneEffect("spikes",{roll:1}).tireHalf,false);
  // The page for explosive spikes names solid tires only.
  assert.equal(zoneEffect("spikes",{roll:1,plasticCore:true,load:"explosive"}).tireDamage,"1d6+1");
  assert.equal(zoneEffect("spikes",{roll:1,plasticCore:true,load:"explosive"}).tireHalf,false);
  assert.equal(zoneEffect("spikes",{roll:1,solid:true,load:"explosive"}).tireDamage,"1d6-1");
  const landing=jumpLanding({distanceFeet:30,tires:[{id:0,value:25,solid:true}]});
  assert.equal(landing.totalTireDamage,0);assert.equal(landing.tireChecks[0].exemptReason,"solid");
});

test("the sheet offers it only where its publication is allowed, or to a vehicle already on it",()=>{
  assert.equal(offeredTireTypes("standard",{plasticCoreAllowed:false}).includes(PLASTIC_CORE),false);
  assert.equal(offeredTireTypes("standard",{plasticCoreAllowed:true}).includes(PLASTIC_CORE),true);
  assert.equal(offeredTireTypes(PLASTIC_CORE,{plasticCoreAllowed:false}).includes(PLASTIC_CORE),true);
  assert.deepEqual(offeredTireTypes("standard",{plasticCoreAllowed:false}),["standard","reinforced","resistant","solid"]);
  assert.deepEqual(Object.keys(TIRE_TYPE_LABELS),Object.keys(TIRES));
  const types=offer=>offer.types.map(type=>type.value);
  assert.equal(types(tireChangeOffer(base,set([4,4,4,4]),{plasticCoreAllowed:false})).includes(PLASTIC_CORE),false);
  assert.equal(tireChangeOffer(core,set([25,25,25,25]),{plasticCoreAllowed:false}).types.find(type=>type.selected).label,"plastic core");
});

test("in play it is built only where the GM allows the publication, and an older vehicle is untouched",async()=>{
  const person=driver("Driver"),car=vehicle("Hauler",person);game.actors.push(person,car);
  car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
  car.system.design.tire=PLASTIC_CORE;
  await assert.rejects(command("build",car),/A plastic-core tire comes from Compendium, second edition \(1990\), which this world does not allow/);
  allow(true);
  assert.match(await command("build",car),/Initialized Hauler/);
  assert.equal(car.system.installedTires.tire,PLASTIC_CORE);
  assert.ok(car.system.tires.every(tire=>tire.value===25&&tire.max===25));
  allow(false);
  assert.match(await command("build",car),/Recalculated Hauler/);
  // Recalculating a vehicle with a stripped tire keeps the class it lost.
  const whole=car.system.handlingClass;
  car.system.tires[1].value=21;
  await command("build",car);
  assert.equal(car.system.handlingClass,whole-1);
});

test("in play the fourth point of damage to one tire takes a handling class, and only the rubber's last point does",async()=>{
  for(const [start,left,stripped] of [[23,22,false],[22,21,true],[20,19,false]]) {
    resetGameplay();
    const person=driver("Pilot"),car=vehicle("A",person);game.actors.push(person,car);
    car.system.initialized=false;for(const item of [...car.items])car.items.splice(car.items.indexOf(item),1);
    car.system.design.tire=PLASTIC_CORE;allow(true);
    await command("build",car);
    car.system.speed=12.5;
    await command("conditions",car,{surface:"offroad"});
    // Every tire starts the same, so whichever one open country wears (a roll of 4) is the one that counts.
    for(const tire of car.system.tires)tire.value=start;
    // A set already past the fourth point has already lost its class.
    if(start<22)await command("build",car);
    const before=car.system.handlingClass;
    const BaseRoll=Roll;
    globalThis.Roll=class extends BaseRoll {async evaluate(){await super.evaluate();if(this.formula==="2d6")this.total=4;return this;}};
    let report;
    try {report=await command("start");} finally {globalThis.Roll=BaseRoll;}
    assert.equal(Math.min(...car.system.tires.map(tire=>tire.value)),left,report);
    assert.equal(car.system.handlingClass,before-(stripped?1:0),report);
    assert.equal(/down to its core/.test(report),stripped,report);
  }
});
