// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 37: vehicles cannot enter rubble. Sacha's decision of 2026-12-23
// (issue #13): a planned or voluntary move whose path would enter a rubble
// Region is refused before anything is written; a forced move (a crash's
// movement, or a later stage of a special maneuver) is never refused. It
// stops at the rubble's edge, and the GM resolves the contact as a collision
// with an immovable object that never breaks. Pure helpers only: counters in
// tabletop inches, Regions from terrain-scene's sceneTerrainRegions.
import {detectTerrainRegions,polygonsOverlapInterior} from "./terrain.mjs";
import {counterCorners} from "./geometry.mjs";
import {sampleMovementPath,sceneTerrainRegions} from "./terrain-scene.mjs";
import {savedPositionTolerance} from "./fixed-obstacle-collision.mjs";
import {finite} from "./validation.mjs";
import {ramDice,damageModifier} from "./collision.mjs";

// A counter stopped at rubble rests on its boundary, and Foundry saves whole
// pixels, so the saved counter may overlap the rubble by up to that rounding
// (savedPositionTolerance). The footprint tested for being in rubble is the
// counter shrunk by that tolerance on every side: a counter stopped at the
// edge is never in the rubble, and one moved any real distance into it is.
export function rubbleFootprint({length,width,scale}) {
  finite(length,"Length",{min:Number.EPSILON});finite(width,"Width",{min:Number.EPSILON});
  const margin=savedPositionTolerance(scale);
  return {length:Math.max(length-2*margin,length/2),width:Math.max(width-2*margin,width/2)};
}

// The rubble contacts of a move along `path` (detectTerrainRegions contacts),
// tested with the rubble footprint. `geometry` is {length,width,scale}.
export function rubbleContacts(path,geometry,regions) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const rubble=regions.filter(region=>region?.kind==="rubble");
  if(!rubble.length||!Array.isArray(path)||!path.length)return [];
  return detectTerrainRegions(path,rubbleFootprint(geometry),rubble);
}

// Rubble a planned move would enter: any rubble it reaches from outside, or
// any it is still in when the move ends. A counter that starts in rubble (the
// GM placed it there) may drive out of it.
export function rubbleEntered(path,geometry,regions) {
  return rubbleContacts(path,geometry,regions).filter(contact=>contact.entered||contact.endedInside).map(contact=>({id:contact.id,name:contact.region.name||contact.id}));
}
export function vehicleRubbleRefusal(names) {
  return `Vehicles cannot enter rubble (Classic p. 37), and this move would enter ${names.join(", ")}. Choose a move that stays clear of it.`;
}

// Where a forced move along `path` stops at rubble, or null when it reaches
// none. The move is cut at the first rubble it reaches from outside, tested
// with the rubble footprint; the stop is the last pose before that entry
// where the full counter does not overlap the rubble, so the counter rests
// against its edge. A counter that starts in rubble and never leaves it stays
// where it is (`inside`). Returns {region:{id,name}, index (a fractional index
// into sampleMovementPath(path)), pose, path (the poses up to the stop; the
// stop alone when the counter stays inside), moved (whether the counter moves
// farther than a saved position's rounding, or turns), inside}.
export function rubbleStop(path,geometry,regions) {
  const contacts=rubbleContacts(path,geometry,regions);
  let first=null;
  for(const contact of contacts) {
    // An actual entry counts first: a counter that leaves one arm of the
    // rubble and enters another is stopped at that entry, not at its start.
    const at=contact.entryPoints[0]?.index??(contact.persistedFromStart&&contact.endedInside?0:null);
    if(at===null)continue;
    if(!first||at<first.at)first={at,contact};
  }
  if(!first)return null;
  const samples=sampleMovementPath(path),region=first.contact.region;
  const overlaps=pose=>polygonsOverlapInterior(counterCorners(pose,geometry.length,geometry.width),region.points);
  const inside=first.at===0,stop=inside?{index:0,pose:samples[0]}:lastClear(samples,overlaps,first.at)??noDeeperThanStart(samples,geometry,region,first.at);
  const kept=samples.slice(0,Math.floor(stop.index)+1);
  const end=kept.at(-1);
  const truncated=end&&end.x===stop.pose.x&&end.y===stop.pose.y&&end.rotation===stop.pose.rotation?kept:[...kept,stop.pose];
  const moved=Math.hypot(stop.pose.x-samples[0].x,stop.pose.y-samples[0].y)>savedPositionTolerance(geometry.scale)||Math.abs(((stop.pose.rotation-samples[0].rotation)%360+540)%360-180)>1e-6;
  return {region:{id:first.contact.id,name:region.name||first.contact.id},index:stop.index,pose:stop.pose,path:inside?[stop.pose]:truncated.length>1?truncated:[stop.pose,{...stop.pose}],moved,inside};
}

// The last pose before `limit` (a fractional sample index, where the rubble
// footprint enters) at which `overlaps` (the full counter) does not hold. It
// is searched backward from `limit` in sixteenths of a sample and refined by
// bisection, so an overlap within a saved position's rounding earlier in the
// move (a counter that started against the edge) does not hold the counter
// at its start. When the full counter overlaps all the way back to the start
// (sliding within that rounding), it returns null.
function lastClear(samples,overlaps,limit) {
  const between=(a,b,t)=>{const delta=((b.rotation-a.rotation+180)%360+360)%360-180;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,rotation:((a.rotation+delta*t)%360+360)%360};};
  const poseAt=index=>{const whole=Math.min(Math.floor(index),samples.length-1),fraction=index-whole;return fraction>0&&whole+1<samples.length?between(samples[whole],samples[whole+1],fraction):samples[whole];};
  const step=1/16;
  for(let high=limit;high>0;) {
    const low=Math.max(0,high-step);
    if(!overlaps(poseAt(low))) {
      let clear=low,over=high;
      for(let round=0;round<40;round++){const mid=(clear+over)/2;if(overlaps(poseAt(mid)))over=mid;else clear=mid;}
      return {index:clear,pose:poseAt(clear)};
    }
    high=low;
  }
  return null;
}

// The stop for a counter that overlaps the rubble within a saved position's
// rounding all the way from its start to the footprint's entry (it slides
// along the edge before turning in, or presses straight in). The counter is
// shrunk only as far as needed to clear the rubble at its start, and the stop
// is the last pose before the entry where that counter is clear: the counter
// ends no deeper in the rubble than it started, so saving it cannot creep in.
function noDeeperThanStart(samples,geometry,region,limit) {
  const shrunk=inset=>pose=>polygonsOverlapInterior(counterCorners(pose,Math.max(geometry.length-2*inset,geometry.length/2),Math.max(geometry.width-2*inset,geometry.width/2)),region.points);
  let clear=savedPositionTolerance(geometry.scale),over=0;
  for(let round=0;round<40;round++){const mid=(clear+over)/2;if(shrunk(mid)(samples[0]))over=mid;else clear=mid;}
  return lastClear(samples,shrunk(clear),limit)??{index:0,pose:samples[0]};
}

// Classic p. 22 with Sacha's 2026-12-23 reading for rubble: an immovable
// object that never breaks. As with a ditch's far wall, the vehicle takes all
// the ram damage it gives (its modified ram roll times its DM; nothing stops
// it at a DP) and the rubble takes none. A Head-On is at the vehicle's speed
// and stops it; a Sideswipe is at its Swipe-Speed (a quarter, rounded up to
// 5 mph), keeps its speed and slides along the rubble.
export const STATIONARY_RUBBLE="A stationary vehicle does not collide with rubble; there is no collision speed.";
export function rubbleCollision({type,speed,weight,damageRoll=0}) {
  if(!["head-on","sideswipe"].includes(type))throw new RangeError("Rubble collision type must be head-on or sideswipe.");
  finite(speed,"Vehicle speed",{min:0});
  if(speed===0)throw new Error(STATIONARY_RUBBLE);
  finite(damageRoll,"Modified ram roll",{integer:true});
  const dm=damageModifier(weight),collisionSpeed=type==="head-on"?speed:Math.ceil(speed/20)*5;
  const combinedRoll=Math.max(0,damageRoll),damage=Math.floor(combinedRoll*dm),headOn=type==="head-on";
  return {
    type,collisionSpeed,dice:ramDice(collisionSpeed),dm,combinedRoll,damageGiven:damage,
    vehicleDamage:damage,objectDamage:0,remainingDp:null,destroyed:false,stopped:headOn,slides:!headOn,
    finalSpeed:headOn?0:speed,hazard:Math.max(1,Math.ceil(collisionSpeed/10))
  };
}

// Rubble Regions a counter may collide with, listed like fixed obstacles; the
// command and the record sheet share it.
export const NO_RUBBLE="No rubble Region is on this counter's scene and level. Tag a Region as rubble first.";
export const CHOOSE_RUBBLE="Choose a rubble Region on this counter's scene and level.";
export const UNSUPPORTED_RUBBLE="The rubble Regions on this counter's scene and level cannot be used as drawn. Redraw each as one rectangle or polygon (see the listed reasons).";
export const RUBBLE_SIDESWIPE_SIDE="Select the side (left or right) that scrapes the rubble.";
export function rubbleChoices(sources) {
  const tagged=(Array.isArray(sources)?sources:[]).filter(source=>source?.terrain?.kind==="rubble");
  const unsupported=[],options=[];
  for(const source of tagged) {
    const [problem]=sceneTerrainRegions([source],1).unsupported;
    if(problem)unsupported.push(`${problem.name}: ${problem.reason}`);
    else options.push({value:source.id,label:source.name||source.id});
  }
  if(!options.length&&unsupported.length)return {options,unsupported,tagged:true,available:false,status:UNSUPPORTED_RUBBLE};
  const counts=options.reduce((map,option)=>map.set(option.label,(map.get(option.label)??0)+1),new Map());
  for(const option of options)if(counts.get(option.label)>1)option.label=`${option.label} · ${option.value}`;
  return {options,unsupported,tagged:tagged.length>0,available:options.length>0,status:options.length?`${options.length} rubble Region${options.length===1?"":"s"} on this counter's scene and level.`:NO_RUBBLE};
}

// The GM's selection, validated before any dice: a Head-On strikes with the
// leading face (front, or rear while reversing; "auto" picks it), and a
// Sideswipe scrapes the side the GM names. Rubble never breaks, so no
// obstacle DM is asked for.
export function selectRubbleCollision({type,side="auto"}={},{speed}) {
  finite(speed,"Vehicle speed");
  if(!["head-on","sideswipe"].includes(type))throw new RangeError("Rubble collision type must be head-on or sideswipe.");
  if(speed===0)throw new Error(STATIONARY_RUBBLE);
  const leading=speed<0?"rear":"front";
  if(type==="head-on") {
    if(side!=="auto"&&!["front","rear"].includes(side))throw new RangeError("Head-on facing must be front or rear.");
    return {type,side:side==="auto"?leading:side,derived:side==="auto"?["side"]:[],obstacleDm:null,obstacleDmLabel:null};
  }
  if(side==="auto"||side===undefined)throw new Error(RUBBLE_SIDESWIPE_SIDE);
  if(!["left","right"].includes(side))throw new RangeError("Sideswipe side must be left or right.");
  return {type,side,derived:[],obstacleDm:null,obstacleDmLabel:null};
}
