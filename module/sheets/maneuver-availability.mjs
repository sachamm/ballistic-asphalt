// SPDX-License-Identifier: GPL-3.0-only
import {specialContinuationBlocker,crashResolutionBlocker,waiveMovementBlocker} from "../rules/maneuver-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const KEYS=["continueSpecial","crash","waive"];
const empty=()=>Object.fromEntries(KEYS.map(key=>[key,{unavailable:"",helpId:""}]));

// View-only explanations for Continue special maneuver, Resolve next crash
// movement and Waive remaining movement. The commands stay enabled: the
// service checks everything again when one is sent, including the scene
// counter, its contacts and movement order.
export function maneuverCommandContext({sheetId,vehicle,vehicleUuid,state,gm=false}) {
  const context=empty();
  if(!state?.active||!state.participants?.includes(vehicleUuid))return context;
  const input={vehicle,state,gm};
  try{
    for(const [key,explain] of [["continueSpecial",specialContinuationBlocker],["crash",crashResolutionBlocker],["waive",waiveMovementBlocker]]) {
      const result=explain(input);
      if(result)context[key]={unavailable:sentence(result),helpId:`${sheetId}-${key}-unavailable`};
    }
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return empty();
  }
  return context;
}
