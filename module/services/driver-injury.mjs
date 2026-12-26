// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 15 and 30: a vehicle whose driver is wounded or killed meets a D2 hazard. The injury names the vehicle in
// the person's medical log, in the same write as the lost DP (medical.mjs); the hazard is rolled once that hit or
// command is over. The vehicle lists the injuries it has answered (turnState.driverInjuries) in the same write as the
// control roll, so a repeated phase end neither skips one nor rolls it twice.
import {DRIVER_INJURY_DIFFICULTY} from "../rules/handling.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {controllerId} from "../rules/substitute-driver.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";

// The vehicle this person is driving in the encounter, as the injury finds them: conscious, aboard and at the controls.
export function drivenVehicle(person,state) {
  if(!state?.active||!conscious(person.system)||representedOnFoot(person.system,state.participants?.includes(person.uuid)))return null;
  for(const uuid of state.participants??[]) {
    const vehicle=globalThis.foundry?.utils?.fromUuidSync?.(uuid);
    if(vehicle?.type!=="vehicle"||vehicle.system.destroyed||vehicle.system.guidance?.senderId||controllerId(vehicle.system)!==person.id||game.actors.get(person.id)!==person)continue;
    if(!person.system.seatedVehicle||person.system.seatedVehicle===uuid)return vehicle;
  }
  return null;
}

// Injuries of drivers this encounter that their vehicle has not answered yet, oldest first.
function owed(state) {
  const list=[];
  for(const person of game.actors)if(person.type==="driver")for(const [index,entry] of (person.system.medical?.log??[]).entries()) {
    if(!entry?.driving||entry.encounter!==state.id)continue;
    const vehicle=globalThis.foundry?.utils?.fromUuidSync?.(entry.driving),id=`${state.id}|${person.id}|${index}`;
    if(vehicle?.type!=="vehicle"||vehicle.system.destroyed||vehicle.system.turnState?.driverInjuries?.includes(id))continue;
    list.push({person,vehicle,id,at:entry.at,out:entry.health<2});
  }
  return list.sort((a,b)=>a.at-b.at);
}

// Rolls each hazard owed. `control(vehicle, difficulty, also)` is the ordinary control check; `also()` gives what its
// write must save with it. A moving cycle without a sidecar whose driver was put out goes straight to Crash Table 1
// instead (p. 30, lostCycleDrivers), so its injury is only marked as answered. `reports` keeps what was rolled if a later one fails.
export async function driverInjuryHazards(state,{control,sidecarAttached},reports=[]) {
  if(!state?.active)return reports;
  for(const {person,vehicle,id,out} of owed(state)) {
    const mark=()=>({"system.turnState.driverInjuries":[...(vehicle.system.turnState?.driverInjuries??[]),id]});
    const crashes=out&&vehicleFamily(vehicle.system.design.body)==="cycle"&&!sidecarAttached(vehicle)&&vehicle.system.speed!==0;
    const summary=crashes?null:await control(vehicle,DRIVER_INJURY_DIFFICULTY,mark);
    if(crashes)await vehicle.update(mark());
    if(!vehicle.system.turnState?.driverInjuries?.includes(id))throw new Error(`${vehicle.name}: the D${DRIVER_INJURY_DIFFICULTY} hazard for the injury to ${person.name}, who was driving, was not saved; it is still to be rolled.`);
    if(summary)reports.push(`${vehicle.name}: ${person.name} was injured while driving, a D${DRIVER_INJURY_DIFFICULTY} hazard: ${summary}.`);
  }
  return reports;
}
