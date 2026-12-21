// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37: a pedestrian moves through rubble one quarter-inch square per
// turn (one second), and only in phase 1. Pure helpers only; no Foundry globals.
import {counterCorners} from "./geometry.mjs";
import {polygonsOverlapInterior} from "./terrain.mjs";

export const RUBBLE_PHASE=1;
const SQUARE=0.25;

// Rubble Regions (from sceneTerrainRegions) whose interior overlaps the
// pedestrian's square at any of the given poses. Touching an edge is not
// being in rubble.
export function rubbleUnder(regions,poses) {
  return regions.filter(region=>region.kind==="rubble"&&poses.some(pose=>polygonsOverlapInterior(counterCorners({x:pose.x,y:pose.y,rotation:0},SQUARE,SQUARE),region.points)));
}

// The refusal for a step that starts in or enters rubble, or null. `phase` is
// the encounter phase (1-5), `movedThisTurn` the distance already moved (or
// declined) this turn, and `canMove` whether the pedestrian's pace and condition allow
// movement this turn at all.
export function rubbleStepRefusal({phase,movedThisTurn,canMove}) {
  if(!canMove)return "This pedestrian cannot move this turn.";
  if(phase!==RUBBLE_PHASE)return "Pedestrians move through rubble only in phase 1 (Classic p. 37).";
  if(movedThisTurn>0)return "A pedestrian moving through rubble moves one square per turn, and this pedestrian has already moved or finished moving this turn.";
  return null;
}
