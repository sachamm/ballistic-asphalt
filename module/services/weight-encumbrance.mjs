// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990), p. 49: optional weight-based encumbrance.
import {
  WEIGHT_ENCUMBRANCE_SOURCE,HOLSTER_MAX,SLING_MAX,
  evaluateWeightLoadout,weightLoadoutAdditionRefusal,normalizeEncumbranceMode
} from "../rules/weight-encumbrance.mjs";
import {isCycleBody} from "../rules/cycles-trikes.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {finite} from "../rules/validation.mjs";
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

function seatedDriveContext(actor) {
  const vehicleId=actor?.system?.seatedVehicle;
  if(!vehicleId)return {driving:false,onCycle:false};
  const vehicle=game.actors?.get?.(vehicleId)??game.actors?.find?.(a=>a.id===vehicleId||a.uuid===vehicleId);
  if(!vehicle||vehicle.type!=="vehicle")return {driving:false,onCycle:false};
  const driving=actor.system.onFoot===false&&(vehicle.system.crew??[]).some(entry=>entry.actorId===actor.id&&entry.role==="driver");
  return {driving,onCycle:isCycleBody(vehicle.system?.design?.body)};
}

export function characterWeightOptions(actor,overrides={}) {
  const drive=overrides.driving===undefined?seatedDriveContext(actor):{driving:Boolean(overrides.driving),onCycle:Boolean(overrides.onCycle)};
  return {
    bodybuildingLevel:characterSkill(actor?.system,"bodybuilding"),
    holsters:overrides.holsters??actor?.system?.holsters??0,
    slings:overrides.slings??actor?.system?.slings??0,
    driving:drive.driving,
    onCycle:overrides.onCycle??drive.onCycle
  };
}

export function characterWeightLoadout(actor,overrides={}) {
  if(!actor||actor.type!=="driver")return null;
  return evaluateWeightLoadout(actor.items?.contents??[],characterWeightOptions(actor,overrides));
}

export function weightAdditionRefusal(actor,addedItem,overrides={}) {
  if(!actor||actor.type!=="driver")return null;
  const items=actor.items?.contents??[];
  return weightLoadoutAdditionRefusal(items,[...items,addedItem],characterWeightOptions(actor,overrides));
}

export function assertCarriedLoadLegal(actor,items=actor?.items?.contents??[],{geError,system=actor?.system,mode="full"}={}) {
  if(characterUsesWeightEncumbrance(system)) {
    const opts=characterWeightOptions(actor);
    if(mode==="addition") {
      const refusal=weightLoadoutAdditionRefusal(actor.items?.contents??[],items,opts);
      if(refusal)throw new Error(refusal);
      return;
    }
    const check=evaluateWeightLoadout(items,opts);
    if(!check.valid)throw new Error(check.issues[0]);
    return;
  }
  const limit=personalCarryLimit(system);
  if(personalLoad(items,limit)>limit) {
    throw new Error(typeof geError==="function"?geError(limit):(geError??`This loadout exceeds the ${limit}-GE carrying limit.`));
  }
}

export function weightSpeedPenaltyMph(actor) {
  if(!actor||actor.type!=="driver"||!characterUsesWeightEncumbrance(actor.system))return 0;
  return characterWeightLoadout(actor)?.penaltyMph??0;
}

export async function setEncumbranceMode(actor,payload={},state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character record to change encumbrance mode.");
  requireAllowedSource("Optional weight-based encumbrance",WEIGHT_ENCUMBRANCE_SOURCE,worldPublications());
  if(state?.active)throw new Error("Switch encumbrance mode or carry gear between encounters.");
  const mode=payload.mode!==undefined&&payload.mode!==""?normalizeEncumbranceMode(payload.mode):normalizeEncumbranceMode(actor.system.encumbranceMode??"ge");
  const holsters=payload.holsters!==undefined&&payload.holsters!==""?finite(Number(payload.holsters),"Holsters",{min:0,max:HOLSTER_MAX,integer:true}):(actor.system.holsters??0);
  const slings=payload.slings!==undefined&&payload.slings!==""?finite(Number(payload.slings),"Slings",{min:0,max:SLING_MAX,integer:true}):(actor.system.slings??0);
  await savePerson(actor,{
    "system.encumbranceMode":mode,
    "system.holsters":holsters,
    "system.slings":slings
  },()=>actor.system.encumbranceMode===mode&&(actor.system.holsters??0)===holsters&&(actor.system.slings??0)===slings,"changing encumbrance mode");
  const active=characterUsesWeightEncumbrance(actor.system);
  const summary=active?characterWeightLoadout(actor):null;
  const worldOverride=mode==="ge"&&worldWeightEncumbranceEnabled()?" (world setting currently enforces weight-based encumbrance)":"";
  return `${actor.name}: encumbrance mode set to ${active?`weight-based (${summary.totalWeightLbs} lb, -${summary.penaltyMph} mph penalty; ${holsters} holsters, ${slings} slings)`:`standard GE${worldOverride}`}.`;
}
