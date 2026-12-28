// SPDX-License-Identifier: GPL-3.0-only
import {blownPatch} from "../rules/port-patch.mjs";
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {guidanceModifier} from "../rules/radio-control.mjs";
import {requirePintleGunner} from "../rules/pintle.mjs";
import {cargoSideOpen} from "../rules/cargo-door.mjs";
import {barredPassenger,barredSidecarRider} from "../rules/substitute-driver.mjs";
import {paintPenalty} from "../rules/field-guns.mjs";
import {turretGunnerBonus,turretGunnerRefusal,isTurretMount,turretBlockedEnd,turretBlockedMessage} from "../rules/turrets.mjs";
import {vehicleSensors,sensedNight,radarSight} from "../rules/vehicle-sensors.mjs";
import {radarDown} from "./radar-jammer.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {controlsAvailable,sightPenalty} from "../rules/personal-effects.mjs";
import {grenadeSkill,throwHeight,grenadeRangeModifier,vehicleGrenadeThrow,grenadeTimerSetting,grenadeSchedule,grenadePhaseStatus,grenadeDeviation,grenadeDirection,grenadeSquares,grenadePlacement,grenadeLanding,grenadeBounce,grenadeClampBehindThrower,grenadeFirstImpact} from "../rules/grenades.mjs";
import {GRENADE_BLASTS,grenadeBlastDamage,blastPartScale} from "../rules/grenade-payloads.mjs";
import {DISCHARGER_FACINGS} from "../rules/dischargers.mjs";
import {interiorBlastPayload} from "../rules/grenade-interior.mjs";
import {grenadePickupRefusal,timerEndsWhileHeld} from "../rules/grenade-pickup.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {cycleRiderBlastPlan,foamGrenadeEffect,FOAM_GRENADE} from "../rules/grenade-interactions.mjs";
import {concussionExposure,concussionOutcome} from "../rules/concussion-grenade.mjs";
import {flashExposure} from "../rules/flash-grenade.mjs";
import {PERSONAL_EFFECTS} from "../rules/personal-effects.mjs";
import {gasInside} from "../rules/tear-gas.mjs";
import {loadGrenadeFeed,consumeGrenadeSalvo,grenadeRoundFlight,isAutoGrenadeLauncher,parseGrenadeRound,AUTO_GRENADE_LAUNCHER_SOURCE,HIGH_VELOCITY_GRENADE_SOURCE} from "../rules/grenade-launcher.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {spendShot} from "../rules/combat.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {firingSurface} from "./shot-conditions.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {mountLayout} from "../rules/armor-locations.mjs";
import {grenadeSearchlight,grenadeLightNote} from "./searchlights.mjs";
import {operationalItems} from "./equipment.mjs";
import {phaseStamp,hazardTiming,hazardState,zoneDistance,zoneContact,tirePoint} from "../rules/hazards.mjs";
import {firingHeight,cloudLineDistance} from "../rules/cloud-lines.mjs";
import {counterElevation,groundTargetHotSmokeDistance,sceneCloudVolumes,levelFloor} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbedFeet,lowestPoint,reachTo} from "./climb-height.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {counterCorners,counterPoint,targetBearing,inArc} from "../rules/geometry.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {GRENADE_FLIGHT_PHASES,grenadeFlightImpacts,recordGrenadeFlightCounters,resolveGrenadeFlightHistory} from "../rules/grenades.mjs";
import {reasonedError,amendError} from "./gm-notice.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {recordCrewAction} from "./linked-deployments.mjs";
import {windowBase} from "./structural-fire.mjs";
import {collapseHits,scatterCollapse} from "./building-collapse.mjs";
import {blastFixedObstacles,recordedBlastRoll,recordedBlastPosition,recordedBlastCover} from "./grenade-obstacles.mjs";
import {grenadeItemRefusal,occupiedVehicleRefusal,vehicleThrowRefusal,vehicleTimerRefusal} from "../rules/grenade-readiness.mjs";
import {limpetMineItem,limpetProfile} from "../rules/personal-explosives.mjs";
import {fireBombInArea,FIRE_BOMB_BURN_PHASES} from "../rules/dueltrack-weapons.mjs";
import {fieldReachesLevel,fieldLevelData,blastLevels,levelsMeet} from "../rules/field-levels.mjs";
import {grenadeSource,noteQueued} from "./fight-record.mjs";
import {levelOf} from "./evening-out.mjs";
import {vehicleAlight} from "../rules/tire-fire.mjs";
import {arenaWallSegments,lowWallShields} from "./scene-walls.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset,phasesPerTurn,scalePhases} from "../rules/ruleset.mjs";
import {groundTargetCloudPenalty} from "./cloud-lines.mjs";
import {activeRuleset} from "./ruleset.mjs";
const grenadeRuleset=state=>state?.rules?.ruleset||typeof globalThis.game?.settings?.get==="function"?activeRuleset(state):CLASSIC_RULESET;
const phaseWord=phases=>phases===5?"five":phases;
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function ready(actor,itemId) {
  const item=actor.items.get(itemId),refusal=grenadeItemRefusal(item);
  if(refusal)throw new Error(refusal);
  return item;
}
// A grenade records the level of the counter it was thrown or fired from (#206); it keeps it through its flight.
// The scene level and saved elevation of the counter a grenade came from; neither is written when it has none.
export const levelRecord=token=>{const level=levelOf(token),elevation=counterElevation(token);return {...(level==null?{}:{level}),...(elevation?{elevation}:{})};};
// With `levels` (a grenade's blastLevels), only walls and counters on those levels count.
function walls(scene,levels=[],breachLimits=null) {
  const segments=[],scale=scene.grid.size*15/scene.grid.distance;
  for(const wall of scene.walls?.contents??[]) {
    if(wall.move===0||wall.door&&wall.ds===1||!levelsMeet(levels,wall.levels))continue;
    const c=wall.c;segments.push({id:wall.id,a:{x:c[0]/scale,y:c[1]/scale},b:{x:c[2]/scale,y:c[3]/scale}});
  }
  // Heavy arena walls (#12) are solid like a Foundry wall.
  return [...segments,...arenaWallSegments({scene,levels,breachLimits},scale)];
}
// Foundry 14.371 edge sense types (CONST.EDGE_SENSE_TYPES).
const SENSE={NONE:0,LIMITED:10,NORMAL:20,PROXIMITY:30,DISTANCE:40};
// Whether a wall can be seen through, as Foundry's perception treats it: no
// sight restriction; limited (sight passes the first such wall); or a
// proximity or distance wall with a sight threshold (seen through from near,
// or from far). A proximity or distance wall with no threshold blocks sight.
const seeThrough=wall=>wall.sight===SENSE.NONE||wall.sight===SENSE.LIMITED||[SENSE.PROXIMITY,SENSE.DISTANCE].includes(wall.sight)&&wall.threshold?.sight>0;
// Openings for a concussion (Classic p. 35 doorway or window; Sacha,
// 2026-12-24, +3): an open door, or a wall that stops movement but can be seen
// through. Neither is solid cover for the concussion roll.
function openings(scene,levels=[]) {
  const segments=[],scale=scene.grid.size*15/scene.grid.distance;
  for(const wall of scene.walls?.contents??[]) {
    const open=wall.door&&wall.ds===1,glazed=!open&&wall.move!==0&&seeThrough(wall);
    if(!(open||glazed)||!levelsMeet(levels,wall.levels))continue;
    const c=wall.c;segments.push({id:wall.id,a:{x:c[0]/scale,y:c[1]/scale},b:{x:c[2]/scale,y:c[3]/scale}});
  }
  return segments;
}
// Vehicle counters other than the thrower's, as plain records for flight snapshots.
function vehicleCounters(scene,tokenPose,excludeActorUuid=null,levels=[]) {
  return scene.tokens.contents.filter(token=>token.actor?.type==="vehicle"&&token.actor.uuid!==excludeActorUuid&&fieldReachesLevel(levels,levelOf(token))).map(token=>{const shape=tokenPose(token);return {id:token.uuid,x:shape.pose.x,y:shape.pose.y,rotation:shape.pose.rotation,length:shape.length,width:shape.width};});
}
function obstacles(scene,tokenPose,excludeActorUuid=null,levels=[],breachLimits=null) {
  const segments=walls(scene,levels,breachLimits);
  for(const token of scene.tokens.contents.filter(token=>token.actor?.type==="vehicle"&&token.actor.uuid!==excludeActorUuid&&fieldReachesLevel(levels,levelOf(token)))) {
    const shape=tokenPose(token),corners=counterCorners(shape.pose,shape.length,shape.width);
    for(let i=0;i<corners.length;i++)segments.push({id:token.uuid,a:corners[i],b:corners[(i+1)%corners.length]});
  }
  return segments;
}
// Keep the thrower's elevation until landing in case the grenade falls inside the vehicle.
function throwDestination(token,payload) {
  return payload.targetOffset?{landingElevation:counterElevation(token)+payload.targetOffset}:{};
}
// The on-foot throw's checks and aim: check(pose, token) for what is thrown (it
// may settle the command itself by returning {settled}), then the target,
// placement and modifiers.
async function aimOnFoot(actor,payload,state,user,deps,check) {
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Throw grenades from an on-foot participant in the current encounter.");
  if(!controlsAvailable(actor.system,{ruleset:grenadeRuleset(state)}))throw new Error("This character cannot operate weapon controls.");
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent,origin={x:pose.x,y:pose.y};
  const checked=check(pose,token);if(checked?.settled)return {checked,token,scene,origin};
  const target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})},climbed=climbedFeet(token);
  const targetOffset=finite(payload.targetOffset??0,"Throw target height"),difference=targetOffset-climbed;
  const range=Math.hypot(target.x-origin.x,target.y-origin.y,difference/FEET_PER_INCH);
  const rangeModifier=grenadeRangeModifier(range);
  if(scene.width&&target.x*pose.scale>scene.width||scene.height&&target.y*pose.scale>scene.height)throw new Error("Choose a target square within the scene.");
  // Nobody up a climb can set one down on the ground: it is thrown.
  if(payload.windowThrow)target.windowBase=windowBase(token,origin,target,pose.scale,counterElevation(token)+targetOffset);
  const placed=!payload.windowThrow&&!climbed&&!targetOffset&&grenadePlacement(origin,target);
  if(placed&&grenadeFirstImpact(origin,target,obstacles(scene,deps.tokenPose,null,blastLevels(levelOf(token)))))throw new Error("A solid object blocks placement into that adjacent square.");
  // Issue #229: the throw line is traced in 3D from a pedestrian's 5 ft.
  const hotCrossed=groundTargetHotSmokeDistance({scene,scale:pose.scale,roadZones:deps.roadZones,state,token,origin,target,climbed,targetOffset,height:firingHeight({pedestrian:true})});
  const ruleset=grenadeRuleset(state),vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)}),lit=grenadeSearchlight(state,{scene,point:target,night:vision.night,tokenPose:deps.tokenPose,firer:actor}),modifiers={range:rangeModifier,...throwHeight(difference),skill:grenadeSkill(actor.system),visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint+groundTargetCloudPenalty({scene,scale:pose.scale,roadZones:deps.roadZones,state,token,origin,target,climbed,targetOffset,height:firingHeight({pedestrian:true}),ruleset}),other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30})};
  return {checked,token,scene,origin,target,placed,modifiers,lit};
}
export async function throwGrenade(actor,payload,state,user,deps) {
  if(state.active&&actor?.type==="driver"&&!representedOnFoot(actor.system,state.participants.includes(actor.uuid)))return throwFromVehicle(actor,payload,state,user,deps);
  const {checked:item,token,scene,origin,target,placed,modifiers,lit}=await aimOnFoot(actor,payload,state,user,deps,()=>ready(actor,payload.itemId));
  const fuse=item.system.grenadeFuse??"timer",schedule=grenadeSchedule(state,{delay:item.system.grenadeDelay??1,fuse,placed,ruleset:grenadeRuleset(state)});
  const lp=limpetMineItem(item)?limpetProfile(item):null;
  const grenade={id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,...(fuse==="radio"?{radioOwner:actor.uuid}:{}),scene:scene.id,...levelRecord(token),...throwDestination(token,payload),type:item.system.grenadeType,fuse,...(lp?.fireModifier?{fireModifier:lp.fireModifier,burnDuration:lp.burnDuration}:{}),origin,target,placed,modifiers,...schedule,status:"flying"};
  await spendGrenade(actor,item,`${state.id}:${state.turn}`,{"system.pedestrian.pace":"stationary"});
  state.grenades=[...(state.grenades??[]),grenade];await saveFlight(()=>deps.saveEncounter(state),actor.name,`${item.name} was thrown`);
  const reports=await resolveGrenades(state,deps);await saveFlight(()=>deps.saveEncounter(state),actor.name,`${item.name} was ${placed?"placed":"thrown"}`,"what it did next");
  const flightPhases=schedule.landsAt-schedule.activatedAt;
  return `${actor.name}: ${item.name} ${placed?"placed without a landing roll":`thrown; landing roll in ${phaseWord(flightPhases)} phases`}${placed?"":grenadeLightNote(lit)}; ${grenade.fuse==="impact"?"impact fuse":grenade.fuse==="radio"?"radio trigger":`${item.system.grenadeDelay??1}-second timer`}. ${reports.join("; ")}`;
}
// A person on foot may pick up a live timed grenade in reach and throw it with
// one action (Sacha, 2026-12-23): no roll to pick it up, a normal throw, and
// the timer it was armed with keeps running. When that timer runs out at the
// end of this phase, there is no time to throw it: it goes off in the holder's
// hands, at their position, and they take its full effect.
export async function pickUpGrenade(actor,payload,state,user,deps) {
  if(state.active&&actor?.type==="driver"&&!representedOnFoot(actor.system,state.participants.includes(actor.uuid)))throw new Error("Only a person on foot can pick up a live grenade.");
  const now=state.active?phaseStamp(state):null;let grenade=null;
  const aimed=await aimOnFoot(actor,payload,state,user,deps,(pose,token)=>{
    if(climbedFeet(token))throw new Error("The grenade is on the ground, out of reach from up a climb.");
    grenade=(state.grenades??[]).find(entry=>entry.id===payload.grenadeId)??null;
    const refusal=grenadePickupRefusal(grenade,{scene:token.parent.id,level:levelOf(token)??null,elevation:counterElevation(token),center:pose});if(refusal)throw new Error(refusal);
    return timerEndsWhileHeld(grenade,now)?{settled:true,pose}:null;
  });
  const {token,scene}=aimed;
  // The action is spent first, so a refused update leaves the grenade as it was;
  // a hook-cancelled update resolves to undefined (docs/architecture.md, Trust boundary).
  if(await actor.update({"system.lastFired":`${state.id}:${state.turn}`,"system.pedestrian.pace":"stationary"})===undefined)throw new Error("The pick-up was cancelled before the action saved; nothing changed.");
  for(const key of ["modifiers","position","coverOrigin","landingDice","landingTotal","landingReport","flightCounters","required","heldBy","vehicle","fromVehicle","thrownOut","level","elevation","landingElevation"])delete grenade[key];
  Object.assign(grenade,{actor:actor.uuid,scene:scene.id,...levelRecord(token),pickedUp:true});
  if(aimed.checked?.settled) {
    const at={x:aimed.origin.x,y:aimed.origin.y};
    Object.assign(grenade,{origin:at,target:at,placed:true,position:at,heldBy:actor.uuid,activatedAt:now,landsAt:now,status:"landed"});
    await deps.saveEncounter(state);
    return `${actor.name}: picked up the ${grenade.type} grenade, but its timer runs out at the end of this phase, before it can be thrown; it goes off in ${actor.name}'s hands.`;
  }
  const {origin,target,placed,modifiers,lit}=aimed,flightPhases=scalePhases(GRENADE_FLIGHT_PHASES,grenadeRuleset(state));
  Object.assign(grenade,{...throwDestination(token,payload),origin,target,placed,modifiers,activatedAt:now,landsAt:now+(placed?0:flightPhases),status:"flying"});
  await deps.saveEncounter(state);
  const reports=await resolveGrenades(state,deps);await deps.saveEncounter(state);
  const left=grenade.detonatesAt-now;
  return `${actor.name}: picked up the ${grenade.type} grenade and ${placed?"placed it without a landing roll":`threw it${left<flightPhases?"":`; landing roll in ${phaseWord(flightPhases)} phases`}${grenadeLightNote(lit)}`}; its timer keeps running${!placed&&left<flightPhases?` and runs out before it lands, so it comes down, with its landing roll, and goes off at the end of the phase ${left} phase${left===1?"":"s"} from now`:""}.${reports.length?` ${reports.join("; ")}`:""}`;
}
function occupiedVehicle(actor,state,purpose="throwing a grenade from it") {
  const {refusal,carrier,role}=occupiedVehicleRefusal(actor,state,game.actors,purpose);
  if(refusal)throw new Error(refusal);
  return {carrier,role};
}
function vehicleFirePenalties(local,ruleset) {
  if(isDeluxeRuleset(ruleset))return {maneuver:0,hazard:0};
  const hazard=hazardInPhase(local);
  return {maneuver:-(local.maneuver??0)||0,...(hazard?{hazard:-hazard}:{})};
}

// Classic p. 35 vehicle throw: -2 while the vehicle moves, no adjacent placement,
// +4 point-blank still applies, natural 2-3 drops the grenade inside the vehicle.
// The aim every throw from a vehicle shares: the thrower's checks, then check(carrier) for what is thrown, then the target, arc, range and modifiers.
async function aimFromVehicle(actor,payload,state,user,deps,check) {
  if(!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to throw a grenade.");
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const refusal=vehicleThrowRefusal(actor,state,game.actors,carrier=>deps.localState?.(carrier,state)??{});
  if(refusal)throw new Error(refusal);
  const {carrier,role}=occupiedVehicle(actor,state),local=deps.localState?.(carrier,state)??{};
  const checked=check(carrier);
  await deps.assertMovementComplete(state);
  const token=await deps.tokenFor(carrier,payload.carrierTokenUuid,user),scene=token.parent,shape=deps.tokenPose(token),origin={x:shape.pose.x,y:shape.pose.y};
  const target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})};
  if(scene.width&&target.x*shape.scale>scene.width||scene.height&&target.y*shape.scale>scene.height)throw new Error("Choose a target square within the scene.");
  if(!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver"&&!windShellClosed(carrier.system.design))&&!inArc(shape.pose,target,choice(payload.firingSide||"left",["left","right"],"firing side"),counterDimensions(carrier.system.design.body)))throw new Error("Throw through the selected vehicle side arc.");
  const targetOffset=finite(payload.targetOffset??0,"Throw target height");
  if(payload.windowThrow)target.windowBase=windowBase(token,origin,target,shape.scale,counterElevation(token)+targetOffset);
  const plan=vehicleGrenadeThrow(origin,target,{speed:carrier.system.speed??0,differenceFeet:targetOffset});
  if(!plan.inRange)throw new Error("Thrown grenades reach at most five inches.");
  // Issue #229: thrown from inside the vehicle, from half its height (#37).
  const hotCrossed=groundTargetHotSmokeDistance({scene,scale:shape.scale,roadZones:deps.roadZones,state,token,origin,target,targetOffset,height:firingHeight({vehicle:carrier})});
  const ruleset=grenadeRuleset(state);
  const vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)}),lit=grenadeSearchlight(state,{scene,point:target,night:vision.night,firerVehicleUuid:carrier.uuid,tokenPose:deps.tokenPose,firer:actor});
  const modifiers={range:plan.modifiers.range,vehicle:plan.modifiers.vehicle,...throwHeight(targetOffset),skill:grenadeSkill(actor.system),...vehicleFirePenalties(local,ruleset),visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint+groundTargetCloudPenalty({scene,scale:shape.scale,roadZones:deps.roadZones,state,token,origin,target,targetOffset,height:firingHeight({vehicle:carrier}),ruleset}),other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30})+(local.firePenalty??0)};
  // Thrown from a vehicle in flight: -2, as for its own weapons.
  const airborne=airborneFireModifier(local);if(airborne)modifiers.airborne=airborne;
  return {checked,carrier,token,scene,origin,target,plan,modifiers,airborne,lit};
}
async function throwFromVehicle(actor,payload,state,user,deps) {
  const {checked:item,carrier,token,scene,origin,target,plan,modifiers,airborne,lit}=await aimFromVehicle(actor,payload,state,user,deps,()=>ready(actor,payload.itemId));
  const fuse=item.system.grenadeFuse??"timer",schedule=grenadeSchedule(state,{delay:item.system.grenadeDelay??1,fuse,placed:false,ruleset:grenadeRuleset(state)});
  const lp=limpetMineItem(item)?limpetProfile(item):null;
  const grenade={id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,...(fuse==="radio"?{radioOwner:actor.uuid}:{}),vehicle:carrier.uuid,fromVehicle:true,scene:scene.id,...levelRecord(token),...throwDestination(token,payload),type:item.system.grenadeType,fuse,...(lp?.fireModifier?{fireModifier:lp.fireModifier,burnDuration:lp.burnDuration}:{}),origin,target,placed:false,modifiers,...schedule,status:"flying"};
  await spendGrenade(actor,item,`${state.id}:${state.turn}`);
  state.grenades=[...(state.grenades??[]),grenade];await saveFlight(()=>deps.saveEncounter(state),actor.name,`${item.name} was thrown`);
  const flightPhases=schedule.landsAt-schedule.activatedAt;
  return `${actor.name}: ${item.name} thrown from ${carrier.name}${plan.moving?" (moving vehicle -2)":""}${airborne?" (airborne -2)":""}${grenadeLightNote(lit)}; landing roll in ${phaseWord(flightPhases)} phases; ${fuse==="impact"?"impact fuse":fuse==="radio"?"radio trigger":`${item.system.grenadeDelay??1}-second timer`}.`;
}
// A live timed grenade dropped inside a vehicle (Classic p. 35, natural 2 or 3)
// may be grabbed and thrown out by one of its occupants before its timer runs
// out (Sacha, 2026-12-23): one firing action, no roll to grab it, then a normal
// vehicle throw. The original timer keeps running.
export async function throwOutGrenade(actor,payload,state,user,deps) {
  if(!state.active||actor?.type!=="driver"||representedOnFoot(actor.system,state.participants.includes(actor.uuid)))throw new Error("Throw a grenade out of a vehicle as one of its seated occupants in the current encounter.");
  const grenade=(state.grenades??[]).find(entry=>entry.id===payload.grenadeId&&entry.insideVehicle);
  if(!grenade)throw new Error("Choose a live grenade lying inside a vehicle.");
  const {carrier,token,scene,origin,target,plan,modifiers,airborne,lit}=await aimFromVehicle(actor,payload,state,user,deps,carrier=>{if(carrier.uuid!==grenade.insideVehicle)throw new Error("Only an occupant of the vehicle it lies in can throw this grenade out.");});
  const key=`${state.id}:${state.turn}`;
  await savePerson(actor,{"system.lastFired":key},()=>actor.system.lastFired===key,"the action of throwing the grenade out");
  // The new flight starts now; the timer it was armed with keeps running.
  const now=phaseStamp(state),before=structuredClone(grenade),flightPhases=scalePhases(GRENADE_FLIGHT_PHASES,grenadeRuleset(state));
  for(const key of ["insideVehicle","position","coverOrigin","landingDice","landingTotal","landingReport","flightCounters","required","level","elevation","landingElevation"])delete grenade[key];
  Object.assign(grenade,{actor:actor.uuid,vehicle:carrier.uuid,fromVehicle:true,scene:scene.id,...levelRecord(token),...throwDestination(token,payload),origin,target,placed:false,modifiers,activatedAt:now,landsAt:now+flightPhases,status:"flying",thrownOut:true});
  // Unsaved, the encounter still has the grenade lying inside the vehicle with its timer running: say so, and keep this copy the same.
  try{await deps.saveEncounter(state);}
  catch(error) {
    for(const key of Object.keys(grenade))delete grenade[key];
    Object.assign(grenade,before);
    throw Object.assign(reasonedError(error,reason=>`${actor.name}: the action is used, but throwing the grenade out was not saved (${reason}). The grenade is still recorded inside ${carrier.name} with its timer running: do not repeat the action; the GM moves or resolves it by hand.`),{committed:true});
  }
  if(grenade.fuse==="radio") {
    return `${actor.name}: grabbed the ${grenade.type} grenade inside ${carrier.name} and threw it out${plan.moving?" (moving vehicle -2)":""}${airborne?" (airborne -2)":""}${grenadeLightNote(lit)}; landing roll in ${phaseWord(flightPhases)} phases; radio trigger remains live.`;
  }
  const left=grenade.detonatesAt-now;
  return `${actor.name}: grabbed the ${grenade.type} grenade inside ${carrier.name} and threw it out${plan.moving?" (moving vehicle -2)":""}${airborne?" (airborne -2)":""}${grenadeLightNote(lit)}; landing roll in ${phaseWord(flightPhases)} phases; its timer keeps running${left<flightPhases?` and runs out before it lands, so it comes down and goes off at the end of ${left===0?"this phase":`the phase ${left} phase${left===1?"":"s"} from now`}`:""}.`;
}
// A grenade leaves its thrower in one update of the character (the grenade is their Item), read back (#35): unsaved, nothing was thrown.
const spendGrenade=(actor,item,key,extra={})=>savePerson(actor,{"system.lastFired":key,...extra,items:[itemPatch(item,{"system.charges.value":0,"system.ge":0})]},()=>item.system.charges?.value===0&&actor.system.lastFired===key,`the throw of ${item.name}`);
// The grenade is spent or launched; a flight that cannot be saved is named for the GM, never reported as in the air.
async function saveFlight(save,who,what,lost="its flight") {
  try{await save();}
  catch(error){throw Object.assign(reasonedError(error,reason=>`${who}: ${what}, but ${lost} was not saved (${reason}). Do not repeat it: the GM resolves this grenade by hand.`),{committed:true});}
}
const timerPlan=(item,payload,state)=>grenadeTimerSetting(state,{fuse:item.system.grenadeFuse??"timer",delay:payload.delay,currentDelay:item.system.grenadeDelay??1,ruleset:grenadeRuleset(state)});
// One actor write records the operation and spends the firing action together.
// Re-read it so a hook-cancelled update is reported rather than claimed.
async function startTimerSetting(actor,item,plan,state,extra={}) {
  const operation={kind:"grenadeSetting",owner:actor.uuid,encounter:state.id,item:item.id,delay:plan.delay,previous:plan.previous,at:plan.completesAt},before=beforeOperation([actor]);
  await actor.update({"system.personalOperation":replace(operation),"system.lastFired":`${state.id}:${state.turn}`,...extra});
  const recorded=actor.system.personalOperation??{};
  if(recorded.kind!=="grenadeSetting"||recorded.encounter!==state.id||recorded.item!==item.id||recorded.at!==plan.completesAt||recorded.delay!==plan.delay)throw new Error("The timer-setting action was not recorded; nothing changed.");
  await holdOperation(before,operation,state);
}
export async function setGrenadeTimer(actor,payload,state,user,deps) {
  if(state.active&&actor?.type==="driver"&&!representedOnFoot(actor.system,state.participants.includes(actor.uuid)))return setTimerInVehicle(actor,payload,state,user,deps);
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);if(state.active&&!controlsAvailable(actor.system,{ruleset:grenadeRuleset(state)}))throw new Error("This character cannot operate weapon controls.");const item=ready(actor,payload.itemId),plan=timerPlan(item,payload,state);
  if(!state.active){await savePerson(actor,{items:[itemPatch(item,{"system.grenadeDelay":plan.delay})]},()=>item.system.grenadeDelay===plan.delay,"the grenade's new timer");return `${actor.name}: grenade timer set to ${plan.delay} seconds; one-second setting action recorded between encounters.`;}
  await startTimerSetting(actor,item,plan,state,pose.scene?{"system.pedestrian.pace":"stationary"}:{});
  return `${actor.name}: setting grenade timer; completes in ${phaseWord(phasesPerTurn(grenadeRuleset(state)))} phases without activating it.`;
}
// Classic p. 34: changing the delay takes one second, and any occupant may use a
// hand weapon in a turn without vehicle fire. A driver may too (Sacha,
// 2026-12-23): it costs their firing action for the turn, and they stay the
// vehicle's available driver while it completes (operationBlocksDriving).
async function setTimerInVehicle(actor,payload,state,user,deps) {
  if(!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to set a grenade timer.");
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const refusal=vehicleTimerRefusal(actor,state,game.actors);
  if(refusal)throw new Error(refusal);
  const {carrier}=occupiedVehicle(actor,state,"setting a grenade timer in it");
  const item=ready(actor,payload.itemId),plan=timerPlan(item,payload,state);
  await deps.assertMovementComplete(state);
  await startTimerSetting(actor,item,plan,state);
  return `${actor.name}: setting grenade timer in ${carrier.name}; completes in ${phaseWord(phasesPerTurn(grenadeRuleset(state)))} phases without activating it.`;
}
export async function finishGrenadeSetting(actor,operation,state=null) {
  let report,set=null;
  try {
    if(!controlsAvailable(actor.system,{ruleset:grenadeRuleset(state)}))throw new Error("unfinished timer setting interrupted");
    const item=ready(actor,operation.item);if(item.system.grenadeFuse!=="timer"||item.system.grenadeDelay!==operation.previous)throw new Error("the grenade fuse changed");
    set=item;report=`${actor.name}: timer now ${operation.delay} seconds; grenade remains inactive.`;
  }catch(error){report=`${actor.name}: timer setting cancelled; ${error.message}.`;}
  // The new timer and the finished operation in one update of the character, read back (#35). Unsaved, the setting is still recorded
  // and the next phase end tries it again.
  const unsaved=await tryPerson(actor,{"system.personalOperation":replace({}),...(set?{items:[itemPatch(set,{"system.grenadeDelay":operation.delay})]}:{})},()=>!actor.system.personalOperation?.encounter&&(!set||set.system.grenadeDelay===operation.delay));
  return unsaved?{pending:`${actor.name}: the end of the timer setting ${unsaved}; it stays pending and is tried again at the next phase end.`}:report;
}
// What a grenade struck in flight, for the public landing report: never an internal id, and no name for a counter the
// GM keeps hidden or one that has left the scene. Only arena walls have a name of their own.
function struckName(scene,impact,solid) {
  if(impact.kind==="vehicle") {
    const token=scene.tokens.contents.find(entry=>entry.uuid===impact.id);
    return token&&!token.hidden&&(token.name||token.actor?.name)||"a vehicle";
  }
  return solid.find(segment=>segment.id===impact.id)?.name||"a wall";
}
// The dice for how far and which way something strays (Classic pp. 34-35), with a separate distance roll for each way it is off.
export async function rollDeviation(roll,profile) {
  const directionRoll=await roll("1d6"),longShort=directionRoll.total>=5?(await roll("1d6")).total:2,direction=grenadeDirection(directionRoll.total,longShort),distances={acrossSquares:0,alongSquares:0};
  const rolls=[];for(const [axis,key]of [["across","acrossSquares"],["along","alongSquares"]])if(direction[axis]){const result=await roll(profile.formula);distances[key]=grenadeSquares(profile,result.total);rolls.push(`${axis} ${profile.formula} [${result.dice.join(", ")}] = ${result.total}${distances[key]===result.total?"":`, counted as ${distances[key]}`}`);}
  return {offset:{...direction,...distances},text:`direction ${directionRoll.total}${directionRoll.total>=5?`, long/short die ${longShort}`:""}; ${rolls.join("; ")}`};
}
async function land(grenade,scene,deps,salvoRolls=null) {
  let position=grenade.target,report="placed in the chosen square";
  if(!grenade.placed) {
    const required=grenade.required??9;
    const shared=grenade.salvoId&&salvoRolls?.get(grenade.salvoId);
    const attack=shared?{total:shared.landingDice}:await deps.roll("2d6");
    const total=shared?shared.landingTotal:attack.total+Object.values(grenade.modifiers).reduce((sum,value)=>sum+value,0);
    if(grenade.salvoId&&salvoRolls&&!shared)salvoRolls.set(grenade.salvoId,{landingDice:attack.total,landingTotal:total});
    const profile=grenadeDeviation({dice:attack.total,total,required,fromVehicle:Boolean(grenade.fromVehicle)});
    grenade.landingDice=attack.total;grenade.landingTotal=total;
    if(profile.disaster) {
      delete grenade.landingElevation;delete grenade.target.windowBase;
      const carrier=scene.tokens.contents.find(token=>token.actor?.uuid===grenade.vehicle),pose=carrier?deps.tokenPose(carrier).pose:grenade.origin;
      grenade.position={x:pose.x,y:pose.y};grenade.insideVehicle=grenade.vehicle;grenade.status="landed";grenade.landingReport=`landing natural ${attack.total}, dropped inside the throwing vehicle`;
      return `${grenade.type} grenade: ${grenade.landingReport}; ${grenade.fuse==="impact"?"its impact fuse sets it off at once":grenade.fuse==="radio"?"an occupant may throw it out before it is triggered by radio":"an occupant may throw it out before its timer runs out"}.`;
    }
    if(grenade.landingElevation!=null){grenade.elevation=grenade.landingElevation;delete grenade.landingElevation;}
    const opening=grenade.target.windowBase;
    const missedWindow=opening&&!profile.exact&&total<required;
    if(opening?.destinationLevel!=null&&!missedWindow)grenade.level=opening.destinationLevel;
    if(missedWindow) {
      position=opening.point;
      grenade.elevation=opening.elevation;
      grenade.level=opening.level;
      report="window miss, total "+total+" vs "+required+", at the base of the wall";
    }else if(!profile.exact) {
      const strayed=await rollDeviation(deps.roll,profile);
      position=grenadeLanding(grenade.origin,grenade.target,strayed.offset);report=`landing ${shared?"shared salvo ":""}2d6 ${attack.total}, total ${total} vs ${required}; ${strayed.text}`;
    }else report=`landing ${shared?"shared salvo ":""}natural 12, total ${total}; exact square`;
  }
  delete grenade.target.windowBase;
  // Each phase of the actual path meets the other counters where they stood during
  // that flight phase; walls are checked along the whole path.
  const levels=blastLevels(grenade.level),solid=walls(scene,levels),flight=grenadeFlightImpacts(grenade.origin,position,grenade,{snapshots:grenade.flightCounters,current:vehicleCounters(scene,deps.tokenPose,grenade.vehicle??grenade.actor,levels),walls:solid});
  if(flight.missingSteps.length)report+=`; no counter record for flight phase${flight.missingSteps.length===1?"":"s"} ${flight.missingSteps.join(", ")}, landing positions used`;
  const bounce=flight.history.length&&grenade.fuse!=="impact"?await deps.roll("1d6"):null,resolved=resolveGrenadeFlightHistory(grenade.origin,position,flight.history,{distanceDie:bounce?.total??1,fuse:grenade.fuse}),impact=resolved.impact;
  if(impact) {
    position=resolved.position;const during=impact.kind==="vehicle"&&grenade.landsAt>grenade.activatedAt?` during flight phase ${impact.stamp-grenade.activatedAt}`:"";
    report+=grenade.fuse==="impact"?`; solid-object impact at ${struckName(scene,impact,solid)}${during}`:`; solid-object bounce die ${bounce.total}${during?` (impact${during})`:""}, ${bounce.total-1} quarter-inch squares`;
  }
  position=grenadeClampBehindThrower(grenade.origin,grenade.target,position);
  if(impact&&(grenade.fuse==="impact"||Math.hypot(position.x-impact.point.x,position.y-impact.point.y)<1e-8)){const dx=grenade.origin.x-impact.point.x,dy=grenade.origin.y-impact.point.y,length=Math.hypot(dx,dy)||1;grenade.coverOrigin={x:position.x+dx/length*1e-6,y:position.y+dy/length*1e-6};}
  grenade.position=position;grenade.status="landed";grenade.landingReport=report;
  return `${grenade.type} grenade: ${report}; landed (${position.x.toFixed(3)}, ${position.y.toFixed(3)}).`;
}
// Crew records name world actors, so an unlinked copy of a vehicle token would
// otherwise expose (or shelter) the same people again. A person counts as aboard
// this token's vehicle only when seated in exactly this vehicle document, or,
// unseated, when the token is linked. Shared by cycleRiders and aboardUuids.
function aboardThisToken(person,vehicle,token,state) {
  if(person?.type!=="driver"||representedOnFoot(person.system,state.participants?.includes(person.uuid)))return false;
  const seat=person.system.seatedVehicle??"";
  return seat?seat===vehicle.uuid:token.actorLink===true;
}
export function cycleRiders(vehicle,token,state) {
  if(vehicleFamily(vehicle.system.design?.body??"")!=="cycle")return [];
  const sidecar=(vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached&&vehicle.system.sidecar?.passengerId)||"",ids=new Set(),riders=[];
  for(const member of vehicle.system.crew??[]) {
    const id=member?.actorId;if(!id||id===sidecar||ids.has(id))continue;ids.add(id);
    const person=game.actors?.get(id);
    if(aboardThisToken(person,vehicle,token,state))riders.push(person);
  }
  return riders;
}
// The people aboard this token's vehicle: its crew and attached-sidecar
// passenger, each by aboardThisToken.
export function vehicleOccupants(vehicle,token,state) {
  const sidecar=(vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached&&vehicle.system.sidecar?.passengerId)||"",people=new Map();
  for(const id of [...(vehicle.system.crew??[]).map(member=>member?.actorId),sidecar]) {
    const person=id&&game.actors?.get(id);
    if(aboardThisToken(person,vehicle,token,state))people.set(person.uuid,person);
  }
  return [...people.values()];
}
// World actor UUIDs of people aboard any vehicle on the scene: crew and
// attached-sidecar passengers aboard that token's vehicle (aboardThisToken). Their linked
// scene tokens resolve to the same UUID and are not pedestrians, so a stray
// token can neither take pedestrian damage nor depend on token order. An
// unlinked token resolves to its own synthetic actor UUID, which is an
// independent pedestrian and never matches.
export function aboardUuids(scene,state) {
  const ids=new Set();
  for(const token of scene.tokens.contents) {
    const vehicle=token.actor;if(vehicle?.type!=="vehicle")continue;
    for(const person of vehicleOccupants(vehicle,token,state))ids.add(person.uuid);
  }
  return ids;
}
// Plans every hit for one blast without touching the encounter. The caller
// queues the returned hits only after any world write for the detonation.
// Exposure is evaluated per token; an actor is marked struck only once a hit
// is planned, so an out-of-reach or covered token of the same actor (or a
// rider's cycle) never suppresses an exposed one met later.
// A discharger's bursting charge (Compendium 1990 p. 85) is recorded as a grenade of its payload with `charge` set.
const grenadeLabel=grenade=>grenade.charge?"discharger charge":grenade.type==="fireBomb"?"fire bomb":`${grenade.type} grenade`;
// A grenade lies on the ground, except one still in the hands of someone up a climb.
const heldFeet=(grenade,scene)=>grenade.heldBy?climbedFeet(scene.tokens.contents.find(token=>token.actor?.uuid===grenade.heldBy)):0;
async function blast(grenade,scene,state,deps) {
  // A blast already recorded on an obstacle (a phase end resolved again after a
  // failed save) keeps its roll for every target.
  const breachLimits=recordedBlastCover(scene,grenade);
  const profile=GRENADE_BLASTS[grenade.type],damage=recordedBlastRoll(scene,grenade)??await deps.roll("1d6"),point=grenade.position,origin=grenade.coverOrigin??point,levels=blastLevels(grenade.level),segments=obstacles(scene,deps.tokenPose,null,levels,breachLimits),struck=new Set(),aboard=aboardUuids(scene,state),reports=[],hits=[],feet=heldFeet(grenade,scene);
  const inSquareArea=(token,shape,person)=>fireBombInArea(point,shape.pose,{length:person?0.25:shape.length,width:person?0.25:shape.width,heightDiffInches:((grenade.elevation??0)+feet-counterElevation(token))/FEET_PER_INCH});
  // Only counters on the blast's level are reached (#206); a cycle's exposed riders go with its counter.
  for(const token of scene.tokens.contents) {
    const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type)||!fieldReachesLevel(levels,levelOf(token))||actor.type==="driver"&&(actor.system.onFoot===false||struck.has(actor.uuid)||aboard.has(actor.uuid)))continue;
    const person=actor.type==="driver",shape=deps.tokenPose(token),radius=person?profile.personRadius:profile.vehicleRadius,others=segments.filter(segment=>segment.id!==token.uuid&&(!grenade.clearOf||segment.id!==grenade.clearOf));
    if(!person) {
      const riders=cycleRiders(actor,token,state).filter(rider=>!struck.has(rider.uuid));
      if(riders.length&&!profile.squareSize) {
        const plan=cycleRiderBlastPlan({payload:grenade.type,family:"cycle",distance:reachTo(token,zoneDistance(point,{pose:shape.pose,length:shape.length,width:shape.width}),{feet,ground:grenade.elevation??0}),covered:Boolean(grenadeFirstImpact(origin,shape.pose,others)),riders:riders.map(rider=>rider.uuid),roll:damage.total});
        for(const hit of plan.hits) {
          const rider=riders.find(entry=>entry.uuid===hit.rider);struck.add(rider.uuid);
          hits.push({actorUuid:rider.uuid,amount:hit.damage,dice:damage.dice,personalBurst:true,rider:actor.uuid,cause:"grenade blast"});reports.push(`${rider.name} (exposed rider, ${actor.name}): ${hit.damage} personal damage queued`);
        }
      }
      if(struck.has(actor.uuid))continue;
    }
    const inReach=profile.squareSize?inSquareArea(token,shape,person):Boolean(radius&&reachTo(token,zoneDistance(point,{pose:shape.pose,length:person?0.25:shape.length,width:person?0.25:shape.width}),{feet,ground:grenade.elevation??0})<=radius+1e-8);
    if(!inReach||person&&grenade.heldBy!==actor.uuid&&["safe","peeking"].includes(actor.system.pedestrian?.cover))continue;
    if(grenadeFirstImpact(origin,shape.pose,others)||person&&lowWallShields(scene,levels,origin,shape.pose,actor.system,{where:{scene,levels,breachLimits}}))continue;
    const amount=grenadeBlastDamage(grenade.type,damage.total,person?"person":"vehicle");
    struck.add(actor.uuid);
    if(person){hits.push({actorUuid:actor.uuid,amount,dice:damage.dice,personalBurst:true,cause:"grenade blast"});reports.push(`${actor.name}: ${amount} personal damage queued`);continue;}
    // The vehicle that fired a charge is struck on the facing the charge is on, and its own tires only from the
    // underbody (Compendium 1990 p. 85).
    const own=Boolean(grenade.charge)&&grenade.own===token.uuid&&DISCHARGER_FACINGS.includes(grenade.mount),partScale=blastPartScale(grenade.type);
    const angle=targetBearing(shape.pose,point),side=own?grenade.mount:angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";let total=amount;
    for(const [index,tire]of actor.system.tires.entries()) {
      const tp=tirePoint(shape.pose,tire.corner,shape.length,shape.width);
      const tireHeight=Math.abs((grenade.elevation??0)+feet-lowestPoint(token))/FEET_PER_INCH;
      const tireInReach=profile.squareSize
        ?Math.abs(tp.x-point.x)<=profile.squareSize/2+1e-8&&Math.abs(tp.y-point.y)<=profile.squareSize/2+1e-8&&tireHeight<=profile.squareSize/2+1e-8
        :Math.hypot(tp.x-point.x,tp.y-point.y,tireHeight)<=radius+1e-8;
      if(tire.missing||own&&grenade.mount!=="underbody"||!tireInReach)continue;
      const tireDamage=grenadeBlastDamage(grenade.type,damage.total,"tire");if(!tireDamage)continue;total+=tireDamage;hits.push({actorUuid:actor.uuid,side,tire:index,wheelDamage:true,amount:tireDamage,dice:damage.dice,burst:true,controlAmount:0,travelHeading:travelHeadingOf(token,actor.system.speed),cause:"grenade blast"});reports.push(`${actor.name}, tire ${index+1}: ${tireDamage} queued`);
    }
    hits.push({actorUuid:actor.uuid,side,amount,dice:damage.dice,burst:true,...(partScale<1?{partScale}:{}),controlAmount:total,fireModifier:grenade.fireModifier??profile.fireModifier??0,burnDuration:grenade.burnDuration??profile.burnDuration??0,...(profile.engineTankFireModifier?{engineTankFireModifier:profile.engineTankFireModifier}:{}),travelHeading:travelHeadingOf(token,actor.system.speed),cause:"grenade blast"});reports.push(`${actor.name}, ${side}: ${amount} queued`);
  }
  // DP-rated fixed obstacles in reach take structural damage now (issue #18). It is a world write before any hit is
  // queued; a retry finds the blast recorded on the obstacle and keeps its roll.
  const collapses=[];
  reports.push(...await blastFixedObstacles(grenade,scene,damage.total,{collapses,collapseDeps:deps,dice:damage.dice,segments:grenade.clearOf?segments.filter(segment=>segment.id!==grenade.clearOf):segments,scale:scene.grid.size*15/scene.grid.distance,live:new Set((state.grenades??[]).map(entry=>entry.id))}));
  for(const {target,collapse} of collapses){
    const fallen=collapseHits(scene,collapse,{tokenPose:deps.tokenPose,aboard,riders:(actor,token)=>cycleRiders(actor,token,state)});
    const debris=await scatterCollapse(scene,target,collapse,grenade.id);
    hits.push(...fallen);
    reports.push(`${target.name}: ${collapse.dice.reduce((a,b)=>a+b,0)} collapse damage queued for ${fallen.length} inside, vehicles hit on top, ${debris}`);
  }
  return {roll:damage.total,hits,report:`${grenadeLabel(grenade)}: 1d6 [${damage.dice.join(", ")}] = ${damage.total}; ${reports.length?reports.join("; "):"no exposed targets in blast reach"}.`};
}
const EFFECT_NAMES={unconscious:"unconscious",stunned:"stunned",blind:"blind",gasSevere:"severe gas",gasMild:"mild gas"};
const effectText=(effects,ruleset)=>PERSONAL_EFFECTS.filter(key=>effects[key]>0).map(key=>`${EFFECT_NAMES[key]} ${effects[key]/phasesPerTurn(ruleset)} s`).join(", ")||"no effect";
const BONUS_TEXT={3:" +3 for an opening, peeking cover or breached armor",5:" +5 for solid cover"};
const GM_REASONS={"unknown armor":"the armor on the side the blast hits could not be read","cycle occupant":"aboard a cycle but neither a rider nor its attached sidecar's passenger"};
/**
 * Concussion (Classic p. 35), planned in full before anything is written:
 * every exposed person's d6 is rolled here and saved with the queued hits,
 * so a retried phase end applies the same outcome. Each exposed person gets
 * at most two hits: the 1 point of injury (a personal hit, so body armor
 * counts) and the effect clocks, which the queue writes in one marked update
 * (phaseOffset 1: the queue resolves before this phase end's clock tick).
 * `inside`: the vehicle token it went off inside; every occupant is exposed.
 */
async function concussion(grenade,scene,state,deps,{inside=null}={}) {
  const point=grenade.position,origin=grenade.coverOrigin??point,levels=blastLevels(grenade.level),hits=[],reports=[],gm=[],seen=new Set();
  const cause="concussion grenade",feet=heldFeet(grenade,scene),ruleset=grenadeRuleset(state);
  const expose=async(person,exposure,extra={})=>{
    if(exposure.status==="clear")return;
    if(exposure.status==="gm"){gm.push(`${person.name} (${GM_REASONS[exposure.reason]??exposure.reason})`);return;}
    const roll=await deps.roll("1d6"),effects=concussionOutcome(exposure,roll.total,{ruleset}),parts=[];
    if(exposure.injury){hits.push({actorUuid:person.uuid,amount:exposure.injury,dice:[],personalBurst:true,cause,...extra});parts.push(`${exposure.injury} personal damage queued`);}
    if(Object.values(effects).some(value=>value>0))hits.push({actorUuid:person.uuid,personalEffects:effects,effectRoll:roll.total,...(exposure.bonus?{effectBonus:exposure.bonus}:{}),phaseOffset:1,cause,...extra});
    parts.push(`effect 1d6 [${roll.dice.join(", ")}] = ${roll.total}${BONUS_TEXT[exposure.bonus]??""}: ${effectText(effects,ruleset)}`);
    reports.push(`${person.name}: ${parts.join("; ")}`);
  };
  if(inside) {
    for(const person of vehicleOccupants(inside.actor,inside,state))await expose(person,concussionExposure({kind:"inside",distance:0,ruleset}),{inside:inside.actor.uuid});
  } else {
    // Blast shielding (walls, windows included, and vehicles) decides the
    // 1-point burst, as for other grenade bursts (p. 28). The roll's bonus:
    // a solid wall or vehicle on the line gives +5, else an open door or a
    // window +3; the best single bonus applies.
    const all=obstacles(scene,deps.tokenPose,null,levels),gaps=openings(scene,levels),gapIds=new Set(gaps.map(gap=>gap.id)),solid=all.filter(segment=>!gapIds.has(segment.id)),aboard=aboardUuids(scene,state);
    const own=(segments,token)=>segments.filter(segment=>segment.id!==token.uuid);
    const lineBonus=(token,pose)=>grenadeFirstImpact(origin,pose,own(solid,token))||lowWallShields(scene,levels,origin,pose,token.actor.system)?5:grenadeFirstImpact(origin,pose,gaps)?3:0;
    // An open door never shields: walls() leaves it out, so someone within 1"
    // through a doorway takes the 1 point. A window is a wall line and shields.
    const shieldedFrom=(token,pose)=>Boolean(grenadeFirstImpact(origin,pose,own(all,token)))||lowWallShields(scene,levels,origin,pose,token.actor.system);
    for(const token of scene.tokens.contents) {
      const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type)||!fieldReachesLevel(levels,levelOf(token)))continue;
      const shape=deps.tokenPose(token);
      if(actor.type==="driver") {
        if(actor.system.onFoot===false||aboard.has(actor.uuid)||seen.has(actor.uuid))continue;
        const distance=reachTo(token,zoneDistance(point,{pose:shape.pose,length:0.25,width:0.25}),{feet,ground:grenade.elevation??0});
        if(distance>2+1e-8)continue;
        seen.add(actor.uuid);
        // The holder has no cover against their own grenade. The GM's marks:
        // safe +5 and no burst injury; peeking +3 and no burst injury (p. 28,
        // as other bursts); rubble nothing (Sacha, 2026-12-24).
        if(grenade.heldBy===actor.uuid){await expose(actor,concussionExposure({kind:"onFoot",distance,ruleset}));continue;}
        const marked=actor.system.pedestrian?.cover??"open",bonus=Math.max(lineBonus(token,shape.pose),marked==="safe"?5:marked==="peeking"?3:0);
        await expose(actor,concussionExposure({kind:"onFoot",distance,bonus,shielded:["safe","peeking"].includes(marked)||shieldedFrom(token,shape.pose),ruleset}));
        continue;
      }
      const distance=reachTo(token,zoneDistance(point,{pose:shape.pose,length:shape.length,width:shape.width}),{feet,ground:grenade.elevation??0});
      if(distance>2+1e-8)continue;
      const riders=cycleRiders(actor,token,state).filter(rider=>!seen.has(rider.uuid)),bonus=lineBonus(token,shape.pose);
      for(const rider of riders) {
        seen.add(rider.uuid);
        await expose(rider,concussionExposure({kind:"rider",distance,bonus,shielded:shieldedFrom(token,shape.pose),ruleset}),{rider:actor.uuid});
      }
      // The armor on the side the blast hits (the side blast damage takes); a
      // sidecar passenger's is the sidecar's own armor on that side.
      const angle=targetBearing(shape.pose,point),side=angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";
      const cycle=vehicleFamily(actor.system.design?.body??"")==="cycle",passenger=cycle&&actor.system.design?.sidecar&&actor.system.sidecar?.attached?actor.system.sidecar.passengerId:"";
      const armorOf=record=>{const facing=record?.[side];if(!facing||!Number.isFinite(facing.value)||(facing.metal!=null&&!Number.isFinite(facing.metal)))return "unknown";return facing.value+(facing.metal??0)>0?"intact":"breached";};
      for(const person of vehicleOccupants(actor,token,state)) {
        if(seen.has(person.uuid))continue;seen.add(person.uuid);
        const sidecar=passenger&&person.id===passenger;
        if(cycle&&!sidecar){await expose(person,{status:"gm",reason:"cycle occupant"});continue;}
        await expose(person,concussionExposure({kind:"occupant",distance,bonus,armor:!sidecar&&cargoSideOpen(actor.items.contents,actor.system.design.body,side,state)?"breached":armorOf(sidecar?actor.system.sidecarArmor:actor.system.armor),ruleset}));
      }
    }
  }
  if(gm.length)reports.push(`GM resolves (p. 35, 1d6 each, the 1 point within 1"): ${gm.join(", ")}`);
  return {hits,report:`concussion grenade${inside?` went off inside ${inside.actor.name}`:""}: ${reports.length?reports.join("; "):"no one in its reach"}.`};
}
/**
 * Flash (Classic p. 36; Sacha, 2026-12-24, Q3): at night every person within
 * 2" with a clear line to the blast is blinded, 1 second or 2 with
 * light-intensifier goggles. Solid walls and vehicle counters block the line;
 * open doors and windows do not; smoke and paint clouds do. The GM's "safe"
 * mark has no line. People aboard a vehicle share its counter's distance and
 * line (the coordinator's reading). Blindness is a queued effect hit, written
 * by the active GM in one marked update; there is no roll. In daylight it has
 * no effect. `inside`: the vehicle token it went off inside, whose occupants
 * are all blinded and nobody outside.
 */
async function flash(grenade,scene,state,deps,{inside=null}={}) {
  const where=inside?` went off inside ${inside.actor.name}`:"";
  if(state.nightCombat!==true)return {hits:[],report:`flash grenade${where}: daylight, no effect (night only).`};
  const point=grenade.position,origin=grenade.coverOrigin??point,levels=blastLevels(grenade.level),hits=[],reports=[],seen=new Set(),cause="flash grenade",feet=heldFeet(grenade,scene);
  const ruleset=grenadeRuleset(state),phases=phasesPerTurn(ruleset);
  const blind=(person,exposure,extra={})=>{
    if(exposure.status!=="blinded")return;
    const scaled=scalePhases(exposure.effects.blind,ruleset);
    hits.push({actorUuid:person.uuid,personalEffects:{...exposure.effects,blind:scaled},phaseOffset:1,cause,...extra});
    reports.push(`${person.name}: blinded ${scaled/phases} s${scaled>phases?" (light-intensifier goggles)":""}`);
  };
  const goggles=person=>wornVision(person).some(item=>visionFeatures(item.system.personalVision).goggles);
  if(inside) {
    for(const person of vehicleOccupants(inside.actor,inside,state))blind(person,flashExposure({distance:0,night:true,goggles:goggles(person)}),{inside:inside.actor.uuid});
  } else {
    const scale=scene.grid.size*15/scene.grid.distance,gaps=new Set(openings(scene,levels).map(gap=>gap.id));
    const solid=obstacles(scene,deps.tokenPose,null,levels).filter(segment=>!gaps.has(segment.id)),aboard=aboardUuids(scene,state);
    // Every command and phase-end path passes roadZones; only isolated resolver tests omit it.
    const clouds=deps.roadZones?sceneCloudVolumes(scene,scale,deps.roadZones,{state,kinds:["smoke","paint"]}):[];
    // The line runs from the blast, on the floor of the grenade's own level
    // (every grenade records its thrower's or launcher's level, when the counter
    // has one), to the eyes: 5 ft above their counter for a person on foot, half the vehicle's
    // height for people aboard one (#37).
    const lineOf=(token,pose,pedestrian)=>{
      if(grenadeFirstImpact(origin,pose,solid.filter(segment=>segment.id!==token.uuid))||pedestrian&&lowWallShields(scene,levels,origin,pose,token.actor.system))return "blocked";
      return clouds.length&&cloudLineDistance({...point,z:(grenade.elevation??levelFloor(scene,grenade.level))+feet},{x:pose.x,y:pose.y,z:lowestPoint(token)+firingHeight({pedestrian,vehicle:token.actor})},clouds)>1e-9?"blocked":"clear";
    };
    for(const token of scene.tokens.contents) {
      const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type)||!fieldReachesLevel(levels,levelOf(token)))continue;
      const shape=deps.tokenPose(token);
      if(actor.type==="driver") {
        if(actor.system.onFoot===false||aboard.has(actor.uuid)||seen.has(actor.uuid))continue;
        const distance=reachTo(token,zoneDistance(point,{pose:shape.pose,length:0.25,width:0.25}),{feet,ground:grenade.elevation??0});
        if(distance>2+1e-8)continue;
        seen.add(actor.uuid);
        // The holder has nothing between them and the flash.
        const line=grenade.heldBy===actor.uuid?"clear":actor.system.pedestrian?.cover==="safe"?"blocked":lineOf(token,shape.pose,true);
        blind(actor,flashExposure({distance,night:true,line,goggles:goggles(actor)}));
        continue;
      }
      const distance=reachTo(token,zoneDistance(point,{pose:shape.pose,length:shape.length,width:shape.width}),{feet,ground:grenade.elevation??0});
      if(distance>2+1e-8)continue;
      const people=[...cycleRiders(actor,token,state).map(person=>[person,{rider:actor.uuid}]),...vehicleOccupants(actor,token,state).map(person=>[person,{}])].filter(([person])=>!seen.has(person.uuid));
      if(!people.length)continue;
      const line=lineOf(token,shape.pose,false);
      for(const [person,extra] of people){if(seen.has(person.uuid))continue;seen.add(person.uuid);blind(person,flashExposure({distance,night:true,line,goggles:goggles(person)}),extra);}
    }
  }
  return {hits,report:`flash grenade${where}: ${reports.length?reports.join("; "):"no one blinded"}.`};
}
// A burning-oil field's distance from a point: to its dry cells when it has them.
function fieldDistance(point,zone) {
  const dry=zone.data?.dry;
  if(!Array.isArray(dry))return zoneDistance(point,zone);
  return Math.min(...dry.map(cell=>zoneDistance(point,{pose:{...counterPoint(zone.pose,cell.forward,cell.right),rotation:zone.pose.rotation},length:cell.length,width:cell.width})));
}
// The roll a foam grenade already recorded on a field it put out, so a
// detonation resolved again after a failed write keeps it.
// `fields` counts the fields that carry the record, for the report.
function recordedFoamRoll(scene,grenade) {
  let kept=null;
  for(const drawing of scene.drawings?.contents??scene.drawings??[]) {
    const foam=drawing.getFlag?.("ballistic-asphalt","hazard")?.foam;
    if(!foam||grenade.id==null||foam.grenade!==grenade.id)continue;
    kept??={total:foam.roll,dice:foam.dice??[foam.roll],fields:0};kept.fields++;
  }
  return kept;
}
/**
 * Foam (Classic pp. 33, 36; Sacha, 2026-12-24, Q5, "follow the book"). With a
 * fire within 1/2", one 1d6 for the grenade: on a 1 every burning vehicle and
 * every burning-oil field in the 1" square around the blast is put out. The
 * fires the system records are a vehicle's own, its tires' and burning-oil
 * fields. Separately, every vehicle within 1/2" with no solid object between
 * has its windows foamed: the paint penalty, the rest of this turn and three
 * more, not added to paint. Vehicle writes are queued hits (one marked update
 * each); a field is put out here in one update that records the grenade and
 * its roll. `inside`: the vehicle token it went off inside; only that
 * vehicle's fire can go out, and its windows are not foamed.
 */
async function foam(grenade,scene,state,deps,{inside=null}={}) {
  const cause="foam grenade",until=state.turn+FOAM_GRENADE.visibilityTurns,rolled=result=>`1d6 [${result.dice.join(", ")}] = ${result.total}`;
  if(inside) {
    const plan=foamGrenadeEffect({mode:"interior",distance:0,firePresent:inside.actor.system.burning===true});
    if(plan.status!=="needs-roll")return {hits:[],report:`foam grenade went off inside ${inside.actor.name}: no fire aboard, no effect.`};
    const result=await deps.roll("1d6"),out=foamGrenadeEffect({mode:"interior",distance:0,firePresent:true,roll:result.total}).extinguished;
    return {hits:out?[{actorUuid:inside.actor.uuid,foam:{extinguish:true},inside:inside.actor.uuid,cause}]:[],report:`foam grenade went off inside ${inside.actor.name}: ${rolled(result)}: ${out?"its fire is put out (queued)":"the fire keeps burning"}.`};
  }
  const point=grenade.position,origin=grenade.coverOrigin??point,levels=blastLevels(grenade.level),scale=scene.grid.size*15/scene.grid.distance,stamp=phaseStamp(state);
  const square={pose:{x:point.x,y:point.y,rotation:0},length:FOAM_GRENADE.areaSize,width:FOAM_GRENADE.areaSize};
  const segments=obstacles(scene,deps.tokenPose,null,levels);
  const vehicles=scene.tokens.contents.filter(token=>token.actor?.type==="vehicle"&&fieldReachesLevel(levels,levelOf(token))).map(token=>{
    const shape=deps.tokenPose(token);
    return {token,actor:token.actor,shape,distance:zoneDistance(point,{pose:shape.pose,length:shape.length,width:shape.width})};
  });
  const fields=(deps.roadZones?deps.roadZones(scene,scale,state):[]).filter(zone=>zone.data.kind==="burningOil"&&levelsMeet(levels,zone.levels));
  const burning=vehicles.filter(entry=>vehicleAlight(entry.actor.system));
  const near=FOAM_GRENADE.fireRadius+1e-8,kept=recordedFoamRoll(scene,grenade);
  const fireNear=burning.some(entry=>entry.distance<=near)||fields.some(zone=>fieldDistance(point,zone)<=near);
  const targets=new Map(),parts=[];
  if(kept||fireNear) {
    const result=kept??await deps.roll("1d6"),out=foamGrenadeEffect({mode:"area",distance:0,firePresent:true,roll:result.total}).extinguished;
    if(out) {
      // Fields this grenade put out before an earlier save failed are named again.
      const names=Array.from({length:kept?.fields??0},()=>"a burning-oil field (already put out)");
      for(const zone of fields) {
        // In the square, or exactly 1/2" away and touching its edge: a fire that allows the roll can always be put out.
        if(!zoneContact([square.pose],square.length-1e-8,square.width-1e-8,zone)&&fieldDistance(point,zone)>near)continue;
        // One update per field: the fire ends now, as a burnt-out fire does, and the field records this grenade's roll.
        const saved=await zone.drawing.update({fillColor:"#737b89","flags.ballistic-asphalt.hazard":{...zone.drawing.getFlag("ballistic-asphalt","hazard"),burnsOut:stamp,foam:{grenade:grenade.id,roll:result.total,dice:result.dice}}});
        if(saved===undefined)throw new Error("A burning-oil field's foam update was cancelled before it saved; the grenade remains pending.");
        names.push("a burning-oil field");
      }
      for(const entry of burning) {
        if(!zoneContact([entry.shape.pose],entry.shape.length-1e-8,entry.shape.width-1e-8,square)&&entry.distance>near)continue;
        targets.set(entry.actor.uuid,{actorUuid:entry.actor.uuid,foam:{extinguish:true},cause});names.push(entry.actor.name);
      }
      parts.push(`${rolled(result)}${kept?" (recorded)":""}: ${names.length?`put out ${names.join(", ")}`:"no fire in its 1-inch square"}`);
    } else parts.push(`${rolled(result)}: the fire keeps burning`);
  } else parts.push("no fire within 1/2 inch, no roll");
  const foamed=[];
  for(const entry of vehicles) {
    if(!foamGrenadeEffect({mode:"offensive",distance:Math.max(0,entry.distance-1e-8)}).painted)continue;
    if(grenadeFirstImpact(origin,entry.shape.pose,segments.filter(segment=>segment.id!==entry.token.uuid)))continue;
    const hit=targets.get(entry.actor.uuid)??{actorUuid:entry.actor.uuid,foam:{},cause};
    hit.foam.foamedUntil=until;targets.set(entry.actor.uuid,hit);foamed.push(entry.actor.name);
  }
  if(foamed.length)parts.push(`windows foamed (-2 to hit through turn ${until}): ${foamed.join(", ")}`);
  return {hits:[...targets.values()],report:`foam grenade: ${parts.join("; ")}.`};
}
// Inside the vehicle (Sacha, 2026-12-23): one 1d6 roll. Each occupant takes the
// payload's personal damage as a personal hit, so the vehicle's armor gives no
// protection and their own body armor and gear still do; for blast-damage
// payloads every interior component takes the full roll as one interior hit.
// Payloads with no blast damage do no damage there. No cloud or fire is placed.
// Payloads resolved as queued hits, with no cloud of their own.
const STATUS_BURSTS={concussion,flash,foam};
async function detonateInside(grenade,scene,state,deps) {
  const token=scene.tokens.contents.find(token=>token.actor?.uuid===grenade.insideVehicle),carrier=token?.actor;
  if(!carrier)return `${grenade.type} grenade went off inside a vehicle that is no longer on its scene; GM resolves its effects.`;
  const pose=deps.tokenPose(token).pose;grenade.position={x:pose.x,y:pose.y};
  if(STATUS_BURSTS[grenade.type]){const planned=await STATUS_BURSTS[grenade.type](grenade,scene,state,deps,{inside:token});state.pending.push(...planned.hits);return planned.report;}
  // Tear gas fills the vehicle (Sacha, 2026-12-25): everyone aboard rolls at this phase end and once a turn while it lasts.
  if(grenade.type==="irritant"){state.insideGas=gasInside(state.insideGas,carrier.uuid,state,{ruleset:grenadeRuleset(state)});return `irritant grenade went off inside ${carrier.name}: tear gas fills it for one minute; while it lasts, everyone aboard without a gas mask rolls once a turn. No cloud is placed outside.`;}
  if(!interiorBlastPayload(grenade.type))return `${grenade.type} grenade went off inside ${carrier.name}; it does no blast damage, so nothing is damaged; GM resolves any other effect inside (no automatic cloud).`;
  const damage=await deps.roll("1d6"),cause="grenade blast inside the vehicle",hits=[],reports=[];
  for(const person of vehicleOccupants(carrier,token,state)) {
    const amount=grenadeBlastDamage(grenade.type,damage.total,"person");
    hits.push({actorUuid:person.uuid,amount,dice:damage.dice,personalBurst:true,inside:carrier.uuid,cause});reports.push(`${person.name}: ${amount} personal damage queued, no vehicle armor`);
  }
  const interiorAmount=grenade.type==="fireBomb"?grenadeBlastDamage(grenade.type,damage.total,"vehicle"):damage.total;
  hits.push({actorUuid:carrier.uuid,interior:true,amount:interiorAmount,dice:damage.dice,...(GRENADE_BLASTS[grenade.type]?.engineTankFireModifier?{engineTankFireModifier:GRENADE_BLASTS[grenade.type].engineTankFireModifier}:{}),cause});reports.push(`${carrier.name}: ${interiorAmount} to every interior component queued`);
  state.pending.push(...hits);grenade.blastRoll=damage.total;
  const fire=(grenade.fireModifier??GRENADE_BLASTS[grenade.type].fireModifier)?"; GM resolves any fire":GRENADE_BLASTS[grenade.type]?.engineTankFireModifier?"; +4 fire modifier if engine or fuel tank is damaged":"";
  return `${grenadeLabel(grenade)} went off inside ${carrier.name}: 1d6 [${damage.dice.join(", ")}] = ${damage.total}; ${reports.join("; ")}${fire}.`;
}
async function detonate(grenade,scene,state,deps) {
  if(grenade.type==="inert")return "Inert practice device timer ended; no payload effect.";
  if(grenade.insideVehicle)return detonateInside(grenade,scene,state,deps);
  const scale=scene.grid.size*15/scene.grid.distance,point=grenade.position,profile=GRENADE_BLASTS[grenade.type],size=profile?.cloudSize??(grenade.type==="burningOil"?0.5:1);
  if(point.x<0||point.y<0||scene.width&&point.x*scale>scene.width||scene.height&&point.y*scale>scene.height)return `${grenadeLabel(grenade)} detonated outside the scene; GM resolves off-scene effects.`;
  if(STATUS_BURSTS[grenade.type]){const planned=await STATUS_BURSTS[grenade.type](grenade,scene,state,deps);state.pending.push(...planned.hits);return planned.report;}
  const planned=profile?await blast(grenade,scene,state,deps):null,report=planned?.report??"";
  const commit=()=>{if(planned){state.pending.push(...planned.hits);grenade.blastRoll=planned.roll;}};
  if(profile&&!profile.cloud){commit();return report;}
  const kind=profile?.cloud??grenade.type;
  // The field records its grenade. If the encounter save after an earlier detonation failed, the grenade is still pending and
  // goes off again: the field it already placed is kept, not placed a second time (#35).
  const placed=[...(scene.drawings?.contents??scene.drawings??[])].some(drawing=>grenade.id!=null&&drawing.getFlag?.("ballistic-asphalt","hazard")?.grenade===grenade.id);
  if(placed){commit();return `${report}${report?" ":""}${grenadeLabel(grenade)}: its ${size}-inch field was already placed.`;}
  const stamp=phaseStamp(state);
  const timing=profile?.immediateBurn?{sourceKind:kind,ignites:stamp,burnsOut:stamp+FIRE_BOMB_BURN_PHASES,expiresPhase:stamp+300+FIRE_BOMB_BURN_PHASES}:hazardTiming(kind,state);
  const created=await scene.createEmbeddedDocuments("Drawing",[{x:(point.x-size/2)*scale,y:(point.y-size/2)*scale,rotation:0,shape:{type:"r",width:size*scale,height:size*scale},fillType:1,fillColor:{smoke:"#737b89",paint:"#c9a34b",burningOil:"#292535",irritant:"#9aa86b"}[kind],fillAlpha:0.4,strokeWidth:2,...fieldLevelData(grenade.level),flags:{"ballistic-asphalt":{hazard:hazardState({kind,...timing,created:state.turn,grenade:grenade.id,by:grenadeSource(grenade)},state)}}}]);
  // A preCreate hook can veto creation and resolve with no document; treat that
  // as a failed write so nothing is queued and the grenade stays pending.
  if(!Array.isArray(created)||created.length!==1)throw new Error(`${grenadeLabel(grenade)} cloud was not created; ${planned?"no blast hits were queued and ":""}the grenade remains pending.`);
  commit();
  return `${report}${report?" ":""}${grenadeLabel(grenade)}: ${profile?.immediateBurn?`burning ${size}-inch square placed`:`${size}-inch field placed${grenade.type==="burningOil"?"; ignites next phase":""}`}.`;
}
// A held grenade goes off where its holder is when the timer runs out (Sacha,
// 2026-12-23): on foot, at their counter now; seated in a vehicle they boarded
// meanwhile, inside that vehicle, as a grenade dropped inside it. With no
// counter left on its scene, where they picked it up, and the GM is told.
function followHolder(grenade,scene,state,deps) {
  const holder=game.actors?.find?.(actor=>actor.uuid===grenade.heldBy)??scene.tokens.contents.find(token=>token.actor?.uuid===grenade.heldBy)?.actor;
  if(holder&&!representedOnFoot(holder.system,state.participants?.includes(holder.uuid))&&holder.system.seatedVehicle){grenade.insideVehicle=holder.system.seatedVehicle;return "";}
  const token=scene.tokens.contents.find(token=>token.actor?.uuid===grenade.heldBy);
  if(!token)return `${grenade.type} grenade: its holder has no counter on its scene; it goes off where it was picked up.`;
  const pose=deps.tokenPose(token).pose;grenade.position={x:pose.x,y:pose.y};delete grenade.coverOrigin;
  delete grenade.level;delete grenade.elevation;Object.assign(grenade,levelRecord(token));
  return "";
}
export async function detonateRadioGrenade(grenade,scene,state,deps) {
  const queued=state.pending.length;
  const report=await detonate(grenade,scene,state,deps);
  noteQueued(grenadeSource(grenade),state.pending.slice(queued));
  state.grenades=(state.grenades??[]).filter(entry=>entry.id!==grenade.id);
  state.grenadeHistory=[...(state.grenadeHistory??[]),{...grenade,completedAt:phaseStamp(state)}].slice(-50);
  return report;
}

export async function resolveGrenades(state,deps,{endPhase=false}={}) {
  const reports=[],completed=new Set(),salvoRolls=new Map();
  for(const entry of [...(state.grenadeHistory??[]),...(state.grenades??[])]) {
    if(entry?.salvoId&&Number.isInteger(entry.landingDice)&&Number.isFinite(entry.landingTotal)&&!salvoRolls.has(entry.salvoId)) {
      salvoRolls.set(entry.salvoId,{landingDice:entry.landingDice,landingTotal:entry.landingTotal});
    }
  }
  for(const grenade of state.grenades??[]) {
    const scene=game.scenes?.get(grenade.scene)??(canvas.scene?.id===grenade.scene?canvas.scene:null);
    if(!scene){reports.push("Grenade waiting for its recorded scene to become available.");continue;}
    const phaseStatus=grenadePhaseStatus(grenade,state,{endPhase,ruleset:grenadeRuleset(state)});
    // End of phase: movement is final, so record where the other counters stand
    // for the next share of this grenade's flight.
    if(endPhase&&grenade.status==="flying"&&!phaseStatus.shouldLand){const sampled=recordGrenadeFlightCounters(grenade.flightCounters,grenade,phaseStatus.now,vehicleCounters(scene,deps.tokenPose,grenade.vehicle??grenade.actor,blastLevels(grenade.level)));if(sampled.step!==null)grenade.flightCounters=sampled.snapshots;}
    // A blast already recorded on an obstacle (a retry after a failed save)
    // keeps the landing it burst at rather than rolling it again.
    const recovered=phaseStatus.shouldLand?recordedBlastPosition(scene,grenade):null;
    if(recovered){grenade.position=recovered.position;if(recovered.coverOrigin)grenade.coverOrigin=recovered.coverOrigin;else delete grenade.coverOrigin;grenade.status="landed";grenade.landingReport="landing restored from its recorded blast";reports.push(`${grenade.type} grenade: landing restored from its recorded blast; landed (${recovered.position.x.toFixed(3)}, ${recovered.position.y.toFixed(3)}).`);}
    else if(phaseStatus.shouldLand)reports.push(await land(grenade,scene,deps,salvoRolls));
    if(phaseStatus.shouldDetonate&&grenade.heldBy){const followed=followHolder(grenade,scene,state,deps);if(followed)reports.push(followed);}
    if(phaseStatus.shouldDetonate) {
      const queued=state.pending.length;
      reports.push(await detonate(grenade,scene,state,deps));noteQueued(grenadeSource(grenade),state.pending.slice(queued));completed.add(grenade.id);state.grenadeHistory=[...(state.grenadeHistory??[]),{...grenade,completedAt:phaseStamp(state)}].slice(-50);
    }
  }
  state.grenades=(state.grenades??[]).filter(grenade=>!completed.has(grenade.id));return reports;
}

export async function loadGrenadeLauncher(actor,payload,state,user,{designFor,recalculate,allowed}={}) {
  if(actor?.type!=="vehicle"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this vehicle to load its grenade launcher.");
  if(state.active)throw new Error("Load grenade launcher magazines between encounters.");
  const wreck=burnedWreckRefusal(actor.system,"reload");if(wreck)throw new Error(wreck);
  const weapon=actor.items.get(payload.itemId);
  if(weapon?.type!=="weapon"||weapon.system.kind!=="grenadeLauncher")throw new Error("Choose a vehicle grenade launcher.");
  if(weapon.system.durability.value<=0)throw new Error("The weapon is destroyed.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped launchers into individual records first.");
  const paid=payload.paid===true;
  if(!paid&&actor.system.initialized)throw new Error("Use paid grenade loading to restock an initialized vehicle.");
  const plan=loadGrenadeFeed(weapon.system,{magazineId:payload.magazineId??"",rounds:payload.rounds,mode:paid?"append":(payload.mode??"replace")});
  const publications=allowed??worldPublications();
  for(const token of plan.addedRounds) {
    const grade=parseGrenadeRound(token).grade;
    if(grade==="hv")requireAllowedSource("High-velocity grenades",HIGH_VELOCITY_GRENADE_SOURCE,publications);
    else if(grade==="agl")requireAllowedSource("Auto-grenade launcher rounds",AUTO_GRENADE_LAUNCHER_SOURCE,publications);
  }
  if(paid&&!plan.addedRounds.length)throw new Error("Specify at least one grenade round to purchase and load.");
  if(designFor) {
    const proposed=actor.items.contents.map(item=>{
      const copy=typeof item.toObject==="function"?item.toObject():{...item,system:{...item.system}};
      if(item.id===weapon.id)copy.system={...copy.system,ammunition:plan.ammunition,grenadeRounds:plan.grenadeRounds,magazines:plan.magazines};
      return copy;
    });
    const stats=designFor(proposed);
    if(stats.weight>stats.maxLoad)throw new Error(`Loading these grenades exceeds maximum chassis load (${stats.weight} lb > ${stats.maxLoad} lb).`);
    if((paid||actor.system.initialized)&&!stats.valid)throw new Error(stats.errors.join(" "));
  }
  const insufficient=`Loading these grenades requires $${plan.addedCost} from the vehicle's service funds.`;
  // Pay and record before loading, so an interruption leaves a paid load to
  // complete rather than free grenades.
  if(paid)await applyFundsTransaction(actor,{delta:-plan.addedCost,kind:"loadGrenadeLauncher",label:weapon.name,insufficient},{
    "system.service.log":[...(actor.system.service?.log??[]),{operation:"loadGrenadeLauncher",target:weapon.name,item:weapon.name,magazineId:plan.feedId,rounds:plan.addedRounds,cost:plan.addedCost,minutes:0,success:true}]
  });
  // The load is one update of the vehicle (the launcher is its Item), read back (#35). The payment above is already saved.
  const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
  const unloaded=await tryPerson(actor,{items:[itemPatch(weapon,{"system.ammunition":plan.ammunition,"system.grenadeRounds":plan.grenadeRounds,"system.magazines":plan.magazines})]},()=>same(weapon.system.ammunition,plan.ammunition)&&same(weapon.system.grenadeRounds,plan.grenadeRounds)&&same(weapon.system.magazines,plan.magazines));
  if(unloaded)throw paid?Object.assign(new Error(`${actor.name}, ${weapon.name}: $${plan.addedCost} was paid, but the grenades ${unloaded.replace("could not be saved","could not be loaded")}. Do not buy them again: the GM loads them or refunds the payment.`),{committed:true}):new Error(`${actor.name}, ${weapon.name}: the grenades ${unloaded.replace("could not be saved","could not be loaded")}; nothing changed.`);
  if(actor.system.initialized&&recalculate)await recalculate();
  return `${actor.name}, ${weapon.name}: ${plan.nextRounds.length} grenade${plan.nextRounds.length===1?"":"s"} recorded in load order [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:""}.`;
}

export async function fireGrenadeLauncher(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,crewActor,vehicleArc,requireWeaponMount,aimingBonus,recalculate,saveEncounter}) {
  if(actor?.type!=="vehicle"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this vehicle to fire its grenade launcher.");
  if(!state.active||!state.participants.includes(actor.uuid)||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase for an active vehicle.");
  if(actor.system.destroyed)throw new Error("The vehicle is destroyed.");
  const weapon=actor.items.get(payload.itemId),data=weapon?.system;
  if(weapon?.type!=="weapon"||data.kind!=="grenadeLauncher"||data.location==="cargo")throw new Error("Choose an installed vehicle grenade launcher.");
  if(data.onSidecar&&!actor.system.sidecar?.attached)throw new Error("A detached sidecar's weapons cannot fire.");
  if((data.quantity??1)!==1)throw new Error("Split grouped launchers into individual records before firing.");
  requireWeaponMount(actor.items.contents,data,actor.system,state);
  const gunner=crewActor(actor,payload.person,"driver");
  requirePintleGunner(actor,weapon,gunner,state);
  if(!gunner||barredPassenger(actor.system,gunner.id))throw new Error("Passengers cannot fire vehicle weapons.");
  if(barredSidecarRider(actor.system,gunner.id)&&!data.onSidecar)throw new Error("A sidecar passenger can only fire sidecar-mounted weapons.");
  // The gunner in a gunner's turret fires its weapons only, at +1 (Compendium 1990 p. 82).
  const turretRefusal=turretGunnerRefusal(actor.items.contents,actor.system.crew,gunner.id,weapon);if(turretRefusal)throw new Error(turretRefusal);
  const ruleset=grenadeRuleset(state);
  if(!controlsAvailable(gunner.system,{ruleset}))throw new Error("This crew member cannot operate weapon controls.");
  const local=localState(actor,state);
  if(local.specialAimBlocked&&actor.system.speed!==0)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
  if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
  const auto=isAutoGrenadeLauncher(data);
  const consumed=consumeGrenadeSalvo(data,{salvo:payload.salvo??1,rounds:payload.rounds??null,roundIndices:payload.roundIndices??null});
  spendShot({ammunition:consumed.rounds.length,count:consumed.rounds.length,lastFired:data.lastFired,crewLastFired:gunner.system.lastFired,turnKey:`${state.id}:${state.turn}`,durability:data.durability.value});
  await assertMovementComplete(state);
  // The launcher fires from its own side of the counter, as any weapon does (Classic p. 25).
  const source=await tokenFor(actor,payload.tokenUuid,user),shape=tokenPose(source),scene=source.parent,origin=firingPoint(shape,data.pintle?"sunroof":data.mount,mountLayout(actor.system.design.body));
  const target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})};
  if(scene.width&&target.x*shape.scale>scene.width||scene.height&&target.y*shape.scale>scene.height)throw new Error("Choose a target square within the scene.");
  const range=Math.hypot(target.x-origin.x,target.y-origin.y),maxRange=data.maxRange??1000;
  const flights=consumed.rounds.map(entry=>grenadeRoundFlight(entry.grade,range,{auto,maxRange,ruleset}));
  if(data.sponson&&climbedFeet(source)+firingHeight({mount:data.mount,vehicle:actor})>range*FEET_PER_INCH+1e-8)
    throw new Error("A side or rear turret cannot aim down by more than 45 degrees.");
  if(!vehicleArc(shape.pose,target,data.mount,actor.system.design.body,{sponson:data.sponson,pintle:data.pintle,onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??actor.system.design.sidecarSide??"right",blockedEnd:turretBlockedEnd(actor.items.contents,actor.system.design,data.mount)}))throw new Error(!data.onSidecar&&isTurretMount(data.mount)?turretBlockedMessage(actor.system.design):"The target is outside the weapon's firing arc.");
  const badFuse=payload.fuse!==undefined?consumed.rounds.find(entry=>entry.fuse!==payload.fuse):null;
  if(badFuse)throw new Error(`Round ${badFuse.token} uses a ${badFuse.fuse} fuse; load impact-fused rounds explicitly.`);
  const delay=finite(payload.delay??1,"Grenade delay",{min:isDeluxeRuleset(ruleset)?0:1,max:5,integer:true});
  const schedules=consumed.rounds.map((entry,index)=>grenadeSchedule(state,{delay,fuse:entry.fuse,placed:false,flightPhases:flights[index].flightPhases,ruleset}));
  for(let index=0;index<schedules.length;index++) {
    if(consumed.rounds[index].fuse==="timer"&&schedules[index].detonatesAt<schedules[index].landsAt) {
      throw new Error(`A ${delay}-second timer runs out before ${consumed.rounds[index].token} reaches a target ${Number(range.toFixed(1))} inches away (${flights[index].flightPhases} phases of flight); choose a longer timer, an impact fuse, or a closer target.`);
    }
  }
  // Issue #229: launched from the weapon's mount height (half the vehicle's height, or its roof from a turret; #37).
  const hotCrossed=groundTargetHotSmokeDistance({scene,scale:shape.scale,roadZones,state,token:source,origin,target,height:firingHeight({mount:data.mount,vehicle:actor})});
  const irBlocked=hotSmokeBlocksIr(hotCrossed);
  // The vehicle's infrared sight and radar help its launcher as they do its other weapons (Compendium 1990 pp. 89-90; Catalog from Hell p. 38).
  const sensors=vehicleSensors(actor.items.contents,{jamming:radarDown(actor,state)}),vision=personalVision(gunner,{night:state.nightCombat,irBlocked});vision.night=sensedNight(vision.night,sensors,{irBlocked});
  const lit=grenadeSearchlight(state,{scene,point:target,night:vision.night,firerVehicleUuid:actor.uuid,tokenPose,firer:gunner});lit.night=radarSight(lit.night,sensors);
  const computer=aimingBonus({items:operationalItems(actor),crew:actor.system.crew,personId:gunner.id,weapon,legacy:gunner.system.computer??0});
  const modifiers={
    range:range<1?4:-Math.floor(range/4),
    skill:vehicleGunnery(gunner.system),
    computer,
    ...vehicleFirePenalties(local,ruleset),
    visibility:sightPenalty(gunner.system,lit.blinded,{ruleset})+lit.night+vision.paint+groundTargetCloudPenalty({scene,scale:shape.scale,roadZones,state,token:source,origin,target,height:firingHeight({mount:data.mount,vehicle:actor}),ruleset}),
    // A vehicle weapon: airborne -2.
    other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30})+(local.firePenalty??0)+guidanceModifier(actor.system)+airborneFireModifier(local)+paintPenalty(local,state.turn)
  };
  const surface=firingSurface(actor,source,{state,tokenPose,roadZones});
  if(surface)modifiers.surface=surface;
  const turretSeat=turretGunnerBonus(actor.items.contents,actor.system.crew,gunner.id,weapon);if(turretSeat)modifiers.gunnerTurret=turretSeat;
  const salvoId=consumed.rounds.length>1?`${state.id}:${weapon.uuid}:${state.turn}:${state.phase}:${foundry.utils.randomID()}`:null;
  const launched=consumed.rounds.map((entry,index)=>{
    const schedule=schedules[index];
    return {
      id:`${state.id}:${weapon.uuid}:${state.turn}:${state.phase}:${foundry.utils.randomID()}`,
      actor:actor.uuid,gunner:gunner.uuid,
      scene:scene.id,
      ...levelRecord(source),
      type:entry.round,
      grade:entry.grade,
      required:data.toHit,
      fuse:entry.fuse,
      ...(salvoId?{salvoId}:{}),
      origin,
      target,
      placed:false,
      modifiers,
      ...schedule,
      status:"flying"
    };
  });
  // As for ordinary fire (#35): the crew member's action first, then the launcher's round and stamp in one update of the vehicle, read back.
  const key=`${state.id}:${state.turn}`;
  try{await recordCrewAction(gunner,state);}catch(error){throw amendError(error,text=>`${text.replace(/\.$/,"")}; nothing was launched.`);}
  const unspent=await tryPerson(actor,{items:[itemPatch(weapon,{"system.ammunition":consumed.ammunition,"system.grenadeRounds":consumed.grenadeRounds,"system.magazines":consumed.magazines,"system.selectedMagazine":consumed.selectedMagazine,"system.lastFired":key,...blownPatch(weapon.system)})]},
    ()=>weapon.system.lastFired===key&&JSON.stringify(weapon.system.ammunition??null)===JSON.stringify(consumed.ammunition??null));
  if(unspent)throw Object.assign(new Error(`${actor.name}, ${weapon.name}: the launch ${unspent}. Nothing was launched; this firing action is used.`),{committed:true});
  if(actor.system.initialized&&recalculate)await recalculate();
  state.grenades=[...(state.grenades??[]),...launched];
  const count=launched.length;
  await saveFlight(()=>saveEncounter(state),`${actor.name}, ${weapon.name}`,count===1?`a ${consumed.round} grenade was launched`:`a ${count}-grenade salvo was launched`);
  if(count===1&&!auto) {
    const fuse=consumed.fuse;
    return `${actor.name}, ${weapon.name}: launched ${consumed.round} grenade${grenadeLightNote(lit)} (to hit ${data.toHit}, landing in ${phaseWord(flights[0].flightPhases)} phase${flights[0].flightPhases===1?"":"s"}; ${fuse==="impact"?"impact fuse":`${delay}-second timer`}).`;
  }
  const phaseLabel=phases=>`${phases} phase${phases===1?"":"s"}`;
  const parts=consumed.rounds.map((entry,index)=>`${entry.token} (landing in ${phaseLabel(flights[index].flightPhases)}; ${entry.fuse==="impact"?"impact fuse":`${delay}-second timer`})`);
  return `${actor.name}, ${weapon.name}: launched ${count===1?parts[0]:`${count}-grenade salvo [${parts.join(", ")}]`} (to hit ${data.toHit}${count>1?", shared to-hit roll with separate scatter":""})${grenadeLightNote(lit)}.`;
}
