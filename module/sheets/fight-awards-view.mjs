// SPDX-License-Identifier: GPL-3.0-only
// What the fight awards window shows (issue #590): the saved report, the GM's corrections and the proposal they give.
import {FIGHT_KINDS,JUDGED_AWARDS,TABLE_PRESTIGE_MAX,WITNESS_CHANCE} from "../rules/fight-awards.mjs";
import {SEEN,VEHICLE_RESULTS,FOOT_RESULTS,FATES,recordedCorrections,proposeAwards} from "../rules/fight-proposal.mjs";
import {SKILLS} from "../rules/characters.mjs";
import {totalsText} from "../services/fight-awards.mjs";

const choices=(labels,value)=>Object.entries(labels).map(([key,label])=>({value:key,label,selected:key===value}));
const EARNING_SKILLS=Object.fromEntries(Object.entries(SKILLS).filter(([key])=>!["running","mechanic"].includes(key)));

export function fightAwardsView(report,corrections,{open=new Set()}={}) {
  const shown={...recordedCorrections(report),...corrections},proposal=proposeAwards(report,shown);
  const name=id=>[...report.vehicles,...report.people].find(entry=>entry.id===id)?.name??id;
  // Anyone may have fought on foot at some point, also after riding: a credit that is not offered would be lost when the
  // form is read back.
  const outside=entry=>entry.foot||Boolean(entry.out)||entry.footAttack||!report.vehicles.some(vehicle=>(vehicle.aboard??vehicle.crew).includes(entry.id));
  const credits=(self,by)=>[{value:"",label:"Nobody",selected:!by},...report.vehicles.map(entry=>({value:entry.id,label:entry.name})),...report.people.map(entry=>({value:entry.id,label:`${entry.name}, on foot`}))].filter(entry=>entry.value!==self).map(entry=>({...entry,selected:entry.value===by}));
  const road=proposal.kind==="road",rolled=Number.isInteger(report.crewDie);
  const winner=proposal.winner===null?"No side won: more than one still had someone in the fight, or none did.":`Winner: ${report.vehicles.concat(report.people).some(entry=>entry.id===proposal.winner)?name(proposal.winner):`the ${proposal.winner} side`}${proposal.outnumbered?", while outnumbered":""}.`;
  return {
    id:report.id,scene:report.scene,winner,road,
    kinds:choices(FIGHT_KINDS,shown.kind),seen:choices(rolled?SEEN:{yes:SEEN.yes,no:SEEN.no},shown.seen),chance:shown.chance??WITNESS_CHANCE,showChance:rolled&&shown.seen==="roll",
    counted:!road?"An arena event always counts for prestige.":`${rolled?`The TV crew roll was ${report.crewDie}. `:""}${proposal.counts?"The fight was seen, so it counts for prestige.":"Nobody saw the fight, so it brings no prestige and no confirmed kills."}`,
    vehicles:report.vehicles.map((entry,index)=>{const change=shown.vehicles[index];return {index,name:entry.name,side:change.side,results:choices(VEHICLE_RESULTS,change.result),credits:credits(entry.id,change.by)};}),
    people:report.people.map((entry,index)=>{
      const change=shown.people[index],row=proposal.people[index],extra=key=>shown.extra.find(item=>item.person===entry.id&&item.key===key)?.amount??0,adjust=type=>shown.extra.find(item=>item.person===entry.id&&item.key==="adjust"&&item.type===type);
      return {
        index,name:entry.name,side:change.side,foot:outside(entry),open:open.has(String(index)),totals:totalsText(row)||"nothing",
        lines:row.lines.filter(line=>!["table","adjust"].includes(line.key)&&!Object.hasOwn(JUDGED_AWARDS,line.key)).map(line=>({ref:line.ref,kept:line.kept,text:`${line.label}: ${line.amount<0?line.amount:`+${line.amount}`} ${line.type==="specific"?SKILLS[line.skill]??line.skill:line.type==="general"?"general":"prestige"}`})),
        results:choices(FOOT_RESULTS,change.result),credits:credits(entry.id,change.by),fates:choices(FATES,change.fate),
        judged:Object.entries(JUDGED_AWARDS).map(([key,{label,min,max}])=>({key,label:`${label} (${min===max?`+${min}`:`${min} to ${max}`} general)`,fixed:min===max,max,value:extra(key)})),
        table:extra("table"),tableMax:TABLE_PRESTIGE_MAX,
        adjust:{prestige:adjust("prestige")?.amount??0,general:adjust("general")?.amount??0,specific:adjust("specific")?.amount??0,skills:choices(EARNING_SKILLS,adjust("specific")?.skill??"driving")}
      };
    })
  };
}
