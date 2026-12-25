// SPDX-License-Identifier: GPL-3.0-only
import {phaseStamp} from "../rules/hazards.mjs";
import {startCrewOperation} from "./crew-operation.mjs";
const clearOperation=()=>new foundry.data.operators.ForcedReplacement({});
function concealedTurret(actor,id) {
  const turret=actor.items.get(id);
  if(!turret||turret.system.kind!=="turret"||!turret.system.popUp||turret.system.location==="cargo")throw new Error("Choose an installed concealed turret.");
  return turret;
}

export async function configureTurret(actor,payload,state) {
  if(state.active)throw new Error("Set initial turret position between encounters.");
  const turret=concealedTurret(actor,payload.itemId);
  if(typeof payload.raised!=="boolean")throw new Error("Choose the initial turret position.");
  await turret.update({"system.turretRaised":payload.raised,"system.turretOperation":clearOperation()});
  return `${turret.name}: initially ${payload.raised?"raised":"concealed"}.`;
}

export async function deployTurret(actor,payload,state,person) {
  const turret=concealedTurret(actor,payload.itemId);
  if(turret.system.durability.value<=0)throw new Error("The turret mechanism is disabled.");
  if(typeof payload.raised!=="boolean")throw new Error("Choose raise or conceal.");
  if(turret.system.turretOperation?.encounter)throw new Error("This turret is already moving.");
  if(turret.system.turretRaised===payload.raised)throw new Error("The turret is already in that position.");
  if(person.system.lastFired===`${state.id}:${state.turn}`)throw new Error("This crew member has already acted this turn.");
  const key=`${state.id}:${state.turn}`,at=phaseStamp(state)+5,operation=()=>turret.system.turretOperation;
  await startCrewOperation({name:turret.name,
    start:()=>turret.update({"system.turretOperation":new foundry.data.operators.ForcedReplacement({encounter:state.id,at,raised:payload.raised})}),
    started:()=>operation()?.encounter===state.id&&operation().at===at&&operation().raised===payload.raised,
    cancel:()=>turret.update({"system.turretOperation":clearOperation()}),idle:()=>!operation()?.encounter,
    spend:()=>person.update({"system.lastFired":key}),spent:()=>person.system.lastFired===key});
  return `${turret.name}: ${payload.raised?"raising":"concealing"}; completes in five phases.`;
}

export async function finishTurretOperations(actor,state,{reset=false}={}) {
  const reports=[];
  for(const turret of actor.items.filter(item=>item.system.kind==="turret"&&item.system.popUp&&item.system.turretOperation?.encounter)) {
    const operation=turret.system.turretOperation;
    if(reset||operation.encounter!==state.id){await turret.update({"system.turretOperation":clearOperation()});continue;}
    if(operation.at>phaseStamp(state))continue;
    const available=turret.system.location!=="cargo"&&turret.system.durability.value>0;
    await turret.update({...(available?{"system.turretRaised":operation.raised}:{}),"system.turretOperation":clearOperation()});
    reports.push(`${turret.name}: ${available?(operation.raised?"raised":"concealed"):"deployment cancelled; mechanism unavailable"}.`);
  }
  return reports;
}
