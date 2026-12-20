// SPDX-License-Identifier: GPL-3.0-only
// Pure conversion from saved scene Region source data to terrain rule regions.
// No Foundry globals: callers pass plain source objects and the scene scale.
import {TERRAIN_REGION_KINDS,ditchCrossingResult,waterTravelResult} from "./terrain.mjs";
import {choice,finite} from "./validation.mjs";
import {sweptPoses} from "./geometry.mjs";

const positive=(value,name)=>{if(!Number.isFinite(value)||value<=0)throw new RangeError(`${name} must be a positive number.`);return value;};

// Validate the terrain flag a GM stores on a Region. Only the parameters each
// kind's rules read are kept; unknown keys are dropped rather than trusted.
export function terrainRegionData(raw) {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new RangeError("Terrain data must be an object with a kind.");
  const kind=choice(raw.kind,TERRAIN_REGION_KINDS,"terrain region kind");
  if(kind==="water")return {kind,depthFeet:positive(raw.depthFeet,"Water depth (feet)")};
  if(kind==="ditch") {
    if(raw.hasRamp!==undefined&&typeof raw.hasRamp!=="boolean")throw new RangeError("Ditch ramp must be true or false.");
    return {kind,widthFeet:positive(raw.widthFeet,"Ditch width (feet)"),hasRamp:raw.hasRamp===true};
  }
  if(kind==="fixedObstacle")return {kind,dp:finite(raw.dp,"Fixed obstacle DP",{min:1,integer:true})};
  return {kind};
}

// Foundry v14 Region elevation containment (RegionDocument._testElevation in
// the installed 14.371 core); saved null bounds are unbounded.
export function regionElevationIncludes(range,elevation) {
  const bottom=range?.bottom??-Infinity,top=range?.top??Infinity;
  finite(elevation,"Token elevation");
  if(elevation<bottom)return false;
  if(elevation===bottom)return true;
  return range?.topInclusive?elevation<=top:elevation<top;
}

// Supported subset of Foundry v14 Region shape source data: one unrotated,
// unanchored, pixel-sized rectangle, or one absolute-point polygon, with no
// holes. Other shapes are reported instead of approximated.
function shapePoints(shape,scale) {
  if(!shape||typeof shape!=="object")throw new RangeError("Region shape data is missing.");
  if(shape.hole)throw new RangeError("Terrain regions cannot use hole shapes.");
  if(shape.type==="rectangle") {
    if((shape.rotation??0)!==0||(shape.anchorX??0)!==0||(shape.anchorY??0)!==0)throw new RangeError("Terrain rectangles must be unrotated with a top-left anchor; use a polygon instead.");
    if(shape.gridBased)throw new RangeError("Grid-based terrain rectangles are not supported; use a pixel-sized rectangle or a polygon.");
    const x=finite(shape.x,"Rectangle x"),y=finite(shape.y,"Rectangle y"),width=positive(shape.width,"Rectangle width"),height=positive(shape.height,"Rectangle height");
    return [{x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height}].map(point=>({x:point.x/scale,y:point.y/scale}));
  }
  if(shape.type==="polygon") {
    const values=shape.points;
    if(!Array.isArray(values)||values.length<6||values.length%2)throw new RangeError("Terrain polygons need at least three points.");
    const points=[];
    for(let index=0;index<values.length;index+=2)points.push({x:finite(values[index],"Polygon x")/scale,y:finite(values[index+1],"Polygon y")/scale});
    const area=points.reduce((sum,point,index)=>{const next=points[(index+1)%points.length];return sum+point.x*next.y-next.x*point.y;},0)/2;
    if(Math.abs(area)<1e-9)throw new RangeError("Terrain polygons must enclose an area.");
    return points;
  }
  throw new RangeError(`Region shape type "${shape.type}" is not supported for terrain; use a rectangle or polygon.`);
}

// sources: [{id, name, shapes, terrain}] where terrain is the saved flag (or
// absent). scale: scene pixels per tabletop inch. Regions without a terrain
// flag are ignored; flagged regions that cannot be converted are returned in
// `unsupported` with the reason so the GM can correct them.
export function sceneTerrainRegions(sources,scale) {
  if(!Array.isArray(sources))throw new RangeError("Region sources must be an array.");
  positive(scale,"Scene scale");
  const regions=[],unsupported=[];
  for(const source of sources) {
    if(source?.terrain===undefined||source.terrain===null)continue;
    const id=String(source.id??""),name=String(source.name||id||"Region");
    try {
      const data=terrainRegionData(source.terrain);
      if(!Array.isArray(source.shapes)||source.shapes.length!==1)throw new RangeError("Terrain regions need exactly one shape.");
      regions.push({id,name,...data,points:shapePoints(source.shapes[0],scale)});
    } catch(error) {
      if(!(error instanceof RangeError))throw error;
      unsupported.push({id,name,reason:error.message});
    }
  }
  return {regions,unsupported};
}

// Ordered effects of one movement segment's terrain contacts (from
// detectTerrainRegions, chronological). Steps of type "tires" and "hazard" are
// automated by the service; "note" steps describe outcomes the rules leave to
// GM adjudication or that need workflows outside this slice (collisions with
// walls/fixed objects, drowning out, per-turn water deceleration). After a
// contact that stops or redirects the vehicle, later contacts are only noted:
// the GM decides whether the vehicle actually reached them.
const HALTS=new Set(["rubble-blocked","fixed-obstacle","water-stall","ditch-fall-in","ditch-requires-ramp-or-traverse","ditch-jump-required","ditch-adjudicate"]);
export function terrainMovementPlan(contacts,{speed=0,suspension="standard",debrisTriggeredThisPhase=false}={}) {
  if(!Array.isArray(contacts))throw new RangeError("Contacts must be an array.");
  const mph=Math.abs(finite(speed,"Speed"));
  let steps=[],debrisTriggered=false,halted=null,stopAt=null;
  const touched=contact=>contact.entered||contact.contactAfterStart;
  for(const contact of contacts) {
    const {id,kind,region={}}=contact,name=region.name||id,own=[];
    let hitsDebris=false;
    if(kind==="debris") {
      if(contact.entered&&!debrisTriggeredThisPhase&&!debrisTriggered) {
        if(!contact.startedInside){hitsDebris=true;own.push({type:"tires",id,name,kind},{type:"hazard",id,name,kind,difficulty:1});}
        else own.push({type:"note",id,name,kind,code:"debris-reentry"});
      }
    } else if(kind==="obstacle") {
      if(contact.entered&&!contact.startedInside)own.push({type:"tires",id,name,kind},{type:"hazard",id,name,kind,difficulty:3});
      if(contact.entries>1||(contact.entered&&contact.startedInside))own.push({type:"note",id,name,kind,code:"obstacle-reentry"});
    } else if((kind==="water"||kind==="ditch")&&contact.entered&&contact.startedInside) {
      // detectTerrainRegions times an initially occupied Region at the start of
      // the move, not at its later re-entry, so the GM places this event.
      own.push({type:"note",id,name,kind,code:"reentry"});
    } else if(kind==="water"&&contact.entered) {
      const effect=waterTravelResult({depthFeet:region.depthFeet,suspension});
      if(effect.hazard)own.push({type:"hazard",id,name,kind,difficulty:effect.hazard});
      own.push({type:"note",id,name,kind,code:effect.stalled?"water-stall":"water-travel",effect});
    } else if(kind==="ditch"&&contact.entered) {
      const effect=ditchCrossingResult({widthFeet:region.widthFeet,speed:mph,hasRamp:Boolean(region.hasRamp)});
      if(effect.outcome==="cross")own.push({type:"hazard",id,name,kind,difficulty:effect.hazard});
      else own.push({type:"note",id,name,kind,code:`ditch-${effect.outcome}`,effect});
    } else if(kind==="rubble") {
      if(touched(contact))own.push({type:"note",id,name,kind,code:"rubble-blocked"});
    } else if(kind==="fixedObstacle") {
      if(touched(contact))own.push({type:"note",id,name,kind,code:"fixed-obstacle",dp:region.dp});
    }
    if(!own.length)continue;
    if(halted){steps.push({type:"note",id,name,kind,code:"after-stop",after:halted});continue;}
    if(hitsDebris)debrisTriggered=true;
    steps.push(...own);
    const stop=own.find(step=>HALTS.has(step.code));
    if(stop){halted=stop.name;stopAt={id,name,index:contact.firstContactIndex,pose:contact.firstContactPose};}
  }
  // Debris is hit once per phase: a later debris hit settles a re-entry question.
  if(debrisTriggered)steps=steps.filter(step=>step.code!=="debris-reentry");
  return {steps,debrisTriggered,stop:stopAt};
}

// The part of a movement path up to a terrain stop, using the same 0.05 in
// sampling as detectTerrainRegions (whose fractional firstContactIndex counts
// those samples) and hazards.zoneContact. Road fields are checked against this
// prefix so nothing beyond an unresolved stop is applied.
export function pathBeforeStop(path,stop,step=0.05) {
  if(!stop)return path;
  const samples=[path[0]];
  for(let index=1;index<path.length;index++)samples.push(...sweptPoses(path[index-1],path[index],step).slice(1));
  return [...samples.slice(0,Math.floor(stop.index)+1),stop.pose];
}
