// SPDX-License-Identifier: GPL-3.0-only
// Beacon mines (Compendium, second edition, 1990, p. 80; issue #27): mines that harm nothing and draw radar-guided
// and laser-guided weapons onto themselves. Pure helpers only.
import {fieldLoad,zoneDistance} from "./hazards.mjs";
import {die,finite} from "./validation.mjs";

export const BEACON_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:80});
// A guided weapon that passes within this many inches of the counter may be drawn off.
export const BEACON_REACH=3;
// It is drawn off on this roll of one die or less (2 in 6).
export const BEACON_DIVERT_ROLL=2;
// Hits adding up to this many points disperse the counter.
export const BEACON_DISPERSAL=5;
export const isBeaconField=data=>data?.kind==="mine"&&fieldLoad("mine",data.load)==="beacon";
export const beaconDiverts=roll=>die(roll)<=BEACON_DIVERT_ROLL;
// How near the straight flight from `from` to `to` comes to a counter ({pose, length, width}), and how far along the
// flight (0 to 1) that is. Sampled every 1/32 inch; BEACON_SAMPLING covers what a sample can miss at the edge of reach.
export const BEACON_SAMPLING=1e-4;
export function beaconApproach(from,to,zone) {
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)*32));let best={distance:Infinity,along:0};
  for(let i=0;i<=steps;i++){const along=i/steps,distance=zoneDistance({x:from.x+(to.x-from.x)*along,y:from.y+(to.y-from.y)*along},zone);if(distance<best.distance-1e-12)best={distance,along};}
  return best;
}
// The counters among `zones` that the flight passes within reach of, the first one reached first.
export function beaconsPassed(from,to,zones) {
  return zones.map(zone=>({zone,...beaconApproach(from,to,zone)})).filter(entry=>entry.distance<=BEACON_REACH+BEACON_SAMPLING).sort((a,b)=>a.along-b.along).map(entry=>entry.zone);
}
// Adds hits ({key, amount}) to the damage each field has taken ({key: points}); `dispersed` lists the fields these
// hits brought to the dispersal total.
export function beaconTally(prior={},hits=[]) {
  const totals={...(prior??{})},dispersed=[];
  for(const hit of hits) {
    const before=totals[hit.key]??0;totals[hit.key]=before+finite(hit.amount,"Beacon damage",{min:0});
    if(before<BEACON_DISPERSAL&&totals[hit.key]>=BEACON_DISPERSAL)dispersed.push(hit.key);
  }
  return {totals,dispersed};
}
