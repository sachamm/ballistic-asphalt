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
    if(entry.run!==undefined)finite(entry.run,"Building wall",{min:0,max:3,integer:true});
    return {x,y,angle,width,...(entry.run===undefined?{}:{run:entry.run,...(entry.double===true?{double:true}:{})}),...(entry.faceAngle===undefined?{}:{faceAngle:entry.faceAngle})};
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

// Read the thickness from the original Region. A narrow remnant between
// two holes still has the same front and back faces as the unbroken run.
function measureFace(points,index) {
  const n=points.length,a=points[index],b=points[(index+1)%n];
  const mid=mix(a,b,0.5),length=distance(a,b),dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  const turn=Math.sign(points.reduce((area,p,i)=>{
    const q=points[(i+1)%n];
    return area+p.x*q.y-p.y*q.x;
  },0));
  const along=p=>(p.x-mid.x)*dx+(p.y-mid.y)*dy;
  const inward=p=>turn*((p.y-mid.y)*dx-(p.x-mid.x)*dy);
  let depth=Infinity,parallel=false;
  for(let i=0;i<n;i++) {
    if(i===index)continue;
    const p=points[i],q=points[(i+1)%n],s=along(p),t=along(q);
    if(s*t>0||Math.abs(t-s)<EPS)continue;
    const d=inward(mix(p,q,s/(s-t)));
    if(d>EPS&&d<depth) {
      depth=d;
      parallel=Math.abs(inward(p)-inward(q))<EPS;
    }
  }
  return {length,depth,along,inward,parallel,angle:Math.atan2(dy,dx)};
}

function wallRun(outline,point,faceAngle) {
  const face=nearest(outline,point,faceAngle)??nearest(outline,point);
  let run=measureFace(outline,face.index);
  // Only a face narrower than its inward depth is an end cap. A square
  // pillar keeps the struck face. A cap uses the longer adjacent run.
  if(Number.isFinite(run.depth)&&run.depth>run.length+EPS) {
    for(const offset of [-1,1]) {
      const neighbour=measureFace(outline,(face.index+offset+outline.length)%outline.length);
      if(neighbour.length>run.length+EPS)run=neighbour;
    }
  }
  return run;
}

// Inputs in tabletop inches. A ram cuts a path along its direction of
// travel so an oblique impact does not leave the car caught on the far lip.
export function wallOpening(points,point,scale,{through=false,heading=null,centre=null,normal=null,outline=points}={}) {
  const face=nearest(points,point);
  const angle=through&&heading!=null?heading*Math.PI/180:face.angle;
  let {x,y}=face;
  if(through&&centre&&normal) {
    // Project the centreline along travel to the struck face. The normal
    // projection used to locate a scrape lies off that line on a diagonal.
    const dx=Math.sin(angle),dy=-Math.cos(angle),dot=dx*normal.x+dy*normal.y;
    if(Math.abs(dot)>EPS) {
      const t=((face.x-centre.x)*normal.x+(face.y-centre.y)*normal.y)/dot;
      // Keep the actual centre even if it lies in a previous gap.
      x=centre.x+t*dx;
      y=centre.y+t*dy;
    }
  }
  const faceAngle=through&&normal?Math.atan2(normal.y,normal.x):undefined;
  const run=wallRun(outline,{x,y},faceAngle);
  // A crossing ram follows the vehicle. An end-on ram and a grenade
  // measure the opening along the run, including hits on a previous lip.
  const axis=through&&Math.abs(Math.cos(angle-run.angle))>=Math.SQRT1_2-EPS?angle:run.angle;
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

// Keep the part inside each half-plane. The split can produce several
// fragments on either side for concave Regions.
function clip(pieces,solid,offset,along) {
  return pieces.flatMap(piece=>{
    const parts=piece.some(p=>offset(p)<-EPS)&&piece.some(p=>offset(p)>EPS)?split(piece,offset,along):[piece];
    return parts.filter(part=>{
      if(part.some(p=>offset(p)>EPS))return true;
      solid.push(part);
      return false;
    });
  });
}

// The map draws exactly the polygons the collision and sight tests omit.
// Bound the cut by the struck run's faces before cutting its width. A
// strip near the bend of a U can otherwise include the opposite arm.
export function wallSections(points,breaches) {
  const solid=[points],open=[];
  for(const cut of breaches) {
    const {x,y,angle,width}=cut,dx=Math.cos(angle),dy=Math.sin(angle);
    const across=p=>(p.x-x)*dx+(p.y-y)*dy,along=p=>(p.y-y)*dx-(p.x-x)*dy;
    const run=wallRun(points,cut,cut.faceAngle);
    const planes=[[p=>width/2+across(p),along],[p=>width/2-across(p),along]];
    if(run.parallel)planes.unshift([run.inward,run.along],[p=>run.depth-run.inward(p),run.along]);
    // A single saved opening that no longer lies on its Region has no effect.
    if(cut.faceAngle===undefined&&!pointInPolygon(cut,points)&&nearest(points,cut).gap>EPS)continue;
    for(const piece of [...solid]) {
      if(planes.some(([offset])=>!piece.some(p=>offset(p)>EPS)))continue;
      // For a tapered wall there is no parallel back face. Keep the cut
      // local to the contiguous material at the strike.
      const anchor=nearest(piece,cut,cut.faceAngle);
      if(!run.parallel&&(!anchor||Math.abs(across(anchor))>=width/2-EPS||
        (cut.faceAngle===undefined&&anchor.gap>EPS&&!pointInPolygon(cut,piece))))continue;
      let parts=solid.splice(solid.indexOf(piece),1);
      for(const [offset,order] of planes)parts=clip(parts,solid,offset,order);
      for(const part of parts) {
        if(run.parallel||pointInPolygon(cut,part)||nearest(part,anchor).gap<=EPS)open.push(part);
        else solid.push(part);
      }
    }
  }
  return {solid,open};
}
