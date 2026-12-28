// SPDX-License-Identifier: GPL-3.0-only
import {electronicsDrain,drainPatch,reserveSaved,reservePower,workingReserves,reserveCharge,reserveItem} from "../rules/laser-reserve.mjs";
// Between encounters: charge used on a trip, and paid recharges (Classic p. 50). performService has checked the
// requester. The charge, the service record and the payment are one actor update.
import {finite} from "../rules/validation.mjs";
import {rechargeMinutes,rechargeCost,tripPower,powerRange,powerSupplyRefusal} from "../rules/power-supply.mjs";
import {SENSORS,sensorDrain,sensorTripPower} from "../rules/vehicle-sensors.mjs";
import {rechargeCapacitors} from "./capacitor.mjs";
import {builtCells,ownCapacity,builtHighOutput} from "../rules/plant-boosters.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {gasEngineOf,LASER_BATTERY} from "../rules/gasoline.mjs";
import {fuelService} from "./fuel-supply.mjs";
import {solarCharge} from "./solar-panel.mjs";
import {TRUCK_STOP_SOURCE,truckStopRechargeCost} from "../rules/truck-stop.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {isTruckBody} from "../rules/armor-locations.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {worldPublications} from "./publications.mjs";
import {worldRuleset} from "./ruleset.mjs";

export const POWER_OPERATIONS=Object.freeze(["recharge","trip","refuel","upkeep","refillBoost","rechargeCapacitor","rechargeReserve","solarCharge"]);
export async function powerService(actor,payload,roll) {
  assertSupportedRecord(actor);
  if(payload.operation==="rechargeReserve") {
    const item=workingReserves(actor.system,actor.items.contents).find(item=>item.id===payload.target&&reserveItem(item));
    if(!actor.system.initialized||!item)throw new Error("Choose a working installed electric laser battery.");
    const {powerUnits,rechargeCost:cost,rechargeSeconds}=LASER_BATTERY,minutes=rechargeSeconds/60;
    if(reserveCharge(item)>=powerUnits)throw new Error("This laser battery is fully charged.");
    const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
    service.minutes=(service.minutes??0)+minutes;
    (service.log??=[]).push({operation:"rechargeReserve",target:item.name,cost,minutes,success:true});
    const result=await applyFundsTransaction(actor,{delta:-cost,kind:"service-rechargeReserve",label:item.name,
      insufficient:"A laser battery recharge requires $"+cost+" from the vehicle's service funds."},
      {"system.service":service,items:[{_id:item.id,system:{power:{value:powerUnits}}}]});
    if(result?.cancelled||actor.items.get(item.id)?.system.power.value!==powerUnits)
      throw new Error("Laser battery recharge was not confirmed. Check its charge and the service funds.");
    return actor.name+": laser battery recharged for $"+cost+" in "+minutes+" minutes.";
  }
  // A surge capacitor is recharged on its own, whatever state the plant is in (Compendium 1990 p. 51).
  if(payload.operation==="rechargeCapacitor"){const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});service.log??=[];return rechargeCapacitors(actor,service);}
  // Solar panels charge whatever holds the vehicle's power units: a plant, or a combustion-engined vehicle's beam
  // batteries (Compendium 1990 p. 91).
  if(payload.operation==="solarCharge")return solarCharge(actor,payload);
  // A combustion engine burns fuel on a trip, buys fuel, and recharges only its beam battery (issue #28).
  if(gasEngineOf(actor.items.contents))return fuelService(actor,payload,roll);
  if(payload.operation==="refuel")throw new Error("Only a combustion-engined vehicle takes on fuel.");
  if(payload.operation==="upkeep")throw new Error("Only a combustion engine has monthly upkeep.");
  if(payload.operation==="refillBoost")throw new Error("Only a combustion engine uses a boost bottle.");
  const refusal=powerSupplyRefusal(actor.system,actor.items.contents);if(refusal)throw new Error(refusal);
  const {value,max}=actor.system.power,service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];
  // Extra power cells (Compendium 1990 p. 51): a dearer, longer recharge, and trips worked from the plant's own units.
  const ruleset=worldRuleset(),body=actor.system.design.body,family=isTruckBody(body)?"truck":vehicleFamily(body),helicopter=isHelicopterBody(body)||Boolean(actor.system.design.grasshopper);
  const cells=builtCells(actor.system.design).extraCells,highOutput=builtHighOutput(actor.system.design).highOutputCells,RECHARGE_MINUTES=rechargeMinutes(cells,highOutput),own=ownCapacity(max,actor.system.design);
  if(payload.operation==="recharge") {
    if(value>=max)throw new Error("The power unit is fully charged.");
    const truckStopPricing=payload.pricing==="truckStop";
    if(truckStopPricing)requireAllowedSource("Truck Stop recharging rates",TRUCK_STOP_SOURCE,worldPublications());
    const flat=truckStopPricing?truckStopRechargeCost(actor.system.design.body,{cells,highOutput}):null;
    const cost=flat?flat.cost:rechargeCost({value,max,cells,family,ruleset}),minutes=flat?flat.minutes:RECHARGE_MINUTES,units=max-value;
    service.minutes=(service.minutes??0)+minutes;
    service.log.push({operation:"recharge",target:`${units} power units${flat?` (${flat.vehicleClass} flat rate)`:""}`,cost,minutes,success:true});
    await applyFundsTransaction(actor,{delta:-cost,kind:"service-recharge",label:`${units} power units`,insufficient:`A recharge requires $${cost} from the vehicle's service funds.`},{"system.service":service,"system.power.value":max,"system.powerCredit":0});
    if(actor.system.power.value!==max)throw new Error(`${actor.name}: the recharge was not confirmed saved; check its charge and funds before trying again.`);
    return `${actor.name}: recharged ${units} power units for $${cost} in ${minutes} minutes${flat?` (Truck Stop ${flat.vehicleClass} flat rate)`:""}.`;
  }
  const speed=finite(payload.speed,"Speed"),miles=finite(payload.miles,"Miles"),{topSpeed}=actor.system;
  // An infrared sight or a radar set left on draws power by the hour (Compendium 1990 pp. 89-90).
  // The trip's own figures are checked first, so a bad speed is reported as one.
  const driveUnits=tripPower({max:own,topSpeed,speed,miles,helicopter,ruleset}),sensors=payload.sensors??[],sensorUnits=sensorTripPower(actor.items.contents,sensors,miles/speed);
  const used=driveUnits+sensorUnits,drain=sensorUnits?sensorDrain(sensors):0;
  const reserve=sensorUnits?reservePower(actor.system,actor.items.contents):0;
  if(reserve&&driveUnits>value)
    throw new Error("This trip needs "+driveUnits+" propulsion units. The plant has "+value+" and only the plant can power travel.");
  if(reserve&&used>value+reserve)
    throw new Error("The sensors need "+sensorUnits+" units. After propulsion, the plant and batteries can supply "+(value+reserve-driveUnits)+".");
  if(!reserve&&used>value)throw new Error(`This trip needs ${used} power units and ${value} are left: about ${drain?Math.floor(value/(driveUnits/miles+drain/speed)+1e-9):powerRange({value,max:own,topSpeed,speed,helicopter,ruleset})} miles at ${speed} mph${drain?" with those sensors on":""}.`);
  const plan=electronicsDrain(actor.system,actor.items.contents,sensorUnits,driveUnits);
  const minutes=Math.round(miles/speed*60),left=plan.fields["system.power.value"]??value,trip=`${miles} miles at ${speed} mph, ${used} power units${sensorUnits?` (${sensorUnits} for ${sensors.map(kind=>SENSORS[kind].label).join(", ")})`:""}`;
  // Travel isn't service time, so only the log line has its minutes.
  service.log.push({operation:"trip",target:trip,cost:0,minutes,success:true});
  await applyFundsTransaction(actor,{delta:0,kind:"service-trip",label:trip},{"system.service":service,...drainPatch(plan)});
  if(!reserveSaved(actor.system,actor.items.contents,plan))throw new Error(`${actor.name}: the trip was not confirmed saved; check its charge before trying again.`);
  return `${actor.name}: drove ${trip}; ${left} of ${max} left, ${minutes} minutes.`;
}
