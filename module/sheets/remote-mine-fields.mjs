// SPDX-License-Identifier: GPL-3.0-only
import {mineFieldKey,matchesRemoteDeployment,mineGoneOff} from "../rules/hazards.mjs";
import {isBeaconField,beaconSwitchedOff} from "../rules/beacon-mines.mjs";
// This vehicle's remote or dual mine fields on its token's scene (Classic p. 32),
// limited to fields this encounter records as deployed and not gone off.
export function remoteMineFields(vehicle,state={}) {
  const scene=vehicle.getActiveTokens?.(false,true)?.[0]?.parent;
  return (scene?.drawings?.contents??[]).flatMap(drawing=>{
    const data=drawing.getFlag?.("ballistic-asphalt","hazard");
    if(!["mine","improvedMine","heavyMine"].includes(data?.kind)||!["remote","dual"].includes(data.trigger)||data.layer!==vehicle.uuid||mineGoneOff(scene,drawing,state)||!(state.remoteMines??[]).some(entry=>matchesRemoteDeployment(entry,{key:mineFieldKey(scene,drawing),layer:vehicle.uuid,kind:data.kind,trigger:data.trigger})))return [];
    // Beacon mines harm nothing: one that is working has nothing to set off, and one laid switched off can be switched on.
    if(isBeaconField(data)&&!beaconSwitchedOff(data))return [];
    // Position and counter id tell apart fields laid in the same turn.
    const scale=scene.grid.size*15/scene.grid.distance,x=(drawing.x+(drawing.shape?.width??0)/2)/scale,y=(drawing.y+(drawing.shape?.height??0)/2)/scale;
    const mineLabel=data.kind==="heavyMine"?"Heavy mines":data.kind==="improvedMine"?"Improved mines":"Mines";
    return [{id:drawing.id,...(isBeaconField(data)?{beacon:true}:{}),label:`${isBeaconField(data)?"Beacon mines, switched off":`${mineLabel}, ${data.trigger==="dual"?"remote or contact":"remote only"}`}, laid turn ${data.created}, at (${x.toFixed(2)}, ${y.toFixed(2)}) in [${drawing.id}]`}];
  });
}
