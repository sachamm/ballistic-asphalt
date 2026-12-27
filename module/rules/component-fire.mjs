// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: damage to a power plant, flamethrower or flaming oil jet can set the vehicle on fire that turn.
import {die} from "./validation.mjs";
import {gasEngineItem} from "./gasoline.mjs";
import {fireInsulated} from "./fire-insulation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeFireChance} from "./deluxe/combat.mjs";

export const FIRE_PRONE_KINDS=["plant","reservePlant","flame","burningOil"];
export const COMPONENT_FIRE_CHANCE=2;
export const HOT_COMPONENT_FIRE_CHANCE=4;

// The chance in 6 one hit gives: nothing unless enemy fire (a weapon hit, or a flaming-oil field) damaged such a
// component; more when the fire itself was a laser, flamethrower or flaming oil. `damaged` are the items that lost DP.
export function componentFireChance(hit,damaged,{ruleset=CLASSIC_RULESET}={}) {
  if(hit.collision||!(hit.weapon||hit.flamingOil))return 0;
  // A combustion engine has its own printed fire chance (Compendium 1990 p. 32; gasoline.mjs), rolled in its place.
  // An insulated weapon cannot set the vehicle on fire (Compendium 1990 p. 86).
  if(!damaged.some(item=>FIRE_PRONE_KINDS.includes(item.system.kind)&&item.system.location!=="cargo"&&!gasEngineItem(item)&&!(item.type==="weapon"&&fireInsulated(item.system))))return 0;
  const thermal=Boolean(hit.laser||hit.flamethrower||hit.flamingOil);
  if(isDeluxeRuleset(ruleset))return deluxeFireChance({exposedComponentHit:true,exposedComponentThermal:thermal}).componentChance;
  return thermal?HOT_COMPONENT_FIRE_CHANCE:COMPONENT_FIRE_CHANCE;
}

// The turn's mark on the vehicle, kept at the turn's highest chance: one roll is made at the end of the turn.
export function componentFireMark(hit,damaged,{turn,previous=null,ruleset=CLASSIC_RULESET}) {
  const chance=componentFireChance(hit,damaged,{ruleset});
  if(!chance)return null;
  return {turn,chance:Math.max(chance,previous?.turn===turn?previous.chance??0:0)};
}

export const componentFireDue=(mark,turn)=>mark?.turn===turn?mark.chance??0:0;
export const componentIgnites=(chance,rolled)=>chance>0&&die(rolled)<=chance;
export function turnFireChance({thermalDamage=0,mark=null,turn,ruleset=CLASSIC_RULESET}={}) {
  const due=componentFireDue(mark,turn);
  if(isDeluxeRuleset(ruleset)) {
    return deluxeFireChance({
      thermalDamage,
      exposedComponentHit:due>0,
      exposedComponentThermal:due>=HOT_COMPONENT_FIRE_CHANCE
    }).chance;
  }
  return due;
}
