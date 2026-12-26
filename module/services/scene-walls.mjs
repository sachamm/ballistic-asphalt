// SPDX-License-Identifier: GPL-3.0-only
// Wall checks read the walls of the counter's own scene and level, whatever the resolving GM's canvas shows (#218).
// Foundry v14 keeps each Level's edges on the Level document (Level#edges); Scene#initializeEdges builds them from
// the scene's Wall documents, and the Wall documents keep them current afterwards, for any scene, viewed or not.
// PointSourcePolygon.testCollision takes the Level to test in and only falls back to canvas.level (the level the
// client views) when none is given. Edges that only canvas placeables add, such as darkness sources, are not part of
// these checks.
import {sceneById} from "./encounter-scene.mjs";
import {regionOutline} from "./terrain-regions.mjs";
import {sceneTerrainRegions,regionElevationIncludes} from "../rules/terrain-scene.mjs";
import {isArenaWall,wallsOnLine,heavyWallRefusal,lowWallFireRefusal,lowWallBlastCover} from "../rules/arena-walls.mjs";

const ID="ballistic-asphalt";
// Scene pixels per tabletop inch (15 ft), as token poses are scaled.
export const tabletopScale=scene=>scene.grid.size*15/scene.grid.distance;

const levelId=token=>token?.toObject?.(true)?.level??token?.level??null;
// Where a counter's walls are: its scene and level, and its elevation for arena-wall Regions.
export const wallsAt=token=>({scene:token?.parent??null,level:levelId(token),elevation:token?.toObject?.(true)?.elevation??null});

// Arena-wall Regions (#12: fixed obstacles with the low or heavy wall option) on a scene, in scene pixels, for a
// level and elevation as terrain is read (terrainRegionSources). A Region whose shape can't be read is left out,
// as movement leaves it out; the Region form tells the GM.
export function arenaWallRegions({scene,level=null,elevation=null,levels=[],breachLimits=null}) {
  const where=typeof scene==="string"?sceneById(scene):scene;
  // Most scenes have no arena wall: stop before any Region is copied or outlined.
  const prior=region=>breachLimits?.get(region.id)?.collapseAt?breachLimits.get(region.id):null;
  const tagged=(where?.regions?.contents??[]).filter(region=>prior(region)||isArenaWall((region.flags??region.toObject(true).flags)?.[ID]?.terrain));
  if(!tagged.length)return [];
  const sources=tagged.flatMap(region=>{
    const source=region.toObject(true),terrain=prior(region)??source.flags?.[ID]?.terrain;
    if(!isArenaWall(terrain))return [];
    if(level!=null&&typeof region.includedInLevel==="function"&&!region.includedInLevel(level))return [];
    // `levels` (a blast's levels): a Region on none of them is left out, as walls on other levels are.
    if(levels?.length&&typeof region.includedInLevel==="function"&&!levels.some(entry=>region.includedInLevel(entry)))return [];
    if(elevation!=null&&!regionElevationIncludes(source.elevation,elevation))return [];
    const outline=regionOutline(region),limit=breachLimits?.get(region.id);
    const atBlast=Number.isInteger(limit)&&Array.isArray(terrain.breaches)?{...terrain,breaches:terrain.breaches.slice(0,limit)}:terrain;
    return [{id:region.id,name:source.name??region.name,shapes:source.shapes,terrain:atBlast,...(outline?{outline}:{})}];
  });
  return sceneTerrainRegions(sources,1).regions;
}
// The arena walls a line (scene pixels) crosses there: {low, heavy} lists of {id, name}.
// An error while reading the Regions is marked `wallsUnreadable`, like unreadable Foundry walls (below).
export function arenaWallsBetween(where,origin,destination) {
  let regions;
  try{regions=arenaWallRegions(where);}
  catch(error){throw unreadable(`The arena walls on the counter's scene can't be read: ${error?.message??error}.`);}
  return wallsOnLine(regions,origin,destination);
}
// Why arena walls refuse a shot along a line (scene pixels), naming the wall, or null. `shot` is {part, target, firer}
// (lowWallFireRefusal); a heavy wall blocks whatever the shot.
export function arenaWallFireRefusal(where,origin,destination,shot={}) {
  const walls=arenaWallsBetween(where,origin,destination);
  return heavyWallRefusal(walls.heavy)??lowWallFireRefusal({low:walls.low,...shot});
}
// Whether a low arena wall shields a pedestrian from a blast: they are lying down, not peeking, and the line from the
// blast to them (tabletop inches) crosses the wall. `levels` are the blast's; `where` instead names the pedestrian's
// own level and elevation (wallsAt). The coordinator's reading: the wall is then solid cover, so it also gives the
// concussion +5 and leaves no line to a flash.
export function lowWallShields(scene,levels,origin,pose,system,{where={scene,levels},scale=null}={}) {
  if(system?.onFoot===false||system?.pedestrian?.prone!==true||system.pedestrian.cover==="peeking")return false;
  scale??=tabletopScale(scene);
  return lowWallBlastCover({low:arenaWallsBetween(where,{x:origin.x*scale,y:origin.y*scale},{x:pose.x*scale,y:pose.y*scale}).low,prone:true});
}
// Heavy-wall outlines as wall segments in tabletop inches, {id, a, b}, for line checks that work on segments.
export function arenaWallSegments(where,scale,{wall="heavy"}={}) {
  return arenaWallRegions(where).filter(region=>region.wall===wall).flatMap(region=>region.points.map((point,index,points)=>{
    const next=points[(index+1)%points.length];
    return {id:`${region.id}:${region.section===undefined?"":region.section+":"}${index}`,region:region.id,name:region.name,a:{x:point.x/scale,y:point.y/scale},b:{x:next.x/scale,y:next.y/scale}};
  }));
}

// Whether a wall that blocks sight lies between two points (in scene pixels) on this scene and level. A heavy arena
// wall (Classic p. 5) blocks like a Foundry wall; a low wall never does.
// `scene` is a Scene or its id; `level` a Level id. Throws when the walls can't be read rather than reading
// another scene's.
// A refusal because the walls can't be read is marked `wallsUnreadable`, so a burst can leave that pedestrian to the GM
// while any other error still fails loudly.
const unreadable=message=>Object.assign(new Error(message),{wallsUnreadable:true});
export function wallBlocksSight({scene,level,elevation=null},origin,destination,{arena=true}={}) {
  if(arena&&arenaWallsBetween({scene,level,elevation},origin,destination).heavy.length)return true;
  const where=typeof scene==="string"?sceneById(scene):scene;
  if(!where)throw unreadable("The counter's scene can't be found, so its walls can't be checked.");
  const levelDocument=level?where.levels?.get?.(level):null;
  if(level&&!levelDocument)throw unreadable(`The counter's level can't be found on ${where.name??"its scene"}, so its walls can't be checked.`);
  const viewed=globalThis.canvas?.scene===where;
  if(!levelDocument&&!viewed)throw unreadable(`The walls on ${where.name??"the counter's scene"} can't be read for a counter with no scene level while the GM views another scene.`);
  // A no-op once the scene's edges are built (Scene#initializeEdges returns at once when initialized).
  where.initializeEdges?.();
  return CONFIG.Canvas.polygonBackends.sight.testCollision(origin,destination,{type:"sight",mode:"any",...(levelDocument?{level:levelDocument}:{})});
}
