// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 24: a vehicle in water deeper than its depth limit drowns out and
// stops working until it has dried out, 1d6 hours. Sacha, 2026-12-23: this is
// a state on the power unit, not damage. While drowned the unit gives no power
// (every check that asks for a working unit refuses it). The 1d6 hours are
// rolled when the vehicle leaves the deep water, and the unit dries out when
// the world clock reaches the saved time, or when the GM clears it.
//
// The saved record (`system.drowned` on the power unit):
//   {wet:true, stamp}                 in the deep water, not yet drying
//   {wet:false, hours, dryAt, stamp}  out of it; dry at world time `dryAt`
//   {wet:false, dryAt:null}           dry (or no record at all)
// `stamp` names the step that wrote it, so a retried step can tell its own write.
import {finite} from "./validation.mjs";

export const DRY=Object.freeze({wet:false,hours:0,dryAt:null,stamp:""});

// The drowned state of a power unit's data, or null when it is dry.
export function drownedState(data) {
  const record=data?.drowned;
  if(!record||typeof record!=="object")return null;
  if(record.wet===true)return {wet:true,stamp:String(record.stamp??"")};
  if(typeof record.dryAt==="number"&&Number.isFinite(record.dryAt))return {wet:false,hours:record.hours,dryAt:record.dryAt,stamp:String(record.stamp??"")};
  return null;
}

// A drowned power unit (only power units drown).
export const plantDrowned=item=>item?.system?.kind==="plant"&&drownedState(item.system)!==null;

// Going into (or back into) deep water: wet again, any drying time discarded.
export const drownedRecord=stamp=>({wet:true,hours:0,dryAt:null,stamp:String(stamp)});

// Leaving the deep water: dry after `hours` (the 1d6 roll) from `worldTime`.
export function dryingRecord({worldTime,hours,secondsPerHour=3600,stamp}) {
  finite(worldTime,"World time");
  finite(hours,"Drying hours",{min:1,max:6,integer:true});
  finite(secondsPerHour,"Seconds per hour",{min:1});
  return {wet:false,hours,dryAt:worldTime+hours*secondsPerHour,stamp:String(stamp)};
}

// Whether a drying power unit has dried out by `worldTime`.
export function dryingDue(data,worldTime) {
  const state=drownedState(data);
  return Boolean(state&&!state.wet&&typeof worldTime==="number"&&worldTime>=state.dryAt);
}

// What the record sheet shows for a power unit's drowned state ("" when dry).
export function drownedText(data,worldTime,secondsPerHour=3600) {
  const state=drownedState(data);
  if(!state)return "";
  if(state.wet)return "drowned (in deep water; it starts drying out when the vehicle leaves)";
  if(typeof worldTime!=="number"||!Number.isFinite(worldTime))return `drowned (drying out for ${state.hours} h)`;
  const left=Math.max(0,state.dryAt-worldTime)/secondsPerHour;
  return `drowned (drying out: ${state.hours} h rolled, ${Math.round(left*10)/10} h left on the world clock)`;
}
