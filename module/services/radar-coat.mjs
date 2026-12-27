// SPDX-License-Identifier: GPL-3.0-only
// A cycle's radar coat (Compendium 1990 p. 87; issue #27) lies over its wind shell, so a hit meets it before the shell
// and the cycle's own damage routes. Every other vehicle's coat is part of the ordinary hit (`hitInputs`). It is one
// recorded step of a queued hit, so a retry never takes the point twice.
import {coatOn} from "../rules/radar-hiding.mjs";
import {vehicleFamily} from "../rules/vehicles.mjs";
import {itemChange,stepBase,stepDone,stepResult,stepUpdate} from "./component-hits.mjs";

export async function interceptCoat(actor,hit,progress) {
  const key="radarCoat";
  if(progress&&stepDone(actor,progress,key)!==undefined)return stepResult(progress,key)??null;
  if(vehicleFamily(actor.system.design.body)!=="cycle"||!(hit.amount>0)||hit.softOnly||hit.rider||hit.tire!==undefined||hit.turret||hit.directItemId||
    hit.sidecar||hit.rack||hit.station||hit.searchlight||hit.carrier||hit.interior||hit.pintle||hit.chute)return null;
  const read=a=>coatOn(a.items.contents,hit.side)?.id??"",id=read(actor);
  if(!id)return null;
  const result={loss:1,report:`The ${hit.side} radar coat took 1 and is gone.`};
  await stepUpdate(actor,progress,key,{items:[itemChange(id,{"system.durability.value":0})]},"Radar coat damage",result,progress?stepBase(actor,read):null);
  return result;
}
