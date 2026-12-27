// SPDX-License-Identifier: GPL-3.0-only
// Structural grenade blasts against DP-rated fixed-obstacle Regions (issue #18).
// A fragmentation, thermal or smoke/fire (white phosphorus) blast reduces the
// DP of each fixed obstacle within its vehicle reach, using the blast's own
// 1d6 and destructibleObjectGrenadeDamage; an obstacle brought to 0 DP is
// destroyed and loses its fixed-obstacle tag, as a collision leaves it.
//
// Each Region records the blasts that damaged it ({id, total, dice, result,
// position, coverOrigin, targets})
// in the same update as its DP. A phase end resolved again after a failed save
// therefore never applies a blast twice, reuses its roll for every target
// (recordedBlastRoll), bursts where it first did (recordedBlastPosition),
// damages only the obstacles the first attempt reached (`targets`, with their
// distances and the shapes they were measured with: one whose shape has since
// changed is left to the GM, as it was on the first attempt) and still reports obstacles it destroyed, which keep the
// record after losing their tag. Only records of grenades still unresolved in
// the encounter (`live`) are kept: a retry re-resolves exactly those, and any
// other grenade's removal from the encounter was already saved.
//
// Reach is measured against the Regions as they stand when the grenade
// bursts, but the damage is decided in the terrain write queue against the
// obstacle's DP at that moment, so a GM edit saved meanwhile is damaged rather
// than overwritten. Failure reasons go to the GM's notice only.
import {buildingGrenadeInteraction,destructibleObjectGrenadeDamage,STRUCTURAL_BLAST_PAYLOADS} from "../rules/grenade-interactions.mjs";
import {arenaWallHit} from "../rules/arena-walls.mjs";
import {buildingWalls,sharedWallPoint,breachedBuilding,breachCount} from "../rules/buildings.mjs";
import {planCollapse} from "./building-collapse.mjs";
import {wallOpening} from "../rules/wall-breaches.mjs";
import {fixedObstacleBlastReach,polygonDistance} from "../rules/grenade-obstacles.mjs";
import {sceneTerrainRegions,regionOutlinePoints} from "../rules/terrain-scene.mjs";
import {terrainRegionSources,configureTerrainRegion,TERRAIN_CHANGED,sameTerrain} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {blastLevels,levelsMeet} from "../rules/field-levels.mjs";

const ID="ballistic-asphalt",BLASTS="grenadeBlasts";
const structural=grenade=>STRUCTURAL_BLAST_PAYLOADS.includes(grenade?.type);
// One d6: a single die from 1 to 6 whose total is that die.
const validRoll=roll=>Array.isArray(roll?.dice)&&roll.dice.length===1&&Number.isInteger(roll.dice[0])&&roll.dice[0]>=1&&roll.dice[0]<=6&&roll.total===roll.dice[0];
// Saved blast records; anything without an id is ignored.
const blastsOf=region=>{const saved=region.toObject(true).flags?.[ID]?.[BLASTS];return Array.isArray(saved)?saved.filter(entry=>typeof entry?.id==="string"):[];};
const recordOf=(region,id)=>{try{return blastsOf(region).find(entry=>entry.id===id)??null;}catch{return null;}};
const point=value=>Number.isFinite(value?.x)&&Number.isFinite(value?.y);
const validTargets=targets=>Array.isArray(targets)&&targets.every(target=>typeof target?.id==="string"&&typeof target.name==="string"&&Number.isFinite(target.distance)&&Array.isArray(target.shapes));
// A record a retry can rely on: roll, result, burst position and targets.
const complete=entry=>validRoll(entry)&&typeof entry.result==="string"&&point(entry.position)&&(entry.coverOrigin===undefined||point(entry.coverOrigin))&&validTargets(entry.targets);
const describe=(outcome,dp)=>outcome.destroyed?`destroyed by ${outcome.damage} structural damage; its fixed-obstacle tag is removed`:`${outcome.damage} structural damage, DP ${dp} to ${outcome.remainingDp}`;

// The first complete record of this structural grenade's blast on any Region
// of the scene (a phase end resolved again after a failed save), or null.
// Every consumer (the roll, the landing and the obstacle targets) reads this
// one record, so a retry restores them together.
function recordedBlast(scene,grenade) {
  if(!structural(grenade))return null;
  for(const region of scene.regions?.contents??[]) {
    const entry=recordOf(region,grenade.id);
    if(entry&&complete(entry))return structuredClone(entry);
  }
  return null;
}
// A Region update can survive a failed encounter save. Rebuild the wall
// cover from the cuts in place when this blast was measured. A building
// may now be rubble, so restore its entire pre-blast terrain for this check.
export function recordedBlastCover(scene,grenade) {
  const record=recordedBlast(scene,grenade);
  return new Map((record?.targets??[]).filter(target=>Number.isSafeInteger(target.openings)&&target.openings>=0).map(target=>[target.id,target.building??target.openings]));
}
export function recordedBlastRoll(scene,grenade) {
  const entry=recordedBlast(scene,grenade);
  return entry?{total:entry.total,dice:entry.dice}:null;
}
// Where the recorded blast burst ({position, coverOrigin}), so a retried
// landing is not rolled again, or null.
export function recordedBlastPosition(scene,grenade) {
  const entry=recordedBlast(scene,grenade);
  return entry?{position:entry.position,coverOrigin:entry.coverOrigin??null}:null;
}

// Work from the intact scene. A shared wall opens for both addresses
// even when the other side of the partition was shielded from the blast.
function scaleStructuralOutcome(outcome,dp,multiplier) {
  if(multiplier===1||outcome.status!=="resolved")return outcome;
  const damage=Math.floor(outcome.damage*multiplier);
  const remainingDp=Math.max(0,dp-damage);
  return {...outcome,damage,remainingDp,destroyed:remainingDp===0};
}

function buildingTargets(reached,sources,scale,grenade,roll,damageMultiplier=1) {
  const buildings=sources.filter(s=>s.terrain?.collapseAt).flatMap(source=>{
    const {unsupported}=sceneTerrainRegions([source],scale);
    if(unsupported.length)return [];
    return [{source,walls:buildingWalls(regionOutlinePoints(source,scale))}];
  });
  for(const target of [...reached]) {
    if(!target.building||target.shared)continue;
    const building=buildings.find(entry=>entry.source.id===target.id);
    if(!building)continue;
    const wall=building.walls[target.run];
    const result=buildingGrenadeInteraction({wallDp:target.building.dp,payload:grenade.type,distance:target.distance,
      breaches:breachCount(target.building),collapseAt:target.building.collapseAt,roll});
    const breached=damageMultiplier===1?result.breached:Math.floor((result.damage??0)*damageMultiplier)>=target.building.dp;
    if(!breached)continue;
    for(const {source,walls} of buildings) {
      if(source.id===target.id)continue;
      for(const other of walls) {
        const impact=sharedWallPoint(wall.outline,other.outline,target.impact);
        if(!impact)continue;
        const existing=reached.find(entry=>entry.id===source.id);
        const shared={id:source.id,name:source.name,distance:target.distance,shapes:source.shapes,impact,shared:target.id,
          run:other.run,building:source.terrain,openings:source.terrain.breaches?.length??0};
        if(existing)Object.assign(existing,shared);
        else reached.push(shared);
      }
    }
  }
}

// Applies one detonating grenade's blast (`roll`, its 1d6 total, with `dice`)
// to the fixed obstacles it reaches on `scene`. `segments` are the walls and
// vehicle counters that shield targets; `scale` is the scene's pixels per
// inch; `live` lists the ids of the encounter's unresolved grenades (all
// records are kept without it). Returns report lines.
export async function blastFixedObstacles(grenade,scene,roll,{dice=[roll],segments=[],scale,live=null,user=game.user,collapseDeps=null,collapses=[],damageMultiplier=1}={}) {
  if(!structural(grenade))return [];
  const scaleFactor=Number.isFinite(damageMultiplier)&&damageMultiplier>=0?damageMultiplier:1;
  const reports=[],applied=new Set(),recorded=recordedBlast(scene,grenade);
  for(const region of scene.regions?.contents??[]) {
    const entry=recordOf(region,grenade.id);if(!entry)continue;
    applied.add(region.id);
    if(entry.collapse&&complete(entry))collapses.push({target:entry.targets.find(target=>target.id===region.id),collapse:entry.collapse});
    if(!complete(entry))gmNotice(`${region.name}: the recorded ${grenade.type} grenade blast on this obstacle is incomplete, so what it did cannot be confirmed; check its DP.`);reports.push(`${region.name}: ${typeof entry.result==="string"?`${entry.result} (this blast was already applied)`:"this blast was already applied"}`);
  }
  let reached;const snapshots=new Map();
  try {
    // Only obstacles on the blast's level (#206); a Region on every level, or a grenade recorded without a level, always meets.
    const levels=blastLevels(grenade.level),sources=terrainRegionSources(scene).filter(source=>levelsMeet(levels,scene.regions?.get?.(source.id)?.levels)),{regions,unsupported}=sceneTerrainRegions(sources,scale);
    // A fixed obstacle whose shape cannot be converted (rotated, or not a
    // rectangle) cannot be measured, so the GM decides whether it is reached.
    // Its name and reason go to the GM only: it may be somewhere players have
    // not seen.
    const unchecked=unsupported.filter(entry=>sources.find(source=>source.id===entry.id)?.terrain?.kind==="fixedObstacle"&&!applied.has(entry.id));
    for(const entry of unchecked)gmNotice(`${entry.name}: a ${grenade.type} grenade blast could not check this fixed obstacle, so decide whether the blast damages it: ${entry.reason}`);
    if(unchecked.length)reports.push("some fixed obstacles could not be checked against the blast (the GM has the details)");
    // A retry damages exactly the obstacles the first attempt reached.
    // Each target keeps the shapes it was measured with; a retry holds the
    // Region to those, not to whatever it has become since.
    const seen=new Set();
    reached=recorded?recorded.targets:fixedObstacleBlastReach(grenade.type,grenade.position,regions,{segments,origin:grenade.coverOrigin??grenade.position}).flatMap(({id,name,distance,impact,run})=>{
      // Several pieces may be in reach. The nearest one takes the single hit.
      if(seen.has(id))return [];
      seen.add(id);
      const region=scene.regions?.get?.(id);
      if(!region)return [];
      const source=region.toObject(true);
      return [{id,name,distance,...(run===undefined?{}:{run,building:source.flags[ID].terrain}),...(impact?{impact,openings:source.flags?.[ID]?.terrain?.breaches?.length??0}:{}),shapes:source.shapes??[]}];
    });
    if(!recorded&&reached.some(target=>target.building))buildingTargets(reached,sources,scale,grenade,roll,scaleFactor);
    for(const target of reached)snapshots.set(target.id,JSON.stringify({shapes:target.shapes,terrain:null}));
  } catch(error) {
    gmNotice(`The fixed obstacles near a ${grenade.type} grenade blast could not be checked: ${failureText(error)}.`);
    return [...reports,"fixed obstacles near the blast could not be checked (the GM has the reason); the GM applies any blast damage to them"];
  }
  const planned=[];
  // Finish direct gear damage before collapse captures its snapshot.
  // A veto on the hit side must still prevent the shared cut.
  const order=t=>t.shared?2:t.building?1:0;
  for(const target of [...reached].sort((a,b)=>order(a)-order(b))) {
    if(target.shared&&!recordOf(scene.regions.get(target.shared),grenade.id))continue;
    const region=scene.regions?.get?.(target.id),snapshot=snapshots.get(target.id);if(!region||!snapshot||applied.has(target.id))continue;
    let outcome=null,result="",skip="",collapse=null;
    const building=target.building,plannedBefore=planned.length;
    const buildingCheck=building&&!target.shared?buildingGrenadeInteraction({
      wallDp:building.dp,payload:grenade.type,distance:target.distance,roll
    }):null;
    const opens=building&&(target.shared||(scaleFactor===1?buildingCheck.breached:Math.floor((buildingCheck.damage??0)*scaleFactor)>=building.dp));
    if(opens&&breachCount(building)+1>=building.collapseAt){
      try{collapse=await planCollapse(scene,target,grenade,{...collapseDeps,scale},planned);}
      catch(error){
        gmNotice(`${target.name}: could not plan the collapse: ${failureText(error)}.`);
        reports.push(`${target.name}: final breach not applied, the GM resolves the collapse`);
        continue;
      }
    }
    // Decided in the terrain write queue, against the obstacle as it then stands.
    const revise=current=>{
      if(recordOf(region,grenade.id)){skip="applied";return undefined;}
      if((building||current?.collapseAt)&&!sameTerrain(current,building)){skip="changed";return undefined;}
      if(current?.kind!=="fixedObstacle"||!(current.dp>0)){skip="untagged";return undefined;}
      outcome=scaleStructuralOutcome(destructibleObjectGrenadeDamage({payload:grenade.type,distance:target.distance,dp:current.dp,roll}),current.dp,scaleFactor);
      if(outcome.status!=="resolved"||!outcome.damage){skip="unharmed";return undefined;}
      // Save the opening and the blast record in the same Region update (#595).
      if(current.wall){
        if(building?!opens:!arenaWallHit({damage:outcome.damage,dp:current.dp}).breach){skip="wall";return undefined;}
        // Another queued blast can renumber the pieces. Keep the point
        // reached before the write, even if another piece was nearer but shielded.
        const source=terrainRegionSources(scene).find(entry=>entry.id===target.id);
        const {regions,unsupported}=sceneTerrainRegions([{...source,terrain:current}],scale);
        if(unsupported.length)throw new Error(unsupported[0].reason);
        const impact=point(target.impact)?target.impact:grenade.position;
        const nearest=regions.filter(section=>!building||section.run===target.run).map(section=>({section,distance:polygonDistance(impact,section.points).distance})).sort((a,b)=>a.distance-b.distance)[0];
        if(!nearest||point(target.impact)&&nearest.distance>1e-7){skip="opening";return undefined;}
        const cut=wallOpening(nearest.section.points,impact,scale,{outline:nearest.section.wallOutline});
        if(building){
          const next=breachedBuilding({...current,breaches:current.breaches??[]},{...cut,run:target.run});
          if((next.kind==="rubble")!==Boolean(collapse))throw new Error("The collapse plan no longer matches the wall.");
          result=collapse?`collapsed into rubble, ${building.dp}d6 [${collapse.dice.join(", ")}]`:
            `${target.shared?"shared wall":"building"}, quarter-inch breach, ${breachCount(next)} of ${building.collapseAt} to collapse`;
          return next;
        }
        result="an arena wall, quarter-inch breach at the impact";
        return {...current,breaches:[...(current.breaches??[]),cut]};
      }
      result=describe(outcome,current.dp);
      return outcome.destroyed?null:{...current,dp:outcome.remainingDp};
    };
    const record=latest=>{
      const kept=blastsOf(latest).filter(entry=>!live||live.has(entry.id));
      return {[`flags.${ID}.${BLASTS}`]:new foundry.data.operators.ForcedReplacement([...kept,{id:grenade.id,total:roll,dice:[...dice],result,...(collapse?{collapse}:{}),position:{...grenade.position},...(point(grenade.coverOrigin)?{coverOrigin:{...grenade.coverOrigin}}:{}),targets:structuredClone(reached)}])};
    };
    try {
      await configureTerrainRegion(region,revise,user,{snapshot,damage:true,also:latest=>skip?{}:record(latest)});
      if(skip==="changed"){
        gmNotice(`${target.name}: the building changed after the blast was measured. Check the original wall against the blast roll of ${roll}.`);
        reports.push(`${target.name}: the wall changed before its update, no damage applied`);continue;
      }
      if(skip==="applied"){reports.push(`${target.name}: this blast was already applied`);continue;}
      if(skip==="untagged"){reports.push(`${target.name}: no longer a fixed obstacle with DP, so the blast leaves it alone`);continue;}
      if(skip==="opening"){reports.push(`${target.name}: this blast met an opening already made at the impact point`);continue;}
      if(skip==="wall"){reports.push(`${target.name}: ${building?"building":"an arena wall"}, unharmed (damage under its DP has no effect and isn't tracked)`);continue;}
      if(skip)continue;
      if(!recordOf(region,grenade.id))throw new Error("its blast record did not read back as written");
      if(collapse)collapses.push({target,collapse});
      reports.push(`${target.name}: ${result}`);
    } catch(error) {
      if(building&&recordOf(region,grenade.id)?.collapse)collapses.push({target,collapse:recordOf(region,grenade.id).collapse});
      if(error?.message===TERRAIN_CHANGED&&!recordOf(region,grenade.id)){gmNotice(`${target.name}: not damaged by the ${grenade.type} grenade blast: its shape changed while the blast was being applied; apply the blast's structural damage to it.`);reports.push(`${target.name}: not damaged (the GM has the reason); the GM applies the blast's structural damage to it`);continue;}
      gmNotice(`${target.name}: the grenade blast's damage could not be confirmed saved: ${failureText(error)}.`);
      reports.push(`${target.name}: ${result?`${result}, but this`:"the blast's damage"} could not be confirmed saved (the GM has the reason); the GM checks its DP`);
    } finally {
      // A skipped or vetoed collapse must not reserve space in the street.
      if(collapse&&!recordOf(region,grenade.id)?.collapse)planned.length=plannedBefore;
    }
  }
  return reports;
}
