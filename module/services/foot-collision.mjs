// SPDX-License-Identifier: GPL-3.0-only
// A runner's step into someone's square (Classic p. 45; Sacha's rulings of 2026-12-25; #15). The dice are rolled first
// and everything is read again; the runner's stop is then saved, and one save of the encounter records the contact and
// queues both injuries, which apply as any queued hit does, so an interrupted one never applies twice.
import {footCollisionDamage,footCollisionDice,footImpact,movingPerson} from "../rules/foot-collision.mjs";
import {climbRecord} from "../rules/climbing.mjs";
import {ramFormula} from "../rules/collision-preview.mjs";
import {assertContactCapacity,findContact,markContactApplied,recordContact} from "../rules/collision-contact.mjs";
import {confirmedWrite,levelOf} from "./evening-out.mjs";
import {pendingHitKey,sameFacts} from "./component-hits.mjs";

const COVERED=["safe","peeking"];
const nameOf=token=>token.name??token.actor.name;
const facts=value=>JSON.parse(JSON.stringify(value??null)),same=(a,b)=>sameFacts(facts(a),facts(b));

/** Whether a runner's step into this counter's square is a collision; otherwise the step is refused, as for a walker. */
export const canBeRunInto=(token,state)=>token.actor.type==="driver"&&state.participants.includes(token.actor.uuid)&&token.actor.system.medical?.dead!==true&&!climbRecord(token.actor.system.pedestrian,state)&&!COVERED.includes(token.actor.system.pedestrian?.cover);

/** `speed`: the runner's, after any halving in deep water; `otherSpeed` applies the same to the other person's. */
export async function runInto(runner,token,other,{dx,dy,speed,otherSpeed},state,{tokenPose,saveRunner,roll,rollReport,ensureHitStore,headStarted,saveEncounter,encounter,resolveQueueHead,clearHitRecords}) {
  const person=other.actor,who=nameOf(other),prior=findContact(state.collisionContacts,runner.uuid,person.uuid);
  if(prior)throw new Error(`${runner.name} and ${who} have been in contact since their collision in turn ${prior.turn}, phase ${prior.phase}, so this is not a new one. Step apart or go around.`);
  assertContactCapacity(state.collisionContacts,runner.uuid,person.uuid);
  const moving=movingPerson(person.system,state),impact=footImpact({dx,dy,speed},moving?{...moving,speed:otherSpeed(moving.speed)}:null);
  if(!impact.speed)throw new Error(`${who} is moving the same way at least as fast, so there is no collision; let them move first or go around.`);
  const read=()=>facts([...[runner,person].map(({system})=>[system.pedestrian,system.lastFired,system.onFoot,system.health,system.medical?.dead,system.carriedObstacle,system.boarding,system.personalOperation]),tokenPose(token).pose,tokenPose(other).pose,levelOf(token),levelOf(other),encounter()]);
  const seen=read(),formula=ramFormula(footCollisionDice(impact.speed)),rolled=await roll(formula),damage=footCollisionDamage(rolled.total);
  if(!same(read(),seen))throw new Error("Someone in this collision changed while it was rolled; nothing was applied. Take the step again.");
  const facing=impact.type==="standing"?"":` ${impact.type}`;
  const summary=`${runner.name} runs into ${who}${facing} at ${impact.speed} mph, ${rollReport(formula,rolled)}: ${damage} damage to each. ${runner.name} stops and moves no more this turn`;
  const before=foundry.utils.deepClone(runner.system.pedestrian??{}),stopped={...before,stoppedTurn:`${state.id}:${state.turn}`,...(before.pace==="sprint"?{sprintedPhase:true}:{})};
  const write=record=>confirmedWrite(()=>saveRunner(record),()=>same(runner.system.pedestrian,record));
  if(!(await write(stopped)).saved) {
    const back=same(runner.system.pedestrian,before)||(await write(before)).saved;
    throw new Error(`${runner.name}'s collision with ${who} could not be recorded; nobody was hurt. ${back?"Take the step again.":"The GM checks the runner's movement this turn."}`);
  }
  const earlier={contacts:state.collisionContacts,pending:[...state.pending],started:state.movementStarted},reports=[summary];
  const hits=damage?[person,runner].map(actor=>({actorUuid:actor.uuid,amount:damage,dice:[],collision:true,cause:"collision"})):[];
  let saving=false,saved=false;
  try {
    if(hits.length)await ensureHitStore();
    // Ahead of the queue, unless its first hit has started: that hit's key must not change, so these wait for phase end.
    const waits=headStarted(state,pendingHitKey);
    state.collisionContacts=markContactApplied(recordContact(state.collisionContacts,{actors:[runner.uuid,person.uuid],tokens:[token.uuid,other.uuid],scene:token.parent.id,turn:state.turn,phase:state.phase}),runner.uuid,person.uuid);
    if(waits)state.pending.push(...hits);else state.pending.unshift(...hits);
    state.movementStarted=true;
    saving=true;await saveEncounter(state);saved=true;
    // The unfinished hit still needs its record, so nothing is cleared.
    if(waits&&hits.length)return `${reports.join("; ")}; another hit is unfinished, so these apply at phase end.`;
    for(const _ of hits)await resolveQueueHead(state,reports);
  } catch(error) {
    const hit=`${runner.name}'s collision with ${who}`,rolls=`${rollReport(formula,rolled)}, ${damage} damage to each`;
    let outcome=saved?"landed":saving?"unknown":"absent";
    if(outcome==="unknown")try{const now=encounter();if(now.id===state.id)outcome=findContact(now.collisionContacts,runner.uuid,person.uuid)?"landed":"absent";}catch{/* stays unknown */}
    if(outcome==="absent") {
      // Nothing of it stays in memory for a later save, and the runner may go on.
      Object.assign(state,{collisionContacts:earlier.contacts,pending:earlier.pending,movementStarted:earlier.started});
      const back=(await write(before)).saved,rest=back?"nothing of it was applied":`nobody was hurt, but ${runner.name} stays stopped this turn`;
      error.message=`${hit} could not be recorded (${error.message}); ${rest}. Rolled ${rolls}. The GM applies it by hand.`;
      error.publicMessage=`${hit} could not be recorded; ${rest}. The GM has the reason.`;
    } else if(outcome==="unknown") {
      error.message=`Whether ${hit} was saved could not be read back (${error.message}). Rolled ${rolls}. Check the encounter's queued hits before applying anything by hand.`;
      error.publicMessage=`Whether ${hit} was saved could not be confirmed; the GM checks it.`;
    } else {
      error.message=`${hit} was interrupted (${error.message}); the rest of it resolves at phase end, without applying any part twice.`;
      error.publicMessage=`${hit} was interrupted; the rest of it resolves at phase end. ${error.publicMessage??"The GM has the reason."}`;
    }
    throw error;
  }
  if(hits.length)await clearHitRecords().catch(()=>{});
  return `${reports.join("; ")}.`;
}
