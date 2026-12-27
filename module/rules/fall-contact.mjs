// SPDX-License-Identifier: GPL-3.0-only
// What a falling vehicle hits on the way down (#37; Sacha's ruling of 2026-12-25: "a falling or jumping vehicle should
// hit things on the way down if they intersect with the fall/jump"). Its height comes from the fall table (Classic
// p. 16); vehicles and people are as tall as the heights confirmed for lines of fire (#225): 3 ft and 5 ft.
// The readings are in docs/rules-sources.md, "Hitting things while falling or jumping".
import {arrivalFraction} from "./vehicle-impact.mjs";
import {FEET_PER_INCH,fallProfile,MAX_FALL_INCHES} from "./jumping.mjs";
import {personHeightFeet,vehicleHeightFeet} from "./cloud-lines.mjs";
import {counterCorners,normalizeAngle,overlaps} from "./geometry.mjs";
import {phaseStamp} from "./hazards.mjs";
import {CLASSIC_RULESET,resolveRuleset} from "./ruleset.mjs";
import {traceEdgeSupport,traceWheelPositions} from "./edges.mjs";
import {arcPosition,flightEnd} from "./airborne.mjs";
import {catalogAltitude,catalogBase,isCatalogFlight} from "./catalog-airborne.mjs";

const EPSILON=1e-6;
// A counter's own height, in feet: the one given with it, or the lowest class's when none is.
const heightOf=body=>body?.height??vehicleHeightFeet();
export const PERSON_HEIGHT_FT=personHeightFeet();

// How far a vehicle has fallen after a whole number of phases: the tallest fall the table finishes in that time
// (0 when there is none), cached per ruleset.
const FALLEN_BY_RULESET=new Map();
function fallenTable(ruleset=CLASSIC_RULESET) {
  const key=resolveRuleset(ruleset);
  let table=FALLEN_BY_RULESET.get(key);
  if(!table) {
    table=[];
    for(let height=0.25;height<=MAX_FALL_INCHES;height+=0.25)table[fallProfile(height,{ruleset:key}).phases]=height;
    FALLEN_BY_RULESET.set(key,table);
  }
  return table;
}
function fallenInches(phases,ruleset=CLASSIC_RULESET) {
  const table=fallenTable(ruleset);
  for(let count=Math.min(phases,table.length-1);count>0;count--)if(table[count])return table[count];
  return 0;
}
/** Feet above the landing ground, `elapsed` phases (fractions allowed) into a fall of `heightInches`. */
export function fallHeightFeet(heightInches,elapsed,{ruleset=CLASSIC_RULESET}={}) {
  const {phases}=fallProfile(heightInches,{ruleset});
  if(elapsed>=phases)return 0;
  // The last phase of the fall brings it down the rest of the way, whatever taller falls cover in that time.
  const whole=Math.max(0,Math.floor(elapsed)),part=Math.max(0,elapsed-whole),before=Math.min(heightInches,fallenInches(whole,ruleset)),after=whole+1>=phases?heightInches:Math.min(heightInches,fallenInches(whole+1,ruleset));
  return Math.max(0,heightInches-(before+(after-before)*part))*FEET_PER_INCH;
}

/**
 * Feet above the ground along a vault of `inches`, after `flown` of them: the arc of a 45 degree launch that comes
 * down at its end (Sacha's ruling of 2026-12-25; Classic p. 18 gives only the distance).
 */
export const vaultHeightFeet=(inches,flown)=>inches>0?Math.max(0,flown*(1-flown/inches))*FEET_PER_INCH:0;
/**
 * Feet above the ground a jump left, after `flown` inches of it: Classic's distance (p. 15) with the arc of its ramp
 * angle, rising at that angle and down again at the jump's end (Sacha's ruling of 2026-12-25 as read by the
 * coordinator). After a hit in the air has changed how far the jump goes, the same arc is fitted to the new length
 * from the point of the hit (arcPosition). Null only for a record saved after a hit but before the arc was kept.
 */
export function jumpHeightFeet(record,flown) {
  const along=record.inches>0?arcPosition(record,flown):null;
  if(along===null)return null;
  return Math.max(0,along*(1-along/record.inches))*Math.tan(record.angle*Math.PI/180)*FEET_PER_INCH;
}
/** A jump's move as travel in the air, from the flight record before it; null where its height is not known. */
// A Catalog jump (#37) changes height after each phase's movement, so a move is flown at one height: the one the
// phases before `stamp` left it at. It is measured from the ground it will land on, or from the height it took off
// at when it will land higher; catalogDropFeet is how far that ground lies below its takeoff.
export const catalogHeightFeet=(record,stamp,moved=false)=>catalogAltitude(record,stamp,moved)*FEET_PER_INCH;
export const catalogDropFeet=record=>catalogBase(record)*FEET_PER_INCH;
export const jumpTravel=(path,record,distance,stamp)=>isCatalogFlight(record)?{ground:null,air:path,fall:{dropFeet:catalogDropFeet(record),feetAt:()=>catalogHeightFeet(record,stamp)}}:jumpHeightFeet(record,record.flownInches)===null?null:{ground:null,air:path,fall:{dropFeet:0,feetAt:fraction=>jumpHeightFeet(record,Math.min(flightEnd(record),record.flownInches+distance*fraction))}};
/** A vault's step as travel in the air: `before` inches already flown, `distance` on this step. */
// `heightAt(flown)`, when given, is how tall the vehicle stands that far into its vault (it turns as it flies).
export const vaultTravel=(path,{inches,before,distance,heightAt=null})=>({ground:null,air:path,fall:{dropFeet:0,feetAt:fraction=>vaultHeightFeet(inches,before+distance*fraction),...(heightAt?{heightAt:fraction=>heightAt(before+distance*fraction)}:{})}});

/**
 * One move divided at the point where the vehicle leaves the ground: `ground` and `air` are its poses on each side
 * (null when it has none), and `fall` says how high it is along `air`: `feetAt(fraction)` above the ground it lands on.
 * `falling` is the saved fall; without one, `support` ({edges, family, reversed, off}) finds a drop on this move.
 */
export function splitTravel({path,falling=null,support=null,stamp,spent=0,allowance,distance,length,width,ruleset=CLASSIC_RULESET}) {
  const phasePart=fraction=>allowance>0?Math.min(1,(spent+distance*fraction)/allowance):1;
  if(falling) {
    const elapsed=stamp-phaseStamp(falling.departure,ruleset);
    return {ground:null,air:path,fall:{dropFeet:falling.heightInches*FEET_PER_INCH,feetAt:fraction=>fallHeightFeet(falling.heightInches,elapsed+phasePart(fraction),{ruleset})}};
  }
  const whole={ground:path,air:null,fall:null};
  if(!support?.edges.length||path.length<2)return whole;
  if(support.fallsAt) {
    // Under the Catalog From Hell rule set (#37) it falls once that many wheel positions are off, and keeps the
    // height of the edge through the rest of this move: it drops after its movement.
    const {fall}=traceWheelPositions({poses:path,length,width,...support}),tall=fall?[...new Set(fall.edges.map(id=>support.edges.find(edge=>edge.id===id)?.height))]:[];
    if(!fall||tall.length!==1||!(tall[0]>0))return whole;
    return {ground:path.slice(0,fall.index+1),air:path.slice(fall.index),fall:{dropFeet:tall[0]*FEET_PER_INCH,feetAt:()=>tall[0]*FEET_PER_INCH}};
  }
  const {drop}=traceEdgeSupport({poses:path,length,width,...support});
  // Corners the rules name no drop for, or edges of different heights, are the GM's, as when the drop is recorded.
  const heights=drop?[...new Set(drop.edges.map(id=>support.edges.find(edge=>edge.id===id)?.height))]:[];
  if(!drop||drop.kind==="unclear"||heights.length!==1||!(heights[0]>0))return whole;
  const from=drop.index/(path.length-1);
  return {ground:path.slice(0,drop.index+1),air:path.slice(drop.index),fall:{dropFeet:heights[0]*FEET_PER_INCH,feetAt:fraction=>fallHeightFeet(heights[0],phasePart(from+(1-from)*fraction)-phasePart(from),{ruleset})}};
}

// Feet between the ground one counter lands or stands on and another's. Counters saved at one elevation share the
// ground below the edge: many scenes never set elevations.
const groundOffset=(from,to)=>from.elevation===to.elevation?0:(to.elevation-(to.dropFeet??0))-(from.elevation-(from.dropFeet??0));
/**
 * Whether a counter `feet` above its ground meets something of the given height standing on, or falling toward, its
 * own. Both are {elevation, dropFeet, feet}, in feet; dropFeet and feet are absent for one on the ground.
 */
export function heightsMeet(mover,other,height) {
  const bottom=groundOffset(mover,other)+(other.feet??0),feet=mover.feet??0;
  return feet<bottom+height-EPSILON&&feet+heightOf(mover)>bottom+EPSILON;
}
/**
 * The same against a Region's saved elevation range: true, false, or null when it saves no top, so its height is
 * unknown. One whose bottom is the vehicle's own saved elevation stands on the ground below, as a counter would. One
 * with no saved bottom has nothing to measure its top from, so its height is unknown too.
 */
export function heightMeetsRange(mover,{bottom=null,top=null}={}) {
  const ground=mover.elevation-(mover.dropFeet??0),feet=mover.feet??0;
  if(bottom===null)return feet<=EPSILON?true:null;
  const low=bottom===mover.elevation?0:bottom-ground;
  if(feet+heightOf(mover)<=low+EPSILON)return false;
  if(top===null)return feet<=Math.max(low,0)+EPSILON?true:null;
  return feet<low+top-bottom-EPSILON;
}

/**
 * The first other vehicle a divided move runs into, or null. On the ground it is any counter touched, as it always
 * was; where either of the two is falling, their heights must meet too. `obstacles`: {pose, length, width, elevation,
 * airborne, fall: {dropFeet, feet}}; one in a jump flight is passed under.
 */
export function vehicleMet({ground,air,fall},{length,width,elevation=0,height},obstacles) {
  const touches=(pose,other)=>overlaps(counterCorners(pose,length,width),counterCorners(other.pose,other.length,other.width));
  const body=other=>({elevation:other.elevation??0,...other.fall});
  // Resolve pairs by first touch, independent of scene collection order.
  let first=null,earliest=Infinity;
  for(const other of obstacles) {
    if(other.airborne)continue;
    if(ground?.length&&(!other.fall||heightsMeet({elevation,height},body(other),heightOf(other)))){
      for(let i=0;i<ground.length&&i<=earliest+1;i++){
        if(!touches(ground[i],other))continue;
        const at=i===0?0:i-1+arrivalFraction({pose:ground[i-1]},{pose:ground[i],length,width},other);
        if(at<earliest){first=other;earliest=at;}
        break;
      }
    }
    if(air?.length){
      const index=air.findIndex((pose,i,poses)=>{
        const fraction=i/Math.max(1,poses.length-1);
        return touches(pose,other)&&heightsMeet({elevation,height:fall.heightAt?.(fraction)??height,dropFeet:fall.dropFeet,feet:fall.feetAt(fraction)},body(other),heightOf(other));
      });
      const at=(ground?.length??0)+index;
      if(index>=0&&at<earliest){first=other;earliest=at;}
    }
  }
  return first;
}

/** The first point on sampled poses where `touches(pose, fraction)` holds: {index, pose, fraction}, or null. */
export function firstMeeting(samples,touches) {
  const last=Math.max(1,samples.length-1);
  if(samples.length&&touches(samples[0],0))return {index:0,pose:samples[0],fraction:0};
  for(let index=1;index<samples.length;index++)for(let step=1;step<=16;step++) {
    const a=samples[index-1],b=samples[index],t=step/16,at=index-1+t,turn=normalizeAngle(b.rotation-a.rotation+180)-180;
    const pose={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,rotation:normalizeAngle(a.rotation+turn*t)};
    if(!touches(pose,at/last))continue;
    // Narrowed to where it begins, so the contact is read at its first touch.
    let low=(step-1)/16,high=t;const point=s=>({x:a.x+(b.x-a.x)*s,y:a.y+(b.y-a.y)*s,rotation:normalizeAngle(a.rotation+turn*s)});
    for(let round=0;round<30;round++){const mid=(low+high)/2;if(touches(point(mid),(index-1+mid)/last))high=mid;else low=mid;}
    return {index:index-1+high,pose:point(high),fraction:(index-1+high)/last};
  }
  return null;
}
