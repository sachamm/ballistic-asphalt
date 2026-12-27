// SPDX-License-Identifier: GPL-3.0-only
// Pure zero-Foundry catalogue category classifier and variant-folding keys for
// Vehicle Mode (528 active INSTALLABLE_PRESETS) and Driver Mode (136 PERSONAL_PRESETS).
import {DROPPED_KINDS} from "../../rules/equipment.mjs";
import {presetAllowed,withdrawalOf} from "../../rules/publications.mjs";
import {craftRefusal} from "../../rules/craft-equipment.mjs";

export const VEHICLE_CATALOG_TABS=Object.freeze([
  Object.freeze({id:"all",label:"All"}),
  Object.freeze({id:"direct-weapons",label:"Direct Weapons"}),
  Object.freeze({id:"rockets-missiles",label:"Rockets & Missiles"}),
  Object.freeze({id:"energy-flame",label:"Energy & Flame"}),
  Object.freeze({id:"dropped-hazards",label:"Dropped & Hazards"}),
  Object.freeze({id:"turrets-mounts",label:"Turrets & Mounts"}),
  Object.freeze({id:"defense-hull",label:"Defense & Hull"}),
  Object.freeze({id:"electronics-crew",label:"Electronics & Crew"}),
  Object.freeze({id:"power-drive-craft",label:"Power, Drive & Craft"})
]);

export const DRIVER_CATALOG_TABS=Object.freeze([
  Object.freeze({id:"all",label:"All"}),
  Object.freeze({id:"hand-weapons",label:"Hand Weapons"}),
  Object.freeze({id:"grenades-explosives",label:"Grenades & Explosives"}),
  Object.freeze({id:"tripods-heavy",label:"Tripods & Heavy"}),
  Object.freeze({id:"armor-protection",label:"Armor & Protection"}),
  Object.freeze({id:"carrying-kits",label:"Carrying & Kits"}),
  Object.freeze({id:"vision-electronics",label:"Vision & Electronics"}),
  Object.freeze({id:"aquatic-escape",label:"Aquatic & Escape"}),
  Object.freeze({id:"melee-gear",label:"Melee & Gear"})
]);

const TAB_LABEL=Object.freeze(Object.fromEntries([...VEHICLE_CATALOG_TABS,...DRIVER_CATALOG_TABS].map(tab=>[tab.id,tab.label])));
const DROPPED_SET=new Set(DROPPED_KINDS);
const DIRECT_WEAPON_KINDS=new Set(["projectile","projectedSpikes","grenadeLauncher"]);
const ROCKET_ORDNANCE_KINDS=new Set(["sam","torpedo","bomb","clusterBomb"]);
const ENERGY_FLAME_KINDS=new Set(["laser","flame"]);
const TURRET_MOUNT_KINDS=new Set(["turret","fakeTurret","fakeWeapon","sponson","articulatedMount","ringMount","bombRack","bombBay"]);
const DEFENSE_HULL_KINDS=new Set([
  "rollCage","wheelguard","guardActuator","extinguisher","ramplate","decoyRamplate","bumperSpikes",
  "bodyBlades","fakeBlades","brushcutter","cycleBlades","radarCoat","paintWindshield","tintedWindows",
  "stealthCar","stealthCycle","surgeProtector","spoiler","airdam","cargoDoor","convertibleTop","sunroof",
  "crewSeal","airBottle","cargoRack","jettisonJoining","rammingBomb","radioBomb"
]);
const ELECTRONICS_CREW_KINDS=new Set([
  "safetySeat","ejectionSeat","hangGlider","bunk","bodyFreezer","carriedGear","portableShopCase",
  "searchlight","aimingComputer","singleComputer","neuralAim","vehicleComputer","weaponLink","smartLink",
  "damageSensor","deadmanSwitch","bumperTrigger","earthStation","navigationUnit","mapCard","ignitionReceiver",
  "guidanceReceiver","guidanceSender","radarLink","gunnerResponse","autopilot","autopilotSoftware","irSight",
  "radar","longRadar","antiTheft","laserWeb","radarJammer","radioBlocker","radarDetector","atad",
  "secondDriver","iff","computerGunner","weaponTimer","gunnerSoftware","hazardDetector","laserCodec",
  "laserReceiver","communicationsCenter"
]);
const POWER_DRIVE_CRAFT_KINDS=new Set([
  "brakeControl","activeSuspension","dragChute","fireproofChute","solarPanel","rocketBooster",
  "electricLaserBattery","overdrive","capacitor","heavyTransmission","heavyShocks","heavyBrakes",
  "tireChains","lightTireChains","reservePlant","fuelTank","bilgePump","depthFinder","lifeRaft",
  "oars","seaAnchor","sonar","amphibiousMod","skidStretcher","winch","vehicularParachute","diverSled"
]);

const PERSONAL_GRENADE_KINDS=new Set([
  "personalGrenade","personalLimpetMine","personalLimpetBeacon","personalPlastique","personalDetonator",
  "radioSender","radioDetonator","personalPlunger","personalContactWire","personalCarriedMines","personalCarriedSpikes"
]);
const PERSONAL_TRIPOD_KINDS=new Set(["tripodWeapon","tripodBattery","tripodMagazine"]);
const PERSONAL_ARMOR_KINDS=new Set(["personalArmor","personalFireSuit","personalRiotShield","personalFlakJacket"]);
const PERSONAL_CARRYING_KINDS=new Set([
  "personalBackpack","personalVest","personalMedikit","personalPortableMedikit","personalTools",
  "personalMiniTools","personalExtinguisher","personalPowerPack"
]);
const PERSONAL_VISION_KINDS=new Set([
  "personalVision","personalDetector","ignitionTransmitter","personalRadio","personalFieldRadio",
  "personalCamera","personalSearchlight"
]);
const PERSONAL_AQUATIC_KINDS=new Set([
  "personalLifeJacket","personalDivingGear","diverSled","personalSwimFins","personalHangGlider","personalShell"
]);
const HEAVY_PERSONAL_NAMES=/\b(?:anti-tank|bazooka|rocket launcher|micro-missile|anti-aircraft|flamethrower|laser tube)\b/i;

export function catalogTabsFor(targetType="vehicle") {
  return targetType==="driver"?DRIVER_CATALOG_TABS:VEHICLE_CATALOG_TABS;
}

function vehicleTabId(preset) {
  const {type,system={}}=preset;
  const kind=system.kind??"";
  if(type==="weapon") {
    if(ROCKET_ORDNANCE_KINDS.has(kind)||system.repairClass==="rocket"||system.rocketPod===true)return "rockets-missiles";
    if(ENERGY_FLAME_KINDS.has(kind))return "energy-flame";
    if(DROPPED_SET.has(kind))return "dropped-hazards";
    if(DIRECT_WEAPON_KINDS.has(kind))return "direct-weapons";
    return null;
  }
  if(type==="component") {
    if(TURRET_MOUNT_KINDS.has(kind))return "turrets-mounts";
    if(DEFENSE_HULL_KINDS.has(kind))return "defense-hull";
    if(ELECTRONICS_CREW_KINDS.has(kind))return "electronics-crew";
    if(POWER_DRIVE_CRAFT_KINDS.has(kind))return "power-drive-craft";
  }
  return null;
}

function driverTabId(preset) {
  const {type,system={},name=""}=preset;
  const kind=system.kind??"";
  if(PERSONAL_GRENADE_KINDS.has(kind))return "grenades-explosives";
  if(PERSONAL_TRIPOD_KINDS.has(kind))return "tripods-heavy";
  if(PERSONAL_ARMOR_KINDS.has(kind))return "armor-protection";
  if(PERSONAL_CARRYING_KINDS.has(kind))return "carrying-kits";
  if(PERSONAL_VISION_KINDS.has(kind))return "vision-electronics";
  if(PERSONAL_AQUATIC_KINDS.has(kind))return "aquatic-escape";
  if(type==="weapon"&&system.personalMelee===true)return "melee-gear";
  if(kind==="personalWeapon") {
    if(/\bspeargun\b/i.test(name))return "aquatic-escape";
    if(system.personalTripod===true||HEAVY_PERSONAL_NAMES.test(name))return "tripods-heavy";
    return "hand-weapons";
  }
  if(kind==="personalGrenadeLauncher"||kind==="personalGyroslugger")return "hand-weapons";
  return null;
}

const VARIANT_PATTERNS=[
  [/^(.+?)Magazine[123]$/,m=>m[1]],
  [/^(.+?)ProximityFuse$/,m=>m[1]],
  [/^(.+?)PaintProof$/,m=>m[1]],
  [/^pulseInfrared([A-Z].*)$/,m=>m[1][0].toLowerCase()+m[1].slice(1)],
  [/^(?:pulse|infrared|universal|remote|dual)([A-Z].*)$/,m=>m[1][0].toLowerCase()+m[1].slice(1)],
  [/^radarCoat.+$/,()=>"radarCoat"],
  [/^(?:secondPlant|cargoPlant).+$/,()=>"secondPlant"],
  [/^sponson[1-4]$/,()=>"sponson"],
  [/^(?:turret|popup|gunnerTurret|gunnerPopup|rocketPlatform)[1-4]$/,m=>m[0].replace(/[1-4]$/,"")],
  [/^(.+?)(?:ArmorPiercing|IncendiaryWarhead|Training|SmokeRocket|TearGasRocket|Antipersonnel|HollowPoint|AntiVehicular|HotSmoke|Neurotoxin|Flaming|Ice|Sand|Glow)$/,m=>m[1]]
];

function variantGroupKey(preset,key="") {
  const ammoBase=preset?.flags?.["ballistic-asphalt"]?.ammunition?.weapon;
  if(typeof ammoBase==="string"&&ammoBase)return ammoBase;
  if(typeof key==="string"&&key) {
    let base=key;
    for(const [pattern,extract] of VARIANT_PATTERNS) {
      const match=pattern.exec(base);
      if(match)base=extract(match);
    }
    return base;
  }
  const kind=preset?.system?.kind??"item";
  const stem=String(preset?.name??"").split(",")[0].trim().toLowerCase();
  return `${kind}:${stem}`;
}

export function classifyCatalogPreset(preset,{key="",targetType="vehicle",publications,vehicleBody}={}) {
  if(!preset||typeof preset!=="object"||Array.isArray(preset))return null;
  if(withdrawalOf(preset))return null;
  const tabId=targetType==="driver"?driverTabId(preset):vehicleTabId(preset);
  if(!tabId)return null;
  const kind=preset.system?.kind??"";
  const dedicatedCommand=kind==="reservePlant"?"secondPlant":kind==="fuelTank"?"fuelTank":null;
  const allowed=publications===undefined?true:presetAllowed(preset,publications);
  const craftReason=targetType==="vehicle"&&vehicleBody?craftRefusal(preset.system,{body:vehicleBody},publications):null;
  const spaces=Number.isFinite(Number(preset.system?.spaces))?Number(preset.system.spaces):0;
  return {
    tabId,
    tabLabel:TAB_LABEL[tabId],
    variantGroupKey:variantGroupKey(preset,key),
    dedicatedCommand,
    allowed,
    craftCompatible:!craftReason,
    craftReason:craftReason??"",
    spaces
  };
}

export function groupCatalogPresets(entries,options={}) {
  const groups=new Map();
  for(const [key,preset] of entries) {
    const info=classifyCatalogPreset(preset,{...options,key});
    if(!info)continue;
    const groupId=`${info.tabId}:${info.variantGroupKey}`;
    let group=groups.get(groupId);
    if(!group) {
      group={groupId,tabId:info.tabId,tabLabel:info.tabLabel,variantGroupKey:info.variantGroupKey,primaryKey:key,entries:[]};
      groups.set(groupId,group);
    }
    group.entries.push({key,preset,...info});
  }
  return [...groups.values()];
}
