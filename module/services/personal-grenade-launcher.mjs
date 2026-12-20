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
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const launcherState=system=>({ammunition:system.ammunition?.value,grenadeRounds:[...(system.grenadeRounds??[])],lastFired:system.lastFired??""});
const launcherChanges=(system,value)=>({"system.ammunition":{...system.ammunition,value:value.ammunition},"system.grenadeRounds":value.grenadeRounds,"system.lastFired":value.lastFired});
const fundsState=system=>({funds:system.campaign?.funds??0,log:[...(system.campaign?.log??[])]});
const fundsChanges=(system,value)=>({"system.campaign.funds":value.funds,"system.campaign.log":value.log});
const actionState=system=>({lastFired:system.lastFired??"",pace:system.pedestrian?.pace??"stationary"});
const actionChanges=(system,value)=>({"system.lastFired":value.lastFired,"system.pedestrian.pace":value.pace});
// One tracked document write. Foundry resolves update() without a document when a
// pre-update hook cancels it, so a write counts only when the document is returned and a
// re-read shows the intended fields (the departure-mass check in gameplay.mjs does the same).
function tracked(label,document,read,changes,written) {
  const step={label,document,read,changes,before:read(document.system),written,attempted:false};
  step.is=value=>same(read(document.system),value);
  step.write=async()=>{
    step.attempted=true;
    const updated=await document.update(changes(document.system,written));
    if(!updated||!step.is(written))throw new Error(`Saving ${label} was not confirmed; nothing further was written.`);
  };
  return step;
}
// Rolls back only writes this command attempted, and only while the document still holds
// exactly what it wrote. A document changed by someone else in between is reported, not
// overwritten. The original error is always kept.
async function recover(error,steps) {
  const problems=[];
  for(const step of steps.filter(step=>step.attempted&&!step.is(step.before))) {
    if(!step.is(step.written)){problems.push(`${step.label} (changed elsewhere since this command wrote it)`);continue;}
    try {
      const updated=await step.document.update(step.changes(step.document.system,step.before));
      if(!updated||!step.is(step.before))problems.push(step.label);
    } catch { problems.push(step.label); }
  }
  if(!problems.length)throw error;
  throw Object.assign(new Error(`${error.message} Recovery incomplete for ${problems.join(" and ")}; check them before retrying.`,{cause:error}),{code:"personal-launcher-recovery-incomplete",unrestored:problems});
}
function launcher(actor,itemId) {
  const item=actor.items.get(itemId);
  if(!personalLauncherItem(item)||item.type!=="weapon")throw new Error("Choose a hand-held grenade launcher.");
  if(item.system.storedIn)throw new Error("Retrieve this launcher from its container first.");
  if((item.system.quantity??1)!==1)throw new Error("Use individual launcher records.");
  if(item.system.durability.value<=0)throw new Error("The launcher is destroyed.");
  return item;
}
// Writes the launcher, then (for a purchase only) the character's funds.
export async function loadPersonalGrenadeLauncher(actor,payload,state,user) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to load the grenade launcher.");
  if(state.active)throw new Error("Load hand-held grenade launchers between encounters.");
  const item=launcher(actor,payload.itemId),paid=payload.paid===true;
  const plan=planPersonalLauncherLoad(item.system,{rounds:payload.rounds,paid,mode:payload.mode??"replace"});
  const funds=fundsState(actor.system);
  if(paid&&funds.funds<plan.addedCost)throw new Error(`Insufficient campaign funds; these grenades cost $${plan.addedCost}.`);
  const steps=[tracked("the launcher's rounds",item,launcherState,launcherChanges,{ammunition:plan.ammunition.value,grenadeRounds:plan.nextRounds,lastFired:item.system.lastFired??""})];
  if(paid)steps.push(tracked("the campaign funds",actor,fundsState,fundsChanges,{funds:funds.funds-plan.addedCost,log:[...funds.log,{kind:"personalAmmunition",name:item.name,rounds:plan.addedRounds,amount:-plan.addedCost}]}));
  try { for(const step of steps)await step.write(); }
  catch(error) { await recover(error,steps); }
  return `${actor.name}, ${item.name}: ${plan.nextRounds.length} grenade${plan.nextRounds.length===1?"":"s"} recorded in load order [${plan.nextRounds.join(", ")}]${paid?` ($${plan.addedCost} paid)`:" during loadout setup"}.`;
}
// On-foot firing. Writes the launcher, then the firing action, then the encounter. The
// re-read encounter is the commit point: the shot succeeded exactly when its grenade ID is
// saved there, whether or not the save call itself reported an error.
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
  const recorded=current=>(current?.grenades??[]).some(entry=>entry.id===grenade.id);
  if(recorded(state))throw new Error("This launcher already has a grenade recorded this phase.");
  const steps=[
    tracked("the launcher's rounds",item,launcherState,launcherChanges,{ammunition:shot.ammunition.value,grenadeRounds:shot.remainingRounds,lastFired:key}),
    tracked("the character's firing action",actor,actionState,actionChanges,{lastFired:key,pace:"stationary"})
  ];
  try { for(const step of steps)await step.write(); }
  catch(error) { await recover(error,steps); }
  let saveError=null,saved;
  try { await deps.saveEncounter({...state,grenades:[...(state.grenades??[]),grenade]}); } catch(error) { saveError=error; }
  try { saved=recorded(deps.readEncounter()); }
  catch(error) {
    // Without a readable encounter, rolling back could refund a grenade that is in flight.
    throw Object.assign(new Error(`${(saveError??error).message} The encounter could not be re-read to confirm the grenade; check the encounter, launcher and firing action before retrying.`,{cause:saveError??error}),{code:"personal-launcher-recovery-incomplete",unrestored:["the encounter grenade record"]});
  }
  if(!saved)await recover(saveError??new Error("The launched grenade was not confirmed saved in the encounter."),steps);
  state.grenades=[...(state.grenades??[]),grenade];
  return `${actor.name}, ${item.name}: launched ${shot.round} grenade (to hit ${shot.required}, landing roll in five phases; ${shot.fuse==="impact"?"impact fuse":`${shot.delay}-second timer`}).`;
}
