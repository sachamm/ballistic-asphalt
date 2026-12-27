// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 23: a pedestrian may move any movable obstacle. Picking it up
// takes one turn, the carrier moves one square per turn and cannot use a
// weapon, and putting it down takes one turn. Fixed hazards such as potholes
// cannot be moved. Pure helpers only; no Foundry globals.
import {counterCorners} from "./geometry.mjs";
import {polygonsOverlapInterior} from "./terrain.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {phaseStamp} from "./hazards.mjs";
import {finite} from "./validation.mjs";
import {sceneTerrainRegions,terrainRegionData} from "./terrain-scene.mjs";
import {climbing} from "./pedestrian-water.mjs";
import {climbRecord,offGroundRefusal} from "./climbing.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

// One turn is five phases in Classic, ten phases in Deluxe.
export const OBSTACLE_HANDLING_PHASES=5;
export const obstacleHandlingPhases=(ruleset=CLASSIC_RULESET)=>phasesPerTurn(ruleset);
// One quarter-inch square per turn is the 2.5 mph pedestrian pace (p. 44).
export const OBSTACLE_CARRY_SPEED=2.5;
export const CARRYING_WEAPON_REFUSAL="Put the carried obstacle down before using a weapon.";
// The weapon-use condition for a carrier (Classic p. 23: both hands hold the
// obstacle), or null. The shared weapon-use guard applies it.
export const carryingWeaponRefusal=system=>carryingObstacle(system)?CARRYING_WEAPON_REFUSAL:null;
export const NO_CARRIED_RECORD="The GM's record of this carried obstacle is missing, so the GM must restore the obstacle and clear the carrier.";

// The actor records only an id and a name; the Region data itself is kept in
// GM-only storage (see the obstacle service).
export const carryingObstacle=system=>Boolean(system?.carriedObstacle?.id);

// Saved terrain data of a Region a pedestrian may lift: an ordinary obstacle
// the GM has not marked immovable. Debris, rubble and fixed obstacles are not
// carried.
export const obstacleCarryable=terrain=>terrain?.kind==="obstacle"&&terrain.immovable!==true;

// True when the Region's interior overlaps the pedestrian's own quarter-inch
// square or one of the eight adjacent squares. `center` and `points` are in
// tabletop inches.
export function obstacleInReach(center,points) {
  finite(center?.x,"Pedestrian x");finite(center?.y,"Pedestrian y");
  return polygonsOverlapInterior(counterCorners({x:center.x,y:center.y,rotation:0},0.75,0.75),points);
}

// The refusal for starting a pick-up ("pickUp") or put-down ("putDown"), or
// null. The service and the sheet both use this text.
export function obstacleHandlingRefusal({system,state,participant=false,action}) {
  const data=system.pedestrian??{},active=Boolean(state?.active);
  if(system.onFoot===false)return "Leave the vehicle before handling an obstacle.";
  if(!controlsAvailable(system))return "This character cannot act.";
  // Encounter operations finish only in an encounter; between encounters a
  // stale one is cancelled when the next encounter starts.
  if(active&&(system.boarding?.encounter||system.personalOperation?.encounter))return "Finish the pending action before handling an obstacle.";
  if(active&&!participant)return "Include this pedestrian in the encounter.";
  if(active&&((data.pace==="rest"&&(data.restPhases??0)<Math.ceil((data.sprintPhases??0)/2))||data.standingUntil>phaseStamp(state)))return "Finish resting or standing up before handling an obstacle.";
  if(active&&climbing(data.ditchClimb,{encounter:state.id,now:phaseStamp(state)}))return "Finish climbing out of the ditch before handling an obstacle.";
  {const up=active&&climbRecord(data,state);if(up)return offGroundRefusal(up);}
  if(data.prone)return "Stand up before handling an obstacle.";
  if(active&&["sprint","crawl"].includes(data.pace))return "Finish sprinting or crawling before handling an obstacle.";
  if(action==="pickUp"&&carryingObstacle(system))return "This character is already carrying an obstacle.";
  if(action==="putDown"&&!carryingObstacle(system))return "This character is not carrying an obstacle.";
  return null;
}

// A point well inside a simple polygon: the middle of the widest inside run
// of the horizontal line halfway between two neighbouring vertex heights,
// weighted by that band's height. For a rectangle this is its centre; for a
// concave shape it lies in the shape, where the bounding-box centre may not.
export function interiorPoint(points) {
  const heights=[...new Set(points.map(point=>point.y))].sort((a,b)=>a-b);
  let best=null;
  for(let band=1;band<heights.length;band++) {
    const y=(heights[band-1]+heights[band])/2,crossings=[];
    points.forEach((point,index)=>{
      const next=points[(index+1)%points.length];
      if((point.y<y)!==(next.y<y))crossings.push(point.x+(y-point.y)*(next.x-point.x)/(next.y-point.y));
    });
    crossings.sort((a,b)=>a-b);
    for(let index=0;index+1<crossings.length;index+=2) {
      const score=(crossings[index+1]-crossings[index])*(heights[band]-heights[band-1]);
      if(!best||score>best.score)best={x:(crossings[index]+crossings[index+1])/2,y,score};
    }
  }
  if(!best||!(best.score>0))throw new RangeError("Obstacle polygons must enclose an area.");
  return {x:best.x,y:best.y};
}

const shapeOutline=shape=>shape.type==="rectangle"
  ?[{x:shape.x,y:shape.y},{x:shape.x+shape.width,y:shape.y},{x:shape.x+shape.width,y:shape.y+shape.height},{x:shape.x,y:shape.y+shape.height}]
  :Array.from({length:shape.points.length/2},(_,index)=>({x:shape.points[index*2],y:shape.points[index*2+1]}));

// The grid square (column and row from 0) holding the top-left corner of a
// Region's first shape, to tell apart obstacles that share a name. Null when
// the shape or grid size can't give one.
export function obstacleSquare(shapes,gridSize) {
  try{
    const corners=shapeOutline(shapes[0]).map(point=>[point.x,point.y]);
    if(!(gridSize>0)||!corners.length||corners.flat().some(value=>!Number.isFinite(value)))return null;
    return {x:Math.floor(Math.min(...corners.map(([x])=>x))/gridSize),y:Math.floor(Math.min(...corners.map(([,y])=>y))/gridSize)};
  }catch{return null;}
}

// The Region shape (pixels, already sanitised by obstacleRegionData) scaled by
// `factor` and moved so that an interior point lies at `center` (pixels).
// Placing an interior point under the carrier keeps a concave obstacle in
// reach of the square it is put down from.
export function shapesCenteredAt(shapes,center,factor=1) {
  if(!Array.isArray(shapes)||shapes.length!==1)throw new RangeError("A carried obstacle needs exactly one shape.");
  finite(center?.x,"Drop x");finite(center?.y,"Drop y");finite(factor,"Scene scale ratio",{min:Number.EPSILON});
  const [shape]=shapes;
  if(!["rectangle","polygon"].includes(shape?.type))throw new RangeError(`Region shape type "${shape?.type}" cannot be carried.`);
  if(shape.type==="polygon"&&(!Array.isArray(shape.points)||shape.points.length<6||shape.points.length%2))throw new RangeError("Obstacle polygons need at least three points.");
  // Offsets from the first corner are scaled, so the result doesn't depend
  // on where the shape sat on its original scene.
  const corners=shapeOutline(shape),origin={x:finite(corners[0].x,"Shape x"),y:finite(corners[0].y,"Shape y")};
  const outline=corners.map(point=>({x:(finite(point.x,"Shape x")-origin.x)*factor,y:(finite(point.y,"Shape y")-origin.y)*factor}));
  const anchor=interiorPoint(outline),dx=center.x-anchor.x,dy=center.y-anchor.y;
  // The rounded result is checked too: scaling down can collapse a thin
  // shape, which would no longer be the obstacle that was picked up.
  if(shape.type==="rectangle") {
    const scaledWidth=finite(shape.width,"Rectangle width",{min:Number.EPSILON})*factor,scaledHeight=finite(shape.height,"Rectangle height",{min:Number.EPSILON})*factor;
    const width=Math.round(scaledWidth),height=Math.round(scaledHeight);
    if(scaledWidth<1||scaledHeight<1)throw new RangeError("The obstacle would be too small to place at this scene's scale.");
    const x=Math.round(outline[0].x+dx),y=Math.round(outline[0].y+dy);
    // The drop point must be strictly inside, not on an edge.
    if(!(x<center.x&&center.x<x+width&&y<center.y&&center.y<y+height))throw new RangeError(OFF_SQUARE);
    return [{type:"rectangle",x,y,width,height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}];
  }
  // Every scaled edge must be at least a pixel long before rounding.
  // Lengths come from the unscaled differences, so the result doesn't depend on where the shape sat.
  const raw=shapeOutline(shape);
  if(raw.some((point,index)=>{const next=raw[(index+1)%raw.length];return Math.hypot(next.x-point.x,next.y-point.y)*factor<1-1e-9;}))throw new RangeError("The obstacle would be too small to place at this scene's scale.");
  const points=outline.map(point=>({x:Math.round(point.x+dx),y:Math.round(point.y+dy)}));
  if(!simplePolygon(points))throw new RangeError("The obstacle's outline would collapse at this scene's scale.");
  interiorPoint(points);
  // Rounding must not leave the drop point outside the outline.
  if(!insidePolygon(center,points))throw new RangeError(OFF_SQUARE);
  return [{type:"polygon",points:points.flatMap(point=>[point.x,point.y]),gridBased:false,hole:false}];
}

// Whether persisted Region shapes are the expected ones (the canonical form
// shapesCenteredAt produces), compared field by field rather than as text:
// the same shape type, point count and order, every coordinate and size
// within one pixel, other numbers (anchors, rotation) exactly, extra native
// fields only at an inert default, and an expected inert field that is
// missing is accepted. A polygon's bounding box must also match to a pixel.
// With `anyPosition` the shapes may be moved as a whole: one translation,
// taken from the first point, must bring every point within that pixel.
const inertShapeValue=value=>value==null||value===false||value===0||value==="";
const shapeOrigin=shape=>shape.type==="rectangle"?{x:shape.x,y:shape.y}:{x:shape.points?.[0],y:shape.points?.[1]};
const extent=points=>{const xs=points.filter((_,index)=>index%2===0),ys=points.filter((_,index)=>index%2===1);return {width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};};
function sameExtent(have,want) {
  if(!Array.isArray(have)||!Array.isArray(want))return false;
  const a=extent(have),b=extent(want);
  return Math.abs(a.width-b.width)<=1&&Math.abs(a.height-b.height)<=1;
}
export function shapesEquivalent(actual,expected,{anyPosition=false}={}) {
  if(!Array.isArray(actual)||!Array.isArray(expected)||actual.length!==expected.length)return false;
  const near=(have,want)=>typeof have==="number"&&Number.isFinite(have)&&Math.abs(have-want)<=1,size=near;
  return expected.every((want,index)=>{
    const have=actual[index];
    if(!have||typeof have!=="object"||have.type!==want.type)return false;
    const a=shapeOrigin(have),b=shapeOrigin(want),dx=anyPosition?a.x-b.x:0,dy=anyPosition?a.y-b.y:0;
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return false;
    for(const [key,value] of Object.entries(want)) {
      const got=have[key];
      if(got===undefined&&inertShapeValue(value))continue;
      if(key==="points"){if(!Array.isArray(got)||got.length!==value.length||!value.every((point,at)=>near(got[at],point+(at%2?dy:dx))))return false;}
      else if(key==="x"||key==="y"){if(!near(got,value+(key==="x"?dx:dy)))return false;}
      else if(["width","height"].includes(key)){if(!size(got,value))return false;}
      else if(typeof value==="number"){if(got!==value)return false;}
      else if(got!==value)return false;
    }
    // A polygon keeps its size too: its bounding box to a pixel, whatever
    // the tolerance on each point.
    if(want.type==="polygon"&&!sameExtent(have.points,want.points))return false;
    return Object.keys(have).every(key=>Object.hasOwn(want,key)||inertShapeValue(have[key]));
  });
}

// Whether `have` holds the settings in `want`: plain values equal, objects
// and arrays compared member by member, whatever their order, and members
// only one side has only at an inert value (null, false, 0, "" or empty).
const inertValue=value=>value==null||value===false||value===0||value===""||(Array.isArray(value)&&!value.length);
export function sameSettings(have,want) {
  if(want===null||typeof want!=="object")return have===want||(have===undefined&&inertValue(want))||(want===undefined&&inertValue(have));
  if(have==null&&inertValue(want))return true;
  if(!have||typeof have!=="object"||Array.isArray(have)!==Array.isArray(want))return false;
  if(Array.isArray(want))return have.length===want.length&&want.every((item,index)=>sameSettings(have[index],item));
  return Object.entries(want).every(([key,value])=>sameSettings(have[key],value))&&Object.keys(have).every(key=>Object.hasOwn(want,key)||inertValue(have[key]));
}
// Elevation settings compared exactly: bounds (null is open, zero is not),
// whether the top is inclusive, and no other fields.
const ELEVATION_FIELDS=["bottom","top","topInclusive"];
function sameElevation(have,want) {
  const a=have??{},b=want??{};
  if(typeof a!=="object"||Object.keys(a).some(key=>!ELEVATION_FIELDS.includes(key)))return false;
  return (a.bottom??null)===(b.bottom??null)&&(a.top??null)===(b.top??null)&&(a.topInclusive===true)===(b.topInclusive===true);
}
// Level lists compared as sets; an absent list is an empty one.
const sameLevels=(have,want)=>{
  const a=Array.isArray(have)?[...have].sort():[],b=Array.isArray(want)?[...want].sort():[];
  return a.length===b.length&&a.every((level,index)=>level===b[index]);
};
// For a Region placed from a floor that is no longer known: the elevation
// span and its open bounds must be the copy's, and a copy limited to levels
// must be on exactly one level (a copy without levels on none), so a placement
// can't have been widened across floors.
function placedFloorsMatch(persisted,expected) {
  const have=persisted?.elevation??{},want=expected.elevation??{};
  for(const bound of ["bottom","top"])if((have[bound]==null)!==(want[bound]==null))return false;
  if(want.bottom!=null&&want.top!=null&&!(Math.abs((have.top-have.bottom)-(want.top-want.bottom))<=1e-9))return false;
  if((have.topInclusive===true)!==(want.topInclusive===true))return false;
  // As placedObstacleData places it: a copy with a level list (even an empty
  // one) goes on the carrier's level, or none if the carrier has no level.
  return Array.isArray(expected.levels)?(persisted?.levels?.length??0)<=1:!persisted?.levels?.length;
}
// Obstacle terrain fields a carried copy keeps. Admission and placement
// checks share them, so a placed obstacle can always be picked up again.
const TERRAIN_FIELDS=["kind","immovable"];
const terrainKept=(have,want)=>Boolean(have)&&typeof have==="object"&&Object.keys(have).every(key=>TERRAIN_FIELDS.includes(key))&&sameSettings(have,want);
// Foundry v14 Region ownership uses the default and individual User ids. A zero
// for one user can override a wider default, so never treat it as a missing key.
function regionOwnership(value) {
  if(!value||typeof value!=="object"||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value))||
    Object.entries(value).some(([id,level])=>(id!=="default"&&!/^[A-Za-z0-9]{16}$/.test(id))||!Number.isInteger(level)||level< -1||level>3))
    throw new RangeError("Invalid Region ownership settings.");
  return {...value};
}
function sameOwnership(have={},want={}) {
  const a={default:0,...have},b={default:0,...want};
  return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([id,level])=>Object.hasOwn(b,id)&&b[id]===level);
}

// Whether a placed Region keeps the carried copy's configuration: display
// and restriction settings and the terrain flag, plus elevation and levels
// when `placed` is the exact placement asked for (recovery checks a Region
// that may have been placed from another floor).
export function placedConfigMatches(persisted,expected,{placed=true}={}) {
  const keys=["name","color","highlightMode","displayMeasurements","locked","restriction"];
  // Nothing a pick-up would refuse (behaviors, attachments, other flags,
  // unsupported settings) may appear on a placement.
  if(carriedRegionLoss(persisted))return false;
  // Exact placement: the same bounds (zero is not an open bound) and levels.
  if(placed&&!(sameElevation(persisted?.elevation,expected.elevation)&&sameLevels(persisted?.levels,expected.levels)))return false;
  // Older copies can omit these settings. Allow layer visibility from
  // earlier versions (0) and the v14 unlocked layer default (4).
  if(expected.locked===undefined&&persisted?.locked===true)return false;
  if((persisted.hidden??false)!==(expected.hidden??false)||!sameOwnership(persisted.ownership,expected.ownership))return false;
  if(expected.visibility===undefined&&![0,4].includes(persisted?.visibility??0))return false;
  if(expected.visibility!==undefined&&persisted.visibility!==expected.visibility)return false;
  // A copy without restriction settings must not gain an active restriction.
  if(expected.restriction===undefined&&persisted?.restriction?.enabled===true)return false;
  if(!placed&&!placedFloorsMatch(persisted,expected))return false;
  return keys.every(key=>expected[key]===undefined||sameSettings(persisted?.[key],expected[key]))
    &&terrainKept(persisted?.flags?.["ballistic-asphalt"]?.terrain,expected.flags?.["ballistic-asphalt"]?.terrain);
}

// Whether a closed outline has no repeated neighbouring points and no edges
// that touch other than at their shared corner.
const orientation=(a,b,c)=>Math.sign((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));
const onSegment=(a,b,p)=>Math.min(a.x,b.x)<=p.x&&p.x<=Math.max(a.x,b.x)&&Math.min(a.y,b.y)<=p.y&&p.y<=Math.max(a.y,b.y);
function segmentsTouch(a,b,c,d) {
  const o1=orientation(a,b,c),o2=orientation(a,b,d),o3=orientation(c,d,a),o4=orientation(c,d,b);
  if(o1!==o2&&o3!==o4)return true;
  return (o1===0&&onSegment(a,b,c))||(o2===0&&onSegment(a,b,d))||(o3===0&&onSegment(c,d,a))||(o4===0&&onSegment(c,d,b));
}
const OFF_SQUARE="The obstacle can't be placed over the carrier's square at this scene's scale.";
// Whether a point lies strictly inside a simple outline (even-odd rule); a
// point on an edge is not inside.
function insidePolygon(point,points) {
  for(let index=0;index<points.length;index++){const a=points[index],b=points[(index+1)%points.length];if(orientation(a,b,point)===0&&onSegment(a,b,point))return false;}
  let inside=false;
  for(let index=0,previous=points.length-1;index<points.length;previous=index++) {
    const a=points[index],b=points[previous];
    if((a.y>point.y)!==(b.y>point.y)&&point.x<a.x+(point.y-a.y)*(b.x-a.x)/(b.y-a.y))inside=!inside;
  }
  return inside;
}
export function simplePolygon(points) {
  const count=points.length;
  if(count<3)return false;
  const edge=index=>[points[index],points[(index+1)%count]];
  for(let index=0;index<count;index++){const [a,b]=edge(index);if(a.x===b.x&&a.y===b.y)return false;}
  for(let first=0;first<count;first++)for(let second=first+1;second<count;second++) {
    const adjacent=second===first+1||(first===0&&second===count-1);
    const [a,b]=edge(first),[c,d]=edge(second);
    if(adjacent) {
      // Neighbouring edges share one corner; folding back along each other is a collapse.
      const shared=second===first+1?b:a,far=second===first+1?d:c,near=second===first+1?a:b;
      if(orientation(near,shared,far)===0&&((far.x-shared.x)*(near.x-shared.x)+(far.y-shared.y)*(near.y-shared.y))>0)return false;
      continue;
    }
    if(segmentsTouch(a,b,c,d))return false;
  }
  return true;
}

// Why an obstacle Region couldn't be put down with its interior point at
// `center` (pixels, scaled by `factor`), or null. The pick-up runs this at
// the carrier's own centre and scene scale before anything changes, so an
// admitted obstacle can always be put down where it was picked up.
export function putDownRefusal(source,center,factor=1) {
  try{shapesCenteredAt(obstacleRegionData(source).shapes,center,factor);return null;}
  catch(error){if(error instanceof RangeError)return error.message;throw error;}
}

// The placed shape's outline in tabletop inches, for the reach check.
export const placedOutline=(shapes,scale)=>shapeOutline(shapes[0]).map(point=>({x:point.x/scale,y:point.y/scale}));

// A settings object of plain values only, which a copy keeps exactly.
const plainSettings=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value)&&Object.values(value).every(item=>item===null||["boolean","number","string"].includes(typeof item));
const bound=value=>value===null||value===undefined?null:finite(value,"Region elevation");
// The only Region data a carried obstacle keeps and a put-down recreates:
// name, display settings, ownership, movement restriction settings, one supported
// terrain shape, elevation, levels and the movable-obstacle terrain flag. Anything else is dropped, so a put-down
// never recreates more than a plain obstacle; carriedRegionLoss refuses a
// pick-up that would drop behaviors or other flags.
export function obstacleRegionData(source) {
  if(!source||typeof source!=="object")throw new RangeError("The carried obstacle record is missing.");
  const terrain=source.flags?.["ballistic-asphalt"]?.terrain;
  if(terrain===undefined||terrain===null)throw new RangeError("Only movable obstacle Regions can be carried.");
  const {kind,immovable}=terrainRegionData(terrain);
  if(!obstacleCarryable({kind,immovable}))throw new RangeError("Only movable obstacle Regions can be carried.");
  // A Region read only through Foundry's outline (an ellipse, a rotated rectangle, several shapes) is struck by
  // movement but has no plain shape a put-down could recreate, so it is not carried.
  const {regions:[checked],unsupported}=sceneTerrainRegions([{id:"carried",shapes:source.shapes,terrain}],1);
  if(!checked)throw new RangeError(`Only an obstacle drawn as one plain rectangle or polygon can be carried: ${unsupported[0]?.reason??"its shape could not be read"}`);
  const [shape]=source.shapes;
  const clean=shape.type==="rectangle"
    ?{type:"rectangle",x:shape.x,y:shape.y,width:shape.width,height:shape.height,anchorX:0,anchorY:0,rotation:0,gridBased:false,hole:false}
    :{type:"polygon",points:[...shape.points],gridBased:false,hole:false};
  // An outline that crosses or touches itself could never be put down again.
  if(!simplePolygon(shapeOutline(clean)))throw new RangeError("Obstacle outlines must not cross or touch themselves.");
  interiorPoint(shapeOutline(clean));
  const data={name:typeof source.name==="string"&&source.name.trim()?source.name:"Obstacle",shapes:[clean],flags:{"ballistic-asphalt":{terrain:terrainRegionData(terrain)}}};
  if(typeof source.color==="string"&&/^#[0-9a-f]{6}$/i.test(source.color))data.color=source.color;
  if(Number.isInteger(source.visibility)&&source.visibility>=0&&source.visibility<=4)data.visibility=source.visibility;
  if(source.hidden!==undefined) {
    if(typeof source.hidden!=="boolean")throw new RangeError("Region hidden must be true or false.");
    data.hidden=source.hidden;
  }
  if(source.ownership!==undefined)data.ownership=regionOwnership(source.ownership);
  if(["coverage","shapes"].includes(source.highlightMode))data.highlightMode=source.highlightMode;
  for(const key of ["displayMeasurements","locked"])if(typeof source[key]==="boolean")data[key]=source[key];
  if(source.elevation?.topInclusive!==undefined&&source.elevation.topInclusive!==null&&typeof source.elevation.topInclusive!=="boolean")throw new RangeError("Region elevation topInclusive must be true or false.");
  if(source.elevation&&typeof source.elevation==="object")data.elevation={bottom:bound(source.elevation.bottom),top:bound(source.elevation.top),topInclusive:source.elevation.topInclusive===true};
  if(Array.isArray(source.levels))data.levels=source.levels.filter(level=>typeof level==="string").slice(0,64);
  if(plainSettings(source.restriction))data.restriction={...source.restriction};
  return data;
}

// Region source keys a carried copy round-trips: obstacleRegionData keeps
// them (shapes, elevation and levels are re-placed under the carrier).
const KEPT_KEYS=new Set(["name","color","visibility","highlightMode","displayMeasurements","hidden","ownership","locked","shapes","elevation","levels","flags","restriction"]);
// Keys accepted only at their inert value, which a recreated Region also has.
// Document identity and bookkeeping (_id, _stats, sort) are not configuration.
const INERT_KEYS={
  _id:()=>true,_stats:()=>true,sort:()=>true,
  behaviors:value=>value==null||(Array.isArray(value)?value.length===0:Object.keys(value).length===0),
  // Only an empty token attachment is inert; any other field would be lost.
  attachment:value=>value==null||(typeof value==="object"&&Object.keys(value).every(key=>key==="token")&&value.token==null),
  _shapeConstraints:value=>value==null
};
const LOSS={behaviors:"Region behaviors",attachment:"a token attachment",_shapeConstraints:"shape constraints"};

// Why a Region can't be carried without losing configuration the put-down
// won't recreate, or null. A positive allowlist: every key must either be
// kept by the carried copy, with a value it keeps unchanged, or be at its
// inert value.
export function carriedRegionLoss(source) {
  if(!source||typeof source!=="object")return "the Region data is missing";
  for(const [key,value] of Object.entries(source)) {
    if(Object.hasOwn(INERT_KEYS,key)){if(!INERT_KEYS[key](value))return `it has ${LOSS[key]??`"${key}"`}, which would be lost`;continue;}
    if(!KEPT_KEYS.has(key))return `it has Region settings ("${key}") that carrying can't keep`;
  }
  // producedBy only stops a retried phase end placing a produced obstacle
  // twice, so a carried copy may drop it.
  const flags=source.flags??{},own=flags["ballistic-asphalt"]??{};
  if(Object.keys(flags).some(scope=>scope!=="ballistic-asphalt")||Object.keys(own).some(key=>!["terrain","placedFrom","producedBy"].includes(key)))return "it has other flags, which would be lost";
  // Display settings must survive unchanged.
  let kept;
  try{kept=obstacleRegionData(source);}catch(error){return `its obstacle data can't be carried (${error.message.replace(/\.$/,"")})`;}
  // The one shape is rebuilt from its supported fields; nothing else may be set.
  if(!shapesEquivalent(source.shapes,kept.shapes))return "its shape settings can't be kept";
  for(const key of ["name","color","visibility","highlightMode","displayMeasurements","locked"])
    if(source[key]!==undefined&&source[key]!==null&&source[key]!==""&&JSON.stringify(source[key])!==JSON.stringify(kept[key]))return `its "${key}" setting can't be kept`;
  // Terrain data the copy normalises must lose nothing but inert values.
  // Unknown terrain fields have no known inert value, so any of them refuses.
  if(!terrainKept(own.terrain,kept.flags["ballistic-asphalt"].terrain))return "its terrain settings can't be kept";
  // Elevation and levels are copied as they are, or the pick-up is refused.
  if(source.elevation!=null&&!sameElevation(source.elevation,kept.elevation))return "its elevation settings can't be kept";
  if(source.levels!=null&&!(Array.isArray(source.levels)&&sameLevels(source.levels,kept.levels)&&source.levels.length===kept.levels.length))return "its level settings can't be kept";
  // Movement restriction settings are copied whole, or the pick-up is refused.
  if(source.restriction!=null&&JSON.stringify(source.restriction)!==JSON.stringify(kept.restriction))return "its movement restriction settings can't be kept";
  return null;
}

// Classic p. 23: a carrier moves at most one quarter-inch square per turn,
// whatever pace it has (a gas-forced or fall-forced crawl included). Returns
// this phase's allowance: `moved` is the distance moved this turn, of which
// `spent` was moved this phase.
export function carriedAllowance(allowance,moved,spent) {
  return Math.max(0,Math.min(allowance,spent+0.25-moved));
}
