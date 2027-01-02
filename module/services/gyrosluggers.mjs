// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 47-48: gyrosluggers (GS1/GS2),
// seven rocket shell types, and under-rifle launchers (URGL/URGS).
import {
  GYROSLUGGER_KIND,GYRO_RELOAD_KIND,GYRO_MAX_RANGE,GYRO_BURST_RADIUS,GYRO_CLOUD_SIZE,
  gyrosluggerItem,underRifleItem,underRifleHostEligible,
  gyroShellSpec,gyroLoadedRounds,planGyroLoad,gyroSpareShell,planGyroReload,
  attachedUnderRifle,allowsPairedGyroUrgs,gyroFlareDamage
} from "../rules/gyrosluggers.mjs";
import {attackModifiers,attackResult,cloudSteps,counterTargetSpeed} from "../rules/combat.mjs";
import {personalLoad,personalGunnery,personalDamage} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {controlsAvailable,conscious,sightPenalty} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {representedOnFoot,resting,pedestrianSpeed,pedestrianTarget,rubbleBraced} from "../rules/pedestrians.mjs";
import {personalFiringVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {foldingStockToHitModifier} from "../rules/folding-stock.mjs";
import {laserScopeModifier} from "../rules/laser-scope.mjs";
import {riotShieldFirePenalty,hitFromFront} from "../rules/riot-shield.mjs";
import {flareRecord,flareCenter,FLARE_RADIUS} from "../rules/flares.mjs";
import {coatFor} from "../rules/field-guns.mjs";
import {hazardState,hazardTiming,phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {inArc,arcFacing,targetBearing} from "../rules/geometry.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {fieldLevelData,blastLevels} from "../rules/field-levels.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {heliRetractedWheelRefusal} from "./helicopters.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {counterLayout,isLongBody,longAim} from "../rules/armor-locations.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch,addPersonItem} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {sceneCloudVolumes,sceneHotSmokeVolumes,groundTargetHotSmokeDistance} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {lowestPoint,climbedFeet} from "./climb-height.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {grenadeSearchlight} from "./searchlights.mjs";
import {gmNotice} from "./gm-notice.mjs";
import {noteQueued} from "./fight-record.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";

const ID="ballistic-asphalt";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

// Attach or detach an under-rifle weapon (URGL/URGS) to a rifle or gyroslugger between encounters (p. 48 note d).
export async function attachUnderRifle(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to attach an under-rifle weapon.");
  if(state.active)throw new Error("Attach or detach under-rifle weapons between encounters.");
  const ur=actor.items.get(payload.itemId);
  if(!underRifleItem(ur)||ur.system.storedIn||(ur.system.quantity??1)!==1)throw new Error("Choose an available unstored individual under-rifle weapon.");
  const hostId=String(payload.hostId??"");
  if(!hostId) {
    if(!ur.system.attachedTo)throw new Error("This under-rifle weapon is already detached.");
    await savePerson(actor,{items:[itemPatch(ur,{"system.attachedTo":""})]},()=>!ur.system.attachedTo,`detaching ${ur.name}`);
    return `${actor.name}: detached ${ur.name}.`;
  }
  const host=actor.items.get(hostId);
  if(!host||!underRifleHostEligible(host)||host.id===ur.id||(host.system.quantity??1)!==1)throw new Error("Attach an under-rifle weapon to an available rifle or rocket-shell pistol.");
  if(actor.items.some(entry=>entry.id!==ur.id&&underRifleItem(entry)&&entry.system.attachedTo===host.id))throw new Error("A rifle or rocket-shell pistol may carry at most one under-rifle weapon.");
  const proposed=actor.items.contents.map(entry=>entry.id===ur.id?{id:entry.id,name:entry.name,type:entry.type,system:{...entry.system,attachedTo:host.id}}:entry);
  attachedUnderRifle(proposed.find(entry=>entry.id===ur.id),proposed);
  await savePerson(actor,{items:[itemPatch(ur,{"system.attachedTo":host.id})]},()=>ur.system.attachedTo===host.id,`attaching ${ur.name} to ${host.name}`);
  return `${actor.name}: attached ${ur.name} to ${host.name} (+${ur.system.ge} GE added to host weapon).`;
}

// Add or purchase a spare 1/2-GE gyroslugger shell between encounters (p. 48 note c).
export async function gyroShellEquipment(actor,action,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to manage rocket shells.");
  if(state.active)throw new Error("Change spare rocket shells between encounters.");
  const shell=requireAllowedPreset(gyroSpareShell(payload.shellType),worldPublications());
  assertCarriedLoadLegal(actor,[...actor.items.contents,shell],{mode:"addition",geError:limit=>`This spare shell exceeds the ${limit}-GE carrying limit.`});
  if(action==="buyGyroShell")await chargeCampaign(actor,{cost:shell.system.cost,kind:"personalPurchase",name:shell.name,insufficient:`Insufficient campaign funds; ${shell.name} costs $${shell.system.cost}.`});
  await addPersonItem(actor,shell,action==="buyGyroShell"?shell.system.cost:0);
  return `${actor.name}: ${shell.name} added${action==="buyGyroShell"?` for $${shell.system.cost}`:" during setup"}.`;
}

// Load gyroslugger or URGS shells between encounters (setup replace or paid append).
export async function loadGyroslugger(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to load a rocket-shell weapon.");
  if(state.active)throw new Error("Load rocket shells directly between encounters; during an encounter, reload from carried spare shells.");
  const weapon=actor.items.get(payload.itemId);
  if(!gyrosluggerItem(weapon)||weapon.system.storedIn||(weapon.system.durability?.value??0)<=0||(weapon.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored individual rocket-shell weapon.");
  }
  const paid=payload.paid===true;
  const plan=planGyroLoad(weapon.system,{shells:payload.shells??[],paid,mode:paid?"append":(payload.mode??"replace")});
  if(paid)await chargeCampaign(actor,{cost:plan.addedCost,kind:"personalAmmunition",name:weapon.name,insufficient:`Insufficient campaign funds; shells cost $${plan.addedCost}.`});
  const unsaved=await tryPerson(
    actor,
    {items:[itemPatch(weapon,{"system.ammunition":plan.ammunition,"system.rounds":plan.nextRounds})]},
    ()=>weapon.system.ammunition.value===plan.ammunition.value&&JSON.stringify(weapon.system.rounds)===JSON.stringify(plan.nextRounds)
  );
  if(unsaved)throw paid
    ?Object.assign(new Error(`${actor.name}, ${weapon.name}: $${plan.addedCost} was charged, but the shells ${unsaved.replace("could not be saved","could not be loaded")}. Do not buy them again: the GM loads them or refunds the charge.`),{committed:true})
    :new Error(`${actor.name}, ${weapon.name}: the shells ${unsaved.replace("could not be saved","could not be loaded")}; nothing changed.`);
  return `${actor.name}, ${weapon.name}: ${plan.nextRounds.length} shell${plan.nextRounds.length===1?"":"s"} loaded [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:""}.`;
}

// Break-open reload during an encounter (1 second / 5 phases per shell inserted) or immediate between encounters (p. 48 note c).
export async function reloadGyroslugger(actor,payload,state,user,{assertMovementComplete}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to reload a rocket-shell weapon.");
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const weapon=actor.items.get(payload.itemId);
  const shellIds=Array.isArray(payload.shellIds)?payload.shellIds:payload.shellId?[payload.shellId]:[];
  const spares=shellIds.map(id=>actor.items.get(id));
  const plan=planGyroReload(weapon,spares,{ruleset});
  if(!state.active) {
    await savePerson(actor,{items:[itemPatch(weapon,{"system.ammunition.value":plan.nextRounds.length,"system.rounds":plan.nextRounds})]},()=>weapon.system.ammunition.value===plan.nextRounds.length,`reloading ${weapon.name}`);
    const gone=await confirmedWrite(()=>actor.deleteEmbeddedDocuments("Item",plan.shellIds),()=>plan.shellIds.every(id=>!actor.items.get(id)));
    const note=gone.saved?"":" (spare shell record could not be removed; GM deletes it by hand)";
    return `${actor.name}: reloaded ${weapon.name} with [${plan.inserted.join(", ")}] (${plan.phases/perTurn} s recorded between encounters).${note}`;
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("Choose a conscious character.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state)) {
    throw new Error("Finish the pending action, standing or rest before reloading.");
  }
  const key=personalTurnKey(state);
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  if(foot?!state.participants.includes(actor.uuid):personalFiringVehicles(actor,state,game.actors).length!==1) {
    throw new Error("Include this character or their occupied vehicle in the encounter.");
  }
  await assertMovementComplete(state);
  const at=phaseStamp(state)+plan.phases,before=beforeOperation([actor]);
  const operation={kind:GYRO_RELOAD_KIND,owner:actor.uuid,encounter:state.id,weapon:weapon.id,shellIds:plan.shellIds,at};
  await savePerson(
    actor,
    {"system.personalOperation":replace(operation),"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{})},
    ()=>actor.system.personalOperation?.kind===GYRO_RELOAD_KIND&&actor.system.personalOperation.at===at&&actor.system.lastFired===key,
    `starting rocket-shell reload of ${weapon.name}`
  );
  await holdOperation(before,operation,state);
  return `${actor.name}: breaking open ${weapon.name} to insert ${plan.inserted.length} shell${plan.inserted.length===1?"":"s"}; completes in ${plan.phases} phases.`;
}

export async function finishGyroReload(actor,operation) {
  let report,plan=null,weapon=null;
  try {
    if(!conscious(actor.system))throw new Error("the reloader is incapacitated");
    weapon=actor.items.get(operation.weapon);
    const spares=(operation.shellIds??[]).map(id=>actor.items.get(id));
    plan=planGyroReload(weapon,spares);
    report=`${actor.name}: reloaded ${weapon.name} with [${plan.inserted.join(", ")}] (${plan.nextRounds.length} / ${weapon.system.ammunition.max} shells).`;
  } catch(error) {
    report=`${actor.name}: rocket-shell reload cancelled; ${error.message}.`;
  }
  const unsaved=await tryPerson(
    actor,
    {"system.personalOperation":replace({}),...(plan?{items:[itemPatch(weapon,{"system.ammunition.value":plan.nextRounds.length,"system.rounds":plan.nextRounds})]}:{})},
    ()=>!actor.system.personalOperation?.encounter&&(!plan||weapon.system.ammunition.value===plan.nextRounds.length)
  );
  if(unsaved)return {pending:`${actor.name}: the end of the rocket-shell reload ${unsaved}; it stays pending and is tried again at the next phase end.`};
  if(plan) {
    const gone=await confirmedWrite(()=>actor.deleteEmbeddedDocuments("Item",plan.shellIds),()=>plan.shellIds.every(id=>!actor.items.get(id)));
    if(!gone.saved)report+=` (spare shell record could not be removed; GM deletes it by hand)`;
  }
  return report;
}

async function placeGyroCloud(scene,point,kind,level,state,scale) {
  const ruleset=activeRuleset(state),size=GYRO_CLOUD_SIZE*scale;
  const created=await scene.createEmbeddedDocuments("Drawing",[{
    x:point.x*scale-size/2,
    y:point.y*scale-size/2,
    rotation:0,
    shape:{type:"r",width:size,height:size},
    fillType:1,
    fillColor:kind==="smoke"?"#737b89":"#c9a34b",
    fillAlpha:0.4,
    strokeWidth:2,
    ...fieldLevelData(level),
    flags:{[ID]:{hazard:hazardState({kind,...hazardTiming(kind,state,"",{ruleset}),created:state.turn},state,{ruleset})}}
  }]);
  return Boolean(Array.isArray(created)&&created.length===1);
}

// Fire a gyroslugger (GS1/GS2) or under-rifle gyroslugger (URGS) with all 7 shell types (Compendium pp. 47-48).
export async function fireGyroslugger(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter,burstHits}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fire a rocket-shell weapon.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before firing.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||ped.standingUntil>phaseStamp(state)||resting(ped))throw new Error("Finish boarding, standing or resting before firing.");
  assertCarriedLoadLegal(actor,actor.items.contents,{geError:limit=>`Reduce this loadout to ${limit} GE before firing.`});

  const weapon=actor.items.get(payload.itemId),data=weapon?.system;
  if(!gyrosluggerItem(weapon)||data.storedIn||(data.durability?.value??0)<=0||(data.quantity??1)!==1) {
    throw new Error("Choose an available unstored individual rocket-shell weapon.");
  }
  if(underRifleItem(weapon)&&!attachedUnderRifle(weapon,actor.items.contents)) {
    throw new Error("Attach this under-rifle weapon to a rifle or rocket-shell pistol first.");
  }
  const {rounds}=gyroLoadedRounds(data);
  if(!rounds.length)throw new Error("This rocket-shell weapon is empty.");
  const key=personalTurnKey(state);
  if(data.lastFired===key)throw new Error("This weapon has already fired this turn.");
  // Compendium p. 48 note d: rifle + UR cannot both fire in one turn; exception: GS + attached URGS may both fire!
  if(actor.system.lastFired===key&&!allowsPairedGyroUrgs(weapon,actor.items.contents,key)) {
    throw new Error("This character has already used this turn's firing action.");
  }

  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  let carrier=null,role="",local={};
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot fire.");
  } else {
    const vehicles=personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before firing a hand weapon from it.");
    carrier=vehicles[0];
    if(carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
    role=carrier.system.crew.find(member=>member.actorId===actor.id)?.role??"sidecarPassenger";
    local=localState(carrier,state)??{};
    if(local.specialAimBlocked&&carrier.system.speed!==0)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
    if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
  }

  const shellKey=rounds[0],shell=gyroShellSpec(shellKey),remaining=rounds.slice(1);
  if(payload.mode==="light"&&!shell.flare)throw new Error("The next loaded shell is not a flare.");
  if(payload.ground===true&&!shell.cloud)throw new Error("The next loaded shell is not smoke or paint.");
  await assertMovementComplete(state);
  const source=await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user);
  const scene=source.parent,sourceShape=tokenPose(source),origin=sourceShape.pose,scale=sourceShape.scale;
  const firingSide=carrier?choice(payload.firingSide||"left",["left","right"],"firing side"):"";

  // 1. Flare shell fired for illumination (no target roll, lights 20" around a point within 15").
  if(shell.flare&&payload.mode==="light") {
    const point={x:finite(payload.x,"Flare X",{min:0}),y:finite(payload.y,"Flare Y",{min:0})};
    if(scene.width&&point.x*scale>scene.width||scene.height&&point.y*scale>scene.height)throw new Error("Choose a point within the scene.");
    flareCenter(origin,point);
    if(carrier&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")&&!inArc(origin,point,firingSide,counterDimensions(carrier.system.design.body)))throw new Error("Fire through the selected vehicle side arc.");
    if(wallBlocksSight(wallsAt(source),{x:origin.x*scale,y:origin.y*scale},{x:point.x*scale,y:point.y*scale}))throw new Error("A wall blocks the line of fire.");
    await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(weapon,{"system.ammunition.value":remaining.length,"system.rounds":remaining,"system.lastFired":key,"system.lastTarget":"","system.sustained":0})]},()=>weapon.system.lastFired===key&&weapon.system.ammunition.value===remaining.length,`firing ${weapon.name}`);
    const diameter=FLARE_RADIUS*2*scale;
    const created=await scene.createEmbeddedDocuments("Drawing",[{x:point.x*scale-diameter/2,y:point.y*scale-diameter/2,rotation:0,shape:{type:"e",width:diameter,height:diameter},fillType:1,fillColor:"#f5e7a1",fillAlpha:0.1,strokeWidth:2,strokeColor:"#f5e7a1",...fieldLevelData(levelOf(source)),flags:{[ID]:{flare:flareRecord(point,state,{ruleset})}}}]);
    const placed=Boolean(Array.isArray(created)&&created.length===1);
    return `${actor.name}, ${weapon.name}: flare shell fired for light at (${point.x}, ${point.y}); ${placed?`lights ${FLARE_RADIUS}" radius for five turns`:"marker could not be placed"}.`;
  }

  // 2. Smoke or paint shell fired at a preset distance / ground point (p. 48 note c).
  if(shell.cloud&&payload.ground===true) {
    const point={x:finite(payload.x,"Cloud target X",{min:0}),y:finite(payload.y,"Cloud target Y",{min:0})};
    if(scene.width&&point.x*scale>scene.width||scene.height&&point.y*scale>scene.height)throw new Error("Choose a point within the scene.");
    const distance=Math.hypot(point.x-origin.x,point.y-origin.y);
    if(distance>GYRO_MAX_RANGE+1e-8)throw new Error(`Hand weapons have a maximum range of ${GYRO_MAX_RANGE} inches.`);
    if(carrier&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")&&!inArc(origin,point,firingSide,counterDimensions(carrier.system.design.body)))throw new Error("Fire through the selected vehicle side arc.");
    if(wallBlocksSight(wallsAt(source),{x:origin.x*scale,y:origin.y*scale},{x:point.x*scale,y:point.y*scale}))throw new Error("A wall blocks the line of fire.");
    const preset=payload.preset===true&&shell.cloud==="smoke";
    let hit=true,rollText="preset distance burst";
    if(!preset) {
      const hotCrossed=roadZones?groundTargetHotSmokeDistance({scene,scale,roadZones,state,token:source,origin,target:point,climbed:climbedFeet(source),height:firingHeight({pedestrian:!carrier,vehicle:carrier})}):0;
      const vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)});
      const lit=grenadeSearchlight(state,{scene,point,night:vision.night,firerVehicleUuid:carrier?.uuid,tokenPose,firer:actor});
      const modifiers=attackModifiers({
        range:distance,firerSpeed:carrier?Math.abs(carrier.system.speed):pedestrianSpeed(actor.system,state,{ruleset}),targetSpeed:0,effectiveSpeed:0,
        skill:personalGunnery(actor.system,{ruleset}),maneuver:local.maneuver??0,hazard:hazardInPhase(local),sustained:0,target:"body",
        visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint,
        other:finite(payload.modifier??0,"Additional modifier",{min:-30,max:30})+foldingStockToHitModifier(weapon)+laserScopeModifier(weapon)+riotShieldFirePenalty(actor,{onFoot:foot})+(carrier&&carrier.system.speed?(role==="driver"?-3:-1):0)+(local.firePenalty??0),
        ruleset
      });
      const res=attackResult({dice:(await roll("2d6")).total,toHit:data.toHit,modifiers,range:distance,maxRange:GYRO_MAX_RANGE});
      hit=res.hit;rollText=`2d6 ${res.dice}, total ${res.total} vs ${res.required}: ${res.hit?"hit":"miss"}`;
    }
    await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(weapon,{"system.ammunition.value":remaining.length,"system.rounds":remaining,"system.lastFired":key,"system.lastTarget":"","system.sustained":0})]},()=>weapon.system.lastFired===key&&weapon.system.ammunition.value===remaining.length,`firing ${weapon.name}`);
    const placed=hit?await placeGyroCloud(scene,point,shell.cloud,levelOf(source),state,scale):false;
    return `${actor.name}, ${weapon.name} (${shell.label} shell): ${rollText}; ${hit?(placed?`1" x 1" ${shell.cloud} cloud placed at (${point.x}, ${point.y})`:"cloud could not be placed"):"no cloud placed"}.`;
  }

  // 3. Direct fire at a vehicle or pedestrian token.
  const target=scene.tokens.contents.find(t=>t.uuid===payload.targetUuid);
  if(!target?.actor||!["vehicle","driver"].includes(target.actor.type)||target.actor.uuid===actor.uuid)throw new Error("Choose a valid target token in the current scene.");
  const person=target.actor.type==="driver";
  if(person&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))throw new Error("Target an on-foot encounter participant.");
  const targetShape=tokenPose(target),impact=targetShape.pose;
  const distance=Math.hypot(impact.x-origin.x,impact.y-origin.y);
  if(distance>GYRO_MAX_RANGE+1e-8)throw new Error(`Hand weapons have a maximum range of ${GYRO_MAX_RANGE} inches.`);
  if(carrier&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")&&!inArc(origin,impact,firingSide,counterDimensions(carrier.system.design.body)))throw new Error("Fire through the selected vehicle side arc.");
  if(wallBlocksSight(wallsAt(source),{x:origin.x*scale,y:origin.y*scale},{x:impact.x*scale,y:impact.y*scale}))throw new Error("A wall blocks the line of fire.");

  const clouds=roadZones?sceneCloudVolumes(scene,scale,roadZones,{state,kinds:["smoke","paint","irritant"]}):[];
  const hotClouds=roadZones?sceneHotSmokeVolumes(scene,scale,roadZones,{state}):[];
  const from3={...origin,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier})},to3={...impact,z:lowestPoint(target)+targetHeight({pedestrian:person,vehicle:target.actor})};
  const crossed=cloudLineDistance(from3,to3,clouds);
  const hotCrossed=cloudLineDistance(from3,to3,hotClouds);
  const posture=person?pedestrianTarget(target.actor.system,pedestrianPosture(target,{tokenPose})):{blocked:false,modifier:0};
  if(posture.blocked)throw new Error("Target pedestrian is behind complete solid cover.");
  const speed=carrier?Math.abs(carrier.system.speed):pedestrianSpeed(actor.system,state,{ruleset});
  const targetSpeed=person?pedestrianSpeed(target.actor.system,state,{ruleset}):Math.abs(target.actor.system.speed);
  const targetDims=person?undefined:counterDimensions(target.actor.system.design.body);
  const firerArc=arcFacing(impact,origin,targetDims);
  const autoSide=person?"front":firerArc;
  const relative = counterTargetSpeed(sourceShape, targetShape, speed, targetSpeed, {ruleset});
  const part=person?"pedestrian":choice(payload.targetType||"body",["body","tire"],"target part");
  const long=!person&&isLongBody(target.actor.system.design.body)?longAim(impact,origin,counterLayout(target.actor.system.design.body,targetShape.length,targetShape.width,target.actor.system.design.bed),payload.side||undefined):null;
  const side=person?"front":long?long.side:choice(payload.side||autoSide,["front","rear","left","right"],"target facing");
  const sideBearing={front:0,right:90,rear:180,left:270}[side];
  if(!person&&(long?!long.visible:Math.abs(((targetBearing(impact,origin)-sideBearing+540)%360)-180)>90))throw new Error("The requested armor facing is hidden.");
  if(part==="tire"){const gearRefusal=heliRetractedWheelRefusal(target.actor);if(gearRefusal)throw new Error(gearRefusal);}
  const tire=part==="tire"?finite(payload.tire??0,"Tire index",{min:0,max:target.actor.system.tires.length-1,integer:true}):undefined;
  const vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)});
  const lit=grenadeSearchlight(state,{scene,point:impact,night:vision.night,firerVehicleUuid:carrier?.uuid,tokenPose,firer:actor});
  const braced=foot?rubbleBraced(actor.system,pedestrianPosture(source,{tokenPose})):0;
  const sustained=data.lastFired===`${state.id}:${state.turn-1}`&&data.lastTarget===target.uuid?Math.min(2,data.sustained??0):0;
  const sizeMod=person?0:targetSizeModifier({body:target.actor.system.design.body,firerArc:autoSide,side,targetType:part,ruleset});
  const height=shotHeightModifier(source,target,{range:distance,handWeapon:true});
  const oblique=!person?(long?long.modifier:inArc(impact,origin,side,targetDims)?0:-2):0;
  const fromFront=person&&hitFromFront(impact,origin);
  const modifiers=attackModifiers({
    range:distance,firerSpeed:speed,targetSpeed,effectiveSpeed:relative,
    skill:personalGunnery(actor.system,{ruleset}),maneuver:local.maneuver??0,hazard:hazardInPhase(local),sustained,
    target:person?"pedestrian":part,size:sizeMod,
    visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint-cloudSteps(crossed),
    other:finite(payload.modifier??0,"Additional modifier",{min:-30,max:30})+posture.modifier+braced+height+oblique+foldingStockToHitModifier(weapon)+laserScopeModifier(weapon)+riotShieldFirePenalty(actor,{onFoot:foot})+(carrier&&speed?(role==="driver"?-3:-1):0)+(local.firePenalty??0),
    ruleset
  });

  const automaticHit=!person&&distance<1&&targetSpeed===0;
  const result=automaticHit?{hit:true}:attackResult({dice:(await roll("2d6")).total,toHit:data.toHit,modifiers,range:distance,maxRange:GYRO_MAX_RANGE});
  const hits=[],notes=[];
  let directCloud=null;

  if(result.hit) {
    if(shell.cloud) {
      directCloud={kind:shell.cloud,level:levelOf(target)};
      if(shell.paintVehicle&&!person) {
        const coat=coatFor("paint",side,state.turn);
        if(coat){hits.push({actorUuid:target.actor.uuid,amount:0,coat:{...coat,field:"paint"},cause:"paint rocket shell"});notes.push(`coated ${target.actor.name} with paint through turn ${coat.until}`);}
      }
    } else {
      const rolled=await roll(shell.damage);
      const raw=shell.halfDie?gyroFlareDamage(rolled.total):rolled.total;
      const amount=personalDamage(raw,{target:person?"pedestrian":part==="tire"?"tire":"vehicle",vehicleEffect:"full",pointBlankStationary:automaticHit,ruleset});
      const travelHeading=person?0:travelHeadingOf(target,target.actor.system.speed);
      hits.push({
        actorUuid:target.actor.uuid,weapon:true,side,...(fromFront?{fromFront:true}:{}),tire,wheelDamage:tire!==undefined,
        amount,dice:rolled.dice,burst:Boolean(shell.burst),
        ...(shell.metalLossFrom?{metalLossFrom:shell.metalLossFrom}:{}),
        ...(shell.fireModifier?{fireModifier:shell.fireModifier,burnDuration:shell.burnDuration}:{}),
        vehicleEffect:"full",travelHeading,cause:`${shell.label.toLowerCase()} rocket shell`
      });
      notes.push(`${shell.halfDie?"1/2d6":shell.damage} [${rolled.dice.join(", ")}] = ${raw}; ${amount} damage queued`);
      if(shell.burst&&burstHits) {
        const burst=await burstHits(scene,impact,GYRO_BURST_RADIUS,state,{levels:blastLevels(levelOf(target)),ignoreOriginVehicle:!person});
        const extraHits=burst.hits.filter(h=>h.actorUuid!==target.actor.uuid);
        if(extraHits.length)hits.push(...extraHits);
        if(burst.reports.length)notes.push(`burst: ${burst.reports.join("; ")}`);
      }
    }
  }

  await savePerson(
    actor,
    {"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(weapon,{"system.ammunition.value":remaining.length,"system.rounds":remaining,"system.lastFired":key,"system.lastTarget":target.uuid,"system.sustained":Math.min(2,sustained+1)})]},
    ()=>weapon.system.lastFired===key&&weapon.system.ammunition.value===remaining.length,
    `firing ${weapon.name}`
  );
  if(directCloud) {
    const placed=await placeGyroCloud(scene,impact,directCloud.kind,directCloud.level,state,scale);
    notes.unshift(placed?`1" x 1" ${directCloud.kind} cloud placed`:"cloud could not be placed");
  }
  if(hits.length) {
    const queued=state.pending.length;
    state.pending.push(...hits);
    noteQueued({person:actor.uuid,skill:"handgunner",hand:true},state.pending.slice(queued));
    await saveEncounter(state);
  }
  const rollText=automaticHit?"automatic point-blank hit":`2d6 ${result.dice}, total ${result.total} vs ${result.required}: ${result.hit?"hit":"miss"}`;
  return `${actor.name}, ${weapon.name} (${shell.label} shell) → ${target.name??target.actor.name}: ${rollText}; ${notes.length?notes.join("; "):"no effect"}.`;
}
