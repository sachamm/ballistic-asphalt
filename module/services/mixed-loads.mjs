// SPDX-License-Identifier: GPL-3.0-only
// Loading a magazine with rounds of several kinds (Compendium 1990, pp. 80-81 and 84; issue #27).
// A new vehicle sets the top of a full magazine as part of its design. A built vehicle buys rounds into a
// magazine's empty places, paid from its service funds; they go under what the magazine already holds.
import {burnedWreckRefusal} from "../rules/burned-wreck.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {MIXED_LOAD_SOURCE,loadRoundFeed,parseRounds,listedRounds,loadableRounds} from "../rules/mixed-loads.mjs";
import {requireAllowedPreset,requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {tryPerson,itemPatch} from "./person-update.mjs";

const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
export async function loadRounds(actor,payload,state,user,{designFor,recalculate}={}) {
  if(actor?.type!=="vehicle"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this vehicle to load its weapons.");
  if(state.active)throw new Error("Load magazines between encounters.");
  const wreck=burnedWreckRefusal(actor.system,"reload");if(wreck)throw new Error(wreck);
  const weapon=actor.items.get(payload.itemId);
  if(weapon?.type!=="weapon"||weapon.system.personal||weapon.system.location==="cargo")throw new Error("Choose an installed vehicle weapon.");
  if(weapon.system.durability.value<=0)throw new Error("The weapon is destroyed.");
  if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records first.");
  const paid=payload.paid===true;
  if(!paid&&actor.system.initialized)throw new Error("Buy rounds to load a built vehicle's magazine.");
  if(paid&&!actor.system.initialized)throw new Error("A vehicle still being designed sets its load as part of the design.");
  // Mixed loads are the Compendium's rule, and a round from a book this world has not allowed is not sold.
  const allowed=worldPublications();
  requireAllowedSource("A mixed load",MIXED_LOAD_SOURCE,allowed);
  const rounds=Array.isArray(payload.rounds)?payload.rounds:parseRounds(weapon.system,payload.rounds);
  const takes=new Set(loadableRounds(weapon.system));
  if(rounds.some(key=>typeof key!=="string"||!takes.has(key)))throw new Error("Choose rounds this weapon takes.");
  for(const key of new Set(rounds))requireAllowedPreset(PRESETS[key],allowed);
  const plan=loadRoundFeed(weapon.system,{magazineId:payload.magazineId??"",rounds,mode:paid?"append":"replace"});
  if(paid&&!plan.addedRounds.length)throw new Error("Name at least one round to buy and load.");
  if(designFor) {
    const proposed=actor.items.contents.map(item=>{
      const copy=typeof item.toObject==="function"?item.toObject():{...item,system:{...item.system}};
      if(item.id===weapon.id)copy.system={...copy.system,ammunition:plan.ammunition,rounds:plan.rounds,magazines:plan.magazines};
      return copy;
    });
    const stats=designFor(proposed);
    if(stats.weight>stats.maxLoad)throw new Error(`Loading these rounds exceeds maximum chassis load (${stats.weight} lb > ${stats.maxLoad} lb).`);
    if(paid&&!stats.valid)throw new Error(stats.errors.join(" "));
  }
  const insufficient=`Loading these rounds requires $${plan.addedCost} from the vehicle's service funds.`;
  // Pay and record before loading, so an interruption leaves a paid load to complete rather than free rounds.
  if(paid)await applyFundsTransaction(actor,{delta:-plan.addedCost,kind:"loadRounds",label:weapon.name,insufficient},{
    "system.service.log":[...(actor.system.service?.log??[]),{operation:"loadRounds",target:weapon.name,item:weapon.name,magazineId:plan.feedId,rounds:plan.addedRounds,cost:plan.addedCost,minutes:0,success:true}]
  });
  // The load is one update of the vehicle (the weapon is its Item), read back (#35). The payment above is already saved.
  // Replacing a draft feed replaces the rockets whose distances were set.
  const reset=!paid&&!plan.feedId&&weapon.system.burstRanges?.length;
  if(!paid&&plan.feedId)for(const feed of plan.magazines)if(feed.id===plan.feedId&&feed.burstRanges?.length)feed.burstRanges=[];
  const unloaded=await tryPerson(actor,{items:[itemPatch(weapon,{"system.ammunition":plan.ammunition,"system.rounds":plan.rounds,"system.magazines":plan.magazines,...(reset?{"system.burstRanges":[]}:{})})]},()=> (!reset||!weapon.system.burstRanges.length)&&same(weapon.system.ammunition,plan.ammunition)&&same(weapon.system.rounds??[],plan.rounds)&&same(weapon.system.magazines??[],plan.magazines));
  if(unloaded)throw paid?Object.assign(new Error(`${actor.name}, ${weapon.name}: $${plan.addedCost} was paid, but the rounds ${unloaded.replace("could not be saved","could not be loaded")}. Do not buy them again: the GM loads them or refunds the payment.`),{committed:true}):new Error(`${actor.name}, ${weapon.name}: the rounds ${unloaded.replace("could not be saved","could not be loaded")}; nothing changed.`);
  if(actor.system.initialized&&recalculate)await recalculate();
  return `${actor.name}, ${weapon.name}: ${plan.nextRounds.length} round${plan.nextRounds.length===1?"":"s"} from the top: ${listedRounds(plan.nextRounds)}${paid?` ($${plan.addedCost} paid)`:""}.`;
}
