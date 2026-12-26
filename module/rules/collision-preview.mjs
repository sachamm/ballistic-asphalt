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
import {RUN_OVER_FROM} from "./run-over.mjs";
import {facingLabel,counterFace} from "./armor-locations.mjs";

/** The ram dice as a roll formula, as the collision commands roll them. */
export const ramFormula=dice=>dice.count?`${dice.count}d6${dice.modifier?dice.modifier>0?`+${dice.modifier}`:dice.modifier:""}`:"0";

const fraction=value=>value===1/3?"1/3":value===2/3?"2/3":String(value);
const FIELD_NAMES={type:"type",sideA:"own facing",sideB:"opponent facing",opposite:"sideswipe direction",rammer:"rammer"};
const fieldValue=(field,value)=>field==="opposite"?(value?"opposite":"same"):field==="rammer"?(value==="A"?"this vehicle":"the other vehicle"):value;

// What the struck vehicle takes: the shared roll, plus the striker's spike die,
// times the striker's DM, doubled by the striker's ramplate and halved by its own.
function takes({victim,striker,dm,spikes,strikerRamplate,victimRamplate}) {
  const factors=[`× ${fraction(dm)} (${striker}'s DM)`,...(strikerRamplate?[`× 2 (${striker}'s ram plate)`]:[]),...(victimRamplate?[`× 1/2 (${victim}'s ram plate)`]:[])];
  // With a spike die, the factors multiply the sum of both dice.
  return `${victim} takes ${spikes?`(the roll + 1d6 for ${striker}'s bumper spikes)`:"the roll"} ${factors.join(" ")}, rounded down`;
}

/**
 * The plan as one paragraph. `selected` is selectCollision's result, `result`
 * collisionResult's with no roll (its speeds and hazards do not depend on one),
 * and the final speeds carry each vehicle's direction sign.
 */
export function collisionPlanText({nameA,nameB,selected,result,sideA,sideB,ramplateA=false,ramplateB=false,spikesA=false,spikesB=false,finalSpeedA,finalSpeedB,runOver=null}) {
  const direction=selected.type==="sideswipe"?` (${selected.opposite?"opposite":"same"} direction)`:"";
  const derived=selected.derived.filter(field=>field!=="opposite"||selected.type==="sideswipe").map(field=>FIELD_NAMES[field]);
  const parts=[`Planned ${selected.type}${direction}: ${nameA}'s ${sideA} against ${nameB}'s ${sideB}${derived.length?` (from counter contact: ${derived.join(", ")})`:""}.`];
  if(result.dice.count) {
    parts.push(`Impact ${result.speed} mph: ${ramFormula(result.dice)} ram damage, rolled once for both.`);
    parts.push(`${takes({victim:nameB,striker:nameA,dm:result.dmA,spikes:spikesA,strikerRamplate:ramplateA,victimRamplate:ramplateB})}; ${takes({victim:nameA,striker:nameB,dm:result.dmB,spikes:spikesB,strikerRamplate:ramplateB,victimRamplate:ramplateA})}.`);
  } else parts.push(`Impact ${result.speed} mph: no ram damage.`);
  parts.push(`Speeds after: ${nameA} ${finalSpeedA} mph, ${nameB} ${finalSpeedB} mph. Control hazards: ${nameA} D${result.hazardA}, ${nameB} D${result.hazardB}.`);
  // Compendium 1990 p. 19: a big vehicle may drive over a small one.
  if(runOver){const [big,small]=runOver.over==="B"?[nameA,nameB]:[nameB,nameA];parts.push(`One die decides whether ${big} runs ${small} over: on ${RUN_OVER_FROM} to 6 ${small} stops, takes twice its damage shared over the whole vehicle, and ${big} drives over its counter with a D${runOver.hazard} hazard added to its own. On 1 or 2 the collision is as planned.`);}
  if(selected.differences.length)parts.push(`Differs from counter contact: ${selected.differences.map(({field,selected:chosen,geometry})=>`${FIELD_NAMES[field]} ${fieldValue(field,chosen)} (contact: ${fieldValue(field,geometry)})`).join("; ")}.`);
  return parts.join(" ");
}

// Counter corners run front-right, front-left, rear-left, rear-right
// (counterCorners); each side is the edge between two of them. A top or
// underbody impact has no edge, so the whole outline stands for it.
const FACE_CORNERS={front:[0,1],left:[1,2],rear:[2,3],right:[3,0]};
/** The edge of a counter ({pose,length,width}, tabletop inches) for one facing, as points. */
// On a long vehicle a side is two places (Compendium 1990 p. 63): `long` draws "left" and "right" as the front
// half of that edge, and "leftBack" and "rightBack" are always its back half.
const HALF_SIDES={leftBack:"left",rightBack:"right"};
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function facePoints(shape,side,long=false) {
  const corners=counterCorners(shape.pose,shape.length,shape.width),whole=HALF_SIDES[side]??counterFace(side),pair=FACE_CORNERS[whole];
  if(!pair)return corners;
  const [first,second]=pair.map(index=>corners[index]);
  if(whole!=="left"&&whole!=="right"||!long&&!HALF_SIDES[side])return [first,second];
  // The left edge runs front to back and the right edge back to front.
  // A truck's side divides where its cab ends (`long` is then its counter layout), any other long side at its middle.
  const front=whole==="left"?first:second,back=whole==="left"?second:first,share=long?.cab!==undefined?long.cab/long.length:0.5;
  const mid=share===0.5?middle(first,second):{x:front.x+(back.x-front.x)*share,y:front.y+(back.y-front.y)*share};
  return HALF_SIDES[side]?[mid,back]:[front,mid];
}
// Face strokes, in scene pixels. Counters may touch or overlap at any angle, so
// visibility does not rest on where the faces fall: this vehicle's face (A) is a
// wide stroke drawn first, the other's (B) a narrow stroke drawn over it, so A
// shows on both sides of B even where the two coincide. Each is drawn inside its
// own counter, by half its width, so at exact contact they do not overlap at all.
export const FACE_STROKES=Object.freeze({A:10,B:4});
export const faceInset=vehicle=>FACE_STROKES[vehicle]/2;
/**
 * A face drawn `depth` inches inside its counter: the same edge of the counter
 * shrunk by `depth` on each side the face uses (along its normal). A front or
 * rear face moves along the length, a side face across the width, and an outline
 * shrinks both. The depth stops at the counter's centre line.
 */
export function insetFacePoints(shape,side,depth,long=false) {
  const along=side==="front"||side==="rear",across=["left","right","leftBack","rightBack"].includes(side),whole=!along&&!across;
  const length=along||whole?Math.max(0,shape.length-2*depth):shape.length,width=across||whole?Math.max(0,shape.width-2*depth):shape.width;
  return facePoints({...shape,length,width},side,long);
}
/**
 * What the canvas draws for a planned collision, in scene pixels: each impact
 * face (closed when it is a whole outline), drawn just inside its counter, the
 * contact point and a short outcome label. `scale` is pixels per tabletop inch.
 */
export function collisionOverlay({sourceShape,targetShape,scale,sideA,sideB,selected,result,finalSpeedA,finalSpeedB,longA=false,longB=false}) {
  const pixels=point=>({x:point.x*scale,y:point.y*scale});
  const contact=obbContact(sourceShape,targetShape).contactPoint;
  const face=(vehicle,shape,side,long)=>({vehicle,side,closed:!FACE_CORNERS[HALF_SIDES[side]??side],points:insetFacePoints(shape,side,faceInset(vehicle)/scale,long).map(pixels)});
  const direction=selected.type==="sideswipe"?` (${selected.opposite?"opposite":"same"})`:"";
  return {
    faces:[face("A",sourceShape,sideA,longA),face("B",targetShape,sideB,longB)],
    contact:contact?pixels(contact):null,
    label:[`${selected.type}${direction}: ${facingLabel(sideA,longA)} / ${facingLabel(sideB,longB)}`,`${result.speed} mph, ${ramFormula(result.dice)} ram`,`after ${finalSpeedA} / ${finalSpeedB} mph, D${result.hazardA} / D${result.hazardB}`].join("\n")
  };
}
