// SPDX-License-Identifier: GPL-3.0-only
// Who may ask for refit work on a vehicle (issue #23; Sacha, 2026-12-24): "Players run refit on their own cars. They
// can buy, install, take off, sell and repair between fights. The GM's client still checks every rule, makes the
// rolls and moves the money, so nothing is free. A GM needs to be connected. Corrections and free edits stay
// GM-only."
//
// The requester is the authenticated user Foundry names for the command (the chat message's creator or the query's
// sender), never a payload field. The work itself still runs on the active GM's client through the one queue
// (serialGM in module/services/gameplay.mjs), which prices, rolls and writes; these checks only admit the request.
// Pure helpers: documents are passed in.

export const REFIT_NOT_OWNER="Only the vehicle's owner or the GM can ask for refit work on it.";
export const MECHANIC_NOT_OWNED="Choose a mechanic you own; only the GM can put another character to work.";
const OWNER="OWNER";

// Why this user may not ask for refit work on this vehicle, or null: a GM, or a user who owns the vehicle.
export function refitRefusal(actor,user) {
  if(user?.isGM)return null;
  if(!user||actor?.type!=="vehicle"||!actor.testUserPermission?.(user,OWNER))return REFIT_NOT_OWNER;
  return null;
}
export function assertRefitRequester(actor,user) {
  const refusal=refitRefusal(actor,user);
  if(refusal)throw new Error(refusal);
}

// Why this user may not put this character to work as the mechanic, or null. A player's mechanic is one of their own
// characters (the owner's default, not one of Sacha's rulings); the GM may use anyone. The mechanic's tools and any
// portable shop are read from the mechanic and the vehicle, both checked here, so no other payload document is used.
export function mechanicRefusal(person,user) {
  if(user?.isGM)return null;
  if(!user||!person||!person.testUserPermission?.(user,OWNER))return MECHANIC_NOT_OWNED;
  return null;
}
export function assertOwnedMechanic(person,user) {
  const refusal=mechanicRefusal(person,user);
  if(refusal)throw new Error(refusal);
}

// Garage work (+2 to the mechanic's roll, Classic p. 41): "Players can choose it themselves, and the chat report shows
// it" (Sacha, 2026-12-24, issue #23). Anyone who may ask for the job may choose it; every job done with garage tools
// says so in its report, whoever chose them. The mechanic's own kit and a portable shop case are still checked by the
// existing tool rules.
// The commands that put a mechanic to work with the chosen tools (a stock transfer, a recharge, a refuel, a trip and engine upkeep use no mechanic).
export const GARAGE_TOOL_ACTIONS=Object.freeze(new Set(["service","purchaseWeapon","purchaseAccessory","purchaseSidecar","purchaseSuspension","purchaseMagazine","purchasePlant","purchaseEnginePart","purchaseArmor","installArmor","changeArmorType","changeTireType","changeEngineMod","refitGear"]));
// The line a garage job's report ends with, or null; the dispatcher adds it once the job's mechanic roll is made.
// Garage is never swapped for other tools, so the request names it.
export function garageToolsNote({action,payload}={},user) {
  if(payload?.tools!=="garage"||!GARAGE_TOOL_ACTIONS.has(action))return null;
  if(action==="service"&&["transferStock","recharge","trip","refuel","upkeep","refillBoost","rechargeCapacitor","rechargeReserve","solarCharge","fillAmmoBox","fillAmmoBoxMagazines"].includes(payload.operation))return null;
  return `Garage tools were used (+2 to the mechanic's roll), chosen by ${user?.name||"the requester"}.`;
}
