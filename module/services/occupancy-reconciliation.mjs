// SPDX-License-Identifier: GPL-3.0-only
// Physical-occupancy conflict diagnostics, inactive Repair Roster preview, and
// explicitly authorized GM active-encounter occupancy reconciliation (UI/UX
// Workbench Spec v10.1 §§3.1, 4.2; R5-B1, UX5-B4).
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {contactAdmission,contactKey,findContact,readContacts} from "../rules/collision-contact.mjs";

const actorItems=actor=>{
  const items=actor?.items;
  if(!items)return [];
  if(Array.isArray(items))return items;
  if(Array.isArray(items.contents))return items.contents;
  return [...items];
};

const sidecarAttached=vehicle=>Boolean(vehicle?.system?.design?.sidecar&&vehicle?.system?.sidecar?.attached!==false);
const sidecarPassengerId=vehicle=>(sidecarAttached(vehicle)&&vehicle?.system?.sidecar?.passengerId)||"";

const lookupActor=(actors,id)=>{
  if(!id)return null;
  if(actors?.get)return actors.get(id)??null;
  if(Array.isArray(actors))return actors.find(entry=>entry?.id===id)??null;
  return globalThis.game?.actors?.get?.(id)??null;
};

const reservedIdsOf=vehicle=>{
  const ids=new Set();
  for(const member of vehicle?.system?.crew??[])if(member?.actorId)ids.add(member.actorId);
  const rider=sidecarPassengerId(vehicle);
  if(rider)ids.add(rider);
  return [...ids];
};

const reservedRolesOf=(vehicle,personId)=>{
  const roles=(vehicle?.system?.crew??[]).filter(member=>member?.actorId===personId).map(member=>member.role||"crew");
  if(sidecarPassengerId(vehicle)===personId)roles.push("sidecarPassenger");
  return [...new Set(roles)];
};

/**
 * Default physical-occupancy projection matching `gameplay.mjs` `occupants(actor, state)`:
 * includes reserved crew and attached sidecar passenger who are not represented on foot
 * in the evaluated encounter state and whose `seatedVehicle` is unset or matches `vehicle.uuid`.
 */
export function defaultOccupantsOf(vehicle,state,actors=null) {
  if(!vehicle||vehicle.type!=="vehicle")return [];
  const participantIds=Array.isArray(state?.participants)?state.participants:[];
  return reservedIdsOf(vehicle)
    .map(id=>lookupActor(actors,id))
    .filter(person=>{
      if(!person||person.type!=="driver")return false;
      const outside=representedOnFoot(person.system,participantIds.includes(person.uuid));
      if(outside)return false;
      const seated=person.system?.seatedVehicle??"";
      return !seated||seated===vehicle.uuid;
    });
}

/**
 * Physical documents participating in a vehicle-to-vehicle collision:
 * the vehicle, its embedded items, and each physical occupant plus that occupant's items.
 * Crew members merely holding a reservation while seated elsewhere or on foot are excluded.
 */
export function physicalCollisionDocuments(vehicle,state,occupantsOf=defaultOccupantsOf,actors=null) {
  if(!vehicle)return [];
  const people=occupantsOf(vehicle,state,actors)??[];
  return [
    vehicle,
    ...actorItems(vehicle),
    ...people.flatMap(person=>[person,...actorItems(person)])
  ];
}

/** Exact non-blocking multi-car reservation note wording (Spec §3.1 / R5-B1). */
export const reservationNoteText=(personName,vehicleName)=>`${personName} also has a reserved place in ${vehicleName}`;

const defaultEquipmentIdsOf=(vehicle,state,occupantsOf,actors)=>{
  const seen=new Map();
  for(const item of actorItems(vehicle)) {
    const id=item?.uuid??item?.id;
    if(id)seen.set(id,{id,name:item?.name??id,ownerUuid:vehicle.uuid});
  }
  for(const person of occupantsOf(vehicle,state,actors)??[]) {
    for(const item of actorItems(person)) {
      const id=item?.uuid??item?.id;
      if(id)seen.set(id,{id,name:item?.name??id,ownerUuid:person.uuid});
    }
  }
  return [...seen.values()];
};

const normalizeEquipmentEntry=entry=>{
  if(typeof entry==="string")return {id:entry,name:entry,ownerUuid:null};
  if(entry&&typeof entry==="object") {
    const id=entry.uuid??entry.id;
    if(typeof id==="string"&&id)return {id,name:entry.name??id,ownerUuid:entry.ownerUuid??entry.parent?.uuid??null};
  }
  return null;
};

const effectiveStateFor=(participants,state)=>{
  const uuids=[...new Set((participants??[]).filter(Boolean).map(actor=>actor.uuid))];
  if(state?.active)return state;
  return {active:false,id:state?.id??"",turn:state?.turn??1,phase:state?.phase??1,participants:uuids,collisionContacts:state?.collisionContacts??[]};
};

const pairCollisionStatus=(contacts,vehicleUuids)=>{
  const statuses=[];
  for(let i=0;i<vehicleUuids.length;i++) {
    for(let j=i+1;j<vehicleUuids.length;j++) {
      const a=vehicleUuids[i],b=vehicleUuids[j];
      const prior=contacts.length?findContact(contacts,a,b):null;
      const admission=contactAdmission(prior);
      statuses.push({
        key:contactKey(a,b),
        vehicles:[a,b],
        status:prior?.status??null,
        admission,
        turn:prior?.turn??null,
        phase:prior?.phase??null
      });
    }
  }
  return statuses;
};

/**
 * Evaluate physical occupancy (`occupantsOf`) and shared equipment records (`equipmentIdsOf`)
 * strictly against the provided `participants` and `state`.
 *
 * - Simultaneous physical occupancy of 2+ participating vehicles is a blocking conflict (`double-occupancy`).
 * - A shared equipment record across 2+ participating vehicles is a blocking conflict (`shared-equipment`).
 * - Multi-car crew reservations are LEGAL and return non-blocking `reservationNotes`
 *   formatted `"[Person] also has a reserved place in [Vehicle]"`.
 */
export function analyzeParticipantConflicts({
  participants=[],
  state=null,
  occupantsOf=defaultOccupantsOf,
  equipmentIdsOf=null,
  actors=null
}={}) {
  const uniqueParticipants=[...new Map((participants??[]).filter(Boolean).map(actor=>[actor.uuid,actor])).values()];
  const evaluatedState=effectiveStateFor(uniqueParticipants,state);
  const vehicles=uniqueParticipants.filter(actor=>actor.type==="vehicle"&&!actor.system?.destroyed);
  let contacts=[];
  try{contacts=readContacts(evaluatedState.collisionContacts);}catch{contacts=[];}

  const occupantMap=new Map(); // personUuid -> { person, vehicles: Map<vehicleUuid, vehicle> }
  const reservationMap=new Map(); // personUuid -> { person, vehicles: Map<vehicleUuid, vehicle> }
  const equipmentMap=new Map(); // itemId -> { id, name, ownerUuids: Set, vehicles: Map<vehicleUuid, vehicle> }

  for(const vehicle of vehicles) {
    const physical=occupantsOf(vehicle,evaluatedState,actors)??[];
    for(const person of physical) {
      if(!person?.uuid)continue;
      if(!occupantMap.has(person.uuid))occupantMap.set(person.uuid,{person,vehicles:new Map()});
      occupantMap.get(person.uuid).vehicles.set(vehicle.uuid,vehicle);
    }
    for(const id of reservedIdsOf(vehicle)) {
      const person=lookupActor(actors,id)??uniqueParticipants.find(entry=>entry.id===id)??physical.find(entry=>entry.id===id);
      if(!person?.uuid)continue;
      if(!reservationMap.has(person.uuid))reservationMap.set(person.uuid,{person,vehicles:new Map()});
      reservationMap.get(person.uuid).vehicles.set(vehicle.uuid,vehicle);
    }
    const rawEquipment=equipmentIdsOf?equipmentIdsOf(vehicle,evaluatedState):defaultEquipmentIdsOf(vehicle,evaluatedState,occupantsOf,actors);
    for(const raw of rawEquipment??[]) {
      const entry=normalizeEquipmentEntry(raw);
      if(!entry)continue;
      if(!equipmentMap.has(entry.id))equipmentMap.set(entry.id,{id:entry.id,name:entry.name,ownerUuids:new Set(),vehicles:new Map()});
      const bucket=equipmentMap.get(entry.id);
      if(entry.ownerUuid)bucket.ownerUuids.add(entry.ownerUuid);
      bucket.vehicles.set(vehicle.uuid,vehicle);
    }
  }

  const doubleOccupancy=[];
  const doubleOccupiedPersonUuids=new Set();
  for(const {person,vehicles:found} of occupantMap.values()) {
    if(found.size<2)continue;
    doubleOccupiedPersonUuids.add(person.uuid);
    const list=[...found.values()];
    const vehicleUuids=list.map(vehicle=>vehicle.uuid);
    const allReserved=reservationMap.get(person.uuid)?.vehicles??found;
    doubleOccupancy.push({
      kind:"double-occupancy",
      documentUuid:person.uuid,
      personUuid:person.uuid,
      personId:person.id,
      personName:person.name,
      vehicleUuids,
      vehicleNames:list.map(vehicle=>vehicle.name),
      affectedVehicles:list.map(vehicle=>({uuid:vehicle.uuid,name:vehicle.name,roles:reservedRolesOf(vehicle,person.id)})),
      reservedVehicleUuids:[...allReserved.keys()],
      collisionStatus:pairCollisionStatus(contacts,vehicleUuids)
    });
  }

  const sharedEquipment=[];
  for(const bucket of equipmentMap.values()) {
    if(bucket.vehicles.size<2)continue;
    // Items that belong solely to an already-flagged double-occupied person follow that person;
    // keep shared-equipment focused on independently shared records (or explicitly supplied IDs).
    if(bucket.ownerUuids.size===1&&doubleOccupiedPersonUuids.has([...bucket.ownerUuids][0]))continue;
    const list=[...bucket.vehicles.values()];
    const vehicleUuids=list.map(vehicle=>vehicle.uuid);
    sharedEquipment.push({
      kind:"shared-equipment",
      documentUuid:bucket.id,
      itemName:bucket.name,
      vehicleUuids,
      vehicleNames:list.map(vehicle=>vehicle.name),
      collisionStatus:pairCollisionStatus(contacts,vehicleUuids)
    });
  }

  // Multi-car crew reservations are LEGAL and emit non-blocking notes for any reserved
  // participating vehicle that the person does not currently physically occupy.
  const reservations=[];
  const reservationNotes=[];
  for(const {person,vehicles:reserved} of reservationMap.values()) {
    if(doubleOccupiedPersonUuids.has(person.uuid))continue;
    const occupied=occupantMap.get(person.uuid)?.vehicles??new Map();
    const occupiedUuid=occupied.size===1?[...occupied.keys()][0]:"";
    const onFootParticipating=representedOnFoot(person.system,evaluatedState.participants.includes(person.uuid));
    if(reserved.size<2&&!onFootParticipating)continue;
    for(const vehicle of reserved.values()) {
      if(vehicle.uuid===occupiedUuid)continue;
      const note=reservationNoteText(person.name,vehicle.name);
      reservations.push({
        personUuid:person.uuid,
        personName:person.name,
        occupiedVehicleUuid:occupiedUuid,
        onFoot:onFootParticipating,
        reservedVehicleUuid:vehicle.uuid,
        reservedVehicleName:vehicle.name,
        note
      });
      reservationNotes.push(note);
    }
  }

  const conflicts=[...doubleOccupancy,...sharedEquipment];
  const collisionContacts=conflicts.flatMap(conflict=>conflict.collisionStatus);
  return {
    ok:conflicts.length===0,
    conflicts,
    doubleOccupancy,
    sharedEquipment,
    reservations,
    reservationNotes,
    collisionContacts
  };
}

/**
 * Inactive-encounter `Repair Roster` preview (Spec §§3.1, 4.2).
 * Proposes `"choose starting vehicle"` remedies writing `onFoot: false, seatedVehicle: <vehicleUuid>`
 * while explicitly preserving all other and unrelated reservations intact.
 */
export function buildRepairRosterPreview({
  participants=[],
  state=null,
  occupantsOf=defaultOccupantsOf,
  equipmentIdsOf=null,
  actors=null,
  choices={},
  sceneId=null
}={}) {
  const diagnostic=analyzeParticipantConflicts({participants,state,occupantsOf,equipmentIdsOf,actors});
  const remedies=[];
  for(const conflict of diagnostic.doubleOccupancy) {
    const requested=choices?.[conflict.personUuid]??choices?.[conflict.personId];
    const chosenVehicleUuid=requested&&conflict.vehicleUuids.includes(requested)?requested:conflict.vehicleUuids[0];
    if(requested&&!conflict.vehicleUuids.includes(requested))throw new Error(`Choose one of the conflicting vehicles for ${conflict.personName}.`);
    const chosenVehicle=conflict.affectedVehicles.find(entry=>entry.uuid===chosenVehicleUuid);
    const preservedReservations=conflict.affectedVehicles
      .filter(entry=>entry.uuid!==chosenVehicleUuid)
      .map(entry=>({vehicleUuid:entry.uuid,vehicleName:entry.name,note:reservationNoteText(conflict.personName,entry.name)}));
    remedies.push({
      remedy:"choose starting vehicle",
      kind:"double-occupancy",
      personUuid:conflict.personUuid,
      personId:conflict.personId,
      personName:conflict.personName,
      chosenVehicleUuid,
      chosenVehicleName:chosenVehicle?.name??chosenVehicleUuid,
      availableVehicles:conflict.affectedVehicles,
      patch:{
        actorUuid:conflict.personUuid,
        update:{"system.onFoot":false,"system.seatedVehicle":chosenVehicleUuid}
      },
      preservedReservations
    });
  }
  for(const conflict of diagnostic.sharedEquipment) {
    remedies.push({
      remedy:"review shared equipment record",
      kind:"shared-equipment",
      documentUuid:conflict.documentUuid,
      itemName:conflict.itemName,
      vehicleUuids:conflict.vehicleUuids,
      vehicleNames:conflict.vehicleNames
    });
  }
  const revision=computeReconciliationRevision({
    state:effectiveStateFor(participants,state),
    participants,
    actors,
    sceneId,
    plan:remedies.map(entry=>entry.kind==="double-occupancy"
      ?{kind:entry.kind,personUuid:entry.personUuid,chosenVehicleUuid:entry.chosenVehicleUuid}
      :{kind:entry.kind,documentUuid:entry.documentUuid})
  });
  return {
    ok:diagnostic.ok,
    sceneId:sceneId??null,
    revision,
    conflicts:diagnostic.conflicts,
    remedies,
    reservationNotes:diagnostic.reservationNotes,
    summary:diagnostic.ok
      ?"No occupancy or shared-equipment conflicts found among proposed participants."
      :`Found ${diagnostic.conflicts.length} conflict${diagnostic.conflicts.length===1?"":"s"} among proposed participants.`
  };
}

/**
 * Apply inactive `Repair Roster` starting-vehicle assignments (GM-only, between encounters).
 * Requires `expectedRevision` from the GM's preview so scene, roster, or assignment drift
 * cannot silently modify unrelated records.
 */
export async function applyRepairRoster({
  participants=[],
  state=null,
  occupantsOf=defaultOccupantsOf,
  equipmentIdsOf=null,
  actors=null,
  choices={},
  sceneId=null,
  expectedRevision="",
  user=null
}={}) {
  if(!user?.isGM)throw new Error("Only the GM can apply roster repairs.");
  if(state?.active)throw new Error("Repair Roster applies before an encounter starts; use active occupancy reconciliation during an encounter.");
  const preview=buildRepairRosterPreview({participants,state,occupantsOf,equipmentIdsOf,actors,choices,sceneId});
  if(typeof expectedRevision!=="string"||!expectedRevision) {
    throw new Error("Explicit GM confirmation requires the previewed Repair Roster revision.");
  }
  if(expectedRevision!==preview.revision) {
    throw new Error("Scene, roster, or chosen assignments changed since the Repair Roster preview; refresh and confirm again.");
  }
  const changes=[];
  for(const remedy of preview.remedies) {
    if(remedy.kind!=="double-occupancy")continue;
    const person=lookupActor(actors,remedy.personId)??participants.find(entry=>entry?.uuid===remedy.personUuid);
    if(!person)throw new Error(`Driver record ${remedy.personName} is no longer available.`);
    await person.update(remedy.patch.update);
    if(person.system.onFoot!==false||person.system.seatedVehicle!==remedy.chosenVehicleUuid) {
      throw new Error(`Starting vehicle for ${person.name} could not be confirmed saved.`);
    }
    changes.push({
      personUuid:person.uuid,
      personName:person.name,
      seatedVehicle:remedy.chosenVehicleUuid,
      onFoot:false,
      preservedReservations:remedy.preservedReservations
    });
  }
  const after=analyzeParticipantConflicts({participants,state,occupantsOf,equipmentIdsOf,actors});
  return {applied:changes.length>0,revisionBefore:preview.revision,preview,changes,after};
}

// Deterministic digest of live encounter & affected document state for active reconciliation.
function digestState(text) {
  let h1=0x811c9dc5,h2=0x9e3779b9;
  for(let i=0;i<text.length;i++) {
    const code=text.charCodeAt(i);
    h1^=code;h1=Math.imul(h1,0x01000193)>>>0;
    h2^=(code+i)&0xffff;h2=Math.imul(h2,0x85ebca6b)>>>0;
  }
  return `or1:${h1.toString(16).padStart(8,"0")}${h2.toString(16).padStart(8,"0")}`;
}

export function computeReconciliationRevision({state,participants=[],actors=null,sceneId=undefined,plan=null}={}) {
  const unique=[...new Map((participants??[]).filter(Boolean).map(actor=>[actor.uuid,actor])).values()]
    .sort((a,b)=>a.uuid.localeCompare(b.uuid));
  const people=new Map();
  const vehicleSnapshots=[];
  for(const actor of unique) {
    if(actor.type==="driver")people.set(actor.uuid,actor);
    if(actor.type!=="vehicle")continue;
    for(const id of reservedIdsOf(actor)) {
      const person=lookupActor(actors,id);
      if(person?.uuid)people.set(person.uuid,person);
    }
    vehicleSnapshots.push({
      uuid:actor.uuid,
      destroyed:Boolean(actor.system?.destroyed),
      crew:(actor.system?.crew??[]).map(member=>({actorId:member.actorId??"",role:member.role??""})),
      sidecar:{attached:sidecarAttached(actor),passengerId:sidecarPassengerId(actor)},
      items:actorItems(actor).map(item=>({uuid:item.uuid??item.id,kind:item.system?.kind??"",assignedCrew:item.system?.assignedCrew??"",gunnerId:item.system?.gunnerId??""})).sort((a,b)=>a.uuid.localeCompare(b.uuid))
    });
  }
  const personSnapshots=[...people.values()]
    .sort((a,b)=>a.uuid.localeCompare(b.uuid))
    .map(person=>({
      uuid:person.uuid,
      onFoot:person.system?.onFoot??null,
      seatedVehicle:person.system?.seatedVehicle??"",
      boarding:{encounter:person.system?.boarding?.encounter??"",vehicle:person.system?.boarding?.vehicle??"",action:person.system?.boarding?.action??""},
      personalOperation:{encounter:person.system?.personalOperation?.encounter??"",kind:person.system?.personalOperation?.kind??""},
      items:actorItems(person).map(item=>item.uuid??item.id).sort()
    }));
  const contacts=(()=>{try{return readContacts(state?.collisionContacts);}catch{return "invalid";}})();
  return digestState(JSON.stringify({
    v:2,
    ...(sceneId!==undefined?{sceneId:sceneId??null}:{}),
    encounter:{
      active:Boolean(state?.active),
      id:state?.id??"",
      turn:state?.turn??1,
      phase:state?.phase??1,
      participants:[...(state?.participants??[])],
      contacts
    },
    vehicles:vehicleSnapshots,
    people:personSnapshots,
    ...(plan!==null?{plan}:{})
  }));
}

function dependentRecordsFor(person,vehicles,contacts) {
  const dependents=[];
  for(const vehicle of vehicles) {
    for(const item of actorItems(vehicle)) {
      if(item?.system?.assignedCrew===person.id) {
        dependents.push({kind:"assigned-item",vehicleUuid:vehicle.uuid,vehicleName:vehicle.name,itemUuid:item.uuid??item.id,itemName:item.name,itemKind:item.system.kind});
      }
      if(item?.system?.gunnerId===person.id) {
        dependents.push({kind:"turret-gunner",vehicleUuid:vehicle.uuid,vehicleName:vehicle.name,itemUuid:item.uuid??item.id,itemName:item.name});
      }
    }
  }
  if(person.system?.boarding?.encounter) {
    dependents.push({kind:"boarding-operation",personUuid:person.uuid,vehicleUuid:person.system.boarding.vehicle??"",operation:person.system.boarding.action??""});
  }
  if(person.system?.personalOperation?.encounter) {
    dependents.push({kind:"personal-operation",personUuid:person.uuid,operation:person.system.personalOperation.kind??""});
  }
  for(const contact of contacts) {
    if(contact.status)dependents.push({kind:"collision-contact",...contact});
  }
  return dependents;
}

/**
 * Preview explicitly authorized GM reconciliation for an active encounter carrying
 * a legacy double-occupancy or shared-record conflict (Spec §4.2, UX5-B4).
 */
export function buildActiveReconciliationPreview({
  state,
  participants=[],
  occupantsOf=defaultOccupantsOf,
  equipmentIdsOf=null,
  actors=null,
  choices={},
  removeConflictingReservation=false,
  removeSharedEquipmentFrom={}
}={}) {
  if(!state?.active)throw new Error("Active occupancy reconciliation applies only during an active encounter.");
  const diagnostic=analyzeParticipantConflicts({participants,state,occupantsOf,equipmentIdsOf,actors});
  const vehicleByUuid=new Map((participants??[]).filter(actor=>actor?.type==="vehicle").map(actor=>[actor.uuid,actor]));
  const plans=[];
  const adjudicationEffects=[];
  const seenContactKeys=new Set();

  for(const conflict of diagnostic.doubleOccupancy) {
    const requested=choices?.[conflict.personUuid]??choices?.[conflict.personId];
    const retainedVehicleUuid=requested&&conflict.vehicleUuids.includes(requested)?requested:conflict.vehicleUuids[0];
    if(requested&&!conflict.vehicleUuids.includes(requested))throw new Error(`Choose one of the conflicting vehicles to retain for ${conflict.personName}.`);
    const retained=conflict.affectedVehicles.find(entry=>entry.uuid===retainedVehicleUuid);
    const removedVehicles=conflict.affectedVehicles.filter(entry=>entry.uuid!==retainedVehicleUuid);
    const person=lookupActor(actors,conflict.personId)??participants.find(entry=>entry?.uuid===conflict.personUuid);
    const vehicles=conflict.vehicleUuids.map(uuid=>vehicleByUuid.get(uuid)).filter(Boolean);
    const dependentRecords=person?dependentRecordsFor(person,vehicles,conflict.collisionStatus):[];
    for(const contact of conflict.collisionStatus) {
      if(!contact.status||seenContactKeys.has(contact.key))continue;
      seenContactKeys.add(contact.key);
      adjudicationEffects.push({
        contactKey:contact.key,
        vehicles:contact.vehicles,
        status:contact.status,
        admission:contact.admission,
        turn:contact.turn,
        phase:contact.phase,
        replayForbidden:true,
        note:contact.status==="applying"
          ?`Collision in turn ${contact.turn}, phase ${contact.phase} is interrupted (applying): never replayed; GM adjudicates remaining effects manually.`
          :`Collision in turn ${contact.turn}, phase ${contact.phase} is already applied (continued contact): never replayed.`
      });
    }
    plans.push({
      kind:"double-occupancy",
      personUuid:conflict.personUuid,
      personId:conflict.personId,
      personName:conflict.personName,
      retainedAssignment:{
        vehicleUuid:retainedVehicleUuid,
        vehicleName:retained?.name??retainedVehicleUuid,
        update:{"system.onFoot":false,"system.seatedVehicle":retainedVehicleUuid}
      },
      conflictingRemoval:removedVehicles.map(entry=>({
        vehicleUuid:entry.uuid,
        vehicleName:entry.name,
        mode:removeConflictingReservation?"remove-reservation-and-occupancy":"clear-physical-occupancy-keep-reservation"
      })),
      preservedReservations:removeConflictingReservation
        ?[]
        :removedVehicles.map(entry=>({vehicleUuid:entry.uuid,vehicleName:entry.name,note:reservationNoteText(conflict.personName,entry.name)})),
      dependentRecords
    });
  }

  for(const conflict of diagnostic.sharedEquipment) {
    const removeFrom=removeSharedEquipmentFrom?.[conflict.documentUuid]??null;
    if(removeFrom&&!conflict.vehicleUuids.includes(removeFrom))throw new Error(`Choose one of the conflicting vehicles to remove ${conflict.itemName} from.`);
    for(const contact of conflict.collisionStatus) {
      if(!contact.status||seenContactKeys.has(contact.key))continue;
      seenContactKeys.add(contact.key);
      adjudicationEffects.push({
        contactKey:contact.key,
        vehicles:contact.vehicles,
        status:contact.status,
        admission:contact.admission,
        turn:contact.turn,
        phase:contact.phase,
        replayForbidden:true,
        note:contact.status==="applying"
          ?`Collision in turn ${contact.turn}, phase ${contact.phase} is interrupted (applying): never replayed; GM adjudicates remaining effects manually.`
          :`Collision in turn ${contact.turn}, phase ${contact.phase} is already applied (continued contact): never replayed.`
      });
    }
    plans.push({
      kind:"shared-equipment",
      documentUuid:conflict.documentUuid,
      itemName:conflict.itemName,
      vehicleUuids:conflict.vehicleUuids,
      vehicleNames:conflict.vehicleNames,
      removeFromVehicleUuid:removeFrom,
      dependentRecords:conflict.collisionStatus.filter(entry=>entry.status).map(entry=>({kind:"collision-contact",...entry}))
    });
  }

  const normalizedPlan=plans.map(plan=>plan.kind==="double-occupancy"
    ?{kind:plan.kind,personUuid:plan.personUuid,retainedVehicleUuid:plan.retainedAssignment.vehicleUuid,conflictingRemoval:plan.conflictingRemoval.map(entry=>({vehicleUuid:entry.vehicleUuid,mode:entry.mode}))}
    :{kind:plan.kind,documentUuid:plan.documentUuid,removeFromVehicleUuid:plan.removeFromVehicleUuid});
  const revision=computeReconciliationRevision({state,participants,actors,plan:normalizedPlan});

  return {
    active:true,
    ok:diagnostic.ok,
    revision,
    requiresConfirmation:true,
    preservesSeatLocks:true,
    diagnostic,
    plans,
    adjudicationEffects,
    reservationNotes:diagnostic.reservationNotes
  };
}

/**
 * Execute (or preview) explicitly authorized GM occupancy reconciliation during an active encounter.
 * Must be called inside `serialGM` by the active GM.
 *
 * - Preserves ordinary seat locks (only authorized reconciliation runs here).
 * - Without `payload.confirm === true`, returns a read-only preview with zero mutations.
 * - With `payload.confirm === true`, requires `payload.expectedRevision` matching the live
 *   encounter and document revision snapshot; any mismatch rejects with zero mutations.
 * - Never replays or clears `applying` / `applied` collision contacts.
 * - Confirms every write on read-back and returns the re-read conflict graph.
 */
export async function reconcileOccupancyConflict(payload={},state,user,{
  participants,
  occupantsOf=defaultOccupantsOf,
  equipmentIdsOf=null,
  actors=null,
  resolveParticipant=null
}={}) {
  if(!user?.isGM)throw new Error("Only the GM can reconcile active occupancy conflicts.");
  if(!state?.active)throw new Error("Active occupancy reconciliation applies only during an active encounter.");
  const resolvedParticipants=Array.isArray(participants)
    ?participants
    :(state.participants??[]).map(uuid=>resolveParticipant?resolveParticipant(uuid):globalThis.foundry?.utils?.fromUuidSync?.(uuid)??null).filter(Boolean);

  const preview=buildActiveReconciliationPreview({
    state,
    participants:resolvedParticipants,
    occupantsOf,
    equipmentIdsOf,
    actors,
    choices:payload?.choices??{},
    removeConflictingReservation:payload?.removeConflictingReservation===true,
    removeSharedEquipmentFrom:payload?.removeSharedEquipmentFrom??{}
  });

  if(payload?.confirm!==true) {
    return {confirmed:false,applied:false,preview};
  }
  if(typeof payload.expectedRevision!=="string"||!payload.expectedRevision) {
    throw new Error("Explicit GM confirmation requires the previewed revision snapshot.");
  }
  if(payload.expectedRevision!==preview.revision) {
    throw new Error("Encounter or document records changed since the reconciliation preview; refresh and confirm again.");
  }
  if(preview.ok) {
    return {
      confirmed:true,
      applied:false,
      revisionBefore:preview.revision,
      revisionAfter:preview.revision,
      appliedChanges:[],
      preservedReservations:[],
      adjudicationEffects:preview.adjudicationEffects,
      remainingConflicts:[],
      reservationNotes:preview.reservationNotes,
      text:"No active occupancy or shared-equipment conflicts remain."
    };
  }

  const contactsBefore=JSON.stringify(state.collisionContacts??[]);
  const appliedChanges=[];
  const preservedReservations=[];
  const vehicleByUuid=new Map(resolvedParticipants.filter(actor=>actor?.type==="vehicle").map(actor=>[actor.uuid,actor]));

  for(const plan of preview.plans) {
    if(plan.kind==="double-occupancy") {
      const person=lookupActor(actors,plan.personId)??resolvedParticipants.find(entry=>entry?.uuid===plan.personUuid);
      if(!person)throw new Error(`Driver record ${plan.personName} is no longer available.`);
      const targetUuid=plan.retainedAssignment.vehicleUuid;
      const removedBackups=[];
      try {
        if(payload.removeConflictingReservation===true) {
          for(const removal of plan.conflictingRemoval) {
            const other=vehicleByUuid.get(removal.vehicleUuid);
            if(!other)continue;
            const prevCrew=(other.system.crew??[]).map(member=>({...member.toObject?.()??member}));
            const prevSidecar=other.system.sidecar?.passengerId??"";
            const nextCrew=prevCrew.filter(member=>member.actorId!==person.id);
            const clearSidecar=prevSidecar===person.id?{"system.sidecar.passengerId":""}:{};
            await other.update({"system.crew":nextCrew,...clearSidecar});
            if((other.system.crew??[]).some(member=>member.actorId===person.id)||other.system.sidecar?.passengerId===person.id) {
              throw new Error(`Reservation removal for ${person.name} on ${other.name} could not be confirmed saved.`);
            }
            removedBackups.push({other,prevCrew,prevSidecar});
          }
        }
        await person.update({"system.onFoot":false,"system.seatedVehicle":targetUuid});
        if(person.system.onFoot!==false||person.system.seatedVehicle!==targetUuid) {
          throw new Error(`Physical occupancy assignment for ${person.name} could not be confirmed saved.`);
        }
      } catch(error) {
        for(const {other,prevCrew,prevSidecar} of removedBackups.reverse()) {
          await other.update({"system.crew":prevCrew,...(prevSidecar?{"system.sidecar.passengerId":prevSidecar}:{})}).catch(()=>{});
        }
        throw error;
      }
      appliedChanges.push({
        kind:"double-occupancy",
        personUuid:person.uuid,
        personName:person.name,
        retainedVehicleUuid:targetUuid,
        retainedVehicleName:plan.retainedAssignment.vehicleName,
        conflictingRemoval:plan.conflictingRemoval
      });
      preservedReservations.push(...plan.preservedReservations);
    } else if(plan.kind==="shared-equipment"&&plan.removeFromVehicleUuid) {
      const other=vehicleByUuid.get(plan.removeFromVehicleUuid);
      if(other) {
        const match=actorItems(other).find(item=>(item.uuid??item.id)===plan.documentUuid);
        if(match&&typeof other.deleteEmbeddedDocuments==="function") {
          await other.deleteEmbeddedDocuments("Item",[match.id]);
          if(actorItems(other).some(item=>(item.uuid??item.id)===plan.documentUuid||item.id===match.id)) {
            throw new Error(`Shared equipment removal for ${plan.itemName} on ${other.name} could not be confirmed saved.`);
          }
          appliedChanges.push({
            kind:"shared-equipment",
            documentUuid:plan.documentUuid,
            itemName:plan.itemName,
            removedFromVehicleUuid:other.uuid,
            removedFromVehicleName:other.name
          });
        }
      }
    }
  }

  // Invariant: reconciliation never replays, deletes, or rewrites applying/applied collision contacts.
  if(JSON.stringify(state.collisionContacts??[])!==contactsBefore) {
    throw new Error("Active occupancy reconciliation must not mutate or replay recorded collision contacts.");
  }

  const after=analyzeParticipantConflicts({participants:resolvedParticipants,state,occupantsOf,equipmentIdsOf,actors});
  const revisionAfter=computeReconciliationRevision({state,participants:resolvedParticipants,actors});
  const parts=[
    ...appliedChanges.map(change=>change.kind==="double-occupancy"
      ?`${change.personName} retained aboard ${change.retainedVehicleName}`
      :`removed shared equipment ${change.itemName} from ${change.removedFromVehicleName}`),
    ...after.reservationNotes,
    ...preview.adjudicationEffects.map(effect=>effect.note)
  ];
  return {
    confirmed:true,
    applied:appliedChanges.length>0,
    revisionBefore:preview.revision,
    revisionAfter,
    appliedChanges,
    preservedReservations,
    dependentRecords:preview.plans.flatMap(plan=>plan.dependentRecords??[]),
    adjudicationEffects:preview.adjudicationEffects,
    remainingConflicts:after.conflicts,
    reservationNotes:after.reservationNotes,
    text:parts.length?`Occupancy reconciliation applied: ${parts.join("; ")}.`:"Occupancy reconciliation completed."
  };
}
