// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 49: optional weight-based encumbrance.
import {WEIGHT_ENCUMBRANCE_SOURCE,evaluateWeightLoadout,normalizeEncumbranceMode} from "../rules/weight-encumbrance.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {savePerson} from "./person-update.mjs";

const ID="ballistic-asphalt";
export const WEIGHT_ENCUMBRANCE_SETTING="alternateEncumbrance";

export function registerWeightEncumbrance(onChange=()=>{}) {
  game.settings.register(ID,WEIGHT_ENCUMBRANCE_SETTING,{
    name:"Compendium encumbrance mode (p. 49)",
    hint:"Choose standard grenade-equivalents (Classic GE) or optional Compendium weight-based encumbrance (pounds).",
    scope:"world",
    config:worldPublications().has(WEIGHT_ENCUMBRANCE_SOURCE.publication),
    type:String,
    choices:{ge:"Standard GE (Classic)",weight:"Weight-based (Compendium p. 49)"},
    default:"ge",
    onChange
  });
}

export function worldWeightEncumbranceEnabled() {
  if(!worldPublications().has(WEIGHT_ENCUMBRANCE_SOURCE.publication))return false;
  try{return game.settings.get(ID,WEIGHT_ENCUMBRANCE_SETTING)==="weight";}catch{return false;}
}

export function characterUsesWeightEncumbrance(system) {
  if(!worldPublications().has(WEIGHT_ENCUMBRANCE_SOURCE.publication))return false;
  return worldWeightEncumbranceEnabled()||system?.encumbranceMode==="weight";
}

export function characterWeightLoadout(actor,{holsters=0,slings=0,driving=false,onCycle=false}={}) {
  if(!actor||actor.type!=="driver")return null;
  const bb=characterSkill(actor.system,"bodybuilding");
  return evaluateWeightLoadout(actor.items?.contents??[],{bodybuildingLevel:bb,holsters,slings,driving,onCycle});
}

export function weightSpeedPenaltyMph(actor) {
  if(!actor||actor.type!=="driver"||!characterUsesWeightEncumbrance(actor.system))return 0;
  return characterWeightLoadout(actor)?.penaltyMph??0;
}

export async function setEncumbranceMode(actor,payload={},state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character record to change encumbrance mode.");
  requireAllowedSource("Optional weight-based encumbrance",WEIGHT_ENCUMBRANCE_SOURCE,worldPublications());
  if(state?.active)throw new Error("Switch encumbrance mode between encounters.");
  const mode=normalizeEncumbranceMode(payload.mode);
  await savePerson(actor,{"system.encumbranceMode":mode},()=>actor.system.encumbranceMode===mode,"changing encumbrance mode");
  const summary=mode==="weight"?characterWeightLoadout(actor):null;
  const worldOverride=mode==="ge"&&worldWeightEncumbranceEnabled()?" (world setting currently enforces weight-based encumbrance)":"";
  return `${actor.name}: encumbrance mode set to ${mode==="weight"?`weight-based (${summary.totalWeightLbs} lb, -${summary.penaltyMph} mph penalty)`:`standard GE${worldOverride}`}.`;
}
