// SPDX-License-Identifier: GPL-3.0-only
// Riot shield (Compendium, second edition, 1990, p. 47; issue #27):
// $750, 3 GE, 7 DP. Intercepts attacks from the front arc on 1-4 on 1d6 like a wheelguard, passing overflow
// damage to the bearer; 5-6 bypasses it. Uses vehicular plastic armor scaling (full, half, or none by weapon
// vehicleEffect). Restricted to on-foot pedestrians (unavailable to vehicle or cycle riders), with a -1 to-hit
// penalty on hand-weapon attacks while carried on foot. Pure helpers only.
import {inArc} from "./geometry.mjs";
import {choice,finite} from "./validation.mjs";

export const RIOT_SHIELD_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:47});
export const RIOT_SHIELD_KIND="personalRiotShield";
export const RIOT_SHIELD_COST=750;
export const RIOT_SHIELD_GE=3;
export const RIOT_SHIELD_DP=7;
export const RIOT_SHIELD_INTERCEPT_MAX=4;
export const RIOT_SHIELD_FIRE_PENALTY=-1;

export const riotShieldItem=item=>Boolean(item?.system?.personal&&item.system.kind===RIOT_SHIELD_KIND);

// An intact, unstored individual riot shield carried by an on-foot pedestrian.
// Passengers in vehicles or on motorcycles cannot use a riot shield (p. 47).
export function activeRiotShield(person,{onFoot=person?.system?.onFoot!==false}={}) {
  if(!person||!onFoot)return null;
  const items=person.items?.contents??person.items??[];
  return items.find(item=>riotShieldItem(item)&&!item.system.storedIn&&(item.system.quantity??1)===1&&(item.system.durability?.value??0)>0)??null;
}

// Firing hand weapons while carrying a riot shield on foot takes -1 to hit.
export function riotShieldFirePenalty(person,{onFoot=person?.system?.onFoot!==false}={}) {
  return activeRiotShield(person,{onFoot})?RIOT_SHIELD_FIRE_PENALTY:0;
}

// True when an attack from `sourcePoint` reaches a pedestrian at `targetPose` from their front arc.
export function hitFromFront(targetPose,sourcePoint) {
  if(!targetPose||!sourcePoint)return false;
  if(Math.hypot((sourcePoint.x??0)-(targetPose.x??0),(sourcePoint.y??0)-(targetPose.y??0))<=1e-8)return false;
  return inArc(targetPose,sourcePoint,"front");
}

// Wheelguard-style vehicular plastic armor interception from the front: 1-4 hits the shield first with overflow
// passing to the pedestrian; 5-6 bypasses and leaves full damage on the pedestrian.
export function riotShieldInterception({amount,shieldDP=0,die=6,vehicleEffect="full"}) {
  finite(amount,"Incoming damage",{min:0,integer:true});
  finite(shieldDP,"Riot shield DP",{min:0,integer:true});
  finite(die,"Riot shield interception die",{min:1,max:6,integer:true});
  choice(vehicleEffect,["none","half","full"],"vehicle damage effect");
  if(shieldDP<=0||amount<=0||die>RIOT_SHIELD_INTERCEPT_MAX) {
    return {intercepted:false,effective:amount,shieldDamage:0,remainingShieldDP:shieldDP,overflow:amount};
  }
  const effective=vehicleEffect==="full"?amount:vehicleEffect==="half"?Math.floor(amount/2):0;
  const shieldDamage=Math.min(effective,shieldDP);
  return {
    intercepted:true,
    effective,
    shieldDamage,
    remainingShieldDP:shieldDP-shieldDamage,
    overflow:effective-shieldDamage
  };
}
