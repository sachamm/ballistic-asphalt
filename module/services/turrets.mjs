// SPDX-License-Identifier: GPL-3.0-only
import {phaseStamp} from "../rules/hazards.mjs";
import {phasesPerTurn} from "../rules/ruleset.mjs";
import {startCrewOperation,mechanismWrite} from "./crew-operation.mjs";
import {activeRuleset} from "./ruleset.mjs";
const clearOperation=()=>new foundry.data.operators.ForcedReplacement({});
// Both mechanisms spend one firing action and complete after five phases.
// A retractable blade shares the position and pending-operation fields only.
const deployable=data=>data.kind==="turret"&&data.popUp||data.kind==="brushcutter"&&data.retractableBlade;
function concealedTurret(actor,id) {
  const turret=actor.items.get(id);
  if(!turret||!deployable(turret.system)||turret.system.location==="cargo")throw new Error("Choose an installed pop-up turret.");
  return turret;
}

export async function configureTurret(actor,payload,state) {
  if(state.active)throw new Error("Set initial turret position between encounters.");
  const turret=concealedTurret(actor,payload.itemId);
  if(typeof payload.raised!=="boolean")throw new Error("Choose the initial turret position.");
  const unsaved=await mechanismWrite(turret.name,()=>turret.update({"system.turretRaised":payload.raised,"system.turretOperation":clearOperation()}),()=>turret.system.turretRaised===payload.raised&&!turret.system.turretOperation?.encounter);
  if(unsaved)throw new Error(`${turret.name}: its initial position ${unsaved}; nothing changed.`);
  return `${turret.name}: initially ${payload.raised?"raised":"concealed"}.`;
}

export async function deployTurret(actor,payload,state,person) {
  const turret=concealedTurret(actor,payload.itemId);
  if(turret.system.durability.value<=0)throw new Error("The turret mechanism is disabled.");
  if(typeof payload.raised!=="boolean")throw new Error("Choose raise or conceal.");
  if(turret.system.turretOperation?.encounter)throw new Error("This turret is already moving.");
  if(turret.system.turretRaised===payload.raised)throw new Error("The turret is already in that position.");
  if(person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
  const ruleset=activeRuleset(state),phases=phasesPerTurn(ruleset);
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+phases,operation=()=>turret.system.turretOperation;
  await startCrewOperation({name:turret.name,
    start:()=>turret.update({"system.turretOperation":new foundry.data.operators.ForcedReplacement({encounter:state.id,at,raised:payload.raised})}),
    started:()=>operation()?.encounter===state.id&&operation().at===at&&operation().raised===payload.raised,
    cancel:()=>turret.update({"system.turretOperation":clearOperation()}),idle:()=>!operation()?.encounter,
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${turret.name}: ${payload.raised?"raising":"concealing"}; completes in ${phases===5?"five":phases} phases.`;
}

export async function finishTurretOperations(actor,state,{reset=false}={}) {
  const reports=[];
  for(const turret of actor.items.filter(item=>deployable(item.system)&&item.system.turretOperation?.encounter)) {
    const operation=turret.system.turretOperation;
    if(reset||operation.encounter!==state.id){await turret.update({"system.turretOperation":clearOperation()});continue;}
    if(operation.at>phaseStamp(state))continue;
    const available=turret.system.location!=="cargo"&&turret.system.durability.value>0;
    // One update of the turret, read back (#35). Unsaved, the operation is still recorded and the next phase end completes it.
    const unsaved=await mechanismWrite(turret.name,()=>turret.update({...(available?{"system.turretRaised":operation.raised}:{}),"system.turretOperation":clearOperation()}),()=>(!available||turret.system.turretRaised===operation.raised)&&!turret.system.turretOperation?.encounter);
    reports.push(unsaved?`${turret.name}: its ${available?(operation.raised?"raised":"concealed"):"cancelled"} state ${unsaved}; it is still moving and completes at a phase end that saves it.`:`${turret.name}: ${available?(operation.raised?"raised":"concealed"):"deployment cancelled; mechanism unavailable"}.`);
  }
  return reports;
}
