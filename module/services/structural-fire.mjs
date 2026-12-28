// SPDX-License-Identifier: GPL-3.0-only
// Plan with plain Region data. Only open a wall after the firing action saves.
import {blastLevels} from "../rules/field-levels.mjs";
import {beamThroughCloud} from "../rules/combat.mjs";
import {cloudLineDistance} from "../rules/cloud-lines.mjs";
import {cloudBonusLoss} from "../rules/twin-laser.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {hitTargetingObstacle} from "./automatic-targeting.mjs";
import {firstWall,shotPoint,buildingMiss} from "../rules/structural-fire.mjs";
import {sceneTerrainRegions,regionOutlinePoints,regionElevationIncludes} from "../rules/terrain-scene.mjs";
import {pointInPolygon} from "../rules/terrain.mjs";
import {targetBearing} from "../rules/geometry.mjs";
import {buildingWalls,breachedBuilding,breachCount,sharedWallPoint} from "../rules/buildings.mjs";
import {wallOpening} from "../rules/wall-breaches.mjs";
import {polygonDistance} from "../rules/grenade-obstacles.mjs";
import {terrainRegionSources,terrainTagRecord,configureTerrainRegion,sameTerrain} from "./terrain-regions.mjs";
import {planCollapse,scatterCollapse,collapseHits,collapseSpan} from "./building-collapse.mjs";
import {levelOf,confirmedWrite} from "./evening-out.mjs";
import {levelFloor} from "./cloud-lines.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {structuralCriticalDamage} from "../rules/critical-hits.mjs";
import {activeRuleset} from "./ruleset.mjs";

function sections(scene,scale,token,elevation=null,intact=false,legacy=null) {
  const sources=terrainRegionSources(scene,elevation===null?token:null).filter(s=>{
    if(!s.terrain?.collapseAt)return false;
    if(elevation===null){
      const span=collapseSpan(scene,scene.regions.get(s.id),s.terrain),z=lowestPoint(token);
      return !span||z>=span.low&&z<span.high;
    }
    const region=scene.regions.get(s.id),span=collapseSpan(scene,region,s.terrain);
    if(!span)return legacy?.has(s.id)??false;
    if(elevation<span.low||elevation>=span.high)return false;
    const levels=region.levels;
    if(!levels?.size)return true;
    return [...levels].some(id=>regionElevationIncludes(scene.levels?.get(id)?.elevation,elevation));
  });
  if(intact)for(const entry of sources)entry.terrain={...entry.terrain,breaches:[]};
  return sceneTerrainRegions(sources,scale).regions;
}

function wallRecord(scene,hit) {
  if(!hit)return null;
  const {section:{id,name,run,dp},impact,distance}=hit;
  return {id,name,run,dp,impact,distance,snapshot:terrainTagRecord(scene.regions.get(id))};
}
const rayTo=(origin,at)=>({...origin,rotation:targetBearing({...origin,rotation:0},at)});
const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function wallLevel(scene,region,z,sourceLevel) {
  const floors=region.levels?.size?[...region.levels]:[...(scene.levels?.keys()??[])];
  const candidates=floors.filter(id=>levelFloor(scene,id)<=z&&regionElevationIncludes(scene.levels?.get(id)?.elevation,z));
  // Prefer the current level when parallel maps have the same floor.
  candidates.sort((a,b)=>levelFloor(scene,b)-levelFloor(scene,a)||Number(b===sourceLevel)-Number(a===sourceLevel));
  return candidates[0]??sourceLevel;
}

// The X/Y for a window throw lies just inside an existing gap. Reconstruct
// the intact outline only to find the foot of that opening on a miss.
export function windowBase(token,origin,target,scale,height) {
  const scene=token.parent,ray=rayTo(origin,target),range=length(origin,target);
  // For walls without height data use the same source-level filter as ordinary aim.
  const legacy=new Set(terrainRegionSources(scene,token).map(s=>s.id));
  const walls=intact=>sections(scene,scale,token,height,intact,legacy).filter(s=>!scene.regions.get(s.id).hidden);
  const hit=firstWall(walls(true),ray,0,range);
  if(!hit||range-hit.distance>0.375||firstWall(walls(false),ray,0,range))
    throw new Error("Aim just inside a building opening for a window throw.");
  const region=scene.regions.get(hit.section.id),span=collapseSpan(scene,region,hit.section);
  const sourceLevel=levelOf(token),elevation=span?.low??levelFloor(scene,sourceLevel);
  const floorAt=z=>span?wallLevel(scene,region,z,sourceLevel):sourceLevel;
  return {point:shotPoint(ray,Math.max(0,hit.distance-1e-5)),elevation,level:floorAt(elevation),destinationLevel:floorAt(height)};
}

export function structureAim(source,muzzle,at,kind,scale) {
  finite(at.x,"Aim X",{min:0});finite(at.y,"Aim Y",{min:0});
  choice(kind,["building","lamppost"],"structure");
  const scene=source.parent,ray=rayTo(muzzle,at);
  if(kind==="lamppost") {
    const posts=sceneTerrainRegions(terrainRegionSources(scene,source),scale).regions.filter(r=>
      r.kind==="fixedObstacle"&&!r.wall&&r.dp>0&&!r.immovable&&!scene.regions.get(r.id).hidden&&pointInPolygon(at,r.points));
    if(posts.length!==1)throw new Error("Place the point inside one visible destructible fixed obstacle for the lamppost.");
    const {id,name}=posts[0];
    return {id,name,uuid:"Scene."+scene.id+".Region."+id,kind,aim:kind,point:at,snapshot:terrainTagRecord(scene.regions.get(id))};
  }
  const hit=firstWall(sections(scene,scale,source),ray,0,length(muzzle,at)+1e-6);
  if(!hit||scene.regions.get(hit.section.id).hidden)throw new Error("Choose a point on or inside a visible building wall.");
  const wall=wallRecord(scene,hit);
  return {...wall,uuid:"Scene."+scene.id+".Region."+wall.id,kind:"building",aim:kind,
    point:shotPoint(ray,Math.max(0,hit.distance-1e-5))};
}

// Peeking is the GM's existing cover mark. A wall can protect a person in
// the adjacent pedestrian square only. A wall farther away still blocks.
export function openingCover(source,target,muzzle,at,scale) {
  if(target?.actor?.type!=="driver"||target.actor.system.pedestrian?.cover!=="peeking")return null;
  const ray=rayTo(muzzle,at),distance=length(muzzle,at);
  const hit=firstWall(sections(source.parent,scale,target,null,true),ray,0,distance);
  if(!hit||distance-hit.distance>0.375+1e-7)return null;
  return {...wallRecord(source.parent,hit),elevation:lowestPoint(target),point:shotPoint(ray,Math.max(0,hit.distance-1e-5))};
}

export function missedStructure(source,target,ray,range,maxRange,scale) {
  const scene=source.parent,from=lowestPoint(source),to=lowestPoint(target);
  const check=(elevation,min,max)=>{
    const hit=firstWall(sections(scene,scale,target,elevation),ray,min,max);
    if(!hit)return null;
    const end=shotPoint(ray,Math.max(0,hit.distance-1e-5)),px=p=>({x:p.x*scale,y:p.y*scale});
    if(wallBlocksSight(wallsAt(source),px(ray),px(end)))return null;
    return {...wallRecord(scene,hit),elevation,point:end};
  };
  if(range>maxRange)return null;
  if(from===to)return {kind:"level",elevation:to,wall:check(null,range,maxRange)};
  const outcomes=[];
  for(let die=1;die<=6;die++) {
    const miss=buildingMiss(from,to,die);
    if(miss.kind==="up")miss.wall=check(miss.elevation,Math.max(0,range-0.375),Math.min(maxRange,range+0.375));
    if(miss.kind==="down"){
      miss.wall=check(to,range,Math.min(maxRange,range+miss.inches));
      miss.point=shotPoint(ray,Math.min(maxRange,range+miss.inches));
    }
    outcomes.push(miss);
  }
  return {kind:"vertical",outcomes};
}

export function structureBeyond(source,shot,carry,maxRange,scale,beam) {
  const plan=missedStructure(source,shot.target,shot.ray,shot.range,maxRange,scale);
  if(!plan||plan.kind==="level"&&(!plan.wall||carry?.target&&plan.wall.distance>=carry.range))return null;
  if(beam) {
    const {z,clouds,hotClouds,data}=beam;
    const start={...shot.ray,z};
    for(const miss of plan.outcomes??[plan])if(miss.wall){
      const end={...shotPoint(shot.ray,miss.wall.distance),z:(miss.elevation??lowestPoint(shot.target))+z-lowestPoint(source)};
      miss.beam={distance:cloudLineDistance(start,end,clouds),hotSmokeDistance:cloudLineDistance(start,end,hotClouds),
        infrared:data.infrared,bonusLoss:cloudBonusLoss(data)};
    }
  }
  return plan;
}

export async function resolveMiss(plan,roll,formula,burst=null) {
  const die=plan.kind==="vertical"?(await roll("1d6")).total:null;
  const miss=die?plan.outcomes[die-1]:plan;
  const note=miss.kind==="down"?"overshoot "+miss.inches+' in, at ('+miss.point.x.toFixed(2)+", "+miss.point.y.toFixed(2)+")":
    miss.kind==="clear"?"clear of the building":miss.kind==="up"?miss.stories+(miss.stories===1?" story":" stories")+" higher ("+miss.elevation+" ft)":"straight on";
  if(miss.beam&&beamThroughCloud(miss.beam).blocked)return {note:"Miss "+note+", cloud blocks the beam before the wall"};
  const damage=miss.wall?await roll(formula):null;
  const amount=miss.beam?beamThroughCloud({...miss.beam,damage:damage.total,dice:damage.dice.length}).damage:damage?.total??0;
  if(miss.wall&&burst?.radius){
    const {scene,radius,state,burstHits,half,hits,reports}=burst;
    const ground=miss.wall.elevation??miss.elevation;
    const options={ground,half};
    if(burst.level!=null)options.levels=blastLevels(miss.kind==="up"
      ?wallLevel(scene,scene.regions.get(miss.wall.id),ground,burst.level):burst.level);
    const result=await burstHits(scene,miss.wall.point,radius,state,options);
    hits.push(...result.hits);reports.push(...result.reports);
  }
  return {wall:miss.wall,amount,note:"Miss "+(die?"die "+die+", ":"")+note+(miss.wall?", wall damage "+amount:"")};
}

export function sharedImpacts(scene,source,scale,id,run,impact,elevation=null) {
  const sources=terrainRegionSources(scene,elevation===null?source:null).filter(s=>s.terrain?.collapseAt);
  const first=sources.find(s=>s.id===id);
  if(!first)return [];
  const face=buildingWalls(regionOutlinePoints(first,scale))[run].outline;
  const shared=[];
  const walls=sections(scene,scale,source,elevation);
  for(const other of sources) {
    if(other.id===id)continue;
    for(const section of walls.filter(s=>s.id===other.id)){
      const point=sharedWallPoint(face,section.wallOutline,impact);
      if(point&&polygonDistance(point,section.points).distance<1e-7) {
        shared.push(wallRecord(scene,{section,impact:point}));
        break;
      }
    }
  }
  return shared;
}

// Shared walls are opened only after the near side is confirmed. Each side
// checks its own threshold. An opening in rubble never propagates further.
export async function applyStructuralFire(source,effects,hits,deps) {
  const {scale}=deps.tokenPose(source),scene=source.parent,notes=[],planned=[],saved=new Map(),ruleset=activeRuleset(deps?.state);
  async function open(wall,through=false) {
    const region=scene.regions.get(wall.id);
    if(!region||terrainTagRecord(region)!==(saved.get(wall.id)??wall.snapshot))throw new Error("the wall changed");
    const record=region.toObject(true),terrain=record.flags?.["ballistic-asphalt"]?.terrain;
    if(!terrain?.collapseAt){notes.push(wall.name+" already collapsed");return false;}
    const target={id:wall.id,name:wall.name,shapes:record.shapes,terrain,building:terrain};
    const section=sceneTerrainRegions([target],scale).regions.find(s=>s.run===wall.run&&polygonDistance(wall.impact,s.points).distance<1e-6);
    if(!section){notes.push(wall.name+" hit an existing gap, no new breach");return false;}
    const cut=wall.opening??wallOpening(section.points,wall.impact,scale,{outline:section.wallOutline,through});
    const next=breachedBuilding(terrain,{...cut,run:wall.run,...(through?{double:true}:{})});
    const before=terrainTagRecord(region);
    const collapse=next.kind==="rubble"?await planCollapse(scene,target,{level:levelOf(source)},{...deps,scale},planned):null;
    const fallen=collapse?collapseHits(scene,collapse,deps):[];
    const result=await confirmedWrite(()=>configureTerrainRegion(region,next,game.user,{snapshot:before,damage:true}),
      ()=>sameTerrain(region.toObject(true).flags?.["ballistic-asphalt"]?.terrain,next));
    if(!result.saved)throw result.error??new Error("the breach was not saved");
    saved.set(wall.id,terrainTagRecord(region));
    if(collapse){
      hits.push(...fallen);
      notes.push(wall.name+" collapsed, "+collapse.dice.join(" + ")+" damage, "+await scatterCollapse(scene,target,collapse,foundry.utils.randomID()));
    }else notes.push(wall.name+" breached ("+breachCount(next)+" of "+terrain.collapseAt+")");
    return true;
  }
  const posts=new Map();
  for(const {wall,amount:rawAmount,note,shared=false,through=false,critical=false} of effects) {
    if(note)notes.push(note);
    if(!wall)continue;
    const amount=critical&&Number.isFinite(rawAmount)?structuralCriticalDamage(rawAmount,{kind:wall.aim??wall.kind??"building",critical,ruleset}):rawAmount;
    if(wall.aim==="lamppost") {
      if(amount>0){
        const hit=posts.get(wall.id)??{scene,object:wall,damage:0};
        hit.damage+=amount;posts.set(wall.id,hit);
      }
      continue;
    }
    if(!shared&&amount<wall.dp){notes.push("Wall holds against "+amount);continue;}
    try {
      const others=shared?[]:sharedImpacts(scene,source,scale,wall.id,wall.run,wall.impact,wall.elevation);
      if(await open(wall,through))for(const other of others)await open(other,through);
    } catch(error) {
      gmNotice("Check the wall impact at "+wall.name+": "+failureText(error));
      notes.push("Wall result unconfirmed, GM check required");
    }
  }
  for(const hit of posts.values())notes.push(await hitTargetingObstacle(hit));
  return notes;
}
