// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 81: napalm mines (#27). Numbers were read from the page image.
// The fixture's die always shows 3.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {zoneEffect,fieldLoad} from "../module/rules/hazards.mjs";
import {fireTakes} from "../module/rules/combat.mjs";
import {isNapalmField,underFire,iceInBlast,NAPALM_FIRE,NAPALM_SOURCE} from "../module/rules/napalm-mines.mjs";
import {sourceOf} from "../module/rules/publications.mjs";
import {resetGameplay,scene,saved,driver,vehicle,token,command,roadDrawing} from "./support/gameplay-fixture.mjs";

const hazard=data=>({"ballistic-asphalt":{hazard:{checked:[],...data}}});
// A car at the fixture's usual spot with a half-inch field straight ahead of it.
async function ahead(data,design={}) {
  const p=driver("Pilot"),a=vehicle("A",p);Object.assign(a.system.design,design);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:300,rotation:0,shape:{width:50,height:50},flags:hazard(data)});
  await command("start");a.system.speed=10;
  return {a,t,go:()=>command("move",a,{tokenUuid:t.uuid,kind:"straight",distance:1})};
}
// A car standing over a field, which lies under a second field.
async function standing(mine,over) {
  const p=driver("Pilot"),a=vehicle("A",p);game.actors.push(p,a);token(a,0,400,0);canvas.scene=scene;
  roadDrawing({x:0,y:425,rotation:0,shape:{width:50,height:50},flags:hazard(mine)});
  if(over)roadDrawing({x:0,y:400,rotation:0,shape:{width:50,height:100},flags:hazard(over)});
  await command("start");
  return {a,mines:()=>scene.drawings.filter(drawing=>["mine","improvedMine"].includes(drawing.getFlag("ballistic-asphalt","hazard")?.kind))};
}
beforeEach(resetGameplay);

test("the napalm load: $60 and 5 lb a mine in the plain layer, $150 and 10 lb in the reinforced one, and volatile",()=>{
  for(const [key,base,cost,weight,damage] of [["mineNapalmMines","mine",60,5,"1d6"],["improvedMineNapalmMines","improvedMine",150,10,"2d6"]]) {
    const data=PRESETS[key].system,plain=PRESETS[base].system;
    assert.deepEqual(sourceOf(PRESETS[key]),NAPALM_SOURCE,key);
    assert.deepEqual([data.kind,data.fieldLoad,data.ammoCost,data.ammoWeight,data.damage,data.explosive],[plain.kind,"napalm",cost,weight,damage,true],key);
    assert.deepEqual([data.cost,data.weight,data.spaces,data.ammunition.max],[plain.cost,plain.weight,plain.spaces,plain.ammunition.max],key);
    assert.ok(!plain.explosive,"the plain layer is not volatile");
  }
});

test("napalm mines: 1d to tires, 1d or 2d to the underbody, fire modifier 4 for three turns",()=>{
  const plain=zoneEffect("mine",{roll:4,load:"napalm"}),heavy=zoneEffect("improvedMine",{roll:4,load:"napalm"});
  assert.deepEqual([plain.tireDamage,plain.underbodyDamage,plain.fireModifier,plain.burnDuration,plain.consumed,plain.burst,plain.napalm],["1d6","1d6",4,3,true,true,true]);
  assert.deepEqual([heavy.tireDamage,heavy.underbodyDamage,heavy.fireModifier,heavy.burnDuration],["1d6","2d6",NAPALM_FIRE.modifier,NAPALM_FIRE.duration]);
  const quiet=zoneEffect("mine",{roll:5,load:"napalm"});
  assert.deepEqual([quiet.tireDamage,quiet.underbodyDamage,quiet.consumed,quiet.fireModifier,quiet.napalm],["0","0",false,0,false]);
  assert.deepEqual([zoneEffect("mine",{roll:3,adjacent:true,load:"napalm"}).consumed,zoneEffect("mine",{roll:2,adjacent:true,load:"napalm"}).consumed],[false,true]);
  assert.equal(fieldLoad("spikes","napalm"),"");
  assert.deepEqual([isNapalmField({kind:"mine",load:"napalm"}),isNapalmField({kind:"mine"}),isNapalmField({kind:"spikes",load:"napalm"}),isNapalmField(undefined)],[true,false,false,false]);
});

test("only fireproof armor and fireproof tires together stop a napalm mine's fire",()=>{
  const hit={fireModifier:4,napalm:true},flame={fireModifier:4};
  assert.deepEqual([
    fireTakes(hit,{armorType:"plastic"}),fireTakes(hit,{armorType:"fireproof"}),fireTakes(hit,{armorType:"plastic",tireFireproof:true}),
    fireTakes(hit,{armorType:"reflectiveFireproof",tireFireproof:true}),fireTakes(hit,{armorType:"fireproof",tireFireproof:true,breached:true})
  ],[true,true,true,false,false]);
  // Any other fire is as before: fireproof armor stops it until the hit gets through.
  assert.deepEqual([fireTakes(flame,{armorType:"plastic"}),fireTakes(flame,{armorType:"fireproof"}),fireTakes(flame,{armorType:"fireproof",breached:true}),fireTakes({},{armorType:"plastic"}),fireTakes(undefined)],[true,false,true,false,false]);
});

test("a burning field over the mines sets them off; one beside them or not yet alight does not",()=>{
  const at=(y,kind,extra={})=>({pose:{x:0,y,rotation:0},length:1,width:1,kind,...extra}),mine=at(0,"mine");
  assert.equal(underFire(mine,[mine,at(0.5,"burningOil")]),true);
  assert.equal(underFire(mine,[mine,at(0.5,"flameCloud")]),true);
  assert.equal(underFire(mine,[mine,at(1,"burningOil")]),false,"sharing an edge is not lying over");
  assert.equal(underFire(mine,[mine,at(0,"oil"),at(0,"flameMist"),at(0,"smoke")]),false);
  assert.equal(underFire(mine,[mine]),false);
  // Burning oil dropped partly in water burns only on its dry cells.
  assert.equal(underFire(mine,[mine,at(0,"burningOil",{dry:[{forward:3,right:0,length:1,width:1}]})]),false);
});

test("the blast melts ice within an inch of the counter's centre",()=>{
  const at=(y,kind)=>({pose:{x:0,y,rotation:0},length:1,width:1,kind}),mine=at(0,"mine"),near=at(1.5,"ice"),far=at(1.6,"ice");
  assert.deepEqual(iceInBlast(mine,[mine,near,far,at(0,"oil")],1),[near]);
});

test("a car that sets off napalm mines takes 1d on the tire and underbody and a fire modifier of 4 for three turns",async()=>{
  const {a,go}=await ahead({kind:"mine",load:"napalm"}),report=await go();
  assert.match(report,/mines: direct contact; trigger 1d6 \[3\] = 3, detonated/);
  assert.match(report,/underbody 1d6 \[3\] = 3/);assert.match(report,/tire 1: 1d6 \[3\] = 3/);
  assert.equal(a.system.armor.underbody.value,17);assert.equal(scene.drawings.length,0);
  assert.deepEqual(a.system.turnState.fireEffects,[{modifier:4,expires:4}]);
});

test("the reinforced layer's napalm mines do 2d to the underbody",async()=>{
  const {a,go}=await ahead({kind:"improvedMine",load:"napalm"}),report=await go();
  assert.match(report,/underbody 2d6 \[3, 3\] = 6/);
  assert.equal(a.system.armor.underbody.value,14);
  assert.deepEqual(a.system.turnState.fireEffects,[{modifier:4,expires:4}]);
});

test("fireproof armor alone does not stop the fire; with fireproof tires it does; plain mines light nothing",async()=>{
  const armored=await ahead({kind:"mine",load:"napalm"},{armorType:"fireproof"});await armored.go();
  assert.deepEqual(armored.a.system.turnState.fireEffects,[{modifier:4,expires:4}]);
  resetGameplay();
  const both=await ahead({kind:"mine",load:"napalm"},{armorType:"fireproof",tireFireproof:true});await both.go();
  assert.equal(both.a.system.armor.underbody.value,17);
  assert.deepEqual(both.a.system.turnState.fireEffects??[],[]);
  resetGameplay();
  const plain=await ahead({kind:"mine"});await plain.go();
  assert.deepEqual(plain.a.system.turnState.fireEffects??[],[]);
});

test("napalm mines under burning oil at the end of a phase go off under the car standing over them",async()=>{
  const {a,mines}=await standing({kind:"mine",load:"napalm"},{kind:"burningOil"});
  const report=await command("next");
  assert.match(String(report),/The mines field under the fire goes off: A, tire \d: 1d6 \[3\] = 3/);
  assert.match(String(report),/A: underbody 1d6 \[3\] = 3/);
  assert.doesNotMatch(String(report),/; ;|; \./);
  assert.equal(mines().length,0);
  assert.ok(a.system.armor.underbody.value<=17,"the mine's 3 and the slick's own damage");
  assert.ok(a.system.turnState.fireEffects.some(effect=>effect.modifier===4&&effect.expires===4));
  assert.equal(saved.detonatedMines.length,1);
  // Gone off once only.
  const later=await command("next");assert.doesNotMatch(String(later),/goes off/);
});

test("a burning flame cloud sets them off too; oil not yet alight, smoke and plain mines do not go off",async()=>{
  const cloud=await standing({kind:"improvedMine",load:"napalm"},{kind:"flameCloud"});
  assert.match(String(await command("next")),/The reinforced mines field under the fire goes off/);assert.equal(cloud.mines().length,0);
  resetGameplay();
  const unlit=await standing({kind:"mine",load:"napalm"},{kind:"burningOil",sourceKind:"burningOil",ignites:99,burnsOut:120,expiresPhase:400});
  assert.doesNotMatch(String(await command("next")),/goes off/);assert.equal(unlit.mines().length,1);
  resetGameplay();
  const smoke=await standing({kind:"mine",load:"napalm"},{kind:"smoke"});
  assert.doesNotMatch(String(await command("next")),/goes off/);assert.equal(smoke.mines().length,1);
  resetGameplay();
  const plain=await standing({kind:"mine"},{kind:"burningOil"});
  assert.doesNotMatch(String(await command("next")),/goes off/);assert.equal(plain.mines().length,1);
  resetGameplay();
  const alone=await standing({kind:"mine",load:"napalm"});
  assert.doesNotMatch(String(await command("next")),/goes off/);assert.equal(alone.mines().length,1);
});

test("napalm mines going off melt the ice beside them; plain mines leave it",async()=>{
  const ice=()=>scene.drawings.filter(drawing=>drawing.getFlag("ballistic-asphalt","hazard")?.kind==="ice").length;
  const hot=await ahead({kind:"mine",load:"napalm"});
  roadDrawing({x:100,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"ice"})});
  roadDrawing({x:400,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"ice"})});
  assert.match(await hot.go(),/an ice patch melted in the blast/);assert.equal(ice(),1);
  resetGameplay();
  const plain=await ahead({kind:"mine"});
  roadDrawing({x:100,y:300,rotation:0,shape:{width:50,height:50},flags:hazard({kind:"ice"})});
  assert.doesNotMatch(await plain.go(),/melted/);assert.equal(ice(),1);
});

test("napalm mines set off by remote control light the car over them",async()=>{
  const p=driver("Layer driver"),a=vehicle("Layer",p);game.actors.push(p,a);const t=token(a,0,400,0);canvas.scene=scene;
  await command("build",a);await command("preset",a,{preset:"remoteMine"});const layer=a.items.at(-1);layer.system.fieldLoad="napalm";
  await command("start");await command("attack",a,{tokenUuid:t.uuid,itemId:layer.id,person:p.id});
  const drawing=scene.drawings[0];assert.equal(drawing.getFlag("ballistic-asphalt","hazard").load,"napalm");
  const q=driver("Victim"),b=vehicle("Victim car",q);game.actors.push(q,b);token(b,drawing.x+drawing.shape.width/2,drawing.y+drawing.shape.height/2,0);saved.participants.push(b.uuid);
  saved.turn+=1;saved.phase=1;
  assert.match(await command("detonateMines",a,{fieldId:drawing.id,person:p.id}),/Victim car: underbody 1d6 \[3\] = 3/);
  await command("next");
  assert.equal(b.system.armor.underbody.value,17);
  assert.deepEqual(b.system.turnState.fireEffects,[{modifier:4,expires:saved.turn+3}]);
});
