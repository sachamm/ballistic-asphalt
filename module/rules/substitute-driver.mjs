// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: who can take over a moving vehicle whose driver is out, and what they can do. Pure helpers.
// The substitute is kept in the vehicle's turnState as {person, seat: "front" | "sidecar", controls: turn key}.
import {fireTurnKey} from "./weapon-readiness.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {vehicleFamily} from "./vehicles.mjs";

// Added to every maneuver a front-seat substitute makes.
export const SUBSTITUTE_DIFFICULTY=2;

export const substituteOf=vehicle=>vehicle?.turnState?.substitute?.person?vehicle.turnState.substitute:null;
const driverMember=vehicle=>(vehicle?.crew??[]).find(member=>member?.role==="driver");
// The person at the controls: the substitute while one is recorded, else the assigned driver.
export const controllerId=vehicle=>substituteOf(vehicle)?.person??driverMember(vehicle)?.actorId??"";
// A passenger can't use vehicle weapons, unless they took over the front controls.
export const barredPassenger=(vehicle,id)=>(vehicle?.crew??[]).find(member=>member.actorId===id)?.role==="passenger"&&substituteOf(vehicle)?.person!==id;
// A sidecar passenger fires only the sidecar's weapons, unless they took over the cycle ("any weapon").
export const barredSidecarRider=(vehicle,id)=>vehicle?.sidecar?.passengerId===id&&substituteOf(vehicle)?.person!==id;

const firedThisTurn=(system,state)=>Boolean(system)&&system.lastFired===fireTurnKey(state);
const FIRED="The substitute driver used weapons this turn, so they can't use the vehicle's controls until the next turn.";

// Why a maneuver other than straight travel is refused, or null.
export const substituteManeuverRefusal=(vehicle,system,state)=>substituteOf(vehicle)&&firedThisTurn(system,state)?FIRED:null;
// Why a speed change is refused, or null.
export function substituteSpeedRefusal(vehicle,system,state) {
  const substitute=substituteOf(vehicle);
  if(!substitute)return null;
  if(substitute.seat==="sidecar")return "A sidecar passenger can steer, but can't reach the brakes or the accelerator.";
  if(vehicle.speed===0)return "The vehicle has stopped: a new driver must take the driver's seat before it can move again.";
  return firedThisTurn(system,state)?FIRED:null;
}
// Why this person can't use a weapon this turn, or null.
export function substituteWeaponRefusal(vehicle,id,state) {
  const substitute=substituteOf(vehicle);
  return substitute?.person===id&&substitute.controls===fireTurnKey(state)?"The substitute driver used the vehicle's controls this turn, so they can't use weapons until the next turn.":null;
}
// The extra difficulty of a maneuver.
export const substituteDifficulty=(vehicle,maneuver)=>maneuver&&substituteOf(vehicle)?.seat==="front"?SUBSTITUTE_DIFFICULTY:0;
// Whether the vehicle still slows at the end of the turn, with this able substitute aboard: nobody held the accelerator.
export const substituteCoasts=(vehicle,system,state)=>Boolean(substituteOf(vehicle))&&(substituteOf(vehicle).seat==="sidecar"||firedThisTurn(system,state));

// The seat this person would steer from, or a refusal. The front seat is the player's word: seats aren't recorded.
export function substituteSeat({vehicle,family,id,sidecarRider=""}) {
  if(driverMember(vehicle)?.actorId===id)return {refusal:"Choose someone other than the driver."};
  if(family==="cycle")return sidecarRider&&sidecarRider===id?{seat:"sidecar"}:{refusal:"Only a sidecar passenger can steer a cycle whose driver is out."};
  if(!["gunner","passenger"].includes((vehicle.crew??[]).find(member=>member.actorId===id)?.role))return {refusal:"Only a gunner or passenger in the front seat can take control."};
  const held=substituteOf(vehicle)?.person;
  if(held&&held!==id)return {refusal:"Someone else already took control from the front seat, and a vehicle has only two seats in front."};
  return {seat:"front"};
}

// What the vehicle sheet offers during an encounter: who has the controls now, and who could take them. The command
// makes the full check. `person` looks up a character by ID.
export function takeControlView(vehicle,person) {
  const held=substituteOf(vehicle),driver=person(driverMember(vehicle)?.actorId),able=driver&&controlsAvailable(driver.system)&&driver.system.onFoot!==true;
  if(vehicle.destroyed||(!held&&(able||!vehicle.speed)))return null;
  const family=vehicleFamily(vehicle.design?.body),sidecarRider=vehicle.design?.sidecar&&vehicle.sidecar?.attached?vehicle.sidecar.passengerId??"":"";
  const people=able?[]:[...new Set([...(vehicle.crew??[]).map(member=>member.actorId),sidecarRider])]
    .filter(id=>id&&id!==held?.person&&substituteSeat({vehicle,family,id,sidecarRider}).seat&&person(id)).map(id=>({id,name:person(id).name}));
  return {holder:held?person(held.person)?.name??"":"",sidecar:held?.seat==="sidecar",people};
}
