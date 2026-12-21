// SPDX-License-Identifier: GPL-3.0-only
import {meleeBlocker,firstAidBlocker} from "../rules/melee-aid-readiness.mjs";
import {validateEncounterRules} from "../rules/profiles.mjs";
import {assertSupportedRecord} from "../services/rule-admission.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");

// The dispatcher validates the encounter rules and the acting record before
// any service runs. A malformed or unsupported record is left to the service
// and produces no sentence.
function admitted(state,record) {
  try{validateEncounterRules(state.rules);assertSupportedRecord(record);return true;}
  catch{return false;}
}

// View-only explanation for the Adjacent melee panel's Strike adjacent target
// button. The command stays enabled: the service checks everything again,
// including the target, the chosen method and held item, and unfinished
// movement, when it is sent.
export function meleeAvailabilityContext({sheetId,person,state,owner}) {
  const none={meleeUnavailable:"",meleeHelpId:""};
  if(!state?.active||!admitted(state,person))return none;
  let blocked;
  try{blocked=meleeBlocker({person,state,owner});}catch{return none;}
  return blocked?{meleeUnavailable:sentence(blocked),meleeHelpId:`${sheetId}-melee-unavailable`}:none;
}

const FIRST_AID_PREFIX="Attempt first aid unavailable for this selection: ";

// View-only explanation for the casualty's Attempt first aid button and the
// current First-aid helper and Helper has reached casualty selection. The
// command stays enabled. `helperId` is the selected helper's actor id, as the
// sheet sends it; `actors` finds that helper. Returns "" when nothing these
// checks cover would refuse the selection.
export function firstAidAvailabilityText({patient,helperId,inContact,state,actors}) {
  if(!state||!admitted(state,patient))return "";
  const helper=helperId?actors.get(helperId):undefined;
  try{
    // The dispatcher admits the selected helper before the medical service.
    if(helper)assertSupportedRecord(helper);
  }catch(error){
    return error?.constructor===Error?`${FIRST_AID_PREFIX}${error.message}`:"";
  }
  let blocked;
  try{blocked=firstAidBlocker({patient,helper,inContact,state});}catch{return "";}
  return blocked?`${FIRST_AID_PREFIX}${sentence(blocked)}`:"";
}

// The first-aid controls whose values change the explanation.
export const FIRST_AID_INPUTS=Object.freeze({helper:"medicalHelper",contact:"medicalContact"});
