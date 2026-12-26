// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 79: the four heavy-duty dispensers and their larger counter (#27 step 4).
// Numbers were read from the page image.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {droppedFieldSize,HEAVY_FIELD_KINDS,weaponType} from "../module/rules/equipment.mjs";
import {equipmentGateFor} from "../module/rules/equipment-gating.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
beforeEach(resetGameplay);

// key: [plain dispenser, DP, price, weight, spaces, shots, price of a shot, weight of a shot, loaded price, loaded weight]
const HEAVY={
  heavySmoke:["smoke",4,500,50,2,10,40,20,900,250],
  heavyPaint:["paint",3,800,50,2,10,40,8,1200,130],
  heavyOil:["oil",4,500,50,3,10,40,8,900,130],
  heavyBurningOil:["burningOil",4,550,60,3,10,140,8,1950,140]
};

test("each heavy-duty dispenser carries the page's row and totals to its loaded price and weight",()=>{
  for(const [key,[plain,dp,cost,weight,spaces,shots,perShot,shotWeight,loaded,loadedWeight]] of Object.entries(HEAVY)) {
    const preset=PRESETS[key],data=preset.system,base=PRESETS[plain].system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page:79},key);
    assert.deepEqual([data.kind,data.heavyField,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight],[plain,true,dp,cost,weight,spaces,shots,perShot,shotWeight],key);
    assert.deepEqual([data.cost+shots*perShot,data.weight+shots*shotWeight],[loaded,loadedWeight],key);
    assert.deepEqual([data.damage,data.toHit,data.mount,data.fireModifier,data.burnDuration,data.explosive],[base.damage,base.toHit,base.mount,base.fireModifier,base.burnDuration,base.explosive],`${key}: it does what the plain one does`);
    assert.deepEqual([...equipmentGateFor(key).readyActions],[...equipmentGateFor(plain).readyActions],key);
    assert.equal(weaponDeclarationClass(data),weaponDeclarationClass(base),key);
    assert.notEqual(weaponType(data),weaponType(base),key);
  }
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.heavyField&&sourceOf(PRESETS[key]).publication===BOOK&&!PRESETS[key].system.cloudBomb&&!["ice","flameCloud","chaff"].includes(PRESETS[key].system.kind)&&!PRESETS[key].flags["ballistic-asphalt"].ammunition).sort(),Object.keys(HEAVY).sort());
});

test("a heavy-duty counter is twice as long and twice as wide; mines, spikes and plain dispensers keep theirs",()=>{
  assert.deepEqual([...HEAVY_FIELD_KINDS].sort(),["burningOil","chaff","flameCloud","ice","oil","paint","smoke"]);
  for(const kind of HEAVY_FIELD_KINDS) {
    assert.deepEqual(droppedFieldSize({kind}),{length:1,width:0.5},kind);
    assert.deepEqual(droppedFieldSize({kind,heavyField:true}),{length:2,width:1},kind);
  }
  for(const kind of ["mine","improvedMine","spikes"]) {
    assert.deepEqual(droppedFieldSize({kind}),{length:0.5,width:0.5},kind);
    assert.deepEqual(droppedFieldSize({kind,heavyField:true}),{length:0.5,width:0.5},`${kind} has no heavy-duty counter`);
  }
});

test("the heavy dispensers take the loads their plain ones take",()=>{
  const hot=PRESETS.heavyBurningOilHighTemperature.system,glow=PRESETS.heavyPaintGlowPaint.system;
  assert.deepEqual([hot.heavyField,hot.fieldLoad,hot.damage,hot.ammoCost,hot.ammoWeight,hot.fireModifier,hot.burnDuration],[true,"highTemperature","1d6",560,12,4,1]);
  assert.deepEqual([glow.heavyField,glow.fieldLoad,glow.ammoCost,glow.ammoWeight],[true,"glow",160,8]);
});

// The fixture car is 1/2 inch wide and 1 inch long at x 0-50, y 400-500 px, facing up the scene; 100 px is an inch.
async function dropped(preset,{mount}={}) {
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset});const item=a.items.at(-1);if(mount)item.system.mount=mount;
  await command("start");
  const report=await command("attack",a,{tokenUuid:t.uuid,itemId:item.id,person:p.id});
  const drawing=scene.drawings.at(-1);
  return {report,drawing,box:[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height],flag:drawing.getFlag("ballistic-asphalt","hazard")};
}

test("a heavy-duty smoke dispenser lays a 1 by 2 inch cloud centred behind the car, a plain one its 1/2 by 1",async()=>{
  const heavy=await dropped("heavySmoke");
  assert.deepEqual(heavy.box,[-25,500,100,200]);assert.equal(heavy.flag.kind,"smoke");
  resetGameplay();
  const plain=await dropped("smoke");
  assert.deepEqual(plain.box,[0,500,50,100]);
  assert.equal(heavy.flag.expiresPhase,plain.flag.expiresPhase,"it lasts as long");
});

test("each heavy dispenser lays its own kind on the larger counter",async()=>{
  for(const [key,[plain]] of Object.entries(HEAVY)) {
    resetGameplay();
    const {box,flag}=await dropped(key);
    assert.deepEqual(box,[-25,500,100,200],key);
    assert.equal(flag.sourceKind??flag.kind,plain,key);
  }
});

test("dropped from a side mount while stopped, the larger counter lies against that side",async()=>{
  const heavy=await dropped("heavyOil",{mount:"right"});
  assert.deepEqual(heavy.box,[50,350,100,200],"its near edge on the car's right side, centred on the car");
  resetGameplay();
  const plain=await dropped("oil",{mount:"right"});
  assert.deepEqual(plain.box,[50,400,50,100]);
});

test("a car that drives onto the wide part of a heavy slick is on oil",async()=>{
  const {drawing}=await dropped("heavyOil");
  // A second car comes up beside the first, half an inch to its right: clear of a plain slick's line, on the heavy one.
  const q=driver("Follower"),b=vehicle("B",q);game.actors.push(q,b);const u=token(b,50,700,0);saved.participants.push(b.uuid);
  saved.turn+=1;saved.phase=1;b.system.speed=10;
  const report=await command("move",b,{tokenUuid:u.uuid,kind:"straight",distance:1});
  assert.match(report,/oil/);
  assert.ok(drawing.getFlag("ballistic-asphalt","hazard").contacts?.[b.uuid]||(drawing.getFlag("ballistic-asphalt","hazard").checked??[]).includes(b.uuid));
});

test("a heavy dispenser's load goes onto its larger counter",async()=>{
  const hot=await dropped("heavyBurningOilHighTemperature");
  assert.deepEqual(hot.box,[-25,500,100,200]);
  assert.deepEqual([hot.flag.load,hot.flag.sourceKind,hot.flag.burnsOut-hot.flag.ignites],["highTemperature","burningOil",10]);
  resetGameplay();
  const glow=await dropped("heavyPaintGlowPaint");
  assert.deepEqual(glow.box,[-25,500,100,200]);
  assert.deepEqual([glow.flag.kind,glow.flag.load],["paint","glow"]);
});
