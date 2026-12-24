// SPDX-License-Identifier: GPL-3.0-only
// Issue #225: the scene reads behind a 3D line-of-fire check through clouds. The geometry is in rules/cloud-lines.mjs.
import {cloudVolumes} from "../rules/cloud-lines.mjs";
import {counterCorners} from "../rules/geometry.mjs";

const CLOUD_KINDS=["smoke","paint","burningOil"];

// Every smoke, paint and burning-oil cloud on the scene, on any level, as volumes from its level's floor
// (Level.elevation.bottom). `roadZones` is gameplay's field reader, called without a counter so no level is filtered.
export function sceneCloudVolumes(scene,scale,roadZones) {
  // Scene.levels is a keyed collection: its keys are the level ids a Drawing's levels name. Foundry's Collection
  // iterates its values, so the id and level pairs are read through entries().
  const floors=new Map();
  for(const [id,level] of scene.levels instanceof Map?scene.levels.entries():[]){const bottom=level?.elevation?.bottom;floors.set(id,Number.isFinite(bottom)?bottom:0);}
  const zones=roadZones(scene,scale).filter(zone=>CLOUD_KINDS.includes(zone.data.kind)).map(zone=>({polygon:counterCorners(zone.pose,zone.length,zone.width),levels:zone.levels}));
  return cloudVolumes(zones,floors);
}

// A counter's persisted elevation in feet, 0 when it records none; the GM's elevation edits are read as they are.
export function counterElevation(token) {
  const value=token?.toObject?.(true)?.elevation??token?.elevation;
  return Number.isFinite(value)?value:0;
}
