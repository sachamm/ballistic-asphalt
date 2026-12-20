// SPDX-License-Identifier: GPL-3.0-only
// Pure conversion from saved scene Region source data to terrain rule regions.
// No Foundry globals: callers pass plain source objects and the scene scale.
import {TERRAIN_REGION_KINDS,ditchCrossingResult,waterTravelResult,polygonsOverlapInterior} from "./terrain.mjs";
import {choice,finite} from "./validation.mjs";
import {sweptPoses,counterCorners} from "./geometry.mjs";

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

// Samples a movement path exactly as detectTerrainRegions and
// hazards.zoneContact do, so their fractional sample indices line up.
export function sampleMovementPath(path,step=0.05) {
  const samples=[path[0]];
  for(let index=1;index<path.length;index++)samples.push(...sweptPoses(path[index-1],path[index],step).slice(1));
  return samples;
}

// Entry positions (sample indices) for one contact. The first entry from
// outside keeps detectTerrainRegions' exact firstContactIndex; later entries
// use the last clear sample before overlap, which is never later than the true
// entry. Entries detection counted but sampling missed are placed at the first
// contact, so nothing is timed later than it happened.
function entryEvents(contact,samples,length,width) {
  const fresh=contact.entered&&!contact.startedInside,count=contact.entries??0,events=[];
  if(samples&&Array.isArray(contact.region?.points)) {
    let inside=polygonsOverlapInterior(counterCorners(samples[0],length,width),contact.region.points);
    for(let index=1;index<samples.length;index++) {
      const now=polygonsOverlapInterior(counterCorners(samples[index],length,width),contact.region.points);
      if(now&&!inside)events.push({index:index-1,pose:samples[index-1]});
      inside=now;
    }
  }
  if(fresh) {
    const first={index:contact.firstContactIndex,pose:contact.firstContactPose};
    if(events.length&&events[0].index<=first.index)events.shift();
    events.unshift(first);
  }
  while(events.length<count)events.splice(fresh?1:0,0,{index:contact.firstContactIndex,pose:contact.firstContactPose});
  return events.slice(0,Math.max(count,0)).map((event,ordinal)=>({...event,first:fresh&&ordinal===0}));
}

// Ordered effects of one movement segment's terrain contacts. Every entry
// (including re-entries) and every rubble/fixed-obstacle touch becomes an
// event at its own position; events are walked in order. Steps of type
// "tires" and "hazard" are automated by the service; "note" steps describe
// outcomes left to the GM. The first event that stops or could stop the
// vehicle (rubble, fixed obstacle, drowning out, a ditch result other than a
// crossing, or any re-entry into water or a ditch) ends automation: later
// events are only listed, and `stop` gives its position for road fields.
// Pass `path`, `length` and `width` to time re-entries; without them every
// re-entry is placed at the Region's first contact.
const HALTS=new Set(["rubble-blocked","fixed-obstacle","water-stall","ditch-fall-in","ditch-requires-ramp-or-traverse","ditch-jump-required","ditch-adjudicate","reentry"]);
export function terrainMovementPlan(contacts,{speed=0,suspension="standard",debrisTriggeredThisPhase=false,path=null,length=1,width=0.5}={}) {
  if(!Array.isArray(contacts))throw new RangeError("Contacts must be an array.");
  const mph=Math.abs(finite(speed,"Speed"));
  const samples=path?sampleMovementPath(path):null;
  const events=[];
  contacts.forEach((contact,order)=>{
    if(["rubble","fixedObstacle"].includes(contact.kind)) {
      if(contact.entered||contact.contactAfterStart)events.push({contact,order,index:contact.firstContactIndex,pose:contact.firstContactPose,first:true});
    } else if(["debris","obstacle","water","ditch"].includes(contact.kind)) {
      for(const event of entryEvents(contact,samples,length,width))events.push({contact,order,...event});
    }
  });
  events.sort((a,b)=>a.index-b.index||a.order-b.order);
  let steps=[],debrisTriggered=false,halted=null,stop=null;
  const hitDebris=new Set(),noted=new Set();
  for(const event of events) {
    const {contact,first}=event,{id,kind,region={}}=contact,name=region.name||id,own=[];
    let hitsDebris=false;
    if(kind==="debris") {
      if(first&&!debrisTriggeredThisPhase&&!debrisTriggered){hitsDebris=true;own.push({type:"tires",id,name,kind},{type:"hazard",id,name,kind,difficulty:1});}
      else if(!first&&contact.startedInside&&!debrisTriggeredThisPhase&&!hitDebris.has(id))own.push({type:"note",id,name,kind,code:"debris-reentry"});
    } else if(kind==="obstacle") {
      if(first)own.push({type:"tires",id,name,kind},{type:"hazard",id,name,kind,difficulty:3});
      else own.push({type:"note",id,name,kind,code:"obstacle-reentry"});
    } else if(kind==="water"||kind==="ditch") {
      if(!first)own.push({type:"note",id,name,kind,code:"reentry"});
      else if(kind==="water") {
        const effect=waterTravelResult({depthFeet:region.depthFeet,suspension});
        if(effect.hazard)own.push({type:"hazard",id,name,kind,difficulty:effect.hazard});
        own.push({type:"note",id,name,kind,code:effect.stalled?"water-stall":"water-travel",effect});
      } else {
        const effect=ditchCrossingResult({widthFeet:region.widthFeet,speed:mph,hasRamp:Boolean(region.hasRamp)});
        if(effect.outcome==="cross")own.push({type:"hazard",id,name,kind,difficulty:effect.hazard});
        else own.push({type:"note",id,name,kind,code:`ditch-${effect.outcome}`,effect});
      }
    } else if(kind==="rubble")own.push({type:"note",id,name,kind,code:"rubble-blocked"});
    else if(kind==="fixedObstacle")own.push({type:"note",id,name,kind,code:"fixed-obstacle",dp:region.dp});
    if(!own.length)continue;
    // Automated steps keep their contact pose: conditions (oil) and the crash
    // heading are read there, never at the saved final position.
    for(const step of own)if(step.type!=="note")step.pose=event.pose;
    if(halted) {
      if(!noted.has(`after:${id}`)){noted.add(`after:${id}`);steps.push({type:"note",id,name,kind,code:"after-stop",after:halted});}
      continue;
    }
    // One note per Region for repeated re-entries.
    const notes=own.filter(step=>step.type==="note"&&["debris-reentry","obstacle-reentry","reentry"].includes(step.code));
    if(notes.length&&notes.length===own.length&&noted.has(`${notes[0].code}:${id}`))continue;
    for(const note of notes)noted.add(`${note.code}:${id}`);
    if(hitsDebris){debrisTriggered=true;hitDebris.add(id);}
    steps.push(...own);
    const halt=own.find(step=>HALTS.has(step.code));
    if(halt){halted=name;stop={id,name,index:event.index,pose:event.pose};}
  }
  // Debris is hit once per phase: a debris hit settles any re-entry question.
  if(debrisTriggered)steps=steps.filter(step=>step.code!=="debris-reentry");
  return {steps,debrisTriggered,stop};
}

// The part of a movement path up to a terrain stop, on the same sampling as
// sampleMovementPath. Road fields are checked against this prefix so nothing
// beyond an unresolved stop is applied.
export function pathBeforeStop(path,stop,step=0.05) {
  if(!stop)return path;
  return [...sampleMovementPath(path,step).slice(0,Math.floor(stop.index)+1),stop.pose];
}
