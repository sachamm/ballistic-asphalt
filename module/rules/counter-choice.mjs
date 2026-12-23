// SPDX-License-Identifier: GPL-3.0-only
// Which counter a command acts through when its request names none. Exactly
// one candidate is used. With several, on one scene or across scenes, the
// command can't know which was meant, so it asks for a choice instead of
// taking whichever comes first. A named counter is never second-guessed here.
// `counters` lists the candidates as {scene: scene id}. Returns null or
// {reason, remedy}.
export function counterChoiceBlocker(counters) {
  if(counters.length<2)return null;
  const scenes=new Set(counters.map(counter=>counter.scene)).size;
  return {
    reason:`This record has ${counters.length} counters ${scenes>1?`on ${scenes} scenes`:"on one scene"}, so the command can't tell which one acts.`,
    remedy:"Select the counter that should act on its scene, then send the command again."
  };
}

// Issue #158 (option B, Sacha, 2026-12-23): an encounter records its scene at
// start, and while it runs every command acts through a counter on that scene.
// An encounter saved before scenes were recorded has none and binds nothing.
// Among the candidates, those on the encounter's scene are the ones that count
// when there are any; `counters` is as for counterChoiceBlocker.
export function encounterCandidates(counters,encounterScene) {
  if(!encounterScene)return counters;
  const here=counters.filter(counter=>counter.scene===encounterScene);
  return here.length?here:counters;
}
// Null, or {reason, remedy} when the counter is off the encounter's scene.
export function encounterSceneBlocker({encounterScene,counterScene,sceneName}) {
  if(!encounterScene||counterScene===encounterScene)return null;
  return {
    reason:`The encounter is running on another scene${sceneName?` (${sceneName})`:""}, and this counter isn't on it.`,
    remedy:"Act through this record's counter on the encounter's scene, or end the encounter first."
  };
}
// Null, or {reason, remedy} when the resolving GM's client views another scene
// than the encounter's: Foundry checks walls, sight, active counters and token
// movement on that client's canvas, so nothing is resolved from the wrong scene.
export function gmViewBlocker({encounterScene,viewedScene,sceneName}) {
  if(!encounterScene||viewedScene===encounterScene)return null;
  return {
    reason:`The GM isn't viewing the encounter's scene${sceneName?` (${sceneName})`:""}, and walls, counters and movement there are checked on the GM's view.`,
    remedy:"Once the GM views the encounter's scene, send the command again."
  };
}
