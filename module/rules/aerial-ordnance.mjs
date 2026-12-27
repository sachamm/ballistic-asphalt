// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition, pp. 36, 38, 72-73, 76-77 and 82.
import {AIRCRAFT_WEAPONS,HELICOPTER_PRESETS,isHelicopterBody} from "./helicopters.mjs";
import {backSectionStart,counterLayout,isTruckBody,longCounterOffset,mountLayout} from "./armor-locations.mjs";
import {counterPoint} from "./geometry.mjs";
import {finite} from "./validation.mjs";
import {grenadeLanding} from "./grenades.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_BOMB_SPEC,DELUXE_TARGET_MODIFIERS,deluxeBombScatter,deluxeBombScatterBand} from "./deluxe/combat.mjs";

export const isBomb=data=>["bomb","clusterBomb"].includes(data.kind);
export const samThreshold=airborne=>airborne?AIRCRAFT_WEAPONS.sam.toHitAir:AIRCRAFT_WEAPONS.sam.toHitGround;
export const bombGroundModifier=({ruleset=CLASSIC_RULESET}={})=>isDeluxeRuleset(ruleset)?DELUXE_TARGET_MODIFIERS.ground:4;
export function bombScatterBand(altitude,{ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeBombScatterBand(altitude);
  return null;
}
export function bombScatter({altitude,diceRoll,directionDie,sideDie=null,side=null,ruleset=CLASSIC_RULESET}={}) {
  if(isDeluxeRuleset(ruleset))return deluxeBombScatter({altitude,diceRoll,directionDie,sideDie,side});
  return null;
}
export const BOMB_RACK=HELICOPTER_PRESETS.bombRack;
const active=items=>items.map(i=>i.system??i).filter(d=>d.location!=="cargo");
export function bombLoad(body,items) {
  const fitted=active(items),racks=fitted.filter(d=>d.kind==="bombRack");
  const capacity=racks.reduce((n,d)=>n+(d.quantity??1),0);
  const bombs=fitted.filter(isBomb),errors=[];
  // The table at the foot of p. 82 gives the one-seat model a single slot.
  const limit={heliOneMan:1,heliSmall:2,heliStandard:3,heliTransport:4}[body]??0;
  if(capacity>limit)errors.push("This body cannot carry that much bomb rack capacity.");
  if(capacity&&fitted.some(d=>d.kind==="turret"||d.mount==="turret"))errors.push("Remove the bottom turret before fitting a bomb rack.");
  if(capacity&&bombs.reduce((n,d)=>n+(d.quantity??1),0)>capacity)errors.push("The external rack has too few spaces for these bombs.");
  if(fitted.some(d=>d.kind==="bombBay")&&!isHelicopterBody(body))errors.push("A bomb bay requires a helicopter.");
  if(bombs.some(d=>d.automatic))errors.push("Release bombs by hand over a target.");
  if(bombs.some(d=>d.mount!=="underbody"||d.wingSide||d.onSidecar))errors.push("Fit bombs underneath the aircraft.");
  return {capacity,errors};
}
export function bombRelease(system,items) {
  const {design,turnState}=system,h=turnState?.heli;
  if(!(isHelicopterBody(design.body)||design.grasshopper)||!h?.airborne||!(h.altitude>0))
    throw new Error("A bomb requires an aircraft in flight.");
  const {capacity,errors}=bombLoad(design.body,items);
  if(errors.length)throw new Error(errors[0]);
  const fittings=active(items);
  if(capacity) {
    const working=fittings.filter(d=>d.kind==="bombRack"&&d.durability?.value>0).reduce((n,d)=>n+(d.quantity??1),0);
    const loaded=fittings.filter(d=>isBomb(d)&&d.ammunition?.value>0).reduce((n,d)=>n+(d.quantity??1),0);
    if(working<loaded)throw new Error("Repair the external bomb rack.");
  } else if(fittings.some(d=>d.kind==="bombBay")&&
    (h.bombBayState!=="open"||!fittings.some(d=>d.kind==="bombBay"&&d.durability?.value>0)))
    throw new Error("Open the working bomb bay before dropping an internal bomb.");
  return finite(h.altitude,"Release altitude",{min:0});
}
export function bombImpact(origin,altitude,offset,{ruleset=CLASSIC_RULESET}={}) {
  if(!offset)return {x:origin.x,y:origin.y};
  if(isDeluxeRuleset(ruleset)) {
    const vector=offset.offset??offset;
    const along=finite(vector.along??0,"Bomb scatter along");
    const across=finite(vector.across??0,"Bomb scatter across");
    return counterPoint(origin,along,across);
  }
  // For a vertical drop, use the aircraft's heading for left/right and
  // the altitude for the short-range scatter limits, even at zero map range.
  return grenadeLanding(counterPoint(origin,-altitude),origin,offset);
}
export function bombDistance(point,{pose,width,length}) {
  const r=pose.rotation*Math.PI/180,dx=point.x-pose.x,dy=point.y-pose.y;
  return Math.hypot(Math.max(0,Math.abs(dx*Math.cos(r)+dy*Math.sin(r))-width/2),
    Math.max(0,Math.abs(dx*Math.sin(r)-dy*Math.cos(r))-length/2));
}
function roofAt(point,{body,bed,length,width,pose}) {
  if(!mountLayout(body).long||isTruckBody(body)&&!bed)return "top";
  const join=backSectionStart(counterLayout(body,length,width,bed));
  return longCounterOffset(pose,point).forward<join-1e-8?"topBack":"top";
}
export function bombEffects(kind,point,targets,aimed,{ruleset=CLASSIC_RULESET}={}) {
  const spec=AIRCRAFT_WEAPONS[kind];
  const distances=targets.map(t=>({...t,distance:bombDistance(point,t)}));
  if(isDeluxeRuleset(ruleset)&&kind==="bomb") {
    const direct=distances.find(t=>t.id===aimed&&t.distance<1e-8)??distances.find(t=>t.distance<1e-8);
    const hits=[];
    const seen=new Set();
    if(direct) {
      if(direct.actor)seen.add(direct.actor);
      hits.push({...direct,side:roofAt(point,direct),formula:DELUXE_BOMB_SPEC.damage,direct:true});
    }
    for(const t of distances.sort((a,b)=>a.distance-b.distance)) {
      if(t===direct)continue;
      if(t.actor&&seen.has(t.actor))continue;
      if(t.distance<=DELUXE_BOMB_SPEC.burstRadius+1e-8) {
        if(t.actor)seen.add(t.actor);
        hits.push({...t,formula:DELUXE_BOMB_SPEC.damage});
      }
    }
    return hits;
  }
  const direct=distances.find(t=>t.id===aimed&&t.distance<1e-8)??distances.find(t=>t.distance<1e-8);
  const hits=direct?[{...direct,side:roofAt(point,direct),formula:spec.damage,direct:true}]:[];
  if(kind!=="clusterBomb")return hits;
  // Keep the nearest token for each actor so an outer hit cannot mask an inner one.
  const seen=new Set();
  for(const t of distances.sort((a,b)=>a.distance-b.distance)) {
    if(t.actor&&seen.has(t.actor))continue;
    seen.add(t.actor);
    if(t.distance<=spec.burstRadius)hits.push({...t,formula:spec.burstDamage});
    else if(t.pedestrian&&t.distance<=spec.outerRadius)hits.push({...t,formula:spec.outerDamage});
  }
  return hits;
}
