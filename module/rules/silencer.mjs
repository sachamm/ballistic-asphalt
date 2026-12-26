// SPDX-License-Identifier: GPL-3.0-only
// Hand-weapon silencer / flash suppressor (2036 Catalog Update, 1986, p. 32;
// also Catalog from Hell, 1992, p. 142; issue #27).
// Fits rifles, submachine guns, and the three standard pistol classes at half
// the base weapon's unloaded price. Hand-weapon shot noise carries at most 1/2"
// and the muzzle flash is concealed. Pure helpers only.
import {baseProfile} from "./personal-rounds.mjs";

export const SILENCER_SOURCE=Object.freeze({publication:"catalog-2036-1986",page:32});
export const SILENCER_HAND_WEAPONS=Object.freeze(["lightPistol","heavyPistol","machinePistol","smg","rifle"]);
export const SILENCER_BASE_COSTS=Object.freeze({
  lightPistol:75,
  heavyPistol:100,
  machinePistol:250,
  smg:250,
  rifle:120
});
export const SILENCER_HEARING_RANGE=0.5;

export function canFitSilencer(weapon) {
  if(weapon?.type!=="weapon"||!weapon.system?.personal||weapon.system.kind!=="personalWeapon")return false;
  return SILENCER_HAND_WEAPONS.includes(baseProfile(weapon.system.personalProfile));
}

export const hasSilencer=weapon=>Boolean((weapon?.system??weapon)?.silencer);

export function silencerCost(weapon) {
  if(!canFitSilencer(weapon))throw new Error("A silencer/flash suppressor fits light pistols, heavy pistols, machine pistols, SMGs and rifles only.");
  const base=baseProfile(weapon.system.personalProfile);
  const unloaded=SILENCER_BASE_COSTS[base]??weapon.system.cost??0;
  return Math.round((unloaded/2)*100)/100;
}

export function planSilencerFit(weapon) {
  if(!canFitSilencer(weapon))throw new Error("A silencer/flash suppressor fits light pistols, heavy pistols, machine pistols, SMGs and rifles only.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records before fitting a silencer.");
  if(weapon.system.storedIn)throw new Error("Retrieve this weapon before fitting a silencer.");
  if(hasSilencer(weapon))throw new Error("This weapon already has a silencer/flash suppressor.");
  const addedCost=silencerCost(weapon);
  return {
    addedCost,
    cost:Math.round(((weapon.system.cost??0)+addedCost)*100)/100,
    ge:weapon.system.ge??0,
    hearingRange:SILENCER_HEARING_RANGE,
    muzzleFlashVisible:false
  };
}

export function silencerSummary(weapon) {
  if(!hasSilencer(weapon))return "";
  return `Silencer/flash suppressor (audible within ${SILENCER_HEARING_RANGE}", no muzzle flash)`;
}
