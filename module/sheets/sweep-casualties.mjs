// SPDX-License-Identifier: GPL-3.0-only
// What a sheet shows for area sweeps that wait on a casualty choice (issue #36). A sweep that hit some but not all of a group blocks the phase
// from ending until the defender picks who is hit (module/services/area-sweeps.mjs); this mirrors that service's own admission, read-only.
// state: the encounter. actorUuid: the sheet's actor. user: {isGM}. owns(actorUuid): whether the user owns that actor.
// Returns one view per pending sweep this actor is in (as a swept pedestrian or as the firing vehicle), in the encounter's order.
// mode: "defender" (owns every swept pedestrian, or the GM), "attacker" (the GM let the attacker choose) or "" (nothing to choose here).
// nameOf(tokenUuid): a counter's name, for a sweep saved without names.
export function sweepCasualtyViews({state, actorUuid, user, owns, nameOf = () => undefined, prefix = "sweep"}) {
  if (!state?.active || !Array.isArray(state.pendingSweeps)) return [];
  const views = [];
  for (const sweep of state.pendingSweeps) {
    const targets = Array.isArray(sweep?.targets) ? sweep.targets : [];
    if (typeof sweep?.id !== "string" || !targets.length || !sweep.actors) continue;
    const victim = targets.some(target => sweep.actors[target.id] === actorUuid), attacker = sweep.attackerUuid === actorUuid;
    if (!victim && !attacker) continue;
    const gm = user?.isGM === true, several = new Set(targets.map(target => target.ownerId)).size > 1;
    const ownsAll = targets.every(target => owns(sweep.actors[target.id]));
    const mode = gm || (victim && ownsAll) ? "defender" : attacker && sweep.contestedAuthorized === true && owns(actorUuid) ? "attacker" : "";
    const hits = sweep.hits, people = hits === 1 ? "pedestrian" : "pedestrians";
    const hit = `${sweep.weaponName ?? "An area weapon"} hit ${hits} of the ${targets.length} pedestrians standing together.`;
    const rule = `Choose exactly ${hits} ${people}${hits === 1 ? "" : " who stand next to each other"}; each takes the damage shown at the end of the phase. The phase cannot end until this is done.`;
    const summary = mode === "defender" ? `${hit} ${rule}`
      : mode === "attacker" ? `${hit} The owners could not agree, so the attacker chooses. ${rule}`
      : victim && sweep.contestedAuthorized === true ? `${hit} The owners could not agree, so the GM has let the attacker choose who is hit. The phase cannot end until this is done.`
      : victim && several ? `${hit} The swept pedestrians belong to different players: agree who is hit and ask the GM to enter it. If you cannot agree, the GM lets the attacker choose. The phase cannot end until this is done.`
      : `${hit} Waiting for the defender to choose who is hit. The phase cannot end until this is done.`;
    views.push({
      id: sweep.id, mode, choose: mode !== "", gm, summary, helpId: `${prefix}-${sweep.id}-help`,
      legend: `Casualties (${hits} of ${targets.length})`,
      canAuthorize: gm && several && sweep.contestedAuthorized !== true,
      targets: targets.map(target => ({id: target.id, name: sweep.names?.[target.id] ?? target.name ?? nameOf(target.id) ?? "Pedestrian", damage: sweep.victimDamage?.[target.id] ?? sweep.perVictimDamage ?? 0}))
    });
  }
  return views;
}
// The command payload for a view's chosen targets.
export const sweepCasualtyPayload = (view, selected) => ({sweepId: view.id, selectedTargetUuids: selected, ...(view.mode === "attacker" ? {contested: true} : {})});
