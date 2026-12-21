// SPDX-License-Identifier: GPL-3.0-only
// Applies GM-defined terrain Regions to a completed vehicle movement segment.
// Scene Regions carry a `terrain` flag; the pure rules convert and evaluate it.
import {detectTerrainRegions,debrisTireDamage} from "../rules/terrain.mjs";
import {sceneTerrainRegions,terrainEventCandidates,terrainEventResolver,terrainMovementPlan,terrainRegionData,regionElevationIncludes} from "../rules/terrain-scene.mjs";

const ID="ballistic-asphalt";
const KIND_NAMES={debris:"debris",obstacle:"obstacle",water:"water",ditch:"ditch",rubble:"rubble",fixedObstacle:"fixed obstacle"};

// Saved Region source data only: shapes and flags as persisted, not the
// prepared client geometry. With a token, Regions whose elevation range or
// scene levels exclude that token's saved elevation and level are left out.
export function terrainRegionSources(scene,token) {
  const position=token?.toObject(true);
  return (scene?.regions?.contents??[]).flatMap(region=>{
    const source=region.toObject(true);
    if(position&&(!regionElevationIncludes(source.elevation,position.elevation??0)||(position.level!=null&&typeof region.includedInLevel==="function"&&!region.includedInLevel(position.level))))return [];
    return [{id:region.id,name:source.name??region.name,shapes:source.shapes,terrain:source.flags?.[ID]?.terrain}];
  });
}

function noteText(step) {
  const label=`${step.name} (${KIND_NAMES[step.kind]})`;
  switch(step.code) {
  case "reentry":return `${label}: entered again during this move; not applied, GM resolves the repeat entry`;
  case "debris-reentry":return `${label}: debris the vehicle started on was left and re-entered; GM decides whether it is hit`;
  case "obstacle-reentry":return `${label}: obstacle re-entered this move; GM decides whether it is struck again`;
  case "water-travel":{const {speedLossPerTurn,depthFeet,maxDepthFeet}=step.effect;return `${label}: ${depthFeet} ft of water (limit ${maxDepthFeet} ft); maneuvers over D3 are not allowed; ${speedLossPerTurn===null?"GM sets the speed loss for this depth":`loses ${speedLossPerTurn} mph per turn in the water`} (apply with speed changes)`;}
  case "water-stall":return `${label}: ${step.effect.depthFeet} ft exceeds the ${step.effect.maxDepthFeet} ft limit; the vehicle drowns out and stops working until dried out (GM records this)`;
  case "ditch-fall-in":return `${label}: too slow to cross; the vehicle falls in and hits the far wall at ${step.effect.impactSpeed} mph (GM resolves the collision)`;
  case "ditch-adjudicate":return `${label}: the rules give no result at this speed; GM adjudicates`;
  case "ditch-requires-ramp-or-traverse":return `${label}: too wide to cross without a ramp; GM returns the vehicle or resolves a traverse`;
  case "ditch-jump-required":return `${label}: ramp present; resolve the crossing as a jump`;
  case "rubble-blocked":return `${label}: vehicles cannot enter rubble; GM repositions the vehicle`;
  case "after-stop":return `${label}: also touched after ${step.after}; not applied, GM applies it only if the vehicle got this far`;
  case "fixed-obstacle":return `${label}: contact with a fixed obstacle${step.dp?` (${step.dp} DP)`:""}; resolve it with the collision tools`;
  default:throw new Error(`Unknown terrain note: ${step.code}`);
  }
}

// Read-only pass: this move's terrain candidates in path order and a resolver
// that settles each one as processZones reaches it among the road-field events.
export function planTerrainRegions(actor,token,path,state,{tokenPose}) {
  const none={reports:[],candidates:[],resolver:null,phase:null,stop:null};
  if(actor?.type!=="vehicle"||!Array.isArray(path)||path.length<2)return none;
  const geometry=tokenPose(token);
  const {regions,unsupported}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  const reports=unsupported.map(entry=>`${entry.name}: terrain ignored; ${entry.reason}`);
  if(!regions.length)return {...none,reports};
  const contacts=detectTerrainRegions(path,{length:geometry.length,width:geometry.width},regions);
  const phase=`${state.id}:${state.turn}:${state.phase}`,local=actor.system.turnState??{};
  const options={speed:actor.system.speed,suspension:actor.system.design?.suspension==="offroad"?"offroad":"standard",debrisTriggeredThisPhase:local.terrainDebrisPhase===phase,regions};
  // Terrain stops depend only on geometry, speed and suspension, never on dice,
  // so the first one (`stop`) is known before anything resolves.
  const {stop}=terrainMovementPlan(contacts,options);
  return {reports,candidates:terrainEventCandidates(contacts,regions),resolver:terrainEventResolver(options),phase,stop};
}

// Resolves one terrain event. Every automated step happens at its own contact
// pose: the caller supplies `hazardAt(difficulty, pose)` and
// `tiresAt(tires, pose)`, which must resolve control, tire-loss hazards and
// crash headings at that pose; this module never reaches a lookup that
// defaults to the token's saved final position.
export async function resolveTerrainEvent(actor,event,phase,{roll,rollReport,hazardAt,tiresAt}) {
  const reports=[];
  if(event.debrisHit)await actor.update({"system.turnState.terrainDebrisPhase":phase});
  for(const step of event.steps) {
    if(step.type!=="note"&&!step.pose)throw new Error("Terrain effects need their contact position.");
    const label=`${actor.name}, ${step.name} (${KIND_NAMES[step.kind]})`;
    if(step.type==="tires") {
      const tires=[],lines=[];let damaged=false;
      for(const [index,tire]of actor.system.tires.entries()) {
        const copy={...(tire.toObject?.()??tire)};
        if(!tire.missing&&tire.value>0) {
          const result=await roll("1d6"),damage=debrisTireDamage(result.total);
          copy.value=Math.max(0,tire.value-damage);damaged||=copy.value<tire.value;
          lines.push(`tire ${index+1} ${rollReport("1d6",result)} - 3: ${tire.value-copy.value} damage`);
        }
        tires.push(copy);
      }
      reports.push(`${label}: ${lines.length?lines.join(", "):"no intact tires"}`);
      if(damaged)reports.push(...await tiresAt(tires,step.pose));
    } else if(step.type==="hazard") {
      reports.push(`${label}: D${step.difficulty} hazard; ${await hazardAt(step.difficulty,step.pose)}`);
    } else reports.push(`${actor.name}, ${noteText(step)}`);
  }
  return reports;
}

// GM helper for macros and the console: validate and store (or clear, with
// null) the terrain flag on a scene Region.
export async function configureTerrainRegion(region,data,user=game.user) {
  if(!user?.isGM)throw new Error("Only a GM can configure terrain regions.");
  if(!region||region.documentName!=="Region")throw new Error("Choose a scene Region.");
  if(data===null)return region.unsetFlag(ID,"terrain");
  const terrain=terrainRegionData(data),source=region.toObject(true);
  const [problem]=sceneTerrainRegions([{id:region.id,name:source.name??region.name,shapes:source.shapes,terrain}],1).unsupported;
  if(problem)throw new Error(`Terrain was not set: ${problem.reason}`);
  // Replace the whole flag: a merging update would keep another kind's values.
  return region.update({[`flags.${ID}.terrain`]:new foundry.data.operators.ForcedReplacement(terrain)});
}
