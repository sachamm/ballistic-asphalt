// SPDX-License-Identifier: GPL-3.0-only
import {vehicleWeaponFireBlocker,vehicleWeaponAutomaticBlocker} from "../rules/weapon-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// View-only explanations for a vehicle weapon's command buttons. The commands
// stay enabled: the service checks everything again, including the target, the
// gunner and unfinished movement, when one is sent.
export function weaponAvailabilityContext({sheetId,weapon,items,vehicle,state}) {
  const context={fireUnavailable:"",fireHelpId:"",automaticUnavailable:"",automaticHelpId:""};
  if(!state?.active||weapon.type!=="weapon")return context;
  const id=weapon.id??weapon._id;
  const fire=vehicleWeaponFireBlocker({weapon,items,vehicle,state});
  if(fire)Object.assign(context,{fireUnavailable:sentence(fire),fireHelpId:`${sheetId}-fire-unavailable-${id}`});
  const automatic=vehicleWeaponAutomaticBlocker({weapon,state});
  if(automatic)Object.assign(context,{automaticUnavailable:sentence(automatic),automaticHelpId:`${sheetId}-automatic-unavailable-${id}`});
  return context;
}
