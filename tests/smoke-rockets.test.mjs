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
  assert.equal(Object.values(PRESETS).filter(preset=>preset.system.smokeLine&&!preset.system.lineKind&&!preset.system.rocketMagazine).length,21);
  const weapons=Object.values(PRESETS).filter(preset=>preset.type==="weapon");
  assert.equal(new Set(weapons.map(preset=>weaponType(preset.system))).size,weapons.length,"every weapon entry stays distinguishable");
  assert.equal(auditEquipmentPresets().ok,true);
  assert.equal(eligibleTripodPresets().some(key=>PRESETS[key].system.smokeLine),false,"a tripod has no vehicle side to lay the line from");
  assert.equal(searchEquipment("warhead").some(entry=>/smoke|tear gas/.test(entry.label)),false);
  assert.equal(searchEquipment("smoke warhead","weapon",{allowed:allowedPublications({[BOOK]:true})}).length,7+4*3,"the weapons, and the four rockets' magazines in three sizes");
});

test("the line starts where its direction leaves the counter and runs on end to end",()=>{
  const car={pose:{x:10,y:10,rotation:0},length:1,width:0.5};
  // Straight ahead of a counter facing up the page: out of its front edge.
  let line=smokeLine(car,{x:10,y:2},3);
  assert.equal(line.bearing,0);assert.equal(line.edge,0.5);
  assert.deepEqual(line.counters.map(point=>[point.x,point.y]),[[10,9],[10,8],[10,7]]);
  // To its right: out of its side, a quarter inch from the center.
  line=smokeLine(car,{x:20,y:10},2);
  assert.equal(line.bearing,90);assert.equal(line.edge,0.25);
  assert.deepEqual(line.counters.map(point=>[point.x,point.y]),[[10.75,10],[11.75,10]]);
  // A turned counter: the same side, measured from its own heading.
  line=smokeLine({...car,pose:{x:10,y:10,rotation:90}},{x:10,y:0},1);
  assert.ok(Math.abs(line.edge-0.25)<1e-9);assert.ok(Math.abs(line.counters[0].y-9.25)<1e-9);
  // At an angle the first counter starts past the car's nearest corner, so it touches the car and never overlaps it.
  line=smokeLine(car,{x:11,y:9},1);
  assert.equal(Math.round(line.bearing),45);
  // The front right corner (half an inch ahead, a quarter to the right) lies 0.75/sqrt(2) along a 45-degree line.
  assert.ok(Math.abs(line.edge-0.75/Math.SQRT2)<1e-9);
  // To the left the bearing is 270, never negative.
  assert.equal(smokeLine(car,{x:0,y:10},1).bearing,270);
  // No corner of the car lies inside the first counter, at any angle.
  for(let degrees=0;degrees<360;degrees+=7) {
    const radians=degrees*Math.PI/180,aim={x:10+Math.sin(radians)*5,y:10-Math.cos(radians)*5},laid=smokeLine(car,aim,1),[first]=laid.counters;
    const ux=Math.sin(radians),uy=-Math.cos(radians);
    for(const [forward,right] of [[0.5,0.25],[0.5,-0.25],[-0.5,-0.25],[-0.5,0.25]]) {
      const corner={x:10+right,y:10-forward},along=(corner.x-first.x)*ux+(corner.y-first.y)*uy,across=Math.abs((corner.x-first.x)*-uy+(corner.y-first.y)*ux);
      if(across<0.25-1e-9)assert.ok(along<=-0.5+1e-9,`corner inside the counter at ${degrees} degrees`);
    }
    assert.ok(laid.edge>=0.25-1e-9&&laid.edge<=Math.hypot(0.5,0.25)+1e-9,`reach at ${degrees} degrees`);
  }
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

test("an ordinary rocket aimed at a ground point bursts there and lays no smoke (#574)",async()=>{
  const {p,a,weapon}=await armed("mediumRocket");
  assert.match(String(await command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:6,groundY:3,modifier:10})),/it bursts on the square/);
  assert.equal(scene.drawings.length,0);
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

test("an unaimed smoke rocket beside the scene's edge still lays its whole line",async()=>{
  allow();
  const p=driver("Gunner"),a=vehicle("Edge car",p);game.actors.push(p,a);
  // The car's center is 1.25 inches from the scene's left edge.
  const t=token(a,100,500,0);canvas.scene=scene;
  await command("preset",a,{preset:"lightRocketSmokeRocket"});const weapon=a.items.at(-1);weapon.system.mount="left";
  await command("build",a);await command("start");
  await command("automatic",a,{itemId:weapon.id,person:p.id});
  let report="";for(let phase=0;phase<5&&!scene.drawings.length;phase++)report=await phases(1);
  assert.match(report,/smoke line of 2 counters/);assert.doesNotMatch(report,/unaimed shot spent/);
  assert.deepEqual([...scene.drawings].map(drawing=>[Math.round(drawing.x+drawing.shape.width/2),Math.round(drawing.rotation)]),[[50,270],[-50,270]]);
});

test("a direction point may lie anywhere: against the scene's edge the rocket still fires, aimed or unaimed",async()=>{
  allow();
  const p=driver("Gunner"),a=vehicle("Edge car",p);game.actors.push(p,a);
  // Flush against the left edge and turned one degree toward it.
  const t=token(a,0,500,359);canvas.scene=scene;
  await command("preset",a,{preset:"launcherSmokeRocket"});const weapon=a.items.at(-1);
  await command("build",a);await command("start");
  // A point within a quarter inch of the edge is a direction like any other.
  const aimed=await command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:0.1,groundY:2});
  assert.match(aimed,/smoke line of 4 counters/);assert.equal(scene.drawings.length,4);
  await phases(5);
  await command("automatic",a,{itemId:weapon.id,person:p.id});
  let report="";for(let phase=0;phase<5&&scene.drawings.length<8;phase++)report=await phases(1);
  assert.match(report,/smoke line of 4 counters/);assert.doesNotMatch(report,/unaimed shot spent/);
  assert.equal(scene.drawings.length,8);
  // The center itself gives no direction, whatever the mount.
  await phases(5);weapon.system.automatic=false;weapon.system.mount="rear";
  await assert.rejects(command("attack",a,{itemId:weapon.id,person:p.id,targetType:"ground",groundX:0.25,groundY:5.5}),/away from the vehicle's center/);
});
