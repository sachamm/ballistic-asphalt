// SPDX-License-Identifier: GPL-3.0-only
import {BUMPER_SOURCE,bumperTrigger,bumperWeapon,checkBumper,brokenBumpers} from "../rules/bumper-trigger.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";

export async function connectBumper(actor,{itemId,side,members},state) {
  if(state.active)throw new Error("Wire bumper triggers between encounters.");
  if(actor.type!=="vehicle")throw new Error("Choose a vehicle.");
  if(members?.length)requireAllowedSource("Bumper trigger",BUMPER_SOURCE,worldPublications());
  const trigger=actor.items.get(itemId);
  checkBumper(actor.system,actor.items.contents,trigger,side,members,{allowEmpty:true});
  // Saving the wiring in the workshop also makes a previously armed unit safe.
  const result=await confirmedWrite(()=>trigger.update({"system.mount":side,"system.linkMembers":members,"system.triggerArmed":false}),
    ()=>trigger.system.mount===side&&trigger.system.triggerArmed===false&&JSON.stringify(trigger.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("Bumper trigger wiring was not confirmed saved.");
  const wiring=members.length?"connected to "+members.map(id=>actor.items.get(id).name).join(", "):"disconnected";
  return actor.name+": "+side+" bumper trigger "+wiring+" and switched off.";
}

export async function switchBumper(actor,{itemId,armed},state,person) {
  const trigger=actor.items.get(itemId),turn=fireTurnKey(state);
  if(!bumperTrigger(trigger)||typeof armed!=="boolean")throw new Error("Choose an installed bumper trigger and its setting.");
  const previous=trigger.system.triggerArmed===true;
  if(previous===armed)throw new Error("The bumper trigger is already set that way.");
  if(person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
  if(armed) {
    checkBumper(actor.system,actor.items.contents,trigger,trigger.system.mount,trigger.system.linkMembers,{saved:true});
    if(!trigger.system.linkMembers.some(id=>bumperWeapon(actor.items.get(id),actor.system,actor.items.contents)))
      throw new Error("No usable connection remains on this bumper trigger.");
    if(trigger.system.durability.value<=0||brokenBumpers(actor.system,[trigger]).length)
      throw new Error("The trigger or its facing armor is gone.");
  }
  await startCrewOperation({name:trigger.name,
    start:()=>trigger.update({"system.triggerArmed":armed}),started:()=>trigger.system.triggerArmed===armed,
    cancel:()=>trigger.update({"system.triggerArmed":previous}),idle:()=>trigger.system.triggerArmed===previous,
    spend:()=>person.update({"system.lastFired":turn}),spent:()=>person.system.lastFired===turn});
  return actor.name+": "+trigger.system.mount+" bumper trigger "+(armed?"armed.":"switched off.");
}
