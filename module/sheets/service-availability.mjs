// SPDX-License-Identifier: GPL-3.0-only
import {serviceBlocker} from "../rules/service-readiness.mjs";
import {validateEncounterRules} from "../rules/profiles.mjs";
import {assertSupportedRecord} from "../services/rule-admission.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const PREFIX="Attempt service unavailable for this selection: ";

// The command dispatcher admits the selected mechanic and the transfer
// destination for every service operation, because the sheet always sends
// both. Their refusal is the same assertSupportedRecord message, so it is
// explained exactly, mechanic first.
function admissionBlocker(records) {
  for(const record of records) {
    if(!record)continue;
    try{assertSupportedRecord(record);}
    catch(error){if(error?.constructor===Error)return {reason:error.message,remedy:""};throw error;}
  }
  return null;
}

// View-only explanation for the Campaign service form's current selection.
// The Attempt service button stays enabled: the service checks everything
// again when the command is sent. `selection` holds the form's raw values as
// the sheet sends them (`tire` is the one-based number entered). `actors`
// finds the mechanic by id and `resolveUuid` the transfer destination.
// Returns the explanation text, or "" when nothing these checks cover would
// refuse the selection.
export function serviceAvailabilityText({vehicle,user,active,encounterRules,selection,actors,resolveUuid,designFor,publications}) {
  try{
    // The form is offered only between encounters, where the dispatcher's
    // participant checks do not run.
    if(active)return "";
    validateEncounterRules(encounterRules);
    // The vehicle's own records are admitted first, in a different traversal
    // order; an unsupported vehicle or sidecar passenger is left to the
    // service and produces no sentence.
    const sidecar=vehicle.system.design?.sidecar&&vehicle.system.sidecar?.attached!==false?vehicle.system.sidecar?.passengerId:"";
    for(const record of [vehicle,sidecar?actors.get(sidecar):null])if(record)assertSupportedRecord(record);
    const mechanic=selection.mechanic?actors.get(selection.mechanic):undefined;
    // A shop's repair takes no mechanic of the owner's (Classic p. 52), so the selected one is not admitted for it.
    const shop=(selection.venue||"own")==="shop";
    const destination=selection.destination?resolveUuid(selection.destination):undefined;
    // The dispatcher then requires an owned vehicle before the service runs.
    const owned=vehicle.testUserPermission?.(user,"OWNER")?null:{reason:"You must own this vehicle.",remedy:""};
    const result=admissionBlocker([shop?null:mechanic,destination?.actor??destination])??owned??serviceBlocker({
      vehicle,user,active,operation:selection.operation,target:selection.target,tire:Number(selection.tire??0)-1,tools:selection.tools,newHour:selection.newHour===true,venue:selection.venue||"own",
      items:vehicle.items.contents,system:vehicle.system,mechanic,destination,vehicleUuid:vehicle.uuid,designFor,publications
    });
    return result?`${PREFIX}${sentence(result)}`:"";
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return "";
  }
}

// The form controls whose values change the explanation; the "new hour of work" checkbox is read as true or false.
export const SERVICE_NEW_HOUR="serviceNewHour";
export const SERVICE_INPUTS=Object.freeze({mechanic:"mechanic",target:"serviceTarget",operation:"serviceOperation",destination:"serviceDestination",tire:"serviceTire",tools:"serviceTools",venue:"serviceVenue"});
