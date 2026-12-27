// SPDX-License-Identifier: GPL-3.0-only
// Picking up a live timed grenade and throwing it (a house rule Sacha decided
// on 2026-12-23, issue #17; docs/rules-sources.md). Only a person on foot, only
// a timed grenade lying on the ground, within the reach the obstacle pick-up
// uses. One action covers the pick-up and the throw; the timer keeps running.
import {obstacleInReach} from "./obstacle-carrying.mjs";

// The obstacle pick-up reach, unchanged: the grenade's point lies strictly
// inside the pedestrian's own quarter-inch square or one of the eight around it
// (a 0.75-inch square centred on the pedestrian; its boundary is out of reach).
export const grenadeInReach=(center,point)=>obstacleInReach(center,[point,point,point]);

// The refusal for picking up this grenade, or null. `level` is the
// pedestrian's scene level (null without levels); `center` their position.
export function grenadePickupRefusal(grenade,{scene,level=null,elevation=0,center}) {
  if(!grenade)return "Choose a live grenade lying on the ground.";
  if(grenade.charge)return "A discharger's charge cannot be picked up.";
  if(grenade.insideVehicle)return "That grenade lies inside a vehicle; only its occupants can throw it out.";
  if(grenade.status!=="landed")return "A grenade in flight can't be picked up.";
  if(grenade.heldBy)return "That grenade is already in someone's hands.";
  if(grenade.fuse!=="timer")return "Only a timed grenade can be picked up.";
  if(grenade.scene!==scene||(grenade.level??null)!==(level??null))return "That grenade is not on this character's scene and level.";
  if((grenade.elevation??0)!==elevation)return "That grenade is out of reach at a different elevation.";
  if(!grenadeInReach(center,grenade.position))return "That grenade is out of reach: it must lie in this character's quarter-inch square or an adjacent one.";
  return null;
}

// Whether the timer runs out at the end of this phase, before a throw can
// carry the grenade away: it then goes off in the holder's hands.
export const timerEndsWhileHeld=(grenade,now)=>grenade.detonatesAt<=now;
