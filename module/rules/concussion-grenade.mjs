// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 35, concussion grenade: 1 point of damage to pedestrians
// and exposed cyclists within 1", and a d6 effect roll for people within 2"
// (unconsciousness and stunning, from concussionEffects). Occupants behind
// intact armor are safe; a solid object between adds 5 to the roll; a
// doorway, a window or breached armor adds 3. Sacha (2026-12-24, Q1 and Q2 on
// #19): the armor that counts is on the side the blast hits, breached at 0,
// and a sidecar passenger is protected by the sidecar's armor the same way;
// +3 for an open door, a window or the GM's peeking cover, nothing for rubble.
import {choice,die,finite} from "./validation.mjs";
import {concussionEffects,effectDurations} from "./personal-effects.mjs";
import {withinBlastReach} from "./grenade-interactions.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {deluxeConcussionEffects,deluxeConcussionExposure} from "./deluxe/combat.mjs";

export const CONCUSSION_INJURY_RADIUS=1;
export const CONCUSSION_EFFECT_RADIUS=2;
export const CONCUSSION_TARGETS=Object.freeze(["onFoot","rider","occupant","inside"]);
// The roll bonuses p. 35 gives; only the best single one applies (the
// coordinator's reading, 2026-12-24).
export const CONCUSSION_BONUSES=Object.freeze([0,3,5]);

/**
 * How a concussion reaches one person. `kind`: on foot, an exposed cycle
 * rider, an occupant of a vehicle (a sidecar passenger included), or an
 * occupant of the vehicle it went off inside. `distance` in inches from the
 * blast to the person's counter (the vehicle's for riders and occupants).
 * `bonus` (0, 3 or 5): the best cover bonus found between. `shielded`: the
 * person is covered against the 1-point burst as other grenade bursts are
 * (p. 28). `armor` ("intact", "breached" or "unknown"), for occupants: the
 * armor on the side the blast hits. Returns {status: "clear"} (out of reach
 * or protected), {status: "gm", reason} or {status: "exposed", injury, bonus}.
 */
export function concussionExposure({kind,distance,bonus=0,shielded=false,armor="intact",ruleset=CLASSIC_RULESET}={}) {
  choice(kind,CONCUSSION_TARGETS,"concussion target");finite(distance,"Concussion distance",{min:0});
  choice(bonus,CONCUSSION_BONUSES,"concussion cover bonus");choice(shielded,[false,true],"concussion burst shielding");
  choice(armor,["intact","breached","unknown"],"vehicle armor");
  if(isDeluxeRuleset(ruleset))return deluxeConcussionExposure({kind,distance,bonus,shielded,armor});
  if(!withinBlastReach(distance,CONCUSSION_EFFECT_RADIUS))return {status:"clear",reason:"out of reach"};
  // Sacha (2026-12-23): a grenade going off inside a vehicle reaches every
  // occupant with its personal damage, with no vehicle armor between.
  if(kind==="inside")return {status:"exposed",injury:1,bonus:0};
  // Occupants behind breached armor take no 1-point injury (recorded reading:
  // the injury names pedestrians and exposed cyclists only).
  if(kind==="occupant")return armor==="intact"?{status:"clear",reason:"intact armor"}:armor==="breached"?{status:"exposed",injury:0,bonus:Math.max(3,bonus)}:{status:"gm",reason:"unknown armor"};
  return {status:"exposed",injury:!shielded&&withinBlastReach(distance,CONCUSSION_INJURY_RADIUS)?1:0,bonus};
}

/** The effect clocks, in phases, for an exposed person's d6 roll. */
export function concussionOutcome(exposure,roll,{ruleset=CLASSIC_RULESET}={}) {
  if(exposure?.status!=="exposed")throw new RangeError("Only an exposed person rolls for concussion.");
  if(isDeluxeRuleset(ruleset))return effectDurations(deluxeConcussionEffects(die(roll),exposure.bonus));
  const cover={0:"open",3:"opening",5:"solid"}[choice(exposure.bonus,CONCUSSION_BONUSES,"concussion cover bonus")];
  return effectDurations(concussionEffects(die(roll),cover));
}
