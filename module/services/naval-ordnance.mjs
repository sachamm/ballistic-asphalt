// SPDX-License-Identifier: GPL-3.0-only
import {blownPatch} from "../rules/port-patch.mjs";
import {flyTorpedo} from "./torpedo-flight.mjs";
import {torpedoDamage} from "../rules/torpedo-flight.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {paintPenalty} from "../rules/field-guns.mjs";
import {guidanceModifier} from "../rules/radio-control.mjs";
import {vehicleArc} from "../rules/vehicles.mjs";
import {finite} from "../rules/validation.mjs";
import {isBoatHull} from "../rules/boats.mjs";
import {grenadeDeviation} from "../rules/grenades.mjs";
import {advancePoint,chargeBands,depthSetting,launchRound,navalStep,roundPosition} from "../rules/naval-ordnance.mjs";
import {requireWeaponMount,turretGunnerRefusal} from "../rules/turrets.mjs";
import {tuningLaser} from "./air-marine-fittings.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function fireNaval(actor,p,state,deps) {
  const {crewActor,barredPassenger,turnKey,tokenPose,counter,roll,rollDeviation,saveEncounter,seaStateFireModifier}=deps;
  const item=actor.items.get(p.itemId),data=item?.system;
  const charge=data?.kind==="depthCharge";
  if(!isBoatHull(actor.system.design.body)||item?.type!=="weapon"||!(charge?data.naval?.size:data?.kind==="torpedo"&&data.naval?.type)||
    data.location==="cargo"||data.durability.value<=0||data.ammunition.value!==1||(data.quantity??1)!==1)
    throw new Error("Select one working loaded naval weapon.");
  requireWeaponMount(actor.items.contents,data,actor.system,state);
  const person=crewActor(actor,p.person,"driver"),key=turnKey(state),ruleset=activeRuleset(state);
  const refusal=turretGunnerRefusal(actor.items.contents,actor.system.crew,person.id,item,{ruleset});
  if(refusal)throw new Error(refusal);
  if(barredPassenger(actor.system,person.id))throw new Error("This passenger cannot fire.");
  if(person.system.lastFired===key||data.lastFired===key)throw new Error("The firing action has already been used.");
  let patch,round,report;
  if(p.resetDepth===true) {
    if(!charge||data.naval.floating)throw new Error("Only a sinking charge can be reset.");
    const depth=depthSetting(p.depth);
    if(depth===data.naval.depth)throw new Error("Choose a different preset depth.");
    patch={"system.naval.depth":depth};
    report="Depth set to "+depth+" inches.";
  } else {
    const local=deps.localState(actor,state);
    if(local.specialAimBlocked&&actor.system.speed!==0)throw new Error("This maneuver prevents aimed fire until the vehicle stops.");
    if(local.firePenalty===null)throw new Error("The crash prevents aimed fire this turn.");
    const token=await counter(actor,state);
    if(!token)throw new Error("Place the boat on the encounter scene.");
    const {pose:origin,scale}=tokenPose(token);
    // Page 25 gives a torpedo its own heading on release. A charge uses the launcher's arc.
    if(charge&&!vehicleArc(origin,advancePoint(origin,p.bearing,1),data.mount??"front",actor.system.design.body))
      throw new Error("Aim the charge inside the launcher firing arc.");
    if(data.naval.wireGuided&&Math.abs(actor.system.speed)>50)throw new Error("Slow to 50 mph or less to launch on wire.");
    round=launchRound(data,origin,p);
    if(!charge)Object.assign(round,{level:token.level??null,launchToken:token.uuid});
    let landing="";
    if(charge) {
      const modifier=finite(p.modifier??0,"Other fire modifiers",{min:-30,max:30})+seaStateFireModifier(actor,state)
        -(local.maneuver??0)-hazardInPhase(local)+(local.firePenalty??0)+guidanceModifier(actor.system)
        +airborneFireModifier(local)+paintPenalty(local,state.turn);
      const dice=(await roll("2d6")).total;
      const total=dice+modifier;
      const profile=grenadeDeviation({dice,total,required:5});
      landing=" Landing "+total+" vs 5.";
      if(!profile.exact) {
        const deviation=await rollDeviation(roll,profile);
        round=launchRound(data,origin,p,deviation.offset);
        landing+=" "+deviation.text+".";
      }
    }
    const rect=token.parent.dimensions?.sceneRect??token.parent;
    if(rect.width&&rect.height)round.bounds={left:(rect.x??0)/scale,top:(rect.y??0)/scale,
      right:((rect.x??0)+rect.width)/scale,bottom:((rect.y??0)+rect.height)/scale};
    Object.assign(round,{id:foundry.utils.randomID(16),source:actor.uuid,name:item.name});
    report=item.name+" launched at "+roundPosition(round)+"."+landing;
    patch={"system.ammunition.value":0,"system.lastFired":key,...blownPatch(data)};
  }
  const prior=person.system.lastFired??"";
  const spent=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!spent.saved)throw new Error("The firing action did not save.");
  const wrote=await confirmedWrite(()=>item.update(patch),()=>round?
    item.system.ammunition.value===0&&item.system.lastFired===key:item.system.naval.depth===p.depth);
  if(!wrote.saved) {
    if(item.system.ammunition.value===1&&person.system.lastFired===key) {
      const undo=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>person.system.lastFired===prior);
      if(undo.saved)throw new Error("Weapon unchanged. Firing action restored.");
    }
    throw new Error("Check the weapon and crew action before continuing.");
  }
  if(round) {
    state.navalRounds=[...(state.navalRounds??[]),round];
    try {await saveEncounter(state);}
    catch {throw new Error(report+" Weapon spent. GM must check the encounter for the counter before continuing.");}
  }
  return report;
}

function blastReport(round) {
  return round.name+" explodes at "+roundPosition(round)+". Facing toward the blast only. Surface targets must be directly above. "+chargeBands(round.size)+".";
}
// The GM supplies contacts with submerged scenery, swimmers and other counters. Do not infer depth from a surface token.
export async function navalContact(actor,p,state,{saveEncounter,roll}) {
  const round=state.navalRounds?.find(r=>r.source===actor.uuid&&r.id===p.id);
  if(!round)throw new Error("Choose a live naval counter.");
  let report;
  if(p.discard===true)report=round.name+" counter removed without damage.";
  else if(round.kind==="depthCharge") {
    if(!round.proximity||finite(p.distance,"Distance to qualifying sonar contact",{min:0})>5)
      throw new Error("A proximity fuse must have a qualifying contact within five inches.");
    report=blastReport(round);
  } else {
    if(finite(p.depth,"Top of obstacle below surface",{min:0})>round.depth)throw new Error("The torpedo passes above it.");
    const damage=await roll(round.damage);
    report=round.name+" hits for "+torpedoDamage(round,damage.total)+" ("+round.damage+(round.burst?", burst":"")+", underbody on boats).";
  }
  state.navalRounds=state.navalRounds.filter(r=>r.id!==round.id);
  await saveEncounter(state);
  return report;
}

export async function steerWire(actor,p,state,saveEncounter) {
  const round=state.navalRounds?.find(r=>r.source===actor.uuid&&r.id===p.id&&r.wireGuided);
  if(!round||Math.abs(actor.system.speed)>50)throw new Error("Choose a connected wire at 50 mph or less.");
  round.order=finite(p.bearing,"Compass heading",{min:0,max:360});
  await saveEncounter(state);
  return round.name+" ordered to "+round.order+" degrees.";
}

export async function advanceNaval(state,deps) {
  const {turnKey,phaseKey,resolve,tokenPose,scene}=deps;
  if(!state.navalRounds?.length)return [];
  const reports=[],remaining=[];
  for(const round of state.navalRounds) {
    if(round.moved===phaseKey(state)) {remaining.push(round);continue;}
    const launcher=resolve(round.source);
    if(!launcher){reports.push(round.name+" removed with its missing source.");continue;}
    let beam=null;
    if(round.laserId) {
      const laser=launcher.items.get(round.laserId);
      const mark=laser?.system.naval?.beam;
      if(tuningLaser(laser)&&mark?.turn===turnKey(state)) {
        const token=resolve(mark.target);
        if(token&&token.parent?.id===state.scene)beam=tokenPose(token).pose;
      }
    }
    const ruleset=activeRuleset(state);
    const next=round.kind==="torpedo"&&scene?await flyTorpedo(round,launcher,beam,state,deps,reports):navalStep(round,{beam,ruleset});
    if(!next)continue;
    next.moved=phaseKey(state);
    const b=round.bounds;
    if(b&&(next.x<b.left||next.x>b.right||next.y<b.top||next.y>b.bottom))reports.push(round.name+" left the scene.");
    else if(next.detonated)reports.push(blastReport(next));
    else {
      remaining.push(next);
      if(next.kind==="torpedo"||next.depth!==round.depth)reports.push(next.name+" at "+roundPosition(next)+".");
    }
  }
  state.navalRounds=remaining;
  return reports;
}
