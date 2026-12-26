// SPDX-License-Identifier: GPL-3.0-only
// Numeric profiles: Classic (2014), p. 47. Names and presentation are original.
import {ANTIPERSONNEL_HAND_WEAPONS,antipersonnelProfile} from "../rules/personal-rounds.mjs";
const weapon=(name,ge,damage,toHit,cost,shots,ammoCost,vehicleEffect="none",extras={})=>({
  name,type:"weapon",img:"systems/ballistic-asphalt/assets/weapon.svg",
  flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},
  system:{personal:true,kind:"personalWeapon",ge,damage,toHit,cost,ammunition:{value:shots,max:shots},ammoCost,vehicleEffect,maxRange:20,durability:{value:1,max:1},...extras}
});
export const PERSONAL_PRESETS={
  smg:weapon("Compact automatic carbine",2,"1d6",6,250,10,12,"half"),
  rifle:weapon("Three-point sporting rifle",2,"3",7,120,20,1),
  antiVehicleRifle:weapon("One-die anti-armor rifle",3,"1d6",8,600,10,5,"full"),
  heavyAntiVehicleRifle:weapon("Heavy anti-armor rifle",4,"1d6+3",8,800,10,10,"full"),
  assaultRifle:weapon("Automatic infantry rifle",3,"1d6+1",7,400,10,15,"half"),
  laserRifle:weapon("Personal beam rifle",2,"1d6",6,4500,0,0,"full",{personalBeam:true,powerPerShot:15,personalPower:{value:2,max:2}}),
  gaussRifle:weapon("Magnetic infantry rifle",2,"1d6",6,1500,20,15,"half",{powerPerShot:5}),
  gaussPistol:weapon("Magnetic service pistol",1,"1d6-2",6,500,20,5,"none",{powerPerShot:3}),
  shotgun:weapon("Two-point shotgun",2,"2",6,120,10,1),
  doubleShotgun:weapon("Dual-barrel shotgun",3,"2",6,200,10,1,"none",{doubleBarrel:true}),
  heavyPistol:weapon("Two-point service pistol",1,"2",7,100,8,1),
  lightPistol:weapon("One-point pocket pistol",1,"1",8,75,8,1),
  machinePistol:weapon("Compact automatic pistol",1,"1d6-2",7,250,6,12,"half"),
  lightAntiTank:weapon("Disposable two-die anti-armor tube",2,"2d6",8,500,1,0,"full",{disposable:true}),
  compactAntiTank:weapon("Disposable one-die anti-armor tube",1,"1d6",8,200,1,0,"full",{disposable:true}),
  bazooka:weapon("Reusable three-die anti-armor tube",4,"3d6",8,1500,1,50,"full")
};
PERSONAL_PRESETS.powerPack={name:"Carried weapon power pack",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},system:{personal:true,kind:"personalPowerPack",ge:3,cost:1000,power:{value:300,max:300},durability:{value:1,max:1}}};
PERSONAL_PRESETS.fireSuit={name:"Heat-resistant under-suit",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalFireSuit",cost:500,ge:0,durability:{value:1,max:1},thermalExposure:{turns:0,last:""}}};
for(const [key,name,kind,cost,ge,dp,fullLoad]of [["medikit","Full field medical kit","personalMedikit",1000,0,3,true],["miniTools","Compact mechanic tools","personalMiniTools",50,1,1,false],["tools","Field mechanic tool case","personalTools",600,6,2,false]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind,cost,ge,fullLoad,durability:{value:dp,max:dp}}};
Object.assign(PERSONAL_PRESETS.medikit.system,{weight:50,spaces:2});
PERSONAL_PRESETS.portableMedikit={name:"Wearable field medical kit",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalPortableMedikit",cost:750,ge:5,wearMode:"carried",durability:{value:2,max:2}}};
PERSONAL_PRESETS.portableExtinguisher={name:"Hand-carried fire extinguisher",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalExtinguisher",cost:150,ge:3,weight:20,spaces:0.5,charges:{value:20,max:20},durability:{value:1,max:1}}};
for(const [key,name,armorProtection,cost,dp]of [["bodyArmor","Three-point body armor","standard",250,3],["improvedArmor","Six-point heavy body armor","improved",1500,6],["impactArmor","Impact-absorbing body armor","impact",2000,6],["blendedArmor","Concealed three-point body armor","blended",750,3],["blendedImprovedArmor","Concealed six-point body armor","blendedImproved",5000,6]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalArmor",armorProtection,cost,ge:0,durability:{value:dp,max:dp}}};
PERSONAL_PRESETS.blade=weapon("Field knife / rifle bayonet",1,"1d6-2",8,50,0,0,"none",{personalMelee:true});
// Compendium 1990 p. 46: infrared goggles, which take away the wearer's night modifier.
PERSONAL_PRESETS.irGoggles={name:"Infrared goggles",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:46}}},system:{personal:true,kind:"personalVision",personalVision:"infrared",cost:750,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
for(const [key,name,personalVision,cost]of [["gasMask","Irritant-filter mask","mask",30],["nightGoggles","Night-enhancement goggles","goggles",300],["nightMask","Combined filter and night optics","combined",400]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalVision",personalVision,cost,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
for(const [key,name,grenadeType,cost]of [["smokeGrenade","Smoke capsule","smoke",20],["paintGrenade","Pigment capsule","paint",20],["oilGrenade","Igniting oil flask","burningOil",75],["inertGrenade","Inert practice device","inert",5],["blastGrenade","Fragmentation charge","fragmentation",25],["needleGrenade","Needle-dispersal charge","needles",20],["thermalGrenade","Thermal charge","thermal",100],["smokeFireGrenade","Smoke-and-fire charge","smokeFire",75]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType,cost,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 35: concussion grenade, $40, 1 GE (#19 slice 1).
PERSONAL_PRESETS.concussionGrenade={name:"Concussion charge",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:35}}},system:{personal:true,kind:"personalGrenade",grenadeType:"concussion",cost:40,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: flash grenade, $150, 1 GE (#19 slice 2).
PERSONAL_PRESETS.flashGrenade={name:"Flash charge",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"flash",cost:150,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: tear gas grenade, $30, 1 GE (#19 slice 3).
PERSONAL_PRESETS.irritantGrenade={name:"Irritant gas capsule",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"irritant",cost:30,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
// Classic p. 36: foam grenade, $30, 1 GE (#19 slice 4).
PERSONAL_PRESETS.foamGrenade={name:"Fire foam capsule",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:36}}},system:{personal:true,kind:"personalGrenade",grenadeType:"foam",cost:30,ge:1,charges:{value:1,max:1},grenadeFuse:"timer",grenadeDelay:1,durability:{value:1,max:1}}};
PERSONAL_PRESETS.vest={name:"Pocketed field vest",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalVest",cost:75,ge:6,wearMode:"carried",durability:{value:1,max:1}}};
PERSONAL_PRESETS.armoredVest={name:"Protected pocketed field vest",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:46}}},system:{personal:true,kind:"personalVest",vestArmored:true,cost:225,ge:6,wearMode:"carried",durability:{value:3,max:3}}};
PERSONAL_PRESETS.backpack={name:"Five-GE field backpack",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:45}}},system:{personal:true,kind:"personalBackpack",cost:40,ge:5,wearMode:"carried",durability:{value:1,max:1}}};
// Two-way radio: p. 47, $250, 1 GE, three-mile range. The page gives no action, channel or interception rule, so it is a carried item only.
PERSONAL_PRESETS.radio={name:"Hand-held two-way radio",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"classic-2014",page:47}}},system:{personal:true,kind:"personalRadio",repairClass:"radio",cost:250,ge:1,wearMode:"carried",durability:{value:1,max:1}}};
// Hand-held launcher: p. 47 row (2 GE, to hit 7, $300, five rounds); grenades are bought by type, so it is sold empty.
PERSONAL_PRESETS.grenadeLauncher=weapon("Hand-held grenade launcher",2,"0",7,300,5,0,"none",{kind:"personalGrenadeLauncher",grenadeRounds:[]});
PERSONAL_PRESETS.grenadeLauncher.system.ammunition.value=0;
// Compendium, second edition (1990), p. 48 list: two reusable launchers Classic does not have (#27 step 2).
// Both do full damage to vehicles. The book prices their rockets singly and lists no spare load.
for(const [key,values] of Object.entries({
  portableRocketLauncher:["Four-shot shoulder rocket launcher",6,"2d6",9,800,4,50,"full"],
  portableMicroLauncher:["Eight-shot shoulder micro-rocket launcher",5,"1d6",8,900,8,30,"full"]
})) {
  PERSONAL_PRESETS[key]=weapon(...values);
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
}
// Compendium p. 48 list: two one-shot beam tubes. Each holds a single internal shot, takes no power pack and cannot
// be recharged; like the other disposable tubes it is replaced once fired. Full damage to vehicles.
for(const [key,values] of Object.entries({
  beamTube:["Disposable three-die beam tube",3,"3d6",6,2000,0,0,"full"],
  lightBeamTube:["Disposable two-die beam tube",2,"2d6",6,1500,0,0,"full"]
})) {
  PERSONAL_PRESETS[key]=weapon(...values,{personalBeam:true,disposable:true,personalPower:{value:1,max:1}});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"compendium-2e-1990",page:48};
}
// Compendium p. 90: a gas mask or a helmet given the paint-proof windshield's treatment for $100. The helmet is the
// six-point armor's, the one armor here whose helmet covers the face (module/rules/paint-proofing.mjs).
for(const [key,base,name] of [["gasMaskPaintProof","gasMask","Irritant-filter mask, paint-proof"],["nightMaskPaintProof","nightMask","Combined filter and night optics, paint-proof"],["improvedArmorPaintProof","improvedArmor","Six-point heavy body armor, paint-proof helmet"]]) {
  const preset=structuredClone(PERSONAL_PRESETS[base]);
  PERSONAL_PRESETS[key]={...preset,name,flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:90}}},system:{...preset.system,cost:preset.system.cost+100,paintProof:true}};
}
// Compendium p. 47: a video camera to carry (1 GE) or, for $200 more, mount on a helmet (no bulk). The book gives it
// no game effect; its use is the referee's to judge.
for(const [key,name,cost,ge] of [["portableCamera","Hand-held video camera",400,1],["helmetCamera","Helmet-mounted video camera",600,0]])PERSONAL_PRESETS[key]={name,type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalCamera",cost,ge,wearMode:"carried",durability:{value:1,max:1}}};
// Compendium p. 47: a long-range radio for people on foot, $500, 3 GE, 1 DP. Worn on the back, it is struck first on a
// roll of 1 when its wearer is hit (module/rules/personal-gear.mjs). Its 25-mile range has no rule of its own.
PERSONAL_PRESETS.fieldRadio={name:"Long-range field radio",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:47}}},system:{personal:true,kind:"personalFieldRadio",repairClass:"radio",cost:500,ge:3,wearMode:"carried",durability:{value:1,max:1}}};
// 2039 Catalog Update (1989), p. 38: a two-shot pocket pistol, $30 and $1 a shot ($32 loaded). The first one carried
// has no bulk; each further one is 1/4 GE (personalLoad).
PERSONAL_PRESETS.derringer=weapon("Two-shot pocket derringer",0,"2",8,30,2,1);
PERSONAL_PRESETS.derringer.flags["ballistic-asphalt"].source={publication:"catalog-2039-1989",page:38};
// Catalog from Hell (1992), p. 133: hand-to-hand weapons. Each line is GE, damage, to hit and price from its entry.
// All damage people and tires; the axe and hatchet also damage vehicle armor, and the chain saw breaks on a to-hit
// roll of 2 (module/rules/personal-blades.mjs). The same page's bayonet knife is Classic's `blade`.
for(const [key,name,ge,damage,toHit,cost] of [
  ["axe","Felling axe",3,"1d6",9,50],
  ["hatchet","Hand hatchet",1,"1d6-2",8,25],
  ["chainsaw","Motor chain saw",4,"1d6+1",9,150],
  ["knife","Small utility knife",1,"1d6-4",5,25],
  ["machete","Machete or short sword",2,"1d6-3",7,75],
  ["spear","Replica spear",3,"1d6-2",7,50],
  ["sword","Replica long sword",2,"1d6-1",7,200]
]) {
  PERSONAL_PRESETS[key]=weapon(name,ge,damage,toHit,cost,0,0,"none",{personalMelee:true});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"catalog-from-hell-1992",page:133};
}
// Dueltrack (1986), p. 16: three more hand-to-hand weapons from its low-tech weapon table. Each line is bulk, damage,
// to hit and price. The table's "1-2" is read as one die less 2, as for the same table's knife; the cycle chain's
// note gives one die less 4. They damage people and tires only (module/rules/personal-blades.mjs).
for(const [key,name,ge,damage,toHit,cost] of [
  ["bat","Wooden ball bat",2,"1d6-2",9,20],
  ["heavyChain","Heavy steel chain",1,"1d6-2",9,50],
  ["cycleChain","Cycle drive chain",1,"1d6-4",9,30]
]) {
  PERSONAL_PRESETS[key]=weapon(name,ge,damage,toHit,cost,0,0,"none",{personalMelee:true});
  PERSONAL_PRESETS[key].flags["ballistic-asphalt"].source={publication:"dueltrack-1986",page:16};
}
// 2035 Catalog (1985), p. 33: the battery a tripod-mounted beam weapon needs on foot (Classic p. 47 asks for one and
// lists none). $1,000, 3 GE, 2 DP, twelve shots of the one-die beam, which draws one power unit a shot.
PERSONAL_PRESETS.tripodBattery={name:"Pack battery for a tripod beam weapon",type:"component",img:"systems/ballistic-asphalt/assets/weapon.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2035-1985",page:33}}},system:{personal:true,kind:"tripodBattery",cost:1000,ge:3,wearMode:"carried",power:{value:12,max:12},durability:{value:2,max:2}}};
// 2038 Catalog Update (1988), p. 33: a hand flare launcher. $300 empty, 1 GE, five flares at $10 each. Fired at a
// target it hits on 10 for one die less 2, full damage to vehicles, fire modifier 2 and burn duration 0. Fired for
// light it lights 20 inches around a point within 15 inches (module/services/personal-flare.mjs).
PERSONAL_PRESETS.flareLauncher=weapon("Hand flare launcher",1,"1d6-2",10,300,5,10,"full",{flare:true,fireModifier:2,burnDuration:0});
PERSONAL_PRESETS.flareLauncher.flags["ballistic-asphalt"].source={publication:"catalog-2038-1988",page:33};
// Flak jacket (2038 Catalog Update, p. 31): 3 DP that work on a 1 to 4, worn over ordinary body armor.
PERSONAL_PRESETS.flakJacket={name:"Fragment-stopping jacket",type:"component",img:"systems/ballistic-asphalt/assets/pedestrian.svg",flags:{"ballistic-asphalt":{source:{publication:"catalog-2038-1988",page:31}}},system:{personal:true,kind:"personalFlakJacket",cost:150,ge:3,wearMode:"carried",durability:{value:3,max:3}}};
// Compendium p. 80: antipersonnel rounds for pistols, the carbine and the rifle. Five times the price of a round,
// double damage to a person on foot and normal damage to everything else (module/rules/personal-rounds.mjs).
for(const key of ANTIPERSONNEL_HAND_WEAPONS) {
  const preset=structuredClone(PERSONAL_PRESETS[key]);
  preset.name=`${preset.name}, antipersonnel rounds`;
  preset.flags["ballistic-asphalt"]={source:{publication:"compendium-2e-1990",page:80},ammunition:{variant:"antipersonnel",weapon:key}};
  preset.system.ammoCost*=5;preset.system.antipersonnel=true;
  PERSONAL_PRESETS[antipersonnelProfile(key)]=preset;
}
for(const [key,preset] of Object.entries(PERSONAL_PRESETS))preset.system.personalProfile=key;
