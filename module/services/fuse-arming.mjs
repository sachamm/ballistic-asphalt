// SPDX-License-Identifier: GPL-3.0-only
// Changing a fused mine layer's arming time between fights (Compendium, second edition, 1990, p. 81; issue #27;
// Sacha, 2026-12-25): an Easy job for a mechanic. The roll's result, the service record and the layer's new time
// are one update of the vehicle, which owns the layer: saved together or not at all.
import {maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {PRESETS} from "../data/equipment.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {fuseArmingPhases,fuseArmingRefusal} from "../rules/proximity-fuses.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";

// Whether a catalogue key in a magazine's list is a fused mine.
export const fusedRound=key=>PRESETS[key]?.system?.proximityFuse===true;
const refusal=(item,phases)=>!item||item.type!=="weapon"?"Choose a mine dropper that holds fused mines.":fuseArmingRefusal(item.system,phases,fusedRound);

export async function setFuseArming(actor,payload,person,roll) {
  const phases=["number","string"].includes(typeof payload.phases)?Number(payload.phases):NaN,first=refusal(actor.items.get(payload.target),phases);
  if(first)throw new Error(first);
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  maintenanceRequirements({skill,difficulty:"easy",tools:payload.tools,wounded});
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty:"easy",tools,dice:(await roll("2d6")).total,wounded});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const item=actor.items.get(payload.target),again=refusal(item,phases);
  if(again)throw new Error(`The mine dropper changed while the job was being rolled; nothing was changed. ${again}`);
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]}),before=fuseArmingPhases(item.system);
  service.log??=[];service.minutes=(service.minutes??0)+attempt.minutes;
  service.log.push({operation:"setFuseArming",target:item.name,itemId:item.id,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),from:before,to:phases,cost:0,...attempt});
  const saved=await applyFundsTransaction(actor,{delta:0,kind:"service-setFuseArming",label:item.name},{"system.service":service,...(attempt.success?{items:[itemPatch(item,{"system.fuseArming":phases})]}:{})});
  if(!saved||saved.cancelled)throw new Error(`${item.name}: the arming time could not be saved (the update was refused); nothing changed.`);
  const result=attempt.success?`its fused mines now arm ${phases} phase${phases===1?"":"s"} after they are laid (it was ${before})`:`the job failed, and its fused mines still arm ${before} phase${before===1?"":"s"} after they are laid`;
  return `${item.name}: ${result}; ${attempt.total} against ${attempt.threshold}; ${attempt.minutes} minutes recorded${portableShopReport(portableShop)}.`;
}
