// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23: a pedestrian may move any movable obstacle. Picking it up
// takes one turn, the carrier moves one square per turn and cannot use a
// weapon, and putting it down takes one turn. Fixed hazards such as potholes
// cannot be moved. Pure helpers only; no Foundry globals.
import {counterCorners} from "./geometry.mjs";
import {polygonsOverlapInterior} from "./terrain.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {phaseStamp} from "./hazards.mjs";
import {finite} from "./validation.mjs";

// One turn is five phases.
export const OBSTACLE_HANDLING_PHASES=5;
// One quarter-inch square per turn is the 2.5 mph pedestrian pace (p. 44).
export const OBSTACLE_CARRY_SPEED=2.5;
export const CARRYING_WEAPON_REFUSAL="Put the carried obstacle down before using a weapon.";

export const carryingObstacle=system=>Boolean(system?.carriedObstacle?.region);

// Saved terrain data of a Region a pedestrian may lift: an ordinary obstacle
// the GM has not marked immovable. Debris, rubble and fixed obstacles are not
// carried.
export const obstacleCarryable=terrain=>terrain?.kind==="obstacle"&&terrain.immovable!==true;

// True when the Region's interior overlaps the pedestrian's own quarter-inch
// square or one of the eight adjacent squares. `center` and `points` are in
// tabletop inches.
export function obstacleInReach(center,points) {
  finite(center?.x,"Pedestrian x");finite(center?.y,"Pedestrian y");
  return polygonsOverlapInterior(counterCorners({x:center.x,y:center.y,rotation:0},0.75,0.75),points);
}

// The refusal for starting a pick-up ("pickUp") or put-down ("putDown"), or
// null. The service and the sheet both use this text.
export function obstacleHandlingRefusal({system,state,participant=false,action}) {
  const data=system.pedestrian??{},active=Boolean(state?.active);
  if(system.onFoot===false)return "Leave the vehicle before handling an obstacle.";
  if(!controlsAvailable(system))return "This character cannot act.";
  // Encounter operations finish only in an encounter; between encounters a
  // stale one is cancelled when the next encounter starts.
  if(active&&(system.boarding?.encounter||system.personalOperation?.encounter))return "Finish the pending action before handling an obstacle.";
  if(active&&!participant)return "Include this pedestrian in the encounter.";
  if(active&&((data.pace==="rest"&&(data.restPhases??0)<Math.ceil((data.sprintPhases??0)/2))||data.standingUntil>phaseStamp(state)))return "Finish resting or standing up before handling an obstacle.";
  if(data.prone)return "Stand up before handling an obstacle.";
  if(active&&["sprint","crawl"].includes(data.pace))return "Finish sprinting or crawling before handling an obstacle.";
  if(action==="pickUp"&&carryingObstacle(system))return "This character is already carrying an obstacle.";
  if(action==="putDown"&&!carryingObstacle(system))return "This character is not carrying an obstacle.";
  return null;
}

const bounds=points=>{
  const xs=points.map(point=>point.x),ys=points.map(point=>point.y);
  return {x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2};
};
// Region shape source data (pixels) moved so that its bounding-box centre is
// at `center` (pixels). Supports the rectangle and polygon shapes terrain
// Regions accept.
export function shapesCenteredAt(shapes,center) {
  if(!Array.isArray(shapes)||shapes.length!==1)throw new RangeError("A carried obstacle needs exactly one shape.");
  finite(center?.x,"Drop x");finite(center?.y,"Drop y");
  const [shape]=shapes;
  if(shape?.type==="rectangle") {
    const width=finite(shape.width,"Rectangle width"),height=finite(shape.height,"Rectangle height");
    return [{...shape,x:Math.round(center.x-width/2),y:Math.round(center.y-height/2)}];
  }
  if(shape?.type==="polygon") {
    const values=shape.points,points=[];
    if(!Array.isArray(values)||values.length<6||values.length%2)throw new RangeError("Obstacle polygons need at least three points.");
    for(let index=0;index<values.length;index+=2)points.push({x:finite(values[index],"Polygon x"),y:finite(values[index+1],"Polygon y")});
    const middle=bounds(points),dx=Math.round(center.x-middle.x),dy=Math.round(center.y-middle.y);
    return [{...shape,points:points.flatMap(point=>[point.x+dx,point.y+dy])}];
  }
  throw new RangeError(`Region shape type "${shape?.type}" cannot be carried.`);
}
