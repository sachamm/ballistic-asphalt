// SPDX-License-Identifier: GPL-3.0-only
import {phaseObligations,phaseObligationLines,ownObligationText} from "../rules/phase-obligations.mjs";
import {CLASSIC_RULESET} from "../rules/ruleset.mjs";
import {turnPhaseLabel} from "./ruleset-view.mjs";

export const PHASE_STATUS_UNAVAILABLE="The phase summary could not be worked out from the saved records. The GM should check the participants' records.";

// Sheet context for the "This phase" panel on a vehicle or character sheet
// during an encounter: one sentence about the viewed record and the
// encounter-wide lines. `record` is the sheet's Actor, `resolve` finds a
// participant by UUID and `phaseEndWaiting` says an earlier phase end was
// saved part-way. `nameOf` gives the name shown for a participant (the Actor's
// by default) and `driverOf` finds the record of whoever has a vehicle's
// controls. `ruleset` is the encounter's edition, for its number of phases.
// View-only: no command is sent here.
// Returns null between encounters and for other records.
export function phaseStatusContext({sheetId,state,record,resolve,gm=false,phaseEndWaiting=false,nameOf=actor=>actor.name,driverOf=()=>undefined,ruleset=state?.rules?.ruleset||CLASSIC_RULESET}) {
  if(!state?.active||!["vehicle","driver"].includes(record?.type))return null;
  const ids={headingId:`${sheetId}-phase-status-heading`,ownId:`${sheetId}-phase-status-own`};
  try{
    const participants=state.participants.map(resolve).filter(Boolean).map(actor=>({uuid:actor.uuid,type:actor.type,system:actor.system,name:nameOf(actor),...(actor.type==="vehicle"?{driver:driverOf(actor)}:{})}));
    const obligations=phaseObligations({state,participants,ruleset});
    return {...ids,title:turnPhaseLabel(obligations,ruleset),
      own:ownObligationText(obligations,{uuid:record.uuid,type:record.type,destroyed:Boolean(record.system.destroyed),participant:state.participants.includes(record.uuid)}),
      lines:phaseObligationLines(obligations,{gm,phaseEndWaiting})};
  }catch{
    // A malformed record is reported by the service when a command is sent.
    return {...ids,title:"unavailable",own:"",lines:[PHASE_STATUS_UNAVAILABLE]};
  }
}
export const phaseStatusSignature=view=>JSON.stringify(view?[view.title,view.own,view.lines]:null);
