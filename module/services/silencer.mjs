// SPDX-License-Identifier: GPL-3.0-only
// Hand-weapon silencer / flash suppressor commands (2036 Catalog Update, 1986, p. 32; issue #27):
// fitting during setup or buying between encounters at half the base weapon's price (0 GE).
import {SILENCER_SOURCE,SILENCER_HEARING_RANGE,planSilencerFit} from "../rules/silencer.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {chargeCampaign} from "./funds.mjs";
import {savePerson,tryPerson,itemPatch} from "./person-update.mjs";

const SOURCE_GATE={flags:{"ballistic-asphalt":{source:SILENCER_SOURCE}}};

export async function addSilencer(actor,payload,state,user,{paid=false}={}) {
  if(actor?.type!=="driver"||!actor.testUserPermission(user,"OWNER"))throw new Error("Own this character to fit a silencer/flash suppressor.");
  if(state.active)throw new Error("Fit silencers between encounters.");
  requireAllowedPreset(SOURCE_GATE,worldPublications());
  const weapon=actor.items.get(payload.itemId);
  if(!weapon)throw new Error("Choose an eligible hand weapon.");
  const plan=planSilencerFit(weapon);
  if(paid) {
    await chargeCampaign(actor,{cost:plan.addedCost,kind:"silencer",name:weapon.name,insufficient:`A silencer/flash suppressor for ${weapon.name} costs $${plan.addedCost}.`});
    const unsaved=await tryPerson(actor,{items:[itemPatch(weapon,{"system.silencer":true,"system.cost":plan.cost})]},
      ()=>weapon.system.silencer===true&&weapon.system.cost===plan.cost);
    if(unsaved)throw Object.assign(new Error(`${actor.name}: $${plan.addedCost} was charged, but the silencer on ${weapon.name} ${unsaved}. Do not buy it again: the GM records the silencer or refunds the charge.`),{committed:true});
  } else {
    await savePerson(actor,{items:[itemPatch(weapon,{"system.silencer":true,"system.cost":plan.cost})]},
      ()=>weapon.system.silencer===true&&weapon.system.cost===plan.cost,`the silencer on ${weapon.name}`);
  }
  return `${actor.name}: silencer/flash suppressor fitted to ${weapon.name}${paid?` for $${plan.addedCost}`:" during setup"} (0 GE, audible within ${SILENCER_HEARING_RANGE}", no muzzle flash).`;
}
