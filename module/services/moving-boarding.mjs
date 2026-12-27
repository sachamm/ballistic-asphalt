// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 45-46: climbing or dropping onto a
// moving vehicle, being noticed, vehicle-to-vehicle transfer, moving atop a
// moving vehicle, attacking weapons from on top, swinging down, and hazard stay-on checks.
import {
  MOVING_BOARDING_SOURCE,ROOFTOP_STAND_PHASES,V2V_DROP_MAX_INCHES,
  validateMovingBoardingMode,climbMovingCheck,dropOntoMovingCheck,
  vehicleToVehicleMode,beingNoticedCheck,canMoveAtopVehicle,
  rooftopMoveCheck,rooftopHazardStayOnCheck,rooftopWeaponAttackCheck,swingDownCheck
} from "../rules/moving-boarding.mjs";
import {acrobaticsJumpBonus} from "../rules/compendium-skills.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {weaponUseRefusal} from "../rules/weapon-use.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {phaseStamp,zoneDistance} from "../rules/hazards.mjs";
import {counterPoint} from "../rules/geometry.mjs";
import {bodyFacings} from "../rules/armor-locations.mjs";
import {travelHeadingOf} from "../rules/collision-geometry.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {vehicleBodyHeight} from "./climb-height.mjs";
import {placeBehind} from "./roof-landing.mjs";
import {injurePerson} from "./medical.mjs";
import {savePerson} from "./person-update.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);

async function applyFallDamage(actor,impact,state,roll,cause) {
  if(!impact?.formula)return {damage:0,text:"no fall damage"};
  const rolled=await roll(impact.formula);
  const raw=Math.max(0,rolled.total);
  const damage=impact.doubleDamage?raw*2:raw;
  const note=damage>0?await injurePerson(actor,damage,state,{physicalImpact:true,cause}):"0 injury";
  return {damage,text:`impact ${impact.formula}${impact.doubleDamage?" x2 (tractor)":""} = ${damage} (${note})`};
}

function vehicleOccupied(vehicle,state,occupants) {
  const crew=occupants?occupants(vehicle,state):[];
  return crew.length>0;
}

function hitchedToOccupiedTractor(vehicle,state,occupants) {
  const tractorUuid=vehicle.system.tow?.tractorUuid;
  if(!tractorUuid)return false;
  const tractor=foundry.utils.fromUuidSync(tractorUuid);
  return tractor?.type==="vehicle"&&vehicleOccupied(tractor,state,occupants);
}

export async function boardMovingVehicle(actor,payload={},state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to attempt moving-vehicle boarding.");
  requireAllowedSource("Climbing or moving atop a moving vehicle",MOVING_BOARDING_SOURCE,worldPublications());
  if(!state?.active||!state.participants.includes(actor.uuid)||actor.system.onFoot===false) {
    throw new Error("Start an encounter including this on-foot pedestrian first.");
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  if(!conscious(actor.system)||!controlsAvailable(actor.system))throw new Error("This character cannot act.");

  const mode=validateMovingBoardingMode(payload.mode??"climb");
  const {tokenFor,tokenPose,updatePose,roll,saveEncounter,occupants}=deps;
  const foot=await tokenFor(actor,payload.tokenUuid,user);
  const acroLevel=characterSkill(actor.system,"acrobatics");
  const now=phaseStamp(state);
  const ped=foundry.utils.deepClone(actor.system.pedestrian??{});
  const currentRoof=climbRecord(ped,state)?.roof??null;

  // --- Hazard / maneuver stay-on roll while riding on top (p. 46) ---
  if(mode==="hazardCheck") {
    if(!currentRoof)throw new Error("This character is not on top of a vehicle.");
    const vehTok=foot.parent.tokens.find(t=>t.uuid===currentRoof.vehicle);
    if(!vehTok?.actor)throw new Error("The carried vehicle token was not found.");
    const speed=Math.abs(vehTok.actor.system.speed??0);
    const hazard=finite(payload.hazard??0,"Hazard",{min:0,integer:true});
    const maneuver=finite(payload.maneuver??0,"Maneuver",{min:0,integer:true});
    const rolled=hazard>=2||maneuver>=3?(await roll("2d6")).total:null;
    const check=rooftopHazardStayOnCheck({speed,hazard,maneuver,dice:rolled});
    if(!check.required)return `${actor.name}: D${hazard} hazard / D${maneuver} maneuver does not require a rooftop stay-on roll.`;
    if(check.success)return `${actor.name}: rooftop stay-on roll 2d6 ${check.dice} vs ${check.target} (${speed} mph): stays aboard ${vehTok.actor.name}.`;
    const nextPed={...ped,climb:null,prone:true,pace:"stationary",stoppedTurn:`${state.id}:${state.turn}`};
    await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>!actor.system.pedestrian?.climb?.roof,"thrown from vehicle roof");
    await placeBehind(foot,tokenPose(vehTok),{tokenPose,updatePose});
    const fall=await applyFallDamage(actor,check.failureImpact,state,roll,"thrown off moving vehicle");
    return `${actor.name}: rooftop stay-on roll 2d6 ${check.dice} vs ${check.target} failed — thrown off ${vehTok.actor.name} (${fall.text}).`;
  }

  // --- Move about on top of a moving vehicle (p. 45) ---
  if(mode==="moveOnTop") {
    if(!currentRoof)throw new Error("Climb or drop onto a vehicle before moving on top of it.");
    if(currentRoof.readyAt&&now<currentRoof.readyAt) {
      throw new Error(`Finish reaching the top or standing up (${currentRoof.readyAt-now} phases remaining).`);
    }
    const vehTok=foot.parent.tokens.find(t=>t.uuid===currentRoof.vehicle);
    if(!vehTok?.actor)throw new Error("The carried vehicle token was not found.");
    const body=vehTok.actor.system.design?.body??"";
    if(!canMoveAtopVehicle(body))throw new Error("There is no room to move about on top of this vehicle (oversized vehicle or pickup bed only).");

    const rate=finite(payload.squaresPerTurn??1,"Squares per turn",{min:1,max:3,integer:true});
    const turnKey=`${state.id}:${state.turn}`,phaseKeyNow=`${state.id}:${state.turn}:${state.phase}`;
    const sameMoveTurn=currentRoof.moveTurn===turnKey;
    if(sameMoveTurn&&currentRoof.moveRate&&currentRoof.moveRate!==rate) {
      throw new Error(`Rooftop movement rate is locked to ${currentRoof.moveRate} sq/turn for this turn.`);
    }
    if(currentRoof.lastMovePhase===phaseKeyNow) {
      throw new Error("Already moved on top of this vehicle during this phase.");
    }
    const alreadyMoved=sameMoveTurn?(currentRoof.turnMoved??0):0;
    if(alreadyMoved>=rate) {
      throw new Error(`Rooftop movement allowance (${rate} sq/turn) is already spent this turn.`);
    }
    const speed=Math.abs(vehTok.actor.system.speed??0);
    const rolled=rate>1?(await roll("2d6")).total:null;
    const check=rooftopMoveCheck({squaresPerTurn:rate,phase:state.phase,dice:rolled,speed});
    if(!check.success) {
      const nextPed={...ped,climb:null,prone:true,pace:"stationary",stoppedTurn:`${state.id}:${state.turn}`};
      await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>!actor.system.pedestrian?.climb?.roof,"falling off vehicle roof");
      await placeBehind(foot,tokenPose(vehTok),{tokenPose,updatePose});
      const fall=await applyFallDamage(actor,check.failureImpact,state,roll,"fell moving atop vehicle");
      return `${actor.name}: moving atop ${vehTok.actor.name} (${rate} sq/turn) rolled 2d6 ${check.dice} vs ${check.target} — failed, automatically noticed, and fell off (${fall.text}).`;
    }

    const shape=tokenPose(vehTok);
    const df=finite(payload.dForward??0,"Forward rooftop step",{min:-1,max:1,integer:true})*0.25;
    const dr=finite(payload.dRight??0,"Sideways rooftop step",{min:-1,max:1,integer:true})*0.25;
    if(df===0&&dr===0)throw new Error("Choose a rooftop step direction.");
    const nextForward=Math.max(-shape.length/2,Math.min(shape.length/2,(currentRoof.forward??0)+df));
    const nextRight=Math.max(-shape.width/2,Math.min(shape.width/2,(currentRoof.right??0)+dr));
    const nextClimb={...ped.climb,roof:{...currentRoof,forward:nextForward,right:nextRight,moveTurn:turnKey,moveRate:rate,turnMoved:alreadyMoved+1,lastMovePhase:phaseKeyNow}};
    const nextPed={...ped,climb:nextClimb};
    await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>actor.system.pedestrian?.climb?.roof?.forward===nextForward&&actor.system.pedestrian?.climb?.roof?.right===nextRight,"moving on vehicle roof");
    const pt=counterPoint(shape.pose,nextForward,nextRight);
    await updatePose(foot,{...tokenPose(foot).pose,...pt},tokenPose(foot).scale);
    const rollText=check.automatic?"safe (1 sq/turn, phase 5)":`2d6 ${check.dice} vs ${check.target}, stayed on`;
    return `${actor.name}: moved on top of ${vehTok.actor.name} (${rollText}).`;
  }

  // --- Attack vehicle weapon from on top (p. 46) ---
  if(mode==="attackWeapon") {
    const blocked=weaponUseRefusal(actor.system);
    if(blocked)throw new Error(blocked);
    if(!currentRoof)throw new Error("Be on top of a vehicle to attack its weapons from on top.");
    if(currentRoof.readyAt&&now<currentRoof.readyAt) {
      throw new Error(`Finish reaching the top or standing up (${currentRoof.readyAt-now} phases remaining).`);
    }
    const vehTok=foot.parent.tokens.find(t=>t.uuid===currentRoof.vehicle);
    if(!vehTok?.actor)throw new Error("The carried vehicle token was not found.");
    const turnKey=`${state.id}:${state.turn}`;
    if(actor.system.lastFired===turnKey)throw new Error("This character has already used this turn's firing action.");
    const weapon=vehTok.actor.items.get(payload.targetItemId);
    if(!weapon||weapon.type!=="weapon"||weapon.system.location==="cargo"||(weapon.system.durability?.value??0)<=0) {
      throw new Error("Choose an installed working weapon on this vehicle to attack.");
    }
    const facings=bodyFacings(vehTok.actor.system.design?.body);
    const defaultSide=facings.includes(weapon.system.mount)?weapon.system.mount:"top";
    const side=choice(payload.side??defaultSide,facings,"vehicle facing");
    const check=rooftopWeaponAttackCheck({bypassDie:(await roll("1d6")).total});
    await savePerson(actor,{"system.lastFired":turnKey},()=>actor.system.lastFired===turnKey,"attacking vehicle weapon from on top");
    const heading=travelHeadingOf(tokenPose(vehTok).pose,vehTok.actor.system.speed);
    const hit=check.bypassesArmor
      ?{actorUuid:vehTok.actor.uuid,directItemId:weapon.id,side,amount:check.damage,dice:[check.bypassDie],travelHeading:heading,cause:"rooftop hand attack (bypassed armor)"}
      :{actorUuid:vehTok.actor.uuid,side,amount:check.damage,dice:[check.bypassDie],travelHeading:heading,cause:"rooftop hand attack"};
    state.pending.push(hit);
    await saveEncounter(state);
    return `${actor.name} atop ${vehTok.actor.name} attacks ${weapon.name}: automatic hit for 1 damage; bypass 1d6 ${check.bypassDie} (${check.bypassesArmor?"bypasses armor to hit weapon directly":"hits facing armor"}).`;
  }

  // --- Swing down from a moving vehicle (p. 46) ---
  if(mode==="swingDown") {
    if(!currentRoof)throw new Error("Be on top of a vehicle before swinging down.");
    if(currentRoof.readyAt&&now<currentRoof.readyAt) {
      throw new Error(`Finish reaching the top or standing up (${currentRoof.readyAt-now} phases remaining).`);
    }
    const vehTok=foot.parent.tokens.find(t=>t.uuid===currentRoof.vehicle);
    if(!vehTok?.actor)throw new Error("The carried vehicle token was not found.");
    const speed=Math.abs(vehTok.actor.system.speed??0);
    const body=vehTok.actor.system.design?.body??"";
    const fromSide=payload.fromSide===true;
    const pre=swingDownCheck({speed,body,fromSide,acrobaticsLevel:acroLevel,dice:7,modifier:finite(payload.modifier??0,"Modifier",{integer:true})});
    const dice=!pre.impossible&&!pre.automatic?(await roll("2d6")).total:null;
    const check=swingDownCheck({speed,body,fromSide,acrobaticsLevel:acroLevel,dice,modifier:finite(payload.modifier??0,"Modifier",{integer:true})});
    const occupied=vehicleOccupied(vehTok.actor,state,occupants);
    const hitched=!occupied&&hitchedToOccupiedTractor(vehTok.actor,state,occupants);
    const noticeRoll=occupied||hitched?(await roll("1d6")).total:null;
    const notice=beingNoticedCheck({body,occupied,hitchedOccupiedTractor:hitched,dieRoll:noticeRoll,modifier:finite(payload.noticeModifier??0,"Notice modifier",{integer:true})});

    const nextPed={...ped,climb:null,prone:!check.success,pace:"stationary",stoppedTurn:`${state.id}:${state.turn}`};
    await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>!actor.system.pedestrian?.climb?.roof,"swinging down from vehicle");
    await placeBehind(foot,tokenPose(vehTok),{tokenPose,updatePose});
    const noticeText=notice.noticed?"noticed":"unnoticed";
    if(check.success) {
      return `${actor.name}: swung down from ${vehTok.actor.name} (${speed} mph) without injury (${check.automatic?"automatic":`2d6 ${check.dice} + ${check.modifier} = ${check.total} vs ${check.target}`}; ${noticeText}).`;
    }
    const fall=await applyFallDamage(actor,check.failureImpact,state,roll,"failed swing down");
    return `${actor.name}: failed swinging down from ${vehTok.actor.name} (${check.impossible?"impossible speed":`2d6 ${check.dice} + ${check.modifier} = ${check.total} vs ${check.target}`}; ${noticeText}; ${fall.text}).`;
  }

  // --- Climb onto, Drop onto, or Vehicle-to-Vehicle onto a target moving vehicle (p. 45) ---
  const targetTok=await fromUuid(payload.targetUuid);
  if(!targetTok||targetTok.documentName!=="Token"||targetTok.actor?.type!=="vehicle"||targetTok.parent.id!==foot.parent.id) {
    throw new Error("Target a vehicle token on the same scene.");
  }
  const targetVeh=targetTok.actor;
  const targetShape=tokenPose(targetTok),footShape=tokenPose(foot);
  const body=targetVeh.system.design?.body??"",bed=targetVeh.system.design?.bed??"";
  const targetSpeed=Math.abs(targetVeh.system.speed??0);

  let effectiveSpeed=targetSpeed,useMode=mode,v2v=false;
  if(mode==="vehicleToVehicle") {
    if(!currentRoof)throw new Error("Start on top of a vehicle before making a vehicle-to-vehicle jump or climb.");
    if(currentRoof.readyAt&&now<currentRoof.readyAt) {
      throw new Error(`Finish reaching the top or standing up (${currentRoof.readyAt-now} phases remaining).`);
    }
    const fromTok=foot.parent.tokens.find(t=>t.uuid===currentRoof.vehicle);
    if(!fromTok?.actor||fromTok.uuid===targetTok.uuid)throw new Error("Target a different moving vehicle for vehicle-to-vehicle transfer.");
    const fromShape=tokenPose(fromTok);
    const riderPoint=counterPoint(fromShape.pose,currentRoof.forward??0,currentRoof.right??0);
    const gap=zoneDistance(riderPoint,{pose:targetShape.pose,length:targetShape.length,width:targetShape.width});
    const gapClean=Math.max(0,user.isGM&&payload.gapInches!==undefined?finite(payload.gapInches,"Gap inches",{min:0}):gap);
    const vMode=vehicleToVehicleMode(gapClean,{acrobaticsLevel:acroLevel});
    if(vMode.mode==="tooFar")throw new Error(`Vehicles are too far apart (${gapClean.toFixed(2)}" gap; max reach ${vMode.maxReach}").`);
    effectiveSpeed=Math.abs((fromTok.actor.system.speed??0)-(targetVeh.system.speed??0));
    useMode=vMode.mode;
    v2v=true;
  } else if(mode==="climb") {
    if(currentRoof)throw new Error("Already on top of a vehicle; use vehicle-to-vehicle transfer or swing down first.");
    const dist=zoneDistance(footShape.pose,{pose:targetShape.pose,length:targetShape.length,width:targetShape.width});
    if(dist>0.5+1e-8)throw new Error("Stand in an adjacent square to climb onto a moving vehicle.");
  } else if(mode==="drop") {
    if(currentRoof)throw new Error("Already on top of a vehicle; use vehicle-to-vehicle transfer or swing down first.");
    const pedFeet=Math.max(foot.toObject?.(true)?.elevation??foot.elevation??0,climbRecord(ped,state)?.top??0);
    const vehTop=(targetTok.toObject?.(true)?.elevation??targetTok.elevation??0)+vehicleBodyHeight(targetTok);
    if(pedFeet<=vehTop)throw new Error("Drop onto a moving vehicle only from an elevated position above its roof.");
    const dist=zoneDistance(footShape.pose,{pose:targetShape.pose,length:targetShape.length,width:targetShape.width});
    const reach=V2V_DROP_MAX_INCHES+acrobaticsJumpBonus(acroLevel);
    if(dist>reach+1e-8)throw new Error(`Move within ${reach}" of the vehicle footprint before dropping onto it (${dist.toFixed(2)}" away).`);
  }

  const mod=finite(payload.modifier??0,"Boarding modifier",{integer:true});
  let check;
  if(useMode==="climb") {
    const fromSide=payload.fromSide===true;
    const pre=climbMovingCheck({speed:effectiveSpeed,body,fromSide,acrobaticsLevel:acroLevel,dice:7,modifier:mod,vehicleToVehicle:v2v});
    const dice=!pre.impossible&&(!pre.automatic||v2v)?(await roll("2d6")).total:null;
    check=climbMovingCheck({speed:effectiveSpeed,body,fromSide,acrobaticsLevel:acroLevel,dice,modifier:mod,vehicleToVehicle:v2v});
  } else {
    const dice=(await roll("2d6")).total;
    check=dropOntoMovingCheck({body,bed,speed:effectiveSpeed,weather:state.firingWeather??"clear",acrobaticsLevel:acroLevel,dice,modifier:mod,vehicleToVehicle:v2v});
  }

  if(!check.success) {
    const nextPed={...ped,climb:null,prone:true,pace:"stationary",stoppedTurn:`${state.id}:${state.turn}`};
    await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>!actor.system.pedestrian?.climb?.roof,"failed moving boarding");
    await placeBehind(foot,targetShape,{tokenPose,updatePose});
    const fall=await applyFallDamage(actor,check.failureImpact,state,roll,`failed ${mode} onto moving vehicle`);
    const rollText=check.impossible?`effective speed ${check.effectiveSpeed} mph is impossible`:`2d6 ${check.dice} + ${check.modifier} = ${check.total} vs ${check.target}`;
    return `${actor.name}: failed ${mode} onto ${targetVeh.name} (${rollText}; ${fall.text}).`;
  }

  const occupied=vehicleOccupied(targetVeh,state,occupants);
  const hitched=!occupied&&hitchedToOccupiedTractor(targetVeh,state,occupants);
  const noticeRoll=occupied||hitched?(await roll("1d6")).total:null;
  const notice=beingNoticedCheck({body,occupied,hitchedOccupiedTractor:hitched,dieRoll:noticeRoll,modifier:finite(payload.noticeModifier??0,"Notice modifier",{integer:true})});

  const height=vehicleBodyHeight(targetTok);
  const climb={
    encounter:state.id,
    region:`roof:${targetTok.uuid}`,
    name:targetVeh.name,
    height,
    top:height,
    roof:{
      vehicle:targetTok.uuid,
      foot:foot.uuid,
      forward:0,
      right:0,
      noticed:notice.noticed,
      readyAt:now+ROOFTOP_STAND_PHASES
    }
  };
  const nextPed={...ped,climb,prone:useMode==="drop",pace:"stationary",stoppedTurn:`${state.id}:${state.turn}`};
  await savePerson(actor,{"system.pedestrian":replace(nextPed)},()=>actor.system.pedestrian?.climb?.roof?.vehicle===targetTok.uuid,"boarding moving vehicle");
  await updatePose(foot,{...footShape.pose,x:targetShape.pose.x,y:targetShape.pose.y},footShape.scale);
  const rollText=check.automatic&&!v2v?"automatic (<= 10 mph)":`2d6 ${check.dice}${check.modifier?` ${check.modifier>=0?"+":""}${check.modifier}`:""} = ${check.total} vs ${check.target}`;
  const noticeText=notice.automatic?(notice.noticed?"automatically noticed":"unnoticed (unoccupied)"):`notice 1d6 ${notice.roll} (1–${notice.chance}): ${notice.noticed?"noticed":"unnoticed"}`;
  return `${actor.name}: boarded top of ${targetVeh.name} (${mode}, ${rollText}; ${noticeText}; takes 1 s / 5 phases to reach top or stand up).`;
}
