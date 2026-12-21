// SPDX-License-Identifier: GPL-3.0-only
// Read-side explanations for a character's Strike adjacent target (melee) and
// Attempt first aid commands. These run the same checks as the melee and
// first-aid services, in the same order, for everything that depends only on
// the records and the encounter. Melee's target, adjacency, walls, cover,
// chosen method and held item, and unfinished movement are checked when the
// command is sent. The services stay authoritative; this never permits or
// blocks a command.
import {controlsAvailable,conscious} from "./personal-effects.mjs";
import {martialArts} from "./melee.mjs";
import {characterSkill} from "./characters.mjs";
import {resting,normalRunningSpeed} from "./pedestrians.mjs";
import {phaseStamp} from "./hazards.mjs";
import {weaponUseRefusal} from "./weapon-use.mjs";
import {carryingObstacle} from "./obstacle-carrying.mjs";
import {firstAidEligibility} from "./medical.mjs";

const blocker=(reason,remedy="")=>({reason,remedy});
const plural=(count,noun)=>`${count} ${noun}${count===1?"":"s"}`;
// Rule refusals are Error or RangeError (from validation). Anything else, such
// as a TypeError from a malformed record, is rethrown so the sheet adapter can
// leave it to the service instead of showing a runtime message.
const ruleRefusal=error=>{if(error?.constructor!==Error&&error?.constructor!==RangeError)throw error;return error.message;};

// Returns null when no character-level rule blocks Strike adjacent target, or
// {reason, remedy}. `person` is the character actor (plain object with
// `uuid` and `system`); `owner` says whether the acting user owns it.
export function meleeBlocker({person,state,owner=true}) {
  if(!owner)return blocker("Own this pedestrian to make a melee attack.");
  const system=person.system;
  // The dispatcher's shared weapon-use guard refuses these first.
  if(weaponUseRefusal(system))return blocker(weaponUseRefusal(system),carryingObstacle(system)?"Put the obstacle down (one turn) to use weapons again.":"Resolve this before using weapons.");
  if(!state?.active||!state.participants.includes(person.uuid)||system.onFoot===false)return blocker("Use an on-foot participant in the current encounter phase.",state?.active&&system.onFoot!==false?"Ask the GM to add this character to the encounter.":"");
  const data=system.pedestrian??{},key=`${state.id}:${state.turn}`;
  let arts;
  try{arts=martialArts(characterSkill(system,"martialArts"));}catch(error){return blocker(ruleRefusal(error));}
  const previous=data.melee?.turn===key?data.melee:{turn:key,count:0,vehicles:0};
  if(!controlsAvailable(system)||system.boarding?.encounter||system.personalOperation?.encounter||resting(data)||data.standingUntil>phaseStamp(state))return blocker("This character cannot make a melee attack while incapacitated or busy.","Melee needs the character conscious, not stunned, and finished boarding, any pending equipment action, resting or standing.");
  if(["sprint","crawl"].includes(data.pace))return blocker("Finish sprinting or crawling before melee.","Choose a pace other than sprinting or crawling.");
  if(system.lastFired===key&&!previous.count)return blocker("This character has already used this turn's firing action.","Each character has one firing action per turn. Melee is possible next turn.");
  if(previous.count>=arts.attacks)return blocker("No melee attacks remain this turn.",`This character's Martial Arts level allows ${plural(arts.attacks,"melee attack")} per turn. Strike again next turn.`);
  const moved=data.movementTurn===key?data.turnMoved??0:0,budget=data.movementTurn===key?data.turnBudget:normalRunningSpeed(system)/10;
  if(moved>budget/2+1e-8)return blocker("This character moved more than half the turn's movement allowance.","Melee is possible next turn if the character moves no more than half its allowance before striking.");
  return null;
}

// Returns null when no rule these checks cover blocks Attempt first aid, or
// {reason, remedy}. `patient` is the casualty whose sheet holds the control,
// `helper` the selected first-aid helper (undefined when none is chosen) and
// `inContact` the Helper has reached casualty checkbox. The service's GM and
// ownership checks come first; the control is offered only to the GM.
export function firstAidBlocker({patient,helper,inContact,state}) {
  if(helper?.type!=="driver"||helper.id===patient.id||!conscious(helper.system))return blocker("Choose a conscious helper other than the casualty.","Choose another conscious character under First-aid helper.");
  if(helper.system.boarding?.encounter)return blocker("The helper must finish the pending door or boarding action.","Treatment is possible once that action completes.");
  if(helper.system.personalOperation?.encounter)return blocker("The helper must finish the pending personal equipment action before treatment.","Treatment is possible once that action completes.");
  if(state.active&&state.participants.includes(helper.uuid)&&(resting(helper.system.pedestrian??{})||helper.system.pedestrian?.standingUntil>phaseStamp(state)))return blocker("The helper must finish resting or standing before treatment.","Treatment is possible once that action completes.");
  if(inContact!==true)return blocker("Confirm that the helper has reached the casualty.","Tick Helper has reached casualty once the helper is in contact.");
  const health=patient.system.health.value,medical=patient.system.medical??{},at=phaseStamp(state);
  try{firstAidEligibility({health,medical,encounter:state.id,at});}
  catch(error){const reason=ruleRefusal(error);return blocker(reason,/GM adjudication/.test(reason)?"Record the outcome under Historical injury ruling instead.":"");}
  return null;
}
