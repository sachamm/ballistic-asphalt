// SPDX-License-Identifier: GPL-3.0-only
// Scene edges after a move (issue #209): the move is already committed, so
// anything unexpected becomes a GM note rather than a refusal.
import {edgeFromWall,edgeCrossing,traceEdgeSupport,readEdgeCorner,EDGE_FLAG} from "../rules/edges.mjs";
import {edgeDropOutcome} from "../rules/jumping.mjs";
import {fieldReachesLevel} from "../rules/field-levels.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const ID="ballistic-asphalt";
const DROP_NAMES={front:"front end first",rear:"rear end first",full:"every wheel at once",unclear:"corners the rules do not name together"};
const inches=value=>`${value}"`;

// The usable edges on the counter's level and notes for flagged Walls that
// cannot be edges (their reason goes to the GM).
export function levelEdges(token,scale) {
  const level=levelOf(token),edges=[],unusable=[];
  for(const wall of token.parent?.walls?.contents??[]) {
    const source=wall.toObject(true),flag=source.flags?.[ID]?.[EDGE_FLAG];
    if(flag==null||!fieldReachesLevel(source.levels,level))continue;
    try{edges.push(edgeFromWall({id:source._id,c:source.c,dir:source.dir,move:source.move,sight:source.sight,light:source.light,sound:source.sound,flag},scale));}
    catch(error){unusable.push({id:source._id,reason:error.message});}
  }
  return {edges,unusable};
}

const dropText=drop=>drop.kind==="side"?`${drop.side} side first`:DROP_NAMES[drop.kind];

// Checks the move's path against the edges and applies the single-corner
// rule. `hazard(difficulty)` rolls a control check and returns its summary.
export async function settleEdges(actor,token,options) {
  if(actor?.type!=="vehicle"||!token)return [];
  try{return await settle(actor,token,options);}
  catch(error){console.warn("ballistic-asphalt | edge check failed",error);gmNotice(`${actor.name}: scene edges not checked: ${failureText(error)}.`);return [`${actor.name}: scene edges not checked (the GM has the reason); GM checks them`];}
}

async function settle(actor,token,{path,tokenPose,to=null,halted=null,state,hazard,tumbling=false}) {
  const geometry=tokenPose(token),{edges,unusable}=levelEdges(token,geometry.scale);
  const reports=unusable.map(entry=>{gmNotice(`${actor.name}: edge Wall ${entry.id} is not used: ${entry.reason}`);return `${actor.name}: edge Wall ${entry.id} is not usable (the GM has the reason); GM checks it`;});
  const record=readEdgeCorner(actor.system.turnState?.edgeCorner);
  if(!edges.length&&!record)return reports;
  if(halted)return [...reports,`${actor.name}: automation stopped at ${halted}, so the GM checks the scene edges once the vehicle is placed`];
  const at=geometry.pose;
  if(to&&Math.hypot(at.x-to.x,at.y-to.y)>savedPositionTolerance(geometry.scale))return [...reports,`${actor.name}: the counter is not where this move ended; GM checks the scene edges`];
  if(record&&record.scene!==token.parent.id)return [...reports,`${actor.name}: its ${record.corner} corner is recorded over an edge on another scene; GM checks the edges and clears the record`];
  if(record&&!edges.some(edge=>edge.id===record.edge))return [...reports,`${actor.name}: its ${record.corner} corner is recorded over edge Wall ${record.edge}, which is gone or no longer an edge on this level; GM clears the record`];
  // A tumbling counter has no wheels down: only whether it crossed an edge is reported.
  if(tumbling) {
    const crossed=edges.filter(edge=>path.slice(1).some((pose,index)=>edgeCrossing(edge,path[index],pose)===1));
    return crossed.length?[...reports,`${actor.name}: crossed edge ${crossed.map(edge=>`Wall ${edge.id} (${inches(edge.height)})`).join(", ")} while tumbling; the GM resolves the fall`]:reports;
  }
  const family=vehicleFamily(actor.system.design.body),reversed=Boolean(actor.system.design.reversed);
  const off=record?{[record.corner]:record.edge}:{};
  const trace=traceEdgeSupport({poses:path,length:geometry.length,width:geometry.width,family,reversed,edges,off});
  if(trace.drop) {
    const heights=trace.drop.edges.map(id=>edges.find(edge=>edge.id===id)).map(edge=>`Wall ${edge.id}, ${inches(edge.height)}`);
    return [...reports,`${actor.name}: went over the edge ${dropText(trace.drop)} (${heights.join("; ")}). Side, end and full drops are not automated yet: the GM resolves the drop and places the counter`];
  }
  const fresh=trace.dropped.filter(entry=>entry.alone);
  const [corner]=Object.keys(trace.off),next=corner?{corner,edge:trace.off[corner],scene:token.parent.id}:null;
  if(!fresh.length&&sameFacts(next,record))return reports;
  // Classic p. 16: a corner that loses support costs HC 2 while it is off; a
  // supported corner going over also drops handling to -6 and is a D6 hazard,
  // rolled once (Sacha, 2026-12-23).
  const bare=tireCondition(actor.system.tires,{family,activeSuspension:actor.system.activeSuspension??false}).bare;
  const supported=fresh.find(entry=>!bare.includes(entry.corner));
  const outcome=supported?edgeDropOutcome({kind:"singleCorner",previouslySupported:true}):null;
  // The HC penalty follows the record: taken when a corner is first recorded,
  // given back when none is.
  const handlingClass=actor.system.handlingClass+(record&&!next?2:0)+(!record&&next?-2:0);
  // Handling drops to -6; one already worse stays as it is.
  const handling=outcome?Math.min(actor.system.handling,outcome.handlingStatus):null;
  const update={"system.turnState.edgeCorner":next,"system.handlingClass":handlingClass,...(outcome?{"system.handling":handling}:{})};
  const result=await confirmedWrite(()=>actor.update(update),()=>sameFacts(readEdgeCorner(actor.system.turnState?.edgeCorner),next)&&actor.system.handlingClass===handlingClass&&(!outcome||actor.system.handling===handling));
  if(!result.saved) {
    if(result.error)gmNotice(`${actor.name}: the edge-corner change was not saved (${failureText(result.error)}).`);
    return [...reports,`${actor.name}: the edge-corner change was not saved (${result.error?"the GM has the reason":"it did not read back as written"}); GM applies it`];
  }
  const lines=[];
  for(const entry of fresh)lines.push(`${entry.corner} corner over edge Wall ${entry.edge}${bare.includes(entry.corner)?" (its tires were already gone, so no handling loss or hazard)":""}`);
  for(const name of trace.returned)lines.push(`${name} corner back over ground`);
  lines.push(`HC ${actor.system.handlingClass}; handling ${actor.system.handling}${next?`; handling stays at -6 or below while the ${next.corner} corner is over the edge`:""}`);
  if(outcome&&state.active&&state.participants.includes(actor.uuid))lines.push(`D${outcome.hazardDifficulty} hazard: ${await hazard(outcome.hazardDifficulty)}`);
  return [...reports,`${actor.name}: ${lines.join("; ")}`];
}

// The GM clears a stale single-corner record (the edge was removed, the
// counter was placed by hand): HC gets its 2 back.
export async function clearEdgeCorner(actor) {
  const value=actor.system.turnState?.edgeCorner;
  if(value==null)throw new Error("No corner is recorded over an edge.");
  let record=null;try{record=readEdgeCorner(value);}catch{}
  // An unsupported record is removed without guessing at its HC penalty.
  const handlingClass=actor.system.handlingClass+(record?2:0);
  const result=await confirmedWrite(()=>actor.update({"system.turnState.edgeCorner":null,"system.handlingClass":handlingClass}),()=>actor.system.turnState?.edgeCorner==null&&actor.system.handlingClass===handlingClass);
  if(!result.saved){if(result.error)gmNotice(`${actor.name}: the edge-corner record was not cleared (${failureText(result.error)}).`);throw new Error("The edge-corner record was not cleared (the GM has the reason); try again.");}
  return record?`${actor.name}: the ${record.corner} corner is no longer recorded over an edge; HC ${handlingClass}.`:`${actor.name}: the unsupported edge-corner record is removed; HC is left at ${handlingClass}, so the GM checks it.`;
}

// Classic p. 16 as decided: while a corner is over an edge, handling does not
// recover above -6.
export const edgeHandlingCap=(actor,handling)=>actor.system.turnState?.edgeCorner!=null?Math.min(handling,-6):handling;
