// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), pp. 47-48: gyrosluggers (GS1/GS2),
// seven rocket shell types, and under-rifle launchers (URGL/URGS).
// Pure rules only; no Foundry globals.
import {choice,finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {baseProfile} from "./personal-rounds.mjs";

export const GYROSLUGGER_KIND="personalGyroslugger";
export const GYRO_SHELL_KIND="personalGyroShell";
export const GYRO_RELOAD_KIND="gyrosluggerReload";
export const GYRO_SHELL_GE=0.5; // 1/2 GE per reload shell (p. 48 note c)
export const GYRO_RELOAD_PHASES_PER_SHELL=5; // 1 second per shell (p. 48 note c)
export const GYRO_MAX_RANGE=20;
export const GYRO_BURST_RADIUS=1;
export const GYRO_CLOUD_SIZE=1; // 1" x 1" smoke/paint cloud (p. 48 note c)

// Compendium p. 48 note c: seven rocket shell types for gyrosluggers and URGS.
export const GYRO_SHELLS=Object.freeze({
  standard:Object.freeze({key:"standard",label:"Standard",cost:100,damage:"2d6",burst:true,fireModifier:0,burnDuration:0,metalLossFrom:0}),
  ap:Object.freeze({key:"ap",label:"Armor-piercing (AP)",cost:150,damage:"2d6+2",burst:false,fireModifier:0,burnDuration:0,metalLossFrom:0}),
  hesh:Object.freeze({key:"hesh",label:"HESH",cost:250,damage:"2d6",burst:false,fireModifier:0,burnDuration:0,metalLossFrom:4}),
  incendiary:Object.freeze({key:"incendiary",label:"Incendiary",cost:300,damage:"1d6",burst:true,fireModifier:2,burnDuration:1,metalLossFrom:0}),
  flare:Object.freeze({key:"flare",label:"Flare",cost:50,damage:"1d6",halfDie:true,burst:false,fireModifier:1,burnDuration:0,metalLossFrom:0,flare:true}),
  smoke:Object.freeze({key:"smoke",label:"Smoke",cost:50,damage:"0",burst:false,fireModifier:0,burnDuration:0,metalLossFrom:0,cloud:"smoke"}),
  paint:Object.freeze({key:"paint",label:"Paint",cost:100,damage:"0",burst:false,fireModifier:0,burnDuration:0,metalLossFrom:0,cloud:"paint",paintVehicle:true})
});

export const GYRO_SHELL_TYPES=Object.freeze(Object.keys(GYRO_SHELLS));
export const GYROSLUGGER_PROFILES=Object.freeze(["gyroslugger1","gyroslugger2","underRifleGyroslugger"]);
export const UNDER_RIFLE_PROFILES=Object.freeze(["underRifleGrenadeLauncher","underRifleGyroslugger"]);
// Compendium p. 48 note d: any rifle (rifle, AV rifle, HAV rifle, assault rifle, laser rifle, Gauss rifle) or gyroslugger.
export const UNDER_RIFLE_HOSTS=Object.freeze([
  "rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","laserRifle","gaussRifle",
  "gyroslugger1","gyroslugger2"
]);

export const gyrosluggerItem=item=>Boolean(item?.type==="weapon"&&item.system?.personal&&item.system.kind===GYROSLUGGER_KIND);
export const gyroShellItem=item=>Boolean(item?.system?.personal&&item.system.kind===GYRO_SHELL_KIND);
export const underRifleItem=item=>Boolean(item?.type==="weapon"&&item.system?.personal&&UNDER_RIFLE_PROFILES.includes(item.system.personalProfile));
export const isHostGyroslugger=item=>Boolean(item?.type==="weapon"&&item.system?.personal&&["gyroslugger1","gyroslugger2"].includes(item.system.personalProfile));
export const underRifleHostEligible=item=>Boolean(item?.type==="weapon"&&item.system?.personal&&!item.system.storedIn&&UNDER_RIFLE_HOSTS.includes(baseProfile(item.system.personalProfile)));

export function gyroShellSpec(type) {
  return GYRO_SHELLS[choice(String(type??"").trim(),GYRO_SHELL_TYPES,"rocket shell type")];
}

export function validateGyroRounds(rounds,capacity) {
  if(!Array.isArray(rounds))throw new Error("Rocket shells must be an array.");
  if(rounds.length>capacity)throw new Error(`This weapon holds at most ${capacity} shell${capacity===1?"":"s"}.`);
  return rounds.map(shell=>gyroShellSpec(shell).key);
}

export function gyroRoundsCost(rounds,capacity) {
  return validateGyroRounds(rounds,capacity).reduce((sum,key)=>sum+GYRO_SHELLS[key].cost,0);
}

export function gyroLoadedRounds(data) {
  if(data?.kind!==GYROSLUGGER_KIND)throw new Error("Choose a rocket-shell pistol or under-rifle rocket-shell gun.");
  const capacity=finite(data.ammunition?.max,"Rocket-shell weapon capacity",{min:1,max:2,integer:true});
  const rounds=validateGyroRounds(data.rounds??[],capacity);
  if(rounds.length!==data.ammunition.value)throw new Error("Record the exact shell load order matching the loaded shell count before using this rocket-shell weapon.");
  return {capacity,rounds};
}

export function planGyroLoad(data,{shells=[],paid=false,mode="replace"}={}) {
  choice(mode,["replace","append"],"rocket shell loading mode");
  const append=paid||mode==="append";
  const capacity=finite(data.ammunition?.max,"Rocket-shell weapon capacity",{min:1,max:2,integer:true});
  const current=append?gyroLoadedRounds(data).rounds:[];
  const incoming=validateGyroRounds(shells,capacity);
  if(append&&!incoming.length)throw new Error("Specify at least one rocket shell to purchase and load.");
  const nextRounds=append?[...current,...incoming]:incoming;
  if(nextRounds.length>capacity)throw new Error(`Loading ${incoming.length} shell${incoming.length===1?"":"s"} exceeds this weapon's ${capacity}-shell capacity.`);
  return {
    nextRounds,
    addedRounds:incoming,
    addedCost:paid?gyroRoundsCost(incoming,capacity):0,
    ammunition:{...data.ammunition,value:nextRounds.length}
  };
}

export function gyroSpareShell(type) {
  const spec=gyroShellSpec(type);
  return {
    name:`Rocket shell: ${spec.label}`,
    type:"component",
    img:"systems/ballistic-asphalt/assets/weapon.svg",
    flags:{"ballistic-asphalt":{source:{publication:"compendium-2e-1990",page:48}}},
    system:{
      personal:true,
      kind:GYRO_SHELL_KIND,
      personalProfile:"gyroslugger1",
      clipType:spec.key,
      cost:spec.cost,
      ge:GYRO_SHELL_GE,
      ammunition:{value:1,max:1},
      durability:{value:1,max:1}
    }
  };
}

export function planGyroReload(weapon,spareShells,{ruleset=CLASSIC_RULESET}={}) {
  if(!gyrosluggerItem(weapon)||weapon.system.storedIn||(weapon.system.durability?.value??0)<=0||(weapon.system.quantity??1)!==1) {
    throw new Error("Choose an available unstored individual rocket-shell weapon to reload.");
  }
  const {capacity,rounds}=gyroLoadedRounds(weapon.system);
  const free=capacity-rounds.length;
  if(free<=0)throw new Error("This rocket-shell weapon is already fully loaded.");
  if(!Array.isArray(spareShells)||!spareShells.length)throw new Error("Choose at least one spare rocket shell to insert.");
  if(spareShells.length>free)throw new Error(`This rocket-shell weapon has room for at most ${free} more shell${free===1?"":"s"}.`);
  const seen=new Set(),inserted=[];
  for(const shell of spareShells) {
    if(!gyroShellItem(shell)||shell.system.storedIn||(shell.system.durability?.value??0)<=0||(shell.system.ammunition?.value??0)<1||(shell.system.quantity??1)!==1) {
      throw new Error("Choose available unstored individual spare rocket shells.");
    }
    if(seen.has(shell.id))throw new Error("Each spare rocket shell can only be inserted once.");
    seen.add(shell.id);
    inserted.push(gyroShellSpec(shell.system.clipType).key);
  }
  return {
    shellIds:spareShells.map(s=>s.id),
    inserted,
    nextRounds:[...rounds,...inserted],
    phases:inserted.length*phasesPerTurn(ruleset)
  };
}

// Validates an under-rifle weapon's attachment to a rifle or gyroslugger (p. 48 note d).
export function attachedUnderRifle(item,items) {
  if(!underRifleItem(item)||!item.system.attachedTo)return null;
  const host=items.find(entry=>entry.id===item.system.attachedTo);
  const duplicate=items.some(entry=>entry!==item&&!(entry.id&&item.id&&entry.id===item.id)&&underRifleItem(entry)&&entry.system?.attachedTo===item.system.attachedTo);
  if(item.system.storedIn||(item.system.quantity??1)!==1||!host||!underRifleHostEligible(host)||host.system.attachedTo||(host.system.quantity??1)!==1||duplicate) {
    throw new Error("Repair the invalid under-rifle weapon attachment before using this loadout.");
  }
  return host;
}

// Compendium p. 48 note d exception: a gyroslugger and an attached URGS may both fire in the same turn.
export function allowsPairedGyroUrgs(weapon,items,turnKey) {
  if(!weapon||!turnKey||weapon.system.lastFired===turnKey)return false;
  if(weapon.system.personalProfile==="underRifleGyroslugger"&&weapon.system.attachedTo) {
    const host=items.find(entry=>entry.id===weapon.system.attachedTo);
    return Boolean(host&&isHostGyroslugger(host)&&host.system.lastFired===turnKey);
  }
  if(isHostGyroslugger(weapon)) {
    const urgs=items.find(entry=>entry.system?.personalProfile==="underRifleGyroslugger"&&entry.system.attachedTo===weapon.id);
    return Boolean(urgs&&urgs.system.lastFired===turnKey);
  }
  return false;
}

// Half-die flare damage (rounded up, matching Sacha's half-die ruling in explosive-rounds.mjs).
export const gyroFlareDamage=die=>Math.ceil(finite(die,"Flare die",{min:1,max:6,integer:true})/2);

export function gyroSummary(data) {
  try {
    const {capacity,rounds}=gyroLoadedRounds(data);
    return `${rounds.length} / ${capacity} shell${capacity===1?"":"s"}${rounds.length?`; fires in order: ${rounds.join(", ")}`:"; empty"}`;
  } catch {
    return "Shell load needs repair: replace it during setup";
  }
}
