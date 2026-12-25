// SPDX-License-Identifier: GPL-3.0-only
import {tripodItem,tripodMagazineItem} from "../rules/personal-tripods.mjs";
import {tripodFireBlocker,tripodChangeBlocker,tripodReloadBlocker,tripodReloadMagazines,tripodReloadable} from "../rules/personal-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const position=item=>item.system.wearMode==="laidDown"?"deployed":"carried";

// The view for a tripod weapon's or tripod magazine's row on a character
// sheet: where it is, the one position change on offer, the magazines that can
// feed it and why each command would be refused now. View only: the buttons
// stay enabled and the services check everything again, with the reach to a
// deployed tripod, the target and unfinished movement, when a command is sent.
// Returns {} for any other item.
// `labels` maps item ids to accessible names that tell same-named items apart.
export function tripodRowContext({sheetId,person,item,items=[],state,actors=[],labels}) {
  const weapon=tripodItem(item),magazine=tripodMagazineItem(item);
  if(!weapon&&!magazine)return {};
  const idOf=entry=>entry.id??entry._id,nameOf=entry=>labels?.get(idOf(entry))||entry.name;
  const id=idOf(item),name=nameOf(item),noun=weapon?"tripod":"tripod magazine";
  const mode=item.system.wearMode==="laidDown"?"carried":"laidDown";
  const verb=mode==="laidDown"?"Deploy":"Pick up";
  const move=tripodChangeBlocker({person,item,mode,items,state});
  const context={
    tripod:weapon,tripodMagazine:magazine,tripodLabel:name,tripodPosition:position(item),
    tripodMoveMode:mode,tripodMoveText:`${verb} ${noun}`,tripodMoveLabel:`${verb} ${noun}: ${name}`,
    tripodMoveUnavailable:move?sentence(move):"",tripodMoveHelpId:move?`${sheetId}-tripod-move-unavailable-${id}`:"",
    tripodFireUnavailable:"",tripodFireHelpId:"",tripodReloads:false,tripodMagazines:[],tripodReloadUnavailable:"",tripodReloadHelpId:""
  };
  if(!weapon)return context;
  if(state?.active) {
    const fire=tripodFireBlocker({person,weapon:item,items,state,actors});
    if(fire)Object.assign(context,{tripodFireUnavailable:sentence(fire),tripodFireHelpId:`${sheetId}-tripod-fire-unavailable-${id}`});
  }
  if(tripodReloadable(item)) {
    const reload=tripodReloadBlocker({person,weapon:item,items,state});
    Object.assign(context,{
      tripodReloads:true,
      tripodMagazines:tripodReloadMagazines(item,items).map(entry=>({value:idOf(entry),label:`${nameOf(entry)} · ${entry.system.ammunition.value} rounds · ${position(entry)}`})),
      tripodReloadUnavailable:reload?sentence(reload):"",tripodReloadHelpId:reload?`${sheetId}-tripod-reload-unavailable-${id}`:""
    });
  }
  return context;
}
