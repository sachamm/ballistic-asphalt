// SPDX-License-Identifier: GPL-3.0-only
// A body-freezing unit (Vehicle Guide, volume 2, 1987, p. 56; issue #27): one dead person is kept frozen in it while
// the vehicle carries them. The unit's `assignedCrew` is that person. Pure helpers only; our readings are in
// docs/rules-sources.md.
import {medicalStatus} from "./medical.mjs";

export const BODY_FREEZER="bodyFreezer";
export const BODY_WEIGHT=150;
const data=item=>item?.system??item;
const idOf=item=>item.id??item._id;
export const bodyFreezer=item=>data(item)?.kind===BODY_FREEZER;
export const frozenBody=item=>bodyFreezer(item)?data(item).assignedCrew||"":"";
export const frozenBodyWeight=item=>frozenBody(item)?BODY_WEIGHT:0;
export const bodyFreezers=items=>items.filter(item=>bodyFreezer(item)&&data(item).location!=="cargo");

// `holder`: the name of any other vehicle that has this person, frozen or in its crew.
export function planFreezeBody(items,person,{itemId,holder=""}={}) {
  const unit=bodyFreezers(items).find(item=>idOf(item)===itemId);
  if(!unit)throw new Error("Choose an installed body-freezing unit.");
  if(data(unit).durability.value<1)throw new Error(`${unit.name} is destroyed.`);
  if(frozenBody(unit))throw new Error(`${unit.name} already holds a body.`);
  if(!person)throw new Error("Choose the person whose body goes in.");
  if(medicalStatus(person.system.health.value,person.system.medical)!=="Dead")throw new Error(`${person.name} is alive. The unit only takes the dead.`);
  if(items.some(item=>frozenBody(item)===person.id))throw new Error(`${person.name} is already in a unit on this vehicle.`);
  if(holder)throw new Error(`${person.name} is still aboard ${holder}. Take the body out of it first.`);
  return {unit,update:{_id:idOf(unit),system:{assignedCrew:person.id}}};
}
export function planThawBody(items,{itemId}={}) {
  const unit=items.find(item=>bodyFreezer(item)&&idOf(item)===itemId);
  if(!unit||!frozenBody(unit))throw new Error("Choose a body-freezing unit with a body in it.");
  return {unit,person:frozenBody(unit),update:{_id:idOf(unit),system:{assignedCrew:""}}};
}
