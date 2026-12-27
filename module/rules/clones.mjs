// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 43-44: clone bank and permanent
// memory-storage service (fees, monthly updates, body readability, rollback/revival).
// Pure deterministic rules only; no Foundry globals.
import {choice,finite} from "./validation.mjs";
import {CLASSIC_RULESET,DELUXE_RULESET,isDeluxeRuleset} from "./ruleset.mjs";

export const CLONE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:43});
export const CLONE_DELUXE_SOURCE=Object.freeze({publication:DELUXE_RULESET,page:28});
export const CLONE_SOURCES=Object.freeze([CLONE_SOURCE,CLONE_DELUXE_SOURCE]);

export function cloneAllowed(allowed,{ruleset=CLASSIC_RULESET}={}) {
  return isDeluxeRuleset(ruleset)||Boolean(allowed instanceof Set&&CLONE_SOURCES.some(source=>allowed.has(source.publication)));
}
export const CLONE_GROW_COST=10000;
export const CLONE_GROW_MONTHS=1;
export const CLONE_FIRST_PROGRAM_COST=1000;
export const CLONE_REPROGRAM_COST=3000;
export const CLONE_UPKEEP_COST=1000;
export const MEMORY_UNIT_PROGRAM_COST=25000;
export const MEMORY_UNIT_CARGO_WEIGHT=800;
export const MEMORY_UNIT_CARGO_SPACES=6;
export const CLONE_READ_COST=5000;
export const CLONE_MIN_TRANSPORT_COST=5000;
export const BODY_MAX_DAMAGE=10;
export const BODY_FRESH_HOURS=24;
export const BODY_FROZEN_HOURS=168;

export function emptyCloneRecord() {
  return {clones:[],nextId:1,elapsedMonths:0,memoryUnit:null,revivals:0,log:[]};
}

export function normalizeCloneRecord(record) {
  const src=record&&typeof record==="object"?record:{};
  const clones=Array.isArray(src.clones)?src.clones.map(c=>({...c})):[];
  const minNext=clones.length+1;
  const nextId=Number.isSafeInteger(src.nextId)&&src.nextId>=minNext?src.nextId:minNext;
  const elapsedMonths=Number.isSafeInteger(src.elapsedMonths)&&src.elapsedMonths>=0?src.elapsedMonths:0;
  return {
    clones,
    nextId,
    elapsedMonths,
    memoryUnit:src.memoryUnit&&typeof src.memoryUnit==="object"?structuredClone(src.memoryUnit):null,
    revivals:Number.isSafeInteger(src.revivals)&&src.revivals>=0?src.revivals:0,
    log:Array.isArray(src.log)?src.log.map(entry=>({...entry})):[]
  };
}

// Captures the character's raw persisted skill fields and skill-point balances for a memory backup.
export function captureCharacterSnapshot(system) {
  const campaign=system?.campaign??{};
  return {
    driving:Number.isSafeInteger(system?.driving)?system.driving:0,
    gunnery:Number.isSafeInteger(system?.gunnery)?system.gunnery:0,
    mechanic:Number.isSafeInteger(system?.mechanic)?system.mechanic:-1,
    general:finite(campaign.general??0,"General points",{min:0,integer:true}),
    skills:(campaign.skills??[]).map(entry=>({key:entry.key,level:entry.level})),
    skillPoints:(campaign.skillPoints??[]).map(entry=>({key:entry.key,points:entry.points})),
    healthMax:finite(system?.health?.max??3,"Max DP",{min:1,integer:true})
  };
}

// Derives live maturity, memory age, blanking (>1 month without reprogramming),
// and unpaid storage months against the character's campaign clock (`campaign.months`).
export function cloneEffectiveState(clone,currentMonth=null) {
  const hasMonth=Number.isSafeInteger(currentMonth)&&currentMonth>=0;
  const readyMonth=Number.isSafeInteger(clone?.readyMonth)?clone.readyMonth:null;
  const lastPaidMonth=Number.isSafeInteger(clone?.lastPaidMonth)?clone.lastPaidMonth:null;
  const lastProgramMonth=Number.isSafeInteger(clone?.lastProgramMonth)?clone.lastProgramMonth:null;
  const matured=clone?.status==="ready"||(hasMonth&&readyMonth!==null&&currentMonth>=readyMonth);
  const monthsLeft=matured?0:(hasMonth&&readyMonth!==null?Math.max(1,readyMonth-currentMonth):(clone?.monthsLeft??1));
  const unpaidMonths=matured&&hasMonth&&lastPaidMonth!==null?Math.max(0,currentMonth-lastPaidMonth):0;
  const elapsedProgram=clone?.programmed&&hasMonth&&lastProgramMonth!==null?Math.max(0,currentMonth-lastProgramMonth):0;
  const monthsSinceProgram=Math.max(clone?.monthsSinceProgram??0,elapsedProgram);
  const staleBlank=Boolean(clone?.programmed)&&monthsSinceProgram>1;
  const effectiveProgrammed=Boolean(clone?.programmed)&&!staleBlank;
  return {
    matured,
    monthsLeft,
    unpaidMonths,
    inArrears:unpaidMonths>0,
    monthsSinceProgram,
    staleBlank,
    effectiveProgrammed
  };
}

// Compendium p. 43: a dead body can be read into an unprogrammed clone only if it is
// not totally burned, took at most 10 hits of damage, and reaches the center within
// 24 hours (or 1 week / 168 hours if frozen within 24 hours of death).
export function bodyReadable({burned=false,damageTaken=0,hoursSinceDeath=0,frozenWithin24h=false}={}) {
  finite(damageTaken,"Body damage taken",{min:0,integer:true});
  finite(hoursSinceDeath,"Hours since death",{min:0});
  if(burned)return {readable:false,reason:"A totally burned body cannot be read."};
  if(damageTaken>BODY_MAX_DAMAGE)return {readable:false,reason:`A body that took more than ${BODY_MAX_DAMAGE} hits of damage cannot be read.`};
  const limit=frozenWithin24h?BODY_FROZEN_HOURS:BODY_FRESH_HOURS;
  if(hoursSinceDeath>limit) {
    return {
      readable:false,
      reason:frozenWithin24h
        ?`A frozen body must reach the clone center within ${BODY_FROZEN_HOURS} hours (1 week).`
        :`An unfrozen body must reach the clone center within ${BODY_FRESH_HOURS} hours of death.`
    };
  }
  return {readable:true,reason:"",limitHours:limit};
}

export function planGrowClone(record,{id,currentMonth=null}={}) {
  const next=normalizeCloneRecord(record);
  const used=new Set(next.clones.map(c=>c.id));
  let chosen;
  if(id!==undefined&&id!==null&&String(id).trim()) {
    chosen=String(id).trim();
    if(used.has(chosen))throw new Error(`Clone ID "${chosen}" already exists in storage.`);
  } else {
    let seq=next.nextId;
    while(used.has(`clone-${seq}`))seq+=1;
    chosen=`clone-${seq}`;
    next.nextId=seq+1;
  }
  const hasMonth=Number.isSafeInteger(currentMonth)&&currentMonth>=0;
  const clone={
    id:chosen,
    status:"growing",
    monthsLeft:CLONE_GROW_MONTHS,
    grownMonth:hasMonth?currentMonth:null,
    readyMonth:hasMonth?currentMonth+CLONE_GROW_MONTHS:null,
    lastPaidMonth:hasMonth?currentMonth+CLONE_GROW_MONTHS:null,
    lastProgramMonth:null,
    everProgrammed:false,
    programmed:false,
    monthsSinceProgram:0,
    snapshot:null
  };
  next.clones.push(clone);
  return {cost:CLONE_GROW_COST,clone,record:next};
}

// Advances a single clone by one month (or applies a monthly programming/upkeep decision).
export function planCloneMonthlyAction(record,{cloneId,action,snapshot=null,currentMonth=null}) {
  choice(action,["growTick","firstProgram","reprogram","upkeep","forfeit"],"clone monthly action");
  const next=normalizeCloneRecord(record);
  const index=next.clones.findIndex(entry=>entry.id===cloneId);
  if(index<0)throw new Error("Choose an existing clone in storage.");
  const clone={...next.clones[index]};
  const hasMonth=Number.isSafeInteger(currentMonth)&&currentMonth>=0;
  const eff=cloneEffectiveState(clone,hasMonth?currentMonth:null);

  if(action==="forfeit") {
    next.clones.splice(index,1);
    return {cost:0,clone:null,forfeited:true,record:next};
  }
  if(action==="growTick") {
    if(clone.status!=="growing")throw new Error("This clone has already finished growing.");
    if(hasMonth&&Number.isSafeInteger(clone.readyMonth)&&currentMonth<clone.readyMonth) {
      throw new Error(`This clone is still growing (${clone.readyMonth-currentMonth} campaign month(s) remaining; ready at campaign month ${clone.readyMonth}).`);
    }
    const left=hasMonth&&Number.isSafeInteger(clone.readyMonth)?Math.max(0,clone.readyMonth-currentMonth):Math.max(0,(clone.monthsLeft??1)-1);
    clone.monthsLeft=left;
    if(left===0) {
      clone.status="ready";
      if(hasMonth&&!Number.isSafeInteger(clone.lastPaidMonth))clone.lastPaidMonth=currentMonth;
    }
    next.clones[index]=clone;
    return {cost:0,clone,matured:clone.status==="ready",record:next};
  }
  if(!eff.matured)throw new Error("Wait until this clone finishes its one-month growth before programming or upkeep.");
  clone.status="ready";
  clone.monthsLeft=0;

  if(action==="firstProgram") {
    if(clone.everProgrammed)throw new Error("First programming applies only once after the clone finishes growing; use monthly reprogramming.");
    if(hasMonth&&eff.unpaidMonths>1)throw new Error(`Clone ${clone.id} has ${eff.unpaidMonths} month(s) of unpaid storage; settle monthly upkeep or forfeit it first.`);
    if(!snapshot)throw new Error("A memory snapshot is required to program the clone.");
    Object.assign(clone,{
      everProgrammed:true,
      programmed:true,
      monthsSinceProgram:0,
      ...(hasMonth?{lastProgramMonth:currentMonth,lastPaidMonth:currentMonth}:{}),
      snapshot:structuredClone(snapshot)
    });
    next.clones[index]=clone;
    return {cost:CLONE_FIRST_PROGRAM_COST,clone,record:next};
  }
  if(action==="reprogram") {
    if(!clone.everProgrammed)throw new Error("Use first programming ($1,000) for a newly grown clone.");
    if(hasMonth&&eff.unpaidMonths>1)throw new Error(`Clone ${clone.id} has ${eff.unpaidMonths} month(s) of unpaid storage; settle monthly upkeep or forfeit it first.`);
    if(!snapshot)throw new Error("A memory snapshot is required to reprogram the clone.");
    Object.assign(clone,{
      programmed:true,
      monthsSinceProgram:0,
      ...(hasMonth?{lastProgramMonth:currentMonth,lastPaidMonth:currentMonth}:{}),
      snapshot:structuredClone(snapshot)
    });
    next.clones[index]=clone;
    return {cost:CLONE_REPROGRAM_COST,clone,record:next};
  }
  // upkeep ($1,000/month): keeps clone alive without reprogramming; if >1 month without
  // reprogramming, the clone's mind goes blank (Compendium p. 43).
  if(hasMonth&&eff.unpaidMonths===0) {
    throw new Error(`Monthly upkeep for clone ${clone.id} is already current through campaign month ${currentMonth}.`);
  }
  const monthsPaid=hasMonth?eff.unpaidMonths:1;
  const monthsSince=hasMonth&&Number.isSafeInteger(clone.lastProgramMonth)
    ?Math.max(0,currentMonth-clone.lastProgramMonth)
    :(clone.monthsSinceProgram??0)+1;
  const wiped=Boolean(clone.programmed)&&monthsSince>1;
  Object.assign(clone,{
    monthsSinceProgram:monthsSince,
    ...(hasMonth?{lastPaidMonth:currentMonth}:{}),
    programmed:wiped?false:clone.programmed,
    snapshot:wiped?null:clone.snapshot
  });
  next.clones[index]=clone;
  return {cost:CLONE_UPKEEP_COST*monthsPaid,monthsPaid,clone,wiped,record:next};
}

export function planProgramMemoryUnit(record,{snapshot}) {
  if(!snapshot)throw new Error("A memory snapshot is required to program the memory storage unit.");
  const next=normalizeCloneRecord(record);
  const updates=(next.memoryUnit?.updates??0)+1;
  next.memoryUnit={snapshot:structuredClone(snapshot),updates};
  return {cost:MEMORY_UNIT_PROGRAM_COST,memoryUnit:next.memoryUnit,record:next};
}

export function planCloneRevival(record,{cloneId,source="programmedClone",burned=false,damageTaken=0,hoursSinceDeath=0,frozenWithin24h=false,transportFee=0,currentMonth=null}={}) {
  choice(source,["programmedClone","memoryUnit","body"],"revival memory source");
  const next=normalizeCloneRecord(record);
  const index=next.clones.findIndex(entry=>entry.id===cloneId);
  if(index<0)throw new Error("Choose a clone body in storage to activate.");
  const clone=next.clones[index];
  const hasMonth=Number.isSafeInteger(currentMonth)&&currentMonth>=0;
  const eff=cloneEffectiveState(clone,hasMonth?currentMonth:null);
  if(!eff.matured)throw new Error("This clone is still growing and cannot be activated yet.");
  if(eff.inArrears) {
    throw new Error(`Clone ${clone.id} has ${eff.unpaidMonths} month(s) of unpaid storage; settle monthly upkeep or forfeit it before revival.`);
  }

  let cost=0,snapshot=null,rollback=false;
  if(source==="programmedClone") {
    if(!eff.effectiveProgrammed||!clone.snapshot) {
      throw new Error("This clone has no current monthly memory backup (memory goes blank after more than one month without reprogramming); use a memory storage unit or a readable body instead.");
    }
    snapshot=structuredClone(clone.snapshot);
    rollback=true;
  } else if(source==="memoryUnit") {
    if(!next.memoryUnit?.snapshot)throw new Error("No permanent memory storage unit backup is recorded.");
    cost=CLONE_READ_COST;
    snapshot=structuredClone(next.memoryUnit.snapshot);
    rollback=true;
  } else {
    const check=bodyReadable({burned,damageTaken,hoursSinceDeath,frozenWithin24h});
    if(!check.readable)throw new Error(check.reason);
    const transport=finite(transportFee??0,"Body transport fee",{min:0});
    if(transport>0&&transport<CLONE_MIN_TRANSPORT_COST) {
      throw new Error(`Refrigerated body transport costs at least $${CLONE_MIN_TRANSPORT_COST} (or $0 if delivered privately).`);
    }
    cost=CLONE_READ_COST+transport;
    snapshot=null; // retains all memories and skills up to death
    rollback=false;
  }

  next.clones.splice(index,1);
  next.revivals+=1;
  return {cost,source,snapshot,rollback,cloneId:clone.id,record:next};
}
