// SPDX-License-Identifier: GPL-3.0-only
import {activeRuleset} from "./ruleset.mjs";
import {electronicsPower} from "../rules/laser-reserve.mjs";
// Keeps the encounter's record of the fight (issue #590; module/rules/fight-record.mjs has the rules). The record is
// part of the encounter and is worked out again inside each of its saves, from the saved queue, the documents and the
// attacks noted since the last save (encounter-store.mjs, setFightRecorder). A command never edits it, so it can neither
// conflict with another command's save nor be undone by one. A fault here never stops play: the record stays as it was.
import {updateFight,queueChange,newFight,fightFacts,foughtAtAll,confirmedKills} from "../rules/fight-record.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {drivingAbility} from "../rules/vehicles.mjs";
import {guidanceOperator,linkedSender} from "./remote-guidance.mjs";
import {controllerId} from "../rules/substitute-driver.mjs";
import {installedWorking,beamPowerWorking,DROPPED_KINDS} from "../rules/equipment.mjs";
import {motiveSupply} from "../rules/gasoline.mjs";
import {backupCharge} from "../rules/second-plant.mjs";
import {ammunitionSupply} from "../rules/ammunition.mjs";
import {requireWeaponMount} from "../rules/turrets.mjs";
import {shotPower} from "../rules/twin-laser.mjs";
import {drawRefusal} from "../rules/shot-draw.mjs";
import {wheelsDisabled} from "../rules/movement-readiness.mjs";
import {cycleDown} from "../rules/fallen-cycle.mjs";
import {computerGunners} from "../rules/computer-gunner.mjs";
import {personalFiringVehicles} from "../rules/personal-readiness.mjs";
import {tripodItem} from "../rules/personal-tripods.mjs";
import {COMPENDIUM_PUBLICATION,isArcheryWeapon,isEdgedWeapon} from "../rules/compendium-skills.mjs";
import {worldPublications} from "./publications.mjs";
import {isArenaWall} from "../rules/arena-walls.mjs";
import {encounterScene} from "./encounter-scene.mjs";
import {mutateEncounter,readEncounter,setFightRecorder} from "./encounter-store.mjs";
import {gmNotice} from "./gm-notice.mjs";

// The attacks a player gives as a command: whoever is named as the target was attacked, hit or missed.
const ATTACKS=["attack","areaSweep","computerGunnerFire","personalAttack","fireTripod","meleeAttack","cycleBladePass","collision"];
// Skills used by a person's own attacks. A tripod weapon is fired with Gunnery.
const HAND_SKILLS={personalAttack:"handgunner",throwGrenade:"handgunner",throwOutGrenade:"handgunner",firePersonalGrenadeLauncher:"handgunner",meleeAttack:"martialArts",fireTripod:"gunnery"};
const CREW_SKILLS={attack:"gunnery",areaSweep:"gunnery",fireGrenadeLauncher:"gunnery",detonateMines:"gunnery"};
const REPORTS_KEPT=10;

let source=null,notes=[];
const lookup=uuid=>{try{return globalThis.foundry?.utils?.fromUuidSync?.(uuid)??null;}catch{return null;}};
const aboardOf=(actor,state)=>[...new Set([...(actor.system.crew??[]).map(member=>member.actorId),actor.system.design?.sidecar&&actor.system.sidecar?.attached?actor.system.sidecar.passengerId:""].filter(Boolean))]
  .map(id=>game.actors.get(id)).filter(person=>person?.type==="driver"&&!representedOnFoot(person.system,state.participants?.includes(person.uuid))&&(!person.system.seatedVehicle||person.system.seatedVehicle===actor.uuid));

// A console operator works the receiver, but stays aboard the sender.
function remoteDriver(actor,state) {
  if(!actor.system.guidance?.senderId)return null;
  const person=guidanceOperator(actor,state);
  return person&&aboardOf(linkedSender(actor),state).includes(person)&&conscious(person.system)?person:null;
}

// A tripod weapon is a vehicle weapon fired with Gunnery. From a vehicle its gunner earns what any gunner does; on foot it is the person's own attack.
const tripodSource=(person,vehicle)=>({vehicle:vehicle??null,person,skill:"gunnery",hand:!vehicle});
// Who makes the attacks of a command: its vehicle and the crew member who acts, or its character and what they ride in.
function commandSource(action,actor,payload,state) {
  if(action==="selectSweepCasualties"){const sweep=(state.pendingSweeps??[]).find(entry=>entry.id===payload.sweepId);return sweep?{vehicle:sweep.attackerUuid,person:null,skill:"gunnery",hand:false}:null;}
  if(actor?.type==="vehicle") {
    // The crew member named, a sidecar's passenger included, or whoever is driving now.
    const skill=CREW_SKILLS[action]??null,shooter=skill?game.actors.get(payload.person||controllerId(actor.system)):null;
    return {vehicle:actor.uuid,person:shooter&&(aboardOf(actor,state).includes(shooter)||shooter===remoteDriver(actor,state))?shooter.uuid:null,skill,hand:false};
  }
  if(actor?.type!=="driver")return null;
  const foot=representedOnFoot(actor.system,state.participants?.includes(actor.uuid)),carrier=foot?null:personalFiringVehicles(actor,state,[...game.actors])[0];
  const item=payload?.itemId?actor.items?.get(payload.itemId):null;
  const compendiumOn=worldPublications().has(COMPENDIUM_PUBLICATION);
  if(action==="fireTripod"||action==="firePersonalGrenadeLauncher"&&tripodItem(item)) {
    return {...tripodSource(actor.uuid,carrier?.uuid),...(compendiumOn&&isArcheryWeapon(item)?{skill:"archery"}:{})};
  }
  const skill=compendiumOn&&action==="personalAttack"&&isArcheryWeapon(item)?"archery":compendiumOn&&action==="meleeAttack"&&payload?.mode==="blade"&&isEdgedWeapon(item)?"blade":HAND_SKILLS[action]??null;
  return {vehicle:carrier?.uuid??null,person:actor.uuid,skill,hand:Object.hasOwn(HAND_SKILLS,action)};
}

/** Runs one command, with every hit it queues credited to whoever gave it, and brings the record up to date after it. */
export async function recordingFight({action,actorUuid,payload={}},task) {
  notes=[];source=null;
  const state=readState();
  if(state?.active&&typeof action==="string")try{source=commandSource(action,lookup(actorUuid),payload??{},state);}catch{source=null;}
  let result,done=false;
  try {
    result=await task();
    if(source&&ATTACKS.includes(action)&&payload?.targetType!=="ground")for(const uuid of [payload?.targetUuid,...(Array.isArray(payload?.targetUuids)?payload.targetUuids:[])].filter(value=>typeof value==="string")){const target=lookup(uuid);noteAttack(source,(target?.actor??target)?.uuid);}
    done=true;
  } finally {
    source=null;
    // A refused command writes nothing. One that failed part-way, with harm already done, still brings the record up to date.
    if(done||notes.length)await bringUpToDate();
    notes=[];
  }
  return result;
}
const readState=()=>{try{return readEncounter();}catch{return null;}};
async function bringUpToDate() {
  try {
    const state=readState();if(!state?.active)return;
    if(recordFight(state,state).fight!==state.fight)await mutateEncounter(()=>{});
  } catch(error){try{gmNotice(`The fight's record could not be brought up to date (${error.message}). Check the awards at the end of the encounter.`);}catch{/* nothing to tell */}}
}

/** An attack made on someone, whether or not it hit. */
export const noteAttack=(by,target)=>{if(by&&target)notes.push({kind:"attack",by,target});};
/** The TV crew roll for the fight that is about to end. */
export const noteCrewDie=die=>{notes.push({kind:"crewDie",die});};
/** Whether the running encounter may leave a report: it has a fight, or an attack its next save takes in. */
export const fightToReport=state=>foughtAtAll(state.fight?.now)||notes.some(note=>note.kind==="attack");
/** Harm done at once, without a queued hit. */
export const noteStruck=(by,target)=>{if(by&&target)notes.push({kind:"struck",by,target});};
/** The queue's first hit is dropped by the GM: it strikes nobody. */
export const noteDiscarded=()=>{notes.push({kind:"discarded"});};
/** Hits about to be queued by something other than the running command; `by` null when nobody made them. */
export const noteQueued=(by,hits)=>{for(const hit of hits)notes.push({kind:"queued",by:by??null,target:hit.actorUuid});};
/** The vehicle and crew member of the running command's own shots; a weapon that fires itself has nobody. */
export const vehicleSource=(vehicle,person)=>({vehicle:vehicle.uuid,person:person===undefined?(source?.vehicle===vehicle.uuid?source.person:null):person,skill:"gunnery",hand:false});
/** Whoever threw or launched a grenade. */
export function grenadeSource(grenade) {
  const actor=lookup(grenade.actor);
  if(actor?.type==="vehicle")return {vehicle:actor.uuid,person:grenade.gunner??null,skill:"gunnery",hand:false};
  if(actor&&grenade.tripod)return tripodSource(actor.uuid,grenade.vehicle);
  return actor?{vehicle:grenade.vehicle??null,person:actor.uuid,skill:"handgunner",hand:true}:null;
}

const plant=items=>items.some(item=>item.system.kind==="plant");
function machine(actor) {
  const {system}=actor,items=actor.items.contents,turn=system.turnState??{};
  // A record that was never built up has no power unit to lose, so it is taken as fit to move.
  const unbuilt=!plant(items)&&!system.initialized;
  const mobile=!system.destroyed&&!turn.rolledTo&&!turn.upsideDown&&!cycleDown(turn)&&!wheelsDisabled(system,items)&&(unbuilt||installedWorking(items,"plant")&&motiveSupply(system,items)>0||backupCharge(items)>0);
  const ready=items.filter(item=>item.type==="weapon"&&weaponLoaded(system,items,item,mobile));
  return {mobile,armed:ready.length>0,selfArmed:ready.some(item=>item.system.automatic)||ready.length>0&&computerGunners(items).length>0};
}
// Whether a weapon can still be fired. One that only drops things behind a moving vehicle is no use to one that is stuck.
function weaponLoaded(system,items,item,mobile) {
  const data=item.system;
  if(data.personal||data.location==="cargo"||data.durability.value<=0||data.targetingLaser||(DROPPED_KINDS.includes(data.kind)&&!mobile))return false;
  if(data.onSidecar&&!(system.design?.sidecar&&system.sidecar?.attached))return false;
  try{requireWeaponMount(items,data,system);}catch(error){if(!/^Raise/.test(error.message))return false;}
  try{return data.kind==="laser"?beamPowerWorking(items)&&electronicsPower(system,items)>=shotPower(data)||backupCharge(items)>=shotPower(data):ammunitionSupply(data).ammunition.value>0&&!drawRefusal(items,system,data);}catch{return false;}
}
// Sides come from the counters' dispositions, once some counters differ. When all are alike, everyone is on their own.
function sideReader(state) {
  const scene=encounterScene(state),tokens=new Map();
  for(const token of scene?.tokens?.contents??[])if(token.actor&&state.participants?.includes(token.actor.uuid)&&!tokens.has(token.actor.uuid))tokens.set(token.actor.uuid,token.disposition);
  const sides={1:"friendly",[-1]:"hostile",[-2]:"hostile"},mixed=new Set([...tokens.values()].filter(value=>Object.hasOwn(sides,value)).map(value=>sides[value])).size>1;
  return uuid=>mixed?sides[tokens.get(uuid)]??"":"";
}

function views(state,fight) {
  const sideOf=sideReader(state),vehicles=[],people=new Map();
  const addPerson=(person,foot)=>{if(people.has(person.uuid))return;const {health,medical,campaign}=person.system;people.set(person.uuid,{id:person.uuid,name:person.name,side:sideOf(person.uuid),foot,awake:conscious(person.system),dead:medical?.dead===true||health.value<0||(health.value===0&&medical?.stable!==true),health:health.value,prestige:campaign?.prestige??0,kills:confirmedKills(person.system)});};
  for(const uuid of state.participants??[]) {
    const actor=lookup(uuid);if(actor?.type!=="vehicle")continue;
    const aboard=aboardOf(actor,state),remote=remoteDriver(actor,state),driver=remote??aboard.find(person=>person.id===controllerId(actor.system)),can=machine(actor);
    for(const person of aboard)addPerson(person,false);
    vehicles.push({id:uuid,name:actor.name,side:sideOf(uuid),aboard:aboard.map(person=>person.uuid),driver:driver?{person:driver.uuid,skill:drivingAbility(actor.system.design,driver.system).key}:null,able:Boolean(remote)||aboard.some(person=>conscious(person.system)),destroyed:actor.system.destroyed===true,burning:actor.system.burning===true,...can});
  }
  for(const uuid of [...(state.participants??[]),...(fight?.people??[]).map(entry=>entry.key)]){const actor=lookup(uuid);if(actor?.type==="driver")addPerson(actor,representedOnFoot(actor.system,state.participants?.includes(uuid)));}
  return {vehicles,people:[...people.values()]};
}

// The finished fights are changed only here, between encounters: the recorder takes the change into the write under way.
let reportChange=null;
export async function changeReports(change) {
  let applied=false;
  try{await mutateEncounter(state=>{if(state.active)throw new Error("Change a finished fight's report between encounters.");reportChange=reports=>{const kept=change(reports);applied=true;return kept;};});}finally{reportChange=null;}
  if(!applied)throw new Error("The fight's report could not be changed. Try again.");
}
// A scene with arena walls is an arena; the GM can say otherwise.
function fightDetails(state,taken) {
  const scene=encounterScene(state),walled=(scene?.regions?.contents??[]).some(region=>isArenaWall((region.flags??region.toObject(true).flags)?.["ballistic-asphalt"]?.terrain));
  return {ruleset:activeRuleset(state),scene:scene?.name??"",kind:walled?"arena":"road",crewDie:taken.find(note=>note.kind==="crewDie")?.die??null};
}

/**
 * The fight record to save with `next`, given the encounter saved before it. Returns {fight, saved}: `saved` is called
 * once the save is confirmed, when the attacks it took in are done with.
 */
export function recordFight(current,next) {
  const held=current.fight??{},reports=held.reports??[],taken=[...notes];
  try {
    // A fight already under way when this record came in is recorded from here on.
    const fresh=current.id!==next.id||!current.active;
    if(!next.active&&(fresh||!held.now)) {
      if(!reportChange)return {fight:current.fight};
      const change=reportChange;reportChange=null;return {fight:{...held,reports:change(reports)}};
    }
    let now=fresh||!held.now?newFight(next.id):held.now;
    const before=fresh?[]:current.pending??[],after=next.pending??[],settled=Math.max(0,(next.resolvedHits??0)-(current.resolvedHits??0)),discarded=taken.some(note=>note.kind==="discarded");
    const {slots,gone}=queueChange(before,after,settled),queued=taken.filter(note=>note.kind==="queued");
    const claim=hit=>{const at=queued.findIndex(note=>note.target===hit.actorUuid);if(at>=0)return queued.splice(at,1)[0].by;return source&&hit.explosionOf===undefined&&source.vehicle!==hit.actorUuid&&source.person!==hit.actorUuid?source:null;};
    const origins=after.map((hit,index)=>slots[index]===null?claim(hit):now.origins[slots[index]]??null);
    const attacks=[...taken.filter(note=>note.kind==="attack"),...after.flatMap((hit,index)=>slots[index]===null&&origins[index]?[{by:origins[index],target:hit.actorUuid}]:[])].map(({by,target})=>({by,target}));
    // The hit at the head of the queue counts from when it starts to apply: what it does can be saved before it leaves.
    const head=next.hitStarted&&(fresh||!held.now||next.hitStarted!==current.hitStarted)&&after.length&&origins[0]?[{by:origins[0],target:after[0].actorUuid}]:[];
    const struck=[...taken.filter(note=>note.kind==="struck").map(({by,target})=>({by,target})),...(discarded?[]:gone.map(index=>({by:now.origins[index]??null,target:before[index].actorUuid}))),...head];
    const updated=updateFight(now,{...views(next.active?next:{...next,active:true},now),attacks,struck,turn:next.turn});
    now=JSON.stringify(updated.origins)===JSON.stringify(origins)?updated:{...updated,origins};
    const saved=()=>{notes=notes.filter(note=>!taken.includes(note));};
    if(next.active)return {fight:now===held.now?current.fight:{now,reports},saved};
    // The encounter ends: its facts are kept for the awards until the GM records or drops them.
    return {fight:{reports:foughtAtAll(now)?[...reports.filter(entry=>entry.id!==now.id),fightFacts(now,fightDetails(current,taken))].slice(-REPORTS_KEPT):reports},saved};
  } catch(error) {
    console.error("Ballistic Asphalt fight record",error);
    return {fight:current.fight};
  }
}
setFightRecorder(recordFight);
