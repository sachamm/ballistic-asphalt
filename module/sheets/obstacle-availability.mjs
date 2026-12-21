// SPDX-License-Identifier: GPL-3.0-only
import {carryingObstacle,obstacleHandlingRefusal,CARRYING_WEAPON_REFUSAL,NO_CARRIED_RECORD} from "../rules/obstacle-carrying.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";

// The service's own refusals, in its order, for the sheet's obstacle controls.
// The token check matches the dispatcher's token lookup.
export const NO_OBSTACLE_TOKEN="Select this vehicle's owned scene token first.";
export const NO_OBSTACLE_CHOSEN="Choose an obstacle Region on this character's scene.";

// View-only context for the Movable obstacles controls. `choices` lists the
// movable obstacles within reach of the character's counter ([] when none),
// or is null when the character has no counter. `recorded` says whether the
// GM's copy of the carried obstacle exists. The commands stay enabled:
// the service checks everything again when one is sent.
export function obstacleCarryContext({sheetId,person,state,choices,recorded=true,gm=false}) {
  const system=person.system,carrying=carryingObstacle(system);
  if(system.onFoot===false&&!carrying)return {obstacleCarry:null};
  const participant=Boolean(state?.active&&state.participants?.includes(person.uuid));
  const pick=obstacleHandlingRefusal({system,state,participant,action:"pickUp"})??(choices===null?NO_OBSTACLE_TOKEN:choices.length?"":NO_OBSTACLE_CHOSEN);
  const drop=obstacleHandlingRefusal({system,state,participant,action:"putDown"})??(choices===null?NO_OBSTACLE_TOKEN:recorded?"":NO_CARRIED_RECORD);
  return {obstacleCarry:{
    carrying:carrying?system.carriedObstacle.name||"an obstacle":"",
    weaponRefusal:CARRYING_WEAPON_REFUSAL,
    choices:choices??[],
    pickUpUnavailable:carrying?"":pick,pickUpHelpId:`${sheetId}-obstacle-pick-up-unavailable`,
    putDownUnavailable:carrying?drop:"",putDownHelpId:`${sheetId}-obstacle-put-down-unavailable`,
    release:gm&&carrying&&system.onFoot!==false&&!controlsAvailable(system)
  }};
}
