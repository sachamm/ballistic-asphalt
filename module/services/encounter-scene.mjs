// SPDX-License-Identifier: GPL-3.0-only
// The scene an encounter runs on (issue #158, option B). `start` records the
// scene its participants were taken from; while the encounter runs, commands
// act through counters on that scene and phase processing reads it. An
// encounter saved before scenes were recorded has no scene: it keeps the
// earlier behaviour until it is restarted, running on the primary GM's viewed
// scene, and binds no command to a scene.

// The recorded scene id of an active encounter, or null.
export const recordedEncounterScene=state=>state?.active&&typeof state.scene==="string"&&state.scene?state.scene:null;
// The primary GM's viewed scene, read the same way on every client: the GM's
// own canvas on its client, the scene that GM reports viewing elsewhere.
export const viewedEncounterScene=()=>{const gm=globalThis.game?.users?.activeGM;return (gm&&gm.id!==globalThis.game?.user?.id?gm.viewedScene:globalThis.canvas?.scene?.id)??null;};
// The scene the encounter runs on: the recorded one, or for an encounter
// without one, the primary GM's viewed scene.
export const encounterSceneId=state=>recordedEncounterScene(state)??viewedEncounterScene();
export const sceneById=id=>id?globalThis.game?.scenes?.get?.(id)??(globalThis.canvas?.scene?.id===id?globalThis.canvas.scene:null):null;
// The Scene document phase processing reads; null when a recorded scene is gone.
export const encounterScene=state=>{const id=recordedEncounterScene(state);return id?sceneById(id):globalThis.canvas?.scene??null;};
