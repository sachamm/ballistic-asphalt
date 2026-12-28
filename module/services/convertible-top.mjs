// SPDX-License-Identifier: GPL-3.0-only
import {convertibleErrors,convertibleOf,convertibleStatus} from "../rules/convertible-top.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {sameValue} from "../rules/linked-deployments.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function moveConvertible(vehicle,{down},state,person) {
  const items=vehicle.items.contents,cover=convertibleOf(items);
  if(cover?.type!=="component"||!(cover.system.durability.value>0))throw new Error("Choose a working convertible top.");
  const {design,armor}=vehicle.system;
  const [error]=convertibleErrors(items,{body:design.body,top:armor.top.max,metal:armor.top.metalMax});
  if(error)throw new Error(error);
  if(typeof down!=="boolean")throw new Error("Choose raise or lower.");
  if(state.movementStarted)throw new Error("Operate the top before movement starts in this phase.");
  const ruleset=activeRuleset(state);
  const status=convertibleStatus(items,state,{ruleset});
  if(status.moving)throw new Error("The convertible top is still moving.");
  if(status.down===down)throw new Error("The convertible top is already in that position.");
  const key=fireTurnKey(state);
  if(person.system.lastFired===key)throw new Error("This crew member has already acted this turn.");
  const before=foundry.utils.deepClone(cover.system.topMove??{}),move={encounter:state.id,down,due:phaseStamp(state)+phasesPerTurn(ruleset)};
  const write=value=>cover.update({"system.topMove":new foundry.data.operators.ForcedReplacement(value)});
  const saved=value=>sameValue(vehicle.items.get(cover.id)?.system.topMove,value);
  await startCrewOperation({name:cover.name,
    start:()=>write(move),started:()=>saved(move),cancel:()=>write(before),idle:()=>saved(before),
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${vehicle.name}: ${person.name} starts ${down?"lowering":"raising"} the convertible top. It finishes in turn ${state.turn+1}, phase ${state.phase}.`;
}
