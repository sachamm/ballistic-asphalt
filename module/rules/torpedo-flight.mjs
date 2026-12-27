// SPDX-License-Identifier: GPL-3.0-only
// Compendium pp. 78, 81 and Catalog from Hell pp. 25-26.
import {inArc,counterCorners,overlaps,normalizeAngle,targetBearing} from "./geometry.mjs";
import {TORPEDO_RULES as limits} from "./boats.mjs";
import {DECOY_RANGE,decoyStep} from "./torpedo-decoy.mjs";

const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
export function sonarTargets(round,boats) {
  const candidates=boats.filter(b=>b.audible&&b.actorUuid!==round.source&&
    distance(round,b.pose)<=limits.homingRange&&inArc({...round,rotation:round.bearing},b.pose,"front"));
  const locked=candidates.find(b=>b.id===round.target);
  if(locked)return [locked];
  // The Compendium breaks ties by size after distance. The Catalog goes straight to size.
  const nearest=Math.min(...candidates.map(b=>distance(round,b.pose)));
  const pool=round.compendium?candidates.filter(b=>distance(round,b.pose)<=nearest+1e-8):candidates;
  const area=b=>b.length*b.width;
  const largest=Math.max(...pool.map(area));
  return pool.filter(b=>area(b)===largest);
}

export function decoyEntry(round,decoy,stamp) {
  return round.homing&&decoy.dp>0&&stamp>=(round.straightUntil??0)&&round.decoyId!==decoy.id&&
    !round.nearDecoys?.includes(decoy.id)&&distance(round,decoy.pose)<=DECOY_RANGE;
}
export function trackDecoy(round,decoy,stamp,die) {
  const {pose,...next}=decoyStep({...round,pose:{x:round.x,y:round.y}},decoy,stamp,die);
  return next;
}

export function wireTurn(round,bearing) {
  const delta=normalizeAngle(bearing-round.bearing+180)-180;
  return normalizeAngle(round.bearing+Math.min(15,Math.max(-15,delta)));
}
export function wireCrossings(origin,round,boats) {
  const length=distance(origin,round);
  if(!length)return [];
  const wire=counterCorners({x:(origin.x+round.x)/2,y:(origin.y+round.y)/2,
    rotation:targetBearing({...origin,rotation:0},round)},length,1e-7);
  return boats.filter(b=>b.actorUuid!==round.source&&(b.foils||b.draft>0.25)&&
    overlaps(wire,counterCorners(b.pose,b.length,b.width)));
}

// Sweep the whole missile rectangle. Intersect entry/exit intervals on both
// counters' axes so a fast pass cannot jump a narrow or rotated counter.
function contactTime(start,end,b) {
  const fuse=start.proximity?0.25:0;
  const a=counterCorners({...start,rotation:end.bearing},0.5,0.25);
  const target=counterCorners(b.pose,b.length,b.width);
  let first=0,last=1;
  for(const angle of [end.bearing,b.pose.rotation]) {
    for(const deg of [angle,angle+90]) {
      const r=deg*Math.PI/180;
      const project=p=>Math.cos(r)*p.x+Math.sin(r)*p.y;
      const speed=project(end)-project(start);
      const low=Math.min(...target.map(project))-Math.max(...a.map(project))-fuse;
      const high=Math.max(...target.map(project))-Math.min(...a.map(project))+fuse;
      if(Math.abs(speed)<1e-9) {
        if(low>1e-9||high< -1e-9)return Infinity;
      } else {
        first=Math.max(first,Math.min(low/speed,high/speed));
        last=Math.min(last,Math.max(low/speed,high/speed));
        if(first>last+1e-9)return Infinity;
      }
    }
  }
  return first;
}
export function firstContact(start,end,targets) {
  let time=Infinity,hit=null;
  for(const b of targets) {
    if(b.actorUuid===start.source||b.hover&&!start.proximity||b.foils&&!start.proximity)continue;
    if(!b.drawing&&Number.isFinite(b.draft)&&start.depth>b.draft+(start.proximity?0.25:0))continue;
    const t=contactTime(start,end,b);
    if(t<time){time=t;hit=b;}
  }
  return hit;
}
export const torpedoDamage=(round,total)=>round.proximity?Math.ceil(total/2):total;
