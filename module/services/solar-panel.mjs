// SPDX-License-Identifier: GPL-3.0-only
// Solar panels in play (Compendium 1990, p. 91; issue #27): putting them out and taking them in during an encounter,
// the panel a shot is aimed at, and the charge they give between encounters. A hit on a panel that is out is
// applied by damageStation (./earth-station.mjs).
import {PANEL_AIM_MODIFIER,PANEL_SKIES,PANEL_UNITS_PER_HOUR,exposedPanel,panelCharge,panelMoveRecord,panelStatus,workingPanels} from "../rules/solar-panel.mjs";
import {finite} from "../rules/validation.mjs";
import {gasEngineOf} from "../rules/gasoline.mjs";
import {workingBatteries} from "../rules/fuel-supply.mjs";
import {powerSupplyRefusal} from "../rules/power-supply.mjs";
import {confirmedWrite} from "./evening-out.mjs";
import {itemChange} from "./component-hits.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {activeRuleset} from "./ruleset.mjs";

// The panel a shot is aimed at, chosen before any roll or write. Stowed or still coming out, none can be aimed at.
export function targetPanel(actor,state) {
  if(!workingPanels(actor.items.contents).length)throw new Error("The target has no working solar panel.");
  const panel=exposedPanel(actor.items.contents,state,{ruleset:activeRuleset(state)});
  if(!panel)throw new Error("The target's solar panels are not out: stowed, they are behind the top armor.");
  return panel;
}

// A crew member puts every working panel out, or takes every one in. Either takes one turn. One update of the
// vehicle, read back.
export async function deployPanels(actor,payload,state,person,{rejectionText=error=>error?.message??String(error)}={}) {
  if(actor.type!=="vehicle")throw new Error("Put out a solar panel on its vehicle.");
  if(typeof payload.out!=="boolean")throw new Error("Choose put out or take in.");
  const panels=workingPanels(actor.items.contents);
  if(!panels.length)throw new Error("This vehicle has no working solar panel.");
  const ruleset=activeRuleset(state);
  const from=payload.out?"stowed":"deployed",moving=panels.filter(panel=>panelStatus(panel,state,{ruleset})===from);
  if(!moving.length)throw new Error(panels.some(panel=>["deploying","retracting"].includes(panelStatus(panel,state,{ruleset})))?"The solar panels are still moving; wait until they are out or in."
    :payload.out?"The solar panels are already out.":"The solar panels are already stowed.");
  const record=panelMoveRecord(state,payload.out,{ruleset}),ids=moving.map(panel=>panel.id);
  const isSaved=()=>ids.every(id=>{const now=actor.items.get(id)?.system.panelDeploy;return now?.encounter===record.encounter&&now.at===record.at&&now.out===record.out;});
  const saved=await confirmedWrite(()=>actor.update({items:ids.map(id=>itemChange(id,{"system.panelDeploy":new foundry.data.operators.ForcedReplacement({...record})}))}),isSaved);
  if(!saved.saved)throw new Error(`${actor.name}: the solar panels were not ${payload.out?"put out":"taken in"}${saved.error?` (${rejectionText(saved.error)})`:""}; check them before trying again.`);
  const named=ids.length===1?moving[0].name:`${ids.length} solar panels`;
  return payload.out?`${actor.name}: ${person.name} starts putting out ${named}; in one turn ${ids.length===1?"it is":"they are"} out, and then can be aimed at (${PANEL_AIM_MODIFIER}) outside the top armor.`
    :`${actor.name}: ${person.name} starts taking in ${named}; ${ids.length===1?"it is":"they are"} behind the top armor again in one turn.`;
}

// Between encounters: hours of daylight with the panels out. Free; the charge and the service record are one update.
// performService has checked the requester and that no encounter is running.
export async function solarCharge(actor,payload) {
  const items=actor.items.contents,panels=workingPanels(items).length;
  if(!panels)throw new Error("This vehicle has no working solar panel.");
  const {value,max}=actor.system.power??{};
  // The charge goes to what holds the vehicle's power units: a working plant, or an engined vehicle's beam batteries.
  if(gasEngineOf(items)){if(!workingBatteries(items)||!(max>0))throw new Error("A combustion-engined vehicle's solar panels charge its laser batteries, and it has none working.");}
  else{const refusal=powerSupplyRefusal(actor.system,items);if(refusal)throw new Error(refusal);}
  if(value>=max)throw new Error("The power units are fully charged.");
  const hours=finite(payload.hours,"Hours of daylight"),sky=payload.sky??"clear";
  const charge=panelCharge({panels,hours,sky,value,max});
  if(charge.units<1)throw new Error(`${hours} ${hours===1?"hour":"hours"} under a ${PANEL_SKIES[sky].label} gives less than one power unit; record a longer stretch.`);
  const service=foundry.utils.deepClone(actor.system.service??{minutes:0,log:[],salvaged:[]});
  service.log??=[];
  const label=`${charge.units} power ${charge.units===1?"unit":"units"} from ${panels===1?"1 solar panel":`${panels} solar panels`}, ${hours} ${hours===1?"hour":"hours"} of daylight, ${PANEL_SKIES[sky].label}`;
  // Waiting in the sun is not a mechanic's time, so only the log line has its minutes, as for a trip.
  service.log.push({operation:"solarCharge",target:label,cost:0,minutes:charge.minutes,success:true});
  await applyFundsTransaction(actor,{delta:0,kind:"service-solarCharge",label},{"system.service":service,"system.power.value":charge.value});
  if(actor.system.power.value!==charge.value)throw new Error(`${actor.name}: the solar charge was not confirmed saved; check its charge before trying again.`);
  return `${actor.name}: ${label}; ${charge.value} of ${max} now${charge.made>charge.units?" (full)":""}. ${panels*PANEL_UNITS_PER_HOUR*PANEL_SKIES[sky].share} power units an hour.`;
}
