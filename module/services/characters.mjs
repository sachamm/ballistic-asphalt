// SPDX-License-Identifier: GPL-3.0-only
import {requireAllowedSource} from "../rules/publications.mjs";
import {RACING_SOURCE,raceAward} from "../rules/racing.mjs";
import {conscious,controlsAvailable} from "../rules/personal-effects.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {SKILLS,characterSkill,requireUsableSkill,startingSkills,advancementPlan,skillCheck,catchAllRoll,skillContest,VEHICLE_SKILLS,CONTEST_KINDS,climbingTask,climbGradeText,campaignTransaction} from "../rules/characters.mjs";
import {COMPENDIUM_PUBLICATION,compendiumSkillSource,acrobaticsStuntFailure,bladeParry,hasParryBlade,bodybuildingBenefits,explosivesMishap,stealthCheckTerms} from "../rules/compendium-skills.mjs";
import {resting} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {medicalEquipmentBonus} from "../rules/personal-tools.mjs";
import {vehicleSkillChoice} from "./vehicle-skill.mjs";
import {fundsBalance,withoutFunds} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {confirmedKills} from "../rules/fight-record.mjs";
import {CLONE_SOURCE,normalizeCloneRecord} from "../rules/clones.mjs";
import {worldPublications} from "./publications.mjs";
import {injurePerson} from "./medical.mjs";
import {pendingHitKey} from "./component-hits.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
const settle=value=>Math.round(value*1e6)/1e6;

// The readiness every skill check needs, for one character.
function checkReady(person,skill,state) {
  if(person.system.personalOperation?.encounter)throw new Error("Finish the pending personal equipment action before a skill check.");
  if(person.system.boarding?.encounter)throw new Error("Finish the pending door or boarding action first.");
  if(state.active&&state.participants.includes(person.uuid)&&(resting(person.system.pedestrian??{})||person.system.pedestrian?.standingUntil>phaseStamp(state)))throw new Error("Finish resting or standing before attempting another action.");
  if(!conscious(person.system))throw new Error("An unconscious character cannot attempt this check.");
  if(["driving","gunnery","handgunner","cyclist"].includes(skill)&&!controlsAvailable(person.system,{ruleset:activeRuleset(state)}))throw new Error("This character cannot operate vehicle or weapon controls.");
}
// The character's own terms for a check: skill level, medical equipment for
// Paramedic, and -2 while wounded to 2 DP.
export function checkTerms(person,skill,state=null) {
  const equipmentBonus=skill==="paramedic"?medicalEquipmentBonus(person.items.contents):0;
  return {level:characterSkill(person.system,skill,{ruleset:activeRuleset(state)}),equipmentBonus,adjustment:equipmentBonus-(person.system.health.value===2?2:0)};
}
// Classic p. 39: a vehicle skill takes the handling class of the vehicle its user is driving, less 2.
function vehicleTerms(person,skill,given,state,user) {
  const chosen=given!==undefined&&given!==null&&given!=="";
  if(!VEHICLE_SKILLS.includes(skill)) {
    if(chosen)throw new Error("A vehicle applies only to Driving and Cyclist checks.");
    return {modifier:0,text:""};
  }
  if(chosen&&given==="none"&&!user.isGM)throw new Error("Only the GM can leave the vehicle out of a roll.");
  const {vehicle,modifier,handlingClass,reason}=vehicleSkillChoice(person,skill,chosen?given:null,state);
  return vehicle?{modifier,text:` (${vehicle.name}, handling class ${handlingClass}: ${modifier>0?"+":""}${modifier})`}:{modifier:0,text:` (${reason})`};
}
const checkText=(result,modifier,equipmentBonus)=>`2d6 ${result.dice}, additional modifier ${modifier}${equipmentBonus?`, equipment +${equipmentBonus}`:""}, total ${result.total}`;

const RACE_FINISH_NAMES=Object.freeze({first:"first place",second:"second place",third:"third place",running:"still running at the finish",out:"out of the race"});
// The grade of a Climbing check (Sacha, 2026-12-25; #15): the map's where the climber is. The GM may give one for a
// single roll instead, or "none" for a check without a grade. `gradeAt(actor)` reads the map: {task, name} or a reason.
export function climbTask(actor,given,user,gradeAt) {
  const chosen=given!==undefined&&given!==null&&given!=="";
  if(chosen) {
    if(!user.isGM)throw new Error("The climb grade comes from the map. Only the GM can give another for a roll.");
    return given==="none"?null:{...climbingTask(given),text:climbGradeText(given)};
  }
  const {task,name,reason}=gradeAt(actor);
  if(!task)throw new Error(`${reason} ${user.isGM?"Set one in the Region's terrain form, or choose a grade for this roll.":"The GM sets one on the map, or makes this roll with a grade."}`);
  return {...climbingTask(task),text:`${climbGradeText(task)}, ${name}`};
}
export async function characterAction(actor,action,payload,state,user,roll,{gradeAt=()=>({reason:"There is nothing with a climb grade here."}),saveEncounter=null,headStarted=null}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own the character record to perform this action.");
  // Funds live in the keyed ledger (issue #141): read the derived balance and
  // change it only through applyFundsTransaction, never via this copy.
  const campaign=withoutFunds(foundry.utils.deepClone(actor.system.campaign??{general:0,months:0,skillPoints:[],skills:[],log:[]}));
  const funds=()=>fundsBalance(actor.system.campaign);
  campaign.prestige??=0;
  if(action==="skillCheck") {
    const ruleset=activeRuleset(state);
    const skill=requireUsableSkill(actor.system,payload.skill,worldPublications(),{ruleset});
    checkReady(actor,skill,state);
    const modifier=finite(payload.modifier??0,"Skill modifier");
    // Classic p. 40 task difficulty.
    const taskKey=payload.climbingTask,graded=taskKey!==undefined&&taskKey!==null&&taskKey!=="";
    if(graded&&skill!=="climbing")throw new Error("A climbing task applies only to Climbing checks.");
    const task=skill==="climbing"?climbTask(actor,taskKey,user,gradeAt):null;
    const car=vehicleTerms(actor,skill,payload.skillVehicle,state,user);
    const stealth=skill==="stealth"?stealthCheckTerms({onFoot:actor.system.onFoot!==false,underObservation:payload.underObservation===true,lighting:payload.stealthLighting??"poor",terrain:payload.stealthTerrain??"standard",camouflage:payload.stealthCamouflage===true}):null;
    const {level,equipmentBonus,adjustment}=checkTerms(actor,skill,state);
    const result=skillCheck({dice:(await roll("2d6")).total,level,modifier:modifier+(task?.modifier??0)+car.modifier+(stealth?.total??0)+adjustment});
    const context=task?` (${task.text})`:stealth?` (${stealth.lighting.label} ${stealth.lighting.modifier}, ${stealth.terrain.label} ${stealth.terrain.modifier>=0?"+":""}${stealth.terrain.modifier}${stealth.camouflage?`, camouflage +${stealth.camouflage}`:""})`:car.text;
    let extra="";
    if(skill==="acrobatics"&&!result.success&&(7-result.total)>=5) {
      const stunt=acrobaticsStuntFailure({total:result.total,success:false,damageDie:(await roll("1d6")).total});
      const injuryReport=stunt.damage>0?await injurePerson(actor,stunt.damage,state,{physicalImpact:true,cause:"acrobatics stunt failure"}):"0 injury";
      extra=` Missed by ${stunt.missedBy}: stunt fall 1d6-4 [${stunt.damageDie}] = ${stunt.damage} damage (${injuryReport}).`;
    } else if(skill==="explosives"&&!result.success) {
      const mishap=explosivesMishap((await roll("2d6")).total);
      extra=` Explosives mishap 2d6 ${mishap.dice}: ${mishap.summary}`;
    }
    return `${actor.name}, ${SKILLS[skill]}${context}: ${checkText(result,modifier,equipmentBonus)}; ${result.success?"success":"failure"}.${extra}`;
  }
  if(action==="bladeParry") {
    requireAllowedSource("Blade parry",compendiumSkillSource("blade"),worldPublications());
    checkReady(actor,"blade",state);
    if(!controlsAvailable(actor.system))throw new Error("An incapacitated or stunned character cannot parry.");
    if(actor.system.onFoot===false)throw new Error("Parry blade attacks while on foot.");
    const level=characterSkill(actor.system,"blade");
    if(level<0)throw new Error("Blade skill at base level or better is required to parry.");
    if(!hasParryBlade(actor.items.contents))throw new Error("Hold an available edged weapon to parry a blade attack.");
    const pendingIndex=state.active&&Array.isArray(state.pending)?state.pending.findIndex(hit=>hit.actorUuid===actor.uuid&&hit.bladeParry&&!hit.bladeParry.attempted):-1;
    const pendingHit=pendingIndex>=0?state.pending[pendingIndex]:null;
    if(pendingIndex===0&&headStarted?.(state,pendingHitKey))throw new Error("This blade hit has already started resolving and cannot be parried.");
    const attackMargin=pendingHit?pendingHit.bladeParry.margin:finite(payload.attackMargin??0,"Attacker to-hit margin",{min:0,integer:true});
    const modifier=finite(payload.modifier??0,"Parry modifier",{min:-30,max:30,integer:true});
    const result=bladeParry({dice:(await roll("2d6")).total,level,attackMargin,wounded:actor.system.health.value===2,modifier});
    const modText=modifier?`, modifier ${modifier>0?"+":""}${modifier}`:"";
    if(pendingHit&&saveEncounter) {
      if(result.parried)state.pending.splice(pendingIndex,1);
      else pendingHit.bladeParry.attempted=true;
      await saveEncounter(state);
      return `${actor.name}, Blade parry vs ${pendingHit.bladeParry.attackerName??"attacker"} (attack margin -${attackMargin}${modText}): 2d6 ${result.dice}, total ${result.total}; ${result.parried?"parried — queued damage cancelled":"failed to parry; queued hit remains"}.`;
    }
    return `${actor.name}, Blade parry (attack margin -${attackMargin}${modText}): 2d6 ${result.dice}, total ${result.total}; ${result.parried?"parried":"failed to parry"}.`;
  }
  if(action==="luckRoll") {
    // Classic pp. 38 and 41: the open roll for something no skill covers. Nothing is saved; the GM judges the total.
    checkReady(actor,"luck",state);
    const modifier=finite(payload.modifier??0,"Roll modifier"),{level,adjustment}=checkTerms(actor,"luck");
    const rolled=await roll("2d6");
    const result=catchAllRoll({dice:rolled.total,luck:level,modifier:modifier+adjustment});
    return `${actor.name}, no skill applies: 2d6 ${result.dice} [${rolled.dice.join(", ")}], Luck +${result.bonus}, additional modifier ${modifier}${adjustment?`, wounded ${adjustment}`:""}, total ${result.total}. Higher is better; the GM judges the result.`;
  }
  if(action==="skillContest") {
    // Classic p. 39: the referee calls a contest between two characters and
    // chooses each side's skill and modifiers. Nothing is saved; the GM applies
    // the outcome and may call the contest again when it is inconclusive.
    if(!user.isGM)throw new Error("Only the GM calls a contest of skills.");
    const kind=choice(payload.kind,Object.keys(CONTEST_KINDS),"contest kind");
    const opponent=game.actors.get(payload.opponent);
    if(opponent?.type!=="driver")throw new Error("Choose the opposing character.");
    if(opponent.id===actor.id)throw new Error("A character cannot contest against themselves.");
    const ruleset=activeRuleset(state);
    const sides=[[actor,payload.skill,payload.modifier],[opponent,payload.opponentSkill,payload.opponentModifier]].map(([person,key,value])=>({person,skill:requireUsableSkill(person.system,key,worldPublications(),{ruleset}),modifier:finite(value??0,"Skill modifier",{integer:true})}));
    // Name the side that can't take part, since either may be refused.
    for(const side of sides)try{checkReady(side.person,side.skill,state);}catch(error){throw new Error(`${side.person.name}: ${error.message}`);}
    const cars=sides.map((side,i)=>vehicleTerms(side.person,side.skill,i?payload.opponentVehicle:payload.skillVehicle,state,user));
    const terms=sides.map(side=>checkTerms(side.person,side.skill,state)),dice=[];
    for(let i=0;i<2;i++)dice.push((await roll("2d6")).total);
    const contest=skillContest({kind,sides:sides.map((side,i)=>({dice:dice[i],level:terms[i].level,modifier:side.modifier+cars[i].modifier+terms[i].adjustment}))});
    const lines=sides.map((side,i)=>`${side.person.name}, ${SKILLS[side.skill]}${cars[i].text}: ${checkText(contest.results[i],side.modifier,terms[i].equipmentBonus)}${kind==="ordinary"?`, ${contest.results[i].success?"success":"failure"}`:""}`);
    const outcome=contest.winner===null?`Inconclusive (${contest.reason}); the GM may continue the contest`:`${sides[contest.winner].person.name} wins (${contest.reason})`;
    return `${CONTEST_KINDS[kind]}: ${lines.join("; ")}. ${outcome}.`;
  }
  if(state.active)throw new Error("Resolve campaign advancement between encounters.");
  if(action==="startingSkills") {
    if(!user.isGM)throw new Error("Only the GM initializes a starting character.");
    if(campaign.log.length||campaign.skills.length||campaign.skillPoints.length||campaign.general||campaign.months||campaign.prestige||actor.system.lastFired)throw new Error("Use a new character without campaign advancement or combat history.");
    const plan=startingSkills(payload.allocations,{allowed:worldPublications(),ruleset:worldRuleset()});
    const update={};
    for(const key of ["driving","gunnery","mechanic"])update[`system.${key}`]=plan.levels[key];
    campaign.skills=Object.entries(plan.levels).filter(([key])=>!["driving","gunnery","mechanic"].includes(key)).map(([key,level])=>({key,level}));
    const bbLevel=plan.levels.bodybuilding??-1;
    if(bbLevel>=0) {
      const gain=bodybuildingBenefits(bbLevel).extraDP-bodybuildingBenefits(-1).extraDP;
      if(gain>0) {
        update["system.health.max"]=actor.system.health.max+gain;
        if(actor.system.health.value>0)update["system.health.value"]=actor.system.health.value+gain;
      }
    }
    campaign.log.push({action,pointsSpent:plan.spent,note:"Starting skill allocation",levels:plan.levels});
    update["system.campaign"]=campaign;
    await actor.update(update);
    return `${actor.name}: 30 starting points allocated; no training bill or downtime.`;
  }
  if(action==="campaignTransaction") {
    if(!user.isGM)throw new Error("Only the GM records campaign transactions.");
    const balance=funds(),result=campaignTransaction({kind:payload.kind,amount:payload.amount,prestige:campaign.prestige,funds:balance,personalUse:payload.personalUse===true});
    campaign.log.push({action,kind:payload.kind,amount:payload.amount,...result});
    // The ledger change is the rules' rounded new balance less the current one.
    await applyFundsTransaction(actor,{delta:settle(result.funds-balance),kind:`campaign-${payload.kind}`,label:payload.kind,insufficient:"Insufficient campaign funds."},{"system.campaign":campaign});
    return `${actor.name}: $${result.delta} recorded; balance $${result.funds}.`;
  }
  if(action==="raceAward") {
    // What a race pays one finisher (Dueltrack 1986 p. 30; issue #28): the prize, prestige, and points toward the
    // Driving skill and general points, in one update of the character.
    if(!user.isGM)throw new Error("Only the GM records race results.");
    if(state.active)throw new Error("Record race results after the encounter.");
    requireAllowedSource("A race award",{publication:RACING_SOURCE.publication,page:30},worldPublications());
    const finish=choice(payload.finish,["first","second","third","running","out"],"finish");
    const award=raceAward(finish,{totalValue:finite(Number(payload.totalValue??0),"Total value of the entrants",{min:0}),gasEvent:payload.gasEvent===true,escapedFire:payload.escapedFire===true});
    campaign.prestige+=award.prestige;campaign.general+=award.general;
    if(award.driver){const entry=campaign.skillPoints.find(entry=>entry.key==="driving")??{key:"driving",points:0};if(!campaign.skillPoints.includes(entry))campaign.skillPoints.push(entry);entry.points+=award.driver;}
    // kind, amount and note are what the campaign history shows.
    campaign.log.push({action,finish,...award,kind:RACE_FINISH_NAMES[finish],amount:award.prize,skill:award.driver?"driving":null,note:`prestige +${award.prestige}; ${award.driver} toward Driving; ${award.general} general points`});
    const before=actor.system.campaign?.log?.length??0;
    const result=await applyFundsTransaction(actor,{delta:award.prize,kind:"campaign-raceAward",label:`race: ${RACE_FINISH_NAMES[finish]}`},{"system.campaign":campaign});
    if(result?.cancelled||(actor.system.campaign?.log?.length??0)!==before+1)throw new Error(`${actor.name}: the race award was not confirmed saved; check the character's campaign record before trying again.`);
    return `${actor.name}: ${RACE_FINISH_NAMES[finish]}. Prize $${award.prize}; prestige +${award.prestige}; ${award.driver} toward the Driving skill; ${award.general} general skill points.`;
  }
  if(action==="recordCampaign") {
    if(!user.isGM)throw new Error("Only the GM records campaign awards and transactions.");
    const kind=choice(payload.kind,["funds","months","general","specific","prestige","kills"],"campaign entry");
    const amount=finite(payload.amount,"Amount",{integer:kind!=="funds"});
    const note=String(payload.note??"").trim();if(!note)throw new Error("Describe the campaign award or transaction.");
    if(kind==="specific") {
      const key=requireUsableSkill(actor.system,payload.skill,worldPublications(),{ruleset:worldRuleset()});
      if(["running","mechanic"].includes(key))throw new Error("This skill does not earn skill-specific points.");
      const entry=campaign.skillPoints.find(entry=>entry.key===key)??{key,points:0};
      if(entry.points+amount<0)throw new Error("The skill-point balance cannot be negative.");
      if(!campaign.skillPoints.includes(entry))campaign.skillPoints.push(entry);entry.points+=amount;
    } else if(kind==="kills") {
      // Kills from before the game kept count of them. They bring no prestige themselves (Classic p. 42; issue #590).
      if(confirmedKills(actor.system)+amount<0)throw new Error("The number of confirmed kills cannot be negative.");
    } else if(kind!=="funds") {if(kind!=="prestige"&&campaign[kind]+amount<0)throw new Error("The campaign balance cannot be negative.");campaign[kind]+=amount;}
    // A funds entry is a ledger change; applyFundsTransaction refuses a negative balance.
    campaign.log.push({action,kind,amount,skill:payload.skill??null,note,...(kind==="kills"?{confirmedKills:amount}:{})});
    const extraEffects={};
    if(kind==="months"&&amount>0&&(worldPublications().has(CLONE_SOURCE.publication)||actor.system.clone?.clones?.length||actor.system.clone?.elapsedMonths)) {
      const nextClone=normalizeCloneRecord(actor.system.clone);
      nextClone.elapsedMonths+=amount;
      extraEffects["system.clone"]=new foundry.data.operators.ForcedReplacement(nextClone);
    }
    await applyFundsTransaction(actor,{delta:kind==="funds"?amount:0,kind:"campaign-entry",label:note,insufficient:"The campaign balance cannot be negative."},{"system.campaign":campaign,...extraEffects});
    return `${actor.name}: campaign entry recorded.`;
  }
  if(action!=="improveSkill")throw new Error("Unknown character action.");
  const ruleset=worldRuleset();
  const key=choice(payload.skill,Object.keys(SKILLS),"skill"),specific=campaign.skillPoints.find(entry=>entry.key===key);
  const prevLevel=characterSkill(actor.system,key,{ruleset});
  const balance=funds(),plan=advancementPlan({skill:key,level:prevLevel,general:campaign.general,specific:specific?.points??0,funds:balance,months:campaign.months,allowed:worldPublications(),levelOf:other=>characterSkill(actor.system,other,{ruleset}),ruleset});
  Object.assign(campaign,{general:plan.general,months:plan.months});
  if(specific)specific.points=plan.specific;
  const update={"system.campaign":campaign};
  if(["driving","gunnery","mechanic"].includes(key))update[`system.${key}`]=plan.level;
  else {const existing=campaign.skills.find(entry=>entry.key===key);if(existing)existing.level=plan.level;else campaign.skills.push({key,level:plan.level});}
  let bbNote="";
  if(key==="bodybuilding") {
    const prevBB=bodybuildingBenefits(prevLevel),bb=bodybuildingBenefits(plan.level),gain=bb.extraDP-prevBB.extraDP;
    if(gain>0) {
      update["system.health.max"]=actor.system.health.max+gain;
      if(actor.system.health.value>0)update["system.health.value"]=actor.system.health.value+gain;
    }
    bbNote=`; max DP ${actor.system.health.max+Math.max(0,gain)}, body weight ${bb.bodyWeightLbs} lb, +${bb.extraCarryLbs} lb alternate carry`;
  }
  campaign.log.push({action,skill:key,...plan});
  await applyFundsTransaction(actor,{delta:settle(plan.funds-balance),kind:"skillAdvancement",label:key,insufficient:`Learning this skill requires $${plan.cost}.`},update);
  return `${actor.name}: ${SKILLS[key]} improved to ${plan.level}; ${plan.pointsSpent} points, ${plan.monthsUsed} training months${bbNote}.`;
}
