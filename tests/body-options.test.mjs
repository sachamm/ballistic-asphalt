// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 50-51: streamlining and sloped armor (#27 step 9). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {construction,originalConstruction,BODIES} from "../module/rules/construction.mjs";
import {PRESETS} from "../module/data/equipment.mjs";
import {BODY_OPTIONS_SOURCE,STREAMLINE_MILEAGE,shapedMileage,STREAMLINE_COST,STREAMLINE_SPEED,SLOPE_ARMOR_COST,SLOPE_TO_HIT,SHAPE_LOCKED,spaceLossShare,shapedSpaces,streamlinedTopSpeed,slopeModifier} from "../module/rules/body-options.mjs";
import {armorPurchaseQuote,partPurchaseQuote} from "../module/rules/purchases.mjs";
import {publicationSettingKey} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,gun,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);
const armor={front:10,rear:10,left:10,right:10,top:5,underbody:5};

test("the page's figures",()=>{
  assert.deepEqual(BODY_OPTIONS_SOURCE,{publication:BOOK,page:51});
  assert.deepEqual([STREAMLINE_COST,STREAMLINE_SPEED,SLOPE_ARMOR_COST,SLOPE_TO_HIT],[0.5,1.1,1.1,-1]);
  assert.deepEqual([spaceLossShare(),spaceLossShare({streamlined:true}),spaceLossShare({sloped:true}),spaceLossShare({streamlined:true,sloped:true})],[0,0.1,0.1,0.15]);
});

test("a streamlined vehicle gets a tenth more miles to the gallon",()=>{
  assert.equal(STREAMLINE_MILEAGE,1.1);
  assert.deepEqual([shapedMileage(30,true),shapedMileage(7,true),shapedMileage(14,true)],[33,7.7,15.4]);
  assert.equal(shapedMileage(30,false),30);
});

test("space lost is a tenth rounded up, fifteen hundredths for both, with the cargo area separate",()=>{
  // 13 spaces lose 2 (1.3 rounded up); 10 lose exactly 1; 7 lose 1; 24 lose 3; both on 13 lose 2 (1.95), on 24 lose 4 (3.6).
  assert.deepEqual([13,10,7,24,0].map(spaces=>shapedSpaces(spaces,{streamlined:true})),[11,9,6,21,0]);
  assert.deepEqual([13,24,20].map(spaces=>shapedSpaces(spaces,{streamlined:true,sloped:true})),[11,20,17]);
  assert.equal(shapedSpaces(13,{}),13);
  const plain=construction({body:"pickup",items:[]}),streamlined=construction({body:"pickup",streamlined:true,items:[]}),both=construction({body:"pickup",streamlined:true,sloped:true,items:[]});
  assert.deepEqual([plain.spaces,plain.cargoSpaces],[BODIES.pickup[3],BODIES.pickup[4]]);
  assert.deepEqual([streamlined.spaces,streamlined.cargoSpaces],[shapedSpaces(BODIES.pickup[3],{streamlined:true}),shapedSpaces(BODIES.pickup[4],{streamlined:true})]);
  assert.deepEqual([both.spaces,both.cargoSpaces],[shapedSpaces(BODIES.pickup[3],{streamlined:true,sloped:true}),shapedSpaces(BODIES.pickup[4],{streamlined:true,sloped:true})]);
  assert.ok(streamlined.spaces<plain.spaces&&streamlined.cargoSpaces<plain.cargoSpaces);
});

test("streamlining costs half the body's price, weighs nothing and adds a tenth to the top speed",()=>{
  for(const body of ["midsize","luxury","van","trikeMedium"]) {
    const plain=construction({body,armor,items:[]}),streamlined=construction({body,armor,streamlined:true,items:[]});
    assert.equal(streamlined.cost-plain.cost,Math.round(BODIES[body][0]*0.5),body);
    assert.equal(streamlined.weight,plain.weight,body);
    assert.equal(streamlined.topSpeed,streamlinedTopSpeed(plain.topSpeed),body);
    assert.equal(streamlined.handlingClass,plain.handlingClass,body);
  }
  assert.deepEqual([streamlinedTopSpeed(100),streamlinedTopSpeed(120),streamlinedTopSpeed(137.5),streamlinedTopSpeed(62.5)],[110,130,150,67.5]);
  // The chassis and suspension prices are still worked out from the body's own price.
  const heavy=construction({body:"midsize",chassis:"heavy",items:[]}),heavyStreamlined=construction({body:"midsize",chassis:"heavy",streamlined:true,items:[]});
  assert.equal(heavyStreamlined.cost-heavy.cost,300);
  assert.ok(construction({body:"formulaOne",streamlined:true,items:[]}).errors.includes("A racing body cannot be streamlined."));
  assert.ok(!construction({body:"midsize",streamlined:true,items:[]}).errors.includes("A racing body cannot be streamlined."));
});

test("sloped armor adds a tenth to the price of all armor, a ram face included, and no weight",()=>{
  const plain=construction({body:"midsize",armor,items:[]}),sloped=construction({body:"midsize",armor,sloped:true,items:[]});
  // 50 points at $16 a point: $800, so $80 more.
  assert.equal(sloped.cost-plain.cost,80);
  assert.equal(sloped.weight,plain.weight);
  assert.equal(sloped.topSpeed,plain.topSpeed);
  const metal={front:2},plainMetal=construction({body:"midsize",armor,metal,items:[]}),slopedMetal=construction({body:"midsize",armor,metal,sloped:true,items:[]});
  assert.equal(slopedMetal.cost-plainMetal.cost,Math.round((800+2*16*2.5)*0.1));
  const ram=[{type:"component",system:{...structuredClone(PRESETS.ramplate.system)}}];
  const plainRam=construction({body:"midsize",armor,items:ram}),slopedRam=construction({body:"midsize",armor,sloped:true,items:ram});
  // The ram face is one and a half times the front armor's price: $240, so $24 more, on top of the $80.
  assert.equal(slopedRam.cost-plainRam.cost,104);
  // A fireproof vehicle pays the tenth on its dearer armor.
  const fire=construction({body:"midsize",armor,armorType:"fireproof",items:[]}),fireSloped=construction({body:"midsize",armor,armorType:"fireproof",sloped:true,items:[]});
  assert.equal(fireSloped.cost-fire.cost,160);
});

test("a design that no longer fits in the smaller interior is refused",()=>{
  const guns=count=>Array.from({length:count},(_,index)=>({type:"weapon",system:{...structuredClone(PRESETS.gun.system),mount:["front","rear","left","right"][index%4]}}));
  const fits=construction({body:"midsize",items:guns(4)});
  assert.ok(!fits.errors.includes("Interior space exceeded."));
  const spare=fits.spaces-fits.usedSpaces;
  const full=construction({body:"midsize",items:[...guns(4),{type:"component",system:{kind:"accessory",spaces:spare,cost:0,weight:0}}]});
  assert.ok(!full.errors.includes("Interior space exceeded."));
  assert.ok(construction({body:"midsize",sloped:true,items:[...guns(4),{type:"component",system:{kind:"accessory",spaces:spare,cost:0,weight:0}}]}).errors.includes("Interior space exceeded."));
});

test("a shot at sloped armor is at -1: the body or a turret, never a tire, and not a facing with no armor left",()=>{
  assert.equal(slopeModifier({sloped:true,targetType:"body",facingArmor:5}),-1);
  assert.equal(slopeModifier({sloped:true,targetType:"turret",facingArmor:1}),-1);
  assert.equal(slopeModifier({sloped:true,targetType:"tire",facingArmor:5}),0);
  assert.equal(slopeModifier({sloped:true,targetType:"searchlight",facingArmor:5}),0);
  assert.equal(slopeModifier({sloped:true,targetType:"body",facingArmor:0}),0);
  assert.equal(slopeModifier({sloped:false,targetType:"body",facingArmor:5}),0);
  assert.equal(slopeModifier(),0);
});

test("buying armor for a sloped vehicle costs a tenth more a point",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",plant:"car3",tire:"resistant",armorType:"plastic",wheels:4};
  const quote=extra=>armorPurchaseQuote({design:{...design,...extra},facing:"front",points:5,currentArmor:10,layer:"plastic"});
  const plain=quote({}),sloped=quote({sloped:true});
  assert.ok(Math.abs(sloped.base-plain.base*1.1)<0.011,`${plain.base} -> ${sloped.base}`);
  assert.equal(sloped.weight,plain.weight);
  // A ram face bought later is priced from the sloped armor too: one and a half times ten points at $16, then a tenth more.
  const ram={type:"component",system:structuredClone(PRESETS.ramplate.system)},face={front:{value:10,max:10,metal:0,metalMax:0}};
  const bought=extra=>partPurchaseQuote(ram,{design:{...design,...extra},armor:face});
  assert.deepEqual([bought({}).base,bought({sloped:true}).base],[240,264]);
});

test("the options are part of the original design: recorded at the first build and locked after it",()=>{
  const design={body:"midsize",chassis:"standard",suspension:"heavy",wheels:4,streamlined:true};
  const first=originalConstruction(design);
  assert.deepEqual([first.shapeRecorded,first.streamlined,first.sloped],[true,true,false]);
  assert.deepEqual(originalConstruction(design,first),first);
  assert.throws(()=>originalConstruction({...design,streamlined:false},first),error=>error.message===SHAPE_LOCKED);
  assert.throws(()=>originalConstruction({...design,sloped:true},first),error=>error.message===SHAPE_LOCKED);
  // A vehicle built before the options existed has neither, and cannot gain one by editing its design.
  const {shapeRecorded,streamlined,sloped,...old}=originalConstruction({...design,streamlined:false});
  assert.deepEqual(originalConstruction({...design,streamlined:false},old),{...old,shapeRecorded:true,streamlined:false,sloped:false});
  assert.throws(()=>originalConstruction(design,old),error=>error.message===SHAPE_LOCKED);
});

const turn=async()=>{for(let i=0;i<5;i++)await command("next");};

test("in play the first build needs the book, records the options and applies them; a later build cannot change them",async()=>{
  const p=driver("Pilot");let a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);const before=a.system.topSpeed;
  const b=vehicle("B",driver("Other")),c=vehicle("C",driver("Third"));game.actors.push(b,c);token(b,0,800,0);token(c,0,1200,0);
  b.system.design.streamlined=true;b.system.design.sloped=true;c.system.design.sloped=true;
  await assert.rejects(command("build",b),/Streamlining/);
  await assert.rejects(command("build",c),/Sloped armor/);
  allow();
  await command("build",b);
  assert.equal(b.system.topSpeed,streamlinedTopSpeed(before));
  a.system.design.streamlined=true;
  await assert.rejects(command("build",a),error=>error.message===SHAPE_LOCKED,"a vehicle already built cannot gain it");
  a.system.design.streamlined=false;
  a=b;
  assert.deepEqual([a.system.originalConstruction.shapeRecorded,a.system.originalConstruction.streamlined,a.system.originalConstruction.sloped],[true,true,true]);
  assert.ok(a.system.topSpeed>0);
  a.system.design.streamlined=false;
  await assert.rejects(command("build",a),error=>error.message===SHAPE_LOCKED);
  a.system.design.streamlined=true;
  await command("build",a);
});

test("in play a shot at a sloped vehicle's body is at -1, a shot at its tire is not",async()=>{
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const weapon=await gun(a);
  b.system.design.sloped=true;
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  const fire=extra=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier:0,...extra});
  const other=report=>Number(/"other":(-?\d+)/.exec(String(report))[1]);
  assert.equal(other(await fire({})),-1);
  await turn();
  assert.equal(other(await fire({targetType:"tire",tire:0})),0);
  await turn();
  b.system.armor.front.value=0;b.system.armor.front.metal=0;
  assert.equal(other(await fire({})),0,"the front has no armor left to slope");
});
