// SPDX-License-Identifier: GPL-3.0-only
// Car trailer coupling, in-play release, hitch/tongue damage, linked two-counter
// movement following, Crash Table 3 trailer detachment, and loose trailer turn-end
// resolution (issue #28, Track B slice 2; Compendium 1990 pp. 11, 16-17, 58-59).
import {TRAILER_HITCHES,isCarTrailer,trailerTongueDP} from "../rules/car-trailers.mjs";
import {RIG_TOW_GEOMETRY,isSemiTrailer,isTractorBody} from "../rules/big-rigs.mjs";
import {coupleTractorRig,detachBigRigTrailer,looseBigTrailerTurnEnd,repairRigCoupling} from "./rig-tow.mjs";
import {
  CAR_TRAILER_TONGUE_LENGTH,coupledTrailerPose,fishtailTrailerPose,followTrailerPose,
  followTrailerReverse,hitchDamage,isJackknifed,jackknifeCheck,looseTrailerControl,
  looseTrailerImpactFormula,looseTrailerStep
} from "../rules/trailer-movement.mjs";
import {crashResult} from "../rules/handling.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {movementSchedule} from "../rules/movement.mjs";
import {isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {counterCorners,overlaps,sweptPoses} from "../rules/geometry.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {finite} from "../rules/validation.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const isAnyTrailer=body=>isCarTrailer(body)||isSemiTrailer(body);

/** Active coupled trailer actor (car trailer or 40' trailer) for a towing vehicle, or null. */
export function coupledTrailerActor(towActor) {
  const body=towActor?.system?.design?.body;
  if(!towActor||towActor.type!=="vehicle"||isAnyTrailer(body))return null;
  const uuid=towActor.system?.tow?.trailerUuid;
  if(!uuid||uuid===towActor.uuid)return null;
  const trailer=foundry.utils.fromUuidSync?.(uuid)??game.actors?.find?.(a=>a.uuid===uuid)??null;
  if(!trailer||trailer.type!=="vehicle"||trailer.uuid===towActor.uuid||trailer.system?.tow?.towedBy!==towActor.uuid)return null;
  return isTractorBody(body)?(isSemiTrailer(trailer.system?.design?.body)?trailer:null):(isCarTrailer(trailer.system?.design?.body)?trailer:null);
}

/** Active towing vehicle actor for a coupled car trailer or 40' trailer, or null. */
export function towingActorOf(trailerActor) {
  const body=trailerActor?.system?.design?.body;
  if(!trailerActor||trailerActor.type!=="vehicle"||!isAnyTrailer(body))return null;
  const uuid=trailerActor.system?.tow?.towedBy;
  if(!uuid||uuid===trailerActor.uuid)return null;
  const tow=foundry.utils.fromUuidSync?.(uuid)??game.actors?.find?.(a=>a.uuid===uuid)??null;
  if(!tow||tow.type!=="vehicle"||tow.uuid===trailerActor.uuid||tow.system?.tow?.trailerUuid!==trailerActor.uuid)return null;
  return isSemiTrailer(body)?(isTractorBody(tow.system?.design?.body)?tow:null):(!isAnyTrailer(tow.system?.design?.body)&&!isTractorBody(tow.system?.design?.body)?tow:null);
}

/** Couple, uncouple, or repair/replace hitch/tongue between encounters (Compendium 1990 pp. 16, 58-59). */
export async function coupleTrailer(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  if(state.active)throw new Error("Couple, uncouple or repair a trailer coupling between encounters (use releaseTrailer during an encounter).");
  // Between-encounters GM hitch or tongue reset/replacement so a broken coupling can be restored cleanly.
  if(payload.repair===true) {
    if(isTractorBody(actor.system.design?.body)||isSemiTrailer(actor.system.design?.body))return repairRigCoupling(actor,user);
    if(!user?.isGM)throw new Error("Only the GM can repair or replace a trailer hitch or tongue directly between encounters.");
    if(isCarTrailer(actor.system.design?.body)) {
      const tongueMax=trailerTongueDP(actor.system.design.body,actor.system.design.chassis);
      const next={...(actor.system.tow??{}),tongueDP:tongueMax,tongueMax,tongueBroken:false};
      await actor.update({"system.tow":replace(next)});
      return `${actor.name}: trailer tongue repaired/replaced (${tongueMax} DP).`;
    }
    const hitch=actor.system.design?.hitch;
    if(!hitch||!Object.hasOwn(TRAILER_HITCHES,hitch))throw new Error("This vehicle has no trailer hitch to repair.");
    const hitchMax=TRAILER_HITCHES[hitch][3],hitchArmorMax=actor.system.design.hitchArmor??0;
    const next={...(actor.system.tow??{}),hitchDP:hitchMax,hitchMax,hitchBroken:false,hitchArmor:hitchArmorMax,hitchArmorMax};
    await actor.update({"system.tow":replace(next)});
    return `${actor.name}: trailer hitch repaired/replaced (${hitchMax} DP${hitchArmorMax?`, hitch armor ${hitchArmorMax} pts`:""}).`;
  }
  if(isAnyTrailer(actor.system.design?.body))throw new Error("Couple or uncouple a trailer from the towing vehicle.");
  if(isTractorBody(actor.system.design?.body))return coupleTractorRig(actor,payload,user,deps,{coupledTrailerActor,towingActorOf});
  if(payload.uncouple===true) {
    const existing=coupledTrailerActor(actor);
    if(!existing&&!actor.system.tow?.trailerUuid)throw new Error("This vehicle is not currently towing a trailer.");
    const hitchMax=TRAILER_HITCHES[actor.system.design.hitch]?.[3]??0;
    const hitchDP=actor.system.tow?.hitchDP??hitchMax;
    const hitchBroken=Boolean(actor.system.tow?.hitchBroken);
    const hitchArmor=actor.system.tow?.hitchArmor??actor.system.design.hitchArmor??0;
    const priorTow=structuredClone(actor.system.tow??{});
    const nextTow=actor.system.design.hitch?{hitchDP,hitchMax,hitchBroken,hitchArmor,hitchArmorMax:actor.system.design.hitchArmor??0}:{};
    const first=await confirmedWrite(()=>actor.update({"system.tow":replace(nextTow)}),()=>!actor.system.tow?.trailerUuid);
    if(!first.saved)throw new Error("Uncoupling failed: towing vehicle record was not saved.");
    if(existing) {
      const tongueMax=trailerTongueDP(existing.system.design.body,existing.system.design.chassis);
      const nextTr={tongueDP:existing.system.tow?.tongueDP??tongueMax,tongueMax,tongueBroken:Boolean(existing.system.tow?.tongueBroken)};
      const second=await confirmedWrite(()=>existing.update({"system.tow":replace(nextTr)}),()=>!existing.system.tow?.towedBy);
      if(!second.saved) {
        await actor.update({"system.tow":replace(priorTow)}).catch(()=>{});
        throw new Error("Uncoupling failed: trailer record was not saved; coupling state restored.");
      }
    }
    await deps.refreshPerformance(actor);
    return `${actor.name}: uncoupled${existing?` ${existing.name}`:""}.`;
  }
  const hitch=actor.system.design?.hitch;
  if(!hitch||!Object.hasOwn(TRAILER_HITCHES,hitch))throw new Error("Install a trailer hitch on the towing vehicle first.");
  if(actor.system.tow?.hitchBroken)throw new Error("Repair or replace the broken hitch before coupling a trailer.");
  if(coupledTrailerActor(actor))throw new Error("Uncouple the current trailer before coupling another.");
  const trailer=payload.trailerUuid?await fromUuid(payload.trailerUuid):null;
  const trailerActor=trailer?.documentName==="Token"?trailer.actor:trailer;
  if(trailerActor?.type==="vehicle"&&isSemiTrailer(trailerActor.system.design?.body))throw new Error("A 40-foot trailer must be coupled to a tractor's fifth wheel.");
  if(!trailerActor||trailerActor.type!=="vehicle"||!isCarTrailer(trailerActor.system.design?.body))throw new Error("Choose a car trailer to couple.");
  if(trailerActor.uuid===actor.uuid)throw new Error("A vehicle cannot tow itself.");
  if(!trailerActor.testUserPermission(user,"OWNER"))throw new Error("You must own the trailer to couple it.");
  // Only refuse if the recorded towing vehicle still exists and is actively linked; recover automatically if deleted.
  if(towingActorOf(trailerActor))throw new Error("This trailer is already coupled to another vehicle.");
  if(trailerActor.system.tow?.tongueBroken)throw new Error("Repair the trailer's broken tongue before coupling it.");
  const trailerStats=deps.designFor(trailerActor),maxLoad=TRAILER_HITCHES[hitch][2];
  if(trailerStats.weight>maxLoad)throw new Error(`${trailerActor.name} weighs ${trailerStats.weight} lb, exceeding the ${hitch} hitch's ${maxLoad} lb load rating.`);
  const hitchMax=TRAILER_HITCHES[hitch][3];
  const hitchDP=actor.system.tow?.hitchDP??hitchMax;
  const hitchArmorMax=actor.system.design.hitchArmor??0;
  const hitchArmor=actor.system.tow?.hitchArmor??hitchArmorMax;
  const tongueMax=trailerTongueDP(trailerActor.system.design.body,trailerActor.system.design.chassis);
  const tongueDP=trailerActor.system.tow?.tongueDP??tongueMax;
  const priorTow=structuredClone(actor.system.tow??{});
  const towData={trailerUuid:trailerActor.uuid,hitch,release:actor.system.design.hitchRelease||"",hitchDP,hitchMax,hitchArmor,hitchArmorMax,jackknifePhases:0,jackknifeLastPhase:"",hitchBroken:false};
  const trailerData={towedBy:actor.uuid,tongueDP,tongueMax,tongueBroken:false,loose:false};
  const first=await confirmedWrite(()=>actor.update({"system.tow":replace(towData)}),()=>actor.system.tow?.trailerUuid===trailerActor.uuid);
  if(!first.saved)throw new Error("Coupling failed: towing vehicle record was not saved.");
  const second=await confirmedWrite(()=>trailerActor.update({"system.tow":replace(trailerData),"system.speed":actor.system.speed}),()=>trailerActor.system.tow?.towedBy===actor.uuid);
  if(!second.saved) {
    await actor.update({"system.tow":replace(priorTow)}).catch(()=>{});
    throw new Error("Coupling failed: trailer record was not saved; towing vehicle restored.");
  }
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

/** Detach a trailer in play (from release, broken hitch/tongue, Crash Table 3, or jackknife break) and resolve loose-trailer effects. */
export async function detachTrailerInPlay(towActor,trailerActor,state,{reason,explosive=false,hitchDamageFormula=null,trailerRoll=false,ignition=false,travelHeading=0,direction=1,roll,damageVehicle}) {
  if(isTractorBody(towActor.system.design?.body)||isSemiTrailer(trailerActor?.system?.design?.body)) {
    return detachBigRigTrailer(towActor,trailerActor,state,{reason,explosive,hitchDamageFormula,trailerRoll,ignition,travelHeading,direction,roll,damageVehicle});
  }
  const ruleset=activeRuleset(state),crashFormula=isDeluxeRuleset(ruleset)?"1d6":"2d6";
  const signedSpeed=towActor.system.speed??0,absSpeed=Math.abs(signedSpeed);
  const priorTow=structuredClone(towActor.system.tow??{});
  const notes=[];
  const nextTow={...priorTow,trailerUuid:"",jackknifePhases:0,jackknifeLastPhase:""};
  if(explosive) {
    nextTow.hitchBroken=true;
    nextTow.hitchDP=0;
  } else if(hitchDamageFormula) {
    const raw=(await roll(hitchDamageFormula)).total;
    const dmg=Math.max(0,raw);
    const hitchMax=TRAILER_HITCHES[towActor.system.design?.hitch]?.[3]??0;
    const res=hitchDamage({amount:dmg,hitchArmor:priorTow.hitchArmor??towActor.system.design?.hitchArmor??0,targetDP:priorTow.hitchDP??hitchMax});
    nextTow.hitchArmor=res.armorRemaining;
    nextTow.hitchDP=res.remainingDP;
    nextTow.hitchBroken=Boolean(priorTow.hitchBroken)||res.broken;
    notes.push(`hitch takes ${dmg} (${hitchDamageFormula}): armor ${res.armorRemaining} left, hitch ${res.remainingDP} DP left${nextTow.hitchBroken?" (broken)":""}`);
  }
  const first=await confirmedWrite(()=>towActor.update({"system.tow":replace(nextTow)}),()=>!towActor.system.tow?.trailerUuid);
  if(!first.saved)throw new Error("Trailer detachment failed: towing vehicle record was not saved.");
  if(trailerActor) {
    const loose=absSpeed>0;
    const priorTr=structuredClone(trailerActor.system.tow??{});
    const nextTrailer={...priorTr,towedBy:"",loose,looseSpeed:signedSpeed,rolling:Boolean(trailerRoll)};
    const trUpdate={"system.tow":replace(nextTrailer),"system.speed":signedSpeed};
    // Preserve movement already consumed while following the towing vehicle in this phase so detaching never grants extra phase movement.
    if(state?.active) {
      const currentPhase=`${state.id}:${state.turn}:${state.phase}`;
      const towTurn=towActor.system.turnState??{};
      const consumed=towTurn.phase===currentPhase?Math.max(0,Number(towTurn.spent??0)):0;
      if(consumed>0) {
        const existingSpent=trailerActor.system.turnState?.phase===currentPhase?Math.max(0,Number(trailerActor.system.turnState.spent??0)):0;
        trUpdate["system.turnState.phase"]=currentPhase;
        trUpdate["system.turnState.spent"]=Math.max(existingSpent,consumed);
      }
    }
    if(trailerRoll&&loose) {
      trUpdate["system.turnState.crash"]=replace({
        kind:"roll",total:14,angle:90,distance:0,deceleration:20,damage:"1d6",
        ignition:Boolean(ignition),firePenalty:null,direction:direction<0?-1:1,
        travelHeading,notBefore:phaseStamp(state,ruleset)+1,remaining:0
      });
    }
    const second=await confirmedWrite(()=>trailerActor.update(trUpdate),()=>!trailerActor.system.tow?.towedBy);
    if(!second.saved) {
      await towActor.update({"system.tow":replace(priorTow)}).catch(()=>{});
      throw new Error("Trailer detachment failed: trailer record was not saved; coupling state restored.");
    }
    if(loose) {
      const formula=looseTrailerImpactFormula(signedSpeed);
      const impact=formula!=="0"?(await roll(formula)).total:0;
      const tongueDP=trailerActor.system.tow?.tongueDP??trailerTongueDP(trailerActor.system.design.body,trailerActor.system.design.chassis);
      const tongueHit=Math.min(tongueDP,impact),underbodyDamage=Math.max(0,impact-tongueHit);
      const remainingTongue=tongueDP-tongueHit;
      await trailerActor.update({"system.tow.tongueDP":remainingTongue,"system.tow.tongueBroken":Boolean(trailerActor.system.tow?.tongueBroken)||remainingTongue===0});
      notes.push(`${trailerActor.name} comes loose at ${signedSpeed} mph (${reason}): tongue hits ground for ${impact} (${formula}), ${tongueHit} to tongue (${remainingTongue} DP left)${underbodyDamage?`, ${underbodyDamage} excess to underbody`:""}`);
      if(underbodyDamage>0&&damageVehicle) {
        notes.push(await damageVehicle(trailerActor,{side:"underbody",amount:underbodyDamage,cause:"looseTrailer"},state));
      }
      if(trailerRoll) {
        notes.push(`${trailerActor.name} enters a roll`);
      } else {
        const ctrl=looseTrailerControl({speed:signedSpeed,ruleset});
        const checked=ctrl.needsRoll?looseTrailerControl({speed:signedSpeed,roll:(await roll("1d6")).total,ruleset}):ctrl;
        if(checked.success) {
          notes.push(`loose trailer control at HC -1: ${ctrl.needsRoll?`1d6 vs ${checked.target}, `:""}kept straight (slows 15 mph/turn)`);
        } else {
          const ct2Roll=(await roll(crashFormula)).total;
          let ct2=crashResult({table:2,dice:ct2Roll,speed:signedSpeed,difficulty:1,ruleset});
          if(ct2.followup===true) {
            const ct1=crashResult({table:1,dice:(await roll(crashFormula)).total,speed:signedSpeed,difficulty:1,ruleset});
            ct2={...ct1,fishtail:ct2.angle,firePenalty:ct2.firePenalty};
          }
          const dir=(await roll("1d6")).total<=3?-1:1;
          const savedCrash={...ct2,direction:dir,travelHeading,notBefore:phaseStamp(state,ruleset)+1,remaining:ct2.kind==="vault"?(await roll("1d6")).total:0};
          await trailerActor.update({"system.turnState.crash":replace(savedCrash),"system.turnState.firePenalty":ct2.firePenalty});
          notes.push(`loose trailer control at HC -1: lost control, Crash Table 2 (${ct2Roll}) -> ${ct2.kind}`);
        }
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
  const tractor=isTractorBody(actor.system.design?.body);
  const releaseType=tractor?(trailer.system.tow?.kingpin||trailer.system.design?.kingpin||"standard"):(actor.system.tow?.release||actor.system.design?.hitchRelease||"");
  if(!["explosive","quickRelease"].includes(releaseType))throw new Error(tractor?"In-play cab release requires an explosive or quick-release kingpin.":"In-play release requires an explosive or quick-release hitch.");
  const person=deps.crewActor(actor,payload.person,"driver");
  if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
  if(deps.barredPassenger(actor.system,person.id))throw new Error("Passengers cannot release the trailer hitch.");
  const key=deps.turnKey(state),priorFired=person.system.lastFired??"";
  if(priorFired===key)throw new Error("This crew member has already used this turn's firing action.");
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw new Error("The firing action was not recorded; the trailer was not released.");
  let notes;
  try {
    notes=await detachTrailerInPlay(actor,trailer,state,{reason:`${releaseType==="explosive"?"explosive":"quick-release"} ${tractor?"kingpin":"hitch"}`,explosive:releaseType==="explosive",travelHeading:deps.travelHeading?.(actor)??0,roll:deps.roll,damageVehicle:deps.damageVehicle});
  } catch(error) {
    await person.update({"system.lastFired":priorFired}).catch(()=>{});
    throw error;
  }
  await deps.refreshPerformance(actor);
  return `${actor.name}: ${person.name} triggers ${releaseType==="explosive"?"explosive":"quick-release"} ${tractor?"kingpin":"hitch"}. ${notes.join("; ")}.`;
}

/** Apply damage targeted at a vehicle's hitch or attached trailer tongue (Compendium 1990 pp. 58-59). */
export async function damageHitch(actor,payload,state,user,deps) {
  deps.requireGM?.(user);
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
  if(result.broken&&trailer) {
    if(state.active) {
      notes.push(...await detachTrailerInPlay(actor,trailer,state,{reason:`${target} destroyed`,travelHeading:deps.travelHeading?.(actor)??0,roll:deps.roll,damageVehicle:deps.damageVehicle}));
    } else {
      // Between encounters, breaking the hitch or tongue still cleanly unlinks both vehicles at rest.
      await actor.update({"system.tow.trailerUuid":"","system.tow.jackknifePhases":0,"system.tow.jackknifeLastPhase":""});
      await trailer.update({"system.tow.towedBy":"","system.tow.loose":false});
      notes.push(`${trailer.name} detached (${target} destroyed)`);
    }
    await deps.refreshPerformance(actor);
  }
  return notes.join("; ");
}

/** Moves a coupled trailer token to follow the towing vehicle (or fishtail on Crash Table 3), checking jackknifing (pp. 11, 16-17). */
export async function followCoupledTrailer(towActor,towToken,movePayload,state,deps) {
  const trailer=coupledTrailerActor(towActor);
  if(!trailer)return [];
  const trToken=deps.encounterCounter(trailer);
  if(!trToken||trToken.parent!==towToken.parent)return [];
  const semi=isTractorBody(towActor.system.design?.body)||isSemiTrailer(trailer.system.design?.body);
  const geom=semi?RIG_TOW_GEOMETRY:{tongueLength:CAR_TRAILER_TONGUE_LENGTH,hitchOffset:null};
  const towShape=deps.tokenPose(towToken),trShape=deps.tokenPose(trToken);
  const reverse=(towActor.system.speed??0)<0;
  const distance=movePayload.distance??1;
  let nextPose=trShape.pose;
  if(distance>0) {
    nextPose=reverse
      ?followTrailerReverse({trailerPose:trShape.pose,towEndPose:towShape.pose,towLength:towShape.length,trailerLength:trShape.length,distance,...geom})
      :followTrailerPose({trailerPose:trShape.pose,towEndPose:towShape.pose,towLength:towShape.length,trailerLength:trShape.length,distance,...geom});
  } else if(movePayload.kind==="pivot") {
    nextPose=coupledTrailerPose(towShape.pose,towShape.length,trShape.length,{rotation:trShape.pose.rotation,...geom});
  }
  const fishtailShift=movePayload.trailerFishtail??0;
  if(fishtailShift>0) {
    nextPose=fishtailTrailerPose({trailerPose:nextPose,towPose:towShape.pose,towLength:towShape.length,trailerLength:trShape.length,shift:fishtailShift,direction:movePayload.direction??1,...geom});
  }
  const fullPath=sweptPoses(trShape.pose,nextPose);
  let finalPose=nextPose,contactPath=fullPath;
  const notes=[];
  const met=deps.vehicleContact?.(trToken,fullPath)??null;
  if(met) {
    const hitIndex=fullPath.findIndex(pose=>overlaps(counterCorners(pose,trShape.length,trShape.width),counterCorners(met.pose,met.length,met.width)));
    if(hitIndex>=0){finalPose=fullPath[hitIndex];contactPath=fullPath.slice(0,hitIndex+1);}
    notes.push(`${trailer.name} contacts ${met.name}; resolve the collision`);
  }
  await deps.updatePose(trToken,finalPose,towShape.scale);
  await trailer.update({"system.speed":towActor.system.speed});
  if(deps.travelContacts&&contactPath.length>1) {
    const trOutcome={};
    const roadNotes=await deps.travelContacts(trailer,trToken,contactPath,trOutcome);
    if(trOutcome.end){finalPose=trOutcome.end;await deps.updatePose(trToken,finalPose,towShape.scale);}
    if(roadNotes?.length)notes.push(...roadNotes);
  }
  if(fishtailShift>0)notes.push(`${trailer.name} fishtails ${fishtailShift}"`);
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const cause=movePayload.cause==="fishtail"||fishtailShift>0?"fishtail":"maneuver";
  const jackknifed=isJackknifed(towShape.pose.rotation,finalPose.rotation,{semi,ruleset});
  const currentPhase=deps.phaseKey?deps.phaseKey(state):`${state.id}:${state.turn}:${state.phase}`;
  const rawPrior=towActor.system.tow?.jackknifePhases??0;
  const lastPhase=towActor.system.tow?.jackknifeLastPhase??"";
  const samePhase=lastPhase===currentPhase;
  // Reset consecutive jackknife phase count only if an intervening phase with non-zero movement allowance elapsed without a jackknifed move.
  let priorPhases=rawPrior;
  if(!samePhase&&rawPrior>0) {
    const parts=String(lastPhase).split(":");
    const lastTurn=Number(parts[parts.length-2]),lastP=Number(parts[parts.length-1]);
    const sameEnc=parts.slice(0,-2).join(":")===String(state.id??"");
    const lastStamp=sameEnc&&Number.isInteger(lastTurn)&&Number.isInteger(lastP)&&lastTurn>=1&&lastP>=1&&lastP<=perTurn?phaseStamp({turn:lastTurn,phase:lastP},ruleset):null;
    const nowStamp=phaseStamp(state,ruleset);
    if(lastStamp===null||nowStamp<=lastStamp) {
      priorPhases=0;
    } else if(nowStamp-lastStamp>1) {
      const schedule=movementSchedule(towActor.system.speed??0,{ruleset});
      let skippedMovePhase=false;
      for(let s=lastStamp+1;s<nowStamp;s++) {
        if((schedule[s%perTurn]??0)>0){skippedMovePhase=true;break;}
      }
      if(skippedMovePhase)priorPhases=0;
    }
  }
  // Two sub-inch moves in the same phase do not double-count or double-roll jackknife checks (Compendium pp. 17-18).
  const alreadyCheckedThisPhase=jackknifed&&cause==="maneuver"&&samePhase&&(isDeluxeRuleset(ruleset)||priorPhases>0);
  const previewCheck=alreadyCheckedThisPhase
    ?{jackknifed:true,phases:priorPhases,armorDestroyed:!isDeluxeRuleset(ruleset),rollDue:false,breaks:false}
    :jackknifeCheck({jackknifed,cause,priorPhases,semi,ruleset});
  const finalCheck=previewCheck.needsRoll?jackknifeCheck({jackknifed,cause,priorPhases,semi,roll:(await deps.roll("1d6")).total,ruleset}):previewCheck;
  const towPatch={"system.tow.jackknifePhases":finalCheck.phases,"system.tow.jackknifeLastPhase":finalCheck.jackknifed?currentPhase:""};
  if(finalCheck.armorDestroyed&&semi&&(towActor.system.tow?.fifthWheelGuard??0)>0) {
    towPatch["system.tow.fifthWheelGuard"]=0;
    notes.push(`${towActor.name}: rig jackknifed at 90° — fifth wheel guard destroyed`);
  } else if(finalCheck.armorDestroyed&&!semi&&(towActor.system.tow?.hitchArmor??0)>0) {
    towPatch["system.tow.hitchArmor"]=0;
    notes.push(`${towActor.name}: trailer jackknifed — hitch armor destroyed`);
  }
  await towActor.update(towPatch);
  if(finalCheck.jackknifed&&!finalCheck.rollDue&&!alreadyCheckedThisPhase) {
    notes.push(`${towActor.name}: trailer jackknifed (phase 1 of 2 before break roll)`);
  } else if(finalCheck.rollDue) {
    notes.push(`${towActor.name}: ${semi?"rig jackknifed (90°)":"trailer jackknifed ("+(cause==="fishtail"?"fishtail":"2 consecutive phases")+")"} — break check 1d6 ${finalCheck.roll}: ${finalCheck.breaks?"coupling snaps":"coupling holds"}`);
    if(finalCheck.breaks) {
      if(semi){await trailer.update({"system.tow.kingpinBroken":true});notes.push(`${trailer.name}'s kingpin snaps`);}
      // Compendium 1990 p. 17: whichever has fewer DP (hitch or tongue) breaks; tie breaks tongue.
      const hitchDP=semi?0:(towActor.system.tow?.hitchDP??TRAILER_HITCHES[towActor.system.design?.hitch]?.[3]??0);
      const tongueDP=semi?0:(trailer.system.tow?.tongueDP??trailerTongueDP(trailer.system.design.body,trailer.system.design.chassis));
      const breakHitch=!semi&&hitchDP<tongueDP;
      if(breakHitch) {
        await towActor.update({"system.tow.hitchDP":0,"system.tow.hitchBroken":true});
        notes.push(`${towActor.name}'s hitch breaks (fewer DP than tongue)`);
      } else if(!semi) {
        await trailer.update({"system.tow.tongueDP":0,"system.tow.tongueBroken":true});
        notes.push(`${trailer.name}'s tongue breaks`);
      }
      notes.push(...await detachTrailerInPlay(towActor,trailer,state,{reason:semi?"90-degree jackknife break":"jackknife break",travelHeading:(towShape.pose.rotation+(reverse?180:0))%360,roll:deps.roll,damageVehicle:deps.damageVehicle}));
      await deps.refreshPerformance(towActor);
    }
  }
  return notes;
}

/** End-of-turn step for loose car trailers: slows 15 mph/turn (preserving sign) and takes tongue-ground damage at the new speed (p. 17). */
export async function looseTrailerEndTurn(actor,state,{roll,damageVehicle}) {
  if(isSemiTrailer(actor.system.design?.body)&&actor.system.tow?.loose===true)return looseBigTrailerTurnEnd(actor,state,{roll,damageVehicle});
  if(!isCarTrailer(actor.system.design?.body)||actor.system.tow?.loose!==true)return [];
  const ts=actor.system.turnState??{};
  if(ts.airborne||ts.falling||(ts.crash?.kind==="vault"&&ts.crash.started))return [];
  // A rolling loose trailer already takes 20 mph/turn roll deceleration; only a controlled loose trailer slows 15 mph/turn (p. 17).
  if(["spin","roll"].includes(ts.crash?.kind)) {
    if((actor.system.speed??0)===0)await actor.update({"system.tow.loose":false,"system.tow.looseSpeed":0});
    return [];
  }
  const step=looseTrailerStep(actor.system.speed??0);
  await actor.update({"system.speed":step.speed,"system.tow.looseSpeed":step.speed,...(step.stopped?{"system.tow.loose":false}:{})});
  const notes=[`${actor.name}: loose trailer decelerates to ${step.speed} mph${step.stopped?" and stops":""}`];
  if(step.impactFormula!=="0") {
    const impact=(await roll(step.impactFormula)).total;
    const tongueDP=actor.system.tow?.tongueDP??0;
    const tongueHit=Math.min(tongueDP,impact),underbodyDamage=Math.max(0,impact-tongueHit);
    if(tongueHit>0) {
      const rem=tongueDP-tongueHit;
      await actor.update({"system.tow.tongueDP":rem,"system.tow.tongueBroken":Boolean(actor.system.tow?.tongueBroken)||rem===0});
      notes.push(`tongue absorbs ${tongueHit} (${rem} DP left)`);
    }
    if(underbodyDamage>0&&damageVehicle)notes.push(await damageVehicle(actor,{side:"underbody",amount:underbodyDamage,cause:"looseTrailer"},state));
  }
  return notes;
}
