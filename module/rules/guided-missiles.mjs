// SPDX-License-Identifier: GPL-3.0-only
// Compendium, second edition (1990): the radar-guided and wire-guided missiles (p. 77), the radar jammer and the
// radar detector (p. 90). Issue #27, step 10. Numbers were read from the page images.
//
// A missile is not rolled for when it is fired. It leaves its launcher and flies toward its target, a fixed distance
// each phase, for as long as its fuel lasts. Its roll to hit is made when it reaches the target. Until then it must
// keep its sight of the target; a wire-guided one also needs its firer to stay where it was and to keep sight of the
// missile. A missile that loses any of these, or misses, comes down and bursts on the ground.
import {normalizeAngle} from "./geometry.mjs";
import {lineHeading} from "./line-of-fire.mjs";
import {phaseStamp} from "./hazards.mjs";
import {finite} from "./validation.mjs";

export const MISSILE_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:77});
export const JAMMER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:90});
export const RADAR_GUIDED="radar";
export const WIRE_GUIDED="wire";
export const GUIDANCE_KINDS=Object.freeze([RADAR_GUIDED,WIRE_GUIDED]);
// Inches a missile flies each phase, and the phases its fuel lasts: five seconds of five phases.
export const MISSILE_SPEED=4;
export const MISSILE_PHASES=25;
// Nearer than this many inches at firing, the roll loses one for each full step short of it.
export const CLOSE_RANGE=24;
export const CLOSE_STEP=4;
export const JAMMER_KIND="radarJammer";
export const DETECTOR_KIND="radarDetector";
// The jammer blocks radar on this die roll or less.
export const JAMMER_BLOCKS=4;

const data=item=>item.system??item;
// How this weapon's missile is guided, or null for any other weapon.
export const guidedMissile=system=>GUIDANCE_KINDS.includes(system?.missileGuidance)?system.missileGuidance:null;
// The roll's penalty for a target that was near when the missile was fired.
export function closePenalty(range) {
  finite(range,"Range",{min:0});
  return range>=CLOSE_RANGE?0:0-Math.floor((CLOSE_RANGE-range)/CLOSE_STEP);
}
// The modifiers of a missile's roll, from those an ordinary shot along its last stretch would have. Range and
// point-blank do not count; the firing distance does. A radar-guided missile takes nothing for bad sight and nothing
// from its firer's skill or computer. A wire-guided one keeps the sight modifier and has the skill and computer its
// firer had when it left (`bonus`).
export function missileModifiers(modifiers,{kind,penalty=0,bonus=0}) {
  if(!GUIDANCE_KINDS.includes(kind))throw new Error("Unknown missile guidance.");
  const {range,skill,computer,sustained,stationaryFirer,maneuver,...kept}=modifiers;
  return {...kept,visibility:kind===RADAR_GUIDED?0:kept.visibility??0,closeRange:finite(penalty,"Close-range penalty",{max:0}),...(kind===WIRE_GUIDED?{guidance:finite(bonus,"Guidance bonus")}:{})};
}
// One phase of flight from `from` toward `to` (points in inches). Arrived when the target is within one phase's
// flight; otherwise the new position.
export function missileStep(from,to,speed=MISSILE_SPEED) {
  const dx=to.x-from.x,dy=to.y-from.y,distance=Math.hypot(dx,dy);
  if(distance<=speed)return {arrived:true,distance,x:from.x,y:from.y};
  return {arrived:false,distance,x:from.x+dx/distance*speed,y:from.y+dy/distance*speed};
}
// Whether a missile that has flown this many phases is out of fuel.
export const missileSpent=flown=>finite(flown,"Phases flown",{min:0,integer:true})>=MISSILE_PHASES;
// A wire-guided missile is lost when its firer is no longer exactly where it was when the missile left.
export const firerMoved=(then,now)=>!then||!now||Math.abs(then.x-now.x)>1e-6||Math.abs(then.y-now.y)>1e-6||Math.abs((((then.rotation-now.rotation)%360)+540)%360-180)>1e-6;

const fitted=(items,kind)=>items.some(item=>data(item).kind===kind&&data(item).location!=="cargo"&&(data(item).durability?.value??0)>0);
export const deviceFitted=fitted;
export const jammerFitted=items=>fitted(items,JAMMER_KIND);
export const detectorFitted=items=>fitted(items,DETECTOR_KIND);
// The jammer's record on the vehicle: on in this encounter.
export const jammerRecordOn=(record,encounterId)=>Boolean(record&&record.encounter===encounterId&&record.on===true);
// Each completed minute of jamming costs one unit. Pauses keep the remainder
// for this encounter. Count each closing phase only once, even on a retry.
export const JAMMER_MINUTE=60*5;
export function jammerTick(previous,state) {
  const stamp=phaseStamp(state),prior=previous?.encounter===state.id?previous:null;
  if(prior?.through>=stamp)return null;
  const used=prior?finite(prior.phases,"Jammer phases",{min:0,max:JAMMER_MINUTE-1,integer:true}):0;
  const phases=(used+1)%JAMMER_MINUTE;
  return {meter:{encounter:state.id,through:stamp,phases},cost:phases===0?1:0};
}
// North is zero, measured clockwise from the receiving counter.
export function radarBearing(receiver,source) {
  const heading=lineHeading(receiver,source,null);
  return heading===null?null:normalizeAngle(Math.round(heading));
}
// Whether the jammer's die stops radar from finding the vehicle.
export const jammerBlocks=die=>finite(die,"Jammer die",{min:1,max:6,integer:true})<=JAMMER_BLOCKS;
// Why the jammer cannot be switched this way, or "".
export function jammerRefusal({fitted:has,on,wanted,label="radar jammer"}) {
  if(!has)return `This vehicle has no working ${label}.`;
  if(wanted===on)return `The ${label} is already ${on?"on":"off"}.`;
  return "";
}
