// SPDX-License-Identifier: GPL-3.0-only
// Issue #225: the scene reads behind a 3D line-of-fire check through clouds. The geometry is in rules/cloud-lines.mjs.
import {cloudLineDistance,cloudLinePenalty,cloudVolumes,targetHeight} from "../rules/cloud-lines.mjs";
import {zonePolygons} from "../rules/hazards.mjs";
import {isHotSmokeField} from "../rules/sand-and-hot-smoke.mjs";
import {activeRuleset} from "./ruleset.mjs";

// Tear gas affects weapon and laser fire as smoke does (Classic p. 36).
// A flame cloud blocks fire as a paint cloud does, alight or not (Compendium 1990 p. 79).
const CLOUD_KINDS=["smoke","paint","burningOil","irritant","flameCloud","flameMist"];

// Every smoke, paint, burning-oil and tear gas cloud on the scene (or only `kinds`), on any level, as volumes from its level's
// floor (Level.elevation.bottom). `roadZones` is gameplay's field reader, called with `state` (the current encounter
// when omitted) and without a counter, so no level is filtered.
export function sceneCloudVolumes(scene,scale,roadZones,{state,kinds=CLOUD_KINDS}={}) {
  const zones=roadZones(scene,scale,state).filter(zone=>kinds.includes(zone.data.kind)).flatMap(zone=>zonePolygons(zone).map(polygon=>({polygon,levels:zone.levels})));
  return cloudVolumes(zones,sceneLevelFloors(scene));
}
// Every hot smoke cloud on the scene (Catalog from Hell pp. 19, 38), which blocks IR lasers and IR vision.
export function sceneHotSmokeVolumes(scene,scale,roadZones,{state}={}) {
  const zones=roadZones(scene,scale,state).filter(zone=>isHotSmokeField(zone.data)).flatMap(zone=>zonePolygons(zone).map(polygon=>({polygon,levels:zone.levels})));
  return cloudVolumes(zones,sceneLevelFloors(scene));
}
// The floor elevation in feet of each of a scene's levels, by id.
export function sceneLevelFloors(scene) {
  // Scene.levels is a keyed collection: its keys are the level ids a Drawing's levels name. Foundry's Collection
  // iterates its values, so the id and level pairs are read through entries().
  const floors=new Map();
  for(const [id,level] of scene.levels instanceof Map?scene.levels.entries():[]){const bottom=level?.elevation?.bottom;floors.set(id,Number.isFinite(bottom)?bottom:0);}
  return floors;
}

// 2036 chaff has a fixed penalty per cloud. A missile crossing one
// cloud over multiple phases must remember that drawing only once.
export function radarPath(scene,scale,roadZones,state,start,end,missile={}) {
  const seen=new Set(missile?.chaffClouds??[]),ordinary=[];
  for(const zone of roadZones(scene,scale,state)) {
    if(zone.data.kind!=="chaff")continue;
    if(!zone.data.distanceRocket){ordinary.push(zone);continue;}
    if(cloudLineDistance(start,end,sceneCloudVolumes(scene,scale,()=>[zone],{state,kinds:["chaff"]}))>0)
      seen.add(zone.drawing.id);
  }
  const chaff=(missile?.chaff??0)+cloudLineDistance(start,end,sceneCloudVolumes(scene,scale,()=>ordinary,{state,kinds:["chaff"]}));
  return {chaff,chaffClouds:[...seen]};
}

// The floor elevation in feet of a scene level, 0 for none or one the scene no longer has.
export function levelFloor(scene,levelId) {
  const bottom=levelId!=null&&scene.levels instanceof Map?scene.levels.get(levelId)?.elevation?.bottom:undefined;
  return Number.isFinite(bottom)?bottom:0;
}

// A counter's persisted elevation in feet, 0 when it records none; the GM's elevation edits are read as they are.
export function counterElevation(token) {
  const value=token?.toObject?.(true)?.elevation??token?.elevation;
  return Number.isFinite(value)?value:0;
}

// Issue #229: the ground distance of a grenade's throw or launch line inside clouds, from `height` above the firing
// counter (#225 heights), and `climbed` feet more for a climber, down to the target square at the specified offset from the counter's elevation. No field reader, no clouds.
export function groundTargetCloudDistance({scene,scale,roadZones,state,token,origin,target,height,climbed=0,targetOffset=0}) {
  if(!roadZones)return 0;
  const floor=counterElevation(token);
  return cloudLineDistance({...origin,z:floor+climbed+height},{...target,z:floor+targetOffset+targetHeight({ground:true})},sceneCloudVolumes(scene,scale,roadZones,{state}));
}
export function groundTargetCloudPenalty({scene,scale,roadZones,state,token,origin,target,height,climbed=0,targetOffset=0,ruleset}) {
  if(!roadZones)return 0;
  const floor=counterElevation(token);
  return cloudLinePenalty({...origin,z:floor+climbed+height},{...target,z:floor+targetOffset+targetHeight({ground:true})},sceneCloudVolumes(scene,scale,roadZones,{state}),{ruleset:ruleset??activeRuleset(state)});
}
export function groundTargetHotSmokeDistance({scene,scale,roadZones,state,token,origin,target,height,climbed=0,targetOffset=0}) {
  if(!roadZones)return 0;
  const floor=counterElevation(token);
  return cloudLineDistance({...origin,z:floor+climbed+height},{...target,z:floor+targetOffset+targetHeight({ground:true})},sceneHotSmokeVolumes(scene,scale,roadZones,{state}));
}
