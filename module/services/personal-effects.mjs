// SPDX-License-Identifier: GPL-3.0-only
import {PERSONAL_EFFECTS,effectDurations,addPersonalEffects,tickPersonalEffects,concussionEffects,flashEffects,irritantEffects} from "../rules/personal-effects.mjs";
import {personalVision,wornVision,visionFeatures} from "../rules/personal-vision.mjs";
import {finite,choice} from "../rules/validation.mjs";
import {tearGasRoll} from "../rules/tear-gas.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
const names={unconscious:"Unconsciousness",stunned:"Controls disabled",blind:"Blindness",gasSevere:"Severe gas",gasMild:"Mild gas"};
const log=(person,entry)=>[...(person.system.personalEffectLog??[]),entry].slice(-100);
// The one update that adds temporary effects to a person, and its report.
// Clocks combine by maximum; an unconscious person on foot falls prone and
// stops, and one in severe gas can only crawl.
export function afflictionUpdate(person,addition,{cause="exposure",phaseOffset=0,ruleset=worldRuleset()}={}) {
  const previous=effectDurations(person.system.personalEffects),next=addPersonalEffects(previous,addition,{phaseOffset}),onFoot=person.system.onFoot!==false,perTurn=phasesPerTurn(ruleset);
  const update={"system.personalEffects":next,"system.personalEffectLog":log(person,{kind:"exposure",cause,added:effectDurations(addition)})};
  if(onFoot&&next.unconscious>0)Object.assign(update,{"system.pedestrian.prone":true,"system.pedestrian.pace":"stationary","system.pedestrian.standingUntil":null});
  else if(onFoot&&next.gasSevere>0)Object.assign(update,{"system.pedestrian.prone":true,"system.pedestrian.pace":"crawl","system.pedestrian.standingUntil":null});
  const effects=PERSONAL_EFFECTS.filter(key=>addition[key]>0).map(key=>`${names[key]} ${addition[key]/perTurn} seconds`);
  return {update,report:`${person.name}: ${cause}; ${effects.join(", ")||"no temporary effect"}; health DP unchanged.`};
}
// One tear gas roll (Classic p. 36; Sacha, 2026-12-24, Q4) as one update: the
// clocks and the log entry that records the roll. A roll milder than the
// effect still running changes no clock and is only logged.
export function tearGasUpdate(person,roll,{turn,phase,ruleset=worldRuleset()}) {
  const outcome=tearGasRoll(person.system.personalEffects,roll,{phase,ruleset}),cause=`tear gas 1d6 ${roll}`;
  if(!outcome.applies)return {update:{"system.personalEffectLog":log(person,{kind:"exposure",cause,turn,added:outcome.added,note:"milder than the effect still running"})},report:`${person.name}: ${cause}; milder than the effect still running, no change; health DP unchanged.`};
  const planned=afflictionUpdate(person,outcome.added,{cause:`${cause}${outcome.restarted?", its time starts again":""}`,phaseOffset:1,ruleset});
  planned.update["system.personalEffectLog"]=planned.update["system.personalEffectLog"].map((entry,index,all)=>index===all.length-1?{...entry,turn}:entry);
  return planned;
}
export async function afflictPerson(person,addition,options={}) {
  const {update,report}=afflictionUpdate(person,addition,options);
  await person.update(update);
  return report;
}
export async function advancePersonalEffects(person,phases,{note=""}={}) {
  const previous=effectDurations(person.system.personalEffects);if(!Object.values(previous).some(value=>value>0))return "";
  const next=tickPersonalEffects(previous,phases),expired=PERSONAL_EFFECTS.filter(key=>previous[key]>0&&!next[key]);
  await person.update({"system.personalEffects":next,...(expired.length||note?{"system.personalEffectLog":log(person,{kind:"elapsed",phases,expired,note})}:{})});
  return expired.length?`${person.name}: ${expired.map(key=>`${names[key]} timer ended`).join("; ")}.`:"";
}
export async function advanceWorldEffects(phases=1) {
  const actors=[...game.actors,...(game.scenes?.contents??[canvas.scene].filter(Boolean)).flatMap(scene=>scene.tokens.contents.map(token=>token.actor).filter(Boolean))],reports=[];
  for(const person of new Map(actors.filter(actor=>actor.type==="driver").map(actor=>[actor.uuid,actor])).values()){const report=await advancePersonalEffects(person,phases);if(report)reports.push(report);}return reports;
}
export async function personalEffectAction(actor,action,payload,state,user,roll) {
  if(actor?.type!=="driver"||!user.isGM||!actor.testUserPermission(user,"OWNER"))throw new Error("The GM records temporary personal effects.");
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  if(action==="elapsePersonalEffects") {
    if(state.active)throw new Error("Advance temporary effect time between encounters; phase advancement handles combat time.");
    const step=1/perTurn,seconds=finite(payload.seconds,"Elapsed seconds",{min:step}),phases=Math.round(seconds*perTurn);
    if(Math.abs(seconds*perTurn-phases)>1e-8)throw new Error(perTurn===5?"Elapsed time uses fifth-second steps.":"Elapsed time uses tenth-second steps.");
    const report=await advancePersonalEffects(actor,phases,{note:`GM recorded ${seconds} seconds`});return report||`${actor.name}: ${seconds} seconds recorded; remaining temporary effect clocks updated, health DP unchanged.`;
  }
  if(state.active&&payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const kind=choice(payload.kind,["concussion","flash","irritant"],"temporary exposure");
  const die=kind==="flash"?null:(await roll("1d6")).total;
  const effects=kind==="concussion"?concussionEffects(die,payload.cover??"open",{ruleset}):kind==="flash"?flashEffects({night:state.nightCombat,goggles:wornVision(actor).some(item=>visionFeatures(item.system.personalVision).goggles),ruleset}):irritantEffects(die,{phase:state.phase,protectedFromGas:personalVision(actor).gasProtected,ruleset});
  return afflictPerson(actor,effects,{cause:`GM ${kind}${die===null?"":` 1d6 ${die}`}`,ruleset});
}
