// SPDX-License-Identifier: GPL-3.0-only
// The twin laser (Compendium 1990, p. 78; issue #27): two laser tubes in one mount. Whole, it does two dice and
// six. Once it is down to its last point of durability one tube is gone and it does one die and two. Its pulse
// version adds a point a die to each. Its infrared version loses, for each half inch of cloud, a point a die
// like any infrared laser and one point more from the fixed part of its damage. Pure helpers only.
import {finite} from "./validation.mjs";

export const TWIN_LASER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:78});
// What one tube does when the other is lost: plain, and with the pulse option's point a die.
export const ONE_TUBE_DAMAGE=Object.freeze({plain:"1d6+2",pulse:"1d6+3"});

// On a tripod the weapon's kind is the tripod's, and it keeps its flag.
export const twinLaser=data=>data?.twin===true&&(data.kind==="laser"||data.kind==="tripodWeapon");
// How many tubes work: two, one at the last point of durability, none once destroyed. Null for any other weapon.
export function twinTubes(data) {
  if(!twinLaser(data))return null;
  return Math.min(2,finite(data.durability?.value??0,"Durability",{min:0,integer:true}));
}
// The damage this weapon rolls now.
export const damageFormula=data=>twinTubes(data)===1?ONE_TUBE_DAMAGE[data.pulse===true?"pulse":"plain"]:data.damage;
// Extra points an infrared beam loses for each half inch of cloud, beyond its point a die.
export const cloudBonusLoss=data=>twinLaser(data)&&data.infrared===true?1:0;
