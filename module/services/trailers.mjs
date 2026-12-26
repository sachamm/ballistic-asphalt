// SPDX-License-Identifier: GPL-3.0-only
// Car trailer coupling, in-play release, hitch/tongue damage, linked two-counter
// movement following, and loose trailer turn-end resolution
// (issue #28, Track B slice 2; Compendium 1990 pp. 16-17, 58-59).
import {TRAILER_HITCHES,isCarTrailer,trailerTongueDP} from "../rules/car-trailers.mjs";
import {
  CAR_TRAILER_TONGUE_LENGTH,coupledTrailerPose,followTrailerPose,followTrailerReverse,
  hitchDamage,isJackknifed,jackknifeCheck,looseTrailerControl,looseTrailerImpactFormula,
  looseTrailerStep
} from "../rules/trailer-movement.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {finite} from "../rules/validation.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);

/** Active coupled trailer actor for a towing vehicle, or null. */
export function coupledTrailerActor(towActor) {
  const uuid=towActor?.system?.tow?.trailerUuid;
  if(!uuid)return null;
  const trailer=foundry.utils.fromUuidSync?.(uuid)??game.actors?.find?.(a=>a.uuid===uuid)??null;
  return trailer?.type==="vehicle"&&trailer.system?.tow?.towedBy===towActor.uuid?trailer:null;
}

/** Couple or uncouple a car trailer between encounters (Compendium 1990 pp. 16, 58-59). */
export async function coupleTrailer(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  if(state.active)throw new Error("Couple or uncouple a trailer between encounters (use releaseTrailer during an encounter).");
  if(isCarTrailer(actor.system.design?.body))throw new Error("Couple a trailer from the towing vehicle.");
  if(payload.uncouple===true) {
    const existing=coupledTrailerActor(actor);
    const hitchDP=actor.system.tow?.hitchDP??TRAILER_HITCHES[actor.system.design.hitch]?.[3]??0;
    const hitchMax=TRAILER_HITCHES[actor.system.design.hitch]?.[3]??0;
    const hitchArmor=actor.system.tow?.hitchArmor??actor.system.design.hitchArmor??0;
    await actor.update({"system.tow":replace(actor.system.design.hitch?{hitchDP,hitchMax,hitchArmor,hitchArmorMax:actor.system.design.hitchArmor??0}:{})});
    if(existing)await existing.update({"system.tow":replace({tongueDP:existing.system.tow?.tongueDP??trailerTongueDP(existing.system.design.body,existing.system.design.chassis),tongueMax:trailerTongueDP(existing.system.design.body,existing.system.design.chassis)})});
    await deps.refreshPerformance(actor);
    return `${actor.name}: uncoupled${existing?` ${existing.name}`:""}.`;
  }
  const hitch=actor.system.design?.hitch;
  if(!hitch||!Object.hasOwn(TRAILER_HITCHES,hitch))throw new Error("Install a trailer hitch on the towing vehicle first.");
  if(actor.system.tow?.hitchBroken)throw new Error("Repair or replace the broken hitch before coupling a trailer.");
  if(coupledTrailerActor(actor))throw new Error("Uncouple the current trailer before coupling another.");
  const trailer=payload.trailerUuid?await fromUuid(payload.trailerUuid):null;
  const trailerActor=trailer?.documentName==="Token"?trailer.actor:trailer;
  if(!trailerActor||trailerActor.type!=="vehicle"||!isCarTrailer(trailerActor.system.design?.body))throw new Error("Choose a car trailer to couple.");
  if(!trailerActor.testUserPermission(user,"OWNER"))throw new Error("You must own the trailer to couple it.");
  if(trailerActor.system.tow?.towedBy)throw new Error("This trailer is already coupled to another vehicle.");
  if(trailerActor.system.tow?.tongueBroken)throw new Error("Repair the trailer's broken tongue before coupling it.");
  const trailerStats=deps.designFor(trailerActor),maxLoad=TRAILER_HITCHES[hitch][2];
  if(trailerStats.weight>maxLoad)throw new Error(`${trailerActor.name} weighs ${trailerStats.weight} lb, exceeding the ${hitch} hitch's ${maxLoad} lb load rating.`);
  const hitchMax=TRAILER_HITCHES[hitch][3];
  const hitchDP=actor.system.tow?.hitchDP??hitchMax;
  const hitchArmorMax=actor.system.design.hitchArmor??0;
  const hitchArmor=actor.system.tow?.hitchArmor??hitchArmorMax;
  const tongueMax=trailerTongueDP(trailerActor.system.design.body,trailerActor.system.design.chassis);
  const tongueDP=trailerActor.system.tow?.tongueDP??tongueMax;
  const towData={trailerUuid:trailerActor.uuid,hitch,release:actor.system.design.hitchRelease||"",hitchDP,hitchMax,hitchArmor,hitchArmorMax,jackknifePhases:0,hitchBroken:false};
  const trailerData={towedBy:actor.uuid,tongueDP,tongueMax,tongueBroken:false,loose:false};
  await actor.update({"system.tow":replace(towData)});
  await trailerActor.update({"system.tow":replace(trailerData),"system.speed":actor.system.speed});
  // If both have single tokens on the viewed scene, align the trailer counter directly behind the hitch point.
  const resolveTok=a=>{try{const hit=deps.singleCounter(a);return typeof hit==="string"?foundry.utils.fromUuidSync?.(hit)??null:hit;}catch{return null;}};
  const towTok=resolveTok(actor),trTok=resolveTok(trailerActor);
  if(towTok&&trTok&&towTok.parent===trTok.parent) {
    const towShape=deps.tokenPose(towTok),trShape=deps.tokenPose(trTok);
    const pose=coupledTrailerPose(towShape.pose,towShape.length,trShape.length,{tongueLength:CAR_TRAILER_TONGUE_LENGTH});
    await deps.updatePose(trTok,pose,towShape.scale);
  }
  await deps.refreshPerformance(actor);
  return `${actor.name}: coupled ${trailerActor.name} (${trailerStats.weight} / ${maxLoad} lb hitch rating; hitch ${hitchDP} DP, tongue ${tongueDP} DP${hitchArmor?`, hitch armor ${hitchArmor} pts`:""}).`;
}

/** Detach a trailer in play (from release, broken hitch/tongue, or jackknife break) and resolve loose-trailer impact if moving. */
export async function detachTrailerInPlay(towActor,trailerActor,state,{reason,explosive=false,roll,damageVehicle}) {
  const speed=Math.abs(towActor.system.speed??0);
  const nextTow={...(towActor.system.tow??{}),trailerUuid:"",jackknifePhases:0,...(explosive?{hitchBroken:true,hitchDP:0}:{})};
  await towActor.update({"system.tow":replace(nextTow)});
  const notes=[];
  if(trailerActor) {
    const loose=speed>0;
    const nextTrailer={...(trailerActor.system.tow??{}),towedBy:"",loose,looseSpeed:speed,rolling:false};
    await trailerActor.update({"system.tow":replace(nextTrailer),"system.speed":speed});
    if(loose) {
      const formula=looseTrailerImpactFormula(speed);
      const impact=formula!=="0"?(await roll(formula)).total:0;
      const tongueDP=trailerActor.system.tow?.tongueDP??trailerTongueDP(trailerActor.system.design.body,trailerActor.system.design.chassis);
      const tongueHit=Math.min(tongueDP,impact),underbodyDamage=Math.max(0,impact-tongueHit);
      const remainingTongue=tongueDP-tongueHit;
      await trailerActor.update({"system.tow.tongueDP":remainingTongue,"system.tow.tongueBroken":remainingTongue===0});
      notes.push(`${trailerActor.name} comes loose at ${speed} mph (${reason}): tongue hits ground for ${impact} (${formula}), ${tongueHit} to tongue (${remainingTongue} DP left)${underbodyDamage?`, ${underbodyDamage} excess to underbody`:""}`);
      if(underbodyDamage>0&&damageVehicle) {
        notes.push(await damageVehicle(trailerActor,{side:"underbody",amount:underbodyDamage,cause:"looseTrailer"},state));
      }
      const ctrl=looseTrailerControl({speed});
      if(ctrl.needsRoll) {
        const dieRoll=(await roll("1d6")).total;
        const checked=looseTrailerControl({speed,roll:dieRoll});
        notes.push(`loose trailer control at HC -1: 1d6 ${dieRoll} vs ${checked.target}, ${checked.success?"kept straight (slows 15 mph/turn)":"lost control (Crash Table 2)"}`);
      } else {
        notes.push(`loose trailer control at HC -1: ${ctrl.success?"no roll required (slows 15 mph/turn)":"automatic loss (Crash Table 2)"}`);
      }
    } else {
      notes.push(`${trailerActor.name} released at rest (${reason})`);
    }
  }
  return notes;
}

/** In-play firing action to trigger an explosive or quick-release hitch (Compendium 1990 p. 59). */
export async function releaseTrailer(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  deps.requireEncounter(actor,state);
  const trailer=coupledTrailerActor(actor);
  if(!trailer)throw new Error("This vehicle is not currently towing a trailer.");
  const releaseType=actor.system.tow?.release||actor.system.design?.hitchRelease||"";
  if(!["explosive","quickRelease"].includes(releaseType))throw new Error("In-play release requires an explosive or quick-release hitch.");
  const person=deps.crewActor(actor,payload.person,"driver");
  if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
  if(deps.barredPassenger(actor.system,person.id))throw new Error("Passengers cannot release the trailer hitch.");
  const key=deps.turnKey(state);
  if(person.system.lastFired===key)throw new Error("This crew member has already used this turn's firing action.");
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw new Error("The firing action was not recorded; the trailer was not released.");
  const notes=await detachTrailerInPlay(actor,trailer,state,{reason:releaseType==="explosive"?"explosive hitch":"quick-release hitch",explosive:releaseType==="explosive",roll:deps.roll,damageVehicle:deps.damageVehicle});
  await deps.refreshPerformance(actor);
  return `${actor.name}: ${person.name} triggers ${releaseType==="explosive"?"explosive":"quick-release"} hitch. ${notes.join("; ")}.`;
}

/** Apply damage targeted at a vehicle's hitch or attached trailer tongue (Compendium 1990 pp. 58-59). */
export async function damageHitch(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  const amount=finite(payload.amount,"Damage",{min:0,integer:true});
  const target=payload.target==="tongue"?"tongue":"hitch";
  const trailer=coupledTrailerActor(actor);
  const hitchMax=TRAILER_HITCHES[actor.system.design?.hitch]?.[3]??0;
  if(!hitchMax&&target==="hitch")throw new Error("This vehicle has no trailer hitch.");
  const hitchDP=actor.system.tow?.hitchDP??hitchMax;
  const hitchArmor=actor.system.tow?.hitchArmor??actor.system.design?.hitchArmor??0;
  const tongueDP=trailer?(trailer.system.tow?.tongueDP??trailerTongueDP(trailer.system.design.body,trailer.system.design.chassis)):0;
  if(target==="tongue"&&!trailer)throw new Error("No trailer is attached to target its tongue through the hitch.");
  const result=hitchDamage({amount,hitchArmor,targetDP:target==="tongue"?tongueDP:hitchDP});
  const towUpdate={"system.tow.hitchArmor":result.armorRemaining};
  if(target==="hitch"){towUpdate["system.tow.hitchDP"]=result.remainingDP;if(result.broken)towUpdate["system.tow.hitchBroken"]=true;}
  await actor.update(towUpdate);
  if(target==="tongue"&&trailer)await trailer.update({"system.tow.tongueDP":result.remainingDP,"system.tow.tongueBroken":result.broken});
  const notes=[`${actor.name}: ${amount} damage to ${target}; hitch armor absorbed ${result.absorbed} (${result.armorRemaining} left), ${result.dpLost} to ${target} (${result.remainingDP} DP left)`];
  if(result.broken&&trailer&&state.active) {
    notes.push(...await detachTrailerInPlay(actor,trailer,state,{reason:`${target} destroyed`,roll:deps.roll,damageVehicle:deps.damageVehicle}));
    await deps.refreshPerformance(actor);
  }
  return notes.join("; ");
}

/** Moves a coupled trailer token to follow the towing vehicle after a ground move, checking jackknifing (pp. 16-17). */
export async function followCoupledTrailer(towActor,towToken,movePayload,state,deps) {
  const trailer=coupledTrailerActor(towActor);
  if(!trailer)return [];
  const trToken=deps.encounterCounter(trailer);
  if(!trToken||trToken.parent!==towToken.parent)return [];
  const towShape=deps.tokenPose(towToken),trShape=deps.tokenPose(trToken);
  const reverse=(towActor.system.speed??0)<0;
  const distance=movePayload.distance??1;
  const nextPose=reverse
    ?followTrailerReverse({trailerPose:trShape.pose,towEndPose:towShape.pose,towLength:towShape.length,trailerLength:trShape.length,distance,tongueLength:CAR_TRAILER_TONGUE_LENGTH})
    :followTrailerPose({trailerPose:trShape.pose,towEndPose:towShape.pose,towLength:towShape.length,trailerLength:trShape.length,distance,tongueLength:CAR_TRAILER_TONGUE_LENGTH});
  await deps.updatePose(trToken,nextPose,towShape.scale);
  await trailer.update({"system.speed":towActor.system.speed});
  const notes=[];
  const jackknifed=isJackknifed(towShape.pose.rotation,nextPose.rotation,{semi:false});
  const priorPhases=towActor.system.tow?.jackknifePhases??0;
  const previewCheck=jackknifeCheck({jackknifed,cause:"maneuver",priorPhases});
  const finalCheck=previewCheck.needsRoll?jackknifeCheck({jackknifed,cause:"maneuver",priorPhases,roll:(await deps.roll("1d6")).total}):previewCheck;
  const towPatch={"system.tow.jackknifePhases":finalCheck.phases};
  if(finalCheck.armorDestroyed&&(towActor.system.tow?.hitchArmor??0)>0) {
    towPatch["system.tow.hitchArmor"]=0;
    notes.push(`${towActor.name}: trailer jackknifed — hitch armor destroyed`);
  }
  await towActor.update(towPatch);
  if(finalCheck.jackknifed&&!finalCheck.rollDue) {
    notes.push(`${towActor.name}: trailer jackknifed (phase 1 of 2 before break roll)`);
  } else if(finalCheck.rollDue) {
    notes.push(`${towActor.name}: trailer jackknifed 2 consecutive phases — break check 1d6 ${finalCheck.roll}: ${finalCheck.breaks?"coupling snaps":"coupling holds"}`);
    if(finalCheck.breaks) {
      notes.push(...await detachTrailerInPlay(towActor,trailer,state,{reason:"jackknife break",roll:deps.roll,damageVehicle:deps.damageVehicle}));
      await deps.refreshPerformance(towActor);
    }
  }
  return notes;
}

/** End-of-turn step for loose car trailers: slows 15 mph/turn and takes tongue-ground damage at the new speed (p. 17). */
export async function looseTrailerEndTurn(actor,state,{roll,damageVehicle}) {
  if(!isCarTrailer(actor.system.design?.body)||actor.system.tow?.loose!==true)return [];
  const step=looseTrailerStep(actor.system.speed??0);
  await actor.update({"system.speed":step.speed,"system.tow.looseSpeed":step.speed,...(step.stopped?{"system.tow.loose":false}:{})});
  const notes=[`${actor.name}: loose trailer decelerates to ${step.speed} mph${step.stopped?" and stops":""}`];
  if(step.impactFormula!=="0") {
    const dmg=(await roll(step.impactFormula)).total;
    if(dmg>0&&damageVehicle)notes.push(await damageVehicle(actor,{side:"underbody",amount:dmg,cause:"looseTrailer"},state));
  }
  return notes;
}
