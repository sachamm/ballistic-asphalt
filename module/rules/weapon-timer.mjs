// SPDX-License-Identifier: GPL-3.0-only
import {electronicsPower} from "./laser-reserve.mjs";
// Compendium (1990), p. 92. The timer opens the ordinary automatic-fire schedule.
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {choice,finite} from "./validation.mjs";
import {magazineFeeds} from "./ammunition.mjs";
import {shotPower} from "./twin-laser.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

export const idleTimer=()=>({device:"",at:0,remaining:0});
const working=item=>item.type==="component"&&item.system.kind==="weaponTimer"&&item.system.location!=="cargo"&&item.system.durability.value>0;
export function freeTimer(items) {
  const used=new Map();
  for(const {system} of items) {
    const id=system.timer?.device;
    if(id&&system.automatic)used.set(id,(used.get(id)??0)+1);
  }
  return items.find(item=>working(item)&&(used.get(item.id)??0)<(item.system.quantity??1));
}

export function programTimer(items,state,request,{ruleset=CLASSIC_RULESET}={}) {
  const device=freeTimer(items);
  if(!device)throw new Error("Install a working timer for each timed weapon, or stop another timer first.");
  const now=stampFor(state,ruleset),mode=choice(request?.mode,["absolute","delay"],"timer mode");
  const at=mode==="absolute"?stampFor(request,ruleset):now+finite(request.delay,"Delay in phases",{min:1,integer:true});
  if(!Number.isSafeInteger(at)||at<now)throw new Error("Choose the current phase or a later phase within the encounter clock.");
  const remaining=request.shots==="empty"?0:finite(request.shots,"Shot count",{min:1,max:Number.MAX_SAFE_INTEGER,integer:true});
  return {device:device.id,at,remaining};
}

export function timerDue(timer,items,state,{ruleset=CLASSIC_RULESET}={}) {
  return !timer?.device||stampFor(state,ruleset)>=timer.at&&items.some(item=>item.id===timer.device&&working(item));
}

export function timerText({at,remaining},{ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  return `From turn ${Math.floor(at/perTurn)+1}, phase ${at%perTurn+1}, ${remaining?`${remaining} shot${remaining===1?"":"s"} left`:"until empty"}`;
}

// The same vehicle write that spends the shot advances the timer. A miss and
// a shot down an empty line both spend ammunition. A skipped slot never gets here.
export function timerExpenditure(data,vehicle,scheduledAuto,items=[]) {
  const {remaining}=data.timer;
  const empty=data.kind==="laser"?electronicsPower(vehicle,items)<2*shotPower(data)
    :magazineFeeds(data).reduce((sum,feed)=>sum+feed.ammunition.value,0)<=1;
  // Other triggers can empty the weapon without using a programmed shot.
  if(empty||data.rocketPod||(scheduledAuto&&remaining===1))return {"system.automatic":false,"system.timer":idleTimer()};
  return scheduledAuto&&remaining?{"system.timer.remaining":remaining-1}:{};
}
