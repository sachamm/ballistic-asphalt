// SPDX-License-Identifier: GPL-3.0-only
// What the Tactical Bar's side view (#980) is drawn from: the ground along the acting counter's direction of travel
// and the counter's own height, read from the scene as the rules read it. Only what the viewer may see is given,
// and nothing is named, so the view model holds plain numbers.
import {counterElevation} from "../services/cloud-lines.mjs";
import {edgeSupport,edgesBehind,levelEdges} from "../services/edges.mjs";
import {regionElevationIncludes,sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {terrainRegionSources} from "../services/terrain-regions.mjs";
import {hoverHeading} from "../rules/amphibious.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {isCatalogFall,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {catalogHeightFeet,fallHeightFeet,jumpHeightFeet} from "../rules/fall-contact.mjs";
import {readFalling} from "../rules/falls.mjs";
import {counterCorners,counterPoint,normalizeAngle} from "../rules/geometry.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {projectParticipantMovement} from "../rules/movement-obligations.mjs";
import {activeRuleset} from "../services/ruleset.mjs";
import {filterVisibleRegions} from "./preview-core.mjs";

export const ELEVATION_KINDS=Object.freeze(["ramp","slope","ditch","water","climb","ceiling"]);
/** How far ahead of the counter the view reaches, in inches. */
export const ELEVATION_REACH=3;

// Both take points as {u,v}: inches along the way the counter goes and across it, from its centre. `half` is half the
// width of the strip its counter sweeps, so nothing under any part of it is missed.
// The stretches of the strip, between `low` and `high`, where a polygon lies.
function stretches(points,half,low,high) {
  const sides=points.map((p,index)=>[p,points[(index+1)%points.length]]);
  // What the strip holds changes only at a corner within it or where a side crosses its flanks.
  const cuts=[low,high,...sides.flatMap(([p,q])=>[...(Math.abs(p.v)<=half?[p.u]:[]),
    ...[-half,half].filter(flank=>(p.v-flank)*(q.v-flank)<0).map(flank=>p.u+(q.u-p.u)*(flank-p.v)/(q.v-p.v))])]
    .filter(at=>at>=low&&at<=high).sort((x,y)=>x-y);
  const holds=at=>{
    const across=sides.filter(([p,q])=>(p.u>at)!==(q.u>at)).map(([p,q])=>p.v+(q.v-p.v)*(at-p.u)/(q.u-p.u)).sort((x,y)=>x-y);
    return across.some((from,index)=>index%2===0&&Math.min(across[index+1],half)-Math.max(from,-half)>1e-6);
  };
  return cuts.slice(1).flatMap((to,index)=>to-cuts[index]>1e-6&&holds((cuts[index]+to)/2)?[[cuts[index],to]]:[]);
}
// The part of the segment p-q within the strip, as its nearest and farthest places along it, or null.
function within(p,q,half,low,high) {
  let first=0,last=1;
  for(const [start,step,least,most] of [[p.v,q.v-p.v,-half+1e-6,half-1e-6],[p.u,q.u-p.u,low,high]]) {
    if(Math.abs(step)<1e-9){if(start<least||start>most)return null;continue;}
    const ends=[(least-start)/step,(most-start)/step];
    first=Math.max(first,Math.min(...ends));last=Math.min(last,Math.max(...ends));
  }
  return first>last?null:[first,last].map(part=>p.u+(q.u-p.u)*part).sort((x,y)=>x-y);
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
  const way=normalizeAngle(((vehicle?hoverHeading(actor.system):null)??pose.rotation)+(vehicle&&Number(actor.system.speed)<0?180:0));
  const tip=counterPoint({x:pose.x,y:pose.y,rotation:way},1),d={x:tip.x-pose.x,y:tip.y-pose.y};
  const local=p=>({u:(p.x-pose.x)*d.x+(p.y-pose.y)*d.y,v:(p.y-pose.y)*d.x-(p.x-pose.x)*d.y});
  // How far the counter reaches along that way and across it; a hovercraft may go another way than it faces.
  const corners=counterCorners(pose,length,width).map(local),front=Math.max(...corners.map(({u})=>u)),half=Math.max(...corners.map(({v})=>v));
  const low=-front,high=front+ELEVATION_REACH;
  const base=counterElevation(token)??0,visible=new Set(filterVisibleRegions([...scene?.regions?.contents??[]],user).map(region=>region.id));
  const range=id=>scene.regions.get(id)?.toObject?.(true)?.elevation??{};
  const sources=terrainRegionSources(scene,token,()=>true).filter(({id,terrain})=>visible.has(id)&&ELEVATION_KINDS.includes(terrain?.kind)&&
    // A ceiling lies above the counter; other ground counts only at its elevation, as in play. No top has no limit.
    (terrain.kind==="ceiling"?(range(id).top??Infinity)>base:regionElevationIncludes(range(id),base)));
  const features=sceneTerrainRegions(sources,scale).regions.flatMap(region=>
    merged(stretches(region.points.map(local),half,low,high)).map(([from,to])=>{
      const {id,kind,angle,depthFeet,widthFeet,hasRamp,climbFeet,direction}=region,{bottom}=range(id);
      return {id,kind,from,to,...(kind==="ramp"?{angle}:kind==="water"?{depthFeet}:kind==="ditch"?{widthFeet,hasRamp:Boolean(hasRamp)}:
        kind==="climb"?{climbFeet:climbFeet??null}:kind==="slope"?{turn:normalizeAngle(direction-way)}:
          {heightFeet:Number.isFinite(bottom)&&bottom>base?bottom-base:null})};
    }));
  // Players are not shown Walls: of the edges, they know only one their vehicle is already over.
  const support=vehicle?edgeSupport(actor,token,scale):null,over=Object.values(support?.off??{}),behind=vehicle?edgesBehind(actor):[];
  const known=user?.isGM?levelEdges(token,scale).edges.filter(edge=>!behind.includes(edge.id)):(support?.edges??[]).filter(edge=>over.includes(edge.id));
  for(const edge of known) {
    const facing=edge.normal.x*d.x+edge.normal.y*d.y,crossed=within(local(edge.a),local(edge.b),half,low,high);
    if(!crossed&&!over.includes(edge.id))continue;
    const [from,to]=crossed??[0,0];
    features.push({id:edge.id,kind:"edge",from,to,heightFeet:edge.height*FEET_PER_INCH,down:facing>-1e-9});
  }
  const climb=vehicle?null:climbRecord(actor.system.pedestrian,state);
  return {counter:token.uuid,length:front*2,reach:ELEVATION_REACH,features,flight:vehicle?flightOf(actor,state,linked):null,
    climbing:climb?{height:climb.height,top:Number.isFinite(climb.top)?climb.top:climb.height}:null};
}
