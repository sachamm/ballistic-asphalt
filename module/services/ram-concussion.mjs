// SPDX-License-Identifier: GPL-3.0-only
// Concussion from rams, a world setting that is off by default (Classic pp. 21-22; Sacha, 2026-12-25). A collision rolls
// this with its damage dice, before it writes anything, and stuns people as one of its recorded effects.
import {STUNNED_DRIVER_HAZARD,concussionTarget,concussionBonus,concussionPhases} from "../rules/ram-concussion.mjs";
import {installedWorking,protectedCrew} from "../rules/equipment.mjs";
import {impactArmorActive} from "../rules/personal-armor.mjs";
import {controlsAvailable,effectDurations} from "../rules/personal-effects.mjs";
import {afflictionUpdate} from "./personal-effects.mjs";
import {activeRuleset,worldRuleset} from "./ruleset.mjs";
const ID="ballistic-asphalt",KEY="ramConcussion";
const rollReport=(formula,result)=>`${formula} [${result.dice.join(", ")}] = ${result.total}`;

export function registerRamConcussion() {
  game.settings.register(ID,KEY,{
    name:"Concussion from rams (optional rule)",
    hint:"When on, everyone in a vehicle that collides rolls two dice against its speed change. A low roll stuns them for the rest of the turn or longer. When off, collisions stun nobody.",
    scope:"world",config:true,type:Boolean,default:false
  });
}
// A setting that cannot be read counts as off.
export function ramConcussionOn(){try{return game.settings.get(ID,KEY)===true;}catch{return false;}}

// Rolls for one vehicle's people without writing. `hazard` is what a stunned driver adds to its control roll.
export async function rollRamConcussion({vehicle,people,driverId,sidecarRider,change,phase,roll,state=null,ruleset=state?activeRuleset(state):worldRuleset()}) {
  const entries=[],none={entries,hazard:0,report:""};
  if(!ramConcussionOn())return none;
  const target=concussionTarget(change);if(target<=2)return none;
  const items=vehicle.items.contents;
  for(const person of people.filter(person=>person.system.health.value>0)) {
    const bonus=concussionBonus({seat:protectedCrew(items,person.id),armor:impactArmorActive(person.system),cage:person.id!==sidecarRider&&installedWorking(items,"rollCage")});
    const able=controlsAvailable(person.system,{ruleset}),formula=`2d6${bonus?`+${bonus}`:""}`,dice=await roll(formula),phases=concussionPhases({target,total:dice.total,phase,ruleset});
    entries.push({person,phases,driver:person.id===driverId&&able,text:`${person.name} ${rollReport(formula,dice)} against ${target}, ${phases?`stunned for ${phases} phase${phases===1?"":"s"}`:"unaffected"}`});
  }
  return {entries,hazard:entries.some(entry=>entry.driver&&entry.phases)?STUNNED_DRIVER_HAZARD:0,report:entries.length?`Concussion: ${entries.map(entry=>entry.text).join("; ")}.`:""};
}
// Each stun is read back: a refused save stops the collision, which then reads as interrupted.
export async function applyRamConcussion({entries,state=null,ruleset=state?activeRuleset(state):worldRuleset()}) {
  for(const {person,phases} of entries.filter(entry=>entry.phases)) {
    await person.update(afflictionUpdate(person,{stunned:phases},{cause:"concussion from a collision",ruleset}).update);
    if(effectDurations(person.system.personalEffects).stunned<phases)throw new Error(`${person.name}'s stun from the collision (${phases} phases) did not save.`);
  }
}
