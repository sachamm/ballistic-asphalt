// SPDX-License-Identifier: GPL-3.0-only
// Climbing up or down in an encounter (house rule: Sacha, 2026-12-25; issue #15). Every die is rolled first and the
// facts are read again. One write then saves the height, the turn's movement and firing action, and any fall. A fall's
// injury is queued in one save of the encounter and applies as any queued hit does. A climber knocked out part of the way
// up falls the same way, without a check (dropKnockedOut).
import {pedestrianActionRefusal,pedestrianPhase,wholeTurnRefusal} from "../rules/pedestrians.mjs";
import {climbFall,climbGoal,climbOutcome,climbRecord,climbText,knockedOffClimb,partWayUp} from "../rules/climbing.mjs";
import {climbingTask,climbGradeText,requireUsableSkill} from "../rules/characters.mjs";
import {choice} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {checkTerms} from "./characters.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {pendingHitKey,sameFacts} from "./component-hits.mjs";

const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const facts=value=>JSON.parse(JSON.stringify(value??null)),same=(a,b)=>sameFacts(facts(a),facts(b));
const GM_LANDS="The GM can put them on the ground.";

// What the climb is on: the one under way, or, from the ground, the one thing to climb here.
function climbTarget(up,direction,{reason,graded=[],here=[]}) {
  if(up) {
    const region=graded.find(entry=>entry.id===up.region);
    if(!region?.climbFeet)throw new Error(`${up.name} can no longer be climbed from here. ${GM_LANDS}`);
    if(direction==="up"&&up.height>=region.climbFeet)throw new Error(`Already at the top of ${region.name}.`);
    return region;
  }
  if(direction==="down")throw new Error("This character is on the ground.");
  if(reason)throw new Error(`${reason} The GM sets a climb grade and a height on the map.`);
  const names=here.map(region=>region.name).join(", ");
  if(new Set(here.map(region=>`${region.climb}:${region.climbFeet}`)).size>1)throw new Error(`The things to climb here have different grades or heights (${names}). Stand where only one is in reach.`);
  if(!here[0].climbFeet)throw new Error(`${names} has no height. The GM sets one beside its climb grade on the map.`);
  return here[0];
}

export async function climb(person,payload,state,user,{climbables,blocker,roll,rollReport,ensureHitStore,headStarted,saveEncounter,encounter,resolveQueueHead,clearHitRecords}) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to climb.");
  if(payload.phase!==pedestrianPhase(state))throw new Error("The phase has changed; refresh before acting.");
  const direction=choice(payload.direction,["up","down","ground"],"climbing direction"),up=climbRecord(person.system.pedestrian,state);
  const data=foundry.utils.deepClone(person.system.pedestrian??{});
  const save=record=>person.update({"system.lastFired":record.lastFired,"system.pedestrian":replace(foundry.utils.deepClone(record.pedestrian))});
  const now=()=>({lastFired:person.system.lastFired??"",pedestrian:person.system.pedestrian??{}});
  const write=record=>confirmedWrite(()=>save(record),()=>same(now(),record));
  if(direction==="ground") {
    if(!user.isGM)throw new Error("Only the GM puts a climber on the ground.");
    if(!up)throw new Error("This character is on the ground.");
    if(!(await write({lastFired:person.system.lastFired??"",pedestrian:{...data,climb:null}})).saved)throw new Error(`${person.name}'s height could not be changed; try again.`);
    return `${person.name}: put on the ground by the GM, from ${climbText(up)}.`;
  }
  if(up&&fallWaits(state,fallId(person,up)))throw new Error(`${person.name} has fallen from here, but the fall is not fully applied. It is tried again after the next command; the GM can also put them on the ground.`);
  const participant=Boolean(state.active&&state.participants.includes(person.uuid));
  const refusal=pedestrianActionRefusal(person.system,"climb",state,{participant})??wholeTurnRefusal(person.system,state,"climbing","Climbing");
  if(refusal)throw new Error(refusal);
  const target=climbTarget(up,direction,climbables(person)),height=up?.height??0,top=target.climbFeet,task=climbingTask(target.climb);
  const inWay=()=>blocker(person,height,climbGoal(direction,height,top)),other=inWay();
  if(other)throw new Error(`${other.name??other.actor.name} is in the way there; wait until they have moved.`);
  requireUsableSkill(person.system,"climbing",worldPublications());
  const read=()=>facts([now(),person.system.health,person.system.medical?.dead,person.system.personalEffects,person.system.onFoot,person.system.boarding,person.system.personalOperation,person.system.carriedObstacle,checkTerms(person,"climbing"),climbTarget(up,direction,climbables(person)),inWay()?.id??null,encounter()]);
  const seen=read(),{level,adjustment}=checkTerms(person,"climbing");
  const dice=await roll("2d6"),outcome=climbOutcome({direction,dice:dice.total,level,modifier:task.modifier+adjustment,height,top});
  const fall=outcome.falls?climbFall(height):null,injury=fall?.formula?await roll(fall.formula):null,damage=Math.max(0,injury?.total??0);
  let current;try{current=read();}catch{current=null;}
  if(!same(current,seen))throw new Error("Something changed while this climb was rolled; nothing was applied. Try again.");
  const turn=`${state.id}:${state.turn}`,before=facts(now());
  const next={lastFired:turn,pedestrian:{...data,ditchClimb:null,movedPhase:pedestrianPhase(state),phase:pedestrianPhase(state),spent:0.25,movementTurn:turn,turnMoved:0.25,turnBudget:0.25,
    climb:outcome.height>0?{encounter:state.id,region:target.id,name:target.name,height:outcome.height,top:Math.max(top,outcome.height)}:null,
    ...(outcome.falls?{prone:true,pace:"stationary",standingUntil:null}:{})}};
  const ended=outcome.falls?`falls ${height} ft and lands prone; ${injury?`${rollReport(fall.formula,injury)}: ${damage} damage`:"no injury from that height"}`
    :outcome.result.success?outcome.height===0?"back on the ground":outcome.height===top&&direction==="up"?`at the top, ${top} ft up`:`now ${outcome.height} of ${top} ft up`
    :height?`no progress, still ${height} of ${top} ft up`:"no progress, still on the ground";
  const summary=`${person.name}, climbing ${direction} ${target.name} (${climbGradeText(target.climb)}): ${rollReport("2d6",dice)}, total ${outcome.result.total}, ${outcome.result.success?"success":"failure"}; ${ended}`;
  if(!(await write(next)).saved) {
    const back=same(now(),before)||(await write(before)).saved;
    throw new Error(`${person.name}'s climb could not be saved; ${back?"nothing was applied. Try again.":"the GM checks their height and movement this turn."}`);
  }
  const rest="No further movement or firing this turn.";
  if(!damage) {
    state.movementStarted=true;await saveEncounter(state);
    return `${summary}. ${rest}`;
  }
  const reports=[summary],id=foundry.utils.randomID(),hit={actorUuid:person.uuid,amount:damage,dice:[],collision:true,cause:"a fall while climbing",climbFall:id};
  let saving=false,saved=false;
  try {
    await ensureHitStore();
    // Ahead of the queue, unless its first hit has started: that hit's key must not change, so this waits for phase end.
    const waits=headStarted(state,pendingHitKey);
    if(waits)state.pending.push(hit);else state.pending.unshift(hit);
    state.movementStarted=true;
    saving=true;await saveEncounter(state);saved=true;
    if(waits)return `${summary}; another hit is unfinished, so this one applies at phase end. ${rest}`;
    await resolveQueueHead(state,reports);
  } catch(error) {
    let outcomeOf=saved?"landed":saving?"unknown":"absent";
    if(outcomeOf==="unknown")try{const saved=encounter();if(saved.id===state.id)outcomeOf=saved.pending.some(entry=>entry.climbFall===id)?"landed":"absent";}catch{/* stays unknown */}
    const publicText={landed:"the injury resolves at phase end, without applying twice.",absent:"the injury was not applied; the GM records it.",unknown:"whether the injury was saved could not be confirmed; the GM checks the queued hits."}[outcomeOf];
    if(outcomeOf==="absent")state.pending=state.pending.filter(entry=>entry!==hit);
    error.publicMessage=`${summary}. The fall is recorded, but ${publicText}`;
    error.message=`${error.publicMessage} (${error.message})`;
    throw error;
  }
  await clearHitRecords().catch(()=>{});
  return `${reports.join("; ")}. ${rest}`;
}

// The climb of someone on foot part of the way up, or null.
const stillUp=(person,state)=>person?.type==="driver"&&person.system.onFoot!==false&&partWayUp(person.system.pedestrian,state)?climbRecord(person.system.pedestrian,state):null;
// One check a turn moves a climber, so the turn of the last one tells this fall from any later one.
const fallId=(person,up)=>`${person.uuid} ${person.system.pedestrian.movementTurn??""} ${up.height}`;
// Whether that fall is noted or recorded but hasn't landed.
const fallWaits=(state,id)=>[...(state.climbDue??[]),...(state.climbFalls??[])].includes(id);
/** Records who is knocked out part of the way up, in the state a phase end is about to save. One noted earlier stays until it lands. */
export async function noteKnockedOut(state) {
  const due=[];
  for(const uuid of state.participants) {
    const person=await fromUuid(uuid),up=stillUp(person,state);
    if(up&&(knockedOffClimb(person.system,state)||fallWaits(state,fallId(person,up))))due.push(fallId(person,up));
  }
  if(due.length)state.climbDue=due;else delete state.climbDue;
}

/**
 * Everyone knocked out part of the way up a climb falls from there and lands prone, hurt as by a failed climb (Sacha,
 * 2026-12-25). One save of the encounter records the fall and queues its injury; the landing is then written, and is
 * only written again if that failed, so a retry never rolls or hurts twice. The dead land without a roll.
 */
export async function dropKnockedOut({roll,rollReport,ensureHitStore,headStarted,saveEncounter,encounter,resolveQueueHead,clearHitRecords}) {
  const reports=[],failures=[],first=encounter();
  for(const uuid of first?.active?first.participants:[]) {
    // Read again for each: an earlier fall has saved the encounter.
    const state=encounter();if(!state?.active||state.id!==first.id)break;
    const person=await fromUuid(uuid),up=stillUp(person,state);
    if(!up)continue;
    const id=fallId(person,up),fell=()=>(encounter().climbFalls??[]).includes(id);
    // A fall already due or recorded still happens, even if they have come round since.
    const due=fallWaits(state,id);
    if(!due&&!knockedOffClimb(person.system,state))continue;
    let hit=null,waits=false,summary=`${person.name}, knocked out ${climbText(up)}, falls ${up.height} ft and lands prone`;
    try {
      if(!(state.climbFalls??[]).includes(id)) {
        const {formula}=climbFall(up.height),alive=!(person.system.health.value<0||person.system.medical?.dead===true);
        const injury=alive&&formula?await roll(formula):null,damage=Math.max(0,injury?.total??0);
        summary+=injury?`; ${rollReport(formula,injury)}: ${damage} damage`:alive?"; no injury from that height":"";
        if(damage)await ensureHitStore();
        const now=climbRecord(person.system.pedestrian,state);
        if(now?.height!==up.height||!due&&!knockedOffClimb(person.system,state))continue;
        const earlier={climbFalls:state.climbFalls,pending:state.pending};
        if(damage) {
          hit={actorUuid:uuid,amount:damage,dice:[],collision:true,cause:"a fall while climbing",climbFall:id};
          waits=headStarted(state,pendingHitKey);
          state.pending=waits?[...state.pending,hit]:[hit,...state.pending];
        }
        state.climbFalls=[...(state.climbFalls??[]),id];
        try{await saveEncounter(state);}
        catch(error){if(!fell()){Object.assign(state,earlier);if(earlier.climbFalls===undefined)delete state.climbFalls;throw error;}}
      }
      const landed={...facts(person.system.pedestrian),climb:null,ditchClimb:null,prone:true,pace:"stationary",standingUntil:null};
      const {saved,error}=await confirmedWrite(()=>person.update({"system.pedestrian":replace(facts(landed))}),()=>same(person.system.pedestrian,landed));
      if(!saved)throw error??new Error("the landing was not saved");
      const own=[summary];
      if(hit&&!waits){await resolveQueueHead(state,own);await clearHitRecords().catch(()=>{});}
      reports.push(`${own.join("; ")}${hit&&waits?"; another hit is unfinished, so this one applies at phase end":""}.`);
    } catch(error) {
      let recorded=false;try{recorded=fell();}catch{/* reported as not recorded */}
      failures.push({name:person.name,error,text:recorded?`${summary}. The fall is recorded, but not all of it was applied; the rest is tried again after the next command, and any injury at phase end`:`${person.name} is knocked out part of the way up, but the fall could not be recorded; it is tried again after the next command`});
    }
  }
  return {reports,failures};
}
