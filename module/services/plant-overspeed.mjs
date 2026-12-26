// SPDX-License-Identifier: GPL-3.0-only
// Compendium pp. 53-54. The speed command starts a run. The guarded
// end-of-turn pass settles it once, even when no new speed was entered.
import {OVERSPEED_SOURCE,plantStrain,strainDamage,adjacentWeapons} from "../rules/plant-overspeed.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {engineFaults,gasEngineOf,motiveSupply,engineAccelerationRefusal} from "../rules/gasoline.mjs";
import {offGround} from "../rules/airborne.mjs";
import {stealthOn} from "../rules/stealth.mjs";
import {worldPublications} from "./publications.mjs";
import {speedLimits} from "./engine-boost.mjs";
import {rollEngineFault} from "./gasoline.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const running=actor=>!actor.system.destroyed&&actor.system.ignition?.running!==false&&
  installedWorking(actor.items.contents,"plant")&&motiveSupply(actor.system,actor.items.contents)>0&&
  !engineAccelerationRefusal(actor.items.contents);

export function overworkChange(actor,state,target,requested,limit) {
  const prior=actor.system.turnState.overwork,active=prior?.encounter===state.id;
  const slowing=target<actor.system.speed;
  const push=requested===true&&target>limit&&!slowing;
  if(push) {
    requireAllowedSource("Pushing past top speed",OVERSPEED_SOURCE,worldPublications());
    if(stealthOn(actor,state))throw new Error("Switch off stealth before pushing past top speed.");
    if(!running(actor)||!(limit>0))throw new Error("Pushing past top speed needs a running power plant.");
  }
  const update={};
  if(push||active)update["system.turnState.overwork"]=target>limit?{encounter:state.id,speed:target,slowed:slowing?state.turn:0}:null;
  return {push,update};
}

export async function strainAtTurnEnd(actor,state,roll) {
  const record=actor.system.turnState?.overwork;
  if(record?.encounter!==state.id||record.checked===state.turn)return [];
  const items=actor.items.contents,engine=gasEngineOf(items);
  const plant=engine??items.find(item=>item.system.kind==="plant"&&item.system.location!=="cargo"&&!item.system.onSidecar);
  const speed=actor.system.speed,limit=speedLimits(actor,state).topSpeed;
  const slowing=record.slowed===state.turn||speed<record.speed;
  if(!plant||!running(actor)||speed<=limit||offGround(actor.system.turnState)||stealthOn(actor,state)) {
    const cleared=await confirmedWrite(()=>actor.update({"system.turnState.overwork":null}),()=>actor.system.turnState.overwork===null);
    if(!cleared.saved)throw new Error(actor.name+": could not clear the old overspeed record.");
    return [];
  }
  const {power,dice,modifier}=plantStrain(speed,limit,Boolean(engine),slowing);
  const dp=plant.system.durability.value,charge=actor.system.power.value;
  const mark={encounter:state.id,speed,slowed:0,checked:state.turn};
  const patch={"system.turnState.overwork":mark},reports=[];
  const why=actor.name+": "+speed+" mph (rating "+limit+" mph)";
  let damage=0,fault=null;
  const priorFaults=engine?engineFaults(engine):null;
  if(modifier) {
    fault=await rollEngineFault(roll,priorFaults,modifier,why);
    if(fault.added)patch.items=[{_id:engine.id,system:{gas:{faults:fault.faults}}}];
    if(fault.fire)patch["system.burning"]=true;
    reports.push(fault.report);
  }
  if(dice) {
    const results=[];
    for(let i=0;i<dice;i++)results.push((await roll("1d6")).total);
    damage=Math.min(dp,strainDamage(results));
    reports.push(why+", strain dice ["+results.join(", ")+"], "+damage+" plant damage");
    if(damage)patch.items=[{_id:plant.id,system:{durability:{value:dp-damage}}}];
    if(damage===dp) {
      patch["system.turnState.plantBlast"]={encounter:state.id,turn:state.turn+1,plant:plant.id};
      reports.push(actor.name+": plant explosion due at the start of next turn");
    }
  }
  if(power) {
    patch["system.power.value"]=Math.max(0,charge-power);
    reports.push(actor.name+": overspeed used "+Math.min(charge,power)+" power units");
  }
  if(slowing)reports.push(actor.name+": slowing, no strain roll");
  const current=()=>actor.items.get(plant.id)?.system.durability.value;
  if(current()!==dp||actor.system.speed!==speed||actor.system.power.value!==charge||!running(actor)||
      speedLimits(actor,state).topSpeed!==limit||(engine&&JSON.stringify(engineFaults(engine))!==JSON.stringify(priorFaults)))
    throw new Error(actor.name+": the power plant or speed changed during the overspeed check. Review the turn.");
  const result=await confirmedWrite(()=>actor.update(patch),()=>actor.system.turnState.overwork?.checked===state.turn&&
    current()===dp-damage&&(!power||actor.system.power.value===patch["system.power.value"])&&
    (!patch["system.turnState.plantBlast"]||actor.system.turnState.plantBlast?.turn===state.turn+1)&&
    (!fault?.added||JSON.stringify(engineFaults(actor.items.get(plant.id)))===JSON.stringify(fault.faults))&&(!fault?.fire||actor.system.burning));
  if(!result.saved)throw new Error(actor.name+": overspeed effects were not confirmed saved. Review the plant, charge and turn record.");
  return reports;
}

// A local explosion, not the destruction of the entire vehicle. Consume the
// marker with the vehicle damage before touching the separate crew documents.
export async function plantBlast(actor,state,{occupants,roll,injurePerson}) {
  const blast=actor.system.turnState?.plantBlast;
  if(blast?.encounter!==state.id||blast.turn!==state.turn||state.phase!==1)return [];
  const plant=actor.items.get(blast.plant);
  if(!plant||actor.system.destroyed) {
    await actor.update({"system.turnState.plantBlast":null});
    return [actor.name+": no intact vehicle or plant compartment left for the plant explosion"];
  }
  const weapons=adjacentWeapons(actor.items.contents,plant);
  const crew=occupants(actor,state).filter(person=>actor.system.crew.some(member=>member.actorId===person.id&&["driver","gunner"].includes(member.role)));
  const items=[],injuries=[],reports=[actor.name+": overworked plant explodes"];
  for(const item of weapons) {
    const damage=Math.max(0,(await roll("1d6-2")).total);
    items.push({_id:item.id,system:{durability:{value:Math.max(0,item.system.durability.value-damage)}}});
    reports.push(item.name+": "+damage+" damage");
  }
  for(const person of crew)injuries.push({person,amount:Math.max(0,(await roll("1d6-2")).total)});
  const fire=(await roll("1d6")).total,patch={"system.turnState.plantBlast":null,"system.turnState.overwork":null,...(items.length?{items}:{}),...(fire<=3?{"system.burning":true}:{})};
  const result=await confirmedWrite(()=>actor.update(patch),()=>actor.system.turnState.plantBlast===null&&
    items.every(change=>actor.items.get(change._id)?.system.durability.value===change.system.durability.value)&&(fire>3||actor.system.burning));
  if(!result.saved)throw new Error(actor.name+": plant explosion not confirmed saved. Check the vehicle before retrying.");
  reports.push("Fire die "+fire+(fire<=3?", ignition":", no ignition"));
  for(const {person,amount} of injuries) {
    if(!amount){reports.push(person.name+": no injury");continue;}
    try{reports.push(await injurePerson(person,amount,state,{cause:"plant explosion"}));}
    catch(error){
      gmNotice(person.name+" ["+person.uuid+"]: check "+amount+" damage from the plant explosion ("+failureText(error)+").");
      reports.push(person.name+": GM to verify plant explosion injury");
    }
  }
  return reports;
}
