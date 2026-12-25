// SPDX-License-Identifier: GPL-3.0-only
// Reads the in-memory gameplay fixture into plain data for the #95 shadow planner.
import {documents,scene,saved} from "./gameplay-fixture.mjs";
import {worldSnapshot} from "./architecture-capture.mjs";
import {gatherVehicleMove} from "../../module/services/gameplay.mjs";
import {handlingEquipmentFields,operationalItems} from "../../module/services/equipment.mjs";
import {verifyNativeTokenMovement} from "../../module/services/native-token-movement.mjs";
import {canonical} from "../../experiments/architecture/effect-replay.mjs";
import {planShadowMovement,verifyShadowMovement} from "../../experiments/architecture/shadow-movement.mjs";

// Saved form: absent optional fields are not stored keys.
const persisted=value=>JSON.parse(JSON.stringify(value));

function readFixture(actor,source,user) {
  if(scene!==canvas.scene || game.users.activeGM!==game.user || documents.get(actor.uuid)!==actor
    || !source || source.actor!==actor || scene.tokens.get(source.id)!==source || !source.testUserPermission(user,"OWNER"))
    throw new Error("Shadow source or permission changed.");
  if(scene.walls?.size || saved.participants.some(uuid=>!documents.has(uuid)))
    throw new Error("Unsupported scene or missing participant.");
  // The adapter would first save a handling refresh, which this plan does not model.
  if(handlingEquipmentFields(actor,operationalItems(actor)))throw new Error("Handling refresh required.");
  return persisted({initial:worldSnapshot(),context:{actor:actor.uuid,token:source.uuid,scene:scene.id,grid:scene.grid,
    requester:user.id,authority:game.user.id,regions:scene.regions.contents.map(region=>region.toObject(true)),
    tokens:scene.tokens.contents.map(token=>({uuid:token.uuid,actor:token.actor.uuid,source:token.toObject(true)}))}});
}

export async function shadowInput(actor,payload,user) {
  const request=structuredClone(payload),source=documents.get(request.tokenUuid),before=readFixture(actor,source,user);
  const {snapshot}=await gatherVehicleMove(actor,request,user);
  const after=readFixture(actor,source,user);
  if(canonical(before)!==canonical(after))throw new Error("Shadow inputs changed during capture.");
  return {version:1,actorUuid:actor.uuid,payload:request,snapshot:persisted(snapshot),...after};
}

export async function shadowPreview(actor,payload,user,prior) {
  const input=await shadowInput(actor,payload,user);
  const plan=prior ? verifyShadowMovement(prior,input) : planShadowMovement(input);
  verifyNativeTokenMovement(documents.get(input.payload.tokenUuid),plan.result.patch);
  return plan;
}
