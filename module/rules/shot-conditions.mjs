// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 25, 27-28: what the weather, the ground under the firer and the counters between do to a shot.
import {choice,finite} from "./validation.mjs";
import {counterCorners,rayIntersection} from "./geometry.mjs";
import {pointInPolygon} from "./terrain.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_WEATHER_MODIFIERS,deluxeFiringSurfaceModifier,deluxeSightInWeather} from "./deluxe/combat.mjs";

// What the GM sets for the encounter; separate from each vehicle's road conditions, which change its handling.
export const FIRING_WEATHER={clear:"Clear",rain:"Rain (-2)",heavyRain:"Heavy rain or fog (-3)"};
const WEATHER_MODIFIER={clear:0,rain:-2,heavyRain:-3};
export const firingWeather=(value,{ruleset=CLASSIC_RULESET}={})=>choice(value??"clear",Object.keys(isDeluxeRuleset(ruleset)?DELUXE_WEATHER_MODIFIERS:FIRING_WEATHER),"weather for firing");

// Classic gives heavy rain, fog and night one entry, so bad sight counts once: the worse of the two applies.
// In Original (Deluxe 1985), night and weather penalties stack.
export const sightInWeather=(night,weather,{ruleset=CLASSIC_RULESET}={})=>isDeluxeRuleset(ruleset)
  ?deluxeSightInWeather(night,firingWeather(weather,{ruleset}))
  :Math.min(finite(night,"Night modifier"),WEATHER_MODIFIER[firingWeather(weather)]);

export const FIRING_SURFACE_MODIFIER=-1;
export const firingSurfaceModifier=({gravel=false,oil=false,badRoad=false,offRoad=false,airborne=false,ruleset=CLASSIC_RULESET}={})=>isDeluxeRuleset(ruleset)
  ?deluxeFiringSurfaceModifier({oil,gravel,badRoad:Boolean(badRoad||offRoad),airborne})
  :!airborne&&(gravel||oil)?FIRING_SURFACE_MODIFIER:0;

const HAIR=1e-6;
// The first counter between the firer and the target, or null. `counters` hold {pose,length,width,pedestrian}; `range`
// is where the line ends. A pedestrian's counter can overlap another: one within the firing counter, or no nearer than the target's edge, stands beside the line's end and blocks nothing.
export function firstBlocking({ray,range,counters,source=null,target=null}) {
  // The line can start on the firing counter's edge, where another counter touches it. A hair ahead tells a vehicle the
  // line goes into from one it leaves; a hair behind tells a person touching that edge from one standing within it.
  const angle=ray.rotation*Math.PI/180,shifted=by=>({...ray,x:ray.x+Math.sin(angle)*by,y:ray.y-Math.cos(angle)*by}),ahead=shifted(HAIR),behind=shifted(-HAIR);
  const corners=shape=>counterCorners(shape.pose,shape.length,shape.width);
  const edge=shape=>rayIntersection(behind,corners(shape))-HAIR,beside=shape=>pointInPolygon(behind,corners(shape));
  const leaves=source?edge(source):0,reaches=target?Math.min(range,edge(target)):range;
  for(const counter of counters) {
    if(counter.pedestrian) {
      const distance=edge(counter);
      if(!beside(counter)&&distance>=(Number.isFinite(leaves)?leaves-1e-9:0)&&distance<reaches-1e-9)return counter;
    } else if(pointInPolygon(ahead,corners(counter))?range>HAIR+1e-9:rayIntersection(ahead,corners(counter))+HAIR<range-1e-9)return counter;
  }
  return null;
}
