// SPDX-License-Identifier: GPL-3.0-only
// Classic (2014) p. 35, concussion grenade: 1 point of damage to pedestrians
// and exposed cyclists within 1", and a d6 effect roll for people within 2"
// (unconsciousness and stunning, from concussionEffects). Occupants behind
// intact armor are safe; a solid object between adds 5 to the roll; a
// doorway, a window or breached armor adds 3. Cases this slice cannot decide
// (openings, breached armor, the GM's peeking or rubble cover, a sidecar
// passenger) go to the GM, never to immunity.
import {choice,die,finite} from "./validation.mjs";
import {concussionEffects,effectDurations} from "./personal-effects.mjs";
import {withinBlastReach} from "./grenade-interactions.mjs";

export const CONCUSSION_INJURY_RADIUS=1;
export const CONCUSSION_EFFECT_RADIUS=2;
export const CONCUSSION_TARGETS=Object.freeze(["onFoot","rider","occupant","inside"]);

/**
 * How a concussion reaches one person. `kind`: on foot, an exposed cycle
 * rider, an occupant of a vehicle, or an occupant of the vehicle it went off
 * inside. `distance` in inches from the blast to the person's counter (the
 * vehicle's for riders and occupants). `cover` ("open", "solid" or
 * "unresolved") for people outside a vehicle; `armor` ("intact", "breached"
 * or "unknown") for occupants: the vehicle's armor on the side facing the
 * blast. Returns {status: "clear"} (out of reach or protected), {status:
 * "gm", reason} or {status: "exposed", injury, cover}.
 */
export function concussionExposure({kind,distance,cover="open",armor="intact"}={}) {
  choice(kind,CONCUSSION_TARGETS,"concussion target");finite(distance,"Concussion distance",{min:0});
  choice(cover,["open","solid","unresolved"],"concussion cover");choice(armor,["intact","breached","unknown"],"vehicle armor");
  if(!withinBlastReach(distance,CONCUSSION_EFFECT_RADIUS))return {status:"clear",reason:"out of reach"};
  // Sacha (2026-12-23): a grenade going off inside a vehicle reaches every
  // occupant with its personal damage, with no vehicle armor between.
  if(kind==="inside")return {status:"exposed",injury:1,cover:"open"};
  if(kind==="occupant")return armor==="intact"?{status:"clear",reason:"intact armor"}:{status:"gm",reason:armor==="breached"?"breached armor":"unknown armor"};
  if(cover==="unresolved")return {status:"gm",reason:"cover"};
  return {status:"exposed",injury:cover==="open"&&withinBlastReach(distance,CONCUSSION_INJURY_RADIUS)?1:0,cover};
}

/** The effect clocks, in phases, for an exposed person's d6 roll. */
export function concussionOutcome(exposure,roll) {
  if(exposure?.status!=="exposed")throw new RangeError("Only an exposed person rolls for concussion.");
  return effectDurations(concussionEffects(die(roll),exposure.cover));
}
