// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), pp. 89-90. Each installed unit is one space. Combine
// the units fired together before choosing the radius or counting dice.
import {blastDiceCount,plastiqueBlastRadius} from "./personal-explosives.mjs";
import {mountLayout,counterLayout,longAim} from "./armor-locations.mjs";
import {sideToward} from "./explosion-blast.mjs";
import {obstacleRange} from "./terrain-scene.mjs";
import {bodyGap} from "./climbing.mjs";
import {FEET_PER_INCH} from "./jumping.mjs";
import {finite} from "./validation.mjs";
import {wallOpening} from "./wall-breaches.mjs";
import {breachedBuilding} from "./buildings.mjs";

export const BOMB_SOURCE={publication:"compendium-2e-1990",page:89};
export const rammingBomb=item=>item?.type==="component"&&["rammingBomb","radioBomb"].includes(item.system.kind)&&
  item.system.location!=="cargo"&&!item.system.dropped&&!item.system.onSidecar&&(item.system.quantity??1)===1;
export const liveBomb=item=>rammingBomb(item)&&!item.system.bombSpent&&item.system.durability.value>0;

export function bombGroup(items,ids) {
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw new Error("Select each ramming bomb once.");
  const units=ids.map(id=>items.find(i=>i.id===id));
  if(!units.every(liveBomb))throw new Error("Choose intact, unused ramming bombs installed on this vehicle.");
  const bp=units.length;
  return {units,bp,radius:plastiqueBlastRadius(bp),count:blastDiceCount(bp,0)};
}

export function bombRoll(bp,dice) {
  finite(bp,"Ramming bomb spaces",{min:1,integer:true});
  if(!Array.isArray(dice)||dice.length!==blastDiceCount(bp,0)||dice.some(d=>!Number.isInteger(d)||d<1||d>6))
    throw new Error("The ramming bomb needs a complete damage roll.");
  return distance=>{
    const band=dice.slice(0,blastDiceCount(bp,distance));
    return {amount:band.reduce((n,d)=>n+d,0),dice:band};
  };
}

export function bombFacing({pose,length,width},{body,bed},point) {
  const {long,truck}=mountLayout(body);
  return long||truck?longAim(pose,point,counterLayout(body,length,width,bed)).side:sideToward(pose,point);
}

export function bombWallHeightGap({feet,elevation},bounds,heightFeet) {
  if(!feet)return 0;
  const range=obstacleRange(bounds??{},heightFeet);
  return bodyGap(elevation+feet,0,range?.bottom??elevation,range?range.top-range.bottom:0)/FEET_PER_INCH;
}

// Walk the original outside edge in quarter-inch intervals. Existing gaps
// never shift the next test along the wall. Points and distances are inches.
export function bombWallCuts(sections,origin,radius,damage,scale,clear,verticalGap=0) {
  const cuts=[],seen=new Set();
  for(const {run,wallOutline,points,dp} of sections) {
    const [a,b]=wallOutline,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(!length)continue;
    const along=p=>((p.x-a.x)*dx+(p.y-a.y)*dy)/length;
    const offsets=points.map(along),start=Math.max(0,Math.min(...offsets),along(origin)-radius-0.125);
    const end=Math.min(length,Math.max(...offsets),along(origin)+radius+0.125);
    for(let i=Math.floor(start*4);i/4<end-1e-8;i++) {
      const key=run+"/"+i;
      const middle=(i/4+Math.min(length,(i+1)/4))/2;
      if(seen.has(key)||middle<start-1e-8||middle>end+1e-8)continue;
      const p={x:a.x+dx*middle/length,y:a.y+dy*middle/length};
      const distance=Math.hypot(p.x-origin.x,p.y-origin.y,verticalGap);
      if(distance>radius+1e-8||!clear(p,run)||damage(distance).amount<dp)continue;
      seen.add(key);
      cuts.push({...wallOpening(points,p,scale,{outline:wallOutline}),run});
    }
  }
  return cuts;
}

export function bombBuilding(terrain,cuts) {
  let next=terrain;
  for(const cut of cuts) {
    next=breachedBuilding(next,cut);
    if(next.kind==="rubble")break;
  }
  return next;
}
