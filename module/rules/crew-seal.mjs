// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), printed p. 90. Measure the shared reserve in person-minutes.
import {choice,finite} from "./validation.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {isSemiTrailer} from "./big-rigs.mjs";
import {isFunnyCar,shellExposed} from "./drag-racing.mjs";
import {sunroofStatus} from "./sunroof.mjs";
import {convertibleStatus} from "./convertible-top.mjs";
import {topArmorLostToEjection} from "./escape-gear.mjs";
import {cargoDoorStatus} from "./cargo-door.mjs";

const supply=12*60;
const part=item=>item.system??item;
const installed=(item,kind)=>part(item).kind===kind&&part(item).location!=="cargo";
export const sealFitted=item=>installed(item,"crewSeal")&&!part(item).onSidecar;
export function crewSealErrors(items,body) {
  const seals=items.filter(item=>installed(item,"crewSeal")),bottles=items.filter(item=>installed(item,"airBottle"));
  if(!seals.length&&!bottles.length)return [];
  const errors=[];
  if(!["car","trike"].includes(vehicleFamily(body))||isCarTrailer(body)||isSemiTrailer(body))
    errors.push("A sealed crew compartment needs an enclosed land vehicle with crew space.");
  if(seals.length!==1||(part(seals[0]).quantity??1)!==1)
    errors.push("Fit one sealed crew compartment before adding extra air bottles.");
  if([...seals,...bottles].some(item=>part(item).onSidecar))
    errors.push("Install the crew seal and air bottles in the main body.");
  return errors;
}

// An open door or roof suspends protection. Closing it does not mend a breach.
function cabinOpen(system,items,state) {
  const doors=system.doors??{};
  return topArmorLostToEjection(items)||doors.left||doors.right||isFunnyCar(system.design.body)&&shellExposed(doors)||
    sunroofStatus(items,state).open||convertibleStatus(items,state).down||
    items.some(item=>installed(item,"cargoDoor")&&cargoDoorStatus(item,state).open);
}

export function crewSealView(system,items,state) {
  const unit=items.find(sealFitted);
  if(!unit)return null;
  const dp=part(unit).durability.value;
  const bottles=items.filter(item=>installed(item,"airBottle")&&!part(item).onSidecar&&part(item).durability.value>0)
    .reduce((sum,item)=>sum+(part(item).quantity??1),0);
  const capacity=supply*(1+bottles),used=system.reserveAirUsed??0;
  const failure=crewSealErrors(items,system.design.body)[0]||
    (system.destroyed?"Vehicle destroyed":system.sealBreached?"Armor penetrated":dp<=0?"Shielding destroyed":cabinOpen(system,items,state)?"Compartment open":"");
  return {dp,bottles,capacity,used,left:Math.max(0,capacity-used),failure,breached:!!system.sealBreached};
}

// Outside conditions are a scenario input. Filtration uses no reserve. If
// the air cannot be filtered the whole crew shares the available supply.
export function environmentalProtection(view,{hazard,minutes,people}) {
  choice(hazard,["filtered","gas","biological","chemical","radiation"],"outside hazard");
  finite(minutes,"Elapsed minutes",{integer:true,min:1,max:Number.MAX_SAFE_INTEGER});
  finite(people,"People aboard",{integer:true,min:1,max:Math.floor(Number.MAX_SAFE_INTEGER/minutes)});
  const demand=minutes*people;
  const spent=view.failure||hazard==="filtered"?0:Math.min(view.left,demand);
  const covered=view.failure?0:hazard==="filtered"?minutes:spent/people;
  return {spent,covered,unprotected:minutes-covered,left:view.left-spent};
}
