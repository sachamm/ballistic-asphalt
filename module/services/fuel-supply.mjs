// SPDX-License-Identifier: GPL-3.0-only
// Between encounters on a combustion engine (issue #28; Compendium 1990 pp. 52 and 83): fuel burned on a trip, a
// paid refuel and a paid beam battery recharge. performService has checked the requester. The tanks, the service
// record and the payment are one update of the vehicle, read back before anything is reported.
import {windShellClosed} from "../rules/wind-shell.mjs";
import {finite} from "../rules/validation.mjs";
import {gasEngineOf,engineStalled,engineRuined,engineFaults,quietRunningTime,breakingDown} from "../rules/gasoline.mjs";
import {plantDrowned} from "../rules/drowning.mjs";
import {hasTurbo,rollFaultSecond} from "./gasoline.mjs";
import {shapedMileage} from "../rules/body-options.mjs";
import {engineMileage,tripFuel,tripFaultOutcome,fuelRange,usableTanks,drawFuel,refuel,batteryRecharge,workingBatteries} from "../rules/fuel-supply.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {DUELTRACK_REPAIR_SOURCE,engineUpkeep} from "../rules/engine-repair.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {isRacingBody} from "../rules/vehicles.mjs";
import {worldPublications} from "./publications.mjs";
import {BOOST_REFILL,boostBottleItem,bottleSpent} from "../rules/engine-boost.mjs";

const gallonsText=value=>`${value} gallon${value===1?"":"s"}`;
// Whether every changed tank reads back at its planned fuel.
const tanksSaved=(actor,changes)=>changes.every(change=>actor.items.get(change.id)?.system.gas?.fuel===change.fuel);
const tankPatches=(actor,changes)=>changes.map(change=>itemPatch(actor.items.get(change.id),{"system.gas.fuel":change.fuel}));

// A trip records running time even when the ignition was off in the last encounter.
// Stop at the first second the vehicle cannot continue at the requested speed.
async function runTrip(actor,engine,{miles,speed,roll}) {
  let faults=engineFaults(engine);
  if(breakingDown(faults))throw new Error("The engine is breaking down and cannot start a trip.");
  const checks=[],update={},fields={};
  const duration=miles*3600/speed;
  if(!faults.length)return {miles,checks,update,fields,seconds:duration};
  const carry=finite(engine.system.gas.tripFraction??0,"Partial engine second",{min:0,max:1-Number.EPSILON});
  const total=duration+carry,whole=Math.floor(total+1e-9);
  const turbo=hasTurbo(engine),{topSpeed,acceleration,burning}=actor.system;
  let elapsed=0,turns=0,steps=0,stop="";
  while(elapsed<whole) {
    const quiet=quietRunningTime(faults,whole-elapsed);
    elapsed+=quiet.seconds;
    faults=quiet.faults;
    if(elapsed===whole)break;
    // Bound the amount of work a single command can ask of the GM client at very low speeds.
    if(++steps>4096)throw new Error("Too many engine checks for one trip. Record shorter trips.");
    elapsed++;
    const when=`At ${Number((elapsed-carry).toFixed(6))}s`;
    const {next,events,fire,stopped,used,reports}=await rollFaultSecond(faults,{roll,running:true,speed,turbo,burning,vehicle:actor.name,why:when+" engine recheck"});
    faults=next;
    checks.push(...reports);
    for(const die of used)checks.push(`${when} ${die.name==="fire"?"fire":die.name.slice(6)+" seizure"} check 1d6 ${die.total}`);
    if(events.transmission)turns++;
    const outcome=tripFaultOutcome({events,fire,stopped},{acceleration,topSpeed,speed,turns});
    stop=outcome.stop;
    if(outcome.performance) {
      update["system.topSpeed"]=outcome.performance.topSpeed;
      update["system.acceleration"]=outcome.performance.acceleration;
    }
    if(fire) {
      update["system.burning"]=true;
      if(stopped||events.stalled)checks.push(when+" the vehicle caught fire.");
    }
    if(stopped) {
      fields["system.gas.ruined"]=true;
      fields["system.durability.value"]=0;
    } else if(events.stalled) {
      fields["system.gas.stalled"]=true;
    }
    if(stopped||events.stalled)update["system.ignition.running"]=false;
    if(stop){checks.push(`${when} trip ended because ${stop}.`);break;}
  }
  fields["system.gas.faults"]=faults;
  fields["system.gas.tripFraction"]=stop?0:Math.max(0,total-whole);
  const seconds=stop?Math.min(duration,elapsed-carry):duration;
  return {miles:seconds<duration?seconds*speed/3600:miles,seconds,checks,update,fields};
}

export async function fuelService(actor,payload,roll) {
  assertSupportedRecord(actor);
  const items=actor.items.contents,engine=gasEngineOf(items);
  if(!engine)throw new Error("This vehicle has no combustion engine.");
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];
  if(payload.operation==="recharge") {
    const batteries=workingBatteries(items),{value,max}=actor.system.power;
    if(!batteries||!(max>0))throw new Error("This vehicle has no working laser battery.");
    if(value>=max)throw new Error("The laser battery is fully charged.");
    const {cost,minutes}=batteryRecharge(batteries),units=max-value;
    service.minutes=(service.minutes??0)+minutes;
    service.log.push({operation:"recharge",target:`laser battery, ${units} power units`,cost,minutes,success:true});
    await applyFundsTransaction(actor,{delta:-cost,kind:"service-recharge",label:`laser battery, ${units} power units`,insufficient:`A laser battery recharge requires $${cost} from the vehicle's service funds.`},{"system.service":service,"system.power.value":max,"system.powerCredit":0});
    if(actor.system.power.value!==max)throw new Error(`${actor.name}: the recharge was not confirmed saved; check its charge and funds before trying again.`);
    return `${actor.name}: recharged the laser battery (${units} power units) for $${cost} in ${minutes} minutes.`;
  }
  if(payload.operation==="upkeep") {
    // Dueltrack (1986) p. 9: a month's oil changes, tuning and small parts. Its publication must be allowed.
    requireAllowedSource("Engine upkeep",DUELTRACK_REPAIR_SOURCE,worldPublications());
    const months=payload.months===undefined||payload.months===null||payload.months===""?1:finite(Number(payload.months),"Months",{min:1,max:120,integer:true});
    const racing=isRacingBody(actor.system.design.body),cost=engineUpkeep({racing,months}),label=`engine upkeep, ${months} month${months===1?"":"s"}`;
    service.log.push({operation:"upkeep",target:label,months,cost,minutes:0,success:true});
    const result=await applyFundsTransaction(actor,{delta:-cost,kind:"service-upkeep",label,insufficient:`${months===1?"A month":`${months} months`} of engine upkeep requires $${cost} from the vehicle's service funds.`},{"system.service":service});
    if(result?.cancelled||actor.system.service?.log?.length!==service.log.length||actor.system.service.log.at(-1)?.operation!=="upkeep")throw new Error(`${actor.name}: the upkeep was not confirmed saved; check its funds before trying again.`);
    return `${actor.name}: paid $${cost} for ${label} (${racing?"racing":"duelling"} vehicle, $${cost/months} a month).`;
  }
  if(payload.operation==="refillBoost") {
    // Dueltrack (1986) p. 7: a used boost bottle is refilled for $200. Its publication must be allowed.
    requireAllowedSource("A boost bottle refill",BOOST_REFILL.source,worldPublications());
    const spent=items.filter(item=>boostBottleItem(item)&&item.system.location!=="cargo"&&!item.system.onSidecar&&item.system.durability.value>0&&bottleSpent(item));
    if(!spent.length)throw new Error("This vehicle has no used boost bottle to refill.");
    const bottles=spent.length===1?"1 boost bottle":spent.length+" boost bottles",cost=BOOST_REFILL.cost*spent.length,label="refill of "+bottles;
    service.log.push({operation:"refillBoost",target:label,cost,minutes:0,success:true});
    const result=await applyFundsTransaction(actor,{delta:-cost,kind:"service-refillBoost",label,insufficient:"Refilling "+bottles+" requires $"+cost+" from the vehicle's service funds."},{"system.service":service,items:spent.map(item=>itemPatch(item,{"system.gas.spent":false}))});
    if(result?.cancelled||spent.some(item=>bottleSpent(actor.items.get(item.id))))throw new Error(actor.name+": the refill was not confirmed saved; check its bottles and funds before trying again.");
    return actor.name+": refilled "+bottles+" for $"+cost+".";
  }
  const tanks=usableTanks(items);
  if(!tanks.length)throw new Error("This vehicle has no usable fuel tank.");
  const capacity=tanks.reduce((sum,tank)=>sum+tank.gallons,0),held=()=>Math.round(usableTanks(actor.items.contents).reduce((sum,tank)=>sum+tank.fuel,0)*100)/100;
  if(payload.operation==="refuel") {
    const asked=payload.gallons===undefined||payload.gallons===null||payload.gallons===""?null:finite(Number(payload.gallons),"Gallons");
    const {changes,gallons,cost}=refuel(tanks,asked),label=gallonsText(gallons);
    service.log.push({operation:"refuel",target:label,cost,minutes:0,success:true});
    await applyFundsTransaction(actor,{delta:-cost,kind:"service-refuel",label,insufficient:`${label} of fuel require $${cost} from the vehicle's service funds.`},{"system.service":service,items:tankPatches(actor,changes)});
    if(!tanksSaved(actor,changes))throw new Error(`${actor.name}: the refuel was not confirmed saved; check its tanks and funds before trying again.`);
    return `${actor.name}: bought ${label} of fuel for $${cost}; ${held()} of ${capacity} gallons aboard.`;
  }
  if(engine.system.durability.value<=0||engineRuined(engine)||plantDrowned(engine))throw new Error("This vehicle has no working engine.");
  if(engineStalled(engine))throw new Error("The engine has stopped and will not start until it is repaired.");
  const speed=finite(payload.speed,"Speed"),miles=finite(payload.miles,"Miles"),{topSpeed}=actor.system,mpg=shapedMileage(shapedMileage(engineMileage(engine),Boolean(actor.system.design.streamlined)),windShellClosed(actor.system.design));
  const used=tripFuel({mpg,topSpeed,speed,miles}),fuel=held();
  if(used.gallons>fuel)throw new Error(`This trip needs ${gallonsText(used.gallons)} and ${fuel} are left: about ${fuelRange({fuel,mpg,topSpeed,speed})} miles at ${speed} mph.`);
  const facts=()=>{
    const current=gasEngineOf(actor.items.contents);
    return JSON.stringify([current?.id,current?.system.gas,current?.system.durability,plantDrowned(current),
      usableTanks(actor.items.contents),actor.system.design.streamlined,windShellClosed(actor.system.design),actor.system.topSpeed,actor.system.acceleration,actor.system.burning,actor.system.service]);
  };
  const before=facts(),run=await runTrip(actor,engine,{miles,speed,roll});
  if(facts()!==before)throw new Error("The engine, tanks or service record changed during the trip checks. Nothing was applied.");
  const {gallons}=tripFuel({mpg,topSpeed,speed,miles:run.miles});
  const changes=drawFuel(tanks,gallons),minutes=Math.round(run.seconds/60),trip=`${run.miles} miles at ${speed} mph, ${gallonsText(gallons)} at ${used.mpg} mpg`;
  const patches=tankPatches(actor,changes),changed=Object.keys(run.fields).length>0;
  if(changed)patches.push(itemPatch(engine,run.fields));
  // Travel isn't service time, so only the log line has its minutes.
  service.log.push({operation:"trip",target:trip,cost:0,minutes,success:true,...(changed?{seconds:run.seconds,checks:run.checks}:{})});
  const result=await applyFundsTransaction(actor,{delta:0,kind:"service-trip",label:trip},{"system.service":service,items:patches,...run.update});
  const matches=(document,fields)=>Object.entries(fields).every(([path,value])=>
    JSON.stringify(path.split(".").reduce((obj,key)=>obj?.[key],document))===JSON.stringify(value));
  const log=actor.system.service?.log;
  if(result?.cancelled||!tanksSaved(actor,changes)||!matches(actor.items.get(engine.id),run.fields)||!matches(actor,run.update)||
    log?.length!==service.log.length||log.at(-1)?.target!==trip||(changed&&JSON.stringify(log.at(-1).checks)!==JSON.stringify(run.checks)))
    throw new Error(`${actor.name}: the trip was not confirmed saved. Check fuel, faults and service history before trying again.`);
  return [`${actor.name}: drove ${trip}; ${held()} of ${capacity} gallons left, ${minutes} minutes.`,...run.checks].join(" ");
}
