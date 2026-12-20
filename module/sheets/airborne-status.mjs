// SPDX-License-Identifier: GPL-3.0-only
// Sheet text for a vehicle's saved flight record.
import {airborneRemaining,flightComplete,readAirborne} from "../rules/airborne.mjs";

export function airborneSummary(value) {
  let record;
  try {record=readAirborne(value);}
  catch {return "In flight: the saved flight record is unsupported; the GM should review it.";}
  if(!record)return null;
  const landing=record.expectedLanding;
  const timing=landing?` Flight ends in turn ${landing.turn}, phase ${landing.phase}.`:"";
  if(record.landing)return `Landing in progress (${record.landing.applied.length?"tire damage applied":"rolls saved"}). Select Resolve jump landing again to finish it with the saved rolls.`;
  return flightComplete(record)
    ?`Jump distance complete (${record.inches}"). The GM resolves the landing before this vehicle moves again.`
    :`In flight: ${record.flownInches} of ${record.inches} inches flown, ${airborneRemaining(record)}" remain.${timing} Straight movement only; no speed changes or new jumps; weapon fire -2.`;
}
