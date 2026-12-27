// SPDX-License-Identifier: GPL-3.0-only
// Names follow the item naming rule in docs/licensing.md; the books' own terms are search terms only, in
// also-called.mjs. Bare mechanics verified against Classic pp. 55-58.
import {smokeLineCounters,STREAMER_COUNTERS} from "../rules/smoke-rockets.mjs";
import {foamSizeForDice} from "../rules/foam-and-dischargers.mjs";
import {presetAllowed,presetListLabel} from "../rules/publications.mjs";
import {buyListOrder,buyListSearch} from "../rules/buy-list.mjs";
import {vehicleTerms} from "./also-called.mjs";
import {BOAT_PRESETS} from "../rules/boats.mjs";
import {HELICOPTER_PRESETS} from "../rules/helicopters.mjs";
import {PERSONAL_PRESETS} from "./personal-equipment.mjs";
import {craftRefusal} from "../rules/craft-equipment.mjs";
import {PLANTS} from "../rules/power-plants.mjs";
import {SECOND_PLANT_SOURCE,secondPlantSystem} from "../rules/second-plant.mjs";
import {ROCKET_MAGAZINE_SOURCE,ROCKET_MAGAZINE_SIZES,rocketMagazineSystem} from "../rules/rocket-magazine.mjs";
const reference = page => ({"ballistic-asphalt": {source: {publication: "classic-2014", page}}});
const weapon = (page, name, toHit, damage, cost, weight, spaces, dp, shots, ammoCost, ammoWeight, extras = {}) => ({
  name, type: "weapon", img: "systems/ballistic-asphalt/assets/weapon.svg",
  flags: reference(page),
  system: { kind: "projectile", toHit, damage, cost, weight, spaces, durability: {value: dp,max: dp}, ammunition: {value: shots,max: shots}, ammoCost, ammoWeight, ...extras }
});
export const PRESETS = {
  rollCage: {name:"Roll cage",type:"component",flags:reference(58),system:{kind:"rollCage",spaces:1,durability:{value:1,max:1}}},
  safetySeat: {name:"Safety seat",type:"component",flags:reference(59),system:{kind:"safetySeat",cost:500,weight:25,spaces:0,durability:{value:1,max:1}}},
  brakeControl: {name:"Anti-lock braking system",type:"component",flags:reference(59),system:{kind:"brakeControl",cost:1000,weight:0,spaces:0,durability:{value:1,max:1}}},
  activeSuspension: {name:"Active suspension",type:"component",flags:reference(59),system:{kind:"activeSuspension",cost:4000,weight:100,spaces:0,durability:{value:1,max:1}}},
  spoiler: {name:"Spoiler",type:"component",flags:reference(59),system:{kind:"spoiler",mount:"rear",armorType:"plastic",weight:0,cost:0,spaces:0,durability:{value:1,max:1}}},
  airdam: {name:"Air dam",type:"component",flags:reference(59),system:{kind:"airdam",mount:"front",armorType:"plastic",weight:0,cost:0,spaces:0,durability:{value:1,max:1}}},
  wheelguard: {name:"Wheel guard",type:"component",flags:reference(59),system:{kind:"wheelguard",armorType:"plastic",guardArmor:{value:5,max:5},guardMetal:{value:0,max:0},guardRaised:true,weight:0,cost:0,spaces:0,durability:{value:1,max:1}}},
  // A shroud that only looks like one (Compendium 1990 p. 86): $2 and 1 lb, priced by construction.
  decoyWheelguard: {name:"Fake wheel guard",type:"component",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:86}}},system:{kind:"wheelguard",guardFake:true,armorType:"plastic",guardArmor:{value:1,max:1},guardMetal:{value:0,max:0},guardRaised:true,weight:0,cost:0,spaces:0,durability:{value:1,max:1}}},
  guardActuator: {name:"Retractable wheel guards",type:"component",flags:reference(58),system:{kind:"guardActuator",cost:250,weight:50,spaces:1,durability:{value:1,max:1}}},
  gun: weapon(55,"Machine gun",7,"1d6",1000,150,1,3,20,25,2.5,{areaEffect: true}),
  rotary: weapon(55,"Rotary machine gun",6,"2d6",2000,350,2,3,20,35,5,{areaEffect: true}),
  cannon: weapon(55,"Autocannon",6,"3d6",6500,500,3,4,10,75,10,{burst: true}),
  recoilless: weapon(55,"Recoilless rifle",7,"2d6",1500,300,2,4,10,35,5,{burst: true}),
  antiArmor: weapon(55,"Anti-tank gun",8,"3d6",2000,600,3,5,10,50,10,{burst: true,explosive: true}),
  rocket: weapon(55,"Heavy rocket",9,"3d6",200,100,1,2,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true}),
  lightRocket: weapon(55,"Light rocket",9,"1d6",75,25,0.5,1,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true}),
  mediumRocket: weapon(55,"Medium rocket",9,"2d6",140,50,1,2,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true}),
  miniRocket: weapon(55,"Mini rocket",9,"1d6-1",50,20,1/3,1,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true}),
  rocketPod: weapon(55,"Multi-fire rocket pod",9,"1d6",450,150,2,3,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true,rocketPod: true,rockets: 6}),
  microLauncher: weapon(55,"Micro-missile launcher",8,"1d6",750,100,1,2,10,20,2.5,{burst: true,explosive: true,repairClass: "rocket"}),
  launcher: weapon(56,"Rocket launcher",8,"2d6",1000,200,2,2,10,35,5,{burst: true,explosive: true,repairClass: "rocket"}),
  laser: weapon(56,"Laser",6,"3d6",8000,500,2,2,0,0,0,{kind: "laser",energyCost: 2,fireModifier: 1,areaEffect: true}),
  lightLaser: weapon(56,"Light laser",6,"1d6",3000,200,1,2,0,0,0,{kind: "laser",energyCost: 1,areaEffect: true}),
  mediumLaser: weapon(56,"Medium laser",6,"2d6",5500,350,2,2,0,0,0,{kind: "laser",energyCost: 2,fireModifier: 1,areaEffect: true}),
  heavyLaser: weapon(56,"Heavy laser",6,"4d6",12000,1000,3,2,0,0,0,{kind: "laser",energyCost: 3,fireModifier: 2,areaEffect: true}),
  flame: weapon(56,"Flamethrower",6,"1d6",500,450,2,2,10,25,5,{kind: "flame",fireModifier: 4,burnDuration: 3,maxRange: 10,explosive: true,areaEffect: true}),
  mine: weapon(56,"Mine dropper",7,"2d6",500,150,2,2,10,50,5,{kind: "mine",mount: "rear"}),
  improvedMine: weapon(56,"Improved mine dropper",7,"2d6+3",750,150,2,2,5,100,10,{kind: "improvedMine",mount: "rear"}),
  spikes: weapon(56,"Spike dropper",7,"1d6",100,25,1,4,10,20,5,{kind: "spikes",mount: "rear"}),
  spikeProjector: weapon(55,"Spike gun",7,"1d6",750,150,2,2,10,40,10,{kind: "projectedSpikes",areaEffect: true}),
  grenadeLauncher: weapon(55,"Grenade launcher",7,"0",1000,200,2,2,10,0,4,{kind: "grenadeLauncher",ammunition: {value: 0,max: 10},grenadeRounds: []}),
  oil: weapon(56,"Oil jet",7,"0",250,25,2,3,25,10,2,{kind: "oil",mount: "rear"}),
  burningOil: weapon(56,"Flaming oil jet",7,"1d6-2",300,30,2,3,25,35,2,{kind: "burningOil",mount: "rear",explosive: true,fireModifier: 3,burnDuration: 2}),
  smoke: weapon(56,"Smokescreen",7,"0",250,25,1,4,10,10,5,{kind: "smoke",mount: "rear"}),
  paint: weapon(56,"Paint spray",7,"0",400,25,1,2,25,10,2,{kind: "paint",mount: "rear"}),
  extinguisher: {name: "Fire extinguisher",type: "component",flags: reference(58),system: {kind: "extinguisher",cost: 300,weight: 150,spaces: 1,capacity: 3,durability: {value: 1,max: 1}}},
  improvedExtinguisher: {name: "Improved fire extinguisher",type: "component",flags: reference(58),system: {kind: "extinguisher",cost: 500,weight: 200,spaces: 1,capacity: 4,durability: {value: 1,max: 1}}},
  turret1: {name: "One-space turret",type: "component",flags: reference(58),system: {kind: "turret",cost: 1000,weight: 150,spaces: 1,capacity: 1,durability: {value: 1,max: 1}}},
  turret2: {name: "Two-space turret",type: "component",flags: reference(58),system: {kind: "turret",cost: 1500,weight: 200,spaces: 2,capacity: 2,durability: {value: 1,max: 1}}},
  turret3: {name: "Three-space turret",type: "component",flags: reference(58),system: {kind: "turret",cost: 2500,weight: 300,spaces: 2,capacity: 3,durability: {value: 1,max: 1}}},
  popup1: {name:"One-space pop-up turret",type:"component",flags:reference(58),system:{kind:"turret",popUp:true,turretRaised:false,cost:2000,weight:300,spaces:3,capacity:1,durability:{value:1,max:1}}},
  popup2: {name:"Two-space pop-up turret",type:"component",flags:reference(58),system:{kind:"turret",popUp:true,turretRaised:false,cost:2500,weight:350,spaces:4,capacity:2,durability:{value:1,max:1}}},
  popup3: {name:"Three-space pop-up turret",type:"component",flags:reference(58),system:{kind:"turret",popUp:true,turretRaised:false,cost:3500,weight:450,spaces:5,capacity:3,durability:{value:1,max:1}}},
  ramplate: {name: "Ram plate",type: "component",flags: reference(57),system: {kind: "ramplate",mount: "front",durability: {value: 1,max: 1}}},
  decoyRamplate: {name: "Fake ram plate",type: "component",flags: reference(57),system: {kind: "decoyRamplate",mount: "front",weight: 0,cost: 0,spaces: 0,durability: {value: 1,max: 1}}},
  bumperSpikesFront: {name: "Bumper spikes, front",type: "component",flags: reference(57),system: {kind: "bumperSpikes",mount: "front",weight: 0,cost: 0,spaces: 0,durability: {value: 1,max: 1}}},
  bumperSpikesRear: {name: "Bumper spikes, rear",type: "component",flags: reference(57),system: {kind: "bumperSpikes",mount: "rear",weight: 0,cost: 0,spaces: 0,durability: {value: 1,max: 1}}},
  // Car/trike blades price from the body's plastic armor rate (construction.mjs).
  bodyBlades: {name: "Body blades",type: "component",flags: reference(57),system: {kind: "bodyBlades",weight: 0,cost: 0,spaces: 0,durability: {value: 1,max: 1}}},
  fakeBlades: {name: "Fake body blades",type: "component",flags: reference(57),system: {kind: "fakeBlades",cost: 20,weight: 0,spaces: 0,durability: {value: 1,max: 1}}},
  // One of the four separately recorded cases of a field workshop (p. 59).
  portableShopCase: {name: "Portable shop case",type: "component",flags: reference(59),system: {kind: "portableShopCase",cost: 1000,weight: 75,spaces: 1,durability: {value: 2,max: 2}}},
  brushcutter: {name: "Brushcutter",type: "component",flags: reference(57),system: {kind: "brushcutter",mount: "front",cost: 100,weight: 20,spaces: 0,durability: {value: 1,max: 1}}},
  searchlight: {name: "Searchlight",type: "component",flags: reference(59),system: {kind: "searchlight",cost: 200,weight: 50,spaces: 1,durability: {value: 1,max: 1}}},
  armoredSearchlight: {name: "Armored searchlight",type: "component",flags: reference(59),system: {kind: "searchlight",cost: 500,weight: 75,spaces: 1,durability: {value: 5,max: 5}}}
};

export const CYCLE_ACCESSORIES = {
  jettisonJoining: {name: "Sidecar jettison joining",type: "component",flags: reference(53),system: {kind: "jettisonJoining",cost: 300,weight: 0,spaces: 0,durability: {value: 1,max: 1}}},
  cycleBlades: {name: "Cycle blades",type: "component",flags: reference(53),system: {kind: "cycleBlades",cost: 50,weight: 20,spaces: 0,durability: {value: 1,max: 1}}}
};

for (const key of ["lightLaser", "mediumLaser", "laser", "heavyLaser"]) {
  const preset = structuredClone(PRESETS[key]);
  preset.name = `Infrared ${preset.name.toLowerCase()}`;
  preset.system.cost *= 2;
  preset.system.infrared = true;
  PRESETS[`infrared${key[0].toUpperCase()}${key.slice(1)}`] = preset;
}

// Remote-controlled mines (Classic p. 32), by radio or cable. Remote-only
// mines cost the same; mines that go off either by remote control or when run
// over cost double. "Double the cost" is read as the mines themselves, the
// layer's ammunition, not the layer.
for (const key of ["mine", "improvedMine"]) {
  const base = PRESETS[key], suffix = key[0].toUpperCase() + key.slice(1);
  const remote = structuredClone(base);
  remote.name = `Remote-detonated ${base.name[0].toLowerCase()}${base.name.slice(1)}`;
  remote.flags["ballistic-asphalt"].source.page = 32;
  remote.system.mineTrigger = "remote";
  PRESETS[`remote${suffix}`] = remote;
  const dual = structuredClone(base);
  dual.name = `Dual-trigger ${base.name[0].toLowerCase()}${base.name.slice(1)}`;
  dual.flags["ballistic-asphalt"].source.page = 32;
  dual.system.mineTrigger = "dual";
  dual.system.ammoCost *= 2;
  PRESETS[`dual${suffix}`] = dual;
}

// Tear gas can be loaded in a smokescreen (Classic p. 33): $50 and 1 lb per
// shot instead of smoke's price. The dispenser itself is unchanged.
PRESETS.tearGasSmoke = structuredClone(PRESETS.smoke);
PRESETS.tearGasSmoke.name = "Smokescreen, tear gas";
PRESETS.tearGasSmoke.flags["ballistic-asphalt"].source.page = 33;
Object.assign(PRESETS.tearGasSmoke.system, {gasLoad: true,ammoCost: 50,ammoWeight: 1});

// A universal turret (Classic p. 58) adds $1,000 to any turret, with no
// extra weight or space, and lifts the ordinary 45-degree elevation limit.
for(const key of ["turret1","turret2","turret3","popup1","popup2","popup3"]) {
  const preset=structuredClone(PRESETS[key]);
  preset.name=`Universal ${preset.name[0].toLowerCase()}${preset.name.slice(1)}`;
  preset.system.cost+=1000;
  preset.system.universal=true;
  PRESETS[`universal${key[0].toUpperCase()}${key.slice(1)}`]=preset;
}

// Classic's public PDF omits its table insert. Adopt only these matching
// entries' radii from Compendium 2e (1990), printed p. 34 / PDF p. 35.
for(const [key,radius]of Object.entries({cannon:2,recoilless:2,antiArmor:2,rocket:2,lightRocket:1,mediumRocket:1,miniRocket:0.5,rocketPod:2,microLauncher:1,launcher:2})) {
  PRESETS[key].system.burstRadius=radius;
  PRESETS[key].flags["ballistic-asphalt"].supplementalSources=[{publication:"compendium-2e-1990",page:34,fields:["burstRadius"]}];
}

for(const [key,name,kind,cost,capacity,page,weight,spaces]of [
  ["aimComputer","Targeting computer","aimingComputer",1000,1,58,0,0],
  ["precisionAimComputer","High-resolution targeting computer","aimingComputer",4000,2,58,0,0],
  ["singleComputer","Single-weapon computer","singleComputer",500,1,58,0,0],
  ["precisionSingleComputer","High-resolution single-weapon computer","singleComputer",2500,2,58,0,0],
  ["neuralAim","Neural weapon link","neuralAim",16000,3,57,100,1],
  ["vehicleComputer","Vehicle computer","vehicleComputer",4000,1,58,0,0]
])PRESETS[key]={name,type:"component",flags:reference(page),system:{kind,cost,capacity,weight,spaces,repairClass:"computer",requiresPlant:kind!=="neuralAim",durability:{value:1,max:1}}};

for(const [key,name,kind,cost,page]of [["weaponLink","Weapon link","weaponLink",50,33],["smartLink","Smart link","smartLink",500,58]])PRESETS[key]={name,type:"component",flags:reference(page),system:{kind,cost,weight:0,spaces:0,linkMembers:[],durability:{value:1,max:1}}};

// Compendium, second edition (1990): weapons Classic does not have, which the
// present rules run from their numbers alone (#27 step 2). Each line was read
// from the weapon's own entry (pp. 76 and 78) and checked against the pp. 34-35
// list. Hidden in a world until its GM allows the publication.
const COMPENDIUM = "compendium-2e-1990";
const compendiumWeapon = (...values) => {
  const preset = weapon(...values);
  preset.flags["ballistic-asphalt"].source.publication = COMPENDIUM;
  return preset;
};
Object.assign(PRESETS, {
  // Heavy-duty dispensers (p. 79): the same cloud or slick on a counter twice as long and twice as wide.
  heavySmoke: compendiumWeapon(79,"Heavy-duty smokescreen",7,"0",500,50,2,4,10,40,20,{kind: "smoke",mount: "rear",heavyField: true}),
  heavyPaint: compendiumWeapon(79,"Heavy-duty paint spray",7,"0",800,50,2,3,10,40,8,{kind: "paint",mount: "rear",heavyField: true}),
  heavyOil: compendiumWeapon(79,"Heavy-duty oil jet",7,"0",500,50,3,4,10,40,8,{kind: "oil",mount: "rear",heavyField: true}),
  heavyBurningOil: compendiumWeapon(79,"Heavy-duty flaming oil jet",7,"1d6-2",550,60,3,4,10,140,8,{kind: "burningOil",mount: "rear",explosive: true,fireModifier: 3,burnDuration: 2,heavyField: true}),
  // Ice dispensers (p. 79): a patch of ice on the road; the heavy-duty one lays a counter twice as long and wide.
  iceDropper: compendiumWeapon(79,"Ice dropper",7,"0",750,50,2,3,25,20,2,{kind: "ice",mount: "rear"}),
  heavyIceDropper: compendiumWeapon(79,"Heavy-duty ice dropper",7,"0",1000,100,3,4,10,100,10,{kind: "ice",mount: "rear",heavyField: true}),
  // Cloud streamers (p. 79): one weapon sold with one of three loads, two shots of the same load. A shot lays a
  // straight line of five 1 by 1/2 inch cloud counters out from its mount side, aimed inside that side's arc.
  smokeStreamer: compendiumWeapon(79,"Gas streamer, smoke",7,"0",100,50,1,1,2,50,25,{smokeLine: STREAMER_COUNTERS,lineKind: "smoke"}),
  tearGasStreamer: compendiumWeapon(79,"Gas streamer, tear gas",7,"0",100,50,1,1,2,100,25,{smokeLine: STREAMER_COUNTERS,lineKind: "irritant",gasLoad: true}),
  paintStreamer: compendiumWeapon(79,"Gas streamer, paint",7,"0",100,50,1,1,2,50,10,{smokeLine: STREAMER_COUNTERS,lineKind: "paint"}),
  // One-shot dischargers (p. 85): a single charge on the outside of a facing, 5 lb and no space. Each lays the
  // counter its dispenser lays. Flame cloud, flechette and point-defense charges are not entered.
  oilDischarger: compendiumWeapon(85,"Oil discharger",7,"0",50,5,0,1,1,0,0,{kind: "oil",mount: "rear",disposable: true,discharger: true}),
  burningOilDischarger: compendiumWeapon(85,"Flaming oil discharger",7,"1d6-2",100,5,0,1,1,0,0,{kind: "burningOil",mount: "rear",fireModifier: 3,burnDuration: 2,disposable: true,discharger: true}),
  iceDischarger: compendiumWeapon(85,"Ice discharger",7,"0",75,5,0,1,1,0,0,{kind: "ice",mount: "rear",disposable: true,discharger: true}),
  paintDischarger: compendiumWeapon(85,"Paint discharger",7,"0",40,5,0,1,1,0,0,{kind: "paint",mount: "rear",disposable: true,discharger: true}),
  glowPaintDischarger: compendiumWeapon(85,"Glow paint discharger",7,"0",160,5,0,1,1,0,0,{kind: "paint",mount: "rear",fieldLoad: "glow",disposable: true,discharger: true}),
  smokeDischarger: compendiumWeapon(85,"Smoke discharger",7,"0",50,5,0,1,1,0,0,{kind: "smoke",mount: "rear",disposable: true,discharger: true}),
  tearGasDischarger: compendiumWeapon(85,"Tear gas discharger",7,"0",75,5,0,1,1,0,0,{kind: "smoke",mount: "rear",gasLoad: true,disposable: true,discharger: true}),
  // p. 76: harms people on foot and tires only (rules/soft-targets.mjs).
  dartGun: compendiumWeapon(76,"Flechette gun",6,"1d6+1",700,100,1,2,20,10,2.5,{areaEffect: true,softOnly: true}),
  scatterGun: compendiumWeapon(76,"Vehicle shotgun",6,"2",950,90,1,2,10,5,1,{areaEffect: true}),
  heavyCannon: compendiumWeapon(76,"Heavy cannon",7,"4d6",4500,500,4,5,10,100,10,{burst: true,burstRadius: 2}),
  // p. 77: oversized vehicles only, facing front or back (rules/restricted-mounts.mjs).
  tankGun: compendiumWeapon(77,"Tank gun",7,"8d6",10000,1200,10,10,10,100,20,{burst: true,burstRadius: 2,explosive: true,tankGun: true}),
  // Magnetic needle gun (p. 76): a round and half a power unit for every shot (module/rules/shot-draw.mjs).
  needleGun: compendiumWeapon(76,"Magnetic needle gun",6,"3d6",10000,300,2,3,10,50,10,{areaEffect: true,shotDraw: 0.5}),
  // The fire table on p. 31 has no row for either X-ray beam, so neither has a
  // fire modifier. They have no infrared version (p. 78).
  xrayLaser: compendiumWeapon(78,"X-ray laser",7,"4d6",15000,750,3,3,0,0,0,{kind: "laser",energyCost: 4,areaEffect: true}),
  heavyXrayLaser: compendiumWeapon(78,"Heavy X-ray laser",7,"5d6",20000,1500,5,3,0,0,0,{kind: "laser",energyCost: 5,areaEffect: true}),
  // The twin laser (p. 78): two tubes in one mount. At its last point of durability one tube is gone and it does
  // one die and two (twin-laser.mjs). Its fire modifier is from the table on p. 31.
  twinLaser: compendiumWeapon(78,"Twin laser",6,"2d6+6",10000,750,2,3,0,0,0,{kind: "laser",energyCost: 3,fireModifier: 1,areaEffect: true,twin: true}),
  // Flame clouds (p. 79; fire table p. 31): the cloud lights a phase after it is laid and burns two turns.
  // Chaff dispensers (pp. 79-80): a cloud of foil that spoils radar-directed fire for one second (rules/chaff.mjs).
  chaff: compendiumWeapon(79,"Chaff dispenser",7,"0",300,25,1,2,10,10,2,{kind: "chaff",mount: "rear"}),
  // p. 77: throws a mine counter onto a square up to 2 inches away (rules/mine-thrower.mjs). Five mines, priced and
  // weighed as the mine layer's: ordinary mines, or the reinforced ones.
  // Illumination launcher (p. 77): its shell lights the whole play area (module/rules/flares.mjs). The page gives no
  // to-hit number or damage, as nothing is rolled: the stored 7 is the dropped weapons' unused default.
  illuminationLauncher: compendiumWeapon(77,"Illumination launcher",7,"0",500,100,1,2,5,50,5,{areaLight: true,mount: "top"}),
  mineThrower: compendiumWeapon(77,"Mine thrower",5,"2d6",2250,275,3,3,5,50,5,{thrownField: "mine",maxRange: 2}),
  mineThrowerImproved: compendiumWeapon(77,"Mine thrower, improved mines",5,"2d6+3",2250,275,3,3,5,100,10,{thrownField: "improvedMine",maxRange: 2}),
  // p. 77: aimed bags of oil or paint that lay a field where they hit (rules/field-guns.mjs).
  oilGun: compendiumWeapon(77,"Oil gun",5,"0",1000,250,3,3,10,25,5,{groundField: "oil"}),
  paintGun: compendiumWeapon(77,"Paint gun",5,"0",1000,250,3,3,10,25,5,{groundField: "paint"}),
  // p. 79: one shot; a heavy smoke cloud that bursts two phases later if its roll succeeds (rules/cloud-bombs.mjs).
  cloudBomb: compendiumWeapon(79,"Cloud bomb",6,"0",1000,100,1,1,1,0,0,{kind: "smoke",mount: "rear",heavyField: true,cloudBomb: true}),
  heavyChaff: compendiumWeapon(80,"Heavy-duty chaff dispenser",7,"0",600,50,2,2,10,40,8,{kind: "chaff",mount: "rear",heavyField: true}),
  // Spike plates (p. 80): one plate, dropped straight down, that harms every tire of a vehicle touching it; and its
  // harmless look-alike. The large plate is for buses and semitrailers and is not entered.
  spikePlate: compendiumWeapon(80,"Underbody spike plate",7,"2d6",200,50,1,4,1,0,0,{kind: "spikes",mount: "underbody",fieldLoad: "plate",disposable: true}),
  fakeSpikePlate: compendiumWeapon(80,"Fake underbody spike plate",7,"0",50,10,1,1,1,0,0,{kind: "spikes",mount: "underbody",fieldLoad: "fakePlate",disposable: true}),
  flameCloud: compendiumWeapon(79,"Flame cloud ejector",7,"0",500,50,2,2,10,60,5,{kind: "flameCloud",mount: "rear"}),
  heavyFlameCloud: compendiumWeapon(79,"Heavy-duty flame cloud ejector",7,"0",1000,100,3,2,10,240,20,{kind: "flameCloud",mount: "rear",heavyField: true}),
  flameStreamer: compendiumWeapon(79,"Gas streamer, flame",7,"0",200,100,2,1,2,300,25,{smokeLine: STREAMER_COUNTERS,lineKind: "flameCloud"}),
  // 1d to people on foot and exposed cycle riders within 2 inches; nothing to tires or vehicle parts (p. 85).
  dartDischarger: compendiumWeapon(85,"Flechette discharger",7,"1d6",50,5,0,1,1,0,0,{kind: "smoke",mount: "rear",disposable: true,discharger: true,burstCharge: "needles"}),
  // 1d to everything within 1 inch: armor takes it whole, tires and parts half, rounded up; the firing vehicle is
  // struck on the charge's facing, and its own tires only from the underbody (p. 85).
  closeDefenseDischarger: compendiumWeapon(85,"Close-defense discharger",7,"1d6",100,5,0,1,1,0,0,{kind: "smoke",mount: "rear",disposable: true,discharger: true,burstCharge: "closeDefense"}),
  flameCloudDischarger: compendiumWeapon(85,"Flame cloud discharger",7,"0",150,5,0,1,1,0,0,{kind: "flameCloud",mount: "rear",disposable: true,discharger: true}),
  // A beam that does no damage and draws no power; with a guidance link it guides rockets (pp. 78, 83).
  targetingLaser: compendiumWeapon(78,"Targeting laser",6,"0",1000,50,0,1,0,0,0,{kind: "laser",energyCost: 0,targetingLaser: true}),
  // Fire modifier and burn duration: p. 31.
  heavyFlame: compendiumWeapon(78,"Heavy-duty flamethrower",6,"2d6",1250,650,3,3,10,50,10,{kind: "flame",fireModifier: 5,burnDuration: 3,maxRange: 15,explosive: true,areaEffect: true}),
  lightFlame: compendiumWeapon(78,"Light flamethrower",6,"1d6-2",350,250,1,1,10,15,3,{kind: "flame",fireModifier: 2,burnDuration: 3,maxRange: 5,explosive: true,areaEffect: true})
});
for (const key of ["heavyCannon", "tankGun"]) PRESETS[key].flags["ballistic-asphalt"].supplementalSources = [{publication: COMPENDIUM,page: 34,fields: ["burstRadius"]}];

// Compendium pp. 88-92: gear the book gives a price, weight and size but no
// game effect (#27 step 2). Each is a part to buy, carry and lose; what it does
// in play is the referee's to judge. Where the book prints no damage points the
// entry has 1, the least a part can have.
const carriedGear = (page, name, cost, weight, spaces, dp = 1, extras = {}) => ({
  name, type: "component", flags: {"ballistic-asphalt": {source: {publication: COMPENDIUM, page}}},
  system: {kind: "carriedGear", cost, weight, spaces, durability: {value: dp, max: dp}, ...extras}
});
for(const [kind,name,cost] of [["dragChute","Drag chute",300],["fireproofChute","Fireproof drag chute",450]]) {
  const item=carriedGear(38,name,cost,20,1,1,{kind,mount:"rear",chuteState:"packed"});
  item.flags["ballistic-asphalt"].source.publication="catalog-2036-1986";
  PRESETS[kind]=item;
}
// 2038 Update p. 14. The link rides on the part or crew member it watches.
for(const [kind,name] of [["damageSensor","Damage sensor"],["deadmanSwitch","Deadman switch"]]) {
  const unit=carriedGear(14,name,100,0,0,1,{kind,watchTarget:"",linkMembers:[]});
  unit.flags["ballistic-asphalt"].source.publication="catalog-2038-1988";
  PRESETS[kind]=unit;
}
// Satellite station (p. 90): stowed under the roof, set up in two turns, a target of its own at -2 while set up
// (module/rules/earth-station.mjs).
// Solar panel (p. 91): stowed under the roof, out or in again in one turn, a target of its own at -2 while out, and
// 20 power units an hour in daylight (module/rules/solar-panel.mjs).
for(const mount of ["left","right"]) {
  const key=mount==="left"?"cargoDoorLeft":"cargoDoorRight";
  PRESETS[key]={name:"Side cargo door, "+mount,type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:91}}},
    system:{kind:"cargoDoor",mount,cost:1000,weight:500,spaces:0,durability:{value:1,max:1}}};
}
// Two spaces on a pickup. Other installations scale with the body.
PRESETS.convertibleTop={name:"Convertible top",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},
  system:{kind:"convertibleTop",mount:"top",cost:1500,weight:50,spaces:2,durability:{value:1,max:1}}};
PRESETS.sunroof={name:"Sunroof",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},
  system:{kind:"sunroof",mount:"top",cost:500,weight:25,spaces:0,durability:{value:1,max:1}}};
// Escape gear (Compendium pp. 85-86): ejection seat ($500 standard with hang glider, $400 Option 1 without glider,
// $500 Option 2 with parachute; 100 lb, 0 spaces) and vehicle-carried hang glider ($500, 60 lb, 1 space).
PRESETS.ejectionSeat={name:"Ejection seat",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:85}}},
  system:{kind:"ejectionSeat",escapeMode:"glider",cost:500,weight:100,spaces:0,durability:{value:1,max:1}}};
PRESETS.ejectionSeatNoGlider={name:"Ejection seat (no hang glider)",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},
  system:{kind:"ejectionSeat",escapeMode:"none",cost:400,weight:100,spaces:0,durability:{value:1,max:1}}};
PRESETS.ejectionSeatParachute={name:"Ejection seat (parachute)",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},
  system:{kind:"ejectionSeat",escapeMode:"parachute",cost:500,weight:100,spaces:0,durability:{value:1,max:1}}};
PRESETS.hangGlider={name:"Hang glider",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},
  system:{kind:"hangGlider",cost:500,weight:60,spaces:1,durability:{value:1,max:1}}};
PRESETS.solarPanel={name:"Solar panel",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:91}}},system:{kind:"solarPanel",cost:1000,weight:100,spaces:2,durability:{value:1,max:1}}};
PRESETS.crewSeal={name:"Sealed crew compartment (NBC shielding)",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"crewSeal",cost:60000,weight:50,spaces:1,durability:{value:2,max:2}}};
PRESETS.airBottle={name:"Extra air bottle for sealed compartment",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"airBottle",cost:100,weight:50,spaces:1/3,durability:{value:1,max:1}}};
PRESETS.earthStation={name:"Portable earth station",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"earthStation",cost:700,weight:150,spaces:2,durability:{value:1,max:1}}};
// The one-hit radar coat (p. 87), one for each armor location; its price and weight come from the body's plastic armor.
for(const [mount,label] of [["front","front"],["rear","rear"],["left","left side"],["right","right side"],["top","top"],["underbody","underbody"],["leftBack","back of the left side"],["rightBack","back of the right side"],["topBack","back of the top"],["underbodyBack","back of the underbody"]])
  PRESETS["radarCoat"+mount[0].toUpperCase()+mount.slice(1)]={name:"Radar-hiding coat, "+label,type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:87}}},system:{kind:"radarCoat",mount,weight:0,cost:0,spaces:0,durability:{value:1,max:1}}};
// Rocket platforms (p. 84; body limits p. 82): a top mount that takes no space and holds one, two or three spaces
// of single rockets.
for(const [key,name,cost,weight,capacity] of [["rocketPlatform1","One-space rocket platform",75,50,1],["rocketPlatform2","Two-space rocket platform",100,100,2],["rocketPlatform3","Three-space rocket platform",150,200,3]])
{
  PRESETS[key]={name,type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:84}}},system:{kind:"turret",rocketPlatform:true,cost,weight,spaces:0,capacity,durability:{value:1,max:1}}};
  // The same page's universal option: $1,000 more, no weight or space, and the 45-degree limit is lifted.
  const universal=structuredClone(PRESETS[key]);
  universal.name=`Universal ${name[0].toLowerCase()}${name.slice(1)}`;universal.system.cost+=1000;universal.system.universal=true;
  PRESETS[`universal${key[0].toUpperCase()}${key.slice(1)}`]=universal;
}
// Rocket magazines (Compendium 1990, p. 84): one, two or three spaces of one kind of single rocket behind one
// mount, at $50 and 15 lb a space. The rockets are its ammunition; it is lost when one rocket's worth of damage
// reaches it.
for(const [rocket,label] of [["rocket","heavy"],["mediumRocket","medium"],["lightRocket","light"],["miniRocket","mini"]])
  for(const [size,word] of [[1,"One"],[2,"Two"],[3,"Three"]]) {
    const base=PRESETS[rocket].system,shots=Math.round(size/base.spaces);
    PRESETS[`${rocket}Magazine${size}`]=compendiumWeapon(84,`${word}-space ${label} rocket magazine`,base.toHit,base.damage,50*size,15*size,size,base.durability.max,shots,base.cost,base.weight,
      {burst:true,explosive:true,repairClass:"rocket",rocketMagazine:true,burstRadius:base.burstRadius});
    // The rocket's burst radius comes from the same page as the single rocket's.
    PRESETS[`${rocket}Magazine${size}`].flags["ballistic-asphalt"].supplementalSources=structuredClone(PRESETS[rocket].flags["ballistic-asphalt"].supplementalSources);
  }
Object.assign(PRESETS, {
  navigationUnit: carriedGear(88, "Navigation computer", 500, 0, 0, 1, {kind:"navigationUnit",repairClass: "computer"}),
  mapCard: carriedGear(88, "Navigation map card", 20, 0, 0, 1, {kind:"mapCard"}),
  ignitionReceiver: carriedGear(89, "Remote ignition receiver", 100, 0, 0, 1, {kind:"ignitionReceiver",requiresPlant:true}),
  guidanceReceiver: carriedGear(91, "Remote driving receiver", 2000, 0, 0, 1, {kind:"guidanceReceiver",requiresPlant:true}),
  guidanceSender: carriedGear(91, "Remote driving console", 2000, 200, 3, 1, {kind:"guidanceSender",requiresPlant:true}),
  radioBomb: carriedGear(90, "Ramming bomb with radio trigger", 150, 100, 1, 2, {kind:"radioBomb",bombSpent:false}),
  rammingBomb: carriedGear(89, "Ramming bomb", 100, 100, 1, 2, {kind:"rammingBomb",bombSpent:false}),
  rocketBooster: carriedGear(91, "Rocket booster", 500, 100, 1, 1, {kind:"rocketBooster",mount:"rear",rocketBurn:100,rocketSpent:0}),
  bumperTrigger: carriedGear(88, "Bumper trigger", 50, 0, 0, 1, {kind:"bumperTrigger",mount:"front",linkMembers:[],triggerArmed:false}),
  electricLaserBattery: carriedGear(83, "Electric vehicle laser battery", 500, 100, 1, 1, {kind:"electricLaserBattery",requiresPlant:true,power:{value:100,max:100}}),
  radarLink: carriedGear(90, "Radar detector link", 50, 0, 0, 1, {kind:"radarLink",linkMembers:[]}),
  gunnerResponse: carriedGear(87, "Autopilot response link", 500, 0, 0, 1, {kind:"gunnerResponse",linkMembers:[]}),
  autopilot: carriedGear(87, "Autopilot", 9000, 50, 0, 1, {kind:"autopilot",repairClass:"computer",requiresPlant:true}),
  autopilotSoftware: carriedGear(88, "Autopilot software", 2500, 0, 0, 1, {kind:"autopilotSoftware",repairClass:"computer"}),
  camouflageNet: carriedGear(88, "Camouflage netting, one-inch square", 35, 20, 0.5),
  mannequin: carriedGear(89, "Fake passenger", 50, 25, 1),
  movingMannequin: carriedGear(89, "Fake passenger, moving", 150, 25, 1),
  galley: carriedGear(89, "Galley", 750, 150, 2),
  longRangeRadio: carriedGear(90, "Long-distance radio", 600, 0, 0, 1, {repairClass: "radio"}),
  soundSystem: carriedGear(91, "Sound system", 1000, 100, 1, 2),
  towBar: carriedGear(92, "Tow bar", 500, 25, 1, 2),
  // Armored coolers (p. 85) and small safes (p. 86): cargo boxes with damage points of their own that a vehicle
  // fire does not burn. What is kept in one is the players' and the GM's to track.
  armoredCooler: carriedGear(85, "Armored refrigerator", 250, 50, 2, 20, {fireproofCase: true}),
  armoredSmallCooler: carriedGear(85, "Small armored refrigerator", 100, 30, 1, 10, {fireproofCase: true}),
  // Bulk ammunition box (p. 88): 5 DP, fireproof; holds two loads of rounds for one weapon (module/rules/ammo-box.mjs).
  ammoBox: carriedGear(88, "Bulk ammunition box", 50, 10, 1, 5, {fireproofCase: true, ammoStore: {box: true, weapon: "", rounds: []}}),
  smallSafe: carriedGear(86, "Small safe", 150, 20, 1, 30, {fireproofCase: true}),
  largeSafe: carriedGear(86, "Large safe", 700, 150, 4, 30, {fireproofCase: true}),
  vehicleCamera: carriedGear(92, "Vehicle camera", 1500, 25, 0.5),
  largeVehicleCamera: carriedGear(92, "Vehicle camera, ten-cube", 1700, 25, 1)
});
// Compendium p. 90: a bunk for one passenger, bought once for each. It fits only a van or a larger body
// (construction.mjs) and may go in cargo space. No game effect beyond that.
PRESETS.bunk = carriedGear(90, "Passenger bunk", 500, 100, 2);
PRESETS.bunk.system.kind = "bunk";
// Compendium p. 89: heavy-duty brakes, one set for the whole vehicle at $100 a wheel (priced in construction.mjs),
// with no weight or space. Every step of the braking table comes 5 mph later (rules/heavy-brakes.mjs).
// Compendium p. 90: overdrive, one set at $100 a wheel with no weight or space, switched on and off in play. p. 89:
// the heavy-duty transmission, priced as the body with its chassis, 300 lb and 2 spaces (rules/overdrive.mjs).
PRESETS.overdrive = {name:"Overdrive",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"overdrive",cost:0,weight:0,spaces:0,durability:{value:1,max:1}}};
// Compendium p. 82 / Deluxe p. 31: 4-space turrets, pop-up turrets, cupolas (gunner's turrets), and Deluxe universal cupolas.
const DELUXE = "deluxe-1985";
const deluxeFlag = page => ({"ballistic-asphalt": {source: {publication: DELUXE, page}}});
PRESETS.turret4 = {name:"Four-space turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",cost:3500,weight:400,spaces:2,capacity:4,durability:{value:1,max:1}}};
PRESETS.popup4 = {name:"Four-space pop-up turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",popUp:true,turretRaised:false,cost:4500,weight:550,spaces:6,capacity:4,durability:{value:1,max:1}}};
for (const key of ["turret4", "popup4"]) {
  const preset = structuredClone(PRESETS[key]);
  preset.name = `Universal ${preset.name[0].toLowerCase()}${preset.name.slice(1)}`;
  preset.system.cost += 1000;
  preset.system.universal = true;
  PRESETS[`universal${key[0].toUpperCase()}${key.slice(1)}`] = preset;
}
PRESETS.gunnerTurret3 = {name:"Three-space gunner's turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",manned:true,cost:3500,weight:400,spaces:2,capacity:3,durability:{value:1,max:1}}};
PRESETS.gunnerPopup3 = {name:"Three-space pop-up gunner's turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",manned:true,popUp:true,turretRaised:false,cost:4500,weight:600,spaces:5,capacity:3,durability:{value:1,max:1}}};
PRESETS.gunnerTurret4 = {name:"Four-space gunner's turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",manned:true,cost:4500,weight:500,spaces:2,capacity:4,durability:{value:1,max:1}}};
PRESETS.gunnerPopup4 = {name:"Four-space pop-up gunner's turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:82},alsoIn:[{publication:DELUXE,page:31}]}},system:{kind:"turret",manned:true,popUp:true,turretRaised:false,cost:5500,weight:700,spaces:6,capacity:4,durability:{value:1,max:1}}};
for (const key of ["gunnerTurret3", "gunnerTurret4", "gunnerPopup3", "gunnerPopup4"]) {
  const preset = structuredClone(PRESETS[key]);
  preset.name = `Universal ${preset.name[0].toLowerCase()}${preset.name.slice(1)}`;
  preset.flags = deluxeFlag(31);
  preset.system.cost += 1000;
  preset.system.universal = true;
  PRESETS[`universal${key[0].toUpperCase()}${key.slice(1)}`] = preset;
}

// Original (Deluxe 1985) distinct weapon and accessory presets (pp. 31-35, 44, 52).
const deluxeWeapon = (page, ...values) => {
  const preset = weapon(page, ...values);
  preset.flags["ballistic-asphalt"].source.publication = DELUXE;
  return preset;
};
Object.assign(PRESETS, {
  deluxeRadarMissile: deluxeWeapon(35,"Radar-guided missile launcher (Deluxe)",7,"3d6",5000,200,2,1,2,1000,100,{burst:true,burstRadius:2,explosive:true,repairClass:"rocket",missileGuidance:"radar"}),
  deluxeWireMissile: deluxeWeapon(35,"Wire-guided missile launcher (Deluxe)",6,"3d6",2500,200,2,2,2,400,15,{burst:true,burstRadius:2,explosive:true,repairClass:"rocket",missileGuidance:"wire"}),
  deluxeTankGun: deluxeWeapon(44,"Tank gun (Deluxe)",7,"6d6",10000,1200,10,10,10,100,20,{burst:true,burstRadius:2,explosive:true,tankGun:true}),
  deluxeStealth: {name:"Stealth mode kit (Deluxe)",type:"component",flags:deluxeFlag(32),system:{kind:"stealthCar",cost:16000,weight:200,spaces:2,durability:{value:2,max:2}}},
  deluxeRemoteSender: {name:"Remote driving transmitter (Deluxe)",type:"component",flags:deluxeFlag(33),system:{kind:"guidanceSender",cost:2000,weight:0,spaces:0,requiresPlant:false,durability:{value:1,max:1}}},
  deluxeRocketPlatform: {name:"Three-space rocket platform (Deluxe)",type:"component",flags:deluxeFlag(31),system:{kind:"turret",rocketPlatform:true,cost:150,weight:200,spaces:0,capacity:3,durability:{value:2,max:2}}}
});
// Compendium pp. 89-90: the infrared sight (no night modifier for the vehicle's weapons) and the two radar sets (one
// off a penalty for bad sight). Each runs off the power unit (rules/vehicle-sensors.mjs).
PRESETS.irSight = {name:"Infrared sight",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},system:{kind:"irSight",cost:4000,weight:100,spaces:1,durability:{value:1,max:1}}};
PRESETS.radar = {name:"Radar",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"radar",cost:2500,weight:0,spaces:0,durability:{value:1,max:1}}};
PRESETS.longRadar = {name:"Long-range radar",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"longRadar",cost:10000,weight:100,spaces:1,durability:{value:1,max:1}}};
// Compendium p. 77: the two guided missiles, which fly to their target and are rolled for when they reach it, and
// p. 90: the radar jammer and the radar detector (rules/guided-missiles.mjs).
PRESETS.radarMissile = compendiumWeapon(77,"Radar-guided missile",7,"3d6",3000,100,1,1,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true,missileGuidance: "radar",burstRadius: 2});
PRESETS.wireMissile = compendiumWeapon(77,"Wire-guided missile",6,"3d6",2000,100,1,2,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true,missileGuidance: "wire",burstRadius: 2});
// Their 2-inch burst radius is on the weapon list (p. 34).
// Plant-shorting rocket (p. 77; its burst radius is in the p. 34 list): module/rules/plant-short.mjs.
PRESETS.plantShortRocket = compendiumWeapon(77,"Plant-shorting rocket",9,"1d6-1",500,40,1,1,1,0,0,{burst: true,explosive: true,repairClass: "rocket",disposable: true,plantShort: true,burstRadius: 1});
PRESETS.variablePod = compendiumWeapon(77,"Variable rocket pod",9,"1d6",2000,200,3,5,30,35,7.5,{burst: true,explosive: true,repairClass: "rocket",variablePod: true,burstRadius: 2});
for(const key of ["radarMissile","wireMissile","plantShortRocket","variablePod"])PRESETS[key].flags["ballistic-asphalt"].supplementalSources=[{publication:COMPENDIUM,page:34,fields:["burstRadius"]}];
// Compendium p. 86. One detector on a single armor location.
PRESETS.antiTheft = {name:"Anti-theft system",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:87}}},system:{kind:"antiTheft",cost:1000,weight:0,spaces:0,linkMembers:[],antiTheftArmed:false,durability:{value:1,max:1}}};
PRESETS.laserWeb = {name:"Laser response sensor",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},system:{kind:"laserWeb",cost:100,weight:0,spaces:0,mount:"front",linkMembers:[],durability:{value:1,max:1}}};
PRESETS.radarJammer = {name:"Radar jammer",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"radarJammer",cost:3000,weight:0,spaces:0,requiresPlant:true,durability:{value:1,max:1}}};
PRESETS.radioBlocker = {name:"Radio and radar blocker",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:87},military:true}},system:{kind:"radioBlocker",cost:5000,weight:200,spaces:2,requiresPlant:true,durability:{value:1,max:1}}};
// Paint-proof windshield (p. 90): a paint cloud does nothing to the vehicle (module/rules/paint-proofing.mjs).
// Compendium (1990), p. 86. The visible port belongs to a fitting with no firing mechanism.
// Compendium p. 85: a turret that takes one targeting laser and nothing else, on a car or a sidecar (rules/turrets.mjs).
PRESETS.laserTurret = {name:"Targeting-laser turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:85}}},system:{kind:"turret",laserTurret:true,cost:750,weight:75,spaces:1,capacity:0,durability:{value:1,max:1}}};
PRESETS.laserPopup = {name:"Pop-up targeting-laser turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:85}}},system:{kind:"turret",laserTurret:true,popUp:true,turretRaised:false,cost:1750,weight:150,spaces:1,capacity:0,durability:{value:1,max:1}}};
PRESETS.fakeTurret = {name:"Fake turret",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:83}}},system:{kind:"fakeTurret",mount:"turret",cost:250,weight:50,spaces:0,durability:{value:1,max:1}}};
PRESETS.fakeWeapon = {name:"Fake weapon",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},system:{kind:"fakeWeapon",portClass:"smallBore",mount:"front",cost:100,weight:20,spaces:0,durability:{value:1,max:1}}};
PRESETS.paintWindshield = {name:"Paint-proof windshield",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"paintWindshield",cost:1000,weight:0,spaces:0,durability:{value:1,max:1}}};
// Compendium p. 92. The land-vehicle sets share a switch and differ by body family.
PRESETS.stealthCar = {name:"Stealth equipment for cars",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},system:{kind:"stealthCar",cost:6000,weight:150,spaces:1,durability:{value:1,max:1}}};
PRESETS.stealthCycle = {name:"Stealth equipment for cycles and trikes",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},system:{kind:"stealthCycle",cost:3000,weight:75,spaces:1,durability:{value:1,max:1}}};
// Light on the vehicle darkens them: from the turn after, its occupants ignore a blinding searchlight, at 1 more for
// their own fire at night, until five turns after the last light (p. 92; module/rules/searchlights.mjs).
PRESETS.tintedWindows = {name:"Light-reactive tinted windows",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},system:{kind:"tintedWindows",cost:500,weight:0,spaces:0,durability:{value:1,max:1}}};
PRESETS.radarDetector = {name:"Radar detector",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:90}}},system:{kind:"radarDetector",cost:300,weight:0,spaces:0,requiresPlant:true,durability:{value:1,max:1}}};
// Compendium pp. 87 and 89: automatic targeting, with a laser or a radar sensor, and the friend-or-foe identifier
// (rules/automatic-targeting.mjs). The unit's price grows by $1,000 for each weapon or linked set connected to it.
// Compendium p. 78: the pulse option for a laser. Half as much again on the laser's price, the same weight, one more
// point of damage for each die, no area effect, and it cannot guide rockets (laser-guidance.mjs).
// The twin laser keeps its six and gains a point for each of its two dice: the page's own 2d+8.
export const PULSE_LASERS = Object.freeze(["lightLaser","mediumLaser","laser","heavyLaser","xrayLaser","heavyXrayLaser","twinLaser"]);
for (const key of PULSE_LASERS) {
  const preset = structuredClone(PRESETS[key]),[,dice,bonus = 0] = /^(\d+)d6(?:\+(\d+))?$/.exec(preset.system.damage).map(value => Number(value ?? 0));
  preset.name = `Pulse ${preset.name.toLowerCase().replace("x-ray","X-ray")}`;
  preset.flags = {"ballistic-asphalt":{source:{publication:COMPENDIUM,page:78}}};
  preset.system.cost *= 1.5;
  preset.system.damage = `${dice}d6+${dice + bonus}`;
  preset.system.areaEffect = false;
  preset.system.pulse = true;
  PRESETS[`pulse${key[0].toUpperCase()}${key.slice(1)}`] = preset;
}
// Pulse and infrared together (p. 78). Sacha's ruling, December 25, 2026: the two options add, so the laser costs
// two and a half times its basic price. Only the lasers that have an infrared version.
export const PULSE_INFRARED_LASERS = Object.freeze(["lightLaser","mediumLaser","laser","heavyLaser","twinLaser"]);
for (const key of PULSE_INFRARED_LASERS) {
  const name = `${key[0].toUpperCase()}${key.slice(1)}`,preset = structuredClone(PRESETS[`pulse${name}`]);
  preset.name = `Pulse infrared ${PRESETS[key].name.toLowerCase()}`;
  preset.system.cost = PRESETS[key].system.cost * 2.5;
  preset.system.infrared = true;
  PRESETS[`pulseInfrared${name}`] = preset;
}
// The infrared twin laser (p. 78): twice the price, as for the other infrared lasers.
PRESETS.infraredTwinLaser = structuredClone(PRESETS.twinLaser);
PRESETS.infraredTwinLaser.name = "Infrared twin laser";
Object.assign(PRESETS.infraredTwinLaser.system,{cost:PRESETS.twinLaser.system.cost * 2,infrared:true});
PRESETS.atadLaser = {name:"Automatic targeting unit, laser sensors",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:87}}},system:{kind:"atad",sensor:"laser",cost:4000,weight:0,spaces:0,repairClass:"computer",durability:{value:1,max:1}}};
PRESETS.atadRadar = {name:"Automatic targeting unit, radar sensors",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:87}}},system:{kind:"atad",sensor:"radar",cost:4000,weight:0,spaces:0,repairClass:"computer",durability:{value:1,max:1}}};
PRESETS.secondDriver = {name:"Second driver position",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},system:{kind:"secondDriver",cost:1000,weight:50,spaces:0,durability:{value:1,max:1}}};
PRESETS.iff = {name:"Friend-or-foe identifier",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},system:{kind:"iff",cost:200,weight:0,spaces:0,repairClass:"computer",durability:{value:1,max:1}}};
// Compendium p. 88: the computer gunner, which fires one weapon or linked set at a target it is given
// (rules/computer-gunner.mjs). It is lost with the power unit.
PRESETS.computerGunner = {name:"Computer gunner",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:88}}},system:{kind:"computerGunner",cost:6000,weight:10,spaces:0,repairClass:"computer",requiresPlant:true,durability:{value:1,max:1}}};
// Compendium p. 88: the computer gunner's software, +1 to hit for one computer gunner until a hit on the power plant
// scrambles it (rules/computer-gunner.mjs).
// Compendium p. 92: the surge protector saves the parts that are lost with the power plant (rules/surge-protector.mjs).
PRESETS.weaponTimer = {name:"Timed firing switch",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},system:{kind:"weaponTimer",cost:350,weight:0,spaces:0,durability:{value:1,max:1}}};
PRESETS.surgeProtector = {name:"Surge protector",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:92}}},system:{kind:"surgeProtector",cost:250,weight:0,spaces:0,durability:{value:1,max:1}}};
PRESETS.gunnerSoftware = {name:"Computer gunner software",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:88}}},system:{kind:"gunnerSoftware",cost:2500,weight:0,spaces:0,repairClass:"computer",durability:{value:1,max:1}}};
// Compendium p. 51: the surge capacitor, a burst of acceleration and top speed for an electric vehicle (rules/capacitor.mjs).
PRESETS.capacitor = {name:"Acceleration capacitor",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:51}}},system:{kind:"capacitor",cost:500,weight:75,spaces:1,durability:{value:1,max:1}}};
PRESETS.heavyTransmission = {name:"Heavy-duty transmission",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},system:{kind:"heavyTransmission",cost:0,weight:300,spaces:2,durability:{value:1,max:1}}};
// Compendium p. 86: heavy-duty shock absorbers, one set for the whole vehicle at $400 and 5 lb a tire (priced in
// construction.mjs), with no space. Every hazard is one difficulty easier (rules/heavy-shocks.mjs).
PRESETS.heavyShocks = {name:"Heavy-duty shock absorbers",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:86}}},system:{kind:"heavyShocks",cost:0,weight:0,spaces:0,durability:{value:1,max:1}}};
PRESETS.heavyBrakes = {name:"Heavy-duty brakes",type:"component",flags:{"ballistic-asphalt":{source:{publication:COMPENDIUM,page:89}}},system:{kind:"heavyBrakes",cost:0,weight:0,spaces:0,durability:{value:1,max:1}}};

// Catalog from Hell (1992): vehicle weapons and gear (#27).
// Each line was read from the weapon's own entry and checked against the pp. 200-202 tables, which also give the
// burst radii. Military entries (p. 6) carry flags["ballistic-asphalt"].military = true. Hidden in a world until
// its GM allows the publication.
const HELL = "catalog-from-hell-1992";
// Side and rear mounts use the corresponding roof turret's space (pp. 48–49).
for(const [capacity,cost,weight,spaces] of [[1,750,75,1],[2,1125,100,2],[3,1875,150,2],[4,2625,200,2]]) {
  PRESETS["sponson"+capacity]={name:capacity+"-space side or rear turret",type:"component",
    flags:{"ballistic-asphalt":{source:{publication:HELL,page:48}}},
    system:{kind:"sponson",mount:"left",capacity,cost,weight,spaces,durability:{value:1,max:1}}};
}
PRESETS.retractableBlade = {name:"Retractable brush blade",type:"component",flags:{"ballistic-asphalt":{source:{publication:HELL,page:46}}},system:{...PRESETS.brushcutter.system,retractableBlade:true,turretRaised:false,cost:250,weight:30,spaces:1}};
PRESETS.hazardDetector={name:"Environmental detector",type:"component",flags:{"ballistic-asphalt":{source:{publication:HELL,page:73}}},
  system:{kind:"hazardDetector",weight:0,spaces:0,cost:500,durability:{value:1,max:1}}};
const laserSource=()=>({"ballistic-asphalt":{source:{publication:HELL,page:76}}});
PRESETS.laserCodec={name:"Laser communications computer",type:"component",flags:laserSource(),
  system:{kind:"laserCodec",repairClass:"computer",requiresPlant:true,weight:0,spaces:0,cost:3000,durability:{value:1,max:1}}};
PRESETS.laserReceiver={name:"Laser communications receiver",type:"component",flags:laserSource(),
  system:{kind:"laserReceiver",mount:"front",weight:0,spaces:0,cost:200,durability:{value:1,max:1}}};
PRESETS.commLaser={name:"Communications laser",type:"weapon",flags:laserSource(),
  system:{...PRESETS.targetingLaser.system,cost:1750,weight:125,commLaser:true,requiresPlant:true}};
// Tire chains (Catalog from Hell p. 89): $25 and 5 lb a tire, priced by construction.
PRESETS.tireChains = {name:"Tire chains",type:"component",flags:{"ballistic-asphalt":{source:{publication:HELL,page:89}}},system:{kind:"tireChains",cost:0,weight:0,spaces:0,durability:{value:1,max:1}}};
// A second power plant (Deluxe 1985 p. 30) of any type: beside the first, or a car's in the cargo area for $500,
// 200 lb and 4 spaces more.
const PLANT_WORDS={car1:"small",car2:"medium",car3:"large",car4:"super",car5:"sport",car6:"top-output",cycle1:"small cycle",cycle2:"medium cycle",cycle3:"large cycle",cycle4:"super cycle",cycle5:"super trike"};
for(const [type,words] of Object.entries(PLANT_WORDS))for(const cargo of type.startsWith("car")?[false,true]:[false])
  PRESETS[(cargo?"cargoPlant":"secondPlant")+type[0].toUpperCase()+type.slice(1)]={name:"Second power plant, "+words+(cargo?", in the cargo area":""),type:"component",flags:{"ballistic-asphalt":{source:{...SECOND_PLANT_SOURCE}}},system:secondPlantSystem(type,PLANTS[type],{cargo})};
// Light tire chains (Deluxe 1985 p. 32): $20 a tire, no weight, priced by construction.
PRESETS.lightTireChains = {name:"Light tire chains",type:"component",flags:{"ballistic-asphalt":{source:{publication:"deluxe-1985",page:32}}},system:{kind:"lightTireChains",cost:0,weight:0,spaces:0,durability:{value:1,max:1}}};
// Body-freezing unit (Vehicle Guide 2, 1987, p. 56): carries one dead person.
PRESETS.bodyFreezer = {name:"Body-freezing unit",type:"component",flags:{"ballistic-asphalt":{source:{publication:"vehicle-guide-2-1987",page:56}}},system:{kind:"bodyFreezer",cost:15000,weight:150,spaces:4,durability:{value:8,max:8}}};
// Cargo rack for a pickup (Catalog from Hell p. 79): eight cargo spaces outside the body, a target of its own.
PRESETS.cargoRack = {name:"Pickup cargo rack",type:"component",flags:{"ballistic-asphalt":{source:{publication:HELL,page:79}}},system:{kind:"cargoRack",cost:150,weight:25,spaces:0,durability:{value:3,max:3}}};
const hellSource = preset => { preset.flags["ballistic-asphalt"].source.publication = HELL; return preset; };
const militaryItem = preset => { preset.flags["ballistic-asphalt"].military = true; return preset; };
Object.assign(PRESETS, {
  lightGun: hellSource(weapon(19,"Light machine gun",7,"1d6-1",850,100,1,2,20,20,2.5,{areaEffect: true})),
  heavyGun: hellSource(weapon(19,"Heavy machine gun",7,"2d6-2",1500,250,1,4,20,50,5,{areaEffect: true})),
  heavyRotary: hellSource(weapon(20,"Heavy rotary machine gun",6,"4d6",7000,650,3,5,10,75,15,{areaEffect: true,heavyRotary: true})),
  heavyRecoilless: militaryItem(hellSource(weapon(22,"Heavy recoilless rifle",7,"7d6",9000,1000,8,9,10,150,15,{burst: true,burstRadius: 2}))),
  superRocket: militaryItem(hellSource(weapon(23,"Super rocket",9,"9d6",15000,150,1,2,1,0,0,{burst: true,burstRadius: 2,explosive: true,repairClass: "rocket",disposable: true}))),
  autoGrenadeLauncher: militaryItem(hellSource(weapon(17,"Automatic grenade launcher",7,"0",5000,250,2,3,20,0,5,{kind: "grenadeLauncher",ammunition: {value: 0,max: 20},grenadeRounds: [],maxRange: 400,autoGrenadeLauncher: true}))),
  // p. 15 text (note: the p. 204 summary table row is misprinted/slipped one column left; use p. 15).
  heavyMine: militaryItem(hellSource(weapon(15,"Heavy mine dropper",7,"3d6",1500,250,4,3,10,200,20,{kind: "heavyMine",mount: "rear"}))),
  // One-shot dischargers (Catalog from Hell p. 54, p. 204): 5 lb, 0 space, 1 DP, 1 shot.
  chaffDischarger: hellSource(weapon(54,"Chaff discharger",7,"0",50,5,0,1,1,0,0,{kind: "chaff",mount: "rear",disposable: true,discharger: true})),
  fakeDischarger: hellSource(weapon(54,"Fake discharger",7,"0",5,5,0,1,1,0,0,{kind: "fakeDischarger",mount: "rear",disposable: true,discharger: true})),
  foamDischarger: hellSource(weapon(54,"Foam discharger",7,"0",25,5,0,1,1,0,0,{kind: "foam",mount: "rear",disposable: true,discharger: true})),
  hotSmokeDischarger: hellSource(weapon(54,"Hot smoke discharger",7,"0",65,5,0,1,1,0,0,{kind: "smoke",mount: "rear",fieldLoad: "hotSmoke",disposable: true,discharger: true})),
  sandDischarger: hellSource(weapon(54,"Sand discharger",7,"0",25,5,0,1,1,0,0,{kind: "sand",mount: "rear",disposable: true,discharger: true})),
  // No game effect: a part to buy, carry and lose, like the Compendium's carried gear.
  // It runs off the engine and is lost with it.
  compactTelevision: hellSource(carriedGear(67, "Compact television", 700, 0, 0, 1, {requiresPlant: true})),
  deluxeGalley: hellSource(carriedGear(72, "Deluxe galley", 2000, 500, 8))
});
// The burst radii are the table's (pp. 201-202); the rocket's own entry prints none.
PRESETS.heavyRecoilless.flags["ballistic-asphalt"].supplementalSources = [{publication: HELL,page: 201,fields: ["burstRadius"]}];
PRESETS.superRocket.flags["ballistic-asphalt"].supplementalSources = [{publication: HELL,page: 202,fields: ["burstRadius"]}];
// Radio and dual triggers for the heavy mine dropper (Catalog from Hell p. 15): remote at normal cost, dual at twice base ammo cost.
{
  const base = PRESETS.heavyMine;
  const remote = structuredClone(base);
  remote.name = "Remote-detonated heavy mine dropper";
  remote.system.mineTrigger = "remote";
  PRESETS.remoteHeavyMine = remote;
  const dual = structuredClone(base);
  dual.name = "Dual-trigger heavy mine dropper";
  dual.system.mineTrigger = "dual";
  dual.system.ammoCost *= 2;
  PRESETS.dualHeavyMine = dual;
}

// Ammunition variants (Compendium pp. 80-81, #27 step 3). A variant is the same
// weapon sold loaded with another round: it changes the damage by a fixed
// amount for each die, the price and weight of a shot, and sometimes the burst
// and fire values. Each weapon and variant pair is its own catalogue entry,
// labelled with the Compendium page, so a Classic weapon's own entry never
// changes. A single-shot rocket has no separate ammunition, so its factors
// apply to the rocket itself.
export const AMMUNITION_VARIANTS = {
  highDensity: {label: "high-density rounds", page: 80, weapons: ["gun", "rotary", "cannon"], perDie: 1, costFactor: 2, weightFactor: 2},
  shapedCharge: {label: "shaped-charge shells", page: 80, weapons: ["recoilless", "antiArmor", "tankGun"], perDie: 1, costFactor: 1.5, weightFactor: 1, noBurst: true},
  sabot: {label: "sabot shells", page: 80, weapons: ["antiArmor", "tankGun"], perDie: 2, costFactor: 2, weightFactor: 1.5, noBurst: true},
  armorPiercing: {label: "armor-piercing warhead", page: 80, weapons: ["rocket", "lightRocket", "mediumRocket", "miniRocket", "rocketPod", "microLauncher", "launcher"], perDie: 1, costFactor: 1.5, weightFactor: 1, noBurst: true},
  // Fire modifier one higher and a burn duration of 1 (pp. 31 and 81).
  // The igniting oil dispenser takes the same fuel; its slick then burns for two turns (the `highTemperature` field load).
  highTemperature: {label: "high-temperature fuel", page: 81, weapons: ["flame", "heavyFlame", "lightFlame", "burningOil", "heavyBurningOil"], perDie: 2, costFactor: 4, weightFactor: 1.5, fireModifier: 1, burnDuration: 1,
    byWeapon: {burningOil: {fieldLoad: "highTemperature"}, heavyBurningOil: {fieldLoad: "highTemperature"}}},
  // Normal damage, but 1 point less to fireproof armor; fire modifier 2 for one turn (p. 81).
  incendiary: {label: "incendiary rounds", page: 81, weapons: ["gun", "rotary", "cannon"], perDie: 0, costFactor: 1.5, weightFactor: 1, fireModifier: 2, burnDuration: 1, fireproofLess: 1},
  // Double damage to people on foot, normal to everything else; five times the price, same weight (p. 80).
  antipersonnel: {label: "antipersonnel rounds", page: 80, weapons: ["gun", "rotary"], perDie: 0, costFactor: 5, weightFactor: 1, antipersonnel: true},
  // Twice the price and weight of a shot, the same damage, and a half-die burst (module/rules/explosive-rounds.mjs).
  explosiveRounds: {label: "explosive rounds", page: 80, weapons: ["gun", "rotary"], perDie: 0, costFactor: 2, weightFactor: 2, halfBurst: true},
  // Sustained fire can reach +3 on the third turn; every die does 1 less. Same price and weight (p. 81).
  tracer: {label: "tracer rounds", page: 81, weapons: ["gun", "rotary", "cannon"], perDie: -1, costFactor: 1, weightFactor: 1, tracer: true},
  // Same damage; metal armor loses a point on each die of 4 or more, not only 5 or more (p. 81).
  squashHead: {label: "squash-head shells", page: 81, weapons: ["recoilless", "antiArmor", "heavyCannon", "tankGun"], perDie: 0, costFactor: 1.5, weightFactor: 1, metalLossFrom: 4},
  // +1 a die that fireproof armor does not take (p. 81). A single rocket doubles in price and weighs half again, and
  // its fire numbers go by its size; each launcher's round has its own printed price, weight and fire numbers.
  incendiaryWarhead: {label: "incendiary warhead", page: 81, weapons: ["miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod", "microLauncher", "launcher"], perDie: 1, costFactor: 2, weightFactor: 1.5, fireproofLess: "bonus",
    byWeapon: {
      miniRocket: {fireModifier: 1, burnDuration: 0}, lightRocket: {fireModifier: 2, burnDuration: 1},
      mediumRocket: {fireModifier: 3, burnDuration: 2}, rocket: {fireModifier: 4, burnDuration: 3},
      // Each of the pod's rockets adds half a point for one turn; the pod's price and weight change as a single rocket's do.
      rocketPod: {fireModifier: 0.5, burnDuration: 1},
      microLauncher: {ammoCost: 35, ammoWeight: 6, fireModifier: 2, burnDuration: 1},
      launcher: {ammoCost: 60, ammoWeight: 11, fireModifier: 3, burnDuration: 2}
    }},
  // Marking rounds for practice: a hit does nothing at all. $1 a round at the same weight; a single rocket is half
  // its price (p. 90).
  training: {label: "training paint rounds", page: 90, weapons: ["gun", "rotary", "cannon", "recoilless", "antiArmor", "scatterGun", "heavyCannon", "microLauncher", "launcher", "miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod"], perDie: 0, damage: "0", roundCost: 1, costFactor: 0.5, weightFactor: 1, noBurst: true, training: true}
};
// Loads for the mine and spike layers (pp. 80-81). Each has a printed price and weight for one round and its own
// effect on the field it lays (module/rules/hazards.mjs); `damage` is what the entry shows.
Object.assign(AMMUNITION_VARIANTS, {
  // 1d-1 to solid tires, 1d+1 to the others; the counter goes once they are set off.
  explosiveSpikes: {label: "explosive-tipped spikes", page: 80, weapons: ["spikes"], perDie: 0, ammoCost: 50, ammoWeight: 5, damage: "1d6+1", fieldLoad: "explosive"},
  // Incendiary tire spikes (Catalog from Hell p. 35): 1d-1 to all tires, fire modifier 2, burn duration 2; counter removed on detonation.
  incendiarySpikes: {label: "incendiary spikes", page: 35, source: Object.freeze({publication: HELL, page: 35}), weapons: ["spikes"], perDie: 0, ammoCost: 50, ammoWeight: 5, damage: "1d6-1", fieldLoad: "incendiary"},
  // Weighted imitations: no effect.
  dummyMines: {label: "dummy mines", page: 80, weapons: ["mine"], perDie: 0, ammoCost: 10, ammoWeight: 5, damage: "0", fieldLoad: "dummy"},
  // Anti-pedestrian mines (Catalog from Hell p. 34): $25 and 3 lb; 2d6 to pedestrians and exposed cyclists within 1",
  // 1d6 to tires, 0 to underbody; triggered by anything weighing 50 lb or more.
  antipersonnelMines: {label: "antipersonnel mines", page: 34, source: Object.freeze({publication: HELL, page: 34}), weapons: ["mine"], perDie: 0, ammoCost: 25, ammoWeight: 3, damage: "1d6", fieldLoad: "antipersonnel"},
  // Chemical mines (Catalog from Hell p. 35): $25 + 2x shot cost of the chemical, 5 lb each; release a 1" x 1" cloud on detonation.
  smokeMines: {label: "smoke mines", page: 35, source: Object.freeze({publication: HELL, page: 35}), weapons: ["mine"], perDie: 0, ammoCost: 45, ammoWeight: 5, damage: "0", fieldLoad: "smoke"},
  paintMines: {label: "paint mines", page: 35, source: Object.freeze({publication: HELL, page: 35}), weapons: ["mine"], perDie: 0, ammoCost: 45, ammoWeight: 5, damage: "0", fieldLoad: "paint"},
  tearGasMines: {label: "tear gas mines", page: 35, source: Object.freeze({publication: HELL, page: 35}), weapons: ["mine"], perDie: 0, ammoCost: 125, ammoWeight: 5, damage: "0", fieldLoad: "irritant"},
  hotSmokeMines: {label: "hot smoke mines", page: 35, source: Object.freeze({publication: HELL, page: 35}), weapons: ["mine"], perDie: 0, ammoCost: 55, ammoWeight: 5, damage: "0", fieldLoad: "hotSmoke"},
  // A plain mine's damage, set off from half an inch away (improvedMine p. 81; heavyMine Catalog from Hell p. 15).
  wideTriggerMines: {label: "wide-trigger mines", page: 81, weapons: ["improvedMine"], perDie: 0, ammoCost: 150, ammoWeight: 10, damage: "2d6", fieldLoad: "wideTrigger"},
  // 1d+3 to tires, 1d-2 to the underbody.
  flatChargeMines: {label: "flat-charge mines", page: 81, weapons: ["improvedMine"], perDie: 0, ammoCost: 100, ammoWeight: 10, damage: "1d6-2", fieldLoad: "flatCharge"},
  // They harm nothing: guided weapons passing within 3 inches may be drawn onto them (p. 80). The layer with remote
  // control lays them switched off, to be switched on by radio (module/rules/beacon-mines.mjs).
  beaconMines: {label: "beacon mines", page: 80, weapons: ["mine", "remoteMine"], perDie: 0, ammoCost: 200, ammoWeight: 5, damage: "0", fieldLoad: "beacon"},
  // 1d to tires; 1d to the underbody from the plain layer and 2d from the reinforced one; fire modifier 4 for three
  // turns; volatile like a flame weapon (p. 81).
  // The mine thrower takes ordinary or napalm loads (p. 34), at the mine's own price and weight (p. 77).
  napalmMines: {label: "napalm mines", page: 81, weapons: ["mine", "improvedMine", "mineThrower", "mineThrowerImproved"], perDie: 0, fieldLoad: "napalm", explosive: true,
    byWeapon: {mine: {ammoCost: 60, ammoWeight: 5, damage: "1d6"}, improvedMine: {ammoCost: 150, ammoWeight: 10, damage: "2d6"},
      mineThrower: {ammoCost: 60, ammoWeight: 5, damage: "1d6"}, mineThrowerImproved: {ammoCost: 150, ammoWeight: 10, damage: "2d6"}}},
  // Four times the price of a shot, same weight; a vehicle coated by it is easier to see at night.
  glowPaint: {label: "glow paint", page: 80, weapons: ["paint", "heavyPaint"], perDie: 0, costFactor: 4, weightFactor: 1, fieldLoad: "glow"}
});
// Catalog from Hell (1992) sells the same rounds for its own weapons and prints each round's rule again, so these
// entries carry that book's page and need only that book allowed: antipersonnel (p. 27), high-density and
// shaped-charge (p. 29), tracer, training and armor-piercing rockets (p. 30).
// Its squash-head shell (p. 29) and incendiary round (p. 30) are sold at the same factors as the Compendium's but
// word the rule differently. Sacha ruled on 2026-12-25 that the Compendium's version governs, so these weapons get
// the round already built: the shell sends no metal points on as damage, and the incendiary round loses its point
// against fireproof armor only, not against metal.
// Smoke and tear gas rockets (p. 81): no damage; a line of smoke counters, two for each die of the plain rocket
// (module/rules/smoke-rockets.mjs). Smoke costs and weighs what the plain rocket does; tear gas costs twice as much.
Object.assign(AMMUNITION_VARIANTS, {
  distanceSmoke: {label:"preset-distance smoke", source:{publication:"catalog-2036-1986",page:14}, weapons:["microLauncher","launcher"], damage:"0", noBurst:true, burstCloud:"smoke", costFactor:1, weightFactor:1},
  distanceChaff: {label:"preset-distance chaff", source:{publication:"catalog-2036-1986",page:15}, weapons:["microLauncher","launcher"], damage:"0", noBurst:true, burstCloud:"chaff", costFactor:1, weightFactor:1, byWeapon:{launcher:{ammoCost:30,ammoWeight:5}}},
  smokeRocket: {label: "smoke warhead", page: 81, weapons: ["miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod", "microLauncher", "launcher"], perDie: 0, damage: "0", costFactor: 1, weightFactor: 1, noBurst: true, smokeLine: true},
  tearGasRocket: {label: "tear gas warhead", page: 81, weapons: ["miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod", "microLauncher", "launcher"], perDie: 0, damage: "0", costFactor: 2, weightFactor: 1, noBurst: true, smokeLine: true, gasLoad: true},
  // Hot smoke rockets (Catalog from Hell p. 38): 1.5x shot cost, same weight; lays a hot smoke line that blocks IR lasers and sights.
  hotSmokeRocket: {label: "hot smoke warhead", page: 38, source: Object.freeze({publication: HELL, page: 38}), weapons: ["miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod", "microLauncher", "launcher"], perDie: 0, damage: "0", costFactor: 1.5, weightFactor: 1, noBurst: true, smokeLine: true, fieldLoad: "hotSmoke"},
  // Foam rockets (Catalog from Hell pp. 31-32): 1/2x rocket cost, same weight; aimed shot that lays a foam counter, extinguishes fires, and blinds vehicles like paint.
  foamRocket: {label: "foam warhead", page: 31, source: Object.freeze({publication: HELL, page: 31}), weapons: ["miniRocket", "lightRocket", "mediumRocket", "rocket", "rocketPod", "microLauncher", "launcher", "variablePod", "superRocket", "wireMissile", "radarMissile"], perDie: 0, damage: "0", costFactor: 0.5, weightFactor: 1, noBurst: true, foamRocket: true}
});
// Flare rounds for the twin-die rocket launcher (p. 81): $20 and 5 lb a round. Fired at a target: to hit 10, one
// die less two, fire modifier 2 with no burn duration. Fired at a ground point: light (module/rules/flares.mjs).
AMMUNITION_VARIANTS.flare = {label: "flare rounds", page: 81, weapons: ["launcher"], perDie: 0, damage: "1d6-2", toHit: 10, ammoCost: 20, ammoWeight: 5, fireModifier: 2, burnDuration: 0, noBurst: true, flare: true};
const HELL_ROUNDS = {
  antipersonnel: {page: 27, weapons: ["lightGun", "heavyGun", "heavyRotary"]},
  // p. 28. Sacha, 2026-12-25: every explosive round takes metal armor off on a 5 or 6, so these guns get the round.
  explosiveRounds: {page: 28, weapons: ["lightGun", "heavyGun", "heavyRotary"]},
  highDensity: {page: 29, weapons: ["lightGun", "heavyGun", "heavyRotary"]},
  shapedCharge: {page: 29, weapons: ["heavyRecoilless"]},
  squashHead: {page: 29, weapons: ["heavyRecoilless"]},
  incendiary: {page: 30, weapons: ["lightGun", "heavyGun", "heavyRotary"]},
  tracer: {page: 30, weapons: ["lightGun", "heavyGun", "heavyRotary"]},
  armorPiercing: {page: 30, weapons: ["superRocket"]},
  // p. 32: the nine-die rocket's incendiary warhead, fire modifier 6 and burn duration 4, as printed (Sacha, 2026-12-25).
  incendiaryWarhead: {page: 32, weapons: ["superRocket"], values: {fireModifier: 6, burnDuration: 4}},
  // p. 15: spider/wide-trigger mines in the heavy mine dropper ($300, 20 lb, 2d6+1 underbody, 1d6+1 tires/pedestrians).
  wideTriggerMines: {page: 15, weapons: ["heavyMine"], values: {ammoCost: 300, ammoWeight: 20, damage: "2d6+1"}},
  training: {page: 30, weapons: ["lightGun", "heavyGun", "heavyRotary", "heavyRecoilless", "superRocket"]}
};
for (const [variant, {page, weapons, values}] of Object.entries(HELL_ROUNDS)) {
  const general = AMMUNITION_VARIANTS[variant], source = Object.freeze({publication: HELL, page});
  general.weapons.push(...weapons);
  general.byWeapon = {...general.byWeapon, ...Object.fromEntries(weapons.map(key => [key, {...general.byWeapon?.[key], ...values, source}]))};
}
Object.freeze(AMMUNITION_VARIANTS);
const diceIn = formula => Number(/^(\d{1,3})d6/.exec(formula)?.[1] ?? 0);
// "2d6-1" with +1 a die becomes "2d6+1"; a flat number has no dice and is unchanged.
export function damageWithDieBonus(formula, perDie = 0) {
  const match = /^(\d{1,3})d6([+-]\d{1,3})?$/.exec(formula);
  if (!match) return formula;
  const bonus = Number(match[2] ?? 0) + Number(match[1]) * perDie;
  return `${match[1]}d6${bonus > 0 ? `+${bonus}` : bonus < 0 ? bonus : ""}`;
}
export const ammunitionVariantKey = (weapon, variant) => `${weapon}${variant[0].toUpperCase()}${variant.slice(1)}`;
for (const [variant, general] of Object.entries(AMMUNITION_VARIANTS)) for (const weaponKey of general.weapons) {
  const {byWeapon, ...shared} = general, spec = {...shared, ...byWeapon?.[weaponKey]};
  const base = PRESETS[weaponKey], preset = structuredClone(base), data = preset.system;
  preset.name = `${base.name}, ${spec.label}`;
  // A round with no burst drops the weapon's supplemental burst-radius source.
  const supplemental = structuredClone(base.flags["ballistic-asphalt"].supplementalSources ?? []).filter(entry => !spec.noBurst || !entry.fields?.includes("burstRadius"));
  const {supplementalSources: _dropped, ...kept} = preset.flags["ballistic-asphalt"];
  preset.flags["ballistic-asphalt"] = {...kept, source: {...(spec.source ?? {publication: COMPENDIUM, page: spec.page})}, ammunition: {variant, weapon: weaponKey}, ...(supplemental.length ? {supplementalSources: supplemental} : {})};
  data.damage = spec.damage ?? damageWithDieBonus(data.damage, spec.perDie);
  if (spec.fieldLoad) data.fieldLoad = spec.fieldLoad;
  if (spec.explosive) data.explosive = true;
  if (spec.perDie && data.damage === base.system.damage) throw new Error(`${weaponKey} has no dice for ${variant} to add to.`);
  // A printed price and weight for the round replace the factors.
  if ((spec.ammoCost === undefined) !== (spec.ammoWeight === undefined)) throw new Error(`${weaponKey} ${variant} needs both a price and a weight for its round.`);
  if (spec.ammoCost !== undefined) { data.ammoCost = spec.ammoCost; data.ammoWeight = spec.ammoWeight; }
  else if (data.ammoCost > 0) { data.ammoCost = spec.roundCost ?? data.ammoCost * spec.costFactor; data.ammoWeight *= spec.weightFactor; }
  else { data.cost *= spec.costFactor; data.weight *= spec.weightFactor; }
  if (spec.metalLossFrom) data.metalLossFrom = spec.metalLossFrom;
  if (spec.antipersonnel) data.antipersonnel = true;
  if (spec.tracer) data.tracer = true;
  if (spec.training) data.training = true;
  if(spec.burstCloud)data.burstCloud=spec.burstCloud;
  if (spec.smokeLine) data.smokeLine = smokeLineCounters(base.system.damage);
  if (spec.foamRocket) data.foamSize = foamSizeForDice(diceIn(base.system.damage));
  if (spec.gasLoad) data.gasLoad = true;
  if (spec.flare) data.flare = true;
  if (spec.halfBurst) data.halfBurst = true;
  if (spec.toHit) data.toHit = spec.toHit;
  if (spec.fireproofLess) data.fireproofLess = spec.fireproofLess === "bonus" ? diceIn(base.system.damage) * spec.perDie : spec.fireproofLess;
  if (spec.noBurst) { data.burst = false; delete data.burstRadius; }
  if (spec.fireModifier) data.fireModifier = (data.fireModifier ?? 0) + spec.fireModifier;
  if (spec.burnDuration !== undefined) data.burnDuration = spec.burnDuration;
  PRESETS[ammunitionVariantKey(weaponKey, variant)] = preset;
}

// Rocket magazines of the other single rockets (Compendium 1990 p. 84: any one rocket type): the four rockets with the
// Compendium's own warheads, its two guided missiles and plant-shorting rocket, and the 1992 catalogue's rocket,
// which needs that book.
for (const [key, label] of [
  ...["armorPiercing", "incendiaryWarhead", "training", "smokeRocket", "tearGasRocket"].flatMap(variant =>
    [["rocket", "heavy"], ["mediumRocket", "medium"], ["lightRocket", "light"], ["miniRocket", "mini"]].map(([rocket, name]) =>
      [ammunitionVariantKey(rocket, variant), `${name} rocket magazine, ${AMMUNITION_VARIANTS[variant].label}`])),
  ["radarMissile", "radar-guided missile magazine"], ["wireMissile", "wire-guided missile magazine"],
  ["plantShortRocket", "plant-shorting rocket magazine"], ["superRocket", "super rocket magazine"]
]) for (const [size, word] of ROCKET_MAGAZINE_SIZES) {
  const base = PRESETS[key], preset = structuredClone(base), flags = preset.flags["ballistic-asphalt"];
  preset.name = `${word}-space ${label}`;
  delete flags.ammunition;
  if (flags.source.publication === COMPENDIUM) flags.source = {...ROCKET_MAGAZINE_SOURCE};
  preset.system = rocketMagazineSystem(base.system, size);
  PRESETS[`${key}Magazine${size}`] = preset;
}

// Proximity fuses (Compendium 1990 p. 81; Catalog from Hell p. 38 for the heavy mine dropper): $100 a mine, no weight or space.
for (const [key, source] of [["mine", {publication: COMPENDIUM, page: 81}], ["improvedMine", {publication: COMPENDIUM, page: 81}], ["heavyMine", {publication: HELL, page: 38}]]) {
  const preset = structuredClone(PRESETS[key]);
  preset.name = `${preset.name}, proximity fuses`;
  preset.flags["ballistic-asphalt"] = {...preset.flags["ballistic-asphalt"], source};
  Object.assign(preset.system, {proximityFuse: true, ammoCost: preset.system.ammoCost + 100});
  PRESETS[`${key}ProximityFuse`] = preset;
}
// Glow paint bags for the paint bag launcher (Compendium 1990 p. 80): four times the price of a bag, the same weight.
{
  const preset = structuredClone(PRESETS.paintGun);
  preset.name = `${preset.name}, glow paint bags`;
  preset.flags["ballistic-asphalt"] = {source: {publication: COMPENDIUM, page: 80}};
  Object.assign(preset.system, {fieldLoad: "glow", ammoCost: preset.system.ammoCost * 4});
  PRESETS.paintGunGlow = preset;
}
// Rounds for the oil bag launcher (Compendium 1990 pp. 80-81): igniting oil at $90 a bag, ice at $40, 5 lb each.
// Each is a weapon entry of its own: the launcher sold loaded with that round.
for (const [key, label, page, groundField, ammoCost] of [["oilGunFlaming", "flaming oil bags", 80, "burningOil", 90], ["oilGunIce", "ice bags", 81, "ice", 40]]) {
  const preset = structuredClone(PRESETS.oilGun);
  preset.name = `${preset.name}, ${label}`;
  preset.flags["ballistic-asphalt"] = {source: {publication: COMPENDIUM, page}};
  Object.assign(preset.system, {groundField, ammoCost});
  PRESETS[key] = preset;
}
// Sand bags for oil and paint guns (Catalog from Hell p. 38): $10 and 5 lb each; lays a 1/2" x 1/2" sand counter.
for (const [baseKey, key, fieldGun] of [["oilGun", "oilGunSand", "oil"], ["paintGun", "paintGunSand", "paint"]]) {
  const preset = structuredClone(PRESETS[baseKey]);
  preset.name = `${preset.name}, sand bags`;
  preset.flags["ballistic-asphalt"] = {source: {publication: HELL, page: 38}};
  Object.assign(preset.system, {groundField: "sand", fieldGun, ammoCost: 10, ammoWeight: 5});
  PRESETS[key] = preset;
}
// Hot smoke loads for smokescreen dispensers and gas streamers (Catalog from Hell p. 38): 1.5x shot cost, same weight.
for (const [baseKey, key] of [["smoke", "smokeHotSmoke"], ["heavySmoke", "heavySmokeHotSmoke"], ["smokeStreamer", "smokeStreamerHotSmoke"]]) {
  const preset = structuredClone(PRESETS[baseKey]);
  preset.name = `${preset.name}, hot smoke`;
  preset.flags["ballistic-asphalt"] = {source: {publication: HELL, page: 38}};
  Object.assign(preset.system, {fieldLoad: "hotSmoke", ammoCost: preset.system.ammoCost * 1.5});
  PRESETS[key] = preset;
}

// The mine thrower's page (Compendium 1990 p. 77) bars the improved mine layer's mines, so the thrower loaded with
// them is withdrawn: offered in no list and not sold. Its entries stay so a thrower saved with them keeps working.
for (const key of ["mineThrowerImproved", "mineThrowerImprovedNapalmMines"]) {
  PRESETS[key].flags["ballistic-asphalt"].withdrawn = "a mine thrower cannot throw the improved mine layer's mines (Compendium 1990 p. 77).";
}

// Dueltrack (1986) p. 14: low-tech gun mounts (Articulated Mount and Ring Mount).
PRESETS.articulatedMount = {
  name: "Articulated mount",
  type: "component",
  flags: {"ballistic-asphalt": {source: {publication: "dueltrack-1986", page: 14}}},
  system: {kind: "articulatedMount", cost: 500, weight: 50, spaces: 1, durability: {value: 1, max: 1}}
};
PRESETS.ringMount = {
  name: "Ring mount",
  type: "component",
  flags: {"ballistic-asphalt": {source: {publication: "dueltrack-1986", page: 14}}},
  system: {kind: "ringMount", mount: "front", cost: 1000, weight: 200, spaces: 4, durability: {value: 1, max: 1}}
};
// Sunday Drivers (1982) p. 22: Communications center ($2,000, 0 lb, 0 spaces, 1 DP; 25-mile multi-frequency radio that automatically scrambles outgoing signals).
PRESETS.communicationsCenter = {
  name: "Communications center",
  type: "component",
  flags: {"ballistic-asphalt": {source: {publication: "sunday-drivers-1982", page: 22}}},
  system: {kind: "communicationsCenter", repairClass: "radio", cost: 2000, weight: 0, spaces: 0, durability: {value: 1, max: 1}}
};

// Mark core Original (Deluxe 1985) vehicle weapons and accessories via alsoIn
// (never adding classic-2014 to non-Classic presets).
const DELUXE_VEHICLE_ALSO_IN = {
  // Weapons (pp. 34-35)
  gun:34, rotary:34, cannon:34, recoilless:34, antiArmor:34,
  rocket:34, lightRocket:34, mediumRocket:34, miniRocket:34, rocketPod:34, microLauncher:34, launcher:34,
  laser:34, lightLaser:34, mediumLaser:34, heavyLaser:34,
  infraredLightLaser:34, infraredMediumLaser:34, infraredLaser:34, infraredHeavyLaser:34,
  flame:34, heavyFlame:34,
  mine:35, improvedMine:35, remoteMine:35, dualMine:35, remoteImprovedMine:35, dualImprovedMine:35,
  spikes:35, spikeProjector:35, grenadeLauncher:34,
  oil:35, burningOil:35, heavyBurningOil:35, smoke:35, tearGasSmoke:35, paint:35,
  // Accessories (pp. 31-33, 53, 58)
  spoiler:32, airdam:32, wheelguard:32, guardActuator:32,
  extinguisher:32, improvedExtinguisher:32,
  turret1:31, turret2:31, turret3:31, popup1:31, popup2:31, popup3:31,
  universalTurret1:31, universalTurret2:31, universalTurret3:31,
  universalPopup1:31, universalPopup2:31, universalPopup3:31,
  ramplate:32, bodyBlades:32, fakeBlades:32, portableShopCase:33, brushcutter:58, searchlight:33,
  aimComputer:31, precisionAimComputer:31, neuralAim:31, weaponLink:31,
  hangGlider:49, guidanceReceiver:33, radar:33, longRadar:33, radarJammer:33, radarDetector:33,
  irSight:33, tintedWindows:33, paintWindshield:33,
  heavyBrakes:32, heavyShocks:32, overdrive:32, heavyTransmission:32, bunk:46
};
for (const [key, page] of Object.entries(DELUXE_VEHICLE_ALSO_IN)) {
  const preset = PRESETS[key];
  if (!preset) throw new Error(`Unknown preset "${key}" in DELUXE_VEHICLE_ALSO_IN.`);
  if (preset.flags?.["ballistic-asphalt"]?.source?.publication !== DELUXE) {
    preset.flags["ballistic-asphalt"].alsoIn = [{publication: DELUXE, page}];
  }
}
for (const [key, page] of Object.entries({jettisonJoining: 36, cycleBlades: 36})) {
  const preset = CYCLE_ACCESSORIES[key];
  if (!preset) throw new Error(`Unknown cycle accessory "${key}" in Deluxe alsoIn map.`);
  if (preset.flags?.["ballistic-asphalt"]?.source?.publication !== DELUXE) {
    preset.flags["ballistic-asphalt"].alsoIn = [{publication: DELUXE, page}];
  }
}

const underwaterLaser={...PRESETS.laser,name:"Underwater laser",
  flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:78}}},
  system:{...PRESETS.laser.system,cost:PRESETS.laser.system.cost*1.25,mount:"front",naval:{blueGreen:true,underwater:true}}};
export const INSTALLABLE_PRESETS = {...PRESETS, ...CYCLE_ACCESSORIES, ...BOAT_PRESETS, ...HELICOPTER_PRESETS,
  underwaterLaser,diverSled:PERSONAL_PRESETS.diverSled};
// Cycle-only construction options and personal gear use their own services.
export const campaignPreset=key=>Object.hasOwn(INSTALLABLE_PRESETS,key)&&!Object.hasOwn(CYCLE_ACCESSORIES,key)&&
  !INSTALLABLE_PRESETS[key].system.personal?INSTALLABLE_PRESETS[key]:undefined;

// `allowed` is the world's set of publications (module/rules/publications.mjs);
// without one, only the base publication's entries are listed. The matches come
// in buy-list order (module/rules/buy-list.mjs), not catalogue order. A search finds an item by its name or by the
// books' own term for it (also-called.mjs).
export function searchEquipment(query = "", type = "", {allowed,design} = {}) {
  const offered = Object.entries(INSTALLABLE_PRESETS).filter(([, preset]) => presetAllowed(preset, allowed) && (!design || !craftRefusal(preset.system,design,allowed)) && (!type || preset.type === type));
  return buyListOrder(buyListSearch(offered, query, vehicleTerms)).map(([value, preset]) => ({value, label: presetListLabel(preset)}));
}
