// SPDX-License-Identifier: GPL-3.0-only
import {sailingBody} from "../rules/amphibious.mjs";
import {sidecarObstacles} from "../rules/loose-sidecar.mjs";
import {isWaterBody} from "../rules/boats.mjs";
import {wheelSpec} from "../rules/tire-fit.mjs";
// Applies GM-defined terrain Regions to a completed vehicle movement segment.
// Scene Regions carry a `terrain` flag; the pure rules convert and evaluate it.
import {foundCover} from "./open-cover.mjs";
import {levelEdges} from "./edges.mjs";
import {edgeClimbs} from "../rules/edges.mjs";
import {wheelPositions} from "../rules/vehicles.mjs";
import {readFalling} from "../rules/falls.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
import {catalogApex,catalogBase,isCatalogFlight} from "../rules/catalog-airborne.mjs";
import {vehicleHeightFeet} from "../rules/cloud-lines.mjs";
import {tumbleOf} from "../rules/vehicle-heights.mjs";
import {oversizedTerrain} from "../rules/oversized.mjs";
import {arrivalContacts,detectTerrainRegions,debrisTireDamage,submergedTireTargeting,submergedTireRefusal} from "../rules/terrain.mjs";
import {obstacleRange,sceneTerrainRegions,clearsBreachLip,terrainEventCandidates,terrainEventResolver,terrainMovementPlan,COUNTED_KINDS,terrainRegionData,regionElevationIncludes,rampAtPoint,waterUnder,waterAtPoint,dryCells,waterSubmerges,waterTurnDeceleration,terrainTagAdmission,terrainTagRefusal} from "../rules/terrain-scene.mjs";
import {SURFACES,conditionsChange,roadConditions} from "../rules/conditions.mjs";
import {slickDamage} from "../rules/racing-slicks.mjs";
import {rubbleUnder} from "../rules/pedestrian-rubble.mjs";
import {slopeAtPoint,SLOPE_SOURCE,STEEP_SIDEWAYS_SOURCE} from "../rules/slope.mjs";
import {ATLAS_TERRAIN_KINDS,ROAD_ATLAS_SOURCE} from "../rules/atlas-terrain.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {rubbleContacts,rubbleStop} from "../rules/rubble-vehicles.mjs";
import {FIXED_OBSTACLE_KINDS} from "../rules/fixed-obstacle-collision.mjs";
import {pedestrianTarget} from "../rules/pedestrians.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {polygonsOverlapInterior} from "../rules/terrain.mjs";
import {counterTouchesPolygon,savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {countersOn} from "./encounter-scene.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {drownPlant} from "./drowning.mjs";
import {wheelPoint,knownWheelPosition,footprintSurface,surfaceRulesApply,unmarkedGroundSetting,UNMARKED_GROUND_FLAG,DEFAULT_UNMARKED_GROUND} from "../rules/surface-footprint.mjs";

const ID="ballistic-asphalt";
const KIND_NAMES={debris:"debris",obstacle:"obstacle",water:"water",ditch:"ditch",rubble:"rubble",fixedObstacle:"fixed obstacle",curb:"curb",crashBarrier:"crash barrier"};

// Classic p. 37: whether a pedestrian token's quarter-inch square overlaps a
// rubble Region's interior (on its level and elevation), as rubble movement
// reads it. Anything other than a pedestrian token is not in rubble.
export function pedestrianInRubble(token,{tokenPose}) {
  if(token?.documentName!=="Token"||!token.parent||token.actor?.type!=="driver")return false;
  const shape=tokenPose(token),{regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  return rubbleUnder(regions,[shape.pose]).length>0;
}
// The climb grade where a climber is (Sacha, 2026-12-25; #15): {task, name} from the graded Region under their square,
// else from one it touches, on their level; or {reason} when there is none, or the Regions there disagree.
export function climbGradeAt(actor,scene,{tokenPose}) {
  const {reason,here}=climbablesAt(actor,scene,{tokenPose});
  if(reason)return {reason};
  if(new Set(here.map(region=>region.climb)).size>1)return {reason:`The things to climb here have different grades (${here.map(region=>region.name).join(", ")}).`};
  return {task:here[0].climb,name:here[0].name};
}
// Everything with a climb grade in or beside the climber's square (`graded`), and those a climb starts on (`here`): the
// ones the square is in, else the ones it touches. `reason` says why there is none.
export function climbablesAt(actor,scene,{tokenPose}) {
  const counters=countersOn(actor,scene);
  if(counters.length!==1)return {reason:counters.length?`${actor.name} has more than one counter on the scene, so the map can't give a climb grade.`:`${actor.name} has no counter on the scene, so the map can't give a climb grade.`};
  const [token]=counters,shape=tokenPose(token),{regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  const graded=regions.filter(region=>region.climb&&besideClimb(shape,region));
  const corners=counterCorners(shape.pose,shape.length,shape.width),under=graded.filter(region=>polygonsOverlapInterior(corners,region.points));
  graded.push(...edgeClimbs(levelEdges(token,shape.scale).edges,shape.pose));
  const here=under.length?under:graded;
  if(!here.length)return {reason:"There is nothing with a climb grade here."};
  return {graded,here};
}
export const besideClimb=(shape,region)=>counterTouchesPolygon(shape,region.points,{tolerance:savedPositionTolerance(shape.scale)});
// A targeted pedestrian's cover and rubble modifier (see pedestrianTarget;
// `fire: false` for melee).
export const pedestrianPosture=(token,{tokenPose,fire=true})=>pedestrianTarget(token.actor.system,{inRubble:pedestrianInRubble(token,{tokenPose}),fire,found:foundCover(token,{tokenPose})});

// Foundry's own outline of a Region (the client RegionDocument's polygonTree:
// every shape converted and combined, holes cut out, as Foundry tests tokens
// against it), for terrain-scene's regionPoints. {points} (scene pixels) when
// it is one area with no holes, {problem} when it is not or when the Region
// is restricted by walls (its clipped outline depends on the walls, so only a
// plain saved shape is read), or null when no client polygon tree exists.
export const RESTRICTED_OUTLINE="Regions restricted by walls are read only from one plain rectangle or polygon, because the walls clip their outline.";
export function regionOutline(region) {
  if(region?.restriction?.enabled)return {problem:RESTRICTED_OUTLINE};
  let tree;
  try{tree=region?.polygonTree;}catch{return null;}
  if(!tree||typeof tree[Symbol.iterator]!=="function")return null;
  const nodes=[...tree],outer=nodes.filter(node=>!node.isHole);
  if(!nodes.length)return {problem:"The Region has no area."};
  if(outer.length!==1||nodes.length!==1)return {problem:`Terrain regions must be one area without holes; this one makes ${outer.length} separate area${outer.length===1?"":"s"}${nodes.length>outer.length?` with ${nodes.length-outer.length} hole${nodes.length-outer.length===1?"":"s"}`:""}.`};
  const points=Array.from(nodes[0].points??[]);
  return points.length>=6?{points}:{problem:"The Region has no area."};
}
// Saved Region source data (shapes and flags as persisted) and Foundry's
// outline where the client has one (regionOutline). With a token, Regions
// whose elevation range or scene levels exclude that token's saved elevation
// and level are left out.
export function terrainRegionSources(scene,token,reaches=null) {
  const position=token?.toObject(true);
  return (scene?.regions?.contents??[]).flatMap(region=>{
    const source=region.toObject(true);
    if(position&&(!(regionElevationIncludes(source.elevation,position.elevation??0)||reaches?.(source.elevation))||(position.level!=null&&typeof region.includedInLevel==="function"&&!region.includedInLevel(position.level))))return [];
    const terrain=source.flags?.[ID]?.terrain,outline=terrain===undefined||terrain===null?null:regionOutline(region);
    return [{id:region.id,name:source.name??region.name,shapes:source.shapes,terrain:source.flags?.[ID]?.terrain,...(outline?{outline}:{})}];
  });
}

// The Regions a collision can be resolved against. A falling vehicle's counter keeps the elevation it fell from, so
// for it these are also the Regions whose range lies anywhere between that height and the ground it falls to (#37):
// the GM resolves a wall hit on the way down with the same collision controls.
// A jump or vault rises instead: up to a quarter of its length times the slope of its launch, with the vehicle's
// own height on top.
export function collisionRegionSources(scene,token,state=null) {
  const turnState=token?.actor?.system?.turnState??{},ruleset=state?activeRuleset(state):worldRuleset();
  let fall=null,flight=null;
  try{fall=readFalling(turnState.falling,{ruleset});}catch{fall=null;}
  try{flight=readAirborne(turnState.airborne,{ruleset});}catch{flight=null;}
  const vault=turnState.crash?.kind==="vault"&&turnState.crash.started?turnState.crash:null;
  // A Catalog jump (#37) rises to its highest phase and may come down below its takeoff.
  const catalog=isCatalogFlight(flight)?flight:null;
  const rise=Math.max(catalog?catalogApex(catalog)*15:flight?flight.inches/4*Math.tan(flight.angle*Math.PI/180)*15:0,vault?(vault.inches??0)/4*15:0);
  if(!fall&&!catalog&&!(rise>0))return terrainRegionSources(scene,token);
  // A vault can stand the vehicle on its side or on end, so its reach upward allows for the counter's longer side.
  // One rolling, or left on its side, is as high as its counter is wide (tumbleOf).
  const data=token.toObject(true),feet=Number(scene?.grid?.distance)>0?Number(scene.grid.distance):15,sides=[Number(data.width)||0,Number(data.height)||0];
  const onEnd=vault?Math.max(...sides)*feet:tumbleOf(turnState).quarters%2?Math.min(...sides)*feet:0;
  const from=data.elevation??0,high=from+rise+Math.max(onEnd,vehicleHeightFeet(token.actor)),low=from-(fall?fall.heightInches*15:catalog?catalogBase(catalog)*15:0);
  return terrainRegionSources(scene,token,range=>(range?.bottom??-Infinity)<high&&(range?.top??Infinity)>low);
}

// The solid terrain Regions a vehicle in the air can meet (#37), each with its saved elevation range: fixed
// obstacles, arena walls, crash barriers and rubble. Every elevation is given; the caller compares heights. A Region
// off the counter's level counts only when its range says where it is.
const SOLID_KINDS=[...FIXED_OBSTACLE_KINDS,"rubble"];
export function solidRegions(token,scale,include=()=>true) {
  const level=token.toObject(true).level,ranges=new Map();
  const entries=terrainRegionSources(token.parent).filter(source=>{
    if(!SOLID_KINDS.includes(source.terrain?.kind)||!include(source.terrain))return false;
    const region=token.parent.regions.get(source.id),{bottom=null,top=null}=region.toObject(true).elevation??{};
    if(bottom===null&&top===null&&level!=null&&typeof region.includedInLevel==="function"&&!region.includedInLevel(level))return false;
    ranges.set(source.id,obstacleRange({bottom,top},source.terrain.heightFeet)??{bottom,top});return true;
  });
  const {regions,unsupported}=sceneTerrainRegions(entries,scale);
  return {solids:regions.map(region=>({region,range:ranges.get(region.id)})),unsupported};
}

// The ramp marker under a counter's centre, on its level and elevation.
export function rampUnder(token,{tokenPose}) {
  const shape=tokenPose(token),{regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),shape.scale);
  return rampAtPoint(regions,shape.pose);
}

function noteText(step) {
  const label=`${step.name} (${KIND_NAMES[step.kind]})`;
  switch(step.code) {
  case "water-travel":{const {speedLossPerTurn,depthFeet,maxDepthFeet}=step.effect;return `${label}: ${depthFeet} ft of water (limit ${maxDepthFeet} ft); maneuvers and braking over D3 are refused in the water; ${speedLossPerTurn?`${speedLossPerTurn} mph comes off at the end of each turn the vehicle ends in the water`:"no speed loss at this depth"}`;}
  case "water-stall":return `${label}: ${step.effect.depthFeet} ft exceeds the ${step.effect.maxDepthFeet} ft limit; the vehicle drowns out`;
  case "ditch-fall-in":return `${label}: the vehicle cannot cross; it falls in and hits the far wall at ${step.effect.impactSpeed} mph; resolve it with the ditch fall control in the GM adjudication panel`;
  case "ditch-jump-required":return `${label}: ramp present; resolve the crossing as a jump`;
  case "rubble-blocked":return `${label}: vehicles cannot enter rubble; the GM resolves the contact with the rubble collision control in the GM adjudication panel, or repositions the vehicle`;
  case "after-stop":return `${label}: also touched after ${step.after}; not applied, GM applies it only if the vehicle got this far`;
  case "fixed-obstacle":return step.unbreakable?`${label}: contact with a crash barrier, which does not break; resolve it with the collision tools`:`${label}: contact with a fixed obstacle${step.dp?` (${step.dp} DP)`:""}; resolve it with the collision tools`;
  default:throw new Error(`Unknown terrain note: ${step.code}`);
  }
}

// Read-only pass: this move's terrain candidates in path order and a resolver
// that settles each one as processZones reaches it among the road-field events.
// arrival: a jump landing; Regions under it are fresh entries.
// waterLoss: a bootlegger or T-stop stage that loses control on reaching water (Sacha's ruling, 2026-12-24).
export function planTerrainRegions(actor,token,path,state,{tokenPose,arrival=false,waterLoss=null}) {
  const none={reports:[],candidates:[],resolver:null,phase:null,stop:null};
  if(actor?.type!=="vehicle"||!Array.isArray(path)||path.length<2)return none;
  const geometry=tokenPose(token);
  const loose=sidecarObstacles(state,token.parent.id,token.toObject(true),geometry.scale);
  const {regions,unsupported}=sceneTerrainRegions([...terrainRegionSources(token.parent,token),...loose],geometry.scale);
  const reports=unsupported.map(entry=>`${entry.name}: terrain ignored; ${entry.reason}`);
  if(!regions.length)return {...none,reports};
  // Rubble is tested with its own footprint (rubbleFootprint), so a counter
  // stopped against its edge is not counted as in it.
  // Hulls and personal watercraft float. Keep water geometry for fields and
  // landing checks, but don't apply road travel or stall events to the craft.
  const afloat=isWaterBody(sailingBody(actor?.system));
  const all=detectTerrainRegions(path,{length:geometry.length,width:geometry.width},regions)
    .filter(contact=>contact.kind!=="rubble"&&!(afloat&&contact.kind==="water"))
    .filter(contact=>contact.kind!=="fixedObstacle"||!clearsBreachLip(contact.region,path,geometry,savedPositionTolerance(geometry.scale)));
  const rubble=rubbleContacts(path,geometry,regions);
  const detected=[...all,...rubble].sort((a,b)=>a.firstContactIndex-b.firstContactIndex||regions.indexOf(a.region)-regions.indexOf(b.region));
  const contacts=arrival?arrivalContacts(detected):detected;
  const phase=`${state.id}:${state.turn}:${state.phase}`,local=actor.system.turnState??{};
  // Each debris, obstacle, water or ditch Region counts once per phase (Sacha's ruling, 2026-12-24): the ones met
  // earlier this phase, and those under the counter as this move begins. A jump landing's ground is a fresh
  // contact (Sacha's confirmation of 2026-12-23, #206), so it starts from none.
  const countedThisPhase=arrival?[]:[...new Set([...countedRecord(local,phase),...contacts.filter(contact=>contact.startedInside&&COUNTED_KINDS.includes(contact.kind)).map(contact=>contact.id)])];
  const options={speed:actor.system.speed,suspension:actor.system.design?.suspension==="offroad"?"offroad":"standard",debrisTriggeredThisPhase:local.terrainDebrisPhase===phase,countedThisPhase,waterControlLoss:Boolean(waterLoss),regions,...oversizedTerrain(actor.system.design)};
  // Terrain stops depend only on geometry, speed and suspension, never on dice,
  // so the first one (`stop`) is known before anything resolves.
  const {stop}=terrainMovementPlan(contacts,options);
  return {reports,candidates:terrainEventCandidates(contacts,regions,options),resolver:terrainEventResolver(options),phase,stop};
}

// Resolves one terrain event. Every automated step happens at its own contact
// pose: the caller supplies `hazardAt(difficulty, pose)` and
// `tiresAt(tires, pose)`, which must resolve control, tire-loss hazards and
// crash headings at that pose; this module never reaches a lookup that
// defaults to the token's saved final position.
// `lossAt(pose)` (a bootlegger or T-stop stage) resolves the loss of control on reaching water.
export async function resolveTerrainEvent(actor,event,phase,{roll,rollReport,hazardAt,tiresAt,lossAt=null}) {
  const reports=[];
  if(event.debrisHit)await actor.update({"system.turnState.terrainDebrisPhase":phase});
  // Recorded before the event's effects, so a later move this phase does not count it again. An unconfirmed
  // save is reported once, by settleCountedTerrain after the move, which saves the whole set again.
  if(event.counted)await saveCountedTerrain(actor,phase,event.counted);
  for(const step of event.steps) {
    if(step.type!=="note"&&!step.pose)throw new Error("Terrain effects need their contact position.");
    const label=`${actor.name}, ${step.name} (${KIND_NAMES[step.kind]})`;
    if(step.type==="control-loss") {
      if(!step.pose||!lossAt)throw new Error("A loss of control on reaching water needs its contact position.");
      reports.push(`${label}: ${step.atStart?"in the water as this stage begins":"reaches the water"}, so the vehicle loses control; ${await lossAt(step.pose)}`);
    } else if(step.type==="tires") {
      const tires=[],lines=[];let damaged=false;
      for(const [index,tire]of actor.system.tires.entries()) {
        const copy={...(tire.toObject?.()??tire)};
        if(!tire.missing&&tire.value>0) {
          const result=await roll("1d6"),slick=Boolean(wheelSpec(actor.system.design??{},index).slick),damage=slickDamage(slick,debrisTireDamage(result.total));
          copy.value=Math.max(0,tire.value-damage);damaged||=copy.value<tire.value;
          lines.push(`tire ${index+1} ${rollReport("1d6",result)} - 3${slick?", doubled for a racing slick":""}: ${tire.value-copy.value} damage`);
        }
        tires.push(copy);
      }
      reports.push(`${label}: ${lines.length?lines.join(", "):"no intact tires"}`);
      if(damaged)reports.push(...await tiresAt(tires,step.pose));
    } else if(step.type==="hazard") {
      reports.push(`${label}: D${step.difficulty} hazard; ${await hazardAt(step.difficulty,step.pose)}`);
    } else {
      reports.push(`${actor.name}, ${noteText(step)}`);
      // Drowning out (Classic p. 24): the power unit is drowned where the move stops.
      if(step.code==="water-stall"){
        try{const line=await drownPlant(actor,phase);if(line)reports.push(line);}
        catch(error){console.warn("ballistic-asphalt | drowning write failed",error);gmNotice(`${actor.name}: the power unit was not drowned: ${failureText(error)}.`);reports.push(`${actor.name}: the power unit's drowned state was not saved (the GM has the reason); GM checks the power unit`);}
      }
    }
  }
  return reports;
}

// The debris, obstacle, water and ditch Regions already met in `phase`, as saved.
function countedRecord(local,phase) {
  const record=local?.terrainCounted;
  return record?.phase===phase&&Array.isArray(record.ids)?[...new Set(record.ids.filter(id=>typeof id==="string"))]:[];
}
const sameIds=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
// Adds `reached` to the Regions saved as met this phase, confirmed by reading back; an unconfirmed save is
// reported, never thrown. Merging keeps what a jump landing (which starts from none) did not list.
async function saveCountedTerrain(actor,phase,reached) {
  const saved=countedRecord(actor.system.turnState,phase),ids=[...new Set([...saved,...reached])];
  if(sameIds(saved,ids))return [];
  try{await actor.update({"system.turnState.terrainCounted":{phase,ids:[...ids]}});}
  catch(error){console.warn("ballistic-asphalt | terrain counted this phase not saved",error);}
  if(sameIds(countedRecord(actor.system.turnState,phase),ids))return [];
  return [`${actor.name}: the terrain it has met this phase was not confirmed saved; a later move this phase may count it again, so the GM checks repeat entries`];
}
// After a move's terrain events: saves what the move began on and reached, so a later move in the same phase
// treats it as already met (including what the vehicle was on when the phase began).
export async function settleCountedTerrain(actor,terrain) {
  if(!terrain?.resolver||!terrain.phase)return [];
  return saveCountedTerrain(actor,terrain.phase,terrain.resolver.counted);
}

// When a move's terrain walk is cut short by an error, the end-of-move save and its warning never run. This saves
// the record again and, if it is still not confirmed, tells the GM, so the unconfirmed save is not lost with the
// error. It never throws: the caller is already reporting the original failure.
export async function reportCountedTerrain(actor,terrain) {
  try{for(const line of await settleCountedTerrain(actor,terrain))gmNotice(`${line}.`);}
  catch(error){console.warn("ballistic-asphalt | terrain counted this phase not reported",error);}
}

// For a move that does not resolve zone events (a roll or vault): the Regions under the counter at `pose`, where
// it began, are recorded as met this phase, as an ordinary move records them.
export async function countTerrainUnder(actor,token,pose,state,{tokenPose}) {
  return settleCountedTerrain(actor,planTerrainRegions(actor,token,[pose,{...pose}],state,{tokenPose}));
}

// Sacha's ruling of 2026-12-24 (#245, reading 4): a hazard met during a move uses the worst surface under the
// counter where it happens. Returns pose => surface kind, or null where the scene has no surface rules (the
// recorded surface then applies). The scene is read on the first hazard; if it cannot be read, the hazard uses
// the recorded surface and the GM is told once.
export function surfaceReader(actor,token,{tokenPose}) {
  let read=null;
  const failed=error=>{
    console.warn("ballistic-asphalt | surface under a hazard not read",error);
    gmNotice(`${actor.name}: the surface under a hazard could not be read (${failureText(error)}); the recorded surface was used.`);
  };
  const reader=()=>{
    if(read)return read;
    try {
      const geometry=tokenPose(token);
      const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
      const setting=sceneUnmarkedGround(token.parent);
      if(!surfaceRulesApply(regions,setting))return read=()=>null;
      const design=actor.system.design??{},shape={length:geometry.length,width:geometry.width,body:design.body,reversed:Boolean(design.reversed)};
      // A pose that cannot be read falls back to the recorded surface too, and no later pose is tried.
      return read=pose=>{try{return footprintSurface(regions,pose,shape,setting).surface;}catch(error){failed(error);read=()=>null;return null;}};
    } catch(error) {
      failed(error);
      return read=()=>null;
    }
  };
  return pose=>pose?reader()(pose):null;
}

// Classic p. 37 with Sacha's 2026-12-23 decision (#13): where a forced move of
// this vehicle counter along `path` stops at rubble, or null (see rubbleStop).
// Read from the counter's scene and level before anything is written.
export function forcedRubbleStop(token,path,{tokenPose}) {
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  return rubbleStop(path,geometry,regions);
}

// Every field a road-conditions change is derived from or writes: the saved
// conditions, handling class and status, and the design fields that the
// off-road handling rule reads.
const CONDITION_DESIGN=["body","suspension","radial","reversed","offroad","slick"];
export function conditionsRecord(actor) {
  const {conditions,handlingClass,handling,design={}}=actor.system;
  return JSON.stringify({conditions:roadConditions(conditions),handlingClass,handling,design:CONDITION_DESIGN.map(key=>design[key]??null)});
}
// Saved counters within 0.01 in (one pixel at 100 px per inch) of the planned
// end are where the move ended.
const SAME_PLACE=0.01+1e-9;
export const CONDITIONS_CHANGED="The vehicle's road conditions or handling changed; refresh and try again.";
export const CONDITIONS_UNCONFIRMED="Road conditions were not confirmed saved. Review the vehicle's road conditions and handling class before trying again.";
export const EQUIPMENT_UNREFRESHED="Review the vehicle's handling class and active suspension, then set its road conditions again to refresh them.";
export const CONDITIONS_INCONSISTENT="The saved record matches neither the old road conditions nor the intended change, so the surface and its handling change may be only partly saved. Review the vehicle's road conditions and handling class; correct the handling class by hand, or use Initialize / update design between encounters.";

// Writes new road conditions together with the handling change they cause.
// `snapshot` (conditionsRecord, taken when the change was decided) is compared
// once, immediately before the write. Afterwards the whole record is read back
// and must equal the snapshot with only the written fields changed, so a
// design input changed during the write is caught too. A rejected write is
// unconfirmed, not an error: the caller's movement is already committed.
// The read-back decides, whatever the update call returned or threw: the
// intended record is saved; an untouched record
// (equal to the snapshot) is "unconfirmed" and truly unchanged; any other
// record (a partial write, or a field changed by someone else meanwhile) is
// "inconsistent" and needs the GM, so it is never reported as unchanged.
// Returns {saved, reason: null | "changed" | "unconfirmed" | "inconsistent", change}.
export async function writeRoadConditions(actor,next,{snapshot=conditionsRecord(actor)}={}) {
  if(conditionsRecord(actor)!==snapshot)return {saved:false,reason:"changed",change:null};
  const change=conditionsChange(actor.system.design,actor.system,next);
  const expected=JSON.stringify({...JSON.parse(snapshot),...change});
  try{await actor.update({"system.conditions":change.conditions,"system.handlingClass":change.handlingClass,"system.handling":change.handling});}
  catch(error){console.warn("ballistic-asphalt | road conditions write rejected",error);}
  // An unreadable record after the write is indeterminate: the GM reviews it.
  let record;
  try{record=conditionsRecord(actor);}
  catch(error){console.warn("ballistic-asphalt | road conditions read-back failed",error);return {saved:false,reason:"inconsistent",change};}
  if(record===expected)return {saved:true,reason:null,change};
  return {saved:false,reason:record===snapshot?"unconfirmed":"inconsistent",change};
}

// A scene's saved unmarked-ground setting (#245): "road", "offroad", or null when the GM chose none.
export function sceneUnmarkedGround(scene) {
  return unmarkedGroundSetting(scene?.flags?.[ID]?.[UNMARKED_GROUND_FLAG]);
}

// After a vehicle movement segment (Sacha's house rule of 2026-12-23, #245): the
// worst surface under any part of the saved counter becomes the vehicle's road
// surface, with its handling change (Classic pp. 15, 23), and whether its wheels
// end on different surfaces is recorded. Ground no surface Region covers takes
// the scene's unmarked-ground setting (road by default). The surface is not
// changed, and the GM is told why, when automation stopped earlier in the move
// (`halted`) or the saved counter is not where the move should have ended
// (`to`). Scenes with no surface Regions and no setting are unaffected.
// `refresh(actor)` re-derives equipment handling after a confirmed change.
export async function settleSurfaceRegion(actor,token,options) {
  if(actor?.type!=="vehicle"||!token)return [];
  // The move is already committed: anything unexpected becomes a GM note.
  try{return await settleSurface(actor,token,options);}
  catch(error){console.warn("ballistic-asphalt | surface settlement failed",error);gmNotice(`${actor.name}: road surface not settled: ${failureText(error)}.`);return [`${actor.name}: road surface not settled (the GM has the reason); GM sets it`];}
}
async function settleSurface(actor,token,{tokenPose,refresh,to=null,halted=null}) {
  const snapshot=conditionsRecord(actor),geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  const setting=sceneUnmarkedGround(token.parent);
  if(!surfaceRulesApply(regions,setting))return clearStraddling(actor);
  const current=roadConditions(actor.system.conditions).surface,kept=`road surface left as ${SURFACES[current]}`;
  if(halted)return [`${actor.name}: ${kept}; automation stopped at ${halted}, so the GM sets the surface once the vehicle is placed`,...await clearStraddling(actor)];
  const at=geometry.pose;
  if(to&&Math.hypot(at.x-to.x,at.y-to.y)>SAME_PLACE)return [`${actor.name}: the counter is not where this move ended; ${kept}, GM sets it`,...await clearStraddling(actor)];
  const design=actor.system.design??{};
  const end=footprintSurface(regions,at,{length:geometry.length,width:geometry.width,body:design.body,reversed:Boolean(design.reversed)},setting);
  const unmarked=`unmarked ground (${(setting??DEFAULT_UNMARKED_GROUND)==="offroad"?"off-road":"road"})`;
  const names=[...end.regions.map(region=>region.name),...(end.uncovered?[unmarked]:[])].join(", ");
  const reports=[];
  if(end.surface!==current) {
    const result=await writeRoadConditions(actor,{surface:end.surface},{snapshot});
    // An unsaved surface leaves the record to the GM, so the straddle is not recorded against it either.
    if(result.reason==="inconsistent")return [`${actor.name}, ${names}: road surface change to ${SURFACES[end.surface]} needs review. ${CONDITIONS_INCONSISTENT}`,...await clearStraddling(actor)];
    if(!result.saved)return [`${actor.name}, ${names}: road surface not changed to ${SURFACES[end.surface]}. ${result.reason==="changed"?CONDITIONS_CHANGED:CONDITIONS_UNCONFIRMED}`,...await clearStraddling(actor)];
    // The move is already committed: a failed refresh is reported, not thrown.
    try{await refresh(actor);reports.push(`${actor.name}, ${names}: road surface ${SURFACES[current]} to ${SURFACES[end.surface]}; handling class ${actor.system.handlingClass}`);}
    catch(error){console.warn("ballistic-asphalt | equipment handling refresh failed",error);reports.push(`${actor.name}, ${names}: road surface ${SURFACES[current]} to ${SURFACES[end.surface]}; equipment handling was not refreshed. ${EQUIPMENT_UNREFRESHED}`);}
  }
  return [...reports,...await recordStraddling(actor,end)];
}

// Whether the vehicle ends with its wheels on different surfaces (#245), saved for the record sheet; maneuvers
// work it out again along their own path. Reported while it straddles; an unconfirmed save is reported too.
async function recordStraddling(actor,end) {
  const names=[...new Set(end.wheels)].map(kind=>SURFACES[kind]);
  const surfaces=names.length>1?`${names.slice(0,-1).join(", ")} and ${names.at(-1)}`:names.join("");
  return saveStraddling(actor,end.straddling,end.straddling?[`${actor.name} straddles ${surfaces}: its maneuvers take +D1 while it does`]:[]);
}
// Where the system does not settle the surface (no surface rules on the scene, automation stopped, or the GM
// sets it), a straddle saved earlier no longer describes the vehicle and is cleared.
export async function clearStraddling(actor) {
  return actor.system.straddling?saveStraddling(actor,false,[]):[];
}
async function saveStraddling(actor,value,note) {
  if(Boolean(actor.system.straddling)===value)return note;
  try{await actor.update({"system.straddling":value});}
  catch(error){console.warn("ballistic-asphalt | straddling record rejected",error);}
  return Boolean(actor.system.straddling)===value?note:[...note,`${actor.name}: whether it straddles surfaces was not confirmed saved; the next maneuver still works it out from its path`];
}

// The steep road under the saved counter's centre (slopeAtPoint): null when there is none.
export function vehicleSlope(token,{tokenPose}) {
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  return slopeAtPoint(regions,geometry.pose);
}

// Water Regions the saved counter is in.
export function vehicleWater(token,{tokenPose}) {
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  return waterUnder(regions,[geometry.pose],geometry);
}

// The water under a dropped weapon's field on the dropping counter's scene and
// level (Sacha's ruling, 2026-12-24: the field's own area decides). `pose` is
// the field's centre and heading in inches; `shape` its {length, width}.
// Returns {water, touches, covered, dry}: `dry` lists the field's dry cells
// (dryCells) when it touches water. `covered`: it touches water and none of
// its cells is dry (oil and burning oil then have no effect). `submerged`:
// every cell is wholly in water (waterSubmerges; mines and spikes are hidden).
export function droppedFieldWater(token,{tokenPose},pose,shape) {
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  const water=waterUnder(regions,[pose],shape),touches=water.length>0,dry=touches?dryCells(regions,pose,shape):null;
  return {water,touches,covered:touches&&!dry.length,submerged:touches&&waterSubmerges(regions,pose,shape),dry};
}

// Classic p. 24: the to-hit modifier for targeting tire `tire` (its index in
// system.tires) of the vehicle on `token`: -2 in over 6 in of water, and a
// refusal in over a foot. Each tire is rated by the water at its own position
// on the saved counter (Sacha's ruling, 2026-12-24); the deepest water Region
// there applies, and a tire on dry ground has no modifier. Returns
// {modifier, names, depthFeet}.
// A tire index the vehicle doesn't have is refused. Otherwise a scene with no
// water gives no modifier, and a tire whose position can't be worked out (an
// unknown corner, or a tire count that matches no layout) falls back to the
// deepest water under the whole counter, the rule before the ruling, rather
// than refusing the shot.
export function tireWaterTargeting(token,{tokenPose},tire) {
  const system=token.actor.system,record=Array.isArray(system.tires)&&Number.isInteger(tire)?system.tires[tire]:undefined;
  if(!record)throw new RangeError("The targeted tire is not on this vehicle.");
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  if(!regions.some(region=>region.kind==="water"))return {modifier:0,names:[],depthFeet:0};
  const position=record.corner||wheelPositions(system.design??{},system.tires.length)[tire];
  const water=knownWheelPosition(position)?waterAtPoint(regions,wheelPoint(geometry.pose,geometry,position)):waterUnder(regions,[geometry.pose],geometry);
  if(!water.length)return {modifier:0,names:[],depthFeet:0};
  const depthFeet=Math.max(...water.map(region=>region.depthFeet)),names=water.map(region=>region.name);
  const result=submergedTireTargeting(depthFeet);
  if(!result.targetable)throw new Error(submergedTireRefusal(names,depthFeet));
  return {modifier:result.toHitModifier,names,depthFeet};
}

// Water Regions a path of counter poses crosses (interior overlap).
export function waterAlong(token,poses,{tokenPose}) {
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  return waterUnder(regions,poses,geometry);
}

// End of turn (Classic p. 24): a vehicle whose saved counter is in water loses
// 5 mph per whole half foot of the deepest water it is in (per whole half foot
// over 1.5 ft with off-road suspension). One snapshot (speed, suspension, counter pose)
// is compared immediately before the write, and the saved speed is read back.
// `counter()` may throw (an ambiguous counter); that is a GM note too.
// Drowned-out depths and every failure become GM notes; the turn's other bookkeeping always continues.
// `counter()` resolves the vehicle's counter (null when it has none) inside
// the same protection. A loss that brings the vehicle to rest is a stop like
// any other: it records the stop time (state.turn and phase), so a full
// stationary turn later allows reversing, and it ends a pending bootlegger or
// T-stop, whose continuation needs movement the stopped vehicle no longer has.
export async function settleWaterDeceleration(actor,{tokenPose,counter,state}) {
  if(actor?.type!=="vehicle"||actor.system.destroyed)return [];
  if(isWaterBody(sailingBody(actor?.system)))return [];
  try {
    // Everything the loss derives from: speed, suspension, which counter it
    // is, where it is (pose and elevation) and the water it is in.
    const read=()=>{const token=counter();return {token,record:JSON.stringify({speed:actor.system.speed,special:actor.system.turnState?.special??null,suspension:actor.system.design?.suspension??null,counter:token?.uuid??null,pose:token?tokenPose(token).pose:null,elevation:token?.elevation??null,water:token?vehicleWater(token,{tokenPose}):[]})};};
    const first=read(),token=first.token;if(!token)return [];
    const snapshot=first.record,record=()=>read().record,water=vehicleWater(token,{tokenPose});
    if(!water.length)return [];
    const names=water.map(region=>region.name).join(", ");
    const result=waterTurnDeceleration({speed:actor.system.speed,depths:water.map(region=>region.depthFeet),suspension:actor.system.design?.suspension==="offroad"?"offroad":"standard"});
    if(result.stalled)return [`${actor.name}, ${names}: ${result.depthFeet} ft of water is past its depth limit; it drowns out, so no water speed loss is applied`];
    if(result.loss===0||result.speed===actor.system.speed)return [];
    if(record()!==snapshot)return [`${actor.name}, ${names}: water speed loss not applied; the vehicle changed meanwhile, GM applies it`];
    const before=actor.system.speed,prior=JSON.parse(JSON.stringify(actor.system.turnState??{})),special=prior.special??null,stopped=result.speed===0;
    const stopStamp=state.turn*phasesPerTurn(activeRuleset(state))+state.phase-1;
    const patch={"system.speed":result.speed,...(stopped?{"system.turnState.stopStamp":stopStamp,"system.turnState.stoppedTurn":false}:{}),...(stopped&&special?{"system.turnState.special":null,"system.turnState.specialAimBlocked":false}:{})};
    try{await actor.update(patch);}
    catch(error){console.warn("ballistic-asphalt | water speed loss write rejected",error);}
    // Each field of the patch is checked on its own: a speed that did not save
    // with stop fields that did is reported as inconsistent, not as unsaved.
    const local=actor.system.turnState??{},value=(key,from)=>key==="special"?(from.special??null):from[key];
    const stopFields=Object.keys(patch).filter(key=>key!=="system.speed").map(key=>key.slice("system.turnState.".length));
    const unsaved=stopFields.filter(key=>value(key,local)!==(key==="special"?null:patch[`system.turnState.${key}`]));
    const moved=stopFields.filter(key=>JSON.stringify(value(key,local)??null)!==JSON.stringify(value(key,prior)??null));
    if(actor.system.speed!==result.speed)return [moved.length?`${actor.name}, ${names}: water speed loss of ${result.loss} mph was not confirmed saved, but part of the stop record (${moved.join(", ")}) was; GM checks the vehicle's speed, stop time and pending maneuver`:`${actor.name}, ${names}: water speed loss of ${result.loss} mph was not confirmed saved; GM checks the vehicle's speed`];
    if(unsaved.length)return [`${actor.name}, ${names}: speed ${before} to 0 mph saved, but the stop record${special?" and the end of the pending maneuver were":" was"} not confirmed; GM checks the vehicle's stop time${special?" and pending maneuver":""}`];
    // The loss was computed for the snapshot's counter, water and suspension.
    // The speed is saved from here on, so no failure may ask for it again.
    const changed=`${actor.name}, ${names}: speed ${before} to ${result.speed} mph saved, but the counter, its water or the suspension changed during the write; GM checks the water speed loss`;
    let after;
    try{after=record();}
    catch(error){console.warn("ballistic-asphalt | water speed loss read-back failed",error);gmNotice(`${actor.name}: the vehicle's counter could not be read back after the water speed loss: ${failureText(error)}.`);return [`${changed} (the vehicle's counter could not be read back; the GM has the reason)`];}
    if(after!==JSON.stringify({...JSON.parse(snapshot),speed:result.speed,special:stopped?null:special}))return [changed];
    const ended=stopped&&special?`; the pending ${special.kind==="bootlegger"?"bootlegger reversal":"T-stop"} ends with the vehicle at rest`:"";
    return [`${actor.name}, ${names}: ${result.depthFeet} ft of water, speed ${before} to ${result.speed} mph${ended}`];
  } catch(error) {
    console.warn("ballistic-asphalt | water speed loss failed",error);
    gmNotice(`${actor.name}: water speed loss not settled: ${failureText(error)}.`);
    return [`${actor.name}: water speed loss not settled (the GM has the reason); GM applies it`];
  }
}

export const TERRAIN_GM_ONLY="Only a GM can configure terrain regions.";
export const TERRAIN_NOT_REGION="Choose a scene Region.";
export const TERRAIN_CHANGED="The Region's shape or terrain changed while this was being saved; review it and save again.";
export const TERRAIN_OVERLAPPED="Another user changed this Region while the terrain was being saved, so it may not hold what was saved here; review it and save again if needed.";
export const TERRAIN_UNCONFIRMED="The terrain tag was not confirmed saved. Review the Region's terrain before trying again.";
// The saved shapes and terrain flag a tag decision depends on.
// Key order is not meaningful in saved data, so records sort their keys.
const canonical=value=>JSON.stringify(value,(key,item)=>item&&typeof item==="object"&&!Array.isArray(item)?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a<b?-1:a>b?1:0)):item);
export const sameTerrain=(a,b)=>canonical(a)===canonical(b);
export const terrainTagRecord=region=>{const source=region.toObject(true);return canonical({shapes:source.shapes??null,elevation:source.elevation??null,terrain:source.flags?.[ID]?.terrain??null});};

// Validate and store (or clear, with null) the terrain flag on a scene Region.
// Used by the GM configuration form and by macros or the console. Admission is
// terrainTagAdmission, the engine's own conversion. One snapshot of the
// Region's shapes, elevation and flag, taken when the tag is decided (`snapshot`, or
// now), is compared immediately before the write. A rejected write throws its
// own error; one that resolves is read back unless the caller confirms the
// saved flag itself (`confirm: false`, as the fixed-obstacle collision does,
// to word its own recovery). Refusals throw the same texts the form shows.
// `operation` is passed to the Region update, so a caller can recognise its
// own write in the updateRegion hook (removal then uses a ForcedDeletion
// update rather than unsetFlag, which takes no options). `also` adds other
// changes to the same update (a grenade blast records its id there, so a
// phase-end retry never applies it twice); removal then also uses an update.
//
// Every terrain write this system makes (the form, collisions, grenade blasts)
// waits its turn in one queue on this client, and its check, write and
// read-back run with no other of these writes in between. A write decided
// against an older view than the queue left fails as TERRAIN_CHANGED rather
// than overwriting it. A revision (`data` a function) is instead decided
// inside the queue: it receives the terrain flag and Region as they now stand
// and returns the tag to write (null removes it; undefined writes nothing), so
// a blast queued behind a GM edit damages the edited obstacle. Only the
// shapes are then held to the snapshot. `also` may likewise be a function of
// the Region. The form and the API reach this through requestTerrainWrite
// (module/services/gameplay.mjs), on the active GM's one queue, so a second
// GM's edit queues there too (#197). Edits made outside these services (Foundry's
// own Region sheet, a macro updating the Region) are not queued; Foundry has no
// conditional update.
let terrainQueue=null;
export async function configureTerrainRegion(region,data,user=game.user,{snapshot=null,confirm=true,operation=null,also=null,damage=false}={}) {
  if(!user?.isGM)throw new Error(TERRAIN_GM_ONLY);
  if(!region||region.documentName!=="Region")throw new Error(TERRAIN_NOT_REGION);
  const before=snapshot??terrainTagRecord(region);
  terrainQueue??=new foundry.utils.Semaphore(1);
  return terrainQueue.add(()=>writeTerrainRegion(region,data,{before,confirm,operation,also,damage}));
}
async function writeTerrainRegion(region,data,{before,confirm,operation,also,damage}) {
  if(typeof data==="function") {
    if(canonical(region.toObject(true).shapes??null)!==canonical(JSON.parse(before).shapes))throw new Error(TERRAIN_CHANGED);
    const current=region.toObject(true).flags?.[ID]?.terrain??null;
    data=data(current===null?null:structuredClone(current),region);
    if(data===undefined)return null;
    before=terrainTagRecord(region);
  }
  if(typeof also==="function")also=also(region);
  let terrain=null;
  if(data!==null) {
    // Editing a wall's rating on the terrain form preserves its openings.
    const old=region.toObject(true).flags?.[ID]?.terrain;
    if(data.wall&&old?.wall&&Boolean(data.collapseAt)===Boolean(old.collapseAt)&&old.breaches&&data.breaches===undefined)data={...data,breaches:old.breaches};
    const outline=regionOutline(region),admission=terrainTagAdmission({...region.toObject(true),...(outline?{outline}:{})},data,{damage});
    // A RangeError, as terrainRegionData has always thrown for invalid data.
    if(admission.problem)throw new RangeError(terrainTagRefusal(admission.problem));
    terrain=admission.terrain;
    // A steep road comes from a publication the world may hide (#28). A saved tag stays; only a new save is refused.
    if(terrain.kind==="slope")requireAllowedSource("A steep road",SLOPE_SOURCE,worldPublications());
    if(terrain.kind==="slope"&&terrain.steepSideways)requireAllowedSource("Steep-slope sideways checks",STEEP_SIDEWAYS_SOURCE,worldPublications());
    if(ATLAS_TERRAIN_KINDS.includes(terrain.kind))requireAllowedSource(`Road-atlas terrain (${terrain.kind})`,ROAD_ATLAS_SOURCE,worldPublications());
  }
  if(terrainTagRecord(region)!==before)throw new Error(TERRAIN_CHANGED);
  // Replace the whole flag: a merging update would keep another kind's values.
  const path=`flags.${ID}.terrain`;
  const extra=also??{},options=operation?[operation]:[];
  const result=terrain!==null?await region.update({[path]:new foundry.data.operators.ForcedReplacement(terrain),...extra},...options)
    :operation||also?await region.update({[path]:new foundry.data.operators.ForcedDeletion(),...extra},...options):await region.unsetFlag(ID,"terrain");
  // The flag is confirmed against the Region as saved: a shape changed during
  // the write is a conflict, even if the flag itself saved.
  if(confirm&&canonical(region.toObject(true).shapes??null)!==canonical(JSON.parse(before).shapes))throw new Error(TERRAIN_CHANGED);
  if(confirm&&canonical(region.toObject(true).flags?.[ID]?.terrain??null)!==canonical(terrain))throw new Error(TERRAIN_UNCONFIRMED);
  return result??region;
}
