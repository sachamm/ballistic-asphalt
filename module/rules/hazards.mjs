import { counterCorners, overlaps, sweptPoses } from "./geometry.mjs";
import { choice, die } from "./validation.mjs";

export const ZONE_KINDS=["mine","spikes","oil","burningOil","smoke","paint"];
export function zoneContact(path,length,width,zone,padding=0) {
  const polygon=counterCorners(zone.pose,zone.length+padding*2,zone.width+padding*2);
  const samples=path.flatMap((pose,index)=>index?sweptPoses(path[index-1],pose):[pose]);
  return samples.some(pose=>overlaps(counterCorners(pose,length,width),polygon));
}
export function zoneEffect(kind,{roll=6,adjacent=false,solid=false}={}) {
  choice(kind,ZONE_KINDS,"road zone");die(roll);
  const triggered=roll<=(adjacent?2:4);
  return {
    road:["oil","burningOil"].includes(kind)?2:0,
    hazard:kind==="burningOil"?1:0,
    tireDamage:kind==="mine"&&triggered?"1d6":kind==="spikes"&&triggered?"1d6":kind==="burningOil"?"1d6-2":"0",
    tireHalf:kind==="spikes"&&solid,
    underbodyDamage:kind==="mine"&&triggered?"2d6":kind==="burningOil"?"1d6-2":"0",
    consumed:kind==="mine"&&triggered,
    painted:kind==="paint"
  };
}

function inside(point,polygon) {
  let sign=0;
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length],cross=(b.x-a.x)*(point.y-a.y)-(b.y-a.y)*(point.x-a.x);
    if(Math.abs(cross)<1e-9)continue;
    if(sign&&Math.sign(cross)!==sign)return false;
    sign=Math.sign(cross);
  }
  return true;
}
export function cloudDistance(start,end,polygons) {
  const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
  if(!length)return 0;
  const intervals=[];
  for(const polygon of polygons) {
    const points=[0,1];
    for(let i=0;i<polygon.length;i++) {
      const a=polygon[i],b=polygon[(i+1)%polygon.length],ex=b.x-a.x,ey=b.y-a.y,denominator=dx*ey-dy*ex;
      if(Math.abs(denominator)<1e-9)continue;
      const ox=a.x-start.x,oy=a.y-start.y,t=(ox*ey-oy*ex)/denominator,u=(ox*dy-oy*dx)/denominator;
      if(t>=0&&t<=1&&u>=0&&u<=1)points.push(t);
    }
    points.sort((a,b)=>a-b);
    for(let i=1;i<points.length;i++){const mid=(points[i-1]+points[i])/2;if(inside({x:start.x+dx*mid,y:start.y+dy*mid},polygon))intervals.push([points[i-1],points[i]]);}
  }
  intervals.sort((a,b)=>a[0]-b[0]);let total=0,previous=[0,0];
  for(const interval of intervals){if(interval[0]>previous[1]){total+=previous[1]-previous[0];previous=interval;}else previous[1]=Math.max(previous[1],interval[1]);}
  return (total+previous[1]-previous[0])*length;
}
