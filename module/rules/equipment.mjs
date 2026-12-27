// SPDX-License-Identifier: GPL-3.0-only
import {windShellHandling} from "./wind-shell.mjs";
import {workingWheelguards,wheelguardProfile} from "./wheelguards.mjs";
import {slowTireChainsFitted,TIRE_CHAINS_HANDLING_LOSS} from "./tire-chains.mjs";
import {tireHandlingBonus} from "./conditions.mjs";
import {cycleSidecarLinkAllowed} from "./cycles-trikes.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {plantDrowned} from "./drowning.mjs";
import {gasEngineOf} from "./gasoline.mjs";
import {feedingPlant} from "./second-plant.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeAeroDifficulty,deluxeNeuralAimSharesInLink} from "./deluxe/construction-light.mjs";
const itemId=item=>item?.id??item?._id;
export const AIMING_KINDS=["aimingComputer","singleComputer","neuralAim","vehicleComputer"];
export const LINK_KINDS=["weaponLink","smartLink"];
export const isLinkKind=kind=>LINK_KINDS.includes(kind);
export const DROPPED_KINDS=["torpedoDecoy","mine","improvedMine","heavyMine","spikes","oil","burningOil","smoke","paint","ice","flameCloud","chaff","sand","foam","fakeDischarger"];
// The counter a dropped weapon lays, in inches along and across the vehicle's path: half an inch square for
// mines and spikes, 1 by 1/2 for the rest. A heavy-duty dispenser's is twice as long and twice as wide
// (Compendium 1990, p. 79).
export const HEAVY_FIELD_KINDS=Object.freeze(["smoke","paint","oil","burningOil","ice","flameCloud","chaff"]);
export function droppedFieldSize(data) {
  const length=["mine","improvedMine","heavyMine","spikes","foam"].includes(data.kind)?0.5:1,heavy=data.heavyField===true&&HEAVY_FIELD_KINDS.includes(data.kind);
  return {length:heavy?length*2:length,width:heavy?1:0.5};
}
// The road field a dropped weapon lays: its own kind, or a tear gas cloud from a
// smoke dispenser loaded with tear gas (Classic p. 33).
export const droppedFieldKind=data=>data.kind==="smoke"&&data.gasLoad===true?"irritant":data.kind;
export const AERO_KINDS=["spoiler","airdam"];
export const CYCLE_AERO_REFUSAL="Cycles cannot carry spoilers or air dams.";
// How many of each stabilizer are installed (not cargo).
export const aeroCounts=items=>Object.fromEntries(AERO_KINDS.map(kind=>[kind,items.map(item=>item.system??item).filter(data=>data.kind===kind&&data.location!=="cargo").reduce((total,data)=>total+(data.quantity??1),0)]));
export const CUTTER_RAMPLATE_REFUSAL="A brushcutter cannot be combined with a ram plate.";
// Whether a brushcutter and a real ramplate are both installed (not cargo).
export const cutterWithRamplate=items=>["brushcutter","ramplate"].every(kind=>items.some(item=>{const data=item.system??item;return data.kind===kind&&data.location!=="cargo";}));
// Real and decoy ram faces both follow the front armor (Classic pp. 57-58).
export const RAM_FACE_KINDS=["ramplate","decoyRamplate"];
// Classic p. 58: a fake ramplate cannot be told from the real thing without a
// close inspection. A viewer who may not inspect the vehicle (neither its owner
// nor the GM) sees every ram plate, real or fake, under the one plain name, so the
// Item's chosen name and kind do not give the decoy away.
export const CONCEALED_RAM_FACE_NAME="Ram plate";
export const canInspectEquipment=(vehicle,user)=>Boolean(user&&(user.isGM||vehicle?.testUserPermission?.(user,"OWNER")));
// Concealment concerns equipment on vehicles; other records show their Items as they are.
export const equipmentInspector=(actor,user)=>actor?.type!=="vehicle"||canInspectEquipment(actor,user);
export const concealedRamFace=(item,{inspector=false}={})=>!inspector&&RAM_FACE_KINDS.includes(item?.system?.kind);
export const equipmentDisplayName=(item,{inspector=false}={})=>concealedRamFace(item,{inspector})?CONCEALED_RAM_FACE_NAME:item?.name??"";
// An Item installed on (or carried by) a vehicle Actor is concealed from a viewer
// who cannot inspect that vehicle. Unowned world Items are not on any vehicle.
export const itemConcealedFrom=(item,user)=>item?.documentName==="Item"&&item.parent?.documentName==="Actor"&&item.parent.type==="vehicle"&&concealedRamFace(item,{inspector:canInspectEquipment(item.parent,user)});
// Bumper spikes sit at the front or rear only and follow that facing's armor (Classic p. 57).
export const BUMPER_SPIKE_FACINGS=["front","rear"];
// Cycle blades (p. 53) and car/trike body blades (p. 57) share the pass and roll rules.
export const BLADE_KINDS=["cycleBlades","bodyBlades"];
export const STATUS_KINDS=[...AIMING_KINDS,...LINK_KINDS,...AERO_KINDS,"personalWeapon","personalFireSuit","personalMiniTools","personalExtinguisher","personalBackpack","personalVest","personalVision","personalRadio","ignitionTransmitter","ignitionReceiver","personalGrenade","rollCage","safetySeat","ejectionSeat","brakeControl","heavyBrakes","heavyShocks","tireChains","lightTireChains","stealthCar","stealthCycle","overdrive","heavyTransmission","activeSuspension","laserReceiver","laserCodec","hazardDetector","extinguisher","turret","sponson","ramplate","decoyRamplate","bumperSpikes","radarCoat","brushcutter","wheelguard","wheelHub","weaponPod","guardActuator","jettisonJoining","cycleBlades","bodyBlades","fakeBlades","airBottle","fakeTurret","fakeWeapon"];
// A drowned power unit (Classic p. 24) is undamaged but gives no power, so it
// does not count as working.
export const installedWorking=(items,kind)=>items.some(item=>item.system.kind===kind&&item.system.location!=="cargo"&&item.system.durability.value>0&&!plantDrowned(item));
// Whether the parts that need a working power unit have one: the running plant, or an idle one set to feed them
// (Deluxe 1985 p. 30, second-plant.mjs).
export const electricWorking=items=>installedWorking(items,"plant")||feedingPlant(items)!==null;
// What powers beam weapons: the power unit, or on a combustion-engined vehicle a working beam battery (Compendium
// 1990 p. 83; issue #28). The battery is lost with the engine (dependentDestructions).
export const beamPowerWorking=items=>electricWorking(items)&&(!gasEngineOf(items)||installedWorking(items,"laserBattery"));
export const beamPowerRefusal=items=>gasEngineOf(items)&&installedWorking(items,"plant")?["Laser fire on a combustion-engined vehicle requires a working laser battery.","Repair or install a laser battery between encounters."]:["Laser fire requires an operational installed power unit.","Repair or install a power unit between encounters."];
// The supplied side is the adjudicated physical body facing, not a collision role.
export const ramplateAtContact=(items,side)=>side==="front"&&installedWorking(items.filter(item=>item.system.mount==="front"),"ramplate");
// A working front brush blade lets the vehicle mow down a small tree with no
// ill effects (Classic p. 57). Trees are not map features, so the caller states it.
export const brushcutterClearsSmallTree=items=>installedWorking(items.filter(item=>item.system.mount==="front"&&(!item.system.retractableBlade||item.system.turretRaised)),"brushcutter");
export const bumperSpikesAtContact=(items,side)=>BUMPER_SPIKE_FACINGS.includes(side)&&installedWorking(items.filter(item=>item.system.mount===side),"bumperSpikes");
// A facing has lost all its armor when neither plastic nor metal points remain.
export const armorLossFlags=armor=>({frontArmorLost:armor.front.value+armor.front.metal===0,rearArmorLost:armor.rear.value+armor.rear.metal===0});
export function equipmentHandling(items,conditions={},speed=0,design={body:"midsize"},{ruleset=CLASSIC_RULESET}={}) {
  const deluxe=isDeluxeRuleset(ruleset);
  const aeroBonus=deluxe?0:(Math.abs(speed)>60&&AERO_KINDS.some(kind=>installedWorking(items,kind))?1:0);
  const activeBonus=deluxe?0:(installedWorking(items,"activeSuspension")&&conditions.surface!=="offroad"?1:0);
  return windShellHandling(design,speed)+activeBonus+aeroBonus-(workingWheelguards(items).some(item=>!item.system.guardFake&&item.system.guardCorner&&wheelguardProfile(design,item.system.guardCorner).handlingPenalty)?1:0)-chainsHandling(items,conditions,design);
}
// Tire chains (Catalog from Hell p. 89): one class lower, and no bonus from radial tires or racing slicks. Open
// country has already taken that bonus back (terrainHandling), so it is not taken twice.
export function chainsHandling(items,conditions={},design={body:"midsize"}) {
  if(!slowTireChainsFitted(items))return 0;
  return TIRE_CHAINS_HANDLING_LOSS+(conditions.surface==="offroad"?0:tireHandlingBonus(design));
}
export function aerodynamicDifficulty(items,speed,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeAeroDifficulty({spoiler:installedWorking(items,"spoiler"),airdam:installedWorking(items,"airdam"),speed});
  return Math.abs(speed)>=60&&AERO_KINDS.every(kind=>installedWorking(items,kind))?-1:0;
}

export function aerodynamicDamage(items,{side,amount,armorLost,metalArmor}) {
  if(!["front","rear"].includes(side))return [];
  return items.filter(item=>item.system.kind===(side==="front"?"airdam":side==="rear"?"spoiler":"")&&item.system.location!=="cargo"&&item.system.durability.value>0).map(item=>{
    const cumulative=(item.system.impactDamage??0)+amount;
    const lost=metalArmor&&!item.system.aeroMetal?cumulative>=30:armorLost;
    return {_id:itemId(item),"system.impactDamage":cumulative,...(lost?{"system.durability.value":0}:{})};
  });
}

export function protectedInterior(amount,{cage=false,cause=""}={}) {
  return cage?(cause==="roll"?0:cause==="ram"?Math.ceil(amount/2):amount):amount;
}

export function protectedCrew(items,personId) {
  return items.some(item=>item.system.kind==="safetySeat"&&item.system.location!=="cargo"&&!item.system.onSidecar&&item.system.durability.value>0&&item.system.assignedCrew===personId&&item.system.seatHarness===true);
}
export const crewPosition=member=>member?.role==="driver"?"driver":member?.role==="gunner"?`gunner:${member.actorId}`:"";

export function weaponType(data) {
  return JSON.stringify([data.kind,data.damage,data.toHit,data.cost??0,data.weight??0,data.spaces??0,data.ammunition?.max??0,data.ammoCost??0,data.ammoWeight??0,data.energyCost??0,data.maxRange??1000,Boolean(data.infrared),Boolean(data.rocketPod),...(data.variablePod?["variablePod"]:[]),Boolean(data.disposable),...(data.mineTrigger&&data.mineTrigger!=="contact"?[data.mineTrigger]:[]),...(data.gasLoad?["tearGas"]:[]),...(data.fieldLoad?[data.fieldLoad]:[]),...(data.heavyField?["heavyField"]:[]),...(data.burstCloud?["distance:"+data.burstCloud]:[]),...(data.smokeLine?[`smokeLine${data.smokeLine}`]:[]),...(data.lineKind?[`line:${data.lineKind}`]:[]),...(data.discharger?["discharger"]:[]),...(data.flare?["flare"]:[]),...(data.halfBurst?["halfBurst"]:[]),...(data.shotDraw?[`draw:${data.shotDraw}`]:[]),...(data.plantShort?["plantShort"]:[]),...(data.areaLight?["areaLight"]:[]),...(data.groundField?[`ground:${data.groundField}`]:[]),...(data.fieldGun?[`fieldGun:${data.fieldGun}`]:[]),...(data.thrownField?[`thrown:${data.thrownField}`]:[]),...(data.foamSize?[`foam:${data.foamSize}`]:[]),...(data.burstCharge?[`charge:${data.burstCharge}`]:[]),...(data.proximityFuse?["proximityFuse"]:[]),...(data.heavyRotary?["heavyRotary"]:[]),...(data.autoGrenadeLauncher?["autoGrenadeLauncher"]:[])]);
}

// The place a weapon is mounted. A sidecar has its own front, rear and side
// mounts (Classic p. 53), distinct from the cycle's.
export const weaponPosition=data=>`${data.onSidecar?"sidecar ":""}${data.mount??""}`;
// The position a type-limited aid was set to at installation (p. 58). One saved
// before sidecar positions were told apart holds a bare mount; the weapon it was
// set up with, while still aboard, says whether that was on the sidecar.
export function aidPosition(items,data) {
  const saved=data.aimingMount??"",chosen=data.assignedWeapon&&items.find(item=>itemId(item)===data.assignedWeapon);
  return chosen&&chosen.system.onSidecar&&!saved.startsWith("sidecar ")?`sidecar ${saved}`:saved;
}

// `shared`: only what the weapon passes on to a linked volley, which leaves out the neural interface in Classic
// (in Deluxe 1985, a neural weapon link shares its aiming bonus across the linked set).
export function aimingBonus({items,crew,personId,weapon,legacy=0,automatic=false,shared=false,ruleset=CLASSIC_RULESET}) {
  if(automatic||DROPPED_KINDS.includes(weapon?.system?.kind))return 0;
  const deluxe=isDeluxeRuleset(ruleset);
  const aids=items.filter(item=>AIMING_KINDS.includes(item.system.kind)&&item.system.location!=="cargo");
  // Retain explicitly saved pre-assignment overrides on older vehicles until
  // installed aiming hardware becomes authoritative for that vehicle.
  if(!aids.length)return legacy;
  const position=crewPosition(crew.find(member=>member.actorId===personId));
  if(!position)return 0;
  const powered=electricWorking(items);
  return Math.max(0,...aids.filter(item=>{
    const data=item.system;
    if(data.durability.value<=0||data.aimingPosition!==position||(data.requiresPlant&&!powered))return false;
    if(data.kind==="singleComputer"&&(data.assignedCrew!==personId||data.aimingWeaponType!==weaponType(weapon.system)||aidPosition(items,data)!==weaponPosition(weapon.system)))return false;
    if(data.kind==="neuralAim"&&((shared&&!(deluxe&&deluxeNeuralAimSharesInLink(data.kind)))||data.assignedCrew!==personId||data.assignedWeapon!==itemId(weapon)))return false;
    return true;
  }).map(item=>item.system.capacity));
}

// Each aimed weapon's bonus in a linked volley. Classic p. 33: aimed weapons share the best targeting computer among
// them. The neural interface's bonus is its own weapon's alone (Sacha, 2026-12-25). Bonuses never stack.
export function volleyAimingBonuses({weapons,aimed,...rest}) {
  const best=aimed.length>1?Math.max(0,...aimed.map(weapon=>aimingBonus({...rest,weapon,shared:true}))):0;
  return new Map(weapons.map(weapon=>[itemId(weapon),Math.max(best,aimingBonus({...rest,weapon}))]));
}

export function planAimingAssignment(items,crew,{itemId:aidId,person,weaponId}={}) {
  const aid=items.find(item=>itemId(item)===aidId);
  if(!aid||aid.type!=="component"||!AIMING_KINDS.includes(aid.system.kind)||aid.system.location==="cargo")throw new Error("Choose installed aiming hardware.");
  const member=(crew??[]).find(entry=>entry.actorId===person),position=crewPosition(member);
  if(!position)throw new Error("Choose an assigned driver or gunner.");
  const weaponSpecific=["singleComputer","neuralAim"].includes(aid.system.kind);
  if(!weaponSpecific)return {aid,member,position,weapon:null,update:{"system.aimingPosition":position,"system.assignedCrew":member.actorId,"system.assignedWeapon":"","system.aimingWeaponType":"","system.aimingMount":""}};
  const weapon=items.find(item=>itemId(item)===weaponId);
  if(!weapon||weapon.type!=="weapon"||weapon.system.location==="cargo")throw new Error("Choose an installed weapon for this aiming aid.");
  if(DROPPED_KINDS.includes(weapon.system.kind))throw new Error("Dropped weapons cannot use an aiming aid.");
  return {aid,member,position,weapon,update:{"system.aimingPosition":position,"system.assignedCrew":member.actorId,"system.assignedWeapon":itemId(weapon),"system.aimingWeaponType":weaponType(weapon.system),"system.aimingMount":weaponPosition(weapon.system)}};
}

export function planSeatAssignment(items,crew,design,{itemId:seatId,person,harness}={}) {
  const seat=items.find(item=>itemId(item)===seatId);
  if(!seat||seat.type!=="component"||seat.system.kind!=="safetySeat"||seat.system.location==="cargo")throw new Error("Choose an installed safety seat.");
  if(vehicleFamily(design?.body??"midsize")==="cycle")throw new Error("Cycles cannot carry safety seats.");
  if(seat.system.onSidecar)throw new Error("Sidecars cannot carry safety seats.");
  if(!(crew??[]).some(member=>member.actorId===person))throw new Error("Choose a crew member assigned to this vehicle.");
  if(typeof harness!=="boolean")throw new Error("Choose whether the harness is engaged.");
  if(items.some(item=>itemId(item)!==itemId(seat)&&item.system.kind==="safetySeat"&&item.system.location!=="cargo"&&item.system.assignedCrew===person))throw new Error("This occupant already has an assigned safety seat.");
  return {seat,update:{"system.assignedCrew":person,"system.seatHarness":harness}};
}

// A power plant, running or idle (second-plant.mjs).
const PLANT_KINDS=["plant","reservePlant"];
// The working parts lost because every fitted power plant is destroyed (a surge protector saves them: surge-protector.mjs).
export function plantDependentLosses(items) {
  const installed=items.filter(item=>item.system.location!=="cargo"),plants=installed.filter(item=>PLANT_KINDS.includes(item.system.kind));
  if(!plants.length||!plants.every(item=>item.system.durability.value<=0))return [];
  return installed.filter(item=>item.system.durability.value>0&&(item.system.requiresPlant||item.system.kind==="extinguisher"||item.system.kind==="laserBattery")).map(item=>itemId(item));
}
// The working parts lost because their armor facing is gone: ram faces and a brush blade with the front armor, bumper
// spikes with the armor at their end. No surge protector saves these, and one it saved earlier (0 DP, DP kept in
// `surgeHeld`) is lost with its facing too.
export function facingDependentLosses(items,{frontArmorLost=false,rearArmorLost=false}={}) {
  const spikesLost=item=>item.system.kind==="bumperSpikes"&&((frontArmorLost&&item.system.mount==="front")||(rearArmorLost&&item.system.mount==="rear"));
  return items.filter(item=>item.system.location!=="cargo"&&(item.system.durability.value>0||(item.system.surgeHeld??0)>0)&&((frontArmorLost&&(RAM_FACE_KINDS.includes(item.system.kind)||item.system.kind==="brushcutter"))||spikesLost(item))).map(item=>itemId(item));
}
export function dependentDestructions(items,{frontArmorLost=false,rearArmorLost=false}={}) {
  const installed=items.filter(item=>item.system.location!=="cargo"),plants=installed.filter(item=>PLANT_KINDS.includes(item.system.kind));
  const plantLost=plants.length>0&&plants.every(item=>item.system.durability.value<=0);
  const spikesLost=item=>item.system.kind==="bumperSpikes"&&((frontArmorLost&&item.system.mount==="front")||(rearArmorLost&&item.system.mount==="rear"));
  return installed.filter(item=>item.system.durability.value>0&&((plantLost&&(item.system.requiresPlant||item.system.kind==="extinguisher"||item.system.kind==="laserBattery"))||(frontArmorLost&&(RAM_FACE_KINDS.includes(item.system.kind)||item.system.kind==="brushcutter"))||spikesLost(item))).map(item=>itemId(item));
}

// Classic p. 53: a link between a cycle weapon and a sidecar weapon is broken
// when the sidecar comes loose, and must be replaced. The links to break, each
// checked through any links it contains.
export function sidecarSpanningLinks(items) {
  const byId=new Map(items.map(item=>[itemId(item),item]));
  const weapons=(id,seen)=>{
    const item=byId.get(id);
    if(!item||seen.has(id))return [];
    seen.add(id);
    if(item.type==="weapon")return [item];
    return LINK_KINDS.includes(item.system.kind)?(item.system.linkMembers??[]).flatMap(member=>weapons(member,seen)):[];
  };
  return items.filter(item=>LINK_KINDS.includes(item.system.kind)).map(itemId).filter(id=>{
    const found=weapons(id,new Set());
    return found.some(weapon=>weapon.system.onSidecar)&&found.some(weapon=>!weapon.system.onSidecar);
  });
}
// A link broken that way is marked, which tells it from one destroyed by damage.
// It can't be restored, only replaced.
export const BROKEN_LINK_MESSAGE="This link is broken; replace it with a new link.";
export const brokenLink=item=>LINK_KINDS.includes(item?.system?.kind)&&item.system.linkBroken===true;
// What losing the sidecar does to the vehicle's items: spanning links break, and
// a type-limited aid saved with a bare mount records that it was the sidecar's,
// since the weapon that told so is no longer among the working items.
export function sidecarLossUpdates(items) {
  return [...sidecarSpanningLinks(items).map(id=>({_id:id,system:{linkMembers:[],linkAimedWeapon:"",linkBroken:true,durability:{value:0}}})),
    ...items.filter(item=>item.system.kind==="singleComputer"&&aidPosition(items,item.system)!==(item.system.aimingMount??"")).map(item=>({_id:itemId(item),system:{aimingMount:aidPosition(items,item.system)}}))];
}

// A raise/lower mechanism a link can start (Classic p. 58): a retractable
// wheelguard actuator or a concealed turret.
export const deploymentMechanism=item=>item.type==="component"&&(item.system.kind==="guardActuator"||(item.system.kind==="turret"&&item.system.popUp===true));
// `withMechanisms`: a mixed link (Classic p. 57) also starts deployment
// mechanisms; they take no part in its volley, so they are skipped here.
export function linkedWeapons(items,rootId,{trike=false,operational=false,aimedWeaponId,checkLocations=true,withMechanisms=false}={}) {
  // Each link is collected once (`done`): links that share sublinks stay linear.
  const byId=new Map(items.map(item=>[item.id??item._id,item])),done=new Map();
  const collect=(id,stack=[])=>{
    if(done.has(id))return done.get(id);
    const item=byId.get(id);if(!item)throw new Error("A linked item is missing; configure the link again.");
    if(item.system.location==="cargo")throw new Error("Install linked equipment before firing it.");
    if(item.type==="weapon"&&item.system.pintle)throw new Error("Fire the standing mount separately by hand.");
    if(item.type==="weapon")return {item,weapons:[item],children:[]};
    if(withMechanisms&&deploymentMechanism(item))return {item,weapons:[],children:[]};
    if(!LINK_KINDS.includes(item.system.kind))throw new Error("Links can contain weapons or other weapon links only.");
    if(operational&&item.system.durability.value<=0)throw new Error("A nested weapon link is disabled.");
    if(stack.includes(id))throw new Error("Weapon links cannot contain a cycle.");
    const members=[...new Set(item.system.linkMembers??[])];
    if(members.length<2)throw new Error("Choose at least two distinct link members.");
    // A member that holds no weapon (a mechanism, or a link of mechanisms)
    // sets no aimed location.
    const children=members.map(member=>collect(member,[...stack,id])).filter(child=>child.weapons.length);
    const weapons=[...new Map(children.flatMap(child=>child.weapons).map(weapon=>[weapon.id??weapon._id,weapon])).values()];
    done.set(id,{item,weapons,children});return done.get(id);
  };
  const tree=collect(rootId),direct=tree.weapons.filter(weapon=>!DROPPED_KINDS.includes(weapon.system.kind));
  if(!cycleSidecarLinkAllowed(tree.weapons))throw new Error("A cycle weapon cannot be linked to a sidecar weapon unless both are dropped weapons.");
  const selectedId=direct.length?(aimedWeaponId||tree.item.system.linkAimedWeapon||(direct[0]?.id??direct[0]?._id)):"";
  const selected=direct.find(weapon=>(weapon.id??weapon._id)===selectedId);
  if(direct.length&&!selected)throw new Error("Choose an aimed weapon that belongs to this link.");
  const aimed=selected?direct.filter(weapon=>weaponType(weapon.system)===weaponType(selected.system)):[];
  const aimedIds=new Set(aimed.map(weapon=>weapon.id??weapon._id));let trikeFront=false;
  const locations=node=>{
    const matching=node.weapons.filter(weapon=>aimedIds.has(weapon.id??weapon._id));
    if(!matching.length)return new Set();
    if(!node.children.length)return new Set([node.item.system.mount??"front"]);
    const childMounts=node.children.map(locations).filter(mounts=>mounts.size);
    let mounts=new Set(childMounts.flatMap(mounts=>[...mounts]));
    if(checkLocations&&node.item.system.kind==="weaponLink"&&matching.length>1) {
      mounts=new Set([...childMounts[0]].filter(mount=>childMounts.every(child=>child.has(mount))));
      if(!mounts.size) {
        const allMounts=matching.map(weapon=>weapon.system.mount);
        if(trike&&allMounts.every(mount=>["front","left","right"].includes(mount))){trikeFront=true;mounts=new Set(["front"]);}
        else throw new Error("Different aimed weapon locations need a smart link.");
      }
    }
    return mounts;
  };
  locations(tree);
  return {weapons:tree.weapons,aimed,unaimed:direct.filter(weapon=>!aimedIds.has(weapon.id??weapon._id)),aimedWeaponId:selectedId??"",trikeFront};
}
