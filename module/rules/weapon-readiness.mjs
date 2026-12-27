// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
// Read-side explanations for vehicle weapon commands. These run the same leaf
// rules as the fire service, in the same order, for checks that depend only on
// the vehicle, the weapon and the current turn. Target, gunner, arc, range,
// line of fire and unfinished movement are checked when the command is sent.
// The service stays authoritative; this never permits or blocks a command.
import {isBomb,bombRelease} from "./aerial-ordnance.mjs";
import {navalLauncher,NAVAL_LAUNCH_ONLY} from "./naval-ordnance.mjs";
import {coverClosed,COVER_BLOCK,requireOpenCover} from "./weapon-covers.mjs";
import {spendShot,rocketPodSize} from "./combat.mjs";
import {ammunitionSupply} from "./ammunition.mjs";
import {requireWeaponMount,isTurretMount} from "./turrets.mjs";
import {installedWorking,beamPowerWorking,beamPowerRefusal,DROPPED_KINDS} from "./equipment.mjs";
import {shotPower} from "./twin-laser.mjs";
import {drawRefusal} from "./shot-draw.mjs";

// One shot per weapon per turn is keyed to the encounter and turn.
export const fireTurnKey=state=>`${state.id}:${state.turn}`;

const blocker=(reason,remedy="")=>({reason,remedy});

// Returns null when no vehicle- or weapon-level rule blocks aimed fire, or
// {reason, remedy}: why the Fire weapon command would be refused and what
// would make it legal. `vehicle` is the vehicle's system data and `items` its
// embedded items (plain objects with `system`).
export function vehicleWeaponFireBlocker({weapon,items=[],vehicle,state}) {
  const data=weapon.system;
  if(data.personal)return blocker("Fire hand weapons from their character's personal loadout.","Use Fire personal weapon on the carrying character's sheet.");
  if(data.location==="cargo")return blocker("Install this weapon before firing it.","Install it in a weapon mount between encounters.");
  if((data.quantity??1)!==1)return blocker("Split grouped weapons into individual records before firing them.","Each installed weapon needs its own record.");
  if(isBomb(data))try{bombRelease(vehicle,items);}catch(error){return blocker(error.message);}
  if(navalLauncher(data))return blocker(NAVAL_LAUNCH_ONLY);
  if(data.kind==="grenadeLauncher")return blocker("Use the grenade launcher firing action to launch mixed grenade rounds.");
  if(data.onSidecar&&(!vehicle.design?.sidecar||!vehicle.sidecar?.attached))return blocker("A detached sidecar's weapons cannot fire.","Only weapons on an attached sidecar can fire.");
  if(coverClosed(data))return blocker(COVER_BLOCK);
  if(data.automatic)return blocker("This weapon fires automatically at its scheduled time.","Choose Stop auto to aim and fire it by hand.");
  const energy=data.kind==="laser";
  if(energy&&!beamPowerWorking(items))return blocker(...beamPowerRefusal(items));
  const draw=drawRefusal(items,vehicle,data);
  if(draw)return blocker(...draw);
  try{requireWeaponMount(items,data,vehicle,state);}
  catch(error){return blocker(error.message,/^(Raise|Concealment)/.test(error.message)?"":"Repair or install a turret between encounters.");}
  if(data.rocketPod&&!rocketPodSize(data.durability.value,data.rockets))return blocker("This pod has no live rockets; replace it.");
  try{
    // The selected gunner's own once-per-turn limit is checked when firing.
    spendShot({ammunition:energy?Math.floor(electronicsPower(vehicle,items)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,lastFired:data.lastFired,turnKey:fireTurnKey(state),automatic:true,durability:data.durability.value});
  }catch(error){return blocker(error.message,shotRemedy(error.message,data,energy));}
  if(DROPPED_KINDS.includes(data.kind))return null;
  const local=vehicle.turnState??{};
  if(local.specialAimBlocked&&vehicle.speed!==0)return blocker("This maneuver prevents aimed fire until the vehicle stops.","Bring the vehicle to a stop to resume aimed fire.");
  if(local.firePenalty===null)return blocker("The crash prevents aimed fire this turn.","Aimed fire is possible again next turn.");
  return null;
}

function shotRemedy(message,data,energy) {
  if(/destroyed/.test(message))return "Repair or replace it between encounters.";
  if(/empty/.test(message))return energy?"The power unit needs enough charge for one shot.":data.disposable?"Replace the spent launcher between encounters.":"Select a loaded magazine, or reload between encounters.";
  if(/already fired/.test(message))return "Each weapon fires once per turn. It can fire again next turn.";
  return "";
}

// Mirrors the automatic-fire toggle's weapon-level refusal. Turning automatic
// fire off is always offered; the crew member's turn is checked when sent.
export function vehicleWeaponAutomaticBlocker({weapon,state}) {
  const data=weapon.system;
  if(!data.automatic)try{requireOpenCover(data,state);}catch(error){return blocker(error.message);}
  if(isBomb(data)&&!data.automatic)return blocker("Release bombs by hand over a target.");
  if(navalLauncher(data)&&!data.automatic)return blocker(NAVAL_LAUNCH_ONLY);
  if(data.pintle&&!data.automatic)return blocker("Fire the standing mount by hand.");
  if(isTurretMount(data.mount)&&!data.automatic)return blocker("A turret cannot use automatic fire.","Fire this weapon by hand instead.");
  return null;
}
