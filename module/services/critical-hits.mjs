// SPDX-License-Identifier: GPL-3.0-only
// The world setting for critical hits (Deluxe, 1985, p. 18; issue #27), and what one does to a hit about to be queued.
import {CRITICAL_HITS_SETTING,CRITICAL_HITS_SOURCE,armorStruck,criticalEffect,criticalHit,criticalRoll,criticalWeapon} from "../rules/critical-hits.mjs";
import {facingSurface} from "../rules/armor-locations.mjs";
import {cargoSideOpen} from "../rules/cargo-door.mjs";
import {shellArmorExposed} from "../rules/drag-racing.mjs";
import {topArmorLostToEjection} from "../rules/escape-gear.mjs";
import {wornArmoredVest,wornFlakJacket} from "../rules/personal-vests.mjs";
import {heliBombBayOpen} from "./helicopters.mjs";
import {worldPublications} from "./publications.mjs";
import {isDeluxeRuleset} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
const ID="ballistic-asphalt";

export function registerCriticalHits(onChange) {
  game.settings.register(ID,CRITICAL_HITS_SETTING,{
    name:"Critical hits (Deluxe, optional)",
    hint:"When on (and Deluxe is allowed), an attack roll of 12, or of 11 or 12 when any roll would hit, is a critical hit: it ignores the armor it strikes, or does double damage where there is none.",
    scope:"world",config:worldPublications().has(CRITICAL_HITS_SOURCE.publication),type:Boolean,default:false,onChange
  });
}
export function criticalHitsOn() {
  try{return worldPublications().has(CRITICAL_HITS_SOURCE.publication)&&game.settings.get(ID,CRITICAL_HITS_SETTING)===true;}catch{return false;}
}
export const isCritical=(attack,data)=>criticalWeapon(data)&&criticalRoll(attack)&&criticalHitsOn();
const armored=person=>person.system.bodyArmor?.value>0||Boolean(wornArmoredVest(person))||Boolean(wornFlakJacket(person));
// Whether a side's armor protects nothing just now: a raised racer shell, an open cargo side or bomb bay, or, for a hit
// from outside on the body's own top, a hatch blown out by an ejection seat.
export const sideOpen=(system,items,side,state,{top=false}={})=>shellArmorExposed(system.design.body,system.doors,side)||cargoSideOpen(items,system.design.body,side,state)||
  side==="underbody"&&heliBombBayOpen(system)||top&&facingSurface(side)==="top"&&topArmorLostToEjection(items);
// The effect on the person or vehicle this hit strikes, as it stands now. `rider` is the person aimed at on a cycle.
// Someone behind a standing mount's shield is hit as usual: the shield has damage rules of its own.
export async function criticalOn(hit,state,rider=null) {
  if(hit.gunshield)return "";
  const ruleset=activeRuleset(state);
  if(isDeluxeRuleset(ruleset)&&(hit.building||hit.lamppost||hit.kind==="building"||hit.kind==="lamppost")) {
    const kind=hit.kind||(hit.building?"building":"lamppost");
    return criticalEffect(0,{structural:true,kind,ruleset});
  }
  const target=await fromUuid(hit.actorUuid),person=rider??(target?.type==="driver"?target:null);
  if(person)return criticalEffect(armored(person)?1:0,{ruleset});
  return target?.type==="vehicle"?criticalEffect(armorStruck(target.system,target.items.contents,hit,
    side=>sideOpen(target.system,target.items.contents,side,state,{top:!hit.turret}),{ruleset}),{ruleset}):"";
}
export const withCritical=async(hit,state,rider=null)=>criticalHit(hit,await criticalOn(hit,state,rider));
