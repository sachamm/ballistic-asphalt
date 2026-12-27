// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 49: optional alternate weight-based
// encumbrance system alongside Classic GE. Pure deterministic rules only.
import {choice,finite} from "./validation.mjs";
import {bodybuildingBenefits} from "./compendium-skills.mjs";
import {baseProfile} from "./personal-rounds.mjs";

export const WEIGHT_ENCUMBRANCE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:49});
export const MAX_CARRY_WEIGHT_LBS=200;
export const HOLSTER_MAX=6;
export const SLING_MAX=2;
export const HOLSTER_WEIGHT_LBS=0.25;
export const SLING_WEIGHT_LBS=0.25;
export const BACKPACK_WEIGHT_LIMIT_LBS=20;
export const VEST_WEIGHT_LIMIT_LBS=10;
export const BACKPACK_CARGO_SPACES=0.5;

// Exact Compendium p. 49 item weights (pounds) and carry classes by personalProfile / kind.
export const PRINTED_WEIGHT_TABLE=Object.freeze({
  // No-handed items
  armoredVest:{weight:5,hands:"noHanded"},
  vest:{weight:5,hands:"noHanded"},
  blendedArmor:{weight:5,hands:"noHanded"},
  blendedImprovedArmor:{weight:10,hands:"noHanded"},
  bodyArmor:{weight:10,hands:"noHanded"},
  fireSuit:{weight:3,hands:"noHanded"},
  gasMask:{weight:3,hands:"noHanded"},
  gasMaskPaintProof:{weight:3,hands:"noHanded"},
  nightMask:{weight:3,hands:"noHanded"},
  nightMaskPaintProof:{weight:3,hands:"noHanded"},
  nightGoggles:{weight:1,hands:"noHanded"},
  irGoggles:{weight:1,hands:"noHanded"},
  tintedGoggles:{weight:1,hands:"noHanded"},
  mirroredGoggles:{weight:1,hands:"noHanded"},
  improvedArmor:{weight:25,hands:"noHanded"},
  improvedArmorPaintProof:{weight:25,hands:"noHanded"},
  impactArmor:{weight:25,hands:"noHanded"},
  flakJacket:{weight:10,hands:"noHanded"},
  lifeJacket:{weight:4,hands:"noHanded"},
  divingGear:{weight:60,hands:"noHanded"},
  armoredDivingGear:{weight:60,hands:"noHanded"},
  swimFins:{weight:4,hands:"noHanded"},
  underRifleGrenadeLauncher:{weight:8,hands:"noHanded"},
  underRifleGyroslugger:{weight:8,hands:"noHanded"},
  helmetCamera:{weight:3,hands:"noHanded"},
  detonator:{weight:0,hands:"noHanded"},
  radioDetonator:{weight:0,hands:"noHanded"},
  ignitionTransmitter:{weight:0.5,hands:"oneHanded"},
  radioSender:{weight:1,hands:"oneHanded"},
  radio:{weight:1,hands:"oneHanded"},

  // One-handed items
  blade:{weight:0.5,hands:"oneHanded"},
  knife:{weight:0.5,hands:"oneHanded"},
  derringer:{weight:0.5,hands:"oneHanded"},
  gaussPistol:{weight:2,hands:"oneHanded"},
  flareLauncher:{weight:6,hands:"oneHanded"},
  heavyPistol:{weight:3,hands:"oneHanded"},
  limpetMine:{weight:2,hands:"oneHanded"},
  thermiteLimpetMine:{weight:2,hands:"oneHanded"},
  heavyLimpetMine:{weight:2,hands:"oneHanded"},
  limpetBeacon:{weight:2,hands:"oneHanded"},
  machinePistol:{weight:5,hands:"oneHanded"},
  miniTools:{weight:0.5,hands:"oneHanded"},
  lightPistol:{weight:1,hands:"oneHanded"},
  plastique:{weight:5,hands:"oneHanded"},
  shapedPlastique:{weight:5,hands:"oneHanded"},
  plunger:{weight:1,hands:"oneHanded"},
  contactWire:{weight:1,hands:"oneHanded"},
  portableSearchlight:{weight:4,hands:"oneHanded"},
  riotShield:{weight:25,hands:"oneHanded"},
  compendiumSword:{weight:3,hands:"oneHanded"},
  sword:{weight:3,hands:"oneHanded"},
  hatchet:{weight:2,hands:"oneHanded"},
  machete:{weight:3,hands:"oneHanded"},
  carriedMines:{weight:5,hands:"oneHanded"},
  carriedSpikes:{weight:5,hands:"oneHanded"},

  // Two-handed items
  assaultRifle:{weight:12,hands:"twoHanded"},
  antiVehicleRifle:{weight:25,hands:"twoHanded"},
  bazooka:{weight:20,hands:"twoHanded"},
  gyroslugger2:{weight:18,hands:"twoHanded"},
  doubleShotgun:{weight:12,hands:"twoHanded"},
  gaussRifle:{weight:9,hands:"twoHanded"},
  grenadeLauncher:{weight:11,hands:"twoHanded"},
  gyroslugger1:{weight:14,hands:"twoHanded"},
  heavyAntiVehicleRifle:{weight:30,hands:"twoHanded"},
  lightAntiTank:{weight:20,hands:"twoHanded"},
  beamTube:{weight:25,hands:"twoHanded"},
  laserRifle:{weight:10,hands:"twoHanded"},
  lightBeamTube:{weight:18,hands:"twoHanded"},
  portableRocketLauncher:{weight:35,hands:"twoHanded"},
  portableMicroLauncher:{weight:30,hands:"twoHanded"},
  medikit:{weight:50,hands:"twoHanded"},
  portableFlamethrower:{weight:50,hands:"twoHanded"},
  portableCamera:{weight:8,hands:"twoHanded"},
  portableExtinguisher:{weight:20,hands:"twoHanded"},
  rifle:{weight:10,hands:"twoHanded"},
  shotgun:{weight:8,hands:"twoHanded"},
  smg:{weight:9,hands:"twoHanded"},
  speargun:{weight:5,hands:"twoHanded"},
  antiAircraftMissile:{weight:30,hands:"twoHanded"},
  tools:{weight:40,hands:"twoHanded"},
  compactAntiTank:{weight:10,hands:"twoHanded"},

  // Backpack items
  backpack:{weight:5,hands:"backpack"},
  fieldRadio:{weight:15,hands:"backpack"},
  portableMedikit:{weight:25,hands:"backpack"},
  powerPack:{weight:30,hands:"backpack"}
});

const PISTOL_PROFILES=new Set(["lightPistol","heavyPistol","machinePistol","gaussPistol"]);
const AMMO_KINDS=new Set(["personalGrenade","personalClip","personalShell","personalGyroShell"]);

function itemQuantity(item) {
  const raw=Number(item?.system?.quantity??1);
  return Number.isFinite(raw)&&raw>0?Math.trunc(raw):0;
}

export function itemCarryClass(item) {
  const data=item?.system??{};
  if(data.kind==="personalBackpack"||data.kind==="personalPortableMedikit"||data.kind==="personalFieldRadio"||data.kind==="personalPowerPack")return "backpack";
  if(AMMO_KINDS.has(data.kind))return "oneHanded";
  if(data.kind==="tripodWeapon"||data.kind==="tripodMagazine"||data.kind==="tripodBattery")return data.kind==="tripodBattery"&&data.wearMode==="worn"?"backpack":"twoHanded";
  const profile=baseProfile(data.personalProfile??"");
  if(Object.hasOwn(PRINTED_WEIGHT_TABLE,data.personalProfile))return PRINTED_WEIGHT_TABLE[data.personalProfile].hands;
  if(Object.hasOwn(PRINTED_WEIGHT_TABLE,profile))return PRINTED_WEIGHT_TABLE[profile].hands;
  if(data.kind==="personalArmor"||data.kind==="personalFireSuit"||data.kind==="personalVision"||data.kind==="personalVest"||data.kind==="personalFlakJacket")return "noHanded";
  return (data.ge??0)>=2?"twoHanded":"oneHanded";
}

export function itemWeightLbs(item) {
  const data=item?.system??{};
  const qty=itemQuantity(item);
  if(qty===0)return 0;
  const profile=data.personalProfile??"",base=baseProfile(profile);
  let unit=0;

  if(data.kind==="personalGrenade") {
    unit=1;
  } else if(data.kind==="personalClip") {
    const weaponWeight=PRINTED_WEIGHT_TABLE[base]?.weight??5;
    unit=weaponWeight*(data.clipType==="extended"?0.3:0.2);
  } else if(data.kind==="personalShell"||data.kind==="personalGyroShell") {
    unit=base==="bazooka"?2:data.kind==="personalGyroShell"||base==="gyroslugger1"||base==="gyroslugger2"?1:0.5;
  } else if(data.kind==="personalPlastique") {
    const quarters=data.plastiqueState?.quarters??4;
    unit=5*(quarters/4);
  } else if(data.kind==="tripodWeapon") {
    const totalMountedWeight=Number.isFinite(data.weight)&&data.weight>0?data.weight:0;
    const shieldLbs=(data.tripodShield?.max??0)*4;
    const weaponOnlyWeight=Math.max(0,totalMountedWeight-shieldLbs);
    unit=25+weaponOnlyWeight*0.5+shieldLbs;
  } else if(data.kind==="tripodMagazine") {
    unit=Number.isFinite(data.weight)&&data.weight>0?data.weight:(data.ge??0)*2;
  } else if(Object.hasOwn(PRINTED_WEIGHT_TABLE,profile)) {
    unit=PRINTED_WEIGHT_TABLE[profile].weight;
  } else if(Object.hasOwn(PRINTED_WEIGHT_TABLE,base)) {
    unit=PRINTED_WEIGHT_TABLE[base].weight;
  } else if(Number.isFinite(data.weight)&&data.weight>0) {
    unit=data.weight;
  } else {
    unit=(data.ge??0)*2;
  }

  // Compendium p. 49 add-ons:
  if(data.kind!=="tripodMagazine"&&(data.kind==="personalGrenadeLauncher"||base==="grenadeLauncher")) {
    const rawLoaded=Number(data.ammunition?.value??0);
    if(Number.isFinite(rawLoaded)&&rawLoaded>0)unit+=Math.trunc(rawLoaded);
  }
  if(data.armorSpikes)unit+=1;
  if(data.laserScope)unit+=1;
  if(data.silencer)unit+=0.5;
  if(data.foldingStock) {
    unit+=PISTOL_PROFILES.has(base)?3:-3;
    if(unit<0)unit=0;
  }
  return Math.round(unit*qty*1000)/1000;
}

// Compendium p. 49 speed penalties, shifted by Bodybuilding lifting capacity (p. 40).
export function weightSpeedPenalty(totalWeightLbs,{bodybuildingLevel=-1}={}) {
  finite(totalWeightLbs,"Carried weight",{min:0});
  const extraCarryLbs=bodybuildingBenefits(bodybuildingLevel).extraCarryLbs;
  const effectiveWeightLbs=Math.max(0,Math.round((totalWeightLbs-extraCarryLbs)*1000)/1000);
  if(effectiveWeightLbs>MAX_CARRY_WEIGHT_LBS) {
    return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:4,penaltyMph:10,restEveryOtherTurn:true,overLimit:true};
  }
  if(effectiveWeightLbs>120) {
    return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:4,penaltyMph:10,restEveryOtherTurn:true,overLimit:false};
  }
  if(effectiveWeightLbs>60) {
    return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:3,penaltyMph:7.5,restEveryOtherTurn:false,overLimit:false};
  }
  if(effectiveWeightLbs>40) {
    return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:2,penaltyMph:5,restEveryOtherTurn:false,overLimit:false};
  }
  if(effectiveWeightLbs>20) {
    return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:1,penaltyMph:2.5,restEveryOtherTurn:false,overLimit:false};
  }
  return {totalWeightLbs,extraCarryLbs,effectiveWeightLbs,penaltySquares:0,penaltyMph:0,restEveryOtherTurn:false,overLimit:false};
}

function containerWeightRefusal(container,lbs,limit) {
  return lbs>limit+1e-6?`${container.name} holds ${lbs} lb, exceeding its ${limit}-lb limit.`:null;
}
function containerBulkRefusal(container,item) {
  return ["oneHanded","noHanded"].includes(itemCarryClass(item))?null:`${item.name} is too bulky for ${container.name} (one- or no-handed items only).`;
}

// The carried load excludes laid-down packs. Check their additions separately
// so an overweight pack can still be unloaded.
export function validateBackpackAddition({pack,item,proposed}) {
  const lbs=proposed.filter(entry=>entry.system.storedIn===pack.id).reduce((sum,entry)=>sum+itemWeightLbs(entry),0);
  const refusal=containerWeightRefusal(pack,lbs,BACKPACK_WEIGHT_LIMIT_LBS)??containerBulkRefusal(pack,item);
  if(refusal)throw new Error(refusal);
}

export function evaluateWeightLoadout(items=[],{bodybuildingLevel=-1,holsters=0,slings=0,driving=false,onCycle=false}={}) {
  finite(holsters,"Holsters",{min:0,max:HOLSTER_MAX,integer:true});
  finite(slings,"Slings",{min:0,max:SLING_MAX,integer:true});
  const uncarriedContainers=new Set(
    items.filter(item=>item?.system?.personal&&(item.system.dropped||item.system.wearMode==="laidDown")).map(item=>item.id)
  );
  const personal=items.filter(item=>{
    if(!item?.system?.personal||item.system.dropped||item.system.wearMode==="laidDown")return false;
    if(item.system.storedIn&&uncarriedContainers.has(item.system.storedIn))return false;
    return true;
  });
  let totalWeight=holsters*HOLSTER_WEIGHT_LBS+slings*SLING_WEIGHT_LBS;
  let wornBackpacks=0,readyOneHanded=0,readyTwoHanded=0;
  const containerWeights=new Map();

  for(const item of personal) {
    const qty=itemQuantity(item);
    if(qty===0)continue;
    const lbs=itemWeightLbs(item);
    totalWeight+=lbs;
    if(item.system.storedIn) {
      containerWeights.set(item.system.storedIn,(containerWeights.get(item.system.storedIn)??0)+lbs);
      continue;
    }
    if(item.system.attachedTo)continue;
    if(AMMO_KINDS.has(item.system.kind))continue;
    const carry=itemCarryClass(item);
    if(carry==="backpack") {
      if(item.system.wearMode==="worn"||item.system.kind==="personalPowerPack")wornBackpacks+=qty;
      else readyTwoHanded+=qty;
    } else if(carry==="twoHanded") {
      readyTwoHanded+=qty;
    } else if(carry==="oneHanded") {
      readyOneHanded+=qty;
    }
  }
  totalWeight=Math.round(totalWeight*1000)/1000;

  const issues=[];
  const drivingBackpack=Boolean(driving&&!onCycle&&wornBackpacks>0);
  if(wornBackpacks>1)issues.push("Only one backpack item may be worn at a time.");
  if(drivingBackpack)issues.push("Backpacks cannot be worn while driving (except on a motorcycle).");

  // Holsters hold one-handed items; slings hold two-handed items. Ready hands hold 1 two-handed OR 2 one-handed.
  const handOne=Math.max(0,readyOneHanded-holsters);
  const handTwo=Math.max(0,readyTwoHanded-slings);
  const handOverflow=handTwo>1||(handTwo===1&&handOne>0)||handOne>2;
  if(handOverflow) {
    issues.push("Ready hands can hold at most one two-handed item or two one-handed items (use holsters, slings, vest, or backpack for extras).");
  }

  const containerOverWeights={};
  const bulkyStored=[];
  for(const [containerId,lbs] of containerWeights.entries()) {
    const container=personal.find(item=>item.id===containerId);
    if(!container)continue;
    const limit=container.system.kind==="personalBackpack"?BACKPACK_WEIGHT_LIMIT_LBS:container.system.kind==="personalVest"?VEST_WEIGHT_LIMIT_LBS:Infinity;
    const msg=containerWeightRefusal(container,lbs,limit);
    if(msg) {
      issues.push(msg);
      containerOverWeights[containerId]={lbs,limit,msg};
    }
    for(const held of personal.filter(item=>item.system.storedIn===containerId)) {
      const msg=containerBulkRefusal(container,held);
      if(msg) {
        issues.push(msg);
        bulkyStored.push({key:`${containerId}:${held.id??held.name}`,msg});
      }
    }
  }

  const penalty=weightSpeedPenalty(totalWeight,{bodybuildingLevel});
  if(penalty.overLimit)issues.push(`Carried load (${totalWeight} lb) exceeds the solo ${MAX_CARRY_WEIGHT_LBS+penalty.extraCarryLbs}-lb maximum.`);

  return {
    ...penalty,
    holsters,
    slings,
    wornBackpacks,
    readyOneHanded,
    readyTwoHanded,
    drivingBackpack,
    handOverflow,
    containerOverWeights,
    bulkyStored,
    valid:issues.length===0,
    issues
  };
}

export function weightLoadoutAdditionRefusal(beforeItems=[],afterItems=[],options={}) {
  const after=evaluateWeightLoadout(afterItems,options);
  if(after.valid)return null;
  const before=evaluateWeightLoadout(beforeItems,options);
  if(after.overLimit&&(!before.overLimit||after.totalWeightLbs>before.totalWeightLbs+1e-6)) {
    return after.issues.find(msg=>msg.includes("exceeds the solo"))??after.issues[0];
  }
  if(after.wornBackpacks>1&&after.wornBackpacks>before.wornBackpacks) {
    return "Only one backpack item may be worn at a time.";
  }
  if(after.drivingBackpack&&(!before.drivingBackpack||after.wornBackpacks>before.wornBackpacks)) {
    return "Backpacks cannot be worn while driving (except on a motorcycle).";
  }
  if(after.handOverflow&&(!before.handOverflow||after.readyOneHanded>before.readyOneHanded||after.readyTwoHanded>before.readyTwoHanded)) {
    return "Ready hands can hold at most one two-handed item or two one-handed items (use holsters, slings, vest, or backpack for extras).";
  }
  for(const [cid,info] of Object.entries(after.containerOverWeights)) {
    const prev=before.containerOverWeights[cid];
    if(!prev||info.lbs>prev.lbs+1e-6)return info.msg;
  }
  const priorBulky=new Set(before.bulkyStored.map(entry=>entry.key));
  const addedBulky=after.bulkyStored.find(entry=>!priorBulky.has(entry.key));
  if(addedBulky)return addedBulky.msg;
  return null;
}

export function normalizeEncumbranceMode(mode) {
  return choice(mode??"ge",["ge","weight"],"encumbrance mode");
}
