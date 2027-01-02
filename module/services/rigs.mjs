// SPDX-License-Identifier: GPL-3.0-only
// Tractor & 40-foot trailer gameplay commands: fifth-wheel/landing-leg/emergency-plate damage,
// retractable windjammer, assault ramp, rampCargo & flatbed spill (issue #28, Track B slice 3b; pp. 18-19, 62-64).
import {
  ASSAULT_RAMP,EMERGENCY_PLATE,FIFTH_WHEEL_DP,LANDING_LEG_DP,SEMI_FLATBED_SPILL_DIFFICULTY,
  WINDJAMMER_RETRACT,assaultRampClosePhases,fifthWheelDamage,isFullTrailer,isSemiFlatbed,isSemiTrailer,isTractorBody,
  looseBigTrailerImpactFormula,semiFlatbedSpill,semiFlatbedSpillChance,vehicleCargoSpaces,windjammerRetractPhases
} from "../rules/big-rigs.mjs";
import {SIDECAR_FRAMES} from "../rules/cycles-trikes.mjs";
import {counterPoint} from "../rules/geometry.mjs";
import {coupledTrailerPose} from "../rules/trailer-movement.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {mechanismWrite,startCrewOperation} from "./crew-operation.mjs";
import {coupledTrailerActor,detachTrailerInPlay,towingActorOf} from "./trailers.mjs";
import {rollBigTrailerCT2} from "./rig-tow.mjs";

const replace=v=>new foundry.data.operators.ForcedReplacement(v);
const clearOp=()=>replace(null);
export const RIG_ACTIONS=Object.freeze(["damageFifthWheel","toggleWindjammer","toggleAssaultRamp","rampCargo"]);

/** Active carrier actor for a vehicle loaded via rampCargo, or null if unloaded or stale. */
export function carriedByActor(actor) {
  const uuid=actor?.type==="vehicle"?actor.system?.tow?.carriedBy:"";
  if(!uuid||uuid===actor.uuid)return null;
  const carrier=foundry.utils.fromUuidSync?.(uuid)??game.actors?.find?.(a=>a.uuid===uuid)??null;
  return carrier?.type==="vehicle"&&(carrier.system?.tow?.carriedVehicles??[]).some(e=>e.uuid===actor.uuid)?carrier:null;
}

function requireActorCrew(actor,payload,state,deps,what) {
  const person=deps.crewActor(actor,payload.person,"driver");
  if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
  if(deps.barredPassenger(actor.system,person.id))throw new Error(`Passengers cannot operate ${what}.`);
  const key=deps.turnKey(state);
  if(person.system.lastFired===key)throw new Error("This crew member has already used this turn's firing action.");
  return {person,key};
}

export async function damageFifthWheel(actor,payload,state,user,deps) {
  deps.requireGM(user);deps.owned(actor,user);
  const amount=finite(payload.amount,"Damage",{min:0,integer:true});
  const target=choice(payload.target||"fifthWheel",["fifthWheel","landingLegs","emergencyPlate"],"rig coupling target");
  const body=actor.system.design?.body;
  if(target==="fifthWheel") {
    if(!isTractorBody(body))throw new Error("Only a tractor has a fifth wheel.");
    const res=fifthWheelDamage({amount,guardArmor:actor.system.tow?.fifthWheelGuard??actor.system.design?.fifthWheelGuard??0,fifthWheelDP:actor.system.tow?.fifthWheelDP??FIFTH_WHEEL_DP});
    await actor.update({"system.tow.fifthWheelGuard":res.guardRemaining,"system.tow.fifthWheelDP":res.remainingDP,...(res.broken?{"system.tow.fifthWheelBroken":true}:{})});
    const notes=[`${actor.name}: ${amount} damage to fifth wheel; guard absorbed ${res.absorbed} (${res.guardRemaining} left), ${res.dpLost} to fifth wheel (${res.remainingDP} DP left)`];
    const trailer=coupledTrailerActor(actor);
    if(res.broken&&trailer) {
      if(state.active)notes.push(...await detachTrailerInPlay(actor,trailer,state,{reason:"fifth wheel destroyed",travelHeading:deps.travelHeading?.(actor)??0,roll:deps.roll,damageVehicle:deps.damageVehicle}));
      else{await actor.update({"system.tow.trailerUuid":"","system.tow.jackknifePhases":0,"system.tow.jackknifeLastPhase":""});await trailer.update({"system.tow.towedBy":"","system.tow.loose":false});notes.push(`${trailer.name} detached (fifth wheel destroyed)`);}
      await deps.refreshPerformance(actor);
    }
    return notes.join("; ");
  }
  if(!isSemiTrailer(body))throw new Error(`Only a 40-foot semi-trailer has ${target==="landingLegs"?"landing legs":"an emergency plate"}.`);
  if(isFullTrailer(actor.system.design))throw new Error("A full trailer with front wheels has neither landing legs nor an emergency plate.");
  if(target==="landingLegs") {
    const cur=actor.system.tow?.landingLegDP??LANDING_LEG_DP,rem=cur-Math.min(cur,amount),broken=rem===0&&cur>0;
    await actor.update({"system.tow.landingLegDP":rem,...(broken?{"system.tow.landingLegsBroken":true}:{})});
    return `${actor.name}: ${amount} damage to landing legs (${rem} DP left${broken?"; legs collapse — uncoupled nose drops to the ground":""}).`;
  }
  if(!actor.system.design?.emergencyPlate)throw new Error("This semi-trailer has no emergency plate.");
  const cur=actor.system.tow?.emergencyPlateDP??EMERGENCY_PLATE.dp,rem=cur-Math.min(cur,amount),broken=rem===0&&cur>0;
  await actor.update({"system.tow.emergencyPlateDP":rem,...(broken?{"system.tow.emergencyPlateBroken":true,"system.tow.emergencyPlateDeployed":false}:{})});
  const notes=[`${actor.name}: ${amount} damage to emergency plate (${rem} DP left${broken?"; plate destroyed":""})`];
  const speed=actor.system.speed??0;
  if(broken&&state.active&&actor.system.tow?.loose&&Math.abs(speed)>0) {
    await actor.update({"system.tow.kingpinBroken":true});
    const f=looseBigTrailerImpactFormula(speed),impact=f!=="0"?(await deps.roll(f)).total:0;
    notes.push(`plate fails at ${speed} mph: nose takes ${impact} (${f}) to front underbody`);
    if(impact>0&&deps.damageVehicle)notes.push(await deps.damageVehicle(actor,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
    notes.push(await rollBigTrailerCT2(actor,speed,state,deps.travelHeading?.(actor)??0,deps.roll,"emergency plate failure"));
  }
  return notes.join("; ");
}

export async function toggleWindjammer(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  const d=actor.system.design??{};
  if(!isTractorBody(d.body)||!d.windjammer||!d.windjammerRetract)throw new Error("A retractable air deflector is required to raise or lower the fairing.");
  const cur=d.windjammerState?.lowered===true,lowered=typeof payload.lowered==="boolean"?payload.lowered:!cur;
  if(!state.active) {
    const u=await mechanismWrite("Cab air deflector",()=>actor.update({"system.design.windjammerState":replace({lowered}),"system.turnState.windjammerMove":clearOp()}),()=>actor.system.design?.windjammerState?.lowered===lowered&&!actor.system.turnState?.windjammerMove?.encounter);
    if(u)throw new Error(`Cab air deflector: its position ${u}; nothing changed.`);
    return `${actor.name}: cab air deflector ${lowered?"lowered (front turret arc clear)":"raised (front turret arc blocked)"}.`;
  }
  deps.requireEncounter(actor,state);
  if(actor.system.turnState?.windjammerMove?.encounter===state.id)throw new Error("The cab air deflector is already moving.");
  if(cur===lowered)throw new Error(`The cab air deflector is already ${lowered?"lowered":"raised"}.`);
  const {person,key}=requireActorCrew(actor,payload,state,deps,"the cab air deflector");
  const ruleset=activeRuleset(state),phases=windjammerRetractPhases(ruleset);
  const at=phaseStamp(state,ruleset)+phases,op=()=>actor.system.turnState?.windjammerMove;
  await startCrewOperation({name:"Cab air deflector",start:()=>actor.update({"system.turnState.windjammerMove":replace({encounter:state.id,at,lowered})}),started:()=>op()?.encounter===state.id&&op().at===at&&op().lowered===lowered,cancel:()=>actor.update({"system.turnState.windjammerMove":clearOp()}),idle:()=>!op()?.encounter,spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${actor.name}: ${person.name} begins ${lowered?"lowering":"raising"} the cab air deflector; completes in ${phases} phases.`;
}

const finishTimed=async(actor,state,reset,key,label,apply,check,doneMsg)=>{
  const op=actor?.system?.turnState?.[key];
  if(!op?.encounter)return [];
  if(reset||op.encounter!==state.id){await actor.update({[`system.turnState.${key}`]:clearOp()});return [];}
  if(op.at>phaseStamp(state,activeRuleset(state)))return [];
  const u=await mechanismWrite(label,()=>apply(op),()=>check(op)&&!actor.system.turnState?.[key]?.encounter);
  return [u?`${actor.name}: ${label.toLowerCase()} state ${u}; completes at a phase end that saves it.`:doneMsg(op)];
};
export const finishWindjammerOperations=(actor,state,{reset=false}={})=>finishTimed(actor,state,reset,"windjammerMove","Cab air deflector",op=>actor.update({"system.design.windjammerState":replace({lowered:Boolean(op.lowered)}),"system.turnState.windjammerMove":clearOp()}),op=>actor.system.design?.windjammerState?.lowered===Boolean(op.lowered),op=>`${actor.name}: cab air deflector ${op.lowered?"lowered (front turret arc clear)":"raised (front turret arc blocked)"}.`);
export const finishRampOperations=(actor,state,{reset=false}={})=>finishTimed(actor,state,reset,"assaultRampMove","Assault ramp",op=>actor.update({"system.tow.assaultRampOpen":Boolean(op.open),"system.turnState.assaultRampMove":clearOp()}),op=>actor.system.tow?.assaultRampOpen===Boolean(op.open),op=>`${actor.name}: assault ramp ${op.open?"opened":"closed"}.`);

export async function toggleAssaultRamp(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  if(!actor.system.design?.assaultRamp)throw new Error("This vehicle has no assault ramp.");
  const cur=actor.system.tow?.assaultRampOpen===true,open=typeof payload.open==="boolean"?payload.open:!cur;
  if(!state.active) {
    const u=await mechanismWrite("Assault ramp",()=>actor.update({"system.tow.assaultRampOpen":open,"system.turnState.assaultRampMove":clearOp()}),()=>actor.system.tow?.assaultRampOpen===open&&!actor.system.turnState?.assaultRampMove?.encounter);
    if(u)throw new Error(`Assault ramp: its position ${u}; nothing changed.`);
    return `${actor.name}: assault ramp ${open?"dropped open":"closed"}.`;
  }
  deps.requireEncounter(actor,state);
  const {person,key}=requireActorCrew(actor,payload,state,deps,"the assault ramp");
  if(open) {
    if(cur&&!actor.system.turnState?.assaultRampMove?.encounter)throw new Error("The assault ramp is already open.");
    const priorFired=person.system.lastFired??"";
    if(!(await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key)).saved)throw new Error("The firing action was not recorded; the assault ramp was not dropped.");
    if(!(await confirmedWrite(()=>actor.update({"system.tow.assaultRampOpen":true,"system.turnState.assaultRampMove":clearOp()}),()=>actor.system.tow?.assaultRampOpen===true&&!actor.system.turnState?.assaultRampMove?.encounter)).saved){await person.update({"system.lastFired":priorFired}).catch(()=>{});throw new Error("Assault ramp drop failed to save.");}
    return `${actor.name}: ${person.name} drops the assault ramp open immediately.`;
  }
  if(!cur)throw new Error("The assault ramp is already closed.");
  if(actor.system.turnState?.assaultRampMove?.encounter===state.id)throw new Error("The assault ramp is already closing.");
  const ruleset=activeRuleset(state),phases=assaultRampClosePhases(ruleset);
  const at=phaseStamp(state,ruleset)+phases,op=()=>actor.system.turnState?.assaultRampMove;
  await startCrewOperation({name:"Assault ramp",start:()=>actor.update({"system.turnState.assaultRampMove":replace({encounter:state.id,at,open:false})}),started:()=>op()?.encounter===state.id&&op().at===at&&op().open===false,cancel:()=>actor.update({"system.turnState.assaultRampMove":clearOp()}),idle:()=>!op()?.encounter,spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${actor.name}: ${person.name} begins closing the assault ramp; completes in ${phases} phases.`;
}

export async function rampCargo(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  const d=actor.system.design??{};
  if(!d.wheelRamps&&!d.assaultRamp)throw new Error("Install wheel ramps or an assault ramp to load or unload vehicles as cargo.");
  const mode=choice(payload.mode||"load",["load","unload"],"ramp cargo mode");
  const openAssault=Boolean(d.assaultRamp)&&actor.system.tow?.assaultRampOpen===true;
  if(state.active&&!d.wheelRamps&&!openAssault)throw new Error("Drop the assault ramp open before loading or unloading a vehicle in play.");
  const carried=Array.isArray(actor.system.tow?.carriedVehicles)?structuredClone(actor.system.tow.carriedVehicles):[],prior=structuredClone(carried);
  const refresh=async()=>{await deps.refreshPerformance(actor);const tr=towingActorOf(actor);if(tr)await deps.refreshPerformance(tr);};
  const tokOf=a=>{try{return deps.encounterCounter?.(a)??null;}catch{return null;}};
  if(mode==="unload") {
    const uuid=String(payload.vehicleUuid||""),idx=carried.findIndex(e=>e.uuid===uuid);
    if(idx<0)throw new Error("Choose a vehicle currently carried aboard this trailer.");
    if(state.active&&!openAssault&&Math.abs(actor.system.speed??0)>0)throw new Error("Stop the carrier before unloading over wheel ramps in play (or drop an assault ramp).");
    const [removed]=carried.splice(idx,1);
    if(!(await confirmedWrite(()=>actor.update({"system.tow.carriedVehicles":replace(carried)}),()=>!(actor.system.tow?.carriedVehicles??[]).some(e=>e.uuid===uuid))).saved)throw new Error("Unloading failed: carrier record was not saved.");
    const cargo=await fromUuid(uuid);
    if(cargo?.type==="vehicle"&&cargo.system.tow?.carriedBy===actor.uuid) {
      if(!(await confirmedWrite(()=>cargo.update({"system.tow.carriedBy":""}),()=>!cargo.system.tow?.carriedBy)).saved){await actor.update({"system.tow.carriedVehicles":replace(prior)}).catch(()=>{});throw new Error("Unloading failed: carried vehicle record was not updated; carrier restored.");}
      const cTok=tokOf(actor),vTok=tokOf(cargo);
      if(cTok&&vTok&&cTok.parent===vTok.parent&&deps.tokenPose&&deps.updatePose) {
        const a=deps.tokenPose(cTok),b=deps.tokenPose(vTok);
        await deps.updatePose(vTok,coupledTrailerPose(a.pose,a.length,b.length,{tongueLength:0.25}),a.scale);
        await vTok.update({hidden:false});
      } else if(vTok)await vTok.update({hidden:false});
    }
    await refresh();
    return `${actor.name}: unloaded ${removed.name} (${removed.spaces} spaces, ${removed.weight} lb).`;
  }
  const target=payload.vehicleUuid?await fromUuid(payload.vehicleUuid):null,cargo=target?.documentName==="Token"?target.actor:target;
  if(!cargo||cargo.type!=="vehicle")throw new Error("Choose a vehicle to load as cargo.");
  if(cargo.uuid===actor.uuid)throw new Error("A vehicle cannot carry itself.");
  if(isTractorBody(cargo.system.design?.body)||isSemiTrailer(cargo.system.design?.body))throw new Error("A tractor or 40-foot trailer cannot be loaded as vehicle cargo.");
  if(!cargo.testUserPermission(user,"OWNER"))throw new Error("You must own the vehicle being loaded.");
  if(carried.some(e=>e.uuid===cargo.uuid))throw new Error(`${cargo.name} is already loaded aboard ${actor.name}.`);
  const holder=carriedByActor(cargo);
  if(holder&&holder.uuid!==actor.uuid)throw new Error(`${cargo.name} is already loaded aboard ${holder.name}.`);
  if(coupledTrailerActor(cargo)||towingActorOf(cargo))throw new Error("Uncouple a vehicle before loading it as cargo.");
  if(state.active&&(Math.abs(actor.system.speed??0)>0||Math.abs(cargo.system.speed??0)>0))throw new Error("Both the carrier and the vehicle being loaded must be stopped to load in play.");
  const cTok=tokOf(actor),vTok=tokOf(cargo);
  if(state.active&&cTok&&vTok&&deps.tokenPose) {
    if(cTok.parent!==vTok.parent)throw new Error("Move the vehicle to the same scene as the carrier before loading in play.");
    const a=deps.tokenPose(cTok),b=deps.tokenPose(vTok),ramp=counterPoint(a.pose,-a.length/2,0);
    if(Math.hypot(b.pose.x-ramp.x,b.pose.y-ramp.y)>2+b.length/2)throw new Error("Move the vehicle within reach of the carrier's rear ramp before loading in play.");
  }
  const cs=deps.designFor(cargo),cd=cargo.system.design??{};
  const spaces=vehicleCargoSpaces({body:cd.body,spaces:cs.spaces,sidecar:Boolean(cd.sidecar),sidecarSpaces:cd.sidecar?(SIDECAR_FRAMES[cd.sidecar]?.spaces??2):0});
  const carrier=deps.designFor(actor),free=carrier.spaces-carrier.usedSpaces-carrier.cargoUsed;
  if(!isSemiFlatbed(d.body)&&spaces>free)throw new Error(`${cargo.name} requires ${spaces} cargo spaces, but ${actor.name} has only ${Math.max(0,free)} free.`);
  if(!(await confirmedWrite(()=>actor.update({"system.tow.carriedVehicles":replace([...carried,{uuid:cargo.uuid,name:cargo.name,body:cd.body,spaces,weight:cs.weight}])}),()=>(actor.system.tow?.carriedVehicles??[]).some(e=>e.uuid===cargo.uuid))).saved)throw new Error("Loading failed: carrier record was not saved.");
  if(!(await confirmedWrite(()=>cargo.update({"system.tow.carriedBy":actor.uuid,"system.speed":0}),()=>cargo.system.tow?.carriedBy===actor.uuid)).saved){await actor.update({"system.tow.carriedVehicles":replace(prior)}).catch(()=>{});throw new Error("Loading failed: carried vehicle record was not saved; carrier restored.");}
  if(vTok)await vTok.update({hidden:true});
  await refresh();
  return `${actor.name}: loaded ${cargo.name} (${spaces} spaces, ${cs.weight} lb)${isSemiFlatbed(d.body)&&spaces>free?" (flatbed overloaded)":""}.`;
}

export async function semiFlatbedSpillCheck(actor,met,dice,braking,{dropped=null,designFor,insideCargo,cargoSpacesOf,itemChange}) {
  const d=actor.system.design??{};
  if(braking||met<SEMI_FLATBED_SPILL_DIFFICULTY||!isSemiFlatbed(d.body))return null;
  const items=dropped?.size?actor.items.contents.map(i=>{const x=i.toObject();return dropped.has(i.id)?{...x,system:{...x.system,dropped:true}}:x;}):undefined;
  const stats=designFor(actor,items),loaded=stats.usedSpaces+stats.cargoUsed,chance=semiFlatbedSpillChance(d.body,loaded);
  const loose=actor.items.contents.filter(i=>!dropped?.has(i.id)&&insideCargo(i));
  if(!chance||!loose.length)return null;
  const roll=(await dice("1d6")).total,keep=roll<=chance?(await dice("3d6")).total:0;
  const res=semiFlatbedSpill({body:d.body,loadedSpaces:loaded,roll,keep,cargo:loose.map(i=>({id:i.id,spaces:cargoSpacesOf(i)}))});
  const lead=`; 40-foot flatbed ${stats.flatbedOverload??0} spaces over its safe load, 1d6 ${roll} against ${chance}`;
  if(!res.falls)return {changes:[],summary:`${lead}: the load holds`};
  const fallen=loose.filter(i=>res.fallen.includes(i.id));
  if(dropped)for(const i of fallen)dropped.add(i.id);
  return {changes:fallen.map(i=>itemChange(i.id,{"system.dropped":true})),summary:`${lead}: the load falls, 3d6 ${keep} spaces may stay (${res.kept} do)${fallen.length?`; fallen: ${fallen.map(i=>i.name).join(", ")}. GM: place it on the road behind the trailer as an obstacle`:""}`};
}

export async function coupledFlatbedSpillCheck(towActor,met,roll,deps) {
  const trailer=coupledTrailerActor(towActor);
  if(!trailer||!isSemiFlatbed(trailer.system.design?.body))return "";
  const spill=await semiFlatbedSpillCheck(trailer,met,roll,false,deps);
  if(!spill)return "";
  if(spill.changes.length){await trailer.update({items:spill.changes});await deps.refreshPerformance?.(towActor);}
  return spill.summary;
}

export async function rigAction(actor,action,payload,state,user,deps) {
  if(action==="damageFifthWheel")return damageFifthWheel(actor,payload,state,user,deps);
  if(action==="toggleWindjammer")return toggleWindjammer(actor,payload,state,user,deps);
  if(action==="toggleAssaultRamp")return toggleAssaultRamp(actor,payload,state,user,deps);
  if(action==="rampCargo")return rampCargo(actor,payload,state,user,deps);
  throw new Error(`Unknown big-rig action: ${action}`);
}
