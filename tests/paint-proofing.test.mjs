// SPDX-License-Identifier: GPL-3.0-only
// Paint-proof windshield and the same treatment on a mask or helmet (Compendium, second edition, 1990, p. 90;
// issue #27). Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {PAINT_WINDSHIELD_KIND,PAINT_PROOF_SOURCE,PAINT_WINDSHIELD_COST,PAINT_PROOF_GEAR_COST,paintWindshieldFitted,paintProofGear} from "../module/rules/paint-proofing.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {markPersonalPaint} from "../module/services/personal-vision.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("the windshield costs $1,000 with no weight or space; the gear treatment adds $100",()=>{
  const preset=PRESETS.paintWindshield,data=preset.system;
  assert.deepEqual(PAINT_PROOF_SOURCE,{publication:BOOK,page:90});assert.deepEqual(sourceOf(preset),PAINT_PROOF_SOURCE);
  assert.deepEqual([data.kind,data.cost,data.weight,data.spaces],[PAINT_WINDSHIELD_KIND,1000,0,0]);
  assert.deepEqual([PAINT_WINDSHIELD_COST,PAINT_PROOF_GEAR_COST],[1000,100]);
  assert.deepEqual([...equipmentGateFor("paintWindshield").readyActions],["passive"]);
  const plain=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
  assert.deepEqual([built.cost-plain.cost,built.weight-plain.weight,built.spaces-plain.spaces],[1000,0,0]);
  for(const [key,base] of [["gasMaskPaintProof","gasMask"],["nightMaskPaintProof","nightMask"],["improvedArmorPaintProof","improvedArmor"]]) {
    const gear=PERSONAL_PRESETS[key],from=PERSONAL_PRESETS[base];
    assert.deepEqual(sourceOf(gear),PAINT_PROOF_SOURCE,key);
    assert.equal(gear.system.cost,from.system.cost+PAINT_PROOF_GEAR_COST,key);
    assert.equal(paintProofGear(gear),true,key);assert.equal(paintProofGear(from),false,base);
    const {cost,paintProof,personalProfile,...rest}=gear.system,{cost:baseCost,personalProfile:baseProfile,...baseRest}=from.system;
    assert.deepEqual(rest,baseRest,`${key} is otherwise the same item`);
    assert.notEqual(gear.name,from.name);
  }
  assert.deepEqual(Object.keys(PERSONAL_PRESETS).filter(key=>paintProofGear(PERSONAL_PRESETS[key])).sort(),["gasMaskPaintProof","improvedArmorPaintProof","nightMaskPaintProof"]);
});

test("a windshield counts while fitted and whole",()=>{
  const part=(extra={})=>({system:{...structuredClone(PRESETS.paintWindshield.system),location:"equipment",...extra}});
  assert.deepEqual([paintWindshieldFitted([part()]),paintWindshieldFitted([part({location:"cargo"})]),paintWindshieldFitted([part({onSidecar:true})]),paintWindshieldFitted([part({durability:{value:0,max:1}})]),paintWindshieldFitted([]),paintWindshieldFitted(undefined)],[true,false,false,false,false,false]);
});

// A car with a half-inch paint cloud straight ahead of it.
async function ahead(parts=[],load) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  for(const preset of parts)await command("preset",a,{preset});
  await command("build",a);
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{checked:[],kind:"paint",...(load?{load}:{})}}}});
  await command("start");a.system.speed=10;
  return {a,go:()=>command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1})};
}

test("in play a paint cloud coats a car without the windshield and does nothing to one with it",async()=>{
  const bare=await ahead();
  assert.match(String(await bare.go()),/paint coating recorded/);
  assert.equal(bare.a.system.turnState.paintedUntil,4);
  resetGameplay();
  const proof=await ahead(["paintWindshield"]),report=String(await proof.go());
  assert.match(report,/paint-proof windshield; the paint cloud does nothing/);assert.doesNotMatch(report,/coating recorded/);
  assert.equal(proof.a.system.turnState.paintedUntil??0,0);assert.notEqual(proof.a.system.turnState.glowing,true);
});

test("in play a glow paint cloud marks a car without the windshield and not one with it",async()=>{
  const bare=await ahead([],"glow");
  assert.match(String(await bare.go()),/glow paint coating recorded/);
  assert.equal(bare.a.system.turnState.glowing,true);
  resetGameplay();
  const proof=await ahead(["paintWindshield"],"glow");
  assert.match(String(await proof.go()),/paint-proof windshield; the paint cloud does nothing/);
  assert.notEqual(proof.a.system.turnState.glowing,true);assert.equal(proof.a.system.turnState.paintedUntil??0,0);
});

test("in play a broken windshield no longer keeps the paint off",async()=>{
  const f=await ahead(["paintWindshield"]);
  f.a.items.find(item=>item.system.kind===PAINT_WINDSHIELD_KIND).system.durability.value=0;
  assert.match(String(await f.go()),/paint coating recorded/);
  assert.equal(f.a.system.turnState.paintedUntil,4);
});

// A walker one step from a quarter-inch paint cloud, wearing the listed face equipment.
async function walker(presets) {
  allow();
  const p=driver("Paint walker");p.system.pedestrian={pace:"run"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  const items=[];
  for(const preset of presets){await command("setupPersonal",p,{preset});items.push(p.items.at(-1));await command("wearPersonalVision",p,{itemId:items.at(-1).id,mode:"worn"});}
  await command("start");
  roadDrawing({x:37.5,y:437.5,rotation:0,shape:{width:25,height:25},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});
  return {p,items,step:()=>command("movePedestrian",p,{dx:1,dy:0})};
}

test("in play a paint-proof mask stays clean in a paint cloud, where a plain one is coated",async()=>{
  const plain=await walker(["gasMask"]);
  assert.match(String(await plain.step()),/paint recorded on worn face equipment/);
  assert.equal(plain.items[0].system.painted,true);
  resetGameplay();
  const proof=await walker(["gasMaskPaintProof"]);
  assert.match(String(await proof.step()),/paint-proof face equipment; the paint does nothing/);
  assert.notEqual(proof.items[0].system.painted,true);
});

test("in play ordinary goggles worn with a paint-proof mask are still coated",async()=>{
  const {items:[mask,goggles],step}=await walker(["gasMaskPaintProof","nightGoggles"]);
  assert.match(String(await step()),/paint recorded on worn face equipment/);
  assert.notEqual(mask.system.painted,true);assert.equal(goggles.system.painted,true);
});

test("in play the six-point armor's paint-proof helmet stays clean, where the plain helmet is coated",async()=>{
  for(const [preset,coated] of [["improvedArmor",true],["improvedArmorPaintProof",false]]) {
    resetGameplay();allow();
    const p=driver("Armored walker");game.actors.push(p);
    await command("setupPersonal",p,{preset});const armor=p.items.at(-1);
    Object.assign(p.system,{bodyArmorType:"improved",bodyArmor:{value:6,max:6},wornArmor:armor.id});
    const report=await markPersonalPaint(p);
    assert.match(report,coated?/paint recorded on worn face equipment/:/paint-proof face equipment; the paint does nothing/,preset);
    assert.equal(armor.system.painted===true,coated,preset);
  }
});

// Sacha, 2026-12-25: the paint-proofing also keeps off the paint of a paint grenade.
// A grenadier beside the road throws an impact-fused paint grenade onto the square ahead of a car.
async function grenadeAhead(parts=[]) {
  allow();
  const p=driver("Pilot"),g=driver("Grenadier"),a=vehicle("A",p);
  g.system.campaign={funds:100,log:[]};g.system.pedestrian={pace:"stationary"};
  game.actors.push(p,g,a);const t=token(a,0,400,0);token(g,25,275,0);canvas.scene=scene;
  for(const preset of parts)await command("preset",a,{preset});
  await command("build",a);await command("buyPersonal",g,{preset:"paintGrenade",impactFuse:true});const grenade=g.items.at(-1);
  await command("start");
  assert.match(String(await command("throwGrenade",g,{itemId:grenade.id,x:0.5,y:3.25})),/placed without a landing roll/);
  assert.equal(scene.drawings.at(-1).flags["ballistic-asphalt"].hazard.kind,"paint");
  a.system.speed=10;
  return {a,go:()=>command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1})};
}

test("in play a paint grenade's paint coats a car without the windshield and does nothing to one with it",async()=>{
  const bare=await grenadeAhead();
  assert.match(String(await bare.go()),/paint coating recorded/);
  assert.equal(bare.a.system.turnState.paintedUntil,4);
  resetGameplay();
  const proof=await grenadeAhead(["paintWindshield"]),report=String(await proof.go());
  assert.match(report,/paint-proof windshield; the paint cloud does nothing/);assert.doesNotMatch(report,/coating recorded/);
  assert.equal(proof.a.system.turnState.paintedUntil??0,0);
});

test("in play a paint-proof mask stays clean in a paint grenade's paint, where a plain one is coated",async()=>{
  for(const [preset,coated] of [["gasMask",true],["gasMaskPaintProof",false]]) {
    resetGameplay();allow();
    const p=driver("Paint walker"),g=driver("Grenadier");p.system.pedestrian={pace:"run"};
    g.system.campaign={funds:100,log:[]};g.system.pedestrian={pace:"stationary"};
    game.actors.push(p,g);token(p,0,400,0);token(g,75,400,0);canvas.scene=scene;
    await command("setupPersonal",p,{preset});const mask=p.items.at(-1);await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});
    await command("buyPersonal",g,{preset:"paintGrenade",impactFuse:true});const grenade=g.items.at(-1);
    // The walker stands still this phase, the grenade is placed, and the walker steps in next phase.
    await command("start");await command("finishPedestrianMove",p);
    assert.match(String(await command("throwGrenade",g,{itemId:grenade.id,x:1,y:4.5})),/placed without a landing roll/);
    assert.notEqual(mask.system.painted,true,`${preset}: clean before stepping in`);
    await command("next");
    const report=String(await command("movePedestrian",p,{dx:1,dy:0}));
    assert.match(report,coated?/paint recorded on worn face equipment/:/paint-proof face equipment; the paint does nothing/);
    assert.equal(mask.system.painted===true,coated,preset);
  }
});
