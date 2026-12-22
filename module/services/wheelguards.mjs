// SPDX-License-Identifier: GPL-3.0-only
import {workingWheelguards,guardIntact,wheelguardIntercept,wheelguardPair,operationalWheelguardPair} from "../rules/wheelguards.mjs";
import {penetrateArmor} from "../rules/combat.mjs";
import {refreshHandlingEquipment} from "./equipment.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {verifiedUpdate} from "./verified-write.mjs";
import {planHit,markWritten,recordMarker,stopText,isCount,isText,isValues,lowers,recordedMissing,unconfirmedRecord,recordedParts,sameValue,savedTarget,targetText,refreshTargetGuard,assertResolver} from "./component-hits.mjs";

const clearOperation=()=>new foundry.data.operators.ForcedReplacement({});
function actuatorFor(actor,id) {
  const item=actor.items.get(id);
  if(!item||item.system.kind!=="guardActuator"||item.system.location==="cargo")throw new Error("Choose an installed pair of shroud actuators.");
  return item;
}

export async function configureGuardPair(actor,payload,state) {
  if(state.active)throw new Error("Configure retractable wheelguards between encounters.");
  const item=actuatorFor(actor,payload.itemId),guards=wheelguardPair(actor.items.contents,payload.members,actor.system.design);
  if(typeof payload.raised!=="boolean")throw new Error("Choose the pair's initial position.");
  if(actor.items.some(other=>other.id!==item.id&&other.system.kind==="guardActuator"&&other.system.location!=="cargo"&&other.system.guardMembers?.some(id=>payload.members.includes(id))))throw new Error("A wheelguard already belongs to another actuator pair.");
  const old=(item.system.guardMembers??[]).filter(id=>!payload.members.includes(id)&&actor.items.get(id)?.system.kind==="wheelguard");
  await actor.updateEmbeddedDocuments("Item",[...old.map(_id=>({_id,"system.guardRaised":true})),...guards.map(guard=>({_id:guard.id,"system.guardRaised":payload.raised}))]);
  await item.update({"system.guardMembers":payload.members,"system.guardOperation":clearOperation()});await refreshHandlingEquipment(actor);
  return `${item.name}: pair configured ${payload.raised?"raised":"retracted"}.`;
}

export async function deployGuardPair(actor,payload,state,person) {
  const item=actuatorFor(actor,payload.itemId),guards=wheelguardPair(actor.items.contents,item.system.guardMembers,actor.system.design);
  if(item.system.durability.value<=0)throw new Error("The shroud actuators are disabled.");
  if(guards.some(guard=>guard.system.durability.value<=0))throw new Error("Replace the destroyed wheelguard before operating this pair.");
  if(typeof payload.raised!=="boolean")throw new Error("Choose raise or retract.");
  if(item.system.guardOperation?.encounter)throw new Error("This pair is already moving.");
  if(guards.every(guard=>guard.system.guardRaised===payload.raised))throw new Error("This pair is already in that position.");
  if(person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
  await item.update({"system.guardOperation":new foundry.data.operators.ForcedReplacement({encounter:state.id,at:phaseStamp(state)+5,raised:payload.raised})});
  await person.update({"system.lastFired":`${state.id}:${state.turn}`});
  return `${item.name}: ${payload.raised?"raising":"retracting"}; completes in five phases.`;
}

export async function finishGuardOperations(actor,state,{reset=false}={}) {
  const results=[];
  for(const item of actor.items.filter(item=>item.system.kind==="guardActuator"&&item.system.guardOperation?.encounter)) {
    const operation=item.system.guardOperation;
    if(reset||operation.encounter!==state.id){await item.update({"system.guardOperation":clearOperation()});continue;}
    if(operation.at>phaseStamp(state))continue;
    let guards;
    try{guards=operationalWheelguardPair(actor.items.contents,item,actor.system.design);}catch{results.push(`${item.name}: movement cancelled because its pair is unavailable.`);}
    if(guards){await actor.updateEmbeddedDocuments("Item",guards.map(guard=>({_id:guard.id,"system.guardRaised":operation.raised})));results.push(`${item.name}: ${operation.raised?"raised":"retracted"}.`);}
    await item.update({"system.guardOperation":clearOperation()});
  }
  await refreshHandlingEquipment(actor);return results;
}

export async function removeEquipment(actor,itemId,state) {
  if(state.active)throw new Error("Remove equipment between encounters.");
  const item=actor.items.get(itemId);if(!item)throw new Error("Choose installed equipment.");
  if(actor.system.service?.replacements?.some(replacement=>replacement.itemId===itemId))throw new Error("Finish the pending replacement installation first.");
  if(item.system.kind==="guardActuator")await actor.updateEmbeddedDocuments("Item",(item.system.guardMembers??[]).filter(id=>actor.items.get(id)?.system.kind==="wheelguard").map(_id=>({_id,"system.guardRaised":true})));
  await actor.deleteEmbeddedDocuments("Item",[itemId]);await refreshHandlingEquipment(actor);
  return `${item.name} removed from ${actor.name}.`;
}

// key: a pending phase-end hit's progress key. Its record is saved before the
// guard write, and a retry reuses that saved interception instead of rolling
// and damaging the guard again (the guard may since have been destroyed).
// The fields a guard damage write sets, as recorded in its marker.
const guardArmor=item=>({plastic:item?.system.guardArmor.value,metal:item?.system.guardMetal.value,durability:item?.system.durability.value});
// The guard protecting a corner when a keyed hit strikes it, saved with the
// hit's target: a hit with no guard record left finds it unchanged before it
// rolls again, so damage whose record was lost is never applied twice.
export const strikeGuard=(actor,corner)=>{const guard=workingWheelguards(actor.items.contents).find(item=>item.system.guardCorner===corner);return guard?{id:guard.id,...guardArmor(guard)}:null;};
// After a guard write, fresh or retried: still the guard the write was
// computed for (installed and raised at the corner, same armor type); its
// armor and durability are this write's to change.
function assertGuardAfterWrite(actor,id,corner,armorType,queued) {
  const guard=actor.items.get(id);
  if(guard?.system.kind!=="wheelguard"||guard.system.guardCorner!==corner||guard.system.location==="cargo"||guard.system.guardRaised===false||guard.system.armorType!==armorType)throw new Error(`${actor.name}: the wheelguard this hit struck was moved, removed, lowered or changed its armor type during its damage write; nothing more was applied. ${stopText(queued)}`);
}
const GUARD_PATHS={plastic:"system.guardArmor.value",metal:"system.guardMetal.value",durability:"system.durability.value"};
// Run after the roll and immediately before every guard write, keyed or not:
// the struck tire must still be the one this hit names (checkTire throws
// otherwise) and the guard must still protect its corner, or the hit stops
// with neither damaged.
// An outstanding guard write also needs the guard still operational.
function revalidateTireAndGuard(actor,guardId,corner,checkTire,queued,operational=true) {
  checkTire();
  const guard=actor.items.get(guardId);
  if(guard?.system.kind!=="wheelguard"||guard.system.guardCorner!==corner||(operational&&!guardOperational(guard,corner)))throw new Error(`${actor.name}: the wheelguard this hit struck no longer protects the ${corner} tire; nothing more was applied. ${stopText(queued)}`);
}
// The one rule for whether a hit can meet a wheelguard at all: wheel damage
// above zero. Planning, retries and the tire record's check all use it.
export const guardEligible=hit=>Boolean(hit?.wheelDamage)&&hit.amount!==0;
// Whether a guard can intercept at a corner now: installed there, raised,
// with armor left.
export const guardOperational=(guard,corner)=>guard?.system.kind==="wheelguard"&&guard.system.guardCorner===corner&&workingWheelguards([guard]).length>0;
// The guard's result for this hit from its recorded armor: a bypass changes
// nothing and passes the whole hit on; an interception is exactly the
// penetration of the recorded armor and armor type.
function guardResult(hit,record) {
  if(record.bypass)return {to:record.from,amount:hit.amount};
  const result=penetrateArmor({amount:hit.amount,plastic:record.from.plastic,metal:record.from.metal,laser:hit.laser,reflective:record.armorType.startsWith("reflective"),dice:hit.dice??[],burst:hit.burst});
  return {to:{plastic:result.plastic,metal:result.metal,durability:Math.min(record.from.durability,result.plastic+result.metal>0?1:0)},amount:result.remaining};
}
// This hit's record for one guard, fully checked (identity, armor type, and a
// result that is exactly this hit's from the recorded armor); null if none.
export function guardRecord(state,actor,key,part,hit) {
  const id=part.slice(6),armor=isValues(["plastic","metal","durability"]);
  // It names the tire it protected (the hit's saved target), and its guard is
  // the one saved with that target, from the armor saved with it: a target
  // saved with no guard allows none.
  const target=savedTarget(state,actor,key);
  return recordMarker(state,actor,key,part,{guard:guard=>guard===id&&target?.guard?.id===id,armorType:isText,bypass:value=>typeof value==="boolean",amount:isCount,summary:isText,from:armor,to:armor,target:value=>Boolean(target)&&value===targetText(target)},raw=>{
    // Bypass or interception, the guard was intact at its recorded start, as planning requires.
    try{const result=guardResult(hit,raw);return sameValue(raw.from,{plastic:target.guard.plastic,metal:target.guard.metal,durability:target.guard.durability})&&guardIntact(raw.from)&&lowers(raw)&&sameValue(result.to,raw.to)&&result.amount===raw.amount;}catch{return false;}
  });
}
// checkTire: throws unless the struck tire is still the one this hit names.
export async function interceptWheelguard(actor,index,hit,roll,key,state,checkTire) {
  const corner=actor.system.tires[index].corner;
  // One guard intercepts an eligible hit, so a guard record on any other hit,
  // or more than one, is malformed, found before anything is applied.
  const recordedGuards=key?recordedParts(state,actor,key,"guard:"):[];
  if(recordedGuards.length>1||(recordedGuards.length&&!guardEligible(hit)))throw new Error(`The progress record for ${actor.name} is malformed; nothing was applied. The hit stays pending for GM review.`);
  if(key&&guardEligible(hit)) {
    // This hit's guard record is found by the hit, not by the guards now
    // installed at the corner, so a guard removed or moved since is still found.
    const parts=new Set(recordedGuards);
    for(const item of actor.items.contents.filter(item=>item.system.kind==="wheelguard"&&item.system.guardCorner===corner))parts.add(`guard:${item.id}`);
    for(const part of parts) {
      const id=part.slice(6),item=actor.items.get(id),recorded=guardRecord(state,actor,key,part,hit);
      if(!recorded)continue;
      // The struck tire must be as it was before anything of this record is
      // used (marked written, the handling refreshed); a malformed record reports first.
      checkTire();
      if(!item) {
        // A guard gone since: its confirmed interception still stands; an
        // unconfirmed one cannot be checked, so the GM reconciles it.
        if(!recorded.written)throw new Error(`${actor.name}: the wheelguard this hit struck is no longer installed and its damage was not confirmed; nothing more was applied. The hit stays pending for GM review.`);
        return {amount:recorded.amount,summary:recorded.summary};
      }
      // An unconfirmed interception completes only on a guard still at this tire's corner.
      if(!recorded.written&&item.system.guardCorner!==corner)throw new Error(`${actor.name}: ${item.name} has moved since this hit struck it, and its damage was not confirmed; nothing more was applied. The hit stays pending for GM review.`);
      // Complete missing armor fields from the marker; never roll again.
      const missing=recordedMissing(guardArmor(item),recorded,`${actor.name}: ${item.name} armor`,{written:recorded.written});
      // An outstanding write was computed for the recorded armor type.
      if(missing.length&&item.system.armorType!==recorded.armorType)throw new Error(`${actor.name}: ${item.name} armor type changed since this hit struck it, and its damage was not confirmed; nothing more was applied. The hit stays pending for GM review.`);
      if(missing.length) {
        // The write is outstanding, so the guard must still be able to take it.
        revalidateTireAndGuard(actor,id,corner,checkTire,true);
        assertResolver(state,actor,key);
        // A verified write (verified-write.mjs): one that throws but reads back
        // as saved is confirmed, since a retry would hold a change it never confirmed.
        // Its fields are read back by the record check below (also: sent, not
        // checked twice), which gives the field-by-field report.
        await verifiedUpdate(item,{},{also:Object.fromEntries(missing.map(field=>[GUARD_PATHS[field],recorded.to[field]])),guard:()=>assertResolver(state,actor,key),owner:actor,recover:()=>!unconfirmedRecord(guardArmor(actor.items.get(item.id)),recorded),failure:`${actor.name}: ${item.name} damage was not saved; the hit stays pending for GM review.`});
        assertGuardAfterWrite(actor,id,corner,recorded.armorType,true);
        const saved=actor.items.get(item.id),unconfirmed=unconfirmedRecord(guardArmor(saved),recorded);
        if(unconfirmed)throw new Error(`${actor.name}: ${item.name} damage not recorded (${unconfirmed}); the hit stays pending for GM review.`);
      }
      if(!recorded.written)await markWritten(state,actor,key,part);
      await refreshHandlingEquipment(actor,()=>assertResolver(state,actor,key));return {amount:recorded.amount,summary:recorded.summary};
    }
  }
  const guard=workingWheelguards(actor.items.contents).find(item=>item.system.guardCorner===corner);
  // With no guard record, the guard must be as it was when the hit struck.
  if(key&&guardEligible(hit)&&!sameValue(strikeGuard(actor,corner),savedTarget(state,actor,key)?.guard??null))throw new Error(`${actor.name}: the wheelguard at the ${corner} tire changed since this hit struck and the hit has no record of its damage; nothing more was applied. The hit stays pending for GM review.`);
  if(!guard||!guardEligible(hit))return {amount:hit.amount,summary:""};
  // Checked before the roll too, so a tire changed since it struck is never rolled for.
  checkTire();
  const dice=(await roll("1d6")).total;
  revalidateTireAndGuard(actor,guard.id,corner,checkTire,Boolean(key));
  // A keyed hit's guard is still the one saved with its target, so the
  // record planned next starts from that saved armor.
  if(key&&!sameValue(strikeGuard(actor,corner),savedTarget(state,actor,key)?.guard??null))throw new Error(`${actor.name}: the wheelguard at the ${corner} tire changed during this hit's interception roll; nothing was applied. The hit stays pending for GM review.`);
  // Its armor type sets laser penetration, so a change to it withdraws the plan too.
  // The tire, and the guard still operational at the corner, are rechecked
  // too: any refusal once the plan saves withdraws it (component-hits.mjs).
  const refresh=()=>refreshTargetGuard(state,actor,key,strikeGuard(actor,corner));
  const armorType=guard.system.armorType,unchanged=marker=>()=>{revalidateTireAndGuard(actor,guard.id,corner,checkTire,Boolean(key));const now=actor.items.get(guard.id);return now.system.armorType===armorType&&sameValue(guardArmor(now),marker.from);};
  if(!wheelguardIntercept(actor.system.design,guard.system.guardCorner,dice)) {
    const summary=`shroud bypassed (${dice})`;
    // A keyed hit records the bypass too, so a retry never rolls again.
    if(key){const marker={key,guard:guard.id,target:targetText(savedTarget(state,actor,key)),armorType,bypass:true,amount:hit.amount,summary,from:guardArmor(guard),to:guardArmor(guard)};await planHit(state,actor,key,`guard:${guard.id}`,marker,unchanged(marker),refresh);await markWritten(state,actor,key,`guard:${guard.id}`);}
    return {amount:hit.amount,summary};
  }
  const data=guard.system,result=penetrateArmor({amount:hit.amount,plastic:data.guardArmor.value,metal:data.guardMetal.value,laser:hit.laser,reflective:data.armorType.startsWith("reflective"),dice:hit.dice??[],burst:hit.burst});
  const summary=`shroud intercepted (${dice}), absorbed ${result.absorbed}`,marker={key,guard:guard.id,...(key?{target:targetText(savedTarget(state,actor,key))}:{}),armorType,bypass:false,amount:result.remaining,summary,from:guardArmor(guard),to:{plastic:result.plastic,metal:result.metal,durability:Math.min(guard.system.durability.value,result.plastic+result.metal>0?1:0)}};
  if(key)await planHit(state,actor,key,`guard:${guard.id}`,marker,unchanged(marker),refresh);
  revalidateTireAndGuard(actor,guard.id,corner,checkTire,Boolean(key));
  // Read back by the record check below, field by field (also: sent, not checked twice).
  await verifiedUpdate(guard,{},{also:Object.fromEntries(Object.entries(marker.to).map(([field,value])=>[GUARD_PATHS[field],value])),guard:key?()=>assertResolver(state,actor,key):null,owner:actor,recover:key?()=>!unconfirmedRecord(guardArmor(actor.items.get(guard.id)),marker):false,failure:`${actor.name}: ${guard.name} damage was not saved. ${stopText(Boolean(key))}`});
  assertGuardAfterWrite(actor,guard.id,corner,armorType,Boolean(key));
  const saved=actor.items.get(guard.id),unconfirmed=unconfirmedRecord(guardArmor(saved),marker);
  if(unconfirmed)throw new Error(`${actor.name}: ${guard.name} damage not recorded (${unconfirmed}). ${stopText(Boolean(key))}`);
  if(key)await markWritten(state,actor,key,`guard:${guard.id}`);
  await refreshHandlingEquipment(actor,key?()=>assertResolver(state,actor,key):null);
  return {amount:result.remaining,summary};
}

export async function burnWheelguards(actor) {
  const updates=actor.items.filter(item=>item.system.kind==="wheelguard"&&item.system.location!=="cargo"&&item.system.durability.value>0).map(item=>{
    const plastic=Math.max(0,item.system.guardArmor.value-1),metal=item.system.guardMetal.value;
    return {_id:item.id,"system.guardArmor.value":plastic,"system.durability.value":plastic+metal>0?1:0};
  });
  if(updates.length)await actor.updateEmbeddedDocuments("Item",updates);
}
