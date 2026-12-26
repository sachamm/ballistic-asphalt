// SPDX-License-Identifier: GPL-3.0-only
import {SUPPORTED_LAUNCHER_GRENADES,IMPACT_FUSE_COST,AUTO_GRENADE_LAUNCHER_MAX_SALVO,grenadeLauncherFeeds,nextGrenadeRound,parseGrenadeRound,isAutoGrenadeLauncher} from "../rules/grenade-launcher.mjs";
import {vehicleLauncherItem,vehicleLauncherBlocker,vehicleLauncherLoadBlocker} from "../rules/crew-weapon-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
// The payload names the load field accepts, with the price the service charges for each.
export const LAUNCHER_PAYLOADS=`${Object.entries(SUPPORTED_LAUNCHER_GRENADES).map(([type,cost])=>`${type} $${cost}`).join(", ")}; an impact fuse adds $${IMPACT_FUSE_COST}`;
export const AUTO_LAUNCHER_GRADES="Add :agl (default, +$20, 5 lb, max 400\"), :gl (standard GL ammo, 4 lb, max 60\"), or :hv (military high-velocity, +$50, 8 lb, 20\"-650\", 8\"/phase)";
const roundText=token=>{
  const {type,fuse,grade}=parseGrenadeRound(token);
  const tags=[...(grade==="agl"?["AGL"]:grade==="hv"?["HV"]:[]),...(fuse==="impact"?["impact"]:[])];
  return tags.length?`${type} (${tags.join(", ")})`:type;
};

// The view for a vehicle grenade launcher's row on its vehicle's sheet: what is
// loaded, in firing order; during an encounter the next round and why a launch
// would be refused now; between encounters the magazines that can be loaded.
// View only: the buttons stay enabled and the service checks everything again.
// Returns {} for any other item. `state` is the encounter, `inEncounter`
// whether this vehicle takes part in it.
export function vehicleLauncherContext({sheetId,weapon,items=[],system,state,inEncounter=false}) {
  if(!vehicleLauncherItem(weapon))return {};
  const id=weapon.id??weapon._id,auto=isAutoGrenadeLauncher(weapon);
  const context={vehicleLauncher:true,launcherAuto:auto,launcherMaxSalvo:auto?AUTO_GRENADE_LAUNCHER_MAX_SALVO:1,launcherFeeds:[],launcherNext:"",launcherFuse:"",launcherUnavailable:"",launcherUnavailableId:"",launcherLoadUnavailable:"",launcherLoadUnavailableId:"",
    launcherHelpId:`${sheetId}-vehicle-launcher-help-${id}`,launcherPayloads:auto?`${LAUNCHER_PAYLOADS}. ${AUTO_LAUNCHER_GRADES}`:LAUNCHER_PAYLOADS,launcherSetup:!system.initialized};
  let feeds=[];
  try{feeds=grenadeLauncherFeeds(weapon.system);}catch{/* An unreadable load: the blockers below say so. */}
  context.launcherFeeds=feeds.map((feed,index)=>({value:feed.id,label:index?`Extra ${index}`:"Built-in",count:feed.rounds.length,capacity:feed.capacity,rounds:feed.rounds.map(roundText).join(", ")||"empty",selected:feed.id===(weapon.system.selectedMagazine??"")}));
  context.launcherSeveral=feeds.length>1;
  if(inEncounter) {
    try{const next=nextGrenadeRound(weapon.system);Object.assign(context,{launcherNext:roundText(next.token),launcherFuse:auto?"":next.fuse});}catch{/* Empty or unreadable: explained below. */}
    const blocked=vehicleLauncherBlocker({weapon,items,system,state});
    if(blocked)Object.assign(context,{launcherUnavailable:sentence(blocked),launcherUnavailableId:`${sheetId}-vehicle-launcher-unavailable-${id}`});
  } else if(!state?.active) {
    const blocked=vehicleLauncherLoadBlocker({weapon});
    if(blocked)Object.assign(context,{launcherLoadUnavailable:sentence(blocked),launcherLoadUnavailableId:`${sheetId}-vehicle-launcher-load-unavailable-${id}`});
  }
  return context;
}
