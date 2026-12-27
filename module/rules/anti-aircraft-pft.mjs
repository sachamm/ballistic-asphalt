// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 31, 48-49: one-shot anti-aircraft
// shoulder missile launcher and portable flamethrower (PFT). Pure rules only.
import {finite} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_PFT_SPEC} from "./deluxe/combat.mjs";

export const ANTI_AIRCRAFT_PROFILE="antiAircraftMissile";
export const ANTI_AIRCRAFT_AERIAL_TO_HIT=7;
export const ANTI_AIRCRAFT_GROUND_TO_HIT=11;
export const ANTI_AIRCRAFT_BURST_RADIUS=2;

export const PFT_PROFILE="portableFlamethrower";
export const PFT_DP=2;
export const PFT_MAX_RANGE=5;
export const PFT_FIRE_MODIFIER=3;
export const PFT_BURN_DURATION=2;
export const PFT_STRIKE_MAX=2;
export const PFT_EXPLODE_MAX=1;
export const PFT_EMPTY_WEIGHT=50;
export const PFT_SHOT_WEIGHT=5;
export const PFT_CARGO_SPACES=1;
export const PFT_HALF_SPEED_NOTE="carrying a portable flamethrower halves pedestrian speed";

export const antiAircraftMissileItem=item=>Boolean(item?.system?.personal&&item.system.personalProfile===ANTI_AIRCRAFT_PROFILE);
export const portableFlamethrowerItem=item=>Boolean(item?.system?.personal&&item.system.personalProfile===PFT_PROFILE);

// An intact, unstored individual PFT worn as a backpack by an on-foot character (pp. 48-49 note i).
export function activePortableFlamethrower(person) {
  if(!person||person.system?.onFoot===false)return null;
  const items=person.items?.contents??person.items??[];
  return items.find(item=>portableFlamethrowerItem(item)&&!item.system.storedIn&&(item.system.quantity??1)===1&&(item.system.durability?.value??0)>0)??null;
}

// Carrying a PFT halves a pedestrian's movement speed in Classic (p. 49 note i),
// or caps movement at 5 squares/turn (12.5 mph) in Original (Deluxe 1985).
export function carriesPortableFlamethrower(items) {
  const list=items?.contents??items??[];
  return list.some(item=>portableFlamethrowerItem(item)&&!item.system.storedIn);
}

export function pftVehicleEffect({ruleset=CLASSIC_RULESET}={}) {
  return isDeluxeRuleset(ruleset)?DELUXE_PFT_SPEC.vehicleDamage:"none";
}

export function pftMaxSquaresPerTurn({ruleset=CLASSIC_RULESET}={}) {
  return isDeluxeRuleset(ruleset)?DELUXE_PFT_SPEC.maxSquaresPerTurn:null;
}

export function pftMovementSpeed(baseSpeedMph,{ruleset=CLASSIC_RULESET}={}) {
  finite(baseSpeedMph,"Pedestrian speed",{min:0});
  return isDeluxeRuleset(ruleset)?Math.min(baseSpeedMph,DELUXE_PFT_SPEC.maxSpeedMph):baseSpeedMph/2;
}

export function pftRules({ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return {...DELUXE_PFT_SPEC};
  return {
    vehicleDamage:"none",
    maxSquaresPerTurn:null,
    maxSpeedMph:null,
    halfSpeed:true,
    fireModifier:PFT_FIRE_MODIFIER,
    burnDuration:PFT_BURN_DURATION,
    layFlameSmoke:false
  };
}

// Anti-aircraft missile to-hit number: 7 against aerial targets, 11 against grounded targets (p. 48 note h).
export const antiAircraftTargetToHit=({aerial=false}={})=>aerial?ANTI_AIRCRAFT_AERIAL_TO_HIT:ANTI_AIRCRAFT_GROUND_TO_HIT;

// PFT cargo weight: 50 lb empty, 75 lb loaded (5 lb per shot; p. 48 note i).
export function pftCargoWeight(item) {
  const shots=finite(item?.system?.ammunition?.value??0,"PFT shots",{min:0,integer:true});
  return PFT_EMPTY_WEIGHT+shots*PFT_SHOT_WEIGHT;
}

// Random smoke alignment on PFT explosion (30-degree steps across the 180-degree
// symmetry of a smoke rectangle from a single Car Wars 1d6: 0, 30, 60, 90, 120, 150).
export function pftExplosionHeading(die) {
  return (finite(die,"PFT explosion alignment die",{min:1,max:6,integer:true})-1)*30;
}

// When a PFT wearer is hit, roll 1d6: on 1-2 the PFT (2 DP) is struck and
// absorbs damage up to its remaining DP; if fueled, roll a second 1d6 and on 1
// the PFT explodes (instantly fatal to the wearer + random smoke cloud).
export function pftInterception({amount,pftDP=0,strikeDie=6,explodeDie=null,hasFuel=true}) {
  finite(amount,"Incoming damage",{min:0,integer:true});
  finite(pftDP,"PFT DP",{min:0,integer:true});
  finite(strikeDie,"PFT hit die",{min:1,max:6,integer:true});
  if(explodeDie!==null)finite(explodeDie,"PFT explosion die",{min:1,max:6,integer:true});
  if(pftDP<=0||amount<=0||strikeDie>PFT_STRIKE_MAX) {
    return {hit:false,exploded:false,fatal:false,pftDamage:0,remainingPftDP:pftDP,overflow:amount};
  }
  if(hasFuel&&explodeDie!==null&&explodeDie<=PFT_EXPLODE_MAX) {
    return {hit:true,exploded:true,fatal:true,pftDamage:pftDP,remainingPftDP:0,overflow:0};
  }
  const pftDamage=Math.min(amount,pftDP);
  return {hit:true,exploded:false,fatal:false,pftDamage,remainingPftDP:pftDP-pftDamage,overflow:amount-pftDamage};
}
