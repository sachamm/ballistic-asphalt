// SPDX-License-Identifier: GPL-3.0-only
// 2036 Update pp. 14–15. Distance belongs to the physical round in its
// feed. Missing entries, including freshly purchased rounds, mean 3 inches.
import {finite} from "./validation.mjs";
import {feedRounds,catalogueKey,roundWeapon} from "./mixed-loads.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {magazineFeeds,ammunitionSupply} from "./ammunition.mjs";
import {requireAllowedSource} from "./publications.mjs";

const distance=n=>finite(n,"Burst distance",{min:1,max:10});
const distanceAt=(feed,index)=>distance(feed.burstRanges?.[index]??3);
export function distanceRows(weapon) {
  const data=weapon.system;
  if(weapon.type!=="weapon"||data.personal||data.location==="cargo"||(data.quantity??1)!==1||
    !["launcher","microLauncher"].includes(roundWeapon(catalogueKey(data))))return [];
  return magazineFeeds(data).flatMap((feed,i)=>{
    const rounds=feedRounds(data,feed)??Array(feed.ammunition.value).fill(catalogueKey(data));
    return rounds.flatMap((key,index)=>{
      const kind=PRESETS[key]?.system.burstCloud;
      return kind?[{id:weapon.id??weapon._id,name:weapon.name,feed:feed.id,feedName:i?"spare "+i:"main",index,position:index+1,kind,range:distanceAt(feed,index)}]:[];
    });
  });
}

export function distancePlan(weapon,{feed,index,range},publications) {
  const row=weapon&&distanceRows(weapon).find(entry=>entry.feed===feed&&entry.index===index);
  if(!row)throw new Error("Choose a loaded distance rocket.");
  requireAllowedSource("Distance rocket",{publication:"catalog-2036-1986",page:row.kind==="smoke"?14:15},publications);
  if(row.range===distance(range))throw new Error("That rocket already has this burst distance.");
  const data=weapon.system,selected=magazineFeeds(data).find(entry=>entry.id===feed);
  const burstRanges=Array.from({length:selected.ammunition.value},(_,i)=>i===index?range:distanceAt(selected,i));
  const system=feed?{magazines:data.magazines.map(entry=>entry.id===feed?{...entry,burstRanges}:entry)}:{burstRanges};
  return {label:`${row.name} · ${row.feedName} round ${index+1} · ${row.kind} at ${range} inches`,
    patches:[{_id:row.id,system}],base:0,surcharge:0,total:0,difficulty:"easy"};
}

export function burstCloud(counter,point,weapon,{shared=false}={}) {
  const {pose}=counter,dx=point.x-pose.x,dy=point.y-pose.y,length=Math.hypot(dx,dy);
  if(length<1e-6)throw new Error("Choose a direction away from the firing vehicle.");
  const range=shared?3:distanceAt(ammunitionSupply(weapon),0);
  const micro=roundWeapon(catalogueKey(weapon))==="microLauncher";
  // The long dimension of a micro cloud runs across the nearest grid axis.
  return {range,width:micro?0.5:1,bearing:micro&&Math.abs(dy)>=Math.abs(dx)?90:0,
    counters:[{x:pose.x+dx*range/length,y:pose.y+dy*range/length}]};
}
