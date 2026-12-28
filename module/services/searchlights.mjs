// SPDX-License-Identifier: GPL-3.0-only
import {guidanceModifier} from "../rules/radio-control.mjs";
// Searchlight operation (Classic p. 59): one roll, one write to the light.
import {paintPenalty} from "../rules/field-guns.mjs";
import {barredPassenger} from "../rules/substitute-driver.mjs";
import {attackModifiers,cloudSteps,counterTargetSpeed} from "../rules/combat.mjs";
import {SEARCHLIGHT_KIND,PERSONAL_SEARCHLIGHT_KIND,PORTABLE_SEARCHLIGHT_RECHARGE_COST,SEARCHLIGHT_RECORD_FIELDS,validSearchlightRecord,searchlightAttempt,searchlightRecord,searchlightEffects,searchlightVisibility,searchlightDamage,workingSearchlight,runsToRecord,windowsPolarized,tintedWindowsFitted,gogglesPolarized} from "../rules/searchlights.mjs";
import {personalLoad,personalGunnery} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {personalFiringVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {looseSeat} from "../rules/loose-sidecar.mjs";
import {firingCounter} from "./loose-sidecar.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {inArc} from "../rules/geometry.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";
import {cloudLineDistance,firingHeight,targetHeight} from "../rules/cloud-lines.mjs";
import {counterElevation,sceneCloudVolumes} from "./cloud-lines.mjs";
import {climbRange,lowestPoint} from "./climb-height.mjs";
import {heightModifier} from "../rules/turrets.mjs";
import {counterCorners,rayIntersection,targetBearing} from "../rules/geometry.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {pointInPolygon} from "../rules/terrain.mjs";
import {targetSizeModifier} from "../rules/target-size.mjs";
import {pedestrianSpeed} from "../rules/pedestrians.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {controlsAvailable,sightPenalty} from "../rules/personal-effects.mjs";
import {personalVision,wearsTintedGoggles} from "../rules/personal-vision.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {isCount,stepDone,stepResult,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {sightInWeather} from "../rules/shot-conditions.mjs";
import {gmNotice} from "./gm-notice.mjs";
import {flareLit,areaLit} from "../rules/flares.mjs";
import {cloudLinePenalty} from "../rules/cloud-lines.mjs";
import {activeRuleset} from "./ruleset.mjs";

const SCOPE="ballistic-asphalt";
// A scene's flare markers (Compendium 1990, p. 81), as their records.
export const sceneFlares=scene=>(scene?.drawings?.contents??[...(scene?.drawings??[])]).map(drawing=>drawing.getFlag?.(SCOPE,"flare")??drawing.flags?.[SCOPE]?.flare).filter(Boolean);
// Whether a point (inches) on a scene lies in a burning flare's light.
export const flareLitPoint=(state,scene,point)=>Boolean(scene&&point)&&flareLit(sceneFlares(scene),point,state);
// Whether an illumination shell (Compendium 1990, p. 77) lights a scene in this encounter.
export const areaLitScene=(state,scene)=>Boolean(scene)&&areaLit(sceneFlares(scene),state);
// A counter's center in inches, from its saved position.
function tokenCenter(token) {
  const grid=token?.parent?.grid,scale=grid?grid.size*15/grid.distance:NaN;
  if(!Number.isFinite(scale)||scale<=0)return null;
  const x=(token.x+token.width*grid.size/2)/scale,y=(token.y+token.height*grid.size/2)/scale;
  return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
}
// Whether a target's counter stands in a burning flare's light.
export function flareLitToken(state,token) {
  const center=tokenCenter(token);
  return Boolean(center)&&flareLitPoint(state,token.parent,center);
}
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";

const errorText=error=>error?.message??String(error);
const turnOf=state=>`${state.id}:${state.turn}`;
const facing=(source,target)=>{const angle=targetBearing(source,target);return angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";};

// A light on a detached sidecar has left its vehicle and does nothing there.
const mounted=(actor,item)=>!item.system.onSidecar||Boolean(actor.system.design?.sidecar&&actor.system.sidecar?.attached);
// Installed lights on the vehicle, in item order: the sheet's target numbering.
export const installedLights=actor=>actor.items.contents.filter(item=>item.system.kind===SEARCHLIGHT_KIND&&item.system.location!=="cargo"&&mounted(actor,item));

// Every mounted searchlight on a participating vehicle and every portable searchlight carried by a participant
// (on foot or aboard a participating vehicle); the rules filter working ones.
export function encounterLights(state) {
  const seen=new Set(),lights=[];
  const addPersonal=person=>{
    if(!person||person.type!=="driver"||seen.has(person.uuid))return;
    seen.add(person.uuid);
    for(const item of person.items?.contents??[])if(item.system.kind===PERSONAL_SEARCHLIGHT_KIND&&!item.system.storedIn)lights.push(item);
  };
  for(const uuid of state.participants??[]) {
    const actor=foundry.utils.fromUuidSync(uuid);
    if(actor?.type==="vehicle") {
      lights.push(...installedLights(actor));
      for(const member of actor.system.crew??[])if(member.actorId)addPersonal(game.actors.get(member.actorId));
      if(actor.system.sidecar?.attached&&actor.system.sidecar?.passengerId)addPersonal(game.actors.get(actor.system.sidecar.passengerId));
    } else if(actor?.type==="driver")addPersonal(actor);
  }
  return lights;
}

// Whether a vehicle's tinted windows (Compendium 1990, p. 92) are dark this turn.
export function tintPolarized(state,vehicleUuid,lights=encounterLights(state)) {
  if(state?.nightCombat!==true||!vehicleUuid)return false;
  const vehicle=foundry.utils.fromUuidSync(vehicleUuid);
  return vehicle?.type==="vehicle"&&windowsPolarized(vehicle.items.contents,lights,{encounter:String(state.id),turn:state.turn,vehicleUuid});
}

// Whether a person's tinted goggles (Compendium 1990, p. 47) are dark this turn. `vehicleUuid`: the vehicle the
// person is in, or "" on foot.
export function tintedGogglesDark(state,person,vehicleUuid="",lights=encounterLights(state)) {
  if(state?.nightCombat!==true||!person||!wearsTintedGoggles(person))return false;
  return gogglesPolarized(lights,{encounter:String(state.id),turn:state.turn,carrierUuid:vehicleUuid,wearerUuid:person.uuid});
}
// People in a vehicle, or the person on foot, whose tinted goggles a light on `target` darkens.
function tintedWearers(target) {
  if(target?.type==="driver")return wearsTintedGoggles(target)?[target]:[];
  return [...new Set((target?.system?.crew??[]).map(member=>member.actorId).filter(Boolean))].map(id=>game.actors.get(id)).filter(person=>person&&wearsTintedGoggles(person));
}

// Read-side visibility for an attack: `night` is the firer's own night entry
// (already reduced by optics). Daylight disables every searchlight effect. The
// returned entry is the worse of night and the encounter's weather (Classic p. 27);
// a light lifts only the night's.
// `targetToken`: the target's counter, read for a flare's light over it.
// `scene`: the scene fired on, read for an illumination shell; the target's own scene when not given.
// `firer`: the person firing, read for tinted goggles.
export function searchlightConditions(state,{night=0,targetActorUuid="",firerVehicleUuid="",automatic=false,targetToken=null,scene=targetToken?.parent??null,firer=null}={}) {
  const ruleset=activeRuleset(state);
  if(state.nightCombat!==true)return {night:sightInWeather(night,state.firingWeather,{ruleset}),blinded:0,tracked:false,glowing:false,flareLit:false,areaLit:false,polarized:false};
  const lights=encounterLights(state),effects=searchlightEffects(lights,{turn:turnOf(state),targetActorUuid,firerVehicleUuid}),polarized=tintPolarized(state,firerVehicleUuid,lights)||tintedGogglesDark(state,firer,firerVehicleUuid,lights);
  // A vehicle that drove through glow paint this encounter (Compendium 1990, p. 80).
  const glowing=Boolean(targetActorUuid)&&foundry.utils.fromUuidSync(targetActorUuid)?.system?.turnState?.glowing===true;
  const inFlare=flareLitToken(state,targetToken);
  const whole=areaLitScene(state,scene);
  const lit=searchlightVisibility({night,tracked:effects.tracked,blinded:effects.blinded,automatic,glowing,flareLit:inFlare,areaLit:whole,polarized});
  return {...lit,night:sightInWeather(lit.night,state.firingWeather,{ruleset}),tracked:effects.tracked,glowing,flareLit:inFlare,areaLit:whole,polarized:polarized&&!automatic};
}

// Read-side visibility for a grenade, which is aimed at a point (Classic p. 35),
// not at an object. The grenade attacks a tracked object when the aimed point
// lies on that object's counter (an interpretation), so the night entry is
// removed as for any other attack on it. The thrower or gunner takes the
// blinded -10 when its own vehicle's occupants are blinded this turn.
export function grenadeSearchlight(state,{scene,point,night=0,firerVehicleUuid="",tokenPose,firer=null}={}) {
  const ruleset=activeRuleset(state);
  if(state?.nightCombat!==true)return {night:sightInWeather(night,state?.firingWeather,{ruleset}),blinded:0,tracked:false,flareLit:false,areaLit:false,polarized:false};
  const lights=encounterLights(state),turn=turnOf(state);
  const tracked=(scene?.tokens?.contents??[]).some(token=>{
    const uuid=token.actor?.uuid;
    if(!uuid||!searchlightEffects(lights,{turn,targetActorUuid:uuid}).tracked)return false;
    const shape=tokenPose(token);
    return pointInPolygon(point,counterCorners(shape.pose,shape.length,shape.width));
  });
  const blinded=searchlightEffects(lights,{turn,firerVehicleUuid}).blinded;
  // A grenade is aimed at a point, so a flare's light counts when that point is in it.
  const inFlare=flareLitPoint(state,scene,point);
  const whole=areaLitScene(state,scene);
  const polarized=tintPolarized(state,firerVehicleUuid,lights)||tintedGogglesDark(state,firer,firerVehicleUuid,lights);
  const lit=searchlightVisibility({night,tracked,blinded,flareLit:inFlare,areaLit:whole,polarized});
  return {...lit,night:sightInWeather(lit.night,state.firingWeather,{ruleset}),tracked,flareLit:inFlare,areaLit:whole,polarized};
}

// Report text for a grenade's searchlight adjustments.
export function grenadeLightNote(lit) {
  return `${lit.tracked?" (searchlight-tracked target: no night penalty)":lit.areaLit?" (illumination shell: no night penalty)":lit.flareLit?" (flare-lit point)":""}${lit.blinded?` (blinded by searchlight ${lit.blinded})`:""}`;
}

// Read-side: are this vehicle's occupants, its driver included, blinded by a
// light whose record belongs to the current turn? Daylight disables it. `person`: the occupant asked about, whose
// tinted goggles may spare them.
export function crewBlinded(state,vehicleUuid,person=null) {
  if(state?.nightCombat!==true||!vehicleUuid)return false;
  const lights=encounterLights(state);
  return searchlightEffects(lights,{turn:turnOf(state),firerVehicleUuid:vehicleUuid}).blinded&&!tintPolarized(state,vehicleUuid,lights)&&!tintedGogglesDark(state,person,vehicleUuid,lights);
}

// The light chosen as an attack's target part: by item ID, by its 0-based
// position among the vehicle's installed lights, or the only working one.
export function targetSearchlight(actor,{id,index}={}) {
  const lights=installedLights(actor),working=lights.filter(item=>workingSearchlight(item));
  if(!working.length)throw new Error("The target has no working installed searchlight.");
  let light;
  if(id)light=lights.find(item=>item.id===id);
  else if(index!==undefined&&index!==null)light=lights[finite(index,"Target searchlight number",{min:0,max:lights.length-1,integer:true})];
  else if(working.length===1)light=working[0];
  else throw new Error("Choose which searchlight to target.");
  if(!light||!workingSearchlight(light))throw new Error("The chosen searchlight is not a working installed light.");
  return light;
}

// Phase-end damage to a targeted light: its DP absorbs the hit, nothing passes on.
// progress marks a queued hit: the light's DP saves through the vehicle's update with the step's marker, and a retry finding it skips it.
export async function damageSearchlight(actor,hit,progress=null) {
  // A light step already saved is skipped first, even with its light since removed.
  const light=actor.items.get(hit.searchlight),done=stepDone(actor,progress,"light");
  if(done!==undefined) {
    const kept=stepResult(progress,"light");
    if(!isCount(kept?.durability))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
    return `${actor.name}: ${light?.name??"the light"} damage was already recorded (DP ${kept.durability}).`;
  }
  if(!light||light.system.kind!==SEARCHLIGHT_KIND)throw new Error("The targeted searchlight is no longer installed.");
  const amount=finite(hit.amount,"Damage",{min:0,integer:true});
  const result=searchlightDamage({durability:light.system.durability.value,amount});
  await stepUpdate(actor,progress,"light",result.absorbed?{items:[itemChange(light.id,{"system.durability.value":result.value})]}:{},`${actor.name}: ${light.name} damage`,{id:light.id,before:light.system.durability.value,durability:result.value},progress?stepBase(actor,a=>{const now=a.items.get(light.id);return [now?.system.kind??null,now?.system.durability.value??null];}):null);
  return `${actor.name}: ${light.name} took ${result.absorbed} of ${amount} damage${result.destroyed?" and is destroyed":""}${result.excess?`; ${result.excess} excess not applied`:""}.`;
}

// Recorded means valid under the same rule the effects use, and carrying the
// fields this roll wrote. Extra fields a hook adds do not matter.
const sameRecord=(stored,record)=>validSearchlightRecord(stored,record.turn)&&[...SEARCHLIGHT_RECORD_FIELDS,"digest"].every(key=>stored[key]===record[key]);

export async function operateSearchlight(actor,payload,state,user,{crewActor,requireEncounter,phaseKey,assertMovementComplete,tokenFor,tokenPose,roadZones,localState,roll}) {
  if(actor?.type!=="vehicle")throw new Error("Operate a searchlight from its vehicle.");
  requireEncounter(actor,state);
  if(payload.phase!==phaseKey(state))throw new Error("This action belongs to an earlier phase; refresh and try again.");
  const light=actor.items.get(payload.itemId);
  if(!light||light.system.kind!==SEARCHLIGHT_KIND)throw new Error("Choose an installed searchlight.");
  if(light.system.location==="cargo")throw new Error("Install this searchlight before using it.");
  if(!workingSearchlight(light))throw new Error("This searchlight is destroyed.");
  if(!mounted(actor,light))throw new Error("Equipment on a detached sidecar cannot be operated.");
  const mode=choice(payload.mode,["track","blind"],"searchlight use");
  if(state.nightCombat!==true)throw new Error("Searchlights have no effect in daylight; enable night combat first.");
  const turn=turnOf(state);
  if(validSearchlightRecord(light.system.searchlightState,turn))throw new Error("This searchlight has already been used this turn.");
  await assertMovementComplete(state);
  const operator=crewActor(actor,payload.person,"driver");
  // crewActor already refuses this; checked here too so the operator gate does not rely on the helper.
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(operator.system,{ruleset}))throw new Error("This crew member cannot operate the searchlight.");
  if(barredPassenger(actor.system,operator.id))throw new Error("Passengers cannot operate vehicle equipment.");
  const local=localState(actor,state);
  if(local.firePenalty===null)throw new Error("The crash prevents aimed use this turn.");
  // Same lock as aimed fire: a bootlegger reversal or sideways stop blocks it until the vehicle stops.
  if(local.specialAimBlocked&&actor.system.speed!==0)throw new Error("This maneuver prevents aimed use until the vehicle stops.");
  const source=await tokenFor(actor,payload.tokenUuid,user),target=await fromUuid(payload.targetUuid);
  const pedestrian=target?.actor?.type==="driver";
  if(!target||target.documentName!=="Token"||!["vehicle","driver"].includes(target.actor?.type)||target.parent.id!==source.parent.id||target.id===source.id||(pedestrian&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid))))throw new Error("Target another vehicle or participating pedestrian in the same scene.");
  if(mode==="blind"&&pedestrian)throw new Error("A searchlight blinds the occupants of another vehicle; target a vehicle.");
  const posture=pedestrian?pedestrianPosture(target,{tokenPose}):{blocked:false,modifier:0};
  if(posture.blocked)throw new Error("The pedestrian is fully protected by cover.");
  const first=tokenPose(source).pose,second=tokenPose(target).pose,range=Math.hypot(second.x-first.x,second.y-first.y),scale=tokenPose(source).scale;
  if(wallBlocksSight(wallsAt(source),{x:first.x*scale,y:first.y*scale},{x:second.x*scale,y:second.y*scale}))throw new Error("A wall blocks the light.");
  const ray={...first,rotation:Math.atan2(second.x-first.x,first.y-second.y)*180/Math.PI};
  for(const other of source.parent.tokens.contents)if(other.id!==source.id&&other.id!==target.id&&other.actor?.type==="vehicle") {
    const shape=tokenPose(other),distance=rayIntersection(ray,counterCorners(shape.pose,shape.length,shape.width));
    if(distance>0&&distance<range)throw new Error(`${other.name??other.actor.name} blocks the light.`);
  }
  // Issue #229: the beam is traced in 3D from the lamp's mount height (a searchlight records no mount, so half the
  // vehicle's height unless it is turret-mounted; #37) to the target's point (#225 heights).
  const beam=volumes=>cloudLineDistance({...first,z:counterElevation(source)+firingHeight({mount:light.system.mount,vehicle:source.actor})},{...second,z:lowestPoint(target)+targetHeight({pedestrian,vehicle:target.actor})},volumes);
  const obscured=beam(sceneCloudVolumes(source.parent,scale,roadZones)),smoke=beam(sceneCloudVolumes(source.parent,scale,roadZones,{kinds:["smoke"]}));
  // Reject before rolling; searchlightAttempt repeats the check.
  if(mode==="blind"&&smoke>1e-9)throw new Error("A searchlight cannot blind through smoke.");
  const targetSpeed=pedestrian?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed),firerSpeed=Math.abs(actor.system.speed);
  const firerArc=facing(second,first);
  const relative=counterTargetSpeed(tokenPose(source),tokenPose(target),firerSpeed,targetSpeed,{ruleset});
  const size=pedestrian?0:targetSizeModifier({body:target.actor.system.design.body,firerArc,ruleset});
  // All normal modifiers except darkness: the operator's own impairment, paint
  // and any searchlight blinding them still count; the night entry does not.
  const ownBlinding=searchlightConditions(state,{firerVehicleUuid:actor.uuid,firer:operator}).blinded;
  const visibility=sightPenalty(operator.system,ownBlinding,{ruleset})+personalVision(operator,{night:false}).paint+cloudLinePenalty({...first,z:counterElevation(source)+firingHeight({mount:light.system.mount,vehicle:source.actor})},{...second,z:lowestPoint(target)+targetHeight({pedestrian,vehicle:target.actor})},sceneCloudVolumes(source.parent,scale,roadZones),{ruleset});
  const modifiers=attackModifiers({range:climbRange(source,target,range),firerSpeed,targetSpeed,effectiveSpeed:relative,skill:vehicleGunnery(operator.system),maneuver:local.maneuver??0,hazard:hazardInPhase(local),target:pedestrian?"pedestrian":"body",size,visibility,other:finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+posture.modifier+guidanceModifier(actor.system)+(local.firePenalty??0)+paintPenalty(local,state.turn),ruleset});
  // Classic p. 59 applies the normal modifiers, so p. 37's height penalty too. A light is not a weapon: no elevation limit.
  const height=heightModifier(lowestPoint(target)-counterElevation(source));
  if(height)modifiers.height=height;
  const dice=(await roll("2d6")).total;
  const attempt=searchlightAttempt({mode,dice,modifiers,night:true,smokeBetween:smoke>1e-9});
  const targetName=target.name??target.actor.name;
  // Every record carries the runs of light that still count, with this target's when the light reaches it, for
  // tinted windows (Compendium 1990, p. 92): a later miss or change of target then loses none of them.
  const runs=runsToRecord(encounterLights(state),{encounter:String(state.id),turn:state.turn,targetActorUuid:target.actor.uuid,reached:attempt.tracked});
  const tinted=!pedestrian&&tintedWindowsFitted(target.actor.items.contents),dark=tinted&&attempt.tracked&&runs.find(run=>run.target===target.actor.uuid).first<state.turn;
  const record=searchlightRecord({attempt,turn,operatorId:operator.id,targetActorUuid:target.actor.uuid,targetName,runs});
  // One confirmed write. Re-read afterwards: a hook may cancel (undefined),
  // adjust the record, or throw after the database already saved it.
  let result,failure;
  try {result=await light.update({"system.searchlightState":new foundry.data.operators.ForcedReplacement(structuredClone(record))});}
  catch(error) {failure=error;}
  const stored=actor.items.get(light.id)?.system.searchlightState;
  const outcome=attempt.blinded&&dark?`${targetName} is lit for attackers this turn; its tinted windows are dark, so its occupants are not blinded`:attempt.blinded?`${targetName}'s occupants are blinded and lit for attackers this turn${tinted?"; its tinted windows darken, and from next turn its occupants ignore the light":""}`:attempt.tracked?`${targetName} is lit for attackers this turn`:`no effect this turn`;
  const summary=`${actor.name}, ${light.name} (${mode==="blind"?"blinding":"tracking"}) → ${targetName}: 2d6 ${dice}, total ${attempt.total} vs ${attempt.required}: ${attempt.success?"success":"miss"}; modifiers ${JSON.stringify(attempt.modifiers)}`;
  if(!sameRecord(stored,record)) {
    // A different but valid saved record is what gameplay applies, so report
    // it as the light's outcome rather than claim nothing was recorded.
    if(validSearchlightRecord(stored,turn))return `${summary}; the saved record differs from this roll and applies instead: ${stored.blinded?"blinded":stored.tracked?"lit":"no effect on"} ${stored.targetName} this turn. Review the searchlight record.`;
    const because=reason=>`${summary}; not recorded because ${reason}. It has no effect, and the light may be used again this turn.`;
    if(failure)throw Object.assign(new Error(because(`the update failed (${errorText(failure)})`)),{publicMessage:because("the update failed (the GM has the reason)")});
    throw new Error(because(result===undefined?"the update was cancelled":"the saved record was changed"));
  }
  if(failure)gmNotice(`${actor.name}, ${light.name}: the searchlight update reported an error after saving: ${errorText(failure)}.`);
  // Tinted goggles (Compendium 1990, p. 47) on anyone the light reached: dark from the turn after it first fell.
  const wearers=attempt.tracked?tintedWearers(target.actor):[],run=runs?.find(entry=>entry.target===target.actor.uuid);
  const goggles=!wearers.length||dark?"":run.first<state.turn?`; tinted goggles are dark (${wearers.map(person=>person.name).join(", ")})${attempt.blinded?": not blinded":""}`:`; tinted goggles darken (${wearers.map(person=>person.name).join(", ")}): ${pedestrian?"dark from next turn":"from next turn the light is ignored"}`;
  return `${summary}; ${outcome}${goggles}.${failure?" The update reported an error after saving (the GM has the reason); the saved record matches this roll.":""}`;
}

// Portable searchlight (Compendium 1990, p. 47): full intensity for 4 seconds (1 charge per turn), to-hit 7.
export async function operatePortableSearchlight(actor,payload,state,user,{assertMovementComplete,tokenFor,tokenPose,roadZones,localState,roll}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to operate a portable searchlight.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  if(actor.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action first.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.boarding?.encounter||ped.standingUntil>phaseStamp(state)||resting(ped))throw new Error("Finish boarding, standing or resting first.");
  assertCarriedLoadLegal(actor,actor.items.contents,{geError:limit=>`Reduce this loadout to ${limit} GE before using the portable searchlight.`});
  const light=actor.items.get(payload.itemId);
  if(!light||light.system.kind!==PERSONAL_SEARCHLIGHT_KIND||!light.system.personal||(light.system.quantity??1)!==1)throw new Error("Choose an individual portable searchlight.");
  if(light.system.storedIn)throw new Error("Retrieve this portable searchlight before using it.");
  if(!workingSearchlight(light))throw new Error("This portable searchlight is destroyed.");
  if((light.system.charges?.value??0)<1)throw new Error("This portable searchlight battery is empty; recharge it between encounters ($5).");
  const mode=choice(payload.mode,["track","blind"],"searchlight use");
  if(state.nightCombat!==true)throw new Error("Searchlights have no effect in daylight; enable night combat first.");
  const turn=personalTurnKey(state);
  if(actor.system.lastFired===turn)throw new Error("This character has already used this turn's firing action.");
  if(validSearchlightRecord(light.system.searchlightState,turn))throw new Error("This portable searchlight has already been used this turn.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const loose=!foot&&looseSeat(actor,state);
  let carrier=null,role=null;
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot operate a portable searchlight.");
  } else {
    const vehicles=loose?game.actors.filter(vehicle=>vehicle.uuid===loose.cycleUuid):personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Record this character's occupied vehicle before operating a portable searchlight from it.");
    carrier=vehicles[0];role=carrier.system.crew.find(member=>member.actorId===actor.id)?.role??"sidecarPassenger";
    if(!loose&&carrier.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  }
  const local=loose?{firePenalty:loose.crash?.firePenalty}:carrier?localState(carrier,state):{};
  if(local.firePenalty===null||(local.specialAimBlocked&&(loose?loose.speed:Math.abs(carrier?.system.speed??0))))throw new Error("The vehicle's current movement prevents aimed use.");
  await assertMovementComplete(state);
  const source=loose?firingCounter(loose,state,carrier):await tokenFor(carrier??actor,carrier?payload.carrierTokenUuid:payload.tokenUuid,user);
  const target=await fromUuid(payload.targetUuid);
  const pedestrian=target?.actor?.type==="driver";
  if(!target||target.documentName!=="Token"||!["vehicle","driver"].includes(target.actor?.type)||target.parent.id!==source.parent.id||target.id===source.id||target.actor.uuid===actor.uuid||(pedestrian&&(target.actor.system.onFoot===false||!state.participants.includes(target.actor.uuid))))throw new Error("Target another vehicle or participating pedestrian in the same scene.");
  if(mode==="blind"&&pedestrian)throw new Error("A searchlight blinds the occupants of another vehicle; target a vehicle.");
  const posture=pedestrian?pedestrianPosture(target,{tokenPose}):{blocked:false,modifier:0};
  if(posture.blocked)throw new Error("The pedestrian is fully protected by cover.");
  const sourceShape=tokenPose(source),first=sourceShape.pose,second=tokenPose(target).pose,scale=sourceShape.scale;
  const firingSide=carrier&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&role==="driver")?choice(payload.firingSide??"left",["left","right"],"firing side"):null;
  const muzzle=firingPoint(sourceShape,firingSide??"");
  if(firingSide&&!inArc(first,second,firingSide,counterDimensions(carrier.system.design.body)))throw new Error("Aim through the selected vehicle side arc.");
  const range=Math.hypot(second.x-muzzle.x,second.y-muzzle.y);
  if(wallBlocksSight(wallsAt(source),{x:muzzle.x*scale,y:muzzle.y*scale},{x:second.x*scale,y:second.y*scale}))throw new Error("A wall blocks the light.");
  const ray={...first,...muzzle,rotation:Math.atan2(second.x-muzzle.x,muzzle.y-second.y)*180/Math.PI};
  for(const other of source.parent.tokens.contents)if(other.id!==source.id&&other.id!==target.id&&other.actor?.type==="vehicle") {
    const shape=tokenPose(other),distance=rayIntersection(ray,counterCorners(shape.pose,shape.length,shape.width));
    if(distance>0&&distance<range)throw new Error(`${other.name??other.actor.name} blocks the light.`);
  }
  const beam=volumes=>cloudLineDistance({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier})},{...second,z:lowestPoint(target)+targetHeight({pedestrian,vehicle:target.actor})},volumes);
  const obscured=beam(sceneCloudVolumes(source.parent,scale,roadZones)),smoke=beam(sceneCloudVolumes(source.parent,scale,roadZones,{kinds:["smoke"]}));
  if(mode==="blind"&&smoke>1e-9)throw new Error("A searchlight cannot blind through smoke.");
  const targetSpeed=pedestrian?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed);
  const firerSpeed=loose?loose.speed:carrier?Math.abs(carrier.system.speed):pedestrianSpeed(actor.system);
  const firerArc=facing(second,first);
  const relative=counterTargetSpeed(tokenPose(source),tokenPose(target),firerSpeed,targetSpeed,{ruleset});
  const size=pedestrian?0:targetSizeModifier({body:target.actor.system.design.body,firerArc,ruleset});
  const ownBlinding=searchlightConditions(state,{firerVehicleUuid:carrier?.uuid??"",firer:actor}).blinded;
  const visibility=sightPenalty(actor.system,ownBlinding,{ruleset})+personalVision(actor,{night:false}).paint+cloudLinePenalty({...first,...muzzle,z:lowestPoint(source)+firingHeight({pedestrian:!carrier,vehicle:carrier})},{...second,z:lowestPoint(target)+targetHeight({pedestrian,vehicle:target.actor})},sceneCloudVolumes(source.parent,scale,roadZones),{ruleset});
  const modifiers=attackModifiers({range:climbRange(source,target,range),firerSpeed,targetSpeed,effectiveSpeed:relative,skill:personalGunnery(actor.system),maneuver:local.maneuver??0,hazard:hazardInPhase(local),target:pedestrian?"pedestrian":"body",size,visibility,other:finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+posture.modifier+(carrier&&firerSpeed?(role==="driver"?-3:-1):0)+(local.firePenalty??0),ruleset});
  const height=heightModifier(lowestPoint(target)-lowestPoint(source));
  if(height)modifiers.height=height;
  const dice=(await roll("2d6")).total;
  const attempt=searchlightAttempt({mode,dice,modifiers,night:true,smokeBetween:smoke>1e-9,portable:true});
  const targetName=target.name??target.actor.name;
  const runs=runsToRecord(encounterLights(state),{encounter:String(state.id),turn:state.turn,targetActorUuid:target.actor.uuid,reached:attempt.tracked});
  const tinted=!pedestrian&&tintedWindowsFitted(target.actor.items.contents),dark=tinted&&attempt.tracked&&runs.find(run=>run.target===target.actor.uuid).first<state.turn;
  const record=searchlightRecord({attempt,turn,operatorId:actor.id,targetActorUuid:target.actor.uuid,targetName,runs});
  const nextCharges=light.system.charges.value-1;
  await savePerson(actor,{"system.lastFired":turn,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(light,{"system.charges.value":nextCharges,"system.searchlightState":new foundry.data.operators.ForcedReplacement(structuredClone(record))})]},
    ()=>actor.system.lastFired===turn&&light.system.charges.value===nextCharges&&sameRecord(light.system.searchlightState,record),`${light.name} operation`);
  const outcome=attempt.blinded&&dark?`${targetName} is lit for attackers this turn; its tinted windows are dark, so its occupants are not blinded`:attempt.blinded?`${targetName}'s occupants are blinded and lit for attackers this turn${tinted?"; its tinted windows darken, and from next turn its occupants ignore the light":""}`:attempt.tracked?`${targetName} is lit for attackers this turn`:`no effect this turn`;
  const wearers=attempt.tracked?tintedWearers(target.actor):[],run=runs?.find(entry=>entry.target===target.actor.uuid);
  const goggles=!wearers.length||dark?"":run.first<state.turn?`; tinted goggles are dark (${wearers.map(person=>person.name).join(", ")})${attempt.blinded?": not blinded":""}`:`; tinted goggles darken (${wearers.map(person=>person.name).join(", ")}): ${pedestrian?"dark from next turn":"from next turn the light is ignored"}`;
  return `${actor.name}, ${light.name} (${mode==="blind"?"blinding":"tracking"}) → ${targetName}: 2d6 ${dice}, total ${attempt.total} vs ${attempt.required}: ${attempt.success?"success":"miss"}; modifiers ${JSON.stringify(attempt.modifiers)}; ${outcome}${goggles} (${nextCharges} / ${light.system.charges.max} s left).`;
}

// Recharging a portable searchlight between encounters: $5, no time (Compendium 1990, p. 47).
export async function rechargePortableSearchlight(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to recharge a portable searchlight.");
  if(state.active)throw new Error("Recharge portable searchlights between encounters.");
  const light=actor.items.get(payload.itemId);
  if(!light||light.system.kind!==PERSONAL_SEARCHLIGHT_KIND||!light.system.personal||(light.system.quantity??1)!==1)throw new Error("Choose an individual portable searchlight.");
  if((light.system.durability?.value??0)<=0)throw new Error("This portable searchlight is destroyed.");
  if(light.system.charges.value>=light.system.charges.max)throw new Error("This portable searchlight is already fully charged.");
  await chargeCampaign(actor,{cost:PORTABLE_SEARCHLIGHT_RECHARGE_COST,kind:"portableSearchlightRecharge",name:light.name,insufficient:`Recharging a portable searchlight costs $${PORTABLE_SEARCHLIGHT_RECHARGE_COST}.`});
  const unsaved=await tryPerson(actor,{items:[itemPatch(light,{"system.charges.value":light.system.charges.max})]},()=>light.system.charges.value===light.system.charges.max);
  if(unsaved)throw Object.assign(new Error(`${actor.name}: $${PORTABLE_SEARCHLIGHT_RECHARGE_COST} was charged, but ${light.name}'s recharge ${unsaved}. Do not recharge it again: the GM restores its charge or refunds $${PORTABLE_SEARCHLIGHT_RECHARGE_COST}.`),{committed:true});
  return `${actor.name}: ${light.name} recharged to ${light.system.charges.max} seconds full intensity for $${PORTABLE_SEARCHLIGHT_RECHARGE_COST}.`;
}
