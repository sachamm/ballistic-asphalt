// SPDX-License-Identifier: GPL-3.0-only
// Tear gas clouds (Classic p. 36). An unprotected pedestrian or cyclist in a
// cloud rolls 1d6 once a turn: 1 unconscious for 5 minutes; 2-4 at -6 to hit
// and crawling only for 1 minute; 5-6 at -2 to hit for four turns, counting this one.
// Sacha (2026-12-24, Q4): the roll is made at the end of the first phase of
// the turn spent in a cloud; an equal or worse roll starts its time again; a
// milder roll changes nothing while the worse effect lasts; people inside
// cars and anyone wearing a gas mask are safe. Sacha (2026-12-25, #17): gas
// let off inside a vehicle reaches everyone aboard without a gas mask.
import {choice,die,finite} from "./validation.mjs";
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {effectDurations,irritantEffects,tickPersonalEffects} from "./personal-effects.mjs";

function stampFor(state,ruleset=CLASSIC_RULESET) {
  const perTurn=phasesPerTurn(ruleset);
  finite(state.turn,"Turn",{min:1,integer:true});
  finite(state.phase,"Phase",{min:1,max:perTurn,integer:true});
  return (state.turn-1)*perTurn+state.phase-1;
}

// The table's order, worst first: 3 for a 1, 2 for 2-4, 1 for 5-6.
export const TEAR_GAS_CLOCKS=Object.freeze({3:"unconscious",2:"gasSevere",1:"gasMild"});
export const tearGasRank=roll=>die(roll)===1?3:roll<=4?2:1;

// The worst of these clocks still running, 0 for none. The clocks do not
// record their cause, so unconsciousness from anything else counts as the
// worst effect while it lasts.
export function runningGasRank(effects) {
  const now=effectDurations(effects);
  return now.unconscious>0?3:now.gasSevere>0?2:now.gasMild>0?1:0;
}

// Who rolls: a person on foot or an exposed cycle rider in a cloud, unless
// masked. Car occupants and a sidecar's passenger are safe from a cloud
// outside. `inside`: gas went off inside the vehicle this person is aboard;
// then everyone unmasked rolls.
export function tearGasExposed({kind,inCloud,inside=false,masked=false}={}) {
  choice(kind,["onFoot","rider","occupant","sidecar"],"tear gas target");
  choice(inCloud,[false,true],"tear gas cloud contact");choice(masked,[false,true],"gas mask");choice(inside,[false,true],"tear gas inside the vehicle");
  if(inside&&kind==="onFoot")throw new RangeError("A person on foot is not aboard a gassed vehicle.");
  return !masked&&(inside||inCloud&&(kind==="onFoot"||kind==="rider"));
}

// The gassed vehicles once gas goes off inside one: it lasts as long as a
// cloud, and more gas in the same vehicle starts its minute again.
export function gasInside(records,vehicle,at,{ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  return [...(records??[]).filter(entry=>entry.vehicle!==vehicle),{vehicle,expiresPhase:stampFor(at,ruleset)+60*perTurn}];
}

// One roll, resolved at the end of `phase` before that phase end's clock
// tick. `added` is what to add, in phases counted from the next phase (apply
// it with a phase offset of 1); a milder roll than the effect still running
// adds nothing. An effect on its last phase ends with this phase end's tick,
// so it no longer counts as running.
export function tearGasRoll(current,roll,{phase,ruleset=CLASSIC_RULESET}={}) {
  const perTurn=phasesPerTurn(ruleset);
  finite(phase,"Exposure phase",{min:1,max:perTurn,integer:true});
  const rank=tearGasRank(roll),running=runningGasRank(tickPersonalEffects(current));
  if(rank<running)return {applies:false,rank,running,added:effectDurations()};
  const table=irritantEffects(roll,{phase,ruleset}),key=TEAR_GAS_CLOCKS[rank];
  // The table's mild entry counts this phase too; the others run their full time from the next phase.
  return {applies:true,rank,running,restarted:rank===running,added:effectDurations({[key]:rank===1?table.gasMild-1:table[key]})};
}
