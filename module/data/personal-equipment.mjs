// SPDX-License-Identifier: GPL-3.0-only
import {TANK_PHASES} from "../rules/aquatic-gear.mjs";
// Numeric profiles: Classic (2014), p. 47. Names follow the item naming rule in docs/licensing.md.
import {ANTIPERSONNEL_HAND_WEAPONS,HOLLOW_POINT_HAND_WEAPONS,ANTI_VEHICULAR_HAND_WEAPONS,antipersonnelProfile,hollowPointProfile,antiVehicularProfile} from "../rules/personal-rounds.mjs";
const weapon=(name,ge,damage,toHit,cost,shots,ammoCost,vehicleEffect="none",extras={})=>({
  name,type:"weapon",img:"systems/ballistic-asphalt/assets/weapon.svg",
  flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},
  system:{personal:true,kind:"personalWeapon",ge,damage,toHit,cost,ammunition:{value:shots,max:shots},ammoCost,vehicleEffect,maxRange:20,durability:{value:1,max:1},...extras}
});
export const PERSONAL_PRESETS={
  smg:weapon("Submachine gun",2,"1d6",6,250,10,12,"half"),
  rifle:weapon("Rifle",2,"3",7,120,20,1),
  antiVehicleRifle:weapon("Anti-vehicle rifle",3,"1d6",8,600,10,5,"full"),
  heavyAntiVehicleRifle:weapon("Heavy anti-vehicle rifle",4,"1d6+3",8,800,10,10,"full"),
  assaultRifle:weapon("Assault rifle",3,"1d6+1",7,400,10,15,"half"),
  laserRifle:weapon("Laser rifle",2,"1d6",6,4500,0,0,"full",{personalBeam:true,powerPerShot:15,personalPower:{value:2,max:2}}),
  gaussRifle:weapon("Gauss rifle",2,"1d6",6,1500,20,15,"half",{powerPerShot:5}),
  gaussPistol:weapon("Gauss pistol",1,"1d6-2",6,500,20,5,"none",{powerPerShot:3}),
  shotgun:weapon("Shotgun",2,"2",6,120,10,1),
  doubleShotgun:weapon("Double-barreled shotgun",3,"2",6,200,10,1,"none",{doubleBarrel:true}),
  heavyPistol:weapon("Heavy pistol",1,"2",7,100,8,1),
  lightPistol:weapon("Light pistol",1,"1",8,75,8,1),
  machinePistol:weapon("Machine pistol",1,"1d6-2",7,250,6,12,"half"),
  lightAntiTank:weapon("Light anti-tank weapon",2,"2d6",8,500,1,0,"full",{disposable:true}),
  compactAntiTank:weapon("Very light anti-tank weapon",1,"1d6",8,200,1,0,"full",{disposable:true}),
  bazooka:weapon("Bazooka",4,"3d6",8,1500,1,50,"full")
};
PERSONAL_PRESETS.powerPack={name:"Power pack",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},system:{personal:true,kind:"personalPowerPack",ge:3,cost:1000,power:{value:300,max:300},durability:{value:1,max:1}}};
PERSONAL_PRESETS.fireSuit={name:"Fireproof suit",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalFireSuit",cost:500,ge:0,durability:{value:1,max:1},thermalExposure:{turns:0,last:""}}};
for(const [key,name,kind,cost,ge,dp,fullLoad]of [["medikit","Medical kit","personalMedikit",1000,0,3,true],["miniTools","Compact tool kit","personalMiniTools",50,1,1,false],["tools","Tool kit","personalTools",600,6,2,false]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind,cost,ge,fullLoad,durability:{value:dp,max:dp}}};
Object.assign(PERSONAL_PRESETS.medikit.system,{weight:50,spaces:2});
PERSONAL_PRESETS.portableMedikit={name:"Portable medical kit",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalPortableMedikit",cost:750,ge:5,wearMode:"carried",durability:{value:2,max:2}}};
PERSONAL_PRESETS.portableExtinguisher={name:"Portable fire extinguisher",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalExtinguisher",cost:150,ge:3,weight:20,spaces:0.5,charges:{value:20,max:20},durability:{value:1,max:1}}};
for(const [key,name,armorProtection,cost,dp]of [["bodyArmor","Body armor","standard",250,3],["improvedArmor","Improved body armor","improved",1500,6],["impactArmor","Impact armor","impact",2000,6],["blendedArmor","Disguised body armor","blended",750,3],["blendedImprovedArmor","Disguised improved body armor","blendedImproved",5000,6]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalArmor",armorProtection,cost,ge:0,durability:{value:dp,max:dp}}};
PERSONAL_PRESETS.blade=weapon("Bowie knife or bayonet",1,"1d6-2",8,50,0,0,"none",{personalMelee:true});
// Compendium 1990 p. 46: infrared goggles, which take away the wearer's night modifier.
PERSONAL_PRESETS.irGoggles={name:"Infrared goggles",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:46}}},system:{personal:true,kind:"personalVision",personalVision:"infrared",cost:750,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
// Tinted goggles (Compendium 1990 p. 47): $20, no grenade-equivalents; against a searchlight they act as tinted windows do.
PERSONAL_PRESETS.tintedGoggles={name:"Tinted goggles",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalVision",personalVision:"tinted",cost:20,ge:0,wearMode:"carried",durability:{value:1,max:1}}};
PERSONAL_PRESETS.personalDetector={name:"Portable environmental detector",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",
  flags:{"ballistic-asphalt":{source:{publication:"catalog-from-hell-1992",page:140}}},
  system:{personal:true,kind:"personalDetector",cost:250,ge:0,wearMode:"carried",durability:{value:1,max:1}}};
// Mirrored goggles (Catalog from Hell 1992 p. 140): $25, 0 GE; protect against searchlights like tinted goggles.
PERSONAL_PRESETS.mirroredGoggles={name:"Mirrored goggles",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-from-hell-1992",page:140}}},system:{personal:true,kind:"personalVision",personalVision:"tinted",cost:25,ge:0,wearMode:"carried",durability:{value:1,max:1}}};
for(const [key,name,personalVision,cost]of [["gasMask","Gas mask","mask",30],["nightGoggles","Light-intensifier goggles","goggles",300],["nightMask","Gas mask with light-intensifier goggles","combined",400]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalVision",personalVision,cost,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
for(const [key,name,grenadeType,cost]of [["smokeGrenade","Smoke grenade","smoke",20],["paintGrenade","Paint grenade","paint",20],["oilGrenade","Flaming oil grenade","burningOil",75],["inertGrenade","Fake grenade","inert",5],["blastGrenade","Explosive grenade","fragmentation",25],["needleGrenade","Flechette grenade","needles",20],["thermalGrenade","Thermite grenade","thermal",100],["smokeFireGrenade","White phosphorus grenade","smokeFire",75]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType,cost,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 35: concussion grenade, $40, 1 GE (#19 slice 1).
PERSONAL_PRESETS.concussionGrenade={name:"Concussion grenade",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:35}}},system:{personal:true,kind:"personalGrenade",grenadeType:"concussion",cost:40,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: flash grenade, $150, 1 GE (#19 slice 2).
PERSONAL_PRESETS.flashGrenade={name:"Flash grenade",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"flash",cost:150,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: tear gas grenade, $30, 1 GE (#19 slice 3).
PERSONAL_PRESETS.irritantGrenade={name:"Tear gas grenade",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"irritant",cost:30,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: foam grenade, $30, 1 GE (#19 slice 4).
PERSONAL_PRESETS.foamGrenade={name:"Foam grenade",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"foam",cost:30,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
PERSONAL_PRESETS.vest={name:"Battle vest",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalVest",cost:75,ge:6,wearMode:"carried",durability:{value:1,max:1}}};
PERSONAL_PRESETS.armoredVest={name:"Armored battle vest",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalVest",vestArmored:true,cost:225,ge:6,wearMode:"carried",durability:{value:3,max:3}}};
PERSONAL_PRESETS.backpack={name:"Backpack",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalBackpack",cost:40,ge:5,wearMode:"carried",durability:{value:1,max:1}}};
// Compendium 1990 p. 89. The separately installed receiver accounts for $100 of the $500 set.
PERSONAL_PRESETS.ignitionTransmitter={name:"Remote ignition transmitter",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",
  flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:89}}},
  system:{personal:true,kind:"ignitionTransmitter",cost:400,ge:0.5,wearMode:"carried",durability:{value:1,max:1}}};
// Two-way radio: p. 47, $250, 1 GE, three-mile range. The page gives no action, channel or interception rule, so it is a carried item only.
PERSONAL_PRESETS.radio={name:"Walkie-talkie",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},system:{personal:true,kind:"personalRadio",repairClass:"radio",cost:250,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
// Hand-held launcher: p. 47 row (2 GE, to hit 7, $300, five rounds); grenades are bought by type, so it is sold empty.
PERSONAL_PRESETS.grenadeLauncher=weapon("Grenade launcher",2,"0",7,300,5,0,"none",{kind:"personalGrenadeLauncher",grenadeRounds:[]});
PERSONAL_PRESETS.grenadeLauncher.system.ammunition.value=0;
// Compendium, second edition (1990), p. 48 list: two reusable launchers Classic does not have (#27 step 2).
// Both do full damage to vehicles. The book prices their rockets singly and lists no spare load.
for(const [key,values] of Object.entries({
  portableRocketLauncher:["Portable rocket launcher",6,"2d6",9,800,4,50,"full"],
  portableMicroLauncher:["Portable micro-missile launcher",5,"1d6",8,900,8,30,"full"]
})) {
  PERSONAL_PRESETS[key]=weapon(...values);
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
}
// Compendium p. 48 list: two one-shot beam tubes. Each holds a single internal shot, takes no power pack and cannot
// be recharged; like the other disposable tubes it is replaced once fired. Full damage to vehicles.
for(const [key,values] of Object.entries({
  beamTube:["One-shot laser tube",3,"3d6",6,2000,0,0,"full"],
  lightBeamTube:["Light one-shot laser tube",2,"2d6",6,1500,0,0,"full"]
})) {
  PERSONAL_PRESETS[key]=weapon(...values,{personalBeam:true,disposable:true,personalPower:{value:1,max:1}});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
}
// Compendium p. 90: a gas mask or a helmet given the paint-proof windshield's treatment for $100. The helmet is the
// six-point armor's, the one armor here whose helmet covers the face (module/rules/paint-proofing.mjs).
for(const [key,base,name] of [["gasMaskPaintProof","gasMask","Gas mask, paint-proof"],["nightMaskPaintProof","nightMask","Gas mask with light-intensifier goggles, paint-proof"],["improvedArmorPaintProof","improvedArmor","Improved body armor, paint-proof helmet"]]) {
  const preset=structuredClone(PERSONAL_PRESETS[base]);
  PERSONAL_PRESETS[key]={...preset,name,flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:90}}},system:{...preset.system,cost:preset.system.cost+100,paintProof:true}};
}
// Compendium p. 47: a video camera to carry (1 GE) or, for $200 more, mount on a helmet (no bulk). The book gives it
// no game effect; its use is the referee's to judge.
for(const [key,name,cost,ge] of [["portableCamera","Portable camera",400,1],["helmetCamera","Helmet camera",600,0]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalCamera",cost,ge,wearMode:"carried",durability:{value:1,max:1}}};
// Compendium p. 47: a long-range radio for people on foot, $500, 3 GE, 1 DP. Worn on the back, it is struck first on a
// roll of 1 when its wearer is hit (module/rules/personal-gear.mjs). Its 25-mile range has no rule of its own.
PERSONAL_PRESETS.fieldRadio={name:"Field radio",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalFieldRadio",repairClass:"radio",cost:500,ge:3,wearMode:"carried",durability:{value:1,max:1}}};
// Compendium p. 47: riot shield ($750, 3 GE, 7 DP vehicular plastic armor, intercepts front hits on 1-4, -1 to hand-weapon fire).
PERSONAL_PRESETS.riotShield={name:"Riot shield",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalRiotShield",cost:750,ge:3,durability:{value:7,max:7}}};
// Compendium p. 47: portable searchlight ($100, 2 GE, 4 seconds full intensity at to-hit 7, $5 recharge).
PERSONAL_PRESETS.portableSearchlight={name:"Portable searchlight",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalSearchlight",cost:100,ge:2,charges:{value:4,max:4},durability:{value:1,max:1}}};
// Compendium pp. 46-47: limpet mine ($60, 1 GE, 15-minute timer, throwable as standard grenade without sticking).
PERSONAL_PRESETS.limpetMine={name:"Limpet mine",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:46}}},system:{personal:true,kind:"personalLimpetMine",grenadeType:"fragmentation",grenadeFuse:"timer",grenadeDelay:1,cost:60,ge:1,charges:{value:1,max:1},durability:{value:1,max:1}}};
// 2036 Catalog Update (1986), p. 33: thermite limpet mine ($80, 1 GE; standard limpet mine plus fire modifier 3, burn duration 1).
PERSONAL_PRESETS.thermiteLimpetMine={name:"Thermite limpet mine",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2036-1986",page:33}}},system:{personal:true,kind:"personalLimpetMine",grenadeType:"fragmentation",grenadeFuse:"timer",grenadeDelay:1,cost:80,ge:1,charges:{value:1,max:1},durability:{value:1,max:1}}};
// Catalog from Hell (1992), p. 141: heavy limpet mine ($250, 2 GE; emplacement only, cannot be thrown, 3d6 direct to armor/weapon port).
PERSONAL_PRESETS.heavyLimpetMine={name:"Heavy limpet mine",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-from-hell-1992",page:141}}},system:{personal:true,kind:"personalLimpetMine",grenadeType:"fragmentation",grenadeFuse:"timer",grenadeDelay:1,cost:250,ge:2,charges:{value:1,max:1},durability:{value:1,max:1}}};
// 2036 Catalog Update (1986), p. 33: homing beacon ($250, 1 GE carried; hand-placed on vehicle exterior; +2 to hit for radar/laser-guided weapons, 2-in-6 diversion within 4").
PERSONAL_PRESETS.limpetBeacon={name:"Homing beacon",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2036-1986",page:33}}},system:{personal:true,kind:"personalLimpetBeacon",cost:250,ge:1,charges:{value:1,max:1},durability:{value:1,max:1}}};
// Compendium p. 47: plastique ($3,000/brick, 1 GE, 5 lb / 0.1 space as cargo, 2 BP; cuttable into halves/quarters),
// shaped plastique (1.5x price = $4,500, half radius, 1.5x damage, limpet-mine placement on vehicles),
// detonator ($50, 0 GE, 24-hour timer or wired), plunger ($100, 1 GE), and 20" contact wire coil ($25, 1 GE).
PERSONAL_PRESETS.plastique={name:"Plastique",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalPlastique",cost:3000,ge:1,weight:5,spaces:0.1,charges:{value:1,max:1},plastiqueState:{quarters:4,shaped:false},durability:{value:1,max:1}}};
PERSONAL_PRESETS.shapedPlastique={name:"Shaped plastique",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalPlastique",cost:4500,ge:1,weight:5,spaces:0.1,charges:{value:1,max:1},plastiqueState:{quarters:4,shaped:true},durability:{value:1,max:1}}};
PERSONAL_PRESETS.detonator={name:"Detonator",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalDetonator",cost:50,ge:0,weight:0,spaces:0,charges:{value:1,max:1},durability:{value:1,max:1}}};
for(const [kind,name,cost,ge] of [["radioSender","Detonator transmitter",500,1],["radioDetonator","Radio detonator",100,0]]) {
  PERSONAL_PRESETS[kind]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:90}}},
    system:{personal:true,kind,cost,ge,weight:0,spaces:0,...(ge?{}:{charges:{value:1,max:1}}),durability:{value:1,max:1}}};
}
PERSONAL_PRESETS.plunger={name:"Plunger",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalPlunger",cost:100,ge:1,durability:{value:1,max:1}}};
PERSONAL_PRESETS.contactWire={name:"Contact wire",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalContactWire",cost:25,ge:1,charges:{value:20,max:20},durability:{value:1,max:1}}};
// Compendium p. 47: speargun ($200 unloaded, 2 GE, to-hit 8, 2 damage, 1 shot, $15 spear, 2-second reload),
// spare spear with line ($20, 1/3 GE), and swim fins ($50, 1 GE when carried / 0 GE when worn, 7.5 mph swim).
PERSONAL_PRESETS.speargun=weapon("Speargun",2,"2",8,200,1,15,"none");
PERSONAL_PRESETS.speargun.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:47};
PERSONAL_PRESETS.linedSpear={name:"Spear with line",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalShell",personalProfile:"speargun",clipType:"standard",cost:20,ge:1/3,ammunition:{value:1,max:1},durability:{value:1,max:1}}};
for(const [key,name,cost,ge,page,kind,dp] of [
  ["lifeJacket","Life jacket",75,2,30,"personalLifeJacket",1],
  ["divingGear","Diving gear",400,3,31,"personalDivingGear",1],
  ["armoredDivingGear","Armored diving gear",1000,3,31,"personalArmor",3]
])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",
  flags:{"ballistic-asphalt":{source:{publication:"catalog-2039-1989",page}}},
  system:{personal:true,kind,cost,ge,wearMode:"carried",durability:{value:dp,max:dp},
    ...(page===31?{divingSet:true,airPhases:TANK_PHASES,leaking:false}:{}),
    ...(kind==="personalArmor"?{armorProtection:"standard"}:{})}};
PERSONAL_PRESETS.diverSled={name:"Diver towing sled",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",
  flags:{"ballistic-asphalt":{source:{publication:"catalog-from-hell-1992",page:142}}},
  system:{personal:true,kind:"diverSled",cost:500,ge:6,wearMode:"carried",durability:{value:1,max:1}}};
PERSONAL_PRESETS.swimFins={name:"Swim fins",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalSwimFins",cost:50,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
// Compendium pp. 47-48: gyrosluggers (1 and 2 barrels) and under-rifle launchers (URGL/URGS).
// Sold unloaded because shells/grenades are bought by type (just like grenadeLauncher).
PERSONAL_PRESETS.gyroslugger1=weapon("Rocket-shell pistol (1 barrel)",2,"0",8,1200,1,0,"full",{kind:"personalGyroslugger",rounds:[]});
PERSONAL_PRESETS.gyroslugger1.system.ammunition.value=0;
PERSONAL_PRESETS.gyroslugger1.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:47};
PERSONAL_PRESETS.gyroslugger2=weapon("Rocket-shell pistol (2 barrels)",3,"0",8,1500,2,0,"full",{kind:"personalGyroslugger",rounds:[]});
PERSONAL_PRESETS.gyroslugger2.system.ammunition.value=0;
PERSONAL_PRESETS.gyroslugger2.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:47};
PERSONAL_PRESETS.underRifleGrenadeLauncher=weapon("Under-rifle grenade launcher",1,"0",7,200,1,0,"none",{kind:"personalGrenadeLauncher",grenadeRounds:[]});
PERSONAL_PRESETS.underRifleGrenadeLauncher.system.ammunition.value=0;
PERSONAL_PRESETS.underRifleGrenadeLauncher.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:47};
PERSONAL_PRESETS.underRifleGyroslugger=weapon("Under-rifle rocket-shell gun",1,"0",8,1200,1,0,"full",{kind:"personalGyroslugger",rounds:[]});
PERSONAL_PRESETS.underRifleGyroslugger.system.ammunition.value=0;
PERSONAL_PRESETS.underRifleGyroslugger.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:47};
// Compendium pp. 31, 48-49: one-shot anti-aircraft missile launcher (5 GE, 4d6, to-hit 7 aerial / 11 ground, $1,000,
// 2" burst, full vehicle damage) and portable flamethrower (PFT: 5 GE, 1d6, to-hit 6, $750 empty / $875 loaded,
// 5 shots @ $25, 50 lb empty / 75 lb loaded, 1 space cargo, 5" max range, 2 DP, fire modifier 3 / burn duration 2).
PERSONAL_PRESETS.antiAircraftMissile=weapon("Anti-aircraft missile launcher",5,"4d6",7,1000,1,0,"full",{disposable:true,burst:true});
PERSONAL_PRESETS.antiAircraftMissile.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
// Compendium p. 86: hang glider ($500, 60 lb as cargo, 1 GE carried, 1 space; HC 2, 20 mph average, 15 mph stall).
PERSONAL_PRESETS.hangGlider={name:"Hang glider",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:86}}},system:{personal:true,kind:"personalHangGlider",cost:500,ge:1,weight:60,spaces:1,wearMode:"carried",durability:{value:1,max:1}}};
PERSONAL_PRESETS.portableFlamethrower=weapon("Portable flamethrower",5,"1d6",6,750,5,25,"none",{weight:50,ammoWeight:5,spaces:1,maxRange:5,durability:{value:2,max:2},fireModifier:3,burnDuration:2});
PERSONAL_PRESETS.portableFlamethrower.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
// 2039 Catalog Update (1989), p. 38: a two-shot pocket pistol, $30 and $1 a shot ($32 loaded). The first one carried
// has no bulk; each further one is 1/4 GE (personalLoad).
PERSONAL_PRESETS.derringer=weapon("Derringer",0,"2",8,30,2,1);
PERSONAL_PRESETS.derringer.flags["ballistic-asphalt"].source={publication:"catalog-2039-1989",page:38};
// Catalog from Hell (1992), p. 133: hand-to-hand weapons. Each line is GE, damage, to hit and price from its entry.
// All damage people and tires; the axe and hatchet also damage vehicle armor, and the chain saw breaks on a to-hit
// roll of 2 (module/rules/personal-blades.mjs). The same page's bayonet knife is Classic's `blade`.
for(const [key,name,ge,damage,toHit,cost] of [
  ["axe","Axe",3,"1d6",9,50],
  ["hatchet","Hatchet",1,"1d6-2",8,25],
  ["chainsaw","Chainsaw",4,"1d6+1",9,150],
  ["knife","Knife",1,"1d6-4",5,25],
  ["machete","Machete",2,"1d6-3",7,75],
  ["spear","Spear",3,"1d6-2",7,50],
  ["sword","Sword",2,"1d6-1",7,200]
]) {
  PERSONAL_PRESETS[key]=weapon(name,ge,damage,toHit,cost,0,0,"none",{personalMelee:true});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"catalog-from-hell-1992",page:133};
}
// Compendium, second edition (1990), p. 40 (Blade skill): sword ($75, 3 lb, 2 GE, to-hit 7, 1d-3 to pedestrians and tires).
PERSONAL_PRESETS.compendiumSword=weapon("Sword (Compendium)",2,"1d6-3",7,75,0,0,"none",{personalMelee:true,weight:3});
PERSONAL_PRESETS.compendiumSword.flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:40};
// Catalog from Hell (1992), pp. 136-137: needle gun, needle pistol (soporific and neurotoxin loads), and stun gun.
for(const [key,name,ge,toHit,cost,ammoCost,maxRange,page,needleDrug] of [
  ["needleGun","Needle gun (soporific)",2,6,100,1,20,136,"soporific"],
  ["needleGunNeurotoxin","Needle gun (neurotoxin)",2,6,100,2,20,136,"neurotoxin"],
  ["needlePistol","Needle pistol (soporific)",1,7,50,1,15,137,"soporific"],
  ["needlePistolNeurotoxin","Needle pistol (neurotoxin)",1,7,50,2,15,137,"neurotoxin"]
]) {
  PERSONAL_PRESETS[key]=weapon(name,ge,"0",toHit,cost,20,ammoCost,"none",{maxRange,needleDrug});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"catalog-from-hell-1992",page};
}
PERSONAL_PRESETS.stunGun=weapon("Stun gun",2,"0",7,750,0,0,"none",{maxRange:5,stunGun:true});
PERSONAL_PRESETS.stunGun.flags["ballistic-asphalt"].source={publication:"catalog-from-hell-1992",page:137};
// Dueltrack (1986), p. 16: low-tech personal weapons. The bat and the two chains are hand-to-hand only;
// the pike adds 2-square reach, set-vs-charge, and mounted-charge rules; bow and crossbow reload in turns;
// the anti-vehicle crossbow is tripod-mounted with shifted range bands; bricks are thrown (5" max);
// the fire bomb breaks on impact into a 3/4" burning square with +4 fire vs engine/fuel tank.
for(const [key,name,ge,damage,toHit,cost] of [
  ["bat","Baseball bat",2,"1d6-2",9,20],
  ["heavyChain","Heavy chain",1,"1d6-2",9,50],
  ["cycleChain","Cycle chain",1,"1d6-4",9,30],
  ["pike","Pike",3,"1d6-3",8,80]
]) {
  PERSONAL_PRESETS[key]=weapon(name,ge,damage,toHit,cost,0,0,"none",{personalMelee:true});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
}
PERSONAL_PRESETS.bow=weapon("Bow",2,"1d6-2",7,50,1,2,"none");
PERSONAL_PRESETS.bow.flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
PERSONAL_PRESETS.crossbow=weapon("Crossbow",3,"1d6-3",6,75,1,2,"none");
PERSONAL_PRESETS.crossbow.flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
PERSONAL_PRESETS.avCrossbow=weapon("Anti-vehicle crossbow",6,"2d6",7,100,1,5,"full",{kind:"tripodWeapon",wearMode:"carried",maxRange:1000,spaces:2,tripodShield:{value:0,max:0}});
PERSONAL_PRESETS.avCrossbow.flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
PERSONAL_PRESETS.bricks=weapon("Bricks",1,"1d6-4",8,5,1,0,"none",{disposable:true,maxRange:5});
PERSONAL_PRESETS.bricks.flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
PERSONAL_PRESETS.fireBomb={name:"Fire bomb",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"dueltrack-1986",page:16}}},system:{personal:true,kind:"personalGrenade",grenadeType:"fireBomb",cost:25,ge:1,charges:{value:1,max:1},grenadeFuse:"impact",grenadeDelay:1,durability:{value:1,max:1}}};
// 2035 Catalog (1985), p. 33: the battery a tripod-mounted beam weapon needs on foot (Classic p. 47 asks for one and
// lists none). $1,000, 3 GE, 2 DP, twelve shots of the one-die beam, which draws one power unit a shot.
PERSONAL_PRESETS.tripodBattery={name:"Tripod battery",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2035-1985",page:33}}},system:{personal:true,kind:"tripodBattery",cost:1000,ge:3,wearMode:"carried",power:{value:12,max:12},durability:{value:2,max:2}}};
// 2038 Catalog Update (1988), p. 33: a hand flare launcher. $300 empty, 1 GE, five flares at $10 each. Fired at a
// target it hits on 10 for one die less 2, full damage to vehicles, fire modifier 2 and burn duration 0. Fired for
// light it lights 20 inches around a point within 15 inches (module/services/personal-flare.mjs).
PERSONAL_PRESETS.flareLauncher=weapon("Flare launcher",1,"1d6-2",10,300,5,10,"full",{flare:true,fireModifier:2,burnDuration:0});
PERSONAL_PRESETS.flareLauncher.flags["ballistic-asphalt"].source={publication:"catalog-2038-1988",page:33};
// Flak jacket (2038 Catalog Update, p. 31): 3 DP that work on a 1 to 4, worn over ordinary body armor.
PERSONAL_PRESETS.flakJacket={name:"Flak jacket",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2038-1988",page:31}}},system:{personal:true,kind:"personalFlakJacket",cost:150,ge:3,wearMode:"carried",durability:{value:3,max:3}}};
// 2038 Catalog Update (1988), p. 37: tripod wire-guided missile ($500 unloaded, 5 GE, 3d6, to-hit 7, 1 shot, $2,000 CPS, 3 GE reloads; aimed and fired like vehicular WGM).
PERSONAL_PRESETS.tripodWireMissile={name:"Tripod wire-guided missile",type:"weapon",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2038-1988",page:37}}},system:{personal:true,kind:"tripodWeapon",ge:5,wearMode:"carried",damage:"3d6",toHit:7,cost:500,ammunition:{value:1,max:1},ammoCost:2000,ammoWeight:100,vehicleEffect:"full",maxRange:1000,burst:true,explosive:true,burstRadius:2,missileGuidance:"wire",durability:{value:1,max:1},tripodShield:{value:0,max:0}}};
PERSONAL_PRESETS.tripodWireMissileReload={name:"Tripod wire-guided missile reload",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2038-1988",page:37}}},system:{personal:true,kind:"tripodMagazine",ge:3,wearMode:"carried",cost:2000,weight:100,spaces:1,ammunition:{value:1,max:1},durability:{value:1,max:1}}};
// Compendium p. 80: antipersonnel rounds for pistols, the carbine and the rifle. Five times the price of a round,
// double damage to a person on foot and normal damage to everything else (module/rules/personal-rounds.mjs).
for(const key of ANTIPERSONNEL_HAND_WEAPONS) {
  const preset=structuredClone(PERSONAL_PRESETS[key]);
  preset.name=`${preset.name}, antipersonnel rounds`;
  preset.flags["ballistic-asphalt"]={source:{publication:"compendium-2e-1990",page:80},ammunition:{variant:"antipersonnel",weapon:key}};
  preset.system.ammoCost*=5;preset.system.antipersonnel=true;
  PERSONAL_PRESETS[antipersonnelProfile(key)]=preset;
}
// Compendium p. 46: hollow-point ammunition for light pistols, heavy pistols, SMGs, rifles and assault rifles.
// Twice the regular shot price; +1 damage against pedestrians and tires.
for(const key of HOLLOW_POINT_HAND_WEAPONS) {
  const preset=structuredClone(PERSONAL_PRESETS[key]);
  preset.name=`${preset.name}, hollow-point rounds`;
  preset.flags["ballistic-asphalt"]={source:{publication:"compendium-2e-1990",page:46},ammunition:{variant:"hollowPoint",weapon:key}};
  preset.system.ammoCost*=2;preset.system.hollowPoint=true;
  PERSONAL_PRESETS[hollowPointProfile(key)]=preset;
}
// 2036 Catalog Update (1986), p. 17: anti-vehicular ammunition for light pistols, heavy pistols, machine pistols,
// SMGs and rifles. Fifteen times regular shot price; full damage to vehicular armor and components.
for(const key of ANTI_VEHICULAR_HAND_WEAPONS) {
  const preset=structuredClone(PERSONAL_PRESETS[key]);
  preset.name=`${preset.name}, anti-vehicular rounds`;
  preset.flags["ballistic-asphalt"]={source:{publication:"catalog-2036-1986",page:17},ammunition:{variant:"antiVehicular",weapon:key}};
  preset.system.ammoCost*=15;preset.system.vehicleEffect="full";
  PERSONAL_PRESETS[antiVehicularProfile(key)]=preset;
}
// Sunday Drivers (1982), p. 11: pedestrian-carried boxes of mines and spikes (2 GE, 5 lb, regular prices, one-handed).
PERSONAL_PRESETS.carriedMines={name:"Carried mines",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"sunday-drivers-1982",page:11}}},system:{personal:true,kind:"personalCarriedMines",cost:50,ge:2,weight:5,charges:{value:1,max:1},durability:{value:1,max:1}}};
PERSONAL_PRESETS.carriedSpikes={name:"Carried spikes",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"sunday-drivers-1982",page:11}}},system:{personal:true,kind:"personalCarriedSpikes",cost:20,ge:2,weight:5,charges:{value:1,max:1},durability:{value:1,max:1}}};
// Deluxe (1985), p. 25: armor-piercing flechette grenade ($50, 0 lb, $25 reload).
PERSONAL_PRESETS.deluxeApFlechetteGrenade={name:"Armor-piercing flechette grenade (Deluxe)",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"deluxe-1985",page:25}}},system:{personal:true,kind:"personalGrenade",grenadeType:"needles",cost:50,ge:1,weight:0,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};

// Mark core Deluxe (1985) personal weapons and gear via alsoIn (never adding classic-2014 to non-Classic entries).
const DELUXE_PERSONAL_ALSO_IN={
  smg:24,rifle:24,antiVehicleRifle:24,heavyAntiVehicleRifle:24,assaultRifle:24,laserRifle:24,gaussRifle:24,gaussPistol:24,
  shotgun:24,doubleShotgun:24,heavyPistol:24,lightPistol:24,machinePistol:24,lightAntiTank:24,compactAntiTank:24,bazooka:24,
  portableFlamethrower:24,powerPack:24,fireSuit:25,medikit:25,miniTools:25,tools:25,portableMedikit:25,portableExtinguisher:25,
  bodyArmor:25,improvedArmor:25,impactArmor:25,blendedArmor:25,blendedImprovedArmor:25,blade:24,
  gasMask:25,nightGoggles:25,nightMask:25,smokeGrenade:25,paintGrenade:25,oilGrenade:25,inertGrenade:25,
  blastGrenade:25,needleGrenade:25,thermalGrenade:25,smokeFireGrenade:25,concussionGrenade:25,flashGrenade:25,
  irritantGrenade:25,foamGrenade:25,vest:25,armoredVest:25,backpack:25,radio:25,grenadeLauncher:24,hangGlider:49
};
for(const [key,page] of Object.entries(DELUXE_PERSONAL_ALSO_IN)) {
  const preset=PERSONAL_PRESETS[key];
  if(!preset)throw new Error(`Unknown personal preset "${key}" in DELUXE_PERSONAL_ALSO_IN.`);
  if(preset.flags?.["ballistic-asphalt"]?.source?.publication!=="deluxe-1985") {
    preset.flags["ballistic-asphalt"].alsoIn=[{publication:"deluxe-1985",page}];
  }
}
for(const [key,preset] of Object.entries(PERSONAL_PRESETS))preset.system.personalProfile=key;
