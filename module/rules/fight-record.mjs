// SPDX-License-Identifier: GPL-3.0-only
// The running record of a fight (issue #590): who fought whom, who was aboard, and whose attack struck a vehicle or a
// person last before they were out of it. The service reads the documents into plain views; this module keeps the
// record and turns it into the facts fight-awards.mjs works from. Records are lists with a `key`, never objects keyed by
// UUID, because a dot in a key starts a nested object when Foundry saves.
import {vehicleOut} from "./fight-awards.mjs";

export const newFight=id=>({v:1,id,vehicles:[],people:[],attacks:[],origins:[]});

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const union=(list,more)=>[...new Set([...list,...more])];
const find=(list,key)=>list.find(entry=>entry.key===key);

// Which queued hits are new and which have left the queue, comparing two saves of it. Hits are settled from the head, so
// the first `settled` of them are gone; the rest are matched, equal hits in order. While nothing settles, a hit whose
// record was only filled in while it waited is still the same hit. slots: for each hit now, its place before, or null.
export function queueChange(before=[],after=[],settled=0) {
  const gone=before.slice(0,settled).map((_,index)=>index),old=before.map((hit,index)=>({hit,index,text:JSON.stringify(hit)})).slice(settled);
  const slots=after.map(hit=>{const text=JSON.stringify(hit),at=old.findIndex(entry=>entry.text===text);return at<0?null:old.splice(at,1)[0].index;});
  if(!settled)after.forEach((hit,index)=>{if(slots[index]!==null)return;const at=old.findIndex(entry=>entry.hit?.actorUuid===hit?.actorUuid);if(at>=0)slots[index]=old.splice(at,1)[0].index;});
  return {slots,gone};
}

/**
 * Brings a fight's record up to date. Nothing is changed in place.
 *   vehicles  views {id,name,side,aboard:[id],driver:{person,skill}|null,mobile,armed,able,destroyed,burning}
 *             mobile, armed: the machine can move, can fire. able: an occupant or connected remote operator can work it.
 *             selfArmed: a weapon that needs nobody can fire.
 *   people    views {id,name,side,foot,awake,dead,health,prestige,kills}
 *   attacks   [{by,target}] made since the last record, hits and misses alike
 *   struck    [{by,target}] hits that have been applied, oldest first; by is null when nobody made the attack
 * `by` is {vehicle,person,skill,hand}: vehicle null for someone on foot, person null for a weapon that fires itself.
 */
export function updateFight(fight,{vehicles=[],people=[],attacks=[],struck=[],turn=0}) {
  const next=structuredClone(fight);
  for(const view of people) {
    let entry=find(next.people,view.id);
    if(!entry)next.people.push(entry={key:view.id,start:view.health,foot:view.foot,ride:null,footAttack:false,bowCombat:false,foe:null,out:null,quit:false});
    Object.assign(entry,{name:view.name,side:view.side||entry.side||"",health:view.health,dead:view.dead,prestige:view.prestige,kills:view.kills});
  }
  for(const view of vehicles) {
    let entry=find(next.vehicles,view.id);
    if(!entry)next.vehicles.push(entry={key:view.id,side:"",crew:[],aboard:[],driver:null,gunners:[],foe:null,out:null});
    // Sides can come in later, when a counter of the other side joins. One whose counter is gone keeps the side it had.
    entry.side=view.side||entry.side;
    // Someone who gets out of a vehicle that can still both move and fire has left it, until they are back.
    for(const id of entry.aboard)if(!view.aboard.includes(id)&&view.mobile&&view.armed&&!view.destroyed){const person=find(next.people,id);if(person&&!person.dead)person.quit=true;}
    for(const id of view.aboard){const person=find(next.people,id);if(person){person.quit=false;person.foot=false;person.ride??=entry.key;person.side=entry.side;}}
    Object.assign(entry,{name:view.name,crew:union(entry.crew,view.aboard),aboard:view.aboard,driver:view.driver??entry.driver,working:Boolean(view.mobile&&view.armed&&view.able&&!view.destroyed),wreck:view.destroyed||view.burning});
  }
  const unit=id=>find(next.vehicles,id)??find(next.people,id),source=by=>by?by.vehicle||by.person:null;
  // As in fightAwards(): with no side of their own, someone is on the side of the vehicle they came in.
  const sideOf=id=>{const entry=unit(id);if(!entry)return undefined;const ride=entry.ride?find(next.vehicles,entry.ride):null;return entry.side||ride?.side||ride?.key||entry.key;};
  const foes=(a,b)=>Boolean(unit(a)&&unit(b))&&sideOf(a)!==sideOf(b);
  // Whoever attacks someone aboard attacks the vehicle they are in: losing its crew can beat it.
  const rideOf=id=>next.vehicles.find(entry=>entry.aboard.includes(id))?.key??id;
  for(const {by,target:aimed} of [...attacks,...struck]) {
    const from=source(by),target=rideOf(aimed);if(!from||!foes(from,target))continue;
    const key=`${from}|${target}`;if(!find(next.attacks,key))next.attacks.push({key,from,to:target});
    if(by.vehicle&&by.person&&by.skill==="gunnery"&&!by.hand){const vehicle=find(next.vehicles,by.vehicle);if(vehicle)vehicle.gunners=union(vehicle.gunners,[by.person]);}
    if(!by.vehicle&&by.hand)unit(by.person).footAttack=true;
    if(by.person&&by.skill==="archery"){const archer=find(next.people,by.person);if(archer)archer.bowCombat=true;}
  }
  for(const {by,target:aimed} of struck)for(const target of new Set([aimed,rideOf(aimed)])){const from=source(by);if(from&&foes(from,target))unit(target).foe={vehicle:by.vehicle??null,person:by.person??null,skill:by.skill??null,hand:by.hand===true,...(find(next.vehicles,target)?{aboard:[...unit(target).aboard]}:{})};}
  // Whoever is out is credited once, to the last foe that struck them, for as long as they stay out.
  const credited=foe=>{if(!foe)return null;const {aboard:_aboard,...by}=foe,vehicle=foe.vehicle&&find(next.vehicles,foe.vehicle);return {...by,driver:vehicle?.driver??null,crew:vehicle?[...(vehicle.aboard.length?vehicle.aboard:vehicle.crew)]:[]};};
  for(const view of vehicles) {
    const entry=find(next.vehicles,view.id),reason=vehicleOut({destroyed:view.destroyed,crewed:entry.crew.length>0,aboard:view.aboard.length,canMove:view.mobile&&view.able,canFire:view.armed&&view.able||view.selfArmed===true});
    entry.out=reason?entry.out?{...entry.out,reason}:{reason,turn,by:credited(entry.foe),aboard:entry.foe?.aboard??[...entry.aboard]}:null;
  }
  for(const view of people) {
    const entry=find(next.people,view.id);
    // Only someone on foot is out on their own; aboard, it is the vehicle that is beaten.
    entry.out=view.foot&&!view.awake?entry.out??{turn,by:credited(entry.foe)}:null;
  }
  return same(next,fight)?fight:next;
}

// Whether the fight had an exchange between foes at all: one without has nothing to award.
export const foughtAtAll=fight=>(fight?.attacks?.length??0)>0;

/** A finished fight's facts, in the form fightAwards() takes, with what is still the GM's to correct at its usual
 * value. `details` are kept with them: the scene's name, the kind of fight and the TV crew roll. */
export function fightFacts(fight,details={}) {
  const ridden=new Set(fight.vehicles.flatMap(entry=>entry.crew));
  return {
    id:fight.id,...details,
    vehicles:fight.vehicles.map(entry=>({id:entry.key,name:entry.name,side:entry.side,crew:[...entry.crew],aboard:[...entry.aboard],driver:entry.driver,gunners:[...entry.gunners],out:entry.out?{reason:entry.out.reason,by:entry.out.by,aboard:entry.out.aboard}:null,left:false,working:entry.working,salvageable:Boolean(entry.out)&&!entry.wreck,foe:entry.foe})),
    people:fight.people.map(entry=>({id:entry.key,name:entry.name,side:entry.side,prestige:entry.prestige,kills:entry.kills,hurt:entry.health<entry.start,dead:entry.dead,death:"ordinary",ride:entry.ride,onFoot:entry.foot&&!ridden.has(entry.key),footAttack:entry.footAttack,bowCombat:Boolean(entry.bowCombat),out:entry.out?{by:entry.out.by}:null,left:false,quit:entry.quit,foot:entry.foot,foe:entry.foe})),
    attacks:fight.attacks.map(({from,to})=>({from,to}))
  };
}

// Confirmed kills recorded so far, read from a character's own campaign log.
export const confirmedKills=system=>(system.campaign?.log??[]).reduce((sum,entry)=>sum+(Number.isInteger(entry?.confirmedKills)?entry.confirmedKills:0),0);
