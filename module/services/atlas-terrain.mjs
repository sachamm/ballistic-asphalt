// SPDX-License-Identifier: GPL-3.0-only
import {blownPatch} from "../rules/port-patch.mjs";
import {electronicsPower,electronicsDrain,reserveSaved} from "../rules/laser-reserve.mjs";
import {guidanceModifier} from "../rules/radio-control.mjs";
import {firingManeuver} from "../rules/combat-accessories.mjs";
import {requirePintleGunner} from "../rules/pintle.mjs";
// Service layer for optional road-atlas terrain rules (issue #311):
// dense wet woods (Atlas 3 p. 46), light brush (Atlas 6 p. 46), road holes (Atlas 1 p. 25),
// pool/pit edges (Atlas 4 p. 50), shootable ceilings (Atlas 3 p. 48), and steep-slope sideways
// crossings (Atlas 4 p. 48). All inactive unless the Road Atlases publication is allowed in world settings.
import {
  ROAD_ATLAS_PUBLICATION,CEILING_SOURCE,WOODS_MAX_SPEED,CEILING_TO_HIT_BONUS,CEILING_DEBRIS_DAMAGE,
  woodsUnder,woodsRangeModifier,brushLineEffect,holeOverlapSquares,holeFallCheck,indexedHoleCheckpoints,
  pitOverlapFraction,pitEdgeResult,ceilingAtPoint,ceilingSquare,ceilingAttackResult,ceilingTargetsInSquare
} from "../rules/atlas-terrain.mjs";
import {SLOPE_SOURCE,slopeAtPoint,steepSlopeSideways} from "../rules/slope.mjs";
import {sceneTerrainRegions,firstContact} from "../rules/terrain-scene.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {attackModifiers,attackResult,spendShot,beamThroughCloud,cloudSteps} from "../rules/combat.mjs";
import {ammunitionSupply,consumeAmmunition} from "../rules/ammunition.mjs";
import {shotPower,damageFormula,cloudBonusLoss} from "../rules/twin-laser.mjs";
import {DROPPED_KINDS,aimingBonus} from "../rules/equipment.mjs";
import {vehicleArc} from "../rules/vehicles.mjs";
import {isTurretMount,turretBlockedEnd,turretBlockedMessage,turretGunnerBonus,turretGunnerRefusal} from "../rules/turrets.mjs";
import {barredPassenger,barredSidecarRider} from "../rules/substitute-driver.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {paintPenalty} from "../rules/field-guns.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {firingPoint,lineLength} from "../rules/line-of-fire.mjs";
import {cloudLineDistance,firingHeight} from "../rules/cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {vehicleSensors,sensedNight,radarSight} from "../rules/vehicle-sensors.mjs";
import {sightPenalty} from "../rules/personal-effects.mjs";
import {finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {levelOf} from "./evening-out.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";
import {cloudLinePenalty} from "../rules/cloud-lines.mjs";
import {activeRuleset} from "./ruleset.mjs";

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

// Read-only pass: chronological hole (Atlas 1 p. 25) and pit-edge (Atlas 4 p. 50) event candidates along
// `samples` for grounded vehicles, so `processZones` resolves them in exact path order alongside mines,
// road fields, pedestrians, and other terrain Regions.
export function planAtlasMoveEvents(actor,token,samples,{tokenPose,arrival=false}) {
  if(!atlasTerrainAllowed()||actor?.type!=="vehicle"||!token?.parent||!Array.isArray(samples)||samples.length<(arrival?1:2))return [];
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

  // 2. Pool or pit edges (Atlas 4, p. 50): refined with `firstContact` along `samples` so boundary order
  // matches mines and other hazards between consecutive samples. The immediate Control Roll fires at the
  // refined first positive overlap (<= 50%), and an auto-fall fires at the refined first crossing > 50%.
  const pits=regions.filter(region=>region.kind==="pit");
  const refine=(predicate,startMatches)=>{
    if(!startMatches)return firstContact(samples,predicate);
    if(predicate(samples[1]))return {index:0,pose:samples[0]};
    const later=firstContact(samples.slice(1),predicate);
    return later?{index:later.index+1,pose:later.pose}:null;
  };
  for(const pit of pits) {
    const overlapAt=pose=>pitOverlapFraction(pose,geometry,pit.points);
    const order=regions.indexOf(pit);
    if(samples.length===1) {
      const fraction=overlapAt(samples[0]);
      if(fraction>EPSILON)events.push({atlas:{kind:"pit",region:pit,fraction,pose:samples[0]},index:0,order});
      continue;
    }
    const overlapsPit=pose=>overlapAt(pose)>EPSILON,overHalfPit=pose=>overlapAt(pose)>0.5+EPSILON;
    const startFrac=overlapAt(samples[0]),startOverlap=startFrac>EPSILON,startAuto=startFrac>0.5+EPSILON;
    const autoHit=refine(overHalfPit,startAuto);
    let edgeHit=null;
    if(!startAuto)edgeHit=refine(overlapsPit,startOverlap);
    else if(!overHalfPit(samples[1])&&overlapsPit(samples[1]))edgeHit={index:1,pose:samples[1]};
    else if(!overlapsPit(samples[1])){const later=firstContact(samples.slice(1),overlapsPit);if(later)edgeHit={index:later.index+1,pose:later.pose};}
    if(edgeHit&&(!autoHit||edgeHit.index<autoHit.index)) {
      const fraction=overlapAt(edgeHit.pose);
      if(fraction<=0.5+EPSILON)events.push({atlas:{kind:"pit",region:pit,fraction,pose:edgeHit.pose},index:edgeHit.index,order});
    }
    if(autoHit)events.push({atlas:{kind:"pit",region:pit,fraction:overlapAt(autoHit.pose),pose:autoHit.pose},index:autoHit.index,order});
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
  const edge=pitEdgeResult(entry.fraction);
  const pct=edge.outcome==="auto-fall"?Math.max(51,Math.round(edge.fraction*100)):Math.max(1,Math.round(edge.fraction*100));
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
  sceneClouds,sceneHotClouds,lowestPoint,counterElevation,radarDown,searchlightConditions
}) {
  requireAllowedSource("A shootable ceiling",CEILING_SOURCE,worldPublications());
  if(actor?.type!=="vehicle")throw new Error("Shoot a ceiling from a vehicle.");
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
  requireWeaponMount(actor.items.contents,data,actor.system,state);
  const gunner=crewActor(actor,payload.person||controllerId(actor.system)||null,"gunner",{firing:true});
  requirePintleGunner(actor,weapon,gunner,state);
  if(barredPassenger(actor.system,gunner.id))throw new Error("Passengers cannot fire vehicle weapons.");
  if(barredSidecarRider(actor.system,gunner.id)&&!data.onSidecar)throw new Error("A sidecar passenger can only fire sidecar-mounted weapons.");
  const turretRefusal=turretGunnerRefusal(actor.items.contents,actor.system.crew,gunner.id,weapon);
  if(turretRefusal)throw new Error(turretRefusal);
  if(data.onSidecar&&(!actor.system.design?.sidecar||!actor.system.sidecar?.attached))throw new Error("A detached sidecar's weapons cannot fire.");
  const local=localState(actor,state);
  if(local.specialAimBlocked&&actor.system.speed!==0)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
  if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
  spendShot({ammunition:energy?Math.floor(electronicsPower(actor.system,actor.items.contents)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,crewLastFired:gunner.system.lastFired,turnKey:turnKey(state),automatic:false,durability:data.durability.value});

  const source=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(source),scale=geometry.scale;
  const coordinate=(value,label)=>{if(value===""||value===null||value===undefined)throw new Error(`${label} is required.`);return finite(Number(value),label);};
  const targetPoint={x:coordinate(payload.x,"Target X (inches)"),y:coordinate(payload.y,"Target Y (inches)")};
  const {regions}=sceneTerrainRegions(terrainRegionSources(source.parent,source),scale);
  const ceiling=ceilingAtPoint(regions,targetPoint);
  if(!ceiling)throw new Error("Choose a point inside a shootable ceiling Region.");
  const muzzle=firingPoint(geometry,data.pintle?"sunroof":data.mount);
  const range=lineLength(muzzle,targetPoint);
  if(range>(data.maxRange??Infinity))throw new Error("That ceiling square is beyond the weapon's maximum range.");
  if(!vehicleArc(geometry.pose,targetPoint,data.mount,actor.system.design.body,{pintle:data.pintle,onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??"right",blockedEnd:turretBlockedEnd(actor.items.contents,actor.system.design,data.mount)})) {
    throw new Error(!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"That ceiling square is outside the weapon's firing arc.");
  }

  // Standard line-of-fire checks: walls, clouds, vegetation, and night/vision.
  const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:targetPoint.x*scale,y:targetPoint.y*scale};
  const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part:"body",target:{}});
  if(wallRefusal)throw new Error(wallRefusal);
  if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the line of fire.");

  const firerHeight=lowestPoint(source)+firingHeight({mount:data.pintle?"sunroof":data.mount,vehicle:actor});
  const clouds=sceneClouds(source.parent,scale);
  const hotClouds=sceneHotClouds?sceneHotClouds(source.parent,scale):[];
  const obscured=cloudLineDistance({...geometry.pose,...muzzle,z:firerHeight},{...targetPoint,z:firerHeight},clouds);
  const hotObscured=cloudLineDistance({...geometry.pose,...muzzle,z:firerHeight},{...targetPoint,z:firerHeight},hotClouds);
  if(energy&&beamThroughCloud({distance:obscured,infrared:data.infrared,hotSmokeDistance:hotObscured}).blocked)throw new Error(hotSmokeBlocksIr(hotObscured)&&data.infrared?"Hot smoke blocks this infrared laser.":"A smoke, paint or gas cloud blocks this laser.");

  const irBlocked=hotSmokeBlocksIr(hotObscured);
  const sensors=vehicleSensors(actor.items.contents,{jamming:radarDown(actor,state)});
  const gunnerIr=!irBlocked&&wornVision(gunner).some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted);
  const vegetation=vegetationShotEffect(source,muzzle,targetPoint,{laser:energy,radarOrIr:sensors.radar||(!irBlocked&&sensors.infrared)||gunnerIr,tokenPose,regions});
  if(vegetation.blocked)throw new Error(vegetation.blocked);

  const vision=personalVision(gunner,{night:state.nightCombat,automatic:false,irBlocked});
  vision.night=sensedNight(vision.night,sensors,{irBlocked});
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:"",firerVehicleUuid:actor.uuid,automatic:false,targetToken:null,scene:source.parent,firer:gunner});
  lit.night=radarSight(lit.night,sensors);

  const computer=aimingBonus({items:operationalItems(actor),crew:actor.system.crew,personId:gunner.id,weapon,legacy:gunner.system.computer??0,automatic:false});
  const ruleset=activeRuleset(state),modifiers=attackModifiers({
    range,firerSpeed:Math.abs(actor.system.speed),targetSpeed:0,effectiveSpeed:0,skill:vehicleGunnery(gunner.system),
    computer,maneuver:firingManeuver(data,local.maneuver),hazard:hazardInPhase(local),
    visibility:sightPenalty(gunner.system,lit.blinded)+lit.night+vision.paint+cloudLinePenalty({...geometry.pose,...muzzle,z:firerHeight},{...targetPoint,z:firerHeight},clouds,{ruleset}),
    other:CEILING_TO_HIT_BONUS+guidanceModifier(actor.system)+finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+(local.firePenalty??0)+airborneFireModifier(local)+paintPenalty(local,state.turn),
    ruleset
  });
  const turretSeat=turretGunnerBonus(actor.items.contents,actor.system.crew,gunner.id,weapon);
  if(turretSeat)modifiers.gunnerTurret=turretSeat;
  if(vegetation.rangeModifier!==null&&vegetation.rangeModifier!==undefined)modifiers.range=vegetation.rangeModifier;
  if(vegetation.brushModifier)modifiers.brush=vegetation.brushModifier;

  // Roll to-hit (and damage + debris dice if hit) before writing.
  const attackDie=await roll("2d6");
  const outcome=attackResult({dice:attackDie.total,toHit:data.toHit,modifiers,range,maxRange:data.maxRange??Infinity});
  const damageRoll=outcome.hit?await roll(damageFormula(data)):null;
  const dealt=outcome.hit?(energy?beamThroughCloud({distance:obscured,infrared:data.infrared,hotSmokeDistance:hotObscured,damage:damageRoll.total,dice:damageRoll.dice.length,bonusLoss:cloudBonusLoss(data)}).damage:damageRoll.total):0;
  const collapse=outcome.hit?ceilingAttackResult({damage:dealt,dp:ceiling.dp}):{collapsed:false,dp:ceiling.dp,debrisDamage:null};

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
  const drain=electronicsDrain(actor.system,actor.items.contents,energy?shotPower(data):0);
  const ammoUpdate=energy?{}:consumeAmmunition(data);
  const itemFields={"system.lastFired":turnKey(state),...blownPatch(data),...Object.fromEntries(Object.entries(ammoUpdate).map(([k,v])=>[`system.${k}`,v]))};
  await savePerson(actor,{...drain.fields,items:[itemPatch(weapon,itemFields),...drain.updates]},()=>reserveSaved(actor.system,actor.items.contents,drain)&&actor.items.get(weapon.id)?.system.lastFired===turnKey(state),"the ceiling shot");
  if(hits.length) {
    state.pending.push(...hits);
    await saveEncounter(state);
  }

  const head=`${actor.name} (${weapon.name}) shoots ceiling ${ceiling.name} at (${Number(targetPoint.x.toFixed(2))}, ${Number(targetPoint.y.toFixed(2))}): 2d6 ${attackDie.total} -> ${outcome.total} vs ${outcome.required}`;
  if(!outcome.hit)return `${head}, miss.`;
  const damageText=dealt!==damageRoll.total?`${dealt} (attenuated from ${damageRoll.total})`:`${dealt}`;
  if(!collapse.collapsed)return `${head}, hit for ${damageText} (under ${collapse.dp} DP threshold; ceiling holds).`;
  return `${head}, hit for ${damageText} (>= ${collapse.dp} DP): ceiling debris falls! ${debrisReports.length?debrisReports.join("; "):"No targets in that 1-inch square."}`;
}
