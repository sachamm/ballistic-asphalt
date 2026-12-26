// SPDX-License-Identifier: GPL-3.0-only
// Scene edges after a move (issue #209): the move is already committed, so
// anything unexpected becomes a GM note rather than a refusal.
import {stuckEdgeDrop,edgeFromWall,edgeCrossing,traceEdgeSupport,traceWheelPositions,positionsOverEdges,readEdgeCorner,readEdgeWheels,supportPoints,EDGE_FLAG} from "../rules/edges.mjs";
import {edgeDeparture,edgeFallsAt,wheelPositions} from "../rules/catalog-flight.mjs";
import {catalogFall,isCatalogFall} from "../rules/catalog-airborne.mjs";
import {catalogJumpsOn,saveCatalogFall} from "./catalog-jumps.mjs";
import {cycleDown} from "../rules/fallen-cycle.mjs";
import {edgeDropOutcome} from "../rules/jumping.mjs";
import {fieldReachesLevel} from "../rules/field-levels.mjs";
import {tireCondition} from "../rules/tires.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {sameFacts} from "./component-hits.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {fallStartRecord,readFalling} from "../rules/falls.mjs";
import {sideDropControl} from "../rules/edge-drops.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {writeFalling} from "./falls.mjs";
import {CLIMBING_TASKS} from "../rules/characters.mjs";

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
    try{
      const edge=edgeFromWall({id:source._id,c:source.c,dir:source.dir,move:source.move,sight:source.sight,light:source.light,sound:source.sound,flag},scale);
      const grade=source.flags[ID].edgeClimb;
      if(typeof grade==="string"&&Object.hasOwn(CLIMBING_TASKS,grade))edge.climb=grade;
      edges.push(edge);
    }
    catch(error){unusable.push({id:source._id,reason:error.message});}
  }
  return {edges,unusable};
}

// Which edge rule a vehicle is under (#37): the optional one from Uncle Albert's Catalog From Hell (1992), p. 150,
// which counts wheel positions, or Classic's. One with a corner or wheels already recorded over an edge stays under
// the rule that recorded them; otherwise the world's setting decides.
const wheelRule=actor=>actor.system.turnState?.edgeWheels!=null?true:actor.system.turnState?.edgeCorner!=null?false:catalogJumpsOn();
const offMap=wheels=>Object.fromEntries((wheels?.off??[]).map(entry=>[entry.corner,entry.edge]));

// What finds a drop on a move that has not happened yet (splitTravel): the level's edges, the vehicle's support
// corners and one already over an edge. Null when there are no edges, or its corner record is the GM's to clear.
export function edgeSupport(actor,token,scale) {
  const behind=edgesBehind(actor),edges=levelEdges(token,scale).edges.filter(edge=>!behind.includes(edge.id));if(!edges.length)return null;
  if(wheelRule(actor)) {
    let wheels;try{wheels=readEdgeWheels(actor.system.turnState?.edgeWheels);}catch{return null;}
    if(wheels&&(wheels.scene!==token.parent.id||!wheels.off.every(entry=>edges.some(edge=>edge.id===entry.edge))))return null;
    const family=vehicleFamily(actor.system.design.body);
    return {edges,family,reversed:Boolean(actor.system.design.reversed),off:offMap(wheels),fallsAt:edgeFallsAt(family)};
  }
  let record;try{record=readEdgeCorner(actor.system.turnState?.edgeCorner);}catch{return null;}
  if(record&&(record.scene!==token.parent.id||!edges.some(edge=>edge.id===record.edge)))return null;
  return {edges,family:vehicleFamily(actor.system.design.body),reversed:Boolean(actor.system.design.reversed),off:record?{[record.corner]:record.edge}:{}};
}

// Sacha's ruling of 2026-12-25 (#37): a vehicle that lands with part of it still over the edge it fell from stays
// where it landed, and that edge is ignored until it has driven clear of it. `edgesBehind` keeps those Walls' ids.
export const edgesBehind=actor=>{const value=actor.system.turnState?.edgesBehind;return Array.isArray(value)?value.filter(id=>typeof id==="string"):[];};
const straddles=(edge,points)=>points.some((p,index)=>points.slice(index+1).some(q=>edgeCrossing(edge,p,q)!==0));
function straddled(actor,token,ids,all,tokenPose) {
  const {pose,length,width}=tokenPose(token),points=Object.values(supportPoints(pose,length,width,{family:vehicleFamily(actor.system.design.body),reversed:Boolean(actor.system.design.reversed)}));
  return ids.filter(id=>{const edge=all.find(entry=>entry.id===id);return edge&&straddles(edge,points);});
}
// What a landing writes with the removal of its fall record: the edges it fell from that are still under the counter.
export function landingEdges(actor,token,fall,{tokenPose}) {
  try{const still=straddled(actor,token,fall.edges??[],levelEdges(token,tokenPose(token).scale).edges,tokenPose);return still.length?{"system.turnState.edgesBehind":still}:{};}
  catch{return {};}
}

const dropText=drop=>drop.kind==="side"?`${drop.side} side first`:DROP_NAMES[drop.kind];

// Checks the move's path against the edges and applies the single-corner
// rule. `hazard(difficulty)` rolls a control check and returns its summary.
export async function settleEdges(actor,token,options) {
  if(actor?.type!=="vehicle"||!token)return [];
  try{return await settle(actor,token,options);}
  catch(error){console.warn("ballistic-asphalt | edge check failed",error);gmNotice(`${actor.name}: scene edges not checked: ${failureText(error)}.`);return [`${actor.name}: scene edges not checked (the GM has the reason); GM checks them`];}
}

async function settle(actor,token,{path,tokenPose,to=null,halted=null,state,roll,hazard,tumbling=false,dropSpeed=actor.system.speed}) {
  // No wheel contacts while falling. An obstacle hit may have started the fall
  // on this very move, after the maneuver and impact hazards were applied.
  if(isCatalogFall(actor.system.turnState?.airborne))return [];
  const geometry=tokenPose(token),{edges:all,unusable}=levelEdges(token,geometry.scale),behind=edgesBehind(actor),edges=all.filter(edge=>!behind.includes(edge.id));
  const reports=unusable.map(entry=>{gmNotice(`${actor.name}: edge Wall ${entry.id} is not used: ${entry.reason}`);return `${actor.name}: edge Wall ${entry.id} is not usable (the GM has the reason); GM checks it`;});
  const record=readEdgeCorner(actor.system.turnState?.edgeCorner),byWheels=wheelRule(actor),wheels=byWheels?readEdgeWheels(actor.system.turnState?.edgeWheels):null;
  // Once the counter stands clear of an edge it landed across, that edge counts again (after this move).
  if(behind.length&&!halted) {
    const still=straddled(actor,token,behind,all,tokenPose);
    if(still.length<behind.length) {
      const next=still.length?still:null,result=await confirmedWrite(()=>actor.update({"system.turnState.edgesBehind":next}),()=>sameFacts(actor.system.turnState?.edgesBehind??null,next));
      reports.push(result.saved?`${actor.name}: clear of the edge it fell from (Wall ${behind.filter(id=>!still.includes(id)).join(", ")}), which counts again from now`:`${actor.name}: it is clear of the edge it fell from, but that was not saved; the GM clears the record`);
    }
  }
  if(!edges.length&&!record&&!wheels)return reports;
  if(halted)return [...reports,`${actor.name}: automation stopped at ${halted}, so the GM checks the scene edges once the vehicle is placed`];
  const at=geometry.pose;
  if(to&&Math.hypot(at.x-to.x,at.y-to.y)>savedPositionTolerance(geometry.scale))return [...reports,`${actor.name}: the counter is not where this move ended; GM checks the scene edges`];
  // A falling vehicle has no corner left to drop, so it goes over no edge again (p. 16). Only an edge other than
  // the ones it fell from is reported, for the GM who decides the landing.
  if(actor.system.turnState?.falling!=null) {
    let known=[];try{known=readFalling(actor.system.turnState.falling).edges??[];}catch{}
    const crossed=edges.filter(edge=>!known.includes(edge.id)&&path.slice(1).some((pose,index)=>edgeCrossing(edge,path[index],pose)===1));
    return crossed.length?[...reports,`${actor.name}: crossed edge ${crossed.map(edge=>`Wall ${edge.id} (${inches(edge.height)})`).join(", ")} while falling; no new drop is recorded, and the GM decides whether the landing changes`]:reports;
  }
  if(record&&record.scene!==token.parent.id)return [...reports,`${actor.name}: its ${record.corner} corner is recorded over an edge on another scene; GM checks the edges and clears the record`];
  if(record&&!edges.some(edge=>edge.id===record.edge))return [...reports,`${actor.name}: its ${record.corner} corner is recorded over edge Wall ${record.edge}, which is gone or no longer an edge on this level; GM clears the record`];
  // A tumbling counter has no wheels down: only whether it crossed an edge is reported.
  if(tumbling) {
    const crossed=edges.filter(edge=>path.slice(1).some((pose,index)=>edgeCrossing(edge,path[index],pose)===1));
    return crossed.length?[...reports,`${actor.name}: crossed edge ${crossed.map(edge=>`Wall ${edge.id} (${inches(edge.height)})`).join(", ")} while tumbling; the GM resolves the fall`]:reports;
  }
  const family=vehicleFamily(actor.system.design.body),reversed=Boolean(actor.system.design.reversed);
  if(byWheels)return [...reports,...await settleWheels(actor,token,wheels,edges,{path,geometry,family,reversed,state,roll,hazard,speed:dropSpeed})];
  const off=record?{[record.corner]:record.edge}:{};
  const trace=traceEdgeSupport({poses:path,length:geometry.length,width:geometry.width,family,reversed,edges,off});
  if(trace.drop)return [...reports,await startDrop(actor,trace.drop,edges,record,{state,roll,speed:dropSpeed})];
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

// The optional edge rule from Uncle Albert's Catalog From Hell (1992), p. 150 (#37; "more than half" by Sacha's
// ruling of 2026-12-25). A vehicle goes over in the phase that more than half its wheel positions are off the edge.
// Until then, one with more than two positions takes a D6 hazard for each position that goes off. Moving at 2.5 mph
// or less when it would fall, it has an even chance of stopping, stuck on the edge. The positions off are kept in
// `edgeWheels`; there is no handling class penalty under this rule.
async function settleWheels(actor,token,wheels,edges,{path,geometry,family,reversed,state,roll,hazard,speed}) {
  const name=actor.name;
  if(wheels&&wheels.scene!==token.parent.id)return [`${name}: its wheels are recorded over an edge on another scene; GM checks the edges and clears the record`];
  if(wheels&&!wheels.off.every(entry=>edges.some(edge=>edge.id===entry.edge)))return [`${name}: its wheels are recorded over an edge Wall that is gone or no longer an edge on this level; GM clears the record`];
  const before=offMap(wheels),tracing={poses:path,length:geometry.length,width:geometry.width,family,reversed,edges,off:before,fallsAt:edgeFallsAt(family)},trace=traceWheelPositions(tracing);
  let off=Object.entries(trace.off).map(([corner,edge])=>({corner,edge}));const inPlay=state.active&&state.participants.includes(actor.uuid),lines=[];
  for(const entry of trace.went)lines.push(`${entry.corner} wheel position over edge Wall ${entry.edge}`);
  for(const corner of trace.returned)lines.push(`${corner} wheel position back over ground`);
  // The hazards of the positions that went off before any fall: rolled once the record is saved.
  const hazards=async()=>{if(inPlay&&wheelPositions(family)>2)for(const entry of trace.went)lines.push(`D6 hazard for the ${entry.corner} wheel position: ${await hazard(6)}`);};
  let stuck=false;
  if(trace.fall&&inPlay&&edgeDeparture({family,off:off.length,before:Object.keys(before).length,speed:Math.abs(speed)}).stuckCheck) {
    const die=(await roll("1d6")).total;stuck=die<=3;
    lines.push(`more than half its wheel positions are off the edge at ${Math.abs(speed)} mph: 1d6 ${die}, ${stuck?"it stops, stuck on the edge (1-3)":"it goes over (4-6)"}`);
  }
  if(trace.fall&&!stuck) {
    await hazards();
    const drop=await startWheelDrop(actor,token,trace.fall,edges,{state,speed});
    return [`${name}: ${[...lines,drop].join("; ")}`];
  }
  // One that stopped on the edge stopped where its move ended: the positions over the edge are read there. The
  // hazards of the positions that went off on the way come before it stops.
  if(stuck){off=Object.entries(traceWheelPositions({...tracing,stop:false}).off).map(([corner,edge])=>({corner,edge}));await hazards();}
  const next=off.length?{scene:token.parent.id,off,...(stuck?{stuck:true}:{})}:null;
  if(!lines.length&&sameFacts(next,wheels))return [];
  // The record is replaced whole, so a mark it no longer carries (stuck) is not left behind.
  const update={"system.turnState.edgeWheels":next?new foundry.data.operators.ForcedReplacement(next):null,...(stuck?{"system.speed":0}:{})};
  const result=await confirmedWrite(()=>actor.update(update),()=>sameFacts(actor.system.turnState?.edgeWheels??null,next)&&(!stuck||actor.system.speed===0));
  if(!result.saved) {
    if(result.error)gmNotice(`${name}: the record of its wheels over the edge was not saved (${failureText(result.error)}).`);
    return [`${name}: ${[...lines,`that was not saved (${result.error?"the GM has the reason":"it did not read back as written"}); GM records it`].join("; ")}`];
  }
  if(stuck)lines.push("its speed is 0. A collision with a vehicle or fixed object knocks it over. Driving on with more than half its wheel positions still off can also send it over");
  else await hazards();
  if(next&&!stuck)lines.push(`${off.length} of ${wheelPositions(family)} wheel positions off the edge; it goes over once more than half are`);
  return [`${name}: ${lines.join("; ")}`];
}
// The collision has already been admitted. A missing or ambiguous Wall must not
// cancel it or erase the wheel record the GM can still use to record the fall.
export function collisionDrop(actor,token,scale,state,speed) {
  const turn=actor.system.turnState;
  if(!turn?.edgeWheels?.stuck)return null;
  try {
    const drop=stuckEdgeDrop(turn.edgeWheels,token.parent.id,levelEdges(token,scale).edges);
    if(!state.active||!state.participants.includes(actor.uuid))throw new Error("the vehicle is outside the encounter");
    if(turn.airborne!=null||turn.falling!=null)throw new Error("a fall or flight is already recorded");
    return {record:catalogFall({...drop,speed,at:{turn:state.turn,phase:state.phase}})};
  } catch(error) {
    return {report:" "+actor.name+" was stuck on the edge, but "+error.message+". The GM checks the fall."};
  }
}

// Include speed, stopping or waived movement in the same confirmed update.
export async function saveCollisionDrop(actor,token,record,also) {
  const text=await saveCatalogFall(actor,record,token.uuid,{...also,"system.turnState.edgeWheels":null,"system.turnState.edgeSlide":null});
  return " The collision knocks "+actor.name+" off the edge. It "+text+".";
}

// It goes over: a fall from the edge's height, starting in this phase, saved as a flight with no climb. The fall
// record and the removal of the wheel record are one write.
async function startWheelDrop(actor,token,fall,edges,{state,speed}) {
  const over=fall.edges.map(id=>edges.find(edge=>edge.id===id)),walls=over.map(edge=>`Wall ${edge.id}, ${inches(edge.height)}`).join("; "),heights=[...new Set(over.map(edge=>edge.height))];
  const text=`more than half its wheel positions are off the edge (${walls})`,gm=reason=>`${text}; ${reason}: the GM records the fall and places the counter`;
  if(heights.length>1)return gm("its edges have different heights");
  if(!state.active||!state.participants.includes(actor.uuid))return gm("it is not in the encounter");
  let present;try{present=readFalling(actor.system.turnState?.falling)||readAirborne(actor.system.turnState?.airborne);}catch{present=true;}
  if(present)return gm("a fall or flight is already recorded");
  let saved;
  try{saved=await saveCatalogFall(actor,catalogFall({speed,at:{turn:state.turn,phase:state.phase},height:heights[0],edges:fall.edges}),token.uuid,{"system.turnState.edgeWheels":null,"system.turnState.edgeSlide":null});}
  catch(error){return gm(error.message.replace(/\.$/,""));}
  const special=actor.system.turnState?.special;
  return `${text}: it goes over and ${saved}. It finishes this phase's movement level with the edge and drops after it; the GM resolves the landing when it comes down${special?`. Its ${special.kind==="bootlegger"?"bootlegger reversal":"sideways stop"} is not finished and does nothing more while it falls: the GM waives the movement it cannot make, and decides how the maneuver ends once the vehicle has landed`:""}`;
}

// A landing under the Catalog From Hell rule set with an edge under the counter (#37): the wheel positions over it
// are counted where it came down. With more than half off it goes over at once, a new fall from that edge;
// with fewer the positions are recorded, as if it had driven there. `ignore`: the edges the flight itself left,
// which Sacha's ruling of 2026-12-25 keeps out of play until the vehicle is clear of them. No hazard is rolled for
// positions that are off because it landed there, and there is no chance of stopping on the edge.
export async function settleLandingEdges(actor,token,{tokenPose,state,ignore=[]}) {
  try {
    const turn=actor.system.turnState??{};
    if(turn.edgeWheels!=null||turn.edgeCorner!=null||turn.airborne!=null||turn.falling!=null||turn.upsideDown===true)return [];
    const geometry=tokenPose(token),family=vehicleFamily(actor.system.design.body),reversed=Boolean(actor.system.design.reversed),behind=edgesBehind(actor);
    const edges=levelEdges(token,geometry.scale).edges.filter(edge=>!ignore.includes(edge.id)&&!behind.includes(edge.id));
    const off=positionsOverEdges(edges,supportPoints(geometry.pose,geometry.length,geometry.width,{family,reversed}));
    if(!off.length)return [];
    const where=off.map(entry=>`${entry.corner} (Wall ${entry.edge})`).join(", ");
    if(off.length>=edgeFallsAt(family)) {
      const drop=await startWheelDrop(actor,token,{edges:[...new Set(off.map(entry=>entry.edge))]},edges,{state,speed:actor.system.speed});
      return [`${actor.name}: it came down with wheel positions over an edge: ${where}; ${drop}`];
    }
    const next={scene:token.parent.id,off},result=await confirmedWrite(()=>actor.update({"system.turnState.edgeWheels":new foundry.data.operators.ForcedReplacement(next)}),()=>sameFacts(actor.system.turnState?.edgeWheels??null,next));
    if(!result.saved){if(result.error)gmNotice(`${actor.name}: the record of its wheels over the edge was not saved (${failureText(result.error)}).`);return [`${actor.name}: it came down with wheel positions over an edge: ${where}; that was not saved (${result.error?"the GM has the reason":"it did not read back as written"}); GM records it`];}
    return [`${actor.name}: it came down with wheel positions over an edge: ${where}; ${off.length} of ${wheelPositions(family)} off, and it goes over once more than half are`];
  } catch(error){console.warn("ballistic-asphalt | landing edge check failed",error);gmNotice(`${actor.name}: scene edges not checked at its landing: ${failureText(error)}.`);return [`${actor.name}: scene edges not checked at its landing (the GM has the reason); GM checks them`];}
}

// A side, end or full drop (Sacha, 2026-12-23): the vehicle falls from the
// edge's height, starting now. A full drop is a plain wheels-down fall; a side
// drop's control roll at D3 is made as it goes over. The fall record, the
// handling the roll leaves and the removal of any single-corner record (with
// its HC back) are one write. The GM resolves the impact when it is due, and
// places the counter where it went over.
async function startDrop(actor,drop,edges,record,{state,roll,speed}) {
  const over=drop.edges.map(id=>edges.find(edge=>edge.id===id)),walls=over.map(edge=>`Wall ${edge.id}, ${inches(edge.height)}`).join("; ");
  const text=`${actor.name}: went over the edge ${dropText(drop)} (${walls})`;
  const heights=[...new Set(over.map(edge=>edge.height))];
  const gm=reason=>`${text}; ${reason}: the GM resolves the drop and places the counter`;
  if(drop.kind==="unclear")return gm("the rules name no drop for these corners");
  if(heights.length>1)return gm("its edges have different heights");
  if(!state.active||!state.participants.includes(actor.uuid))return gm("it is not in the encounter");
  let present;try{present=readFalling(actor.system.turnState?.falling)||readAirborne(actor.system.turnState?.airborne);}catch{present=true;}
  if(present)return gm("a fall or flight is already recorded");
  const lines=[];let side=null,handling=null;
  if(drop.kind==="side") {
    const check=sideDropControl({speed,handling:actor.system.handling,roll:(await roll("1d6")).total});
    side={kind:"side",side:drop.side,controlled:check.success};handling=check.handling;
    lines.push(`control roll at D3: handling ${check.handling}, ${check.target===0?"no roll needed":check.target===7?"unavoidable loss":`target ${check.target}`}, ${check.success?"held: it lands on its tires":"lost: it rolls"}`);
  }
  const fall=fallStartRecord({heightInches:heights[0],speed,at:{turn:state.turn,phase:state.phase},id:foundry.utils.randomID(),drop:side??(drop.kind==="full"?null:{kind:drop.kind}),edges:drop.edges});
  // An earlier drop's slide ends: this fall's landing decides any new one.
  const also={"system.turnState.edgeSlide":null,...(handling!==null?{"system.handling":handling}:{}),...(record?{"system.turnState.edgeCorner":null,"system.handlingClass":actor.system.handlingClass+2}:{})};
  try{await writeFalling(actor,fall,"the drop was not recorded",also);}
  catch(error){return gm(error.message);}
  if(record)lines.push(`the ${record.corner} corner record is cleared, HC ${actor.system.handlingClass}`);
  // Sacha's ruling of 2026-12-25: a bootlegger or sideways stop under way at the drop is left as it is.
  const special=actor.system.turnState?.special;
  if(special)lines.push(`its ${special.kind==="bootlegger"?"bootlegger reversal":"sideways stop"} is not finished and does nothing more while it falls: the GM waives the movement it cannot make, and decides how the maneuver ends once the vehicle has landed`);
  lines.push(`falls ${fall.heightInches}" (${fall.damage} on impact), landing in turn ${fall.landing.turn}, phase ${fall.landing.phase}; the GM resolves the impact from turn ${fall.impactAt.turn}, phase ${fall.impactAt.phase} and places the counter where it went over`);
  return `${text}; ${lines.join("; ")}`;
}

// The GM clears a stale single-corner record (the edge was removed, the
// counter was placed by hand): HC gets its 2 back.
export async function clearEdgeCorner(actor) {
  const value=actor.system.turnState?.edgeCorner;
  // The wheel positions recorded under the Catalog From Hell edge rule carry no handling class penalty.
  if(value==null&&actor.system.turnState?.edgeWheels!=null) {
    const result=await confirmedWrite(()=>actor.update({"system.turnState.edgeWheels":null}),()=>actor.system.turnState?.edgeWheels==null);
    if(!result.saved){if(result.error)gmNotice(`${actor.name}: the record of its wheels over an edge was not cleared (${failureText(result.error)}).`);throw new Error(`The record of wheels over an edge was not cleared${result.error?" (the GM has the reason)":""}; try again.`);}
    return `${actor.name}: no wheel position is recorded over an edge any more.`;
  }
  if(value==null)throw new Error("No corner is recorded over an edge.");
  let record=null;try{record=readEdgeCorner(value);}catch{}
  // An unsupported record is removed without guessing at its HC penalty.
  const handlingClass=actor.system.handlingClass+(record?2:0);
  const result=await confirmedWrite(()=>actor.update({"system.turnState.edgeCorner":null,"system.handlingClass":handlingClass}),()=>actor.system.turnState?.edgeCorner==null&&actor.system.handlingClass===handlingClass);
  if(!result.saved){if(result.error)gmNotice(`${actor.name}: the edge-corner record was not cleared (${failureText(result.error)}).`);throw new Error("The edge-corner record was not cleared (the GM has the reason); try again.");}
  return record?`${actor.name}: the ${record.corner} corner is no longer recorded over an edge; HC ${handlingClass}.`:`${actor.name}: the unsupported edge-corner record is removed; HC is left at ${handlingClass}, so the GM checks it.`;
}

// The GM clears an edge drop's upside-down mark and slide (the vehicle was
// righted, or the slide ended some other way).
export async function clearEdgeLanding(actor) {
  const turnState=actor.system.turnState??{};
  if(turnState.upsideDown==null&&turnState.edgeSlide==null&&turnState.rolledTo==null&&!cycleDown(turnState))throw new Error("No edge landing, roll or fall is recorded.");
  // A cycle the GM stands up stays up, even with a helpless rider still on it (rules/fallen-cycle.mjs).
  const stood=vehicleFamily(actor.system.design?.body)==="cycle"&&(cycleDown(turnState)||turnState.rolledTo!=null||turnState.upsideDown===true);
  const result=await confirmedWrite(()=>actor.update({"system.turnState.upsideDown":null,"system.turnState.edgeSlide":null,"system.turnState.rolledTo":null,...(stood?{"system.turnState.fallenCycle":new foundry.data.operators.ForcedReplacement({upright:true}),...(actor.system.speed===0?{"system.turnState.riderJumped":null}:{})}:{})}),()=>!cycleDown(actor.system.turnState)&&actor.system.turnState?.rolledTo==null&&actor.system.turnState?.upsideDown==null&&actor.system.turnState?.edgeSlide==null);
  if(!result.saved){if(result.error)gmNotice(`${actor.name}: the edge landing was not cleared (${failureText(result.error)}).`);throw new Error("The edge landing was not cleared (the GM has the reason); try again.");}
  return `${actor.name}: no longer upside down or sliding from an edge drop, or lying where a roll or fall left it.`;
}

// Classic p. 16 as decided: while a corner is over an edge, handling does not
// recover above -6.
export const edgeHandlingCap=(actor,handling)=>actor.system.turnState?.edgeCorner!=null?Math.min(handling,-6):handling;
