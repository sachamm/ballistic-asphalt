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
//
// A ten-wheel truck (pp. 60-62; the truck record sheet on p. 103) is a cab with a load bed behind it, each armored
// in six places. Its record uses the same ten fields, read as the cab's front, sides, top and underbody, the bed's
// sides, top and underbody, and the bed's back, and two more of its own: the cab's back and the bed's front.
// - The cab's arcs and the bed's arcs are found from each section's own diagonals (p. 61, read from the diagram).
// - The bed stands taller than the cab, so its front can be hit from ahead of the truck, and it hides the cab's
//   back unless it is an open bed (pp. 29, 60-61).

import {BOAT_BASE_FACINGS,YACHT_BASE_FACINGS,WATERCRAFT_FACINGS,isBoatHull,isWatercraftFrame} from "./boats.mjs";
import {isOversizedHover} from "./hovercraft.mjs";

export const BASE_FACINGS=Object.freeze(["front","rear","left","right","top","underbody"]);
export const BACK_FACINGS=Object.freeze(["leftBack","rightBack","topBack","underbodyBack"]);
export const LONG_FACINGS=Object.freeze([...BASE_FACINGS,...BACK_FACINGS]);
export const LONG_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:63});
// The bodies armored in ten places (p. 64: the two long buses). Trailers join them with their own step.
// The cabs of ten-wheel trucks are long bodies too: the bed takes the place of the back half.
export const TRUCK_BODIES=Object.freeze(["cabOverEngine","cabLongHood"]);
export const isTruckBody=body=>TRUCK_BODIES.includes(body);
export const CAR_TRAILER_LONG_BODIES=Object.freeze(["trailer20Van","trailer20Flatbed","trailer25Van","trailer25Flatbed","trailer30Van","trailer30Flatbed"]);
export const SEMI_TRAILER_LONG_BODIES=Object.freeze(["semiFlatbed","semiDualFlatbed","semiVan","semiReefer","semiTanker","semiDumper"]);
export const LONG_BODIES=Object.freeze(["bus30","bus40",...TRUCK_BODIES]);
export const isLongBody=body=>LONG_BODIES.includes(body)||CAR_TRAILER_LONG_BODIES.includes(body)||SEMI_TRAILER_LONG_BODIES.includes(body);
// A truck's two extra places, and all twelve. Every place a record can hold is in RECORD_FACINGS.
export const TRUCK_EXTRA_FACINGS=Object.freeze(["cabBack","bedFront"]);
export const TRUCK_FACINGS=Object.freeze([...LONG_FACINGS,...TRUCK_EXTRA_FACINGS]);
export const RECORD_FACINGS=TRUCK_FACINGS;
// Boat deck armor locations (Compendium 1990 p. 67): additive fields stored alongside land facings on VehicleData.
export const BOAT_DECK_FACINGS=Object.freeze(["deck","deckBack"]);
export const BOAT_ALL_FACINGS=Object.freeze([...BOAT_BASE_FACINGS,"top","deck"]);
export const YACHT_ALL_FACINGS=Object.freeze([...YACHT_BASE_FACINGS,"top","topBack","deck","deckBack"]);
export const ARMOR_RECORD_FACINGS=Object.freeze([...RECORD_FACINGS,...BOAT_DECK_FACINGS]);
export const isYachtBody=body=>body==="yacht";
// Which of a truck's places belong to the cab and which to the bed.
export const CAB_FACINGS=Object.freeze(["front","left","right","top","underbody","cabBack"]);
export const BED_FACINGS=Object.freeze(["bedFront","leftBack","rightBack","topBack","underbodyBack","rear"]);
export const isBedFacing=facing=>BED_FACINGS.includes(facing);
// A bed that stands above the cab: every bed but the open one (p. 61). No bed at all hides nothing either.
export const TALL_BEDS=Object.freeze(["box","chilled","tank","tipper"]);
export const tallBed=bed=>TALL_BEDS.includes(bed);
// The front share of a truck's counter that is its cab: 7.5 feet of 22.5 (p. 61's diagram; every bed is 15 feet).
export const TRUCK_CAB_SHARE=1/3;
// The body armor places a body has: six, ten for a long bus or oversized hovercraft, twelve for a truck, or the water-body set.
export const bodyFacings=body=>{
  if(isWatercraftFrame(body))return WATERCRAFT_FACINGS;
  if(isYachtBody(body))return YACHT_ALL_FACINGS;
  if(isBoatHull(body))return BOAT_ALL_FACINGS;
  return isTruckBody(body)?TRUCK_FACINGS:isLongBody(body)||isOversizedHover(body)?LONG_FACINGS:BASE_FACINGS;
};
// A counter's length and width as the arc rules below take them. A truck's also carries the length of its cab and
// its bed, which decide its arcs and what can be seen.
export const counterLayout=(body,length,width,bed="")=>isTruckBody(body)?{length,width,cab:length*TRUCK_CAB_SHARE,bed}:{length,width};
// Where a weapon bought for a body may be mounted from the sheet: the four sides and a turret, and on a long body
// the back half of each long side as well (p. 64).
export const purchaseMounts=body=>isLongBody(body)||isOversizedHover(body)?["front","rear","left","leftBack","right","rightBack","turret"]:["front","rear","left","right","turret"];
// The back half that goes with a front half, and the reverse.
const BACK_OF=Object.freeze({left:"leftBack",right:"rightBack",top:"topBack",underbody:"underbodyBack",deck:"deckBack"});
const FRONT_OF=Object.freeze(Object.fromEntries(Object.entries(BACK_OF).map(([front,back])=>[back,front])));
export const isBackHalf=facing=>Object.hasOwn(FRONT_OF,facing);
// The side, top or underbody a place belongs to: "leftBack" is part of the left side.
export const facingSurface=facing=>FRONT_OF[facing]??facing;
// The face of the whole counter a place lies on: a truck's cab back counts with the rear and its bed front with
// the front, wherever a rule asks about the counter's four faces.
export const counterFace=facing=>facing==="cabBack"?"rear":facing==="bedFront"?"front":facingSurface(facing);
// The places a contact on a counter may be given by name. `long` is false, true (or a plain size) for a long body
// divided at its middle, or a truck's counter layout; a bare cab has no bed places and is met from behind on its back.
export const contactPlaces=long=>!long?BASE_FACINGS:long.cab!==undefined&&!long.bed?[...BASE_FACINGS.filter(face=>face!=="rear"),"cabBack"]:[...BASE_FACINGS,"leftBack","rightBack"];
// A surface's half on a long body ("left","back" gives "leftBack"); the front and rear have no halves.
export const facingHalf=(surface,half)=>half==="back"&&Object.hasOwn(BACK_OF,surface)?BACK_OF[surface]:surface;
// A truck's cab back and bed front face each other across the join: what crosses the cab from its back leaves by
// its front, and what crosses the bed from its front leaves by its back.
const TRUCK_LABELS=Object.freeze({front:"cab front",left:"cab left",right:"cab right",top:"cab top",underbody:"cab underbody",cabBack:"cab back",
  bedFront:"bed front",leftBack:"bed left",rightBack:"bed right",topBack:"bed top",underbodyBack:"bed underbody",rear:"bed back"});
const OPPOSITE=Object.freeze({front:"rear",rear:"front",left:"right",right:"left",top:"underbody",underbody:"top",leftBack:"rightBack",rightBack:"leftBack",topBack:"underbodyBack",underbodyBack:"topBack",cabBack:"front",bedFront:"rear",deck:"underbody",deckBack:"underbodyBack"});
// The place damage leaves by after crossing the vehicle: the same half on the other side.
export const oppositeFacing=facing=>OPPOSITE[facing];
// On a truck the cab and the bed are crossed apart: what enters the cab's front leaves by the cab's back, and what
// enters the bed's back leaves by the bed's front. Sides, tops and underbodies cross their own section as above.
const TRUCK_OPPOSITE=Object.freeze({front:"cabBack",cabBack:"front",rear:"bedFront",bedFront:"rear"});
export const sectionOpposite=(facing,body)=>isTruckBody(body)&&Object.hasOwn(TRUCK_OPPOSITE,facing)?TRUCK_OPPOSITE[facing]:OPPOSITE[facing];
// A place at one end of its section, as a front or a rear is: a hit there works through what is inside in order.
export const isEndFacing=facing=>["front","rear","cabBack","bedFront"].includes(facing);
// What a weapon's firing point needs to know of a body (module/rules/line-of-fire.mjs).
export const mountLayout=body=>({long:isLongBody(body)||isOversizedHover(body),truck:isTruckBody(body)});
// How far ahead of a long counter's middle its back section begins: the middle itself, or a truck's join.
export const backSectionStart=size=>isTruckLayout(size)?size.length/2-size.cab:0;
// The place a contact on a long counter's `face` strikes, `forward` of its middle (issue #22). A side is named by
// the section the contact lies on, the front one when it is exactly between. A bare cab has no bed: behind the
// join there is only its frame, so a side contact strikes the cab's side and one from behind the cab's back.
export function contactPlace(face,forward,size) {
  if(isTruckLayout(size)&&!size.bed)return face==="rear"?"cabBack":face;
  if(face!=="left"&&face!=="right")return face;
  return forward<backSectionStart(size)-EPSILON?facingHalf(face,"back"):face;
}
// Our name for a place. On a long body the six older places are the front, the back and the front halves.
// `long` is true for a long body; for a truck it is "truck" or the truck's counter layout, and the place is named
// for the cab or the bed.
export function facingLabel(facing,long=false) {
  if((long==="truck"||long?.cab!==undefined)&&Object.hasOwn(TRUCK_LABELS,facing))return TRUCK_LABELS[facing];
  if(facing==="rear")return long?"back":"rear";
  if(!long||facing==="front")return facing;
  return `${isBackHalf(facing)?"back":"front"} ${facingSurface(facing)}`;
}
// Our name for a place on a body: a truck's are named for its cab and its bed, a yacht's or oversized hovercraft's split front/back.
export const placeLabel=(facing,body)=>facingLabel(facing,isTruckBody(body)?"truck":isLongBody(body)||isYachtBody(body)||isOversizedHover(body));

// The places on a long counter's edge whose arc holds a point (p. 64). `forward` and `right` are the point's offsets
// from the counter's centre along and across it, in the units of `length` and `width`.
const ARC_PLACES=Object.freeze(["front","rear","left","leftBack","right","rightBack"]);
// A truck's counter has two more: the cab's back and the bed's front, which face each other.
const EPSILON=1e-9;
const TRUCK_ARC_PLACES=Object.freeze([...ARC_PLACES,...TRUCK_EXTRA_FACINGS]);
const isTruckLayout=size=>size?.cab!==undefined;
const arcPlaces=size=>isTruckLayout(size)?TRUCK_ARC_PLACES:ARC_PLACES;
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
// Whether the point lies in the wedge from `apex` between the rays through `first` and `second`.
function inWedge(apex,first,second,point) {
  const a=[first[0]-apex[0],first[1]-apex[1]],b=[second[0]-apex[0],second[1]-apex[1]],p=[point[0]-apex[0],point[1]-apex[1]],turn=Math.sign(cross(a,b));
  return turn*cross(a,p)>=-EPSILON&&turn*cross(p,b)>=-EPSILON&&a[0]*p[0]+a[1]*p[1]+b[0]*p[0]+b[1]*p[1]>=-EPSILON;
}
export function longCounterArcs({forward,right},size) {
  const {length,width}=size;
  for(const value of [forward,right,length,width])if(!Number.isFinite(value))throw new RangeError("A long counter's arcs need finite numbers.");
  if(length<=0||width<=0)throw new RangeError("A long counter needs a length and a width.");
  const h=length/2,q=length/4,w=width/2,point=[forward,right];
  if(isTruckLayout(size)) {
    if(!Number.isFinite(size.cab)||size.cab<=0||size.cab>=length)throw new RangeError("A truck's cab is shorter than its counter.");
    // Each section's arcs meet at its own middle and run through its own corners (p. 61). `join` is where the
    // cab ends and the bed begins.
    const join=h-size.cab,cab=[h-size.cab/2,0],bed=[(join-h)/2,0];
    const sections={front:[cab,[h,-w],[h,w]],right:[cab,[join,w],[h,w]],left:[cab,[join,-w],[h,-w]],cabBack:[cab,[join,-w],[join,w]],
      bedFront:[bed,[join,-w],[join,w]],rightBack:[bed,[-h,w],[join,w]],leftBack:[bed,[-h,-w],[join,-w]],rear:[bed,[-h,-w],[-h,w]]};
    return TRUCK_ARC_PLACES.filter(place=>inWedge(...sections[place],point));
  }
  // [apex, first end, second end] as [forward, right] pairs.
  const wedges={front:[[3*length/8,0],[h,-w],[h,w]],rear:[[-3*length/8,0],[-h,-w],[-h,w]],
    right:[[q,-w],[0,w],[h,w]],rightBack:[[-q,-w],[-h,w],[0,w]],left:[[q,w],[0,-w],[h,-w]],leftBack:[[-q,w],[-h,-w],[0,-w]]};
  return ARC_PLACES.filter(place=>inWedge(...wedges[place],point));
}
// Whether a point outside the counter has a line of sight to a place on its edge: it is beyond that edge's line.
export function longPlaceVisible(place,{forward,right},size) {
  const {length,width}=size,h=length/2,w=width/2;
  // A truck's bed front shows over the cab to anyone ahead of the truck, when the bed is a tall one; its cab back
  // shows to anyone behind the join, when no tall bed stands in the way.
  if(place==="bedFront")return isTruckLayout(size)&&tallBed(size.bed)&&forward>=h-EPSILON;
  if(place==="cabBack")return isTruckLayout(size)&&!tallBed(size.bed)&&forward<=h-size.cab+EPSILON;
  // A bare cab has no bed to hit: behind it there is only the frame.
  if(isTruckLayout(size)&&!size.bed&&["rear","leftBack","rightBack"].includes(place))return false;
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
  if(!arcPlaces(size).includes(place))throw new RangeError(`Invalid long-counter place: ${place}`);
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
  if(!arcPlaces(size).includes(side))throw new RangeError(`Invalid target facing: ${side}`);
  const visible=longPlaceVisible(side,point,size);
  return {side,visible,modifier:visible&&!longCounterArcs(point,size).includes(side)?OUT_OF_ARC:0};
}
// The place a shot strikes when the firer names none: the first place whose arc holds the firer, front and back first.
// On a truck a place whose arc holds the firer may still be hidden (the cab's back behind a tall bed), so only the
// places in view are taken.
export const longDefaultPlace=(point,size)=>longCounterArcs(point,size).find(place=>!isTruckLayout(size)||longPlaceVisible(place,point,size))??arcPlaces(size).find(place=>longPlaceVisible(place,point,size))??"front";
