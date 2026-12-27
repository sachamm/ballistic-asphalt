// SPDX-License-Identifier: GPL-3.0-only
// How high a climber is, for what reaches them (Sacha, 2026-12-25; issue #15): their lowest point and the 5 ft above it
// decide collisions, range, blasts, fire and smoke. See docs/rules-sources.md, "A climber's height". Everything here
// changes only what involves someone up a climb: for anyone else each distance and reach is what it was.
import {bodiesMeet,bodyGap,climbHeight} from "../rules/climbing.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {CLOUD_DEPTH_FT,fieldFloors,personHeightFeet} from "../rules/cloud-lines.mjs";
import {tumbleOf,turnedHeightFeet} from "../rules/vehicle-heights.mjs";
import {FEET_PER_INCH} from "../rules/jumping.mjs";
import {counterElevation,sceneLevelFloors} from "./cloud-lines.mjs";
import {levelOf} from "./evening-out.mjs";
import {readTokenGeometry} from "./token-position.mjs";

const encounterNow=()=>game.settings.get("ballistic-asphalt","encounter");
/** Feet from the ground under this counter to the lowest point of the climber it shows; 0 for anyone else. */
export function climbedFeet(token) {
  const system=token?.actor?.type==="driver"?token.actor.system:null;
  if(!system?.pedestrian?.climb||system.onFoot===false)return 0;
  return climbHeight(system.pedestrian,encounterNow());
}
/** Feet from the ground under an airborne helicopter/grasshopper counter to its persisted altitude; 0 otherwise. */
export function flightFeet(token) {
  const heli=token?.actor?.type==="vehicle"?token.actor.system?.turnState?.heli:null;
  return heli?.airborne?Math.max(0,Number(heli.altitude??0))*FEET_PER_INCH:0;
}
/** The lowest point of what a counter shows, in feet: its saved elevation, any climb, and any powered-flight altitude. */
export const lowestPoint=token=>counterElevation(token)+climbedFeet(token)+flightFeet(token);
/**
 * How high a vehicle's counter stands: its body's height, or its width or length while a vault or roll has it on its side
 * or on end (Sacha, 2026-12-25; #37). `turn`: how it is turned, or as it is now.
 */
export function vehicleBodyHeight(token,turn=tumbleOf(token.actor?.system?.turnState)) {
  const {width,height,gridDistance}=readTokenGeometry(token);
  return turnedHeightFeet({body:token.actor?.system?.design?.body,lengthFeet:height*gridDistance,widthFeet:width*gridDistance,...turn});
}
/** How tall what a counter shows is, in feet, with the side that is up for a vehicle. */
export const bodyHeight=token=>token?.actor?.type==="vehicle"?vehicleBodyHeight(token):personHeightFeet();

/** What a position records of a climb: the height, in this encounter, for gear laid down there. Nothing on the ground. */
export function climbPose(token) {
  const height=climbedFeet(token);
  return height?{climb:{encounter:encounterNow().id,height}}:{};
}
/** Refuses gear laid down at one height to someone at another. Outside the encounter it was laid down in, no height is kept. */
export function requireSameHeight(where,pose,label) {
  const state=encounterNow(),up=climbHeight(where,state);
  if(up!==climbHeight(pose,state))throw new Error(`The ${label} is ${up?`${up} ft up a climb`:"on the ground"}, out of reach from this height.`);
}

/** The range between two counters: straight, from lowest point to lowest point, when either is up a climb or aloft. */
export function climbRange(source,target,inches) {
  return climbedFeet(source)||climbedFeet(target)||flightFeet(source)||flightFeet(target)?Math.hypot(inches,(lowestPoint(target)-lowestPoint(source))/FEET_PER_INCH):inches;
}
/**
 * How far something `feet` above the ground (and `height` tall) is from what a counter shows, `inches` away on the map.
 * Count separation even when neither counter is climbing. `ground` is the saved elevation of the ground it is above; where
 * none is known, it is the ground under this counter.
 */
export function reachTo(token,inches,{feet=0,height=0,ground=counterElevation(token)}={}) {
  return ground!==counterElevation(token)||feet||climbedFeet(token)||flightFeet(token)?Math.hypot(inches,bodyGap(ground+feet,height,lowestPoint(token),bodyHeight(token))/FEET_PER_INCH):inches;
}

// Whether two counters' heights overlap, saved elevations included, with the first one `climbed` feet up a climb or aloft.
const meetAt=(token,other,climbed)=>bodiesMeet(counterElevation(token)+climbed,bodyHeight(token),lowestPoint(other),bodyHeight(other));
/** Whether what two counters show can touch, going by height. Heights are compared when either is up a climb or aloft. */
export function heightsTouch(token,other) {
  const climbed=climbedFeet(token)+flightFeet(token);
  return !climbed&&!(climbedFeet(other)+flightFeet(other))||meetAt(token,other,climbed);
}
/** The counter whose space a climber would come into in going from one height to another here, or null. One they already share space with is not in the way. */
export function inWayOfClimb(token,from,to,{tokenPose}) {
  const square=other=>{const {pose,length,width}=tokenPose(other);return counterCorners(pose,length-1e-8,width-1e-8);},own=square(token);
  return token.parent.tokens.contents.find(other=>other.id!==token.id&&["vehicle","driver"].includes(other.actor?.type)&&other.actor.uuid!==token.actor.uuid&&other.actor.system.onFoot!==false&&levelOf(other)===levelOf(token)
    &&meetAt(token,other,to)&&!meetAt(token,other,from)&&overlaps(own,square(other)))??null;
}

// What fills the air above its field, as a cloud does for lines of fire; the rest only lies on the ground.
const RISING=["smoke","paint","irritant","burningOil","flameCloud","flameMist","chaff"];
/** Whether a road field of this kind, on these scene levels, reaches this climber: it fills the 10 ft above its level's floor. */
export function fieldReachesClimber(token,kind,levels) {
  return !climbedFeet(token)||RISING.includes(kind)&&fieldFloors(levels,sceneLevelFloors(token.parent)).some(floor=>bodiesMeet(lowestPoint(token),bodyHeight(token),floor,CLOUD_DEPTH_FT));
}
/** The elevation of the ground a field on these levels lies on. */
export const fieldGround=(scene,levels)=>fieldFloors(levels,sceneLevelFloors(scene))[0];
