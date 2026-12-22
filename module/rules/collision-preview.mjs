// SPDX-License-Identifier: GPL-3.0-only
// A vehicle collision's plan as the GM reads it before rolling (issue #22). It
// adds no rule: it states what the collision command will do with the selection
// and counters as they stand. That covers the type and facings (Classic pp. 18-21),
// the impact speed and ram dice, each vehicle's damage factors (its DM, a
// ramplate (p. 57) and a bumper-spike die at the contact facing (p. 57)), the
// speeds after and each control hazard.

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
