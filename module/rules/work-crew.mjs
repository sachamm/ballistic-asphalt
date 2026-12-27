// SPDX-License-Identifier: GPL-3.0-only
// How many mechanics may work on one thing. Classic (2014) p. 41, in our words: a vehicle may have any number of
// mechanics, each making their own roll, but no more than three of them work on the same item at the same time.
//
// The system keeps no campaign clock, so "at the same time" is read from the vehicle's service log. Work on an item is
// counted in working hours: an hour opens with the first job on the item, each mechanic can put at most 60 minutes into
// it (two half-hour jobs at Mechanic +3, p. 41), and it takes at most three different mechanics. A mechanic in the
// hour's crew whose next job would not fit opens the next hour alone. Ticking "new hour" opens it for anyone, for
// example when a fourth mechanic takes over the next day. Pure helpers only.
import {finite} from "./validation.mjs";

export const MECHANICS_PER_ITEM=3;
export const WORK_HOUR_MINUTES=60;
export const CREW_FULL="Three mechanics have already worked on this item in the current hour, and no more than three may work on one item at once. Tick “New hour of work” to start the next hour.";

// What a service target is work on: a wheel guard's or another part's armor counts as that part, and both layers of an
// armor facing count as the facing.
export function workItemKey(target) {
  const parts=String(target??"").split(":");
  if(["guard","part"].includes(parts[0])&&parts[1])return parts[1];
  if(["armor","sidecar","bedBox"].includes(parts[0])&&parts[1])return `${parts[0]}:${parts[1]}`;
  return parts.join(":");
}

// Stored armor going back on is work on its facing, like taking it off or mending it there. Any other stored part is an
// item of its own. `target` is a service target ("stock:<inventory id>"), `service` the vehicle's service record.
export function stockWorkTarget(service,target) {
  const entry=(service?.salvaged??[]).find((part,index)=>`stock:${part.inventoryId??`legacy-${index}`}`===target),armor=entry?.storedArmor;
  return armor?.facing?`${!armor.section||armor.section==="body"?"armor":armor.section}:${armor.facing}`:target;
}

// The item's current working hour, from the log: a map of mechanic id to the minutes already put in.
export function currentCrew(log,item) {
  const crew=new Map(),entries=Array.isArray(log)?log:[];
  for(let index=entries.length-1;index>=0;index--) {
    const entry=entries[index];
    if(entry?.workItem!==item||!entry.mechanicId)continue;
    crew.set(entry.mechanicId,(crew.get(entry.mechanicId)??0)+(Number(entry.minutes)||0));
    if(entry.workHour===true)break;
  }
  return crew;
}

// The fields a job's log entry carries for the next check, or a refusal for a fourth mechanic: {workItem} for work in
// the current hour, {workItem, workHour:true} for a job that opens an hour.
export function mechanicWork(log,{target,mechanicId,minutes,newHour=false}) {
  finite(minutes,"Job time",{min:0});
  const workItem=workItemKey(target);
  // A job that names no item is refused by its own checks.
  if(!workItem)return {};
  const crew=currentCrew(log,workItem),mine=crew.get(mechanicId);
  if(newHour||!crew.size||(mine!==undefined&&mine+minutes>WORK_HOUR_MINUTES))return {workItem,workHour:true};
  if(mine===undefined&&crew.size>=MECHANICS_PER_ITEM)throw new Error(CREW_FULL);
  return {workItem};
}
