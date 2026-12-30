// SPDX-License-Identifier: GPL-3.0-only
// What the practice window says about the latest practice arena (UI/UX Workbench spec §7.5), worked out from plain data.
/**
 * input: {t, scene:{id, name}|null, viewed, running, vehicles:[{uuid, name}], missing:[names], lost, launcher},
 * where launcher is the Tactical Bar's own readiness for the viewed scene. Null without an arena.
 */
export function practiceArena({t,scene,viewed=false,running=false,vehicles=[],missing=[],lost=0,launcher=null}) {
  if(!scene)return null;
  const L="BA.Practice.",deleted=lost>0;
  const notes=[...(deleted?[t(`${L}Deleted`,{count:lost})]:[]),...(missing.length?[t(`${L}Missing`,{names:missing.join(", ")})]:[]),...(viewed?[]:[t(`${L}NotViewed`)]),...(viewed&&!running?(launcher?.refusals??[]).map(row=>row.text):[])];
  const reason=running?t(`${L}Running`):!viewed?t(`${L}ViewFirst`):deleted||missing.length||!launcher?.canStart?t(`${L}NotReady`):"";
  return {id:scene.id,name:scene.name,notes,mayView:!viewed,mayRestore:!running&&missing.length>0,
    canStart:!reason,reason,ready:!reason,records:vehicles.map(({uuid,name})=>({uuid,name}))};
}
