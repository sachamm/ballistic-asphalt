// SPDX-License-Identifier: GPL-3.0-only
import {cargoDoorErrors,cargoDoorStatus} from "../rules/cargo-door.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {sameValue} from "../rules/linked-deployments.mjs";
import {startCrewOperation} from "./crew-operation.mjs";

export async function moveCargoDoor(actor,{itemId,open},state,person) {
  const door=actor.items.get(itemId),key=fireTurnKey(state);
  if(door?.type!=="component"||door.system.kind!=="cargoDoor"||door.system.location==="cargo"||!(door.system.durability.value>0))
    throw new Error("Choose a working, installed cargo door.");
  const [error]=cargoDoorErrors(actor.items.contents,actor.system.design.body);
  if(error)throw new Error(error);
  if(typeof open!=="boolean")throw new Error("Choose open or close.");
  const status=cargoDoorStatus(door,state);
  if(status.moving)throw new Error("The cargo door is still moving.");
  if(status.open===open)throw new Error("The cargo door is already in that position.");
  if(person.system.lastFired===key)throw new Error("This crew member has already acted this turn.");
  const before=foundry.utils.deepClone(door.system.cargoDoorMove??{}),move={encounter:state.id,turn:state.turn+2,open};
  const write=value=>door.update({"system.cargoDoorMove":new foundry.data.operators.ForcedReplacement(value)});
  const saved=value=>sameValue(actor.items.get(itemId)?.system.cargoDoorMove,value);
  await startCrewOperation({name:door.name,
    start:()=>write(move),started:()=>saved(move),cancel:()=>write(before),idle:()=>saved(before),
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${actor.name}: ${person.name} starts ${open?"opening":"closing"} the ${door.system.mount} cargo door. It finishes at the end of turn ${move.turn-1}.`;
}
