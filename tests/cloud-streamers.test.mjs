// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 79: the gas streamer and its three loads (#27 step 4). Numbers were read
// from the page image. The fixture's scene is 100 pixels to the inch; its car is 1/2 inch wide and 1 inch long.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {STREAMER_COUNTERS,cloudStreamer,smokeLineKind,smokeLineLength} from "../module/rules/smoke-rockets.mjs";
import {eligibleTripodPresets} from "../module/rules/personal-tripods.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [field, price of a load, weight of a load, loaded price, loaded weight]
const STREAMERS={smokeStreamer:["smoke",50,25,200,100],tearGasStreamer:["irritant",100,25,300,100],paintStreamer:["paint",50,10,200,70]};

test("the streamer is one weapon sold with one of three loads, two shots each",()=>{
  assert.equal(STREAMER_COUNTERS,5);
  for(const [key,[field,perShot,shotWeight,loaded,loadedWeight]] of Object.entries(STREAMERS)) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:79},key);
    assert.deepEqual([data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.damage,data.smokeLine,data.lineKind],[1,100,50,1,2,perShot,shotWeight,"0",5,field],key);
    assert.deepEqual([data.cost+2*data.ammoCost,data.weight+2*data.ammoWeight],[loaded,loadedWeight],key);
    assert.deepEqual([cloudStreamer(data),smokeLineKind(data),smokeLineLength(data)],[true,field,5],key);
    assert.equal(weaponDeclarationClass(data),"droppedGas",key);
    assert.deepEqual([...equipmentGateFor(key).readyActions],["standardFire"],key);
  }
  assert.equal(PRESETS.tearGasStreamer.system.gasLoad,true);
  // The flame streamer is a weapon of its own (tests/flame-clouds.test.mjs); hot smoke is in tests/sand-and-hot-smoke.test.mjs.
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.lineKind&&PRESETS[key].system.lineKind!=="flameCloud"&&sourceOf(PRESETS[key]).publication===BOOK).sort(),Object.keys(STREAMERS).sort());
  assert.equal(cloudStreamer(PRESETS.launcherSmokeRocket?.system??{smokeLine:4}),false,"a smoke rocket is not a streamer");
  assert.deepEqual([smokeLineKind({smokeLine:4}),smokeLineKind({smokeLine:4,gasLoad:true}),smokeLineKind({smokeLine:4,lineKind:"mud"})],["smoke","irritant","smoke"]);
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
  assert.equal(eligibleTripodPresets().some(key=>PRESETS[key].system.lineKind),false);
});

// The car is at x 1000-1050, y 1000-1100 px, facing up the scene: center (10.25, 10.5) inches.
async function streamer(preset,mount) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,1000,1000,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const item=a.items.at(-1);item.system.mount=mount;
  await command("start");
  const fire=(x,y)=>command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id,targetType:"ground",groundX:x,groundY:y});
  return {p,a,t,item,fire};
}
const boxes=()=>[...scene.drawings].map(drawing=>[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height,drawing.rotation]);
const kinds=()=>[...scene.drawings].map(drawing=>drawing.getFlag(ID,"hazard").kind);

test("in play a right-mounted streamer lays five smoke counters straight out from that side, with no roll",async()=>{
  const {item,fire}=await streamer("smokeStreamer","right");
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  let report;
  try{report=await fire(20,10.5);}finally{globalThis.Roll=BaseRoll;}
  assert.match(report,/smoke line of 5 counters from its side placed/);
  assert.deepEqual(rolled,[]);assert.equal(saved.pending.length,0);
  assert.equal(item.system.ammunition.value,1);
  // The car's right edge is at 10.5 inches; counters are 1 inch long, end to end, turned to lie along the line.
  assert.deepEqual(boxes(),[0,1,2,3,4].map(index=>[1075+index*100,1000,50,100,90]));
  assert.deepEqual(kinds(),Array(5).fill("smoke"));
});

test("in play the tear gas and paint loads lay their own clouds, and paint clears as a paint cloud does",async()=>{
  const gas=await streamer("tearGasStreamer","rear");
  await gas.fire(10.25,20);
  assert.deepEqual(kinds(),Array(5).fill("irritant"));
  assert.deepEqual(boxes().map(box=>box[1]),[1100,1200,1300,1400,1500],"straight back from the rear edge");
  resetGameplay();
  const paint=await streamer("paintStreamer","front");
  await paint.fire(10.25,2);
  assert.deepEqual(kinds(),Array(5).fill("paint"));
  assert.deepEqual([...scene.drawings].map(drawing=>drawing.fillColor),Array(5).fill("#c9a34b"));
  const expires=[...scene.drawings].map(drawing=>drawing.getFlag(ID,"hazard").expiresPhase);
  assert.deepEqual(expires,Array(5).fill(10),"the end of the next turn, as for a dropped paint cloud");
  await phases(10);
  assert.equal(scene.drawings.length,0);
});

test("in play the line can be aimed inside its side's arc and not outside it; a target is not accepted",async()=>{
  const {a,p,t,item,fire}=await streamer("smokeStreamer","right");
  await assert.rejects(fire(10.25,2),/outside the weapon's firing arc/);
  assert.equal(item.system.ammunition.value,2);assert.equal(scene.drawings.length,0);
  await assert.rejects(command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id}),/Choose a ground point: a gas streamer lays its line/);
  // Angled forward but still to the right.
  const report=await fire(14.25,7.5);
  assert.match(report,/smoke line of 5 counters/);
  assert.equal(scene.drawings.length,5);
  const [first]=[...scene.drawings];
  assert.ok(Math.abs(first.rotation-53.13)<0.01);
});

test("in play a streamer holds two shots and fires once a turn",async()=>{
  const {item,fire}=await streamer("smokeStreamer","left");
  await fire(2,10.5);
  await assert.rejects(fire(2,10.5),/already/);
  await phases(5);
  await fire(2,10.5);
  assert.equal(item.system.ammunition.value,0);assert.equal(scene.drawings.length,10);
  await phases(5);
  await assert.rejects(fire(2,10.5));
});

test("automatic fire is refused for a streamer, since its timing is not built",async()=>{
  const {a,p,item}=await streamer("smokeStreamer","right");
  await assert.rejects(command("automatic",a,{itemId:item.id,person:p.id}),/gas streamer's automatic fire is not supported yet/);
  assert.equal(item.system.automatic??false,false);
});
