// SPDX-License-Identifier: GPL-3.0-only
// Sheet text for a corner recorded over a scene edge (#209).
import {rolledReason} from "../rules/crash-endings.mjs";
import {cycleDown,markFallenRefusal,FALLEN_REASON} from "../rules/fallen-cycle.mjs";
import {readEdgeCorner,readEdgeWheels} from "../rules/edges.mjs";
import {readEdgeSlide} from "../rules/edge-drops.mjs";

export function edgeCornerSummary(value) {
  let record;
  try{record=readEdgeCorner(value);}
  catch{return "Over an edge: the saved edge-corner record is unsupported; the GM should review it.";}
  if(!record)return null;
  return `The ${record.corner} corner is over an edge (Wall ${record.edge}): HC -2 and handling no better than -6 until it is back over ground.`;
}

// The same under the optional edge rule from Catalog from Hell (#37): the wheel positions over an edge.
export function edgeWheelsSummary(value) {
  let record;
  try{record=readEdgeWheels(value);}
  catch{return "Over an edge: the saved record of wheels over an edge is unsupported; the GM should review it.";}
  if(!record)return null;
  return `Wheel positions over an edge: ${record.off.map(entry=>`${entry.corner} (Wall ${entry.edge})`).join(", ")}. ${record.stuck?"It is stuck on the edge. A collision with a vehicle or fixed object knocks it over. Driving on with more than half still off can also send it over.":"It goes over once more than half its wheel positions are off."}`;
}

// Whether the GM is offered the control that marks a cycle as fallen: a cycle not already down, rolled, upside down or
// destroyed. Moving or in the air, the control stays and the command gives the reason.
export const cycleFallMarkOffered=(family,system)=>markFallenRefusal({family,vehicle:{...system,speed:0}})===null;

// After an edge drop's landing: upside down, and any slide still slowing it.
export function edgeLandingSummary(turnState) {
  const rolled=turnState?.rolledTo&&!turnState.rolledTo.drivable?rolledReason(turnState.rolledTo):"";
  const fallen=cycleDown(turnState)?FALLEN_REASON:"";
  let slide;
  try{slide=readEdgeSlide(turnState?.edgeSlide);}
  catch{return "After an edge drop: the saved slide is unsupported; the GM should review it.";}
  const parts=[turnState?.upsideDown===true?"upside down":null,slide?`sliding${slide.roof?" on its roof":""}, slowing ${slide.perTurn} mph at each turn's end until it stops`:null].filter(Boolean);
  return [parts.length?`After an edge drop: ${parts.join("; ")}.`:"",rolled,fallen].filter(Boolean).join(" ")||null;
}
