// SPDX-License-Identifier: GPL-3.0-only
// An opt-in picture of where one of a vehicle's weapons may fire (issue #818; docs/planning/ui-ux-plan.md, 5.3):
// one client-side PIXI graphic on the controls layer and a text readout that says the same. It is a preview only.
// It decides nothing, writes no document and is never seen by other clients; the attack itself checks arc, range
// and line of fire when it is made.
//
// The shape is not worked out again here. The plan asks the rules' own arc test (vehicleArc, with the turret's
// blocked ends) about points around the counter and outlines where it answers yes, so every mount the rules know
// is drawn as the rules read it: the four faces (bounded on standard rectangular counters by the two diagonal lines
// through opposite corners — e.g. ±26.565° front/rear and ±63.435° left/right for a 1"×0.5" car, and ±45° for a
// square cycle), a long counter's places, a truck's cab and bed, a trike's side guns, sponsons, pintles, sidecar
// turrets, and a turret that cannot fire past something standing in its way.
//
// Only a viewer who may inspect the vehicle's equipment (its owner or the GM) gets a plan. Anyone else gets the
// same notice as on the sheet, with nothing about the weapon or its mount in it.

import {attackModifiers} from "../rules/combat.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {placeLabel} from "../rules/armor-locations.mjs";
import {isCorner,cornerLabel,cornerDrop,cornerStream} from "../rules/corner-mounts.mjs";
import {equipmentInspector,DROPPED_KINDS,droppedFieldSize} from "../rules/equipment.mjs";
import {cloudStreamer} from "../rules/smoke-rockets.mjs";
import {BACK_TURRET,isTurretMount,turretBlockedEnd,turretBlockedMessage} from "../rules/turrets.mjs";
import {vehicleArc} from "../rules/vehicles.mjs";
import {WEAPON_CONCEALMENT_NOTICE} from "./weapon-concealment.mjs";

export const FIRING_ARC_PILL="PREVIEW ONLY";
export const FIRING_ARC_NOTE="Preview only: the attack itself checks arc, range and line of fire.";
// How far out the picture reaches, in inches, unless the weapon's own range is shorter.
export const FIRING_ARC_REACH=12;
// One test per degree around the counter, and per quarter inch outward; an edge between two tests is then narrowed.
const BEARINGS=360,RADIAL_STEP=0.25,NARROWING=12;

const ARC=0x52b4f0,BLOCKED=0xd94848,HALO=0x101824;
const number=value=>String(Number(Number(value).toFixed(2)));
const signed=value=>value>0?`+${value}`:String(value||0);
const refused=text=>({ready:false,text,overlay:null});

// Where `test` holds along each of the 360 rays from the counter's centre, as {near, far} in inches or null.
// Index 0 points along the counter's heading and the rest run clockwise.
function sweep(test,pose,reach) {
  const steps=Math.max(1,Math.round(reach/RADIAL_STEP));
  return Array.from({length:BEARINGS},(_,index)=>{
    const angle=(pose.rotation+index)*Math.PI/180,at=radius=>({x:pose.x+Math.sin(angle)*radius,y:pose.y-Math.cos(angle)*radius}),holds=radius=>test(at(radius));
    let first=0,last=0;
    for(let step=1;step<=steps;step++)if(holds(step*reach/steps)){first||=step;last=step;}
    if(!first)return null;
    // The edge lies between a radius where the test holds and its neighbour where it does not.
    const edge=(inside,outside)=>{for(let pass=0;pass<NARROWING;pass++){const middle=(inside+outside)/2;if(holds(middle))inside=middle;else outside=middle;}return inside;};
    const size=reach/steps,near=first===1&&holds(size/1000)?0:edge(first*size,(first-1)*size),far=last===steps?reach:edge(last*size,(last+1)*size);
    return {near,far};
  });
}
// Runs of neighbouring rays for which `has` holds, as lists of ray indexes in clockwise order (a run may pass the nose).
function runs(count,has) {
  const found=[];let run=null;
  for(let index=0;index<count;index++) {
    if(has(index)){if(!run)found.push(run=[]);run.push(index);}
    else run=null;
  }
  if(found.length>1&&has(0)&&has(count-1))found[0]=[...found.pop(),...found[0]];
  return found;
}
const whole=run=>run.length===BEARINGS;
const pointOn=(pose,index,radius)=>{const angle=(pose.rotation+index)*Math.PI/180;return [pose.x+Math.sin(angle)*radius,pose.y-Math.cos(angle)*radius];};
// Narrows a boundary bearing between a ray inside `test` and its neighbouring ray outside at `reach`, so diagonal
// corner boundaries (such as ±26.565° and ±63.435° on a 1"×0.5" car) trace directly through opposite counter corners.
function edgeAngle(test,pose,reach,inside,outside) {
  const holds=degrees=>{const angle=(pose.rotation+degrees)*Math.PI/180;return test({x:pose.x+Math.sin(angle)*reach,y:pose.y-Math.cos(angle)*reach});};
  for(let pass=0;pass<NARROWING;pass++){const middle=(inside+outside)/2;if(holds(middle))inside=middle;else outside=middle;}
  return inside;
}
// The outline of each region: its far edge clockwise, then its near edge back (the centre itself when it starts there).
function outlines(test,rays,pose,reach) {
  return runs(BEARINGS,index=>rays[index]!==null).map(run=>{
    const outer=run.flatMap(index=>pointOn(pose,index,rays[index].far)),centred=run.every(index=>rays[index].near===0);
    if(centred) {
      if(whole(run))return outer;
      const start=rays[run[0]].far>=reach-1e-9?edgeAngle(test,pose,reach,run[0],run[0]-1):run[0];
      const finish=rays[run.at(-1)].far>=reach-1e-9?edgeAngle(test,pose,reach,run.at(-1),run.at(-1)+1):run.at(-1);
      const lead=Math.abs(start-run[0])>1e-3?pointOn(pose,start,reach):[];
      const trail=Math.abs(finish-run.at(-1))>1e-3?pointOn(pose,finish,reach):[];
      return [...lead,...outer,...trail,pose.x,pose.y];
    }
    return [...outer,...[...run].reverse().flatMap(index=>pointOn(pose,index,rays[index].near))];
  });
}
// What the arc covers at the picture's edge, for the readout: [{from, to, span}] in degrees clockwise from the nose.
// Each end lies between a ray that reaches the edge and its neighbour that does not, and is narrowed like a radius.
function spans(test,rays,pose,reach) {
  return runs(BEARINGS,index=>rays[index]!==null&&rays[index].far>=reach-1e-9).map(run=>{
    if(whole(run))return {from:0,to:360,span:360};
    const rawFrom=edgeAngle(test,pose,reach,run[0],run[0]-1),rawTo=edgeAngle(test,pose,reach,run.at(-1),run.at(-1)+1);
    const from=Math.round(rawFrom*10)/10,to=Math.round(rawTo*10)/10;
    return {from:(from+360)%360,to:(to+360)%360,span:Math.round((run.length-1+(run[0]-rawFrom)+(rawTo-run.at(-1)))*10)/10};
  });
}
// The to-hit change for range, as the attack reads it: [{from, to, modifier}] in inches out to `reach`.
function rangeBands(reach) {
  const bands=[],modifier=range=>attackModifiers({range}).range||0;
  let from=0,current=modifier(0);
  for(let range=1;range<reach;range++){const next=modifier(range);if(next!==current){bands.push({from,to:range,modifier:current});from=range;current=next;}}
  bands.push({from,to:reach,modifier:current});
  return bands;
}
const bandsText=bands=>bands.map(band=>`${number(band.from)} to ${number(band.to)} in. ${signed(band.modifier)}`).join("; ");

const mountText=(data,body)=>isCorner(data.mount)?cornerLabel(data.mount):data.onSidecar?`sidecar ${data.mount}`:isTurretMount(data.mount)?(data.mount===BACK_TURRET?"back turret":"turret")
  :`${placeLabel(data.mount,body)}${data.sponson?" sponson":data.pintle?" pintle":""}`;

/**
 * The preview for one weapon: {ready, text, overlay}. `actor` is the vehicle, `weapon` one of its weapon Items,
 * `user` the viewer, and `counter` the vehicle's counter as {sceneId, scale, pose, length, width} with the pose and
 * sizes in inches and `scale` in pixels per inch. Not ready means nothing is drawn, and `text` says why.
 */
export function firingArcPlan({actor,weapon,user,counter}={}) {
  // The gate comes first: nothing about the weapon is read for a viewer who may not inspect the vehicle.
  if(actor?.type!=="vehicle"||!equipmentInspector(actor,user))return refused(WEAPON_CONCEALMENT_NOTICE);
  const data=weapon?.system??null,design=actor.system?.design,body=design?.body;
  if(weapon?.type!=="weapon"||!data||(weapon.parent&&weapon.parent!==actor))return refused("Choose one of this vehicle's weapons to preview its firing arc.");
  if(typeof body!=="string"||!body)return refused("This vehicle has no body to preview a firing arc from.");
  if(![counter?.scale,counter?.length,counter?.width,counter?.pose?.x,counter?.pose?.y,counter?.pose?.rotation].every(Number.isFinite)||!counter.sceneId)return refused("Choose this vehicle's counter on the viewed scene to preview a firing arc.");
  if(data.location==="cargo")return refused("A weapon carried as cargo has no firing arc.");
  if(data.onSidecar&&(!design.sidecar||actor.system.sidecar?.attached===false))return refused("A detached sidecar's weapons cannot fire.");
  const {sceneId,scale,length,width}=counter,pose={x:counter.pose.x,y:counter.pose.y,rotation:counter.pose.rotation},name=String(weapon.name??"Weapon"),mount=mountText(data,body);
  const base={sceneId,scale,pose,length,width,label:FIRING_ARC_PILL,arcs:[],blocked:[],hatches:[],bands:[],zone:null};
  // A streamer on a corner is aimed, whatever it is loaded with; anything else dropped there lays its field.
  if(isCorner(data.mount)&&DROPPED_KINDS.includes(data.kind)&&!cloudStreamer(data)) {
    const field=droppedFieldSize(data),speed=Number(actor.system.speed)||0,centre=cornerDrop({pose,length,width},data.mount,speed,field,data.automatic===true);
    const zone=counterCorners({x:centre.x,y:centre.y,rotation:pose.rotation},field.length,field.width).flatMap(point=>[point.x,point.y]);
    return {ready:true,overlay:{...base,zone},text:`${FIRING_ARC_NOTE} ${name}, ${mount}: its drop zone is ${number(field.length)} by ${number(field.width)} in., centred at X ${number(centre.x)}, Y ${number(centre.y)} inches, at the current speed of ${number(speed)} mph.`};
  }
  const maxRange=Number(data.maxRange),reach=maxRange>0&&maxRange<FIRING_ARC_REACH?maxRange:FIRING_ARC_REACH;
  let allowed,open=null,ends=[];
  if(isCorner(data.mount)) {
    if(!cloudStreamer(data))return refused("Only a dropped weapon or a gas streamer fires from a corner; this one has no arc to preview.");
    // A corner streamer is aimed anywhere in the quarter outward from its corner.
    allowed=point=>{try{cornerStream({pose,length,width},data.mount,point,false);return true;}catch{return false;}};
  } else {
    if(DROPPED_KINDS.includes(data.kind))return refused("A dropped weapon lays its field beside the vehicle and has no firing arc; only a corner mount's drop zone is previewed.");
    const options={sponson:data.sponson===true,pintle:data.pintle===true,onSidecar:Boolean(data.onSidecar),sidecarSide:actor.system.sidecar?.side??design.sidecarSide??"right"};
    const blockedEnd=turretBlockedEnd(actor.items?.contents??[],design,data.mount);
    ends=!data.onSidecar&&isTurretMount(data.mount)?(Array.isArray(blockedEnd)?[...blockedEnd]:blockedEnd?[blockedEnd]:[]):[];
    allowed=point=>vehicleArc(pose,point,data.mount,body,{...options,blockedEnd});
    if(ends.length)open=point=>vehicleArc(pose,point,data.mount,body,options);
  }
  const rays=sweep(allowed,pose,reach),arcs=outlines(allowed,rays,pose,reach);
  if(!arcs.length)return refused(`${name}, ${mount}: this mount has no firing arc to preview.`);
  // What a turret would cover with nothing in its way, less what it does cover, is its blind spot.
  const blockedTest=open?point=>open(point)&&!allowed(point):null;
  const shut=blockedTest?sweep(blockedTest,pose,reach):rays.map(()=>null);
  const hatches=runs(BEARINGS,index=>shut[index]!==null).flatMap(run=>run.filter(index=>index%6===0).map(index=>[...pointOn(pose,index,shut[index].near),...pointOn(pose,index,shut[index].far)]));
  const ranges=rangeBands(reach);
  // A ring across the arc where the range modifier changes.
  const bands=ranges.slice(0,-1).flatMap(band=>runs(BEARINGS,index=>rays[index]!==null&&rays[index].near<=band.to&&band.to<=rays[index].far).map(run=>run.flatMap(index=>pointOn(pose,index,band.to))));
  const covered=spans(allowed,rays,pose,reach).map(span=>span.span===360?"all around":`${number(span.span)}° (${number(span.from)}° to ${number(span.to)}° clockwise from the nose)`);
  const text=[FIRING_ARC_NOTE,`${name}, ${mount}: at ${number(reach)} in. the arc covers ${covered.length?covered.join(" and "):"nothing"}.`,
    ends.length?`Blocked toward the ${ends.map(end=>placeLabel(end,body)).join(" and ")} (hatched): ${turretBlockedMessage(design)}`:"No blocked end.",
    `Range changes to hit: ${bandsText(ranges)}.${maxRange>0&&maxRange<=FIRING_ARC_REACH?` Maximum range ${number(maxRange)} in.`:""}`].join(" ");
  return {ready:true,text,overlay:{...base,arcs,blocked:blockedTest?outlines(blockedTest,shut,pose,reach):[],hatches,bands}};
}

const requests=new Map();
let shown=null;

const usable=graphic=>Boolean(graphic)&&!graphic.destroyed;
// The canvas can show `overlay`: ready, on its scene, with a controls layer.
const drawable=overlay=>Boolean(overlay&&globalThis.canvas?.ready&&canvas.scene?.id===overlay.sceneId&&canvas.controls);
function remove() {
  // A canvas teardown may already have destroyed it with its layer.
  if(usable(shown?.graphic))shown.graphic.destroy({children:true});
  shown=null;
}

function draw(overlay) {
  const {scale}=overlay,graphic=new PIXI.Graphics(),pixels=points=>points.map(value=>value*scale);
  graphic.eventMode="none";
  const line=(points,closed)=>{
    graphic.moveTo(points[0],points[1]);
    for(let index=2;index<points.length;index+=2)graphic.lineTo(points[index],points[index+1]);
    if(closed)graphic.lineTo(points[0],points[1]);
  };
  for(const [width,color,alpha,fill] of [[5,HALO,0.7,null],[2,ARC,1,0.14]])for(const arc of overlay.arcs) {
    graphic.lineStyle(width,color,alpha);
    if(fill!==null)graphic.beginFill(ARC,fill);
    graphic.drawPolygon(pixels(arc));
    if(fill!==null)graphic.endFill();
  }
  graphic.lineStyle(1,ARC,0.8);
  // A ring that goes all the way round is closed.
  for(const band of overlay.bands)line(pixels(band),band.length===BEARINGS*2);
  // The blind spot is outlined and hatched, so it does not rest on colour alone.
  for(const [width,color] of [[5,HALO],[2,BLOCKED]]) {
    graphic.lineStyle(width,color,0.9);
    for(const blocked of overlay.blocked)graphic.drawPolygon(pixels(blocked));
    for(const hatch of overlay.hatches)line(pixels(hatch),false);
  }
  if(overlay.zone)for(const [width,color,alpha,fill] of [[5,HALO,0.7,null],[2,ARC,1,0.2]]) {
    graphic.lineStyle(width,color,alpha);
    if(fill!==null)graphic.beginFill(ARC,fill);
    graphic.drawPolygon(pixels(overlay.zone));
    if(fill!==null)graphic.endFill();
  }
  const pill=new PIXI.Text(overlay.label,{fontFamily:"sans-serif",fontSize:13,fontWeight:"bold",fill:0xffffff,stroke:HALO,strokeThickness:4,align:"left"});
  pill.eventMode="none";
  const corners=counterCorners(overlay.pose,overlay.length,overlay.width);
  pill.position.set(Math.min(...corners.map(corner=>corner.x))*scale,Math.min(...corners.map(corner=>corner.y))*scale-28);
  graphic.addChild(pill);
  return graphic;
}

// Shows the newest drawable request, keeping an unchanged graphic that is still on the current layer.
function render() {
  const pick=[...requests].reverse().find(([,overlay])=>drawable(overlay));
  if(!pick){remove();return undefined;}
  const [origin,overlay]=pick,key=JSON.stringify(overlay);
  if(shown&&shown.key===key&&shown.origin===origin&&usable(shown.graphic)&&shown.graphic.parent===canvas.controls)return origin;
  remove();
  const graphic=draw(overlay);
  canvas.controls.addChild(graphic);
  shown={key,origin,graphic};
  return origin;
}

/**
 * Ask to show a plan from firingArcPlan for `origin`. A plan that is not ready (the viewer may not inspect the
 * vehicle, or there is nothing to draw) withdraws the sheet's request instead. Returns whether `origin`'s preview
 * is the one shown.
 */
export function showFiringArcOverlay(plan,{origin}={}) {
  requests.delete(origin);
  if(plan?.ready===true&&plan.overlay)requests.set(origin,plan.overlay);
  render();
  return Boolean(shown)&&requests.has(origin)&&shown.origin===origin;
}

/** Withdraw `origin`'s preview, or every preview when none is named. Returns whether one was withdrawn. */
export function clearFiringArcOverlay({origin}={}) {
  const had=origin===undefined?requests.size>0||Boolean(shown):requests.delete(origin);
  if(origin===undefined)requests.clear();
  render();
  return had;
}

// What changes a preview: the counter, the vehicle or one of its items (a new one may stand in a turret's way), the phase (the encounter setting) and the canvas.
export const FIRING_ARC_REFRESH_EVENTS=Object.freeze(["updateToken","deleteToken","updateActor","createItem","updateItem","deleteItem","updateSetting","canvasReady"]);
export const FIRING_ARC_TEARDOWN_EVENTS=Object.freeze(["canvasTearDown"]);

/**
 * Keeps one sheet's preview current while it is switched on. `refresh` plans again from the current documents and
 * shows the result (or clears it); it runs on every refresh event. A canvas teardown withdraws the preview.
 * Returns the function that stops watching and withdraws the preview: call it when the preview is switched off,
 * the sheet leaves the weapon's tab, or the sheet closes.
 */
export function watchFiringArcOverlay(origin,refresh,{hooks=globalThis.Hooks}={}) {
  const teardown=()=>{clearFiringArcOverlay({origin});};
  const registered=[...FIRING_ARC_REFRESH_EVENTS.map(event=>[event,hooks.on(event,()=>{refresh();})]),...FIRING_ARC_TEARDOWN_EVENTS.map(event=>[event,hooks.on(event,teardown)])];
  let watching=true;
  return ()=>{
    if(!watching)return;
    watching=false;
    for(const [event,id] of registered)hooks.off(event,id);
    teardown();
  };
}
