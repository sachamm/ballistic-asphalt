// SPDX-License-Identifier: GPL-3.0-only
// A race's start/finish line and lap count, kept in the encounter (issue #28). The rules are in
// module/rules/race-laps.mjs.
import {newRace,raceStep,raceStandings,correctLaps,lapChoices} from "../rules/race-laps.mjs";
import {regionOutlinePoints} from "../rules/terrain-scene.mjs";
import {regionOutline} from "./terrain-regions.mjs";

// The Regions of the encounter's scene that can mark the line, for the GM's list.
export function raceLineChoices(scene) {
  return (scene?.regions?.contents??[]).map(region=>({value:region.id,label:region.name||region.toObject?.(true)?.name||region.id}));
}

// The GM starts a race: the line's outline is read once, here, and kept with the race.
// `counters` are the vehicle counters now on the scene: each is entered where it stands, so a crossing in the very
// phase the race starts is counted.
export function startRace(state,payload,{scene,scale,counters=[]}) {
  if(!state.active)throw new Error("Start a race during an encounter.");
  if(state.race)throw new Error("End the current race before starting another.");
  if(!scene)throw new Error("The encounter has no scene to race on.");
  const area=(id,missing,what)=>{
    const region=scene.regions?.get?.(id)??(scene.regions?.contents??[]).find(item=>item.id===id);
    if(!region)throw new Error(missing);
    const source=region.toObject(true);
    try{return {region:region.id,name:source.name??region.name??"",points:regionOutlinePoints({shapes:source.shapes,outline:regionOutline(region)},scale)};}
    catch(error){if(!(error instanceof RangeError))throw error;throw new Error(`${what} cannot be read: ${error.message}`);}
  };
  const line=area(payload.regionId,"Choose the Region that marks the start/finish line.","The start/finish line");
  // Checkpoints are optional: the Regions a lap must pass, in order (Classic p. 5).
  const checkpoints=(Array.isArray(payload.checkpoints)?payload.checkpoints:[]).filter(Boolean).map((id,index)=>area(id,`Choose the Region of checkpoint ${index+1}.`,`Checkpoint ${index+1}`));
  let race;
  try{race=newRace({scene:scene.id,...line,checkpoints,tieBreak:payload.tieBreak===true,heading:Number(payload.heading),laps:Number(payload.laps)});}
  catch(error){if(!(error instanceof RangeError))throw error;throw new Error(error.message);}
  state.race=raceStep(race,counters,{turn:state.turn,phase:state.phase}).race;
  return `Race started: ${race.laps} lap${race.laps===1?"":"s"} over ${race.name||"the line"}, running toward ${race.heading} degrees. A vehicle's first crossing starts its first lap.${checkpoints.length?` Each lap passes ${race.checkpoints.map(checkpoint=>checkpoint.name).join(", then ")}.`:""}${race.tieBreak?" Vehicles finishing in the same phase are placed by who reached the line first.":""}`;
}

export function endRace(state) {
  if(!state.race)throw new Error("No race is being run.");
  const order=raceStandings(state.race);
  delete state.race;
  return `Race ended. ${order.length?order.map(entry=>`${entry.name}: ${entry.label}`).join("; "):"No vehicle was entered"}.`;
}

// The GM corrects one vehicle's lap count by hand. Only the encounter's race record changes.
export function correctRace(state,payload) {
  if(!state.race)throw new Error("No race is being run.");
  let result;
  try{result=correctLaps(state.race,String(payload.vehicle??""),String(payload.standing??""),{turn:state.turn,phase:state.phase});}
  catch(error){if(!(error instanceof RangeError))throw error;throw new Error(error.message);}
  state.race=result.race;
  return result.report;
}

// At a phase end: every vehicle counter on the race's scene is looked at once. Only the encounter state changes,
// so the count is saved with the phase itself and a phase end that is run again counts nothing twice.
export function raceAtPhaseEnd(state,counters,stamp) {
  if(!state.race)return [];
  const {race,reports}=raceStep(state.race,counters,stamp);
  state.race=race;
  return reports;
}

export function raceView(state,key) {
  const race=state?.active?state.race:null;
  if(!race)return null;
  const order=raceStandings(race);
  // What the GM's correction control lists: every entry, and every count a vehicle can be given.
  const correction={vehicles:order.map(entry=>({value:entry.key,label:`${entry.name}: ${entry.label}`,selected:entry.key===key})),standings:lapChoices(race)};
  return {correction,laps:race.laps,lapsText:`${race.laps} lap${race.laps===1?"":"s"}`,line:`${race.name||"the line"}${race.checkpoints?.length?`, passing ${race.checkpoints.map(checkpoint=>checkpoint.name).join(", then ")}`:""}`,heading:race.heading,order,own:order.find(entry=>entry.key===key)??null};
}
