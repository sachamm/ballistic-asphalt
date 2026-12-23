// SPDX-License-Identifier: GPL-3.0-only
// What a mechanic's job reads and requires, shared by part and armor installation.
import {maintenanceRequirements} from "../rules/maintenance.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {characterSkill} from "../rules/characters.mjs";
const ID="ballistic-asphalt";

// A JSON-plain copy: what a save stores (keys holding undefined dropped), independent of the original.
export const plainCopy=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
// The mechanic still able to do this job, checked synchronously before an installation writes: conscious and alive,
// with the skill, tools and wounds the job allows.
export function assertMechanicAble(person,difficulty,tools) {
  if(person?.type!=="driver"||!conscious(person.system))throw new Error("The mechanic is no longer conscious and able to work; nothing more was applied. Select the job again.");
  maintenanceRequirements({skill:characterSkill(person.system,"mechanic"),difficulty,tools,wounded:person.system.health.value===2});
}
// The inputs a job reads from items (equipment, portable shop cases, carried tools), for a snapshot compared later.
export const itemInputs=(owner,skip=null)=>owner.items.contents.filter(item=>item.id!==skip).map(item=>({id:item.id,type:item.type,system:plainCopy(item.system),installedFrom:item.flags?.[ID]?.installedFrom??null})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
// The mechanic's inputs: their whole record but their campaign funds, and their items.
export const mechanicInputs=person=>{const {campaign:_,...system}=plainCopy(person.system);return {id:person.id,skill:characterSkill(person.system,"mechanic"),wounded:person.system.health.value===2,system,items:itemInputs(person)};};
