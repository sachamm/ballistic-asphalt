// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 30: who can take over a moving vehicle whose driver is out, and what they can do. Pure helpers.
// The vehicle's turnState keeps the substitute as {person, seat: "front" | "sidecar" |
// "backup"}, "backup" being a second driver position with controls of its own (second-driver.mjs), and separately who used its
// controls this turn (controlsUsed: {turn, people}), which outlasts a change of driver.
import {fireTurnKey} from "./weapon-readiness.mjs";
import {controlsAvailable} from "./personal-effects.mjs";
import {vehicleFamily} from "./vehicles.mjs";

// Added to every maneuver a front-seat substitute makes.
export const SUBSTITUTE_DIFFICULTY=2;

const sidecarRiderOf=vehicle=>vehicle?.design?.sidecar&&vehicle.sidecar?.attached?vehicle.sidecar.passengerId??"":"";
// The recorded substitute, while their place is still part of this vehicle: a sidecar that came off takes its rider along.
export function substituteOf(vehicle) {
  const record=vehicle?.turnState?.substitute;
  if(!record?.person)return null;
  return (record.seat==="sidecar"?sidecarRiderOf(vehicle)===record.person:(vehicle.crew??[]).some(member=>member?.actorId===record.person))?record:null;
}
const driverMember=vehicle=>(vehicle?.crew??[]).find(member=>member?.role==="driver");
// The person at the controls: the substitute while one is recorded, else the assigned driver.
export const seatedControllerId=vehicle=>substituteOf(vehicle)?.person??driverMember(vehicle)?.actorId??"";
export const controllerId=vehicle=>vehicle?.autopilot?.engaged?"":vehicle?.guidance?.operatorId||seatedControllerId(vehicle);
// A passenger can't use vehicle weapons, unless they took over the front controls.
export const barredPassenger=(vehicle,id)=>(vehicle?.crew??[]).find(member=>member.actorId===id)?.role==="passenger"&&substituteOf(vehicle)?.person!==id;
// A sidecar passenger fires only the sidecar's weapons, unless they took over the cycle ("any weapon").
export const barredSidecarRider=(vehicle,id)=>vehicle?.sidecar?.passengerId===id&&substituteOf(vehicle)?.person!==id;

const firedThisTurn=(system,state)=>Boolean(system)&&system.lastFired===fireTurnKey(state);
// Someone making do without controls of their own: none of these limits touch a second driver position.
const improvised=vehicle=>{const held=substituteOf(vehicle);return held?.seat==="backup"?null:held;};
const FIRED="The substitute driver used weapons this turn, so they can't use the vehicle's controls until the next turn.";

// Why a maneuver other than straight travel is refused, or null.
export const substituteManeuverRefusal=(vehicle,system,state)=>improvised(vehicle)&&firedThisTurn(system,state)?FIRED:null;
// Why a speed change is refused, or null.
export function substituteSpeedRefusal(vehicle,system,state) {
  const substitute=improvised(vehicle);
  if(!substitute)return null;
  if(substitute.seat==="sidecar")return "A sidecar passenger can steer, but can't reach the brakes or the accelerator.";
  if(vehicle.speed===0)return "The vehicle has stopped: a new driver must take the driver's seat before it can move again.";
  return firedThisTurn(system,state)?FIRED:null;
}
// Why this person can't use a weapon this turn, or null.
export function substituteWeaponRefusal(vehicle,id,state) {
  const used=vehicle?.turnState?.controlsUsed;
  return used?.turn===fireTurnKey(state)&&used.people?.includes(id)?"The substitute driver used the vehicle's controls this turn, so they can't use weapons until the next turn.":null;
}
// The turn's record once the substitute uses the controls, or null when the driver has them.
export function controlsUsedMark(vehicle,state) {
  const substitute=improvised(vehicle),turn=fireTurnKey(state),used=vehicle.turnState?.controlsUsed;
  if(!substitute&&substituteOf(vehicle))return used??null;
  return substitute?{turn,people:[...new Set([...(used?.turn===turn?used.people??[]:[]),substitute.person])]}:null;
}
// The extra difficulty of a maneuver.
export const substituteDifficulty=(vehicle,maneuver)=>maneuver&&substituteOf(vehicle)?.seat==="front"?SUBSTITUTE_DIFFICULTY:0;
// Whether the vehicle still slows at the end of the turn, with this able substitute aboard: nobody held the accelerator.
export const substituteCoasts=(vehicle,system,state)=>Boolean(improvised(vehicle))&&(improvised(vehicle).seat==="sidecar"||firedThisTurn(system,state));

// The seat this person would steer from, or a refusal. The front seat is the player's word: seats aren't recorded.
export function substituteSeat({vehicle,family,id,sidecarRider=""}) {
  if(driverMember(vehicle)?.actorId===id)return {refusal:"Choose someone other than the driver."};
  if(family==="cycle")return sidecarRider&&sidecarRider===id?{seat:"sidecar"}:{refusal:"Only a sidecar passenger can steer a cycle whose driver is out."};
  if(!["gunner","passenger"].includes((vehicle.crew??[]).find(member=>member.actorId===id)?.role))return {refusal:"Only a gunner or passenger in the front seat can take control."};
  const held=improvised(vehicle)?.person;
  if(held&&held!==id)return {refusal:"Someone else already took control from the front seat, and a vehicle has only two seats in front."};
  return {seat:"front"};
}

// What the vehicle sheet offers during an encounter: who has the controls now, and who could take them. The command
// makes the full check. `person` looks up a character by ID.
export function takeControlView(vehicle,person,{gm=false,uuid=""}={}) {
  const second=substituteOf(vehicle)?.seat==="backup"?substituteOf(vehicle).person:"",held=improvised(vehicle),present=someone=>Boolean(someone)&&controlsAvailable(someone.system)&&someone.system.onFoot!==true&&(!someone.system.seatedVehicle||someone.system.seatedVehicle===uuid),able=present(person(driverMember(vehicle)?.actorId));
  if(vehicle.destroyed||second&&present(person(second))||(!held&&(able||!vehicle.speed)))return null;
  const family=vehicleFamily(vehicle.design?.body),sidecarRider=sidecarRiderOf(vehicle),seats=gm?{crew:vehicle.crew}:vehicle;
  // The GM may correct who sits in front.
  const people=able||!vehicle.speed?[]:[...new Set([...(vehicle.crew??[]).map(member=>member.actorId),sidecarRider])]
    .filter(id=>id&&id!==held?.person&&id!==second&&substituteSeat({vehicle:seats,family,id,sidecarRider}).seat&&present(person(id))).map(id=>({id,name:person(id).name}));
  return {holder:held?person(held.person)?.name??"":"",sidecar:held?.seat==="sidecar",people};
}
