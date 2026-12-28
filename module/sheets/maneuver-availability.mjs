// SPDX-License-Identifier: GPL-3.0-only
import {specialContinuationBlocker} from "../rules/maneuver-readiness.mjs";
import {vehicleHazardBlocker} from "../rules/movement-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const KEYS=["continueSpecial","hazard"];
const empty=()=>Object.fromEntries(KEYS.map(key=>[key,{unavailable:"",helpId:""}]));

// View-only explanations for the sheet's Continue special maneuver and hazard
// rolls. The Tactical Bar explains its own. The commands stay enabled: the
// service checks everything again when one is sent, including the scene
// counter, its contacts and movement order.
export function maneuverCommandContext({sheetId,vehicle,vehicleUuid,state}) {
  const context=empty();
  if(!state?.active||!state.participants?.includes(vehicleUuid))return context;
  const input={vehicle,state};
  try{
    for(const [key,explain] of [["continueSpecial",specialContinuationBlocker],["hazard",vehicleHazardBlocker]]) {
      const result=explain(input);
      if(result)context[key]={unavailable:sentence(result),helpId:`${sheetId}-${key}-unavailable`};
    }
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return empty();
  }
  return context;
}
