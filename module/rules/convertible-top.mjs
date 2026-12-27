// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), p. 89. Body armor remains on the car when the crew is exposed.
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";
import {controllerId} from "./substitute-driver.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isBusBody} from "./oversized.mjs";
import {throughSunroof,targetSunroof} from "./sunroof.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

const data=item=>item.system??item;
const installed=item=>data(item).location!=="cargo";
export const convertibleOf=items=>items.find(item=>installed(item)&&data(item).kind==="convertibleTop");
export const convertibleSpaces=(body,spaces)=>body==="pickup"?2:Math.ceil(spaces/6);

const roofPart=item=>{
  const part=data(item);
  return ["turret","sunroof","solarPanel","earthStation","carTopCarrier"].includes(part.kind)||
    part.kind!=="convertibleTop"&&["top","topBack","turret","turretBack"].includes(part.mount);
};

export function convertibleErrors(items,{body,top=0,metal=0}) {
  const cover=convertibleOf(items);
  if(!cover)return [];
  const parts=items.filter(installed),errors=[];
  if(!body||["van","wagon","camper"].includes(body)||isBusBody(body)||!["car","trike"].includes(vehicleFamily(body)))
    errors.push("This body cannot carry a convertible top.");
  if(data(cover).onSidecar||(data(cover).quantity??1)!==1||parts.filter(item=>data(item).kind==="convertibleTop").length!==1)
    errors.push("Fit one convertible top to the main body.");
  if(top>20||metal>0)errors.push("A convertible top takes at most 20 points of plastic armor and no metal.");
  if(parts.some(roofPart))errors.push("Remove roof weapons and accessories before fitting a convertible top.");
  return errors;
}

export function convertibleStatus(items,state,{ruleset=CLASSIC_RULESET}={}) {
  const cover=convertibleOf(items),move=cover&&data(cover).topMove;
  if(!state?.active||!move?.encounter||state.id!==move.encounter||!Number.isSafeInteger(move.due)||typeof move.down!=="boolean")
    return {moving:false,down:false};
  const remaining=move.due-stampFor(state,ruleset);
  if(remaining<=0)return {moving:false,down:move.down};
  return {moving:true,down:!move.down,remaining};
}

// A shot must still be legal when it is committed, including who is driving.
export function handOpening(vehicle,person,state,options) {
  if(throughSunroof(vehicle,person,state,options))return "sunroof";
  if(!convertibleStatus(vehicle.items.contents,state,options).down)return "";
  return controllerId(vehicle.system)===person.id?"driver":"crew";
}

export const roofPerson=part=>part==="sunroof"||part==="convertible";
export function targetRoofPerson(part,vehicle,people,state,position,options) {
  if(part==="sunroof")return targetSunroof(vehicle,people,state,options);
  if(!convertibleStatus(vehicle.items.contents,state,options).down)throw new Error("Choose a vehicle with its convertible top down.");
  const seat=Number.isSafeInteger(position)&&position>0?vehicle.system.crew[position-1]:null;
  const target=seat&&people.find(person=>person.id===seat.actorId);
  if(!target)throw new Error("Choose an occupied crew position in the convertible.");
  return target.uuid;
}
