// SPDX-License-Identifier: GPL-3.0-only
import {occupiesTurretPosition} from "./turrets.mjs";
// Satellite station (Compendium 1990, p. 90; issue #27): a dish stowed under the roof that takes two turns to set
// up. Stowed, it is behind the top armor like any other part. Set up, it is a target of its own at -2 with its own
// damage point. It cannot share the roof with a turret, a rocket platform, a car-top carrier or a pod on top.
// Pure helpers only.
import {finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const STATION_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const STATION_KIND="earthStation";
// To hit the station while it is set up.
export const STATION_AIM_MODIFIER=-2;
// Two turns (10 phases in Classic, 20 in Deluxe).
export const STATION_SETUP_PHASES=10;
export const stationSetupPhases=({ruleset=CLASSIC_RULESET}={})=>2*phasesPerTurn(ruleset);

const data=item=>item.system??item;
export const isStation=item=>data(item).kind===STATION_KIND;
// A station installed on the vehicle itself; one packed as cargo is only a spare part.
export const fittedStations=items=>items.filter(item=>isStation(item)&&data(item).location!=="cargo"&&!data(item).onSidecar);
export const workingStation=items=>fittedStations(items).find(item=>(data(item).durability?.value??0)>0)??null;

// Where the station's set-up stands in this encounter: "stowed", "settingUp" or "setUp". A record left from
// another encounter counts for nothing: between encounters the station is stowed.
export function stationStatus(item,state,{ruleset=CLASSIC_RULESET}={}) {
  const record=data(item).stationSetUp;
  if(!state?.active||!record?.encounter||record.encounter!==state.id||!Number.isSafeInteger(record.at))return "stowed";
  return stampFor(state,ruleset)>=record.at?"setUp":"settingUp";
}
// The phases left before a station being set up is ready; 0 when it is ready or stowed.
export const stationPhasesLeft=(item,state,options)=>stationStatus(item,state,options)==="settingUp"?data(item).stationSetUp.at-stampFor(state,options?.ruleset):0;
// The record that starts the set-up now.
export function stationSetUpRecord(state,{ruleset=CLASSIC_RULESET}={}) {
  return {encounter:state.id,at:stampFor(state,ruleset)+2*phasesPerTurn(ruleset)};
}

// What is wrong with a design's station; an empty list when nothing is.
export function stationErrors(items) {
  const stations=items.filter(item=>isStation(item)&&data(item).location!=="cargo"),errors=[];
  if(!stations.length)return errors;
  if(stations.length>1)errors.push("Install only one earth station.");
  if(stations.some(item=>(data(item).quantity??1)!==1))errors.push("Record an earth station as a single item.");
  if(stations.some(item=>data(item).onSidecar))errors.push("An earth station goes under a vehicle's roof, not on a sidecar.");
  const installed=kind=>items.some(item=>data(item).kind===kind&&data(item).location!=="cargo");
  if(items.some(occupiesTurretPosition))errors.push("A vehicle with a turret or rocket platform cannot carry an earth station.");
  if(installed("carTopCarrier"))errors.push("A vehicle with a car-top carrier cannot carry an earth station.");
  if(items.some(item=>data(item).kind==="weaponPod"&&data(item).mount==="top"&&data(item).location!=="cargo"))errors.push("A vehicle with a weapon pod on top cannot carry an earth station.");
  return errors;
}

// Damage to the station set up: its own DP takes it and nothing passes on to the vehicle.
export function stationDamage({durability,amount}) {
  finite(durability,"Earth station DP",{min:0,integer:true});
  finite(amount,"Earth station damage",{min:0,integer:true});
  const value=Math.max(0,durability-amount);
  return {value,absorbed:durability-value,excess:Math.max(0,amount-durability),destroyed:durability>0&&value===0};
}

// The sheet's panel; null when the vehicle has no station installed.
export function stationPanel(items,state,options) {
  const station=workingStation(items)??fittedStations(items)[0]??null;
  if(!station)return null;
  const working=(data(station).durability?.value??0)>0,status=working?stationStatus(station,state,options):"stowed";
  const left=working?stationPhasesLeft(station,state,options):0;
  return {id:station.id??station._id,name:station.name,working,status,stowed:status==="stowed",settingUp:status==="settingUp",setUp:status==="setUp",phasesLeft:left,readyIn:left===1?"1 phase":`${left} phases`};
}
