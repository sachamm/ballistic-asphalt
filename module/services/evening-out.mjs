// SPDX-License-Identifier: GPL-3.0-only
// Evening-out (Classic p. 14): the owner's D0 alignment of a counter that has
// come out of a maneuver parallel to the grid lines.
import {evenOutPose,parallelToGrid,convexHull,segmentSamples} from "../rules/evening-out.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {sceneTerrainRegions,surfaceAtPoint,SURFACE_KINDS} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {verifyNativeTokenMovement} from "./native-token-movement.mjs";

// The phase key, counter and end pose recorded by a maneuver move, read by the
// evening-out command: only the counter that maneuvered, still where the
// maneuver left it, may even out.
export const maneuverRecord=(phase,tokenUuid,pose,level=null)=>({maneuverPhase:phase,maneuverToken:tokenUuid,maneuverPose:{x:pose.x,y:pose.y,rotation:pose.rotation,level}});
const samePose=(a,b,tolerance)=>Boolean(a&&b)&&Math.hypot(a.x-b.x,a.y-b.y)<=tolerance&&Math.abs(((a.rotation-b.rotation)%360+540)%360-180)<=1e-6;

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

export const levelOf=token=>token.toObject?.(true)?.level??token.level??null;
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
  for(const zone of roadZones(scene,shape.scale,state))if(polygonsOverlapInterior(swept,counterCorners(zone.pose,zone.length,zone.width)))found.add(`field:${zone.data.kind} (${zone.drawing.id})`);
  for(const other of scene.tokens) {
    if(other.id===token.id||!other.actor||!["vehicle","driver"].includes(other.actor.type)||other.actor.system.onFoot===false||levelOf(other)!==levelOf(token))continue;
    const body=tokenPose(other);
    if(overlaps(inner,counterCorners(body.pose,body.length-1e-8,body.width-1e-8)))found.add(`counter:${other.name??other.actor.name} (${other.id})`);
  }
  return found;
}

export async function evenOut(actor,payload,state,user,{tokenFor,tokenPose,localState,roadZones,phaseKey}) {
  const phase=phaseKey(state);
  const early=evenOutRefusal(localState(actor,state),phase);if(early)throw new Error(early);
  const token=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(token);
  // From here to the counter update there is no await: every check below,
  // starting with the turn state read again after the lookup, sees the scene
  // as the counter is moved.
  const local=localState(actor,state);
  const refusal=evenOutRefusal(local,phase,token.uuid);if(refusal)throw new Error(refusal);
  if(!parallelToGrid(shape.pose.rotation))throw new Error("Evening-out needs the counter parallel to the grid lines.");
  // Saved token x/y are whole pixels; allow up to that rounding.
  const pixelTolerance=Math.SQRT1_2/shape.scale+1e-6;
  if(!samePose(local.maneuverPose,shape.pose,pixelTolerance)||(local.maneuverPose.level??null)!==levelOf(token))throw new Error("Evening-out comes straight out of the maneuver; the counter has moved, turned or changed level since.");
  // Saved token x/y are whole pixels: half a pixel is the alignment tolerance.
  const ideal=evenOutPose(shape,{dx:payload.dx,dy:payload.dy},0.5/shape.scale+1e-6);
  // Check and save the position the token will actually hold: whole pixels.
  const patch={x:Math.round(ideal.x*shape.scale-shape.offsetX),y:Math.round(ideal.y*shape.scale-shape.offsetY)};
  const target={...ideal,x:(patch.x+shape.offsetX)/shape.scale,y:(patch.y+shape.offsetY)/shape.scale};
  // Evening-out only tidies the position: it may not reach anything new.
  // Only the GM is told what would be touched: it may be hidden from players.
  const deps={tokenPose,roadZones,state},before=contacts(token,shape,deps,shape.pose);
  const added=[...contacts(token,shape,deps,shape.pose,target)].filter(entry=>!before.has(entry));
  if(added.length)throw new Error(`Evening-out cannot bring the counter into contact with ${user.isGM?added.map(entry=>entry.replace(/^\w+:/,"")).join(", "):"anything it is not already touching"}; move it there by ordinary movement instead.`);
  // The vehicle is on the surface under its counter's centre. Evening-out
  // settles no road conditions, so it may not change that surface.
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  // The whole path of the centre counts, not only where it ends.
  const surfaces=regions.filter(region=>SURFACE_KINDS.includes(region.kind)),surfaceBefore=surfaceAtPoint(regions,shape.pose);
  const crossed=segmentSamples(shape.pose,target,surfaces.map(region=>region.points)).map(point=>surfaceAtPoint(regions,point)).find(found=>found.surface!==surfaceBefore.surface||found.conflict!==surfaceBefore.conflict);
  if(crossed)throw new Error(`Evening-out cannot move the counter's centre over a different road surface${user.isGM?` (${crossed.regions.map(region=>region.name).join(", ")||"no surface Region"})`:""}; move it there by ordinary movement instead.`);
  // Walls and scene bounds: the same native endpoint check as ordinary movement.
  verifyNativeTokenMovement(token,patch);
  const level=levelOf(token);
  await token.update({x:patch.x,y:patch.y,rotation:target.rotation},{animate:false});
  // Read back what was saved. Still at the start: the update was refused and
  // nothing is spent. Anywhere other than the checked position: something
  // redirected the update, so the use is recorded and the GM reviews it.
  const landed=tokenPose(token).pose,landedLevel=levelOf(token);
  if(samePose(landed,shape.pose,1e-9)&&landedLevel===level)throw new Error("The counter was not moved (its update was refused); evening-out is still available this phase.");
  if(!samePose(landed,target,pixelTolerance)||landedLevel!==level) {
    await actor.update({"system.turnState.evenedOut":phase}).catch(error=>console.warn("ballistic-asphalt | evening-out record not saved",error));
    throw new Error(`The counter's update was changed: it was saved at (${landed.x.toFixed(3)}, ${landed.y.toFixed(3)})${landedLevel!==level?" on another scene level":""}, not the checked evened-out position. Its effects there were not checked or resolved; the GM reviews it. This phase's evening-out is spent.`);
  }
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  const report=`${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; speed and handling unchanged).`;
  // Recorded after the move. A failed record cannot allow a second
  // adjustment: the counter is no longer where the maneuver left it.
  try {
    await actor.update({"system.turnState.evenedOut":phase});
    if(actor.system.turnState?.evenedOut!==phase)throw new Error("the record was not saved");
  } catch(error) {
    console.warn("ballistic-asphalt | evening-out record not saved",error);
    return `${report} The evening-out record was not saved (${error.message}); the counter has left the maneuver's end position, so it cannot even out again.`;
  }
  return report;
}
