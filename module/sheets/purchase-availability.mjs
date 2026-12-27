// SPDX-License-Identifier: GPL-3.0-only
import {purchaseBlocker} from "../rules/purchase-readiness.mjs";
import {validateEncounterRules} from "../rules/profiles.mjs";
import {INSTALLABLE_PRESETS as PRESETS} from "../data/equipment.mjs";
import {assertSupportedRecord} from "../services/rule-admission.mjs";
import {worldPublications} from "../services/publications.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
const PREFIX=Object.freeze({weapon:"Buy weapon unavailable for this selection: ",accessory:"Buy accessory unavailable for this selection: "});
// The sheet already disables a purchase button whose preset type does not
// match it, so only the matching button is explained.
const PRESET_TYPE=Object.freeze({weapon:"weapon",accessory:"component"});
const EMPTY=Object.freeze({weapon:"",accessory:""});

// A record and its attached sidecar passenger. assertSupportedRecord covers
// the dispatcher's own rule-document checks and more, so passing it here
// means the dispatcher's checks pass too.
function assertSupportedVehicle(record,actors) {
  assertSupportedRecord(record);
  const sidecar=record?.system?.design?.sidecar&&record.system.sidecar?.attached!==false?record.system.sidecar?.passengerId:"";
  if(sidecar)assertSupportedRecord(actors.get(sidecar));
}

// The dispatcher admits the selected mechanic for every command that sends
// one; that refusal is the same assertSupportedRecord message.
function mechanicAdmission(mechanic) {
  if(!mechanic)return null;
  try{assertSupportedRecord(mechanic);return null;}
  catch(error){if(error?.constructor===Error)return {reason:error.message,remedy:""};throw error;}
}

// View-only explanations for the campaign Buy weapon and Buy accessory
// buttons. The buttons keep their current behavior: the purchase service
// checks everything again when the command is sent. `selection` holds the
// form's raw values as the sheet sends them. `actors` finds the mechanic by id
// and `resolveUuid` an encounter participant. `accessoryPart` and
// `accessoryQuote` are the service's own preparation for this vehicle.
// Returns {weapon, accessory} texts; "" where nothing these checks cover
// would refuse that button's purchase.
export function purchaseAvailabilityText({vehicle,user,state,selection,actors,resolveUuid,designFor,accessoryPart,accessoryQuote}) {
  try{
    const kind=Object.keys(PRESET_TYPE).find(key=>PRESETS[selection.preset]?.type===PRESET_TYPE[key]);
    if(!kind)return {...EMPTY};
    validateEncounterRules(state.rules);
    // During an encounter the dispatcher first validates every participant.
    // A record it would refuse is left to the service: no sentence.
    if(state.active)for(const uuid of state.participants??[]){const record=resolveUuid(uuid);if(record)assertSupportedVehicle(record.actor??record,actors);}
    assertSupportedVehicle(vehicle,actors);
    const mechanic=selection.mechanic?actors.get(selection.mechanic):undefined;
    // The dispatcher then requires an owned vehicle before the service runs.
    const owned=vehicle.testUserPermission?.(user,"OWNER")?null:{reason:"You must own this vehicle.",remedy:""};
    const result=mechanicAdmission(mechanic)??owned??purchaseBlocker({
      kind,vehicle,user,active:state.active,preset:selection.preset,mount:selection.mount,sidecar:selection.sidecar,corner:selection.corner,dpLost:selection.dpLost,tools:selection.tools,
      items:vehicle.items.contents,system:vehicle.system,mechanic,designFor,accessoryPart,accessoryQuote,allowed:worldPublications()
    });
    return {...EMPTY,[kind]:result?`${PREFIX[kind]}${sentence(result)}`:""};
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return {...EMPTY};
  }
}

// The controls whose values change the explanations, keyed as `selection`.
export const PURCHASE_INPUTS=Object.freeze({preset:"preset",mount:"purchaseMount",corner:"purchaseCorner",dpLost:"purchaseDpLost",mechanic:"mechanic",tools:"serviceTools"});
// The button each explanation describes.
export const PURCHASE_ACTIONS=Object.freeze({weapon:"purchaseWeapon",accessory:"purchaseAccessory"});
