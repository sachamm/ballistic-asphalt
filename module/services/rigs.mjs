// SPDX-License-Identifier: GPL-3.0-only
// Tractor & 40-foot trailer gameplay commands: fifth-wheel / landing-leg / emergency-plate
// damage, retractable windjammer control, assault ramp drop & 5-phase close, vehicle-as-cargo
// ramp loading/unloading, and 40-foot flatbed overload cargo spill (issue #28, Track B slice 3b;
// Compendium 1990 pp. 18-19, 62-64).
import {
  ASSAULT_RAMP,EMERGENCY_PLATE,FIFTH_WHEEL_DP,LANDING_LEG_DP,SEMI_FLATBED_SPILL_DIFFICULTY,
  WINDJAMMER_RETRACT,fifthWheelDamage,isFullTrailer,isSemiFlatbed,isSemiTrailer,isTractorBody,
  looseBigTrailerImpactFormula,semiFlatbedSpill,semiFlatbedSpillChance,vehicleCargoSpaces
} from "../rules/big-rigs.mjs";
import {SIDECAR_FRAMES} from "../rules/cycles-trikes.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {mechanismWrite,startCrewOperation} from "./crew-operation.mjs";
import {coupledTrailerActor,detachTrailerInPlay,towingActorOf} from "./trailers.mjs";
import {rollBigTrailerCT2} from "./rig-tow.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const clearOp=()=>replace(null);

export const RIG_ACTIONS=Object.freeze(["damageFifthWheel","toggleWindjammer","toggleAssaultRamp","rampCargo"]);

/** GM damage targeted at a tractor's fifth wheel/guard, or a 40' semi's landing legs or emergency plate (pp. 62-64). */
export async function damageFifthWheel(actor,payload,state,user,deps) {
  deps.requireGM(user);
  deps.owned(actor,user);
  const amount=finite(payload.amount,"Damage",{min:0,integer:true});
  const target=choice(payload.target||"fifthWheel",["fifthWheel","landingLegs","emergencyPlate"],"rig coupling target");
  const body=actor.system.design?.body;
  if(target==="fifthWheel") {
    if(!isTractorBody(body))throw new Error("Only a tractor has a fifth wheel.");
    const guardArmor=actor.system.tow?.fifthWheelGuard??actor.system.design?.fifthWheelGuard??0;
    const currentDP=actor.system.tow?.fifthWheelDP??FIFTH_WHEEL_DP;
    const res=fifthWheelDamage({amount,guardArmor,fifthWheelDP:currentDP});
    const update={"system.tow.fifthWheelGuard":res.guardRemaining,"system.tow.fifthWheelDP":res.remainingDP};
    if(res.broken)update["system.tow.fifthWheelBroken"]=true;
    await actor.update(update);
    const notes=[`${actor.name}: ${amount} damage to fifth wheel; guard absorbed ${res.absorbed} (${res.guardRemaining} left), ${res.dpLost} to fifth wheel (${res.remainingDP} DP left)`];
    const trailer=coupledTrailerActor(actor);
    if(res.broken&&trailer) {
      if(state.active) {
        notes.push(...await detachTrailerInPlay(actor,trailer,state,{reason:"fifth wheel destroyed",travelHeading:deps.travelHeading?.(actor)??0,roll:deps.roll,damageVehicle:deps.damageVehicle}));
      } else {
        await actor.update({"system.tow.trailerUuid":"","system.tow.jackknifePhases":0,"system.tow.jackknifeLastPhase":""});
        await trailer.update({"system.tow.towedBy":"","system.tow.loose":false});
        notes.push(`${trailer.name} detached (fifth wheel destroyed)`);
      }
      await deps.refreshPerformance(actor);
    }
    return notes.join("; ");
  }
  if(!isSemiTrailer(body))throw new Error(`Only a 40-foot semi-trailer has ${target==="landingLegs"?"landing legs":"an emergency plate"}.`);
  if(isFullTrailer(actor.system.design))throw new Error("A full trailer with front wheels has neither landing legs nor an emergency plate.");
  if(target==="landingLegs") {
    const currentDP=actor.system.tow?.landingLegDP??LANDING_LEG_DP;
    const lost=Math.min(currentDP,amount),rem=currentDP-lost,broken=rem===0&&currentDP>0;
    await actor.update({"system.tow.landingLegDP":rem,...(broken?{"system.tow.landingLegsBroken":true}:{})});
    return `${actor.name}: ${amount} damage to landing legs (${rem} DP left${broken?"; legs collapse — uncoupled nose drops to the ground":""}).`;
  }
  if(!actor.system.design?.emergencyPlate)throw new Error("This semi-trailer has no emergency plate.");
  const currentDP=actor.system.tow?.emergencyPlateDP??EMERGENCY_PLATE.dp;
  const lost=Math.min(currentDP,amount),rem=currentDP-lost,broken=rem===0&&currentDP>0;
  const patch={"system.tow.emergencyPlateDP":rem,...(broken?{"system.tow.emergencyPlateBroken":true,"system.tow.emergencyPlateDeployed":false}:{})};
  await actor.update(patch);
  const notes=[`${actor.name}: ${amount} damage to emergency plate (${rem} DP left${broken?"; plate destroyed":""})`];
  const speed=actor.system.speed??0;
  if(broken&&state.active&&actor.system.tow?.loose&&Math.abs(speed)>0) {
    await actor.update({"system.tow.kingpinBroken":true});
    const formula=looseBigTrailerImpactFormula(speed),impact=formula!=="0"?(await deps.roll(formula)).total:0;
    notes.push(`plate fails at ${speed} mph: nose takes ${impact} (${formula}) to front underbody`);
    if(impact>0&&deps.damageVehicle)notes.push(await deps.damageVehicle(actor,{side:"underbody",amount:impact,cause:"looseTrailer"},state));
    notes.push(await rollBigTrailerCT2(actor,speed,state,deps.travelHeading?.(actor)??0,deps.roll,"emergency plate failure"));
  }
  return notes.join("; ");
}

/** Raise or lower a tractor's retractable windjammer (Compendium 1990 p. 64: 1 full turn / 5 phases in play). */
export async function toggleWindjammer(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  const design=actor.system.design??{};
  if(!isTractorBody(design.body)||!design.windjammer||!design.windjammerRetract)throw new Error("A retractable windjammer is required to raise or lower the fairing.");
  const currentlyLowered=design.windjammerState?.lowered===true;
  const lowered=typeof payload.lowered==="boolean"?payload.lowered:!currentlyLowered;
  if(!state.active) {
    const unsaved=await mechanismWrite("Windjammer",()=>actor.update({"system.design.windjammerState":replace({lowered}),"system.turnState.windjammerMove":clearOp()}),()=>actor.system.design?.windjammerState?.lowered===lowered&&!actor.system.turnState?.windjammerMove?.encounter);
    if(unsaved)throw new Error(`Windjammer: its position ${unsaved}; nothing changed.`);
    return `${actor.name}: windjammer ${lowered?"lowered (front turret arc clear)":"raised (front turret arc blocked)"}.`;
  }
  deps.requireEncounter(actor,state);
  if(actor.system.turnState?.windjammerMove?.encounter===state.id)throw new Error("The windjammer is already moving.");
  if(currentlyLowered===lowered)throw new Error(`The windjammer is already ${lowered?"lowered":"raised"}.`);
  const person=deps.crewActor(actor,payload.person,"driver");
  if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
  if(deps.barredPassenger(actor.system,person.id))throw new Error("Passengers cannot operate the windjammer.");
  const key=deps.turnKey(state);
  if(person.system.lastFired===key)throw new Error("This crew member has already used this turn's firing action.");
  const at=phaseStamp(state)+WINDJAMMER_RETRACT.phases,op=()=>actor.system.turnState?.windjammerMove;
  await startCrewOperation({
    name:"Windjammer",
    start:()=>actor.update({"system.turnState.windjammerMove":replace({encounter:state.id,at,lowered})}),
    started:()=>op()?.encounter===state.id&&op().at===at&&op().lowered===lowered,
    cancel:()=>actor.update({"system.turnState.windjammerMove":clearOp()}),
    idle:()=>!op()?.encounter,
    spend:()=>person.update({"system.lastFired":key}),
    spent:()=>person.system.lastFired===key
  });
  return `${actor.name}: ${person.name} begins ${lowered?"lowering":"raising"} the windjammer; completes in ${WINDJAMMER_RETRACT.phases} phases.`;
}

export async function finishWindjammerOperations(actor,state,{reset=false}={}) {
  const op=actor?.system?.turnState?.windjammerMove;
  if(!op?.encounter)return [];
  if(reset||op.encounter!==state.id){await actor.update({"system.turnState.windjammerMove":clearOp()});return [];}
  if(op.at>phaseStamp(state))return [];
  const unsaved=await mechanismWrite("Windjammer",()=>actor.update({"system.design.windjammerState":replace({lowered:Boolean(op.lowered)}),"system.turnState.windjammerMove":clearOp()}),()=>actor.system.design?.windjammerState?.lowered===Boolean(op.lowered)&&!actor.system.turnState?.windjammerMove?.encounter);
  return [unsaved?`${actor.name}: windjammer state ${unsaved}; completes at a phase end that saves it.`:`${actor.name}: windjammer ${op.lowered?"lowered (front turret arc clear)":"raised (front turret arc blocked)"}.`];
}

/** Drop (instant) or close (5 phases) an assault ramp on a 40' box/chilled trailer or bus (Compendium 1990 p. 63). */
export async function toggleAssaultRamp(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  if(!actor.system.design?.assaultRamp)throw new Error("This vehicle has no assault ramp.");
  const currentlyOpen=actor.system.tow?.assaultRampOpen===true;
  const open=typeof payload.open==="boolean"?payload.open:!currentlyOpen;
  if(!state.active) {
    const unsaved=await mechanismWrite("Assault ramp",()=>actor.update({"system.tow.assaultRampOpen":open,"system.turnState.assaultRampMove":clearOp()}),()=>actor.system.tow?.assaultRampOpen===open&&!actor.system.turnState?.assaultRampMove?.encounter);
    if(unsaved)throw new Error(`Assault ramp: its position ${unsaved}; nothing changed.`);
    return `${actor.name}: assault ramp ${open?"dropped open":"closed"}.`;
  }
  deps.requireEncounter(actor,state);
  const person=deps.crewActor(actor,payload.person,"driver");
  if(!conscious(person.system)||!controlsAvailable(person.system))throw new Error("This crew member cannot act.");
  if(deps.barredPassenger(actor.system,person.id))throw new Error("Passengers cannot operate the assault ramp.");
  const key=deps.turnKey(state);
  if(person.system.lastFired===key)throw new Error("This crew member has already used this turn's firing action.");
  if(open) {
    if(currentlyOpen&&!actor.system.turnState?.assaultRampMove?.encounter)throw new Error("The assault ramp is already open.");
    const priorFired=person.system.lastFired??"";
    const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
    if(!fired.saved)throw new Error("The firing action was not recorded; the assault ramp was not dropped.");
    const saved=await confirmedWrite(()=>actor.update({"system.tow.assaultRampOpen":true,"system.turnState.assaultRampMove":clearOp()}),()=>actor.system.tow?.assaultRampOpen===true&&!actor.system.turnState?.assaultRampMove?.encounter);
    if(!saved.saved){await person.update({"system.lastFired":priorFired}).catch(()=>{});throw new Error("Assault ramp drop failed to save.");}
    return `${actor.name}: ${person.name} drops the assault ramp open immediately.`;
  }
  if(!currentlyOpen)throw new Error("The assault ramp is already closed.");
  if(actor.system.turnState?.assaultRampMove?.encounter===state.id)throw new Error("The assault ramp is already closing.");
  const at=phaseStamp(state)+ASSAULT_RAMP.closePhases,op=()=>actor.system.turnState?.assaultRampMove;
  await startCrewOperation({
    name:"Assault ramp",
    start:()=>actor.update({"system.turnState.assaultRampMove":replace({encounter:state.id,at,open:false})}),
    started:()=>op()?.encounter===state.id&&op().at===at&&op().open===false,
    cancel:()=>actor.update({"system.turnState.assaultRampMove":clearOp()}),
    idle:()=>!op()?.encounter,
    spend:()=>person.update({"system.lastFired":key}),
    spent:()=>person.system.lastFired===key
  });
  return `${actor.name}: ${person.name} begins closing the assault ramp; completes in ${ASSAULT_RAMP.closePhases} phases.`;
}

export async function finishRampOperations(actor,state,{reset=false}={}) {
  const op=actor?.system?.turnState?.assaultRampMove;
  if(!op?.encounter)return [];
  if(reset||op.encounter!==state.id){await actor.update({"system.turnState.assaultRampMove":clearOp()});return [];}
  if(op.at>phaseStamp(state))return [];
  const unsaved=await mechanismWrite("Assault ramp",()=>actor.update({"system.tow.assaultRampOpen":Boolean(op.open),"system.turnState.assaultRampMove":clearOp()}),()=>actor.system.tow?.assaultRampOpen===Boolean(op.open)&&!actor.system.turnState?.assaultRampMove?.encounter);
  return [unsaved?`${actor.name}: assault ramp state ${unsaved}; completes at a phase end that saves it.`:`${actor.name}: assault ramp ${op.open?"opened":"closed"}.`];
}

/** Load or unload a small vehicle as cargo using wheel ramps or an open assault ramp (Compendium 1990 p. 63). */
export async function rampCargo(actor,payload,state,user,deps) {
  deps.owned(actor,user);
  const design=actor.system.design??{};
  if(!design.wheelRamps&&!design.assaultRamp)throw new Error("Install wheel ramps or an assault ramp to load or unload vehicles as cargo.");
  const mode=choice(payload.mode||"load",["load","unload"],"ramp cargo mode");
  const openAssault=Boolean(design.assaultRamp)&&actor.system.tow?.assaultRampOpen===true;
  if(state.active&&!design.wheelRamps&&!openAssault)throw new Error("Drop the assault ramp open before loading or unloading a vehicle in play.");
  const carried=Array.isArray(actor.system.tow?.carriedVehicles)?structuredClone(actor.system.tow.carriedVehicles):[];
  if(mode==="unload") {
    const uuid=String(payload.vehicleUuid||"");
    const index=carried.findIndex(entry=>entry.uuid===uuid);
    if(index<0)throw new Error("Choose a vehicle currently carried aboard this trailer.");
    if(state.active&&!openAssault&&Math.abs(actor.system.speed??0)>0)throw new Error("Stop the carrier before unloading over wheel ramps in play (or drop an assault ramp).");
    const [removed]=carried.splice(index,1),prior=structuredClone(actor.system.tow?.carriedVehicles??[]);
    const saved=await confirmedWrite(()=>actor.update({"system.tow.carriedVehicles":replace(carried)}),()=>!(actor.system.tow?.carriedVehicles??[]).some(e=>e.uuid===uuid));
    if(!saved.saved)throw new Error("Unloading failed: carrier record was not saved.");
    const cargoActor=await fromUuid(uuid);
    if(cargoActor?.type==="vehicle"&&cargoActor.system.tow?.carriedBy===actor.uuid) {
      const cleared=await confirmedWrite(()=>cargoActor.update({"system.tow.carriedBy":""}),()=>!cargoActor.system.tow?.carriedBy);
      if(!cleared.saved){await actor.update({"system.tow.carriedVehicles":replace(prior)}).catch(()=>{});throw new Error("Unloading failed: carried vehicle record was not updated; carrier restored.");}
    }
    await deps.refreshPerformance(actor);
    const tractor=towingActorOf(actor);
    if(tractor)await deps.refreshPerformance(tractor);
    return `${actor.name}: unloaded ${removed.name} (${removed.spaces} spaces, ${removed.weight} lb).`;
  }
  const target=payload.vehicleUuid?await fromUuid(payload.vehicleUuid):null;
  const cargoActor=target?.documentName==="Token"?target.actor:target;
  if(!cargoActor||cargoActor.type!=="vehicle")throw new Error("Choose a vehicle to load as cargo.");
  if(cargoActor.uuid===actor.uuid)throw new Error("A vehicle cannot carry itself.");
  if(isTractorBody(cargoActor.system.design?.body)||isSemiTrailer(cargoActor.system.design?.body))throw new Error("A tractor or 40-foot trailer cannot be loaded as vehicle cargo.");
  if(!cargoActor.testUserPermission(user,"OWNER"))throw new Error("You must own the vehicle being loaded.");
  if(carried.some(entry=>entry.uuid===cargoActor.uuid))throw new Error(`${cargoActor.name} is already loaded aboard ${actor.name}.`);
  const existingCarrier=cargoActor.system.tow?.carriedBy?foundry.utils.fromUuidSync?.(cargoActor.system.tow.carriedBy)??game.actors?.find?.(a=>a.uuid===cargoActor.system.tow.carriedBy):null;
  if(existingCarrier&&existingCarrier.uuid!==actor.uuid&&(existingCarrier.system.tow?.carriedVehicles??[]).some(e=>e.uuid===cargoActor.uuid))throw new Error(`${cargoActor.name} is already loaded aboard ${existingCarrier.name}.`);
  if(coupledTrailerActor(cargoActor)||towingActorOf(cargoActor))throw new Error("Uncouple a vehicle before loading it as cargo.");
  if(state.active&&(Math.abs(actor.system.speed??0)>0||Math.abs(cargoActor.system.speed??0)>0))throw new Error("Both the carrier and the vehicle being loaded must be stopped to load in play.");
  const cargoStats=deps.designFor(cargoActor),cargoDesign=cargoActor.system.design??{};
  const spaces=vehicleCargoSpaces({body:cargoDesign.body,spaces:cargoStats.spaces,sidecar:Boolean(cargoDesign.sidecar),sidecarSpaces:cargoDesign.sidecar?(SIDECAR_FRAMES[cargoDesign.sidecar]?.spaces??2):0});
  const carrierStats=deps.designFor(actor);
  const available=carrierStats.spaces-carrierStats.usedSpaces-carrierStats.cargoUsed;
  if(!isSemiFlatbed(design.body)&&spaces>available)throw new Error(`${cargoActor.name} requires ${spaces} cargo spaces, but ${actor.name} has only ${Math.max(0,available)} free.`);
  const prior=structuredClone(actor.system.tow?.carriedVehicles??[]);
  const nextCarried=[...carried,{uuid:cargoActor.uuid,name:cargoActor.name,body:cargoDesign.body,spaces,weight:cargoStats.weight}];
  const saved=await confirmedWrite(()=>actor.update({"system.tow.carriedVehicles":replace(nextCarried)}),()=>(actor.system.tow?.carriedVehicles??[]).some(e=>e.uuid===cargoActor.uuid));
  if(!saved.saved)throw new Error("Loading failed: carrier record was not saved.");
  const linked=await confirmedWrite(()=>cargoActor.update({"system.tow.carriedBy":actor.uuid,"system.speed":0}),()=>cargoActor.system.tow?.carriedBy===actor.uuid);
  if(!linked.saved){await actor.update({"system.tow.carriedVehicles":replace(prior)}).catch(()=>{});throw new Error("Loading failed: carried vehicle record was not saved; carrier restored.");}
  await deps.refreshPerformance(actor);
  const tractor=towingActorOf(actor);
  if(tractor)await deps.refreshPerformance(tractor);
  return `${actor.name}: loaded ${cargoActor.name} (${spaces} spaces, ${cargoStats.weight} lb)${isSemiFlatbed(design.body)&&spaces>available?" (flatbed overloaded)":""}.`;
}

/** Overload spill check for a 40-foot flatbed or dual-level flatbed trailer (Compendium 1990 p. 63: 3d6 kept). */
export async function semiFlatbedSpillCheck(actor,met,dice,braking,{dropped=null,designFor,insideCargo,cargoSpacesOf,itemChange}) {
  const design=actor.system.design??{};
  if(braking||met<SEMI_FLATBED_SPILL_DIFFICULTY||!isSemiFlatbed(design.body))return null;
  const items=dropped?.size?actor.items.contents.map(item=>{const data=item.toObject();return dropped.has(item.id)?{...data,system:{...data.system,dropped:true}}:data;}):undefined;
  const stats=designFor(actor,items),loadedSpaces=stats.usedSpaces+stats.cargoUsed;
  const chance=semiFlatbedSpillChance(design.body,loadedSpaces);
  const loose=actor.items.contents.filter(item=>!dropped?.has(item.id)&&insideCargo(item));
  if(!chance||!loose.length)return null;
  const roll=(await dice("1d6")).total;
  const rows=loose.map(item=>({id:item.id,spaces:cargoSpacesOf(item)}));
  const keep=roll<=chance?(await dice("3d6")).total:0;
  const result=semiFlatbedSpill({body:design.body,loadedSpaces,roll,keep,cargo:rows});
  const over=stats.flatbedOverload??0,lead=`; 40-foot flatbed ${over} spaces over its safe load, 1d6 ${roll} against ${chance}`;
  if(!result.falls)return {changes:[],summary:`${lead}: the load holds`};
  const fallen=loose.filter(item=>result.fallen.includes(item.id));
  if(dropped)for(const item of fallen)dropped.add(item.id);
  return {
    changes:fallen.map(item=>itemChange(item.id,{"system.dropped":true})),
    summary:`${lead}: the load falls, 3d6 ${keep} spaces may stay (${result.kept} do)${fallen.length?`; fallen: ${fallen.map(item=>item.name).join(", ")}. GM: place it on the road behind the trailer as an obstacle`:""}`
  };
}

/** Check overload spill on a coupled 40-foot flatbed trailer when its tractor undergoes a D3+ maneuver/hazard. */
export async function coupledFlatbedSpillCheck(towActor,met,roll,deps) {
  const trailer=coupledTrailerActor(towActor);
  if(!trailer||!isSemiFlatbed(trailer.system.design?.body))return "";
  const spill=await semiFlatbedSpillCheck(trailer,met,roll,false,deps);
  if(!spill)return "";
  if(spill.changes.length) {
    await trailer.update({items:spill.changes});
    await deps.refreshPerformance?.(towActor);
  }
  return spill.summary;
}

export async function rigAction(actor,action,payload,state,user,deps) {
  if(action==="damageFifthWheel")return damageFifthWheel(actor,payload,state,user,deps);
  if(action==="toggleWindjammer")return toggleWindjammer(actor,payload,state,user,deps);
  if(action==="toggleAssaultRamp")return toggleAssaultRamp(actor,payload,state,user,deps);
  if(action==="rampCargo")return rampCargo(actor,payload,state,user,deps);
  throw new Error(`Unknown big-rig action: ${action}`);
}
