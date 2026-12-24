// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37: a pedestrian moves through rubble one quarter-inch square per
// turn (one second), and only in phase 1. Pure helpers only; no Foundry globals.
import {detectTerrainRegions} from "./terrain.mjs";

export const RUBBLE_PHASE=1;
const SQUARE=0.25;

// Rubble Regions (from sceneTerrainRegions) whose interior the pedestrian's
// square overlaps anywhere along the straight path through the given poses,
// including a corner clipped between sampled positions. Uses the terrain
// detector's continuous swept-footprint search. Touching an edge is not being
// in rubble. Both game callers pass one pose: a step counts as rubble
// movement by its destination square only (Sacha's ruling, 2026-12-24), and
// "in rubble" reads the square where it stands. The swept form is kept so a
// longer path can be checked the same way, and stays covered by unit tests.
export function rubbleUnder(regions,poses) {
  const rubble=regions.filter(region=>region.kind==="rubble");
  if(!rubble.length||!poses.length)return [];
  const path=poses.map(pose=>({x:pose.x,y:pose.y,rotation:0}));
  const touched=new Set(detectTerrainRegions(path,{length:SQUARE,width:SQUARE},rubble).map(contact=>contact.region));
  return rubble.filter(region=>touched.has(region));
}

// The refusal for a step whose destination square is in rubble, or null. `phase` is
// the encounter phase (1-5), `movedThisTurn` the distance already moved (or
// declined) this turn, `declined` whether movement was declined earlier this
// turn, and `canMove` whether the pedestrian's pace and condition allow
// movement this turn at all.
export function rubbleStepRefusal({phase,movedThisTurn,canMove,declined=false}) {
  if(!canMove)return "This pedestrian cannot move this turn.";
  if(phase!==RUBBLE_PHASE)return "Pedestrians move through rubble only in phase 1 (Classic p. 37).";
  if(movedThisTurn>0||declined)return "A pedestrian moving through rubble moves one square per turn, and this pedestrian has already moved or finished moving this turn.";
  return null;
}
