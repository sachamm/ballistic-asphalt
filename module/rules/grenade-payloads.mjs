// SPDX-License-Identifier: GPL-3.0-only
import {choice,die} from "./validation.mjs";
export const GRENADE_BLASTS={
  fragmentation:{personRadius:2,vehicleRadius:0.5,vehicleScale:1,tireScale:0.5},
  needles:{personRadius:2,vehicleRadius:0,vehicleScale:0,tireScale:0},
  thermal:{personRadius:0.5,vehicleRadius:0.5,vehicleScale:1,tireScale:1,fireModifier:2,burnDuration:1},
  smokeFire:{personRadius:0.5,vehicleRadius:0.5,vehicleScale:0.5,tireScale:0.5,fireModifier:2,burnDuration:1,cloud:"smoke"}
};
export function grenadeBlastDamage(type,result,target="person") {
  const profile=GRENADE_BLASTS[choice(type,Object.keys(GRENADE_BLASTS),"grenade payload")];die(result);choice(target,["person","vehicle","tire"],"blast target");
  return Math.floor(result*(target==="person"?1:profile[target==="vehicle"?"vehicleScale":"tireScale"]));
}
