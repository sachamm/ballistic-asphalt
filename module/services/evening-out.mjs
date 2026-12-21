// SPDX-License-Identifier: GPL-3.0-only
// Evening-out (Classic p. 14): the owner's D0 alignment of a counter that has
// come out of a maneuver parallel to the grid lines.
import {evenOutPose,parallelToGrid,convexHull} from "../rules/evening-out.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";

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
  // Saved token x/y are whole pixels; allow up to that rounding.
  const pixelTolerance=Math.SQRT1_2/shape.scale+1e-6;
  if(!samePose(local.maneuverPose,shape.pose,pixelTolerance)||(local.maneuverPose.level??null)!==levelOf(token))throw new Error("Evening-out comes straight out of the maneuver; the counter has moved, turned or changed level since.");
  // Saved token x/y are whole pixels: half a pixel is the alignment tolerance.
  const ideal=evenOutPose(shape,{dx:payload.dx,dy:payload.dy},0.5/shape.scale+1e-6);
  // Check and save the position the token will actually hold: whole pixels.
  const pixel=(value,offset)=>(Math.round(value*shape.scale-offset)+offset)/shape.scale;
  const target={...ideal,x:pixel(ideal.x,shape.offsetX),y:pixel(ideal.y,shape.offsetY)};
  // Evening-out only tidies the position: it may not reach anything new.
  // Only the GM is told what would be touched: it may be hidden from players.
  const deps={tokenPose,roadZones,state};
  const newContacts=()=>{const before=contacts(token,shape,deps,shape.pose);return [...contacts(token,shape,deps,shape.pose,target)].filter(entry=>!before.has(entry));};
  const contactText=added=>`contact with ${user.isGM?added.map(entry=>entry.replace(/^\w+:/,"")).join(", "):"anything it is not already touching"}`;
  const added=newContacts();
  if(added.length)throw new Error(`Evening-out cannot bring the counter into ${contactText(added)}; move it there by ordinary movement instead.`);
  // Use the phase's evening-out first: a failure after this leaves it spent
  // rather than allowing a second free adjustment.
  await actor.update({"system.turnState.evenedOut":phase});
  if(actor.system.turnState?.evenedOut!==phase)throw new Error("The evening-out record was not saved; the counter was not moved.");
  // The counter must not have moved during that write: the target and the
  // contact check were computed from where it stood.
  const now=tokenPose(token);
  if(!samePose(now.pose,shape.pose,1e-9)||levelOf(token)!==local.maneuverPose.level)throw new Error("The counter moved while evening out was being recorded; it was not moved, and this phase's evening-out is spent.");
  // Anything else may have moved during that write too. Repeat the full
  // contact check with no await between it and the counter update.
  const late=newContacts();
  if(late.length)throw new Error(`Evening-out would now bring the counter into ${contactText(late)}; it was not moved, and this phase's evening-out is spent.`);
  await updatePose(token,target,shape.scale);
  if(!samePose(tokenPose(token).pose,target,pixelTolerance))throw new Error("The counter was not moved (its update was refused); this phase's evening-out is spent.");
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  return `${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; speed and handling unchanged).`;
}
