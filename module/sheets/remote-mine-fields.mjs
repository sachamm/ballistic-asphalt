// SPDX-License-Identifier: GPL-3.0-only
import {mineFieldKey} from "../rules/hazards.mjs";
// This vehicle's remote or dual mine fields on its token's scene (Classic p. 32),
// leaving out fields the encounter records as gone off.
export function remoteMineFields(vehicle,state={}) {
  const scene=vehicle.getActiveTokens?.(false,true)?.[0]?.parent;
  return (scene?.drawings?.contents??[]).flatMap(drawing=>{
    const data=drawing.getFlag?.("ballistic-asphalt","hazard");
    if(!["mine","improvedMine"].includes(data?.kind)||!["remote","dual"].includes(data.trigger)||data.layer!==vehicle.uuid||(state.detonatedMines??[]).includes(mineFieldKey(scene,drawing)))return [];
    // Position and counter id tell apart fields laid in the same turn.
    const scale=scene.grid.size*15/scene.grid.distance,x=(drawing.x+(drawing.shape?.width??0)/2)/scale,y=(drawing.y+(drawing.shape?.height??0)/2)/scale;
    return [{id:drawing.id,label:`${data.kind==="improvedMine"?"Reinforced mines":"Mines"}, ${data.trigger==="dual"?"remote or contact":"remote only"}, laid turn ${data.created}, at (${x.toFixed(2)}, ${y.toFixed(2)}) in [${drawing.id}]`}];
  });
}
