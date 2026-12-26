// SPDX-License-Identifier: GPL-3.0-only
// Between encounters on a combustion engine (issue #28; Compendium 1990 pp. 52 and 83): fuel burned on a trip, a
// paid refuel and a paid beam battery recharge. performService has checked the requester. The tanks, the service
// record and the payment are one update of the vehicle, read back before anything is reported.
import {finite} from "../rules/validation.mjs";
import {gasEngineOf,engineStalled,engineRuined} from "../rules/gasoline.mjs";
import {shapedMileage} from "../rules/body-options.mjs";
import {engineMileage,tripFuel,fuelRange,usableTanks,drawFuel,refuel,batteryRecharge,workingBatteries} from "../rules/fuel-supply.mjs";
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

export async function fuelService(actor,payload) {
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
  if(engine.system.durability.value<=0||engineRuined(engine))throw new Error("This vehicle has no working engine.");
  if(engineStalled(engine))throw new Error("The engine has stopped and will not start until it is repaired.");
  const speed=finite(payload.speed,"Speed"),miles=finite(payload.miles,"Miles"),{topSpeed}=actor.system,mpg=shapedMileage(engineMileage(engine),Boolean(actor.system.design.streamlined));
  const used=tripFuel({mpg,topSpeed,speed,miles}),fuel=held();
  if(used.gallons>fuel)throw new Error(`This trip needs ${gallonsText(used.gallons)} and ${fuel} are left: about ${fuelRange({fuel,mpg,topSpeed,speed})} miles at ${speed} mph.`);
  const changes=drawFuel(tanks,used.gallons),minutes=Math.round(miles/speed*60),trip=`${miles} miles at ${speed} mph, ${gallonsText(used.gallons)} at ${used.mpg} mpg`;
  // Travel isn't service time, so only the log line has its minutes.
  service.log.push({operation:"trip",target:trip,cost:0,minutes,success:true});
  await applyFundsTransaction(actor,{delta:0,kind:"service-trip",label:trip},{"system.service":service,items:tankPatches(actor,changes)});
  if(!tanksSaved(actor,changes))throw new Error(`${actor.name}: the trip was not confirmed saved; check its fuel before trying again.`);
  return `${actor.name}: drove ${trip}; ${held()} of ${capacity} gallons left, ${minutes} minutes.`;
}
