// SPDX-License-Identifier: GPL-3.0-only
import {isBoatHull} from "./boats.mjs";
import {isHelicopterBody} from "./helicopters.mjs";
import {amphibiousHost} from "./amphibious.mjs";

const marine=["torpedoDecoy","bilgePump","depthFinder","lifeRaft","oars","seaAnchor","sonar"];
const deluxeHelicopter=["bombBay","skidStretcher","winch","vehicularParachute"];
const helicopter=[...deluxeHelicopter,"bombRack"];
export function craftRefusal(data,design,allowed) {
  const {kind}=data,body=design?.body;
  if(kind==="diverSled")return "Equip the towing sled on a character.";
  const boat=isBoatHull(body),heli=isHelicopterBody(body);
  if(allowed&&kind==="torpedoDecoy"&&!allowed.has("catalog-2039-1989"))return "Enable the 2039 Update for floating decoys.";
  const deluxeAllowed=Boolean(allowed?.has("deluxe-1985"));
  if(allowed&&!allowed.has("compendium-2e-1990")) {
    const deluxeOk=deluxeAllowed&&(deluxeHelicopter.includes(kind)||kind==="bomb");
    if(!deluxeOk&&(helicopter.includes(kind)||["amphibiousMod","sam","bomb","clusterBomb"].includes(kind)||data.naval?.type))
      return "Enable the Compendium for this fitting.";
  }
  if(marine.includes(kind)||data.naval?.blueGreen) {
    if(allowed&&!allowed.has("compendium-2e-1990"))return "Enable Compendium boats before fitting marine equipment.";
    if(body&&!boat)return "Fit marine equipment on a boat.";
    if(kind==="oars"&&body&&!["rowboat","dinghy"].includes(body))return "Oars fit a rowboat or dinghy.";
  }
  if(data.naval?.blueGreen&&data.mount&&!["front","rear","left","right"].includes(data.mount))return "Use a facing mount for an underwater laser.";
  if(!body)return "";
  if(kind==="amphibiousMod"&&!amphibiousHost(body))return "Only cars, trikes and hovercraft accept an amphibious hull.";
  if(kind==="torpedo"&&data.naval?.type&&!boat&&!heli)return "Fit a torpedo on a boat or helicopter.";
  if(helicopter.includes(kind)&&!heli)return "Fit this equipment on a helicopter.";
  if(["bomb","clusterBomb"].includes(kind)&&!heli&&!design.grasshopper)return "Bombs require an aircraft.";
  return "";
}
// These stores have a fixed fitting even when the generic purchase form defaults to front.
export const fixedCraftMount=kind=>["bomb","clusterBomb"].includes(kind)?"underbody":kind==="torpedoDecoy"?"rear":null;

export function requireCraftFit(preset,design,allowed) {
  const reason=craftRefusal(preset.system,design,allowed);
  if(reason)throw new Error(reason);
  return preset;
}
