// SPDX-License-Identifier: GPL-3.0-only
// The oil and paint bag launchers and the oil launcher's two rounds (Compendium, second edition, 1990, pp. 77, 80
// and 81; issue #27). Numbers were read from the page images.
import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {PRESETS,INSTALLABLE_PRESETS} from "../module/data/equipment.mjs";
import {construction} from "../module/rules/construction.mjs";
import {weaponType} from "../module/rules/equipment.mjs";
import {weaponDeclarationClass} from "../module/rules/weapon-declaration.mjs";
import {publicationSettingKey,sourceOf} from "../module/rules/publications.mjs";
import {FIELD_GUN_SOURCE,FIELD_GUN_VEHICLE_PENALTY,GROUND_FIELD_SIZE,UNDER_FIELD,groundFieldOf,glowBag,coatFor,underFieldKind,paintPenalty} from "../module/rules/field-guns.mjs";
import {resetGameplay,scene,driver,vehicle,token,command,phases} from "./support/gameplay-fixture.mjs";
beforeEach(resetGameplay);

const BOOK="compendium-2e-1990";
const allow=()=>{const get=game.settings.get;game.settings.get=(scope,key)=>key===publicationSettingKey(BOOK)?true:get(scope,key);};

test("the launchers and the two rounds carry their entries' numbers",()=>{
  for(const [key,page,field,perShot,loaded] of [["oilGun",77,"oil",25,1250],["paintGun",77,"paint",25,1250],["paintGunGlow",80,"paint",100,2000],["oilGunFlaming",80,"burningOil",90,1900],["oilGunIce",81,"ice",40,1400]]) {
    const preset=PRESETS[key],data=preset.system;
    assert.deepEqual(sourceOf(preset),{publication:BOOK,page},key);
    assert.deepEqual([data.kind,data.toHit,data.damage,data.durability.max,data.cost,data.weight,data.spaces,data.ammunition.max,data.ammoCost,data.ammoWeight,data.groundField],["projectile",5,"0",3,1000,250,3,10,perShot,5,field],key);
    assert.deepEqual([data.cost+10*data.ammoCost,data.weight+10*data.ammoWeight],[loaded,300],key);
    assert.equal(weaponDeclarationClass(data),"largeBore",key);
    assert.ok(INSTALLABLE_PRESETS[key],key);
    const empty=construction({body:"luxury"}),built=construction({body:"luxury",items:[preset]});
    assert.deepEqual([built.cost-empty.cost,built.weight-empty.weight],[loaded,300],key);
  }
  assert.equal(new Set(["oilGun","paintGun","paintGunGlow","oilGunFlaming","oilGunIce"].map(key=>weaponType(PRESETS[key].system))).size,5,"each is its own weapon type");
  assert.deepEqual(Object.keys(PRESETS).filter(key=>groundFieldOf(PRESETS[key].system)).sort(),["oilGun","oilGunFlaming","oilGunIce","oilGunSand","paintGun","paintGunGlow","paintGunSand"]);
  assert.deepEqual(["paintGunGlow","paintGun","oilGun"].map(key=>glowBag(PRESETS[key].system)),[true,false,false]);
  assert.equal(glowBag({groundField:"oil",fieldLoad:"glow"}),false,"only paint glows");
  assert.deepEqual(FIELD_GUN_SOURCE,{publication:BOOK,page:77});
});

test("what a bag does to a vehicle, and what it leaves under it",()=>{
  assert.deepEqual([FIELD_GUN_VEHICLE_PENALTY,GROUND_FIELD_SIZE,UNDER_FIELD.length,UNDER_FIELD.width],[-2,1,1,0.5]);
  assert.deepEqual(coatFor("oil","front",4),{until:7});
  assert.deepEqual(coatFor("burningOil","left",4),{until:7});
  assert.deepEqual(coatFor("paint","left",4),{until:7});
  assert.deepEqual(coatFor("paint","front",4),{until:14,double:true},"a paint bag on the front: doubled, for ten turns");
  assert.equal(coatFor("ice","front",4),null);assert.equal(coatFor("smoke","front",4),null);
  assert.deepEqual(["oil","burningOil","paint","ice"].map(underFieldKind),["oil","oil","paint","ice"]);
  assert.deepEqual([paintPenalty({},3),paintPenalty({paintedUntil:3},3),paintPenalty({paintedUntil:3},4),paintPenalty({paintedUntil:9,paintedDouble:9},3),paintPenalty({paintedUntil:9,paintedDouble:2},3),paintPenalty(undefined,1),paintPenalty({},0)],[0,-2,0,-4,-2,0,0]);
});

// The gunner's car at x 400, y 1200 px (100 px an inch) faces up the scene; the target car, 4 inches ahead, faces it.
async function range(preset) {
  allow();
  const p=driver("Gunner"),q=driver("Target pilot"),a=vehicle("Shooter",p),b=vehicle("Target",q);game.actors.push(p,q,a,b);
  const [weapon]=await a.createEmbeddedDocuments("Item",[structuredClone(PRESETS[preset])]);
  const source=token(a,400,1200,0),target=token(b,400,800,180);canvas.scene=scene;await command("start");
  const fieldsOf=()=>[...scene.drawings].map(drawing=>({kind:drawing.getFlag("ballistic-asphalt","hazard")?.kind,box:[drawing.x,drawing.y,drawing.shape.width,drawing.shape.height]})).filter(field=>field.kind);
  return {a,b,p,weapon,fieldsOf,
    ground:(modifier,x=4.25)=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,person:p.id,targetType:"ground",groundX:x,groundY:9,modifier}),
    car:(modifier,extra={})=>command("attack",a,{itemId:weapon.id,tokenUuid:source.uuid,targetUuid:target.uuid,person:p.id,side:"front",modifier,...extra})};
}

test("in play a bag that hits a ground square lays a 1 by 1 inch field centred on it; a miss lays nothing",async()=>{
  for(const [preset,kind] of [["oilGun","oil"],["paintGun","paint"],["oilGunIce","ice"]]) {
    resetGameplay();
    const f=await range(preset);
    assert.match(String(await f.ground(-20)),/the bag bursts on the way; nothing is laid/);
    assert.deepEqual(f.fieldsOf(),[],preset);assert.equal(f.weapon.system.ammunition.value,9);
    await phases(5);
    assert.match(String(await f.ground(20)),new RegExp(`a 1 by 1 inch .* field placed`));
    assert.deepEqual(f.fieldsOf(),[{kind,box:[375,850,100,100]}],preset);
  }
});

test("in play a bag's square field must lie on the scene, and a missed shot at a car lays and coats nothing",async()=>{
  const f=await range("oilGun");
  await assert.rejects(f.ground(20,0.3),/Ground X/);
  assert.match(String(await f.car(-20)),/the bag bursts on the way; nothing is laid/);
  await phases(5);
  assert.deepEqual(f.fieldsOf(),[]);assert.equal(f.b.system.turnState.paintedUntil??0,0);
});

test("in play an igniting oil bag's slick lights a phase after it is laid",async()=>{
  const f=await range("oilGunFlaming");
  await f.ground(20);
  assert.deepEqual(f.fieldsOf(),[{kind:"oil",box:[375,850,100,100]}]);
  await command("next");
  assert.equal(f.fieldsOf()[0].kind,"burningOil");
});

test("in play a bag that hits a car coats it and leaves the usual counter under it, at 2 less to hit",async()=>{
  const f=await range("oilGun");
  const report=String(await f.car(20));
  assert.match(report,/"other":18/,"the vehicle penalty is in the modifiers");
  assert.match(report,/it is coated through turn 4 .*an? oil field is left under it/);
  await phases(5);
  assert.equal(f.b.system.turnState.paintedUntil,4);assert.equal(f.b.system.turnState.paintedDouble,undefined);
  assert.deepEqual(f.fieldsOf(),[{kind:"oil",box:[400,800,50,100]}]);
  assert.equal(Object.values(f.b.system.armor).every(face=>face.value===face.max),true,"no damage");
  await assert.rejects(f.car(20,{targetType:"tire",tire:0}),/ground square or at a vehicle's body/);
});

test("in play a glow paint bag marks the car it coats as glowing, and its field carries the glow",async()=>{
  let f=await range("paintGunGlow");
  assert.match(String(await f.car(20)),/it is coated, heavily, through turn 11/);
  assert.notEqual(f.b.system.turnState.glowing,true,"not before the hit resolves");
  await phases(5);
  assert.deepEqual([f.b.system.turnState.paintedUntil,f.b.system.turnState.paintedDouble,f.b.system.turnState.glowing],[11,11,true]);
  assert.equal(scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard").load,"glow");
  resetGameplay();
  f=await range("paintGunGlow");
  await f.ground(20);
  assert.deepEqual([scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard").kind,scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard").load],["paint","glow"]);
  resetGameplay();
  f=await range("paintGun");
  await f.car(20);await phases(5);
  assert.notEqual(f.b.system.turnState.glowing,true);assert.equal(scene.drawings.at(-1).getFlag("ballistic-asphalt","hazard").load,undefined);
});

test("in play a paint bag on a car's front doubles the paint penalty for ten turns; an ice bag only leaves ice",async()=>{
  let f=await range("paintGun");
  assert.match(String(await f.car(20)),/it is coated, heavily, through turn 11/);
  await phases(5);
  assert.deepEqual([f.b.system.turnState.paintedUntil,f.b.system.turnState.paintedDouble],[11,11]);
  assert.equal(paintPenalty(f.b.system.turnState,2),-4);
  assert.equal(f.fieldsOf()[0].kind,"paint");
  resetGameplay();
  f=await range("oilGunIce");
  assert.match(String(await f.car(20)),/an? ice field is left under it/);
  await phases(5);
  assert.equal(f.b.system.turnState.paintedUntil??0,0);
  assert.deepEqual(f.fieldsOf(),[{kind:"ice",box:[400,800,50,100]}]);
  resetGameplay();
  f=await range("oilGunFlaming");
  await f.car(20);await phases(5);
  assert.deepEqual([f.fieldsOf()[0].kind,f.b.system.turnState.paintedUntil],["oil",4],"too thinly spread to light");
});
