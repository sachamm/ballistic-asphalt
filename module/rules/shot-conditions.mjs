// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 25, 27-28: what the weather, the ground under the firer and the counters between do to a shot.
import {choice,finite} from "./validation.mjs";
import {counterCorners,rayIntersection} from "./geometry.mjs";
import {pointInPolygon} from "./terrain.mjs";

// What the GM sets for the encounter; separate from each vehicle's road conditions, which change its handling.
export const FIRING_WEATHER={clear:"Clear",rain:"Rain (-2)",heavyRain:"Heavy rain or fog (-3)"};
const WEATHER_MODIFIER={clear:0,rain:-2,heavyRain:-3};
export const firingWeather=value=>choice(value??"clear",Object.keys(FIRING_WEATHER),"weather for firing");

// The page gives heavy rain, fog and night one entry, so bad sight counts once: the worse of the two applies.
export const sightInWeather=(night,weather)=>Math.min(finite(night,"Night modifier"),WEATHER_MODIFIER[firingWeather(weather)]);

export const FIRING_SURFACE_MODIFIER=-1;
export const firingSurfaceModifier=({gravel=false,oil=false,airborne=false}={})=>!airborne&&(gravel||oil)?FIRING_SURFACE_MODIFIER:0;

// The first counter between the firer and the target, or null. `counters` hold {pose,length,width,pedestrian}; `range`
// is where the line ends. A pedestrian's counter can overlap another: one within the firing counter, or no nearer than the target's edge, stands beside the line's end and blocks nothing.
export function firstBlocking({ray,range,counters,source=null,target=null}) {
  const edge=shape=>rayIntersection(ray,counterCorners(shape.pose,shape.length,shape.width));
  const beside=shape=>pointInPolygon(ray,counterCorners(shape.pose,shape.length,shape.width));
  const leaves=source?edge(source):0,reaches=target?Math.min(range,edge(target)):range;
  for(const counter of counters) {
    const distance=edge(counter);
    if(counter.pedestrian?!beside(counter)&&distance>=(Number.isFinite(leaves)?leaves-1e-9:0)&&distance<reaches-1e-9:distance>0&&distance<range)return counter;
  }
  return null;
}
