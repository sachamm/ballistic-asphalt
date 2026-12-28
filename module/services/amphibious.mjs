// SPDX-License-Identifier: GPL-3.0-only
import {afloat,amphibiousHost,hullChange,hullSpeed} from "../rules/amphibious.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {worldPublications} from "./publications.mjs";

const enabled=actor=>worldPublications().has("compendium-2e-1990")&&amphibiousHost(actor.system.design?.body)&&installedWorking(actor.items.contents,"amphibiousMod");
export const workingWaterHull=actor=>Boolean(actor.system.amphibious?.water&&enabled(actor));
const pending=(system,state)=>Boolean(state?.active&&state.id&&system.amphibious?.pending===state.id);

export function hullControl(actor,state) {
  if(actor.system.turnState?.heli?.airborne||!afloat(actor.system)&&(!state?.active||!enabled(actor)))return null;
  return {pending:pending(actor.system,state),water:afloat(actor.system),timed:Boolean(state?.active)};
}

async function saveMode(actor,water,performancePatch) {
  const performance=performancePatch(actor,water);
  const speed=hullSpeed(actor.system.speed,performance["system.topSpeed"],water);
  await actor.update({"system.amphibious":{water,pending:null,due:null},"system.speed":speed,...performance});
  if(actor.system.amphibious?.pending||actor.system.amphibious?.water!==water||actor.system.speed!==speed)
    throw new Error("Hull change was not saved.");
}

export async function startHullChange(actor,state,user,{owned,requireEncounter,hasController,installedPerformancePatch}) {
  owned(actor,user);
  // Between encounters the crew can always recover the chassis for service.
  if(!state.active&&afloat(actor.system)) {
    await saveMode(actor,false,installedPerformancePatch);
    return actor.name+" returns to land handling.";
  }
  requireEncounter(actor,state);
  if(!hasController(actor,state))throw new Error("A driver must be at the controls.");
  const ruleset=activeRuleset(state);
  const next=hullChange(actor.system,{id:state.id,stamp:phaseStamp(state),working:enabled(actor),ruleset});
  await actor.update({"system.amphibious":next});
  if(!pending(actor.system,state))throw new Error("Hull change was not saved.");
  return next.water?"Retracting the hull over one turn.":"Extending the hull over one turn.";
}

export async function finishHullChange(actor,state,performancePatch) {
  const saved=actor.system.amphibious;
  if(actor.system.destroyed)return "";
  if(actor.system.turnState?.heli?.airborne) {
    if(!saved?.water||enabled(actor))return "";
    // Clear the failed hull without replacing flight performance with land stats.
    await actor.update({"system.amphibious":{water:false,pending:null,due:null}});
    if(actor.system.amphibious?.water)throw new Error("Hull loss was not saved.");
    return actor.name+" loses its amphibious hull in flight.";
  }
  if(saved?.water&&!enabled(actor)) {
    await saveMode(actor,false,performancePatch);
    return actor.name+" loses amphibious handling. Check the current terrain.";
  }
  const ruleset=activeRuleset(state);
  if(!pending(actor.system,state)||phaseStamp(state)<saved.due)return "";
  const water=!saved.water&&enabled(actor);
  await saveMode(actor,water,performancePatch);
  if(!saved.water&&!water)return actor.name+" cannot complete the hull change.";
  return actor.name+(water?" now handles as a dinghy.":" returns to land handling.");
}
