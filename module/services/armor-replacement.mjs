// SPDX-License-Identifier: GPL-3.0-only
// A shop replaces a vehicle's whole armor (issue #575; Classic p. 52; module/rules/armor-replacement.mjs).
// performService has checked the requester and that no encounter is running. The payment (its ledger entry), the
// restored armor, the old armor's inventory entries and the service record are one actor update.
import {armorReplacementPlan} from "../rules/armor-replacement.mjs";
import {applyFundsTransaction} from "./funds.mjs";

export async function replaceAllArmor(actor) {
  if(actor?.type!=="vehicle")throw new Error("Choose a vehicle to replace its armor.");
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];service.salvaged??=[];
  const stamp=foundry.utils.randomID();
  const plan=armorReplacementPlan(actor.system,{idFor:index=>`${stamp}-armor-${index}`});
  service.salvaged.push(...plan.stored);
  const target="whole armor";
  service.log.push({operation:"replaceAllArmor",target,success:true,minutes:0,cost:plan.price,base:plan.base,charge:plan.charge,stored:plan.stored.map(entry=>entry.inventoryId)});
  const insufficient=`Replacing the whole armor requires $${plan.price} from the vehicle's service funds.`;
  const result=await applyFundsTransaction(actor,{delta:-plan.price,kind:"service-replaceAllArmor",label:target,insufficient},{"system.service":service,...plan.effects});
  if(result?.cancelled)throw new Error("The armor replacement was cancelled; nothing changed.");
  const kept=plan.stored.length?` The old armor went to the parts inventory as ${plan.stored.length} entr${plan.stored.length===1?"y":"ies"}, with its damage.`:" None of the old armor had intact points left to keep.";
  return `${actor.name}: a shop replaced the whole armor for $${plan.price} (its $${plan.base} building price plus a tenth); every facing is back to full points.${kept} Service funds $${result.after}.`;
}
