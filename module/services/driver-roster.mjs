// SPDX-License-Identifier: GPL-3.0-only
// A Driver's team and garage (spec §4.2, #965): the links that make them, what a deleted Driver leaves behind, and
// Repair Roster. The link rules themselves are the pre-save checks in driver-pointers.mjs and seat-guard.mjs, so a
// command here and an equivalent direct update are refused alike.
import {pointerFieldFor,pointerUpdateRefusal,validatePointerTarget} from "./driver-pointers.mjs";
import {analyzeParticipantConflicts,reservationNoteText} from "./occupancy-reconciliation.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {affected,seatRefusal,seatsOf,SEATS_LOCKED} from "./seat-guard.mjs";
import {proposalDigest} from "./operation-receipts.mjs";

const ID="ballistic-asphalt";
const list=actors=>[...(actors?.contents??actors??[])].filter(actor=>actor&&!actor.isToken);
const pointer=actor=>actor?.system?.[pointerFieldFor(actor)]??"";
const owns=(document,user)=>Boolean(user?.isGM||document?.testUserPermission?.(user,"OWNER"));

/** Links `child` (a vehicle or a Driver) to a Driver, moves it to another one, or with "" ends the link. */
export async function setDriverLink(child,driverId,{user=game.user,actors=game.actors}={}) {
  const field=pointerFieldFor(child);
  if(!field)throw new Error("Choose a vehicle or a Driver.");
  const next=driverId??"",refusal=pointerUpdateRefusal(child,{[`system.${field}`]:next},user,{},{actors});
  if(refusal)throw new Error(refusal);
  const saved=await confirmedWrite(()=>child.update({[`system.${field}`]:next}),()=>pointer(child)===next);
  if(!saved.saved)throw new Error(`${child.name}: the link was not saved${saved.error?` (${saved.error.message??saved.error})`:""}; nothing changed.`);
  const parent=next?actors.get(next):null;
  return child.type==="vehicle"?`${child.name} ${parent?`belongs to ${parent.name}`:"has no owning Driver"}.`:`${child.name} ${parent?`works for ${parent.name}`:"works for nobody"}.`;
}

// --- Seats ---------------------------------------------------------------------------------------------------------------
// Someone actually sitting in a vehicle: an empty seatedVehicle between encounters is only a reservation.
const seatedIn=actors=>vehicle=>{
  const {crew,passengerId}=seatsOf(vehicle.system);
  return [...new Set([...crew.map(row=>row.slice(0,row.lastIndexOf(":"))),passengerId])].map(id=>actors.get(id)).filter(person=>person?.system.onFoot===false&&person.system.seatedVehicle===vehicle.uuid);
};
/**
 * Checks a proposed seat plan for `vehicle`: {crew:[{actorId, role}], passengerId}. Throws when the requester may not
 * change someone's seat, or the plan would put one person in two seats, or physically in two vehicles, or share an
 * equipment record. A place reserved in several vehicles is allowed; returns the notes that say so. Faults the plan
 * neither makes nor touches (an older double seat of someone else) are left to Repair Roster.
 */
export function checkSeatPlan(vehicle,plan,user,{actors=game.actors}={}) {
  const before=seatsOf(vehicle.system),after=seatsOf({crew:plan.crew,sidecar:{passengerId:plan.passengerId}});
  const refusal=seatRefusal(before,after,user,{actors});
  if(refusal)throw new Error(refusal);
  const moved=affected(before,after);
  const ids=[...plan.crew.map(member=>member.actorId),...(plan.passengerId?[plan.passengerId]:[])].filter(Boolean);
  if(moved.some(id=>ids.filter(other=>other===id).length>1))throw new Error("One person takes one seat in a vehicle.");
  const others=list(actors).filter(other=>other.type==="vehicle"&&other.uuid!==vehicle.uuid).filter(other=>{
    const seats=seatsOf(other.system);return ids.some(id=>seats.passengerId===id||seats.crew.some(row=>row.startsWith(`${id}:`)));
  });
  const proposed={id:vehicle.id,uuid:vehicle.uuid,name:vehicle.name,type:"vehicle",items:vehicle.items,system:{design:vehicle.system.design,destroyed:vehicle.system.destroyed,crew:plan.crew,sidecar:{...vehicle.system.sidecar,passengerId:plan.passengerId}}};
  const found=analyzeParticipantConflicts({participants:[proposed,...others],state:null,occupantsOf:seatedIn(actors),actors});
  const first=found.conflicts.find(row=>row.vehicleUuids.includes(vehicle.uuid)&&(row.kind!=="double-occupancy"||moved.includes(row.personId)));
  if(first)throw new Error(first.kind==="double-occupancy"?`${first.personName} would be aboard ${first.vehicleNames.join(" and ")} at once.`:`${first.vehicleNames.join(" and ")} would share the equipment record ${first.itemName}.`);
  return others.flatMap(other=>ids.filter(id=>{const seats=seatsOf(other.system);return seats.passengerId===id||seats.crew.some(row=>row.startsWith(`${id}:`));}).map(id=>reservationNoteText(actors.get(id)?.name??id,other.name)));
}
const crewRows=vehicle=>(vehicle.system.crew??[]).map(member=>({...member.toObject?.()??member}));
/** Exchanges two people's seats in one vehicle, the sidecar's included. */
export async function swapSeats(vehicle,{person,other}={},state,user,{actors=game.actors}={}) {
  if(state?.active)throw new Error(SEATS_LOCKED);
  if(!person||!other||person===other)throw new Error("Choose two people to exchange seats.");
  const swapped=id=>id===person?other:id===other?person:id,rider=vehicle.system.sidecar?.passengerId??"";
  const seated=[...crewRows(vehicle).map(member=>member.actorId),rider];
  if(!seated.includes(person)||!seated.includes(other))throw new Error("Both people need a seat in this vehicle.");
  const crew=crewRows(vehicle).map(member=>({...member,actorId:swapped(member.actorId)})),passengerId=swapped(rider);
  checkSeatPlan(vehicle,{crew,passengerId},user,{actors});
  const same=()=>JSON.stringify(seatsOf(vehicle.system))===JSON.stringify(seatsOf({crew,sidecar:{passengerId}}));
  const saved=await confirmedWrite(()=>vehicle.update({"system.crew":crew,...(passengerId===rider?{}:{"system.sidecar.passengerId":passengerId})}),same);
  if(!saved.saved)throw new Error(`${vehicle.name}: the seats were not saved; nothing changed.`);
  return `${actors.get(person)?.name??"One person"} and ${actors.get(other)?.name??"another"} exchanged seats in ${vehicle.name}.`;
}

// --- Deleted Drivers -----------------------------------------------------------------------------------------------------
/**
 * Clears the links that named a deleted Driver: who their crew works for and who owns their vehicles. Runs on the active
 * GM's client, also during an encounter. Seats are left to Repair Roster. Returns the names it could not clear.
 */
export async function recoverDeletedDriver(deletedId,{actors=game.actors}={}) {
  if(!deletedId||actors.get(deletedId))return [];
  const left=[];
  for(const actor of list(actors).filter(entry=>pointerFieldFor(entry)&&pointer(entry)===deletedId)) {
    const saved=await confirmedWrite(()=>actor.update({[`system.${pointerFieldFor(actor)}`]:""},{[ID]:{deletionRecovery:true}}),()=>pointer(actor)==="");
    if(!saved.saved)left.push(actor.name);
  }
  return left;
}

// --- Repair Roster -------------------------------------------------------------------------------------------------------
const seatRow=(row)=>({id:row.slice(0,row.lastIndexOf(":")),role:row.slice(row.lastIndexOf(":")+1)});
/**
 * What is wrong with one Driver's roster and how it would be put right. Only links and seats that name nobody, form a
 * loop, or repeat one person in a vehicle are proposed; every valid seat and reservation is kept and listed.
 * Each repair is {id, kind, documentUuid, name, text, allowed}; allowed is false for one the user leaves to the GM.
 */
export function rosterRepairs(driver,{user=game.user,actors=game.actors}={}) {
  const everyone=list(actors),repairs=[];
  // A link to someone else's Driver, or a seat holding one, is not this user's to clear.
  const add=(document,kind,text,update,seats=null)=>repairs.push({id:`${kind}:${document.id}`,kind,documentUuid:document.uuid,name:document.name,text,update,
    allowed:owns(document,user)&&!(kind==="employer"&&pointerUpdateRefusal(document,update,user,{},{actors}))&&(!seats||!seatRefusal(seatsOf(document.system),seats,user,{actors}))});
  const mine=vehicle=>vehicle.system.ownerDriverId===driver.id||seatsOf(vehicle.system).passengerId===driver.id||seatsOf(vehicle.system).crew.some(row=>seatRow(row).id===driver.id);
  const team=everyone.filter(actor=>actor.type==="driver"&&(actor.id===driver.id||actor.system.employerId===driver.id));
  const garage=everyone.filter(actor=>actor.type==="vehicle"&&mine(actor));
  for(const person of team) {
    const employer=person.system.employerId??"";
    // Judged as the GM: here a link is broken only when it names nobody or loops, not when this user can't edit it.
    if(employer&&validatePointerTarget(person,employer,{isGM:true},{actors}))add(person,"employer",`${person.name}: clear a link to an employer who ${actors.get(employer)?"is also on their own team":"no longer exists"}.`,{"system.employerId":""});
    const seat=person.system.seatedVehicle??"";
    if(!seat)continue;
    const vehicle=everyone.find(actor=>actor.uuid===seat),seats=vehicle?.type==="vehicle"?seatsOf(vehicle.system):null;
    // A counter's own vehicle (on a scene) isn't among the world's records, and is left alone.
    if(!vehicle&&!seat.startsWith("Actor."))continue;
    if(!seats||seats.passengerId!==person.id&&!seats.crew.some(row=>seatRow(row).id===person.id))add(person,"starting-seat",`${person.name}: clear a starting seat in ${vehicle?`${vehicle.name}, which has no place for them`:"a vehicle that no longer exists"}.`,{"system.seatedVehicle":""});
  }
  // The garage is searched for vehicles whose owner is gone too: nobody's hub would show them otherwise.
  for(const vehicle of [...garage,...everyone.filter(actor=>actor.type==="vehicle"&&!garage.includes(actor)&&actor.system.ownerDriverId&&!actors.get(actor.system.ownerDriverId)&&owns(actor,user))]) {
    const owner=vehicle.system.ownerDriverId??"";
    if(owner&&validatePointerTarget(vehicle,owner,{isGM:true},{actors}))add(vehicle,"owner",`${vehicle.name}: clear a link to an owner who no longer exists.`,{"system.ownerDriverId":""});
    const seen=new Set(),dropped=[];
    const crew=crewRows(vehicle).filter(member=>{
      const known=actors.get(member.actorId)?.type==="driver",repeat=seen.has(member.actorId);
      if(member.actorId)seen.add(member.actorId);
      if(member.actorId&&known&&!repeat)return true;
      dropped.push(known?`${actors.get(member.actorId).name}'s second seat (${member.role})`:`an empty ${member.role} seat`);
      return false;
    });
    const rider=vehicle.system.sidecar?.passengerId??"",clearRider=Boolean(rider)&&(actors.get(rider)?.type!=="driver"||seen.has(rider));
    if(clearRider)dropped.push("the sidecar seat");
    if(dropped.length)add(vehicle,"seats",`${vehicle.name}: remove ${dropped.join(", ")}.`,{"system.crew":crew,...(clearRider?{"system.sidecar.passengerId":""}:{})},seatsOf({crew,sidecar:{passengerId:clearRider?"":rider}}));
  }
  const kept=garage.flatMap(vehicle=>{
    const seats=seatsOf(vehicle.system);
    return [...seats.crew.map(row=>seatRow(row)),...(seats.passengerId?[{id:seats.passengerId,role:"sidecarPassenger"}]:[])].filter(row=>actors.get(row.id)).map(row=>({vehicleUuid:vehicle.uuid,vehicleName:vehicle.name,personName:actors.get(row.id).name,role:row.role}));
  });
  return {repairs,kept,revision:proposalDigest({driver:driver.uuid,repairs:repairs.map(({id,update,allowed})=>({id,update,allowed})),kept})};
}
/**
 * Applies the previewed repairs the requester is allowed to make; the rest are listed for the GM. Between encounters.
 * payload: {confirm, expectedRevision}. Without confirm, only the preview is returned.
 */
export async function repairRoster(driver,payload,state,user,{actors=game.actors}={}) {
  if(driver?.type!=="driver"||!owns(driver,user))throw new Error(`Requires edit access to ${driver?.name??"this Driver"}.`);
  if(state?.active)throw new Error("Repair the roster between encounters.");
  const preview=rosterRepairs(driver,{user,actors});
  const publicRows=repairs=>repairs.map(({id,kind,name,text,allowed})=>({id,kind,name,text,allowed}));
  if(payload?.confirm!==true)return {status:"complete",applied:false,revision:preview.revision,repairs:publicRows(preview.repairs),kept:preview.kept,text:preview.repairs.length?`${driver.name}: ${preview.repairs.length} roster repair${preview.repairs.length===1?"":"s"} to review.`:`${driver.name}: the roster needs no repair.`};
  if(payload.expectedRevision!==preview.revision)throw new Error("The roster changed since this preview. Review the repairs again.");
  const done=[],failed=[],pending=preview.repairs.filter(repair=>!repair.allowed);
  for(const repair of preview.repairs.filter(entry=>entry.allowed)) {
    // An earlier repair can settle this one: clearing one link of a loop leaves the others valid.
    if(!rosterRepairs(driver,{user,actors}).repairs.some(entry=>entry.id===repair.id))continue;
    const document=list(actors).find(actor=>actor.uuid===repair.documentUuid);
    // Repaired when the same check no longer reports it.
    const saved=await confirmedWrite(()=>document.update(repair.update,{[ID]:{deletionRecovery:true}}),()=>!rosterRepairs(driver,{user,actors}).repairs.some(entry=>entry.id===repair.id));
    (saved.saved?done:failed).push(repair);
  }
  const text=[done.length?`${driver.name}: ${done.map(repair=>repair.text).join(" ")}`:`${driver.name}: no roster repair was made.`,
    failed.length?`Not saved: ${failed.map(repair=>repair.text).join(" ")}`:"",pending.length?`Left for the GM: ${pending.map(repair=>repair.text).join(" ")}`:""].filter(Boolean).join(" ");
  return {status:failed.length?"partial":"complete",applied:done.length>0,repairs:publicRows(done),pending:publicRows(pending),failed:publicRows(failed),kept:preview.kept,text};
}
