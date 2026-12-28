// SPDX-License-Identifier: GPL-3.0-only
// The GM records what a finished fight earned, or drops its report (issue #590). The proposal is worked out again here
// from the saved report and the GM's corrections. Every character is written in one batch, each with a campaign entry
// that names the fight; the report is removed after that. A repeat after a failed step skips whoever has the entry.
import {correctedFacts,proposeAwards} from "../rules/fight-proposal.mjs";
import {FIGHT_KINDS,JUDGED_AWARDS,TABLE_PRESTIGE_MAX,aceMilestones,awardTotals,fightAwards} from "../rules/fight-awards.mjs";
import {SKILLS} from "../rules/characters.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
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
  return {...report,people:report.people.map(entry=>{const actor=lookup(entry.id);return actor?{...entry,kills:confirmedKills(actor.system)}:entry;})};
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

function extraAwardLine(entry,counts,dead) {
  const {key}=entry,amount=finite(entry.amount,"Award",{integer:true});if(!amount)return null;
  if(Object.hasOwn(JUDGED_AWARDS,key)){const {label,min,max}=JUDGED_AWARDS[key];if(dead)throw new Error("Someone who died earns no skill points.");return {type:"general",amount:finite(amount,label,{min,max,integer:true}),key,label};}
  if(key==="table"){if(!counts)throw new Error("Nobody saw this fight, so the table has no prestige to give for it.");return {type:"prestige",amount:finite(amount,"The table's vote",{min:0,max:TABLE_PRESTIGE_MAX,integer:true}),key,label:"The table's vote"};}
  if(key!=="adjust")throw new Error("Unknown award.");
  const type=choice(entry.type,["general","prestige","specific"],"award type");
  return {type,amount,key,label:"GM's adjustment",...(type==="specific"?{skill:entry.skill}:{})};
}
function proposeForRuleset(report,corrections,ruleset) {
  if(!isDeluxeRuleset(ruleset))return proposeAwards(report,corrections);
  const facts=correctedFacts(report,corrections),result=fightAwards({...facts,ruleset}),{dropped=[],extra=[]}=corrections;
  const rows=new Map(result.people.map(row=>[row.id,row])),people=new Map(facts.people.map(entry=>[entry.id,entry]));
  for(const entry of [...dropped,...extra])if(!people.has(entry.person))throw new Error("Choose the people of this fight.");
  return {...result,kind:facts.kind,counts:facts.counts,people:facts.people.map(entry=>{
    const row=rows.get(entry.id)??{id:entry.id,name:entry.name,winner:false,kills:0,lines:[]},out=new Set(dropped.filter(item=>item.person===entry.id).map(item=>item.ref)),seen=new Map();
    const lines=[...row.lines,...extra.filter(item=>item.person===entry.id).map(item=>extraAwardLine(item,facts.counts,entry.dead)).filter(Boolean)].map(line=>{
      const name=[line.key,line.type,line.skill??"",line.label].join("|"),n=(seen.get(name)??0)+1;seen.set(name,n);
      const ref=`${name}|${n}`;return {...line,ref,kept:!out.has(ref)};
    });
    const kills=row.kills-lines.filter(line=>line.key==="kill"&&!line.kept).length,reached=aceMilestones(entry.kills??0,kills).map(line=>line.key);
    const shown=lines.filter(line=>!["ace","doubleAce"].includes(line.key)||reached.includes(line.key));
    return {...row,lines:shown,kills,totals:awardTotals(shown.filter(line=>line.kept))};
  })};
}

export async function recordFightAwards(payload,user) {
  if(!user.isGM)throw new Error("Only the GM records what a fight earned.");
  if(readEncounter().active)throw new Error("Record a fight's awards between encounters.");
  const report=openReport(payload?.fight),proposal=proposeForRuleset(report,payload.corrections??{},report.ruleset??worldRuleset());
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
