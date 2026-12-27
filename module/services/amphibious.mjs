// SPDX-License-Identifier: GPL-3.0-only
import {afloat,amphibiousHost,hullChange} from "../rules/amphibious.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {worldPublications} from "./publications.mjs";
const enabled=actor=>worldPublications().has("compendium-2e-1990")&&amphibiousHost(actor.system.design?.body)&&installedWorking(actor.items.contents,"amphibiousMod");
const pending=(system,state)=>Boolean(state?.active&&state.id&&system.amphibious?.pending===state.id);
export function hullControl(actor,state) {
  if(!state?.active||!enabled(actor)||actor.system.turnState?.heli?.airborne)return null;
  return {pending:pending(actor.system,state),water:afloat(actor.system)};
}
export async function startHullChange(actor,state,user,{owned,requireEncounter,hasController}) {
  owned(actor,user);
  requireEncounter(actor,state);
  if(!hasController(actor,state))throw new Error("A driver must be at the controls.");
  const next=hullChange(actor.system,{id:state.id,stamp:phaseStamp(state),working:enabled(actor)});
  await actor.update({"system.amphibious":next});
  if(!pending(actor.system,state))throw new Error("Hull change was not saved.");
  return next.water?"Retracting the hull over one turn.":"Extending the hull over one turn.";
}

export async function finishHullChange(actor,state,performancePatch) {
  const saved=actor.system.amphibious;
  if(!pending(actor.system,state)||phaseStamp(state)<saved.due)return "";
  const ready=!actor.system.destroyed&&enabled(actor)&&!actor.system.turnState?.heli?.airborne;
  const water=ready?!saved.water:saved.water;
  await actor.update({"system.amphibious":{water,pending:null,due:null},...(ready?performancePatch(actor,water):{})});
  if(pending(actor.system,state)||actor.system.amphibious.water!==water)throw new Error("Hull change was not saved.");
  if(!ready)return actor.name+" cannot complete the hull change.";
  return actor.name+(water?" now handles as a dinghy.":" returns to land handling.");
}
