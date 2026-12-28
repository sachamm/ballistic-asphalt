// SPDX-License-Identifier: GPL-3.0-only
// Bulk ammunition boxes (Compendium 1990, p. 88; issue #27): buying vehicle rounds or extra hand-weapon magazines
// into a box, a mechanic's trivial job of moving vehicle rounds from a box to a magazine, and a character aboard
// taking an extra hand-weapon magazine out of an interior box (immediate between encounters, five phases during one).
import {PRESETS} from "../data/equipment.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {AMMO_BOX_MAGAZINE_KIND,planBoxFill,planBoxDraw,planBoxMagazineFill,planBoxMagazineTake,boxFields,boxStore,isAmmoBox} from "../rules/ammo-box.mjs";
import {maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {requireAllowedPreset} from "../rules/publications.mjs";
import {vehiclesAboard} from "../rules/grenade-box.mjs";
import {conscious} from "../rules/personal-effects.mjs";
import {personalLoad} from "../rules/personal-equipment.mjs";
import {personalCarryLimit} from "../rules/personal-armor.mjs";
import {assertCarriedLoadLegal} from "./weight-encumbrance.mjs";
import {resting} from "../rules/pedestrians.mjs";
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {activeRuleset} from "./ruleset.mjs";
import {worldPublications} from "./publications.mjs";
import {lowTechCampaignOn} from "./low-tech-campaign.mjs";
import {lowTechWeaponCostMultiplier} from "../rules/low-tech-campaign.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {savePerson,tryPerson,addPersonItem,itemPatch} from "./person-update.mjs";
import {beforeOperation,holdOperation} from "./personal-operations.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";
import {gmNotice} from "./gm-notice.mjs";

const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const replace=value=>new foundry.data.operators.ForcedReplacement(value);
const boxPatch=(box,fields)=>itemPatch(box,{"system.ammoStore":replace(fields.ammoStore),"system.cost":fields.cost,"system.weight":fields.weight});
const boxSaved=(actor,box,fields)=>{const now=actor.items.get(box.id);return Boolean(now)&&same(boxStore(now),fields.ammoStore)&&now.system.cost===fields.cost&&now.system.weight===fields.weight;};
const serviceOf=actor=>{const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});service.log??=[];return service;};

// Buying rounds into a box, paid from the vehicle's service funds. No mechanic is needed to pack a box.
export async function fillAmmoBox(actor,payload,{designFor,recalculate}={}) {
  assertSupportedRecord(actor);
  const box=actor.items.get(payload.target),weapon=actor.items.get(payload.weapon);
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  if(weapon?.type!=="weapon"||weapon.system.personal)throw new Error("Choose the vehicle weapon the rounds are for.");
  const plan=planBoxFill(box,weapon,{round:payload.round,count:["number","string"].includes(typeof payload.count)?Number(payload.count):NaN});
  // A round from a book this world has not allowed is not sold.
  requireAllowedPreset(PRESETS[plan.key],worldPublications());
  const boxCost=Math.round(plan.cost*lowTechWeaponCostMultiplier(weapon,{lowTech:lowTechCampaignOn()})*100)/100;
  if(designFor) {
    const proposed=actor.items.contents.map(item=>{
      const copy=typeof item.toObject==="function"?item.toObject():{...item,system:{...item.system}};
      if(item.id===box.id)copy.system={...copy.system,...plan.fields};
      return copy;
    });
    const stats=designFor(proposed);
    if(stats.weight>stats.maxLoad)throw new Error(`These rounds would take the vehicle over its maximum load (${stats.weight} lb > ${stats.maxLoad} lb).`);
  }
  const service=serviceOf(actor);
  service.log.push({operation:"fillAmmoBox",target:plan.label,itemId:box.id,cost:boxCost,minutes:0,success:true});
  const saved=await applyFundsTransaction(actor,{delta:-boxCost,kind:"service-fillAmmoBox",label:plan.label,insufficient:`${plan.label} cost $${boxCost} from the vehicle's service funds.`},{"system.service":service,items:[boxPatch(box,plan.fields)]});
  if(!saved||saved.cancelled||!boxSaved(actor,box,plan.fields))throw new Error(`${actor.name}: the rounds were not confirmed in the box; check the box and the funds before trying again.`);
  if(actor.system.initialized&&recalculate)await recalculate();
  return `${actor.name}: bought ${plan.label} into ${box.name} for $${boxCost}; the box and its rounds now weigh ${plan.fields.weight} lb.`;
}

// Buying extra hand-weapon magazines into a box (Compendium 1990 p. 88: up to 12 GE), paid from vehicle service funds.
export async function fillAmmoBoxMagazines(actor,payload,{designFor,recalculate}={}) {
  assertSupportedRecord(actor);
  const box=actor.items.get(payload.target);
  if(!isAmmoBox(box))throw new Error("Choose a bulk ammunition box.");
  const plan=planBoxMagazineFill(box,{profile:payload.profile,clipType:payload.clipType||"standard",count:["number","string"].includes(typeof payload.count)?Number(payload.count):NaN});
  // A hand weapon from a book this world has not allowed is not sold.
  requireAllowedPreset(PERSONAL_PRESETS[plan.profile],worldPublications());
  if(designFor) {
    const proposed=actor.items.contents.map(item=>{
      const copy=typeof item.toObject==="function"?item.toObject():{...item,system:{...item.system}};
      if(item.id===box.id)copy.system={...copy.system,...plan.fields};
      return copy;
    });
    const stats=designFor(proposed);
    if(stats.weight>stats.maxLoad)throw new Error(`These magazines would take the vehicle over its maximum load (${stats.weight} lb > ${stats.maxLoad} lb).`);
  }
  const service=serviceOf(actor);
  service.log.push({operation:"fillAmmoBoxMagazines",target:plan.label,itemId:box.id,cost:plan.cost,minutes:0,success:true});
  const saved=await applyFundsTransaction(actor,{delta:-plan.cost,kind:"service-fillAmmoBoxMagazines",label:plan.label,insufficient:`${plan.label} cost $${plan.cost} from the vehicle's service funds.`},{"system.service":service,items:[boxPatch(box,plan.fields)]});
  if(!saved||saved.cancelled||!boxSaved(actor,box,plan.fields))throw new Error(`${actor.name}: the magazines were not confirmed in the box; check the box and the funds before trying again.`);
  if(actor.system.initialized&&recalculate)await recalculate();
  return `${actor.name}: bought ${plan.label} into ${box.name} for $${plan.cost}; the box and its magazines now weigh ${plan.fields.weight} lb.`;
}

// A mechanic moves rounds from a box to a magazine: a trivial job, free. A failed job moves nothing.
export async function reloadFromBox(actor,payload,person,roll,recalculate) {
  const pick=()=>({box:actor.items.get(payload.box),weapon:actor.items.get(payload.target)});
  const planOf=({box,weapon})=>{
    if(weapon?.type!=="weapon"||weapon.system.personal)throw new Error("Choose the vehicle weapon to reload.");
    if((weapon.system.quantity??1)!==1)throw new Error("Split grouped weapons into individual records first.");
    return planBoxDraw(box,weapon,{round:payload.round,count:payload.count===undefined||payload.count===null||payload.count===""?undefined:Number(payload.count)});
  };
  planOf(pick());
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  maintenanceRequirements({skill,difficulty:"trivial",tools:payload.tools,wounded});
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const attempt=maintenanceAttempt({skill,difficulty:"trivial",tools,dice:(await roll("2d6")).total,wounded});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const {box,weapon}=pick();let plan;
  try{plan=planOf({box,weapon});}catch(error){throw new Error(`The box or the weapon changed while the job was being rolled; nothing was moved. ${error.message}`);}
  const service=serviceOf(actor);
  service.minutes=(service.minutes??0)+attempt.minutes;
  service.log.push({operation:"reloadFromBox",target:weapon.name,itemId:weapon.id,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),rounds:plan.label,cost:0,...attempt});
  const saved=await applyFundsTransaction(actor,{delta:0,kind:"service-reloadFromBox",label:weapon.name},{"system.service":service,...(attempt.success?{items:[boxPatch(box,plan.fields),itemPatch(weapon,plan.weaponPatch)]}:{})});
  if(!saved||saved.cancelled||(attempt.success&&!boxSaved(actor,box,plan.fields)))throw new Error(`${weapon.name}: the reload from the box was not confirmed saved; check the box and the weapon before trying again.`);
  if(attempt.success&&actor.system.initialized&&recalculate)await recalculate();
  const result=attempt.success?`${plan.label} moved from ${box.name}`:`the job failed, and nothing was moved from ${box.name}`;
  return `${weapon.name}: ${result}; ${attempt.total} against ${attempt.threshold}; ${attempt.minutes} minutes recorded${portableShopReport(portableShop)}.`;
}

async function refreshed(vehicle,refresh) {
  try{await refresh?.(vehicle);return "";}
  catch(error){gmNotice(`${vehicle.name}: its performance was not worked out again after a change of cargo (${error.message}).`);return " Its performance was not refreshed; the GM refreshes the vehicle.";}
}

function magazineAccess(person,{vehicleUuid,itemId,profile,clipType},state) {
  const vehicle=vehiclesAboard(person,state,game.actors).find(actor=>actor.uuid===vehicleUuid);
  if(!vehicle)throw new Error("Only someone aboard the vehicle can take a magazine from its bulk ammunition box.");
  if(vehicle.system.destroyed)throw new Error("The vehicle is destroyed.");
  const box=vehicle.items.get(itemId);
  const plan=planBoxMagazineTake(box,{profile,clipType:clipType||"standard"});
  assertCarriedLoadLegal(person,[...person.items.contents,plan.clip],{mode:"addition",geError:limit=>`Make room in the carried load for the magazine; the limit is ${limit} GE.`});
  return {vehicle,box,plan};
}

// Moves one magazine from the vehicle's box to the character's carried items; rolls back the box if the character's
// write fails, or marks the error `committed` if the rollback also fails.
async function transferMagazine(person,{vehicle,box,plan},refresh) {
  const before=boxFields(boxStore(box));
  await savePerson(vehicle,{items:[boxPatch(box,plan.fields)]},()=>boxSaved(vehicle,box,plan.fields),"taking the magazine out of the box");
  try{await addPersonItem(person,plan.clip);}
  catch(error) {
    const stuck=await tryPerson(vehicle,{items:[boxPatch(box,before)]},()=>boxSaved(vehicle,box,before));
    if(stuck) {
      await refreshed(vehicle,refresh);
      throw Object.assign(new Error(`${person.name}: ${plan.label} left ${box.name} in ${vehicle.name} but could not be given to them or put back; the GM adds it by hand.`),{committed:true});
    }
    throw error;
  }
  return refreshed(vehicle,refresh);
}

// A character aboard takes one extra hand-weapon magazine out of an interior bulk ammunition box.
export async function takeMagazineFromBox(person,payload,state,user,{assertMovementComplete,refresh}={}) {
  if(person?.type!=="driver"||!person.testUserPermission(user,"OWNER"))throw new Error("Own this character to take a magazine from cargo.");
  if(!conscious(person.system)||person.system.boarding?.encounter||person.system.personalOperation?.encounter||resting(person.system.pedestrian??{}))throw new Error("This character must be conscious with no other action or rest pending.");
  const access=magazineAccess(person,payload,state);
  if(!state.active) {
    const note=await transferMagazine(person,access,refresh);
    return `${person.name}: ${access.plan.label} taken from ${access.box.name} in ${access.vehicle.name}.${note}`;
  }
  if(payload.phase!==`${state.id}:${state.turn}:${state.phase}`)throw new Error("Use the current encounter phase.");
  const ruleset=activeRuleset(state),perTurn=phasesPerTurn(ruleset);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+perTurn;
  if(person.system.lastFired===key)throw new Error("This character has already used this turn's firing action.");
  await assertMovementComplete(state);
  const operation={kind:AMMO_BOX_MAGAZINE_KIND,owner:person.uuid,encounter:state.id,vehicle:access.vehicle.uuid,item:access.box.id,profile:access.plan.profile,clipType:access.plan.clipType,at},before=beforeOperation([person]);
  await savePerson(person,{"system.personalOperation":replace(operation),"system.lastFired":key},
    ()=>person.system.personalOperation?.kind===AMMO_BOX_MAGAZINE_KIND&&person.system.personalOperation.at===at&&person.system.lastFired===key,"the start of taking a magazine from cargo");
  await holdOperation(before,operation,state);
  return `${person.name}: taking ${access.plan.label} from ${access.box.name} in ${access.vehicle.name}; it is in hand in ${perTurn===5?"five":perTurn} phases.`;
}

// Phase end: clear the operation first so a magazine is never handed over twice.
export async function finishAmmoBoxMagazine(person,operation,state,{refresh}={}) {
  const unsaved=await tryPerson(person,{"system.personalOperation":replace({})},()=>!person.system.personalOperation?.encounter);
  if(unsaved)return {pending:`${person.name}: the end of taking a magazine from cargo ${unsaved}; it stays pending and is tried again at the next phase end.`};
  try {
    if(!conscious(person.system))throw new Error("the character is incapacitated");
    const access=magazineAccess(person,{vehicleUuid:operation.vehicle,itemId:operation.item,profile:operation.profile,clipType:operation.clipType},state);
    const note=await transferMagazine(person,access,refresh);
    return `${person.name}: ${access.plan.label} taken from ${access.box.name} in ${access.vehicle.name}.${note}`;
  }catch(error){return error.committed?error.message:`${person.name}: no magazine was taken from cargo; ${error.publicMessage??error.message}`;}
}
