// SPDX-License-Identifier: GPL-3.0-only
import {checkSensor,lossTrigger,monitor,signalledWeapons,sensorTargets,LOSS_SOURCE} from "../rules/loss-triggers.mjs";
import {responseWeapon} from "../rules/laser-web.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {worldPublications} from "./publications.mjs";
import {fireTurnKey} from "../rules/weapon-readiness.mjs";

const person=id=>game.actors.get(id);
export function triggerRows(actor) {
  const items=actor.items.contents;
  return items.filter(lossTrigger).map(trigger=>{
    const {watchTarget,linkMembers=[]}=trigger.system;
    const targets=sensorTargets(trigger,actor.system,items,person);
    return {id:trigger.id,name:trigger.name,watched:targets.find(row=>row.id===watchTarget)?.name??"Disconnected",
      connected:linkMembers.map(id=>actor.items.get(id)?.name??"Missing weapon").join(", "),
      targets:targets.map(row=>({...row,selected:row.id===watchTarget})),
      guns:items.filter(item=>responseWeapon(item,actor.system,items)).map(item=>({id:item.id,name:item.name,checked:linkMembers.includes(item.id)}))};
  });
}

export async function wireTrigger(actor,{itemId,target,members},state) {
  if(state.active)throw new Error("Wire sensors between encounters.");
  if(actor.type!=="vehicle")throw new Error("Choose a vehicle.");
  const trigger=actor.items.get(itemId);
  checkSensor(trigger,actor.system,actor.items.contents,person,target,members);
  if(target)requireAllowedSource(trigger.name,LOSS_SOURCE,worldPublications());
  const result=await confirmedWrite(()=>trigger.update({"system.watchTarget":target,"system.linkMembers":members}),
    ()=>trigger.system.watchTarget===target&&JSON.stringify(trigger.system.linkMembers)===JSON.stringify(members));
  if(!result.saved)throw new Error("Trigger wiring was not confirmed saved.");
  return trigger.name+(target?" connected.":" disconnected.");
}

// Observe the GM's own command and queue writes. Do not broadcast trigger
// commands from client hooks or fire on reconnect with pre-existing damage.
export function watchLosses(state) {
  if(!state?.active)return [];
  const watched=[];
  for(const uuid of state.participants??[]) {
    const actor=foundry.utils.fromUuidSync(uuid);
    if(actor?.type!=="vehicle"||actor.system.destroyed)continue;
    for(const trigger of actor.items.contents.filter(lossTrigger)) {
      const read=()=>monitor(actor.items.get(trigger.id),actor.system,actor.items.contents,person);
      const before=read();
      if(before)watched.push({actor,trigger,ready:items=>signalledWeapons(before,read(),actor.system,items,fireTurnKey(state))});
    }
  }
  return watched;
}
