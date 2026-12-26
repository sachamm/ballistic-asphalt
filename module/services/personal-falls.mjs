// SPDX-License-Identifier: GPL-3.0-only
// People falling (issue #15): from a climb, over a scene edge, or from a height the GM gives. Every one is hurt as by a
// failed climb (climbFall). See docs/rules-sources.md, "Falling damage to people".
import {climbFall,climbRecord,climbText} from "../rules/climbing.mjs";
import {edgeCrossing} from "../rules/edges.mjs";
import {MAX_FALL_INCHES} from "../rules/jumping.mjs";
import {finite} from "../rules/validation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {pendingHitKey,sameFacts} from "./component-hits.mjs";
import {levelEdges} from "./edges.mjs";
import {lowerCounter} from "./falls.mjs";
import {failureText,gmNotice} from "./gm-notice.mjs";
import {injurePerson} from "./medical.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const facts=value=>JSON.parse(JSON.stringify(value??null)),FEET_PER_INCH=15;

/** The injury from a fall, rolled before anything is written: {damage, text}. */
export async function rollFall(feet,{roll,rollReport}) {
  const {formula}=climbFall(feet),dice=formula?await roll(formula):null,damage=Math.max(0,dice?.total??0);
  return {damage,text:dice?`${rollReport(formula,dice)}: ${damage} damage`:"no injury from that height"};
}

// Keep the roll in the same write as the landing. A receipt in the encounter survives the hit leaving
// the queue, so even a failed cleanup of the person's copy cannot cause a second injury.
export function fallRecord(state,damage,cause,movement=true) {
  return damage?{fallDue:{encounter:state.id,id:foundry.utils.randomID(16),damage,cause,movement}}:{};
}
async function clearFall(person,id) {
  if(person.system.pedestrian?.fallDue?.id!==id)return;
  try{await person.update({"system.pedestrian.fallDue":null});}
  catch(error){gmNotice(`${person.name}: the queued fall's copy was not cleared (${failureText(error)}).`);}
}
export async function retryFall(person,state,deps) {
  const due=person.system.pedestrian?.fallDue;
  if(!due||due.encounter!==state.id)return;
  if(state.climbFalls?.includes(due.id))return clearFall(person,due.id);
  const damage=finite(due.damage,"Fall injury",{min:1,integer:true});
  const summary=`${person.name}: retrying ${damage} damage from a fall`;
  gmNotice(await queueFall(person,damage,summary,state,due.cause,{...deps,movement:due.movement}));
}

/**
 * Queues a fall's injury in one save of the encounter, so it can't apply twice, and applies it now unless another hit is
 * unfinished. The person's own record is already written. `summary` is the report so far; the full one is returned.
 * `movement` marks the phase's movement as started, for a fall that came of moving.
 */
export async function queueFall(person,damage,summary,state,cause,{ensureHitStore,headStarted,saveEncounter,encounter,resolveQueueHead,clearHitRecords,movement=false}) {
  const reports=[summary],id=person.system.pedestrian.fallDue.id,hit={actorUuid:person.uuid,amount:damage,dice:[],collision:true,cause,climbFall:id};
  const earlier=state.climbFalls;
  let saving=false,saved=false;
  try {
    await ensureHitStore();
    // Ahead of the queue, unless its first hit has started: that hit's key must not change, so this waits for phase end.
    const waits=headStarted(state,pendingHitKey);
    if(waits)state.pending.push(hit);else state.pending.unshift(hit);
    state.climbFalls=[...(state.climbFalls??[]),id];
    if(movement)state.movementStarted=true;
    saving=true;await saveEncounter(state);saved=true;
    await clearFall(person,id);
    if(waits)return `${summary}; another hit is unfinished, so this one applies at phase end`;
    await resolveQueueHead(state,reports);
  } catch(error) {
    let outcomeOf=saved?"landed":saving?"unknown":"absent";
    if(outcomeOf==="unknown")try{const now=encounter();if(now.id===state.id)outcomeOf=now.pending.some(entry=>entry.climbFall===id)?"landed":"absent";}catch{/* stays unknown */}
    const publicText={landed:"the injury resolves at phase end, without applying twice.",absent:"the injury will be retried on the next command.",unknown:"the next command will check whether the injury was saved before retrying."}[outcomeOf];
    if(outcomeOf==="absent") {
      state.pending=state.pending.filter(entry=>entry!==hit);
      if(earlier===undefined)delete state.climbFalls;else state.climbFalls=earlier;
    }
    error.publicMessage=`${summary}. The fall is recorded, but ${publicText}`;
    error.message=`${error.publicMessage} (${error.message})`;
    throw error;
  }
  await clearHitRecords().catch(()=>{});
  return reports.join("; ");
}

/**
 * The scene edge a step goes over toward its drop side, or null: {feet}. The middle of the square decides, and the
 * tallest counts where several are crossed. An edge Wall that can't be read is told to the GM and skipped.
 */
export function steppedEdge(token,from,to,scale) {
  const {edges,unusable}=levelEdges(token,scale);
  for(const {id,reason} of unusable)gmNotice(`${token.name??token.actor?.name}: edge Wall ${id} is not used: ${reason}`);
  const over=edges.filter(edge=>edgeCrossing(edge,from,to)===1).sort((first,second)=>second.height-first.height)[0];
  return over?{feet:over.height*FEET_PER_INCH}:null;
}
/** Lowers a counter to the ground its person fell to, as for a vehicle, and says so. A counter that stays up is the GM's to set. */
export async function lowerFallen(token,feet) {
  try {
    const lowered=await lowerCounter(token,{id:foundry.utils.randomID(),heightInches:feet/FEET_PER_INCH});
    return lowered?`the counter is lowered from ${lowered.from} ft to ${lowered.to} ft elevation${lowered.underLevel?", below the floor of its scene level, so the GM moves it to the level it landed on":""}`:"";
  } catch(error) {
    gmNotice(`${token.name??token.actor?.name}: the counter's elevation was not lowered after a fall of ${feet} ft (${failureText(error)}); set it by hand.`);
    return "the counter's elevation was not lowered, so the GM sets it";
  }
}

/** The GM's own fall, for whatever the map doesn't show: rolls the damage for a height and applies it. */
export async function gmFall(person,payload,state,user,deps) {
  if(!user.isGM)throw new Error("Only the GM decides a fall from a height.");
  if(person?.type!=="driver")throw new Error("Choose a person for the fall.");
  const feet=finite(payload.feet,"Height fallen in feet",{min:0,max:MAX_FALL_INCHES*FEET_PER_INCH});
  if(!feet)throw new Error("Enter a height of more than 0 ft.");
  const playing=Boolean(state.active&&state.participants.includes(person.uuid));
  if(playing&&person.system.onFoot===false)throw new Error("This character is aboard a vehicle; its fall is resolved with the vehicle.");
  const read=()=>facts([person.system.pedestrian,person.system.health,person.system.medical,person.system.onFoot,deps.encounter()]);
  const seen=read(),up=climbRecord(person.system.pedestrian,state),dead=person.system.health.value<0||person.system.medical?.dead===true;
  const {damage,text}=dead?{damage:0,text:"already dead"}:await rollFall(feet,deps);
  if(!sameFacts(read(),seen))throw new Error("Something changed while this fall was rolled; nothing was applied. Try again.");
  const summary=`${person.name} falls ${feet} ft${up?`, from ${climbText(up)},`:""}${playing?" and lands prone":""}; ${text}`;
  if(!playing)return damage?`${summary}; ${await injurePerson(person,damage,state,{physicalImpact:true,cause:"a fall"})}`:`${summary}.`;
  const landed={...facts(person.system.pedestrian)??{},...fallRecord(state,damage,"a fall",false),climb:null,ditchClimb:null,prone:true,pace:"stationary",standingUntil:null};
  const {saved}=await confirmedWrite(()=>person.update({"system.pedestrian":replace(facts(landed))}),()=>sameFacts(facts(person.system.pedestrian),facts(landed)));
  if(!saved)throw new Error(`${person.name}'s fall could not be saved, so its damage was not applied. Check whether they are prone, then try again.`);
  return `${damage?await queueFall(person,damage,summary,state,"a fall",deps):summary}.`;
}
