// SPDX-License-Identifier: GPL-3.0-only
// Evening-out (Classic p. 14): the owner's D0 alignment of a counter that has
// come out of a maneuver parallel to the grid lines.
import {evenOutPose,parallelToGrid,convexHull} from "../rules/evening-out.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {zonePolygons} from "../rules/hazards.mjs";
import {sceneTerrainRegions,SURFACE_KINDS} from "../rules/terrain-scene.mjs";
import {terrainRegionSources,settleSurfaceRegion} from "./terrain-regions.mjs";
import {verifyNativeTokenMovement} from "./native-token-movement.mjs";
import {gmNotice,failureText,reasonedError} from "./gm-notice.mjs";

export const levelOf=token=>token.toObject?.(true)?.level??token.level??null;
// Everything about where and how the counter stands, as the token document
// saves it (whole-pixel x/y, grid-unit size). Every pose confirmation in
// evening-out and its landing record compares whole snapshots with sameSnapshot.
export const poseSnapshot=token=>({x:token.x,y:token.y,width:token.width,height:token.height,rotation:token.rotation,level:levelOf(token),elevation:token.elevation??0});
const SNAPSHOT_EXACT=["x","y","width","height","level","elevation"];
const sameRotation=(a,b)=>Math.abs(((a-b)%360+540)%360-180)<=1e-6;
export const snapshotDifferences=(expected,actual)=>!expected||!actual?["missing"]:[...SNAPSHOT_EXACT.filter(key=>(expected[key]??null)!==(actual[key]??null)),...(sameRotation(expected.rotation,actual.rotation)?[]:["rotation"])];
export const sameSnapshot=(a,b)=>snapshotDifferences(a,b).length===0;
// The phase key, counter and landing snapshot recorded by a maneuver move,
// read by the evening-out command: only the counter that maneuvered, still
// exactly as the maneuver left it, may even out.
export const maneuverRecord=(phase,tokenUuid,snapshot,stamp=null)=>({maneuverPhase:phase,maneuverToken:tokenUuid,maneuverPose:{...snapshot,stamp}});
export const sameManeuverRecord=(saved,record)=>saved?.maneuverPhase===record.maneuverPhase&&saved?.maneuverToken===record.maneuverToken&&sameSnapshot(saved?.maneuverPose,record.maneuverPose)&&saved?.maneuverPose?.stamp===record.maneuverPose.stamp;
// Foundry keeps no modification time on Token documents (they have no _stats;
// found live, #186), so each client counts the updates it sees to every
// counter. Any later change to the token, including a move away and back,
// changes its stamp, and the maneuver record keeps the one the counter landed
// with. Commands are resolved on the active GM's client, which both records and
// checks it. The count is lost when that page reloads or another GM takes over;
// the stamp names the page session, so evening-out is then refused (fails
// closed), as it is while nothing is counting.
let session=null,edits=new Map();
export function watchCounterEdits() {
  session=foundry.utils.randomID();edits=new Map();
  Hooks.on("updateToken",token=>{edits.set(token.uuid,(edits.get(token.uuid)??0)+1);});
}
export const tokenStamp=token=>session&&token?.uuid?`${session}:${edits.get(token.uuid)??0}`:null;
const otherSession=stamp=>typeof stamp!=="string"||stamp.split(":")[0]!==session;

// Why the vehicle cannot even out now, or null. `local` is this phase's
// movement state and `phase` the current phase key.
export function evenOutRefusal(local,phase,tokenUuid=local.maneuverToken) {
  if(local.crash)return "A vehicle with a pending crash cannot even out.";
  // A vehicle in flight moves only straight (Classic p. 15).
  if(local.airborne!==undefined&&local.airborne!==null)return "A vehicle in flight cannot even out; it moves only straight until it lands.";
  if(local.falling!==undefined&&local.falling!==null)return "A falling vehicle cannot even out; it moves only straight until it lands.";
  if(local.special)return "Finish the special maneuver before evening out.";
  if(local.maneuverPhase!==phase)return "Evening-out follows a maneuver made this phase.";
  if(local.maneuverToken!==tokenUuid)return "Only the counter that made this phase's maneuver can even out.";
  if(local.evenedOut===phase)return "This vehicle has already evened out this phase.";
  return null;
}

// Terrain Regions, road fields and other counters on the same scene level that
// the area swept from `from` to `to` touches. Surface Regions are left out:
// the shift may change the surface, which is then settled for the whole
// counter (Sacha's ruling, 2026-12-24). The counter does not turn, so
// the swept area is the convex hull of its start and end corners; with
// `to` omitted it is the counter where it stands.
function contacts(token,shape,{tokenPose,roadZones,state},from,to=from) {
  const found=new Set(),scene=token.parent;
  const area=shrink=>convexHull([...counterCorners(from,shape.length-shrink,shape.width-shrink),...counterCorners(to,shape.length-shrink,shape.width-shrink)]);
  const swept=area(0),inner=area(1e-8);
  const {regions}=sceneTerrainRegions(terrainRegionSources(scene,token),shape.scale);
  for(const region of regions)if(!SURFACE_KINDS.includes(region.kind)&&polygonsOverlapInterior(swept,region.points))found.add(`region:${region.name} (${region.id})`);
  for(const zone of roadZones(scene,shape.scale,state,{token}))if(zonePolygons(zone).some(polygon=>polygonsOverlapInterior(swept,polygon)))found.add(`field:${zone.data.kind} (${zone.drawing.id})`);
  for(const other of scene.tokens) {
    if(other.id===token.id||!other.actor||!["vehicle","driver"].includes(other.actor.type)||other.actor.system.onFoot===false||levelOf(other)!==levelOf(token))continue;
    const body=tokenPose(other);
    if(overlaps(inner,counterCorners(body.pose,body.length-1e-8,body.width-1e-8)))found.add(`counter:${other.name??other.actor.name} (${other.id})`);
  }
  return found;
}

// Why this counter is not eligible to even out this phase, or null: the
// vehicle's state, and the counter still exactly as the maneuver left it.
// `spent`: this phase's use is already spent, by this command.
function eligibilityRefusal(actor,token,{state,phase,localState,spent=false}) {
  const local=localState(actor,state);
  const refusal=evenOutRefusal(spent?{...local,evenedOut:undefined}:local,phase,token.uuid);if(refusal)return refusal;
  const stamp=tokenStamp(token),same=sameSnapshot(local.maneuverPose,poseSnapshot(token));
  if(same&&(stamp===null||otherSession(local.maneuverPose.stamp)))return "The GM's page was reloaded or another GM took over after the maneuver, so whether the counter was moved since can't be checked; the GM may place it by hand.";
  if(!same||local.maneuverPose.stamp!==stamp)return "Evening-out comes straight out of the maneuver; the counter has moved, turned, changed level or size, or been edited since.";
  return null;
}

// Every check for one evening-out, synchronously against the counter as it
// stands now: eligibility, alignment, and the target position's contacts
// and native endpoint. Returns the move or throws.
function evenOutPlan(actor,token,payload,options) {
  const {user,tokenPose,roadZones,state}=options,shape=tokenPose(token);
  const refusal=eligibilityRefusal(actor,token,options);if(refusal)throw new Error(refusal);
  if(!parallelToGrid(shape.pose.rotation))throw new Error("Evening-out needs the counter parallel to the grid lines.");
  const before=poseSnapshot(token);
  // Saved token x/y are whole pixels: half a pixel is the alignment tolerance.
  const ideal=evenOutPose(shape,{dx:payload.dx,dy:payload.dy},0.5/shape.scale+1e-6);
  // Check and save the position the token will actually hold: whole pixels.
  const patch={x:Math.round(ideal.x*shape.scale-shape.offsetX),y:Math.round(ideal.y*shape.scale-shape.offsetY)};
  const target={...ideal,x:(patch.x+shape.offsetX)/shape.scale,y:(patch.y+shape.offsetY)/shape.scale};
  // Evening-out only tidies the position: it may not reach anything new.
  // Only the GM is told what would be touched: it may be hidden from players.
  const deps={tokenPose,roadZones,state},touching=contacts(token,shape,deps,shape.pose);
  const added=[...contacts(token,shape,deps,shape.pose,target)].filter(entry=>!touching.has(entry));
  if(added.length)throw new Error(`Evening-out cannot bring the counter into contact with ${user.isGM?added.map(entry=>entry.replace(/^\w+:/,"")).join(", "):"anything it is not already touching"}; move it there by ordinary movement instead.`);
  // Walls and scene bounds: the same native endpoint check as ordinary movement.
  verifyNativeTokenMovement(token,patch);
  // The whole snapshot the counter must hold afterwards: only x, y and rotation change.
  return {shape,patch,target,before,expected:{...before,x:patch.x,y:patch.y,rotation:target.rotation}};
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
// or the spend itself reported an error. Once the counter is confirmed at the
// checked position, the road surface is settled for the whole counter by the
// same code as an ordinary move (its own guarded write and read-back, failures
// reported). The use is already spent then, so a retry is refused and cannot
// settle it twice.
export async function evenOut(actor,payload,state,user,{tokenFor,tokenPose,localState,roadZones,phaseKey,refresh}) {
  const phase=phaseKey(state);
  const early=evenOutRefusal(localState(actor,state),phase);if(early)throw new Error(early);
  const token=await tokenFor(actor,payload.tokenUuid,user),options={state,phase,user,tokenPose,localState,roadZones};
  evenOutPlan(actor,token,payload,options);
  const previous=actor.system.turnState?.evenedOut??null,start=poseSnapshot(token);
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
  if(!spend.saved)throw spend.error?reasonedError(spend.error,reason=>`The evening-out record was not saved (${reason}); the counter was not moved.`):new Error("The evening-out record was not saved; the counter was not moved.");
  if(spend.error) {
    // Saved, but the write reported an error: nothing has moved, so give it back.
    const unmoved=sameSnapshot(poseSnapshot(token),start);
    if(unmoved&&await refund())throw reasonedError(spend.error,reason=>`The evening-out record reported an error (${reason}); it was refunded and the counter was not moved. Try again.`);
    throw reasonedError(spend.error,reason=>`The evening-out record reported an error (${reason}) after it was saved, and it could not be given back. The outcome is uncertain; the GM checks the counter and this phase's evening-out.`);
  }
  let plan;
  try{plan=evenOutPlan(actor,token,payload,{...options,spent:true});}
  catch(error) {
    // The refund and whether the counter can still even out are separate:
    // an edit in between may have ended its eligibility.
    if(!await refund())throw new Error(`${error.message} The counter was not moved; this phase's evening-out is spent (its refund was not saved).`);
    const still=eligibilityRefusal(actor,token,options);
    throw new Error(`${error.message} The counter was not moved; this phase's evening-out use was refunded, ${still?`but the counter can no longer even out this phase (${still})`:"and the counter can still even out"}.`);
  }
  const {shape,patch,target,before,expected}=plan;
  const move=await confirmedWrite(()=>token.update({x:patch.x,y:patch.y,rotation:target.rotation},{animate:false}),()=>sameSnapshot(expected,poseSnapshot(token)));
  // Read back the whole saved snapshot. The use stays spent either way.
  const after=poseSnapshot(token),landed=tokenPose(token).pose;
  if(!move.saved) {
    if(sameSnapshot(after,before))throw move.error?reasonedError(move.error,reason=>`The counter update failed (${reason}); this phase's evening-out is spent, and the GM checks where the counter stands.`):new Error("The counter was not moved (its update was refused); this phase's evening-out is spent.");
    const changed=snapshotDifferences(expected,after),notes=[changed.includes("level")&&"on another scene level",(changed.includes("width")||changed.includes("height"))&&"at another size",changed.includes("elevation")&&"at another elevation",changed.includes("rotation")&&"facing another way"].filter(Boolean);
    throw new Error(`The counter's update was changed: it was saved at (${landed.x.toFixed(3)}, ${landed.y.toFixed(3)})${notes.length?` ${notes.join(", ")}`:""}, not the checked evened-out position. Its effects there were not checked or resolved; the GM reviews it. This phase's evening-out is spent.`);
  }
  const inches=Math.hypot(target.x-shape.pose.x,target.y-shape.pose.y);
  if(move.error)try{gmNotice(`${actor.name}: the evening-out counter update reported an error but was saved: ${failureText(move.error)}.`);}catch{}
  // No hazard or control roll; only a surface change can alter handling, as in an ordinary move.
  // The shift is saved by now, so a settlement that throws is reported, never thrown.
  let surface;
  try{surface=await settleSurfaceRegion(actor,token,{tokenPose,refresh,to:target});}
  catch(error) {
    console.warn("ballistic-asphalt | evening-out surface settlement failed",error);
    try{gmNotice(`${actor.name}: road surface not settled after evening out: ${failureText(error)}.`);}catch{}
    surface=[`${actor.name}: road surface not settled (the GM has the reason); GM sets it`];
  }
  return `${actor.name}: evened out onto the grid lines (${inches.toFixed(3)} inch, D0; no control roll, speed unchanged).${move.error?" The counter update reported an error (the GM has the reason) but was saved.":""}${surface.length?` ${surface.join("; ")}.`:""}`;
}
