// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 36–37. The collapse dice and scatter are part of the
// originating blast record. A retry can finish the same scatter.
import {pointInPolygon} from "../rules/terrain.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {placeScatter} from "../rules/debris-scatter.mjs";
import {regionOutlinePoints,sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {blastLevels,fieldReachesLevel,fieldLevelData,levelsMeet} from "../rules/field-levels.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {levelOf} from "./evening-out.mjs";
import {boardInches,producedRegionId,uniformDraw} from "./debris-production.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt";
const counters=(scene,level)=>(scene.tokens?.contents??[]).filter(token=>
  ["vehicle","driver"].includes(token.actor?.type)&&fieldReachesLevel(blastLevels(level),levelOf(token)));

export async function planCollapse(scene,target,source,{roll,tokenPose,scale,uniform=uniformDraw},planned=[]) {
  const footprint=regionOutlinePoints(target,scale),[a,,c]=footprint;
  const center={x:(a.x+c.x)/2,y:(a.y+c.y)/2};
  const {dice}=await roll(`${target.building.dp}d6`);
  if(dice?.length!==target.building.dp||dice.some(d=>!Number.isInteger(d)||d<1||d>6))
    throw new Error("The collapse roll needs one d6 per wall DP.");
  const levels=blastLevels(source.level);
  const obstacles=terrainRegionSources(scene).filter(entry=>levelsMeet(levels,scene.regions.get(entry.id)?.levels)&&
    (entry.terrain?.collapseAt||["fixedObstacle","crashBarrier","rubble","obstacle","debris","water","ditch"].includes(entry.terrain?.kind)));
  const blockers=[footprint,...planned];
  for(const entry of obstacles) {
    if(entry.terrain.collapseAt)blockers.push(regionOutlinePoints(entry,scale));
    else blockers.push(...sceneTerrainRegions([entry],scale).regions.map(region=>region.points));
  }
  for(const token of counters(scene,source.level)) {
    if(token.actor.type==="driver"&&token.actor.system.onFoot===false)continue;
    const {pose,length,width}=tokenPose(token);
    blockers.push(counterCorners(pose,length,width));
  }
  const {corners}=placeScatter({center,bounds:boardInches(scene,scale),blockers,uniform,count:12,maxDrops:100});
  planned.push(...corners.filter(Boolean));
  return {dice,footprint,level:source.level??null,elevation:source.elevation??0,
    debris:corners.flatMap(piece=>piece?[piece.flatMap(p=>[p.x*scale,p.y*scale])]:[])};
}

export function collapseHits(scene,collapse,{tokenPose,aboard,riders}) {
  const {dice,footprint,level}=collapse,amount=dice.reduce((sum,d)=>sum+d,0);
  const seen=new Set(),hits=[];
  const hit=(actor,data)=>{
    if(seen.has(actor.uuid))return;
    seen.add(actor.uuid);
    hits.push({actorUuid:actor.uuid,amount,dice:[...dice],collision:true,cause:"building collapse",...data});
  };
  for(const token of counters(scene,level)) {
    const actor=token.actor,person=actor.type==="driver";
    if(person&&(actor.system.onFoot===false||aboard.has(actor.uuid)))continue;
    if(!pointInPolygon(tokenPose(token).pose,footprint))continue;
    if(person)hit(actor,{personalBurst:true});
    else {
      hit(actor,{side:"top",controlAmount:amount,collapseTurns:dice.length,travelHeading:travelHeadingOf(token,actor.system.speed)});
      for(const rider of riders(actor,token))hit(rider,{personalBurst:true,rider:actor.uuid});
    }
  }
  return hits;
}

export async function scatterCollapse(scene,target,collapse,sourceId) {
  const {level,elevation,debris}=collapse;
  const requests=debris.map((points,index)=>{
    const key=`collapse:${sourceId}:${target.id}:${index}`;
    return {_id:producedRegionId(key),name:`Debris from ${target.name}`,shapes:[{type:"polygon",points}],
      ...fieldLevelData(level),elevation:{bottom:elevation,top:elevation,topInclusive:true},
      flags:{[ID]:{terrain:{kind:"debris"},collapseSource:key}}};
  });
  const missing=requests.filter(entry=>!scene.regions.get(entry._id));
  try {
    if(missing.length)await scene.createEmbeddedDocuments("Region",missing,{keepId:true});
  } catch(error) {
    gmNotice(`Could not confirm the debris from ${target.name}: ${failureText(error)}.`);
  }
  const count=requests.filter(entry=>scene.regions.get(entry._id)?.toObject(true).flags?.[ID]?.collapseSource===entry.flags[ID].collapseSource).length;
  return `${count} of 12 debris counters placed${count<12?`, check the street for the other ${12-count}`:""}`;
}
