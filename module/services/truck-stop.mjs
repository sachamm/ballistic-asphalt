// SPDX-License-Identifier: GPL-3.0-only
// Truck Stop (1983) sec. 10 fixed artillery GM firing service (#27).
import {TRUCK_STOP_SOURCE,FIXED_ARTILLERY,artilleryCooldownReady,artilleryTargetNumber} from "../rules/truck-stop.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";

export async function fireArtillery(actor,payload={},state,user,{roll,rollReport,saveEncounter}) {
  if(!user?.isGM)throw new Error("Only the GM can fire fixed artillery.");
  if(!state?.active)throw new Error("Start an encounter before firing fixed artillery.");
  requireAllowedSource(FIXED_ARTILLERY.name,TRUCK_STOP_SOURCE,worldPublications());

  const batteryId=typeof payload.batteryId==="string"&&payload.batteryId.trim()?payload.batteryId.trim():"battery-1";
  const batteries=Array.isArray(state.artillery)?state.artillery:[];
  const prior=batteries.find(entry=>entry.id===batteryId)??null;
  const cooldown=artilleryCooldownReady({lastFiredTurn:prior?.lastFiredTurn??null,currentTurn:state.turn});
  if(!cooldown.ready) {
    throw new Error(`Artillery ${batteryId} is reloading and cannot fire until turn ${cooldown.nextTurn} (10-turn interval).`);
  }

  const targetKey=typeof payload.targetKey==="string"&&payload.targetKey.trim()?payload.targetKey.trim():(actor?.uuid??"map-point");
  const targetSpeed=payload.targetSpeed!==undefined?Number(payload.targetSpeed):Math.abs(actor?.system?.speed??0);
  const spotted=Boolean(payload.spotted);
  const rangeMiles=payload.rangeMiles!==undefined?Number(payload.rangeMiles):1;
  const otherModifier=payload.modifier!==undefined?Number(payload.modifier):0;
  const sameTarget=prior&&prior.targetKey===targetKey;
  const priorConsecutive=spotted&&sameTarget?Number(prior.consecutiveShots??0):0;

  const plan=artilleryTargetNumber({spotted,consecutiveShots:priorConsecutive,targetSpeed,rangeMiles,otherModifier});
  const attackRoll=await roll("2d6");
  const hit=attackRoll.total>=plan.needed;
  const directRoll=hit?await roll(FIXED_ARTILLERY.directDamage):null;
  const burstRoll=await roll(FIXED_ARTILLERY.burstDamage);

  const nextConsecutive=plan.spottedEffective?priorConsecutive+1:0;
  const updatedEntry={
    id:batteryId,
    lastFiredTurn:state.turn,
    targetKey,
    consecutiveShots:nextConsecutive
  };
  state.artillery=[...batteries.filter(entry=>entry.id!==batteryId),updatedEntry];
  await saveEncounter(state);

  const label=actor?.name??targetKey;
  const spotterText=plan.spottedEffective
    ?`spotter active (+${plan.spotterBonus} sustained, floor ${plan.floor})`
    :spotted
      ?`target above ${FIXED_ARTILLERY.spotterMaxTargetSpeed} mph (blind fire only)`
      :"unspotted";
  const nextTurn=state.turn+FIXED_ARTILLERY.cooldownTurns;
  if(hit) {
    return `Fixed artillery (${batteryId}) fires on ${label} (${spotterText}): ${rollReport("2d6",attackRoll)} vs ${plan.needed} — direct hit for ${rollReport(FIXED_ARTILLERY.directDamage,directRoll)} damage; burst (${FIXED_ARTILLERY.burstRadiusInches}" radius) deals ${rollReport(FIXED_ARTILLERY.burstDamage,burstRoll)}. Ready again on turn ${nextTurn}.`;
  }
  return `Fixed artillery (${batteryId}) fires on ${label} (${spotterText}): ${rollReport("2d6",attackRoll)} vs ${plan.needed} — miss (no direct hit; if shell lands on the board, ${FIXED_ARTILLERY.burstRadiusInches}" burst deals ${rollReport(FIXED_ARTILLERY.burstDamage,burstRoll)}). Ready again on turn ${nextTurn}.`;
}
