// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {PRESETS} from "../module/data/equipment.mjs";
import {weaponDeclaration,weaponDeclarationClass,DECLARATION_CLASSES} from "../module/rules/weapon-declaration.mjs";

const weapon=(key,extra={})=>({type:"weapon",name:`Secret ${key}`,system:{...structuredClone(PRESETS[key].system),...extra}});
const component=(key,extra={})=>({type:"component",name:key,system:{...structuredClone(PRESETS[key].system),...extra}});
const texts=items=>weaponDeclaration(items).map(entry=>entry.text);

// Classic pp. 55-56 group every vehicle weapon under one of eight headings.
test("every catalogue vehicle weapon falls under its heading (Classic pp. 55-56, Compendium pp. 76 and 78, 1992 catalogue pp. 200-202)",()=>{
  const expected={
    smallBore:["gun","rotary","heavyRotary","cannon","recoilless","scatterGun","dartGun","lightGun","heavyGun","needleGun"],
    largeBore:["antiArmor","grenadeLauncher","autoGrenadeLauncher","spikeProjector","heavyCannon","tankGun","deluxeTankGun","heavyRecoilless","illuminationLauncher","mineThrower","mineThrowerImproved","oilGun","oilGunSand","paintGun","paintGunGlow","paintGunSand","oilGunFlaming","oilGunIce"],
    rocket:["rocket","lightRocket","mediumRocket","miniRocket","rocketPod","variablePod","microLauncher","launcher","superRocket","radarMissile","wireMissile","deluxeRadarMissile","deluxeWireMissile","plantShortRocket",
      ...["","ArmorPiercing","IncendiaryWarhead","Training","SmokeRocket","TearGasRocket"].flatMap(load=>["rocket","mediumRocket","lightRocket","miniRocket"].map(key=>key+load))
        .concat("radarMissile","wireMissile","plantShortRocket","superRocket").flatMap(key=>[1,2,3].map(size=>`${key}Magazine${size}`))],
    laser:["lightLaser","mediumLaser","laser","heavyLaser","infraredLightLaser","infraredMediumLaser","infraredLaser","infraredHeavyLaser","xrayLaser","heavyXrayLaser","targetingLaser","commLaser","pulseLightLaser","pulseMediumLaser","pulseLaser","pulseHeavyLaser","pulseXrayLaser","pulseHeavyXrayLaser","twinLaser","infraredTwinLaser","pulseTwinLaser","pulseInfraredLightLaser","pulseInfraredMediumLaser","pulseInfraredLaser","pulseInfraredHeavyLaser","pulseInfraredTwinLaser"],
    flamethrower:["flame","heavyFlame","lightFlame"],
    droppedSolid:["mine","improvedMine","heavyMine","remoteMine","dualMine","remoteImprovedMine","dualImprovedMine","remoteHeavyMine","dualHeavyMine","spikes","chaff","heavyChaff","chaffDischarger","fakeDischarger","sandDischarger","spikePlate","fakeSpikePlate","dartDischarger","closeDefenseDischarger","mineProximityFuse","improvedMineProximityFuse","heavyMineProximityFuse"],
    droppedLiquid:["oil","burningOil","heavyOil","heavyBurningOil","iceDropper","heavyIceDropper","oilDischarger","burningOilDischarger","iceDischarger","foamDischarger"],
    droppedGas:["paint","smoke","smokeHotSmoke","tearGasSmoke","heavyPaint","heavySmoke","heavySmokeHotSmoke","cloudBomb","smokeStreamer","smokeStreamerHotSmoke","tearGasStreamer","paintStreamer","flameCloud","heavyFlameCloud","flameStreamer","flameCloudDischarger","paintDischarger","glowPaintDischarger","smokeDischarger","hotSmokeDischarger","tearGasDischarger"]
  };
  // A weapon loaded with an ammunition variant is checked against its own weapon below.
  const variantOf=key=>PRESETS[key].flags["ballistic-asphalt"].ammunition?.weapon;
  const weaponKeys=Object.keys(PRESETS).filter(key=>PRESETS[key].type==="weapon"&&!variantOf(key)).sort();
  for(const key of Object.keys(PRESETS).filter(variantOf))assert.equal(weaponDeclarationClass(PRESETS[key].system),weaponDeclarationClass(PRESETS[variantOf(key)].system),key);
  assert.deepEqual(Object.values(expected).flat().sort(),weaponKeys);
  for(const [category,keys]of Object.entries(expected))for(const key of keys)assert.equal(weaponDeclarationClass(PRESETS[key].system),category,key);
});

// Page 55's examples: a front machine gun and a rear smokescreen.
test("a declaration gives class and location only, never the weapon",()=>{
  const items=[weapon("gun"),weapon("smoke"),component("extinguisher")];
  const declaration=weaponDeclaration(items);
  assert.deepEqual(declaration.map(entry=>entry.text),["small-bore projectile, front","dropped gas, rear"]);
  const published=JSON.stringify(declaration);
  for(const secret of ["Secret","gun","smoke","1d6","1000"])assert(!published.includes(secret),secret);
  assert.deepEqual(Object.keys(declaration[0]).sort(),["category","count","label","mount","sidecar","text"]);
});

test("weapons of one class at one location are counted together",()=>{
  assert.deepEqual(texts([weapon("gun"),weapon("rotary"),weapon("gun",{mount:"rear"}),weapon("laser",{mount:"left"}),weapon("infraredLaser",{mount:"left"})]),
    ["2 × small-bore projectile, front","small-bore projectile, rear","2 × laser, left"]);
  // Quantity records count each weapon.
  assert.deepEqual(texts([weapon("rocket",{quantity:3})]),["3 × rocket, front"]);
});

// Page 55: the multi-fire rocket pod is declared as a single rocket.
test("a fake port imitates each class, including on a raised turret, and never shows from cargo",()=>{
  for(const [portClass,label] of Object.entries(DECLARATION_CLASSES)) {
    if(portClass==="unclassified")continue;
    const fake=component("fakeWeapon",{portClass,mount:"turret"});
    const turret=component("popup2",{turretRaised:false});
    assert.deepEqual(texts([fake,turret]),[]);
    turret.system.turretRaised=true;
    assert.deepEqual(texts([fake,turret]),[`${label.toLowerCase()}, turret`]);
    fake.system.location="cargo";
    assert.deepEqual(texts([fake,turret]),[]);
    fake.system.location="equipment";fake.system.durability.value=0;
    assert.deepEqual(texts([fake,turret]),[]);
  }
});

test("a multi-fire rocket pod is declared as one rocket",()=>{
  assert.deepEqual(texts([weapon("rocketPod")]),["rocket, front"]);
  assert.deepEqual(texts([weapon("rocketPod"),weapon("rocket")]),["2 × rocket, front"]);
});

test("sidecar weapons are declared at their sidecar location",()=>{
  assert.deepEqual(texts([weapon("gun",{onSidecar:true,mount:"right"}),weapon("gun",{mount:"right"})]),
    ["small-bore projectile, right","small-bore projectile, sidecar right"]);
});

// Page 58: a pop-up turret hides inside the vehicle until raised.
test("weapons in a lowered concealed turret are not declared",()=>{
  const turretGun=weapon("gun",{mount:"turret"});
  assert.deepEqual(texts([component("popup1",{turretRaised:false}),turretGun,weapon("smoke")]),["dropped gas, rear"]);
  assert.deepEqual(texts([component("popup1",{turretRaised:true}),turretGun]),["small-bore projectile, turret"]);
  assert.deepEqual(texts([component("turret1"),turretGun]),["small-bore projectile, turret"]);
  // A packed concealed turret is not the installed one.
  assert.deepEqual(texts([component("popup1",{location:"cargo"}),component("turret1"),turretGun]),["small-bore projectile, turret"]);
  // Concealment is per hull and doesn't depend on item order.
  const lowered=component("popup1",{turretRaised:false}),sidecarGun=weapon("gun",{mount:"turret",onSidecar:true});
  assert.deepEqual(texts([lowered,turretGun,sidecarGun]),["small-bore projectile, sidecar turret"]);
  assert.deepEqual(texts([component("popup1",{turretRaised:false,onSidecar:true}),turretGun,sidecarGun]),["small-bore projectile, turret"]);
  for(const order of [[lowered,component("turret1")],[component("turret1"),lowered]])
    assert.deepEqual(texts([...order,turretGun]),["small-bore projectile, turret"]);
});

test("an explicit zero quantity declares nothing",()=>{
  assert.deepEqual(texts([weapon("gun",{quantity:0}),weapon("smoke",{quantity:-1})]),[]);
});

test("records with an inherited system property are read like documents",()=>{
  class Doc {constructor(type,system){this.type=type;this._system=system;} get system(){return this._system;}}
  assert.deepEqual(texts([new Doc("component",{...PRESETS.popup1.system,turretRaised:false}),new Doc("weapon",{...PRESETS.gun.system,mount:"turret"}),new Doc("weapon",PRESETS.oil.system)]),["dropped liquid, rear"]);
});

test("packed and personal weapons are not vehicle weapon ports",()=>{
  assert.deepEqual(texts([weapon("gun",{location:"cargo"}),weapon("laser",{personal:true}),component("aimComputer")]),[]);
});

test("records that don't match the catalogue are reported, not guessed",()=>{
  // An edited plain projectile can't be placed under a heading.
  assert.equal(weaponDeclarationClass({...PRESETS.gun.system,damage:"2d6"}),"unclassified");
  assert.equal(weaponDeclarationClass({kind:"plasma"}),"unclassified");
  for(const bad of [null,undefined,"gun",[],{kind:7}])assert.equal(weaponDeclarationClass(bad),"unclassified");
  assert.equal(DECLARATION_CLASSES.unclassified,"Unclassified weapon");
  assert.deepEqual(texts([weapon("gun",{damage:"2d6"}),weapon("gun",{mount:"roof"}),null,"junk",{type:"weapon",system:null}]),
    ["small-bore projectile, unrecorded location","unclassified weapon, front"]);
  // An absent mount takes the schema's front default.
  const {mount,...unmounted}=structuredClone(PRESETS.smoke.system);
  assert.deepEqual(texts([{type:"weapon",system:unmounted}]),["dropped gas, front"]);
  assert.throws(()=>weaponDeclaration(null),/installed items/);
});

test("building the declaration leaves the items unchanged",()=>{
  const items=[component("popup2",{turretRaised:false}),weapon("gun",{mount:"turret"}),weapon("rocketPod"),weapon("oil")];
  const before=structuredClone(items);
  weaponDeclaration(items);
  assert.deepEqual(items,before);
});
