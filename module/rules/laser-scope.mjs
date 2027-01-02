// SPDX-License-Identifier: GPL-3.0-only
// Laser targeting scope (Compendium, second edition, 1990, p. 46; issue #27):
// $500, no weight or space. Attaches to any personal ranged weapon or tripod weapon for +1 to hit.
// The user may "fire" the scope instead of the weapon to build sustained-fire bonuses without rolling to hit.
// The scope (and laser rifle) can also be tuned for laser guidance (p. 83) to guide tripod-mounted rocket weapons,
// MPRL and PMML ammunition only; for laser guidance the scope has a to-hit of 6 without its own +1 bonus.
// Pure helpers only; no Foundry globals.
import {GUIDANCE_LASER_COST,GUIDED_ROCKET_COST} from "./laser-guidance.mjs";
import {finite} from "./validation.mjs";
import {isBricks} from "./dueltrack-weapons.mjs";

export const LASER_SCOPE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:46});
export const LASER_SCOPE_COST=500;
export const LASER_SCOPE_BONUS=1;
export const LASER_SCOPE_GUIDE_TO_HIT=6;
export const GUIDED_PERSONAL_LAUNCHERS=Object.freeze(["portableRocketLauncher","portableMicroLauncher"]);

export function canFitLaserScope(weapon) {
  if(weapon?.type!=="weapon"||!weapon.system?.personal||weapon.system.personalMelee||isBricks(weapon))return false;
  return ["personalWeapon","personalGrenadeLauncher","personalGyroslugger","tripodWeapon"].includes(weapon.system.kind);
}

export const hasLaserScope=weapon=>Boolean((weapon?.system??weapon)?.laserScope);
export const laserScopeModifier=weapon=>hasLaserScope(weapon)?LASER_SCOPE_BONUS:0;

export function planLaserScopeFit(weapon) {
  if(!canFitLaserScope(weapon))throw new Error("A laser targeting scope fits personal ranged weapons and tripod weapons only.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records before fitting a laser scope.");
  if(weapon.system.storedIn)throw new Error("Retrieve this weapon before fitting a laser scope.");
  if(hasLaserScope(weapon))throw new Error("This weapon already has a laser targeting scope.");
  return {cost:(weapon.system.cost??0)+LASER_SCOPE_COST,addedCost:LASER_SCOPE_COST};
}

// Personal laser guidance (Compendium pp. 46 & 83): an LTS or laser rifle can guide; MPRL, PMML, and rocket-firing
// tripod weapons can be guided.
export const canGuidePersonalLaser=weapon=>Boolean(weapon?.type==="weapon"&&weapon.system?.personal&&(hasLaserScope(weapon)||weapon.system.personalProfile==="laserRifle"));
export function canBePersonallyGuided(weapon) {
  if(weapon?.type!=="weapon"||!weapon.system?.personal)return false;
  if(weapon.system.kind==="personalWeapon"&&GUIDED_PERSONAL_LAUNCHERS.includes(weapon.system.personalProfile))return true;
  return weapon.system.kind==="tripodWeapon"&&weapon.system.repairClass==="rocket"&&!weapon.system.personalBeam;
}

export function personalGuidancePrice(weapon) {
  const data=weapon?.system??weapon??{};
  if(canGuidePersonalLaser(weapon)&&!canBePersonallyGuided(weapon))return {role:"laser",field:"cost",amount:GUIDANCE_LASER_COST};
  if(canBePersonallyGuided(weapon)) {
    const disposable=data.disposable===true||!(data.ammoCost>0);
    if(disposable)return {role:"rocket",field:"cost",amount:GUIDED_ROCKET_COST*(data.rocketPod?Math.max(1,finite(data.rockets??1,"Rockets",{min:0,integer:true})):1)};
    return {role:"rocket",field:"ammoCost",amount:GUIDED_ROCKET_COST};
  }
  throw new Error("Personal laser guidance fits a laser targeting scope, a laser rifle, a portable rocket launcher, a portable micro-missile launcher, or a rocket tripod weapon.");
}

// Guidance marks recorded on the encounter state for the current turn: [{turn, targetUuid, by}].
export function hasPersonalGuidanceBeam(state,targetUuid,turnKey) {
  if(!targetUuid||!turnKey||!Array.isArray(state?.personalGuidance))return false;
  return state.personalGuidance.some(entry=>entry?.turn===turnKey&&entry.targetUuid===targetUuid);
}
export function withPersonalGuidanceBeam(state,{turn,targetUuid,by}) {
  const kept=(Array.isArray(state?.personalGuidance)?state.personalGuidance:[]).filter(entry=>entry?.turn===turn);
  if(kept.some(entry=>entry.targetUuid===targetUuid&&entry.by===by))return kept;
  return [...kept,{turn,targetUuid,by}];
}
