// SPDX-License-Identifier: GPL-3.0-only
// Between encounters: charge used on a trip, and paid recharges (Classic p. 50). performService has checked the
// requester. The charge, the service record and the payment are one actor update.
import {finite} from "../rules/validation.mjs";
import {RECHARGE_MINUTES,rechargeCost,tripPower,powerRange,powerSupplyRefusal} from "../rules/power-supply.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {fuelService} from "./fuel-supply.mjs";

export const POWER_OPERATIONS=Object.freeze(["recharge","trip","refuel","upkeep","refillBoost"]);
export async function powerService(actor,payload) {
  assertSupportedRecord(actor);
  // A combustion engine burns fuel on a trip, buys fuel, and recharges only its beam battery (issue #28).
  if(gasEngineOf(actor.items.contents))return fuelService(actor,payload);
  if(payload.operation==="refuel")throw new Error("Only a combustion-engined vehicle takes on fuel.");
  if(payload.operation==="upkeep")throw new Error("Only a combustion engine has monthly upkeep.");
  if(payload.operation==="refillBoost")throw new Error("Only a combustion engine uses a boost bottle.");
  const refusal=powerSupplyRefusal(actor.system,actor.items.contents);if(refusal)throw new Error(refusal);
  const {value,max}=actor.system.power,service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];
  if(payload.operation==="recharge") {
    if(value>=max)throw new Error("The power unit is fully charged.");
    const cost=rechargeCost({value,max}),units=max-value;
    service.minutes=(service.minutes??0)+RECHARGE_MINUTES;
    service.log.push({operation:"recharge",target:`${units} power units`,cost,minutes:RECHARGE_MINUTES,success:true});
    await applyFundsTransaction(actor,{delta:-cost,kind:"service-recharge",label:`${units} power units`,insufficient:`A recharge requires $${cost} from the vehicle's service funds.`},{"system.service":service,"system.power.value":max});
    if(actor.system.power.value!==max)throw new Error(`${actor.name}: the recharge was not confirmed saved; check its charge and funds before trying again.`);
    return `${actor.name}: recharged ${units} power units for $${cost} in ${RECHARGE_MINUTES} minutes.`;
  }
  const speed=finite(payload.speed,"Speed"),miles=finite(payload.miles,"Miles"),{topSpeed}=actor.system;
  const used=tripPower({max,topSpeed,speed,miles});
  if(used>value)throw new Error(`This trip needs ${used} power units and ${value} are left: about ${powerRange({value,max,topSpeed,speed})} miles at ${speed} mph.`);
  const minutes=Math.round(miles/speed*60),left=value-used,trip=`${miles} miles at ${speed} mph, ${used} power units`;
  // Travel isn't service time, so only the log line has its minutes.
  service.log.push({operation:"trip",target:trip,cost:0,minutes,success:true});
  await applyFundsTransaction(actor,{delta:0,kind:"service-trip",label:trip},{"system.service":service,"system.power.value":left});
  if(actor.system.power.value!==left)throw new Error(`${actor.name}: the trip was not confirmed saved; check its charge before trying again.`);
  return `${actor.name}: drove ${trip}; ${left} of ${max} left, ${minutes} minutes.`;
}
