// SPDX-License-Identifier: GPL-3.0-only
// Compendium 1990 p. 89. The two ends share the receiver's document identity.
// There is no player-entered password to transmit or put in the action log.
import {controlsAvailable} from "./personal-effects.mjs";
import {resting} from "./pedestrians.mjs";
import {climbRecord,offGroundRefusal} from "./climbing.mjs";
import {vehicleFamily} from "./vehicles.mjs";
import {isFunnyCar} from "./drag-racing.mjs";
import {cycleDown,FALLEN_REASON} from "./fallen-cycle.mjs";
import {installedWorking} from "./equipment.mjs";
import {motiveSupply} from "./gasoline.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const IGNITION_RANGE=15;
export const ignitionTransmitter=item=>item?.type==="component"&&item.system.kind==="ignitionTransmitter"&&item.system.personal===true;
export const ignitionReceiver=item=>item?.type==="component"&&item.system.kind==="ignitionReceiver"&&
  item.system.location!=="cargo"&&!item.system.onSidecar&&!item.system.dropped&&(item.system.quantity??1)===1;

export const transmitterReady=item=>ignitionTransmitter(item)&&!item.system.storedIn&&!item.system.dropped&&
  (item.system.quantity??1)===1&&item.system.durability.value>0;

export function usableTransmitter(item) {
  if(!transmitterReady(item))throw new Error("Choose one working remote ignition transmitter carried by this character.");
}

export function remoteRange(from,to) {
  const distance=Math.hypot(from.x-to.x,from.y-to.y,((from.feet??0)-(to.feet??0))/15);
  if(!Number.isFinite(distance)||distance>IGNITION_RANGE+1e-8)
    throw new Error("The ignition receiver must be within 15 inches of the transmitter.");
  return distance;
}

export function remoteOperator(system,state,{ruleset=CLASSIC_RULESET}={}) {
  if(!controlsAvailable(system,{ruleset}))throw new Error("This character cannot operate the transmitter.");
  if(system.boarding?.encounter||system.personalOperation?.encounter)
    throw new Error("Finish the pending action before using the transmitter.");
  if(resting(system.pedestrian??{})||system.pedestrian?.standingUntil>stampFor(state,ruleset))
    throw new Error("Finish resting or standing before using the transmitter.");
  const climb=climbRecord(system.pedestrian,state);
  if(climb)throw new Error(offGroundRefusal(climb));
}

// Starting uses the same delay as the seated driver's switch. Cutting power
// never sets the vehicle's speed to zero. Existing coasting rules still apply.
export function remoteIgnitionPlan(system,items,transmitter,command,state,{ruleset=CLASSIC_RULESET}={}) {
  usableTransmitter(transmitter);
  const paired=transmitter.system.ignitionReceiver;
  const receiver=paired&&items.find(item=>item.uuid===paired&&ignitionReceiver(item));
  if(!receiver||!(receiver.system.durability.value>0))throw new Error("No working receiver on this vehicle matches the transmitter.");
  if(system.destroyed||!installedWorking(items,"plant"))throw new Error("The receiver needs a working power unit.");
  const running=system.ignition?.running!==false,starting=system.ignition?.operation?.encounter;
  switch(command) {
    case "start": {
      if(running||starting)throw new Error("The power unit is running or already starting.");
      if(system.speed!==0)throw new Error("Stop moving before starting the power unit.");
      if(cycleDown(system.turnState))throw new Error(FALLEN_REASON);
      if(motiveSupply(system,items)<=0)throw new Error("The power unit needs fuel or charge.");
      const delay=3*phasesPerTurn(ruleset);
      return {operation:{encounter:state.id,at:stampFor(state,ruleset)+delay},report:delay===15?"remote start requested. Allow fifteen phases.":`remote start requested. Allow ${delay} phases.`};
    }
    case "stop":
      if(!running&&!starting)throw new Error("The power unit is already off.");
      return {operation:{},running:false,report:"power unit switched off remotely."};
    case "open":
      if(system.speed!==0)throw new Error("Stop moving before opening the doors.");
      if(vehicleFamily(system.design.body)==="cycle"||isFunnyCar(system.design.body))
        throw new Error("This vehicle has no ordinary side doors.");
      if(system.doors?.left&&system.doors?.right)throw new Error("Both doors are already open.");
      return {open:true,report:"both side doors unlocked and opened."};
    case "horn":return {report:"the horn sounds."};
    case "flash":return {report:"the lights flash."};
    default:throw new Error("Choose a remote ignition command.");
  }
}
