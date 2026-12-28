// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {personalClip,installedClipBulk,spareForProfile} from "../rules/personal-equipment.mjs";
import {tripodItem} from "../rules/personal-tripods.mjs";
import {isAvCrossbow,singleShotReloadSpec} from "../rules/dueltrack-weapons.mjs";
import {checkReach} from "./personal-tripods.mjs";
import {climbPose} from "./climb-height.mjs";
import {personalLauncherItem,personalLauncherClip,personalLauncherRounds} from "../rules/personal-grenade-launcher.mjs";
import {personalReloadVehicles,personalTurnKey} from "../rules/personal-readiness.mjs";
import {privately,amendError,gmNotice,failureText} from "./gm-notice.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {savePerson,tryPerson} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {countersOn,encounterCounters} from "./encounter-scene.mjs";
import {wallBlocksSight,wallsAt} from "./scene-walls.mjs";
import {activeRuleset} from "./ruleset.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
function available(person,state,ruleset=activeRuleset(state)) {
  if(person?.type!=="driver"||!controlsAvailable(person.system,{ruleset}))throw new Error("Choose a conscious character.");
  const ped=person.system.pedestrian??{};
  if(person.system.personalOperation?.encounter||person.system.boarding?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before reloading.");
  if(person.system.lastFired===personalTurnKey(state))throw new Error("This character has already used this turn's firing action.");
}
function occupiedVehicle(person,state) {
  if(representedOnFoot(person.system,state.participants.includes(person.uuid)))return null;
  const vehicles=personalReloadVehicles(person,state,game.actors);
  if(vehicles.length!==1)throw new Error("Record the occupied vehicle before reloading.");return vehicles[0];
}
function canHelp(person,helper,state,tokenPose) {
  const first=occupiedVehicle(person,state),second=occupiedVehicle(helper,state);
  if(first||second)return Boolean(first&&first.uuid===second?.uuid);
  const foot=encounterCounters(person,state)[0],other=foot?countersOn(helper,foot.parent)[0]:undefined;
  if(!foot||!other)return false;
  const a=tokenPose(foot).pose,b=tokenPose(other).pose;
  if(wallBlocksSight(wallsAt(foot),{x:a.x*tokenPose(foot).scale,y:a.y*tokenPose(foot).scale},{x:b.x*tokenPose(other).scale,y:b.y*tokenPose(other).scale}))return false;
  return Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<=0.25+1e-8;
}
function reloadParts(person,operation) {
  const weapon=person.items.get(operation.weapon),clip=person.items.get(operation.clip);
  if(weapon?.system.storedIn||clip?.system.storedIn)throw new Error("Retrieve the weapon and spare from their backpacks before reloading.");
  if(weapon?.type!=="weapon"||!weapon.system.personal||weapon.system.durability.value<=0||!clip?.system.personal||clip.system.durability.value<=0||!["personalClip","personalShell"].includes(clip.system.kind))throw new Error("The weapon or loaded spare is unavailable.");
  if(tripodItem(weapon)&&!isAvCrossbow(weapon))throw new Error("Use Reload tripod weapon for a weapon on a tripod.");
  const expected=personalClip(weapon.system.personalProfile,clip.system.clipType||"standard");
  // A launcher and its clip must each show the grenades they hold; a record that does not match is refused.
  if(personalLauncherItem(weapon)){if(!personalLauncherClip(clip))throw new Error("Choose a compatible loaded spare.");personalLauncherRounds(weapon.system);personalLauncherRounds(clip.system);}
  if(spareForProfile(clip.system.personalProfile)!==weapon.system.personalProfile||clip.system.ammunition.max!==expected.system.ammunition.max||clip.system.ammunition.value<=0)throw new Error("Choose a compatible loaded spare.");
  const spec=singleShotReloadSpec(weapon.system.personalProfile);
  if(spec.singleShot&&weapon.system.ammunition.value>0)throw new Error(`The ${spec.noun} is already loaded.`);
  return {weapon,clip,expected,spec};
}
export async function beginPersonalReload(person,payload,state,user,{assertMovementComplete,tokenPose}) {
  if(!person?.testUserPermission(user,"OWNER"))throw new Error("Own this character to reload.");
  if(!state.active||payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  available(person,state,ruleset);occupiedVehicle(person,state);
  const {weapon,spec}=reloadParts(person,{weapon:payload.itemId,clip:payload.clipId});
  const foot=representedOnFoot(person.system,state.participants.includes(person.uuid));
  if(spec.requiresDeployed) {
    if(weapon.system.wearMode!=="laidDown")throw new Error("Deploy the tripod weapon before reloading.");
    if(foot) {
      const counter=encounterCounters(person,state)[0];
      if(counter) {
        const shape=tokenPose(counter);
        checkReach(weapon,{scene:counter.parent.id,level:wallsAt(counter).level,x:shape.pose.x,y:shape.pose.y,scale:shape.scale,...climbPose(counter)},"tripod weapon");
      }
    }
  }
  let helper;
  if(payload.person) {
    if(!spec.helperAllowed)throw new Error("A helper shortens only the bazooka reload (or the anti-vehicle crossbow reload).");
    helper=game.actors.get(payload.person);if(helper?.id===person.id||!helper?.testUserPermission(user,"OWNER"))throw new Error("Choose another owned helper.");
    available(helper,state,ruleset);if(!canHelp(person,helper,state,tokenPose))throw new Error("The helper must be adjacent or seated in the same vehicle.");
  }
  await assertMovementComplete(state);
  const phases=singleShotReloadSpec(weapon.system.personalProfile,{helper:Boolean(helper),ruleset}).phases;
  const operation={encounter:state.id,owner:person.uuid,weapon:weapon.id,clip:payload.clipId,helper:helper?.uuid??"",at:phaseStamp(state)+phases};
  // The reloader and a helper are two characters, so two updates, each read back (#35): the reloader first, and if the helper's part
  // cannot be saved the reloader's is taken back, so the reload either starts for both or for neither.
  const key=`${state.id}:${state.turn}`,onFoot=actor=>representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  const start=actor=>({"system.personalOperation":replace(operation),"system.lastFired":key,...(onFoot(actor)?{"system.pedestrian.pace":"stationary"}:{})});
  const started=actor=>actor.system.personalOperation?.owner===person.uuid&&actor.system.personalOperation.at===operation.at&&actor.system.lastFired===key;
  const before={lastFired:person.system.lastFired??"",pace:person.system.pedestrian?.pace,foot:onFoot(person)};
  const taken=beforeOperation([person,helper].filter(Boolean));
  await savePerson(person,start(person),()=>started(person),"the start of the reload");
  if(helper) {
    try{await savePerson(helper,start(helper),()=>started(helper),"the helper's part in the reload");}
    catch(error) {
      const stuck=await tryPerson(person,{"system.personalOperation":replace({}),"system.lastFired":before.lastFired,...(before.foot&&before.pace!==undefined?{"system.pedestrian.pace":before.pace}:{})},()=>!person.system.personalOperation?.encounter&&(person.system.lastFired??"")===before.lastFired);
      throw stuck?amendError(error,text=>`${text.replace(/; nothing changed\.$/,".")} The reload did not start, but ${person.name}'s part ${stuck.replace("could not be saved","could not be taken back")}: it shows until the next phase end, and this turn's firing action is used.`):error;
    }
  }
  await holdOperation(taken,operation,state);
  return `${person.name}: reload started; completes in ${phases} phases${helper?` with ${helper.name}`:""}. Both ammunition records retain their rounds until completion.`;
}
// The due reload the GM's record gives, whatever the characters' own copies say (personal-operations.mjs).
export async function finishPersonalReload(person,operation,state,{tokenPose}={}) {
  const helper=operation.helper?await fromUuid(operation.helper):null,ruleset=activeRuleset(state);
  let report,kept="";
  const clear=actor=>tryPerson(actor,{"system.personalOperation":replace({})},()=>!actor.system.personalOperation?.encounter&&!actor.system.personalOperation?.owner);
  try {

    if(!controlsAvailable(person.system,{ruleset})||helper&&!controlsAvailable(helper.system,{ruleset}))throw new Error("a reloader is incapacitated");
    if(operation.helper&&!helper||helper&&!canHelp(person,helper,state,tokenPose))throw new Error("the helper is no longer available");
    const {weapon,clip,expected,spec}=reloadParts(person,operation),shell=spec.singleShot,oldType=weapon.system.clipType||"standard",oldCapacity=weapon.system.ammunition.max,oldRounds=weapon.system.ammunition.value;
    if(spec.requiresDeployed&&weapon.system.wearMode!=="laidDown")throw new Error("the tripod weapon is no longer deployed");
    const nextBulk=weapon.system.ge+installedClipBulk(weapon.system.personalProfile,expected.system.clipType)-installedClipBulk(weapon.system.personalProfile,oldType);
    const loaded={"system.ammunition":{value:clip.system.ammunition.value,max:clip.system.ammunition.max},"system.clipType":expected.system.clipType,"system.ge":nextBulk};
    // The reloader's finished operation is cleared first, read back (#35): once the rounds have changed places the reload must not
    // be found again at the next phase end. Unsaved, nothing has changed and that phase end tries again.
    const pending=await clear(person);
    if(pending)return {pending:`${person.name}: the end of the reload ${pending}; it stays pending and is tried again at the next phase end.`};
    if(shell) {
      await privately("the reloaded weapon could not be confirmed saved",()=>weapon.update(loaded));
      // Read back (#35): a refused update loads nothing and keeps the shell; a shell that outlives a loaded weapon is named.
      if(weapon.system.ammunition.value!==loaded["system.ammunition"].value||(weapon.system.clipType||"standard")!==(loaded["system.clipType"]||"standard"))throw new Error("the reloaded weapon was not confirmed saved; the spare shell is kept");
      const name=clip.name,stack=clip.system.quantity??1;
      const gone=stack>1
        ?await confirmedWrite(()=>person.updateEmbeddedDocuments("Item",[{_id:clip.id,"system.quantity":stack-1}]),()=>person.items.get(clip.id)?.system.quantity===stack-1)
        :await confirmedWrite(()=>person.deleteEmbeddedDocuments("Item",[clip.id]),()=>!person.items.get(clip.id));
      if(!gone.saved) {
        if(gone.error)gmNotice(`${person.name}: the spare shell ${name} could not be ${stack>1?"reduced":"removed"} after the reload (${failureText(gone.error)}).`);
        kept=`, but ${name} is still recorded (${gone.error?"the GM has the reason":stack>1?"the update was refused":"the deletion was refused"}): the GM ${stack>1?"adjusts":"removes"} it by hand`;
      }
    } else {
      // The two clips change places, a launcher's with their grenades in load order.
      const launcher=personalLauncherItem(weapon),oldLoad=[...(weapon.system.grenadeRounds??[])],newLoad=[...(clip.system.grenadeRounds??[])],newRounds=clip.system.ammunition.value,newCapacity=clip.system.ammunition.max;
      const reads=(item,rounds,capacity,type,load)=>item.system.ammunition.value===rounds&&item.system.ammunition.max===capacity&&(item.system.clipType||"standard")===type&&(!launcher||String(item.system.grenadeRounds)===String(load));
      const removed=personalClip(weapon.system.personalProfile,oldType,{rounds:launcher?oldLoad:[]});
      // One write saves both records, so a failure never leaves the same rounds in the weapon and the clip.
      await privately("the clip exchange could not be confirmed saved",()=>person.updateEmbeddedDocuments("Item",[
        {_id:weapon.id,...loaded,...(launcher?{"system.grenadeRounds":newLoad}:{})},
        {_id:clip.id,name:removed.name,"system.ammunition":{value:oldRounds,max:oldCapacity},"system.clipType":oldType,"system.ge":removed.system.ge,"system.cost":removed.system.cost,...(launcher?{"system.grenadeRounds":oldLoad}:{})}
      ]));
      // Foundry drops a hook-cancelled Item from the write without an error, so both are read back.
      if(!reads(weapon,newRounds,newCapacity,expected.system.clipType,newLoad)||!reads(clip,oldRounds,oldCapacity,oldType,oldLoad))throw new Error("the clip exchange was not confirmed saved; check both ammunition records");
    }
    report=`${person.name}: reload completed; ${weapon.system.ammunition.value} rounds in ${weapon.name}${shell?`; spare shell consumed${kept}`:`; removed clip retains ${oldRounds} rounds`}.`;
  } catch(error){report=`${person.name}: reload cancelled; ${error.message}.`;}
  // What is left (a helper's part; the reloader's own after a cancelled reload) is cleared and read back; one that stays is named.
  const stuck=[];
  for(const actor of [person,helper].filter(Boolean))if(actor.system.personalOperation?.owner===person.uuid) {
    const unsaved=await clear(actor);
    if(unsaved)stuck.push(`${actor.name}'s finished reload ${unsaved.replace("could not be saved","could not be cleared")}`);
  }
  return stuck.length?`${report} ${stuck.join("; ")}: they can't act until it is cleared, which is tried again at the next phase end.`:report;
}
