// SPDX-License-Identifier: GPL-3.0-only
import {launcherLoadRefusal,launcherFiringRefusal,occupiedVehicleRefusal,vehicleLauncherRefusal} from "../rules/grenade-readiness.mjs";
import {sightPenalty} from "../rules/personal-effects.mjs";
import {launcherSpare,personalLauncherClipCost,planPersonalLauncherLoad,planPersonalLauncherShot,personalLauncherLimits,vehicleLauncherModifiers} from "../rules/personal-grenade-launcher.mjs";
import {grenadeSchedule} from "../rules/grenades.mjs";
import {personalGunnery} from "../rules/personal-equipment.mjs";
import {laserScopeModifier} from "../rules/laser-scope.mjs";
import {riotShieldFirePenalty} from "../rules/riot-shield.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {firingSurface} from "./shot-conditions.mjs";
import {firingPoint} from "../rules/line-of-fire.mjs";
import {grenadeSearchlight,grenadeLightNote} from "./searchlights.mjs";
import {handOpening} from "../rules/convertible-top.mjs";
import {firingHeight} from "../rules/cloud-lines.mjs";
import {climbedFeet} from "./climb-height.mjs";
import {cloudSteps} from "../rules/combat.mjs";
import {groundTargetCloudDistance,groundTargetHotSmokeDistance} from "./cloud-lines.mjs";
import {hotSmokeBlocksIr} from "../rules/sand-and-hot-smoke.mjs";
import {choice,finite} from "../rules/validation.mjs";
import {inArc} from "../rules/geometry.mjs";
import {hazardInPhase} from "../rules/handling.mjs";
import {airborneFireModifier} from "../rules/airborne.mjs";
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {vehicleFamily,counterDimensions} from "../rules/vehicles.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
import {applyFundsTransaction,nextTransactionId} from "./funds.mjs";
import {privateFailure,failureText} from "./gm-notice.mjs";
import {levelRecord} from "./grenades.mjs";
import {tripodGunnery,tripodLauncherItem,tripodLauncherMagazineItem,tripodLauncherMagazineLoad} from "../rules/personal-tripods.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {checkReach} from "./personal-tripods.mjs";
import {activeRuleset} from "./ruleset.mjs";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Key-order-independent fingerprint of a document's system data without the fields a step
// writes, so any other edit made while a command runs (range, to-hit, storage, durability,
// magazines, wounds, boarding...) is detected without listing each field.
const stable=value=>JSON.stringify(value,(key,entry)=>entry&&typeof entry==="object"&&!Array.isArray(entry)?Object.fromEntries(Object.keys(entry).sort().map(name=>[name,entry[name]])):entry);
function rest(system,paths) {
  const copy=JSON.parse(JSON.stringify(system??{}));
  for(const path of paths){const parts=path.split("."),last=parts.pop(),parent=parts.reduce((node,part)=>node?.[part],copy);if(parent&&typeof parent==="object")delete parent[last];}
  return stable(copy);
}
const LAUNCHER_FIELDS=["ammunition","grenadeRounds","lastFired"],ACTION_FIELDS=["lastFired","pedestrian.pace","campaign.funds","campaign.fundsBase","campaign.ledger","campaign.log"];
const launcherState=system=>({ammunition:system.ammunition?.value,capacity:system.ammunition?.max,grenadeRounds:[...(system.grenadeRounds??[])],lastFired:system.lastFired??""});
const launcherChanges=(system,value)=>({"system.ammunition":{value:value.ammunition,max:value.capacity},"system.grenadeRounds":[...value.grenadeRounds],"system.lastFired":value.lastFired});
// A clip's recorded value follows the grenades it holds.
const clipState=system=>({...launcherState(system),cost:system.cost}),clipChanges=(system,value)=>({...launcherChanges(system,value),"system.cost":value.cost});
// A tripod magazine weighs what its grenades do too.
const magazineState=system=>({...clipState(system),weight:system.weight}),magazineChanges=(system,value)=>({...clipChanges(system,value),"system.weight":value.weight});
const actionState=system=>({lastFired:system.lastFired??"",pace:system.pedestrian?.pace??"stationary"});
const actionChanges=(system,value)=>({"system.lastFired":value.lastFired,"system.pedestrian.pace":value.pace});
// Someone firing from a vehicle has no walking pace to record.
const seatedState=system=>({lastFired:system.lastFired??""}),seatedChanges=(system,value)=>({"system.lastFired":value.lastFired});
// One tracked document write. Foundry resolves update() without a document when a
// pre-update hook cancels it, so a write counts only when the document is returned and a
// re-read shows the intended fields (the departure-mass check in gameplay.mjs does the same).
// A write that rejects may or may not have persisted, and another editor could have saved the
// same values meanwhile, so a document found at the written state after a rejected write is
// reported and left as found rather than reverted.
function tracked(label,document,read,changes,written,fields) {
  const step={label,document,read,changes,before:read(document.system),written,attempted:false,ambiguous:false};
  const untouched=rest(document.system,fields);
  step.is=value=>same(read(document.system),value);
  // Everything this step does not write is still as the command planned against.
  step.intact=()=>rest(document.system,fields)===untouched;
  step.write=async()=>{
    // Foundry also resolves an empty-diff update without a document, so a write that would
    // change nothing from the snapshot is skipped rather than mistaken for a cancelled one.
    if(same(step.before,written))return;
    // Anything else must still find the document as this command read it: a firing action
    // spent or a launcher edited meanwhile is a conflict, never a silent no-op.
    if(!step.is(step.before)||!step.intact())throw new Error(`${label[0].toUpperCase()}${label.slice(1)} changed while this command was running; nothing further was written.`);
    step.attempted=true;
    let updated;
    try { updated=await document.update(changes(document.system,written)); }
    // Its own text goes to the GM's notice; the error passed on names the write (issue #190).
    catch(error) { step.ambiguous=true;throw privateFailure(error,`Saving ${label} failed`); }
    // Foundry resolves a hook-cancelled update without a document and persists nothing, so a
    // value matching ours afterwards was written by someone else and must not be rolled back.
    if(!updated)step.attempted=false;
    if(!updated||!step.is(written))throw new Error(`Saving ${label} was not confirmed; nothing further was written.`);
  };
  return step;
}
// Rolls back only writes this command attempted, and only while the document still holds
// exactly what it wrote. A document changed by someone else in between is reported, not
// overwritten. Returns what could not be restored.
async function rollback(steps) {
  const problems=[];
  for(const step of steps.filter(step=>step.attempted&&!step.is(step.before))) {
    if(!step.is(step.written)){problems.push(`${step.label} (changed elsewhere since this command wrote it)`);continue;}
    if(step.ambiguous){problems.push(`${step.label} (its rejected write may instead have been recorded by another action; left as found)`);continue;}
    try {
      const updated=await step.document.update(step.changes(step.document.system,step.before));
      if(!updated||!step.is(step.before))problems.push(step.label);
    } catch {
      // A restoration that persisted before its call rejected (a throwing post-update hook)
      // still counts once the document is re-read at its earlier state.
      if(!step.is(step.before))problems.push(step.label);
    }
  }
  return problems;
}
const incomplete=(error,problems,note="")=>Object.assign(new Error(`${error.message} Recovery incomplete for ${problems.join(" and ")}; check them before retrying.${note}`,{cause:error}),{code:"personal-launcher-recovery-incomplete",unrestored:problems});
// Keeps the original error; reports anything the rollback could not restore.
async function recover(error,steps) {
  const problems=await rollback(steps);
  throw problems.length?incomplete(error,problems):error;
}
// Shared commands already resolve one at a time on the primary GM client. Launcher commands
// also run one at a time here, for every character, and each reads the encounter afresh once
// its turn comes. Calls made directly (a double click, tests, macros) therefore never plan
// from one baseline, and one shot's encounter read, save and confirmation finish before
// another's begin.
let launcherQueue=Promise.resolve();
function queued(task) {
  const run=launcherQueue.then(task);launcherQueue=run.catch(()=>{});
  return run;
}
const fresh=(state,deps)=>deps?.readEncounter?deps.readEncounter():state;
function launcher(actor,itemId) {
  const item=actor.items.get(itemId),refusal=launcherLoadRefusal(item);
  if(refusal)throw new Error(refusal);
  return item;
}
// A setup load writes only the launcher. A purchase pays first through the funds ledger:
// one entry keyed by this command's transaction id (so resolving the same command again is
// refused rather than charged), with the planned load in the campaign log of the same
// update. The launcher write follows, guarded against a load that changed meanwhile. If it
// fails and the launcher is confirmed back at its earlier load, a compensating credit keyed
// to that payment refunds it, so a failed load never costs anything. If the launcher may
// already hold the rounds, the payment is kept and the error names the transaction.
export function loadPersonalGrenadeLauncher(actor,payload,state,user,deps) {
  return queued(()=>loadLauncher(actor,payload,fresh(state,deps),user,deps));
}
async function loadLauncher(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to load the grenade launcher.");
  if(state.active)throw new Error("Load hand-held grenade launchers between encounters.");
  const item=launcher(actor,payload.itemId),paid=payload.paid===true;
  const plan=planPersonalLauncherLoad(item.system,{rounds:payload.rounds,paid,mode:payload.mode??"replace"});
  // Rounds are only sold for a launcher that could fire them; setup may still repair or unload.
  if(paid&&!launcherSpare(item))personalLauncherLimits(item.system);
  const written={ammunition:plan.ammunition.value,capacity:item.system.ammunition.max,grenadeRounds:plan.nextRounds,lastFired:item.system.lastFired??""};
  const step=tripodLauncherMagazineItem(item)?tracked("the magazine's rounds",item,magazineState,magazineChanges,{...written,...tripodLauncherMagazineLoad(plan.nextRounds)},[...LAUNCHER_FIELDS,"cost","weight"]):launcherSpare(item)?tracked("the clip's rounds",item,clipState,clipChanges,{...written,cost:personalLauncherClipCost(plan.nextRounds,item.system.clipType||"standard")},[...LAUNCHER_FIELDS,"cost"]):tracked("the launcher's rounds",item,launcherState,launcherChanges,written,LAUNCHER_FIELDS);
  // An encounter that started while the launcher write was pending undoes the load.
  const settled=()=>{
    if(fresh(state,deps).active)throw new Error("An encounter started while the launcher was being loaded; nothing was loaded.");
    if(!step.intact()||launcher(actor,payload.itemId)!==item)throw new Error("The launcher changed while it was being loaded; nothing was loaded.");
  };
  if(!paid) {
    try { await step.write();settled(); } catch(error) { await recover(error,[step]); }
  } else {
    const record={name:item.name,itemId:item.id,rounds:plan.addedRounds};
    // The id is taken up front, so a payment whose response was lost after it persisted is
    // still recognised from the ledger and the load goes ahead instead of leaving a charge.
    const txId=nextTransactionId(),ledger=()=>actor.system.campaign?.ledger??{};let payment;
    // Only an entry this attempt created can stand in for a lost response; one already there
    // means the command was resolved before.
    if(Object.hasOwn(ledger(),txId))throw new Error(`Payment ${txId} was already recorded; review the launcher before loading again.`);
    try { payment=await applyFundsTransaction(actor,{txId,delta:-plan.addedCost,kind:"personalAmmunition",label:item.name,insufficient:`Insufficient campaign funds; these grenades cost $${plan.addedCost}.`},{"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalAmmunition",...record,amount:-plan.addedCost}]}); }
    catch(error) {
      const entry=ledger()[txId];
      if(error?.code==="funds-replayed"||entry?.delta!==-plan.addedCost||entry?.kind!=="personalAmmunition")throw error;
      payment={txId};
    }
    if(payment.duplicate)throw new Error(`Payment ${txId} was already recorded; review the launcher before loading again.`);
    try {
      // The payment can yield to other commands, so loading is rechecked just before writing.
      if(fresh(state,deps).active)throw new Error("An encounter started while the purchase was being recorded; nothing was loaded.");
      if(!step.is(step.before))throw new Error("The launcher changed while the purchase was being recorded; nothing was loaded.");
      // Storage, durability, quantity or magazines are outside the snapshot, so the launcher
      // and its load plan are validated again as they are now.
      if(launcher(actor,payload.itemId)!==item)throw new Error("The launcher changed while the purchase was being recorded; nothing was loaded.");
      planPersonalLauncherLoad(item.system,{rounds:payload.rounds,paid,mode:payload.mode??"replace"});
      await step.write();settled();
    } catch(error) {
      const problems=await rollback([step]);
      if(problems.length)throw Object.assign(incomplete(error,problems,` Payment ${payment.txId} was kept because the launcher may already hold these rounds.`),{txId:payment.txId});
      try {
        await applyFundsTransaction(actor,{txId:`${payment.txId}-refund`,delta:plan.addedCost,kind:"personalAmmunitionRefund",label:item.name},{"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalAmmunitionRefund",...record,amount:plan.addedCost,refunds:payment.txId}]});
      } catch(refundError) {
        // A refund whose ledger entry persisted before the call rejected is already credited.
        const refund=actor.system.campaign?.ledger?.[`${payment.txId}-refund`];
        if(refund?.delta===plan.addedCost&&refund?.kind==="personalAmmunitionRefund")throw error;
        const unrefunded=incomplete(error,[`the refund of payment ${payment.txId}`],` Refund failure: ${failureText(refundError)}`);
        // The refund's own failure text stays in the GM's error notice (issue #190).
        throw Object.assign(unrefunded,{txId:payment.txId,publicMessage:incomplete({message:error.publicMessage??error.message},[`the refund of payment ${payment.txId}`]," Refund failure: the GM has the reason.").message});
      }
      throw error;
    }
  }
  return `${actor.name}, ${item.name}: ${plan.nextRounds.length} grenade${plan.nextRounds.length===1?"":"s"} recorded in load order [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:" during loadout setup"}.`;
}
// Every firing condition that the tracked snapshots do not cover. Run when the shot is planned
// and again just before it is recorded, so nothing that changed during the writes slips by.
function firingChecks(actor,payload,seat) {
  const item=actor.items.get(payload.itemId),refusal=launcherFiringRefusal(actor.system,actor.items.contents,item,{foot:!seat,role:seat?.role});
  if(refusal)throw new Error(refusal);
  return item;
}
const aboard=(actor,state)=>!representedOnFoot(actor.system,state.participants.includes(actor.uuid));
// The occupied vehicle (its record, the shooter's role and its turn state), or a refusal.
function firingSeat(actor,state,deps,checkAction=true) {
  const localOf=carrier=>deps.localState?.(carrier,state)??{},refusal=vehicleLauncherRefusal(actor,state,game.actors,localOf,{checkAction});
  if(refusal)throw new Error(refusal);
  const {carrier,role}=occupiedVehicleRefusal(actor,state,game.actors,"firing a grenade launcher from it");
  return {carrier,role,local:localOf(carrier)};
}
// Where the shot leaves from: the shooter's own counter on foot, or the occupied vehicle's.
// The token is resolved once; then every eligibility check is repeated and the pose derived
// from that token with no further lookups, so boarding, movement or a spent action during
// the lookup is seen before anything is planned or written.
async function firingPosition(actor,payload,state,user,deps) {
  let token;
  if(aboard(actor,state)) {
    if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
    const first=firingSeat(actor,state,deps);
    await deps.assertMovementComplete(state);
    token=await deps.tokenFor(first.carrier,payload.carrierTokenUuid,user);
    if(!aboard(actor,state))throw new Error(LEFT_POSITION);
    const seat=firingSeat(actor,state,deps);if(seat.carrier!==first.carrier||seat.role!==first.role)throw new Error(LEFT_POSITION);
    const shape=deps.tokenPose(token);
    return {token,seat,pose:{x:shape.pose.x,y:shape.pose.y,rotation:shape.pose.rotation,length:shape.length,width:shape.width,scale:shape.scale}};
  }
  await personalEquipmentContext(actor,payload,state,user,{...deps,tokenFor:async(...args)=>token=await deps.tokenFor(...args)});
  if(aboard(actor,state))throw new Error(LEFT_POSITION);
  const pose=await personalEquipmentContext(actor,payload,state,user,{...deps,tokenFor:()=>token,assertMovementComplete:()=>{}});
  return {token,seat:null,pose};
}
const LEFT_POSITION="The character changed position (on foot or aboard a vehicle) before firing; nothing was fired.";
// Writes the launcher, then the firing action, then the encounter. The
// re-read encounter is the commit point: the shot succeeded exactly when its grenade ID is
// saved there, whether or not the save call itself reported an error.
export function firePersonalGrenadeLauncher(actor,payload,state,user,deps) {
  return queued(()=>fireLauncher(actor,payload,fresh(state,deps),user,deps));
}
async function fireLauncher(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fire the grenade launcher.");
  if(!state.active)throw new Error("Fire the grenade launcher during an encounter.");
  const {token,seat,pose}=await firingPosition(actor,payload,state,user,deps),scene=token?.parent,carrier=seat?.carrier;
  if(!scene)throw new Error("Fire the grenade launcher from a counter in the current encounter.");
  const item=firingChecks(actor,payload,seat),data=item.system,key=`${state.id}:${state.turn}`,tripod=tripodLauncherItem(item);
  if(tripod&&!seat)checkReach(item,pose,"tripod weapon");
  if(data.lastFired===key)throw new Error("This launcher has already fired this turn.");
  // p. 25: hand weapons in a car, truck or sidecar fire through one side, from its middle; a cycle's driver fires any way.
  const roof=seat&&!tripod&&handOpening(carrier,actor,state);
  const side=seat&&!roof&&!(vehicleFamily(carrier.system.design.body)==="cycle"&&seat.role==="driver")?choice(payload.firingSide||"left",["left","right"],"firing side"):null;
  const origin=side?firingPoint({pose,length:pose.length,width:pose.width},side):{x:pose.x,y:pose.y},target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})};
  if(scene.width&&target.x*pose.scale>scene.width||scene.height&&target.y*pose.scale>scene.height)throw new Error("Choose a target square within the scene.");
  const carrierDims=carrier?counterDimensions(carrier.system.design.body):undefined;
  if(roof==="driver"&&inArc(pose,target,"front",carrierDims))throw new Error("The driver cannot fire forward through a lowered convertible top.");
  if(side&&!inArc(pose,target,side,carrierDims))throw new Error("Fire through the selected vehicle side arc.");
  // The shot is planned from the launcher as it was before firing; the same plan is made again
  // from the latest encounter, scene and equipment just before the grenade is recorded.
  const planned=JSON.parse(JSON.stringify(data));
  const aim=(current,checkAction=true)=>{
    // The seat is read again too: speed, a crash or a maneuver since planning changes the shot.
    const now=seat?firingSeat(actor,current,deps,checkAction):null;
    if(seat&&(now.carrier!==carrier||now.role!==seat.role||(!tripod&&handOpening(carrier,actor,current))!==roof))throw new Error(LEFT_POSITION);
    const fromVehicle=now?vehicleLauncherModifiers({speed:carrier.system.speed??0,role:now.role,maneuver:now.local.maneuver??0,hazard:hazardInPhase(now.local),firePenalty:now.local.firePenalty??0,airborne:airborneFireModifier(now.local),tripod}):{};
    const surface=now?firingSurface(carrier,token,{state:current,tokenPose:deps.tokenPose,roadZones:deps.roadZones}):0;
    if(surface)fromVehicle.surface=surface;
    // Issue #229: launched from a pedestrian's 5 ft, or half a vehicle's height (#37), traced in 3D to the target square.
    const lineArgs={scene,scale:pose.scale,roadZones:deps.roadZones,state:current,token,origin,target,climbed:climbedFeet(token),height:firingHeight({pedestrian:!seat,vehicle:carrier,mount:roof==="sunroof"?"sunroof":""})};
    const crossed=groundTargetCloudDistance(lineArgs),hotCrossed=groundTargetHotSmokeDistance(lineArgs);
    const ruleset=activeRuleset(current);
    const vision=personalVision(actor,{night:current.nightCombat,irBlocked:hotSmokeBlocksIr(hotCrossed)}),lit=grenadeSearchlight(current,{scene,point:target,night:vision.night,...(carrier?{firerVehicleUuid:carrier.uuid}:{}),tokenPose:deps.tokenPose,firer:actor});
    return {...planPersonalLauncherShot(planned,{origin,target,climbed:climbedFeet(token),skill:tripod?tripodGunnery(actor.system):personalGunnery(actor.system,{ruleset}),visibility:sightPenalty(actor.system,lit.blinded,{ruleset})+lit.night+vision.paint-cloudSteps(crossed),other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30})+laserScopeModifier(item)+(!tripod&&!seat?riotShieldFirePenalty(actor,{onFoot:true}):0),delay:payload.delay??1,fuse:payload.fuse,aboard:fromVehicle}),lit};
  };
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const shot=aim(state),landing=plan=>stable({round:plan.round,fuse:plan.fuse,delay:plan.delay,required:plan.required,modifiers:plan.modifiers});
  const grenade={id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,...(carrier?{vehicle:carrier.uuid}:{}),...(tripod?{tripod:true}:{}),scene:scene.id,...levelRecord(token),type:shot.round,required:shot.required,fuse:shot.fuse,origin,target,placed:false,modifiers:shot.modifiers,...grenadeSchedule(state,{delay:shot.delay,fuse:shot.fuse,placed:false,ruleset}),status:"flying"};
  const recorded=current=>(current?.grenades??[]).some(entry=>entry.id===grenade.id);
  if(recorded(state))throw new Error("This launcher already has a grenade recorded this phase.");
  // A firing action spent meanwhile must refuse the shot, never look like a no-op write.
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  const steps=[
    tracked("the launcher's rounds",item,launcherState,launcherChanges,{ammunition:shot.ammunition.value,capacity:data.ammunition.max,grenadeRounds:shot.remainingRounds,lastFired:key},LAUNCHER_FIELDS),
    seat?tracked("the character's firing action",actor,seatedState,seatedChanges,{lastFired:key},ACTION_FIELDS.filter(field=>field!=="pedestrian.pace")):tracked("the character's firing action",actor,actionState,actionChanges,{lastFired:key,pace:"stationary"},ACTION_FIELDS)
  ];
  try { for(const step of steps)await step.write(); }
  catch(error) { await recover(error,steps); }
  // Append to the encounter as it is now, so another character's grenade saved meanwhile is
  // kept. Nothing has been saved yet, so a failure here can safely roll back.
  // Both documents must still show this shot: a launcher refilled or an action changed while
  // the other write was pending would otherwise fire a grenade without its cost.
  // The token must also still be this character's, in the scene, where the shot was planned
  // from. A lookup that throws is a conflict too, never an unrecovered failure.
  let placed=false;
  try {
    const now=deps.tokenPose(token).pose;
    placed=token.parent===scene&&scene.tokens?.get?.(token.id)===token&&token.actor?.uuid===(carrier??actor).uuid&&now?.x===pose.x&&now?.y===pose.y&&(!seat||now?.rotation===pose.rotation);
  } catch { placed=false; }
  if(!placed||!steps.every(step=>step.is(step.written)&&step.intact()))await recover(new Error("The launcher, character or token changed before the grenade was recorded; nothing was fired."),steps);
  // Eligibility outside the snapshots is checked again too, as it stands after both writes.
  try { if(aboard(actor,state)!==Boolean(seat))throw new Error(LEFT_POSITION);if(seat)firingSeat(actor,state,deps,false);if(firingChecks(actor,payload,seat)!==item)throw new Error("Choose a hand-held grenade launcher."); } catch(error) { await recover(new Error(`${error.message} The character or launcher changed before the grenade was recorded; nothing was fired.`,{cause:error}),steps); }
  let latest;
  try { latest=deps.readEncounter(); } catch(error) { await recover(privateFailure(error,"The encounter could not be read to record the grenade"),steps); }
  if(!latest?.active||latest.id!==state.id||latest.turn!==state.turn||latest.phase!==state.phase||recorded(latest))await recover(new Error("The encounter changed before the grenade was recorded; nothing was fired."),steps);
  let unchanged=false;
  try { unchanged=landing(aim(latest,false))===landing(shot); } catch { unchanged=false; }
  if(!unchanged)await recover(new Error("Smoke, lighting or other landing-roll conditions changed before the grenade was recorded; nothing was fired."),steps);
  let saveError=null,saved;
  try { await deps.saveEncounter({...latest,grenades:[...(latest.grenades??[]),grenade]}); } catch(error) { saveError=error; }
  try { saved=recorded(deps.readEncounter()); }
  catch(error) {
    // Without a readable encounter, rolling back could refund a grenade that is in flight.
    const unread=reason=>`${reason} The encounter could not be re-read to confirm the grenade; check the encounter, launcher and firing action before retrying.`;
    throw Object.assign(new Error(unread(failureText(saveError??error)),{cause:saveError??error}),{code:"personal-launcher-recovery-incomplete",unrestored:["the encounter grenade record"],publicMessage:unread("The grenade's encounter save could not be confirmed (the GM has the reason).")});
  }
  // A save the encounter store could not confirm reads the same as one that did not persist.
  // Only the encounter store's own conflict refusal is passed on as it is; any
  // other failure's text goes to the GM's notice (issue #190).
  if(!saved)await recover(saveError?.code==="encounter-conflict"?saveError:saveError&&saveError.code!=="encounter-unconfirmed"?privateFailure(saveError,"The launched grenade's encounter save failed"):new Error("The launched grenade was not confirmed saved in the encounter."),steps);
  if(!recorded(state))state.grenades=[...(state.grenades??[]),grenade];
  return `${actor.name}, ${item.name}: launched ${shot.round} grenade${carrier?` from ${carrier.name}${shot.modifiers.vehicle?` (moving vehicle ${shot.modifiers.vehicle})`:""}`:""}${grenadeLightNote(shot.lit)} (to hit ${shot.required}, landing roll in ${perTurn===5?"five":perTurn} phases; ${shot.fuse==="impact"?"impact fuse":`${shot.delay}-second timer`}).`;
}
