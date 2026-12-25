// SPDX-License-Identifier: GPL-3.0-only
// Satellite station (Compendium 1990, p. 90; issue #27): a dish stowed under the roof that takes two turns to set
// up. Stowed, it is behind the top armor like any other part. Set up, it is a target of its own at -2 with its own
// damage point. It cannot share the roof with a turret, a rocket platform, a car-top carrier or a pod on top.
// Pure helpers only.
import {finite} from "./validation.mjs";
import {phaseStamp} from "./hazards.mjs";

export const STATION_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const STATION_KIND="earthStation";
// To hit the station while it is set up.
export const STATION_AIM_MODIFIER=-2;
// Two turns of five phases each.
export const STATION_SETUP_PHASES=10;

const data=item=>item.system??item;
export const isStation=item=>data(item).kind===STATION_KIND;
// A station installed on the vehicle itself; one packed as cargo is only a spare part.
export const fittedStations=items=>items.filter(item=>isStation(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const workingStation=items=>fittedStations(items).find(item=>(data(item).durability?.value??0)>0)??null;

// Where the station's set-up stands in this encounter: "stowed", "settingUp" or "setUp". A record left from
// another encounter counts for nothing: between encounters the station is stowed.
export function stationStatus(item,state) {
  const record=data(item).stationSetUp;
  if(!state?.active||!record?.encounter||record.encounter!==state.id||!Number.isSafeInteger(record.at))return "stowed";
  return phaseStamp(state)>=record.at?"setUp":"settingUp";
}
// The phases left before a station being set up is ready; 0 when it is ready or stowed.
export const stationPhasesLeft=(item,state)=>stationStatus(item,state)==="settingUp"?data(item).stationSetUp.at-phaseStamp(state):0;
// The record that starts the set-up now.
export const stationSetUpRecord=state=>({encounter:state.id,at:phaseStamp(state)+STATION_SETUP_PHASES});

// What is wrong with a design's station; an empty list when nothing is.
export function stationErrors(items) {
  const stations=items.filter(item=>isStation(item)&&data(item).location!=="cargo"),errors=[];
  if(!stations.length)return errors;
  if(stations.length>1)errors.push("Install only one satellite station.");
  if(stations.some(item=>(data(item).quantity??1)!==1))errors.push("Record a satellite station as a single item.");
  if(stations.some(item=>data(item).onSidecar))errors.push("A satellite station goes under a vehicle's roof, not on a sidecar.");
  const installed=kind=>items.some(item=>data(item).kind===kind&&data(item).location!=="cargo");
  if(items.some(item=>data(item).kind==="turret"&&data(item).location!=="cargo"))errors.push("A vehicle with a turret or rocket platform cannot carry a satellite station.");
  if(installed("carTopCarrier"))errors.push("A vehicle with a car-top carrier cannot carry a satellite station.");
  if(items.some(item=>data(item).kind==="weaponPod"&&data(item).mount==="top"&&data(item).location!=="cargo"))errors.push("A vehicle with a weapon pod on top cannot carry a satellite station.");
  return errors;
}

// Damage to the station set up: its own DP takes it and nothing passes on to the vehicle.
export function stationDamage({durability,amount}) {
  finite(durability,"Satellite station DP",{min:0,integer:true});
  finite(amount,"Satellite station damage",{min:0,integer:true});
  const value=Math.max(0,durability-amount);
  return {value,absorbed:durability-value,excess:Math.max(0,amount-durability),destroyed:durability>0&&value===0};
}

// The sheet's panel; null when the vehicle has no station installed.
export function stationPanel(items,state) {
  const station=workingStation(items)??fittedStations(items)[0]??null;
  if(!station)return null;
  const working=(data(station).durability?.value??0)>0,status=working?stationStatus(station,state):"stowed";
  const left=working?stationPhasesLeft(station,state):0;
  return {id:station.id??station._id,name:station.name,working,status,stowed:status==="stowed",settingUp:status==="settingUp",setUp:status==="setUp",phasesLeft:left,readyIn:left===1?"1 phase":`${left} phases`,active:Boolean(state?.active)};
}
