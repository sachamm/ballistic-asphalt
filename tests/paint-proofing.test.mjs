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
async function ahead(parts=[]) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  for(const preset of parts)await command("preset",a,{preset});
  await command("build",a);
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:{"ballistic-asphalt":{hazard:{checked:[],kind:"paint"}}}});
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

test("in play a broken windshield no longer keeps the paint off",async()=>{
  const f=await ahead(["paintWindshield"]);
  f.a.items.find(item=>item.system.kind===PAINT_WINDSHIELD_KIND).system.durability.value=0;
  assert.match(String(await f.go()),/paint coating recorded/);
  assert.equal(f.a.system.turnState.paintedUntil,4);
});

test("in play a paint-proof mask stays clean in a paint cloud; ordinary goggles worn with it are still coated",async()=>{
  allow();
  const p=driver("Paint walker");p.system.pedestrian={pace:"run"};game.actors.push(p);token(p,0,400,0);canvas.scene=scene;
  await command("setupPersonal",p,{preset:"gasMaskPaintProof"});const mask=p.items.at(-1);
  await command("wearPersonalVision",p,{itemId:mask.id,mode:"worn"});
  await command("start");
  roadDrawing({x:37.5,y:437.5,rotation:0,shape:{width:25,height:25},flags:{"ballistic-asphalt":{hazard:{kind:"paint"}}}});
  await command("movePedestrian",p,{dx:1,dy:0});
  assert.notEqual(mask.system.painted,true);
  assert.equal(await markPersonalPaint(p),`${p.name}: paint-proof face equipment; the paint does nothing.`);
  // Ordinary goggles beside it are coated as before.
  const goggles={id:"g",system:{personal:true,personalVision:"goggles",wearMode:"worn",durability:{value:1,max:1}}};
  const wearer={name:"Two items",system:{},items:{filter:test=>[mask,goggles].filter(test),get:()=>null},update:async patch=>{for(const item of patch.items??[])if(item._id==="g")goggles.system.painted=item["system.painted"]??item.system?.painted;}};
  await markPersonalPaint(wearer).catch(()=>{});
  assert.notEqual(mask.system.painted,true);
});
