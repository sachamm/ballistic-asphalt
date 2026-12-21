// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 22-23: a car that takes 10 or more points of damage in a phase
// leaves a debris counter beside it, at the point hit; 20 or more points, a
// lost wheel or lost metal armor leave an obstacle instead. The encounter
// keeps each vehicle's damage points as they stood when the phase began, and
// the phase end compares them with the vehicle now.
import {phaseDamageTaken,producedCounterCorners,debrisOrObstacleGenerated} from "../rules/terrain.mjs";

const ID="ballistic-asphalt";
const SIDES=["front","rear","left","right","top","underbody"];
const PLACEMENT_NAMES={front:"in front of",rear:"behind",left:"on the left of",right:"on the right of"};

// A vehicle's damage points: armor per side (plastic and metal), sidecar
// armor, each item's DP and each tire. Personal gear stowed in the vehicle is
// not part of it.
export function vehicleDamageRecord(actor) {
  const armor=source=>Object.fromEntries(SIDES.filter(side=>source?.[side]).map(side=>[side,{plastic:source[side].value??0,metal:source[side].metal??0}]));
  const components=actor.items.contents.filter(item=>Number.isFinite(item.system?.durability?.value)&&!String(item.system.kind??"").startsWith("personal"));
  return {
    armor:armor(actor.system.armor),
    sidecarArmor:armor(actor.system.sidecarArmor),
    components:Object.fromEntries(components.map(item=>[item.id,item.system.durability.value])),
    // Keyed by position rather than listed, so the saved encounter holds no list here.
    tires:Object.fromEntries((actor.system.tires??[]).map((tire,index)=>[index,{corner:tire.corner??"",value:tire.value??0,wheelLost:Boolean(tire.wheelLost)}]))
  };
}

// The vehicle's counter, found on any scene, or null with the reason.
const findCounter=(counter,actor)=>{try{return {token:counter(actor)??null};}catch(error){return {token:null,error:error.message};}};
// A vehicle's record also names the scene its counter was on, so a retried
// phase end looks there first for the Region an earlier attempt placed.
const recordOf=(actor,counter)=>({...vehicleDamageRecord(actor),sceneId:findCounter(counter,actor).token?.parent?.id??null});

// Records for every vehicle among `actors`, keyed by UUID.
export const damageBaselines=(actors,{counter})=>Object.fromEntries(actors.filter(actor=>actor?.type==="vehicle").map(actor=>[actor.uuid,recordOf(actor,counter)]));

const sourceKey=(state,actor)=>`${state.id}:${state.turn}:${state.phase}:${actor.uuid}`;

/**
 * At the end of a phase, compares each participating vehicle with the record
 * from the phase's start, places any debris or obstacle Region the damage
 * produces, and stores fresh records in `state.damageBaseline` for the next
 * phase. A vehicle with no record yet (an encounter saved before this
 * existed) only gets one. Each Region goes on the scene of the vehicle's
 * counter (never simply the viewed scene) and carries the encounter, turn,
 * phase and vehicle it came from, so a retried phase end finds it on any
 * scene instead of placing it twice. Placement failures are reported for the
 * GM instead of stopping the phase. `counter(actor)` returns the vehicle's
 * token on any scene, or null; `scenes()` lists every scene.
 */
export async function produceDebris(state,{counter,tokenPose,participants,scenes}) {
  const previous=state.damageBaseline??{},next={},summaries=[];
  const vehicles=participants.filter(actor=>actor?.type==="vehicle").map(actor=>({actor,found:findCounter(counter,actor),before:previous[actor.uuid]}));
  // One read of every Region an earlier attempt at this phase end placed, on
  // the recorded scenes, the counters' scenes and every other scene.
  const all=scenes?.()??[];
  const searched=[...new Set([...vehicles.map(({before})=>all.find(scene=>scene?.id===before?.sceneId)),...vehicles.map(({found})=>found.token?.parent),...all].filter(Boolean))];
  const earlier=phaseRegions(searched,sourceKey(state,{uuid:""}));
  if(earlier.problem)summaries.push(`Some Regions could not be read while checking for debris or obstacles placed by an earlier attempt at this phase end (${earlier.problem}); check the scenes for any that no longer apply`);
  for(const {actor,found,before} of vehicles) {
    const now=vehicleDamageRecord(actor);
    next[actor.uuid]={...now,sceneId:found.token?.parent?.id??null};
    if(!before)continue;
    const taken=phaseDamageTaken(before,now),result=debrisOrObstacleGenerated(taken),flags=earlier.found.get(sourceKey(state,actor));
    if(!result.kind){if(flags)summaries.push(staleCounter(actor,taken,flags));continue;}
    summaries.push(await placeCounter(actor,result,taken,state,{found,flags,problem:earlier.problem,tokenPose}));
  }
  state.damageBaseline=next;
  return summaries;
}

// The flags of every Region whose source starts with `prefix` (this phase
// end), by source, and the first read problem, if any. Regions are read one
// at a time, so one unreadable Region does not hide the others.
function phaseRegions(scenes,prefix) {
  const found=new Map();let problem=null;
  for(const scene of scenes) {
    let regions;
    try{regions=scene.regions.contents;}catch(error){problem??=error.message;continue;}
    for(const region of regions) {
      let flags;
      try{flags=region.toObject(true).flags?.[ID];}catch(error){problem??=error.message;continue;}
      const source=flags?.producedBy?.source;
      if(typeof source==="string"&&source.startsWith(prefix)&&!found.has(source))found.set(source,flags);
    }
  }
  return {found,problem};
}
// A retried phase end whose damage no longer produces anything (the GM lowered
// or restored it after a failed save) reports the Region the earlier attempt placed.
const staleCounter=(actor,taken,flags)=>`${actor.name}'s damage this phase (${taken.phaseDamage}) no longer produces a counter, but ${flags.terrain?.kind??"a Region"} was already placed ${PLACEMENT_NAMES[flags.producedBy?.placement]??"beside"} it for this phase; remove it by hand`;

// Every report names what was produced, why and where; an unclear point hit
// is said in each, since the GM may need to move or place the counter. The
// scenes are checked for this phase's Region first, so no report asks for a
// second counter by hand while one may already be there.
async function placeCounter(actor,result,taken,state,{found,flags:earlier,problem,tokenPose}) {
  const label=result.kind==="obstacle"?"an obstacle":"debris";
  const why=`${taken.phaseDamage} damage this phase${taken.wholeWheelLost?", a wheel lost":""}${taken.metalArmorLost?`, ${taken.metalArmorLost} metal armor lost`:""}`;
  const side=placement=>`${PLACEMENT_NAMES[placement]??"beside"} it`;
  const where=`${side(result.placement)}${taken.located?"":" (the point hit is unclear, so the GM may move it)"}`;
  const produced=`${actor.name} produced ${label} (${why})`,byHand=`place ${label} ${where} by hand`;
  const source=sourceKey(state,actor),terrain={kind:result.kind};
  if(!earlier&&problem)return `${produced}, but the scenes' Regions could not all be checked (${problem}); check them and ${byHand} if it is missing`;
  // A retried phase end finds its own Region. If the damage now calls for
  // another kind or side (more damage since the failed attempt), the GM decides.
  if(earlier) {
    const kind=earlier.terrain?.kind,at=earlier.producedBy?.placement;
    if(kind===terrain.kind&&at===result.placement)return `${produced}, already placed ${where}`;
    return `${produced}, but the Region already placed for this phase is ${kind??"untagged"} ${side(at)}; change it to ${label} ${where} by hand`;
  }
  const token=found.token,scene=token?.parent;
  if(!token||!scene?.regions)return `${produced}, but its counter could not be found${found.error?` (${found.error})`:" on any scene"}; ${byHand}`;
  const producedBy={source,placement:result.placement};
  let created,requested;
  try {
    const shape=tokenPose(token),corners=producedCounterCorners(shape.pose,result.placement,{length:shape.length,width:shape.width});
    const points=corners.flatMap(point=>[point.x*shape.scale,point.y*shape.scale]);
    const name=`${result.kind==="obstacle"?"Obstacle":"Debris"} from ${actor.name} (turn ${state.turn}, phase ${state.phase})`;
    // Only the counter's own floor: its level, and exactly its elevation, as
    // terrainRegionSources reads them, so a road above or below is unaffected.
    const position=token.toObject(true),elevation=Number.isFinite(position.elevation)?position.elevation:0;
    const scope={elevation:{bottom:elevation,top:elevation,topInclusive:true},...(position.level!=null?{levels:[position.level]}:{})};
    requested={points,...scope};
    [created]=await scene.createEmbeddedDocuments("Region",[{name,shapes:[{type:"polygon",points}],...scope,flags:{[ID]:{terrain,producedBy}}}]);
  }catch(error){
    // The write may still have landed, so the GM checks before placing one.
    return `${produced}, but it could not be placed (${error.message}); check the scene and ${byHand} if it is missing`;
  }
  const unconfirmed=`${produced}, but the Region was not confirmed saved; check the scene and ${byHand} if it is missing`;
  try {
    const saved=created?.id?scene.regions.get(created.id)?.toObject(true):null,flags=saved?.flags?.[ID];
    if(flags?.producedBy?.source!==source||flags?.producedBy?.placement!==result.placement||flags?.terrain?.kind!==terrain.kind)return unconfirmed;
    // The saved counter must be where and on the floor it was asked for.
    const shape=saved.shapes?.length===1?saved.shapes[0]:null;
    const placed=shape?.type==="polygon"&&shape.points?.length===requested.points.length&&shape.points.every((value,index)=>Math.abs(value-requested.points[index])<=1);
    const floor=saved.elevation?.bottom===requested.elevation.bottom&&saved.elevation?.top===requested.elevation.top&&JSON.stringify([...(saved.levels??[])])===JSON.stringify(requested.levels??[...(saved.levels??[])]);
    if(!placed||!floor)return unconfirmed;
  }catch{return unconfirmed;}
  return `${produced}, placed ${where}`;
}

// Classic p. 22: an exploding car scatters five random debris counters.
// Dropping them from a foot above the table is left to the GM.
export const explosionDebrisNote=actor=>`${actor.name} exploded: drop five debris counters from a foot above the explosion site, redrop any that miss the board or land on another counter, and mark each where it lands as a debris Region`;
