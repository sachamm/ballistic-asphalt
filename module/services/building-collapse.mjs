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
import {buildingSpan} from "../rules/structural-fire.mjs";
import {levelFloor} from "./cloud-lines.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {terrainRegionSources,terrainTagRecord,configureTerrainRegion} from "./terrain-regions.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt";
const counters=(scene,level)=>(scene.tokens?.contents??[]).filter(token=>
  ["vehicle","driver"].includes(token.actor?.type)&&fieldReachesLevel(blastLevels(level),levelOf(token)));

export function collapseSpan(scene,region,building) {
  const data=region?.toObject(true),levels=[...(region?.levels??[])];
  const floors=levels.map(id=>levelFloor(scene,id));
  return buildingSpan({...data?.elevation,heightFeet:building.heightFeet,base:floors.length?Math.min(...floors):0});
}

function insideHeight(collapse,token) {
  const {span,levels,level}=collapse,id=levelOf(token);
  if(levels?.length&&!levels.includes(id))return false;
  if(!span)return fieldReachesLevel(blastLevels(level),id);
  // Unknown levels on older scenes cannot establish a second floor.
  if(id!=null&&id!==level&&!token.parent?.levels?.get?.(id))return false;
  const feet=Math.max(lowestPoint(token),levelFloor(token.parent,id));
  return feet>=span.low&&feet<span.high;
}

// Loose equipment on the map uses a destructible non-wall Region with its
// own DP. Capture the old state so a retry cannot hit the same object twice.
function looseContents(scene,footprint,scale,span,levels,level) {
  const contents=[];
  for(const entry of terrainRegionSources(scene)){
    const t=entry.terrain;
    if(t?.kind!=="fixedObstacle"||t.wall||t.immovable||!t.dp)continue;
    const region=scene.regions.get(entry.id),data=region.toObject(true);
    const ids=[...(region.levels??[])];
    if(levels.length&&ids.length&&!ids.some(id=>levels.includes(id)))continue;
    if(!span&&!levelsMeet(blastLevels(level),region.levels))continue;
    if(span){
      const bottom=data.elevation?.bottom,top=data.elevation?.top;
      if(Number.isFinite(bottom)&&bottom>=span.high||Number.isFinite(top)&&top<span.low)continue;
      if(ids.length&&!ids.some(id=>levelFloor(scene,id)>=span.low&&levelFloor(scene,id)<span.high))continue;
    }
    const shape=sceneTerrainRegions([entry],scale).regions[0];
    if(!shape)continue;
    const center=shape.points.reduce((p,v)=>({x:p.x+v.x/shape.points.length,y:p.y+v.y/shape.points.length}),{x:0,y:0});
    if(pointInPolygon(center,footprint))contents.push({id:entry.id,snapshot:terrainTagRecord(region)});
  }
  return contents;
}

export async function planCollapse(scene,target,source,{roll,tokenPose,scale,uniform=uniformDraw},planned=[]) {
  const region=scene.regions.get(target.id),span=collapseSpan(scene,region,target.building),buildingLevels=[...(region?.levels??[])];
  // Debris lands on the lowest floor occupied by the building, even when a
  // shot came from a roof. A level-less legacy blast still works.
  const floors=buildingLevels.length?[...buildingLevels]:[...(scene.levels?.keys?.()??[])];
  const base=floors.filter(id=>span&&levelFloor(scene,id)<=span.low)
    .sort((a,b)=>levelFloor(scene,b)-levelFloor(scene,a))[0];
  const level=base??buildingLevels[0]??source.level??null;
  const elevation=span?.low??levelFloor(scene,level);
  const footprint=regionOutlinePoints(target,scale),[a,,c]=footprint;
  const center={x:(a.x+c.x)/2,y:(a.y+c.y)/2};
  const {dice}=await roll(`${target.building.dp}d6`);
  if(dice?.length!==target.building.dp||dice.some(d=>!Number.isInteger(d)||d<1||d>6))
    throw new Error("The collapse roll needs one d6 per wall DP.");
  const levels=blastLevels(level);
  const obstacles=terrainRegionSources(scene).filter(entry=>levelsMeet(levels,scene.regions.get(entry.id)?.levels)&&
    (entry.terrain?.collapseAt||["fixedObstacle","crashBarrier","rubble","obstacle","debris","water","ditch"].includes(entry.terrain?.kind)));
  const blockers=[footprint,...planned];
  for(const entry of obstacles) {
    if(entry.terrain.collapseAt)blockers.push(regionOutlinePoints(entry,scale));
    else blockers.push(...sceneTerrainRegions([entry],scale).regions.map(region=>region.points));
  }
  for(const token of counters(scene,level)) {
    if(token.actor.type==="driver"&&token.actor.system.onFoot===false)continue;
    const {pose,length,width}=tokenPose(token);
    blockers.push(counterCorners(pose,length,width));
  }
  const {corners}=placeScatter({center,bounds:boardInches(scene,scale),blockers,uniform,count:12,maxDrops:100});
  planned.push(...corners.filter(Boolean));
  const contents=looseContents(scene,footprint,scale,span,buildingLevels,level);
  return {dice,footprint,span,levels:buildingLevels,contents,level:level??null,elevation,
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
  for(const token of counters(scene,null)) {
    if(!insideHeight(collapse,token))continue;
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
  let damaged=0;
  for(const {id,snapshot} of collapse.contents??[]) {
    const region=scene.regions.get(id),key=sourceId+":"+target.id;
    if(region?.flags?.[ID]?.collapseDamage===key){damaged++;continue;}
    try {
      if(!region||terrainTagRecord(region)!==snapshot)throw new Error("equipment changed");
      const terrain=region.toObject(true).flags[ID].terrain;
      const dp=terrain.dp-collapse.dice.reduce((a,b)=>a+b,0);
      await configureTerrainRegion(region,dp>0?{...terrain,dp}:null,game.user,
        {snapshot,damage:true,also:{["flags."+ID+".collapseDamage"]:key}});
      damaged++;
    }catch(error){gmNotice("Check equipment in "+target.name+": "+failureText(error));}
  }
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
  return (collapse.contents?.length?damaged+" of "+collapse.contents.length+" loose objects damaged, ":"")+`${count} of 12 debris counters placed${count<12?`, check the street for the other ${12-count}`:""}`;
}
