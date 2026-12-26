// SPDX-License-Identifier: GPL-3.0-only
// Armor locations of long vehicles (issue #28; Compendium 1990 pp. 59 and 63-64, in our words).
// - A long vehicle (a 30-foot or 40-foot bus, a big trailer, a car trailer of 20 feet or more) is armored in ten
//   places, not six: front, back, and the left side, right side, top and underbody each split into a front half
//   and a back half (p. 63).
// - Whoever attacks a side, the top or the underbody names the half (p. 59).
// - Each half of a side has its own arc, found from the dots on the counter's long edges: one at the middle of each
//   edge and one at the middle of each half (p. 64, read from the diagram). A straight edge from the dot at the
//   middle of the opposite half through each end of the near half bounds that half's arc, so the two halves' arcs
//   overlap beyond the middle. The front and back arcs are bounded by the same lines through the corners.
// - A shot at a half the firer can see from outside its arc is at -2 (p. 59).
// Sacha, 2026-12-25: the four extra places are new optional fields on the vehicle record that stay empty on every
// other vehicle. On a long vehicle the six older fields hold the front, the back and the four front halves.
// No long body is offered yet: the bodies named in LONG_BODIES arrive with their own design rules.

export const BASE_FACINGS=Object.freeze(["front","rear","left","right","top","underbody"]);
export const BACK_FACINGS=Object.freeze(["leftBack","rightBack","topBack","underbodyBack"]);
export const LONG_FACINGS=Object.freeze([...BASE_FACINGS,...BACK_FACINGS]);
export const LONG_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:63});
// The bodies armored in ten places (p. 64: the two long buses). Trailers join them with their own step.
export const LONG_BODIES=Object.freeze(["bus30","bus40"]);
export const isLongBody=body=>LONG_BODIES.includes(body);
// The body armor places a body has: six, or ten for a long body.
export const bodyFacings=body=>isLongBody(body)?LONG_FACINGS:BASE_FACINGS;
// Where a weapon bought for a body may be mounted from the sheet: the four sides and a turret, and on a long body
// the back half of each long side as well (p. 64).
export const purchaseMounts=body=>isLongBody(body)?["front","rear","left","leftBack","right","rightBack","turret"]:["front","rear","left","right","turret"];
// The back half that goes with a front half, and the reverse.
const BACK_OF=Object.freeze({left:"leftBack",right:"rightBack",top:"topBack",underbody:"underbodyBack"});
const FRONT_OF=Object.freeze(Object.fromEntries(Object.entries(BACK_OF).map(([front,back])=>[back,front])));
export const isBackHalf=facing=>Object.hasOwn(FRONT_OF,facing);
// The side, top or underbody a place belongs to: "leftBack" is part of the left side.
export const facingSurface=facing=>FRONT_OF[facing]??facing;
// A surface's half on a long body ("left","back" gives "leftBack"); the front and rear have no halves.
export const facingHalf=(surface,half)=>half==="back"&&Object.hasOwn(BACK_OF,surface)?BACK_OF[surface]:surface;
const OPPOSITE=Object.freeze({front:"rear",rear:"front",left:"right",right:"left",top:"underbody",underbody:"top",leftBack:"rightBack",rightBack:"leftBack",topBack:"underbodyBack",underbodyBack:"topBack"});
// The place damage leaves by after crossing the vehicle: the same half on the other side.
export const oppositeFacing=facing=>OPPOSITE[facing];
// Our name for a place. On a long body the six older places are the front, the back and the front halves.
export function facingLabel(facing,long=false) {
  if(facing==="rear")return long?"back":"rear";
  if(!long||facing==="front")return facing;
  return `${isBackHalf(facing)?"back":"front"} ${facingSurface(facing)}`;
}

// The places on a long counter's edge whose arc holds a point (p. 64). `forward` and `right` are the point's offsets
// from the counter's centre along and across it, in the units of `length` and `width`.
const ARC_PLACES=Object.freeze(["front","rear","left","leftBack","right","rightBack"]);
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const EPSILON=1e-9;
// Whether the point lies in the wedge from `apex` between the rays through `first` and `second`.
function inWedge(apex,first,second,point) {
  const a=[first[0]-apex[0],first[1]-apex[1]],b=[second[0]-apex[0],second[1]-apex[1]],p=[point[0]-apex[0],point[1]-apex[1]],turn=Math.sign(cross(a,b));
  return turn*cross(a,p)>=-EPSILON&&turn*cross(p,b)>=-EPSILON&&a[0]*p[0]+a[1]*p[1]+b[0]*p[0]+b[1]*p[1]>=-EPSILON;
}
export function longCounterArcs({forward,right},{length,width}) {
  for(const value of [forward,right,length,width])if(!Number.isFinite(value))throw new RangeError("A long counter's arcs need finite numbers.");
  if(length<=0||width<=0)throw new RangeError("A long counter needs a length and a width.");
  const h=length/2,q=length/4,w=width/2,point=[forward,right];
  // [apex, first end, second end] as [forward, right] pairs.
  const wedges={front:[[3*length/8,0],[h,-w],[h,w]],rear:[[-3*length/8,0],[-h,-w],[-h,w]],
    right:[[q,-w],[0,w],[h,w]],rightBack:[[-q,-w],[-h,w],[0,w]],left:[[q,w],[0,-w],[h,-w]],leftBack:[[-q,w],[-h,-w],[0,-w]]};
  return ARC_PLACES.filter(place=>inWedge(...wedges[place],point));
}
// Whether a point outside the counter has a line of sight to a place on its edge: it is beyond that edge's line.
export function longPlaceVisible(place,{forward,right},{length,width}) {
  const h=length/2,w=width/2;
  return place==="front"?forward>=h-EPSILON:place==="rear"?forward<=-h+EPSILON:["right","rightBack"].includes(place)?right>=w-EPSILON:["left","leftBack"].includes(place)?right<=-w+EPSILON:false;
}
// A point's offsets from a counter's centre, along its heading and to its right. Poses use north at zero and
// clockwise rotation, as module/rules/geometry.mjs does.
export function longCounterOffset(counter,point) {
  const angle=counter.rotation*Math.PI/180,dx=point.x-counter.x,dy=point.y-counter.y;
  return {forward:dx*Math.sin(angle)-dy*Math.cos(angle),right:dx*Math.cos(angle)+dy*Math.sin(angle)};
}
export const OUT_OF_ARC=-2;
// The to-hit change for aiming at a place on a long counter from a point: 0 inside the place's arc, -2 outside it.
// Throws when the place is hidden from the point.
export function longAimModifier(place,point,size) {
  if(!ARC_PLACES.includes(place))throw new RangeError(`Invalid long-counter place: ${place}`);
  // The arcs first: they refuse numbers that are not a counter and a point.
  const arcs=longCounterArcs(point,size);
  if(!longPlaceVisible(place,point,size))throw new Error("The requested armor facing is hidden from this attacker.");
  return arcs.includes(place)?0:OUT_OF_ARC;
}
// A shot at a long vehicle's body from a person on foot or a tripod weapon: the place it strikes, whether the firer
// can see it, and the -2 for a place seen from outside its arc (pp. 59, 64). `requested` is the place the firer
// named, if any. `counter` and `firer` are poses, and `size` the counter's length and width.
export const LONG_AIM_PLACES=ARC_PLACES;
export function longAim(counter,firer,size,requested) {
  const point=longCounterOffset(counter,firer),side=requested??longDefaultPlace(point,size);
  if(!ARC_PLACES.includes(side))throw new RangeError(`Invalid target facing: ${side}`);
  const visible=longPlaceVisible(side,point,size);
  return {side,visible,modifier:visible&&!longCounterArcs(point,size).includes(side)?OUT_OF_ARC:0};
}
// The place a shot strikes when the firer names none: the first place whose arc holds the firer, front and back first.
export const longDefaultPlace=(point,size)=>longCounterArcs(point,size)[0]??ARC_PLACES.find(place=>longPlaceVisible(place,point,size))??"front";
