// SPDX-License-Identifier: GPL-3.0-only
// Evening-out (Classic p. 14): the owner's D0 alignment of a counter that has
// come out of a maneuver parallel to the grid lines.
import {evenOutPose,parallelToGrid,convexHull} from "../rules/evening-out.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";

// The phase key and counter recorded by a maneuver move, read by the
// evening-out command: only the counter that maneuvered may even out.
export const maneuverRecord=(phase,tokenUuid)=>({maneuverPhase:phase,maneuverToken:tokenUuid});

// Why the vehicle cannot even out now, or null. `local` is this phase's
// movement state and `phase` the current phase key.
export function evenOutRefusal(local,phase,tokenUuid=local.maneuverToken) {
  if(local.crash)return "A vehicle with a pending crash cannot even out.";
  if(local.special)return "Finish the special maneuver before evening out.";
  if(local.maneuverPhase!==phase)return "Evening-out follows a maneuver made this phase.";
  if(local.maneuverToken!==tokenUuid)return "Only the counter that made this phase's maneuver can even out.";
  if(local.evenedOut===phase)return "This vehicle has already evened out this phase.";
  return null;
}

const levelOf=token=>token.toObject?.(true)?.level??token.level??null;
// Terrain Regions, road fields and other counters on the same scene level that
// the area swept from `from` to `to` touches. The counter does not turn, so
// the swept area is the convex hull of its start and end corners; with
// `to` omitted it is the counter where it stands.
function contacts(token,shape,{tokenPose,roadZones,state},from,to=from) {
  const found=new Set(),scene=token.parent;
  const area=shrink=>convexHull([...counterCorners(from,shape.length-shrink,shape.width-shrink),...counterCorners(to,shape.length-shrink,shape.width-shrink)]);
  const swept=area(0),inner=area(1e-8);
  const {regions}=sceneTerrainRegions(terrainRegionSources(scene,token),shape.scale);
  for(const region of regions)if(polygonsOverlapInterior(swept,region.points))found.add(`region:${region.name} (${region.id})`);
  for(const zone of roadZones(scene,shape.scale,state))if(overlaps(swept,counterCorners(zone.pose,zone.length,zone.width)))found.add(`field:${zone.data.kind} (${zone.drawing.id})`);
  for(const other of scene.tokens) {
    if(other.id===token.id||!other.actor||!["vehicle","driver"].includes(other.actor.type)||other.actor.system.onFoot===false||levelOf(other)!==levelOf(token))continue;
    const body=tokenPose(other);
    if(overlaps(inner,counterCorners(body.pose,body.length-1e-8,body.width-1e-8)))found.add(`counter:${other.name??other.actor.name} (${other.id})`);
  }
  return found;
}

export async function evenOut(actor,payload,state,user,{tokenFor,tokenPose,updatePose,localState,roadZones,phaseKey}) {
  const phase=phaseKey(state),local=localState(actor,state);
  const early=evenOutRefusal(local,phase);if(early)throw new Error(early);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  const refusal=evenOutRefusal(local,phase,token.uuid);if(refusal)throw new Error(refusal);
  if(!parallelToGrid(shape.pose.rotation))throw new Error("Evening-out needs the counter parallel to the grid lines.");
  // Saved token x/y are whole pixels: half a pixel is the alignment tolerance.
  const ideal=evenOutPose(shape,{dx:payload.dx,dy:payload.dy},0.5/shape.scale+1e-6);
  // Check and save the position the token will actually hold: whole pixels.
  const pixel=(value,offset)=>(Math.round(value*shape.scale-offset)+offset)/shape.scale;
  const target={...ideal,x:pixel(ideal.x,shape.offsetX),y:pixel(ideal.y,shape.offsetY)};
  // Evening-out only tidies the position: it may not reach anything new.
  const deps={tokenPose,roadZones,state},before=contacts(token,shape,deps,shape.pose);
  const added=[...contacts(token,shape,deps,shape.pose,target)].filter(entry=>!before.has(entry));
  // Only the GM is told what would be touched: it may be hidden from players.
  if(added.length)throw new Error(`Evening-out cannot bring the counter into contact with ${user.isGM?added.map(entry=>entry.replace(/^\w+:/,"")).join(", "):"anything it is not already touching"}; move it there by ordinary movement instead.`);
  await updatePose(token,target,shape.scale);
  await actor.update({"system.turnState.evenedOut":phase});
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  return `${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; speed and handling unchanged).`;
}
