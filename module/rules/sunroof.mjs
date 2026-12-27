// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), p. 92. The opening is over the crew, not a truck's bed.
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";
import {controllerId} from "./substitute-driver.mjs";
import {occupiesTurretPosition,turretCapacity,turretPlace} from "./turrets.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

const data=item=>item.system??item;
const installed=item=>data(item).location!=="cargo";
export const sunroofOf=items=>items.find(item=>installed(item)&&data(item).kind==="sunroof");

export function sunroofErrors(items,body) {
  const roof=sunroofOf(items);
  if(!roof)return [];
  const parts=items.filter(installed).map(data),errors=[];
  if(!turretCapacity(body)||data(roof).onSidecar||data(roof).mount!=="top")
    errors.push("A sunroof needs a turret position above the crew.");
  if(parts.filter(part=>part.kind==="sunroof").length!==1||(data(roof).quantity??1)!==1)
    errors.push("Fit only one sunroof.");
  if(parts.some(part=>occupiesTurretPosition(part)&&turretPlace(part)==="turret"||
    part.kind==="weaponPod"&&part.mount==="top"||["earthStation","carTopCarrier"].includes(part.kind)))
    errors.push("The sunroof takes the place of the turret above the crew. Leave that roof position clear.");
  return errors;
}

export function sunroofStatus(items,state,{ruleset=CLASSIC_RULESET}={}) {
  const roof=sunroofOf(items),move=roof&&data(roof).sunroofMove;
  if(!state?.active||!move?.encounter||move.encounter!==state.id||typeof move.open!=="boolean"||!Number.isSafeInteger(move.due))
    return {open:false,moving:false};
  const moving=stampFor(state,ruleset)<move.due;
  return {open:moving?!move.open:move.open,moving};
}

export function roofRole(vehicle,id) {
  return controllerId(vehicle)!==id&&vehicle.crew.some(member=>member.actorId===id&&["gunner","passenger"].includes(member.role));
}

export function throughSunroof(vehicle,person,state,options) {
  const seat=person.system.sunroofSeat;
  return Boolean(seat?.vehicle&&seat.vehicle===vehicle.uuid&&seat.encounter===state.id&&
    roofRole(vehicle.system,person.id)&&sunroofStatus(vehicle.items.contents,state,options).open);
}

export function targetSunroof(vehicle,people,state,options) {
  const person=people.find(member=>throughSunroof(vehicle,member,state,options));
  if(!person)throw new Error("Nobody is standing in an open sunroof.");
  return person.uuid;
}
