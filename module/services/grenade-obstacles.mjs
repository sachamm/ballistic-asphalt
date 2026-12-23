// SPDX-License-Identifier: GPL-3.0-only
// Structural grenade blasts against DP-rated fixed-obstacle Regions (issue #18).
// A fragmentation, thermal or smoke/fire (white phosphorus) blast reduces the
// DP of each fixed obstacle within its vehicle reach, using the blast's own
// 1d6 and destructibleObjectGrenadeDamage; an obstacle brought to 0 DP is
// destroyed and loses its fixed-obstacle tag, as a collision leaves it. Each
// Region records the grenade ids that damaged it in the same update as its
// DP, so a phase end resolved again after a failed save never applies a blast
// twice. Failure reasons go to the GM's notice only.
import {destructibleObjectGrenadeDamage} from "../rules/grenade-interactions.mjs";
import {fixedObstacleBlastReach} from "../rules/grenade-obstacles.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources,configureTerrainRegion} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt",BLASTS="grenadeBlasts",KEPT_BLASTS=20;
const blastsOf=region=>{const saved=region.toObject(true).flags?.[ID]?.[BLASTS];return Array.isArray(saved)?saved:[];};

// Applies one detonating grenade's blast (`roll`, its 1d6 total) to the fixed
// obstacles it reaches on `scene`. `segments` are the walls and vehicle
// counters that shield targets; `scale` is the scene's pixels per inch.
// Returns report lines.
export async function blastFixedObstacles(grenade,scene,roll,{segments=[],scale,user=game.user}={}) {
  let reached;
  try {
    const {regions}=sceneTerrainRegions(terrainRegionSources(scene),scale);
    reached=fixedObstacleBlastReach(grenade.type,grenade.position,regions,{segments,origin:grenade.coverOrigin??grenade.position});
  } catch(error) {
    gmNotice(`The fixed obstacles near a ${grenade.type} grenade blast could not be checked: ${failureText(error)}.`);
    return ["fixed obstacles near the blast could not be checked (the GM has the reason); the GM applies any blast damage to them"];
  }
  const reports=[];
  for(const target of reached) {
    const region=scene.regions?.get?.(target.id);if(!region)continue;
    const seen=blastsOf(region);
    if(seen.includes(grenade.id)){reports.push(`${target.name}: this blast was already applied`);continue;}
    const outcome=destructibleObjectGrenadeDamage({payload:grenade.type,distance:target.distance,dp:target.dp,roll});
    if(outcome.status!=="resolved"||!outcome.damage)continue;
    const result=outcome.destroyed?`destroyed by ${outcome.damage} structural damage; its fixed-obstacle tag is removed`:`${outcome.damage} structural damage, DP ${target.dp} to ${outcome.remainingDp}`;
    try {
      await configureTerrainRegion(region,outcome.destroyed?null:{kind:"fixedObstacle",dp:outcome.remainingDp},user,
        {also:{[`flags.${ID}.${BLASTS}`]:new foundry.data.operators.ForcedReplacement([...seen,grenade.id].slice(-KEPT_BLASTS))}});
      if(!blastsOf(region).includes(grenade.id))throw new Error("its blast record did not read back as written");
      reports.push(`${target.name}: ${result}`);
    } catch(error) {
      gmNotice(`${target.name}: the grenade blast's damage could not be confirmed saved: ${failureText(error)}.`);
      reports.push(`${target.name}: ${result}, but this could not be confirmed saved (the GM has the reason); the GM checks its DP`);
    }
  }
  return reports;
}
