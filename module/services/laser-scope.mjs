// SPDX-License-Identifier: GPL-3.0-only
// Laser targeting scope & personal laser guidance commands (Compendium, second edition, 1990, pp. 46 & 83; issue #27).
import {LASER_SCOPE_SOURCE,LASER_SCOPE_COST,LASER_SCOPE_GUIDE_TO_HIT,hasLaserScope,planLaserScopeFit,canGuidePersonalLaser,canBePersonallyGuided,personalGuidancePrice,withPersonalGuidanceBeam} from "../rules/laser-scope.mjs";
import {GUIDANCE_LASER_COST} from "../rules/laser-guidance.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {controlsAvailable,sightPenalty} from "../rules/personal-effects.mjs";
import {attackModifiers,attackResult,counterTargetSpeed} from "../rules/combat.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {personalLoad,personalGunnery} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {pedestrianSpeed,representedOnFoot,resting,rubbleBraced} from "../rules/pedestrians.mjs";
import {tripodItem,tripodGunnery} from "../rules/personal-tripods.mjs";
import {riotShieldFirePenalty} from "../rules/riot-shield.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {personalFiringVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {looseSeat} from "../rules/loose-sidecar.mjs";
import {firingCounter} from "./loose-sidecar.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {inArc,targetBearing} from "../rules/geometry.mjs";
import {firingPoint,counterParts,justInside,lineLength,chooseLine,lineHeading,outOfArc} from "../rules/line-of-fire.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {sceneCloudVolumes,sceneHotSmokeVolumes} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {climbRange,lowestPoint} from "./climb-height.mjs";
import {shotHeightModifier} from "./aim-height.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {vegetationShotEffect} from "./atlas-terrain.mjs";
import {searchlightConditions} from "./searchlights.mjs";
import {firingSurface,requireOpenLine} from "./shot-conditions.mjs";
import {pedestrianPosture,pedestrianInRubble} from "./terrain-regions.mjs";
import {wallBlocksSight,wallsAt,arenaWallFireRefusal} from "./scene-walls.mjs";
import {wallStance} from "../rules/arena-walls.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {activeRuleset} from "./ruleset.mjs";

const SOURCE_GATE={flags:{"ballistic-asphalt":{source:LASER_SCOPE_SOURCE}}};
const facing=(source,target)=>{const angle=targetBearing(source,target);return angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";};

export async function addLaserScope(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fit a laser targeting scope.");
  if(state.active)throw new Error("Fit laser targeting scopes between encounters.");
  requireAllowedPreset(SOURCE_GATE,worldPublications());
  const weapon=actor.items.get(payload.itemId);
  if(!weapon)throw new Error("Choose an eligible hand weapon or tripod weapon.");
  const plan=planLaserScopeFit(weapon);
  if(paid) {
    await chargeCampaign(actor,{cost:LASER_SCOPE_COST,kind:"laserScope",name:weapon.name,insufficient:`A laser targeting scope costs $${LASER_SCOPE_COST}.`});
    const unsaved=await tryPerson(actor,{items:[itemPatch(weapon,{"system.laserScope":true,"system.cost":plan.cost})]},
      ()=>weapon.system.laserScope===true&&weapon.system.cost===plan.cost);
    if(unsaved)throw Object.assign(new Error(`${actor.name}: $${LASER_SCOPE_COST} was charged, but the laser targeting scope on ${weapon.name} ${unsaved}. Do not buy it again: the GM records the scope or refunds the charge.`),{committed:true});
  } else {
    await savePerson(actor,{items:[itemPatch(weapon,{"system.laserScope":true,"system.cost":plan.cost})]},
      ()=>weapon.system.laserScope===true&&weapon.system.cost===plan.cost,`the laser targeting scope on ${weapon.name}`);
  }
  return `${actor.name}: laser targeting scope fitted to ${weapon.name}${paid?` for $${LASER_SCOPE_COST}`:" during setup"} (+1 to hit, 0 GE).`;
}

// Tunes an LTS / laser rifle to guide (guidanceLink: true, +$500) or fits guided ammo on an MPRL / PMML / rocket
// tripod weapon (laserGuided: true, +$200 per rocket). Passing role: "laser" or "rocket" disambiguates a scoped
// launcher that can hold both.
export async function configurePersonalGuidance(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to configure personal laser guidance.");
  if(state.active)throw new Error("Configure personal laser guidance between encounters.");
  requireAllowedPreset(SOURCE_GATE,worldPublications());
  const weapon=actor.items.get(payload.itemId);
  if(!weapon||(weapon.system.quantity??1)!==1||weapon.system.storedIn)throw new Error("Choose an individual retrieved personal or tripod weapon.");
  const canLaser=canGuidePersonalLaser(weapon),canRocket=canBePersonallyGuided(weapon);
  if(!canLaser&&!canRocket)throw new Error("Personal laser guidance fits a laser targeting scope, a laser rifle, a portable rocket launcher, a portable micro-missile launcher, or a rocket tripod weapon.");
  const role=payload.role?choice(payload.role,["laser","rocket"],"guidance role"):canLaser?"laser":"rocket";
  if(role==="laser"&&!canLaser)throw new Error("Fit a laser targeting scope or choose a laser rifle to tune for laser guidance.");
  if(role==="rocket"&&!canRocket)throw new Error("Only portable rocket launchers, portable micro-missile launchers and rocket-firing tripod weapons can use personal laser-guided rockets.");
  if(role==="laser") {
    if(weapon.system.guidanceLink)throw new Error("This laser or scope is already tuned for laser guidance.");
    const nextCost=(weapon.system.cost??0)+GUIDANCE_LASER_COST;
    const patch={"system.guidanceLink":true,"system.cost":nextCost,"system.guidanceCost":(weapon.system.guidanceCost??0)+GUIDANCE_LASER_COST};
    if(paid) {
      await chargeCampaign(actor,{cost:GUIDANCE_LASER_COST,kind:"personalGuidance",name:weapon.name,insufficient:`Tuning for laser guidance costs $${GUIDANCE_LASER_COST}.`});
      const unsaved=await tryPerson(actor,{items:[itemPatch(weapon,patch)]},()=>weapon.system.guidanceLink===true&&weapon.system.cost===nextCost);
      if(unsaved)throw Object.assign(new Error(`${actor.name}: $${GUIDANCE_LASER_COST} was charged, but laser guidance tuning on ${weapon.name} ${unsaved}. Do not buy it again.`),{committed:true});
    } else {
      await savePerson(actor,{items:[itemPatch(weapon,patch)]},()=>weapon.system.guidanceLink===true&&weapon.system.cost===nextCost,`laser guidance tuning on ${weapon.name}`);
    }
    return `${actor.name}: ${weapon.name} tuned for personal laser guidance${paid?` for $${GUIDANCE_LASER_COST}`:" during setup"} (to-hit ${LASER_SCOPE_GUIDE_TO_HIT}).`;
  }
  if(weapon.system.laserGuided)throw new Error("This launcher already uses laser-guided ammunition.");
  const pricing=personalGuidancePrice(weapon);
  // Charge only for rounds currently loaded (disposable launchers charge on the launcher itself); future refills pay the raised ammoCost.
  const loadedRounds=pricing.field==="cost"?1:Math.max(0,weapon.system.ammunition?.value??0);
  const charge=pricing.amount*loadedRounds;
  const nextVal=(weapon.system[pricing.field]??0)+pricing.amount;
  const patch={"system.laserGuided":true,[`system.${pricing.field}`]:nextVal,"system.guidanceCost":(weapon.system.guidanceCost??0)+pricing.amount};
  if(paid&&charge>0) {
    await chargeCampaign(actor,{cost:charge,kind:"personalGuidance",name:weapon.name,insufficient:`Laser-guided ammunition costs $${charge}.`});
    const unsaved=await tryPerson(actor,{items:[itemPatch(weapon,patch)]},()=>weapon.system.laserGuided===true&&weapon.system[pricing.field]===nextVal);
    if(unsaved)throw Object.assign(new Error(`${actor.name}: $${charge} was charged, but laser-guided ammunition on ${weapon.name} ${unsaved}. Do not buy it again.`),{committed:true});
  } else {
    await savePerson(actor,{items:[itemPatch(weapon,patch)]},()=>weapon.system.laserGuided===true&&weapon.system[pricing.field]===nextVal,`laser-guided ammunition on ${weapon.name}`);
  }
  return `${actor.name}: ${weapon.name} configured for laser-guided ammunition${paid&&charge>0?` for $${charge}`:paid?" (empty launcher; future refills pay the guided price)":" during setup"}.`;
}

// "Firing" the laser targeting scope for sustained fire (no to-hit roll, spends firing action, no ammo/power),
// OR painting a target with a guidance-tuned LTS / laser rifle (rolls 2d6 against to-hit 6 without the +1 scope
// bonus, recording a guidance beam on the target for this turn).
export async function aimLaserScope(actor,payload,state,user,{tokenFor,tokenPose,assertMovementComplete,roadZones,localState,roll,saveEncounter}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to aim a laser targeting scope.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before aiming.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||ped.standingUntil>phaseStamp(state)||resting(ped))throw new Error("Finish boarding, standing or resting before aiming.");
  assertCarriedLoadLegal(actor,actor.items.contents,{geError:limit=>`Reduce this loadout to ${limit} GE before aiming.`});
  const guide=payload.guide===true;
  const weapon=actor.items.get(payload.itemId),data=weapon?.system;
  if(!weapon||(data.quantity??1)!==1||data.storedIn||(data.durability?.value??0)<=0)throw new Error("Choose an available individual weapon.");
  const scoped=hasLaserScope(weapon),laserRifle=data.personalProfile==="laserRifle";
  if(!guide&&!scoped)throw new Error("Fit a laser targeting scope to this weapon first.");
  if(guide&&!data.guidanceLink)throw new Error("Tune this laser targeting scope or laser rifle for laser guidance first.");
  if(guide&&!scoped&&!laserRifle)throw new Error("Choose a weapon with a tuned laser targeting scope or a tuned laser rifle.");
  const tripod=tripodItem(weapon);
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const loose=!foot&&!tripod&&looseSeat(actor,state);
  let carrier=null,role=null;
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot aim a laser scope.");
    if(tripod&&data.wearMode!=="laidDown")throw new Error("Deploy the tripod weapon before aiming its laser scope.");
  } else {
    const vehicles=loose?game.actors.filter(vehicle=>vehicle.uuid===loose.cycleUuid):personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before aiming from it.");
    carrier=vehicles[0];role=carrier.system.crew.find(member=>member.actorId===actor.id)?.role??"sidecarPassenger";
    if(tripod&&role!=="tripodGunner")throw new Error("A normal passenger cannot operate a tripod weapon in a vehicle.");
    if(!loose&&carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  }
  const key=personalTurnKey(state);
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  if(data.lastFired===key)throw new Error("This weapon has already been used this turn.");
  // A laser rifle guiding without an LTS spends a shot of its own power (or selected power pack).
  const usesRiflePower=guide&&!scoped&&laserRifle;
  const pack=usesRiflePower&&payload.powerPackId?actor.items.get(payload.powerPackId):null;
  if(pack&&(!pack.system.personal||pack.system.kind!=="personalPowerPack"||pack.system.durability.value<=0||(pack.system.quantity??1)!==1))throw new Error("Choose an available carried weapon power pack.");
  if(usesRiflePower&&payload.powerPackId&&!pack)throw new Error("The selected power pack is missing.");
  const availablePower=usesRiflePower?(pack?Math.floor(pack.system.power.value/data.powerPerShot):data.personalPower?.value??0):Infinity;
  if(availablePower<1)throw new Error("Insufficient personal weapon power.");
  await assertMovementComplete(state);
  const source=loose?firingCounter(loose,state,carrier):await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user);
  const target=await fromUuid(payload.targetUuid);
  if(!target||target.documentName!=="Token"||!["vehicle","driver"].includes(target.actor?.type)||target.parent.id!==source.parent.id||target.id===source.id||target.actor.uuid===actor.uuid)throw new Error("Target another vehicle or pedestrian in this scene.");
  const person=target.actor.type==="driver";
  if(person&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid)))throw new Error("Target an on-foot encounter participant.");
  const posture=person?pedestrianPosture(target,{tokenPose}):{blocked:false,modifier:0};
  if(posture.blocked)throw new Error("The pedestrian is fully protected by cover.");
  const sourceShape=tokenPose(source),first=sourceShape.pose,second=tokenPose(target).pose,scale=sourceShape.scale;
  const local=loose?{firePenalty:loose.crash?.firePenalty}:carrier?localState(carrier,state):{};
  if((local.specialAimBlocked&&(loose?loose.speed:Math.abs(carrier?.system.speed??0)))||local.firePenalty===null)throw new Error("The vehicle's current movement prevents aimed fire.");
  const firingSide=carrier&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")?choice(payload.firingSide??"left",["left","right"],"firing side"):null;
  const muzzle=firingPoint(sourceShape,firingSide??"");
  const maxRange=tripod?(data.maxRange??1000):Math.min(20,data.maxRange??20);
  const clouds=sceneCloudVolumes(source.parent,scale,roadZones),hotClouds=sceneHotSmokeVolumes(source.parent,scale,roadZones);
  const poses=new Map(),poseOf=token=>{if(!poses.has(token))poses.set(token,tokenPose(token));return poses.get(token);};
  const {range,distance,hotCrossed,vegetation}=chooseLine(counterParts(tokenPose(target)),spot=>{
    const impact=justInside(spot,second),range=lineLength(muzzle,spot),distance=climbRange(source,target,range);
    if(firingSide&&!inArc(first,spot,firingSide,counterDimensions(carrier.system.design.body)))throw outOfArc("Fire through the selected vehicle side arc.");
    if(distance>maxRange)throw new Error(`Target exceeds the maximum range of ${maxRange} inches.`);
    const origin={x:muzzle.x*scale,y:muzzle.y*scale},destination={x:impact.x*scale,y:impact.y*scale};
    const wallRefusal=arenaWallFireRefusal(wallsAt(source),origin,destination,{part:person?"pedestrian":"body",target:person?wallStance(target.actor.system):{},firer:carrier?{}:wallStance(actor.system)});
    if(wallRefusal)throw new Error(wallRefusal);
    if(wallBlocksSight(wallsAt(source),origin,destination))throw new Error("A wall blocks the laser beam.");
    const ray={...first,...muzzle,rotation:lineHeading(muzzle,impact,lineHeading(first,muzzle,first.rotation))};
    requireOpenLine({source,target,ray,range:lineLength(muzzle,impact),state,poseOf});
    const crossed=cloudLineDistance({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier})},{...second,...impact,z:lowestPoint(target)+targetHeight({pedestrian:person,part:person?"pedestrian":"body",vehicle:target.actor})},clouds);
    const hotCrossed=cloudLineDistance({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier})},{...second,...impact,z:lowestPoint(target)+targetHeight({pedestrian:person,part:person?"pedestrian":"body",vehicle:target.actor})},hotClouds);
    if(crossed>1e-9)throw new Error("A smoke, paint or gas cloud blocks the laser beam.");
    const irGoggles=!hotSmokeBlocksIr(hotCrossed)&&wornVision(actor).some(item=>visionFeatures(item.system.personalVision).infrared&&!item.system.painted);
    const vegetation=vegetationShotEffect(source,muzzle,impact,{laser:true,radarOrIr:irGoggles,tokenPose});
    if(vegetation.blocked)throw new Error(vegetation.blocked);
    return {range,distance,hotCrossed,vegetation};
  });
  const prevSustained=data.lastFired===`${state.id}:${state.turn-1}`&&data.lastTarget===target.uuid?data.sustained??0:0;
  const nextSustained=Math.min(2,prevSustained+1);
  if(!guide) {
    // Sustained-fire aiming with LTS: no to-hit roll needed (Compendium p. 46).
    await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(weapon,{"system.lastFired":key,"system.lastTarget":target.uuid,"system.sustained":nextSustained})]},
      ()=>actor.system.lastFired===key&&weapon.system.lastFired===key&&weapon.system.lastTarget===target.uuid&&weapon.system.sustained===nextSustained,`aiming the laser scope on ${weapon.name}`);
    return `${actor.name}, ${weapon.name} (laser targeting scope) → ${target.name??target.actor.name}: aimed for sustained fire (no roll needed; sustained bonus next turn +${nextSustained}); no ammunition spent.`;
  }
  // Laser guidance: to-hit 6, NO extra +1 scope bonus (Compendium p. 46).
  const speed=loose?loose.speed:carrier?Math.abs(carrier.system.speed):pedestrianSpeed(actor.system),targetSpeed=person?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed);
  const firerArc=facing(second,first);
  const relative=counterTargetSpeed(tokenPose(source),tokenPose(target),speed,targetSpeed,{ruleset});
  const vision=personalVision(actor,{night:state.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)});
  const lit=searchlightConditions(state,{night:vision.night,targetActorUuid:target.actor.uuid,firerVehicleUuid:carrier?.uuid??"",targetToken:target,firer:actor});
  const sizeMod=person?0:targetSizeModifier({body:target.actor.system.design.body,firerArc,side:firerArc,targetType:"body",ruleset});
  const modifiers=attackModifiers({range:distance,firerSpeed:speed,targetSpeed,effectiveSpeed:relative,skill:tripod?tripodGunnery(actor.system):personalGunnery(actor.system),maneuver:local.maneuver??0,hazard:hazardInPhase(local),sustained:prevSustained,target:person?"pedestrian":"body",size:sizeMod,visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint,other:finite(payload.modifier??0,"Additional modifier",{min:-30,max:30})+posture.modifier+(carrier&&speed&&!tripod?(role==="driver"?-3:-1):0)+(local.firePenalty??0),ruleset});
  if(vegetation?.rangeModifier!==null&&vegetation?.rangeModifier!==undefined)modifiers.range=vegetation.rangeModifier;
  if(vegetation?.brushModifier)modifiers.brush=vegetation.brushModifier;
  const height=shotHeightModifier(source,target,{range,handWeapon:!tripod});
  if(height)modifiers.height=height;
  const airborne=carrier&&!tripod?airborneFireModifier(local):0;
  if(airborne)modifiers.airborne=airborne;
  const surface=carrier?firingSurface(loose?{system:{turnState:{},conditions:{}}}:carrier,source,{state,tokenPose,roadZones}):0;
  if(surface)modifiers.surface=surface;
  const braced=foot?rubbleBraced(actor.system,{inRubble:pedestrianInRubble(source,{tokenPose})}):0;
  if(braced)modifiers.braced=braced;
  if(!tripod){const shieldPen=riotShieldFirePenalty(actor,{onFoot:foot});if(shieldPen)modifiers.riotShield=shieldPen;}
  const result=attackResult({dice:(await roll("2d6")).total,toHit:LASER_SCOPE_GUIDE_TO_HIT,modifiers,range:distance,maxRange});
  const items=[itemPatch(weapon,{"system.lastFired":key,"system.lastTarget":target.uuid,"system.sustained":nextSustained,...(usesRiflePower&&!pack?{"system.personalPower.value":data.personalPower.value-1}:{})})];
  if(usesRiflePower&&pack)items.push(itemPatch(pack,{"system.power.value":pack.system.power.value-data.powerPerShot}));
  await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items},
    ()=>actor.system.lastFired===key&&weapon.system.lastFired===key,`laser guidance with ${weapon.name}`);
  if(result.hit) {
    state.personalGuidance=withPersonalGuidanceBeam(state,{turn:key,targetUuid:target.uuid,by:actor.uuid});
    try{await saveEncounter(state);}
    catch(error){const text=`${actor.name}: ${weapon.name} painted ${target.name??target.actor.name} and spent the firing action, but the encounter could not save the guidance beam; the GM applies guidance for this turn by hand.`;throw Object.assign(new Error(`${text} (${error?.message??error})`,{cause:error}),{committed:true,publicMessage:text});}
  }
  return `${actor.name}, ${weapon.name} (laser guidance) → ${target.name??target.actor.name}: 2d6 ${result.dice}, total ${result.total} vs ${result.required}: ${result.hit?"target painted for guided rockets this turn":"miss"}; modifiers ${JSON.stringify(modifiers)}.`;
}
