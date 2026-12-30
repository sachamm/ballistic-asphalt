// SPDX-License-Identifier: GPL-3.0-only
// What a built vehicle's owner may still type in (issue #23; Sacha's rulings of 2026-12-24). Sacha's phases are
// design, build, fight, then repair/refit and fight again: armor and components change after the build only through
// the campaign services (buy, install from inventory, sell, take off), and the vehicle's structure does not change.
// Pure helpers only; the hooks in module/services/record-locks.mjs apply them to document saves.
import {FUNDS_LEDGER_VERSION} from "./funds-ledger.mjs";
import {BASE_FACINGS as FACINGS,bodyFacings} from "./armor-locations.mjs";
import {isWaterBody} from "./boats.mjs";
import {isHoverBody} from "./hovercraft.mjs";
import {isHelicopterBody} from "./helicopters.mjs";
// A section's places: a long body's ten for the body, six otherwise (the system's design names the body).
const placesOf=(system,section)=>section==="body"?bodyFacings(system?.design?.body):FACINGS;
const SECTIONS={body:"armor",sidecar:"sidecarArmor",bedBox:"bedBoxArmor"};

// --- Armor points: a record of the points built and paid for ----------------------------------------------------
// {recorded:true, body:{front:{plastic,metal},...}, sidecar:{...}}: each facing's installed plastic and metal points.
// The first build records them; a paid installation adds to them and an armor type change, a sidecar removal or
// refit (and, later, taking points off) set them, each in the same write as the armor itself. A rebuild or
// encounter start is refused while any facing has more installed points than the record. Combat damage and repair
// change only current points, which the record does not hold.
export const ARMOR_EXCEEDS_RECORD="After the first build, armor points are added only through a paid armor purchase and installation; set the armor back to the points built and paid for.";
const points=value=>{const number=Number(value);return Number.isFinite(number)&&number>0?Math.floor(number):0;};
export function armorRecord(system) {
  return {recorded:true,...Object.fromEntries(Object.entries(SECTIONS).map(([section,field])=>[section,Object.fromEntries(placesOf(system,section).map(face=>[face,{plastic:points(system?.[field]?.[face]?.max),metal:points(system?.[field]?.[face]?.metalMax)}]))]))};
}
// The vehicle's armor checked against its record; returns the record to save (the current installed points, so a
// GM's correction downward lowers it too). An unrecorded vehicle adopts its current armor.
export function builtArmor(system,recorded) {
  const now=armorRecord(system);
  if(!recorded?.recorded)return now;
  for(const section of Object.keys(SECTIONS))for(const face of placesOf(system,section))for(const layer of ["plastic","metal"])
    if(now[section][face][layer]>points(recorded[section]?.[face]?.[layer]))throw new Error(ARMOR_EXCEEDS_RECORD);
  return now;
}
// The armor a vehicle has installed: a cycle without a sidecar has no sidecar armor, whatever stale values it keeps.
export const installedArmorView=system=>({armor:system?.armor,sidecarArmor:system?.design?.sidecar?system?.sidecarArmor:{},bedBoxArmor:system?.design?.bedBox?system?.bedBoxArmor:{},design:{body:system?.design?.body}});
// Refuse to work from armor over its record: a service that moves or adds armor points must not turn typed-in points
// into recorded or stored ones. An unbuilt or unrecorded vehicle has nothing to check.
export function assertArmorWithinRecord(system) {
  if(system?.initialized&&system.installedArmor?.recorded)builtArmor(installedArmorView(system),system.installedArmor);
}
// The armor record with some cells set to new installed points: [[section, facing, layer, points], ...]. A vehicle
// not yet recorded starts from its installed armor. Each writer that changes installed points saves this in the same
// write as the points: a paid installation or reinstalled stored armor raises its cell to the facing's new points,
// and a removal lowers it to them (so a GM's correction downward, already below the record, is kept too).
export function armorRecordWith(system,cells) {
  const record=system?.installedArmor?.recorded?structuredClone(system.installedArmor):armorRecord(installedArmorView(system));
  for(const [section,facing,layer,points] of cells)((record[section]??={})[facing]??={plastic:0,metal:0})[layer==="metal"?"metal":"plastic"]=points;
  return record;
}
// A whole section's record as {facing:{plastic,metal}} from a facing map of {max,metalMax}.
export const sectionRecord=armor=>Object.fromEntries(FACINGS.map(face=>[face,{plastic:points(armor?.[face]?.max),metal:points(armor?.[face]?.metalMax)}]));

// --- Fields a player may not type in after the first build ------------------------------------------------------
// Vehicle fields from the sheet's records panel. Calculated from the design by the build and refresh (Sacha: "movement
// and power fields should be calculated"): handling class, acceleration, top speed and power capacity. Those are
// read-only for everyone. Live state the game tracks (current speed, handling status, power left, current armor) and
// the installed armor points are corrected by hand only by the GM after the first build.
export const CALCULATED_VEHICLE_FIELDS=["handlingClass","acceleration","topSpeed","power.max"];
export const LIVE_VEHICLE_FIELDS=["burnedOut","rocketFrameBent","amphibious","turnState.boost","speed","handling","power.value","powerCredit"];
// The build, construction and service records the system keeps, and the flag that says the first build happened:
// written only by the system's own commands (on the GM), never typed in by a player after the first build.
export const VEHICLE_RECORD_FIELDS=["design.externalKeel","design.weaponWingSize","design.wingArmor","design.cabExtension","design.wheelTires","initialized","originalConstruction","installedPlant","originalPlant","armorTypes","installedArmor","installedTires","originalWeapons","originalGear","originalArmor","originalSidecarArmor","originalBedBoxArmor","service","tow"];
// A part's own stats and settings on a built vehicle (Sacha: components change by buying, installing from inventory
// or selling): GM-only after the first build. Its notes stay open.
export const ITEM_STAT_FIELDS=["power.value","power.max","plantType","feedsElectronics","wingSide","naval","ammoEjector","ejectorTurn","stabilized","commLaser","protectedAmmo","sponson","retractableBlade","turretRaised","turretOperation","bombSpent","triggerArmed","rocketBurn","rocketSpent","rocketPhase","rocketEncounter","weight","cost","spaces","quantity","mount","onSidecar","location","kind","repairClass","capacity","durability.value","durability.max",
  "damage","toHit","maxRange","ammoCost","ammoWeight","energyCost","shotDraw","burstRadius","rockets","fireModifier","burnDuration","link","ammunition.value","ammunition.max",
  "automatic","explosive","burst","disposable","infrared","pulse","twin","rocketPod","variablePod","portClass","rocketMagazine","podSide","rocketOnly","ejector","gasLoad","fieldLoad","proximityFuse","guardFake","heavyField","armorType","aeroMetal",
  "guardCorner","guardArmor","guardMetal","carrierArmor","silencer","universal",
  "laserTurret","training","fireproofCase","ammoStore","plastiqueState","smokeLine","burstCloud","burstRanges","lineKind","flare","halfBurst","rounds","roundSelector","plantShort","areaLight","fieldGun","thrownField","foamSize","discharger","burstCharge","componentArmor.value","componentArmor.max","fireInsulated","pintle","tripodShield.value","tripodShield.max","weaponCover","portPatch","coverClosed","coverTurn","atadRange","sharedMagazine","foilNumber","foilArmor","chuteState","watchTarget","linkMembers","targetingLaser","guidanceLink","laserGuided","guidanceCost","radarSeeking","seekerArmed","seekerCost","rocketPlatform",
  // A combustion engine's or fuel tank's own state, fuel included (issue #28).
  "gas"];

// Dotted system paths an update touches (both {"system.a.b":1} and {system:{a:{b:1}}} forms), "" for the whole of
// system. Foundry's "==" (replace) and "-=" (delete) key prefixes change the whole subtree at their segment, so that
// path is reported as well as the keys under it; so does a value that isn't a plain object (an operator instance), and
// a non-recursive update replaces system outright.
const plain=value=>value&&typeof value==="object"&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const bare=key=>String(key).split(".").map(part=>part.replace(/^(==|-=)/,"")).join(".");
export function changedSystemPaths(changes,options={},root="system") {
  const out=[];
  const add=segments=>{if(segments[0]===root)out.push(segments.slice(1).join("."));};
  const walk=(value,segments)=>{
    if(plain(value)&&Object.keys(value).length){for(const [key,child] of Object.entries(value))walk(child,extend(segments,key));}
    else add(segments);
  };
  const extend=(segments,key)=>{
    const next=[...segments];
    for(const part of String(key).split(".")){next.push(part.replace(/^(==|-=)/,""));if(/^(==|-=)/.test(part))add(next);}
    return next;
  };
  for(const [key,value] of Object.entries(changes??{})) {
    const segments=extend([],key);
    if(options?.recursive===false&&segments[0]===root)add([root]);
    walk(value,segments);
  }
  return [...new Set(out)];
}
// Embedded documents changed through the parent's update ({items:[...]}), which skips the item hooks.
const EMBEDDED=["items"];
const embeddedChange=changes=>Object.keys(changes??{}).some(key=>EMBEDDED.includes(bare(key)));
// The whole of system ("") touches every field.
const touches=(paths,fields)=>paths.some(path=>path===""||fields.some(field=>path===field||path.startsWith(`${field}.`)||field.startsWith(`${path}.`)));
export const LOCKED_VEHICLE_RECORD="After the first build, a vehicle's build and service records and its parts are changed only by the game and the campaign services; only the GM corrects them by hand.";
export const LOCKED_VEHICLE_FIELD="After the first build, armor points, movement and power are changed by the game and the campaign services; only the GM corrects them by hand.";
export const LOCKED_ITEM_FIELD="After the vehicle's first build, a part's own stats change only by buying, installing from inventory or selling; only the GM edits them by hand.";
export const LOCKED_ITEM_ADD="After the vehicle's first build only the GM can add or remove its parts outright. Ask the GM to buy, install or salvage the part instead.";

// Why this user may not save these changes to this vehicle, or null.
// Service funds, their ledger and the parts inventory (with each stored part's price) are money: only the system's
// own commands, run on the GM's client, change them, before the first build as after it. Players run refit through
// those commands (Sacha, 2026-12-24); a hand edit is a GM correction.
export const LOCKED_SERVICE="A vehicle's service funds, ledger and parts inventory change only through refit work and the GM's corrections; only the GM edits them by hand.";
export const LAND_WHEELS_MIN="Land vehicles require at least two wheels.";
// A player can set these fittings on a draft. Once built, changing a fitting
// also affects the vehicle's recorded cost, weight or combat capabilities.
const BUILT_FITTINGS=[
  "bed","cabDoors","bedBox",
  "boatTop","boatDeck","propellers","jetDrive","hydrofoils","metalHydrofoils","twinHull","weightedKeel","oars",
  "thrustFans","turbofans","skirtType","skirts","skirtFireproof","skirtGuards","fanArmor","fanArmorType","verticalStabilizer",
  "stowaway","cacr","extraMainBlades","extraTailBlades","improvedTail","maneuverFoils","pontoons",
  "retractableLandingGear","mainRotorArmor","tailRotorArmor","grasshopper"
].map(key=>"design."+key);
export function vehicleUpdateRefusal(actor,changes,user,options={}) {
  if(actor?.type!=="vehicle")return null;
  const changedBody=changes?.["system.design.body"]??changes?.system?.design?.body;
  const changedWheels=changes?.["system.design.wheels"]??changes?.system?.design?.wheels;
  if(changedBody!==undefined||changedWheels!==undefined) {
    const nextBody=changedBody??actor.system?.design?.body;
    const nextWheels=changedWheels??actor.system?.design?.wheels;
    if(nextWheels!==undefined&&!isWaterBody(nextBody)&&!isHoverBody(nextBody)&&!isHelicopterBody(nextBody)&&Number(nextWheels)<2)return LAND_WHEELS_MIN;
  }
  if(user?.isGM)return null;
  const flagPaths=changedSystemPaths(changes,options,"flags");
  if(touches(flagPaths,["ballistic-asphalt.operations","ballistic-asphalt.workshopOpen"]))
    return "Only the GM changes Workshop access and operation receipts.";
  const paths=changedSystemPaths(changes,options);
  const keptService=serviceUnchanged(actor,changes,options);
  if(!keptService&&touches(paths,["service"]))return LOCKED_SERVICE;
  const replacingSystem=options?.recursive===false&&plain(changes?.system)&&!Object.keys(changes).some(key=>key!=="system"&&bare(key).split(".")[0]==="system");
  const towTouched=replacingSystem
    ?!sameValue(changes.system.tow??{},actor?._source?.system?.tow??actor?.system?.tow??{})
    :paths.some(path=>path==="tow"||path.startsWith("tow."));
  if(towTouched)return LOCKED_VEHICLE_RECORD;
  const defaults={guidance:{senderId:"",operatorId:""},guidanceMeter:{phase:"",remainder:0}};
  for(const [key,empty] of Object.entries(defaults)) {
    if(replacingSystem?!sameValue({...empty,...changes.system[key]},{...empty,...(actor._source?.system?.[key]??actor.system?.[key])}):touches(paths,[key]))
      return LOCKED_VEHICLE_RECORD;
  }
  if(!actor.system?.initialized)return null;
  if(touches(paths,BUILT_FITTINGS))return LOCKED_VEHICLE_RECORD;
  // Structural/towing design choices and GM-commanded windjammer state are locked against non-GM hand edits after the build.
  if(touches(paths,["design.rearTires","design.enginePosition","design.interiorOrder","design.luxuryPassengers","design.trailerConversion","design.hitch","design.hitchRelease","design.hitchArmor","design.trailerFrontWheels","design.kingpin","design.fifthWheelGuard","design.sleeperAreas","design.wheelRamps","design.assaultRamp","design.emergencyPlate","design.windjammer","design.windjammerArmor","design.windjammerRetract","design.windjammerState"]))return LOCKED_VEHICLE_RECORD;
  if(embeddedChange(changes)||touches(paths,VEHICLE_RECORD_FIELDS))return LOCKED_VEHICLE_RECORD;
  if(paths.some(path=>/^(armor|sidecarArmor|bedBoxArmor)(\.|$)/.test(path))||touches(paths,[...CALCULATED_VEHICLE_FIELDS,...LIVE_VEHICLE_FIELDS]))return LOCKED_VEHICLE_FIELD;
  return null;
}
const builtParent=item=>item?.parent?.type==="vehicle"&&Boolean(item.parent.system?.initialized);
// Why this user may not save these changes to a part on a built vehicle, or null.
export function itemUpdateRefusal(item,changes,user,options={}) {
  if(!builtParent(item)||user?.isGM)return null;
  return touches(changedSystemPaths(changes,options),ITEM_STAT_FIELDS)?LOCKED_ITEM_FIELD:null;
}
// Why this user may not create or delete a part on this vehicle outright, or null (Add and Remove, #243 and #252).
export function itemPresenceRefusal(item,user) {
  return builtParent(item)&&!user?.isGM?LOCKED_ITEM_ADD:null;
}

// --- New copies and JSON imports of a vehicle (issue #23 follow-up) -------------------------------------------------
// The update lock above covers ordinary saves. A non-GM who may create actors could still make a vehicle carrying
// service funds, ledger entries or stored parts (a compendium import, a duplicate, Actor.create), then spend them or
// move the stock to another car; and Foundry's "Import Data" into an existing actor saves with noHook, so the
// preUpdateActor hook never sees it. VehicleData's _preCreate and _preUpdate, which run on both paths, apply these.
// An honest player importing or copying a car keeps the car: only its service record starts empty.
export const emptyService=()=>({fundsBase:0,ledger:{},ledgerVersion:FUNDS_LEDGER_VERSION,minutes:0,log:[],salvaged:[],replacements:[],armorStock:[]});
const filled=value=>Array.isArray(value)?value.length>0:value&&typeof value==="object"?Object.keys(value).length>0:Boolean(value);
// Whether a service record holds anything: funds, ledger entries, refit time, history, stored parts or replacements.
export const serviceCarried=service=>Boolean(service)&&["fundsBase","ledger","minutes","log","salvaged","replacements","armorStock"].some(key=>filled(service[key]));
export const towCarried=tow=>Boolean(tow&&typeof tow==="object"&&Object.keys(tow).length>0);
export const SERVICE_CLEARED_ON_CREATE="The new vehicle's service funds, ledger, parts inventory and pending replacements start empty; only the GM creates a vehicle with service money or stock.";
export const SERVICE_KEPT_ON_IMPORT="Imported data does not change a vehicle's service funds, ledger or parts inventory; the vehicle keeps its own. Only the GM imports them.";
// The empty service record a non-GM's new vehicle gets, or null when nothing needs clearing.
export function createdVehicleService(source,user) {
  if(user?.isGM||!serviceCarried(source?.service))return null;
  return emptyService();
}
// A non-recursive update replaces system outright (Foundry's Import Data does this). For a non-GM, the incoming
// service is set back to the vehicle's current one, so the import changes everything else it may and no money or
// stock. Returns true when it changed the incoming data. Other forms of replacing system are left to the lock.
export function keepServiceOnReplace(actor,changes,user,options={}) {
  if(actor?.type!=="vehicle"||user?.isGM||options?.recursive!==false||!plain(changes?.system))return false;
  const current=actor._source?.system?.service??actor.system?.service;
  if(sameValue(changes.system.service,current))return false;
  changes.system.service=structuredClone(current);
  return true;
}
function sameValue(a,b) {
  if(a===b)return true;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,index)=>sameValue(value,b[index]));
  if(!a||!b||typeof a!=="object"||typeof b!=="object")return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameValue(a[key],b[key]));
}
// Whether this update leaves the service record as it is: a whole-system replacement carrying the current service.
const serviceUnchanged=(actor,changes,options)=>options?.recursive===false&&plain(changes?.system)
  &&!Object.keys(changes).some(key=>key!=="system"&&bare(key).split(".")[0]==="system")
  &&sameValue(changes.system.service,actor?._source?.system?.service??actor?.system?.service);
