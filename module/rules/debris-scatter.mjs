// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 22: an exploding car scatters five debris counters around the
// blast. A counter that misses the board or lands on another counter is
// dropped again, and each one is aligned with the road grid as closely as
// possible. Sacha (2026-12-24): the system places them at random, in a
// circular spread centred on the blast with a wide spread and its most likely
// distance about 1" out. Implementation choice: uniform direction, and a
// distance in inches from a gamma distribution with shape 2 and scale 1
// (mode 1", mean 2", standard deviation about 1.4"). All lengths here are in
// inches; the caller converts to and from scene pixels.
import {counterCorners} from "./geometry.mjs";
import {PRODUCED_COUNTER,polygonsOverlapInterior} from "./terrain.mjs";
import {finite} from "./validation.mjs";

export const SCATTER_COUNT=5;
// Drops tried per counter before it is reported as not placed.
export const SCATTER_MAX_DROPS=25;
const GRID=0.25;
const EPSILON=1e-9;

// Every double below 1 (the largest is 1 - 2^-53).
const unit=(value,name)=>finite(value,name,{min:0,max:1-Number.EPSILON/2});

/**
 * The scatter distance in inches for two uniform draws in [0, 1): the sum of
 * two unit exponentials, -ln(1-u1) - ln(1-u2), which is gamma(2, 1). Using
 * 1-u keeps a draw of exactly 0 finite (it gives 0, not infinity).
 */
export function scatterDistance(u1,u2) {
  unit(u1,"First scatter draw");unit(u2,"Second scatter draw");
  return 0-Math.log((1-u1)*(1-u2));
}

// The nearest centre that puts a counter's edges on the quarter-inch grid:
// an odd number of eighths across its 1/4" width, whole quarters along its
// 1/2" length. A tie (to rounding error) goes north or west.
const snap=(value,offset)=>Math.round((value-offset)/GRID-1e-9)*GRID+offset;

/**
 * One drop: four uniform draws in [0, 1) give the distance (u1, u2), the
 * direction (u3, clockwise from north, as counter rotations are) and the
 * orientation (u4: below 1/2 the long side runs north-south, rotation 0;
 * otherwise east-west, rotation 90). Returns the snapped pose and its corners.
 */
export function scatterDrop(center,{u1,u2,u3,u4}) {
  finite(center?.x,"Blast x");finite(center?.y,"Blast y");
  const distance=scatterDistance(u1,u2),angle=2*Math.PI*unit(u3,"Direction draw"),rotation=unit(u4,"Orientation draw")<0.5?0:90;
  const x=center.x+distance*Math.sin(angle),y=center.y-distance*Math.cos(angle);
  const half=GRID/2,pose=rotation===0?{x:snap(x,half),y:snap(y,0),rotation}:{x:snap(x,0),y:snap(y,half),rotation};
  const {long,short}=PRODUCED_COUNTER.debris;
  return {pose,distance,corners:counterCorners(pose,long,short)};
}

const inside=(bounds,corners)=>!bounds||corners.every(({x,y})=>x>=bounds.x-EPSILON&&y>=bounds.y-EPSILON&&x<=bounds.x+bounds.width+EPSILON&&y<=bounds.y+bounds.height+EPSILON);

/**
 * Drops `count` debris counters around `center`. `bounds` ({x, y, width,
 * height}, or null for none) is the board (any position, no negative size); `blockers` are the polygons of the
 * counters already on the table. A drop off the board or overlapping a
 * blocker or an earlier counter of this scatter is made again, up to
 * `maxDrops` times per counter; a counter still not placed is null.
 * `allowed(pose)` may refuse a landing for a rule of its own, which is made
 * again too. `uniform()` returns draws in [0, 1). Returns {placed: [pose or null],
 * corners: [polygon or null]}.
 */
export function placeScatter({center,bounds=null,blockers=[],allowed=()=>true,uniform,count=SCATTER_COUNT,maxDrops=SCATTER_MAX_DROPS}) {
  if(typeof uniform!=="function")throw new TypeError("Scatter needs a source of uniform draws.");
  finite(count,"Counter count",{min:0,integer:true});finite(maxDrops,"Drops per counter",{min:1,integer:true});
  if(bounds)for(const key of ["x","y","width","height"])finite(bounds[key],`Board ${key}`,key==="width"||key==="height"?{min:0}:{});
  if(!Array.isArray(blockers))throw new RangeError("Blockers must be an array of polygons.");
  const taken=[...blockers],placed=[],corners=[];
  for(let index=0;index<count;index++) {
    let found=null;
    for(let drop=0;drop<maxDrops&&!found;drop++) {
      const candidate=scatterDrop(center,{u1:uniform(),u2:uniform(),u3:uniform(),u4:uniform()});
      if(inside(bounds,candidate.corners)&&allowed(candidate.pose)&&!taken.some(polygon=>polygonsOverlapInterior(candidate.corners,polygon)))found=candidate;
    }
    placed.push(found?found.pose:null);corners.push(found?found.corners:null);
    if(found)taken.push(found.corners);
  }
  return {placed,corners};
}
