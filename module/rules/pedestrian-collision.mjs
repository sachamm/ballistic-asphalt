// SPDX-License-Identifier: GPL-3.0-only
// A vehicle hitting a person on foot (Classic p. 45): the collision system of pp. 18-21 with a person's damage
// modifier of 1/5, the D3 hazard of p. 15, and what the accessories on pp. 53 and 57 add. The readings are in
// docs/rules-sources.md, "Vehicles hitting pedestrians".
import {ramDice} from "./collision.mjs";
import {classifyImpactFace,obbContact} from "./collision-geometry.mjs";
import {normalizeAngle} from "./geometry.mjs";
import {choice,nonnegative} from "./validation.mjs";

// Page 45: a pedestrian's damage modifier.
export const PEDESTRIAN_DM=1/5;
// Page 15: hitting a pedestrian is a D3 hazard.
export const PEDESTRIAN_HAZARD=3;
// Page 18: a car in a bootlegger hits at 15 mph, with its leading side as its "front".
export const BOOTLEGGER_IMPACT_SPEED=15;
// Pages 53 and 57: blades, and a brushcutter at the front, each add 2 to what the person takes.
export const BLADE_BONUS=2;
export const BRUSHCUTTER_BONUS=2;
// A person has no facing, so only the vehicle's face decides the type.
export const PEDESTRIAN_COLLISION_TYPES=["t-bone","sideswipe"];

const FACE_TURN={front:0,right:90,rear:180,left:270};
/** The type a face gives: rammed when it faces within 45 degrees of the direction of travel, else brushed. */
export function pedestrianImpactType(vehicle,face,travelHeading) {
  const off=Math.abs(normalizeAngle(vehicle.pose.rotation+FACE_TURN[face]-travelHeading+180)-180);
  return off<=45+1e-6?"t-bone":"sideswipe";
}
/**
 * The vehicle's face that struck, and the collision type. A face within 45 degrees of the direction of travel rammed
 * the person (a T-bone: the vehicle's own speed); any other face brushed them (a sideswipe).
 */
export function pedestrianImpact(vehicle,person,travelHeading) {
  const contact=obbContact(vehicle,person);
  if(!contact.contact)return null;
  const face=classifyImpactFace(vehicle,contact.contactPoint,contact.normal);
  return {face,type:pedestrianImpactType(vehicle,face,travelHeading)};
}

/** The collision speed: a sideswipe counts a quarter of it, rounded up to 5 mph (p. 21). */
export function pedestrianImpactSpeed(type,speed) {
  choice(type,PEDESTRIAN_COLLISION_TYPES,"pedestrian collision type");
  nonnegative(speed,"Collision speed");
  return type==="sideswipe"?Math.ceil(speed/20)*5:speed;
}

// Rounds down, first clearing the floating-point error a third or a fifth can leave.
const down=value=>Math.floor(value+1e-9);
/**
 * Damage to both. The spike die alone is doubled against a person, after the vehicle's modifier (Sacha, 2026-12-25).
 * The blade and brushcutter points are added last and scaled by nothing.
 */
export function pedestrianCollision({type,speed,vehicleDm,damageRoll=0,spike=0,ramplate=false,blades=false,brushcutter=false}) {
  [vehicleDm,damageRoll,spike].forEach(value=>nonnegative(value,"Collision input"));
  const impact=pedestrianImpactSpeed(type,speed),bonus=impact>0?(blades?BLADE_BONUS:0)+(brushcutter?BRUSHCUTTER_BONUS:0):0;
  return {
    speed:impact,dice:ramDice(impact),bonus,
    personDamage:down((damageRoll+2*spike)*vehicleDm*(ramplate?2:1))+bonus,
    vehicleDamage:down(damageRoll*PEDESTRIAN_DM*(ramplate?0.5:1))
  };
}
