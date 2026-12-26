// SPDX-License-Identifier: GPL-3.0-only
// Scene edges (issue #209, Sacha's decisions of 2026-12-23): an edge is a
// Foundry Wall carrying the system flag `edge`, the drop height in inches.
// Its one-way direction says which side is the drop: the side Foundry's
// direction arrow points to. After each move, the vehicle's support corners
// (four for cars, three for trikes, two for cycles) are traced along the
// move's path against the edges on its level.
import {fallProfile,MAX_FALL_INCHES} from "./jumping.mjs";

export const EDGE_FLAG="edge";
// Foundry's CONST.EDGE_DIRECTIONS: 1 collides from the left, 2 from the right.
export const EDGE_LEFT=1,EDGE_RIGHT=2;
const NONE=0,EPSILON=1e-9;

export const EDGE_HEIGHT_REFUSAL=`An edge's drop height must be a number of inches more than 0 and at most ${MAX_FALL_INCHES}. The GM resolves any other drop.`;
export const EDGE_DIRECTION_REFUSAL="An edge needs a one-way direction (left or right) whose arrow points to the drop side.";
export const EDGE_BLOCKING_REFUSAL="An edge must not block anything: set its movement, sight, light and sound restrictions to none.";

// Why a Wall's saved data cannot be an edge, or null when it can. A Wall
// without the flag (or with it cleared to null) is not an edge at all.
export function edgeWallRefusal({flag,dir,move,sight,light,sound}) {
  if(flag==null)return null;
  if(typeof flag!=="number")return EDGE_HEIGHT_REFUSAL;
  try{fallProfile(flag);}catch{return EDGE_HEIGHT_REFUSAL;}
  if(dir!==EDGE_LEFT&&dir!==EDGE_RIGHT)return EDGE_DIRECTION_REFUSAL;
  if([move,sight,light,sound].some(value=>value!==NONE))return EDGE_BLOCKING_REFUSAL;
  return null;
}

// The edge a Wall's saved data describes, in inches (`scale` pixels per inch),
// with the unit normal pointing to the drop side; null when the Wall is not
// an edge. Throws the refusal for a flagged Wall that cannot be one.
export function edgeFromWall({id,c,dir,move,sight,light,sound,flag},scale) {
  const refusal=edgeWallRefusal({flag,dir,move,sight,light,sound});
  if(flag==null)return null;
  if(refusal)throw new Error(refusal);
  const [x0,y0,x1,y1]=c.map(value=>value/scale);
  const length=Math.hypot(x1-x0,y1-y0);
  if(!(length>EPSILON))throw new Error("An edge needs two distinct end points.");
  // Foundry: the direction is the A-to-B angle plus 90 degrees for left and
  // minus 90 for right; screen y points down.
  const angle=Math.atan2(y1-y0,x1-x0)+(dir===EDGE_LEFT?1:-1)*Math.PI/2;
  return {id,height:flag,a:{x:x0,y:y0},b:{x:x1,y:y1},normal:{x:Math.cos(angle),y:Math.sin(angle)}};
}

// The support corners in drive order, as the tire positions name them.
export function supportCorners({family="car",reversed=false}={}) {
  if(family==="cycle")return ["front","rear"];
  if(family==="trike")return reversed?["front-left","front-right","rear"]:["front","rear-left","rear-right"];
  return ["front-left","front-right","rear-left","rear-right"];
}

// Where each support corner is for a counter pose (centre, north at zero,
// clockwise rotation; inches). Corner wheels sit at the counter's corners and
// a single wheel at the middle of its end.
export function supportPoints(pose,length,width,{family="car",reversed=false}={}) {
  const radians=pose.rotation*Math.PI/180,forward={x:Math.sin(radians),y:-Math.cos(radians)},right={x:Math.cos(radians),y:Math.sin(radians)};
  const at=(f,r)=>({x:pose.x+forward.x*f*length/2+right.x*r*width/2,y:pose.y+forward.y*f*length/2+right.y*r*width/2});
  const offsets={"front-left":[1,-1],"front-right":[1,1],"rear-left":[-1,-1],"rear-right":[-1,1],front:[1,0],rear:[-1,0]};
  return Object.fromEntries(supportCorners({family,reversed}).map(corner=>[corner,at(...offsets[corner])]));
}

const drop=(edge,point)=>(point.x-edge.a.x)*edge.normal.x+(point.y-edge.a.y)*edge.normal.y;
// Whether the step from p to q crosses the edge segment, and which way:
// 1 onto the drop side, -1 back to the ground side, 0 not at all.
export function edgeCrossing(edge,p,q) {
  const from=drop(edge,p),to=drop(edge,q),off=from>EPSILON,offAfter=to>EPSILON;
  if(off===offAfter)return 0;
  const t=from/(from-to),x={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};
  const ab={x:edge.b.x-edge.a.x,y:edge.b.y-edge.a.y},u=((x.x-edge.a.x)*ab.x+(x.y-edge.a.y)*ab.y)/(ab.x*ab.x+ab.y*ab.y);
  if(u<-EPSILON||u>1+EPSILON)return 0;
  return offAfter?1:-1;
}

// A climber can reach an edge from the low side when a legal quarter-inch step crosses it uphill.
export function edgeClimbs(edges,pose) {
  const steps=[-0.25,0,0.25];
  return edges.filter(edge=>edge.climb&&steps.some(dx=>steps.some(dy=>edgeCrossing(edge,pose,{x:pose.x+dx,y:pose.y+dy})===-1)))
    .map(edge=>({id:"edge:"+edge.id,name:"edge "+edge.id,climb:edge.climb,climbFeet:edge.height*15}));
}

const KEYS=Object.freeze({
  car:[["front-left,front-right","front"],["rear-left,rear-right","rear"],["front-left,rear-left","side","left"],["front-right,rear-right","side","right"]],
  trike:[["rear-left,rear-right","rear"],["front,rear-left","side","left"],["front,rear-right","side","right"]],
  reversedTrike:[["front-left,front-right","front"],["front-left,rear","side","left"],["front-right,rear","side","right"]]
});
// What the unsupported corners amount to. Cycles tumble as an end drop when a
// wheel goes over (front wheel front first). Trikes are treated like cars: one
// wheel over is the single-corner penalty. Any other set of two or more
// corners is left to the GM ("unclear").
export function classifyEdgeDrop({family="car",reversed=false,off=[]}) {
  const all=supportCorners({family,reversed}),set=all.filter(corner=>off.includes(corner));
  if(!set.length)return {kind:"none"};
  if(set.length===all.length)return {kind:"full"};
  if(family==="cycle")return {kind:set[0]};
  if(set.length===1)return {kind:"singleCorner",corner:set[0]};
  const key=set.join(","),match=KEYS[family==="trike"?(reversed?"reversedTrike":"trike"):"car"].find(([corners])=>corners===key);
  return match?{kind:match[1],...(match[2]?{side:match[2]}:{})}:{kind:"unclear",corners:set};
}

// Traces the support corners along a move's poses. `off` maps each corner
// already over an edge to that edge's id. A corner goes over when it crosses
// an edge onto its drop side and is back when it crosses that same edge back.
// The trace stops at the first pose where the corners over amount to a drop
// (anything but none or a single corner): the vehicle goes over there.
// Returns the corners over at the end (or the stop), the single corners that
// went over during the move (each is a fresh drop) and the drop, if any.
export function traceEdgeSupport({poses,length,width,family="car",reversed=false,edges=[],off={}}) {
  const now={...off},dropped=[],returned=[];
  let previous=supportPoints(poses[0],length,width,{family,reversed});
  for(let index=1;index<poses.length;index++) {
    const points=supportPoints(poses[index],length,width,{family,reversed});
    const step=[];
    for(const corner of Object.keys(points)) {
      if(now[corner]!=null) {
        const edge=edges.find(entry=>entry.id===now[corner]);
        if(edge&&edgeCrossing(edge,previous[corner],points[corner])===-1){delete now[corner];returned.push(corner);}
        continue;
      }
      const edge=edges.find(entry=>edgeCrossing(entry,previous[corner],points[corner])===1);
      if(edge){now[corner]=edge.id;step.push({corner,edge:edge.id});}
    }
    // Whether a corner went over alone is judged once the whole step is done.
    for(const entry of step)dropped.push({...entry,alone:Object.keys(now).length===1});
    const outcome=classifyEdgeDrop({family,reversed,off:Object.keys(now)});
    if(!["none","singleCorner"].includes(outcome.kind))return {off:now,dropped,returned,drop:{...outcome,index,edges:[...new Set(Object.values(now))]}};
    previous=points;
  }
  return {off:now,dropped,returned,drop:null};
}

// Under the optional rule set from Uncle Albert's Catalog From Hell (1992), p. 150 (#37), a vehicle falls once
// `fallsAt` of its wheel positions are over an edge, and until then keeps driving with some of them off. The same
// trace as above, stopping at the first pose where that many are off because one went over on that step. `went`
// are the positions that went over before that (each a hazard for the caller to roll); `fall` is {index, edges}.
// A vehicle already that far over when the move starts was stuck on the edge: it falls at the move's end unless
// the move brought enough positions back. With `stop` false the trace goes on to the end of the move, for a vehicle
// that stopped on the edge where the move ended: `off` is then what is over the edge there.
export function traceWheelPositions({poses,length,width,family="car",reversed=false,edges=[],off={},fallsAt,stop=true}) {
  const now={...off},went=[],returned=[],held=Object.keys(now).length>=fallsAt;let fall=null;
  let previous=supportPoints(poses[0],length,width,{family,reversed});
  for(let index=1;index<poses.length;index++) {
    const points=supportPoints(poses[index],length,width,{family,reversed}),step=[];
    for(const corner of Object.keys(points)) {
      if(now[corner]!=null) {
        const edge=edges.find(entry=>entry.id===now[corner]);
        if(edge&&edgeCrossing(edge,previous[corner],points[corner])===-1){delete now[corner];returned.push(corner);}
        continue;
      }
      const edge=edges.find(entry=>edgeCrossing(entry,previous[corner],points[corner])===1);
      if(edge){now[corner]=edge.id;step.push({corner,edge:edge.id});}
    }
    if(!fall&&Object.keys(now).length>=fallsAt&&(step.length||(held&&index===poses.length-1))) {
      fall={index,edges:[...new Set(Object.values(now))]};
      if(stop)return {off:now,went,returned,fall};
    }
    if(!fall)went.push(...step);
    previous=points;
  }
  return {off:now,went,returned,fall};
}
// A vehicle that comes down from the air with an edge under it: the wheel positions over an edge, as
// [{corner, edge}]. `points` are supportPoints'. Edges are segments, so each wheel is judged by what lies between
// it and the others, never by which side of an edge's whole line it is on. Wheels with no edge between them stand
// on the same ground. A group of wheels is over an edge when the way to it from another wheel crosses that edge
// onto its drop side. So a wheel past the end of an edge, or beside the inner corner of a pit, is not counted,
// and the far wheel of a vehicle hanging over an outer corner is.
export function positionsOverEdges(edges,points) {
  const names=Object.keys(points),group=Object.fromEntries(names.map(name=>[name,name]));
  const crossed=(first,second)=>edges.find(edge=>edgeCrossing(edge,points[first],points[second])!==0)??null;
  for(const first of names)for(const second of names)if(first<second&&!crossed(first,second)){const from=group[second],to=group[first];for(const name of names)if(group[name]===from)group[name]=to;}
  // The edge each group lies beyond, from any wheel outside it.
  const over={},direct={};
  for(const first of names)for(const second of names) {
    if(group[first]===group[second])continue;
    const edge=edges.find(entry=>edgeCrossing(entry,points[first],points[second])===1);
    if(edge){over[group[second]]??=edge.id;direct[second]??=edge.id;}
  }
  return names.filter(name=>over[group[name]]!==undefined).map(corner=>({corner,edge:direct[corner]??over[group[corner]]}));
}
// Catalog p. 150 (#610). Only a vehicle actually stuck on the edge is knocked
// off it. Multiple wheel positions may refer to the same drop.
export function stuckEdgeDrop(value,scene,edges) {
  const wheels=readEdgeWheels(value);
  if(!wheels?.stuck)return null;
  if(wheels.scene!==scene)throw new Error("the recorded edge is in another scene");
  const ids=[...new Set(wheels.off.map(entry=>entry.edge))];
  const heights=ids.map(id=>{
    const edge=edges.find(entry=>entry.id===id);
    if(!edge)throw new Error("Wall "+id+" is missing or no longer an edge on this level");
    return edge.height;
  });
  if(new Set(heights).size!==1)throw new Error("the recorded edges have different heights");
  return {edges:ids,height:heights[0]};
}

// The saved record of wheel positions over an edge under that rule set: {scene, off: [{corner, edge}], stuck}.
// `stuck`: the vehicle stopped on the edge when it would have fallen.
export function readEdgeWheels(value) {
  if(value==null)return null;
  if(typeof value!=="object"||Array.isArray(value)||typeof value.scene!=="string"||!Array.isArray(value.off)||!value.off.length||!value.off.every(entry=>entry&&typeof entry.corner==="string"&&typeof entry.edge==="string")||(value.stuck!==undefined&&value.stuck!==true))throw new Error("The saved record of wheels over an edge is unsupported; the GM should review it.");
  return {scene:value.scene,off:value.off.map(({corner,edge})=>({corner,edge})),...(value.stuck?{stuck:true}:{})};
}

// The saved single-corner record: {corner, edge (Wall id), scene (Scene id)}.
export function readEdgeCorner(value) {
  if(value==null)return null;
  if(typeof value!=="object"||typeof value.corner!=="string"||typeof value.edge!=="string"||typeof value.scene!=="string")throw new Error("The saved edge-corner record is unsupported; the GM should review it.");
  return {corner:value.corner,edge:value.edge,scene:value.scene};
}
