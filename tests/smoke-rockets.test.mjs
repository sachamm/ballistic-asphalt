// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 81: smoke and tear gas rockets (#27 step 3). The line's place beside the
// firing vehicle is from Catalog from Hell (1992), p. 33. The fixture's scene is 100 pixels to the inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,AMMUNITION_VARIANTS,ammunitionVariantKey,searchEquipment} from "../module/data/equipment.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {auditEquipmentPresets,equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {smokeLine,smokeLineCounters,smokeLineLength,smokeLineKind} from "../module/rules/smoke-rockets.mjs";
import {eligibleTripodPresets} from "../module/rules/personal-tripods.mjs";
import {allowedPublications,publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,saved,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// weapon: [counters, plain price, plain weight, plain price of a round, plain weight of a round]
const ROCKETS={miniRocket:[2,50,20,0,0],lightRocket:[2,75,25,0,0],mediumRocket:[4,140,50,0,0],rocket:[6,200,100,0,0],rocketPod:[2,450,150,0,0],microLauncher:[2,750,100,20,2.5],launcher:[4,1000,200,35,5]};

test("a smoke rocket lays two counters for each die of the plain rocket",()=>{
  assert.deepEqual(["3d6","2d6","1d6","1d6-1","0","2"].map(smokeLineCounters),[6,4,2,2,0,0]);
  assert.deepEqual([smokeLineLength({smokeLine:4}),smokeLineLength({}),smokeLineLength(undefined),smokeLineLength({smokeLine:0})],[4,0,0,0]);
  assert.deepEqual([smokeLineKind({}),smokeLineKind({gasLoad:true})],["smoke","irritant"]);
});

test("each rocket weapon is sold with smoke at the plain price and with tear gas at twice it",()=>{
  for(const [weapon,[counters,cost,weight,perShot,shotWeight]] of Object.entries(ROCKETS)) {
    const smoke=PRESETS[ammunitionVariantKey(weapon,"smokeRocket")],gas=PRESETS[ammunitionVariantKey(weapon,"tearGasRocket")];
    for(const preset of [smoke,gas]) {
      assert.deepEqual(sourceOf(preset),{publication:BOOK,page:81},weapon);
      assert.deepEqual([preset.system.damage,preset.system.burst,preset.system.burstRadius,preset.system.smokeLine,preset.system.weight,preset.system.ammoWeight],["0",false,undefined,counters,weight,shotWeight],weapon);
      assert.deepEqual([...equipmentGateFor(Object.keys(PRESETS).find(key=>PRESETS[key]===preset)).readyActions],["standardFire"],weapon);
    }
    assert.deepEqual([smoke.system.cost,smoke.system.ammoCost,smoke.system.gasLoad],[cost,perShot,undefined],weapon);
    assert.deepEqual([gas.system.cost,gas.system.ammoCost,gas.system.gasLoad],perShot?[cost,perShot*2,true]:[cost*2,0,true],weapon);
    assert.equal(smoke.name,`${PRESETS[weapon].name}, smoke warhead`);assert.equal(gas.name,`${PRESETS[weapon].name}, tear gas warhead`);
  }
  assert.deepEqual([...AMMUNITION_VARIANTS.smokeRocket.weapons].sort(),Object.keys(ROCKETS).sort());
  assert.deepEqual([...AMMUNITION_VARIANTS.tearGasRocket.weapons].sort(),Object.keys(ROCKETS).sort());
  assert.equal(Object.values(PRESETS).filter(preset=>preset.system.smokeLine).length,14);
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
  assert.equal(eligibleTripodPresets().some(key=>PRESETS[key].system.smokeLine),false,"a tripod has no vehicle side to lay the line from");
  assert.equal(searchEquipment("warhead").some(entry=>/smoke|tear gas/.test(entry.label)),false);
  assert.equal(searchEquipment("smoke warhead","weapon",{allowed:allowedPublications({[BOOK]:true})}).length,7);
});

test("the line starts where its direction leaves the counter and runs on end to end",()=>{
  const car={pose:{x:10,y:10,rotation:0},length:1,width:0.5};
  // Straight ahead of a counter facing up the page: out of its front edge.
  let line=smokeLine(car,{x:10,y:2},3);
  assert.equal(Math.abs(line.bearing),0);assert.equal(line.edge,0.5);
  assert.deepEqual(line.counters.map(point=>[point.x,point.y]),[[10,9],[10,8],[10,7]]);
  // To its right: out of its side, a quarter inch from the center.
  line=smokeLine(car,{x:20,y:10},2);
  assert.equal(line.bearing,90);assert.equal(line.edge,0.25);
  assert.deepEqual(line.counters.map(point=>[point.x,point.y]),[[10.75,10],[11.75,10]]);
  // A turned counter: the same side, measured from its own heading.
  line=smokeLine({...car,pose:{x:10,y:10,rotation:90}},{x:10,y:0},1);
  assert.ok(Math.abs(line.edge-0.25)<1e-9);assert.ok(Math.abs(line.counters[0].y-9.25)<1e-9);
  // Along a diagonal the edge is reached at the nearer of the two sides.
  line=smokeLine(car,{x:11,y:9},1);
  assert.ok(Math.abs(line.edge-0.25*Math.SQRT2)<1e-9);assert.equal(Math.round(line.bearing),45);
  assert.throws(()=>smokeLine(car,{x:10,y:10},2),/away from the vehicle's center/);
  assert.throws(()=>smokeLine(car,{x:10,y:2},0),/Smoke counters/);
});

async function armed(preset,{mount="front"}={}) {
  allow();
  const p=driver("Gunner"),a=vehicle("Smoke car",p);game.actors.push(p,a);
  const t=token(a,500,500,0);canvas.scene=scene;
  await command("preset",a,{preset});const weapon=a.items.at(-1);weapon.system.mount=mount;
  await command("build",a);await command("start");
  return {p,a,t,weapon};
}
const hazards=()=>[...scene.drawings].map(drawing=>drawing.flags["ballistic-asphalt"].hazard);

test("a medium smoke rocket lays four smoke counters ahead of the car and rolls nothing",async()=>{
  const {p,a,t,weapon}=await armed("mediumRocketSmokeRocket");
  const rolled=[],BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){rolled.push(this.formula);return super.evaluate();}};
  const pose={x:(t.x+25)/100,y:(t.y+50)/100};
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:pose.x,groundY:pose.y-3});
  assert.match(report,/smoke line of 4 counters from its side placed\./);
  assert.deepEqual(rolled,[]);assert.equal(saved.pending.length,0);
  assert.equal(scene.drawings.length,4);
  assert.deepEqual(hazards().map(hazard=>hazard.kind),["smoke","smoke","smoke","smoke"]);
  assert.equal(weapon.system.ammunition.value,0);
  // End to end: each counter 1 inch long and half an inch wide, an inch apart along the line.
  // The first touches the car's front edge (the counter's top is at 500), and each follows the one before.
  assert.deepEqual([...scene.drawings].map(drawing=>[Math.round(drawing.x),Math.round(drawing.y),Math.round(drawing.rotation)]),[[500,400,0],[500,300,0],[500,200,0],[500,100,0]]);
  assert.deepEqual([...scene.drawings].map(drawing=>[drawing.shape.width,drawing.shape.height]),Array(4).fill([50,100]));
});

test("a tear gas launcher lays tear gas, at a direction inside its arc only, and needs a ground point",async()=>{
  const {p,a,t,weapon}=await armed("launcherTearGasRocket");
  const pose={x:(t.x+25)/100,y:(t.y+50)/100};
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetUuid:t.uuid}),/Choose a ground point/);
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:pose.x,groundY:pose.y+3}),/outside the weapon's firing arc/);
  assert.equal(scene.drawings.length,0);assert.equal(weapon.system.ammunition.value,10,"a refused shot spends nothing");
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:pose.x,groundY:pose.y-3});
  assert.match(report,/tear gas line of 4 counters/);
  assert.deepEqual(hazards().map(hazard=>hazard.kind),Array(4).fill("irritant"));
  assert.equal(weapon.system.ammunition.value,9);
});

test("a six-rocket smoke pod lays its overlapped two-inch line once and is used up",async()=>{
  const {p,a,t,weapon}=await armed("rocketPodSmokeRocket");
  const pose={x:(t.x+25)/100,y:(t.y+50)/100};
  const report=await command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:pose.x,groundY:pose.y-3});
  assert.match(report,/smoke line of 2 counters/);assert.equal(scene.drawings.length,2);
  assert.equal(weapon.system.rockets,0);
  await phases(5);
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:pose.x,groundY:pose.y-3}),/no live rockets|empty/);
});

test("an ordinary rocket still refuses a ground point",async()=>{
  const {p,a,t,weapon}=await armed("mediumRocket");
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:6,groundY:3}),/no supported ground effect/);
});

test("fired unaimed along its fixed line, a right-mounted smoke rocket lays its line straight out of that side",async()=>{
  const {p,a,t,weapon}=await armed("lightRocketSmokeRocket",{mount:"right"});
  await command("automatic",a,{itemId:weapon.id,person:p.id});
  // An unaimed weapon fires at the end of the turn's last phase.
  let report="";for(let phase=0;phase<5&&!scene.drawings.length;phase++)report=await phases(1);
  assert.match(report,/smoke line of 2 counters/);
  // The car's right edge is at x 550; each counter is turned a quarter turn about its own center.
  assert.deepEqual([...scene.drawings].map(drawing=>[Math.round(drawing.x+drawing.shape.width/2),Math.round(drawing.y+drawing.shape.height/2),Math.round(drawing.rotation)]),[[600,550,90],[700,550,90]]);
  assert.equal(weapon.system.ammunition.value,0);
});
