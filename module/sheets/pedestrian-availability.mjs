// SPDX-License-Identifier: GPL-3.0-only
// View-only explanations for a character's on-foot controls: Set pace, the
// step buttons, Finish movement here, Drop prone and Stand up. Each sentence
// is the pedestrian service's own refusal for the character and encounter as
// saved. The commands stay enabled and the service checks everything again
// when one is sent, including the phase, the chosen pace and speed, the step's
// target square, rubble and other participants' faster movement.
import {choosePace,pedestrianActionRefusal,wholeTurnRefusal,stepExhausted,NO_STEP_LEFT} from "../rules/pedestrians.mjs";
import {climbStartRefusal,climbing,climbedHere,climbingRefusal,NO_HALF_STEP_LEFT,WATER_HALF_SPEED_FEET,WATER_NO_ENTRY_FEET} from "../rules/pedestrian-water.mjs";
import {climbRecord,climbText} from "../rules/climbing.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {terrainRegionSources} from "../services/terrain-regions.mjs";

// Whether a rubble Region may decide the character's next step: its counter's
// scene has one on the counter's level and elevation. Without a counter on a
// scene, or with Regions that can't be read, this is unknown and counts as yes,
// so a used-up allowance is not explained.
export function rubbleOnScene(token) {
  if(!token?.parent)return true;
  try{return terrainRegionSources(token.parent,token).some(source=>source.terrain?.kind==="rubble");}catch{return true;}
}

const CONTROLS={pace:"Set pace",step:"Steps",finish:"Finish movement here",prone:"Drop prone",stand:"Stand up",climb:"Climb out of the ditch",climbObject:"Climb up or down",jump:"Jump down"};

// What the water or ditch under the pedestrian does to its movement (Sacha's house rule, 2026-12-24, #278), as one
// line for the sheet, or "". `here` is pedestrianTerrainHere's reading, or null when unknown.
export function pedestrianTerrainNote(system,state,here) {
  if(!here||!state?.active)return "";
  const lines=[];
  const over=limit=>here.water.filter(region=>region.depthFeet>limit).map(region=>`${region.name} (${region.depthFeet} ft)`).join(", ");
  if(here.depthFeet>WATER_NO_ENTRY_FEET)lines.push(`In water over 3 ft deep (${over(WATER_NO_ENTRY_FEET)}): every step is at half speed, including out of it (house rule).`);
  else if(here.depthFeet>WATER_HALF_SPEED_FEET)lines.push(`In water over 1½ ft deep (${over(WATER_HALF_SPEED_FEET)}): steps into such water are at half speed, and water over 3 ft can't be entered (house rule).`);
  if(here.ditches.length) {
    const climb=system.pedestrian?.ditchClimb,now=phaseStamp(state);
    const context={encounter:state.id,now,pose:here.pose};
    lines.push(climbing(climb,context)?climbingRefusal(climb,now):climbedHere(climb,context)?"Climbed out of the ditch: the next step from here may leave it.":`In ${here.ditches.map(ditch=>`${ditch.name} (${ditch.widthFeet} ft wide)`).join(", ")}: climbing out takes a full turn; use Climb out of the ditch first (house rule).`);
  }
  return lines.join(" ");
}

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
// `terrainHere`: pedestrianTerrainHere's reading of the water and ditches under the character, or null when unknown.
export function pedestrianControlsContext({sheetId,person,state,paces=[],rubbleOnScene=false,terrainHere=null}) {
  const empty=Object.fromEntries(Object.entries(CONTROLS).map(([key,label])=>[key,{label,text:"",id:`${sheetId}-pedestrian-${key}-unavailable`}]));
  if(!state?.active||person.system.onFoot===false)return {pedestrianHelp:empty,pedestrianTerrain:"",pedestrianClimb:""};
  // Up something they climbed (#15), the ground below doesn't affect a step.
  const up=climbRecord(person.system.pedestrian,state);
  if(up){terrainHere=null;rubbleOnScene=false;}
  const system=person.system,participant=Boolean(state.participants?.includes(person.uuid));
  const refusal=action=>pedestrianActionRefusal(system,action,state,{participant});
  const text={
    pace:refusal("pedestrianPace")??paceRefusal(system,state,paces),
    // In water over 3 ft every step is at half speed; elsewhere a step's own squares decide, so only the full allowance
    // being used up is explained.
    step:refusal("movePedestrian")??(rubbleOnScene?"":terrainHere?.depthFeet>WATER_NO_ENTRY_FEET?(stepExhausted(system,state,{halved:true})?NO_HALF_STEP_LEFT:""):stepExhausted(system,state)?NO_STEP_LEFT:""),
    finish:refusal("finishPedestrianMove")??"",
    prone:refusal("dropProne")??"",
    stand:refusal("standUp")??"",
    climb:refusal("climbDitch")??(terrainHere?climbStartRefusal(terrainHere,system.pedestrian?.ditchClimb,{encounter:state.id,now:phaseStamp(state),pose:terrainHere.pose})??"":""),
    climbObject:refusal("climb")??wholeTurnRefusal(system,state,"climbing","Climbing")??"",
    jump:up?refusal("climb")??wholeTurnRefusal(system,state,"jumping down","Jumping down")??"":""
  };
  return {pedestrianClimb:up?`${climbText(up)}.`:"",pedestrianHelp:Object.fromEntries(Object.entries(empty).map(([key,entry])=>[key,{...entry,text:text[key]}])),pedestrianTerrain:pedestrianTerrainNote(system,state,terrainHere)};
}
