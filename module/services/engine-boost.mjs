// SPDX-License-Identifier: GPL-3.0-only
// Turbo lag and the boost bottle in play (issue #28; Compendium 1990 pp. 52-53). Opening a bottle is a firing
// action: the fault table is rolled first, the vehicle is read again, the firing action is recorded with a read-back,
// and the bottle, the gallon of fuel, the fault and the boost record are one update of the vehicle. If that update
// does not land, the firing action is given back.
import {NITROUS,breakingDown,engineFaults,engineRuined,gasEngineOf,transmissionLoss,transmissionTurns} from "../rules/gasoline.mjs";
import {usableTanks,drawFuel} from "../rules/fuel-supply.mjs";
import {boostPhase,boostRefusal,boostSlowing,boostTurnsLeft,boostedLimits,directionLimit,fullAcceleration,fullBottles,turboSpooled} from "../rules/engine-boost.mjs";
import {engineRunning,rollEngineFault} from "./gasoline.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {CAPACITOR,surgeLimits} from "../rules/capacitor.mjs";
import {installedWorking} from "../rules/equipment.mjs";
import {isOversizedBody,oversizedAcceleration} from "../rules/oversized.mjs";
import {capacitorEndTurn,surgeCount} from "./capacitor.mjs";
import {stealthOn,stealthLimits} from "../rules/stealth.mjs";
import {OVERDRIVE,TRANSMISSION,overdriveEngaged,overdriveFitted,overdriveLimits,transmissionFitted,transmissionLimit} from "../rules/overdrive.mjs";

const at=state=>({encounter:state.id,turn:state.turn});
const modsOf=engine=>Array.isArray(engine?.system.gas?.mods)?engine.system.gas.mods:[];

// The acceleration and top speed this turn's speed change may use, with what raised them. An electric vehicle, or
// an engine that has stopped for good, keeps its own figures.
export function speedLimits(actor,state,{overdrive=overdriveWorking(actor,state),quiet=stealthOn(actor,state),topSpeed=actor.system.topSpeed}={}) {
  const limits=engineLimits(actor,state,topSpeed);
  // Overdrive trades acceleration for top speed while it is engaged (Compendium 1990 p. 90).
  if(overdrive) {
    Object.assign(limits,overdriveLimits(limits));limits.notes.push(`overdrive +${OVERDRIVE.topSpeed} mph top speed`);
  }
  if(quiet) {
    Object.assign(limits,stealthLimits(limits));
    limits.notes.push("stealth halves acceleration and top speed");
  }
  return limits;
}
function truckTurboWorking(actor) {
  const engine=gasEngineOf(actor.items.contents);
  return Boolean(engine)&&engine.system.durability.value>0&&!engineRuined(engine)&&modsOf(engine).includes("truckTurbo");
}
const overdriveWorking=(actor,state)=>overdriveEngaged(actor.system.turnState?.overdrive,state.id)&&overdriveFitted(actor.items.contents);
// The same without overdrive: what the vehicle falls back to when overdrive is switched off. `topSpeed` stands in
// for the vehicle's own top speed when an update in progress is about to change it.
export const ownLimits=(actor,state,topSpeed)=>speedLimits(actor,state,{overdrive:false,topSpeed});
function engineLimits(actor,state,topSpeed) {
  // A heavy-duty transmission holds the vehicle's own acceleration to a truck's (Compendium 1990 p. 89). What a
  // turbocharger or a boost bottle adds in play comes on top of that.
  let acceleration=actor.system.acceleration;const notes=[];
  // A bus gains 2.5 mph a turn until it reaches 25 mph, and 5 mph a turn from there (Compendium 1990 p. 61).
  // A working truck engine with the truck turbocharger steps up at 10 mph and at 40 mph.
  // A transmission fault (p. 53) takes its loss off the step the bus has reached, not off the standing-start figure
  // the record keeps: a bus on a 10 mph step with one turn's fault still gains 5.
  if(isOversizedBody(actor.system.design.body)) {
    const step=oversizedAcceleration(Math.abs(actor.system.speed),{turbo:truckTurboWorking(actor)}),busEngine=gasEngineOf(actor.items.contents),turns=busEngine?transmissionTurns(engineFaults(busEngine)):0;
    if(turns)acceleration=transmissionLoss({acceleration:step,topSpeed:0,turns}).acceleration;
    else if(acceleration>0)acceleration=step;
  }
  if(transmissionFitted(actor.items.contents)) {
    const geared=transmissionLimit(acceleration,actor.system.speed);
    if(geared<acceleration){acceleration=geared;notes.push(`heavy-duty transmission, ${geared} mph a turn below ${TRANSMISSION.slowBelow} mph`);}
  }
  const engine=gasEngineOf(actor.items.contents);
  if(!engine) {
    // An electric vehicle with a capacitor's surge running (p. 51).
    // A plant that has stopped working takes no surge.
    const count=installedWorking(actor.items.contents,"plant")?surgeCount(actor,state):0;
    if(count)return {...surgeLimits({acceleration,topSpeed},count),notes:[...notes,`acceleration capacitor${count===1?"":"s"} +${CAPACITOR.acceleration*count} mph acceleration, +${CAPACITOR.topSpeed*count} mph top speed`],engine:null};
  }
  if(!engine||engine.system.durability.value<=0||engineRuined(engine))return {acceleration,topSpeed,notes,engine:null};
  const boosted=boostedLimits({acceleration,topSpeed,speed:actor.system.speed,mods:modsOf(engine),
    spooled:turboSpooled(actor.system.turnState?.turbo,at(state)),boosting:boostPhase(actor.system.turnState?.boost,at(state))==="active"});
  return {...boosted,notes:[...notes,...boosted.notes],engine};
}
// The turbo record a speed change leaves, for the update that saves the new speed: a turn at full acceleration
// spools a plain turbocharger for the next one. Nothing for other vehicles.
export function turboUpdate(limits,{speed,target},state) {
  if(!limits.engine||!modsOf(limits.engine).includes("turbo"))return {};
  return fullAcceleration({speed,target,acceleration:limits.acceleration,topSpeed:limits.topSpeed})?{"system.turnState.turbo":at(state)}:{};
}
// The cap after a temporary surge or boost expires, including any continuing stealth or overdrive.
function unboostedTopSpeed(actor,state,update) {
  const topSpeed=(update["system.topSpeed"]??actor.system.topSpeed)+(overdriveWorking(actor,state)?OVERDRIVE.topSpeed:0);
  return stealthOn(actor,state)?topSpeed/2:topSpeed;
}
export const surgeEndTurn=(actor,state,update)=>capacitorEndTurn(actor,state,update,unboostedTopSpeed(actor,state,update));
// The end of the turn: once the boost is over, a vehicle above its own top speed loses 10 mph, and the record is
// cleared when it is back under. `update` is the end-of-turn update; returns report lines.
export function boostEndTurn(actor,state,update) {
  const record=actor.system.turnState?.boost;
  if(record===undefined||record===null)return [];
  // The boost covers this turn while it is active; the slowing starts at the end of its last turn.
  const phase=boostPhase(record,{encounter:state.id,turn:state.turn+1});
  if(phase==="active")return [];
  // Overdrive still engaged keeps its 20 mph above the vehicle's own top speed (p. 90).
  const topSpeed=unboostedTopSpeed(actor,state,update),slowed=phase==="over"?boostSlowing({speed:actor.system.speed,topSpeed}):null;
  if(slowed===null){update["system.turnState.boost"]=null;return [];}
  // Another slowing already in this update (coasting, a fault) is not added to: the greater one applies.
  const planned=update["system.speed"]??actor.system.speed,final=Math.abs(planned)<=Math.abs(slowed)?planned:slowed,limit=directionLimit(actor.system.speed,topSpeed);
  // Back at or under its top speed: the boost is finished with.
  if(Math.abs(final)<=limit)update["system.turnState.boost"]=null;
  if(final===planned)return [];
  update["system.speed"]=slowed;
  return [`${actor.name}: the boost is over; it slows to ${Math.abs(slowed)} mph, toward its top speed of ${limit} mph${actor.system.speed<0?" in reverse":""} (no braking hazard)`];
}

// Opening a boost bottle (p. 53). `deps`: crewActor, barredPassenger, turnKey, roll, rejectionText from the dispatcher.
export async function openBoostBottle(actor,payload,state,{crewActor,barredPassenger,turnKey,roll,rejectionText}) {
  if(actor.type!=="vehicle")throw new Error("Open a boost bottle from its vehicle.");
  if(actor.system.destroyed)throw new Error("Resolve escape from the destroyed vehicle first.");
  const person=crewActor(actor,payload.person,"driver");
  if(!person)throw new Error("Choose a crew member to open the bottle.");
  if(barredPassenger(actor.system,person.id))throw new Error("Passengers cannot use vehicle controls.");
  if(person.system.lastFired===turnKey(state))throw new Error("This crew member has already used this turn's firing action.");
  const read=()=>{
    const items=actor.items.contents,engine=gasEngineOf(items),bottles=fullBottles(items),tanks=usableTanks(items);
    const fuel=tanks.reduce((sum,tank)=>sum+tank.fuel,0),faults=engine?engineFaults(engine):[];
    return {engine,bottle:bottles[0]??null,tanks,faults,refusal:engine?boostRefusal({bottles:bottles.length,phase:boostPhase(actor.system.turnState?.boost,at(state)),fuel,running:engineRunning(actor,engine)}):"This vehicle has no combustion engine.",
      facts:JSON.stringify([engine?.id??null,bottles.map(bottle=>bottle.id),tanks,faults,actor.system.turnState?.boost??null,actor.system.burning===true,actor.system.destroyed===true,person.system.lastFired??null])};
  };
  const first=read();
  if(first.refusal)throw new Error(first.refusal);
  // Roll first: the fault table at -3, with its follow-up dice.
  const rolled=await rollEngineFault(roll,first.faults,NITROUS.faultModifier,`${actor.name}: boost bottle opened`);
  const now=read();
  if(now.refusal||now.facts!==first.facts)throw new Error(`${actor.name}: its engine, fuel or bottles changed while the bottle's fault roll was made; nothing was applied.`);
  const key=turnKey(state),prior=person.system.lastFired??null;
  const fired=await confirmedWrite(()=>person.update({"system.lastFired":key}),()=>person.system.lastFired===key);
  if(!fired.saved)throw Object.assign(new Error(`The firing action was not recorded${fired.error?` (${rejectionText(fired.error)})`:""}; the bottle stays closed.`),{publicMessage:"The firing action was not recorded; the bottle stays closed. The GM has the reason."});
  const record={encounter:state.id,opened:state.turn},fuel=drawFuel(now.tanks,NITROUS.fuel);
  const items=[{_id:now.bottle.id,system:{gas:{spent:true}}},...fuel.map(change=>({_id:change.id,system:{gas:{fuel:change.fuel}}})),...(rolled.added?[{_id:now.engine.id,system:{gas:{faults:rolled.faults}}}]:[])];
  const opened=await confirmedWrite(()=>actor.update({"system.turnState.boost":record,...(rolled.fire?{"system.burning":true}:{}),items}),()=>actor.items.get(now.bottle.id)?.system.gas?.spent===true&&actor.system.turnState?.boost?.opened===state.turn&&actor.system.turnState.boost.encounter===state.id);
  if(!opened.saved) {
    const back=await confirmedWrite(()=>person.update({"system.lastFired":prior}),()=>(person.system.lastFired??null)===prior);
    throw Object.assign(new Error(`${actor.name}: opening the bottle was not saved${opened.error?` (${rejectionText(opened.error)})`:""}; nothing changed${back.saved?" and the firing action is still available":", but the firing action may still show as used"}.`),{publicMessage:`${actor.name}: opening the bottle was not saved; nothing changed. The GM has the reason.`});
  }
  const quiet=stealthOn(actor,state);
  const limits=quiet?speedLimits(actor,state):boostedLimits({acceleration:actor.system.acceleration,topSpeed:actor.system.topSpeed,boosting:true});
  // A breakdown just rolled, or an engine with no acceleration left, gets only the top speed.
  const stuck=breakingDown(rolled.faults)?" The engine is breaking down and cannot accelerate.":actor.system.acceleration>0?"":" The engine has no acceleration left to add to.";
  return `${actor.name}: ${person.name} opens a boost bottle (firing action). For ${boostTurnsLeft(record,{turn:state.turn})} turns, this one included: ${quiet?NITROUS.acceleration/2:NITROUS.acceleration} mph more acceleration and a top speed of ${limits.topSpeed} mph. ${NITROUS.fuel} gallon of fuel used. ${rolled.report}.${stuck}`;
}
