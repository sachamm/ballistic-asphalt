// SPDX-License-Identifier: GPL-3.0-only
// The canvas side of the movement preview (issue #818; docs/planning/ui-ux-plan.md, 5.3): one client-side PIXI
// graphic on the controls layer, drawn from a plan the shared planner already made. It calculates no move, writes
// no document and is never seen by other clients. At most one graphic exists; each sheet (`origin`) keeps one
// request, and the newest one the canvas can draw is shown. The graphic takes no pointer events.
//
// Everything is drawn as polygons, so the shapes can be checked without a canvas: a dark halo under an amber
// dashed line along the path of the counter's centre, the counter's outline where the move ends, a chevron at its
// nose, and a hollow diamond on each hazard the caller names. The caller names only hazards its user may see.

import {counterCorners,counterPoint} from "../rules/geometry.mjs";

const HALO=0x101824,PATH=0xf0ac52;
// Pixels: a dash and the gap after it, the spacing of points along a dash, and half the width of each band.
const DASH=12,GAP=8,STEP=4,HALF_PATH=1.5,HALF_HALO=3.5,PIN=10;

const requests=new Map();
let shown=null;

const usable=graphic=>Boolean(graphic)&&!graphic.destroyed;
// The canvas can show `spec`: on its scene, with a controls layer, and not torn down.
const drawable=spec=>Boolean(spec&&globalThis.canvas&&canvas.ready!==false&&canvas.scene?.id===spec.sceneId&&canvas.controls);
const published=()=>globalThis.game?.ballisticAsphalt;

const number=value=>String(Number(Number(value).toFixed(3)));
const inches=value=>`${Number(value).toFixed(1)}"`;
/** The pill beside the previewed counter: difficulty, then movement used of the phase's allowance. "" without them. */
export function movementOverlayLabel({difficulty,spent,allowance}={}) {
  return [difficulty,spent,allowance].every(Number.isFinite)?`D${number(difficulty)} · ${inches(spent)}/${inches(allowance)}`:"";
}

// Points along a line of pixel points, by distance from its start.
function measured(all) {
  // A pose that only turns on the spot adds no length: repeated points are passed over.
  const points=all.filter((point,index)=>index===0||Math.hypot(point.x-all[index-1].x,point.y-all[index-1].y)>1e-9),at=[0];
  for(let index=1;index<points.length;index++)at.push(at[index-1]+Math.hypot(points[index].x-points[index-1].x,points[index].y-points[index-1].y));
  const total=at.at(-1)??0;
  const point=distance=>{
    let index=1;
    while(index<points.length-1&&at[index]<distance)index++;
    const a=points[index-1],b=points[index],span=at[index]-at[index-1],t=span>0?Math.min(1,Math.max(0,(distance-at[index-1])/span)):0;
    const dx=span>0?(b.x-a.x)/span:0,dy=span>0?(b.y-a.y)/span:0;
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,nx:-dy,ny:dx};
  };
  return {total,point};
}
// A band of the given half-width from `from` to `to` along the line: one side out, the other back.
function band(line,from,to,half) {
  const stops=[];
  for(let distance=from;distance<to;distance+=STEP)stops.push(line.point(distance));
  stops.push(line.point(to));
  return [...stops.map(stop=>[stop.x+stop.nx*half,stop.y+stop.ny*half]),...stops.reverse().map(stop=>[stop.x-stop.nx*half,stop.y-stop.ny*half])].flat();
}
const flat=points=>points.flatMap(point=>[point.x,point.y]);

/**
 * The polygons of one preview, in drawing order, in scene pixels. `pose`, `path` and `hazards` are in inches;
 * `scale` is pixels per inch. Each is {role, points:[x,y,...], stroke:{width,color,alpha}|null, fill:{color,alpha}|null}.
 */
export function movementOverlayShapes({scale,length,width,pose,path=[],hazards=[]}) {
  for(const value of [scale,length,width,pose?.x,pose?.y,pose?.rotation])if(!Number.isFinite(value))throw new RangeError("A movement overlay needs a finite pose, counter size and scale.");
  const pixels=point=>({x:point.x*scale,y:point.y*scale}),shapes=[];
  const line=measured(path.filter(step=>Number.isFinite(step?.x)&&Number.isFinite(step?.y)).map(pixels));
  const dashes=[];
  for(let from=0;line.total-from>1e-6;from+=DASH+GAP)dashes.push([from,Math.min(line.total,from+DASH)]);
  for(const [from,to] of dashes)shapes.push({role:"path-halo",points:band(line,from,to,HALF_HALO),stroke:null,fill:{color:HALO,alpha:0.85}});
  for(const [from,to] of dashes)shapes.push({role:"path",points:band(line,from,to,HALF_PATH),stroke:null,fill:{color:PATH,alpha:1}});
  const outline=flat(counterCorners(pose,length,width).map(pixels));
  shapes.push({role:"footprint-halo",points:outline,stroke:{width:7,color:HALO,alpha:0.85},fill:null});
  shapes.push({role:"footprint",points:outline,stroke:{width:3,color:PATH,alpha:0.95},fill:{color:PATH,alpha:0.15}});
  // The chevron lies inside the outline, its tip on the middle of the front edge.
  const reach=Math.min(length,width)*0.35;
  shapes.push({role:"nose",points:flat([counterPoint(pose,length/2),counterPoint(pose,length/2-reach,reach*0.7),counterPoint(pose,length/2-reach*0.55),counterPoint(pose,length/2-reach,-reach*0.7)].map(pixels)),
    stroke:{width:1,color:HALO,alpha:0.85},fill:{color:PATH,alpha:0.95}});
  for(const hazard of hazards) {
    if(!Number.isFinite(hazard?.x)||!Number.isFinite(hazard?.y))continue;
    const {x,y}=pixels(hazard),points=[x,y-PIN,x+PIN,y,x,y+PIN,x-PIN,y];
    shapes.push({role:"pin-halo",points,stroke:{width:6,color:HALO,alpha:0.85},fill:null});
    shapes.push({role:"pin",points,stroke:{width:2,color:PATH,alpha:1},fill:null});
  }
  return shapes;
}

function remove() {
  // A canvas teardown may already have destroyed the graphic with its layer. Whatever is published as the
  // current preview goes with it, once.
  for(const graphic of new Set([shown?.graphic,published()?.preview]))if(usable(graphic))graphic.destroy({children:true});
  shown=null;
  if(published())published().preview=null;
}

function draw(spec) {
  const graphic=new PIXI.Graphics();
  graphic.eventMode="none";
  for(const shape of movementOverlayShapes(spec)) {
    graphic.lineStyle(shape.stroke?.width??0,shape.stroke?.color??0,shape.stroke?.alpha??0);
    if(shape.fill)graphic.beginFill(shape.fill.color,shape.fill.alpha);
    graphic.drawPolygon(shape.points);
    if(shape.fill)graphic.endFill();
  }
  // The pill needs text; a canvas that offers none still gets the shapes, and the sheet's readout has the numbers.
  if(spec.label&&typeof globalThis.PIXI?.Text==="function"&&typeof graphic.addChild==="function") {
    const text=new PIXI.Text(spec.label,{fontFamily:"sans-serif",fontSize:14,fill:0xffffff,stroke:HALO,strokeThickness:4,align:"left"});
    text.eventMode="none";
    const corners=counterCorners(spec.pose,spec.length,spec.width);
    text.position.set(Math.max(...corners.map(corner=>corner.x))*spec.scale+8,Math.max(...corners.map(corner=>corner.y))*spec.scale+8);
    graphic.addChild(text);
  }
  return graphic;
}

// Shows the newest drawable request, keeping an unchanged graphic that is still on the current layer.
function render() {
  const pick=[...requests].reverse().find(([,spec])=>drawable(spec));
  if(!pick){remove();return;}
  const [origin,spec]=pick,key=JSON.stringify(spec);
  if(shown&&shown.key===key&&shown.origin===origin&&usable(shown.graphic)&&shown.graphic.parent===canvas.controls)return;
  remove();
  const graphic=draw(spec);
  canvas.controls.addChild(graphic);
  shown={key,origin,graphic};
  if(published())published().preview=graphic;
}

/**
 * Ask to show the preview `spec` for `origin` (none withdraws its request):
 * {sceneId, scale, length, width, pose, path, hazards, label}. Returns whether `origin`'s preview is the one shown.
 * The shown graphic is also published as game.ballisticAsphalt.preview.
 */
export function showMovementOverlay(spec,{origin}={}) {
  requests.delete(origin);
  if(spec)requests.set(origin,spec);
  render();
  return Boolean(spec&&shown)&&shown.origin===origin;
}

/**
 * Withdraw `origin`'s preview, or every preview when none is named: on closing a sheet, leaving its tab, a canvas
 * teardown, a scene or phase change, or a change to the previewed counter. Returns whether one was withdrawn.
 */
export function clearMovementOverlay({origin}={}) {
  const had=origin===undefined?requests.size>0||Boolean(shown)||usable(published()?.preview):requests.delete(origin);
  if(origin===undefined)requests.clear();
  render();
  return had;
}
