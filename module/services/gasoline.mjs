// SPDX-License-Identifier: GPL-3.0-only
// Combustion engines and fuel tanks in play (issue #28, step 2; Compendium 1990 pp. 32, 52). The damage that strikes
// an engine or tank records the hit on the item in the same write. At each phase end the recorded hits and any tank
// left at 0 DP are settled: the dice are rolled first, the vehicle is read again, and one update applies everything
// and clears the recorded hits, so a retried phase end never settles a hit twice. Fire is checked at the end of the
// turn, inside the existing end-of-turn step.
import {ENGINE_HIT_FIRE_MODIFIER,TANK_BREACH_FIRE_MODIFIER,engineFireChance,fuelTankItem,gasEngineItem,gasEngineOf,gasExplosionChance,gasExtinguisherChance,recordedHits,settleTank,tankFireChance,tankState} from "../rules/gasoline.mjs";

const plain=value=>Boolean(value)&&typeof value==="object"&&!Array.isArray(value);
const gallons=value=>Math.round(value*100)/100;
const bodyTanks=actor=>actor.items.contents.filter(item=>fuelTankItem(item)&&item.system.location!=="cargo"&&!item.system.onSidecar);
// Damage from beams, flame weapons, incendiary rounds or burning oil raises the fire chances by one (p. 32).
export const hotHit=hit=>Boolean(hit?.laser||hit?.flamethrower||hit?.fireModifier>0);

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
    const engineHits=engine?current(engine):[],engineStale=engine?stale(engine):false;
    return {engine,engineHits,engineStale,tanks,facts:JSON.stringify([engine?.id??null,engine?recordedHits(engine):[],tanks.map(tank=>[tank.item.id,tank.state,recordedHits(tank.item)]),actor.system.turnState?.gasFire??null,actor.system.turnState?.fireEffects??[]])};
  };
  const first=read();
  const due=first.tanks.filter(tank=>tank.hits.length||tank.stale||settleTank(tank.state,1)!==null);
  if(!first.engineHits.length&&!first.engineStale&&!due.length)return [];
  // Read before any die is rolled, so an unreadable record stops with nothing rolled.
  fireRecord(actor,state);
  // Roll first: one leak die for each tank breached for the first time.
  const leaks=new Map();
  for(const tank of due)if(tank.state.dp===0&&!tank.state.breached)leaks.set(tank.item.id,(await roll("1d6")).total);
  // Then read again: nothing it settles may have changed while the dice were rolled.
  const now=read();
  if(now.facts!==first.facts)throw new Error(`${actor.name}: its engine or a fuel tank changed while its damage was being settled; nothing was applied. Advance again to retry.`);
  const record=fireRecord(actor,state),effects=[],items=[],reports=[];
  if(now.engineHits.length||now.engineStale) {
    for(const hit of now.engineHits){record.engine.damage+=hit.amount;record.engine.hot||=hit.hot;effects.push({modifier:ENGINE_HIT_FIRE_MODIFIER,expires:state.turn});}
    items.push({_id:now.engine.id,system:{gas:{hits:[]}}});
    if(now.engineHits.length)reports.push(`${actor.name}: ${now.engine.name} hit (${now.engineHits.map(hit=>hit.amount).join(", ")} damage); fire modifier +${ENGINE_HIT_FIRE_MODIFIER} this turn for each hit`);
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
  const saved=await actor.update({"system.turnState.gasFire":record,...(effects.length?{"system.turnState.fireEffects":[...(actor.system.turnState?.fireEffects??[]),...effects]}:{}),items});
  if(saved===undefined)throw new Error(`${actor.name}: settling its engine and fuel tank damage was cancelled before it saved (a hook or the server refused the update); nothing of it was applied. Advance again to retry.`);
  return reports;
}

// The end-of-turn fire inputs a combustion engine changes (p. 32): its own fire checks, a weaker suppressant and
// the explosion chance. Rolls one die for each check unless the vehicle already burns. `update` receives the spent
// fire record, to be saved with the end-of-turn update.
export async function gasEndTurn(actor,state,{roll,extinguisher,volatileWeapons,update}) {
  const engine=gasEngineOf(actor.items.contents),record=fireRecord(actor,state),reports=[];
  const checks=[...record.chances];
  if(engine) {
    const chance=engineFireChance({damageThisTurn:record.engine.damage,dp:engine.system.durability.max,hot:record.engine.hot});
    if(chance)checks.unshift({chance,cause:`${engine.name} took ${record.engine.damage} damage this turn`});
  }
  let ignited=false;
  if(!actor.system.burning)for(const check of checks) {
    const die=(await roll("1d6")).total,fire=die<=check.chance;ignited||=fire;
    reports.push(`${actor.name}: ${check.cause}; fire check 1d6 ${die} against ${check.chance}: ${fire?"fire":"no fire"}`);
  }
  if(record.engine.damage||record.chances.length)update["system.turnState.gasFire"]={encounter:state.id,turn:state.turn,engine:{damage:0,hot:false},chances:[]};
  return {ignited,reports,extinguisher:engine?gasExtinguisherChance(extinguisher):extinguisher,explosive:Boolean(engine)||volatileWeapons,explosionChance:engine?gasExplosionChance(volatileWeapons):1};
}
