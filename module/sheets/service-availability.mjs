// SPDX-License-Identifier: GPL-3.0-only
import {serviceBlocker} from "../rules/service-readiness.mjs";
import {assertSupportedRecord} from "../services/rule-admission.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// View-only explanation for the Campaign service form's current selection.
// The Attempt service button stays enabled: the service checks everything
// again when the command is sent. `selection` holds the form's raw values as
// the sheet sends them (`tire` is the one-based number entered). `actors`
// finds the mechanic by id and `resolveUuid` the transfer destination.
// Returns the explanation text, or "" when nothing these checks cover would
// refuse the selection.
export function serviceAvailabilityText({vehicle,user,active,selection,actors,resolveUuid,designFor}) {
  try{
    const mechanic=selection.mechanic?actors.get(selection.mechanic):undefined;
    const destination=selection.destination?resolveUuid(selection.destination):undefined;
    // Unsupported records are refused before the service runs; that admission
    // is reported when the command is sent, not explained here.
    const sidecar=vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached!==false?vehicle.system.sidecar?.passengerId:"";
    for(const record of [vehicle,mechanic,destination,sidecar?actors.get(sidecar):null])if(record)assertSupportedRecord(record);
    const result=serviceBlocker({
      user,active,operation:selection.operation,target:selection.target,tire:Number(selection.tire??0)-1,tools:selection.tools,
      items:vehicle.items.contents,system:vehicle.system,mechanic,destination,vehicleUuid:vehicle.uuid,designFor
    });
    return result?`Attempt service unavailable for this selection: ${sentence(result)}`:"";
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return "";
  }
}

// The form controls whose values change the explanation.
export const SERVICE_INPUTS=Object.freeze({mechanic:"mechanic",target:"serviceTarget",operation:"serviceOperation",destination:"serviceDestination",tire:"serviceTire",tools:"serviceTools"});
