// SPDX-License-Identifier: GPL-3.0-only
import {obbContact,detectSweptContact,separateCounters} from "./collision-geometry.mjs";
import {turnAtCorner,normalizeAngle} from "./geometry.mjs";

// Classic pp. 20-21. The phasing vehicle can be either participant,
// independent of which sheet the GM used to put the rammer first.
export function impactMovement(type,{dmA,dmB,speedA,speedB},mover,over=null) {
  const a=mover==="A",moving=(a?speedA:speedB)>0;
  if(over)return {finish:moving&&over!==mover,push:false};
  const finish=moving&&(type==="sideswipe"?(a?dmA<dmB:dmB<dmA):
    type==="rear-end"?(!a||dmA>dmB):type==="t-bone"?(a||dmB>dmA):true);
  return {finish,push:finish&&(type==="head-on"||a&&type!=="sideswipe")};
}

// Positive rotation about a front corner swings the tail to the left.
export const awayFrom=side=>side.startsWith("right")?1:side.startsWith("left")?-1:null;

// Later contact only counts when the two bodies actually close on each
// other. Sliding lengthwise, even across a long body's midpoint, is free.
// Saved shapes are always in the original pair order.
export function renewedImpact([a,b],[nowA,nowB]) {
  // Rounding a single endpoint to the Token grid moves it at most half
  // a pixel diagonally. Apply that bound to both admission and replay.
  const tolerance=1e-7+(a.scale>0?Math.SQRT1_2/a.scale:0);
  const old=obbContact(a,b),now=obbContact(nowA,nowB);
  if(!now.contact)return false;
  if(!old.contact)return true;
  const turned=(old,next)=>Math.abs(normalizeAngle(next.pose.rotation-old.pose.rotation+180)-180)>1e-6;
  const {x,y}=old.normal;
  const approach=(nowA.pose.x-a.pose.x-nowB.pose.x+b.pose.x)*x+(nowA.pose.y-a.pose.y-nowB.pose.y+b.pose.y)*y;
  return now.penetration>old.penetration+tolerance&&
    (approach>tolerance||turned(a,nowA)||turned(b,nowB));
}

// One counter placement may reach several vehicles. Fractions refer to this
// placement only. Different placements are ordered by the GM's command queue.
export function arrivalFraction(before,after,other) {
  if(!before)return 0;
  return detectSweptContact({startA:before.pose,endA:after.pose,lengthA:after.length,widthA:after.width,
    startB:other.pose,lengthB:other.length,widthB:other.width,iterations:32}).t??1;
}

// Pivot the end nearest the blow away, around a corner at the other end.
// Use only the turn needed to clear the advancing counter. Once broadside
// rotation is exhausted, carry the vehicle the rest of the way with it.
export function conformToAdvance(rammer,struck,end,type,side) {
  const contact=obbContact(rammer,struck);
  const delta={x:end.x-rammer.pose.x,y:end.y-rammer.pose.y};
  const carried={...struck.pose,x:struck.pose.x+delta.x,y:struck.pose.y+delta.y};
  if(!contact.contact||type!=="t-bone"||!awayFrom(side))return carried;
  const angle=struck.pose.rotation*Math.PI/180,point=contact.contactPoint;
  const front=(point.x-struck.pose.x)*Math.sin(angle)-(point.y-struck.pose.y)*Math.cos(angle)>=-1e-7;
  const sign=awayFrom(side)*(front?-1:1);
  const pivot=degrees=>turnAtCorner(struck.pose,sign*degrees,struck.length,struck.width,!front);
  // Work in short steps so a long follow-through cannot emerge on the
  // far side of a stationary counter without ever moving it.
  const distance=Math.hypot(delta.x,delta.y);
  if(distance>0.125+1e-7){
    const steps=Math.ceil(distance/0.125);
    let from=rammer,pose=struck.pose;
    for(let i=1;i<=steps;i++){
      const next={...end,x:rammer.pose.x+delta.x*i/steps,y:rammer.pose.y+delta.y*i/steps};
      if(!obbContact(from,{...struck,pose}).contact)break;
      pose=conformToAdvance(from,{...struck,pose},next,type,side);
      from={...from,pose:next};
    }
    return pose;
  }
  const moving={...rammer,pose:end};
  const intersects=degrees=>obbContact(moving,{...struck,pose:pivot(degrees)}).overlapping;
  if(!intersects(0))return struck.pose;
  let low=0,high=1;
  while(high<90&&intersects(high))low=high++;
  if(intersects(high))return separateCounters(moving,{...struck,pose:pivot(high)},{shareA:0}).poseB;
  for(let i=0;i<32;i++){
    const mid=(low+high)/2;
    if(intersects(mid))low=mid;
    else high=mid;
  }
  return pivot(low);
}


// A scrape follows the other vehicle's flank. Keep the body's facing
// and move parallel to that flank in the nearer direction of travel.
export function slideEndpoint(start,end,other) {
  const angle=other.pose.rotation*Math.PI/180,x=Math.sin(angle),y=-Math.cos(angle);
  const dx=end.x-start.x,dy=end.y-start.y;
  const distance=Math.hypot(dx,dy)*Math.sign(x*dx+y*dy);
  return {...end,x:start.x+x*distance,y:start.y+y*distance};
}


// A corner pivot usually ends between Token pixels. Of the adjacent
// pixel positions prefer the closest that preserves a flush contact,
// otherwise rounding away could end the episode during the push.
export function contactPixel(mover,other,end) {
  if(!other.scale||!obbContact(mover,{...other,pose:end}).contact)return end;
  const xs=[Math.floor,Math.ceil].map(round=>(round(end.x*other.scale-other.offsetX)+other.offsetX)/other.scale);
  const ys=[Math.floor,Math.ceil].map(round=>(round(end.y*other.scale-other.offsetY)+other.offsetY)/other.scale);
  let closest=end,best=Infinity;
  for(const x of xs)for(const y of ys){
    const pose={...end,x,y},distance=Math.hypot(end.x-x,end.y-y);
    if(distance<best&&obbContact(mover,{...other,pose}).contact){best=distance;closest=pose;}
  }
  return closest;
}
