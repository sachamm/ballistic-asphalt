// SPDX-License-Identifier: GPL-3.0-only
import {representedOnFoot} from "../rules/pedestrians.mjs";
import {sweepOffered,areaSweepBlocker} from "../rules/crew-weapon-readiness.mjs";
import {sceneTokenCandidates} from "./scene-targets.mjs";

const sentence=({reason,remedy})=>[reason,remedy].filter(Boolean).join(" ");
export const SWEEP_TOO_FEW="An area-effect sweep requires at least two pedestrian targets.";
export const SWEEP_GONE="A ticked pedestrian is no longer visible in this scene. Check the list and try again.";

// The pedestrians a sweep may name: visible counters in the viewed scene of
// people on foot who take part in the encounter, labelled as in Scene target.
export function sweepCandidates(snapshot,state) {
  const people=new Set((snapshot.tokens??[]).filter(token=>token.actor?.type==="driver"&&state?.participants?.includes(token.actor.uuid)&&representedOnFoot(token.actor.system,true)).map(token=>token.document?.uuid));
  return sceneTokenCandidates(snapshot).filter(row=>people.has(row.value)).map(({value,label})=>({value,label}));
}

// The counters ticked, in list order, or a refusal in words when they cannot be a sweep.
export function sweepTargets(ticked,snapshot,state) {
  const offered=sweepCandidates(snapshot,state).map(row=>row.value),chosen=new Set(ticked);
  if([...chosen].some(uuid=>!offered.includes(uuid)))throw new Error(SWEEP_GONE);
  if(chosen.size<2)throw new Error(SWEEP_TOO_FEW);
  return offered.filter(uuid=>chosen.has(uuid));
}

// The view for a vehicle sheet's Area-effect sweep panel, or null when the
// vehicle is not in the encounter or has no installed area-effect weapon. View
// only: the buttons stay enabled and the service checks everything again.
export function areaSweepContext({sheetId,items=[],system,state,inEncounter=false,labels}) {
  if(!inEncounter)return null;
  const weapons=items.filter(sweepOffered);
  if(!weapons.length)return null;
  return {helpId:`${sheetId}-area-sweep-help`,weapons:weapons.map(weapon=>{
    const id=weapon.id??weapon._id,blocked=areaSweepBlocker({weapon,items,system,state});
    return {id,label:`${labels?.get(id)?.label??weapon.name}, ${weapon.system.mount}`,unavailable:blocked?sentence(blocked):"",unavailableId:blocked?`${sheetId}-area-sweep-unavailable-${id}`:""};
  })};
}
