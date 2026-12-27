// SPDX-License-Identifier: GPL-3.0-only
// The optional concussion from rams (Classic pp. 21-22). Pure rules.
import {CLASSIC_RULESET,phasesPerTurn} from "./ruleset.mjs";
import {finite} from "./validation.mjs";

// A stunned driver makes the collision's control hazard this much harder.
export const STUNNED_DRIVER_HAZARD=2;
// What two dice must reach: a tenth of the speed change, rounded up. Two or less can't be missed.
export function concussionTarget(change) {
  finite(change,"Speed change",{min:0});
  return Math.ceil(change/10);
}
// Each protection adds one.
export const concussionBonus=({seat=false,armor=false,cage=false}={})=>Number(seat)+Number(armor)+Number(cage);
// Stunned for as many phases as the roll missed by, this phase included, and at least to the end of the turn. Zero is unaffected.
export function concussionPhases({target,total,phase,ruleset=CLASSIC_RULESET}) {
  const perTurn=phasesPerTurn(ruleset);
  finite(target,"Concussion target",{min:0,integer:true});finite(total,"Concussion roll",{min:2,integer:true});finite(phase,"Phase",{min:1,max:perTurn,integer:true});
  return total>=target?0:Math.max(target-total,(perTurn+1)-phase);
}
