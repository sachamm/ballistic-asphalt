// SPDX-License-Identifier: GPL-3.0-only
// Pure conversion from saved scene Region source data to terrain rule regions.
// No Foundry globals: callers pass plain source objects and the scene scale.
import {TERRAIN_REGION_KINDS,ditchCrossingResult,waterTravelResult,pointInPolygon,polygonsOverlapInterior} from "./terrain.mjs";
import {choice,finite} from "./validation.mjs";
import {launchAngleProblem} from "./jumping.mjs";
import {sweptPoses,normalizeAngle,counterCorners,counterPoint} from "./geometry.mjs";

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
  // A GM-placed ramp marker (Classic pp. 15-16 launch from a ramp's incline).
  // Reading keeps the full 0-90 range, so a marker saved before #207 with an
  // incline that cannot launch is still read, and refused at takeoff; saving
  // a new tag (terrainTagAdmission) admits only a launch angle.
  if(kind==="ramp")return {kind,angle:finite(raw.angle,"Ramp angle (degrees)",{min:0,max:90})};
  if(kind==="fixedObstacle")return {kind,dp:finite(raw.dp,"Fixed obstacle DP",{min:1,integer:true})};
  // Classic p. 23: some obstacles, such as potholes, cannot be carried.
  if(kind==="obstacle") {
    if(raw.immovable!==undefined&&typeof raw.immovable!=="boolean")throw new RangeError("Obstacle immovable must be true or false.");
    return raw.immovable?{kind,immovable:true}:{kind};
  }
  return {kind};
}

// Surface Regions name the road surface that the conditions rules read
// (Classic p. 15: gravel adds D1 to hazards and maneuvers; p. 23: off-road
// adds D1 to maneuvers and changes handling). Interpretation: a vehicle is on
// the surface under its counter's centre. If the centre lies in Regions of
// different surfaces, that is a conflict, and the caller leaves the surface to
// the GM.
export const SURFACE_KINDS=["paved","gravel","offroad"];
export function surfaceAtPoint(regions,point) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const matches=regions.filter(region=>SURFACE_KINDS.includes(region.kind)&&pointInPolygon(point,region.points));
  const kinds=[...new Set(matches.map(region=>region.kind))];
  return {surface:kinds.length===1?kinds[0]:null,conflict:kinds.length>1,regions:matches.map(({id,name,kind})=>({id,name,kind}))};
}

// Ramp markers are passive: movement over them has no terrain effect. The
// takeoff reads the ramp under the counter's centre, as surfaces are read.
// Ramps of different angles there are a conflict, left to the GM.
export function rampAtPoint(regions,point) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const matches=regions.filter(region=>region.kind==="ramp"&&pointInPolygon(point,region.points));
  const angles=[...new Set(matches.map(region=>region.angle))];
  return {angle:angles.length===1?angles[0]:null,conflict:angles.length>1,regions:matches.map(({id,name,angle})=>({id,name,angle}))};
}

// Water Regions (Classic p. 24) that a counter overlaps at any of `poses`, by
// interior overlap as for terrain entry, in scene order.
export function waterUnder(regions,poses,{length,width}) {
  if(!Array.isArray(regions)||!Array.isArray(poses))throw new RangeError("Regions and poses must be arrays.");
  const footprints=poses.map(pose=>counterCorners(pose,length,width));
  return regions.filter(region=>region.kind==="water"&&footprints.some(footprint=>polygonsOverlapInterior(footprint,region.points))).map(({id,name,depthFeet})=>({id,name,depthFeet}));
}

// Water Regions containing a point (a tire's position): the tire rule is rated
// tire by tire (Sacha's ruling, 2026-12-24).
export function waterAtPoint(regions,point) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  return regions.filter(region=>region.kind==="water"&&pointInPolygon(point,region.points)).map(({id,name,depthFeet})=>({id,name,depthFeet}));
}

// The cells of a rectangle (a dropped field) that no water Region's interior
// touches, as {forward, right, length, width} from its centre in inches, in
// quarter-inch cells (or as near as divides it evenly). A cell with any part in
// water is not dry.
export function dryCells(regions,pose,shape,cell=0.25) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  return fieldCells(shape,cell).filter(({forward,right,length,width})=>!waterUnder(regions,[{...counterPoint(pose,forward,right),rotation:pose.rotation}],{length,width}).length);
}
// A rectangle's quarter-inch cells (or as near as divides it evenly), as
// {forward, right, length, width} from its centre in inches.
function fieldCells({length,width},cell) {
  const along=Math.max(1,Math.round(length/cell)),across=Math.max(1,Math.round(width/cell)),cellLength=length/along,cellWidth=width/across;
  const cells=[];
  for(let i=0;i<along;i++)for(let j=0;j<across;j++)cells.push({forward:length/2-cellLength*(i+0.5),right:-width/2+cellWidth*(j+0.5),length:cellLength,width:cellWidth});
  return cells;
}

// Whether a rectangle (a dropped field) lies wholly in water, cell by cell:
// each quarter-inch cell's corners and centre, a hair inside it, must each be
// in some water Region, so two touching Regions can cover the field together.
// A thin strip of water across every cell does not cover it.
const COVER_INSET=1e-6;
export function waterSubmerges(regions,pose,shape,cell=0.25) {
  if(!Array.isArray(regions))throw new RangeError("Regions must be an array.");
  const water=regions.filter(region=>region.kind==="water");
  if(!water.length)return false;
  return fieldCells(shape,cell).every(({forward,right,length,width})=>{
    const along=Math.max(0,length/2-COVER_INSET),across=Math.max(0,width/2-COVER_INSET);
    return [[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].every(([f,r])=>{const point=counterPoint(pose,forward+f*along,right+r*across);return water.some(region=>pointInPolygon(point,region.points));});
  });
}

// Classic p. 24: no maneuver with an original, unmodified difficulty over D3
// can be made in water. Braking is a maneuver on the deceleration chart
// (p. 8), so braking harder than D3 is refused too. The sheet shows the first
// sentence; the service refusal repeats it and names the refused difficulty.
export const WATER_MANEUVER_CAP=3;
export function waterManeuverLimit(names) {
  return `In water (${names.join(", ")}), no maneuver whose base difficulty is over D3 can be made, including braking harder than D3.`;
}
export function waterManeuverRefusal(names,label,difficulty) {
  return `${waterManeuverLimit(names)} This ${label} is D${difficulty}.`;
}

// Classic p. 24: 5 mph off the speed per turn for each half foot of water, or
// for each half foot over 1.5 ft with off-road suspension; only whole half
// feet count (Sacha's ruling, 2026-12-24). The deepest water Region the
// counter is in at the end of the turn applies. Returns {depthFeet, loss,
// speed}, or {depthFeet, stalled:true} beyond the vehicle's depth limit, where
// it drowns out instead.
export function waterTurnDeceleration({speed,depths,suspension="standard"}) {
  finite(speed,"Speed");
  if(!Array.isArray(depths)||!depths.length)throw new RangeError("Water depths must be a non-empty array.");
  const depthFeet=Math.max(...depths.map(depth=>positive(depth,"Water depth (feet)")));
  const effect=waterTravelResult({depthFeet,suspension});
  if(effect.stalled)return {depthFeet,stalled:true,loss:null,speed};
  return {depthFeet,stalled:false,loss:effect.speedLossPerTurn,speed:Math.sign(speed)*Math.max(0,Math.abs(speed)-effect.speedLossPerTurn)};
}

// Admission for a GM's terrain tag on one Region: the same validation and
// shape conversion the movement engine applies (sceneTerrainRegions), so a
// tag admitted here is one the engine reads. Returns {terrain, problem}: the
// stored flag, or the reason it is refused. The configuration form and the
// service both word a refusal with terrainTagRefusal.
export function terrainTagAdmission(source,raw) {
  try {
    // A numeric ramp angle is held to the launch range first, so 100 degrees
    // gets the same message as 60.
    if(raw?.kind==="ramp"&&Number.isFinite(raw.angle)&&launchAngleProblem(raw.angle))return {terrain:null,problem:launchAngleProblem(raw.angle)};
    const terrain=terrainRegionData(raw);
    if(terrain.kind==="ramp"){const problem=launchAngleProblem(terrain.angle);if(problem)return {terrain:null,problem};}
    const [bad]=sceneTerrainRegions([{id:"region",name:"Region",shapes:source?.shapes,outline:source?.outline,terrain}],1).unsupported;
    return bad?{terrain:null,problem:bad.reason}:{terrain,problem:null};
  } catch(error) {
    if(error instanceof RangeError)return {terrain:null,problem:error.message};
    throw error;
  }
}
export const terrainTagRefusal=problem=>`Terrain was not set: ${problem}`;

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
  if(shape.gridBased)throw new RangeError("Grid-based terrain shapes are not supported; use a pixel-sized rectangle or a polygon.");
  if(shape.type==="rectangle") {
    if((shape.rotation??0)!==0||(shape.anchorX??0)!==0||(shape.anchorY??0)!==0)throw new RangeError("Terrain rectangles must be unrotated with a top-left anchor; use a polygon instead.");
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

// Foundry's own outline of a Region (regionOutline in
// services/terrain-regions.mjs): {points: [x0, y0, x1, y1, ...]} in scene
// pixels when the Region's shapes, combined as Foundry combines them, make one
// area with no holes; otherwise {problem}. Used for any shape the saved-data
// conversion above does not read exactly.
function outlinePoints(outline,scale) {
  if(outline?.problem)throw new RangeError(outline.problem);
  const values=outline?.points;
  if(!Array.isArray(values)||values.length<6||values.length%2)throw new RangeError("The Region's outline has fewer than three points.");
  const points=[];
  for(let index=0;index<values.length;index+=2)points.push({x:finite(values[index],"Outline x")/scale,y:finite(values[index+1],"Outline y")/scale});
  const area=points.reduce((sum,point,index)=>{const next=points[(index+1)%points.length];return sum+point.x*next.y-next.x*point.y;},0)/2;
  if(Math.abs(area)<1e-9)throw new RangeError("The Region's outline must enclose an area.");
  return points;
}
// One simple rectangle or polygon is read from its saved data, exactly as
// before; any other Region (rotated, anchored or grid-based rectangles,
// circles, ellipses and the other Foundry shapes, several shapes, holes) uses
// Foundry's outline when one is given, and is reported otherwise.
function regionPoints(source,scale) {
  let reason;
  if(Array.isArray(source.shapes)&&source.shapes.length===1) {
    try{return shapePoints(source.shapes[0],scale);}
    catch(error){if(!(error instanceof RangeError))throw error;reason=error.message;}
  } else reason="Terrain regions need exactly one shape.";
  if(source.outline)return outlinePoints(source.outline,scale);
  throw new RangeError(reason);
}

// sources: [{id, name, shapes, terrain, outline}] where terrain is the saved
// flag (or absent) and outline is Foundry's (optional; see regionPoints).
// scale: scene pixels per tabletop inch. Regions without a terrain flag are
// ignored; flagged regions that cannot be converted are returned in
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
      regions.push({id,name,...data,points:regionPoints(source,scale)});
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
  if(!path?.length)return [];
  const samples=[path[0]];
  for(let index=1;index<path.length;index++)samples.push(...sweptPoses(path[index-1],path[index],step).slice(1));
  return samples;
}

// Entry events for one contact, from detectTerrainRegions' entryPoints: each
// entry (re-entries included) at its earliest-contact position, a fractional
// index into sampleMovementPath(path). Hand-built contacts without entryPoints
// place their entries at the first contact.
function entryEvents(contact) {
  const fresh=contact.entered&&!contact.startedInside,count=Math.max(0,contact.entries??0);
  const points=(Array.isArray(contact.entryPoints)?contact.entryPoints:[]).slice(0,count);
  while(points.length<count)points.push({index:contact.firstContactIndex,pose:contact.firstContactPose});
  return points.map((point,ordinal)=>({index:point.index,pose:point.pose,first:fresh&&ordinal===0}));
}

// The confirmed tie rule (Sacha, 2026-12-20, #13). Positions closer than
// ZONE_TIE samples (0.0002 in, inside the precision of both contact searches)
// are the same position. Ties chain into one group, ordered by `rank` (terrain
// 0 before road fields 1), then scene `order`. `zoneRank` gives that rank.
export const ZONE_TIE=0.004;
export const zoneRank=item=>item.terrain||item.contact?0:1;
export function orderByPosition(items,rank=zoneRank) {
  const sorted=[...items].sort((first,second)=>first.index-second.index),ordered=[];
  for(let start=0;start<sorted.length;) {
    let end=start+1;
    while(end<sorted.length&&sorted[end].index-sorted[end-1].index<=ZONE_TIE)end++;
    ordered.push(...sorted.slice(start,end).sort((first,second)=>rank(first)-rank(second)||first.order-second.order));
    start=end;
  }
  return ordered;
}
// Whether `item` comes strictly before `event` under the same rule.
export function precedes(item,event,rank=zoneRank) {
  if(item.index<event.index-ZONE_TIE)return true;
  if(item.index>event.index+ZONE_TIE)return false;
  return rank(item)-rank(event)<0||(rank(item)===rank(event)&&item.order<event.order);
}

// Terrain event candidates of one movement segment, in path order: every
// entry (re-entries included) at its own position, a fractional index into
// sampleMovementPath(path); ties keep scene Region order. Rubble and fixed
// obstacles are one candidate: at the start if contact persisted to the first
// sample, otherwise at their first entry from outside. A start contact left
// before the first sample with no later entry is placed at the start only if
// contact continued after the start (contactAfterStart).
// With `regions` (the list given to detectTerrainRegions), `order` is each
// Region's scene order; otherwise it is the contact order.
export function terrainEventCandidates(contacts,regions=null) {
  if(!Array.isArray(contacts))throw new RangeError("Contacts must be an array.");
  const raw=[];
  contacts.forEach((contact,position)=>{
    const scene=Array.isArray(regions)?regions.indexOf(contact.region):-1,order=scene>=0?scene:position;
    if(["rubble","fixedObstacle"].includes(contact.kind)) {
      const entry=contact.persistedFromStart===false?contact.entryPoints?.[0]:null;
      if(entry)raw.push({contact,order,index:entry.index,pose:entry.pose,first:true});
      else if(contact.entered||contact.contactAfterStart)raw.push({contact,order,index:contact.firstContactIndex,pose:contact.firstContactPose,first:true});
    } else if(["debris","obstacle","water","ditch"].includes(contact.kind)) {
      for(const event of entryEvents(contact))raw.push({contact,order,...event});
    }
  });
  return orderByPosition(raw,()=>0);
}

// Resolves terrain candidates one at a time, as the caller reaches them in
// path order, so state only changes for events actually reached. `next(
// candidate, halted)` returns the candidate's event, or null when it has
// nothing to report. `halted` names what stopped the vehicle earlier in the
// move (a terrain stop or a loss of control) and `haltedBy` the Region that
// caused it, if any; after it, each other Region gets one after-stop note and
// nothing is automated. An event's steps are "tires" and
// "hazard" (automated, carrying the contact pose) or "note" (for the GM).
// `halts` marks an event that stops or could stop the vehicle: rubble, a
// fixed obstacle, drowning out, a ditch result other than a crossing, or any
// repeat entry into water or a ditch. Debris is hit once per phase.
const HALTS=new Set(["rubble-blocked","fixed-obstacle","water-stall","ditch-fall-in","ditch-requires-ramp-or-traverse","ditch-jump-required","ditch-adjudicate","reentry"]);
export function terrainEventResolver({speed=0,suspension="standard",debrisTriggeredThisPhase=false}={}) {
  const mph=Math.abs(finite(speed,"Speed"));
  let debrisTriggered=false;
  const noted=new Set();
  return {
    get debrisTriggered(){return debrisTriggered;},
    next(candidate,halted=null,haltedBy=null) {
      const {contact,first,index,pose}=candidate,{id,kind,region={}}=contact,name=region.name||id;
      if(halted) {
        // The Region that stopped the vehicle is not listed again.
        if(id===haltedBy)return null;
        // Debris already hit this phase cannot hit again: nothing for the GM to apply.
        if(kind==="debris"&&(debrisTriggeredThisPhase||debrisTriggered))return null;
        if(noted.has(`after:${id}`))return null;
        noted.add(`after:${id}`);
        return {id,name,kind,index,pose,afterStop:true,halts:false,debrisHit:false,steps:[{type:"note",id,name,kind,code:"after-stop",after:halted}]};
      }
      const own=[];let hitsDebris=false;
      if(kind==="debris") {
        if(first&&!debrisTriggeredThisPhase&&!debrisTriggered){hitsDebris=true;own.push({type:"tires",id,name,kind},{type:"hazard",id,name,kind,difficulty:1});}
        else if(!first&&contact.startedInside&&!debrisTriggeredThisPhase&&!debrisTriggered)own.push({type:"note",id,name,kind,code:"debris-reentry"});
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
      if(!own.length)return null;
      // Automated steps keep their contact pose: conditions (oil) and the crash
      // heading are read there, never at the saved final position.
      for(const step of own)if(step.type!=="note")step.pose=pose;
      // One note per Region for repeated re-entries.
      const notes=own.filter(step=>step.type==="note"&&["debris-reentry","obstacle-reentry","reentry"].includes(step.code));
      if(notes.length&&notes.length===own.length&&noted.has(`${notes[0].code}:${id}`))return null;
      for(const note of notes)noted.add(`${note.code}:${id}`);
      if(hitsDebris)debrisTriggered=true;
      return {id,name,kind,index,pose,afterStop:false,halts:own.some(step=>HALTS.has(step.code)),debrisHit:hitsDebris,steps:own};
    }
  };
}

// Terrain alone, with no other events: resolves every candidate in order.
// The first halting event is `stop`. A debris hit anywhere settles an earlier
// debris re-entry question, so those notes are dropped. `steps` flattens the
// events' steps in order.
export function terrainMovementPlan(contacts,options={}) {
  const resolver=terrainEventResolver(options);
  let events=[],stop=null;
  for(const candidate of terrainEventCandidates(contacts,options.regions??null)) {
    const event=resolver.next(candidate,stop?.name??null,stop?.id??null);
    if(!event)continue;
    events.push(event);
    if(event.halts&&!stop)stop={id:event.id,name:event.name,index:event.index,pose:event.pose};
  }
  const debrisTriggered=resolver.debrisTriggered;
  if(debrisTriggered)events=events.map(event=>({...event,steps:event.steps.filter(step=>step.code!=="debris-reentry")})).filter(event=>event.steps.length);
  return {events,steps:events.flatMap(event=>event.steps),debrisTriggered,stop};
}

// Exact entry position of a moving counter into something tested per pose:
// the first sample (index into `samples`) where `touches` holds, refined to
// the boundary crossing by scanning and bisecting between samples, so a brief
// contact between samples is found and the position is never rounded early.
// Returns {index, pose} or null when no tested pose touches.
export function firstContact(samples,touches) {
  if(!samples.length)return null;
  if(touches(samples[0]))return {index:0,pose:samples[0]};
  const at=(a,b,t)=>{const delta=normalizeAngle(b.rotation-a.rotation+180)-180;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,rotation:normalizeAngle(a.rotation+delta*t)};};
  for(let index=1;index<samples.length;index++) {
    const a=samples[index-1],b=samples[index];
    let low=null,high=null;
    for(let step=1;step<=16;step++)if(touches(at(a,b,step/16))){low=(step-1)/16;high=step/16;break;}
    if(high===null)continue;
    for(let round=0;round<40;round++){const mid=(low+high)/2;if(touches(at(a,b,mid)))high=mid;else low=mid;}
    return {index:index-1+high,pose:at(a,b,high)};
  }
  return null;
}
