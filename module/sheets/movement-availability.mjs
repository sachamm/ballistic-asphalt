// SPDX-License-Identifier: GPL-3.0-only
import {vehicleSpeedBlocker,vehicleAccelerationBlocker,vehicleMoveBlocker,vehicleManeuverBlocker,vehicleHazardBlocker} from "../rules/movement-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const EMPTY=Object.freeze({speedUnavailable:"",speedHelpId:"",accelerationUnavailable:"",accelerationHelpId:"",moveUnavailable:"",moveHelpId:"",maneuverUnavailable:"",maneuverHelpId:"",hazardUnavailable:"",hazardHelpId:""});

// View-only explanations for a vehicle's movement and hazard controls. The
// commands stay enabled: the service checks everything again when one is sent,
// including typed values, movement order and the scene counter.
// `driver` is the assigned driver's record ({uuid,type,system}) or null.
export function movementAvailabilityContext({sheetId,vehicle,vehicleUuid,items=[],driver=null,state}) {
  const context={...EMPTY};
  if(!state?.active||!state.participants?.includes(vehicleUuid))return context;
  const input={vehicle,items,driver,vehicleUuid,state};
  const set=(key,result)=>{if(result)Object.assign(context,{[`${key}Unavailable`]:sentence(result),[`${key}HelpId`]:`${sheetId}-${key}-unavailable`});};
  try{
    const speed=vehicleSpeedBlocker(input);
    set("speed",speed);
    if(!speed)set("acceleration",vehicleAccelerationBlocker(input));
    const move=vehicleMoveBlocker(input);
    set("move",move);
    if(!move)set("maneuver",vehicleManeuverBlocker(input));
    set("hazard",vehicleHazardBlocker(input));
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return {...EMPTY};
  }
  return context;
}
