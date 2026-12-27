// SPDX-License-Identifier: GPL-3.0-only
// Changing over between two power plants, and letting the idle one feed the electronics (second-plant.mjs).
import {fireTurnKey} from "../rules/weapon-readiness.mjs";
import {feedingPlant,idlePlant,planPlantSwitch,runningPlant,secondPlant} from "../rules/second-plant.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
import {plantLabel} from "./design-labels.mjs";

const typeOf=(actor,item)=>item.system.plantType||actor.system.design.plant;
const labelOf=(actor,item)=>plantLabel(typeOf(actor,item));
const holds=(actor,plan)=>()=>actor.system.power.value===plan.power.value&&actor.system.power.max===plan.power.max&&
  plan.items.every(change=>actor.items.get(change._id)?.system.kind===change.system.kind);
const write=(actor,plan)=>()=>actor.update({"system.power.value":plan.power.value,"system.power.max":plan.power.max,items:plan.items});

// `person`: whose firing action it is during an encounter; null between encounters.
export async function switchPlant(actor,state,person,{refresh}) {
  if(actor.type!=="vehicle"||actor.system.destroyed||!actor.system.initialized)throw new Error("Choose a finished vehicle with two power plants.");
  const {to,after,before}=planPlantSwitch(actor.system,actor.items.contents,{service:!person}),turn=person?fireTurnKey(state):"";
  if(person&&person.system.lastFired===turn)throw new Error("This crew member has already acted this turn.");
  if(person)await startCrewOperation({name:"Power plant switch",start:write(actor,after),started:holds(actor,after),cancel:write(actor,before),idle:holds(actor,before),
    spend:()=>person.update({"system.lastFired":turn}),spent:()=>person.system.lastFired===turn});
  else {
    const {saved,error}=await confirmedWrite(write(actor,after),holds(actor,after));
    if(!saved)throw new Error(`${actor.name}: the power plants were not switched.${error?` ${error.message}`:""}`);
  }
  // Acceleration and top speed follow from the plant now running.
  await refresh(actor);
  return `${actor.name} now runs on its ${labelOf(actor,to).toLowerCase()} power plant (${actor.system.power.value} of ${actor.system.power.max} power units): acceleration ${actor.system.acceleration}, top speed ${actor.system.topSpeed} mph.${person?` The switch was ${person.name}'s firing action.`:""}`;
}

export async function feedElectronics(actor,{on},state) {
  if(state.active)throw new Error("Change what the second power plant feeds between encounters.");
  const unit=actor.type==="vehicle"?secondPlant(actor.items.contents):null;
  if(!unit||typeof on!=="boolean")throw new Error("Choose a vehicle with a second power plant.");
  await unit.update({"system.feedsElectronics":on});
  if(unit.system.feedsElectronics!==on)throw new Error(`${unit.name}: the change was not saved.`);
  return `${actor.name}: lasers and other electronics draw on ${on?"the idle power plant first":"the running power plant"}.`;
}

export function secondPlantPanel(actor,{active=false}={}) {
  const items=actor.items.contents,unit=secondPlant(items);
  if(!unit||!actor.system.initialized)return null;
  const running=runningPlant(items),idle=idlePlant(items);
  let refusal=actor.system.destroyed?"The vehicle is destroyed.":"";
  if(!refusal)try{planPlantSwitch(actor.system,items,{service:!active});}catch(error){refusal=error.message;}
  const row=(item,power)=>item?{label:labelOf(actor,item),charge:power.value,capacity:power.max,working:item.system.durability.value>0}:null;
  return {id:unit.id,running:row(running,actor.system.power),idle:row(idle,idle?.system.power),refusal,
    feeds:unit.system.feedsElectronics===true,feeding:Boolean(feedingPlant(items))};
}
