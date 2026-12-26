// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 22, 36. Cuts are saved in scene pixels like the Region's outline.
// Each one opens only the section struck, even on a wall with a return.
import {pointInPolygon} from "./terrain.mjs";
import {finite} from "./validation.mjs";

const EPS=1e-7;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});

export function readBreaches(entries) {
  if(!Array.isArray(entries))throw new RangeError("Wall openings must be a list.");
  return entries.map(entry=>{
    const {x,y,angle,width}=entry??{};
    for(const value of [x,y,angle])finite(value,"Wall opening");
    finite(width,"Wall opening width",{min:EPS});
    if(entry.faceAngle!==undefined)finite(entry.faceAngle,"Wall impact face");
    return {x,y,angle,width,...(entry.faceAngle===undefined?{}:{faceAngle:entry.faceAngle})};
  });
}

// The point on the closest face and its direction. A blast inside the
// outline opens the nearest face, a blast outside uses its point of contact.
function nearest(points,p,faceAngle=undefined) {
  // While widening a gap the closest boundary can be a sloped cut
  // through the wall. Only edges on the struck face can anchor the ram.
  const depth=faceAngle===undefined?null:q=>(q.x-p.x)*Math.cos(faceAngle)+(q.y-p.y)*Math.sin(faceAngle);
  let best=null;
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;
    if(!l||depth&&(Math.abs(depth(a))>EPS||Math.abs(depth(b))>EPS))continue;
    const q=mix(a,b,Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)));
    const gap=distance(p,q);
    if(!best||gap<best.gap)best={...q,angle:Math.atan2(dy,dx),index:i,gap};
  }
  return best;
}

// Measure inward from the midpoint to the first opposite boundary. A
// short return on an L or U can have a much longer neighbour without
// being an end cap. Only a face narrower than its depth is a cap.
function isEndCap(points,face) {
  const n=points.length,a=points[face.index],b=points[(face.index+1)%n];
  const mid=mix(a,b,0.5),length=distance(a,b),dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  const turn=Math.sign(points.reduce((area,p,i)=>{
    const q=points[(i+1)%n];
    return area+p.x*q.y-p.y*q.x;
  },0));
  const along=p=>(p.x-mid.x)*dx+(p.y-mid.y)*dy;
  let depth=Infinity;
  for(let i=0;i<n;i++) {
    if(i===face.index)continue;
    const p=points[i],q=points[(i+1)%n],s=along(p),t=along(q);
    if(s*t>0||Math.abs(t-s)<EPS)continue;
    const opposite=mix(p,q,s/(s-t));
    const d=turn*((opposite.y-mid.y)*dx-(opposite.x-mid.x)*dy);
    if(d>EPS)depth=Math.min(depth,d);
  }
  return Number.isFinite(depth)&&depth>length+EPS;
}

function openingAxis(points,face,angle) {
  let length=0,axis=face.angle;
  if(isEndCap(points,face))for(const offset of [0,-1,1]) {
    const i=(face.index+offset+points.length)%points.length;
    const a=points[i],b=points[(i+1)%points.length],size=distance(a,b);
    if(size>length+EPS) {
      length=size;
      axis=Math.atan2(b.y-a.y,b.x-a.x);
    }
  }
  // Preserve the approach angle for a ram crossing the wall (45 degrees
  // or steeper). A ram down its length can only open the near end.
  return Math.abs(Math.cos(angle-axis))>=Math.SQRT1_2-EPS?angle:axis;
}

// Inputs in tabletop inches. A ram cuts a path along its direction of
// travel so an oblique impact does not leave the car caught on the far lip.
export function wallOpening(points,point,scale,{through=false,heading=null,centre=null,normal=null}={}) {
  const face=nearest(points,point);
  const angle=through&&heading!=null?heading*Math.PI/180:face.angle;
  let {x,y}=face;
  if(through&&centre&&normal) {
    // Project the centreline along travel to the struck face. The normal
    // projection used to locate a scrape lies off that line on a diagonal.
    const dx=Math.sin(angle),dy=-Math.cos(angle),dot=dx*normal.x+dy*normal.y;
    if(Math.abs(dot)>EPS) {
      const t=((point.x-centre.x)*normal.x+(point.y-centre.y)*normal.y)/dot;
      // Keep the actual centre even if it lies in a previous gap.
      x=centre.x+t*dx;
      y=centre.y+t*dy;
    }
  }
  const faceAngle=through&&normal?Math.atan2(normal.y,normal.x):undefined;
  const axis=openingAxis(points,through?nearest(points,{x,y},faceAngle)??face:face,angle);
  return {x:x*scale,y:y*scale,angle:axis,width:scale*(through?0.5:0.25),
    ...(faceAngle===undefined?{}:{faceAngle})};
}

// Split a simple polygon at a line. Insert crossing vertices in boundary
// order, then join consecutive vertices along the line only through solid
// material. This avoids bridging a gap in a concave wall with a spurious edge.
function split(points,offset,along) {
  const ring=[],cuts=[];
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length],da=offset(a),db=offset(b);
    ring.push(a);
    if(Math.abs(da)<=EPS)cuts.push(a);
    else if(Math.abs(db)>EPS&&da*db<0) {
      const crossing=mix(a,b,da/(da-db));
      ring.push(crossing);
      cuts.push(crossing);
    }
  }
  cuts.sort((a,b)=>along(a)-along(b));
  const pieces=[ring];
  for(let i=1;i<cuts.length;i++) {
    const a=cuts[i-1],b=cuts[i];
    const index=pieces.findIndex(piece=>piece.includes(a)&&piece.includes(b));
    if(index<0)continue;
    const piece=pieces[index],start=piece.indexOf(a),end=piece.indexOf(b);
    const lo=Math.min(start,end),hi=Math.max(start,end);
    if(hi-lo===1||hi-lo===piece.length-1||!pointInPolygon(mix(a,b,0.5),piece))continue;
    pieces.splice(index,1,piece.slice(lo,hi+1),piece.slice(hi).concat(piece.slice(0,lo+1)));
  }
  return pieces;
}

// The map draws exactly the polygons the collision and sight tests omit.
// Replaying the list against the original outline also keeps the Region
// editable, without writing several replacement Region documents.
export function wallSections(points,breaches) {
  const solid=[points],open=[];
  for(const cut of breaches) {
    const {x,y,angle,width}=cut,dx=Math.cos(angle),dy=Math.sin(angle);
    const across=p=>(p.x-x)*dx+(p.y-y)*dy,along=p=>(p.y-y)*dx-(p.x-x)*dy;
    // A ram may straddle both lips of a prior opening. Use one common
    // centreline and an anchor on each piece of the same struck face.
    // A parallel return behind it must stay intact.
    const widening=cut.faceAngle!==undefined;
    for(const piece of [...solid]) {
      const anchor=!widening&&pointInPolygon(cut,piece)?cut:nearest(piece,cut,cut.faceAngle);
      if(!anchor||Math.abs(across(anchor))>=width/2-EPS)continue;
      if(!widening&&anchor!==cut&&anchor.gap>EPS)continue;
      const touches=part=>pointInPolygon(anchor,part)||nearest(part,anchor).gap<EPS;
      let middle=solid.splice(solid.indexOf(piece),1)[0];
      for(const edge of [-width/2,width/2]) {
        const parts=split(middle,p=>across(p)-edge,along);
        const at=parts.findIndex(touches);
        if(at<0)throw new RangeError("The opening could not be located on its wall.");
        middle=parts.splice(at,1)[0];
        solid.push(...parts);
      }
      open.push(middle);
      if(!widening)break;
    }
  }
  return {solid,open};
}
