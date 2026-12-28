// SPDX-License-Identifier: GPL-3.0-only
// The cargo box of twelve grenades in play (Classic 2014, p. 34; issue #16): packing one between encounters, and
// anyone aboard taking one grenade out, which takes their turn. The box is on the vehicle and the grenade on the
// character, so they are two writes: the grenade leaves the box first, and goes back if it cannot be given.
import {boxGrenade,boxContents,boxDetails,boxesAboard,expandBoxRounds,grenadeBoxItem,reachableBoxes,roundsWithout,roundLabel,vehiclesAboard,GRENADE_BOX_KIND} from "../rules/grenade-box.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {resting} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {savePerson,tryPerson,addPersonItem,itemPatch} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {gmNotice} from "./gm-notice.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
const replace=value=>new foundry.data.operators.ForcedReplacement(value);

export async function addGrenadeBox(actor,payload,state,user,{allowed=false,designFor,refresh}) {
  if(actor?.type!=="vehicle"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this vehicle to pack a box of grenades.");
  if(state.active)throw new Error("Pack a box of grenades between encounters.");
  const paid=payload.paid===true;
  if(!paid&&!allowed)throw new Error("After the vehicle's first build, buy the box or ask the GM to add it.");
  const box=grenadeBoxItem(expandBoxRounds(payload.rounds)),cost=box.system.cost,items=actor.items.contents;
  const before=designFor(actor,items).errors??[],fault=(designFor(actor,[...items,box]).errors??[]).find(error=>!before.includes(error));
  if(fault)throw new Error(`The box cannot be packed: ${fault}`);
  if(paid)await applyFundsTransaction(actor,{delta:-cost,kind:"purchase",label:box.name,insufficient:`This box of grenades requires $${cost} from the vehicle's service funds.`},{
    "system.service.log":[...(actor.system.service?.log??[]),{operation:"purchase",target:box.name,cost,minutes:0,success:true}]
  });
  await addPersonItem(actor,box,paid?cost:0);
  return `${actor.name}: ${box.name} packed as cargo${paid?` for $${cost}`:" during setup"}.${await refreshed(actor,refresh)}`;
}
async function refreshed(vehicle,refresh) {
  try{await refresh?.(vehicle);return "";}
  catch(error){gmNotice(`${vehicle.name}: its performance was not worked out again after a change of cargo (${error.message}).`);return " Its performance was not refreshed; the GM refreshes the vehicle.";}
}

// The vehicle this character is aboard, and the box and grenade asked for.
function boxAccess(person,{vehicleUuid,itemId,round},state) {
  const vehicle=vehiclesAboard(person,state,game.actors).find(actor=>actor.uuid===vehicleUuid);
  if(!vehicle)throw new Error("Only someone aboard the vehicle can take a grenade from its cargo.");
  if(vehicle.system.destroyed)throw new Error("The vehicle is destroyed.");
  const box=reachableBoxes(vehicle.items.contents).find(item=>item.id===itemId);
  if(!box)throw new Error("Choose a box of grenades packed inside the vehicle.");
  const rounds=roundsWithout(box,round),grenade=boxGrenade(round);
  assertCarriedLoadLegal(person,[...person.items.contents,grenade],{mode:"addition",geError:limit=>`Make room in the carried load for the grenade; the limit is ${limit} GE.`});
  return {vehicle,box,rounds,grenade,label:roundLabel(round)};
}
const holds=(box,contents)=>JSON.stringify(box.system.grenadeRounds??[])===JSON.stringify(contents.grenadeRounds)&&["weight","spaces","cost"].every(key=>box.system[key]===contents[key]);
const boxPatch=(box,contents)=>({items:[itemPatch(box,Object.fromEntries(Object.entries(contents).map(([key,value])=>[`system.${key}`,value])))]});

// Moves the grenade across. Throws with nothing changed, or says exactly what is left to put right.
async function transfer(person,{vehicle,box,rounds,grenade,label},refresh) {
  const before=Object.fromEntries(["grenadeRounds","weight","spaces","cost"].map(key=>[key,structuredClone(box.system[key])])),after=boxContents(rounds);
  await savePerson(vehicle,boxPatch(box,after),()=>holds(box,after),"taking the grenade out of the box");
  try{await addPersonItem(person,grenade);}
  catch(error) {
    const stuck=await tryPerson(vehicle,boxPatch(box,before),()=>holds(box,before));
    if(stuck&&!rounds.length)await refreshed(vehicle,refresh);
    if(stuck)throw Object.assign(new Error(`${person.name}: ${label} left the box in ${vehicle.name} but could not be given to them or put back; the GM adds it by hand.`),{committed:true});
    throw error;
  }
  return rounds.length?"":` The box is empty and no longer takes weight or space.${await refreshed(vehicle,refresh)}`;
}

export async function takeGrenadeFromBox(person,payload,state,user,{assertMovementComplete,refresh}) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to take a grenade from cargo.");
  if(!conscious(person.system)||person.system.boarding?.encounter||person.system.personalOperation?.encounter||resting(person.system.pedestrian??{}))throw new Error("This character must be conscious with no other action or rest pending.");
  const access=boxAccess(person,payload,state);
  if(!state.active) {
    const note=await transfer(person,access,refresh);
    return `${person.name}: ${access.label} taken from the box in ${access.vehicle.name}.${note}`;
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const phases=phasesPerTurn(activeRuleset(state)),key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases;
  if(person.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  const operation={kind:GRENADE_BOX_KIND,owner:person.uuid,encounter:state.id,vehicle:access.vehicle.uuid,item:access.box.id,round:payload.round,at},before=beforeOperation([person]);
  await savePerson(person,{"system.personalOperation":replace(operation),"system.lastFired":key},
    ()=>person.system.personalOperation?.kind===GRENADE_BOX_KIND&&person.system.personalOperation.at===at&&person.system.lastFired===key,"the start of taking a grenade from cargo");
  await holdOperation(before,operation,state);
  return `${person.name}: taking a grenade from the cargo of ${access.vehicle.name}; it is in hand in ${phases===5?"five":phases} phases.`;
}

// Phase end. The operation is cleared first, so a grenade is never handed over twice.
export async function finishGrenadeBox(person,operation,state,{refresh}={}) {
  const unsaved=await tryPerson(person,{"system.personalOperation":replace({})},()=>!person.system.personalOperation?.encounter);
  if(unsaved)return {pending:`${person.name}: the end of taking a grenade from cargo ${unsaved}; it stays pending and is tried again at the next phase end.`};
  try {

    if(!conscious(person.system))throw new Error("the character is incapacitated");
    const access=boxAccess(person,{vehicleUuid:operation.vehicle,itemId:operation.item,round:operation.round},state);
    const note=await transfer(person,access,refresh);
    return `${person.name}: ${access.label} taken from the box in ${access.vehicle.name}.${note}`;
  }catch(error){return error.committed?error.message:`${person.name}: no grenade was taken from cargo; ${error.publicMessage??error.message}`;}
}

// A report line about these boxes is public, so which boxes they are and what they hold go to the GM's own notice.
export function tellGm(actor,boxes,text) {
  if(boxes.length)gmNotice(`${actor.name}: decide what happens to ${boxDetails(actor.items.contents,boxes)}.`);
  return text;
}
// The boxes a hit's damage reached, from the hit's own list of struck parts.
export const struckBoxes=(actor,events)=>boxesAboard(actor.items.contents).filter(item=>events.some(event=>event.id===`item:${item.id}`));
