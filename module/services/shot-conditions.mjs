// SPDX-License-Identifier: GPL-3.0-only
// The scene side of the shot conditions (Classic pp. 25, 28), shared by vehicle, hand and tripod weapons.
import {offGround} from "../rules/airborne.mjs";
import {firingSurfaceModifier,firstBlocking} from "../rules/shot-conditions.mjs";
import {roadConditions} from "../rules/conditions.mjs";
import {zoneContact} from "../rules/hazards.mjs";
import {personHeightFeet,vehicleHeightFeet} from "../rules/cloud-lines.mjs";
import {canShootOver} from "../rules/vehicle-heights.mjs";
import {lowestPoint} from "./climb-height.mjs";
import {activeRuleset} from "./ruleset.mjs";

// Refuses a shot whose line another vehicle or an on-foot participant blocks. `except` holds token ids that don't
// count (the targets of one sweep), `only` limits which counters do.
// Firing over a vehicle (Catalog From Hell p. 154; Sacha, 2026-12-25): with `turret` set, for a turret weapon on a
// vehicle, a vehicle in the line that is shorter than both the firing vehicle and the target does not block. The
// shot then takes -2 (SHOOT_OVER_MODIFIER): `over` in the result says so. Tops are each counter's saved elevation
// and any climb, plus its height. People on foot still block, and a ground square is never taller than what stands before it.
export function requireOpenLine({source,target=null,ray,range,state,poseOf,except=new Set(),only=()=>true,turret=false}) {
  const others=source.parent.tokens.contents.filter(other=>{
    if(other.id===source.id||other.id===target?.id||except.has(other.id))return false;
    const actor=other.actor,pedestrian=actor?.type==="driver"&&actor.system.onFoot!==false&&(state.participants??[]).includes(actor.uuid);
    return (actor?.type==="vehicle"||pedestrian)&&only(other);
  });
  const top=token=>lowestPoint(token)+(token.actor.type==="vehicle"?vehicleHeightFeet(token.actor):personHeightFeet());
  const clears=turret&&target&&source.actor?.type==="vehicle"?other=>other.actor.type==="vehicle"&&canShootOver({turret:true,firer:top(source),between:top(other),target:top(target)}):()=>false;
  const first=tokens=>firstBlocking({ray,range,source:poseOf(source),target:target?poseOf(target):null,counters:tokens.map(token=>({...poseOf(token),token,pedestrian:token.actor.type==="driver"}))});
  const blocking=first(others.filter(other=>!clears(other)));
  if(blocking)throw new Error(`${blocking.token.name??blocking.token.actor.name} blocks the firing line.`);
  return {over:Boolean(first(others.filter(clears)))};
}

// -1 when the vehicle a weapon is fired from is on oil or gravel (or bad road/off-road in Deluxe); nothing for one in the air.
export function firingSurface(vehicle,token,{state,tokenPose,roadZones}) {
  const ruleset=activeRuleset(state);
  const airborne=offGround(vehicle.system.turnState);
  const surface=roadConditions(vehicle.system.conditions).surface;
  const gravel=surface==="gravel",badRoad=surface==="offroad"||surface==="badRoad",shape=tokenPose(token);
  const oil=!airborne&&!gravel&&roadZones(token.parent,shape.scale,state,{token}).some(zone=>["oil","burningOil"].includes(zone.data.kind)&&zoneContact([shape.pose],shape.length,shape.width,zone));
  return firingSurfaceModifier({gravel,oil,badRoad,airborne,ruleset});
}
