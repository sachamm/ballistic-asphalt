// SPDX-License-Identifier: GPL-3.0-only
// Compendium (1990), printed p. 83.
import {decoyTurret} from "../rules/turrets.mjs";
import {stepBase,stepDone,stepResult,stepUpdate,itemChange} from "./component-hits.mjs";

export async function damageFakeTurret(actor,hit,progress) {
  if(hit.amount<=0)return {report:actor.name+": no damage to the fake turret."};
  const step="fakeTurret",id=hit.fakeTurret;
  const missing={missing:true,report:actor.name+": targeted fake turret no longer present. Roof armor unchanged."};
  if(stepDone(actor,progress,step)) {
    if(stepResult(progress,step)?.id!==id)throw new Error("Check the pending fake turret hit.");
    return stepResult(progress,step).missing?missing:{report:actor.name+": fake turret loss already recorded."};
  }
  const read=vehicle=>{
    const turret=decoyTurret(vehicle.items.contents,hit.turretPlace);
    return [turret?.id??null,turret?.system.durability.value??null];
  };
  const base=stepBase(actor,read),[current,dp]=base.seen;
  if(current!==id) {
    await stepUpdate(actor,progress,step,{},"Missing fake turret",{id,missing:true},base);
    return missing;
  }
  const update=dp>0?{items:[itemChange(id,{"system.durability.value":0})]}:{};
  await stepUpdate(actor,progress,step,update,"Fake turret damage",{id},base);
  return {report:actor.name+(dp>0?": fake turret destroyed.":": fake turret already gone.")+" Roof armor unchanged."};
}
