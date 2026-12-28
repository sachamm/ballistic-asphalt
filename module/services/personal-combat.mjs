// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable,conscious,sightPenalty} from "../rules/personal-effects.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,acrobaticsDefenseModifier,archerySkillModifier,isArcheryWeapon} from "../rules/compendium-skills.mjs";
import {worldPublications} from "./publications.mjs";
import {LOW_TECH_OCCUPANT_TO_HIT} from "../rules/low-tech-campaign.mjs";
import {lowTechCampaignOn} from "./low-tech-campaign.mjs";
import {attackModifiers,attackResult,spendShot,counterTargetSpeed} from "../rules/combat.mjs";
import {DELUXE_BRACED_BONUS,DELUXE_LAW_SPEC,DELUXE_VLAW_SPEC} from "../rules/deluxe/combat.mjs";
import {cloudLinePenalty} from "../rules/cloud-lines.mjs";
import {climbedFeet} from "./climb-height.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {airborneFireModifier,readAirborne} from "../rules/airborne.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {heliRetractedWheelRefusal} from "./helicopters.mjs";
import {blastLevels} from "../rules/field-levels.mjs";
import {antiAircraftMissileItem,antiAircraftTargetToHit,ANTI_AIRCRAFT_BURST_RADIUS,portableFlamethrowerItem} from "../rules/anti-aircraft-pft.mjs";
import {activeEscapeFlight,escapeTargetModifier} from "../rules/escape-gear.mjs";
import {levelOf} from "./evening-out.mjs";
import {criticalHit,criticalText,handCriticalDamage} from "../rules/critical-hits.mjs";
import {criticalOn,isCritical} from "./critical-hits.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {isCycleBody,onSidecarSideStrictly,wholeCycleSidecarSplit} from "../rules/cycles-trikes.mjs";
import {personalLoad,personalGunnery,personalDamage} from "../rules/personal-equipment.mjs";
import {foldingStockToHitModifier} from "../rules/folding-stock.mjs";
import {hasSilencer,SILENCER_HEARING_RANGE} from "../rules/silencer.mjs";
import {rifleNormalFireBlocked,isNeedleWeapon,needleDrugType,needlePenetrates,isStunGun,stunGunEffects,STUN_GUN_RIOT_SHIELD_PENALTY} from "../rules/cfh-personal-weapons.mjs";
import {LASER_SCOPE_GUIDE_TO_HIT,hasLaserScope,laserScopeModifier,hasPersonalGuidanceBeam} from "../rules/laser-scope.mjs";
import {guidedAttack} from "../rules/laser-guidance.mjs";
import {guidedShotLimpet} from "./limpet-beacon.mjs";
import {deployedSled} from "../rules/aquatic-gear.mjs";
import {vestSlot} from "../rules/personal-storage.mjs";
import {unfoldedPistolStock} from "../rules/folding-stock.mjs";
import {activeRiotShield,riotShieldFirePenalty,hitFromFront} from "../rules/riot-shield.mjs";
import {footSpeed} from "./pedestrians.mjs";
import {representedOnFoot,resting,rubbleBraced} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {sceneCloudVolumes,sceneHotSmokeVolumes} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbRange,lowestPoint} from "./climb-height.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {inArc,arcFacing,targetBearing,movementPreview} from "../rules/geometry.mjs";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,lineHeading,outOfArc,reachesCounter} from "../rules/line-of-fire.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {pintleContact} from "../rules/pintle.mjs";
import {handOpening,roofPerson,targetRoofPerson} from "../rules/convertible-top.mjs";
import {targetRider} from "./cycles-trikes.mjs";
import {counterLayout,isLongBody,longAim} from "../rules/armor-locations.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {SIDECAR_TURRET,sidecarAim} from "../rules/sidecar-turrets.mjs";
import {BACK_TURRET,TURRET_MOUNTS,decoyContact,aimedTurretPlace,turretFace} from "../rules/turrets.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {vegetationShotEffect} from "./atlas-terrain.mjs";
import {searchlightConditions,targetSearchlight} from "./searchlights.mjs";
import {FOIL_TARGETS,foilTarget} from "../rules/oversized-foils.mjs";
import {targetChute} from "../rules/drag-chute.mjs";
import {areaEffectWeapon} from "../rules/area-sweeps.mjs";
import {targetRack} from "./cargo-racks.mjs";
import {targetStation} from "./earth-station.mjs";
import {targetPanel} from "./solar-panel.mjs";
import {targetCarrier} from "./car-top-carrier.mjs";
import {firingSurface,requireOpenLine} from "./shot-conditions.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {looseSeat} from "../rules/loose-sidecar.mjs";
import {firingCounter} from "./loose-sidecar.mjs";
import {personalFiringVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {tireWaterTargeting,pedestrianPosture,pedestrianInRubble} from "./terrain-regions.mjs";
import {wallBlocksSight,wallsAt,arenaWallFireRefusal} from "./scene-walls.mjs";
import {wallStance} from "../rules/arena-walls.mjs";
import {MISSED_SHOT_MODIFIER} from "../rules/missed-shots.mjs";
import {burstSpecification} from "../rules/weapon-effects.mjs";
import {explosiveRound,EXPLOSIVE_ROUND_RADIUS} from "../rules/explosive-rounds.mjs";
import {structureAim,openingCover,structureBeyond,resolveMiss,applyStructuralFire} from "./structural-fire.mjs";
import {openingHit,structureModifiers} from "../rules/structural-fire.mjs";
import {levelWith,planNextTarget,requireBuildingScenario} from "./missed-shots.mjs";
const facing=(source,target,dimensions)=>arcFacing(source,target,dimensions);
export async function personalAttack(actor,payload,state,user,{structuralDeps,tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter,encounter=()=>state,occupants,burstHits,layFlameSmoke}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fire a personal weapon.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before firing.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||ped.standingUntil>phaseStamp(state)||resting(ped))throw new Error("Finish boarding, standing or resting before firing.");
  assertCarriedLoadLegal(actor,actor.items.contents,{geError:limit=>`Reduce this loadout to ${limit} GE before firing.`});
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const loose=!foot&&looseSeat(actor,state);
  let carrier,role;
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot fire.");
  } else {
    const vehicles=loose?game.actors.filter(vehicle=>vehicle.uuid===loose.cycleUuid):personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before firing a hand weapon from it.");
    carrier=vehicles[0];role=carrier.system.crew.find(member=>member.actorId===actor.id)?.role??"sidecarPassenger";
    if(!loose&&carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  }
  const weapon=actor.items.get(payload.itemId),data=weapon?.system;
  if(data?.kind==="tripodWeapon")throw new Error("Use the tripod firing action for tripod-mounted weapons.");
  if(data?.personalMelee)throw new Error("Use the adjacent melee action with this blade.");
  if(data?.storedIn)throw new Error("Retrieve this weapon from its backpack before firing.");
  if(weapon?.type!=="weapon"||!data.personal||data.kind!=="personalWeapon")throw new Error("Choose a supported personal weapon.");
  if(foot&&["surface","diving"].includes(actor.system.waterExposure?.mode)&&deployedSled(actor.items.contents)&&
    (unfoldedPistolStock(weapon)||vestSlot(weapon)!=="pistol"&&!isStunGun(weapon)))throw new Error("Use a one-handed weapon while operating the sled.");
  if(rifleNormalFireBlocked(weapon))throw new Error("Launch or remove the attached rifle grenade before firing this rifle normally.");
  if((data.quantity??1)!==1)throw new Error("Use individual weapon records.");
  const stunWeapon=isStunGun(weapon),needleWeapon=isNeedleWeapon(weapon);
  if(!stunWeapon&&!needleWeapon&&!/^(?:\d{1,3}d6(?:[+-]\d{1,3})?|\d{1,4})$/.test(data.damage))throw new Error("Use a whole number or Nd6 damage formula.");
  const barrels=data.doubleBarrel?finite(payload.barrels??1,"Barrels",{min:1,max:2,integer:true}):1;
  const pack=payload.powerPackId?actor.items.get(payload.powerPackId):null,energy=data.powerPerShot>0;
  if(pack&&(!pack.system.personal||pack.system.kind!=="personalPowerPack"||pack.system.durability.value<=0||(pack.system.quantity??1)!==1))throw new Error("Choose an available carried weapon power pack.");
  if(payload.powerPackId&&!pack)throw new Error("The selected power pack is missing.");
  if(energy&&!data.personalBeam&&!pack)throw new Error("This Gauss weapon requires a carried power pack as well as ammunition.");
  // A beam with no power cost a shot is a one-shot tube: it has only its internal shot and ignores any pack.
  const availablePower=energy?(pack?Math.floor(pack.system.power.value/data.powerPerShot):data.personalBeam?data.personalPower?.value??0:0):data.personalBeam?data.personalPower?.value??0:Infinity;
  if(availablePower<1)throw new Error("Insufficient personal weapon power.");
  spendShot({ammunition:stunWeapon?1:data.personalBeam?availablePower:data.ammunition.value,lastFired:data.lastFired,crewLastFired:actor.system.lastFired,turnKey:personalTurnKey(state),durability:data.durability.value});
  if(!stunWeapon&&!data.personalBeam&&data.ammunition.value<barrels)throw new Error("There are not enough shells for both barrels.");
  await assertMovementComplete(state);
  const source=loose?firingCounter(loose,state,carrier):await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user);
  const targetMissileId=payload.targetMissileId?String(payload.targetMissileId):null;
  if(payload.structure&&targetMissileId)throw new Error("Choose either a structure or a guided missile target.");
  if(targetMissileId&&!isDeluxeRuleset(ruleset))throw new Error("Targeting guided missiles in flight requires Original (Deluxe 1985).");
  const target=payload.structure||targetMissileId?null:await fromUuid(payload.targetUuid);
  if(payload.structure){
    if(stunWeapon||needleWeapon||data.laserGuided||antiAircraftMissileItem(weapon))throw new Error("Use an ordinary hand weapon against a structure.");
  }else if(targetMissileId){
    if(stunWeapon||needleWeapon||data.laserGuided)throw new Error("Use a direct-fire hand weapon against a guided missile.");
    if(!(state.missiles??[]).some(entry=>entry.id===targetMissileId))throw new Error("Choose an active guided missile in flight.");
  }else if(!target||target.documentName!=="Token"||!["vehicle","driver"].includes(target.actor?.type)||target.parent.id!==source.parent.id||target.id===source.id||target.actor.uuid===actor.uuid)throw new Error("Target another vehicle or pedestrian in this scene.");
  const key=`${state.id}:${state.turn}`;
  // The whole shot, read only, from the scene and the encounter as they are when it is called.
  const plan=state=>{
    if(payload.carryMiss)requireBuildingScenario(state);
    const sourceShape=tokenPose(source),first=sourceShape.pose,sourceDims=carrier?counterDimensions(carrier.system.design.body):undefined,local=loose?{firePenalty:loose.crash?.firePenalty}:carrier?localState(carrier,state):{};
    // Classic p. 25: from aboard, the line starts at the middle of the side fired through; a cycle's driver and someone on foot fire from the middle.
    const roof=carrier&&handOpening(carrier,actor,state,{ruleset});
    const firingSide=carrier&&!roof&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")?choice(payload.firingSide??"left",["left","right"],"firing side"):null;
    const muzzle=firingPoint(sourceShape,firingSide??"");
    const applyFirerModifiers=(modifiers,speed)=>{
      // Fired from aboard a vehicle in flight: -2, as for its own weapons.
      const airborne=carrier?airborneFireModifier(local):0;
      if(airborne)modifiers.airborne=airborne;
      const surface=carrier?firingSurface(loose?{system:{turnState:{},conditions:{}}}:carrier,source,{state,tokenPose,roadZones}):0;
      if(surface)modifiers.surface=surface;
      // Classic p. 37: a pedestrian firing from rubble is braced.
      const braced=foot?rubbleBraced(actor.system,{inRubble:pedestrianInRubble(source,{tokenPose})}):(isDeluxeRuleset(ruleset)&&carrier&&speed===0?DELUXE_BRACED_BONUS:0);
      if(braced)modifiers.braced=braced;
      // Compendium p. 46: folding stock gives +1 to hit for unfolded pistols, -1 for folded long arms.
      const stockMod=foldingStockToHitModifier(weapon);
      if(stockMod)modifiers.foldingStock=stockMod;
      // Compendium p. 46: laser targeting scope gives +1 to hit (not stacked when self-guiding).
      const scopeMod=data.laserGuided?0:laserScopeModifier(weapon);
      if(scopeMod)modifiers.laserScope=scopeMod;
      // Compendium p. 47: firing hand weapons while carrying a riot shield on foot is at -1 to hit.
      const shieldMod=riotShieldFirePenalty(actor,{onFoot:foot});
      if(shieldMod)modifiers.riotShield=shieldMod;
    };
    const checkArc=spot=>{
      if(roof==="driver"&&inArc(first,spot,"front",sourceDims))throw outOfArc("The driver cannot fire forward through a lowered convertible top.");
      if(windShellClosed(carrier?.system.design)&&!["left","right"].some(side=>inArc(first,spot,side,sourceDims)))throw outOfArc("Fire through a wind shell side arc.");
      if(firingSide&&!inArc(first,spot,firingSide,sourceDims))throw outOfArc("Fire through the selected vehicle side arc.");
    };
    const vegetationAt=(impact,hotCrossed)=>{
      const irGoggles=!hotSmokeBlocksIr(hotCrossed)&&wornVision(actor).some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted);
      const vegetation=vegetationShotEffect(source,muzzle,impact,{laser:Boolean(data.personalBeam),radarOrIr:irGoggles,tokenPose});
      if(vegetation.blocked)throw new Error(vegetation.blocked);
      return vegetation;
    };
    const applyVegetation=(modifiers,vegetation)=>{
      if(vegetation?.rangeModifier!==null&&vegetation?.rangeModifier!==undefined)modifiers.range=vegetation.rangeModifier;
      if(vegetation?.brushModifier)modifiers.brush=vegetation.brushModifier;
    };
    // The shot at `target`, read only. `carried` is where a miss at another target (`passed`) enters this one's counter
    // (Classic p. 37): it hits the body, on the first shot's line, and wasn't aimed, so it earns no sustained fire.
    const aim=(target,carried=null)=>{
      const compendiumOn=worldPublications().has(COMPENDIUM_PUBLICATION);
      const skillMod=compendiumOn&&isArcheryWeapon(weapon)?archerySkillModifier(actor.system).total:personalGunnery(actor.system);
      if(targetMissileId) {
        const missile=(state.missiles??[]).find(entry=>entry.id===targetMissileId);
        if(!missile)throw new Error("Choose an active guided missile in flight.");
        const second={x:missile.pose.x,y:missile.pose.y,rotation:0},scale=tokenPose(source).scale,range=lineLength(muzzle,second),maxRange=Math.min(20,data.maxRange??20);
        checkArc(second);
        if(range>maxRange)throw new Error(`Target exceeds this weapon's maximum range of ${maxRange} inches.`);
        const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:second.x*scale,y:second.y*scale};
        const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part:"body",target:{},firer:carrier?{}:wallStance(actor.system)});
        if(wallRefusal)throw new Error(wallRefusal);
        if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the line of fire.");
        requireOpenLine({source,target:null,ray:{...first,...muzzle,rotation:lineHeading(muzzle,second,lineHeading(first,muzzle,first.rotation))},range,state,poseOf:tokenPose});
        const start3d={...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""})},end3d={...second,z:lowestPoint(source)},clouds=sceneCloudVolumes(source.parent,scale,roadZones,{state}),hotClouds=sceneHotSmokeVolumes(source.parent,scale,roadZones,{state}),crossed=cloudLineDistance(start3d,end3d,clouds),hotCrossed=cloudLineDistance(start3d,end3d,hotClouds);
        if(data.personalBeam&&crossed>1e-9)throw new Error("A smoke, paint or gas cloud blocks this personal laser.");
        const vegetation=vegetationAt(second,hotCrossed);
        const speed=loose?loose.speed:carrier?Math.abs(carrier.system.speed):footSpeed(actor);
        if(local.specialAimBlocked&&speed||local.firePenalty===null)throw new Error("The vehicle's current movement prevents aimed fire.");
        const part=missile.target===source.uuid||missile.target===actor.uuid||Boolean(carrier&&missile.target===carrier.uuid)?"missileTarget":"missileOther",vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)}),lit=searchlightConditions(state,{night:vision.night,firerVehicleUuid:carrier?.uuid??"",firer:actor});
        const modifiers=attackModifiers({range,firerSpeed:speed,targetSpeed:0,effectiveSpeed:0,skill:skillMod,maneuver:local.maneuver??0,hazard:hazardInPhase(local),target:part,visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint+cloudLinePenalty(start3d,end3d,clouds,{ruleset}),other:finite(payload.modifier??0,"Additional modifier",{min:-30,max:30})+(carrier&&speed?(role==="driver"?-3:-1):0)+(local.firePenalty??0),ruleset});
        // In-flight missiles use their dedicated location penalty without a stationary bonus or speed penalty.
        modifiers.stationaryTarget=0;
        applyVegetation(modifiers,vegetation);
        applyFirerModifiers(modifiers,speed);
        return {missile,part,range,distance:range,crossed,sustained:0,modifiers,automaticHit:false,toHit:data.toHit,first,second,muzzle};
      }
      const object=!target?structureAim(source,muzzle,{x:payload.groundX,y:payload.groundY},payload.structure,tokenPose(source).scale):null;
      const person=!object&&target.actor.type==="driver",posture=person?pedestrianPosture(target,{tokenPose}):{blocked:false,modifier:0};
      if(person&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))throw new Error("Target an on-foot encounter participant.");
      if(posture.blocked)throw new Error("The pedestrian is fully protected by cover.");
      const part=carried||object?"body":choice(payload.targetType??"body",person?["body","pedestrian"]:["body","tire","turret","searchlight",...FOIL_TARGETS,"chute","rack","station","solarPanel","pintle","carrier","rider","sunroof","convertible"],"target part");
      // Turrets and searchlights are separate target parts, exempt from armor-facing checks.
      const component=["turret","searchlight",...FOIL_TARGETS,"chute","rack","station","solarPanel","pintle","sunroof","convertible"].includes(part);
      const second=object?{...object.point,rotation:0}:tokenPose(target).pose,scale=tokenPose(source).scale,clouds=sceneCloudVolumes(source.parent,scale,roadZones),hotClouds=sceneHotSmokeVolumes(source.parent,scale,roadZones);
      const poses=new Map(),poseOf=token=>{if(!poses.has(token))poses.set(token,tokenPose(token));return poses.get(token);};
      // Any part of the target's counter will do: its middle first.
      const {range,distance,ray,crossed,hotCrossed,vegetation,opening,impact}=chooseLine(object?[second]:carried?[carried.point]:counterParts(tokenPose(target)),spot=>{
        // Arc and range go by the spot itself; the line ends a hair inside the counter.
        const impact=carried?spot:justInside(spot,second),range=carried?.range??lineLength(muzzle,spot),distance=object?range:climbRange(source,target,range);
        if(!carried)checkArc(spot);
        const maxRange=Math.min(20,data.maxRange??20);
        if(distance>maxRange)throw new Error(maxRange<20?`Target exceeds this weapon's maximum range of ${maxRange} inches.`:"Hand weapons have a maximum range of twenty inches.");
        const opening=person&&!stunWeapon&&!needleWeapon&&!data.laserGuided?openingCover(source,target,muzzle,impact,scale):null;
        const end=opening?.point??impact;
        const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:end.x*scale,y:end.y*scale};
        // Arena walls (#12): a heavy wall blocks the line; across a low wall tires can't be aimed at, and someone lying down can neither be hit nor fire unless peeking.
        const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part,target:person?wallStance(target.actor.system):{},firer:carrier?{}:wallStance(actor.system)});
        if(wallRefusal)throw new Error(wallRefusal);
        if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the line of fire.");
        const ray=carried?.ray??{...first,...muzzle,rotation:lineHeading(muzzle,impact,lineHeading(first,muzzle,first.rotation))};
        requireOpenLine({source,target,ray,range:carried?.range??lineLength(muzzle,impact),state,poseOf,except:new Set(carried?[carried.passed]:[]),only:carried?levelWith(source):undefined});
        // Issue #225: traced in 3D, from a pedestrian's 5 ft (a firer inside a vehicle shoots from half its height, #37) to the target point.
        const crossed=cloudLineDistance({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""})},{...second,...impact,z:object?lowestPoint(source):lowestPoint(target)+targetHeight({pedestrian:person,part,vehicle:target.actor})},clouds);
        const hotCrossed=cloudLineDistance({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""})},{...second,...impact,z:object?lowestPoint(source):lowestPoint(target)+targetHeight({pedestrian:person,part,vehicle:target.actor})},hotClouds);
        if(data.personalBeam&&crossed>1e-9)throw new Error("A smoke, paint or gas cloud blocks this personal laser.");
        const vegetation=vegetationAt(impact,hotCrossed);
        return {range,distance,ray,crossed,hotCrossed,vegetation,opening,impact};
      });
      // A long vehicle is aimed at by the half of its side (Compendium 1990 pp. 59, 64; issue #28).
      const targetShape=object||person?null:tokenPose(target),targetDims=object||person?undefined:counterDimensions(target.actor.system.design.body);
      const long=!object&&!person&&isLongBody(target.actor.system.design.body)?longAim(second,first,counterLayout(target.actor.system.design.body,targetShape.length,targetShape.width,target.actor.system.design.bed),carried?undefined:payload.side):null;
      const side=object||person?"front":long?long.side:carried?facing(second,first,targetDims):choice(payload.side??facing(second,first,targetDims),["front","rear","left","right"],"target facing"),sideBearing={front:0,right:90,rear:180,left:270}[side];
      if(!object&&!person&&!component&&(long?!long.visible:Math.abs(((targetBearing(second,first)-sideBearing+540)%360)-180)>90))throw new Error("The requested armor facing is hidden.");
      const roofTarget=roofPerson(part)?targetRoofPerson(part,target.actor,occupants(target.actor,state),state,payload.crewPosition):null;
      const rider=part==="rider"?targetRider(target.actor,side,occupants(target.actor,state),inArc(second,first,side,targetDims)):null;
      if(part==="tire"){const gearRefusal=heliRetractedWheelRefusal(target.actor);if(gearRefusal)throw new Error(gearRefusal);}
      const tire=part==="tire"?finite(payload.tire??0,"Tire",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
      const waterTire=tire===undefined?0:tireWaterTargeting(target,{tokenPose},tire).modifier;
      // Which of a bus's two turrets: the one named, or the first that can be seen.
      const turretAimed=part==="turret"?sidecarAim(target.actor.system,second,first,payload.turretPlace)??aimedTurretPlace(target.actor.items.contents,payload.turretPlace===undefined?undefined:choice(payload.turretPlace,TURRET_MOUNTS,"turret")):null;
      if(part==="turret"&&!turretAimed)throw new Error(payload.turretPlace===BACK_TURRET?"The target has no exposed turret toward the back of its top.":"The target has no exposed installed turret.");
      // Classic p. 59 lets a light be targeted at -3 with no weapon restriction. It is
      // chosen before the roll and any write. p. 34 makes it a non-tire component, so
      // the weapon's vehicle-damage profile below decides what it takes.
      const lightTarget=part==="searchlight"?targetSearchlight(target.actor,{id:payload.searchlightId,index:payload.searchlight}):null;
      // A pickup's cargo rack is a part of its own at -4 (Catalog from Hell p. 79), chosen before the roll like a light.
      const aimedFoil=object?null:foilTarget(target.actor,part);
      const chuteTarget=part==="chute"?targetChute(target.actor):null;
      const rackTarget=part==="rack"?targetRack(target.actor):null;
      // A satellite station set up on the roof is a part of its own at -2 (Compendium 1990 p. 90).
      // A solar panel that is out is aimed at the same way (p. 91).
      const stationTarget=part==="station"?targetStation(target.actor,state):part==="solarPanel"?targetPanel(target.actor,state):null;
      // A car-top carrier is struck on the side aimed at, which must be in view like the body's (Compendium 1990 p. 88).
      const carrierTarget=part==="carrier"?targetCarrier(target.actor,side):null;
      const speed=loose?loose.speed:carrier?Math.abs(carrier.system.speed):footSpeed(actor),targetSpeed=object?0:person?footSpeed(target.actor):Math.abs(target.actor.system.speed);
      const firerArc=facing(second,first,targetDims),relative=object?0:counterTargetSpeed(sourceShape,tokenPose(target),speed,targetSpeed,{ruleset});
      if(local.specialAimBlocked&&speed||local.firePenalty===null)throw new Error("The vehicle's current movement prevents aimed fire.");
      const sustained=!carried&&data.lastFired===`${state.id}:${state.turn-1}`&&data.lastTarget===(object??target).uuid?data.sustained??0:0;
      const vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)});
      const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:target?.actor.uuid??"",firerVehicleUuid:carrier?.uuid??"",targetToken:target,firer:actor});
      const sizeMod=object||person||roofTarget?0:targetSizeModifier({body:target.actor.system.design.body,firerArc,side,targetType:part,ruleset});
      const modifiers=attackModifiers({range:distance,firerSpeed:speed,targetSpeed,effectiveSpeed:relative,skill:skillMod,maneuver:local.maneuver??0,hazard:hazardInPhase(local),sustained,target:person?"pedestrian":part,size:sizeMod,visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint+cloudLinePenalty({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""})},{...second,...impact,z:object?lowestPoint(source):lowestPoint(target)+targetHeight({pedestrian:person,part,vehicle:target.actor})},clouds,{ruleset}),other:finite(payload.modifier??0,"Additional modifier",{min:-30,max:30})+posture.modifier+(carrier&&speed?(role==="driver"?-3:-1):0)+(local.firePenalty??0)+(!object&&!person&&!component?(long?long.modifier:inArc(second,first,side,targetDims)?0:-2):0),ruleset});
      structureModifiers(modifiers,object?.aim);
      if(chuteTarget?.open)modifiers.location=2;
      if(turretAimed===SIDECAR_TURRET)modifiers.location=-3;
      if(lowTechCampaignOn()&&["sunroof","convertible"].includes(part))modifiers.location=LOW_TECH_OCCUPANT_TO_HIT;
      applyVegetation(modifiers,vegetation);
      if(waterTire)modifiers.water=waterTire;
      // Classic p. 37: a higher target is harder to hit; hand weapons have no elevation limit.
      const height=object?0:shotHeightModifier(source,target,{range,handWeapon:true});
      if(height)modifiers.height=height;
      applyFirerModifiers(modifiers,speed);
      // Compendium p. 86: -6 to hit climbing ejection seat; -2 to hit descending parachutist.
      const escapeMod=person?escapeTargetModifier(target.actor.system,state):0;
      if(escapeMod)modifiers.escapeFlight=escapeMod;
      // Compendium p. 40: subtract half of target's Acrobatics skill (round down) when fired on.
      const acroMod=compendiumOn&&person&&conscious(target.actor.system)?acrobaticsDefenseModifier(characterSkill(target.actor.system,"acrobatics")):0;
      if(acroMod)modifiers.acrobatics=acroMod;
      // Catalog from Hell p. 137: targets protected by a riot shield from the front take -2 to hit with a stun gun.
      if(stunWeapon&&person&&hitFromFront(second,first)&&activeRiotShield(target.actor))modifiers.riotShieldTarget=STUN_GUN_RIOT_SHIELD_PENALTY;
      if(carried)modifiers.missedShot=MISSED_SHOT_MODIFIER;
      const hitSide=!object&&!person&&isCycleBody(target.actor.system.design.body)&&target.actor.system.design.sidecar&&target.actor.system.sidecar?.attached&&tire===undefined&&!rider&&!component&&onSidecarSideStrictly(target.actor.system.sidecar.side,targetBearing(second,first));
      const aerial=antiAircraftMissileItem(weapon)?Boolean((!person&&(readAirborne(localState?.(target.actor,state)?.airborne)||((isHelicopterBody(target.actor.system.design?.body)||target.actor.system.design?.grasshopper)&&(target.elevation??0)>0)))||activeEscapeFlight(target.actor.system,state)):false;
      const toHit=antiAircraftMissileItem(weapon)?antiAircraftTargetToHit({aerial}):data.toHit;
      return {object,opening,target,person,part,mountHit:object?null:turretAimed?decoyContact(target.actor.items.contents,turretAimed):pintleContact(target.actor,part,roofTarget&&occupants(target.actor,state).find(p=>p.uuid===roofTarget),state),roofTarget,...(rider?{rider:rider.id}:{}),side,tire,turretAimed,lightTarget,aimedFoil,chuteTarget,rackTarget,stationTarget,carrierTarget,range,distance,ray,crossed,fromFront:person&&hitFromFront(second,first),sustained,modifiers,sidecarSplit:Boolean(hitSide),automaticHit:!object&&!carried&&!person&&!rider&&!roofTarget&&!data.laserGuided&&distance<1&&targetSpeed===0,travelHeading:object?null:travelHeadingOf(target,target.actor.system.speed),toHit,first,second,muzzle};
    };
    const shot=aim(target);
    let carry=target&&payload.carryMiss&&!shot.automaticHit?planNextTarget({source,target,ray:shot.ray,range:shot.range,maxRange:Math.min(20,data.maxRange??20),state,own:[actor.uuid,...(carrier?[carrier.uuid]:[])],poseOf:tokenPose},({token,...carried})=>aim(token,{...carried,passed:target.id})):null;
    if(carry&&!stunWeapon&&!needleWeapon&&!data.laserGuided){
      shot.missPlan=structureBeyond(source,shot,carry,Math.min(20,data.maxRange??20),tokenPose(source).scale, data.personalBeam&&{data,
        z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""}),
        clouds:sceneCloudVolumes(source.parent,tokenPose(source).scale,roadZones),hotClouds:sceneHotSmokeVolumes(source.parent,tokenPose(source).scale,roadZones)});
      if(shot.missPlan)carry=null;
    }
    return {shot,carry};
  };
  const planned=plan(state),planKey=({shot,carry})=>JSON.stringify([shot,carry].map(entry=>entry&&{...entry,target:entry.target?.uuid,lightTarget:entry.lightTarget?.id,rackTarget:entry.rackTarget?.id,stationTarget:entry.stationTarget?.id,carrierTarget:entry.carrierTarget?.id}));
  // Every die is rolled before anything is written.
  const strike=async({object,missile,opening,missPlan,person,part,mountHit,roofTarget,rider,side,tire,turretAimed,lightTarget,aimedFoil,chuteTarget,rackTarget,stationTarget,carrierTarget,distance,ray,crossed,fromFront,modifiers,automaticHit,sidecarSplit,travelHeading,target,toHit,second,muzzle})=>{
    let result,guideNote="",diverted=null,destroyedMissileId=null;
    if(data.laserGuided) {
      const spotterBeam=hasPersonalGuidanceBeam(state,target.uuid,key);
      let beam=spotterBeam;
      if(!beam&&hasLaserScope(weapon)&&data.guidanceLink&&!(crossed>1e-9)) {
        const beamCheck=attackResult({dice:(await roll("2d6")).total,toHit:LASER_SCOPE_GUIDE_TO_HIT,modifiers,range:distance,maxRange:20});
        beam=beamCheck.hit;
        guideNote=`laser scope guidance 2d6 ${beamCheck.dice}, total ${beamCheck.total} vs ${beamCheck.required}: ${beam?"painted":"missed"}; `;
      }
      const limpet=await guidedShotLimpet(state,{scene:source.parent,level:levelOf(source),tokenPose,beam,from:muzzle,to:second,firingVehicleUuid:carrier?.uuid??null,targetVehicleUuid:!person&&target.actor?.type==="vehicle"?target.actor.uuid:null,roll});
      if(limpet.diverted){diverted=limpet.diverted;guideNote+=`${limpet.note}; `;}
      result=guidedAttack({beam,dice:beam?(await roll("2d6")).total:null,range:distance,maxRange:20,bonus:limpet.bonus});
    } else {
      result=automaticHit?{hit:true}:attackResult({dice:(await roll("2d6")).total,toHit:toHit??data.toHit,modifiers,range:distance,maxRange:Math.min(20,data.maxRange??20)});
    }
    const structures=[];
    const vehicleEffect=isDeluxeRuleset(ruleset)&&data.personalProfile==="portableFlamethrower"?"full":data.vehicleEffect??"none";
    let amount=0,damage,hit=null,extraHits=[],burstNote="",specialNote="",criticalNote="";
    const deluxeLawBurst=isDeluxeRuleset(ruleset)&&["lightAntiTank","compactAntiTank"].includes(data.personalProfile);
    const lawRadius=deluxeLawBurst?(data.personalProfile==="lightAntiTank"?DELUXE_LAW_SPEC:DELUXE_VLAW_SPEC).burstRadius:0;
    const halfLaw=deluxeLawBurst&&data.personalProfile==="compactAntiTank";
    if(!result.hit&&missPlan){
      const reports=[],half=deluxeLawBurst?halfLaw:explosiveRound(data);
      const radius=lawRadius||(antiAircraftMissileItem(weapon)?ANTI_AIRCRAFT_BURST_RADIUS:
        half?EXPLOSIVE_ROUND_RADIUS:burstSpecification(data).radius);
      structures.push(await resolveMiss(missPlan,roll,data.doubleBarrel?String(2*barrels):data.damage,
        {scene:source.parent,radius,state,burstHits,half,hits:extraHits,reports,...(deluxeLawBurst?{level:levelOf(target)}:{})}));
      if(reports.length)burstNote=" "+reports.join("; ");
    }
    if(result.hit&&missile) {
      damage=await roll(data.doubleBarrel?String(2*barrels):data.damage);amount=damage.total;if(amount>=1)destroyedMissileId=missile.id;
    } else if(result.hit&&stunWeapon) {
      const targetPerson=person?target.actor:roofTarget?await fromUuid(roofTarget):rider?game.actors.get(rider):null;
      if(!targetPerson) {
        specialNote=" Vehicular armor prevents any effect from stun guns.";
      } else {
        const stunRoll=await roll("1d6"),armorDP=targetPerson.system.bodyArmor?.value??0;
        const stun=stunGunEffects({die:stunRoll.total,armorDP});
        if(Object.values(stun.effects).some(v=>v>0)) {
          hit={actorUuid:targetPerson.uuid,personalEffects:stun.effects,effectRoll:stunRoll.total,phaseOffset:1,cause:`stun gun (1d6 ${stunRoll.total} - ${armorDP} armor = ${stun.net})`};
        }
        specialNote=` Stun roll 1d6 ${stunRoll.total} - ${armorDP} armor DP = ${stun.net}: ${stun.label}.`;
      }
    } else if(result.hit&&needleWeapon) {
      const targetPerson=person?target.actor:roofTarget?await fromUuid(roofTarget):rider?game.actors.get(rider):null;
      if(!targetPerson) {
        specialNote=" Needles have no effect on vehicles.";
      } else {
        const penRoll=await roll("1d6"),armorDP=targetPerson.system.bodyArmor?.value??0;
        const pen=needlePenetrates({die:penRoll.total,armorDP});
        if(pen.penetrates) {
          const drug=needleDrugType(weapon);
          hit={actorUuid:targetPerson.uuid,needleDrug:drug,effectRoll:pen.die,armorDP,cause:weapon.name};
          specialNote=` Penetration 1d6 ${pen.die} > ${armorDP} armor DP: ${drug} needle injected.`;
        } else {
          specialNote=` Penetration 1d6 ${pen.die} <= ${armorDP} armor DP: needle sticks harmlessly in armor.`;
        }
      }
    } else if(result.hit){damage=await roll(data.doubleBarrel?String(2*barrels):data.damage);// A rider is a person, not a part of the vehicle; antipersonnel and hollow-point bonuses apply to pedestrians (and tires for hollow-point), not exposed riders.
      let raw=damage.total;
      if(object)structures.push({wall:object,amount:raw});
      if(opening){
        const split=openingHit(raw,opening.dp,result.total-result.required);
        structures.push({wall:opening,amount:raw,note:"Opening hit, "+split.person+" through"});
        raw=split.person;
      }
      amount=object?raw:opening&&raw<=0?0:personalDamage(raw,{target:diverted?"vehicle":person||roofTarget||rider?"pedestrian":part==="tire"?"tire":"vehicle",vehicleEffect,pointBlankStationary:automaticHit,antipersonnel:Boolean(data.antipersonnel)&&!rider&&!diverted,hollowPoint:Boolean(data.hollowPoint)&&!rider&&!diverted,profile:data.personalProfile??"",ruleset});
      // A critical hit can harm a vehicle that the weapon otherwise does nothing to (Deluxe 1985 p. 18).
      const critical=!object&&!automaticHit&&!diverted&&(!opening||amount>0)&&isCritical(result,data);
      if(object&&!automaticHit&&isCritical(result,data)&&isDeluxeRuleset(ruleset)){structures[structures.length-1].critical=true;criticalNote="critical hit, damage doubled; ";}
      if(!object&&(amount>0||critical||!opening&&(data.fireModifier??0)>0)&&!diverted){
        const hitSidecar = turretAimed===SIDECAR_TURRET||sidecarSplit&&wholeCycleSidecarSplit((await roll("1d6")).total)==="sidecar";
        hit={actorUuid:roofTarget??target.actor.uuid,...mountHit,weapon:true,handWeapon:true,antiVehicle:vehicleEffect==="full"||vehicleEffect==="half",side:part==="turret"?turretFace(target.actor.system.design.body,turretAimed):side,...(fromFront?{fromFront:true}:{}),tire,wheelDamage:tire!==undefined,turret:part==="turret",...(turretAimed===BACK_TURRET?{turretPlace:BACK_TURRET}:{}),...(lightTarget?{searchlight:lightTarget.id}:{}),...(aimedFoil?{foil:aimedFoil.id}:{}),...(chuteTarget?{chute:chuteTarget.id,chuteArea:areaEffectWeapon(data)}:{}),...(rackTarget?{rack:rackTarget.id,rackToken:target.uuid}:{}),...(stationTarget?{station:stationTarget.id,...(part==="solarPanel"?{panel:true}:{})}:{}),...(carrierTarget?{carrier:carrierTarget.id}:{}),...(rider?{rider:true}:{}),...(portableFlamethrowerItem(weapon)?{flamethrower:true}:{}),...(data.burst?{burst:true}:{}),...(data.fireModifier?{fireModifier:data.fireModifier,burnDuration:data.burnDuration??0}:{}),sidecar:hitSidecar,amount,dice:damage.dice,laser:Boolean(data.personalBeam),vehicleEffect,travelHeading};
        if(critical) {
          const effect=await criticalOn(hit,state,rider?game.actors.get(rider)??null:null),vehiclePart=!person&&!roofTarget&&!rider&&part!=="tire";
          hit=criticalHit(hit,effect);
          if(effect&&vehiclePart)hit.amount=handCriticalDamage({rolled:damage.total,effect,vehicleEffect});
          amount=hit.amount;if(effect)criticalNote=`${criticalText(effect)}; `;
          if(!amount&&!((data.fireModifier??0)>0))hit=null;
        }
      }
    }
    if(result.hit&&diverted&&(amount>0||(data.fireModifier??0)>0)){
      const divTok=diverted.token,divVeh=divTok.actor,divSide=facing(tokenPose(divTok).pose,muzzle);
      hit={actorUuid:divVeh.uuid,weapon:true,handWeapon:true,antiVehicle:vehicleEffect==="full"||vehicleEffect==="half",side:divSide,...(data.burst?{burst:true}:{}),...(data.fireModifier?{fireModifier:data.fireModifier,burnDuration:data.burnDuration??0}:{}),amount,dice:damage.dice,laser:Boolean(data.personalBeam),vehicleEffect,travelHeading:travelHeadingOf(divTok,divVeh.system.speed)};
    }
    if(result.hit&&!missile&&(deluxeLawBurst||!object&&antiAircraftMissileItem(weapon))&&burstHits) {
      const hitDist=!object&&!person?reachesCounter(ray,{...tokenPose(target),pose:second}):NaN;
      const burstPoint=object?.point??(Number.isFinite(hitDist)?movementPreview(ray,{distance:hitDist}):second);
      const burstRadius=lawRadius||ANTI_AIRCRAFT_BURST_RADIUS;
      const burst=await burstHits(source.parent,burstPoint,burstRadius,state,{
        levels:blastLevels(levelOf(object?source:target)),ignoreOriginVehicle:!object&&!person,half:halfLaw,
        ...(object?{ground:lowestPoint(source)}:{}),
        ...(deluxeLawBurst&&person?{primary:target.actor.uuid,pose:second,feet:climbedFeet(target)}:{})
      });
      extraHits=burst.hits;
      if(burst.reports.length)burstNote=` Burst: ${burst.reports.join("; ")}.`;
    }
    const rollText=result.guided?(result.beam?`guided 2d6 ${result.dice}${result.modifiers?.limpetBeacon?` +${result.modifiers.limpetBeacon} beacon`:""} vs ${result.required}: ${result.hit?"hit":"miss"}`:"no guidance beam: miss"):automaticHit?"automatic point-blank hit":`2d6 ${result.dice}, total ${result.total} vs ${result.required}: ${result.hit?"hit":"miss"}`;
    return {structures,hit,extraHits,destroyedMissileId,report:`${guideNote}${rollText}; modifiers ${JSON.stringify(modifiers)}; ${stunWeapon||needleWeapon?specialNote.trim():`${damage?`${data.doubleBarrel?2*barrels:data.damage} [${damage.dice.join(", ")}] = ${damage.total}; `:""}${criticalNote}${destroyedMissileId?"guided missile destroyed in flight":missile?(result.hit?"no effect on the guided missile":"guided missile unharmed"):`${amount} damage${object?" to the structure":" queued for phase end"}`}.${burstNote}`}`,missed:!result.hit};
  };
  const {shot,carry}=planned,rolled=await strike(shot),carriedOn=rolled.missed&&carry&&!carry.none?await strike(carry):null;
  const latest=encounter();
  if(loose&&JSON.stringify(looseSeat(actor,latest))!==JSON.stringify(loose)||!latest.active||latest.id!==state.id||latest.turn!==state.turn||latest.phase!==state.phase||planKey(plan(latest))!==planKey(planned))throw new Error("The shot changed while the dice were rolled, so nothing was spent. Check the target and fire again.");
  const {sustained}=shot,hits=[rolled.hit,...(rolled.extraHits??[]),carriedOn?.hit,...(carriedOn?.extraHits??[])].filter(Boolean);
  await weapon.update({...(stunWeapon?{}:data.personalBeam?(pack&&energy?{}:{"system.personalPower.value":data.personalPower.value-1}):{"system.ammunition.value":data.ammunition.value-barrels}),"system.lastFired":key,"system.lastTarget":shot.missile?`missile:${shot.missile.id}`:(shot.object??target).uuid,"system.sustained":Math.min(2,sustained+1)});
  if(energy&&pack)await pack.update({"system.power.value":pack.system.power.value-data.powerPerShot});
  await actor.update({"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})});
  const effects=[...rolled.structures,...(carriedOn?.structures??[])];
  const notes=effects.length?await applyStructuralFire(source,effects,hits,structuralDeps(state,source.parent)):[];
  if(rolled.destroyedMissileId)state.missiles=(state.missiles??[]).filter(entry=>entry.id!==rolled.destroyedMissileId);
  if(hits.length)state.pending.push(...hits);
  if(hits.length||rolled.destroyedMissileId)await saveEncounter(state);
  let smokeNote="";
  if(portableFlamethrowerItem(weapon)&&layFlameSmoke) {
    try { smokeNote=await layFlameSmoke(source,shot.second,state,shot.muzzle,lineHeading(shot.muzzle,shot.second,shot.first.rotation)); }
    catch { smokeNote=" Its smoke cloud could not be placed."; }
  }
  const silencedNote=hasSilencer(weapon)?` Suppressed (audible within ${SILENCER_HEARING_RANGE}", no muzzle flash).`:"";
  const carriedReport=!rolled.missed||!carry?"":carry.none?` The miss goes no further: ${carry.none}.`:` The miss carries on to ${carry.target.name??carry.target.actor.name}: ${carriedOn.report}`;
  return `${actor.name}, ${weapon.name} → ${shot.missile?(shot.missile.name??"Guided missile"):(shot.object?.name??target.name??target.actor.name)}: ${rolled.report}${silencedNote}${smokeNote}${carriedReport}${notes.length?" "+notes.join(". "):""}`;
}
