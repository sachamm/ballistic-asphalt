// SPDX-License-Identifier: GPL-3.0-only
// Who may change a vehicle's seats (spec §4.2, #965). A seat names a Driver, so changing one needs edit access to the
// vehicle and to every Driver seated, displaced or removed. The commands use seatRefusal; VehicleData's pre-save checks
// apply the same rule to a player's direct update, import or new copy. The system's own writes run on the GM's client.
const SYSTEM_ID="ballistic-asphalt";
export const SEATS_LOCKED="Assign crew between encounters.";
export const SEAT_REQUIRES_OWNER=name=>`Requires edit access to ${name} to change their seat.`;
export const SEATS_CLEARED_ON_CREATE="Seats naming Drivers you can't edit were left empty on the new vehicle.";
export const SEATS_KEPT_ON_IMPORT="Imported data keeps this vehicle's existing seats.";

const plain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value));
const named=(value,name)=>Boolean(value)&&typeof value==="object"&&!plain(value)&&value.constructor?.name===name;
const rows=crew=>(Array.isArray(crew)?crew:crew&&typeof crew==="object"?Object.values(crew):[]).filter(member=>member?.actorId).map(member=>`${member.actorId}:${member.role??"driver"}`);
export const seatsOf=system=>({crew:rows(system?.crew),passengerId:system?.sidecar?.passengerId||""});

// The seats a save would leave. Foundry hands _preUpdate an expanded change; operators may stand at any level.
function seatsAfter(current,changes,wholeSystem) {
  let {crew,passengerId}=current,system=changes?.system,whole=wholeSystem;
  if(named(system,"ForcedDeletion"))return {crew:[],passengerId:""};
  if(named(system,"ForcedReplacement")){system=system.value;whole=true;}
  if(!plain(system))return current;
  if(whole)[crew,passengerId]=[[],""];
  if(Object.hasOwn(system,"crew"))crew=named(system.crew,"ForcedDeletion")?[]:rows(named(system.crew,"ForcedReplacement")?system.crew.value:system.crew);
  if(Object.hasOwn(system,"sidecar")) {
    let sidecar=system.sidecar;
    if(named(sidecar,"ForcedDeletion"))passengerId="";
    else {
      if(named(sidecar,"ForcedReplacement")){sidecar=sidecar.value;passengerId="";}
      if(plain(sidecar)&&Object.hasOwn(sidecar,"passengerId"))passengerId=typeof sidecar.passengerId==="string"?sidecar.passengerId:"";
    }
  }
  return {crew,passengerId};
}
// Drivers whose place differs between two seat plans, a seat listed twice counting twice.
export function affected(before,after) {
  const list=seats=>[...seats.crew,...(seats.passengerId?[`${seats.passengerId}:sidecarPassenger`]:[])];
  const [a,b]=[list(before),list(after)];
  const count=(seats,row)=>seats.filter(other=>other===row).length;
  return [...new Set([...a,...b].filter(row=>count(a,row)!==count(b,row)).map(row=>row.slice(0,row.lastIndexOf(":"))))];
}
// "" when `user` may move from one seat plan to the other. A seat naming a deleted Driver may always be cleared.
export function seatRefusal(before,after,user,{actors=globalThis.game?.actors}={}) {
  if(user?.isGM)return "";
  for(const id of affected(before,after)) {
    const person=actors?.get?.(id);
    if(person?person.testUserPermission(user,"OWNER"):!after.crew.some(row=>row.startsWith(`${id}:`))&&after.passengerId!==id)continue;
    return person?SEAT_REQUIRES_OWNER(person.name):"Choose a Driver record that exists.";
  }
  return "";
}
function readEncounter() {
  try{return globalThis.game?.settings?.get?.(SYSTEM_ID,"encounter")??null;}catch{return null;}
}
export function checkSeatSave(vehicle,changes,options,user,{actors,encounter=readEncounter()}={}) {
  if(user?.isGM||!changes)return true;
  const before=seatsOf(vehicle._source?.system??vehicle.system),whole=options?.recursive===false&&changes.system!==undefined;
  const after=seatsAfter(before,changes,whole);
  if(!affected(before,after).length)return true;
  const locked=encounter?.active===true&&encounter.participants?.includes(vehicle.uuid);
  const refusal=locked?SEATS_LOCKED:seatRefusal(before,after,user,{actors:actors??globalThis.game?.actors});
  if(!refusal)return true;
  // Import Data replaces the whole record: the rest of it is still wanted, so only the seats stay as they are.
  const system=named(changes.system,"ForcedReplacement")?changes.system.value:changes.system;
  if(whole&&plain(system)) {
    const stored=vehicle._source?.system??vehicle.system;
    system.crew=(stored.crew??[]).map(member=>({...member.toObject?.()??member}));
    if(after.passengerId!==before.passengerId)system.sidecar={...(plain(system.sidecar)?system.sidecar:{}),passengerId:before.passengerId};
    globalThis.ui?.notifications?.info?.(SEATS_KEPT_ON_IMPORT);
    return true;
  }
  globalThis.ui?.notifications?.warn?.(refusal);
  return false;
}
// A player's new vehicle (import, duplicate, Actor.create) keeps only seats of Drivers they can edit.
export function sanitizeCreatedSeats(vehicle,user,{actors=globalThis.game?.actors}={}) {
  if(user?.isGM)return false;
  const system=vehicle._source?.system??vehicle.system,seats=seatsOf(system);
  const mine=id=>Boolean(actors?.get?.(id)?.testUserPermission(user,"OWNER"));
  const foreign=seats.crew.some(row=>!mine(row.slice(0,row.lastIndexOf(":")))),rider=seats.passengerId&&!mine(seats.passengerId);
  if(!foreign&&!rider)return false;
  vehicle.updateSource({...(foreign?{"system.crew":(system.crew??[]).filter(member=>mine(member?.actorId))}:{}),...(rider?{"system.sidecar.passengerId":""}:{})});
  globalThis.ui?.notifications?.info?.(SEATS_CLEARED_ON_CREATE);
  return true;
}
