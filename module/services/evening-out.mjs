// SPDX-License-Identifier: GPL-3.0-only
// Evening-out (Classic p. 14): the owner's D0 alignment of a counter that has
// come out of a maneuver parallel to the grid lines.
import {evenOutPose,parallelToGrid} from "../rules/evening-out.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {zoneContact} from "../rules/hazards.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";

// The phase key recorded by a maneuver move, read by the evening-out command.
export const maneuverRecord=phase=>({maneuverPhase:phase});

// Why the vehicle cannot even out now, or null. `local` is this phase's
// movement state and `phase` the current phase key.
export function evenOutRefusal(local,phase) {
  if(local.crash)return "A vehicle with a pending crash cannot even out.";
  if(local.special)return "Finish the special maneuver before evening out.";
  if(local.maneuverPhase!==phase)return "Evening-out follows a maneuver made this phase.";
  if(local.evenedOut===phase)return "This vehicle has already evened out this phase.";
  return null;
}

// Terrain Regions, road fields and other counters the counter touches
// anywhere along `poses`.
function contacts(token,shape,poses,{tokenPose,roadZones,state}) {
  const found=new Set(),scene=token.parent;
  const {regions}=sceneTerrainRegions(terrainRegionSources(scene,token),shape.scale);
  for(const region of regions)if(poses.some(pose=>polygonsOverlapInterior(counterCorners(pose,shape.length,shape.width),region.points)))found.add(`region:${region.name} (${region.id})`);
  for(const zone of roadZones(scene,shape.scale,state))if(zoneContact(poses,shape.length,shape.width,zone))found.add(`field:${zone.data.kind} (${zone.drawing.id})`);
  for(const other of scene.tokens) {
    if(other.id===token.id||!other.actor||!["vehicle","driver"].includes(other.actor.type)||other.actor.system.onFoot===false)continue;
    const body=tokenPose(other),polygon=counterCorners(body.pose,body.length-1e-8,body.width-1e-8);
    if(poses.some(pose=>overlaps(counterCorners(pose,shape.length-1e-8,shape.width-1e-8),polygon)))found.add(`counter:${other.name??other.actor.name} (${other.id})`);
  }
  return found;
}

export async function evenOut(actor,payload,state,user,{tokenFor,tokenPose,updatePose,localState,roadZones,phaseKey}) {
  const phase=phaseKey(state),local=localState(actor,state);
  const refusal=evenOutRefusal(local,phase);if(refusal)throw new Error(refusal);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  if(!parallelToGrid(shape.pose.rotation))throw new Error("Evening-out needs the counter parallel to the grid lines.");
  // Saved token x/y are whole pixels: half a pixel is the alignment tolerance.
  const target=evenOutPose(shape,{dx:payload.dx,dy:payload.dy},0.5/shape.scale+1e-6);
  // Evening-out only tidies the position: it may not reach anything new.
  const before=contacts(token,shape,[shape.pose],{tokenPose,roadZones,state});
  const added=[...contacts(token,shape,sweptPoses(shape.pose,target),{tokenPose,roadZones,state})].filter(entry=>!before.has(entry));
  if(added.length)throw new Error(`Evening-out cannot bring the counter into contact with ${added.map(entry=>entry.replace(/^\w+:/,"")).join(", ")}; move it there by ordinary movement instead.`);
  await updatePose(token,target,shape.scale);
  await actor.update({"system.turnState.evenedOut":phase});
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  return `${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; speed and handling unchanged).`;
}
