// SPDX-License-Identifier: GPL-3.0-only
// Sheet text for a vehicle's saved flight record.
import {airborneRemaining,flightAtSpeed,flightComplete,flightEnd,readAirborne} from "../rules/airborne.mjs";
import {readFalling} from "../rules/falls.mjs";
import {airDifficulty,isCatalogFall,isCatalogFlight} from "../rules/catalog-airborne.mjs";

// Sheet text for a vehicle's saved fall record (issue #209).
export function fallingSummary(value) {
  let record;
  try {record=readFalling(value);}
  catch {return "Falling: the saved fall record is unsupported; the GM should review it.";}
  if(!record)return null;
  const drop=!record.drop?"":record.drop.kind==="side"?` over its ${record.drop.side} side (control ${record.drop.controlled?"held":"lost"})`:` over its ${record.drop.kind} end`;
  return `Falling ${record.heightInches}"${drop} (${record.damage} on impact): lands in turn ${record.landing.turn}, phase ${record.landing.phase}; the GM resolves the impact from turn ${record.impactAt.turn}, phase ${record.impactAt.phase}. Until then: straight movement only; no speed changes; weapon fire -2, including personal fire from aboard; dropped weapons have no effect.`;
}

// `speed`: the vehicle's speed now; a hit in the air changes how far the jump still goes.
// `kept`: the difficulty a Catalog flight has taken in the air (turnState.airDifficulty).
export function airborneSummary(value,speed=null,kept=null) {
  // Only for a record that reads as saved: an unsupported one shows its warning alone.
  const text=summaryText(value,speed),air=text&&isCatalogFlight(value)&&(()=>{try{return Boolean(readAirborne(value));}catch{return false;}})()?airDifficulty(kept,value):0;
  return air?`${text} Hazards taken in the air so far: D${air}, added to the landing's hazard.`:text;
}
function summaryText(value,speed) {
  let record;
  try {record=readAirborne(value);if(record&&speed!==null)record=flightAtSpeed(record,speed);}
  catch {return "In flight: the saved flight record is unsupported; the GM should review it.";}
  if(!record)return null;
  const landing=record.expectedLanding;
  // A jump under the Catalog From Hell rule set (#37) is timed by phases: it comes down when its landing phase ends.
  if(record.jets)return "Jump jets hold pitch at "+record.jets[0].pitch+" degrees. Land at the end of turn "+landing.turn+", phase "+landing.phase+
    ", descending "+Number(record.downward.toFixed(3))+" inches per phase. The GM resolves the landing. Move straight only. Weapon fire takes -2. Dropped weapons have no effect.";
  if(isCatalogFall(record))return `Falling ${record.drop}" under the Catalog from Hell rules: left its support at ${record.launchSpeed} mph in turn ${record.takeoff.turn}, phase ${record.takeoff.phase}. It comes down at the end of turn ${landing.turn}, phase ${landing.phase}, after its movement in that phase, at ${record.downward}" a phase; the GM resolves the landing then. Straight movement only; no speed changes; weapon fire -2, including personal fire from aboard; dropped weapons have no effect.`;
  if(isCatalogFlight(record))return `In flight under the Catalog from Hell jump rules: left a ${record.angle} degree ramp at ${record.launchSpeed} mph in turn ${record.takeoff.turn}, phase ${record.takeoff.phase}, climbing ${record.climb}" a phase. It comes down at the end of turn ${landing.turn}, phase ${landing.phase}, after its movement in that phase, falling ${record.downward}" a phase${record.drop>0?`, onto ground ${record.drop}" below the ramp top`:record.drop<0?`, onto ground ${-record.drop}" above the ramp top`:""}; the GM resolves the landing then. Straight movement only; no speed changes or new jumps; weapon fire -2, including personal fire from aboard; dropped weapons have no effect.`;
  // Estimated at takeoff; waived or delayed movement can make the flight end later.
  const timing=landing?` Estimated at takeoff to end in turn ${landing.turn}, phase ${landing.phase}; it ends once the full distance is moved.`:"";
  if(record.landing)return "Landing rolled and saved, not yet applied. Select Resolve jump landing again to apply it with the saved rolls; it stops if the vehicle changed since.";
  return flightComplete(record)
    ?`Jump distance complete (${flightEnd(record)}"${record.reach===undefined?"":", after a hit in the air"}). The GM resolves the landing before this vehicle moves again.`
    :`In flight: ${record.flownInches} of ${flightEnd(record)} inches flown${record.reach===undefined?"":" (changed by a hit in the air)"}, ${airborneRemaining(record)}" remain.${timing} Straight movement only; no speed changes or new jumps; weapon fire -2, including personal fire from aboard; dropped weapons have no effect.`;
}
