// SPDX-License-Identifier: GPL-3.0-only
// Tractor & 40-foot trailer coupling, detachment, and loose end-of-turn helpers
// (issue #28, Track B slice 3b; Compendium 1990 pp. 18-19, 62-64).
import {
  EMERGENCY_PLATE,FIFTH_WHEEL_DP,LANDING_LEG_DP,RIG_TOW_GEOMETRY,
  fifthWheelDamage,isFullTrailer,isSemiTrailer,isTractorBody,
  looseBigTrailerControl,looseBigTrailerImpactFormula,looseBigTrailerStep
} from "../rules/big-rigs.mjs";
import {coupledTrailerPose} from "../rules/trailer-movement.mjs";
import {crashResult} from "../rules/handling.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {confirmedWrite} from "./evening-out.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);

export function rigTowInit(design={}) {
  if(isTractorBody(design.body))return {"system.tow":{fifthWheelDP:FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelGuard:design.fifthWheelGuard??0,fifthWheelGuardMax:design.fifthWheelGuard??0,fifthWheelBroken:false}};
  if(isSemiTrailer(design.body))return {"system.tow":{kingpin:design.kingpin||"standard",kingpinBroken:false,landingLegDP:isFullTrailer(design)?0:LANDING_LEG_DP,landingLegMax:isFullTrailer(design)?0:LANDING_LEG_DP,emergencyPlateDP:design.emergencyPlate?EMERGENCY_PLATE.dp:0,emergencyPlateMax:design.emergencyPlate?EMERGENCY_PLATE.dp:0,emergencyPlateBroken:false,emergencyPlateDeployed:false}};
  return null;
}

/** GM between-encounters repair of a tractor's fifth wheel/guard or a 40' trailer's kingpin/legs/emergency plate. */
export async function repairRigCoupling(actor,user) {
  if(!user?.isGM)throw new Error("Only the GM can repair or replace a trailer coupling directly between encounters.");
  const body=actor.system.design?.body;
  if(isTractorBody(body)) {
    const guardMax=actor.system.design.fifthWheelGuard??0;
    const next={...(actor.system.tow??{}),fifthWheelDP:FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelBroken:false,fifthWheelGuard:guardMax,fifthWheelGuardMax:guardMax};
    await actor.update({"system.tow":replace(next)});
    return `${actor.name}: fifth wheel repaired/replaced (${FIFTH_WHEEL_DP} DP${guardMax?`, guard ${guardMax} pts`:""}).`;
  }
  const full=isFullTrailer(actor.system.design),legsMax=full?0:LANDING_LEG_DP,plateMax=actor.system.design.emergencyPlate?EMERGENCY_PLATE.dp:0;
  const next={...(actor.system.tow??{}),kingpin:actor.system.design.kingpin||"standard",kingpinBroken:false,landingLegDP:legsMax,landingLegMax:legsMax,landingLegsBroken:false,emergencyPlateDP:plateMax,emergencyPlateMax:plateMax,emergencyPlateBroken:false,emergencyPlateDeployed:false};
  await actor.update({"system.tow":replace(next)});
  return `${actor.name}: trailer kingpin${legsMax?`, landing legs (${legsMax} DP)`:""}${plateMax?`, emergency plate (${plateMax} DP)`:""} repaired/replaced.`;
}

/** Couple or uncouple a tractor and 40-foot trailer between encounters (Compendium 1990 pp. 62-63). */
export async function coupleTractorRig(actor,payload,user,deps,{coupledTrailerActor,towingActorOf}) {
  if(payload.uncouple===true) {
    const existing=coupledTrailerActor(actor);
    if(!existing&&!actor.system.tow?.trailerUuid)throw new Error("This vehicle is not currently towing a trailer.");
    const priorTow=structuredClone(actor.system.tow??{});
    const nextTow={fifthWheelDP:priorTow.fifthWheelDP??FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelBroken:Boolean(priorTow.fifthWheelBroken),fifthWheelGuard:priorTow.fifthWheelGuard??actor.system.design.fifthWheelGuard??0,fifthWheelGuardMax:actor.system.design.fifthWheelGuard??0};
    const first=await confirmedWrite(()=>actor.update({"system.tow":replace(nextTow)}),()=>!actor.system.tow?.trailerUuid);
    if(!first.saved)throw new Error("Uncoupling failed: towing vehicle record was not saved.");
    if(existing) {
      const nextTr={...(existing.system.tow??{}),towedBy:"",loose:false};
      const second=await confirmedWrite(()=>existing.update({"system.tow":replace(nextTr)}),()=>!existing.system.tow?.towedBy);
      if(!second.saved){await actor.update({"system.tow":replace(priorTow)}).catch(()=>{});throw new Error("Uncoupling failed: trailer record was not saved; coupling state restored.");}
    }
    await deps.refreshPerformance(actor);
    return `${actor.name}: uncoupled${existing?` ${existing.name}`:""}.`;
  }
  if(actor.system.tow?.fifthWheelBroken)throw new Error("Repair or replace the broken fifth wheel before coupling a trailer.");
  if(coupledTrailerActor(actor))throw new Error("Uncouple the current trailer before coupling another.");
  const trailer=payload.trailerUuid?await fromUuid(payload.trailerUuid):null;
  const trailerActor=trailer?.documentName==="Token"?trailer.actor:trailer;
  if(!trailerActor||trailerActor.type!=="vehicle"||!isSemiTrailer(trailerActor.system.design?.body))throw new Error("Choose a 40-foot trailer to couple to this tractor.");
  if(trailerActor.uuid===actor.uuid)throw new Error("A vehicle cannot tow itself.");
  if(!trailerActor.testUserPermission(user,"OWNER"))throw new Error("You must own the trailer to couple it.");
  if(towingActorOf(trailerActor))throw new Error("This trailer is already coupled to another tractor.");
  if(trailerActor.system.tow?.kingpinBroken)throw new Error("Repair the trailer's broken kingpin before coupling it.");
  const tractorStats=deps.designFor(actor),trailerStats=deps.designFor(trailerActor),combined=tractorStats.weight+trailerStats.weight;
  if(combined>tractorStats.plantLoad)throw new Error(`Combined rig weight (${combined} lb) exceeds ${actor.name}'s ${tractorStats.plantLoad} lb power plant load rating.`);
  const fwDP=actor.system.tow?.fifthWheelDP??FIFTH_WHEEL_DP,guardMax=actor.system.design.fifthWheelGuard??0,guardArmor=actor.system.tow?.fifthWheelGuard??guardMax;
  const full=isFullTrailer(trailerActor.system.design),legsMax=full?0:LANDING_LEG_DP,plateMax=trailerActor.system.design.emergencyPlate?EMERGENCY_PLATE.dp:0;
  const priorTow=structuredClone(actor.system.tow??{}),priorTr=structuredClone(trailerActor.system.tow??{});
  const towData={trailerUuid:trailerActor.uuid,fifthWheelDP:fwDP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelGuard:guardArmor,fifthWheelGuardMax:guardMax,fifthWheelBroken:false,jackknifePhases:0,jackknifeLastPhase:""};
  const trailerData={...priorTr,towedBy:actor.uuid,kingpin:trailerActor.system.design.kingpin||"standard",kingpinBroken:false,landingLegDP:priorTr.landingLegDP??legsMax,landingLegMax:legsMax,emergencyPlateDP:priorTr.emergencyPlateDP??plateMax,emergencyPlateMax:plateMax,emergencyPlateBroken:Boolean(priorTr.emergencyPlateBroken),emergencyPlateDeployed:false,loose:false};
  const first=await confirmedWrite(()=>actor.update({"system.tow":replace(towData)}),()=>actor.system.tow?.trailerUuid===trailerActor.uuid);
  if(!first.saved)throw new Error("Coupling failed: tractor record was not saved.");
  const second=await confirmedWrite(()=>trailerActor.update({"system.tow":replace(trailerData),"system.speed":actor.system.speed}),()=>trailerActor.system.tow?.towedBy===actor.uuid);
  if(!second.saved){await actor.update({"system.tow":replace(priorTow)}).catch(()=>{});throw new Error("Coupling failed: trailer record was not saved; tractor state restored.");}
  const resolveTok=a=>{try{const hit=deps.singleCounter(a);return typeof hit==="string"?foundry.utils.fromUuidSync?.(hit)??null:hit;}catch{return null;}};
  const towTok=resolveTok(actor),trTok=resolveTok(trailerActor);
  if(towTok&&trTok&&towTok.parent===trTok.parent) {
    const towShape=deps.tokenPose(towTok),trShape=deps.tokenPose(trTok);
    const pose=coupledTrailerPose(towShape.pose,towShape.length,trShape.length,RIG_TOW_GEOMETRY);
    await deps.updatePose(trTok,pose,towShape.scale);
  }
  await deps.refreshPerformance(actor);
  return `${actor.name}: coupled ${trailerActor.name} (combined ${combined} / ${tractorStats.plantLoad} lb plant rating; fifth wheel ${fwDP} DP${guardArmor?`, guard ${guardArmor} pts`:""}, ${trailerData.kingpin} kingpin).`;
}

export async function rollBigTrailerCT2(trailerActor,speed,state,travelHeading,roll,label) {
  const ct2Roll=(await roll("2d6")).total;
  let ct2=crashResult({table:2,dice:ct2Roll,speed,difficulty:1});
  if(ct2.followup===true){const ct1=crashResult({table:1,dice:(await roll("2d6")).total,speed,difficulty:1});ct2={...ct1,fishtail:ct2.angle,firePenalty:ct2.firePenalty};}
  const dir=(await roll("1d6")).total<=3?-1:1;
  const savedCrash={...ct2,direction:dir,travelHeading,notBefore:phaseStamp(state)+1,remaining:ct2.kind==="vault"?(await roll("1d6")).total:0};
  await trailerActor.update({"system.turnState.crash":replace(savedCrash),"system.turnState.firePenalty":ct2.firePenalty});
  return `${label}: Crash Table 2 (${ct2Roll}) -> ${ct2.kind}`;
}

/** Detach a 40-foot trailer from a tractor in play (Compendium 1990 pp. 19, 63-64). */
export async function detachBigRigTrailer(towActor,trailerActor,state,{reason,explosive=false,hitchDamageFormula=null,trailerRoll=false,ignition=false,travelHeading=0,direction=1,roll,damageVehicle}) {
  const signedSpeed=towActor.system.speed??0,absSpeed=Math.abs(signedSpeed);
  const priorTow=structuredClone(towActor.system.tow??{});
  const notes=[];
  const nextTow={...priorTow,trailerUuid:"",jackknifePhases:0,jackknifeLastPhase:""};
  if(hitchDamageFormula) {
    const dmg=Math.max(0,(await roll(hitchDamageFormula)).total);
    const res=fifthWheelDamage({amount:dmg,guardArmor:priorTow.fifthWheelGuard??towActor.system.design?.fifthWheelGuard??0,fifthWheelDP:priorTow.fifthWheelDP??FIFTH_WHEEL_DP});
    nextTow.fifthWheelGuard=res.guardRemaining;
    nextTow.fifthWheelDP=res.remainingDP;
    nextTow.fifthWheelBroken=Boolean(priorTow.fifthWheelBroken)||res.broken;
    notes.push(`fifth wheel takes ${dmg} (${hitchDamageFormula}): guard ${res.guardRemaining} left, fifth wheel ${res.remainingDP} DP left${nextTow.fifthWheelBroken?" (broken)":""}`);
  }
  const first=await confirmedWrite(()=>towActor.update({"system.tow":replace(nextTow)}),()=>!towActor.system.tow?.trailerUuid);
  if(!first.saved)throw new Error("Trailer detachment failed: tractor record was not saved.");
  if(!trailerActor)return notes;
  const loose=absSpeed>0,priorTr=structuredClone(trailerActor.system.tow??{});
  const full=isFullTrailer(trailerActor.system.design);
  const hasPlate=!full&&Boolean(trailerActor.system.design?.emergencyPlate)&&!priorTr.emergencyPlateBroken&&(priorTr.emergencyPlateDP??EMERGENCY_PLATE.dp)>0;
  const nextTrailer={...priorTr,towedBy:"",loose,looseSpeed:signedSpeed,rolling:Boolean(trailerRoll),kingpinBroken:Boolean(priorTr.kingpinBroken)||Boolean(explosive)||(loose&&!full&&!hasPlate),emergencyPlateDeployed:loose&&hasPlate};
  const trUpdate={"system.tow":replace(nextTrailer),"system.speed":signedSpeed};
  if(state?.active) {
    const currentPhase=`${state.id}:${state.turn}:${state.phase}`,towTurn=towActor.system.turnState??{};
    const consumed=towTurn.phase===currentPhase?Math.max(0,Number(towTurn.spent??0)):0;
    if(consumed>0) {
      const existingSpent=trailerActor.system.turnState?.phase===currentPhase?Math.max(0,Number(trailerActor.system.turnState.spent??0)):0;
      trUpdate["system.turnState.phase"]=currentPhase;
      trUpdate["system.turnState.spent"]=Math.max(existingSpent,consumed);
    }
  }
  if(trailerRoll&&loose) {
    trUpdate["system.turnState.crash"]=replace({kind:"roll",total:14,angle:90,distance:0,deceleration:20,damage:"1d6",ignition:Boolean(ignition),firePenalty:null,direction:direction<0?-1:1,travelHeading,notBefore:phaseStamp(state)+1,remaining:0});
  }
  const second=await confirmedWrite(()=>trailerActor.update(trUpdate),()=>!trailerActor.system.tow?.towedBy);
  if(!second.saved){await towActor.update({"system.tow":replace(priorTow)}).catch(()=>{});throw new Error("Trailer detachment failed: trailer record was not saved; coupling state restored.");}
  const rollCT2=async label=>notes.push(await rollBigTrailerCT2(trailerActor,signedSpeed,state,travelHeading,roll,label));
  if(!loose){notes.push(`${trailerActor.name} released at rest (${reason})`);return notes;}
  if(full) {
    notes.push(`${trailerActor.name} (full trailer) rolls free at ${signedSpeed} mph (${reason}; slows 5 mph/turn)`);
    if(trailerRoll)notes.push(`${trailerActor.name} enters a roll`);
    else {
      const ctrl=looseBigTrailerControl({speed:signedSpeed,fullTrailer:true});
      const checked=ctrl.needsRoll?looseBigTrailerControl({speed:signedSpeed,fullTrailer:true,roll:(await roll("1d6")).total}):ctrl;
      if(checked.success)notes.push(`loose full trailer control at HC 1: ${ctrl.needsRoll?`1d6 vs ${checked.target}, `:""}kept straight`);
      else await rollCT2("loose full trailer control at HC 1 failed");
    }
  } else if(hasPlate) {
    notes.push(`${trailerActor.name} drops onto its emergency plate at ${signedSpeed} mph (${reason}; no skid damage, kingpin intact, slows 30 mph/turn)`);
    if(trailerRoll)notes.push(`${trailerActor.name} enters a roll`);
    else {
      const ctrl=looseBigTrailerControl({speed:signedSpeed,emergencyPlate:true});
      const checked=ctrl.needsRoll?looseBigTrailerControl({speed:signedSpeed,emergencyPlate:true,roll:(await roll("1d6")).total}):ctrl;
      if(checked.success)notes.push(`emergency plate control at HC -6: ${ctrl.needsRoll?`1d6 vs ${checked.target}, `:""}kept straight`);
      else await rollCT2("emergency plate control at HC -6 failed");
    }
  } else {
    const formula=looseBigTrailerImpactFormula(signedSpeed),impact=formula!=="0"?(await roll(formula)).total:0;
    notes.push(`${trailerActor.name} drops onto the road at ${signedSpeed} mph (${reason}): kingpin breaks, nose takes ${impact} (${formula}) to front underbody`);
    if(impact>0&&damageVehicle)notes.push(await damageVehicle(trailerActor,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
    if(trailerRoll)notes.push(`${trailerActor.name} enters a roll`);
    else await rollCT2("unprotected loose semi-trailer");
  }
  return notes;
}

/** End-of-turn step for a loose 40-foot semi-trailer or full trailer (Compendium 1990 pp. 19, 64). */
export async function looseBigTrailerTurnEnd(actor,state,{roll,damageVehicle}) {
  const ts=actor.system.turnState??{};
  if(ts.airborne||ts.falling||(ts.crash?.kind==="vault"&&ts.crash.started))return [];
  if(["spin","roll"].includes(ts.crash?.kind)) {
    if((actor.system.speed??0)===0)await actor.update({"system.tow.loose":false,"system.tow.looseSpeed":0});
    return [];
  }
  const full=isFullTrailer(actor.system.design);
  const plate=!full&&Boolean(actor.system.tow?.emergencyPlateDeployed)&&!actor.system.tow?.emergencyPlateBroken&&(actor.system.tow?.emergencyPlateDP??0)>0;
  const step=looseBigTrailerStep(actor.system.speed??0,{fullTrailer:full,emergencyPlate:plate});
  await actor.update({"system.speed":step.speed,"system.tow.looseSpeed":step.speed,...(step.stopped?{"system.tow.loose":false}:{})});
  const label=full?"loose full trailer":plate?"emergency-plate semi-trailer":"loose semi-trailer";
  const notes=[`${actor.name}: ${label} decelerates to ${step.speed} mph${step.stopped?" and stops":""}`];
  if(step.impactFormula!=="0") {
    const impact=(await roll(step.impactFormula)).total;
    notes.push(`road scrape deals ${impact} (${step.impactFormula}) to front underbody`);
    if(impact>0&&damageVehicle)notes.push(await damageVehicle(actor,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
  }
  return notes;
}
