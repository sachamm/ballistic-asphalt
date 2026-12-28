// SPDX-License-Identifier: GPL-3.0-only
// Classic pp. 22-23: a car that takes 10 or more points of damage in a phase
// leaves a debris counter beside it, at the point hit; 20 or more points, a
// lost wheel or lost metal armor leave an obstacle instead. The encounter
// keeps each vehicle's damage points as they stood when the phase began, and
// the phase end compares them with the vehicle now.
import {mutateEncounter} from "./encounter-store.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";
import {phaseDamageTaken,producedCounterCorners,debrisOrObstacleGenerated,PRODUCED_COUNTER} from "../rules/terrain.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {sceneTerrainRegions} from "../rules/terrain-scene.mjs";
import {placeScatter,SCATTER_COUNT,SCATTER_MAX_DROPS} from "../rules/debris-scatter.mjs";
import {terrainRegionSources} from "./terrain-regions.mjs";
import {BASE_FACINGS as SIDES,bodyFacings} from "../rules/armor-locations.mjs";
import {isLastPhase} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";

const ID="ballistic-asphalt";
const PLACEMENT_NAMES={front:"in front of",rear:"behind",left:"on the left of",right:"on the right of"};

// A vehicle's damage points: armor per side (plastic and metal), sidecar
// armor, each item's DP, each wheelguard's armor layers and each tire.
// Personal gear stowed in the vehicle is not part of it. A wheelguard's DP is
// only a marker that stays 1 while its armor lasts, so its plastic and metal
// are recorded instead.
export function vehicleDamageRecord(actor) {
  const armor=(source,places=SIDES)=>Object.fromEntries(places.filter(side=>source?.[side]).map(side=>[side,{plastic:source[side].value??0,metal:source[side].metal??0}]));
  const guards=actor.items.contents.filter(item=>item.system?.kind==="wheelguard");
  const components=actor.items.contents.filter(item=>Number.isFinite(item.system?.durability?.value)&&item.system.kind!=="wheelguard"&&item.system.personal!==true&&!String(item.system.kind??"").startsWith("personal"));
  return {
    armor:armor(actor.system.armor,bodyFacings(actor.system.design?.body)),
    sidecarArmor:armor(actor.system.sidecarArmor),
    ...(actor.system.design?.bedBox?{bedBoxArmor:armor(actor.system.bedBoxArmor)}:{}),
    components:Object.fromEntries(components.map(item=>[item.id,item.system.durability.value])),
    wheelguards:Object.fromEntries(guards.map(item=>[item.id,{corner:item.system.guardCorner??"",plastic:item.system.guardFake?0:item.system.guardArmor?.value??0,metal:item.system.guardMetal?.value??0}])),
    // Keyed by position rather than listed, so the saved encounter holds no list here.
    tires:Object.fromEntries((actor.system.tires??[]).map((tire,index)=>[index,{corner:tire.corner??"",value:tire.value??0,wheelLost:Boolean(tire.wheelLost)}]))
  };
}

// The vehicle's counter, found on any scene, or null with the reason.
const findCounter=(counter,actor)=>{try{return {token:counter(actor)??null};}catch(error){return {token:null,error:readFailure(error,`${actor.name}'s counter could not be found`)};}};
// A vehicle's record also names the scene its counter was on, so a retried
// phase end looks there first for the Region an earlier attempt placed.
const recordOf=(actor,counter)=>({...vehicleDamageRecord(actor),sceneId:findCounter(counter,actor).token?.parent?.id??null});

// Records for every vehicle among `actors`, keyed by UUID.
export const damageBaselines=(actors,{counter})=>Object.fromEntries(actors.filter(actor=>actor?.type==="vehicle").map(actor=>[actor.uuid,recordOf(actor,counter)]));

const sourceKey=(state,actor)=>`${state.id}:${state.turn}:${state.phase}:${actor.uuid}`;

/**
 * At the end of a phase, compares each participating vehicle with the record
 * from the phase's start, places any debris or obstacle Region the damage
 * produces, and stores fresh records in `state.damageBaseline` for the next
 * phase. A vehicle with no record yet (an encounter saved before this
 * existed) only gets one. Each Region goes on the scene of the vehicle's
 * counter (never simply the viewed scene) and carries the encounter, turn,
 * phase and vehicle it came from, so a retried phase end finds it on any
 * scene instead of placing it twice. Placement failures are reported for the
 * GM instead of stopping the phase. `counter(actor)` returns the vehicle's
 * token on any scene, or null; `scenes()` lists every scene.
 */
export async function produceDebris(state,options) {
  return (await produceDebrisDetailed(state,options)).summaries;
}
// As produceDebris, also listing each Region confirmed in place, so a report
// replayed later can check it is still there.
async function produceDebrisDetailed(state,{counter,tokenPose,participants,scenes}) {
  const previous=state.damageBaseline??{},next={},summaries=[],placements=[];
  const vehicles=participants.filter(actor=>actor?.type==="vehicle").map(actor=>({actor,found:findCounter(counter,actor),before:previous[actor.uuid],source:sourceKey(state,actor)}));
  // One read of every Region an earlier attempt at this phase end placed, on
  // the recorded scenes, the counters' scenes and every other scene.
  const all=scenes?.()??[];
  const searched=[...new Set([...vehicles.map(({before})=>all.find(scene=>scene?.id===before?.sceneId)),...vehicles.map(({found})=>found.token?.parent),...all].filter(Boolean))];
  const earlier=phaseRegions(searched,vehicles.map(({source})=>source));
  if(earlier.problem)summaries.push(`Some Regions could not be read while checking for debris or obstacles placed by an earlier attempt at this phase end (${earlier.problem}); check the scenes for any that no longer apply`);
  for(const {actor,found,before,source} of vehicles) {
    const now=vehicleDamageRecord(actor);
    next[actor.uuid]={...now,sceneId:found.token?.parent?.id??null};
    if(!before)continue;
    // A phase-start record that cannot be read is reported, not allowed to
    // stop every later phase end; the fresh record above replaces it.
    let taken;
    try{taken=phaseDamageTaken(before,now);}catch(error){summaries.push(`${actor.name}'s damage record from the phase start could not be read (${readFailure(error,`${actor.name}'s damage record from the phase start could not be read`)}); check by hand whether it produced debris or an obstacle this phase`);continue;}
    const result=debrisOrObstacleGenerated(taken),placed=earlier.found.get(source);
    if(!result.kind){if(placed)summaries.push(placed.others?`${placed.others+1} Regions record ${actor.name}'s counter for this phase end, but its damage this phase (${taken.phaseDamage}) no longer produces one; remove them all by hand`:staleCounter(actor,taken,placed.data.flags?.[ID]));continue;}
    if(placed?.others)summaries.push(`${placed.others+1} Regions record ${actor.name}'s counter for this phase end, which should have one; keep one and remove the others by hand`);
    const outcome=await placeCounter(actor,result,taken,{state,source,found,placed,problem:earlier.problem,tokenPose});
    if(typeof outcome==="string"){summaries.push(outcome);continue;}
    placements.push({index:summaries.length,...outcome.check});
    summaries.push(outcome.text);
  }
  state.damageBaseline=next;
  return {summaries,placements};
}

/** World setting: the last phase end's debris records and reports (GM-written). */
export const PHASE_DEBRIS="phaseDebris";
const json=value=>JSON.stringify(value??null);
const phaseStamp=state=>`${state.id}:${state.turn}:${state.phase}`;
const isPlain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
// The digest covers the phase mark too, so a record whose mark was changed
// (to another phase or to nothing) fails its check instead of passing as
// some other phase's record.
// A begun debris step may also hold an explosion's scatter, drawn before
// its Regions are made; a record without one keeps its earlier digest.
// So does a begun end of turn without `turnStart` (below).
const recordDigest=({stamp,step,fire,baseline,summaries,placements,vehicles,scatter,turnStart})=>producedRegionId(`ledger:${json([stamp,step,fire,baseline,summaries,placements,vehicles,...(scatter===undefined?[]:[scatter]),...(turnStart===undefined?[]:[{turnStart}])])}`);
const discardDigest=stamp=>producedRegionId(`discarded:${stamp}`);
const texts=list=>Array.isArray(list)&&list.every(text=>typeof text==="string");
// A record holds this phase end's end-of-turn effects (phase 5), its debris,
// or both; each part present must be whole. `step` marks a step begun but
// not finished: "fire" (the end-of-turn effects) or "debris".
// `turnStart: true`, on a begun end of turn and in the saved `fire`, says
// handling recovers as the next turn begins (Sacha, 2026-12-26). A record
// without it is an earlier version's, whose end-of-turn effects included the
// recovery.
const wholeRecord=record=>{try{
  const fireOk=record.fire===undefined||(isPlain(record.fire)&&texts(record.fire.summaries));
  const debris=["baseline","summaries","placements"].filter(key=>key in record);
  // A discard never carries an explosion's scatter.
  if(record.turnStart!==undefined&&(record.step!=="fire"||record.turnStart!==true))return false;
  if(record.step==="discard")return typeof record.stamp==="string"&&texts(record.vehicles)&&record.fire===undefined&&!("scatter" in record)&&debris.length===0&&record.digest===recordDigest(record);
  if(record.scatter!==undefined&&(record.step!=="debris"||!isPlain(record.scatter)||!Object.values(record.scatter).every(isPlain)))return false;
  if(record.step!==undefined)return typeof record.stamp==="string"&&fireOk&&debris.length===0&&record.vehicles===undefined&&(record.step==="debris"||(record.step==="fire"&&record.fire===undefined))&&record.digest===recordDigest(record);
  const debrisOk=debris.length===0?record.fire!==undefined:debris.length===3&&isPlain(record.baseline)&&texts(record.summaries)&&Array.isArray(record.placements)&&record.placements.every(isPlain);
  return typeof record.stamp==="string"&&fireOk&&debrisOk&&record.digest===recordDigest(record);
}catch{return false;}};
async function saveLedger(record) {
  let error=null,confirmed=false;
  try{await game.settings.set(ID,PHASE_DEBRIS,record);}catch(caught){error=caught;}
  try{confirmed=json(game.settings.get(ID,PHASE_DEBRIS))===json(record);}catch(caught){error??=caught;}
  return confirmed?null:error?readFailure(error,"The debris record could not be saved"):"it did not read back as written";
}

/**
 * The saved record as it bears on this phase end: `use` (a whole record of
 * its debris), `fireDone` (a whole record of its end-of-turn effects only),
 * `fireStarted` (those effects begun but not confirmed: the GM decides),
 * `debrisStarted` (the debris step begun; it is safe to run again),
 * `fresh` (none for it, or the GM discarded it) or `damaged` (one that
 * cannot be read, or one for this phase end, or of unknown kind, that fails
 * its check). A damaged record stops the phase advance: running the debris
 * step again would count damage dealt after it (a next-phase grenade) against
 * this phase.
 */
export function phaseDebrisStatus(state) {
  const stamp=phaseStamp(state);
  let ledger;
  try{ledger=game.settings.get(ID,PHASE_DEBRIS);}catch(error){return {status:"damaged",problem:"it could not be read",cause:error};}
  if(ledger==null||(isPlain(ledger)&&!Object.keys(ledger).length))return {status:"fresh"};
  if(!isPlain(ledger))return {status:"damaged",problem:"not a record"};
  // The record is checked before its phase mark is trusted.
  // A discarded phase end is worked out afresh, but play stays refused until
  // it is advanced.
  if("discarded" in ledger)return Object.keys(ledger).length===2&&typeof ledger.discarded==="string"&&ledger.digest===discardDigest(ledger.discarded)?{status:ledger.discarded===stamp?"discarded":"fresh"}:{status:"damaged",problem:"its check failed"};
  if(!wholeRecord(ledger))return {status:"damaged",problem:"its check failed"};
  if(ledger.stamp!==stamp)return {status:"fresh"};
  return {status:ledger.step==="discard"?"discarding":ledger.step==="fire"?"fireStarted":ledger.step==="debris"?"debrisStarted":"baseline" in ledger?"use":"fireDone",ledger};
}

const damagedNote=problem=>`The debris record saved for this phase end is damaged or unreadable (${problem}), so the phase was not advanced: working the debris out again could count damage dealt after the debris step (a next-phase grenade, for example) toward this phase. Check the vehicles and the debris and obstacle Regions, then use "Discard and re-run" and advance again; the debris step is then worked out again from the phase start, and any Region already placed is found. ${RERUN_WARNING}`;
const RERUN_WARNING="At the end of phase 5, the end-of-turn effects (fire, speed losses, deceleration and the rest, and handling recovery if an earlier system version began them) are then applied again too: undo by hand any that were already applied";
const startedNote=ledger=>`An earlier attempt at this phase end began the end-of-turn effects (${ledger.turnStart?"":"handling recovery, "}fire, speed losses, deceleration and the rest) but did not confirm them, so the phase was not advanced. Check the vehicles: if the effects were applied, use "Confirm phase end applied" and advance; if not, use "Discard and re-run" and advance (undo by hand any effect that was applied)`;

/** Throws the GM note when the record is damaged; otherwise returns the status. */
export function assertPhaseDebrisUsable(state) {
  const status=phaseDebrisStatus(state);
  // A read failure's own text stays in the GM's error notice (issue #190).
  if(status.status==="damaged")throw Object.assign(new Error(damagedNote(status.cause?`${status.problem}: ${failureText(status.cause)}`:status.problem)),{code:"phase-debris-damaged",publicMessage:damagedNote(status.problem)});
  if(status.status==="fireStarted")throw Object.assign(new Error(startedNote(status.ledger)),{code:"phase-end-started"});
  if(status.status==="discarding")throw Object.assign(new Error("A discard of this phase end was interrupted; use \"Discard and re-run\" again to finish it, then advance."),{code:"phase-end-discarding"});
  return status;
}

/**
 * True while a record of this phase end waits on its advance (the advance
 * failed after the fire or debris step was saved). Play in the old phase
 * then could change what that record says happened, so gameplay commands
 * are refused until the phase is advanced.
 */
export function phaseEndInProgress(state,action) {
  const {status}=phaseDebrisStatus(state);
  // With a damaged or discarded record the phase end works everything out
  // again, so what the advance needs first (movement, casualty selection)
  // stays possible; all else waits for the advance.
  if(["damaged","discarded"].includes(status)&&PHASE_PREREQUISITES.has(action))return false;
  return ["use","fireDone","fireStarted","debrisStarted","damaged","discarded","discarding"].includes(status);
}
/**
 * Every vehicle with explosion provenance from this phase end: a pending
 * note (an explosion rolled whose wreck update may not have landed), a
 * five-counter reminder, or this phase end's mark on the vehicle. Pending
 * notes and reminders are cleared at each advance, so they are all this
 * phase end's; `exploded` also holds earlier phases' explosions, which are
 * kept, so it is not a source here (its entries for these vehicles go).
 */
async function phaseExplosions(state) {
  const stamp=phaseStamp(state),vehicles=[...Object.keys(state.explosionPending??{}),...Object.keys(state.explosionReminders??{})];
  for(const uuid of state.participants??[]){const actor=await fromUuid(uuid);if(actor?.type==="vehicle"&&actor.system.turnState?.explosion===stamp)vehicles.push(uuid);}
  return [...new Set(vehicles)];
}

/** The GM sheet's recovery controls: which buttons to show. */
export function phaseEndRecoveryControls(state,user) {
  if(!user?.isGM||!state.active)return {debrisRecordDamaged:false,phaseEndUnconfirmed:false};
  const {status}=phaseDebrisStatus(state);
  return {debrisRecordDamaged:["damaged","fireStarted","discarding"].includes(status),phaseEndUnconfirmed:status==="fireStarted"};
}
const PHASE_PREREQUISITES=new Set(["move","skipMovement","movePedestrian","finishPedestrianMove","selectSweepCasualties"]);

/**
 * End-of-turn fire (phase 5) is applied once per phase end: the reports of a
 * fire step already saved for this phase end, or null when it must run.
 */
export function endTurnFireDone(state) {
  const {status,ledger}=assertPhaseDebrisUsable(state);
  return ledger?.fire?[...ledger.fire.summaries]:null;
}

/** True when this phase end's saved end-of-turn effects included the handling recovery (an earlier version's record). */
export function endTurnRecovered(state) {
  const {ledger}=assertPhaseDebrisUsable(state);
  return Boolean(ledger?.fire)&&ledger.fire.turnStart!==true;
}

/** Marks the end-of-turn effects begun, before any is applied. */
export async function beginEndTurnFire(state) {
  const record={stamp:phaseStamp(state),step:"fire",turnStart:true};
  record.digest=recordDigest(record);
  const problem=await saveLedger(record);
  if(problem)throw new Error(`The phase end could not be marked as begun (${problem}), so nothing at the end of the turn was applied; advance again.`);
}

/** GM only: the end-of-turn effects begun by an earlier attempt were applied. */
export async function confirmPhaseEnd(state) {
  const {status,ledger}=phaseDebrisStatus(state);
  if(status!=="fireStarted")throw new Error("No unconfirmed phase end to confirm.");
  const record={stamp:phaseStamp(state),fire:{summaries:["End-of-turn effects confirmed applied by the GM"],...(ledger.turnStart?{turnStart:true}:{})}};
  record.digest=recordDigest(record);
  const problem=await saveLedger(record);
  if(problem)throw new Error(`The confirmation could not be saved (${problem}); try again.`);
  return "Phase end confirmed applied: the next advance goes on from the debris step without applying the end-of-turn effects again.";
}

/**
 * Saves that this phase end's end-of-turn effects were applied, with their
 * reports, before the debris step; a retry then skips them. If the save
 * fails the phase end stops here, and the begun mark makes the GM decide.
 */
export async function recordEndTurnFire(state,summaries) {
  const record={stamp:phaseStamp(state),fire:{summaries:[...summaries],turnStart:true}};
  record.digest=recordDigest(record);
  const problem=await saveLedger(record);
  if(problem)throw new Error(`End-of-turn fire was applied, but its record could not be saved (${problem}), so the phase was not advanced. Check the vehicles, then confirm the phase end applied (or discard and re-run it) and advance again.`);
}

/** Clears the record when an encounter starts (confirmed; throws if not). */
export async function clearPhaseDebris() {
  const problem=await saveLedger({});
  if(problem)throw new Error(`The previous encounter's debris record could not be cleared (${problem}); try starting the encounter again.`);
}

/**
 * GM only: discards a damaged debris record, so the next advance works the
 * debris step out again. Refused when the record is not damaged.
 */
export async function discardPhaseDebris(state) {
  const {status,ledger}=phaseDebrisStatus(state);
  if(!["damaged","fireStarted","discarding"].includes(status))throw new Error("The debris record for this phase end is not damaged or unconfirmed; nothing was discarded.");
  // An explosion recorded by this phase end is re-run with the rest: its
  // vehicle mark and its encounter records go, so the re-run decides afresh
  // (the GM has undone its effects by hand).
  // The vehicles are saved first (an interrupted discard is finished from
  // this list, not from marks it may already have cleared), then their
  // encounter records go, then their marks.
  const lastPhase=isLastPhase(state,activeRuleset(state));
  if(lastPhase) {
    const stamp=phaseStamp(state);
    let vehicles=status==="discarding"?ledger.vehicles:null;
    if(!vehicles) {
      vehicles=await phaseExplosions(state);
      const pending={stamp,step:"discard",vehicles};pending.digest=recordDigest(pending);
      const problem=await saveLedger(pending);
      if(problem)throw new Error(`The discard could not be started (${problem}); nothing was changed. Try again.`);
    }
    const drop=record=>Object.fromEntries(Object.entries(record??{}).filter(([uuid])=>!vehicles.includes(uuid)));
    await mutateEncounter(draft=>{if(phaseStamp(draft)!==stamp)throw new Error("The encounter moved on; nothing was discarded.");Object.assign(draft,{exploded:drop(draft.exploded),explosionReminders:drop(draft.explosionReminders),explosionPending:drop(draft.explosionPending),
      // Its blast hits still queued go too (none has begun: they wait for the fire step to end), as the re-run rolls them again.
      ...(draft.hitStarted?{}:{pending:(draft.pending??[]).filter(hit=>!vehicles.includes(hit.explosionOf))})});});
    for(const uuid of vehicles){const actor=await fromUuid(uuid);if(actor?.system.turnState?.explosion===stamp)await actor.update({"system.turnState.explosion":null});}
    // A mark still there (an update refused without an error) leaves the
    // discard to be finished.
    for(const uuid of vehicles){const actor=await fromUuid(uuid);if(actor?.system.turnState?.explosion===stamp)throw new Error(`${actor.name}'s explosion mark could not be cleared; use "Discard and re-run" again.`);}
  }
  const problem=await saveLedger({discarded:phaseStamp(state),digest:discardDigest(phaseStamp(state))});
  if(problem)throw new Error(`The debris record could not be discarded (${problem}); try again.`);
  return `Debris record discarded: the next advance works this phase end's debris out again from the phase start; check its report against the Regions already placed.${lastPhase?` ${RERUN_WARNING}.`:""}`;
}

// A replayed report checks each Region it says is in place; one missing or
// changed since gets the GM a note to check it instead.
function replayed({summaries,placements}) {
  const reports=[...summaries];
  for(const {index,sceneId,regionId,request,note} of placements) {
    let ok=false;
    try{
      const scene=game.scenes?.get?.(sceneId)??(canvas?.scene?.id===sceneId?canvas.scene:null);
      ok=matchesRequest(scene?.regions?.get(regionId)?.toObject(true),request);
    }catch{ok=false;}
    if(!ok&&Number.isInteger(index)&&index>=0&&index<reports.length)reports[index]=note;
  }
  return reports;
}

/**
 * Debris for this phase end, done once. Steps after it (the next phase's
 * grenades, for example) can damage vehicles before the phase advance is
 * saved. So the new records and the reports are saved straight away in their
 * own setting, marked with this phase end, with a digest, and confirmed by
 * read-back. A retry after a failed advance finds the mark, repeats the
 * reports (checking each Region they say is in place) and takes the saved
 * records, so later damage counts toward the next phase, not this one. A
 * damaged record stops the advance until the GM discards it.
 * (The encounter itself cannot take a separate save before the advance: the
 * store refuses a phase change over a save it did not read.)
 */
export async function phaseEndDebris(state,options) {
  const stamp=phaseStamp(state),{status,ledger}=assertPhaseDebrisUsable(state);
  if(status==="use") {
    state.damageBaseline=structuredClone(ledger.baseline);
    return replayed(ledger);
  }
  // The step is marked begun, so play in the old phase stays refused if it
  // stops part-way (a counter picked up then would be placed again).
  // An explosion's scatter drawn by an earlier attempt is kept, so the retry
  // places the same counters instead of scattering them again.
  const fire=ledger?.fire?{fire:ledger.fire}:{},drawn=status==="debrisStarted"&&ledger.scatter?{scatter:ledger.scatter}:{},begun={stamp,step:"debris",...fire,...drawn};
  begun.digest=recordDigest(begun);
  const unmarked=await saveLedger(begun);
  if(unmarked)throw new Error(`The debris step could not be marked as begun (${unmarked}), so no debris was placed; advance again.`);
  const {summaries,placements}=await produceDebrisDetailed(state,options);
  // The scatter comes after this phase's own counters, so it avoids them too.
  // Its drops are saved with the begun mark before any of its Regions is made.
  const saveDrops=async scatter=>{
    const marked={stamp,step:"debris",...fire,scatter};marked.digest=recordDigest(marked);
    const problem=await saveLedger(marked);
    if(problem)throw new Error(`The explosion debris could not be recorded before it was scattered (${problem}), so no explosion debris was placed and the phase was not advanced; advance again.`);
  };
  const scattered=await scatterExplosions(state,options,{saved:begun.scatter,save:saveDrops});
  for(const placement of scattered.placements)placements.push({...placement,index:summaries.length+placement.index});
  summaries.push(...scattered.summaries);
  // The end-of-turn record is kept, so a retry skips those effects as well.
  const record={stamp,...fire,baseline:state.damageBaseline,summaries:[...summaries],placements};
  record.digest=recordDigest(record);
  const problem=await saveLedger(record);
  // Without the record, grenades resolved next could be counted against
  // this phase on a retry, so the phase end stops here. The reports are not
  // given: a counter placed by hand now has no record of its source, so the
  // retry would place another. The retry finds any Region already placed
  // and gives the reports once its record is saved.
  if(problem)throw new Error(`The debris record for this phase end could not be saved (${problem}), so the phase was not advanced. Don't place any debris or obstacle by hand yet: advance the phase again, and its report says what was placed and what is still needed.`);
  return summaries;
}

// Each produced Region's id is derived from its source, so a retried phase
// end finds it even if its flags were lost, and Foundry refuses to create a
// second Region with the same id. 16 letters and digits, as Foundry's own ids.
const ID_CHARACTERS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
// Four independent 32-bit hashes (FNV-1a with distinct seeds, then a final
// avalanche) give four characters each.
export function producedRegionId(source) {
  let id="";
  for(const seed of [0x811c9dc5,0x9e3779b9,0x85ebca6b,0xc2b2ae35]) {
    let hash=seed>>>0;
    for(const character of String(source))hash=Math.imul(hash^character.codePointAt(0),0x01000193)>>>0;
    hash^=hash>>>16;hash=Math.imul(hash,0x85ebca6b)>>>0;hash^=hash>>>13;hash=Math.imul(hash,0xc2b2ae35)>>>0;hash^=hash>>>16;hash>>>=0;
    for(let digit=0;digit<4;digit++){id+=ID_CHARACTERS[hash%62];hash=Math.floor(hash/62);}
  }
  return id;
}

// A read failure's text, never empty, so an inconclusive search always blocks
// a possible duplicate.
// A failed read or write: its own text goes to the GM's notice (issue #190),
// and the public phase report says only that the GM has the reason.
const readFailure=(error,what)=>{gmNotice(`${what}: ${failureText(error)}.`);return "the GM has the reason";};

// The Regions this phase end's sources produced, found by derived id or by
// their source flag, with their saved data and scene; and the first read
// problem, if any. Only candidates are serialized: a Region with one of the
// derived ids, or whose document flags (read without serializing it) name
// one of the sources. One unreadable Region does not hide the others, and an
// unrelated one is never read.
function phaseRegions(scenes,sources) {
  const ids=new Map(sources.map(source=>[producedRegionId(source),source])),wanted=new Set(sources),found=new Map();let problem=null;
  // Flags that cannot be read make the search inconclusive rather than
  // passing the Region over.
  const flagSource=region=>{try{return (region.flags??region._source?.flags)?.[ID]?.producedBy?.source;}catch(error){problem??=readFailure(error,"A Region's flags could not be read while checking for debris");return undefined;}};
  for(const scene of scenes) {
    let regions;
    try{regions=scene.regions.contents;}catch(error){problem??=readFailure(error,`The Regions of ${scene?.name??"a scene"} could not be read while checking for debris`);continue;}
    for(const region of regions) {
      if(!ids.has(region?.id)&&!wanted.has(flagSource(region)))continue;
      let data;
      try{data=region.toObject(true);}catch(error){problem??=readFailure(error,"A Region could not be read while checking for debris");continue;}
      // The source record decides; the derived id only finds a Region whose
      // record is missing. A Region recording another source is not ours.
      const flagged=data?.flags?.[ID]?.producedBy?.source;
      const source=typeof flagged==="string"?(wanted.has(flagged)?flagged:null):ids.get(region.id)??null;
      // More than one Region for a source is reported, not silently ignored.
      if(source&&found.has(source))found.get(source).others+=1;
      else if(source)found.set(source,{data,scene,id:region.id,others:0});
    }
  }
  return {found,problem};
}
// A retried phase end whose damage no longer produces anything (the GM lowered
// or restored it after a failed save) reports the Region the earlier attempt placed.
const staleCounter=(actor,taken,flags)=>`${actor.name}'s damage this phase (${taken.phaseDamage}) no longer produces a counter, but ${flags?.terrain?.kind??"a Region"} was already placed ${PLACEMENT_NAMES[flags?.producedBy?.placement]??"beside"} it for this phase; remove it by hand`;

// The Region data for a counter: on the counter's own floor (its level, and
// exactly its elevation, as terrainRegionSources reads them), so a road above
// or below is unaffected.
function counterRequest(token,result,{actor,state,source,tokenPose}) {
  const shape=tokenPose(token),corners=producedCounterCorners(shape.pose,result.placement,{length:shape.length,width:shape.width,kind:result.kind});
  const position=token.toObject(true),elevation=Number.isFinite(position.elevation)?position.elevation:0;
  return {
    _id:producedRegionId(source),
    name:`${result.kind==="obstacle"?"Obstacle":"Debris"} from ${actor.name} (turn ${state.turn}, phase ${state.phase})`,
    shapes:[{type:"polygon",points:corners.flatMap(point=>[point.x*shape.scale,point.y*shape.scale])}],
    elevation:{bottom:elevation,top:elevation,topInclusive:true},
    ...(position.level!=null?{levels:[position.level]}:{}),
    flags:{[ID]:{terrain:{kind:result.kind},producedBy:{source,placement:result.placement}}}
  };
}
// Whether saved Region data holds the requested counter: its source record,
// kind, polygon (to a pixel) and floor.
function matchesRequest(saved,request) {
  const flags=saved?.flags?.[ID],want=request.flags[ID];
  if(flags?.producedBy?.source!==want.producedBy.source||flags?.producedBy?.placement!==want.producedBy.placement||flags?.terrain?.kind!==want.terrain.kind)return false;
  const shape=saved.shapes?.length===1?saved.shapes[0]:null,points=request.shapes[0].points;
  // A subtractive (hole) polygon has no area, so it is not the counter.
  if(shape?.type!=="polygon"||shape.hole||shape.points?.length!==points.length||!shape.points.every((value,index)=>Number.isFinite(value)&&Math.abs(value-points[index])<=1))return false;
  const elevation=saved.elevation??{};
  if(elevation.bottom!==request.elevation.bottom||elevation.top!==request.elevation.top||elevation.topInclusive!==true)return false;
  // A counter with no level gets a Region with none (every level).
  return JSON.stringify([...(saved.levels??[])])===JSON.stringify(request.levels??[]);
}

// A lost part can leave the vehicle only once per encounter. Each gets its
// own source, independent of the ordinary phase damage counter (#593).
export function droppedObstacle(actor,token,state,tokenPose,{item,placement,label,kind="obstacle"}) {
  const source=JSON.stringify(["drop",state.id,actor.uuid,item]);
  const request=counterRequest(token,{kind,placement},{actor,state,source,tokenPose});
  request.name=`${label} from ${actor.name} (turn ${state.turn}, phase ${state.phase})`;
  return {sceneId:token.parent.id,request};
}

// A rack hit keeps this plan with its result. Reuse the original position
// even if the vehicle moved between an interrupted hit and the retry.
export async function placeDroppedObstacle(scene,{sceneId,request}) {
  if(!scene||scene.id!==sceneId)throw new Error("The scene for the dropped obstacle is unavailable.");
  const read=()=>scene.regions.get(request._id)?.toObject(true);
  if(!read()) {
    try{await scene.createEmbeddedDocuments("Region",[structuredClone(request)],{keepId:true});}
    catch(error){if(!matchesRequest(read(),request))throw error;}
  }
  if(!matchesRequest(read(),request))throw new Error(`${request.name} was not confirmed at its planned position.`);
}

// Every report names what was produced, why and where; an unclear point hit
// is said in each, since the GM may need to move or place the counter. The
// scenes are checked for this phase's Region first, so no report asks for a
// second counter by hand while one may already be there.
async function placeCounter(actor,result,taken,{state,source,found,placed,problem,tokenPose}) {
  const label=result.kind==="obstacle"?"an obstacle":"debris";
  const why=`${taken.phaseDamage} damage this phase${taken.wholeWheelLost?", a wheel lost":""}${taken.metalArmorLost?`, ${taken.metalArmorLost} metal armor lost`:""}`;
  const side=placement=>`${PLACEMENT_NAMES[placement]??"beside"} it`;
  const where=`${side(result.placement)}${taken.located?"":" (the point hit is unclear, so the GM may move it)"}`;
  const produced=`${actor.name} produced ${label} (${why})`,byHand=`place ${label} ${where} by hand`;
  const recheck=`${produced}, but the Region placed for this phase could not be found as placed when this report was repeated; check it and make sure it is ${label} ${where}`;
  const token=found.token,scene=token?.parent;
  let request=null,requestError=null,readable=false;
  try{readable=Boolean(scene?.regions);}catch(error){requestError=readFailure(error,`${actor.name}: ${label} could not be placed`);}
  if(token&&readable){try{request=counterRequest(token,result,{actor,state,source,tokenPose});}catch(error){requestError=readFailure(error,`${actor.name}: ${label} could not be placed`);}}
  // A retried phase end finds its own Region and checks it like a fresh one.
  // If the damage now calls for another kind or side (more damage since the
  // failed attempt), or the Region is not what was asked for, the GM decides.
  if(placed) {
    const flags=placed.data.flags?.[ID],kind=flags?.terrain?.kind,at=flags?.producedBy?.placement;
    if(kind!==result.kind||at!==result.placement)return `${produced}, but the Region already placed for this phase is ${kind??"untagged"} ${side(at)}; change it to ${label} ${where} by hand`;
    let matches=false;
    try{matches=Boolean(request)&&placed.scene===scene&&matchesRequest(placed.data,request);}catch{matches=false;}
    if(matches)return {text:`${produced}, already placed ${where}`,check:{sceneId:scene.id,regionId:placed.id??request._id,request,note:recheck}};
    return `${produced}, and a Region was already placed for this phase, but its position, floor or record could not be confirmed; check it and make sure it is ${label} ${where}`;
  }
  if(problem)return `${produced}, but the scenes' Regions could not all be checked (${problem}); check them and ${byHand} if it is missing`;
  if(!token)return `${produced}, but its counter could not be found${found.error?` (${found.error})`:" on any scene"}; ${byHand}`;
  if(!request)return `${produced}, but it could not be placed (${requestError??"its scene is unavailable"}); ${byHand}`;
  let created;
  try{[created]=await scene.createEmbeddedDocuments("Region",[request],{keepId:true});}
  catch(error){
    // The write may still have landed, so the GM checks before placing one.
    return `${produced}, but it could not be placed (${readFailure(error,`${actor.name}: ${label} could not be placed`)}); check the scene and ${byHand} if it is missing`;
  }
  const unconfirmed=`${produced}, but the Region was not confirmed saved; check the scene and ${byHand} if it is missing`;
  try{if(created?.id!==request._id||!matchesRequest(scene.regions.get(request._id)?.toObject(true),request))return unconfirmed;}
  catch{return unconfirmed;}
  return {text:`${produced}, placed ${where}`,check:{sceneId:scene.id,regionId:request._id,request,note:recheck}};
}

// Classic p. 22: an exploding car scatters five debris counters. When they
// cannot be scattered automatically, the GM drops them by hand.
export const explosionDebrisNote=name=>`${name} exploded: drop five debris counters from a foot above the explosion site, redrop any that miss the board or land on another counter, and mark each where it lands as a debris Region`;

// One scatter per vehicle per encounter: its counters' sources name the
// encounter and vehicle, not the phase, and each Region's id derives from its
// source, so neither a retry nor a re-run after a discard scatters twice.
const scatterSources=(state,uuid)=>Array.from({length:SCATTER_COUNT},(_,index)=>`${state.id}:explosion:${uuid}:${index}`);
// Foundry's own uniform source when present; a value outside [0, 1) is not trusted.
export function uniformDraw() {
  let value=NaN;
  try{value=CONFIG?.Dice?.randomUniform?.();}catch{value=NaN;}
  return typeof value==="number"&&value>=0&&value<1?value:Math.random();
}
const tokenLevel=token=>token.toObject?.(true)?.level??token.level??null;
// The playable board in inches (Foundry token coordinates include padding).
export function boardInches(scene,scale) {
  const rect=scene.dimensions?.sceneRect;
  const board=rect?.width&&rect?.height?{x:rect.x??0,y:rect.y??0,width:rect.width,height:rect.height}:scene.width&&scene.height?{x:0,y:0,width:scene.width,height:scene.height}:null;
  return board&&{x:board.x/scale,y:board.y/scale,width:board.width/scale,height:board.height/scale};
}
const COMPASS=["north","north-east","east","south-east","south","south-west","west","north-west"];
const inches=value=>`${Math.round(value*100)/100}"`;
// Where a counter went, from the middle of the wreck.
const bearing=(blast,at)=>{
  const dx=at.x-blast.x,dy=at.y-blast.y,distance=Math.hypot(dx,dy);
  if(distance<1e-9)return "on the blast point";
  const heading=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
  return `${inches(distance)} ${COMPASS[Math.round(heading/45)%8]}`;
};

// The counters on one counter's floor, for a scatter to avoid, with the scale, level and elevation they are on.
export function tableCounters(token,tokenPose) {
  const scene=token.parent,shape=tokenPose(token),position=token.toObject(true),level=position.level??null;
  const blockers=[];
  for(const other of scene.tokens) {
    if(!other.actor||!["vehicle","driver"].includes(other.actor.type)||(other.actor.type==="driver"&&other.actor.system.onFoot===false)||tokenLevel(other)!==level)continue;
    const body=tokenPose(other);blockers.push(counterCorners(body.pose,body.length,body.width));
  }
  // Only debris and obstacle Regions are counters; one whose shape cannot be read is reported.
  const {regions,unsupported}=sceneTerrainRegions(terrainRegionSources(scene,token).filter(source=>["debris","obstacle"].includes(source.terrain?.kind)),shape.scale);
  for(const region of regions)blockers.push(region.points);
  return {scene,shape,blockers,level,unread:unsupported.length,elevation:Number.isFinite(position.elevation)?position.elevation:0};
}

/**
 * The drops for one wreck, in inches on its counter's scene and floor. The
 * counters on the table are every vehicle and pedestrian counter on that
 * level (the wreck included) and every debris and obstacle Region on that
 * level and elevation; counters already placed for this scatter are kept
 * (`kept`), and only the rest are dropped. `planned` lists the counters
 * other wrecks' saved drops will place, by scene, level and elevation.
 */
function scatterPlan(token,{tokenPose,uniform,kept,planned}) {
  const {scene,shape,blockers,level,unread,elevation}=tableCounters(token,tokenPose);
  for(const other of planned)if(other.sceneId===scene.id&&other.level===level&&other.elevation===elevation)blockers.push(...other.corners);
  const blast={x:shape.pose.x,y:shape.pose.y},missing=kept.filter(keep=>!keep).length;
  const {placed}=placeScatter({center:blast,bounds:boardInches(scene,shape.scale),blockers,uniform,count:missing});
  const counters=kept.map(keep=>keep?"kept":placed.shift());
  return {sceneId:scene.id,scale:shape.scale,blast,level,elevation,counters,unread};
}
// The Region for one scattered counter, as its saved drop describes it.
const dropCorners=at=>counterCorners({x:at.x,y:at.y,rotation:at.rotation},PRODUCED_COUNTER.debris.long,PRODUCED_COUNTER.debris.short);
// The counters a saved plan places, in inches, for the next wreck to avoid.
const plannedCounters=plan=>({sceneId:plan.sceneId,level:plan.level,elevation:plan.elevation,corners:(plan.counters??[]).filter(at=>at&&at!=="kept").map(dropCorners)});
export function scatterRequest(plan,at,{name,state,source,label=`Debris from ${name}'s explosion (turn ${state.turn})`,placement="scatter"}) {
  const corners=dropCorners(at);
  return {
    _id:producedRegionId(source),
    name:label,
    shapes:[{type:"polygon",points:corners.flatMap(point=>[point.x*plan.scale,point.y*plan.scale])}],
    elevation:{bottom:plan.elevation,top:plan.elevation,topInclusive:true},
    ...(plan.level!=null?{levels:[plan.level]}:{}),
    flags:{[ID]:{terrain:{kind:"debris"},producedBy:{source,placement}}}
  };
}

/**
 * Scatters the five debris counters of each vehicle that exploded at this
 * phase end (`state.explosionReminders`), on the active GM's client. The
 * drops are made first and saved through `save` before any Region is made;
 * drops in `saved` (an earlier attempt's) are used instead of new ones.
 * Returns the reports, one per vehicle, and the Regions to check when a
 * report is repeated (`index` counts within these reports).
 */
async function scatterExplosions(state,{counter,tokenPose,scenes,uniform=uniformDraw},{saved,save}) {
  const uuids=Object.keys(state.explosionReminders??{}),summaries=[],placements=[];
  if(!uuids.length)return {summaries,placements};
  const plans={...(saved??{})},wrecks=[];
  for(const uuid of uuids) {
    const name=String(state.explosionReminders[uuid]??"A vehicle");
    let actor=null;
    try{actor=await fromUuid(uuid);}catch(error){wrecks.push({uuid,name,failure:readFailure(error,`${name}'s vehicle could not be read to scatter its debris`)});continue;}
    wrecks.push({uuid,name,actor,found:actor?findCounter(counter,actor):{token:null}});
  }
  const all=scenes?.()??[],searched=[...new Set([...wrecks.map(({uuid})=>all.find(scene=>scene?.id===plans[uuid]?.sceneId)),...wrecks.map(({found})=>found?.token?.parent),...all].filter(Boolean))];
  const earlier=phaseRegions(searched,uuids.flatMap(uuid=>scatterSources(state,uuid)));
  let drawn=false;
  for(const wreck of wrecks) {
    if(plans[wreck.uuid]||wreck.failure)continue;
    // Without a full check of earlier counters, a scatter could duplicate them.
    if(earlier.problem){wreck.failure=`the scenes' Regions could not all be checked for counters already scattered (${earlier.problem}); check them first`;continue;}
    const token=wreck.found?.token;
    if(!token){wreck.failure=`its counter could not be found${wreck.found?.error?` (${wreck.found.error})`:" on any scene"}`;continue;}
    // Two wrecks scattering at once avoid each other's counters too.
    try{plans[wreck.uuid]=scatterPlan(token,{tokenPose,uniform,kept:scatterSources(state,wreck.uuid).map(source=>earlier.found.has(source)),planned:Object.values(plans).map(plannedCounters)});drawn=true;}
    catch(error){wreck.failure=`it could not be worked out (${readFailure(error,`${wreck.name}'s debris could not be scattered`)})`;}
  }
  if(drawn)await save(plans);
  for(const wreck of wrecks) {
    const plan=plans[wreck.uuid];
    if(!plan){summaries.push(`${explosionDebrisNote(wreck.name)} (it could not be scattered automatically: ${wreck.failure})`);continue;}
    const sources=scatterSources(state,wreck.uuid),scene=all.find(candidate=>candidate?.id===plan.sceneId)??wreck.found?.token?.parent;
    const went=[],dropped=[],kept=[],extra=[],gone=[],unchecked=[],unconfirmed=[],checks=[];
    for(let index=0;index<sources.length;index++) {
      const source=sources[index],at=plan.counters?.[index],placed=earlier.found.get(source),label=`counter ${index+1}`;
      let request=null;
      try{if(at&&at!=="kept")request=scatterRequest(plan,at,{name:wreck.name,state,source});}catch{request=null;}
      if(placed) {
        let matches=false;
        try{matches=Boolean(request)&&placed.scene?.id===plan.sceneId&&matchesRequest(placed.data,request);}catch{matches=false;}
        if(matches){went.push(`${label} ${bearing(plan.blast,at)}`);checks.push({sceneId:plan.sceneId,regionId:placed.id,request});}
        else kept.push(label);
        if(placed.others)extra.push(label);
        continue;
      }
      // A saved plan is used even when the scenes could not all be checked, but
      // nothing is created that might duplicate a Region on them.
      if(at===null){dropped.push(label);continue;}
      if(earlier.problem){unchecked.push(label);continue;}
      if(at==="kept"){gone.push(label);continue;}
      if(!request){unconfirmed.push(label);continue;}
      let created=null;
      try{if(!scene?.regions)throw new Error("its scene is unavailable");[created]=await scene.createEmbeddedDocuments("Region",[request],{keepId:true});}
      catch(error){readFailure(error,`${wreck.name}: debris ${label} could not be placed`);unconfirmed.push(label);continue;}
      let confirmed=false;
      try{confirmed=created?.id===request._id&&matchesRequest(scene.regions.get(request._id)?.toObject(true),request);}catch{confirmed=false;}
      if(!confirmed){unconfirmed.push(label);continue;}
      went.push(`${label} ${bearing(plan.blast,at)}`);checks.push({sceneId:plan.sceneId,regionId:request._id,request});
    }
    const parts=[`${wreck.name} exploded: its five debris counters were scattered around the wreck${went.length?` (from its middle: ${went.join(", ")})`:kept.length||gone.length?"":", but none could be placed automatically"}`];
    if(dropped.length)parts.push(`${dropped.join(", ")} could not be placed after ${SCATTER_MAX_DROPS} drops each (off the board or on another counter): drop ${dropped.length===1?"it":"them"} by hand from a foot above the wreck and mark where ${dropped.length===1?"it lands":"they land"} as debris`);
    if(kept.length)parts.push(`a Region was already placed for ${kept.join(", ")} by an earlier attempt and was kept: check ${kept.length===1?"it":"them"}`);
    if(extra.length)parts.push(`more than one Region records ${extra.join(", ")}: keep one of each and remove the others by hand`);
    if(gone.length)parts.push(`a Region placed for ${gone.join(", ")} by an earlier attempt is no longer there: drop ${gone.length===1?"it":"them"} by hand if still wanted`);
    if(unchecked.length)parts.push(`${unchecked.join(", ")} ${unchecked.length===1?"was":"were"} not placed because the scenes' Regions could not all be checked (${earlier.problem}): check them and drop any missing by hand`);
    if(unconfirmed.length)parts.push(`${unconfirmed.join(", ")} could not be confirmed placed: check the scene and drop ${unconfirmed.length===1?"it":"them"} by hand if missing`);
    if(plan.unread)parts.push(`${plan.unread} debris or obstacle Region${plan.unread===1?"":"s"} on that floor could not be read and ${plan.unread===1?"was":"were"} not avoided`);
    const note=`${wreck.name} exploded and its debris counters were scattered, but they could not all be found as placed when this report was repeated; check the debris around the wreck${dropped.length?`; ${dropped.join(", ")} could not be placed automatically and ${dropped.length===1?"is":"are"} to be dropped by hand`:""}`;
    for(const check of checks)placements.push({index:summaries.length,...check,note});
    summaries.push(parts.join("; "));
  }
  return {summaries,placements};
}
// An explosion rolled by an earlier attempt at this phase end whose effects
// were not confirmed (the vehicle was not saved as destroyed).
export const incompleteExplosionNote=name=>`Possible incomplete explosion: an earlier attempt at this phase end rolled an explosion for ${name}, but its effects were not confirmed; check this vehicle (destroyed, components and occupants) and whether to drop five debris counters`;
