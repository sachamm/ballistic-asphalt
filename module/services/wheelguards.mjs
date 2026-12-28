// SPDX-License-Identifier: GPL-3.0-only
import {reflectiveMetal,sectionMetalFinish} from "../rules/metal-finish.mjs";
import {workingWheelguards,wheelguardIntercept,wheelguardPair,operationalWheelguardPair,guardForTire} from "../rules/wheelguards.mjs";
import {penetrateArmor,fireproofLessFor} from "../rules/combat.mjs";
import {refreshHandlingEquipment} from "./equipment.mjs";
import {reasonedError,gmNotice,failureText} from "./gm-notice.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {itemChange} from "./component-hits.mjs";
import {SOFT_NOTHING} from "../rules/soft-targets.mjs";
import {hubForTire,hubFaces,hubIntercept,isMetalHub} from "../rules/armored-hubs.mjs";
import {startCrewOperation,mechanismWrite} from "./crew-operation.mjs";
import {isDeluxeRuleset,phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";

const clearOperation=()=>new foundry.data.operators.ForcedReplacement({});
function actuatorFor(actor,id) {
  const item=actor.items.get(id);
  if(!item||item.system.kind!=="guardActuator"||item.system.location==="cargo")throw new Error("Choose an installed pair of retractable wheel guards.");
  return item;
}

export async function configureGuardPair(actor,payload,state) {
  if(state.active)throw new Error("Configure retractable wheel guards between encounters.");
  const ruleset=activeRuleset(state);
  const item=actuatorFor(actor,payload.itemId),guards=wheelguardPair(actor.items.contents,payload.members,actor.system.design,{ruleset});
  if(typeof payload.raised!=="boolean")throw new Error("Choose the pair's initial position.");
  if(actor.items.some(other=>other.id!==item.id&&other.system.kind==="guardActuator"&&other.system.location!=="cargo"&&other.system.guardMembers?.some(id=>payload.members.includes(id))))throw new Error("A wheel guard already belongs to another actuator pair.");
  const old=(item.system.guardMembers??[]).filter(id=>!payload.members.includes(id)&&actor.items.get(id)?.system.kind==="wheelguard");
  // The shrouds and their actuators are Items of one vehicle: one vehicle update, all or none, read back (#35).
  const positions=[...old.map(id=>[id,true]),...guards.map(guard=>[guard.id,payload.raised])];
  const unsaved=await mechanismWrite(item.name,()=>actor.update({items:[...positions.map(([_id,guardRaised])=>({_id,system:{guardRaised}})),{_id:item.id,system:{guardMembers:payload.members,guardOperation:clearOperation()}}]}),
    ()=>positions.every(([id,raised])=>actor.items.get(id)?.system.guardRaised===raised)&&JSON.stringify(item.system.guardMembers??[])===JSON.stringify(payload.members)&&!item.system.guardOperation?.encounter);
  if(unsaved)throw new Error(`${item.name}: the pair ${unsaved}; nothing was configured.`);
  await refreshHandlingEquipment(actor);
  return `${item.name}: pair configured ${payload.raised?"raised":"retracted"}.`;
}

export async function deployGuardPair(actor,payload,state,person) {
  const ruleset=activeRuleset(state),phases=phasesPerTurn(ruleset);
  const item=actuatorFor(actor,payload.itemId),guards=isDeluxeRuleset(ruleset)?wheelguardPair(actor.items.contents,item.system.guardMembers,actor.system.design,{ruleset}):wheelguardPair(actor.items.contents,item.system.guardMembers,actor.system.design);
  if(item.system.durability.value<=0)throw new Error("The retractable wheel guards are disabled.");
  if(guards.some(guard=>guard.system.durability.value<=0))throw new Error("Replace the destroyed wheel guard before operating this pair.");
  if(typeof payload.raised!=="boolean")throw new Error("Choose raise or retract.");
  if(item.system.guardOperation?.encounter)throw new Error("This pair is already moving.");
  if(guards.every(guard=>guard.system.guardRaised===payload.raised))throw new Error("This pair is already in that position.");
  if(person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases,operation=()=>item.system.guardOperation;
  await startCrewOperation({name:item.name,
    start:()=>item.update({"system.guardOperation":new foundry.data.operators.ForcedReplacement({encounter:state.id,at,raised:payload.raised})}),
    started:()=>operation()?.encounter===state.id&&operation().at===at&&operation().raised===payload.raised,
    cancel:()=>item.update({"system.guardOperation":clearOperation()}),idle:()=>!operation()?.encounter,
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${item.name}: ${payload.raised?"raising":"retracting"}; completes in ${phases===5?"five":phases} phases.`;
}

export async function finishGuardOperations(actor,state,{reset=false}={}) {
  const results=[];
  for(const item of actor.items.filter(item=>item.system.kind==="guardActuator"&&item.system.guardOperation?.encounter)) {
    const operation=item.system.guardOperation;
    if(reset||operation.encounter!==state.id){await item.update({"system.guardOperation":clearOperation()});continue;}
    if(operation.at>phaseStamp(state))continue;
    let guards;
    try{guards=operationalWheelguardPair(actor.items.contents,item,actor.system.design);}catch{/* The pair is unavailable: the operation is cancelled below. */}
    // The pair's new position and the finished operation in one vehicle update, read back (#35): a pair never reads as moved while its
    // operation still runs, or the reverse. Unsaved, the operation is still recorded and the next phase end completes it.
    const unsaved=await mechanismWrite(item.name,()=>actor.update({items:[...(guards??[]).map(guard=>({_id:guard.id,system:{guardRaised:operation.raised}})),{_id:item.id,system:{guardOperation:clearOperation()}}]}),
      ()=>(guards??[]).every(guard=>guard.system.guardRaised===operation.raised)&&!item.system.guardOperation?.encounter);
    if(unsaved)results.push(`${item.name}: its ${guards?(operation.raised?"raised":"retracted"):"cancelled"} state ${unsaved}; it is still moving and completes at a phase end that saves it.`);
    else results.push(guards?`${item.name}: ${operation.raised?"raised":"retracted"}.`:`${item.name}: movement cancelled because its pair is unavailable.`);
  }
  await refreshHandlingEquipment(actor);return results;
}

// Sacha, 2026-12-23 (issue #236): before a vehicle's first build, Remove is a design tool anyone who may edit the
// vehicle can use. After it, only the GM may use it, as a correction that deletes outright (nothing is stored);
// players take parts off with the maintenance salvage action, whose roll stores the part in the parts inventory.
// The gameplay route checks mayRemoveEquipment for the Remove action; salvage calls removeEquipment itself, unchecked.
export const REMOVE_AFTER_BUILD="After the vehicle's first build only the GM can remove equipment outright. Take the part off with the maintenance salvage action instead: its roll stores the part in the parts inventory.";
export const mayRemoveEquipment=(actor,user)=>!actor?.system?.initialized||Boolean(user?.isGM);
// Adding equipment outright follows the same rule (issue #23, matching Sacha's Remove ruling): anyone who may edit
// the vehicle before its first build, only the GM after it. Players get new parts through the paid campaign purchase.
export const ADD_AFTER_BUILD="After the vehicle's first build only the GM can add equipment outright. Ask the GM to buy it as a campaign purchase: it is charged to the vehicle's service funds and installed with a mechanic's roll.";
export const mayAddEquipment=mayRemoveEquipment;
// The deletion comes first and is read back (#35): refused, nothing has changed. Before, an actuator's wheelguards were
// recorded as raised and the actuator then stayed if its deletion was refused. After the deletion nothing throws, so a
// caller that stores the part (salvage) still does: what could not follow is named in the report and in `notes`.
export async function removeEquipment(actor,itemId,state,{notes=[],refresh=true}={}) {
  if(state.active)throw new Error("Remove equipment between encounters.");
  const item=actor.items.get(itemId);if(!item)throw new Error("Choose installed equipment.");
  if(actor.system.service?.replacements?.some(replacement=>replacement.itemId===itemId))throw new Error("Finish the pending replacement installation first.");
  const raise=item.system.kind==="guardActuator"?(item.system.guardMembers??[]).filter(id=>actor.items.get(id)?.system.kind==="wheelguard").map(_id=>({_id,"system.guardRaised":true})):[];
  const attempt=async write=>{try{await write();return null;}catch(error){return error;}};
  const failed=await attempt(()=>actor.deleteEmbeddedDocuments("Item",[itemId]));
  if(actor.items.get(itemId)) {
    const text=reason=>`${item.name} could not be removed from ${actor.name} (${reason}); nothing changed.`;
    throw failed?reasonedError(failed,text):new Error(text("the deletion was refused"));
  }
  if(raise.length) {
    const error=await attempt(()=>actor.updateEmbeddedDocuments("Item",raise));
    if(!raise.every(row=>actor.items.get(row._id)?.system.guardRaised===true)) {
      if(error)gmNotice(`${actor.name}: the wheel guards of the removed ${item.name} could not be recorded as raised (${failureText(error)}).`);
      notes.push(`its wheel guards could not be recorded as raised (${error?"the GM has the reason":"the update was refused"}): the GM raises them`);
    }
  }
  // A caller that refreshes after its own save (salvage) asks for no refresh here.
  const stale=refresh?await attempt(()=>refreshHandlingEquipment(actor)):null;
  if(stale){gmNotice(`${actor.name}: the handling refresh after removing ${item.name} failed (${failureText(stale)}).`);notes.push(`${actor.name}'s handling could not be refreshed (the GM has the reason): the GM checks it`);}
  return `${item.name} removed from ${actor.name}.${notes.length?` But ${notes.join("; ")}.`:""}`;
}

// The shroud's interception of a tire hit; it writes nothing, as the caller saves the shroud's change with the tire's in one update, so a retry never rolls or damages it twice.
export async function interceptWheelguard(actor,index,hit,roll,state=null) {
  const guard=guardForTire(actor.items.contents,actor.system.tires,index);
  if(!guard||!hit.wheelDamage||hit.amount===0)return {amount:hit.amount,summary:""};
  const dice=(await roll("1d6")).total;
  if(!wheelguardIntercept(actor.system.design,guard.system.guardCorner,dice))return {amount:hit.amount,summary:`wheel guard bypassed (${dice})`};
  // A decoy shroud (Compendium 1990 p. 86) is lost to the first shot that meets it and stops none of the damage.
  if(guard.system.guardFake)return {amount:hit.amount,summary:`fake wheel guard destroyed (${dice}), nothing stopped`,guard:itemChange(guard.id,{"system.guardArmor.value":0,"system.guardMetal.value":0,"system.durability.value":0})};
  // A weapon that harms only people and tires is stopped by the shroud and does nothing to it (Compendium 1990 p. 76).
  if(hit.softOnly)return {amount:0,summary:`wheel guard intercepted (${dice}); ${SOFT_NOTHING}`,guard:itemChange(guard.id,{"system.guardArmor.value":guard.system.guardArmor.value,"system.guardMetal.value":guard.system.guardMetal.value,"system.durability.value":guard.system.durability.value})};
  const ruleset=activeRuleset(state);
  const data=guard.system,result=penetrateArmor({amount:hit.amount,plastic:data.guardArmor.value,metal:data.guardMetal.value,laser:hit.laser,reflective:data.armorType.startsWith("reflective"),metalReflective:reflectiveMetal(sectionMetalFinish(actor.system.design,"body")),dice:hit.dice??[],burst:hit.burst,fireproofLess:fireproofLessFor(hit,data.armorType),metalLossFrom:hit.metalLossFrom??0,armorType:data.armorType,ruleset});
  return {amount:result.remaining,summary:`wheel guard intercepted (${dice}), absorbed ${result.absorbed}`,guard:itemChange(guard.id,{"system.guardArmor.value":result.plastic,"system.guardMetal.value":result.metal,"system.durability.value":result.plastic+result.metal>0?1:0})};
}

// An armored hub (Compendium 1990 p. 85) is tried after any shroud, with its own die, and only against a shot from
// the side its wheel faces. `hit.amount` is the damage that got past the shroud.
export async function interceptHub(actor,index,hit,roll) {
  const hub=hubForTire(actor.items.contents,actor.system.tires,index,hit.side);
  if(!hub||!hit.wheelDamage||hit.amount===0||!hubFaces(hub.system.guardCorner,hit.side))return {amount:hit.amount,summary:""};
  const dice=(await roll("1d6")).total;
  if(!hubIntercept(dice))return {amount:hit.amount,summary:`hub bypassed (${dice})`};
  if(hub.system.guardFake)return {amount:hit.amount,summary:`decoy hub destroyed (${dice}), nothing stopped`,hub:itemChange(hub.id,{"system.guardArmor.value":0,"system.durability.value":0})};
  const data=hub.system,metal=isMetalHub(hub);
  if(hit.softOnly)return {amount:0,summary:`hub intercepted (${dice}); ${SOFT_NOTHING}`,hub:itemChange(hub.id,{"system.guardArmor.value":data.guardArmor.value,"system.durability.value":data.durability.value})};
  // A metal hub (p. 85, as p. 87's metal wheelguards) stops damage as the vehicle's metal armor does and wears by its dice.
  const result=penetrateArmor({amount:hit.amount,plastic:data.guardArmor.value,metal:metal?data.guardMetal.value:0,laser:hit.laser,reflective:!metal&&data.armorType.startsWith("reflective"),burst:hit.burst,fireproofLess:metal?0:fireproofLessFor(hit,data.armorType),...(metal?{metalReflective:reflectiveMetal(sectionMetalFinish(actor.system.design,"body")),dice:hit.dice??[],metalLossFrom:hit.metalLossFrom??0}:{})});
  return {amount:result.remaining,summary:`hub intercepted (${dice}), absorbed ${result.absorbed}`,hub:itemChange(hub.id,{"system.guardArmor.value":result.plastic,...(metal?{"system.guardMetal.value":result.metal}:{}),"system.durability.value":result.plastic+result.metal>0?1:0})};
}

export async function burnWheelguards(actor) {
  const updates=actor.items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.durability.value>0).map(item=>{
    const plastic=Math.max(0,item.system.guardArmor.value-1),metal=item.system.guardMetal.value;
    return {_id:item.id,"system.guardArmor.value":plastic,"system.durability.value":plastic+metal>0?1:0};
  });
  if(updates.length)await actor.updateEmbeddedDocuments("Item",updates);
}
