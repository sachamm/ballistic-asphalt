// SPDX-License-Identifier: GPL-3.0-only
// Tear gas exposure at a phase end (Classic p. 36; Sacha, 2026-12-24, Q4).
// Each unprotected person on foot, or exposed cycle rider, whose counter
// overlaps a tear gas cloud rolls once a turn. The roll is made here and
// saved with the queued hit and the turn's list of who has rolled, in one
// encounter save, so a retried phase end never rolls again; the queue then
// writes the clocks and the person's log entry in one marked update.
import {zoneContact} from "../rules/hazards.mjs";
import {irritantEffects} from "../rules/personal-effects.mjs";
import {personalVision} from "../rules/personal-vision.mjs";
import {tearGasExposed} from "../rules/tear-gas.mjs";
import {cycleRiders,aboardUuids} from "./grenades.mjs";

export const TEAR_GAS_KIND="irritant";
const turnOf=state=>`${state.id}:${state.turn}`;

export async function tearGasExposures(state,{roll,tokenPose,roadZones,scenes}) {
  const turn=turnOf(state),rolled=new Set(state.gasRolls?.turn===turn?state.gasRolls.people:[]),hits=[],reports=[];
  for(const scene of scenes()) {
    const tokens=scene.tokens?.contents??[];if(!tokens.length)continue;
    const scale=scene.grid.size*15/scene.grid.distance;
    if(!roadZones(scene,scale,state).some(zone=>zone.data.kind===TEAR_GAS_KIND))continue;
    const aboard=aboardUuids(scene,state);
    for(const token of tokens) {
      const actor=token.actor;if(!actor||!["driver","vehicle"].includes(actor.type))continue;
      const onFoot=actor.type==="driver";
      if(onFoot&&(actor.system.onFoot===false||aboard.has(actor.uuid)))continue;
      const people=onFoot?[actor]:cycleRiders(actor,token,state);if(!people.length)continue;
      const shape=tokenPose(token);
      // The person's quarter-inch square, or the cycle's counter, against the cloud's interior on its level.
      const length=onFoot?0.25:shape.length,width=onFoot?0.25:shape.width;
      const inCloud=roadZones(scene,scale,state,{token}).some(zone=>zone.data.kind===TEAR_GAS_KIND&&zoneContact([shape.pose],length-1e-8,width-1e-8,zone));
      if(!inCloud)continue;
      for(const person of people) {
        // The dead take no roll; one roll a turn however many clouds.
        if(rolled.has(person.uuid)||person.system.health?.value<=0)continue;
        if(!tearGasExposed({kind:onFoot?"onFoot":"rider",inCloud,masked:personalVision(person).gasProtected}))continue;
        const result=await roll("1d6");rolled.add(person.uuid);
        hits.push({actorUuid:person.uuid,personalEffects:irritantEffects(result.total,{phase:state.phase}),effectRoll:result.total,gas:{turn,phase:state.phase},cause:"tear gas",...(onFoot?{}:{rider:actor.uuid})});
        reports.push(`${person.name}: 1d6 [${result.dice.join(", ")}] = ${result.total}`);
      }
    }
  }
  if(!hits.length)return [];
  state.pending.push(...hits);state.gasRolls={turn,people:[...rolled]};
  return [`Tear gas, this turn's roll: ${reports.join("; ")}.`];
}
