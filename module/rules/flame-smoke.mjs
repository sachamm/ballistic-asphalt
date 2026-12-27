// SPDX-License-Identifier: GPL-3.0-only
// A flamethrower's smoke (Classic pp. 32, 56): every shot makes one standard smoke cloud, 1 inch by 1/2 inch, lying
// along the line of fire. Sacha's ruling of 2026-12-25 places it: it starts at the edge of the firing vehicle's
// counter and runs 1 inch toward the target.
import {smokeLine} from "./smoke-rockets.mjs";

export const makesFlameSmoke=data=>data?.kind==="flame"||data?.personalProfile==="portableFlamethrower";

// Where the cloud lies. `counter`: the firer's {pose:{x,y,rotation},length,width} in inches; `toward`: the point fired
// at; `muzzle`: the point on the counter's edge the weapon fires from, or its center for a turret. A target exactly on
// the point fired from gives no direction, so the cloud lies along `heading`, the line's own: straight ahead if not given.
export function flameSmoke(firer,toward,muzzle=null,heading=firer.pose.rotation) {
  const edge=muzzle&&Math.hypot(muzzle.x-firer.pose.x,muzzle.y-firer.pose.y)>1e-6;
  // From the edge itself the cloud starts at once; from the center, where the line leaves the counter.
  const counter=edge?{pose:{x:muzzle.x,y:muzzle.y,rotation:firer.pose.rotation},length:1e-9,width:1e-9}:firer;
  const {pose}=counter,angle=heading*Math.PI/180;
  const aimed=Math.hypot(toward.x-pose.x,toward.y-pose.y)>=1e-6?toward:{x:pose.x+Math.sin(angle),y:pose.y-Math.cos(angle)};
  const {bearing,counters}=smokeLine(counter,aimed,1);
  return {bearing,center:counters[0]};
}
