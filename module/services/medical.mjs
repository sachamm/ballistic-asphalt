// SPDX-License-Identifier: GPL-3.0-only
import {conscious} from "../rules/personal-effects.mjs";
import {advancePersonalEffects} from "./personal-effects.mjs";
import {injury,medicalStatus,firstAidEligibility,firstAid,recovery} from "../rules/medical.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {resting} from "../rules/pedestrians.mjs";
import {protectedPersonalInjury} from "../rules/personal-armor.mjs";
import {fireSuitExposure,wornFireSuit} from "../rules/fire-suits.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {medicalEquipmentBonus} from "../rules/personal-tools.mjs";
import {wornArmoredVest,wornFlakJacket,personalInterception} from "../rules/personal-vests.mjs";
import {rupture,swimmerTank,tankRate} from "../rules/aquatic-gear.mjs";
import {wornPortableKit,fieldRadioItem,packBatteryItem,backUnitStrikeOn,batteryFireChecks} from "../rules/personal-gear.mjs";
import {activeTripodShield,tripodShieldInterception} from "../rules/personal-tripods.mjs";
import {activeRiotShield,riotShieldInterception} from "../rules/riot-shield.mjs";
import {activePortableFlamethrower,pftInterception,pftExplosionHeading,PFT_STRIKE_MAX} from "../rules/anti-aircraft-pft.mjs";
import {stepDone,stepUpdate,itemChange,stepBase} from "./component-hits.mjs";
import {drivenVehicle} from "./driver-injury.mjs";
import {savePerson,tryPerson} from "./person-update.mjs";
import {isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
const copy=value=>foundry.utils.deepClone(value??{});
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const statusText=(health,medical)=>medicalStatus(health,medical).replace(/^./,letter=>letter.toLowerCase());

export async function injurePerson(person,amount,state,{bypassArmor=false,cause="injury",fatal=false,physicalImpact=false,vehicleFire=false,environmentalFire=false,flamethrower=false,weaponHit=false,fromFront=false,vehicleEffect="full",kitInterceptionDie,pftInterceptionDie,pftExplodeDie,pftHeading=null,onPftExplode=null,jacketInterceptionDie,vestInterceptionDie,tankDie,tripodShieldInterceptionDie,riotShieldInterceptionDie,pose=null,progress=null,inputs=null}={}) {
  finite(amount,"Injury",{min:0,integer:true});
  // The person as the injury is worked out from, before any wait (stepBase).
  const base=progress?stepBase(person,target=>[inputs?.(target)??null,target.system.onFoot??null,target.system.pedestrian?.encounter??null]):null;
  // A queued hit's injury is one update of the person, worn gear included, with its step's marker; a retry finding the marker skips it.
  const step=`injury-${person.id}`;
  if(stepDone(person,progress,step)!==undefined)return `${person.name}: the injury from this hit was already applied.`;
  const gear=new Map(),change=(item,paths)=>gear.set(item.id,{...gear.get(item.id),...paths});
  const ruleset=activeRuleset(state);
  const incoming=amount,suit=!bypassArmor?wornFireSuit(person):null;let shieldReport="",riotShieldReport="",suitReport="",kitReport="",pftReport="",pftExploded=false,jacketReport="",vestReport="";
  const shield=!bypassArmor&&weaponHit&&amount>0?activeTripodShield(person,pose,state,{ruleset}):null;
  if(shield) {
    const die=finite(tripodShieldInterceptionDie??(await new Roll("1d6").evaluate()).total,"Tripod gunshield interception die",{min:1,max:6,integer:true});
    const intercepted=tripodShieldInterception({amount,item:shield,die,vehicleEffect,ruleset});
    if(intercepted.intercepted) {
      if(intercepted.shieldDamage)change(shield,isDeluxeRuleset(ruleset)?{"system.durability.value":intercepted.remainingShieldDP}:{"system.tripodShield.value":intercepted.remainingShieldDP});
      amount=intercepted.overflow;
      shieldReport=`tripod gunshield 1d6 ${die}, ${intercepted.shieldDamage} shield damage (${intercepted.remainingShieldDP} DP left), ${amount} overflow`;
    } else {
      shieldReport=`tripod gunshield 1d6 ${die}, bypassed`;
    }
  }
  const riotShield=!bypassArmor&&weaponHit&&fromFront&&amount>0?activeRiotShield(person):null;
  if(riotShield) {
    const die=finite(riotShieldInterceptionDie??(await new Roll("1d6").evaluate()).total,"Riot shield interception die",{min:1,max:6,integer:true});
    const intercepted=riotShieldInterception({amount,shieldDP:riotShield.system.durability.value,die,vehicleEffect});
    if(intercepted.intercepted) {
      if(intercepted.shieldDamage)change(riotShield,{"system.durability.value":intercepted.remainingShieldDP});
      amount=intercepted.overflow;
      riotShieldReport=`riot shield 1d6 ${die}, ${intercepted.shieldDamage} shield damage (${intercepted.remainingShieldDP} DP left), ${amount} overflow`;
    } else {
      riotShieldReport=`riot shield 1d6 ${die}, bypassed`;
    }
  }
  const kit=!bypassArmor&&weaponHit&&amount>0?wornPortableKit(person):null;
  if(kit) {
    const die=finite(kitInterceptionDie??(await new Roll("1d6").evaluate()).total,"Portable kit interception die",{min:1,max:6,integer:true}),absorbed=die<=backUnitStrikeOn(kit)?Math.min(kit.system.durability.value,amount):0;
    // A struck pack battery may catch fire (2035 Catalog p. 33): the check is counted here and rolled at the turn's end.
    if(absorbed)change(kit,{"system.durability.value":kit.system.durability.value-absorbed,...(packBatteryItem(kit)&&state.active&&kit.system.packBurning!==true?{"system.fireChecks":batteryFireChecks(kit,`${state.id}:${state.turn}`)+1,"system.fireTurn":`${state.id}:${state.turn}`}:{})});amount-=absorbed;
    kitReport=`${packBatteryItem(kit)?"tripod battery":fieldRadioItem(kit)?"field radio":"portable kit"} 1d6 ${die}, ${absorbed} damage intercepted`;
  }
  const pft=!bypassArmor&&weaponHit&&amount>0?activePortableFlamethrower(person):null;
  if(pft) {
    const strikeDie=finite(pftInterceptionDie??(await new Roll("1d6").evaluate()).total,"PFT hit die",{min:1,max:6,integer:true});
    const hasFuel=(pft.system.ammunition?.value??0)>0;
    const explodeDie=strikeDie<=PFT_STRIKE_MAX&&hasFuel?finite(pftExplodeDie??(await new Roll("1d6").evaluate()).total,"PFT explosion die",{min:1,max:6,integer:true}):null;
    const struck=pftInterception({amount,pftDP:pft.system.durability.value,strikeDie,explodeDie,hasFuel});
    if(struck.exploded) {
      change(pft,{"system.durability.value":0,"system.ammunition.value":0});
      fatal=true;amount=0;pftExploded=true;
      pftReport=`portable flamethrower 1d6 ${strikeDie} (hit), explosion 1d6 ${explodeDie}: explodes fatally`;
    } else if(struck.hit) {
      if(struck.pftDamage)change(pft,{"system.durability.value":struck.remainingPftDP});
      amount=struck.overflow;
      pftReport=`portable flamethrower 1d6 ${strikeDie} (hit${explodeDie!==null?`, explosion 1d6 ${explodeDie} safe`:""}), ${struck.pftDamage} DP absorbed (${struck.remainingPftDP} DP left), ${amount} overflow`;
    } else {
      pftReport=`portable flamethrower 1d6 ${strikeDie}, missed pack`;
    }
  }
  // A flak jacket (2038 Catalog p. 31) is the outer layer: its own die, before the armored vest.
  const jacket=!bypassArmor&&weaponHit&&amount>0?wornFlakJacket(person):null;
  if(jacket) {
    const die=finite(jacketInterceptionDie??(await new Roll("1d6").evaluate()).total,"Flak jacket interception die",{min:1,max:6,integer:true}),absorbed=personalInterception({amount,jacketDP:jacket.system.durability.value,jacketDie:die}).jacket;
    if(absorbed)change(jacket,{"system.durability.value":jacket.system.durability.value-absorbed});amount-=absorbed;
    jacketReport=`flak jacket 1d6 ${die}, ${absorbed} damage intercepted`;
  }
  const vest=!bypassArmor&&weaponHit&&amount>0?wornArmoredVest(person):null;
  if(vest) {
    const die=finite(vestInterceptionDie??(await new Roll("1d6").evaluate()).total,"Vest interception die",{min:1,max:6,integer:true}),absorbed=personalInterception({amount,vestDP:vest.system.durability.value,vestDie:die}).vest;
    if(absorbed)change(vest,{"system.durability.value":vest.system.durability.value-absorbed});amount-=absorbed;
    vestReport=`armored vest 1d6 ${die}, ${absorbed} damage intercepted`;
  }
  if(suit&&amount>0&&(environmentalFire||vehicleFire)) {
    const previous=suit.system.thermalExposure??{},stamp=state.active?`${state.id}:${state.turn}`:"";
    if(stamp&&previous.last===stamp){amount=0;suitReport="fire suit exposure already counted this turn";}
    else {
      const exposure=fireSuitExposure(previous.turns??0);amount=exposure.damage;
      change(suit,{"system.thermalExposure.turns":exposure.turns,"system.thermalExposure.last":stamp});suitReport=`fire suit exposure ${exposure.turns} turns, ${amount} injury`;
    }
  } else if(suit&&flamethrower){amount=Math.floor(amount/2);suitReport=`fire suit halves flame injury to ${amount}`;}
  const tank=amount>0&&!environmentalFire&&!vehicleFire?swimmerTank(person):null;
  let tankReport="";
  if(tank) {
    const result=tankDie??(await new Roll("1d6").evaluate()).total;
    const leak=rupture(tank.system,amount,result,{ruleset});
    if(leak)change(tank,{"system.leaking":true,"system.airPhases":leak.airPhases});
    tankReport="Tank check "+result+(leak?". Leak, "+(leak.airPhases/tankRate(tank.system,ruleset)).toFixed(1)+" seconds of air left. ":". No new leak. ");
  }
  const protectionRoll=!bypassArmor&&vehicleFire&&person.system.bodyArmorType==="improved"&&person.system.bodyArmor.value>0?(await new Roll("1d6").evaluate()).total:null;
  const protectedHit=protectedPersonalInjury(person.system,amount,{bypassArmor,physicalImpact,vehicleFire,fireRoll:protectionRoll??6});
  const result=injury({health:person.system.health.value,armor:person.system.bodyArmor.value,...protectedHit});
  const medical=copy(person.system.medical);
  // A driver's lost DP is a hazard for the vehicle (Classic pp. 15 and 30), rolled once this injury is saved.
  const driving=result.loss>0||fatal?drivenVehicle(person,state)?.uuid:null;
  if(fatal){result.health=Math.min(-1,result.health);result.armor=0;}
  if(result.loss>0||fatal) {
    medical.responsive=false;medical.carriedDays=0;
    if(person.system.health.value>0&&result.health<=0)Object.assign(medical,{injury:state.active?{encounter:state.id,at:phaseStamp(state)}:null,attempted:false,stable:false});
    if(result.health<0||fatal)medical.dead=true;
  }
  if(result.loss>0||result.absorbed>0||fatal||protectionRoll!==null||shieldReport||riotShieldReport||suitReport||kitReport||pftReport||jacketReport||vestReport)medical.log=[...(medical.log??[]),{action:"injury",cause,amount:incoming,applied:protectedHit.amount,protectionRoll,shieldReport,...(riotShieldReport?{riotShieldReport}:{}),suitReport,kitReport,...(pftReport?{pftReport}:{}),...(pftExploded?{pftExploded:true}:{}),...(jacketReport?{jacketReport}:{}),vestReport,...(tankReport?{tankReport}:{}),absorbed:result.absorbed,health:result.health,encounter:state.id,at:phaseStamp(state),...(driving?{driving}:{})}];
  const down=result.health<2&&person.system.onFoot!==false&&person.system.pedestrian?.encounter;
  const worn=person.items.get(person.system.wornArmor);
  if(worn?.system.kind==="personalArmor")change(worn,{"system.durability.value":result.armor});
  await stepUpdate(person,progress,step,{"system.health.value":result.health,"system.bodyArmor.value":result.armor,"system.medical":replace(medical),...(down?{"system.pedestrian.standingUntil":null,"system.pedestrian.pace":"rest","system.pedestrian.prone":true}:{}),...(gear.size?{items:[...gear].map(([id,paths])=>itemChange(id,paths))}:{})},`${person.name}: the injury`,undefined,base);
  let pftSmokeReport="";
  if(pftExploded&&onPftExplode) {
    const heading=pftHeading??pftExplosionHeading((await new Roll("1d6").evaluate()).total);
    pftSmokeReport=await onPftExplode(person,heading,state)??"";
  }
  return `${person.name}: ${tankReport}${shieldReport?`${shieldReport}; `:""}${riotShieldReport?`${riotShieldReport}; `:""}${kitReport?`${kitReport}; `:""}${pftReport?`${pftReport}; `:""}${jacketReport?`${jacketReport}; `:""}${vestReport?`${vestReport}; `:""}${suitReport?`${suitReport}; `:""}${physicalImpact&&person.system.bodyArmorType==="impact"&&!bypassArmor?`impact-adjusted injury ${protectedHit.amount}; `:""}${protectionRoll!==null?`armor fire protection 1d6 ${protectionRoll}, ${protectedHit.amount?"exposed":"protected"}; `:""}${result.absorbed} body armor absorbed; ${result.health} DP, ${statusText(result.health,medical)}.${pftSmokeReport}`;
}

export async function expireMedical(state) {
  const reports=[],phases=phasesPerTurn(activeRuleset(state)),deadline=20*phases,now=phaseStamp(state,phases);
  for(const person of game.actors.filter(actor=>actor.type==="driver")) {
    const medical=copy(person.system.medical);
    if(person.system.health.value!==0||medical.stable||medical.dead||medical.injury?.encounter!==state.id||now-medical.injury.at<=deadline)continue;
    medical.dead=true;medical.log=[...(medical.log??[]),{action:"deadline",encounter:state.id,at:now}];
    await person.update({"system.medical":replace(medical)});reports.push(`${person.name}: twenty-turn rescue window expired.`);
  }
  return reports;
}

export async function medicalAction(patient,action,payload,state,user,roll,{onPftExplode=null}={}) {
  if(patient?.type!=="driver"||!patient.testUserPermission(user,"OWNER"))throw new Error("Own the character record to record treatment.");
  if(!user.isGM)throw new Error("The GM resolves injuries, treatment access and recovery time.");
  if(action==="injurePerson") {
    const kind=choice(payload.kind??(payload.physicalImpact?"impact":"ordinary"),["ordinary","impact","environmentalFire","vehicleFire","flamethrower"],"personal injury kind");
    return injurePerson(patient,payload.amount,state,{bypassArmor:payload.bypassArmor===true,physicalImpact:kind==="impact",vehicleFire:kind==="vehicleFire",environmentalFire:kind==="environmentalFire",flamethrower:kind==="flamethrower",weaponHit:["ordinary","flamethrower"].includes(kind),onPftExplode,cause:`GM ${kind}`});
  }
  const medical=copy(patient.system.medical);
  if(action==="endResponsiveness") {
    if(!medical.responsive)throw new Error("This casualty is not temporarily responsive.");
    medical.responsive=false;medical.log=[...(medical.log??[]),{action}];await patient.update({"system.medical":replace(medical)});
    return `${patient.name}: temporary responsiveness ended; DP unchanged.`;
  }
  if(action==="firstAid") {
    const helper=game.actors.get(payload.person);
    if(helper?.type!=="driver"||helper.id===patient.id||!conscious(helper.system))throw new Error("Choose a conscious helper other than the casualty.");
    if(helper.system.boarding?.encounter)throw new Error("The helper must finish the pending door or boarding action.");
    if(helper.system.personalOperation?.encounter)throw new Error("The helper must finish the pending personal equipment action before treatment.");
    if(state.active&&state.participants.includes(helper.uuid)&&(resting(helper.system.pedestrian??{})||helper.system.pedestrian?.standingUntil>phaseStamp(state)))throw new Error("The helper must finish resting or standing before treatment.");
    if(payload.inContact!==true)throw new Error("Confirm that the helper has reached the casualty.");
    const ruleset=activeRuleset(state);
    firstAidEligibility({health:patient.system.health.value,medical,encounter:state.id,at:phaseStamp(state),ruleset});
    const equipmentBonus=medicalEquipmentBonus(helper.items.contents);
    const result=firstAid({health:patient.system.health.value,medical,encounter:state.id,at:phaseStamp(state),dice:(await roll("2d6")).total,level:characterSkill(helper.system,"paramedic"),modifier:equipmentBonus,wounded:helper.system.health.value===2,ruleset});
    Object.assign(medical,{attempted:patient.system.health.value===0||medical.attempted,stable:result.stable,dead:result.dead,responsive:result.responsive});
    medical.log=[...(medical.log??[]),{action,helper:helper.id,equipmentBonus,dice:result.dice,total:result.total,success:result.success,encounter:state.id,at:phaseStamp(state)}];
    // The roll is made; the casualty's record is read back (#35). Unsaved, nothing changed and the attempt does not count.
    const entries=medical.log.length;
    await savePerson(patient,{"system.medical":replace(medical)},()=>(patient.system.medical?.log?.length??0)===entries&&Boolean(patient.system.medical.stable)===Boolean(medical.stable)&&Boolean(patient.system.medical.dead)===Boolean(medical.dead),"the first-aid result (its roll is discarded)");
    let pointsNote=result.points?" Two Paramedic skill points awarded.":"";
    if(result.points) {
      const campaign=copy(helper.system.campaign);campaign.skillPoints??=[];campaign.log??=[];
      const entry=campaign.skillPoints.find(entry=>entry.key==="paramedic");if(entry)entry.points+=2;else campaign.skillPoints.push({key:"paramedic",points:2});
      campaign.log.push({action:"firstAid",patient:patient.id,points:2});
      // A second character, so a second update: the treatment stands either way, and unsaved points are named for the GM.
      const unsaved=await tryPerson(helper,{"system.campaign":campaign},()=>(helper.system.campaign?.log?.length??0)===campaign.log.length);
      if(unsaved)pointsNote=` ${helper.name}'s two Paramedic skill points ${unsaved}; the GM adds them by hand.`;
    }
    return `${helper.name}: first aid 2d6 ${result.dice}${equipmentBonus?`, equipment +${equipmentBonus}`:""}, total ${result.total}, ${result.success?"success":"failure"}. ${patient.name}: ${statusText(patient.system.health.value,medical)}; DP unchanged.${pointsNote}`;
  }
  if(action==="recoverPerson") {
    if(state.active)throw new Error("Record recovery time between encounters.");
    const ruleset=activeRuleset(state),result=recovery({health:patient.system.health.value,max:patient.system.health.max,medical,days:payload.days,carriedDays:medical.carriedDays??0,ruleset});
    Object.assign(medical,{carriedDays:result.carriedDays,responsive:false});
    medical.log=[...(medical.log??[]),{action,days:payload.days,health:result.health}];
    await patient.update({"system.health.value":result.health,"system.medical":replace(medical)});
    await advancePersonalEffects(patient,payload.days*86400*phasesPerTurn(ruleset),{note:"Natural recovery days"});
    return `${patient.name}: ${result.health} DP after ${payload.days} recovery days; ${result.carriedDays} days toward the next point.`;
  }
  if(action==="adjudicateMedical") {
    if(!["stable","dead"].includes(payload.outcome)||patient.system.health.value!==0)throw new Error("Choose stabilized or dead for a zero-DP casualty.");
    const note=String(payload.note??"").trim();if(!note)throw new Error("Record the reason for the historical medical ruling.");
    Object.assign(medical,{stable:payload.outcome==="stable",dead:payload.outcome==="dead",attempted:true,responsive:false});
    medical.log=[...(medical.log??[]),{action,outcome:payload.outcome,note}];await patient.update({"system.medical":replace(medical)});
    return `${patient.name}: GM recorded ${payload.outcome==="stable"?"prior stabilization":"death"}.`;
  }
  throw new Error("Unknown medical action.");
}
