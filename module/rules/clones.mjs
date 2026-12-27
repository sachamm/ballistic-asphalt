// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 43-44: clone bank and permanent
// memory-storage service (fees, monthly updates, body readability, rollback/revival).
// Pure deterministic rules only; no Foundry globals.
import {choice,finite} from "./validation.mjs";
import {characterSkill} from "./characters.mjs";

export const CLONE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:43});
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
  return {clones:[],nextId:1,memoryUnit:null,revivals:0,log:[]};
}

export function normalizeCloneRecord(record) {
  const src=record&&typeof record==="object"?record:{};
  const clones=Array.isArray(src.clones)?src.clones.map(c=>({...c})):[];
  const minNext=clones.length+1;
  const nextId=Number.isSafeInteger(src.nextId)&&src.nextId>=minNext?src.nextId:minNext;
  return {
    clones,
    nextId,
    memoryUnit:src.memoryUnit&&typeof src.memoryUnit==="object"?structuredClone(src.memoryUnit):null,
    revivals:Number.isSafeInteger(src.revivals)&&src.revivals>=0?src.revivals:0,
    log:Array.isArray(src.log)?src.log.map(entry=>({...entry})):[]
  };
}

// Captures the character's current skills and skill-point balances for a memory backup.
export function captureCharacterSnapshot(system) {
  const campaign=system?.campaign??{};
  return {
    driving:characterSkill(system,"driving"),
    gunnery:characterSkill(system,"gunnery"),
    mechanic:characterSkill(system,"mechanic"),
    general:finite(campaign.general??0,"General points",{min:0,integer:true}),
    skills:(campaign.skills??[]).map(entry=>({key:entry.key,level:entry.level})),
    skillPoints:(campaign.skillPoints??[]).map(entry=>({key:entry.key,points:entry.points})),
    healthMax:finite(system?.health?.max??3,"Max DP",{min:1,integer:true})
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

export function planGrowClone(record,{id}={}) {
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
  const clone={
    id:chosen,
    status:"growing",
    monthsLeft:CLONE_GROW_MONTHS,
    everProgrammed:false,
    programmed:false,
    monthsSinceProgram:0,
    snapshot:null
  };
  next.clones.push(clone);
  return {cost:CLONE_GROW_COST,clone,record:next};
}

// Advances a single clone by one month (or applies a monthly programming/upkeep decision).
export function planCloneMonthlyAction(record,{cloneId,action,snapshot=null}) {
  choice(action,["growTick","firstProgram","reprogram","upkeep","forfeit"],"clone monthly action");
  const next=normalizeCloneRecord(record);
  const index=next.clones.findIndex(entry=>entry.id===cloneId);
  if(index<0)throw new Error("Choose an existing clone in storage.");
  const clone={...next.clones[index]};

  if(action==="forfeit") {
    next.clones.splice(index,1);
    return {cost:0,clone:null,forfeited:true,record:next};
  }
  if(action==="growTick") {
    if(clone.status!=="growing")throw new Error("This clone has already finished growing.");
    const left=Math.max(0,(clone.monthsLeft??1)-1);
    clone.monthsLeft=left;
    if(left===0)clone.status="ready";
    next.clones[index]=clone;
    return {cost:0,clone,matured:clone.status==="ready",record:next};
  }
  if(clone.status!=="ready")throw new Error("Wait until this clone finishes its one-month growth before programming or upkeep.");
  if(action==="firstProgram") {
    if(clone.everProgrammed)throw new Error("First programming applies only once after the clone finishes growing; use monthly reprogramming.");
    if(!snapshot)throw new Error("A memory snapshot is required to program the clone.");
    Object.assign(clone,{everProgrammed:true,programmed:true,monthsSinceProgram:0,snapshot:structuredClone(snapshot)});
    next.clones[index]=clone;
    return {cost:CLONE_FIRST_PROGRAM_COST,clone,record:next};
  }
  if(action==="reprogram") {
    if(!clone.everProgrammed)throw new Error("Use first programming ($1,000) for a newly grown clone.");
    if(!snapshot)throw new Error("A memory snapshot is required to reprogram the clone.");
    Object.assign(clone,{programmed:true,monthsSinceProgram:0,snapshot:structuredClone(snapshot)});
    next.clones[index]=clone;
    return {cost:CLONE_REPROGRAM_COST,clone,record:next};
  }
  // upkeep ($1,000/month): keeps clone alive without reprogramming; if >1 month without
  // reprogramming, the clone's mind goes blank (Compendium p. 43).
  const monthsSince=(clone.monthsSinceProgram??0)+1;
  const wiped=Boolean(clone.programmed)&&monthsSince>1;
  Object.assign(clone,{monthsSinceProgram:monthsSince,programmed:wiped?false:clone.programmed,snapshot:wiped?null:clone.snapshot});
  next.clones[index]=clone;
  return {cost:CLONE_UPKEEP_COST,clone,wiped,record:next};
}

export function planProgramMemoryUnit(record,{snapshot}) {
  if(!snapshot)throw new Error("A memory snapshot is required to program the memory storage unit.");
  const next=normalizeCloneRecord(record);
  const updates=(next.memoryUnit?.updates??0)+1;
  next.memoryUnit={snapshot:structuredClone(snapshot),updates};
  return {cost:MEMORY_UNIT_PROGRAM_COST,memoryUnit:next.memoryUnit,record:next};
}

export function planCloneRevival(record,{cloneId,source="programmedClone",burned=false,damageTaken=0,hoursSinceDeath=0,frozenWithin24h=false,transportFee=0}={}) {
  choice(source,["programmedClone","memoryUnit","body"],"revival memory source");
  const next=normalizeCloneRecord(record);
  const index=next.clones.findIndex(entry=>entry.id===cloneId);
  if(index<0)throw new Error("Choose a clone body in storage to activate.");
  const clone=next.clones[index];
  if(clone.status!=="ready")throw new Error("This clone is still growing and cannot be activated yet.");

  let cost=0,snapshot=null,rollback=false;
  if(source==="programmedClone") {
    if(!clone.programmed||!clone.snapshot||(clone.monthsSinceProgram??0)>1) {
      throw new Error("This clone has no current monthly memory backup; use a memory storage unit or a readable body instead.");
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
