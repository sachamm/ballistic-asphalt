// SPDX-License-Identifier: GPL-3.0-only
import {controlsAvailable,personalImpairment} from "../rules/personal-effects.mjs";
import {planPersonalLauncherLoad,planPersonalLauncherShot,personalLauncherItem} from "../rules/personal-grenade-launcher.mjs";
import {grenadeSchedule} from "../rules/grenades.mjs";
import {personalGunnery,personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {cloudDistance} from "../rules/hazards.mjs";
import {counterCorners} from "../rules/geometry.mjs";
import {finite} from "../rules/validation.mjs";
import {personalEquipmentContext} from "./personal-storage.mjs";
const snapshot=data=>({ammunition:{...data.ammunition},grenadeRounds:[...(data.grenadeRounds??[])],lastFired:data.lastFired??""});
const launcherIs=(data,expected)=>data.ammunition?.value===expected.ammunition.value&&JSON.stringify(data.grenadeRounds??[])===JSON.stringify(expected.grenadeRounds)&&(data.lastFired??"")===expected.lastFired;
const launcherChanges=expected=>({"system.ammunition":expected.ammunition,"system.grenadeRounds":expected.grenadeRounds,"system.lastFired":expected.lastFired});
// Foundry resolves update() without a document when a pre-update hook cancels it, so a
// write counts only when it returns the document and a re-read shows the saved fields
// (the same confirmation the departure-mass record in gameplay.mjs uses).
async function confirmedUpdate(document,changes,applied,label) {
  const updated=await document.update(changes);
  if(!updated||!applied(document.system))throw new Error(`${label} was not confirmed saved; nothing further was written.`);
}
// Restores every document that differs from its snapshot. The original failure is kept;
// if any restoration fails or is not confirmed, the error says so instead of hiding it.
async function recover(error,steps) {
  const pending=steps.filter(step=>step.changed());
  const results=await Promise.allSettled(pending.map(step=>step.restore()));
  const failed=pending.filter((step,index)=>results[index].status==="rejected").map(step=>step.label);
  if(!failed.length)throw error;
  throw Object.assign(new Error(`${error.message} Recovery incomplete for ${failed.join(" and ")}; check them before retrying.`,{cause:error}),{code:"personal-launcher-recovery-incomplete",unrestored:failed});
}
function launcherStep(item,before) {
  return {label:"the launcher's rounds",changed:()=>!launcherIs(item.system,before),restore:()=>confirmedUpdate(item,launcherChanges(before),data=>launcherIs(data,before),"Launcher restoration")};
}
function launcher(actor,itemId) {
  const item=actor.items.get(itemId);
  if(!personalLauncherItem(item)||item.type!=="weapon")throw new Error("Choose a hand-held grenade launcher.");
  if(item.system.storedIn)throw new Error("Retrieve this launcher from its container first.");
  if((item.system.quantity??1)!==1)throw new Error("Use individual launcher records.");
  if(item.system.durability.value<=0)throw new Error("The launcher is destroyed.");
  return item;
}
// Writes the launcher first, then the character's funds. Any failed or cancelled write
// restores both, so a retry never double-loads rounds or double-charges.
export async function loadPersonalGrenadeLauncher(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to load the grenade launcher.");
  if(state.active)throw new Error("Load hand-held grenade launchers between encounters.");
  const item=launcher(actor,payload.itemId),paid=payload.paid===true;
  const plan=planPersonalLauncherLoad(item.system,{rounds:payload.rounds,paid,mode:payload.mode??"replace"});
  const funds=actor.system.campaign?.funds??0,log=[...(actor.system.campaign?.log??[])];
  if(paid&&funds<plan.addedCost)throw new Error(`Insufficient campaign funds; these grenades cost $${plan.addedCost}.`);
  const before=snapshot(item.system),after={...before,ammunition:plan.ammunition,grenadeRounds:plan.nextRounds};
  const fundsIs=(system,amount,entries)=>(system.campaign?.funds??0)===amount&&(system.campaign?.log??[]).length===entries;
  try {
    await confirmedUpdate(item,launcherChanges(after),data=>launcherIs(data,after),"The launcher load");
    if(paid)await confirmedUpdate(actor,{"system.campaign.funds":funds-plan.addedCost,"system.campaign.log":[...log,{kind:"personalAmmunition",name:item.name,rounds:plan.addedRounds,amount:-plan.addedCost}]},system=>fundsIs(system,funds-plan.addedCost,log.length+1),"The grenade purchase");
  } catch(error) {
    await recover(error,[launcherStep(item,before),{label:"the campaign funds",changed:()=>!fundsIs(actor.system,funds,log.length),restore:()=>confirmedUpdate(actor,{"system.campaign.funds":funds,"system.campaign.log":log},system=>fundsIs(system,funds,log.length),"Funds restoration")}]);
  }
  return `${actor.name}, ${item.name}: ${plan.nextRounds.length} grenade${plan.nextRounds.length===1?"":"s"} recorded in load order [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:" during loadout setup"}.`;
}
// On-foot firing. Writes launcher, then character, then encounter; any failed or cancelled
// write restores the earlier documents so the round and firing action are not lost.
export async function firePersonalGrenadeLauncher(actor,payload,state,user,deps) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fire the grenade launcher.");
  if(state.active&&actor.system.onFoot===false)throw new Error("Hand-held grenade launchers currently fire only from on-foot participants.");
  const pose=await personalEquipmentContext(actor,payload,state,user,deps);
  if(!state.active||!pose.scene)throw new Error("Fire the grenade launcher from an on-foot participant in the current encounter.");
  if(!controlsAvailable(actor.system))throw new Error("This character cannot operate weapon controls.");
  const limit=personalCarryLimit(actor.system);
  if(personalLoad(actor.items.contents,limit)>limit)throw new Error(`Reduce this loadout to ${limit} GE before firing.`);
  const item=launcher(actor,payload.itemId),data=item.system,key=`${state.id}:${state.turn}`;
  if(data.lastFired===key)throw new Error("This launcher has already fired this turn.");
  const token=await deps.tokenFor(actor,payload.tokenUuid,user),scene=token.parent;
  const origin={x:pose.x,y:pose.y},target={x:finite(payload.x,"Grenade target X",{min:0}),y:finite(payload.y,"Grenade target Y",{min:0})};
  if(scene.width&&target.x*pose.scale>scene.width||scene.height&&target.y*pose.scale>scene.height)throw new Error("Choose a target square within the scene.");
  const clouds=(deps.roadZones?.(scene,pose.scale,state)??[]).filter(zone=>["smoke","paint","burningOil"].includes(zone.data.kind)).map(zone=>counterCorners(zone.pose,zone.length,zone.width));
  const vision=personalVision(actor,{night:state.nightCombat});
  const shot=planPersonalLauncherShot(data,{origin,target,skill:personalGunnery(actor.system),visibility:personalImpairment(actor.system).penalty+vision.night+vision.paint-Math.ceil(cloudDistance(origin,target,clouds)/0.5),other:finite(payload.modifier??0,"Grenade modifier",{min:-30,max:30}),delay:payload.delay??1,fuse:payload.fuse});
  const grenade={id:`${state.id}:${item.uuid}:${state.turn}:${state.phase}`,actor:actor.uuid,scene:scene.id,type:shot.round,required:shot.required,fuse:shot.fuse,origin,target,placed:false,modifiers:shot.modifiers,...grenadeSchedule(state,{delay:shot.delay,fuse:shot.fuse,placed:false}),status:"flying"};
  if((state.grenades??[]).some(entry=>entry.id===grenade.id))throw new Error("This launcher already has a grenade recorded this phase.");
  const before=snapshot(data),after={ammunition:shot.ammunition,grenadeRounds:shot.remainingRounds,lastFired:key};
  const person={lastFired:actor.system.lastFired??"",pace:actor.system.pedestrian?.pace??"stationary"};
  const personIs=(system,expected)=>(system.lastFired??"")===expected.lastFired&&(system.pedestrian?.pace??"stationary")===expected.pace;
  try {
    await confirmedUpdate(item,launcherChanges(after),system=>launcherIs(system,after),"The launcher shot");
    await confirmedUpdate(actor,{"system.lastFired":key,"system.pedestrian.pace":"stationary"},system=>personIs(system,{lastFired:key,pace:"stationary"}),"The firing action");
    await deps.saveEncounter({...state,grenades:[...(state.grenades??[]),grenade]});
  } catch(error) {
    await recover(error,[launcherStep(item,before),{label:"the character's firing action",changed:()=>!personIs(actor.system,person),restore:()=>confirmedUpdate(actor,{"system.lastFired":person.lastFired,"system.pedestrian.pace":person.pace},system=>personIs(system,person),"Firing-action restoration")}]);
  }
  state.grenades=[...(state.grenades??[]),grenade];
  return `${actor.name}, ${item.name}: launched ${shot.round} grenade (to hit ${shot.required}, landing roll in five phases; ${shot.fuse==="impact"?"impact fuse":`${shot.delay}-second timer`}).`;
}
