// SPDX-License-Identifier: GPL-3.0-only
// Combustion engines and fuel tanks in play (issue #28, step 2; Compendium 1990 pp. 32, 52). The damage that strikes
// an engine or tank records the hit on the item in the same write. At each phase end the recorded hits and any tank
// left at 0 DP are settled: the dice are rolled first, the vehicle is read again, and one update applies everything
// and clears the recorded hits, so a retried phase end never settles a hit twice. Fire is checked at the end of the
// turn, inside the existing end-of-turn step.
import {ENGINE_FAULTS,ENGINE_HIT_FIRE_MODIFIER,TANK_BREACH_FIRE_MODIFIER,addEngineFault,engineFault,engineFaultModifier,engineFaults,engineFireChance,engineRuined,engineStalled,faultsSecond,fuelAvailable,fuelTankItem,gasEngineItem,gasEngineOf,gasExplosionChance,gasExtinguisherChance,needsStopDie,recordedHits,settleTank,tankFireChance,tankState,transmissionLoss,transmissionTurns} from "../rules/gasoline.mjs";
import {plantDrowned} from "../rules/drowning.mjs";

const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const gallons=value=>Math.round(value*100)/100;
const bodyTanks=actor=>actor.items.contents.filter(item=>fuelTankItem(item)&&item.system.location!=="cargo"&&!item.system.onSidecar);
// Damage from beams, flame weapons, incendiary rounds, burning oil or fire bombs raises the fire chances by one (p. 32).
export const hotHit=hit=>Boolean(hit?.laser||hit?.flamethrower||hit?.fireModifier>0||hit?.engineTankFireModifier>0);

// The extra item paths that record a hit on a combustion engine or fuel tank, by item id, for the write that
// applies its damage. `changes`: [{id, loss}] of that write. Outside an encounter nothing is recorded: there is no
// phase end to settle it, and a tank left at 0 DP is settled by its state alone.
export function gasHitPaths(actor,changes,hit,state) {
  const paths=new Map();
  if(!state?.active||!state.id)return paths;
  for(const {id,loss} of changes) {
    const item=actor.items.get(id);
    if(!(loss>0)||!item||!(gasEngineItem(item)||fuelTankItem(item))||item.system.location==="cargo"||item.system.onSidecar)continue;
    paths.set(id,{"system.gas.hits":[...recordedHits(item),{amount:loss,hot:hotHit(hit),encounter:state.id}]});
  }
  return paths;
}

// What each fault does, in our words, for the report.
const FAULT_TEXT={smoke:"smoke from the engine bay, no other effect",wearHour:"minor damage; it is checked again after each hour the engine runs",wearTenMinutes:"damage; it is checked again after every ten minutes the engine runs",wearTwoMinutes:"serious damage; it is checked again after every two minutes the engine runs",wearHalfMinute:"extensive damage; it is checked again after every 30 seconds the engine runs",grinding:"grinding, nothing worse",
  transmission:"transmission hit: 5 mph less acceleration and 10 mph less top speed each turn",cooling:"cooling failure: after 10 seconds the engine may seize each second it runs",oil:"oil system failure: after 3 seconds the engine may seize each second it runs",fuel:"fuel system failure: the engine will stop by itself, with a fire check each turn until it does",breakdown:"breakdown: it slows 15 mph a turn to 20 mph, then the engine dies for good 5 seconds later",breakdownFire:"breakdown and fire: it slows 15 mph a turn to 20 mph, then the engine dies for good 5 seconds later, and the vehicle is burning"};
export const hasTurbo=engine=>Array.isArray(engine.system.gas?.mods)&&engine.system.gas.mods.some(mod=>["turbo","variableTurbo","turboSupercharger","truckTurbo"].includes(mod));
// One roll on the fault table with its follow-up dice (a grinding result's second roll, a fuel fault's stopping
// die), all rolled here before anything is applied. `faults`: the engine's faults so far, this batch included.
export const rollEngineFault=(roll,faults,modifier,why)=>rollFault(roll,faults,modifier,why);
async function rollFault(roll,faults,modifier,why) {
  const total=(await roll("2d6")).total;let result=engineFault(total,{modifier}),reroll=null,stopDie=null;
  if(result.needsReroll){reroll=(await roll("2d6")).total;result=engineFault(total,{modifier,reroll});}
  if(needsStopDie(faults,result.key))stopDie=(await roll("1d6")).total;
  const added=addEngineFault(faults,result.key,{stopDie});
  const dice=`2d6 ${total}${modifier?` ${modifier>0?"+":"-"} ${Math.abs(modifier)} = ${total+modifier}`:""}${reroll===null?"":`, grinding; second roll 2d6 ${reroll}`}`;
  return {...added,key:result.key,report:`${why}: fault table ${dice}: ${FAULT_TEXT[result.key]}${stopDie===null?"":`; it stops in ${stopDie+ENGINE_FAULTS.fuel.stopsAfter.plus} seconds`}${added.added||["smoke","grinding"].includes(result.key)?"":added.fire?" (the breakdown was already running; the fire is new)":" (already running; no change)"}`};
}
// The acceleration and top speed a transmission fault leaves of the design's figures.
export function faultedPerformance(actor,stats) {
  const engine=gasEngineOf(actor.items.contents),turns=engine?transmissionTurns(engineFaults(engine)):0;
  return turns?transmissionLoss({acceleration:stats.acceleration,topSpeed:stats.topSpeed,turns}):{acceleration:stats.acceleration,topSpeed:stats.topSpeed};
}

// This turn's fire record on the vehicle: the engine's damage so far and the chances already earned.
function fireRecord(actor,state) {
  const saved=actor.system.turnState?.gasFire,turn=state.turn,encounter=state.id,unreadable=()=>new Error(`${actor.name}: its saved fuel fire record cannot be read; nothing was applied. The GM reviews the vehicle's turn state.`);
  if(saved===undefined||saved===null)return {encounter,turn,engine:{damage:0,hot:false},chances:[]};
  if(!plain(saved)||!Number.isSafeInteger(saved.turn)||typeof saved.encounter!=="string")throw unreadable();
  // Another turn's or another encounter's record is spent.
  if(saved.turn!==turn||saved.encounter!==encounter)return {encounter,turn,engine:{damage:0,hot:false},chances:[]};
  const engine=plain(saved.engine)&&Number.isSafeInteger(saved.engine.damage)&&saved.engine.damage>=0&&typeof saved.engine.hot==="boolean"?saved.engine:null;
  const chances=Array.isArray(saved.chances)&&saved.chances.every(entry=>plain(entry)&&Number.isSafeInteger(entry.chance)&&entry.chance>=1&&entry.chance<=6&&typeof entry.cause==="string")?saved.chances:null;
  if(!engine||!chances)throw unreadable();
  return {encounter,turn,engine:{damage:engine.damage,hot:engine.hot},chances:chances.map(({chance,cause})=>({chance,cause}))};
}


// Settles recorded engine and tank hits and breached tanks at a phase end. Returns report lines.
export async function settleGasoline(actor,state,{roll}) {
  if(actor?.type!=="vehicle"||actor.system.destroyed)return [];
  const read=()=>{
    // Hits recorded in another encounter are dropped unsettled when the record is cleared.
    const current=item=>recordedHits(item).filter(hit=>hit.encounter===state.id),stale=item=>recordedHits(item).length>current(item).length;
    const engine=gasEngineOf(actor.items.contents),tanks=bodyTanks(actor).map(item=>({item,state:tankState(item),hits:current(item),stale:stale(item)}));
    const engineHits=engine?current(engine):[],engineStale=engine?stale(engine):false,faults=engine?engineFaults(engine):[];
    // A dead or ruined engine takes no fault roll: it has already stopped for good.
    const alive=Boolean(engine)&&engine.system.durability.value>0&&!engineRuined(engine);
    return {engine,engineHits,engineStale,faults,alive,tanks,facts:JSON.stringify([engine?.id??null,engine?recordedHits(engine):[],faults,alive,tanks.map(tank=>[tank.item.id,tank.state,recordedHits(tank.item)]),actor.system.turnState?.gasFire??null,actor.system.turnState?.fireEffects??[]])};
  };
  const first=read();
  const due=first.tanks.filter(tank=>tank.hits.length||tank.stale||settleTank(tank.state,1)!==null);
  if(!first.engineHits.length&&!first.engineStale&&!due.length)return [];
  // Read before any die is rolled, so an unreadable record stops with nothing rolled.
  fireRecord(actor,state);
  // Roll first: one leak die for each tank breached for the first time, and the fault table for each engine hit.
  const leaks=new Map();
  for(const tank of due)if(tank.state.dp===0&&!tank.state.breached)leaks.set(tank.item.id,(await roll("1d6")).total);
  let faults=first.faults;const faultRolls=[];
  if(first.alive)for(const hit of first.engineHits){const rolled=await rollFault(roll,faults,engineFaultModifier(hit.amount),`${actor.name}: ${first.engine.name} took ${hit.amount} damage`);faults=rolled.faults;faultRolls.push(rolled);}
  // Then read again: nothing it settles may have changed while the dice were rolled.
  const now=read();
  if(now.facts!==first.facts)throw new Error(`${actor.name}: its engine or a fuel tank changed while its damage was being settled; nothing was applied. Advance again to retry.`);
  const record=fireRecord(actor,state),effects=[],items=[],reports=[];
  if(now.engineHits.length||now.engineStale) {
    for(const hit of now.engineHits){record.engine.damage+=hit.amount;record.engine.hot||=hit.hot;effects.push({modifier:ENGINE_HIT_FIRE_MODIFIER,expires:state.turn});}
    items.push({_id:now.engine.id,system:{gas:{hits:[],...(faultRolls.some(rolled=>rolled.added)?{faults}:{})}}});
    if(now.engineHits.length)reports.push(`${actor.name}: ${now.engine.name} hit (${now.engineHits.map(hit=>hit.amount).join(", ")} damage); fire modifier +${ENGINE_HIT_FIRE_MODIFIER} this turn for each hit`);
    reports.push(...faultRolls.map(rolled=>rolled.report));
  }
  for(const tank of now.tanks.filter(tank=>due.some(entry=>entry.item.id===tank.item.id))) {
    const change={_id:tank.item.id,system:{gas:{hits:[]}}},result=settleTank(tank.state,leaks.get(tank.item.id)??null);
    if(result) {
      change.system.durability={value:result.dp};Object.assign(change.system.gas,{fuel:gallons(result.fuel),breached:result.breached});
      if(result.newBreach) {
        const chance=tankFireChance(tank.state.type,{hot:tank.hits.at(-1)?.hot===true});
        effects.push({modifier:TANK_BREACH_FIRE_MODIFIER,expires:state.turn});record.chances.push({chance,cause:`${tank.item.name} breached`});
        reports.push(`${actor.name}: ${tank.item.name} breached; leak 1d6 ${leaks.get(tank.item.id)}: ${gallons(result.leaked)} of ${tank.state.gallons} gallons lost, ${gallons(result.fuel)} left; ${result.destroyed?"the tank is empty and finished":`it carries on with ${result.dp} DP`}; fire modifier +${TANK_BREACH_FIRE_MODIFIER} this turn and a ${chance} in 6 fire check at the end of the turn`);
      } else reports.push(`${actor.name}: ${tank.item.name} destroyed; its last ${gallons(result.leaked)} gallons are lost`);
    }
    items.push(change);
  }
  const saved=await actor.update({"system.turnState.gasFire":record,...(effects.length?{"system.turnState.fireEffects":[...(actor.system.turnState?.fireEffects??[]),...effects]}:{}),...(faultRolls.some(rolled=>rolled.fire)?{"system.burning":true}:{}),items});
  if(saved===undefined)throw new Error(`${actor.name}: settling its engine and fuel tank damage was cancelled before it saved (a hook or the server refused the update); nothing of it was applied. Advance again to retry.`);
  return reports;
}

// Whether the engine is turning: working, dry, switched on, fed and not stopped by a fault.
export const engineRunning=(actor,engine)=>engine.system.durability.value>0&&!plantDrowned(engine)&&actor.system.ignition?.running!==false&&!engineStalled(engine)&&!engineRuined(engine)&&fuelAvailable(actor.items.contents)>0;

// Resolve one second with the same dice and ordering in a trip and in an encounter.
export async function rollFaultSecond(faults,{roll,running,speed,turbo,burning,airborne=false,vehicle,why}) {
  const reports=[];
  // A first pass with dice that change nothing counts the dice the second needs; they are then rolled in that order.
  const asked=[];
  faultsSecond(faults,{running,speed,turbo,burning,airborne,dice:{seize:key=>{asked.push(`seize:${key}`);return 1;},fire:()=>{asked.push("fire");return 6;}}});
  const rolled=[];
  for(const name of asked)rolled.push({name,total:(await roll("1d6")).total});
  const used=[],take=name=>{const index=rolled.findIndex(entry=>entry.name===name);if(index<0)throw new Error(`${vehicle}: an engine fault asked for a die that was not rolled; nothing was applied.`);const [entry]=rolled.splice(index,1);used.push(entry);return entry.total;};
  const second=faultsSecond(faults,{running,speed,turbo,burning,airborne,dice:{seize:key=>take(`seize:${key}`),fire:()=>take("fire")}});
  let next=second.faults;const {events}=second;
  // Timed rechecks roll on the fault table at their own modifier, unless the engine has just stopped for good.
  const stopped=Boolean(events.seized)||events.engineDead;
  let fire=events.fire;
  if(!stopped)for(const recheck of events.rechecks){const again=await rollFault(roll,next,recheck.modifier,why);next=again.faults;fire||=again.fire;reports.push(again.report);}
  return {next,events,fire,stopped,used,reports};
}

// One turn of the engine's faults (p. 53), for the end-of-turn update. The dice are rolled here, before anything is
// applied; the engine's change is returned in `items` and the vehicle's fields are put in `update`.
async function faultsEndTurn(actor,engine,{roll,update,ignited=false,airborne=false}) {
  const faults=engineFaults(engine),reports=[],result={ignited:false,items:[],reports,speed:null,spills:[],spillsSaved:()=>true};
  // A destroyed or ruined engine's faults are over: nothing counts on.
  if(!faults.length||engine.system.durability.value<=0||engineRuined(engine))return result;
  // Everything read here before the dice, read again after them.
  const facts=()=>{const now=gasEngineOf(actor.items.contents);return now?.id!==engine.id?null:JSON.stringify([engineFaults(now),now.system.durability.value,engineStalled(now),engineRuined(now),plantDrowned(now),hasTurbo(now),fuelAvailable(actor.items.contents),actor.system.ignition?.running??null,actor.system.speed,actor.system.burning,actor.system.acceleration,actor.system.topSpeed]);};
  // A fire another check has just started this turn counts as burning: the fuel fault rolls no die of its own.
  const before=facts(),running=engineRunning(actor,engine),speed=Math.abs(actor.system.speed),turbo=hasTurbo(engine),burning=actor.system.burning===true||ignited;
  const {next,events,fire,stopped,used,reports:checks}=await rollFaultSecond(faults,{roll,running,speed,turbo,burning,airborne,vehicle:actor.name,why:`${actor.name}: ${engine.name} fault recheck`});
  reports.push(...checks);
  if(before===null||facts()!==before)throw new Error(`${actor.name}: its engine changed while its faults were being rolled; nothing was applied.`);
  for(const entry of used)reports.push(entry.name==="fire"?`${actor.name}: fuel system fault; fire check 1d6 ${entry.total} against ${events.fireCheck.chance}: ${events.fire?"fire; it leaves a 1/2 by 1 inch patch of burning fuel behind it":"no fire"}`:`${actor.name}: ${entry.name==="seize:oil"?"oil system":"cooling"} fault; seize check 1d6 ${entry.total}: ${events.seized===entry.name.slice(6)?"the engine seizes and is ruined":"it keeps running"}`);
  if(events.slick)reports.push(`${actor.name}: oil pressure is gone; it leaves an oil slick behind it`);
  // What the engine leaves on the road this turn (p. 53), laid once this turn's update is confirmed saved.
  if(events.slick)result.spills.push("oil");
  if(events.fire&&used.some(entry=>entry.name==="fire"))result.spills.push("burningOil");
  // A seizure outranks a fuel stall met the same second: the engine ends once.
  if(stopped)events.stalled=false;
  if(events.stalled)reports.push(`${actor.name}: the fuel system fault stops ${engine.name}; it will not restart until repaired`);
  if(events.engineDead)reports.push(`${actor.name}: ${engine.name} dies for good; it must be replaced`);
  const gas={faults:next};
  if(events.stalled)gas.stalled=true;
  if(stopped)gas.ruined=true;
  result.items.push({_id:engine.id,system:{gas,...(stopped?{durability:{value:0}}:{})}});
  if(events.stalled||stopped)update["system.ignition.running"]=false;
  if(events.transmission) {
    const acceleration=Math.max(0,actor.system.acceleration-ENGINE_FAULTS.transmission.accelerationLoss),topSpeed=Math.max(0,actor.system.topSpeed-ENGINE_FAULTS.transmission.topSpeedLoss);
    Object.assign(update,{"system.acceleration":acceleration,"system.topSpeed":topSpeed});
    reports.push(`${actor.name}: transmission fault; acceleration ${acceleration} mph, top speed ${topSpeed} mph`);
  }
  // The speed the faults allow at most: a breakdown's forced slowing, and a transmission's falling top speed.
  const caps=[...(events.breakdownSpeed===null||stopped?[]:[events.breakdownSpeed]),...(events.transmission?[update["system.topSpeed"]]:[])];
  if(caps.length)result.speed=planned=>Math.sign(planned)*Math.min(Math.abs(planned),...caps);
  if(events.breakdownSpeed!==null&&!stopped&&next.some(fault=>fault.key==="breakdown"))reports.push(`${actor.name}: ${engine.name} is breaking down; ${next.find(fault=>fault.key==="breakdown").last===null?`slowed to ${events.breakdownSpeed} mph`:`${events.breakdownSpeed<speed?`slowed to ${events.breakdownSpeed} mph; `:""}${next.find(fault=>fault.key==="breakdown").last} seconds left`}`);
  result.ignited=fire;
  // Whether the engine now holds this turn's faults: a spill is laid only then, so a refused update lays none.
  const planned=JSON.stringify(stopped?null:next);
  result.spillsSaved=()=>{const now=gasEngineOf(actor.items.contents);if(now?.id!==engine.id)return false;try{return stopped?engineRuined(now):JSON.stringify(engineFaults(now))===planned;}catch{return false;}};
  return result;
}

// The end-of-turn fire inputs a combustion engine changes (p. 32): its own fire checks, a weaker suppressant and
// the explosion chance. Rolls one die for each check unless the vehicle already burns. `update` receives the spent
// fire record and whatever the engine's faults change, to be saved with the end-of-turn update; `items` is the
// engine's own change for that update, and `speed` caps the speed it saves.
export async function gasEndTurn(actor,state,{roll,extinguisher,volatileWeapons,update,airborne=false,alight=false}) {
  const engine=gasEngineOf(actor.items.contents),record=fireRecord(actor,state),reports=[];
  // An unreadable fault record refuses before any die is rolled.
  if(engine)engineFaults(engine);
  const checks=[...record.chances];
  if(engine) {
    const chance=engineFireChance({damageThisTurn:record.engine.damage,dp:engine.system.durability.max,hot:record.engine.hot});
    if(chance)checks.unshift({chance,cause:`${engine.name} took ${record.engine.damage} damage this turn`});
  }
  // `alight`: another check has already lit the vehicle this turn, so no fire die is rolled here.
  let ignited=alight===true;
  if(!actor.system.burning&&!ignited)for(const check of checks) {
    const die=(await roll("1d6")).total,fire=die<=check.chance;ignited||=fire;
    reports.push(`${actor.name}: ${check.cause}; fire check 1d6 ${die} against ${check.chance}: ${fire?"fire":"no fire"}`);
  }
  if(record.engine.damage||record.chances.length)update["system.turnState.gasFire"]={encounter:state.id,turn:state.turn,engine:{damage:0,hot:false},chances:[]};
  const faults=engine?await faultsEndTurn(actor,engine,{roll,update,ignited,airborne}):{ignited:false,items:[],reports:[],speed:null,spills:[],spillsSaved:()=>true};
  return {ignited:ignited||faults.ignited,reports:[...reports,...faults.reports],items:faults.items,speed:faults.speed,spills:faults.spills,spillsSaved:faults.spillsSaved,extinguisher:engine?gasExtinguisherChance(extinguisher):extinguisher,explosive:Boolean(engine)||volatileWeapons,explosionChance:engine?gasExplosionChance(volatileWeapons):1};
}
