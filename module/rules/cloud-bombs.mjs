// SPDX-License-Identifier: GPL-3.0-only
// The bursting smoke bomb (Compendium, second edition, 1990, p. 79; issue #27): one shot that lays a heavy-duty
// smoke cloud. If its roll succeeds, the cloud bursts two phases later: two dice to everything in or touching it,
// as a flame cloud burns what is in it, and one die to people within 2 inches. If the roll fails it is plain smoke.
// Our readings are in docs/rules-sources.md. Pure rules.
import {phaseStamp} from "./hazards.mjs";
export const CLOUD_BOMB_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:79});
export const CLOUD_BOMB_TO_HIT=6;
// Phases from laying to the burst.
export const CLOUD_BOMB_FUSE=2;
// Rolled once for each armor facing and each tire of a vehicle in or touching the cloud, and once for each person there.
export const CLOUD_BOMB_DAMAGE="2d6";
// People this near the cloud's centre, and not in it, take one die.
export const CLOUD_BOMB_BURST_RADIUS=2;
export const isCloudBomb=data=>data?.cloudBomb===true;
// The roll that decides whether the charge mixes: two dice with nothing added.
export const cloudBombMixes=dice=>dice>=CLOUD_BOMB_TO_HIT;
// What a live cloud's field record carries: the encounter it was laid in and the phase at whose end it bursts.
export const cloudBombRecord=state=>({cloudBomb:{encounter:state.id,bursts:phaseStamp(state)+CLOUD_BOMB_FUSE}});
// Whether a field bursts at the end of this phase. The caller keeps the ids of fields that already have.
export function cloudBombDue(hazard,state) {
  const record=hazard?.cloudBomb;
  return Boolean(record&&typeof record==="object"&&record.encounter===state.id&&Number.isSafeInteger(record.bursts)&&phaseStamp(state)>=record.bursts);
}
