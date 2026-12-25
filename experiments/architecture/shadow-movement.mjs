// SPDX-License-Identifier: GPL-3.0-only
// Isolated comparison for issue #95 on public test data; never imported by module/.
// Plans the saved writes of one ordinary straight move from plain data alone, so
// the plan can be compared with what the document adapter really saves.
import {planVehicleMove} from "../../module/rules/move-plan.mjs";
import {validateEncounterRules,validateRulesContext} from "../../module/rules/profiles.mjs";
import {canonical} from "./effect-replay.mjs";
import {validateData} from "./recovery-v2.mjs";

const FIELDS="actorUuid,context,initial,payload,snapshot,version";
// Saved turn-state records whose move has further writes or another route.
const FOLLOW_ONS=["airborne","crash","special","edgeCorner"];

function freeze(value) {
  if(value && typeof value==="object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function requireInput(condition,message) {
  if(!condition)throw new Error(message);
}

// Input is the trusted fixture adapter's saved data, never a client request:
// - initial: each document's saved value by UUID, and the encounter as "Encounter"
// - snapshot: the movement inputs the runtime gathered for the same move
// - context: identities and the scene grid
// The whole input is kept as the read set, to compare with a later gathering.
export function planShadowMovement(input) {
  validateData(input);
  const readSet=canonical(input),parsed=JSON.parse(readSet);
  requireInput(parsed?.version===1 && Object.keys(parsed).sort().join(",")===FIELDS,"Unsupported shadow snapshot.");
  for(const key of ["payload","snapshot","initial","context"])requireInput(parsed[key] && typeof parsed[key]==="object","Unsupported shadow snapshot.");
  const {version,actorUuid,payload,snapshot,initial,context}=parsed,{tokenUuid}=payload;
  requireInput(payload.kind==="straight" && Object.keys(payload).sort().join(",")==="distance,kind,phase,tokenUuid",
    "Only an explicit straight step is supported.");
  const state=initial.Encounter,actor=initial[actorUuid],token=initial[tokenUuid];
  requireInput(state && actor && token && actorUuid!==tokenUuid && context.actor===actorUuid && context.token===tokenUuid,
    "Missing shadow fixture identity.");
  requireInput(state.active===true && state.participants.includes(actorUuid) && !actor.system.destroyed
    && payload.phase===`${state.id}:${state.turn}:${state.phase}` && snapshot.phase===state.phase,"Changed encounter or phase.");
  // This also refuses private-information play.
  validateEncounterRules(state.rules);
  for(const record of Object.values(initial))if(record.system)validateRulesContext(record.system.rules);

  // The snapshot must describe the saved records the effects are built from.
  const {system}=actor,{local,geometry,positionProjection}=snapshot;
  const current=system.turnState.phase===payload.phase ? system.turnState
    : {...system.turnState,phase:payload.phase,spent:0,maneuvered:false,maneuver:0};
  requireInput(canonical(local)===canonical(current) && snapshot.speed===system.speed && snapshot.body===system.design.body
    && canonical(snapshot.conditions??null)===canonical(system.conditions??null),"Changed vehicle preparation.");
  const {size,distance}=context.grid,scale=size*15/distance;
  requireInput(Number.isFinite(scale) && scale>0 && geometry.scale===scale && positionProjection.scale===scale
    && positionProjection.offsetX===token.width*size/2 && positionProjection.offsetY===token.height*size/2
    && geometry.pose.x===(token.x+positionProjection.offsetX)/scale
    && geometry.pose.y===(token.y+positionProjection.offsetY)/scale
    && geometry.pose.rotation===token.rotation,"Changed counter projection.");
  // Anything that would add a write, a roll or another route is out of scope.
  requireInput(FOLLOW_ONS.every(key=>local[key]==null) && !snapshot.zones.length && !snapshot.terrainRegions.length
    && snapshot.unmarkedGround==null && !system.design.sidecar && !system.straddling && !snapshot.wheelDisabled
    && snapshot.driverAvailable && !snapshot.driverBusy && !snapshot.driverBlinded,"Unsupported follow-on or driver state.");

  const move=planVehicleMove(snapshot,payload);
  requireInput(move.version===2 && !move.special && !move.airborne && move.difficulty===0,"Unrepresented movement consequences.");
  const turnState={...local,...move.spent,heading:geometry.pose.rotation,
    maneuver:Math.max(local.maneuver??0,move.difficulty),trace:[...(local.trace??[]),...move.path]};
  // In the order the adapter saves them. The encounter writer also gives each
  // save a new random writeId, which no plan can know, so it is left as it was.
  const effects=[
    {target:actorUuid,before:actor,after:{...actor,system:{...system,turnState}}},
    {target:tokenUuid,before:token,after:{...token,...move.tokenPatch}},
    {target:"Encounter",before:state,after:{...state,movementStarted:true,revision:(state.revision??0)+1}}
  ];
  return freeze({version,readSet,initial,effects,random:[],result:{patch:move.tokenPatch,spent:move.spent}});
}

// The records after the first `count` effects.
export function shadowPrefix(plan,count) {
  return {...plan.initial,...Object.fromEntries(plan.effects.slice(0,count).map(effect=>[effect.target,effect.after]))};
}

export function verifyShadowMovement(plan,freshInput) {
  const fresh=planShadowMovement(freshInput);
  requireInput(plan.readSet===fresh.readSet,"Shadow movement changed. Gather a new preview.");
  requireInput(canonical(plan)===canonical(fresh),"Shadow plan does not match its inputs.");
  return fresh;
}
