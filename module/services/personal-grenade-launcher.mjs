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
const restore=saved=>({"system.ammunition":saved.ammunition,"system.grenadeRounds":saved.grenadeRounds,"system.lastFired":saved.lastFired});
function launcher(actor,itemId) {
  const item=actor.items.get(itemId);
  if(!personalLauncherItem(item)||item.type!=="weapon")throw new Error("Choose a hand-held grenade launcher.");
  if(item.system.storedIn)throw new Error("Retrieve this launcher from its container first.");
  if((item.system.quantity??1)!==1)throw new Error("Use individual launcher records.");
  if(item.system.durability.value<=0)throw new Error("The launcher is destroyed.");
  return item;
}
// Writes the launcher first, then the character's funds. If the second write fails the
// launcher is restored, so a retry never double-loads rounds or double-charges.
export async function loadPersonalGrenadeLauncher(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to load the grenade launcher.");
  if(state.active)throw new Error("Load hand-held grenade launchers between encounters.");
  const item=launcher(actor,payload.itemId),paid=payload.paid===true;
  const plan=planPersonalLauncherLoad(item.system,{rounds:payload.rounds,paid,mode:payload.mode??"replace"});
  const funds=actor.system.campaign?.funds??0;
  if(paid&&funds<plan.addedCost)throw new Error(`Insufficient campaign funds; these grenades cost $${plan.addedCost}.`);
  const before=snapshot(item.system);
  await item.update({"system.ammunition":plan.ammunition,"system.grenadeRounds":plan.nextRounds});
  if(paid) {
    try {
      await actor.update({"system.campaign.funds":funds-plan.addedCost,"system.campaign.log":[...(actor.system.campaign?.log??[]),{kind:"personalAmmunition",name:item.name,rounds:plan.addedRounds,amount:-plan.addedCost}]});
    } catch(error) {
      await Promise.allSettled([item.update(restore(before))]);throw error;
    }
  }
  return `${actor.name}, ${item.name}: ${plan.nextRounds.length} grenade${plan.nextRounds.length===1?"":"s"} recorded in load order [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:" during loadout setup"}.`;
}
// On-foot firing. Writes launcher, then character, then encounter; any later failure
// restores the earlier documents so the round and firing action are not lost.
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
  const before=snapshot(data),person={lastFired:actor.system.lastFired??"",pace:actor.system.pedestrian?.pace??"stationary"};
  await item.update({"system.ammunition":shot.ammunition,"system.grenadeRounds":shot.remainingRounds,"system.lastFired":key});
  let personWritten=false;
  try {
    await actor.update({"system.lastFired":key,"system.pedestrian.pace":"stationary"});personWritten=true;
    await deps.saveEncounter({...state,grenades:[...(state.grenades??[]),grenade]});
  } catch(error) {
    // Restore each document independently and surface the original failure.
    await Promise.allSettled([personWritten?actor.update({"system.lastFired":person.lastFired,"system.pedestrian.pace":person.pace}):null,item.update(restore(before))]);
    throw error;
  }
  state.grenades=[...(state.grenades??[]),grenade];
  return `${actor.name}, ${item.name}: launched ${shot.round} grenade (to hit ${shot.required}, landing roll in five phases; ${shot.fuse==="impact"?"impact fuse":`${shot.delay}-second timer`}).`;
}
