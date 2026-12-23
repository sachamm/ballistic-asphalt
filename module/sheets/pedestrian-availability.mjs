// SPDX-License-Identifier: GPL-3.0-only
// View-only explanations for a character's on-foot controls: Set pace, the
// step buttons, Finish movement here, Drop prone and Stand up. Each sentence
// is the pedestrian service's own refusal for the character and encounter as
// saved. The commands stay enabled and the service checks everything again
// when one is sent, including the phase, the chosen pace and speed, the step's
// target square, rubble and other participants' faster movement.
import {choosePace,pedestrianActionRefusal,stepExhausted,NO_STEP_LEFT} from "../rules/pedestrians.mjs";
import {terrainRegionSources} from "../services/terrain-regions.mjs";

// Whether a rubble Region may decide the character's next step: its counter's
// scene has one on the counter's level and elevation. Without a counter on a
// scene, or with Regions that can't be read, this is unknown and counts as yes,
// so a used-up allowance is not explained.
export function rubbleOnScene(token) {
  if(!token?.parent)return true;
  try{return terrainRegionSources(token.parent,token).some(source=>source.terrain?.kind==="rubble");}catch{return true;}
}

const CONTROLS={pace:"Set pace",step:"Steps",finish:"Finish movement here",prone:"Drop prone",stand:"Stand up"};

// The refusal every offered pace meets, from choosePace with the saved running
// speed. One shared message is given as it is; different ones are listed by
// pace. Nothing is said while any offered pace would be accepted.
function paceRefusal(system,state,paces) {
  const refusals=[];
  for(const {value,label} of paces) {
    try{choosePace(system,{pace:value,speed:system.pedestrian?.speed},state);return "";}
    catch(error){refusals.push({label,message:error.message});}
  }
  if(!refusals.length)return "";
  const messages=[...new Set(refusals.map(entry=>entry.message))];
  return messages.length===1?messages[0]:`No pace can be set now. ${refusals.map(entry=>`${entry.label}: ${entry.message}`).join(" ")}`;
}

// `paces`: the pace options the sheet offers ({value, label}). `rubbleOnScene`:
// the character's scene has a rubble Region, where a step's own square
// decides the limit (Classic p. 37), so a used-up allowance is not explained.
export function pedestrianControlsContext({sheetId,person,state,paces=[],rubbleOnScene=false}) {
  const empty=Object.fromEntries(Object.entries(CONTROLS).map(([key,label])=>[key,{label,text:"",id:`${sheetId}-pedestrian-${key}-unavailable`}]));
  if(!state?.active||person.system.onFoot===false)return {pedestrianHelp:empty};
  const system=person.system,participant=Boolean(state.participants?.includes(person.uuid));
  const refusal=action=>pedestrianActionRefusal(system,action,state,{participant});
  const text={
    pace:refusal("pedestrianPace")??paceRefusal(system,state,paces),
    step:refusal("movePedestrian")??(!rubbleOnScene&&stepExhausted(system,state)?NO_STEP_LEFT:""),
    finish:refusal("finishPedestrianMove")??"",
    prone:refusal("dropProne")??"",
    stand:refusal("standUp")??""
  };
  return {pedestrianHelp:Object.fromEntries(Object.entries(empty).map(([key,entry])=>[key,{...entry,text:text[key]}]))};
}
