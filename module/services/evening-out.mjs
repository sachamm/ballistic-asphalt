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
export const maneuverRecord=(phase,tokenUuid,pose,level=null,stamp=null)=>({maneuverPhase:phase,maneuverToken:tokenUuid,maneuverPose:{x:pose.x,y:pose.y,rotation:pose.rotation,level,stamp}});
// The token document's last modification time. Any later change to the token,
// including a move away and back, changes it, so the maneuver record keeps the
// time the counter landed. Without one, evening-out is refused (fails closed).
export const tokenStamp=token=>{const value=token?._stats?.modifiedTime;return Number.isFinite(value)?value:null;};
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

// Every check for one evening-out, synchronously against the counter as it
// stands now: the vehicle's eligibility, the counter's pose, and the target
// position's contacts, surface and native endpoint. Returns the move or throws.
function evenOutPlan(actor,token,payload,{state,phase,user,tokenPose,localState,roadZones,spent=false}) {
  const local=localState(actor,state),shape=tokenPose(token);
  // On the second pass this phase's use is already spent, by this command.
  const refusal=evenOutRefusal(spent?{...local,evenedOut:undefined}:local,phase,token.uuid);if(refusal)throw new Error(refusal);
  if(!parallelToGrid(shape.pose.rotation))throw new Error("Evening-out needs the counter parallel to the grid lines.");
  // Saved token x/y are whole pixels; allow up to that rounding.
  const pixelTolerance=Math.SQRT1_2/shape.scale+1e-6;
  const stamp=tokenStamp(token);
  if(!samePose(local.maneuverPose,shape.pose,pixelTolerance)||(local.maneuverPose.level??null)!==levelOf(token)||stamp===null||local.maneuverPose.stamp!==stamp)throw new Error("Evening-out comes straight out of the maneuver; the counter has moved, turned, changed level or been edited since.");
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
  // settles no road conditions, so the centre's whole path keeps one surface.
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  const surfaces=regions.filter(region=>SURFACE_KINDS.includes(region.kind)),surfaceBefore=surfaceAtPoint(regions,shape.pose);
  const crossed=segmentSamples(shape.pose,target,surfaces.map(region=>region.points)).map(point=>surfaceAtPoint(regions,point)).find(found=>found.surface!==surfaceBefore.surface||found.conflict!==surfaceBefore.conflict);
  if(crossed)throw new Error(`Evening-out cannot move the counter's centre over a different road surface${user.isGM?` (${crossed.regions.map(region=>region.name).join(", ")||"no surface Region"})`:""}; move it there by ordinary movement instead.`);
  // Walls and scene bounds: the same native endpoint check as ordinary movement.
  verifyNativeTokenMovement(token,patch);
  return {shape,patch,target,level:levelOf(token),pixelTolerance};
}

// One rule for every evening-out write: make the write, then decide what
// happened by reading back, whether or not the call threw. A write can be
// saved and still reject, or resolve without saving.
export async function confirmedWrite(write,isSaved) {
  let error=null;
  try{await write();}catch(caught){error=caught;}
  return {saved:Boolean(isSaved()),error};
}

// The phase's use is the source of truth. It is spent, with a confirmed write,
// before the counter moves, and refunded only when provably unused: the same
// checks, repeated after the write with no await before the move, refused it,
// or the spend itself reported an error.
export async function evenOut(actor,payload,state,user,{tokenFor,tokenPose,localState,roadZones,phaseKey}) {
  const phase=phaseKey(state);
  const early=evenOutRefusal(localState(actor,state),phase);if(early)throw new Error(early);
  const token=await tokenFor(actor,payload.tokenUuid,user),options={state,phase,user,tokenPose,localState,roadZones};
  evenOutPlan(actor,token,payload,options);
  const previous=actor.system.turnState?.evenedOut??null,start=tokenPose(token).pose,startLevel=levelOf(token);
  const spent=()=>actor.system.turnState?.evenedOut===phase;
  // A guarded refund: only while the record still shows this spend, and only
  // counted when the read-back shows the earlier value again.
  const refund=async()=>{
    if(!spent())return false;
    const result=await confirmedWrite(()=>actor.update({"system.turnState.evenedOut":previous}),()=>(actor.system.turnState?.evenedOut??null)===previous);
    if(result.error)console.warn("ballistic-asphalt | evening-out refund reported an error",result.error);
    return result.saved;
  };
  const spend=await confirmedWrite(()=>actor.update({"system.turnState.evenedOut":phase}),spent);
  if(!spend.saved)throw new Error(`The evening-out record was not saved${spend.error?` (${spend.error.message})`:""}; the counter was not moved.`);
  if(spend.error) {
    // Saved, but the write reported an error: nothing has moved, so give it back.
    const unmoved=samePose(tokenPose(token).pose,start,1e-9)&&levelOf(token)===startLevel;
    if(unmoved&&await refund())throw new Error(`The evening-out record reported an error (${spend.error.message}); it was refunded and the counter was not moved. Try again.`);
    throw new Error(`The evening-out record reported an error (${spend.error.message}) after it was saved, and it could not be given back. The outcome is uncertain; the GM checks the counter and this phase's evening-out.`);
  }
  let plan;
  try{plan=evenOutPlan(actor,token,payload,{...options,spent:true});}
  catch(error) {
    const refunded=await refund();
    throw new Error(`${error.message} The counter was not moved; this phase's evening-out is ${refunded?"still available":"spent (its refund was not saved)"}.`);
  }
  const {shape,patch,target,level,pixelTolerance}=plan;
  const move=await confirmedWrite(()=>token.update({x:patch.x,y:patch.y,rotation:target.rotation},{animate:false}),()=>samePose(tokenPose(token).pose,target,pixelTolerance)&&levelOf(token)===level);
  // Read back what was saved. The use stays spent either way.
  const landed=tokenPose(token).pose,landedLevel=levelOf(token);
  if(!move.saved) {
    if(samePose(landed,shape.pose,1e-9)&&landedLevel===level)throw new Error(move.error?`The counter update failed (${move.error.message}); this phase's evening-out is spent, and the GM checks where the counter stands.`:"The counter was not moved (its update was refused); this phase's evening-out is spent.");
    throw new Error(`The counter's update was changed: it was saved at (${landed.x.toFixed(3)}, ${landed.y.toFixed(3)})${landedLevel!==level?" on another scene level":""}, not the checked evened-out position. Its effects there were not checked or resolved; the GM reviews it. This phase's evening-out is spent.`);
  }
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  return `${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; speed and handling unchanged).${move.error?` The counter update reported an error (${move.error.message}) but was saved.`:""}`;
}
