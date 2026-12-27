// SPDX-License-Identifier: GPL-3.0-only
import {obbContact,detectSweptContact,separateCounters} from "./collision-geometry.mjs";
import {normalizeAngle,sweptPoses} from "./geometry.mjs";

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

// Conforming placement (Classic pp. 19-20 and Figure 10), in our words: a vehicle pushed ahead gives way by turning about
// one of the two corners of the side or end that was struck, only as far as the pusher needs. Its driver may say which.
const CORNERS={frontLeft:[1,-1],frontRight:[1,1],rearLeft:[-1,-1],rearRight:[-1,1]};
export const STRAIGHT_PUSH="straight";
export const PUSH_PIVOTS=Object.freeze([STRAIGHT_PUSH,...Object.keys(CORNERS)]);
export const PIVOT_LABELS=Object.freeze({straight:"Pushed straight back",frontLeft:"Turn about the front left corner",frontRight:"Turn about the front right corner",rearLeft:"Turn about the rear left corner",rearRight:"Turn about the rear right corner"});
const struckEnd=side=>["front","bedFront"].includes(side)?1:["rear","cabBack"].includes(side)?-1:0;
// The choices for a push against this facing. Only a T-boned side must turn; any other push may also go straight back,
// the usual result, even on a side the GM named for another kind of collision.
export function pivotChoices(side,type) {
  const flank=awayFrom(side),end=struckEnd(side);
  if(flank)return [...(type==="t-bone"?[]:[STRAIGHT_PUSH]),...(flank>0?["frontRight","rearRight"]:["frontLeft","rearLeft"])];
  return end?[STRAIGHT_PUSH,...(end>0?["frontLeft","frontRight"]:["rearLeft","rearRight"])]:[STRAIGHT_PUSH];
}
// Without a choice: a blow on a side takes the nearer end away, the front on a central hit, so the vehicle turns about
// the struck side's other corner. A push on an end goes straight back.
export function defaultPivot(rammer,struck,type,side) {
  if(type!=="t-bone"||!awayFrom(side))return STRAIGHT_PUSH;
  const point=obbContact(rammer,struck).contactPoint??rammer.pose,angle=struck.pose.rotation*Math.PI/180;
  const front=(point.x-struck.pose.x)*Math.sin(angle)-(point.y-struck.pose.y)*Math.cos(angle)>=-1e-7;
  return pivotChoices(side,type)[front?1:0];
}
// Pushes due in this phase against a vehicle: the pairs whose rammer may still finish its move into it.
export function pushesAgainst(contacts,uuid,{turn,phase}) {
  return (contacts??[]).flatMap(row=>{
    const impact=row.impact,struck=impact?.mover==="A"?1:0;
    if(!impact?.push||impact.over||impact.shapes?.length!==2||row.actors?.length!==2||row.status!=="applied"||row.turn!==turn||row.phase!==phase||row.actors[struck]!==uuid)return [];
    const side=struck?impact.sideB:impact.sideA,shapes=impact.shapes;
    return [{key:row.key,rammer:row.actors[1-struck],choices:pivotChoices(side,impact.type),pivot:impact.pivot??defaultPivot(shapes[1-struck],shapes[struck],impact.type,side)}];
  });
}

const along=(pose,forward,right)=>{const a=pose.rotation*Math.PI/180;return {x:pose.x+forward*Math.sin(a)+right*Math.cos(a),y:pose.y-forward*Math.cos(a)+right*Math.sin(a)};};
// A point fixed to a counter, after the counter moves from one pose to another.
function carriedPoint(point,from,to) {
  const turn=(to.rotation-from.rotation)*Math.PI/180,dx=point.x-from.x,dy=point.y-from.y;
  return {x:to.x+dx*Math.cos(turn)-dy*Math.sin(turn),y:to.y+dx*Math.sin(turn)+dy*Math.cos(turn)};
}
// A corner this close to the pusher's path (inches) is carried along: turning about it would only spin the vehicle.
const PATH_EDGE=0.02;
function inPath({pose,length,width},point) {
  const a=pose.rotation*Math.PI/180,dx=point.x-pose.x,dy=point.y-pose.y;
  return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<width/2+PATH_EDGE&&Math.abs(dx*Math.sin(a)-dy*Math.cos(a))<length/2-1e-7;
}
// Follow the pusher along its path in short steps, so a long move or a turn cannot come out on the far side of the
// struck counter without moving it. Returns the struck counter's last pose and those it passed through. A short step can
// turn it a long way when the pusher is near its corner, so that turn is given every ARC_STEP degrees.
const ARC_STEP=2;
export function conformToAdvance(rammer,struck,path,side,pivot) {
  const corner=CORNERS[pivot],sign=corner?corner[0]*corner[1]*(awayFrom(side)?1:-1):0,poses=[];
  let from=rammer.pose,pose=struck.pose;
  const step=next=>{
    const moving={...rammer,pose:next},meets=at=>obbContact(moving,{...struck,pose:at}).overlapping;
    if(!meets(pose))return;
    const held=corner&&along(pose,corner[0]*struck.length/2,corner[1]*struck.width/2);
    if(held&&!inPath(moving,held)) {
      const turned=degrees=>{const rotation=normalizeAngle(pose.rotation+sign*degrees),at=along({x:0,y:0,rotation},corner[0]*struck.length/2,corner[1]*struck.width/2);return {...pose,x:held.x-at.x,y:held.y-at.y,rotation};};
      let low=0,high=1;
      while(high<90&&meets(turned(high)))low=high++;
      if(!meets(turned(high))) {
        for(let i=0;i<32;i++){const mid=(low+high)/2;if(meets(turned(mid)))low=mid;else high=mid;}
        const last=turned(low);
        for(let degrees=ARC_STEP;degrees<low;degrees+=ARC_STEP)poses.push(turned(degrees));
        pose=last;return;
      }
    }
    const point=obbContact({...rammer,pose:from},{...struck,pose}).contactPoint??from,to=carriedPoint(point,from,next);
    pose={...pose,x:pose.x+to.x-point.x,y:pose.y+to.y-point.y};
    if(meets(pose))pose={...pose,...separateCounters(moving,{...struck,pose},{shareA:0}).poseB};
  };
  for(const end of path)for(const next of sweptPoses(from,end)){step(next);from=next;poses.push(pose);}
  return {end:pose,path:poses};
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
