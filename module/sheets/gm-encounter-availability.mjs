// SPDX-License-Identifier: GPL-3.0-only
import {startEncounterBlocker,nextPhaseBlocker,endEncounterBlocker} from "../rules/encounter-readiness.mjs";
import {validateEncounterRules,validateRulesContext} from "../rules/profiles.mjs";
import {grenadeFlightCounters} from "../rules/grenades.mjs";
import {assertSupportedRecord} from "../services/rule-admission.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
export const GM_ENCOUNTER_CONTROLS=Object.freeze({start:"Start scene encounter",next:"Resolve damage & next phase",end:"End encounter"});

// The records whose rules profile the dispatcher checks for a participant:
// the actor, its items, and each assigned crew member or attached sidecar
// passenger with that person's items.
function ruleRecords(actor,actors) {
  const crew=new Set((actor.system.crew??[]).map(member=>member.actorId));
  const sidecar=actor.system.design?.sidecar&&actor.system.sidecar?.attached!==false?actor.system.sidecar?.passengerId:"";
  const ids=[...crew,...(sidecar&&!crew.has(sidecar)?[sidecar]:[])];
  return [actor,...(actor.items?.contents??[]),...ids.flatMap(id=>{const person=actors.get(id);return person?[person,...person.items.contents]:[];})];
}

// Mirrors the dispatcher's record admission for these commands. Any refusal
// here (a malformed or unsupported record) throws, and the caller then shows
// no sentence: the service reports it when the command is sent.
function admit(action,{state,actors,scenes,viewed,resolve}) {
  validateEncounterRules(state.rules);
  if(state.active)for(const uuid of state.participants) {
    const participant=resolve(uuid);if(!participant)continue;
    for(const record of ruleRecords(participant,actors))validateRulesContext(record.system.rules);
  }
  if(action!=="next")return;
  const grenadeScenes=new Set((state.grenades??[]).map(grenade=>grenade.scene));
  const timed=person=>person.type==="driver"&&(person.system.health.value<=0||person.system.boarding?.encounter||person.system.personalOperation?.encounter||Object.values(person.system.personalEffects??{}).some(value=>value>0));
  for(const person of actors.filter(timed))assertSupportedRecord(person);
  for(const grenade of state.grenades??[])grenadeFlightCounters(grenade.flightCounters,grenade);
  for(const scene of scenes)for(const token of scene.tokens.contents)if(token.actor&&(scene.id===viewed?.id||grenadeScenes.has(scene.id)||timed(token.actor)))assertSupportedRecord(token.actor);
}

// The records startEncounter would consider joining.
function startCandidates({viewed,actors}) {
  if(!viewed)return actors.filter(actor=>actor.type==="vehicle");
  return viewed.tokens.contents.filter(token=>token.actor?.type==="vehicle"||(token.actor?.type==="driver"&&token.actor.system.onFoot!==false)).map(token=>token.actor);
}

// View-only explanation for one GM encounter control (`start`, `next` or
// `end`). The button stays enabled: the service checks everything again when
// the command is sent. `actors` is the world actor collection, `scenes` the
// world scenes, `viewed` the viewed scene (or null) and `resolve` finds a
// participant record by UUID. Returns the explanation text, or "" when
// nothing these checks cover would refuse the command.
export function gmEncounterControlText(action,{user,state,actors,scenes,viewed,resolve}) {
  try{
    admit(action,{state,actors,scenes,viewed,resolve});
    let result=null;
    if(action==="start")result=startEncounterBlocker({user,state,candidates:startCandidates({viewed,actors}),scene:Boolean(viewed)});
    else if(action==="next")result=nextPhaseBlocker({user,state,participants:state.participants.map(resolve).filter(Boolean)});
    else if(action==="end")result=endEncounterBlocker({user,state});
    return result?`${GM_ENCOUNTER_CONTROLS[action]} unavailable now: ${sentence(result)}`:"";
  }catch{
    // Malformed records are reported by the service when a command is sent.
    return "";
  }
}

// Sheet context: one sentence and a sheet-unique id per GM control the
// template offers for this encounter state. Empty for other users.
export function gmEncounterHelpContext({sheetId,user,state,...sources}) {
  if(!user?.isGM)return {};
  const actions=state.active?["next","end"]:["start"];
  return Object.fromEntries(actions.map(action=>[action,{id:`${sheetId}-gm-${action}-help`,text:gmEncounterControlText(action,{user,state,...sources})}]));
}
