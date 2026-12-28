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
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {confirmedWrite} from "./evening-out.mjs";

const replace=v=>new foundry.data.operators.ForcedReplacement(v);

export function rigTowInit(d={}) {
  if(isTractorBody(d.body))return {"system.tow":{fifthWheelDP:FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelGuard:d.fifthWheelGuard??0,fifthWheelGuardMax:d.fifthWheelGuard??0,fifthWheelBroken:false}};
  if(isSemiTrailer(d.body))return {"system.tow":{kingpin:d.kingpin||"standard",kingpinBroken:false,landingLegDP:isFullTrailer(d)?0:LANDING_LEG_DP,landingLegMax:isFullTrailer(d)?0:LANDING_LEG_DP,emergencyPlateDP:d.emergencyPlate?EMERGENCY_PLATE.dp:0,emergencyPlateMax:d.emergencyPlate?EMERGENCY_PLATE.dp:0,emergencyPlateBroken:false,emergencyPlateDeployed:false}};
  return null;
}

export async function repairRigCoupling(actor,user) {
  if(!user?.isGM)throw new Error("Only the GM can repair or replace a trailer coupling directly between encounters.");
  const d=actor.system.design??{};
  if(isTractorBody(d.body)) {
    const g=d.fifthWheelGuard??0;
    await actor.update({"system.tow":replace({...(actor.system.tow??{}),fifthWheelDP:FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelBroken:false,fifthWheelGuard:g,fifthWheelGuardMax:g})});
    return `${actor.name}: fifth wheel repaired/replaced (${FIFTH_WHEEL_DP} DP${g?`, guard ${g} pts`:""}).`;
  }
  const legs=isFullTrailer(d)?0:LANDING_LEG_DP,plate=d.emergencyPlate?EMERGENCY_PLATE.dp:0;
  await actor.update({"system.tow":replace({...(actor.system.tow??{}),kingpin:d.kingpin||"standard",kingpinBroken:false,landingLegDP:legs,landingLegMax:legs,landingLegsBroken:false,emergencyPlateDP:plate,emergencyPlateMax:plate,emergencyPlateBroken:false,emergencyPlateDeployed:false})});
  return `${actor.name}: trailer kingpin${legs?`, landing legs (${legs} DP)`:""}${plate?`, emergency plate (${plate} DP)`:""} repaired/replaced.`;
}

export async function coupleTractorRig(actor,payload,user,deps,{coupledTrailerActor,towingActorOf}) {
  if(payload.uncouple===true) {
    const ex=coupledTrailerActor(actor);
    if(!ex&&!actor.system.tow?.trailerUuid)throw new Error("This vehicle is not currently towing a trailer.");
    const prior=structuredClone(actor.system.tow??{}),gMax=actor.system.design.fifthWheelGuard??0;
    const next={fifthWheelDP:prior.fifthWheelDP??FIFTH_WHEEL_DP,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelBroken:Boolean(prior.fifthWheelBroken),fifthWheelGuard:prior.fifthWheelGuard??gMax,fifthWheelGuardMax:gMax};
    if(!(await confirmedWrite(()=>actor.update({"system.tow":replace(next)}),()=>!actor.system.tow?.trailerUuid)).saved)throw new Error("Uncoupling failed: towing vehicle record was not saved.");
    if(ex&&!(await confirmedWrite(()=>ex.update({"system.tow":replace({...(ex.system.tow??{}),towedBy:"",loose:false})}),()=>!ex.system.tow?.towedBy)).saved){await actor.update({"system.tow":replace(prior)}).catch(()=>{});throw new Error("Uncoupling failed: trailer record was not saved; coupling state restored.");}
    await deps.refreshPerformance(actor);
    return `${actor.name}: uncoupled${ex?` ${ex.name}`:""}.`;
  }
  if(actor.system.tow?.fifthWheelBroken)throw new Error("Repair or replace the broken fifth wheel before coupling a trailer.");
  if(coupledTrailerActor(actor))throw new Error("Uncouple the current trailer before coupling another.");
  const raw=payload.trailerUuid?await fromUuid(payload.trailerUuid):null,tr=raw?.documentName==="Token"?raw.actor:raw;
  if(!tr||tr.type!=="vehicle"||!isSemiTrailer(tr.system.design?.body))throw new Error("Choose a 40-foot trailer to couple to this tractor.");
  if(tr.uuid===actor.uuid)throw new Error("A vehicle cannot tow itself.");
  if(!tr.testUserPermission(user,"OWNER"))throw new Error("You must own the trailer to couple it.");
  if(towingActorOf(tr))throw new Error("This trailer is already coupled to another tractor.");
  if(tr.system.tow?.kingpinBroken)throw new Error("Repair the trailer's broken kingpin before coupling it.");
  const ts=deps.designFor(actor),ss=deps.designFor(tr),comb=ts.weight+ss.weight;
  if(comb>ts.plantLoad)throw new Error(`Combined rig weight (${comb} lb) exceeds ${actor.name}'s ${ts.plantLoad} lb power plant load rating.`);
  const fw=actor.system.tow?.fifthWheelDP??FIFTH_WHEEL_DP,gMax=actor.system.design.fifthWheelGuard??0,guard=actor.system.tow?.fifthWheelGuard??gMax;
  const legs=isFullTrailer(tr.system.design)?0:LANDING_LEG_DP,plate=tr.system.design.emergencyPlate?EMERGENCY_PLATE.dp:0;
  const priorT=structuredClone(actor.system.tow??{}),priorS=structuredClone(tr.system.tow??{});
  const tData={trailerUuid:tr.uuid,fifthWheelDP:fw,fifthWheelMax:FIFTH_WHEEL_DP,fifthWheelGuard:guard,fifthWheelGuardMax:gMax,fifthWheelBroken:false,jackknifePhases:0,jackknifeLastPhase:""};
  const sData={...priorS,towedBy:actor.uuid,kingpin:tr.system.design.kingpin||"standard",kingpinBroken:false,landingLegDP:priorS.landingLegDP??legs,landingLegMax:legs,emergencyPlateDP:priorS.emergencyPlateDP??plate,emergencyPlateMax:plate,emergencyPlateBroken:Boolean(priorS.emergencyPlateBroken),emergencyPlateDeployed:false,loose:false};
  if(!(await confirmedWrite(()=>actor.update({"system.tow":replace(tData)}),()=>actor.system.tow?.trailerUuid===tr.uuid)).saved)throw new Error("Coupling failed: tractor record was not saved.");
  if(!(await confirmedWrite(()=>tr.update({"system.tow":replace(sData),"system.speed":actor.system.speed}),()=>tr.system.tow?.towedBy===actor.uuid)).saved){await actor.update({"system.tow":replace(priorT)}).catch(()=>{});throw new Error("Coupling failed: trailer record was not saved; tractor state restored.");}
  const tok=a=>{try{const h=deps.singleCounter(a);return typeof h==="string"?foundry.utils.fromUuidSync?.(h)??null:h;}catch{return null;}};
  const tTok=tok(actor),sTok=tok(tr);
  if(tTok&&sTok&&tTok.parent===sTok.parent){const a=deps.tokenPose(tTok),b=deps.tokenPose(sTok);await deps.updatePose(sTok,coupledTrailerPose(a.pose,a.length,b.length,RIG_TOW_GEOMETRY),a.scale);}
  await deps.refreshPerformance(actor);
  return `${actor.name}: coupled ${tr.name} (combined ${comb} / ${ts.plantLoad} lb plant rating; fifth wheel ${fw} DP${guard?`, guard ${guard} pts`:""}, ${sData.kingpin} kingpin).`;
}

export async function rollBigTrailerCT2(tr,speed,state,travelHeading,roll,label) {
  const ruleset=activeRuleset(state),formula=isDeluxeRuleset(ruleset)?"1d6":"2d6";
  const ct2Roll=(await roll(formula)).total;
  let ct2=crashResult({table:2,dice:ct2Roll,speed,difficulty:1,ruleset});
  if(ct2.followup===true){const ct1=crashResult({table:1,dice:(await roll(formula)).total,speed,difficulty:1,ruleset});ct2={...ct1,fishtail:ct2.angle,firePenalty:ct2.firePenalty};}
  const dir=(await roll("1d6")).total<=3?-1:1;
  await tr.update({"system.turnState.crash":replace({...ct2,direction:dir,travelHeading,notBefore:phaseStamp(state,ruleset)+1,remaining:ct2.kind==="vault"?(await roll("1d6")).total:0}),"system.turnState.firePenalty":ct2.firePenalty});
  return `${label}: Crash Table 2 (${ct2Roll}) -> ${ct2.kind}`;
}

export async function detachBigRigTrailer(tow,tr,state,{reason,explosive=false,hitchDamageFormula=null,trailerRoll=false,ignition=false,travelHeading=0,direction=1,roll,damageVehicle}) {
  const ruleset=activeRuleset(state),speed=tow.system.speed??0,abs=Math.abs(speed),priorT=structuredClone(tow.system.tow??{}),notes=[];
  const nextT={...priorT,trailerUuid:"",jackknifePhases:0,jackknifeLastPhase:""};
  if(hitchDamageFormula) {
    const dmg=Math.max(0,(await roll(hitchDamageFormula)).total);
    const res=fifthWheelDamage({amount:dmg,guardArmor:priorT.fifthWheelGuard??tow.system.design?.fifthWheelGuard??0,fifthWheelDP:priorT.fifthWheelDP??FIFTH_WHEEL_DP});
    Object.assign(nextT,{fifthWheelGuard:res.guardRemaining,fifthWheelDP:res.remainingDP,fifthWheelBroken:Boolean(priorT.fifthWheelBroken)||res.broken});
    notes.push(`fifth wheel takes ${dmg} (${hitchDamageFormula}): guard ${res.guardRemaining} left, fifth wheel ${res.remainingDP} DP left${nextT.fifthWheelBroken?" (broken)":""}`);
  }
  if(!(await confirmedWrite(()=>tow.update({"system.tow":replace(nextT)}),()=>!tow.system.tow?.trailerUuid)).saved)throw new Error("Trailer detachment failed: tractor record was not saved.");
  if(!tr)return notes;
  const loose=abs>0,priorS=structuredClone(tr.system.tow??{}),full=isFullTrailer(tr.system.design);
  const plate=!full&&Boolean(tr.system.design?.emergencyPlate)&&!priorS.emergencyPlateBroken&&(priorS.emergencyPlateDP??EMERGENCY_PLATE.dp)>0;
  const upd={"system.tow":replace({...priorS,towedBy:"",loose,looseSpeed:speed,rolling:Boolean(trailerRoll),kingpinBroken:Boolean(priorS.kingpinBroken)||Boolean(explosive)||(loose&&!full&&!plate),emergencyPlateDeployed:loose&&plate}),"system.speed":speed};
  if(state?.active) {
    const ph=`${state.id}:${state.turn}:${state.phase}`,used=tow.system.turnState?.phase===ph?Math.max(0,Number(tow.system.turnState.spent??0)):0;
    if(used>0){upd["system.turnState.phase"]=ph;upd["system.turnState.spent"]=Math.max(tr.system.turnState?.phase===ph?Math.max(0,Number(tr.system.turnState.spent??0)):0,used);}
  }
  if(trailerRoll&&loose)upd["system.turnState.crash"]=replace({kind:"roll",total:14,angle:90,distance:0,deceleration:20,damage:"1d6",ignition:Boolean(ignition),firePenalty:null,direction:direction<0?-1:1,travelHeading,notBefore:phaseStamp(state,ruleset)+1,remaining:0});
  if(!(await confirmedWrite(()=>tr.update(upd),()=>!tr.system.tow?.towedBy)).saved){await tow.update({"system.tow":replace(priorT)}).catch(()=>{});throw new Error("Trailer detachment failed: trailer record was not saved; coupling state restored.");}
  if(!loose){notes.push(`${tr.name} released at rest (${reason})`);return notes;}
  const checkCtrl=async(opts,label)=>{
    const c=looseBigTrailerControl({speed,...opts,ruleset}),r=c.needsRoll?looseBigTrailerControl({speed,...opts,roll:(await roll("1d6")).total,ruleset}):c;
    if(r.success)notes.push(`${label}: ${c.needsRoll?`1d6 vs ${r.target}, `:""}kept straight`);
    else notes.push(await rollBigTrailerCT2(tr,speed,state,travelHeading,roll,`${label} failed`));
  };
  if(full){notes.push(`${tr.name} (full trailer) rolls free at ${speed} mph (${reason}; slows 5 mph/turn)`);if(trailerRoll)notes.push(`${tr.name} enters a roll`);else await checkCtrl({fullTrailer:true},"loose full trailer control at HC 1");}
  else if(plate){notes.push(`${tr.name} drops onto its emergency plate at ${speed} mph (${reason}; no skid damage, kingpin intact, slows 30 mph/turn)`);if(trailerRoll)notes.push(`${tr.name} enters a roll`);else await checkCtrl({emergencyPlate:true},"emergency plate control at HC -6");}
  else {
    const f=looseBigTrailerImpactFormula(speed),impact=f!=="0"?(await roll(f)).total:0;
    notes.push(`${tr.name} drops onto the road at ${speed} mph (${reason}): kingpin breaks, nose takes ${impact} (${f}) to front underbody`);
    if(impact>0&&damageVehicle)notes.push(await damageVehicle(tr,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
    if(trailerRoll)notes.push(`${tr.name} enters a roll`);
    else notes.push(await rollBigTrailerCT2(tr,speed,state,travelHeading,roll,"unprotected loose semi-trailer"));
  }
  return notes;
}

export async function looseBigTrailerTurnEnd(actor,state,{roll,damageVehicle}) {
  const ts=actor.system.turnState??{};
  if(ts.airborne||ts.falling||(ts.crash?.kind==="vault"&&ts.crash.started))return [];
  if(["spin","roll"].includes(ts.crash?.kind)){if((actor.system.speed??0)===0)await actor.update({"system.tow.loose":false,"system.tow.looseSpeed":0});return [];}
  const full=isFullTrailer(actor.system.design),plate=!full&&Boolean(actor.system.tow?.emergencyPlateDeployed)&&!actor.system.tow?.emergencyPlateBroken&&(actor.system.tow?.emergencyPlateDP??0)>0;
  const step=looseBigTrailerStep(actor.system.speed??0,{fullTrailer:full,emergencyPlate:plate});
  await actor.update({"system.speed":step.speed,"system.tow.looseSpeed":step.speed,...(step.stopped?{"system.tow.loose":false}:{})});
  const notes=[`${actor.name}: ${full?"loose full trailer":plate?"emergency-plate semi-trailer":"loose semi-trailer"} decelerates to ${step.speed} mph${step.stopped?" and stops":""}`];
  if(step.impactFormula!=="0") {
    const impact=(await roll(step.impactFormula)).total;
    notes.push(`road scrape deals ${impact} (${step.impactFormula}) to front underbody`);
    if(impact>0&&damageVehicle)notes.push(await damageVehicle(actor,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
  }
  return notes;
}
