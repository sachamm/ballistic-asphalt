// SPDX-License-Identifier: GPL-3.0-only
// The counters behind a shot's height check (Classic pp. 37, 58). The rule is in rules/turrets.mjs.
import {aimHeight,installedTurret,isTurretMount} from "../rules/turrets.mjs";
import {counterElevation} from "./cloud-lines.mjs";

// The height modifier for a shot between two counters, from their saved elevations. Throws when the weapon cannot
// be raised that far. `items` are the firing vehicle's, read for its installed turret; leave them out for a
// weapon that is not mounted on a vehicle.
export function shotHeightModifier(source,target,{range,mount="",items=[],handWeapon=false}) {
  const universalTurret=isTurretMount(mount)&&installedTurret(items,mount)?.system.universal===true;
  const {modifier,refusal}=aimHeight({firerFeet:counterElevation(source),targetFeet:counterElevation(target),rangeInches:range,mount,universalTurret,handWeapon});
  if(refusal)throw new Error(refusal);
  return modifier;
}
