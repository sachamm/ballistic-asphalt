// SPDX-License-Identifier: GPL-3.0-only
// Folding stock (Compendium, second edition, 1990, p. 46; issue #27): $10.
// Adds 1 GE for pistols, subtracts 1 GE for rifles, shotguns, gyrosluggers or SMGs; not available for other hand
// weapons. Gives +1 to hit with pistols when unfolded, and -1 to hit for other eligible weapons when folded.
// Folding or unfolding counts as a firing action. Pure helpers only; no Foundry globals.
import {baseProfile} from "./personal-rounds.mjs";
import {finite} from "./validation.mjs";

export const FOLDING_STOCK_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:46});
export const FOLDING_STOCK_COST=10;
export const FOLDING_STOCK_PISTOLS=Object.freeze(["lightPistol","heavyPistol","machinePistol","gaussPistol"]);
export const FOLDING_STOCK_LONG_ARMS=Object.freeze([
  "rifle","antiVehicleRifle","heavyAntiVehicleRifle","assaultRifle","laserRifle","gaussRifle",
  "shotgun","doubleShotgun","smg","gyroslugger1","gyroslugger2"
]);

export function foldingStockClass(weapon) {
  if(weapon?.type!=="weapon"||!weapon.system?.personal||!["personalWeapon","personalGyroslugger"].includes(weapon.system.kind))return null;
  const base=baseProfile(weapon.system.personalProfile);
  if(FOLDING_STOCK_PISTOLS.includes(base))return "pistol";
  if(FOLDING_STOCK_LONG_ARMS.includes(base))return "longArm";
  return null;
}

export const hasFoldingStock=weapon=>Boolean(weapon?.system?.foldingStock);
export const unfoldedPistolStock=weapon=>hasFoldingStock(weapon)&&foldingStockClass(weapon)==="pistol"&&!weapon.system.stockFolded;

// To-hit modifier from a fitted folding stock: +1 for pistols when unfolded, -1 for long arms when folded.
export function foldingStockToHitModifier(weapon) {
  if(!hasFoldingStock(weapon))return 0;
  const kind=foldingStockClass(weapon);
  if(kind==="pistol")return weapon.system.stockFolded?0:1;
  if(kind==="longArm")return weapon.system.stockFolded?-1:0;
  return 0;
}

// Initial state when fitting a folding stock between encounters: pistols start unfolded (+1 GE, +1 to hit);
// long arms start folded (-1 GE, -1 to hit).
export function planFoldingStockFit(weapon) {
  const kind=foldingStockClass(weapon);
  if(!kind)throw new Error("A folding stock fits pistols, rifles, shotguns, rocket-shell pistols and submachine guns only.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records before fitting a folding stock.");
  if(weapon.system.storedIn)throw new Error("Retrieve this weapon before fitting a folding stock.");
  if(hasFoldingStock(weapon))throw new Error("This weapon already has a folding stock.");
  const currentGe=finite(weapon.system.ge??0,"Equipment bulk",{min:0});
  const folded=kind==="longArm";
  const nextGe=kind==="pistol"?currentGe+1:Math.max(0,currentGe-1);
  return {kind,folded,ge:nextGe,cost:(weapon.system.cost??0)+FOLDING_STOCK_COST,addedCost:FOLDING_STOCK_COST};
}

// Folding or unfolding a fitted stock: returns {folded, ge, kind, modifier}.
export function planFoldingStockToggle(weapon,targetFolded) {
  const kind=foldingStockClass(weapon);
  if(!kind||!hasFoldingStock(weapon))throw new Error("Choose an individual hand weapon fitted with a folding stock.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records first.");
  if(weapon.system.storedIn)throw new Error("Retrieve this weapon before folding or unfolding its stock.");
  if((weapon.system.durability?.value??0)<=0)throw new Error("This weapon is destroyed.");
  const currentlyFolded=Boolean(weapon.system.stockFolded);
  const folded=targetFolded===undefined?!currentlyFolded:Boolean(targetFolded);
  if(folded===currentlyFolded)throw new Error(folded?"This folding stock is already folded.":"This folding stock is already unfolded.");
  const currentGe=finite(weapon.system.ge??0,"Equipment bulk",{min:0});
  // Unfolding expands bulk by +1 GE (pistol 1->2, long arm base-1->base); folding reduces bulk by -1 GE.
  const nextGe=folded?Math.max(0,currentGe-1):currentGe+1;
  const modifier=kind==="pistol"?(folded?0:1):(folded?-1:0);
  return {kind,folded,ge:nextGe,modifier};
}

export function foldingStockSummary(weapon) {
  if(!hasFoldingStock(weapon))return "";
  const mod=foldingStockToHitModifier(weapon);
  const state=weapon.system.stockFolded?"folded":"unfolded";
  return mod?`Folding stock: ${state} (${mod>0?`+${mod}`:mod} to hit)`:`Folding stock: ${state}`;
}
