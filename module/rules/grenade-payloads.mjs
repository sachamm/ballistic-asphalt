// SPDX-License-Identifier: GPL-3.0-only
import {choice,die} from "./validation.mjs";
export const GRENADE_BLASTS={
  fragmentation:{personRadius:2,vehicleRadius:0.5,vehicleScale:1,tireScale:0.5},
  needles:{personRadius:2,vehicleRadius:0,vehicleScale:0,tireScale:0},
  thermal:{personRadius:0.5,vehicleRadius:0.5,vehicleScale:1,tireScale:1,fireModifier:2,burnDuration:1},
  smokeFire:{personRadius:0.5,vehicleRadius:0.5,vehicleScale:0.5,tireScale:0.5,fireModifier:2,burnDuration:1,cloud:"smoke"},
  // A discharger's close-defense charge (Compendium 1990 p. 85): the die to everything within 1 inch. Armor takes
  // it whole; tires, and whatever gets past the armor to the parts inside, take half, and the half rounds up
  // (Sacha's rulings, December 25, 2026). `chargeOnly`: never a hand grenade or a launcher round.
  closeDefense:{personRadius:1,vehicleRadius:1,vehicleScale:1,tireScale:0.5,partScale:0.5,roundUp:true,chargeOnly:true}
};
// The blast payloads a hand grenade can carry: every row but a discharger's own.
export const HAND_GRENADE_BLASTS=Object.freeze(Object.keys(GRENADE_BLASTS).filter(type=>!GRENADE_BLASTS[type].chargeOnly));
// The share of the damage past a vehicle's armor that a payload leaves for the parts inside: 1 for all of it.
export const blastPartScale=type=>GRENADE_BLASTS[type]?.partScale??1;
// That share of an amount; the half rounds up.
export function blastPartDamage(amount,scale=1) {
  if(!Number.isSafeInteger(amount)||amount<0)throw new RangeError("Damage past the armor must be a whole number, zero or more.");
  if(!(scale>0&&scale<=1))throw new RangeError("A blast's share for parts must be above 0 and at most 1.");
  return Math.ceil(amount*scale);
}
export function grenadeBlastDamage(type,result,target="person") {
  const profile=GRENADE_BLASTS[choice(type,Object.keys(GRENADE_BLASTS),"grenade payload")];die(result);choice(target,["person","vehicle","tire"],"blast target");
  return (profile.roundUp?Math.ceil:Math.floor)(result*(target==="person"?1:profile[target==="vehicle"?"vehicleScale":"tireScale"]));
}
