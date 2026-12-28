// SPDX-License-Identifier: GPL-3.0-only
// Folding stock commands (Compendium, second edition, 1990, p. 46; issue #27):
// fitting during setup or buying between encounters ($10), and folding/unfolding (free between encounters,
// or one firing action during an encounter).
import {FOLDING_STOCK_SOURCE,FOLDING_STOCK_COST,planFoldingStockFit,planFoldingStockToggle} from "../rules/folding-stock.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {controlsAvailable} from "../rules/personal-effects.mjs";
import {representedOnFoot,resting} from "../rules/pedestrians.mjs";
import {personalFiringVehicles} from "../rules/personal-readiness.mjs";
import {looseSeat} from "../rules/loose-sidecar.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";

const SOURCE_GATE={flags:{"ballistic-asphalt":{source:FOLDING_STOCK_SOURCE}}};

export async function addFoldingStock(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fit a folding stock.");
  if(state.active)throw new Error("Fit folding stocks between encounters.");
  requireAllowedPreset(SOURCE_GATE,worldPublications());
  const weapon=actor.items.get(payload.itemId);
  if(!weapon)throw new Error("Choose an eligible hand weapon.");
  const plan=planFoldingStockFit(weapon);
  const proposed=actor.items.contents.map(item=>item.id===weapon.id?{id:item.id,type:item.type,system:{...item.system,foldingStock:true,stockFolded:plan.folded,ge:plan.ge}}:item);
  assertCarriedLoadLegal(actor,proposed,{mode:"addition",geError:limit=>`Fitting this folding stock exceeds the ${limit}-GE carrying limit.`});
  if(paid) {
    await chargeCampaign(actor,{cost:FOLDING_STOCK_COST,kind:"foldingStock",name:weapon.name,insufficient:`A folding stock costs $${FOLDING_STOCK_COST}.`});
    const unsaved=await tryPerson(actor,{items:[itemPatch(weapon,{"system.foldingStock":true,"system.stockFolded":plan.folded,"system.ge":plan.ge,"system.cost":plan.cost})]},
      ()=>weapon.system.foldingStock===true&&weapon.system.stockFolded===plan.folded&&weapon.system.ge===plan.ge&&weapon.system.cost===plan.cost);
    if(unsaved)throw Object.assign(new Error(`${actor.name}: $${FOLDING_STOCK_COST} was charged, but the folding stock on ${weapon.name} ${unsaved}. Do not buy it again: the GM records the stock or refunds the charge.`),{committed:true});
  } else {
    await savePerson(actor,{items:[itemPatch(weapon,{"system.foldingStock":true,"system.stockFolded":plan.folded,"system.ge":plan.ge,"system.cost":plan.cost})]},
      ()=>weapon.system.foldingStock===true&&weapon.system.stockFolded===plan.folded&&weapon.system.ge===plan.ge&&weapon.system.cost===plan.cost,`the folding stock on ${weapon.name}`);
  }
  return `${actor.name}: folding stock fitted to ${weapon.name}${paid?` for $${FOLDING_STOCK_COST}`:" during setup"} (${plan.folded?"folded":"unfolded"}, ${plan.ge} GE).`;
}

export async function toggleFoldingStock(actor,payload,state,user,{assertMovementComplete}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fold or unfold a weapon stock.");
  const weapon=actor.items.get(payload.itemId);
  if(!weapon)throw new Error("Choose a hand weapon fitted with a folding stock.");
  const plan=planFoldingStockToggle(weapon,payload.folded);
  const proposed=actor.items.contents.map(item=>item.id===weapon.id?{id:item.id,type:item.type,system:{...item.system,stockFolded:plan.folded,ge:plan.ge}}:item);
  assertCarriedLoadLegal(actor,proposed,{mode:"addition",geError:limit=>`Unfolding this stock exceeds the ${limit}-GE carrying limit.`});
  if(!state.active) {
    await savePerson(actor,{items:[itemPatch(weapon,{"system.stockFolded":plan.folded,"system.ge":plan.ge})]},
      ()=>weapon.system.stockFolded===plan.folded&&weapon.system.ge===plan.ge,`${weapon.name}'s folding stock`);
    return `${actor.name}: ${weapon.name} stock ${plan.folded?"folded":"unfolded"} (${plan.ge} GE) between encounters.`;
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state);
  if(!controlsAvailable(actor.system,{ruleset}))throw new Error("This character cannot act.");
  const ped=actor.system.pedestrian??{};
  if(actor.system.personalOperation?.encounter||actor.system.boarding?.encounter||resting(ped)||ped.standingUntil>phaseStamp(state))throw new Error("Finish the pending action, standing or rest before folding or unfolding a stock.");
  const foot=representedOnFoot(actor.system,state.participants.includes(actor.uuid));
  if(foot) {
    if(!state.participants.includes(actor.uuid))throw new Error("Include this pedestrian in the encounter first.");
    if(["sprint","crawl"].includes(ped.pace))throw new Error("Sprinting or crawling characters cannot use a firing action.");
  } else {
    const loose=looseSeat(actor,state);
    const vehicles=loose?game.actors.filter(vehicle=>vehicle.uuid===loose.cycleUuid):personalFiringVehicles(actor,state,game.actors);
    if(vehicles.length!==1)throw new Error("Include this character's occupied vehicle in the encounter.");
  }
  const key=`${state.id}:${state.turn}`;
  if(actor.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  await savePerson(actor,{"system.lastFired":key,...(foot?{"system.pedestrian.pace":"stationary"}:{}),items:[itemPatch(weapon,{"system.stockFolded":plan.folded,"system.ge":plan.ge})]},
    ()=>actor.system.lastFired===key&&weapon.system.stockFolded===plan.folded&&weapon.system.ge===plan.ge,`${weapon.name}'s folding stock`);
  const note=plan.modifier?` (${plan.modifier>0?`+${plan.modifier}`:plan.modifier} to hit)`:"";
  return `${actor.name}: ${weapon.name} stock ${plan.folded?"folded":"unfolded"} (${plan.ge} GE${note}); firing action spent.`;
}
