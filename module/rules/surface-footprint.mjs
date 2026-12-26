// SPDX-License-Identifier: GPL-3.0-only
// The road surface under a vehicle's counter (issue #245). Classic (2014) has no rule for a vehicle on two
// surfaces at once (p. 23 off-road, p. 6 optional shoulders), so this follows Sacha's house rule of 2026-12-23:
// - A vehicle is on the worst surface any part of its counter is on: paved, then road shoulder, then gravel, then off-road.
// - If its wheels are on different surfaces it is straddling, which adds +D1 to maneuvers only, once in all.
// - The wheels are the counter's corners: four for a car or six-wheeler, three for a trike (the single wheel at
//   the centre of its end), two for a cycle (front and rear centres).
// - Ground no surface Region covers takes the scene's unmarked-ground setting: road or off-road.
// Pure helpers only: callers pass rule regions (sceneTerrainRegions) and counter poses in inches.
import {SURFACE_KINDS} from "./terrain-scene.mjs";
import {pointInPolygon,polygonsOverlapInterior} from "./terrain.mjs";
import {counterCorners,counterPoint} from "./geometry.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {choice} from "./validation.mjs";

// The scene flag (flags.ballistic-asphalt.unmarkedGround) and the surface each setting gives.
export const UNMARKED_GROUND_FLAG="unmarkedGround";
export const UNMARKED_GROUND={road:"paved",offroad:"offroad"};
// The default when a scene has surface Regions but no setting: unmarked ground is road.
export const DEFAULT_UNMARKED_GROUND="road";
// A saved setting, or null when the scene has none.
export const unmarkedGroundSetting=value=>value===undefined||value===null||value===""?null:choice(value,Object.keys(UNMARKED_GROUND),"unmarked ground setting");

const rank=kind=>SURFACE_KINDS.indexOf(kind);
export const worstSurface=kinds=>kinds.reduce((worst,kind)=>worst===null||rank(kind)>rank(worst)?kind:worst,null);

// Points sit a hair inside the counter, so a Region that only meets the counter's edge does not count, as
// edge-to-edge contact counts for nothing elsewhere in the terrain rules.
const INSET=1e-6;
const inset=size=>Math.max(0,size/2-INSET);

// Where each named wheel position (wheelPositions in rules/vehicles.mjs) sits on the counter, as forward and
// right offsets in half lengths and half widths: corners, or the centre of an end for a single wheel.
const WHEEL_OFFSETS={front:[1,0],rear:[-1,0],"front-left":[1,-1],"front-right":[1,1],"rear-left":[-1,-1],"rear-right":[-1,1]};
// Whether a wheel position is one wheelPoint can place.
export function knownWheelPosition(position) {
  return typeof position==="string"&&Object.hasOwn(WHEEL_OFFSETS,position);
}
// The counter point a named wheel stands on. A six-wheeler's second rear pair shares the rear corners.
export function wheelPoint(pose,{length,width},position) {
  const offset=Object.hasOwn(WHEEL_OFFSETS,position)?WHEEL_OFFSETS[position]:null;
  if(!offset)throw new RangeError(`Unknown wheel position: ${position}.`);
  return counterPoint(pose,offset[0]*inset(length),offset[1]*inset(width));
}
// The counter points its wheels stand on, front first. A trike has its single wheel at the front, or at the rear
// when reversed (as wheelPositions names them).
export function wheelPoints(pose,{length,width,body,reversed=false}) {
  const family=vehicleFamily(body);
  const positions=family==="cycle"?["front","rear"]:family==="trike"?(reversed?["front-left","front-right","rear"]:["front","rear-left","rear-right"]):["front-left","front-right","rear-left","rear-right"];
  return positions.map(position=>wheelPoint(pose,{length,width},position));
}

// Sample points over the counter (its corners, edge midpoints, quarter points and centre), used to find ground
// that no surface Region covers. Regions themselves are found by overlap with the whole counter.
const FORWARD=[-1,-0.5,0,0.5,1],ACROSS=[-1,0,1];
function samplePoints(pose,{length,width}) {
  const forward=inset(length),side=inset(width);
  return FORWARD.flatMap(f=>ACROSS.map(r=>counterPoint(pose,f*forward,r*side)));
}

const surfaceRegions=regions=>{
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  return regions.filter(region=>SURFACE_KINDS.includes(region.kind));
};
const surfaceAt=(surfaces,point,ground)=>worstSurface(surfaces.filter(region=>pointInPolygon(point,region.points)).map(region=>region.kind))??ground;

// Whether the surface rules apply on a scene: it has a surface Region, or the GM chose an unmarked-ground setting.
// Otherwise (an older scene that uses neither) the GM's recorded surface stands, as before.
export const surfaceRulesApply=(regions,setting)=>surfaceRegions(regions).length>0||unmarkedGroundSetting(setting)!==null;

// The surface under a counter at `pose`. `shape` is {length, width, body, reversed}; `setting` the scene's
// unmarked-ground setting (null: the default). Returns {surface, straddling, wheels, regions, uncovered}.
export function footprintSurface(regions,pose,shape,setting=null) {
  const surfaces=surfaceRegions(regions),ground=UNMARKED_GROUND[unmarkedGroundSetting(setting)??DEFAULT_UNMARKED_GROUND];
  const footprint=counterCorners(pose,shape.length,shape.width);
  const under=surfaces.filter(region=>polygonsOverlapInterior(footprint,region.points));
  const uncovered=samplePoints(pose,shape).some(point=>!surfaces.some(region=>pointInPolygon(point,region.points)));
  const wheels=wheelPoints(pose,shape).map(point=>surfaceAt(surfaces,point,ground));
  return {
    surface:worstSurface([...under.map(region=>region.kind),...(uncovered?[ground]:[]),...wheels]),
    straddling:new Set(wheels).size>1,
    wheels,
    // A Region of several shapes is named once.
    regions:[...new Map(under.map(({id,name,kind})=>[id,{id,name,kind}])).values()],
    uncovered
  };
}

// The surface a move uses: the worst under the counter at any pose along it, and straddling if its wheels are on
// different surfaces at any pose. Null when the surface rules do not apply on the scene.
export function surfaceAlong(regions,poses,shape,setting=null) {
  if(!surfaceRulesApply(regions,setting))return null;
  if(!Array.isArray(poses)||!poses.length)throw new RangeError("A move needs at least one counter pose.");
  const each=poses.map(pose=>footprintSurface(regions,pose,shape,setting));
  const regionsSeen=new Map(each.flatMap(result=>result.regions).map(region=>[region.id,region]));
  return {surface:worstSurface(each.map(result=>result.surface)),straddling:each.some(result=>result.straddling),regions:[...regionsSeen.values()]};
}

// Straddling adds one difficulty level to a maneuver, never to straight movement or a hazard.
export const straddleDifficulty=(kind,straddling)=>straddling&&kind!=="straight"&&kind!=="hazard"?1:0;
