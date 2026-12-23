// SPDX-License-Identifier: GPL-3.0-only
// Sheet text for a corner recorded over a scene edge (#209).
import {readEdgeCorner} from "../rules/edges.mjs";

export function edgeCornerSummary(value) {
  let record;
  try{record=readEdgeCorner(value);}
  catch{return "Over an edge: the saved edge-corner record is unsupported; the GM should review it.";}
  if(!record)return null;
  return `The ${record.corner} corner is over an edge (Wall ${record.edge}): HC -2 and handling no better than -6 until it is back over ground.`;
}
