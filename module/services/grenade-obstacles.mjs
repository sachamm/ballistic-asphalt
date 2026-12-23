// SPDX-License-Identifier: GPL-3.0-only
// Structural grenade blasts against DP-rated fixed-obstacle Regions (issue #18).
// A fragmentation, thermal or smoke/fire (white phosphorus) blast reduces the
// DP of each fixed obstacle within its vehicle reach, using the blast's own
// 1d6 and destructibleObjectGrenadeDamage; an obstacle brought to 0 DP is
// destroyed and loses its fixed-obstacle tag, as a collision leaves it. Each
// Region records the grenade ids that damaged it in the same update as its
// DP, so a phase end resolved again after a failed save never applies a blast
// twice; the record keeps the blast's roll, so a retried blast reuses it for
// every target (recordedBlastRoll) rather than rolling anew. Only ids of grenades still unresolved in the encounter (`live`) are
// kept: a retry re-resolves exactly those, and any other id's removal from the
// encounter was already saved. Each Region's terrain is captured with the
// reach, so an edit made while earlier obstacles save is never overwritten.
// Failure reasons go to the GM's notice only.
import {destructibleObjectGrenadeDamage,STRUCTURAL_BLAST_PAYLOADS} from "../rules/grenade-interactions.mjs";
import {fixedObstacleBlastReach} from "../rules/grenade-obstacles.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources,configureTerrainRegion,terrainTagRecord,TERRAIN_CHANGED} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt",BLASTS="grenadeBlasts";
// One d6: a single die from 1 to 6 whose total is that die.
const validRoll=roll=>Array.isArray(roll?.dice)&&roll.dice.length===1&&Number.isInteger(roll.dice[0])&&roll.dice[0]>=1&&roll.dice[0]<=6&&roll.total===roll.dice[0];
// Saved blast records ({id, total, dice}); anything malformed is ignored.
const blastsOf=region=>{const saved=region.toObject(true).flags?.[ID]?.[BLASTS];return Array.isArray(saved)?saved.filter(entry=>typeof entry?.id==="string"):[];};

// The roll already recorded for this grenade's blast on any Region of the
// scene (a phase end resolved again after a failed save), or null.
export function recordedBlastRoll(scene,grenadeId) {
  for(const region of scene.regions?.contents??[]) {
    let entry;try{entry=blastsOf(region).find(record=>record.id===grenadeId);}catch{continue;}
    if(entry&&validRoll(entry))return {total:entry.total,dice:[...entry.dice]};
  }
  return null;
}

// Applies one detonating grenade's blast (`roll`, its 1d6 total, with `dice`) to the fixed
// obstacles it reaches on `scene`. `segments` are the walls and vehicle
// counters that shield targets; `scale` is the scene's pixels per inch;
// `live` lists the ids of the encounter's unresolved grenades (all recorded
// ids are kept without it). Returns report lines.
export async function blastFixedObstacles(grenade,scene,roll,{dice=[roll],segments=[],scale,live=null,user=game.user}={}) {
  if(!STRUCTURAL_BLAST_PAYLOADS.includes(grenade.type))return [];
  let reached;const snapshots=new Map();
  try {
    const {regions}=sceneTerrainRegions(terrainRegionSources(scene),scale);
    reached=fixedObstacleBlastReach(grenade.type,grenade.position,regions,{segments,origin:grenade.coverOrigin??grenade.position});
    for(const target of reached){const region=scene.regions?.get?.(target.id);if(region)snapshots.set(target.id,terrainTagRecord(region));}
  } catch(error) {
    gmNotice(`The fixed obstacles near a ${grenade.type} grenade blast could not be checked: ${failureText(error)}.`);
    return ["fixed obstacles near the blast could not be checked (the GM has the reason); the GM applies any blast damage to them"];
  }
  const reports=[];
  for(const target of reached) {
    const region=scene.regions?.get?.(target.id),snapshot=snapshots.get(target.id);if(!region||!snapshot)continue;
    const seen=blastsOf(region);
    if(seen.some(entry=>entry.id===grenade.id)){reports.push(`${target.name}: this blast was already applied`);continue;}
    const outcome=destructibleObjectGrenadeDamage({payload:grenade.type,distance:target.distance,dp:target.dp,roll});
    if(outcome.status!=="resolved"||!outcome.damage)continue;
    const result=outcome.destroyed?`destroyed by ${outcome.damage} structural damage; its fixed-obstacle tag is removed`:`${outcome.damage} structural damage, DP ${target.dp} to ${outcome.remainingDp}`;
    try {
      await configureTerrainRegion(region,outcome.destroyed?null:{kind:"fixedObstacle",dp:outcome.remainingDp},user,
        {snapshot,also:{[`flags.${ID}.${BLASTS}`]:new foundry.data.operators.ForcedReplacement([...(live?seen.filter(entry=>live.has(entry.id)):seen),{id:grenade.id,total:roll,dice:[...dice]}])}});
      if(!blastsOf(region).some(entry=>entry.id===grenade.id))throw new Error("its blast record did not read back as written");
      reports.push(`${target.name}: ${result}`);
    } catch(error) {
      if(error?.message===TERRAIN_CHANGED&&!blastsOf(region).some(entry=>entry.id===grenade.id)){reports.push(`${target.name}: not damaged; it changed while the blast was being applied, so the GM applies ${outcome.damage} structural damage to it`);continue;}
      gmNotice(`${target.name}: the grenade blast's damage could not be confirmed saved: ${failureText(error)}.`);
      reports.push(`${target.name}: ${result}, but this could not be confirmed saved (the GM has the reason); the GM checks its DP`);
    }
  }
  return reports;
}
