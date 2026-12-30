// SPDX-License-Identifier: GPL-3.0-only
// What the Tactical Bar's side view (#980) is drawn from: the ground along the acting counter's direction of travel
// and the counter's own height, read from the scene as the rules read it. Only what the viewer may see is given,
// and nothing is named, so the view model holds plain numbers.
import {counterElevation} from "../services/cloud-lines.mjs";
import {edgeSupport,edgesBehind,levelEdges} from "../services/edges.mjs";
import {regionElevationIncludes,sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "../services/terrain-regions.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {isCatalogFall,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {catalogHeightFeet,fallHeightFeet,jumpHeightFeet} from "../rules/fall-contact.mjs";
import {readFalling} from "../rules/falls.mjs";
import {counterPoint,normalizeAngle} from "../rules/geometry.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {projectParticipantMovement} from "../rules/movement-obligations.mjs";
import {activeRuleset} from "../services/ruleset.mjs";
import {pointInPolygon} from "../rules/terrain.mjs";
import {filterVisibleRegions} from "./preview-core.mjs";

export const ELEVATION_KINDS=Object.freeze(["ramp","slope","ditch","water","climb","ceiling"]);
/** How far ahead of the counter the view reaches, in inches. */
export const ELEVATION_REACH=3;

// How far along the line from `a` (unit direction `d`) it meets the segment p-q, or null.
function meets(a,d,p,q) {
  const ex=q.x-p.x,ey=q.y-p.y,cross=d.x*ey-d.y*ex;
  if(Math.abs(cross)<1e-9)return null;
  const rx=p.x-a.x,ry=p.y-a.y,along=(rx*ey-ry*ex)/cross,share=(rx*d.y-ry*d.x)/cross;
  return share>=-1e-9&&share<=1+1e-9?along:null;
}
// The stretches of one line inside a polygon, between `low` and `high`.
function stretches(origin,d,points,low,high) {
  const cuts=[low,high,...points.flatMap((p,index)=>{const at=meets(origin,d,p,points[(index+1)%points.length]);return at!==null&&at>low&&at<high?[at]:[];})].sort((a,b)=>a-b);
  return cuts.slice(1).flatMap((to,index)=>{
    const from=cuts[index],middle=(from+to)/2;
    return to-from>1e-6&&pointInPolygon({x:origin.x+d.x*middle,y:origin.y+d.y*middle},points)?[[from,to]]:[];
  });
}
function merged(rows) {
  const out=[];
  for(const [from,to] of rows.sort((a,b)=>a[0]-b[0])) {
    const last=out.at(-1);
    if(last&&from<=last[1]+1e-6)last[1]=Math.max(last[1],to);else out.push([from,to]);
  }
  return out;
}

function flightOf(actor,state,linked) {
  const {turnState={}}=actor.system;
  if(turnState.falling||turnState.airborne) {
    const ruleset=activeRuleset(state);
    const {allowance,spent,remaining}=projectParticipantMovement(actor,state),moved=allowance>0?Math.min(1,spent/allowance):0;
    // A Catalog flight changes height once the phase's movement is done, and one with none to make has done it.
    const done=linked||!(remaining>0);
    // A record the rules cannot read leaves the height unknown; the bar's own notices ask for its review.
    try {
      const fall=readFalling(turnState.falling,{ruleset});
      if(fall)return {kind:"fall",feet:fallHeightFeet(fall.heightInches,phaseStamp(state)-phaseStamp(fall.departure,ruleset)+moved,{ruleset})};
      const flight=readAirborne(turnState.airborne,{ruleset});
      if(isCatalogFlight(flight))return {kind:isCatalogFall(flight)?"fall":"jump",feet:catalogHeightFeet(flight,phaseStamp(state),done)};
      return {kind:"jump",feet:jumpHeightFeet(flight,flight.flownInches)};
    } catch{return {kind:turnState.falling?"fall":"jump",feet:null};}
  }
  return turnState.heli?.airborne?{kind:"heli",feet:Math.max(0,Number(turnState.heli.altitude)||0)*FEET_PER_INCH}:null;
}

/**
 * The side view's input for a counter: `token` its document, `shape` its pose and size in inches, `user` the viewer,
 * `linked` whether another vehicle tows or carries it, so that it has no movement of its own.
 * Distances are inches from the counter's centre along its direction of travel. Null without a counter to view.
 */
export function sideElevationInput({token,actor,state,user,shape,linked=false}={}) {
  if(!token||!shape||!actor||!state?.active)return null;
  const {pose,length,width,scale}=shape,scene=token.parent,vehicle=actor.type==="vehicle";
  const view={pose:{x:pose.x,y:pose.y},rotation:normalizeAngle(pose.rotation+(vehicle&&Number(actor.system.speed)<0?180:0))};
  const line={...view.pose,rotation:view.rotation},tip=counterPoint(line,1),d={x:tip.x-pose.x,y:tip.y-pose.y};
  const low=-length/2,high=length/2+ELEVATION_REACH;
  // Through the centre and just inside either flank, so ground under only part of the counter is seen.
  const lanes=[-.49,0,.49].map(side=>counterPoint(line,0,side*width));
  const base=counterElevation(token)??0,visible=new Set(filterVisibleRegions([...scene?.regions?.contents??[]],user).map(region=>region.id));
  const range=id=>scene.regions.get(id)?.toObject?.(true)?.elevation??{};
  const sources=terrainRegionSources(scene,token,()=>true).filter(({id,terrain})=>visible.has(id)&&ELEVATION_KINDS.includes(terrain?.kind)&&
    // A ceiling lies above the counter; other ground counts only at its elevation, as in play. No top has no limit.
    (terrain.kind==="ceiling"?(range(id).top??Infinity)>base:regionElevationIncludes(range(id),base)));
  const features=sceneTerrainRegions(sources,scale).regions.flatMap(region=>
    merged(lanes.flatMap(lane=>stretches(lane,d,region.points,low,high))).map(([from,to])=>{
      const {id,kind,angle,depthFeet,widthFeet,hasRamp,climbFeet,direction}=region,{bottom}=range(id);
      return {id,kind,from,to,...(kind==="ramp"?{angle}:kind==="water"?{depthFeet}:kind==="ditch"?{widthFeet,hasRamp:Boolean(hasRamp)}:
        kind==="climb"?{climbFeet:climbFeet??null}:kind==="slope"?{turn:normalizeAngle(direction-view.rotation)}:
          {heightFeet:Number.isFinite(bottom)&&bottom>base?bottom-base:null})};
    }));
  // Players are not shown Walls: of the edges, they know only one their vehicle is already over.
  const support=vehicle?edgeSupport(actor,token,scale):null,over=Object.values(support?.off??{}),behind=vehicle?edgesBehind(actor):[];
  const known=user?.isGM?levelEdges(token,scale).edges.filter(edge=>!behind.includes(edge.id)):(support?.edges??[]).filter(edge=>over.includes(edge.id));
  for(const edge of known) {
    const facing=edge.normal.x*d.x+edge.normal.y*d.y,crossed=lanes.map(lane=>meets(lane,d,edge.a,edge.b)).filter(at=>at!==null&&at>=low&&at<=high);
    if(!crossed.length&&!over.includes(edge.id))continue;
    features.push({id:edge.id,kind:"edge",from:crossed.length?Math.min(...crossed):0,to:crossed.length?Math.max(...crossed):0,heightFeet:edge.height*FEET_PER_INCH,down:facing>-1e-9});
  }
  const climb=vehicle?null:climbRecord(actor.system.pedestrian,state);
  return {counter:token.uuid,length,reach:ELEVATION_REACH,features,flight:vehicle?flightOf(actor,state,linked):null,
    climbing:climb?{height:climb.height,top:Number.isFinite(climb.top)?climb.top:climb.height}:null};
}
