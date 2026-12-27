// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 43-44: clone bank & memory storage service.
import {
  CLONE_SOURCE,normalizeCloneRecord,captureCharacterSnapshot,cloneEffectiveState,
  planGrowClone,planCloneMonthlyAction,planProgramMemoryUnit,planCloneRevival
} from "../rules/clones.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {choice} from "../rules/validation.mjs";
import {withoutFunds} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {worldPublications} from "./publications.mjs";
import {savePerson} from "./person-update.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const campaignMonth=actor=>Number.isSafeInteger(actor?.system?.campaign?.months)?actor.system.campaign.months:0;

export function clonePanel(actor) {
  const allowed=worldPublications().has(CLONE_SOURCE.publication);
  if(!allowed||actor?.type!=="driver")return null;
  const record=normalizeCloneRecord(actor.system.clone);
  const currentMonth=campaignMonth(actor);
  const dead=Boolean(actor.system.medical?.dead)||(actor.system.health?.value??3)<0;
  const clones=record.clones.map(c=>{
    const eff=cloneEffectiveState(c,currentMonth);
    const statusText=!eff.matured
      ?`growing (${eff.monthsLeft} mo left; ready month ${c.readyMonth??currentMonth+1})`
      :eff.inArrears
        ?`overdue (${eff.unpaidMonths} mo unpaid${eff.staleBlank?"; memory blank":""})`
        :eff.effectiveProgrammed
          ?`programmed (${eff.monthsSinceProgram} mo old)`
          :eff.staleBlank
            ?`blank (memory expired after ${eff.monthsSinceProgram} mo)`
            :"ready (unprogrammed)";
    return {
      ...c,
      isGrowing:c.status==="growing",
      matured:eff.matured,
      inArrears:eff.inArrears,
      label:`${c.id} · ${statusText}`
    };
  });
  return {
    clones,
    hasMemoryUnit:Boolean(record.memoryUnit?.snapshot),
    memoryUpdates:record.memoryUnit?.updates??0,
    revivals:record.revivals,
    dead,
    canRevive:dead&&clones.some(c=>c.matured&&!c.inArrears)
  };
}

export async function cloneService(actor,payload={},state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character record to manage clone services.");
  requireAllowedSource("Clone and memory-storage service",CLONE_SOURCE,worldPublications());
  if(state?.active)throw new Error("Manage clone bank and memory storage between encounters.");
  const job=choice(payload.job,["grow","monthly","programMemoryUnit","revive"],"clone service action");
  const current=normalizeCloneRecord(actor.system.clone);
  const currentMonth=campaignMonth(actor);
  const dead=Boolean(actor.system.medical?.dead)||(actor.system.health?.value??3)<0;

  if(job==="grow") {
    const id=typeof payload.cloneId==="string"&&payload.cloneId.trim()?payload.cloneId.trim():undefined;
    const plan=planGrowClone(current,{id,currentMonth});
    plan.record.log.push({job,cloneId:plan.clone.id,cost:plan.cost,month:currentMonth});
    await applyFundsTransaction(actor,{delta:-plan.cost,kind:"clone-grow",label:`Grow clone ${plan.clone.id}`,insufficient:`Growing a clone body costs $${plan.cost}.`},{"system.clone":replace(plan.record)});
    return `${actor.name}: started growing clone ${plan.clone.id} for $${plan.cost} (ready at campaign month ${plan.clone.readyMonth}).`;
  }

  if(job==="monthly") {
    const monthlyOp=choice(payload.monthlyAction,["growTick","firstProgram","reprogram","upkeep","forfeit"],"monthly clone action");
    if(["firstProgram","reprogram"].includes(monthlyOp)&&dead) {
      throw new Error("A dead character cannot record a fresh memory backup; use dead-body transfer during revival instead.");
    }
    const snapshot=["firstProgram","reprogram"].includes(monthlyOp)?captureCharacterSnapshot(actor.system):null;
    const plan=planCloneMonthlyAction(current,{cloneId:payload.cloneId,action:monthlyOp,snapshot,currentMonth});
    plan.record.log.push({job,action:monthlyOp,cloneId:payload.cloneId,cost:plan.cost,month:currentMonth});
    if(plan.cost>0) {
      await applyFundsTransaction(actor,{delta:-plan.cost,kind:`clone-${monthlyOp}`,label:`Clone ${monthlyOp} (${payload.cloneId})`,insufficient:`This clone service costs $${plan.cost}.`},{"system.clone":replace(plan.record)});
    } else {
      await savePerson(actor,{"system.clone":replace(plan.record)},()=>normalizeCloneRecord(actor.system.clone).log.length===plan.record.log.length,"updating clone storage");
    }
    if(monthlyOp==="forfeit")return `${actor.name}: clone ${payload.cloneId} forfeited for missed payment.`;
    if(monthlyOp==="growTick")return `${actor.name}: clone ${payload.cloneId} finished growing and is ready for first programming ($1,000).`;
    if(monthlyOp==="firstProgram")return `${actor.name}: clone ${payload.cloneId} received first programming for $${plan.cost}; current skills backed up.`;
    if(monthlyOp==="reprogram")return `${actor.name}: clone ${payload.cloneId} reprogrammed for $${plan.cost}; current skills backed up.`;
    return `${actor.name}: paid $${plan.cost} monthly upkeep on clone ${payload.cloneId}${plan.wiped?"; memory went blank after more than one month without reprogramming":""}.`;
  }

  if(job==="programMemoryUnit") {
    if(dead)throw new Error("A dead character cannot record a fresh memory backup; use dead-body transfer during revival instead.");
    const snapshot=captureCharacterSnapshot(actor.system);
    const plan=planProgramMemoryUnit(current,{snapshot});
    plan.record.log.push({job,cost:plan.cost,updates:plan.memoryUnit.updates,month:currentMonth});
    await applyFundsTransaction(actor,{delta:-plan.cost,kind:"clone-memoryUnit",label:"Program memory storage unit",insufficient:`Programming a permanent memory storage unit costs $${plan.cost}.`},{"system.clone":replace(plan.record)});
    return `${actor.name}: programmed permanent memory storage unit for $${plan.cost} (update #${plan.memoryUnit.updates}; 800 lb, 6 spaces as cargo).`;
  }

  // revive
  if(!user?.isGM)throw new Error("Only the GM confirms clone activation and revival.");
  if(!dead)throw new Error("Activate a clone only after the character has died.");
  const plan=planCloneRevival(current,{
    cloneId:payload.cloneId,
    source:payload.source??"programmedClone",
    burned:payload.burned===true,
    damageTaken:Number(payload.damageTaken??0),
    hoursSinceDeath:Number(payload.hoursSinceDeath??0),
    frozenWithin24h:payload.frozenWithin24h===true,
    transportFee:Number(payload.transportFee??0),
    currentMonth
  });
  plan.record.log.push({job,cloneId:plan.cloneId,source:plan.source,cost:plan.cost,rollback:plan.rollback,month:currentMonth});

  const nextMedical={...(foundry.utils.deepClone(actor.system.medical??{})),dead:false,stable:false,attempted:false,responsive:false,carriedDays:0,injury:null};
  nextMedical.log=[...(nextMedical.log??[]),{action:"cloneRevival",source:plan.source,cloneId:plan.cloneId,rollback:plan.rollback}];
  const nextHealthMax=plan.snapshot?plan.snapshot.healthMax:(actor.system.health?.max??3);
  const patch={
    "system.clone":replace(plan.record),
    "system.health.max":nextHealthMax,
    "system.health.value":nextHealthMax,
    "system.medical":replace(nextMedical),
    "system.personalEffects":{unconscious:0,stunned:0,blind:0,gasSevere:0,gasMild:0}
  };
  if(plan.snapshot) {
    const campaign=withoutFunds(foundry.utils.deepClone(actor.system.campaign??{general:0,months:0,skillPoints:[],skills:[],log:[]}));
    campaign.general=plan.snapshot.general;
    campaign.skills=structuredClone(plan.snapshot.skills);
    campaign.skillPoints=structuredClone(plan.snapshot.skillPoints);
    campaign.log=[...(campaign.log??[]),{action:"cloneRollback",source:plan.source,cloneId:plan.cloneId}];
    patch["system.driving"]=plan.snapshot.driving;
    patch["system.gunnery"]=plan.snapshot.gunnery;
    patch["system.mechanic"]=plan.snapshot.mechanic;
    patch["system.campaign"]=campaign;
  }

  if(plan.cost>0) {
    await applyFundsTransaction(actor,{delta:-plan.cost,kind:"clone-revive",label:`Revive clone ${plan.cloneId} (${plan.source})`,insufficient:`Reviving via ${plan.source} costs $${plan.cost}.`},patch);
  } else {
    await savePerson(actor,patch,()=>actor.system.health.value===nextHealthMax&&!actor.system.medical?.dead,"activating clone revival");
  }
  const sourceText=plan.source==="programmedClone"?"monthly programmed clone (skills rolled back to last backup)"
    :plan.source==="memoryUnit"?"permanent memory storage unit (skills rolled back to last backup)"
    :"dead body transfer (all memories and skills retained)";
  return `${actor.name}: revived in clone ${plan.cloneId} via ${sourceText}${plan.cost?` for $${plan.cost}`:""}; restored to ${nextHealthMax} DP.`;
}
