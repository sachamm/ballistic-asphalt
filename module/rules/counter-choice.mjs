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
