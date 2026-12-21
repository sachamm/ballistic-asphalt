// SPDX-License-Identifier: GPL-3.0-only
// Searchlight operation (Classic p. 59): one roll, one write to the light.
import {attackModifiers,effectiveTargetSpeed,headingsApproaching} from "../rules/combat.mjs";
import {SEARCHLIGHT_KIND,SEARCHLIGHT_RECORD_FIELDS,validSearchlightRecord,searchlightAttempt,searchlightRecord,searchlightEffects,searchlightVisibility,searchlightDamage,workingSearchlight} from "../rules/searchlights.mjs";
import {cloudDistance} from "../rules/hazards.mjs";
import {counterCorners,rayIntersection,targetBearing} from "../rules/geometry.mjs";
import {pointInPolygon} from "../rules/terrain.mjs";
import {cycleTrikeSizeModifier} from "../rules/cycles-trikes.mjs";
import {pedestrianSpeed} from "../rules/pedestrians.mjs";
import {pedestrianPosture} from "./terrain-regions.mjs";
import {vehicleGunnery} from "../rules/characters.mjs";
import {controlsAvailable,personalImpairment} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {planHit,markWritten,recordMarker,isValues,lowers,recordedMissing} from "./component-hits.mjs";

const errorText=error=>error?.message??String(error);
const turnOf=state=>`${state.id}:${state.turn}`;
const facing=(source,target)=>{const angle=targetBearing(source,target);return angle<45||angle>315?"front":angle<135?"right":angle<225?"rear":"left";};

// A light on a detached sidecar has left its vehicle and does nothing there.
const mounted=(actor,item)=>!item.system.onSidecar||Boolean(actor.system.design?.sidecar&&actor.system.sidecar?.attached);
// Installed lights on the vehicle, in item order: the sheet's target numbering.
export const installedLights=actor=>actor.items.contents.filter(item=>item.system.kind===SEARCHLIGHT_KIND&&item.system.location!=="cargo"&&mounted(actor,item));

// Every mounted searchlight on a participating vehicle; the rules filter working ones.
export function encounterLights(state) {
  return (state.participants??[]).map(uuid=>foundry.utils.fromUuidSync(uuid)).filter(actor=>actor?.type==="vehicle").flatMap(installedLights);
}

// Read-side visibility for an attack: `night` is the firer's own night entry
// (already reduced by optics). Daylight disables every searchlight effect.
export function searchlightConditions(state,{night=0,targetActorUuid="",firerVehicleUuid="",automatic=false}={}) {
  if(state.nightCombat!==true)return {night,blinded:0,tracked:false};
  const effects=searchlightEffects(encounterLights(state),{turn:turnOf(state),targetActorUuid,firerVehicleUuid});
  return {...searchlightVisibility({night,tracked:effects.tracked,blinded:effects.blinded,automatic}),tracked:effects.tracked};
}

// Read-side visibility for a grenade, which is aimed at a point (Classic p. 35),
// not at an object. The grenade attacks a tracked object when the aimed point
// lies on that object's counter (an interpretation), so the night entry is
// removed as for any other attack on it. The thrower or gunner takes the
// blinded -10 when its own vehicle's occupants are blinded this turn.
export function grenadeSearchlight(state,{scene,point,night=0,firerVehicleUuid="",tokenPose}={}) {
  if(state?.nightCombat!==true)return {night,blinded:0,tracked:false};
  const lights=encounterLights(state),turn=turnOf(state);
  const tracked=(scene?.tokens?.contents??[]).some(token=>{
    const uuid=token.actor?.uuid;
    if(!uuid||!searchlightEffects(lights,{turn,targetActorUuid:uuid}).tracked)return false;
    const shape=tokenPose(token);
    return pointInPolygon(point,counterCorners(shape.pose,shape.length,shape.width));
  });
  const blinded=searchlightEffects(lights,{turn,firerVehicleUuid}).blinded;
  return {...searchlightVisibility({night,tracked,blinded}),tracked};
}

// Report text for a grenade's searchlight adjustments.
export function grenadeLightNote(lit) {
  return `${lit.tracked?" (searchlight-tracked target: no night penalty)":""}${lit.blinded?` (blinded by searchlight ${lit.blinded})`:""}`;
}

// Read-side: are this vehicle's occupants, its driver included, blinded by a
// light whose record belongs to the current turn? Daylight disables it.
export function crewBlinded(state,vehicleUuid) {
  if(state?.nightCombat!==true||!vehicleUuid)return false;
  return searchlightEffects(encounterLights(state),{turn:turnOf(state),firerVehicleUuid:vehicleUuid}).blinded;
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
// The persisted DP decides the report. An unconfirmed write throws, which
// leaves the hit pending and stops the phase advance for GM review.
// A key marks a pending phase-end hit: its progress record (component-hits.mjs)
// is saved before the write, and a retry finding this hit's DP saved skips it.
export async function damageSearchlight(actor,hit,key,state) {
  const light=actor.items.get(hit.searchlight),dp=isValues(["durability"]);
  // A record is this hit's damage from its recorded DP: anything else is malformed.
  const amount=finite(hit.amount,"Damage",{min:0,integer:true}),fits=record=>lowers(record)&&record.to.durability===searchlightDamage({durability:record.from.durability,amount}).value;
  if(!light||light.system.kind!==SEARCHLIGHT_KIND) {
    // Removed after confirmed damage: follow-ups still run.
    const confirmed=key?recordMarker(state,actor,key,"light",{light:id=>id===hit.searchlight,from:dp,to:dp},fits):null;
    if(confirmed?.written)return `${actor.name}: the searchlight's damage was already recorded (DP ${confirmed.to.durability}); it has since been removed.`;
    throw new Error("The targeted searchlight is no longer installed.");
  }
  const recorded=key?recordMarker(state,actor,key,"light",{light:id=>id===light.id,from:dp,to:dp},fits):null;
  if(recorded&&!recordedMissing({durability:light.system.durability.value},recorded,`${actor.name}: ${light.name} DP`,{written:recorded.written}).length){if(!recorded.written)await markWritten(state,actor,key,"light");return `${actor.name}: ${light.name} damage was already recorded (DP ${recorded.to.durability}).`;}
  // With a marker whose DP is still missing, write its recorded DP, not a new result.
  const result=recorded?searchlightDamage({durability:recorded.from.durability,amount:recorded.from.durability-recorded.to.durability}):searchlightDamage({durability:light.system.durability.value,amount});
  let failure;
  if(result.absorbed) {
    const before=light.system.durability.value;
    // The plan is withdrawn unless the light is still this searchlight, at its
    // DP, once the plan saves.
    const same=()=>{const now=actor.items.get(light.id);return now?.system.kind===SEARCHLIGHT_KIND&&now.system.durability.value===before;};
    if(key&&!recorded)await planHit(state,actor,key,"light",{key,light:light.id,from:{durability:before},to:{durability:result.value}},same);
    try {await actor.items.get(light.id).update({"system.durability.value":result.value});}
    catch(error) {failure=error;}
    // The write changes the DP, so the saved DP alone confirms it (the shared rule).
    const persisted=actor.items.get(light.id)?.system.durability.value;
    if(persisted!==result.value)throw new Error(`${actor.name}: ${light.name} damage not recorded (${failure?`update failed: ${errorText(failure)}`:`saved DP is ${persisted}, expected ${result.value}`}); the hit stays pending for GM review.`);
    if(key)await markWritten(state,actor,key,"light");
  } else if(key&&!recorded) {
    // Nothing to absorb: a completed no-change record, so a retry after a
    // repair or removal does not apply the hit again.
    const dp={durability:light.system.durability.value};
    await planHit(state,actor,key,"light",{key,light:light.id,from:dp,to:dp},()=>{const now=actor.items.get(light.id);return now?.system.kind===SEARCHLIGHT_KIND&&now.system.durability.value===dp.durability;});await markWritten(state,actor,key,"light");
  }
  return `${actor.name}: ${light.name} took ${result.absorbed} of ${amount} damage${result.destroyed?" and is destroyed":""}${result.excess?`; ${result.excess} excess not applied`:""}.${failure?` The update reported an error after saving (${errorText(failure)}); the saved DP matches.`:""}`;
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
  if(!controlsAvailable(operator.system))throw new Error("This crew member cannot operate the searchlight.");
  if(actor.system.crew.find(member=>member.actorId===operator.id)?.role==="passenger")throw new Error("Passengers cannot operate vehicle equipment.");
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
  if(CONFIG.Canvas.polygonBackends.sight.testCollision({x:first.x*scale,y:first.y*scale},{x:second.x*scale,y:second.y*scale},{type:"sight",mode:"any"}))throw new Error("A wall blocks the light.");
  const ray={...first,rotation:Math.atan2(second.x-first.x,first.y-second.y)*180/Math.PI};
  for(const other of source.parent.tokens.contents)if(other.id!==source.id&&other.id!==target.id&&other.actor?.type==="vehicle") {
    const shape=tokenPose(other),distance=rayIntersection(ray,counterCorners(shape.pose,shape.length,shape.width));
    if(distance>0&&distance<range)throw new Error(`${other.name??other.actor.name} blocks the light.`);
  }
  const zones=roadZones(source.parent,scale);
  const shapes=kinds=>zones.filter(zone=>kinds.includes(zone.data.kind)).map(zone=>counterCorners(zone.pose,zone.length,zone.width));
  const obscured=cloudDistance(first,second,shapes(["smoke","paint","burningOil"])),smoke=cloudDistance(first,second,shapes(["smoke"]));
  // Reject before rolling; searchlightAttempt repeats the check.
  if(mode==="blind"&&smoke>1e-9)throw new Error("A searchlight cannot blind through smoke.");
  const targetSpeed=pedestrian?pedestrianSpeed(target.actor.system):Math.abs(target.actor.system.speed),firerSpeed=Math.abs(actor.system.speed);
  const firerArc=facing(second,first),targetArc=facing(first,second);
  const relative=effectiveTargetSpeed({firerSpeed,targetSpeed,firerInTargetArc:["left","right"].includes(firerArc)?"side":firerArc,targetInFirerArc:["left","right"].includes(targetArc)?"side":targetArc,approaching:headingsApproaching(first.rotation,second.rotation)});
  const size=pedestrian?0:cycleTrikeSizeModifier({body:target.actor.system.design.body,firerArc,side:firerArc,targetType:"body"});
  // All normal modifiers except darkness: the operator's own impairment, paint
  // and any searchlight blinding them still count; the night entry does not.
  const ownBlinding=searchlightConditions(state,{firerVehicleUuid:actor.uuid}).blinded;
  const visibility=personalImpairment(operator.system).penalty+personalVision(operator,{night:false}).paint-Math.ceil(obscured/0.5)+ownBlinding;
  const modifiers=attackModifiers({range,firerSpeed,targetSpeed,effectiveSpeed:relative,skill:vehicleGunnery(operator.system),maneuver:local.maneuver??0,target:pedestrian?"pedestrian":"body",size,visibility,other:finite(payload.modifier??0,"Other modifier",{min:-30,max:30})+posture.modifier+(local.firePenalty??0)+(local.paintedUntil>=state.turn?-2:0)});
  const dice=(await roll("2d6")).total;
  const attempt=searchlightAttempt({mode,dice,modifiers,night:true,smokeBetween:smoke>1e-9});
  const targetName=target.name??target.actor.name;
  const record=searchlightRecord({attempt,turn,operatorId:operator.id,targetActorUuid:target.actor.uuid,targetName});
  // One confirmed write. Re-read afterwards: a hook may cancel (undefined),
  // adjust the record, or throw after the database already saved it.
  let result,failure;
  try {result=await light.update({"system.searchlightState":new foundry.data.operators.ForcedReplacement(structuredClone(record))});}
  catch(error) {failure=error;}
  const stored=actor.items.get(light.id)?.system.searchlightState;
  const outcome=attempt.blinded?`${targetName}'s occupants are blinded and lit for attackers this turn`:attempt.tracked?`${targetName} is lit for attackers this turn`:`no effect this turn`;
  const summary=`${actor.name}, ${light.name} (${mode==="blind"?"blinding":"tracking"}) → ${targetName}: 2d6 ${dice}, total ${attempt.total} vs ${attempt.required}: ${attempt.success?"success":"miss"}; modifiers ${JSON.stringify(attempt.modifiers)}`;
  if(!sameRecord(stored,record)) {
    // A different but valid saved record is what gameplay applies, so report
    // it as the light's outcome rather than claim nothing was recorded.
    if(validSearchlightRecord(stored,turn))return `${summary}; the saved record differs from this roll and applies instead: ${stored.blinded?"blinded":stored.tracked?"lit":"no effect on"} ${stored.targetName} this turn. Review the searchlight record.`;
    const reason=failure?`the update failed (${errorText(failure)})`:result===undefined?"the update was cancelled":"the saved record was changed";
    throw new Error(`${summary}; not recorded because ${reason}. It has no effect, and the light may be used again this turn.`);
  }
  return `${summary}; ${outcome}.${failure?` The update reported an error after saving (${errorText(failure)}); the saved record matches this roll.`:""}`;
}
