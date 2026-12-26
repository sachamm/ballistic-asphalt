// SPDX-License-Identifier: GPL-3.0-only
// The scene side of the shot conditions (Classic pp. 25, 28), shared by vehicle, hand and tripod weapons.
import {offGround} from "../rules/airborne.mjs";
import {firingSurfaceModifier,firstBlocking} from "../rules/shot-conditions.mjs";
import {roadConditions} from "../rules/conditions.mjs";
import {zoneContact} from "../rules/hazards.mjs";

// Refuses a shot whose line another vehicle or an on-foot participant blocks. `except` holds token ids that don't
// count (the targets of one sweep), `only` limits which counters do.
export function requireOpenLine({source,target=null,ray,range,state,poseOf,except=new Set(),only=()=>true}) {
  const others=source.parent.tokens.contents.filter(other=>{
    if(other.id===source.id||other.id===target?.id||except.has(other.id))return false;
    const actor=other.actor,pedestrian=actor?.type==="driver"&&actor.system.onFoot!==false&&(state.participants??[]).includes(actor.uuid);
    return (actor?.type==="vehicle"||pedestrian)&&only(other);
  });
  const blocking=firstBlocking({ray,range,source:poseOf(source),target:target?poseOf(target):null,counters:others.map(token=>({...poseOf(token),token,pedestrian:token.actor.type==="driver"}))});
  if(blocking)throw new Error(`${blocking.token.name??blocking.token.actor.name} blocks the firing line.`);
}

// -1 when the vehicle a weapon is fired from is on oil or gravel; nothing for one in the air.
export function firingSurface(vehicle,token,{state,tokenPose,roadZones}) {
  const airborne=offGround(vehicle.system.turnState);
  const gravel=roadConditions(vehicle.system.conditions).surface==="gravel",shape=tokenPose(token);
  const oil=!airborne&&!gravel&&roadZones(token.parent,shape.scale,state,{token}).some(zone=>["oil","burningOil"].includes(zone.data.kind)&&zoneContact([shape.pose],shape.length,shape.width,zone));
  return firingSurfaceModifier({gravel,oil,airborne});
}
