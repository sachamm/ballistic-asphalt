// SPDX-License-Identifier: GPL-3.0-only
// A cycle's radar coat (Compendium 1990 p. 87; issue #27) lies over its wind shell, so a hit meets it before the shell
// and the cycle's own damage routes. Every other vehicle's coat is part of the ordinary hit (`hitInputs`). It is one
// recorded step of a queued hit, so a retry never takes the point twice.
import {coatOn} from "../rules/radar-hiding.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {fireTakes} from "../rules/combat.mjs";
import {windShellClosed} from "../rules/wind-shell.mjs";
import {itemChange,stepBase,stepDone,stepResult,stepUpdate} from "./component-hits.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function interceptCoat(actor,hit,state,progress) {
  const key="radarCoat";
  if(progress&&stepDone(actor,progress,key)!==undefined)return stepResult(progress,key)??null;
  if(vehicleFamily(actor.system.design.body)!=="cycle"||!windShellClosed(actor.system.design)||!(hit.amount>0)||hit.ignoresArmor===true||hit.critical||hit.softOnly||hit.rider||hit.tire!=null||hit.turret||hit.directItemId||
    hit.sidecar||hit.rack||hit.station||hit.searchlight||hit.carrier||hit.interior||hit.pintle||hit.chute)return null;
  const read=a=>[coatOn(a.items.contents,hit.side)?.id??"",a.system.turnState?.fireEffects??[]],[id,effects]=read(actor);
  if(!id)return null;
  // The coat stops the damage point, not the fire. A hit that goes on has its fire check on the damage route.
  const {armorType,tireFireproof}=actor.system.design,burns=hit.amount<=1&&fireTakes(hit,{armorType,tireFireproof,ruleset:activeRuleset(state)});
  const result={loss:1,report:`The ${hit.side} radar coat took 1 and is gone.`};
  await stepUpdate(actor,progress,key,{items:[itemChange(id,{"system.durability.value":0})],...(burns?{"system.turnState.fireEffects":[...effects,{modifier:hit.fireModifier,expires:state.turn+(hit.burnDuration??0)}]}:{})},"Radar coat damage",result,progress?stepBase(actor,read):null);
  return result;
}
