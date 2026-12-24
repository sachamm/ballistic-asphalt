// SPDX-License-Identifier: GPL-3.0-only
// What a built vehicle's owner may still type in (issue #23; Sacha's rulings of 2026-12-24). Sacha's phases are
// design, build, fight, then repair/refit and fight again: armor and components change after the build only through
// the campaign services (buy, install from inventory, sell, take off), and the vehicle's structure does not change.
// Pure helpers only; the hooks in module/services/record-locks.mjs apply them to document saves.
const FACINGS=["front","rear","left","right","top","underbody"];
const SECTIONS={body:"armor",sidecar:"sidecarArmor"};

// --- Armor points: a record of the points built and paid for ----------------------------------------------------
// {recorded:true, body:{front:{plastic,metal},...}, sidecar:{...}}: each facing's installed plastic and metal points.
// The first build records them; a paid installation adds to them and an armor type change, a sidecar removal or
// refit (and, later, taking points off) set them, each in the same write as the armor itself. A rebuild or
// encounter start is refused while any facing has more installed points than the record. Combat damage and repair
// change only current points, which the record does not hold.
export const ARMOR_EXCEEDS_RECORD="After the first build, armor points are added only through a paid armor purchase and installation; set the armor back to the points built and paid for.";
const points=value=>{const number=Number(value);return Number.isFinite(number)&&number>0?Math.floor(number):0;};
export function armorRecord(system) {
  return {recorded:true,...Object.fromEntries(Object.entries(SECTIONS).map(([section,field])=>[section,Object.fromEntries(FACINGS.map(face=>[face,{plastic:points(system?.[field]?.[face]?.max),metal:points(system?.[field]?.[face]?.metalMax)}]))]))};
}
// The vehicle's armor checked against its record; returns the record to save (the current installed points, so a
// GM's correction downward lowers it too). An unrecorded vehicle adopts its current armor.
export function builtArmor(system,recorded) {
  const now=armorRecord(system);
  if(!recorded?.recorded)return now;
  for(const section of Object.keys(SECTIONS))for(const face of FACINGS)for(const layer of ["plastic","metal"])
    if(now[section][face][layer]>points(recorded[section]?.[face]?.[layer]))throw new Error(ARMOR_EXCEEDS_RECORD);
  return now;
}
// The record path for one section, facing and layer, for writers that change installed points.
export const armorRecordPath=(section,facing,layer)=>`system.installedArmor.${section}.${facing}.${layer==="metal"?"metal":"plastic"}`;
// A whole section's record as {facing:{plastic,metal}} from a facing map of {max,metalMax}.
export const sectionRecord=armor=>Object.fromEntries(FACINGS.map(face=>[face,{plastic:points(armor?.[face]?.max),metal:points(armor?.[face]?.metalMax)}]));

// --- Fields a player may not type in after the first build ------------------------------------------------------
// Vehicle fields from the sheet's records panel. Calculated from the design by the build and refresh (Sacha: "movement
// and power fields should be calculated"): handling class, acceleration, top speed and power capacity. Those are
// read-only for everyone. Live state the game tracks (current speed, handling status, power left, current armor) and
// the installed armor points are corrected by hand only by the GM after the first build.
export const CALCULATED_VEHICLE_FIELDS=["handlingClass","acceleration","topSpeed","power.max"];
export const LIVE_VEHICLE_FIELDS=["speed","handling","power.value"];
const ARMOR_FIELD=/^(armor|sidecarArmor)\.(front|rear|left|right|top|underbody)\.(value|max|metal|metalMax)$/;
// A part's own stats and settings on a built vehicle (Sacha: components change by buying, installing from inventory
// or selling): GM-only after the first build. Its notes stay open.
export const ITEM_STAT_FIELDS=["weight","cost","spaces","quantity","mount","location","kind","repairClass","capacity","durability.value","durability.max",
  "damage","toHit","maxRange","ammoCost","ammoWeight","energyCost","burstRadius","rockets","fireModifier","burnDuration","link","ammunition.value","ammunition.max",
  "automatic","explosive","burst","disposable","infrared","rocketPod","armorType","aeroMetal"];

// Dotted system paths an update touches (both {"system.a.b":1} and {system:{a:{b:1}}} forms).
export function changedSystemPaths(changes) {
  const out=[];
  const walk=(value,prefix)=>{
    if(value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length){for(const [key,child] of Object.entries(value))walk(child,prefix?`${prefix}.${key}`:key);}
    else out.push(prefix);
  };
  for(const [key,value] of Object.entries(changes??{})) {
    if(key==="system")walk(value,"");
    else if(key.startsWith("system."))walk(value,key.slice(7));
  }
  return out;
}
const touches=(paths,fields)=>paths.some(path=>fields.some(field=>path===field||path.startsWith(`${field}.`)||field.startsWith(`${path}.`)));
export const LOCKED_VEHICLE_FIELD="After the first build, armor points, movement and power are changed by the game and the campaign services; only the GM corrects them by hand.";
export const LOCKED_ITEM_FIELD="After the vehicle's first build, a part's own stats change only by buying, installing from inventory or selling; only the GM edits them by hand.";
export const LOCKED_ITEM_ADD="After the vehicle's first build only the GM can add or remove its parts outright. Ask the GM to buy, install or salvage the part instead.";

// Why this user may not save these changes to this vehicle, or null.
export function vehicleUpdateRefusal(actor,changes,user) {
  if(actor?.type!=="vehicle"||!actor.system?.initialized||user?.isGM)return null;
  const paths=changedSystemPaths(changes);
  if(paths.some(path=>ARMOR_FIELD.test(path)||/^(armor|sidecarArmor)(\.|$)/.test(path))||touches(paths,[...CALCULATED_VEHICLE_FIELDS,...LIVE_VEHICLE_FIELDS]))return LOCKED_VEHICLE_FIELD;
  return null;
}
const builtParent=item=>item?.parent?.type==="vehicle"&&Boolean(item.parent.system?.initialized);
// Why this user may not save these changes to a part on a built vehicle, or null.
export function itemUpdateRefusal(item,changes,user) {
  if(!builtParent(item)||user?.isGM)return null;
  return touches(changedSystemPaths(changes),ITEM_STAT_FIELDS)?LOCKED_ITEM_FIELD:null;
}
// Why this user may not create or delete a part on this vehicle outright, or null (Add and Remove, #243 and #252).
export function itemPresenceRefusal(item,user) {
  return builtParent(item)&&!user?.isGM?LOCKED_ITEM_ADD:null;
}
