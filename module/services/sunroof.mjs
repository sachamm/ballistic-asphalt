// SPDX-License-Identifier: GPL-3.0-only
import {pintleOf,standingAtGun} from "../rules/pintle.mjs";
import {convertibleStatus,convertibleOf} from "../rules/convertible-top.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {roofRole,sunroofOf,sunroofErrors,sunroofStatus,throughSunroof} from "../rules/sunroof.mjs";
import {activeRuleset} from "./ruleset.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);

export async function operateSunroof(vehicle,{operation},state,person,people) {
  const items=vehicle.items.contents,roof=sunroofOf(items);
  const convertible=!roof&&pintleOf(items)&&convertibleOf(items)&&["stand","sit"].includes(operation);
  if(!convertible&&roof?.type!=="component")throw new Error("Install a sunroof first.");
  const [error]=sunroofErrors(items,vehicle.system.design.body);
  if(error)throw new Error(error);
  const ruleset=activeRuleset(state);
  const top=convertible&&convertibleStatus(items,state,{ruleset});
  const {open,moving}=top?{open:top.down,moving:top.moving}:sunroofStatus(items,state,{ruleset});
  if(top&&(!open||moving))throw new Error("Lower the convertible top fully first.");
  const upright=top?standingAtGun:throughSunroof;
  if(moving)throw new Error("The sunroof is still moving.");
  const standing=people.find(member=>upright(vehicle,member,state));
  if(["open","close"].includes(operation)) {
    if(!(roof.system.durability.value>0))throw new Error("The sunroof is damaged.");
    if(open===(operation==="open"))throw new Error("The sunroof is already in that position.");
    if(standing)throw new Error("Sit down before closing the sunroof.");
    const move={encounter:state.id,open:!open,due:phaseStamp(state)+1};
    await roof.update({"system.sunroofMove":replace(move)});
    if(!sunroofStatus(vehicle.items.contents,state,{ruleset}).moving)throw new Error("The sunroof movement did not save.");
    return `${vehicle.name}: the sunroof ${open?"closes":"opens"} at the end of this phase.`;
  }
  if(!["stand","sit"].includes(operation))throw new Error("Choose a sunroof operation.");
  if(!open)throw new Error("Open the sunroof first.");
  if(state.movementStarted)throw new Error("Change stance before movement starts in this phase.");
  if(!roofRole(vehicle.system,person.id))throw new Error("Only a passenger or gunner away from the controls can stand in the sunroof.");
  const stand=operation==="stand",key=fireTurnKey(state);
  if(top&&stand&&standing)throw new Error("Someone is already standing at the weapon.");
  if(top&&!stand&&standing!==person)throw new Error("Choose the person standing at the weapon.");
  if(stand&&standing)throw new Error("The sunroof is occupied.");
  if(!stand&&standing!==person)throw new Error("This person is not standing in the sunroof.");
  if(person.system.lastFired===key)throw new Error("This crew member has already acted this turn.");
  // Save the stance and action together on the same Actor.
  await person.update({"system.lastFired":key,"system.sunroofSeat":replace(stand?{encounter:state.id,vehicle:vehicle.uuid}:{})});
  if(person.system.lastFired!==key||upright(vehicle,person,state)!==stand)
    throw new Error("Check the saved stance and firing action before continuing.");
  return `${person.name} ${stand?top?"stands at the weapon":"stands in the sunroof":"sits down"} and spends a firing action.`;
}
