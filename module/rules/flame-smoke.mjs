// SPDX-License-Identifier: GPL-3.0-only
// A flamethrower's smoke (Classic pp. 32, 56): every shot makes one standard smoke cloud, 1 inch by 1/2 inch, lying
// along the line of fire. Sacha's ruling of 2026-12-25 places it: it starts at the edge of the firing vehicle's
// counter and runs 1 inch toward the target.
import {smokeLine} from "./smoke-rockets.mjs";

export const makesFlameSmoke=data=>data?.kind==="flame";

// Where the cloud lies. `counter`: the firer's {pose:{x,y,rotation},length,width} in inches; `toward`: the point fired
// at. A target exactly on the firer's center gives no direction, so the cloud lies straight ahead.
export function flameSmoke(counter,toward) {
  const {pose}=counter,angle=pose.rotation*Math.PI/180;
  const aimed=Math.hypot(toward.x-pose.x,toward.y-pose.y)>=1e-6?toward:{x:pose.x+Math.sin(angle),y:pose.y-Math.cos(angle)};
  const {bearing,counters}=smokeLine(counter,aimed,1);
  return {bearing,center:counters[0]};
}
