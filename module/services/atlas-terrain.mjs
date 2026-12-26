// SPDX-License-Identifier: GPL-3.0-only
// Service layer for optional road-atlas terrain rules (issue #311):
// dense wet woods (Atlas 3 p. 46), light brush (Atlas 6 p. 46), road holes (Atlas 1 p. 25),
// pool/pit edges (Atlas 4 p. 50), shootable ceilings (Atlas 3 p. 48), and steep-slope sideways
// crossings (Atlas 4 p. 48). All inactive unless the Road Atlases publication is allowed in world settings.
import {
  ROAD_ATLAS_PUBLICATION,CEILING_SOURCE,WOODS_MAX_SPEED,CEILING_TO_HIT_BONUS,CEILING_DEBRIS_DAMAGE,
  woodsUnder,woodsRangeModifier,brushLineEffect,holeOverlapSquares,holeFallCheck,
  pitOverlapFraction,pitEdgeResult,ceilingAtPoint,ceilingSquare,ceilingAttackResult,ceilingTargetsInSquare
} from "../rules/atlas-terrain.mjs";
import {SLOPE_SOURCE,slopeAtPoint,steepSlopeSideways} from "../rules/slope.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {attackModifiers,attackResult,spendShot,beamThroughCloud,cloudSteps} from "../rules/combat.mjs";
import {ammunitionSupply,consumeAmmunition} from "../rules/ammunition.mjs";
import {shotPower,damageFormula} from "../rules/twin-laser.mjs";
import {DROPPED_KINDS,aimingBonus} from "../rules/equipment.mjs";
import {vehicleArc} from "../rules/vehicles.mjs";
import {isTurretMount,turretBlockedEnd,turretBlockedMessage} from "../rules/turrets.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {firingPoint,lineLength} from "../rules/line-of-fire.mjs";
import {cloudLineDistance,firingHeight} from "../rules/cloud-lines.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {vehicleSensors,sensedNight,radarSight} from "../rules/vehicle-sensors.mjs";
import {sightPenalty} from "../rules/personal-effects.mjs";
import {finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {levelOf} from "./evening-out.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";

const EPSILON=1e-9;

export const atlasTerrainAllowed=()=>worldPublications().has(ROAD_ATLAS_PUBLICATION);

// Top-speed cap (20 mph) for a vehicle currently inside dense wet woods (Atlas 3, p. 46), or Infinity.
export function woodsCapAt(token,{tokenPose}) {
  if(!atlasTerrainAllowed()||!token?.parent)return Infinity;
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  return woodsUnder(regions,[geometry.pose],geometry).length?WOODS_MAX_SPEED:Infinity;
}

// Line-of-fire vegetation effects for dense wet woods (Atlas 3, p. 46) and light brush (Atlas 6, p. 46).
// Inactive when Road Atlases is not allowed in world settings.
export function vegetationShotEffect(source,muzzle,impact,{laser=false,radarOrIr=false,tokenPose,regions=null}) {
  if(!atlasTerrainAllowed()||!source?.parent)return {blocked:null,rangeModifier:null,brushModifier:0};
  const list=regions??sceneTerrainRegions(terrainRegionSources(source.parent,source),tokenPose(source).scale).regions;
  const brush=brushLineEffect(muzzle,impact,list,{laser,radarOrIr});
  if(brush.blocked)return {blocked:`Lasers cannot fire through light brush (${brush.regions.map(region=>region.name).join(", ")}).`,rangeModifier:null,brushModifier:0};
  const rangeModifier=woodsRangeModifier(muzzle,impact,list);
  return {blocked:null,rangeModifier,brushModifier:brush.modifier};
}

// Sampled checkpoints along `samples` at every full 1" of travel (or the end sample for moves under 1"),
// carrying each checkpoint's fractional index into `samples` so events merge in exact path order.
function indexedHoleCheckpoints(samples) {
  if(!Array.isArray(samples)||samples.length<2)return [];
  const points=[];
  let travelled=0,nextMark=1;
  for(let i=1;i<samples.length;i++) {
    const a=samples[i-1],b=samples[i],seg=Math.hypot(b.x-a.x,b.y-a.y);
    while(seg>EPSILON&&travelled+seg>=nextMark-EPSILON) {
      const t=Math.max(0,Math.min(1,(nextMark-travelled)/seg));
      const delta=(((b.rotation-a.rotation+180)%360)+360)%360-180;
      points.push({index:i-1+t,pose:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,rotation:((a.rotation+delta*t)%360+360)%360}});
      nextMark+=1;
    }
    travelled+=seg;
  }
  if(!points.length)points.push({index:samples.length-1,pose:samples.at(-1)});
  return points;
}

// Read-only pass: chronological hole (Atlas 1 p. 25) and pit-edge (Atlas 4 p. 50) event candidates along
// `samples` for grounded vehicles, so `processZones` resolves them in exact path order alongside mines,
// road fields, pedestrians, and other terrain Regions.
export function planAtlasMoveEvents(actor,token,samples,{tokenPose,arrival=false}) {
  if(!atlasTerrainAllowed()||actor?.type!=="vehicle"||!token?.parent||!Array.isArray(samples)||samples.length<2)return [];
  const turnState=actor.system.turnState??{};
  if(!arrival&&(turnState.airborne!=null||turnState.falling!=null))return [];
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  if(!regions.length)return [];
  const events=[];

  // 1. Road holes (Atlas 1, p. 25): checked at every full 1" along the move (or at the end for moves < 1").
  const holes=regions.filter(region=>region.kind==="hole");
  if(holes.length) {
    const checkpoints=indexedHoleCheckpoints(samples);
    for(const {index,pose} of checkpoints) {
      for(const hole of holes) {
        const squares=holeOverlapSquares(pose,geometry,hole.points);
        if(squares>0)events.push({atlas:{kind:"hole",region:hole,squares,pose},index,order:regions.indexOf(hole)});
      }
    }
  }

  // 2. Pool or pit edges (Atlas 4, p. 50): sampled continuously along `samples`.
  // A counter that starts clear enters at its first overlap; one already overlapping is checked only if it stays
  // overlapping after moving (and auto-falls at the earliest > 50% sample, else checks at greatest overlap).
  const pits=regions.filter(region=>region.kind==="pit");
  for(const pit of pits) {
    const startFrac=pitOverlapFraction(samples[0],geometry,pit.points);
    let best=0,bestIndex=-1,bestPose=null,auto=null;
    for(let i=1;i<samples.length;i++) {
      const fraction=pitOverlapFraction(samples[i],geometry,pit.points);
      if(fraction<=EPSILON)continue;
      if(fraction>0.5+EPSILON&&!auto)auto={fraction,index:i,pose:samples[i]};
      if(fraction>best){best=fraction;bestIndex=i;bestPose=samples[i];}
    }
    if(auto)events.push({atlas:{kind:"pit",region:pit,fraction:auto.fraction,pose:auto.pose},index:auto.index,order:regions.indexOf(pit)});
    else if(best>EPSILON&&(startFrac<=EPSILON||best>=startFrac-EPSILON))events.push({atlas:{kind:"pit",region:pit,fraction:best,pose:bestPose},index:bestIndex,order:regions.indexOf(pit)});
  }
  return events;
}

// Resolves one chronological road-atlas hole or pit event reached during `processZones`.
export async function resolveAtlasMoveEvent(actor,entry,halted,{roll,rollReport,hazardAt}) {
  const {kind,region,pose}=entry;
  if(halted)return {halted:false,reports:[`${actor.name}, ${region.name} (${kind==="hole"?"road hole":"pit edge"}): touched after ${halted}; not applied, GM applies it only if the vehicle got this far`]};
  if(kind==="hole") {
    const {squares}=entry;
    if(squares>6) {
      const check=holeFallCheck({squares});
      return {halted:true,name:region.name,pose,reports:[`${actor.name}, ${region.name} (road hole): covers ${check.squares} quarter-inch squares; falls into the hole automatically (GM resolves the drop)`]};
    }
    const rolled=await roll("1d6");
    const check=holeFallCheck({squares,roll:rolled.total});
    if(check.fell)return {halted:true,name:region.name,pose,reports:[`${actor.name}, ${region.name} (road hole): covers ${squares} quarter-inch squares; ${rollReport("1d6",rolled)} < ${squares}, falls into the hole (GM resolves the drop)`]};
    return {halted:false,reports:[`${actor.name}, ${region.name} (road hole): covers ${squares} quarter-inch squares; ${rollReport("1d6",rolled)}, clears the hole`]};
  }
  const edge=pitEdgeResult(entry.fraction),pct=Math.round(edge.fraction*100);
  if(edge.outcome==="auto-fall") {
    return {halted:true,name:region.name,pose,reports:[`${actor.name}, ${region.name} (pit edge): ${pct}% of the counter overlaps the opening; falls in automatically (GM resolves the drop)`]};
  }
  const check=await hazardAt(1,pose);
  if(check.lost)return {halted:true,name:region.name,pose,reports:[`${actor.name}, ${region.name} (pit edge): ${pct}% overlap; ${check.summary}; plunges into ${region.name} (GM resolves the drop)`]};
  return {halted:false,reports:[`${actor.name}, ${region.name} (pit edge): ${pct}% overlap; ${check.summary}; stays out of ${region.name}`]};
}

// Steep-slope sideways check (Atlas 4, p. 48) evaluated at the vehicle's actual ending pose, only if not halted earlier.
export async function settleSteepSlopeSideways(actor,token,endPose,halted,{tokenPose,controlCrash}) {
  const allowed=worldPublications();
  if(halted||!allowed.has(ROAD_ATLAS_PUBLICATION)||!allowed.has(SLOPE_SOURCE.publication)||actor?.type!=="vehicle"||!token?.parent||!endPose)return [];
  const turnState=actor.system.turnState??{};
  if(turnState.airborne!=null||turnState.falling!=null)return [];
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  const slope=slopeAtPoint(regions,endPose);
  if(!slope||slope.conflict||!steepSlopeSideways(slope,endPose.rotation))return [];
  const names=slope.regions.map(region=>region.name).join(", ");
  return [`${actor.name}, ${names} (steep slope sideways): turned more than 15 degrees off the slope; ${await controlCrash(endPose)}`];
}

// Shootable ceiling attack (Road Atlas 3, p. 48; #311):
// A vehicle weapon fires at a 1" square of a ceiling Region at +5 to hit; a single attack of >= dp (default 5)
// drops 1d6 debris on every vehicle (top armor) and exposed pedestrian in that 1" square.
// Enforces walls, smoke/paint/gas clouds, vegetation (brush laser block & penalties, woods range), and night/vision.
export async function shootCeiling(actor,payload,state,user,{
  owned,requireEncounter,phaseKey,assertMovementComplete,tokenFor,tokenPose,localState,crewActor,
  controllerId,requireWeaponPower,requireWeaponMount,operationalItems,exposedPedestrians,travelHeadingOf,
  roll,rollReport,saveEncounter,turnKey,recordCrewAction,wallsAt,arenaWallFireRefusal,wallBlocksSight,
  sceneClouds,lowestPoint,counterElevation,jammerOn,searchlightConditions
}) {
  requireAllowedSource("A shootable ceiling",CEILING_SOURCE,worldPublications());
  owned(actor,user);
  requireEncounter(actor,state);
  if(payload.phase!==phaseKey(state))throw new Error("The phase has changed; refresh before acting.");
  await assertMovementComplete(state);
  const weapon=actor.items.get(payload.itemId);
  if(!weapon||weapon.type!=="weapon"||weapon.system.location==="cargo")throw new Error("Choose an installed weapon to fire at the ceiling.");
  const data=weapon.system;
  if(DROPPED_KINDS.includes(data.kind)||data.kind==="grenadeLauncher")throw new Error("Choose a direct-fire weapon to shoot the ceiling.");
  if(data.automatic)throw new Error("This weapon fires automatically at its scheduled time.");
  const energy=data.kind==="laser";
  requireWeaponPower(actor,data);
  requireWeaponMount(actor.items.contents,data);
  const gunner=crewActor(actor,payload.person||controllerId(actor.system)||null,"gunner",{firing:true});
  const local=localState(actor,state);
  if(local.specialAimBlocked&&actor.system.speed!==0)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
  if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
  spendShot({ammunition:energy?Math.floor(actor.system.power.value/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,crewLastFired:gunner.system.lastFired,turnKey:turnKey(state),automatic:false,durability:data.durability.value});

  const source=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(source),scale=geometry.scale;
  const targetPoint={x:finite(Number(payload.x),"Target X (inches)"),y:finite(Number(payload.y),"Target Y (inches)")};
  const {regions}=sceneTerrainRegions(terrainRegionSources(source.parent,source),scale);
  const ceiling=ceilingAtPoint(regions,targetPoint);
  if(!ceiling)throw new Error("Choose a point inside a shootable ceiling Region.");
  const muzzle=firingPoint(geometry,data.mount);
  const range=lineLength(muzzle,targetPoint);
  if(range>(data.maxRange??Infinity))throw new Error("That ceiling square is beyond the weapon's maximum range.");
  if(!vehicleArc(geometry.pose,targetPoint,data.mount,actor.system.design.body,{onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??"right",blockedEnd:turretBlockedEnd(actor.items.contents,actor.system.design,data.mount)})) {
    throw new Error(!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"That ceiling square is outside the weapon's firing arc.");
  }

  // Standard line-of-fire checks: walls, clouds, vegetation, and night/vision.
  const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:targetPoint.x*scale,y:targetPoint.y*scale};
  const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part:"body",target:{}});
  if(wallRefusal)throw new Error(wallRefusal);
  if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the line of fire.");

  const firerHeight=lowestPoint(source)+firingHeight({mount:data.mount,vehicle:actor});
  const clouds=sceneClouds(source.parent,scale);
  const obscured=cloudLineDistance({...geometry.pose,...muzzle,z:firerHeight},{...targetPoint,z:counterElevation(source)+firerHeight},clouds);
  if(energy&&beamThroughCloud({distance:obscured,infrared:data.infrared}).blocked)throw new Error("A smoke, paint or gas cloud blocks this laser.");

  const sensors=vehicleSensors(actor.items.contents,{jamming:jammerOn(actor,state)});
  const gunnerIr=wornVision(gunner).some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted);
  const vegetation=vegetationShotEffect(source,muzzle,targetPoint,{laser:energy,radarOrIr:sensors.radar||sensors.infrared||gunnerIr,tokenPose,regions});
  if(vegetation.blocked)throw new Error(vegetation.blocked);

  const vision=personalVision(gunner,{night:state.nightCombat,automatic:false});
  vision.night=sensedNight(vision.night,sensors);
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:"",firerVehicleUuid:actor.uuid,automatic:false,targetToken:null,scene:source.parent,firer:gunner});
  lit.night=radarSight(lit.night,sensors);

  const computer=aimingBonus({items:operationalItems(actor),crew:actor.system.crew,personId:gunner.id,weapon,legacy:gunner.system.computer??0,automatic:false});
  const modifiers=attackModifiers({
    range,firerSpeed:Math.abs(actor.system.speed),targetSpeed:0,effectiveSpeed:0,skill:vehicleGunnery(gunner.system),
    computer,maneuver:local.maneuver??0,hazard:hazardInPhase(local),
    visibility:sightPenalty(gunner.system,lit.blinded)+lit.night+vision.paint-cloudSteps(obscured),
    other:CEILING_TO_HIT_BONUS+finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+(local.firePenalty??0)
  });
  if(vegetation.rangeModifier!==null&&vegetation.rangeModifier!==undefined)modifiers.range=vegetation.rangeModifier;
  if(vegetation.brushModifier)modifiers.brush=vegetation.brushModifier;

  // Roll to-hit (and damage + debris dice if hit) before writing.
  const attackDie=await roll("2d6");
  const outcome=attackResult({dice:attackDie.total,toHit:data.toHit,modifiers,range,maxRange:data.maxRange??Infinity});
  const damageRoll=outcome.hit?await roll(damageFormula(data)):null;
  const collapse=outcome.hit?ceilingAttackResult({damage:damageRoll.total,dp:ceiling.dp}):{collapsed:false,dp:ceiling.dp,debrisDamage:null};

  const hits=[],debrisReports=[];
  if(collapse.collapsed) {
    const square=ceilingSquare(targetPoint),level=levelOf(source),feet=new Set(exposedPedestrians(source.parent,state));
    const candidates=[];
    for(const token of source.parent.tokens.contents) {
      const person=feet.has(token),target=token.actor;
      if(!target||!(person||target.type==="vehicle"&&!target.system.destroyed)||levelOf(token)!==level)continue;
      if(person&&target.system.pedestrian?.cover==="safe")continue;
      candidates.push({token,person,target,...tokenPose(token)});
    }
    for(const entry of ceilingTargetsInSquare(square,candidates)) {
      const debris=await roll(CEILING_DEBRIS_DAMAGE);
      hits.push({
        actorUuid:entry.target.uuid,amount:debris.total,dice:debris.dice,cause:"falling ceiling debris",
        ...(entry.person?{personalBurst:true}:{side:"top",burst:true,controlAmount:debris.total,travelHeading:travelHeadingOf(entry.token,entry.target.system.speed)})
      });
      debrisReports.push(`${entry.target.name}${entry.person?"":", top"}: ${rollReport(CEILING_DEBRIS_DAMAGE,debris)}`);
    }
  }

  // Persist: crew firing action, then vehicle ammo/power + weapon stamp (confirmed), then queued debris hits.
  await recordCrewAction(gunner,state);
  const powerNext=energy?Math.max(0,actor.system.power.value-shotPower(data)):actor.system.power.value;
  const ammoUpdate=energy?{}:consumeAmmunition(data);
  const itemFields={"system.lastFired":turnKey(state),...Object.fromEntries(Object.entries(ammoUpdate).map(([k,v])=>[`system.${k}`,v]))};
  await savePerson(actor,{"system.power.value":powerNext,items:[itemPatch(weapon,itemFields)]},()=>actor.system.power.value===powerNext&&actor.items.get(weapon.id)?.system.lastFired===turnKey(state),"the ceiling shot");
  if(hits.length) {
    state.pending.push(...hits);
    await saveEncounter(state);
  }

  const head=`${actor.name} (${weapon.name}) shoots ceiling ${ceiling.name} at (${Number(targetPoint.x.toFixed(2))}, ${Number(targetPoint.y.toFixed(2))}): 2d6 ${attackDie.total} -> ${outcome.total} vs ${outcome.required}`;
  if(!outcome.hit)return `${head}, miss.`;
  if(!collapse.collapsed)return `${head}, hit for ${damageRoll.total} (under ${collapse.dp} DP threshold; ceiling holds).`;
  return `${head}, hit for ${damageRoll.total} (>= ${collapse.dp} DP): ceiling debris falls! ${debrisReports.length?debrisReports.join("; "):"No targets in that 1-inch square."}`;
}
