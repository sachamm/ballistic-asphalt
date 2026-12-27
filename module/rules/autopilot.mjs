// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 pp. 87–88. The owner plots the route and plays out its legs on the map.
import {movementSchedule} from "./movement.mjs";
import {finite} from "./validation.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isCarTrailer} from "./car-trailers.mjs";
import {vehicleSensors,ownRadarJammed} from "./vehicle-sensors.mjs";
import {plantDrowned} from "./drowning.mjs";
import {feedingPlant} from "./second-plant.mjs";
import {GUNNER_SOFTWARE} from "./computer-gunner.mjs";

export const PILOT_SOFTWARE="autopilotSoftware";
export const PILOT_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:87});
const fitted=item=>item.system.location!=="cargo";
const working=item=>fitted(item)&&item.system.durability?.value>0;
// Before the navigator had its own kind, it was the sole p. 88 carried computer.
function navigator(item) {
  const source=item.flags?.["ballistic-asphalt"]?.source;
  return item.system.kind==="navigationUnit"||
    (item.system.kind==="carriedGear"&&item.system.repairClass==="computer"&&item.system.cost===500&&
      source?.publication==="compendium-2e-1990"&&source.page===88);
}

export function autopilotRefusal(system,items,{encounterId,jamming=ownRadarJammed(system,items,encounterId)}={}) {
  const family=vehicleFamily(system.design.body);
  if(!["car","cycle","trike"].includes(family)||isCarTrailer(system.design.body))return "Choose a powered road vehicle.";
  if(family==="cycle"&&(!system.design.sidecar||system.sidecar?.attached===false))return "A motorcycle needs an attached sidecar.";
  const parts=items.filter(item=>working(item)&&(!item.system.onSidecar||system.design.sidecar&&system.sidecar?.attached!==false)),has=kind=>parts.some(item=>item.system.kind===kind);
  if(!has("autopilot"))return "Fit a working autopilot.";
  if(!parts.some(item=>item.system.kind==="plant"&&!plantDrowned(item))&&!feedingPlant(items))return "The autopilot needs a working power unit.";
  if(!parts.some(navigator)||!has("mapCard"))return "Connect a working navigation computer with a local or regional map card.";
  const sensors=vehicleSensors(parts,{jamming});
  if(!sensors.infrared&&!sensors.radar)return jamming
    ?"A radar jammer or radio blocker stops the radar. Switch off the vehicle's own, or use a working infrared sight."
    :"The autopilot needs radar or an infrared sight.";
  return "";
}

export function routeProgram(payload,topSpeed) {
  if(payload.positionFix!==true)throw new Error("Confirm satellite and local positioning service on this route.");
  const route=typeof payload.route==="string"?payload.route.trim():"";
  if(!route||route.length>300)throw new Error("Enter roads, turns and destination in up to 300 characters.");
  const speed=key=>{
    const value=finite(payload[key],key+" speed",{min:0,max:topSpeed});
    movementSchedule(value);
    return value;
  };
  return {route,cruise:speed("cruise"),passing:speed("passing"),turning:speed("turning"),engaged:true};
}

// The first installed package serves the controller. A destroyed package keeps its place, as on a gunner.
export const pilotPackage=items=>items.find(item=>item.system.kind===PILOT_SOFTWARE&&fitted(item));
export function pilotPenalty(items) {
  const pack=pilotPackage(items);
  const modifier=pack&&working(pack)?(pack.system.scrambled?GUNNER_SOFTWARE.scrambled:GUNNER_SOFTWARE.bonus):0;
  return 2-modifier;
}

export function pilotDriving(system,items,options) {
  return system.autopilot?.engaged===true&&!autopilotRefusal(system,items,options);
}

export function checkProgramSpeed(program,current,target) {
  const maximum=Math.max(program.cruise,program.passing,program.turning);
  if(target<0||target>maximum&&target>current)throw new Error("Use a forward speed within the route's programmed speeds, or disengage the autopilot.");
}
