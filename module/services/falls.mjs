// SPDX-License-Identifier: GPL-3.0-only
import {wheelSpecs} from "../rules/tire-fit.mjs";
// GM-resolved wheels-down falls (Classic 2014 pp. 15-16; Sacha's decisions of
// 2026-12-23, issue #209). The GM records the fall when the vehicle leaves
// support; once the fall table's impact phase arrives, the GM resolves the
// impact. The damage roll and the random remainder picks are made, the split
// is worked out (module/rules/falls.mjs), and the tire and underbody damage is
// queued as hits for phase end, like other damage. The encounter save that
// queues them also records the fall's id, so resolving again never queues a
// fall twice; the vehicle's fall record is then removed.
import {fallImpactDue,fallShares,fallRemainderCount,fallStartRecord,fallTireSplit,readFalling,landingDestination} from "../rules/falls.mjs";
import {readAirborne} from "../rules/airborne.mjs";
import {dropLanding,landingControl,dropFire,SLIDE_PER_TURN} from "../rules/edge-drops.mjs";
import {finite} from "../rules/validation.mjs";
import {sameFacts} from "./component-hits.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {counterElevation,sceneLevelFloors} from "./cloud-lines.mjs";
import {levelOf} from "./evening-out.mjs";
import {activeRuleset} from "./ruleset.mjs";

const KEPT_FALLS=50,ID="ballistic-asphalt",LANDED="landedFall";
const recordOf=actor=>actor.system.turnState?.falling??null;

const readPath=(document,path)=>path.split(".").reduce((value,key)=>value?.[key],document);
// One write, read back: the fall record (and `also`, other paths written with
// it) is saved as requested or the command fails.
export async function writeFalling(actor,value,message,also={}) {
  let error=null;
  try{await actor.update({"system.turnState.falling":value,...also});}catch(caught){error=caught;}
  if(sameFacts(recordOf(actor),value===null?null:JSON.parse(JSON.stringify(value)))&&Object.entries(also).every(([path,expected])=>sameFacts(readPath(actor,path)??null,expected)))return;
  if(error)gmNotice(`${actor.name}: ${message} (${failureText(error)}).`);
  throw new Error(error?`${message} (the GM has the reason)`:message);
}

// Sacha's ruling of 2026-12-25 (#37): at landing the counter's saved elevation is lowered by the fall's height, to
// the ground it fell to. The counter and the vehicle are separate documents, so this is the landing's first write:
// one Token update for elevation, scene level and the fall's mark, confirmed by reading all three back.
// A repeat that finds the mark lowers nothing. `undo` restores all three if the landing's own write fails.
// Our reading: it is not lowered below the lowest floor of the scene's levels. A scene with no elevations saved
// keeps every counter on that floor, where the ground below a drop already is (module/rules/fall-contact.mjs); a
// counter already below it is lowered as far as it fell. Foundry 14.371 keeps a token's level on an
// elevation change (#186), so write and confirm its destination level with the elevation (#623).
// A landing on higher ground (a jump under the Catalog From Hell rules, #37) raises it the same way: a negative
// `heightInches` is a rise, which no floor limits.
const markOf=token=>{const mark=(token?.toObject?.(true)?.flags??token?.flags)?.[ID]?.[LANDED];return mark&&typeof mark.id==="string"&&Number.isFinite(mark.feet)?mark:null;};
// How far this fall's landing lowered the counter, in feet; 0 when it did not. Negative when a jump's landing raised it.
export const landedFeet=(token,fall)=>{const mark=markOf(token);return mark&&mark.id===fall?.id?mark.feet:0;};
export async function lowerCounter(token,record,name=token?.name??"The vehicle") {
  const drop=record.heightInches*15;
  if(!token||!Number.isFinite(drop)||drop===0||markOf(token)?.id===record.id)return null;
  const round=value=>Math.round(value*1e6)/1e6,from=counterElevation(token),before=markOf(token),previous=levelOf(token);
  const {to,ground,level}=landingDestination(sceneLevelFloors(token.parent??{}),from,previous,drop);
  if(to===from&&level===previous)return null;
  const same=(a,b)=>(a?.id??null)===(b?.id??null)&&(a?.feet??null)===(b?.feet??null);
  const matches=(elevation,destination,mark)=>counterElevation(token)===elevation&&levelOf(token)===destination&&same(markOf(token),mark);
  const write=async(elevation,destination,mark,message)=>{
    let error=null;
    try{await token.update({elevation,...(levelOf(token)!==destination?{level:destination}:{}),[`flags.${ID}.${LANDED}`]:mark},{animate:false});}catch(caught){error=caught;}
    if(matches(elevation,destination,mark))return;
    if(error)gmNotice(`${name}: ${message} (${failureText(error)}).`);
    throw new Error(error?`${message} (the GM has the reason)`:message);
  };
  const undo=()=>write(from,previous,before,`The counter stays ${drop<0?"raised":"lowered"} to ${to} ft elevation although the landing was not applied; resolving ${drop<0?"the landing again does not raise":"the impact again does not lower"} it twice`);
  try {
    await write(to,level,{id:record.id,feet:round(from-to)},drop<0?"The counter's elevation was not raised to the ground it landed on, so the landing was not applied and the flight stays recorded; resolve the landing again (its damage is not queued twice)":"The counter's elevation was not lowered to the ground it fell to, so the landing was not applied and the fall stays recorded; resolve the impact again (its damage is not queued twice)");
  } catch(error) {
    if(!matches(from,previous,before))try{await undo();}catch{throw new Error("The counter's landing was only partly saved. Check its level, elevation and landing mark before retrying.");}
    throw error;
  }
  return {from,to,short:round(to-ground),transfer:level===previous?"":`, on level ${token.parent.levels.get(level)?.name??level}`,undo};
}

// Read-only admission for a fall start.
export function planFallStart(actor,payload,state) {
  const ruleset=activeRuleset(state);
  if(readFalling(recordOf(actor),{ruleset}))throw new Error("A fall is already recorded for this vehicle; resolve its impact first.");
  if(readAirborne(actor.system.turnState?.airborne,{ruleset}))throw new Error("This vehicle is in a jump flight; resolve the jump landing first.");
  const heightInches=finite(Number(payload.height),"Fall height",{min:0});
  return fallStartRecord({heightInches,speed:actor.system.speed,at:{turn:state.turn,phase:state.phase},id:foundry.utils.randomID(),ruleset});
}

export async function recordFallStart(actor,payload,state) {
  const record=planFallStart(actor,payload,state);
  await writeFalling(actor,record,"The fall was not saved; nothing is recorded. Try again.");
  return `${actor.name}: falls ${record.heightInches}" (${record.damage} on impact), landing in turn ${record.landing.turn}, phase ${record.landing.phase}; the GM resolves the impact from turn ${record.impactAt.turn}, phase ${record.impactAt.phase}.`;
}

// Read-only admission for the impact.
export function planFallImpact(actor,payload,state) {
  const ruleset=activeRuleset(state);
  const record=readFalling(recordOf(actor),{ruleset});
  if(!record)throw new Error("No fall is recorded for this vehicle; record the fall when it leaves support.");
  if(payload.fall!==undefined&&payload.fall!==null&&payload.fall!==record.id)throw new Error("This impact request is for a fall that has already been resolved or replaced; refresh the sheet.");
  if(!fallImpactDue(record,state,actor.system.speed,{ruleset}))throw new Error(`The vehicle is still falling: it lands in turn ${record.landing.turn}, phase ${record.landing.phase}, and the impact is resolved from turn ${record.impactAt.turn}, phase ${record.impactAt.phase}.`);
  return record;
}

// The plain wheels-down split: tire hits and the underbody's excess.
async function plainSplit(actor,total,deps,hit,lines) {
  const tires=JSON.parse(JSON.stringify(actor.system.tires)),solid=wheelSpecs(actor.system.design??{}).map(spec=>spec.tire==="solid");
  // One point each to tires chosen at random, without repeats.
  const left=[...Array(fallShares(tires,solid).length).keys()],picks=[],pickRolls=[];
  for(let point=fallRemainderCount({total,tires,solid});point>0;point--){const index=await deps.pick(left.length);pickRolls.push(index+1);picks.push(left.splice(index,1)[0]);}
  const split=fallTireSplit({total,tires,solid,picks});
  if(split.exempt)lines.push("solid tires: no damage from a wheels-down fall");
  for(const entry of split.tires)lines.push(`${tires[entry.index].label??`Tire ${entry.index+1}`}: ${entry.share}${entry.excess?` (${entry.damage} to the tire, ${entry.excess} on to the underbody)`:""}`);
  if(pickRolls.length)lines.push(`remainder tires picked (1dN among those left) ${pickRolls.join(", ")}`);
  if(!split.exempt&&!split.tires.length)lines.push("no tires left: all to the underbody");
  if(split.underbody>0)lines.push(`underbody ${split.underbody}`);
  return [...split.tires.filter(entry=>entry.damage>0).map(entry=>({...hit,tire:entry.index,amount:entry.damage})),...(split.underbody>0?[{...hit,side:"underbody",amount:split.underbody}]:[])];
}

// An edge drop's landing (module/rules/edge-drops.mjs): the facing down takes
// the damage (underbody: the plain split), then any tip after landing. What
// changes on the vehicle when it lands is returned as `after`, written with
// the removal of the fall record.
async function dropOutcome(actor,record,total,deps,hit,lines) {
  const landing=dropLanding(record,record.drop),hits=[],after={};
  lines.push(`${record.drop.kind==="side"?`over its ${record.drop.side} side, ${record.drop.controlled?"control held":"control lost"}`:`over ${record.drop.kind} end first`}; ${landing.phases} movement phase${landing.phases===1?"":"s"} of tumbling: lands ${landing.down} down`);
  if(landing.plain)hits.push(...await plainSplit(actor,total,deps,hit,lines));
  else{lines.push(`${landing.down} ${total}`);if(total>0)hits.push({...hit,side:landing.down,amount:total});}
  if(landing.then?.perTire) {
    const parts=[];
    for(const [index,tire] of actor.system.tires.entries()) {
      if(tire.missing||tire.wheelLost||!(tire.value>0))continue;
      const rolled=await deps.roll(landing.then.dice);parts.push(`${tire.label??`Tire ${index+1}`} ${rolled.total}`);
      if(rolled.total>0)hits.push({...hit,dice:rolled.dice,tire:index,amount:rolled.total});
    }
    lines.push(`tips onto its wheels: 1d6 to each tire${parts.length?` (${parts.join(", ")})`:" (none left)"}`);
  } else if(landing.then) {
    const rolled=await deps.roll(landing.then.dice);lines.push(`tips onto its ${landing.then.location}: ${landing.then.dice} [${rolled.dice.join(", ")}] = ${rolled.total}`);
    if(rolled.total>0)hits.push({...hit,dice:rolled.dice,side:landing.then.location,amount:rolled.total});
  }
  if(landing.upsideDown){after["system.turnState.upsideDown"]=true;lines.push("upside down");}
  if(landing.slide){after["system.turnState.edgeSlide"]={perTurn:SLIDE_PER_TURN,roof:landing.upsideDown};lines.push(`slides${landing.upsideDown?" on its roof":""}, slowing ${SLIDE_PER_TURN} mph a turn`);}
  if(landing.landingControl) {
    after["system.handling"]=-6;
    const check=landingControl({speed:record.speed,roll:(await deps.roll("1d6")).total});
    if(check.success)after["system.speed"]=0;
    lines.push(`handling -6; control check at ${record.speed} mph, ${check.target===0?"no roll needed":check.target===7?"unavoidable loss":`target ${check.target}`}: ${check.success?"held, it stops":"lost, it keeps rolling (the GM resolves the roll)"}`);
  }
  if(landing.fire) {
    const roll=(await deps.roll("1d6")).total,fire=dropFire(roll);
    if(fire)after["system.burning"]=true;
    lines.push(`fire 1d6 ${roll}: ${fire?"it catches fire":"no fire"}`);
  }
  return {hits,after};
}

// deps: roll, pick (a random index below its length), saveEncounter, encounter (the saved encounter), travelHeading,
// counter (the vehicle's counter, lowered to the ground it fell to as it lands).
export async function resolveFallImpact(actor,payload,state,deps) {
  const record=planFallImpact(actor,payload,state);
  const queued=(deps.encounter().falls??[]).includes(record.id);
  let lines=[],after={};
  if(!queued) {
    const rolled=await deps.roll(record.damage),total=Math.max(0,rolled.total);
    lines.push(`${actor.name}: ${record.heightInches}" fall impact, ${record.damage} [${rolled.dice.join(", ")}] = ${total}${total!==rolled.total?` (${rolled.total}, no damage below 0)`:""}`);
    const hit={actorUuid:actor.uuid,dice:rolled.dice,controlAmount:0,travelHeading:deps.travelHeading,cause:"fall",fall:record.id};
    let hits;
    if(record.drop)({hits,after}=await dropOutcome(actor,record,total,deps,hit,lines));
    else hits=await plainSplit(actor,total,deps,hit,lines);
    lines.push(hits.length?"queued for phase end":"nothing to apply");
    // The hits, the fall's id and what the landing changes are saved together;
    // the id read back confirms them, and a repeat applies the saved landing.
    const falls=[...(state.falls??[]),record.id].slice(-KEPT_FALLS);
    state.pending.push(...hits);state.falls=falls;
    state.fallLandings=Object.fromEntries(Object.entries({...(state.fallLandings??{}),[record.id]:{after,lines}}).filter(([id])=>falls.includes(id)));
    let error=null;
    try{await deps.saveEncounter(state);}catch(caught){error=caught;}
    if(!(deps.encounter().falls??[]).includes(record.id)) {
      state.pending.splice(0,Infinity,...state.pending.filter(entry=>!hits.includes(entry)));state.falls=state.falls.filter(id=>id!==record.id);delete state.fallLandings[record.id];
      if(error)gmNotice(`${actor.name}: the fall damage could not be queued (${failureText(error)}).`);
      throw new Error(`The fall damage was not queued${error?" (the GM has the reason)":""}; nothing was applied and the fall stays recorded. Resolve the impact again.`);
    }
  } else {
    const kept=deps.encounter().fallLandings?.[record.id];
    after=kept?.after??{};
    lines=[`${actor.name}: this fall's impact was already queued; only its record remains to be cleared${Object.keys(after).length?`, with the landing as rolled (${kept.lines.slice(1).join("; ")})`:""}`];
  }
  // `landed(record)`: what else is written as it lands (the edges still under it), with the same write.
  const lowered=await lowerCounter(deps.counter??null,record,actor.name);
  try{
    const also={...after,...(deps.landed?.(record)??{})};
    await writeFalling(actor,null,`${lines.join("; ")}. The fall record could not be removed${Object.keys(also).length?" and the landing was not applied":""}; resolve the impact again (its damage is not queued twice)`,also);
  }
  catch(failure){
    // The counter goes back up with the fall still recorded; if that fails too, its mark keeps a repeat from lowering it again.
    if(lowered)try{await lowered.undo();}catch(undone){failure.message=`${failure.message}. ${undone.message}`;}
    throw failure;
  }
  if(lowered)lines.push(`its counter is lowered from ${lowered.from} ft to ${lowered.to} ft elevation, ${lowered.short>0?`the lowest floor of the scene; the fall ends ${lowered.short} ft lower, so if the ground there is below that floor the GM sets the counter's elevation`:"the ground it fell to"}${lowered.transfer}`);
  return `${lines.join("; ")}.`;
}
