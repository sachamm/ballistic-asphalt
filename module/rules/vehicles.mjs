// SPDX-License-Identifier: GPL-3.0-only
import {inArc} from "./geometry.mjs";
import {characterSkill} from "./characters.mjs";
import {finite} from "./validation.mjs";
import {sidecarArc} from "./cycles-trikes.mjs";

export const vehicleFamily=body=>body.startsWith("cycle")?"cycle":body.startsWith("trike")?"trike":"car";
export function counterSize(body,gridDistance=15) {
  finite(gridDistance,"Scene grid distance",{min:Number.EPSILON});
  return {width:7.5/gridDistance,height:(vehicleFamily(body)==="cycle"?7.5:15)/gridDistance};
}
export function drivingAbility(design,person) {
  const family=vehicleFamily(design.body);
  const key=family==="cycle"||(family==="trike"&&!design.reversed)?"cyclist":"driving";
  const level=characterSkill(person,key);
  return {key,skill:Math.max(0,level)-(person.health.value===2?2:0),penalty:level<0?(key==="cyclist"?3:2):0};
}
export function vehicleArc(source,target,mount,body,{onSidecar=false,sidecarSide="right"}={}) {
  if(onSidecar)return sidecarArc(source,target,mount,sidecarSide);
  const family=vehicleFamily(body);
  if(family==="cycle"&&!["front","rear"].includes(mount))return false;
  return inArc(source,target,mount)||(family==="trike"&&["left","right"].includes(mount)&&inArc(source,target,"front"));
}
export function wheelPositions(design,wheels) {
  if(wheels===2)return ["front","rear"];
  if(wheels===3)return design.reversed?["front-left","front-right","rear"]:["front","rear-left","rear-right"];
  return ["front-left","front-right","rear-left","rear-right",...(wheels===6?["rear-left","rear-right"]:[])];
}
