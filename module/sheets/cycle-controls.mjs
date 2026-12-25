// SPDX-License-Identifier: GPL-3.0-only
import {sidecarJettisonOffered,sidecarJettisonBlocker,bladeKind,bladePassOffered,bladePassBlocker} from "../rules/cycle-command-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// The view for a vehicle sheet's Jettison sidecar and blade-check panels
// during an encounter the vehicle is in. Each is null when the vehicle has no
// such equipment. View only: the buttons stay enabled and the services check
// everything again when a command is sent. `crew` are the crew members' character
// records: with exactly one, that member's readiness is explained; with more,
// the Firer control decides and the service checks the choice when sent.
export function cycleControlsContext({sheetId,vehicle,items=[],state,crew=[]}) {
  const active=Boolean(state?.active)&&state.participants.includes(vehicle.uuid);
  if(!active)return {sidecarJettison:null,bladePass:null};
  let sidecarJettison=null,bladePass=null;
  if(sidecarJettisonOffered(vehicle,items)) {
    const blocked=sidecarJettisonBlocker({vehicle,items,state,firer:crew.length>1?undefined:crew[0]??null});
    sidecarJettison={headingId:`${sheetId}-sidecar-jettison-heading`,unavailable:blocked?sentence(blocked):"",helpId:blocked?`${sheetId}-sidecar-jettison-unavailable`:""};
  }
  if(bladePassOffered(vehicle,items)) {
    const blocked=bladePassBlocker({vehicle,items,state}),{title,blades}=bladeKind(vehicle);
    bladePass={headingId:`${sheetId}-blade-pass-heading`,title,blades,unavailable:blocked?sentence(blocked):"",helpId:blocked?`${sheetId}-blade-pass-unavailable`:""};
  }
  return {sidecarJettison,bladePass};
}
