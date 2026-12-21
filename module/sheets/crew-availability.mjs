// SPDX-License-Identifier: GPL-3.0-only
import {concealedTurretBlocker,guardPairBlocker} from "../rules/crew-readiness.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// View-only explanations for one crew-operated mechanism's two command
// buttons. The commands stay enabled: the service checks everything again when
// one is sent, including the selected crew member. `up` and `down` name the
// context keys, e.g. raise/conceal. `explain(raised)` returns a blocker.
function mechanismContext({sheetId,kind,id,up,down,state,vehicleUuid,explain}) {
  const empty={[`${up}Unavailable`]:"",[`${up}HelpId`]:"",[`${down}Unavailable`]:"",[`${down}HelpId`]:""};
  if(!state?.active||!state.participants?.includes(vehicleUuid))return empty;
  const context={...empty};
  try{
    for(const [key,raised] of [[up,true],[down,false]]) {
      const result=explain(raised);
      if(result)Object.assign(context,{[`${key}Unavailable`]:sentence(result),[`${key}HelpId`]:`${sheetId}-${kind}-${key}-unavailable-${id}`});
    }
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return empty;
  }
  return context;
}

// Raise turret / Conceal turret explanations for a concealed turret row.
export function turretAvailabilityContext({sheetId,turret,vehicle,vehicleUuid,state}) {
  return mechanismContext({sheetId,kind:"turret",id:turret.id??turret._id,up:"raise",down:"conceal",state,vehicleUuid,explain:raised=>concealedTurretBlocker({turret,raised,vehicle})});
}

// Raise wheelguards / Retract wheelguards explanations for a retractable pair.
export function guardPairAvailabilityContext({sheetId,actuator,items,vehicle,vehicleUuid,state}) {
  return mechanismContext({sheetId,kind:"guard-pair",id:actuator.id??actuator._id,up:"raise",down:"retract",state,vehicleUuid,explain:raised=>guardPairBlocker({actuator,raised,items,vehicle})});
}

// Explanations keyed by item id for every row the sheet lists under
// Concealed turrets and Retractable wheelguard pairs.
export function crewMechanismHelp({sheetId,items=[],vehicle,vehicleUuid,state}) {
  const help={};
  for(const item of items) {
    if(!item?.system||item.system.location==="cargo")continue;
    const id=item.id??item._id;
    if(item.system.kind==="turret"&&item.system.popUp)help[id]=turretAvailabilityContext({sheetId,turret:item,vehicle,vehicleUuid,state});
    else if(item.system.kind==="guardActuator")help[id]=guardPairAvailabilityContext({sheetId,actuator:item,items,vehicle,vehicleUuid,state});
  }
  return help;
}
