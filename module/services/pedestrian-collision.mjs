// SPDX-License-Identifier: GPL-3.0-only
// Vehicles hitting people on foot (Classic p. 45; #15): who a path reaches, and one hit resolved. The damage goes
// through the encounter's hit queue, as a mine's does: every die is rolled first, one save then records the contact
// and queues both hits, and each hit applies as recorded steps, so an interrupted one never applies twice.
import {firstContact} from "../rules/terrain-scene.mjs";
import {firstMeeting} from "../rules/fall-contact.mjs";
import {counterCorners,overlaps} from "../rules/geometry.mjs";
import {savedPositionTolerance} from "../rules/fixed-obstacle-collision.mjs";
import {assertContactCapacity,findContact,markContactApplied,recordContact,longCollisionPlace,LONG_SIDE_BACKS} from "../rules/collision-contact.mjs";
import {counterLayout,isLongBody,facingSurface,placeLabel} from "../rules/armor-locations.mjs";
import {pedestrianCollision,pedestrianImpact,pedestrianImpactType,PEDESTRIAN_HAZARD} from "../rules/pedestrian-collision.mjs";
import {climbRecord,climbText} from "../rules/climbing.mjs";
import {heightsTouch} from "./climb-height.mjs";
import {ramFormula} from "../rules/collision-preview.mjs";
import {collisionMass} from "../rules/trip-mass.mjs";
import {frameDamage} from "../rules/body-options.mjs";
import {bumperSpikesAtContact,installedWorking,ramplateAtContact} from "../rules/equipment.mjs";
import {bladeKind,bladePassKey} from "../rules/cycle-command-readiness.mjs";
import {FACINGS} from "../rules/construction.mjs";
import {choice} from "../rules/validation.mjs";
import {levelOf} from "./evening-out.mjs";
import {pendingHitKey} from "./component-hits.mjs";

const nameOf=token=>token.name??token.actor.name;
const RESOLVE="the GM resolves it with the collision control, with that counter targeted";
const COVERED=["safe","peeking"];

// The person's square, drawn in by one saved-position rounding step on each side, so passing beside someone is not contact.
function personBox(token,tokenPose) {
  const shape=tokenPose(token),inset=2*savedPositionTolerance(shape.scale);
  return {pose:shape.pose,length:Math.max(0.05,shape.length-inset),width:Math.max(0.05,shape.width-inset)};
}

/**
 * The people on foot a sampled path hits, in the order given, and notes for those it touches but does not hit
 * automatically: anyone already under the counter as the move begins, and anyone in cover. A climber whose lowest point is
 * at or above the vehicle's top is passed under (Sacha, 2026-12-25).
 * `arrival`: the counter came down here (a landing), so whoever is under it is hit (Sacha's ruling of 2026-12-25, #37).
 * `meets(person, fraction)`: whether a falling vehicle is at that person's height there; it replaces the level check.
 */
export function pedestriansOnPath(actor,token,samples,people,state,{tokenPose,arrival=false,meets=null}) {
  const events=[],notes=[],geometry=tokenPose(token),level=levelOf(token);
  if(!samples.length||(samples.length<2&&!arrival))return {events,notes};
  for(const [order,person] of people.entries()) {
    if((!meets&&levelOf(person)!==level)||person.actor.system.medical?.dead===true)continue;
    const box=personBox(person,tokenPose),corners=counterCorners(box.pose,box.length,box.width);
    const over=pose=>overlaps(counterCorners(pose,geometry.length,geometry.width),corners);
    const contact=meets?firstMeeting(samples,(pose,fraction)=>over(pose)&&meets(person,fraction)):firstContact(samples,over);
    // Page 20: people a vehicle stays in contact with are not hit again.
    if(!contact||findContact(state.collisionContacts,actor.uuid,person.actor.uuid))continue;
    const who=`${actor.name}, ${nameOf(person)}`;
    if(!meets&&!heightsTouch(token,person)){if(contact.index>0)notes.push(`${actor.name} passes under ${nameOf(person)}, ${climbText(climbRecord(person.actor.system.pedestrian,state))}`);}
    else if(!arrival&&!meets&&contact.index===0)notes.push(`${who}: already touching as the move began, so not a new collision`);
    else if(COVERED.includes(person.actor.system.pedestrian?.cover))notes.push(`${who}: the path crosses a pedestrian in cover; not applied. If the vehicle reaches them, ${RESOLVE}`);
    else events.push({pedestrian:person,index:contact.index,pose:contact.pose,order});
  }
  events.sort((first,second)=>first.index-second.index);
  return {events,notes};
}

/**
 * One collision's plan, read with no roll or write; throws the reason it cannot be resolved.
 * `type` and `side` are the GM's own choice, else null.
 */
export function planPedestrianHit(actor,token,person,state,{pose,heading,speed,type=null,side=null,exact=false},{tokenPose,designFor}) {
  if(person.actor.system.medical?.dead===true)throw new Error(`${nameOf(person)} is dead; there is no collision to resolve.`);
  const shape={...tokenPose(token),pose},box=exact?tokenPose(person):personBox(person,tokenPose);
  const impact=pedestrianImpact(shape,box,heading);
  if(!impact)throw new Error("Position the counters at actual contact before resolving a collision.");
  assertContactCapacity(state.collisionContacts,actor.uuid,person.actor.uuid);
  // On a long vehicle the person's place along the side names its half (Compendium 1990 p. 63; issue #22).
  const long=isLongBody(actor.system.design.body);
  const face=side===null?(long?longCollisionPlace(impact.face,shape,box.pose,counterLayout(actor.system.design.body,shape.length,shape.width,actor.system.design.bed)):impact.face):choice(side,long?[...FACINGS,...LONG_SIDE_BACKS]:FACINGS,"First collision facing"),kind=type??(facingSurface(face) in {front:1,right:1,rear:1,left:1}?pedestrianImpactType(shape,facingSurface(face),heading):impact.type);
  const items=actor.items.contents,mass=collisionMass(actor.system,()=>designFor(actor).weight),blade=bladeKind(actor);
  // A passing strike already made this phase used the blades on this person.
  const passed=(state.cycleBladePasses??[]).includes(bladePassKey(state,actor,person.actor));
  const input={type:kind,speed:Math.abs(speed),vehicleDm:mass.modifier,ramplate:Boolean(ramplateAtContact(items,face)),blades:installedWorking(items,blade.kind)&&!passed,
    brushcutter:face==="front"&&installedWorking(items.filter(item=>item.system.mount==="front"),"brushcutter")};
  const base=pedestrianCollision(input);
  if(!base.speed)throw new Error("A stationary vehicle does not hit anyone; there is no collision speed.");
  return {face,faceName:placeLabel(face,actor.system.design.body),input,base,bladeName:blade.blades,spikes:Boolean(bumperSpikesAtContact(items,face)),formula:ramFormula(base.dice)};
}

const fraction=value=>value===1/3?"1/3":value===2/3?"2/3":String(value);
/** The plan as the GM reads it before rolling. */
export function pedestrianPlanText(actor,person,{face,faceName=face,input,base,bladeName,spikes,formula}) {
  const extra=[spikes&&"bumper spikes add a doubled 1d6",input.ramplate&&"the ram plate doubles it and halves the vehicle's own",input.blades&&`+2 for ${bladeName}`,input.brushcutter&&"+2 for the brushcutter"].filter(Boolean);
  return `Ready: ${actor.name} hits ${nameOf(person)}, a pedestrian: ${input.type} on the ${faceName} facing at ${base.speed} mph; ${formula}, times ${fraction(input.vehicleDm)} to the person${extra.length?` (${extra.join("; ")})`:""} and times 1/5 to the vehicle, each rounded down; D${PEDESTRIAN_HAZARD} hazard, speed unchanged.`;
}

// Whether the collision was saved, read back from the stored encounter.
function savedOutcome(state,encounter,actor,person) {
  try{const now=encounter();if(now.id!==state.id)return "unknown";return findContact(now.collisionContacts,actor.uuid,person.actor.uuid)?"landed":"absent";}catch{return "unknown";}
}

/**
 * Resolves one hit. `at` is the pose it happened at (null for the saved counter), `hazard` false for a vehicle already
 * rolling over. deps: roll, rollReport, prepareVehicleDamage, ensureHitStore, headStarted, saveEncounter, encounter,
 * resolveQueueHead, clearHitRecords.
 */
export async function hitPedestrian(actor,token,person,plan,state,{at=null,heading,surface=null,inherit=true,hazard=true,onLoss=null,before=null,aloft=false},deps) {
  const {face,faceName=face,input,spikes,formula,bladeName}=plan,{roll,rollReport}=deps,name=nameOf(person);
  const ram=await roll(formula),spike=spikes?await roll("1d6"):null;
  const result=pedestrianCollision({...input,damageRoll:ram.total,spike:spike?.total??0}),ownDamage=frameDamage(result.vehicleDamage,actor.system.design);
  const vehicleHit={actorUuid:actor.uuid,side:face,amount:ownDamage,dice:[],collision:true,cause:"ram",...(hazard?{hazard:PEDESTRIAN_HAZARD}:{}),...(surface?{surface}:{}),travelHeading:heading,inherit,...(aloft?{aloft:true}:{}),...(at?{controlAt:{...at}}:{})};
  let excess="";
  // Damage past an armored part outside the body has no printed order: only that part of the hit is the GM's.
  if(ownDamage)try{await deps.prepareVehicleDamage(actor,vehicleHit,state,{exteriorBarrier:true});}
  catch(error){if(error.code!=="collision-exterior-excess")throw error;vehicleHit.amount=0;excess=`; the GM applies the vehicle's ${ownDamage} damage to its ${faceName}, because it goes past a part outside the armor`;}
  const hits=[...(result.personDamage?[{actorUuid:person.actor.uuid,amount:result.personDamage,dice:[],collision:true,cause:"collision"}]:[]),...(vehicleHit.amount||vehicleHit.hazard?[vehicleHit]:[])];
  const extras=[spike&&`bumper spikes ${rollReport("1d6",spike)}, doubled`,input.ramplate&&"ram plate",input.blades&&`${bladeName} +2`,input.brushcutter&&"brushcutter +2"].filter(Boolean);
  const summary=`${actor.name} hits ${name}: ${input.type} on the ${faceName} at ${result.speed} mph, ${rollReport(formula,ram)}${extras.length?`; ${extras.join("; ")}`:""}; ${result.personDamage} damage to ${name}, ${ownDamage} to the vehicle${hazard?`; D${PEDESTRIAN_HAZARD} hazard`:""}${excess}`;
  let saving=false,saved=false;
  const earlier={contacts:state.collisionContacts,pending:[...state.pending]};
  const reports=[summary];
  try {
    if(hits.length)await deps.ensureHitStore();
    // Ahead of the queue, unless its first hit has started: that hit's key must not change, so these wait for phase end.
    const waits=deps.headStarted(state,pendingHitKey);
    state.collisionContacts=markContactApplied(recordContact(state.collisionContacts,{actors:[actor.uuid,person.actor.uuid],tokens:[token.uuid,person.uuid],scene:token.parent.id,turn:state.turn,phase:state.phase}),actor.uuid,person.actor.uuid);
    if(waits)state.pending.push(...hits);else state.pending.unshift(...hits);
    saving=true;await deps.saveEncounter(state);saved=true;
    if(waits&&hits.length){reports.push("another hit is unfinished, so this one applies at phase end");return reports;}
    const note=await before?.();if(note)reports.push(note);
    for(const _ of hits)await deps.resolveQueueHead(state,reports,hit=>hit.actorUuid===actor.uuid?{onLoss}:{});
  } catch(error) {
    const outcome=saved?"landed":saving?savedOutcome(state,deps.encounter,actor,person):"absent",hit=`${actor.name}'s collision with ${name}`;
    const facts=`${rollReport(formula,ram)}${spike?`, bumper spikes ${rollReport("1d6",spike)}`:""}; ${result.personDamage} damage to ${name}, ${ownDamage} to the vehicle`;
    if(outcome==="absent") {
      // Nothing of it stays in memory for a later save.
      state.collisionContacts=earlier.contacts;state.pending=earlier.pending;
      error.message=`${hit} could not be recorded (${error.message}); nothing of it was applied. Rolled ${facts}. The GM applies it by hand.`;
      error.publicMessage=`${hit} could not be recorded; nothing of it was applied. The GM has the reason.`;
    } else if(outcome==="unknown") {
      error.message=`Whether ${hit} was saved could not be read back (${error.message}). Rolled ${facts}. Check the encounter's queued hits before applying anything by hand.`;
      error.publicMessage=`Whether ${hit} was saved could not be confirmed; the GM checks it.`;
    } else {
      error.message=`${hit} was interrupted (${error.message}); the rest of it resolves at phase end, without applying any part twice.`;
      error.publicMessage=`${hit} was interrupted; the rest of it resolves at phase end. ${error.publicMessage??"The GM has the reason."}`;
    }
    throw error;
  }
  if(hits.length)await deps.clearHitRecords().catch(()=>{});
  return reports;
}
