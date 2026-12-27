// SPDX-License-Identifier: GPL-3.0-only
// What a fight earns the people in it (Classic 2014 pp. 38-39, 41-43; issue #590): which vehicles count as beaten and by
// whom, the skill points, and the prestige. Everything here works from the facts of a finished fight; nothing is read
// from or written to a document. Our readings are in docs/rules-sources.md.
import {choice,finite} from "./validation.mjs";
import {CLASSIC_RULESET,isDeluxeRuleset} from "./ruleset.mjs";
import {DELUXE_WIN_PRESTIGE_BONUS,deluxeFamousFoePrestige} from "./deluxe/combat.mjs";

export const FIGHT_KINDS=Object.freeze({arena:"Arena event",road:"Road fight"});
export const OUT_REASONS=Object.freeze({destroyed:"destroyed",surrendered:"surrendered",abandoned:"abandoned by its crew",helpless:"can neither move nor fire"});
// Being killed lowers prestige by the manner of death (p. 43). The GM may name another than the ordinary one.
export const DEATHS=Object.freeze({heroic:{label:"Heroic death",prestige:-1},ordinary:{label:"Ordinary combat death",prestige:-2},mundane:{label:"Mundane death",prestige:-3},cowardly:{label:"Cowardly death",prestige:-5}});
// General points the page suggests for things only the table can judge (p. 39): the smallest and largest award of each.
export const JUDGED_AWARDS=Object.freeze({
  bravery:{label:"Conspicuous bravery",min:2,max:2},rescue:{label:"Putting yourself in danger to help an ally",min:2,max:2},
  tactic:{label:"Using an unusual tactic",min:1,max:1},ambush:{label:"Escaping an ambush alive",min:1,max:1},
  mission:{label:"Completing a mission or adventure",min:5,max:15}
});
export const TABLE_PRESTIGE_MAX=3;
export const ACE_KILLS=5,DOUBLE_ACE_KILLS=10;
const VEHICLE_KILL_ON_FOOT=5;

// Why a vehicle counts as beaten, or null while it does not (p. 38). One that can still move, or still fire, is not
// beaten until it gives up. One that got away is not beaten, whatever its damage, unless it gave up first.
export function vehicleOut({destroyed=false,surrendered=false,escaped=false,crewed=true,aboard=1,canMove=true,canFire=true}={}) {
  if(surrendered)return "surrendered";
  if(escaped)return null;
  if(destroyed)return "destroyed";
  if(crewed&&aboard===0)return "abandoned";
  return !canMove&&!canFire?"helpless":null;
}

// A road fight counts for prestige when a TV crew saw it: 2 chances in 6, or what the GM sets for the place (p. 42).
export const WITNESS_CHANCE=2;
export function witnessed({kind,die=null,chance=WITNESS_CHANCE}) {
  choice(kind,Object.keys(FIGHT_KINDS),"kind of fight");
  if(kind==="arena")return true;
  finite(chance,"Chance of a TV crew",{min:0,max:6,integer:true});
  return finite(die,"TV crew roll",{min:1,max:6,integer:true})<=chance;
}

// Prestige milestones passed by these confirmed kills (p. 42).
export function aceMilestones(before,gained) {
  finite(before,"Earlier confirmed kills",{min:0,integer:true});finite(gained,"Confirmed kills",{min:0,integer:true});
  const passed=mark=>before<mark&&before+gained>=mark;
  return [...(passed(ACE_KILLS)?[{key:"ace",label:"Became an ace",amount:5}]:[]),...(passed(DOUBLE_ACE_KILLS)?[{key:"doubleAce",label:"Became a double ace",amount:10}]:[])];
}
const occupantPrestige=value=>value>20?2:value>=15?1:0;

/**
 * The facts of a finished fight:
 *   kind      "arena" or "road"
 *   counts    whether it counts for prestige (see witnessed)
 *   vehicles  [{id,name,side,crew:[person id],driver:{person,skill}|null,gunners:[person id],out:null|{reason,by,aboard:[person id]},
 *             left,working,salvageable,aboard:[person id]}]
 *             out.by: null or {vehicle,person,skill,hand,driver:{person,skill}|null,crew:[person id]}, the attack credited
 *             with it as it stood when made; vehicle is null for someone on foot.
 *             left: it got away. working: it can still both move and fire. crew: everyone who was in it during the fight.
 *             aboard: those in it at the end, the whole crew when not given. out.aboard: those in it when the credited
 *             attack struck, the ones in it at the end when not given.
 *   people    [{id,name,side,prestige,kills,hurt,dead,death,ride,onFoot,footAttack,out,left,quit}]
 *             ride: the vehicle they came in, or none; it gives them its side when they have none of their own.
 *             kills: earlier confirmed kills. onFoot: went into combat on foot, never in a vehicle of this fight.
 *             footAttack: attacked with a hand weapon outside a vehicle. out: null or {by}, killed or knocked out while
 *             on foot. quit: left a vehicle that could still both move and fire. hurt: came out with fewer damage points.
 *   attacks   [{from:id,to:id}] between vehicles and people on foot, hits and misses alike
 * An empty `side` is a side of its own.
 */
export function fightAwards({kind,counts=kind==="arena",vehicles=[],people=[],attacks=[],ruleset=CLASSIC_RULESET}) {
  choice(kind,Object.keys(FIGHT_KINDS),"kind of fight");
  const deluxe=isDeluxeRuleset(ruleset);
  const vehicle=new Map(vehicles.map(entry=>[entry.id,entry])),person=new Map(people.map(entry=>[entry.id,entry]));
  const unit=id=>vehicle.get(id)??person.get(id);
  // Someone with no side of their own is on the side of the vehicle they came in, also after getting out.
  const rides=new Map(people.filter(entry=>vehicle.has(entry.ride)).map(entry=>[entry.id,vehicle.get(entry.ride)]));
  for(const entry of vehicles)for(const id of entry.crew)if(!rides.has(id))rides.set(id,entry);
  const sideOf=entry=>{if(!entry)return undefined;const ride=vehicle.has(entry.id)?null:rides.get(entry.id);return entry.side||ride?.side||ride?.id||entry.id;};
  const foes=(a,b)=>Boolean(a&&b)&&sideOf(a)!==sideOf(b);
  // Combat is an exchange of fire with foes: whoever attacked one or was attacked by one was in it.
  const fought=new Set();
  for(const {from,to} of attacks)if(foes(unit(from),unit(to))){fought.add(from);fought.add(to);}
  const inCombat=id=>fought.has(id);
  // The credited attack, when it came from a foe.
  const credit=out=>{const by=out?.by;if(!by)return null;return by.vehicle?vehicle.get(by.vehicle):person.get(by.person);};
  const kills=vehicles.filter(entry=>entry.out&&foes(credit(entry.out),entry)).map(entry=>({target:entry,by:entry.out.by}));
  const downed=people.filter(entry=>entry.out&&foes(credit(entry.out),entry)&&!entry.out.by.vehicle).map(entry=>({target:entry,by:entry.out.by}));

  const results=new Map(people.map(entry=>[entry.id,{id:entry.id,name:entry.name,winner:false,kills:0,lines:[]}]));
  const add=(id,type,amount,key,label,skill)=>{const row=results.get(id);if(row&&amount)row.lines.push({type,amount,key,label,...(skill?{skill}:{})});};
  const point=(id,skill,amount,key,label)=>{if(skill&&!person.get(id)?.dead)add(id,"specific",amount,key,label,skill);};
  const general=(id,amount,key,label)=>{if(!person.get(id)?.dead)add(id,"general",amount,key,label);};
  const prestige=(id,amount,key,label)=>{if(counts)add(id,"prestige",amount,key,label);};

  // Who took part, and with what.
  const taking=new Map();
  for(const entry of vehicles)if(inCombat(entry.id))for(const id of entry.crew)if(person.has(id)&&!taking.has(id))taking.set(id,entry);
  for(const entry of people)if(!taking.has(entry.id)&&inCombat(entry.id))taking.set(entry.id,null);

  // Who got away: on their own, or in a vehicle that did. Someone who had got out of it before is still in the fight.
  const aboard=entry=>new Set(entry.aboard??entry.crew),gone=new Set(people.filter(entry=>entry.left).map(entry=>entry.id));
  for(const entry of vehicles)if(entry.left)for(const id of aboard(entry))gone.add(id);

  // Whoever is in a vehicle of this fight stands or falls with it, even after fighting on foot before.
  const riding=new Set(vehicles.filter(entry=>inCombat(entry.id)).flatMap(entry=>[...aboard(entry)]));

  // The sides, and which of them still has someone in the fight. A side wins when it is the only one left standing.
  const standing=new Set(),units=new Map();
  for(const entry of [...vehicles,...people]) {
    if(!inCombat(entry.id))continue;
    // Someone who got out of a vehicle that was in combat is not another opponent when the odds are counted.
    const own=person.has(entry.id)&&Boolean(taking.get(entry.id));
    if(!own)units.set(sideOf(entry),(units.get(sideOf(entry))??0)+1);
    if(!entry.out&&!entry.left&&!riding.has(entry.id)&&!entry.dead)standing.add(sideOf(entry));
  }
  const winner=units.size>1&&standing.size===1?[...standing][0]:null;
  const outnumbered=winner!==null&&[...units].filter(([side])=>side!==winner).reduce((sum,[,count])=>sum+count,0)>units.get(winner);

  const winPrestige=deluxe?DELUXE_WIN_PRESTIGE_BONUS:2;
  for(const id of taking.keys()) {
    const entry=person.get(id),row=results.get(id);
    row.winner=winner!==null&&!entry.dead&&!gone.has(id)&&sideOf(entry)===winner;
    prestige(id,1,"combat","Entered combat");
    if(row.winner&&winPrestige)prestige(id,winPrestige,"win","Won the event");
    if(entry.footAttack)prestige(id,1,"footAttack","Attacked with hand weapons outside a vehicle");
    if(entry.quit)prestige(id,-1,"quit","Left a vehicle that could still move and fire");
    if(entry.dead){const death=DEATHS[choice(entry.death??"ordinary",Object.keys(DEATHS),"manner of death")];prestige(id,death.prestige,"death",death.label);}
    // General points: an arena event pays its winner or its survivor, a road fight its winner.
    if(kind==="arena")general(id,row.winner?3:1,row.winner?"arenaWin":"arenaSurvive",row.winner?"Won an arena event":"Survived an arena event");
    else if(row.winner)general(id,outnumbered?2:1,outnumbered?"roadWinOutnumbered":"roadWin",outnumbered?"Won a highway duel while outnumbered":"Won a highway duel");
    if(entry.onFoot)general(id,1,"onFoot","Entered combat on foot");
    // Compendium p. 40: each combat entered with a bow is good for 1 point toward Archery.
    if(entry.bowCombat)point(id,"archery",1,"bowCombat","Entered combat with a bow");
  }
  for(const entry of vehicles) {
    if(!inCombat(entry.id))continue;
    if(entry.driver)point(entry.driver.person,entry.driver.skill,1,"drove","Drove a vehicle in combat and survived");
    for(const id of new Set(entry.gunners??[]))point(id,"gunnery",1,"gunner","Entered combat in control of a weapon");
    // Each vehicle beaten is a loss for all who were its crew, whichever other one they were in.
    for(const id of new Set(entry.crew))if(person.has(id)&&!person.get(id).dead) {
      if(entry.out)prestige(id,person.get(id).hurt?-2:-1,"lostVehicle",person.get(id).hurt?"Vehicle beaten; survived with injury":"Vehicle beaten; survived unhurt");
      else if(kind==="arena"&&entry.left&&entry.working&&aboard(entry).has(id))prestige(id,-1,"leftArena","Left the arena in a vehicle that could still move and fire");
    }
  }
  for(const {target,by} of kills) {
    const riders=by.vehicle?[...new Set(by.crew??[])].filter(id=>person.has(id)):[by.person];
    const highest=Math.max(0,...[...(target.out.aboard??aboard(target))].map(id=>person.get(id)?.prestige??0));
    const extra=deluxe?deluxeFamousFoePrestige(highest):occupantPrestige(highest);
    // Hand weapons fired from a vehicle earn no skill points (p. 38); the kill is still the vehicle's.
    if(!by.vehicle)point(by.person,by.skill,VEHICLE_KILL_ON_FOOT,"footKill",`Beat ${target.name} on foot`);
    else if(!by.hand) {
      if(by.driver)point(by.driver.person,by.driver.skill,1,"driverKill",`Drove the vehicle that beat ${target.name}`);
      if(by.skill==="gunnery"&&by.person)point(by.person,"gunnery",1,"gunnerKill",`Shot that beat ${target.name}`);
    }
    for(const id of riders) {
      results.get(id).kills+=counts?1:0;
      prestige(id,2,"kill",`Beat ${target.name}`);
      if(extra)prestige(id,extra,"famousFoe",`${target.name} carried someone with prestige ${highest>20?"over 20":deluxe?"over 15":"15 to 20"}`);
      if(target.salvageable)general(id,1,"salvage",`Knocked out ${target.name} so it can be salvaged`);
    }
  }
  for(const {target,by} of downed)point(by.person,by.skill,1,"downed",`Downed ${target.name} on foot`);
  for(const [id,row] of results)for(const {key,label,amount} of aceMilestones(person.get(id).kills??0,row.kills))prestige(id,amount,key,label);
  return {winner,outnumbered,people:[...results.values()].filter(row=>taking.has(row.id)||row.lines.length)};
}

// The balances a list of award lines comes to: {prestige, general, specific:{skill: points}}.
export function awardTotals(lines) {
  const totals={prestige:0,general:0,specific:{}};
  for(const {type,amount,skill} of lines) {
    finite(amount,"Award",{integer:true});
    if(type==="specific"&&!(typeof skill==="string"&&skill))throw new Error("A skill award needs its skill.");
    if(type==="specific")totals.specific[skill]=(totals.specific[skill]??0)+amount;
    else totals[choice(type,["prestige","general"],"award type")]+=amount;
  }
  return totals;
}
