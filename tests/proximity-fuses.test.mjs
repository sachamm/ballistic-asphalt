// SPDX-License-Identifier: GPL-3.0-only
// Proximity fuses for mines (Compendium, second edition, 1990, p. 81; issue #27). Numbers were read from the page
// image. The fixture's die always shows 3 unless a test forces it; 100 px are one inch.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect} from "../module/rules/hazards.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {FUSE_SOURCE,FUSE_COST,FUSE_ARMING_PHASES,FUSE_NEAR_ROLL,FUSE_NEAR_INCHES,fusedLayer,fuseRecord,fusedField,fuseArmed} from "../module/rules/proximity-fuses.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const BOOK="compendium-2e-1990",ID="ballistic-asphalt";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};
const forceDie=value=>{const BaseRoll=Roll;globalThis.Roll=class extends BaseRoll{async evaluate(){await super.evaluate();if(this.formula==="1d6"){this.total=value;this.dice[0].results[0].result=value;}return this;}};};
const hazard=data=>({[ID]:{hazard:{checked:[],...data}}});
const mines=()=>scene.drawings.filter(drawing=>["mine","improvedMine"].includes(drawing.getFlag(ID,"hazard")?.kind)).length;
// A car at x 0-50, y 400-500 with a half-inch field at (x, 300): straight ahead of it at x = 0.
async function car(data,x=0) {
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x,y:300,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
  await command("start");a.system.speed=10;
  return {a,t,go:async()=>String(await command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1}))};
}
beforeEach(resetGameplay);

test("a fuse adds $100 to each mine, no weight or space, on either mine layer",()=>{
  assert.deepEqual([FUSE_COST,FUSE_ARMING_PHASES,FUSE_NEAR_ROLL,FUSE_NEAR_INCHES],[100,2,4,0.25]);
  assert.deepEqual(FUSE_SOURCE,{publication:BOOK,page:81});
  for(const key of ["mine","improvedMine"]) {
    const preset=PRESETS[`${key}ProximityFuse`],data=preset.system,plain=PRESETS[key].system;
    assert.deepEqual(sourceOf(preset),FUSE_SOURCE,key);
    assert.deepEqual([data.kind,data.proximityFuse,data.ammoCost,data.ammoWeight,data.cost,data.weight,data.spaces,data.ammunition.max,data.damage],[plain.kind,true,plain.ammoCost+100,plain.ammoWeight,plain.cost,plain.weight,plain.spaces,plain.ammunition.max,plain.damage],key);
    assert.notEqual(weaponType(data),weaponType(plain),key);
    assert.deepEqual([fusedLayer(data),fusedLayer(plain)],[true,false]);
  }
  // The page's numbers: the plain layer's $50 mine and the reinforced layer's $100 mine, each $100 more.
  assert.deepEqual(["mine","improvedMine"].map(key=>{const data=PRESETS[`${key}ProximityFuse`].system;return [data.ammoCost,data.cost+data.ammunition.max*data.ammoCost];}),[[150,2000],[200,1750]]);
  assert.deepEqual(Object.keys(PRESETS).filter(key=>PRESETS[key].system.proximityFuse).sort(),["improvedMineProximityFuse","mineProximityFuse"]);
  assert.equal(fusedLayer({kind:"spikes",proximityFuse:true}),false,"only mines take a fuse");
});

test("a fused field arms two phases after it is laid; armed, a touch sets it off and a near pass does on 1 to 4",()=>{
  const laid={turn:1,phase:4};
  assert.deepEqual(fuseRecord({kind:"mine",proximityFuse:true},laid),{fuse:{armsAt:5}});
  assert.deepEqual(fuseRecord({kind:"mine"},laid),{});
  const field={kind:"mine",fuse:{armsAt:5}};
  assert.deepEqual([fusedField(field),fusedField({kind:"mine"}),fusedField({kind:"spikes",fuse:{armsAt:0}})],[true,false,false]);
  assert.deepEqual([fuseArmed(field,{turn:1,phase:5}),fuseArmed(field,{turn:2,phase:1}),fuseArmed({kind:"mine"},{turn:9,phase:1})],[false,true,false]);
  assert.deepEqual([6,1].map(roll=>zoneEffect("mine",{roll,fused:true}).consumed),[true,true]);
  assert.deepEqual([4,5].map(roll=>zoneEffect("mine",{roll,adjacent:true,fused:true}).consumed),[true,false]);
  assert.deepEqual([4,5].map(roll=>zoneEffect("improvedMine",{roll,adjacent:true,fused:true,load:"napalm"}).consumed),[true,false]);
  assert.equal(zoneEffect("mine",{roll:1,fused:true,load:"dummy"}).consumed,false);
  assert.deepEqual([zoneEffect("mine",{roll:5}).consumed,zoneEffect("mine",{roll:3,adjacent:true}).consumed,zoneEffect("spikes",{roll:5,fused:true}).tireDamage],[false,false,"0"],"other fields are as before");
});

test("in play an armed fused field goes off at a touch with no trigger die; an unarmed one is inert",async()=>{
  let f=await car({kind:"mine",fuse:{armsAt:0}});forceDie(6);
  let report=await f.go();
  assert.match(report,/mines: direct contact; proximity fuse, detonated/);assert.doesNotMatch(report,/trigger 1d6/);
  assert.equal(mines(),0);assert.ok(f.a.system.armor.underbody.value<20);
  resetGameplay();
  f=await car({kind:"mine",fuse:{armsAt:99}});forceDie(1);
  report=await f.go();
  assert.doesNotMatch(report,/mines/);assert.equal(mines(),1);assert.equal(f.a.system.armor.underbody.value,20);
  resetGameplay();
  f=await car({kind:"mine"});forceDie(6);
  assert.match(await f.go(),/trigger 1d6 \[6\] = 6, no effect/);assert.equal(mines(),1);
});

test("in play a car whose counter passes within a quarter inch sets a fused field off on 1 to 4",async()=>{
  // The field's right edge is 0.2 inch left of the car's side (x = 0). A plain mine needs a tire that near, and a 1 or 2.
  let f=await car({kind:"mine",fuse:{armsAt:0}},-70);forceDie(4);
  assert.match(await f.go(),/mines: adjacent contact; trigger 1d6 \[4\] = 4, detonated/);assert.equal(mines(),0);
  resetGameplay();
  f=await car({kind:"mine",fuse:{armsAt:0}},-70);forceDie(5);
  assert.match(await f.go(),/adjacent contact; trigger 1d6 \[5\] = 5, no effect/);assert.equal(mines(),1);
  resetGameplay();
  f=await car({kind:"mine"},-70);forceDie(4);
  assert.doesNotMatch(await f.go(),/detonated/);assert.equal(mines(),1);
  resetGameplay();
  f=await car({kind:"mine",fuse:{armsAt:0}},-80);forceDie(1);
  assert.doesNotMatch(await f.go(),/mines/,"0.3 inch away is out of reach");assert.equal(mines(),1);
});

test("in play a car that survives the near roll is not rolled for again, and a touch still sets the field off",async()=>{
  const f=await car({kind:"mine",fuse:{armsAt:0}},-70);forceDie(5);
  assert.match(await f.go(),/adjacent contact; trigger 1d6 \[5\] = 5, no effect/);
  // It ends beside the field. Next phase it drifts onto it: no second near die, the fuse answers the touch.
  f.a.system.speed=50;await command("next");forceDie(6);
  const report=String(await command("move",f.a,{tokenUuid:f.t.uuid,kind:"drift",drift:-0.25,distance:1}));
  assert.match(report,/mines: direct contact; proximity fuse, detonated/);assert.doesNotMatch(report,/trigger 1d6/);assert.equal(mines(),0);
});

test("in play a person on foot who steps onto an armed fused field sets it off; other mines ignore people",async()=>{
  const walk=async data=>{
    const p=driver("Walker");p.system.pedestrian={pace:"run"};p.system.bodyArmor={value:20,max:20};game.actors.push(p);token(p,100,400,0);canvas.scene=scene;
    roadDrawing({x:130,y:425,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
    await command("start");
    const report=String(await command("movePedestrian",p,{dx:1,dy:0}));
    await command("finishPedestrianMove",p,{});await command("next");
    return {p,report};
  };
  let f=await walk({kind:"mine",fuse:{armsAt:0}});
  assert.match(f.report,/The mines field touched by Walker \(proximity fuse\) goes off/);
  assert.equal(mines(),0);assert.equal(f.p.system.bodyArmor.value,17,"the burst's one die");
  resetGameplay();
  f=await walk({kind:"mine",fuse:{armsAt:99}});
  assert.doesNotMatch(f.report,/goes off/);assert.equal(mines(),1);assert.equal(f.p.system.bodyArmor.value,20);
  resetGameplay();
  f=await walk({kind:"mine"});
  assert.doesNotMatch(f.report,/goes off/);assert.equal(mines(),1);
});

test("in play the layer's field carries its arming phase",async()=>{
  allow();
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"mineProximityFuse"});const layer=a.items.at(-1);
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  assert.deepEqual(scene.drawings.at(-1).getFlag(ID,"hazard").fuse,{armsAt:2});
  assert.deepEqual(scene.drawings.at(-1).getFlag(ID,"hazard").checked,[],"the arming time is what keeps the layer safe: it is not exempt afterwards");
});

test("in play a fused dummy field a person steps on stays where it is",async()=>{
  const p=driver("Walker");p.system.pedestrian={pace:"run"};game.actors.push(p);token(p,100,400,0);canvas.scene=scene;
  roadDrawing({x:130,y:425,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"mine",load:"dummy",fuse:{armsAt:0}})});
  await command("start");
  assert.doesNotMatch(String(await command("movePedestrian",p,{dx:1,dy:0})),/goes off/);assert.equal(mines(),1);
});

test("a world that has not allowed the Compendium does not sell them",async()=>{
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  await command("build",a);
  await assert.rejects(command("preset",a,{preset:"mineProximityFuse"}),/./);
});
