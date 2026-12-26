// SPDX-License-Identifier: GPL-3.0-only
// Service layer for optional road-atlas terrain rules (issue #311):
// dense wet woods (Atlas 3 p. 46), light brush (Atlas 6 p. 46), road holes (Atlas 1 p. 25),
// pool/pit edges (Atlas 4 p. 50), shootable ceilings (Atlas 3 p. 48), and steep-slope sideways
// crossings (Atlas 4 p. 48). All inactive unless the Road Atlases publication is allowed in world settings.
import {
  ROAD_ATLAS_PUBLICATION,CEILING_SOURCE,WOODS_MAX_SPEED,CEILING_TO_HIT_BONUS,CEILING_DEBRIS_DAMAGE,
  woodsUnder,woodsRangeModifier,brushLineEffect,holeOverlapSquares,holeFallCheck,holeCheckPoses,
  pitOverlapFraction,pitEdgeResult,ceilingAtPoint,ceilingSquare,ceilingAttackResult,ceilingTargetsInSquare
} from "../rules/atlas-terrain.mjs";
import {slopeAtPoint,steepSlopeSideways} from "../rules/slope.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {attackModifiers,attackResult,spendShot} from "../rules/combat.mjs";
import {ammunitionSupply,consumeAmmunition} from "../rules/ammunition.mjs";
import {shotPower,damageFormula} from "../rules/twin-laser.mjs";
import {DROPPED_KINDS,aimingBonus} from "../rules/equipment.mjs";
import {vehicleArc} from "../rules/vehicles.mjs";
import {isTurretMount,turretBlockedEnd,turretBlockedMessage} from "../rules/turrets.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {firingPoint,lineLength} from "../rules/line-of-fire.mjs";
import {finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {levelOf} from "./evening-out.mjs";
import {savePerson,itemPatch} from "./person-update.mjs";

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
export function vegetationShotEffect(source,muzzle,impact,{laser=false,radarOrIr=false,tokenPose}) {
  if(!atlasTerrainAllowed()||!source?.parent)return {blocked:null,rangeModifier:null,brushModifier:0};
  const scale=tokenPose(source).scale;
  const {regions}=sceneTerrainRegions(terrainRegionSources(source.parent,source),scale);
  const brush=brushLineEffect(muzzle,impact,regions,{laser,radarOrIr});
  if(brush.blocked)return {blocked:`Lasers cannot fire through light brush (${brush.regions.map(region=>region.name).join(", ")}).`,rangeModifier:null,brushModifier:0};
  const rangeModifier=woodsRangeModifier(muzzle,impact,regions);
  return {blocked:null,rangeModifier,brushModifier:brush.modifier};
}

// Post-move optional road-atlas terrain checks for grounded vehicles:
// 1) Steep slope sideways (> 15° from straight up/down -> Crash Table 1; Atlas 4, p. 48)
// 2) Road hole (after each full inch over a hole, 1d6 < covered 1/4" squares falls in; Atlas 1, p. 25)
// 3) Pool/pit edge (> 50% overlap auto-falls; <= 50% immediate Control Roll; Atlas 4, p. 50)
export async function settleAtlasMoveTerrain(actor,token,path,state,outcome,{tokenPose,roll,rollReport,controlCrash,hazardAt}) {
  if(!atlasTerrainAllowed()||actor?.type!=="vehicle"||!token?.parent||!Array.isArray(path)||path.length<2||outcome?.halted)return [];
  const geometry=tokenPose(token);
  const {regions}=sceneTerrainRegions(terrainRegionSources(token.parent,token),geometry.scale);
  if(!regions.length)return [];
  const reports=[];
  const endPose=path.at(-1);

  // 1. Steep slope sideways crossing (Atlas 4, p. 48).
  const slope=slopeAtPoint(regions,endPose);
  if(slope&&!slope.conflict&&steepSlopeSideways(slope,endPose.rotation)) {
    const names=slope.regions.map(region=>region.name).join(", ");
    reports.push(`${actor.name}, ${names} (steep slope sideways): turned more than 15 degrees off the slope; ${await controlCrash(endPose)}`);
  }

  // 2. Road holes (Atlas 1, p. 25): check every full 1" along the path (or end pose for < 1" moves).
  const holes=regions.filter(region=>region.kind==="hole");
  if(holes.length) {
    const checkpoints=holeCheckPoses(path);
    outerHole:
    for(const pose of checkpoints) {
      for(const hole of holes) {
        const squares=holeOverlapSquares(pose,geometry,hole.points);
        if(squares<=0)continue;
        if(squares>6) {
          const check=holeFallCheck({squares});
          if(outcome)Object.assign(outcome,{halted:hole.name,end:pose});
          reports.push(`${actor.name}, ${hole.name} (road hole): covers ${check.squares} quarter-inch squares; falls into the hole automatically (GM resolves the drop)`);
          break outerHole;
        }
        const rolled=await roll("1d6");
        const check=holeFallCheck({squares,roll:rolled.total});
        if(check.fell) {
          if(outcome)Object.assign(outcome,{halted:hole.name,end:pose});
          reports.push(`${actor.name}, ${hole.name} (road hole): covers ${squares} quarter-inch squares; ${rollReport("1d6",rolled)} < ${squares}, falls into the hole (GM resolves the drop)`);
          break outerHole;
        }
        reports.push(`${actor.name}, ${hole.name} (road hole): covers ${squares} quarter-inch squares; ${rollReport("1d6",rolled)}, clears the hole`);
      }
    }
  }
  if(outcome?.halted)return reports;

  // 3. Pool or pit edge (Atlas 4, p. 50): find greatest overlap fraction along the path for each pit Region.
  const pits=regions.filter(region=>region.kind==="pit");
  for(const pit of pits) {
    let best=0,bestPose=endPose;
    for(const pose of path) {
      const fraction=pitOverlapFraction(pose,geometry,pit.points);
      if(fraction>best){best=fraction;bestPose=pose;}
    }
    const edge=pitEdgeResult(best);
    if(edge.outcome==="clear")continue;
    const pct=Math.round(edge.fraction*100);
    if(edge.outcome==="auto-fall") {
      if(outcome)Object.assign(outcome,{halted:pit.name,end:bestPose});
      reports.push(`${actor.name}, ${pit.name} (pit edge): ${pct}% of the counter overlaps the opening; falls in automatically (GM resolves the drop)`);
      break;
    }
    const check=await hazardAt(1,bestPose);
    if(check.lost) {
      if(outcome)Object.assign(outcome,{halted:pit.name,end:bestPose});
      reports.push(`${actor.name}, ${pit.name} (pit edge): ${pct}% overlap; ${check.summary}; plunges into ${pit.name} (GM resolves the drop)`);
      break;
    }
    reports.push(`${actor.name}, ${pit.name} (pit edge): ${pct}% overlap; ${check.summary}; stays out of ${pit.name}`);
  }
  return reports;
}

// Shootable ceiling attack (Road Atlas 3, p. 48; #311):
// A vehicle weapon fires at a 1" square of a ceiling Region at +5 to hit; a single attack of >= dp (default 5)
// drops 1d6 debris on every vehicle (top armor) and exposed pedestrian in that 1" square.
export async function shootCeiling(actor,payload,state,user,{
  owned,requireEncounter,phaseKey,assertMovementComplete,tokenFor,tokenPose,localState,crewActor,
  controllerId,requireWeaponPower,requireWeaponMount,operationalItems,exposedPedestrians,travelHeadingOf,
  roll,rollReport,saveEncounter,turnKey,recordCrewAction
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

  const source=await tokenFor(actor,payload.tokenUuid,user),geometry=tokenPose(source);
  const targetPoint={x:finite(Number(payload.x),"Target X (inches)"),y:finite(Number(payload.y),"Target Y (inches)")};
  const {regions}=sceneTerrainRegions(terrainRegionSources(source.parent,source),geometry.scale);
  const ceiling=ceilingAtPoint(regions,targetPoint);
  if(!ceiling)throw new Error("Choose a point inside a shootable ceiling Region.");
  const muzzle=firingPoint(geometry,data.mount);
  const range=lineLength(muzzle,targetPoint);
  if(range>(data.maxRange??Infinity))throw new Error("That ceiling square is beyond the weapon's maximum range.");
  if(!vehicleArc(geometry.pose,targetPoint,data.mount,actor.system.design.body,{onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??"right",blockedEnd:turretBlockedEnd(actor.items.contents,actor.system.design,data.mount)})) {
    throw new Error(!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"That ceiling square is outside the weapon's firing arc.");
  }

  const computer=aimingBonus({items:operationalItems(actor),crew:actor.system.crew,personId:gunner.id,weapon,legacy:gunner.system.computer??0,automatic:false});
  const modifiers=attackModifiers({range,firerSpeed:Math.abs(actor.system.speed),targetSpeed:0,effectiveSpeed:0,skill:vehicleGunnery(gunner.system),computer,maneuver:local.maneuver??0,hazard:hazardInPhase(local),other:CEILING_TO_HIT_BONUS+finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+(local.firePenalty??0)});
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
