// SPDX-License-Identifier: GPL-3.0-only
// A vehicle collision's plan as the GM reads it before rolling (issue #22). It
// adds no rule: it states what the collision command will do with the selection
// and counters as they stand. That covers the type and facings (Classic pp. 18-21),
// the impact speed and ram dice, each vehicle's damage factors (its DM, a
// ramplate (p. 57) and a bumper-spike die at the contact facing (p. 57)), the
// speeds after and each control hazard. The canvas overlay draws the same plan:
// the impact faces, the contact point and a short outcome label.
import {counterCorners} from "./geometry.mjs";
import {obbContact} from "./collision-geometry.mjs";

/** The ram dice as a roll formula, as the collision commands roll them. */
export const ramFormula=dice=>dice.count?`${dice.count}d6${dice.modifier?dice.modifier>0?`+${dice.modifier}`:dice.modifier:""}`:"0";

const fraction=value=>value===1/3?"1/3":value===2/3?"2/3":String(value);
const FIELD_NAMES={type:"type",sideA:"own facing",sideB:"opponent facing",opposite:"sideswipe direction",rammer:"rammer"};
const fieldValue=(field,value)=>field==="opposite"?(value?"opposite":"same"):field==="rammer"?(value==="A"?"this vehicle":"the other vehicle"):value;

// What the struck vehicle takes: the shared roll, plus the striker's spike die,
// times the striker's DM, doubled by the striker's ramplate and halved by its own.
function takes({victim,striker,dm,spikes,strikerRamplate,victimRamplate}) {
  const factors=[`× ${fraction(dm)} (${striker}'s DM)`,...(strikerRamplate?[`× 2 (${striker}'s ramplate)`]:[]),...(victimRamplate?[`× 1/2 (${victim}'s ramplate)`]:[])];
  // With a spike die, the factors multiply the sum of both dice.
  return `${victim} takes ${spikes?`(the roll + 1d6 for ${striker}'s bumper spikes)`:"the roll"} ${factors.join(" ")}, rounded down`;
}

/**
 * The plan as one paragraph. `selected` is selectCollision's result, `result`
 * collisionResult's with no roll (its speeds and hazards do not depend on one),
 * and the final speeds carry each vehicle's direction sign.
 */
export function collisionPlanText({nameA,nameB,selected,result,sideA,sideB,ramplateA=false,ramplateB=false,spikesA=false,spikesB=false,finalSpeedA,finalSpeedB}) {
  const direction=selected.type==="sideswipe"?` (${selected.opposite?"opposite":"same"} direction)`:"";
  const derived=selected.derived.filter(field=>field!=="opposite"||selected.type==="sideswipe").map(field=>FIELD_NAMES[field]);
  const parts=[`Planned ${selected.type}${direction}: ${nameA}'s ${sideA} against ${nameB}'s ${sideB}${derived.length?` (from counter contact: ${derived.join(", ")})`:""}.`];
  if(result.dice.count) {
    parts.push(`Impact ${result.speed} mph: ${ramFormula(result.dice)} ram damage, rolled once for both.`);
    parts.push(`${takes({victim:nameB,striker:nameA,dm:result.dmA,spikes:spikesA,strikerRamplate:ramplateA,victimRamplate:ramplateB})}; ${takes({victim:nameA,striker:nameB,dm:result.dmB,spikes:spikesB,strikerRamplate:ramplateB,victimRamplate:ramplateA})}.`);
  } else parts.push(`Impact ${result.speed} mph: no ram damage.`);
  parts.push(`Speeds after: ${nameA} ${finalSpeedA} mph, ${nameB} ${finalSpeedB} mph. Control hazards: ${nameA} D${result.hazardA}, ${nameB} D${result.hazardB}.`);
  if(selected.differences.length)parts.push(`Differs from counter contact: ${selected.differences.map(({field,selected:chosen,geometry})=>`${FIELD_NAMES[field]} ${fieldValue(field,chosen)} (contact: ${fieldValue(field,geometry)})`).join("; ")}.`);
  return parts.join(" ");
}

// Counter corners run front-right, front-left, rear-left, rear-right
// (counterCorners); each side is the edge between two of them. A top or
// underbody impact has no edge, so the whole outline stands for it.
const FACE_CORNERS={front:[0,1],left:[1,2],rear:[2,3],right:[3,0]};
/** The edge of a counter ({pose,length,width}, tabletop inches) for one facing, as points. */
export function facePoints(shape,side) {
  const corners=counterCorners(shape.pose,shape.length,shape.width),pair=FACE_CORNERS[side];
  return pair?pair.map(index=>corners[index]):corners;
}
// Face strokes, in scene pixels. Touching faces share a line, so each stroke is
// drawn inside its own counter: inset by half its width plus a gap, the two
// strokes never overlap.
export const FACE_STROKE=6;
const FACE_GAP=2;
export const FACE_INSET=FACE_STROKE/2+FACE_GAP/2;
// Each point moved FACE_INSET pixels toward the counter's centre: an edge
// along its inward normal, an outline's corners along their diagonals.
function inset(points,center,closed) {
  const unit=vector=>{const length=Math.hypot(vector.x,vector.y);return length?{x:vector.x/length,y:vector.y/length}:{x:0,y:0};};
  if(closed)return points.map(point=>{const toward=unit({x:center.x-point.x,y:center.y-point.y});return {x:point.x+toward.x*FACE_INSET,y:point.y+toward.y*FACE_INSET};});
  const [a,b]=points,edge=unit({x:b.x-a.x,y:b.y-a.y});let normal={x:-edge.y,y:edge.x};
  if(normal.x*(center.x-a.x)+normal.y*(center.y-a.y)<0)normal={x:-normal.x,y:-normal.y};
  return points.map(point=>({x:point.x+normal.x*FACE_INSET,y:point.y+normal.y*FACE_INSET}));
}
/**
 * What the canvas draws for a planned collision, in scene pixels: each impact
 * face (closed when it is a whole outline), drawn just inside its counter, the
 * contact point and a short outcome label. `scale` is pixels per tabletop inch.
 */
export function collisionOverlay({sourceShape,targetShape,scale,sideA,sideB,selected,result,finalSpeedA,finalSpeedB}) {
  const pixels=point=>({x:point.x*scale,y:point.y*scale});
  const contact=obbContact(sourceShape,targetShape).contactPoint;
  const face=(vehicle,shape,side)=>{const closed=!FACE_CORNERS[side];return {vehicle,side,closed,points:inset(facePoints(shape,side).map(pixels),pixels(shape.pose),closed)};};
  const direction=selected.type==="sideswipe"?` (${selected.opposite?"opposite":"same"})`:"";
  return {
    faces:[face("A",sourceShape,sideA),face("B",targetShape,sideB)],
    contact:contact?pixels(contact):null,
    label:[`${selected.type}${direction}: ${sideA} / ${sideB}`,`${result.speed} mph, ${ramFormula(result.dice)} ram`,`after ${finalSpeedA} / ${finalSpeedB} mph, D${result.hazardA} / D${result.hazardB}`].join("\n")
  };
}
