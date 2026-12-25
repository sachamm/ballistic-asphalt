// SPDX-License-Identifier: GPL-3.0-only
// Repairing a combustion engine's faults and its fuel tanks, and the engine's monthly upkeep (issue #28). Sources:
// Compendium, second edition (1990), p. 53 (the fault table's own repair jobs); Dueltrack (1986), p. 9 (the cooling
// and fuel faults, tank repair and upkeep, which the Compendium leaves out). Our readings are in
// docs/rules-sources.md. Pure rules.
import {choice,die,finite} from "./validation.mjs";
import {ENGINE_FAULTS,engineFaults,engineRuined} from "./gasoline.mjs";

export const DUELTRACK="dueltrack-1986";
export const DUELTRACK_REPAIR_SOURCE=Object.freeze({publication:DUELTRACK,page:9});
// Our names for the faults an engine can carry.
export const ENGINE_FAULT_NAMES=Object.freeze({wearHour:"Minor engine damage",wearTenMinutes:"Engine damage",wearTwoMinutes:"Serious engine damage",wearHalfMinute:"Extensive engine damage",transmission:"Transmission fault",cooling:"Cooling fault",oil:"Oil system fault",fuel:"Fuel system fault",breakdown:"Breakdown"});
// The two faults whose repair only Dueltrack gives (p. 9): a cooling fault caught in time is an Easy job at a tenth of
// the engine's price; a fuel fault is a Medium job at one die x 10% of it.
const DUELTRACK_FAULT_REPAIRS=Object.freeze({cooling:{repair:"easy",share:0.1},fuel:{repair:"medium",shareDie:0.1}});
const cents=value=>Math.round(value*100)/100;

// How a fault is repaired: {difficulty, garage, share, shareDie}. `share` is a fixed part of the engine's price,
// `shareDie` a part of it for each pip of one die. Throws, in plain words, for a fault with no repair.
export function faultRepair(key,{dueltrack=false}={}) {
  const fault=ENGINE_FAULTS[choice(key,Object.keys(ENGINE_FAULT_NAMES),"engine fault")];
  if(fault.repair==="replace")throw new RangeError("A breakdown cannot be repaired: the engine must be replaced.");
  if(fault.repair)return {difficulty:fault.repair,garage:Boolean(fault.garage),share:fault.repairShare??0,shareDie:0};
  const other=DUELTRACK_FAULT_REPAIRS[key];
  if(!other||!dueltrack)throw new RangeError(`The Compendium gives no repair for ${ENGINE_FAULT_NAMES[key].toLowerCase()}. Dueltrack (1986) does; the GM can allow it in the system settings, or clear the fault by hand.`);
  return {difficulty:other.repair,garage:false,share:other.share??0,shareDie:other.shareDie??0};
}
// The parts price of a fault's repair, and the most it can come to before its die is rolled.
export function faultRepairCost(spec,enginePrice,costDie=null) {
  finite(enginePrice,"Engine price",{min:0});
  const most=cents(enginePrice*(spec.share+spec.shareDie*6));
  if(!spec.shareDie)return {cost:most,most};
  return {cost:costDie===null?null:cents(enginePrice*(spec.share+spec.shareDie*die(costDie))),most};
}
// A fuel tank's repair (Dueltrack p. 9): an Easy job, a tenth of the empty tank's price for each point restored.
export const TANK_REPAIR=Object.freeze({difficulty:"easy",share:0.1});
export const tankRepairCost=tankPrice=>cents(finite(tankPrice,"Tank price",{min:0})*TANK_REPAIR.share);
// Engine upkeep each month (Dueltrack p. 9): $100 for a duelling vehicle, $500 for a racing one.
export const ENGINE_UPKEEP=Object.freeze({duelling:100,racing:500});
export function engineUpkeep({racing=false,months=1}={}) {
  finite(months,"Months",{min:1,max:120,integer:true});
  return ENGINE_UPKEEP[racing?"racing":"duelling"]*months;
}

// What the vehicle sheet offers for an installed engine: its faults with each one's repair in a few words, and the
// monthly upkeep when Dueltrack is allowed. Null without a combustion engine; unreadable faults give {error}.
export function engineCareView(engine,{enginePrice,racing=false,dueltrack=false}={}) {
  if(!engine)return null;
  try {
    const dead=engineRuined(engine)||(engine.system?.durability?.value??1)<=0;
    const faults=engineFaults(engine).map(fault=>{
      let repair;
      if(dead)return {value:fault.key,label:`${ENGINE_FAULT_NAMES[fault.key]} (engine ruined or destroyed: no repair)`};
      try{const spec=faultRepair(fault.key,{dueltrack}),{most}=faultRepairCost(spec,enginePrice);repair=`${JOB_NAMES[spec.difficulty]} job${spec.garage?", garage only":""}${most?`, ${spec.shareDie?"up to ":""}$${most}`:""}`;}
      catch(error){repair=error.message;}
      return {value:fault.key,label:`${ENGINE_FAULT_NAMES[fault.key]} (${repair})`};
    });
    return {id:engine.id??engine._id,faults,upkeep:dueltrack?engineUpkeep({racing}):null};
  } catch(error) {
    return {error:"This engine's saved faults cannot be read; the GM must review it."};
  }
}
const JOB_NAMES=Object.freeze({trivial:"Trivial",easy:"Easy",medium:"Medium",hard:"Hard",veryHard:"Very Hard"});
