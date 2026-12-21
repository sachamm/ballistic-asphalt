// SPDX-License-Identifier: GPL-3.0-only
import {personalFireBlocker,personalReloadBlocker,personalSkillCheckBlocker} from "../rules/personal-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// View-only explanations for a personal weapon's Fire personal weapon and
// Start reload buttons. The commands stay enabled: the services check
// everything again, including the target, the chosen pack or spare and
// unfinished movement, when one is sent. `reloadable` matches the row flag
// that shows the reload controls.
export function personalWeaponAvailabilityContext({sheetId,person,weapon,items,spares=[],state,actors=[],reloadable=false}) {
  const context={personalFireUnavailable:"",personalFireHelpId:"",reloadUnavailable:"",reloadHelpId:""};
  if(!state?.active||weapon.type!=="weapon")return context;
  const id=weapon.id??weapon._id;
  const fire=personalFireBlocker({person,weapon,items,state,actors});
  if(fire)Object.assign(context,{personalFireUnavailable:sentence(fire),personalFireHelpId:`${sheetId}-personal-fire-unavailable-${id}`});
  const reload=reloadable?personalReloadBlocker({person,weapon,spares,state,actors}):null;
  if(reload)Object.assign(context,{reloadUnavailable:sentence(reload),reloadHelpId:`${sheetId}-reload-unavailable-${id}`});
  return context;
}

// View-only explanation for the Roll skill check button.
export function skillCheckAvailabilityContext({sheetId,person,state}) {
  const blocked=state?personalSkillCheckBlocker({person,state}):null;
  return blocked?{skillCheckUnavailable:sentence(blocked),skillCheckHelpId:`${sheetId}-skill-check-unavailable`}:{skillCheckUnavailable:"",skillCheckHelpId:""};
}
