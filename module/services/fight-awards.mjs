// SPDX-License-Identifier: GPL-3.0-only
// The GM records what a finished fight earned, or drops its report (issue #590). The proposal is worked out again here
// from the saved report and the GM's corrections. Every character is written in one batch, each with a campaign entry
// that names the fight; the report is removed after that. A repeat after a failed step skips whoever has the entry.
import {proposeAwards} from "../rules/fight-proposal.mjs";
import {FIGHT_KINDS} from "../rules/fight-awards.mjs";
import {SKILLS} from "../rules/characters.mjs";
import {choice} from "../rules/validation.mjs";
import {confirmedKills} from "../rules/fight-record.mjs";
import {changeReports} from "./fight-record.mjs";
import {readEncounter} from "./encounter-store.mjs";
import {reasonedError} from "./gm-notice.mjs";
import {worldRuleset} from "./ruleset.mjs";

const lookup=uuid=>{try{return foundry.utils.fromUuidSync(uuid)??null;}catch{return null;}};
const recorded=(actor,fight)=>(actor.system.campaign?.log??[]).some(entry=>entry?.fight===fight);
const signed=value=>value<0?String(value):`+${value}`;

/** The finished fights whose awards are still to be recorded, oldest first. */
export const fightReports=()=>readEncounter().fight?.reports??[];
/** A report with each character's confirmed kills as they are now: an earlier fight may have been recorded since. */
export function currentReport(id) {
  const report=fightReports().find(entry=>entry.id===id);if(!report)return null;
  return {...report,ruleset:report.ruleset??worldRuleset(),people:report.people.map(entry=>{const actor=lookup(entry.id);return actor?{...entry,kills:confirmedKills(actor.system)}:entry;})};
}
function openReport(id) {
  if(typeof id!=="string"||!id)throw new Error("Choose a finished fight.");
  const report=currentReport(id);if(!report)throw new Error("The awards of this fight are already recorded or dropped.");
  return report;
}

/** What one person's totals come to, in words. */
export function totalsText({totals,kills}) {
  const parts=[...(totals.prestige?[`prestige ${signed(totals.prestige)}`]:[]),...(totals.general?[`${signed(totals.general)} general`]:[]),...Object.entries(totals.specific).filter(([,points])=>points).map(([skill,points])=>`${signed(points)} ${SKILLS[skill]??skill}`),...(kills?[`${kills} confirmed kill${kills===1?"":"s"}`]:[])];
  return parts.join(", ");
}

// One character's update: their balances and one campaign entry. Funds are left alone.
function awardUpdate(actor,row,report,proposal) {
  const campaign=actor.system.campaign??{},general=(campaign.general??0)+row.totals.general,skillPoints=structuredClone([...(campaign.skillPoints??[])]);
  if(general<0)throw new Error(`${actor.name}: the general skill points cannot go below 0.`);
  for(const [skill,points] of Object.entries(row.totals.specific)) {
    if(!points)continue;
    if(["running","mechanic"].includes(choice(skill,Object.keys(SKILLS),"skill")))throw new Error(`${SKILLS[skill]} does not earn skill-specific points.`);
    const entry=skillPoints.find(item=>item.key===skill);
    if((entry?.points??0)+points<0)throw new Error(`${actor.name}: the points toward ${SKILLS[skill]} cannot go below 0.`);
    if(entry)entry.points+=points;else skillPoints.push({key:skill,points});
  }
  // kind, amount and note are what the campaign history shows.
  const entry={action:"fightAward",fight:report.id,kind:"prestige",amount:row.totals.prestige,skill:null,note:`${FIGHT_KINDS[proposal.kind]}${report.scene?` on ${report.scene}`:""}${row.winner?", won":""}: ${totalsText(row)||"no change"}`,
    confirmedKills:row.kills,awards:row.lines.filter(line=>line.kept).map(({type,amount,key,label,skill})=>({type,amount,key,label,...(skill?{skill}:{})}))};
  return {"system.campaign.general":general,"system.campaign.prestige":(campaign.prestige??0)+row.totals.prestige,"system.campaign.skillPoints":skillPoints,"system.campaign.log":[...structuredClone([...(campaign.log??[])]),entry]};
}

// The reason a write failed goes to the GM alone; the chat card everyone sees says only that the GM has it.
async function removeReport(id,text) {
  try{await changeReports(reports=>reports.filter(entry=>entry.id!==id));}catch(error){throw reasonedError(error,text);}
}

export async function recordFightAwards(payload,user) {
  if(!user.isGM)throw new Error("Only the GM records what a fight earned.");
  if(readEncounter().active)throw new Error("Record a fight's awards between encounters.");
  const report=openReport(payload?.fight),proposal=proposeAwards(report,payload.corrections??{});
  const missing=[],earlier=[],writes=[];
  for(const row of proposal.people) {
    if(!row.lines.some(line=>line.kept)&&!row.kills)continue;
    const actor=lookup(row.id);
    if(actor?.type!=="driver")missing.push(row.name);
    else if(recorded(actor,report.id))earlier.push(row.name);
    else writes.push({actor,row,update:awardUpdate(actor,row,report,proposal)});
  }
  // World characters go in one batch. One that exists only on its counter is saved there, on its own.
  const world=writes.filter(({actor})=>game.actors.get(actor.id)===actor);
  let failure=null;
  try {
    if(world.length)await Actor.implementation.updateDocuments(world.map(({actor,update})=>({_id:actor.id,...update})));
    for(const {actor,update} of writes.filter(entry=>!world.includes(entry)))await actor.update(update);
  } catch(error){failure=error;}
  const unsaved=writes.filter(({actor})=>!recorded(actor,report.id)).map(({row})=>row.name);
  if(unsaved.length) {
    const text=reason=>`The awards were not confirmed saved for ${unsaved.join(", ")}${reason?` (${reason})`:""}. The fight's report is kept: record it again, and only whoever is missing is added.`;
    throw failure?reasonedError(failure,text):new Error(text(""));
  }
  await removeReport(report.id,reason=>`The awards are saved, but the fight's report could not be removed (${reason}). If it is still listed, record it again to remove it: nobody is awarded twice.`);
  const lines=writes.map(({row})=>`${row.name}: ${totalsText(row)||"no change"}`);
  return [`Awards recorded for the ${FIGHT_KINDS[proposal.kind].toLowerCase()}${report.scene?` on ${report.scene}`:""}.`,...(proposal.counts?[]:["Nobody saw it, so it counts for no prestige."]),...(lines.length?[`${lines.join("; ")}.`]:["Nobody earned anything."]),
    ...(earlier.length?[`Recorded before: ${earlier.join(", ")}.`]:[]),...(missing.length?[`No longer in this world: ${missing.join(", ")}.`]:[])].join(" ");
}

export async function dropFightReport(payload,user) {
  if(!user.isGM)throw new Error("Only the GM drops a fight's report.");
  if(readEncounter().active)throw new Error("Drop a fight's report between encounters.");
  const report=openReport(payload?.fight);
  await removeReport(report.id,reason=>`The fight's report could not be confirmed dropped (${reason}). If it is still listed, drop it again.`);
  return `The report of the fight${report.scene?` on ${report.scene}`:""} was dropped; it earned nobody anything.`;
}
