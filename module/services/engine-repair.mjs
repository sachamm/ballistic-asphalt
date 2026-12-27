// SPDX-License-Identifier: GPL-3.0-only
// Repairing one fault of a combustion engine between encounters (issue #28; Compendium 1990 p. 53, Dueltrack 1986
// p. 9). performService has checked the requester, the mechanic and the tools. Every die is rolled first; the engine
// is then read again, and the fault's removal, the service record and the payment are one update of the vehicle,
// read back before anything is reported.
import {choice} from "../rules/validation.mjs";
import {gasEngineItem,engineFaults,engineRuined} from "../rules/gasoline.mjs";
import {DUELTRACK,ENGINE_FAULT_NAMES,faultRepair,faultRepairCost} from "../rules/engine-repair.mjs";
import {funnyCarRepairBonus} from "../rules/drag-racing.mjs";
import {plantPrice} from "../rules/construction.mjs";
import {maintenanceAttempt,maintenanceRequirements} from "../rules/maintenance.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {portableShopReport} from "../rules/portable-shop.mjs";
import {resolvePortableShop} from "./portable-shop.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {itemPatch} from "./person-update.mjs";
import {worldPublications} from "./publications.mjs";

// The engine and its fault as they stand now, or a refusal in plain words.
function faultOf(actor,payload) {
  const engine=actor.items.get(payload.target);
  if(!engine||!gasEngineItem(engine)||engine.system.location==="cargo")throw new Error("Choose the vehicle's installed combustion engine.");
  if(engineRuined(engine)||engine.system.durability.value<=0)throw new Error("This engine is ruined or destroyed: its faults cannot be repaired. Replace it, or jury-rig a destroyed one.");
  const key=choice(payload.fault,Object.keys(ENGINE_FAULT_NAMES),"engine fault"),faults=engineFaults(engine);
  if(!faults.some(fault=>fault.key===key))throw new Error(`This engine has no ${ENGINE_FAULT_NAMES[key].toLowerCase()} to repair.`);
  return {engine,key,faults};
}

export async function repairEngineFault(actor,payload,person,roll,recalculate) {
  const {key}=faultOf(actor,payload),name=ENGINE_FAULT_NAMES[key],spec=faultRepair(key,{dueltrack:worldPublications().has(DUELTRACK)});
  if(spec.garage&&payload.tools!=="garage")throw new Error(`${name}: this repair can be done only in a garage. Choose garage tools.`);
  const skill=characterSkill(person.system,"mechanic"),wounded=person.system.health.value===2;
  maintenanceRequirements({skill,difficulty:spec.difficulty,tools:payload.tools,wounded});
  const price=plantPrice(actor.system.design.plant,actor.system.design.engineMods??[]),{most}=faultRepairCost(spec,price);
  // The price may depend on a die, so the funds must cover the most it can come to before anything is rolled.
  const short=amount=>`${name}: the repair may cost up to $${amount} from the vehicle's service funds.`;
  if(fundsBalance(actor.system.service)<most)throw new Error(short(most));
  const {tools,portableShop}=await resolvePortableShop(actor,person,payload.tools,roll);
  const costDie=spec.shareDie?(await roll("1d6")).total:null;
  const attempt=maintenanceAttempt({skill,difficulty:spec.difficulty,tools,dice:(await roll("2d6")).total,wounded,bonus:funnyCarRepairBonus(actor.system.design.body)});
  // Read again after the rolls; the update is built from this read with no wait before it is saved.
  const {engine,faults}=faultOf(actor,payload),{cost}=faultRepairCost(spec,price,costDie),paid=attempt.success?cost:0;
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];service.minutes=(service.minutes??0)+attempt.minutes;
  const target=`${engine.name}: ${name.toLowerCase()}`;
  service.log.push({operation:"repairFault",target,fault:key,mechanicId:person.id,...payload.work,tools,...(portableShop?{portableShop}:{}),...(costDie===null?{}:{costDie}),cost:paid,...attempt});
  const left=faults.filter(fault=>fault.key!==key);
  // A repaired fuel fault lets a stopped engine start again.
  const patches=attempt.success?[itemPatch(engine,{"system.gas.faults":left,...(!left.length?{"system.gas.tripFraction":0}:{}),...(key==="fuel"?{"system.gas.stalled":false}:{})})]:[];
  const result=await applyFundsTransaction(actor,{delta:-paid,kind:"service-repairFault",label:target,insufficient:short(cost)},{"system.service":service,...(patches.length?{items:patches}:{})});
  const saved=!result?.cancelled&&actor.system.service?.log?.length===service.log.length&&(!attempt.success||!engineFaults(engine).some(fault=>fault.key===key));
  if(!saved)throw new Error(`${target}: the repair could not be saved (the update was refused); nothing changed.`);
  // A transmission fault's lost speed comes back with its repair.
  if(attempt.success)await recalculate?.();
  return `${target}: repair ${attempt.success?"succeeded":"failed"}; ${attempt.total} against ${attempt.threshold}; ${attempt.minutes} minutes recorded${paid?`; $${paid} paid`:""}${portableShopReport(portableShop)}.`;
}
