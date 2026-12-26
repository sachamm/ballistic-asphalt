// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
// Read-side explanations for two vehicle weapon commands with their own
// services: an area-effect sweep (Classic p. 28; services/area-sweeps.mjs) and
// the vehicle grenade launcher (p. 55; services/grenades.mjs). Each follows its
// service's checks in order for what the vehicle, its items and the encounter
// decide. The firer, unfinished movement, the counters, range, arc and line of
// fire are checked when the command is sent. The services stay authoritative;
// this never permits or blocks one.
import {areaEffectWeapon} from "./area-sweeps.mjs";
import {ammunitionSupply} from "./ammunition.mjs";
import {spendShot} from "./combat.mjs";
import {beamPowerWorking,beamPowerRefusal} from "./equipment.mjs";
import {grenadeLauncherFeeds,nextGrenadeRound} from "./grenade-launcher.mjs";
import {requireWeaponMount} from "./turrets.mjs";
import {fireTurnKey} from "./weapon-readiness.mjs";
import {shotPower} from "./twin-laser.mjs";
import {drawRefusal} from "./shot-draw.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const refusal=run=>{try{run();return "";}catch(error){return error.message;}};
const MOUNT_REMEDY="Repair or install a turret between encounters.",SPLIT_REMEDY="Each installed weapon needs its own record.";
const DESTROYED="Repair or replace it between encounters.",NEXT_TURN="Each weapon fires once per turn. It can fire again next turn.";

function mountBlocker(items,data,system,state) {
  const reason=refusal(()=>requireWeaponMount(items,data,system,state));
  return reason?blocker(reason,/^(Raise|Reveal|Concealment)/.test(reason)?"":MOUNT_REMEDY):null;
}
// A maneuver's or a crash's hold on aimed fire, read from the saved turn state.
function aimBlocker(system) {
  const local=system.turnState??{};
  if(local.specialAimBlocked&&system.speed!==0)return blocker("This maneuver prevents aimed fire until the vehicle stops.","Bring the vehicle to a stop to resume aimed fire.");
  if(local.firePenalty===null)return blocker("The crash prevents aimed fire this turn.","Aimed fire is possible again next turn.");
  return null;
}
function shotBlocker(data,state,ammunition,emptyRemedy) {
  const reason=refusal(()=>spendShot({ammunition,lastFired:data.lastFired,turnKey:fireTurnKey(state),automatic:true,durability:data.durability.value}));
  return reason?blocker(reason,/destroyed/.test(reason)?DESTROYED:/empty/.test(reason)?emptyRemedy:/already fired/.test(reason)?NEXT_TURN:""):null;
}

// Whether the sheet offers this weapon in the area-sweep panel.
export const sweepOffered=item=>item.type==="weapon"&&item.system.location!=="cargo"&&areaEffectWeapon(item.system);

// Returns null or {reason, remedy} for a sweep with this weapon. `system` is the vehicle's system data.
export function areaSweepBlocker({weapon,items=[],system,state}) {
  const data=weapon.system,energy=data.kind==="laser";
  if(system.destroyed)return blocker("The vehicle is destroyed.");
  if(data.onSidecar&&!system.sidecar?.attached)return blocker("A detached sidecar's weapons cannot fire.","Only weapons on an attached sidecar can fire.");
  if((data.quantity??1)!==1)return blocker("Split grouped weapons into individual records before firing.",SPLIT_REMEDY);
  if(data.automatic)return blocker("Automatic weapons cannot perform manual area-effect sweeps.","Choose Stop auto to aim it by hand.");
  if(energy&&!beamPowerWorking(items))return blocker(...beamPowerRefusal(items));
  const draw=drawRefusal(items,system,data);
  if(draw)return blocker(...draw);
  return mountBlocker(items,data,system,state)??aimBlocker(system)
    ??shotBlocker(data,state,energy?Math.floor(electronicsPower(system,items)/Math.max(1,shotPower(data))):ammunitionSupply(data).ammunition.value,energy?"The power unit needs enough charge for one shot.":"Select a loaded magazine, or reload between encounters.");
}

export const vehicleLauncherItem=item=>item?.type==="weapon"&&item.system.kind==="grenadeLauncher";

// Returns null or {reason, remedy} for launching the next grenade.
export function vehicleLauncherBlocker({weapon,items=[],system,state}) {
  const data=weapon.system;
  if(system.destroyed)return blocker("The vehicle is destroyed.");
  if(data.location==="cargo")return blocker("Choose an installed vehicle grenade launcher.","Install it in a weapon mount between encounters.");
  if(data.onSidecar&&!system.sidecar?.attached)return blocker("A detached sidecar's weapons cannot fire.","Only weapons on an attached sidecar can fire.");
  if((data.quantity??1)!==1)return blocker("Split grouped launchers into individual records before firing.",SPLIT_REMEDY);
  const held=mountBlocker(items,data,system,state)??aimBlocker(system);if(held)return held;
  const load=refusal(()=>nextGrenadeRound(data));
  if(load)return blocker(load,/empty/.test(load)?"Load grenades between encounters.":"Correct the load on the launcher's record between encounters.");
  return shotBlocker(data,state,1,"");
}

// Returns null or {reason, remedy} for loading a launcher between encounters.
export function vehicleLauncherLoadBlocker({weapon}) {
  const data=weapon.system;
  if(data.durability.value<=0)return blocker("The weapon is destroyed.",DESTROYED);
  if((data.quantity??1)!==1)return blocker("Split grouped launchers into individual records first.",SPLIT_REMEDY);
  const load=refusal(()=>grenadeLauncherFeeds(data));
  return load?blocker(load):null;
}
