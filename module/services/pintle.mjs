// SPDX-License-Identifier: GPL-3.0-only
import {pintleCandidate,pintleOf,pintleHardware,PINTLE_SOURCE} from "../rules/pintle.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {tripodShieldInterception} from "../rules/personal-tripods.mjs";
import {stepBase,stepDice,stepDone,stepResult,stepUpdate,itemChange,isCount} from "./component-hits.mjs";
import {mechanismWrite} from "./crew-operation.mjs";
import {activeRuleset} from "./ruleset.mjs";

export async function configurePintle(actor,{itemId,fitted,shield=0},state,allowed) {
  if(actor.type!=="vehicle"||state.active||!allowed||actor.system.initialized)
    throw new Error("Fit the standing mount during initial construction.");
  const weapon=actor.items.get(itemId);
  if(weapon?.type!=="weapon"||typeof fitted!=="boolean"||Boolean(weapon.system.pintle)===fitted)
    throw new Error("Choose a different standing mount fitting.");
  const points=fitted?shield:0;
  if(fitted) {
    requireAllowedSource("Standing mount",PINTLE_SOURCE,worldPublications());
    if(!Number.isInteger(shield))throw new Error("Choose a whole number of gunshield points.");
    if(!pintleCandidate(weapon,actor.items.contents))throw new Error("Choose an unlinked, exposed one- or two-space vehicle weapon.");
    const items=actor.items.contents.map(item=>item.id===itemId?{id:itemId,type:"weapon",system:{...item.system,pintle:true,tripodShield:{max:points}}}:item);
    const [error]=pintleHardware(items).errors;
    if(error)throw new Error(error);
  }
  const problem=await mechanismWrite("Standing mount",()=>weapon.update({"system.pintle":fitted,"system.tripodShield.max":points,"system.tripodShield.value":points}),
    ()=>weapon.system.pintle===fitted&&weapon.system.tripodShield.max===points&&weapon.system.tripodShield.value===points);
  if(problem)throw new Error(problem);
  return fitted?"Standing mount fitted. Its arc is centered on the weapon facing.":"Standing mount removed.";
}

// One vehicle write covers both the gunshield and the gun. For an exposed
// gunner, keep the overflow for the separate injury step on the character.
export async function pintleHit(actor,hit,progress,roll,state=null) {
  const id=hit.pintle??hit.gunshield,step="pintle",ruleset=activeRuleset(state);
  if(!actor||actor.type!=="vehicle")throw new Error("The standing mount vehicle is missing.");
  if(stepDone(actor,progress,step)) {
    const saved=stepResult(progress,step);
    if(saved?.id!==id||!isCount(saved.overflow))throw new Error("Check the pending standing mount damage.");
    return saved;
  }
  const facts=vehicle=>{
    const gun=pintleOf(vehicle.items.contents);
    return [gun?.id??null,gun?.system.durability.value??0,gun?.system.tripodShield?.value??0];
  };
  const base=stepBase(actor,facts),[gun,dp,shieldDP]=base.seen;
  if(id!==gun)throw new Error("Check the missing standing mount before applying damage.");
  const dice=stepDice(progress,step,roll);
  const die=shieldDP&&hit.amount?(await dice("1d6")).total:6;
  const {shieldDamage,overflow}=tripodShieldInterception({amount:hit.amount,shieldDP,die,
    vehicleEffect:hit.gunshield?hit.vehicleEffect??"full":"full",ruleset});
  const loss=hit.pintle?Math.min(dp,overflow):0;
  const patch={...(shieldDamage?{"system.tripodShield.value":shieldDP-shieldDamage}:{}),...(loss?{"system.durability.value":dp-loss}:{})};
  const result={id,overflow,loss,shieldDamage};
  await dice.save();
  await stepUpdate(actor,progress,step,loss||shieldDamage?{items:[itemChange(id,patch)]}:{},"Standing mount damage",result,base);
  return result;
}
