// SPDX-License-Identifier: GPL-3.0-only
import {PRESETS} from "../data/equipment.mjs";
import {weaponType} from "./equipment.mjs";
import {choice,finite} from "./validation.mjs";

export const AREA_SWEEP_MAX_SPAN = 1;
export const MINE_BURST_RADIUS = 1;

export function areaEffectWeapon(data) {
  if (!data) return false;
  if (typeof data.areaEffect === "boolean") return data.areaEffect;
  return Object.values(PRESETS).some(preset => preset.system.areaEffect === true && weaponType(preset.system) === weaponType(data));
}

// A sweep halves the damage each person takes, except from a flamethrower (Classic) or antipersonnel rounds, which
// do full damage to everyone in the area (Compendium 1990, p. 80).
export function areaSweepDamage(rolledDamage, {flamethrower = false, antipersonnel = false} = {}) {
  finite(rolledDamage, "Rolled sweep damage", {min: 0, integer: true});
  if (rolledDamage === 0) return 0;
  return flamethrower || antipersonnel ? rolledDamage : Math.ceil(rolledDamage / 2);
}

export function validateSweepCluster(targets) {
  if (!Array.isArray(targets) || targets.length < 2) {
    throw new Error("An area-effect sweep requires at least two pedestrian targets.");
  }
  const seen = new Set();
  const normalized = targets.map(target => {
    if (!target || typeof target.id !== "string" || !target.id) throw new Error("Each sweep target needs an identifier.");
    if (seen.has(target.id)) throw new Error("List each pedestrian target once in an area-effect sweep.");
    seen.add(target.id);
    return {
      id: target.id,
      x: finite(target.x, "Target X"),
      y: finite(target.y, "Target Y"),
      ownerId: String(target.ownerId ?? "")
    };
  });
  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const distance = Math.hypot(normalized[i].x - normalized[j].x, normalized[i].y - normalized[j].y);
      if (distance > AREA_SWEEP_MAX_SPAN + 1e-8) {
        throw new Error("All area-effect sweep targets must stand within one inch of one another.");
      }
    }
  }
  return normalized;
}

function areAdjacentInCluster(u, v, targets) {
  const dx = u.x - v.x, dy = u.y - v.y;
  const distSq = dx * dx + dy * dy;
  if (distSq <= 1e-16) return true;
  for (const w of targets) {
    if (w.id === u.id || w.id === v.id) continue;
    const uwSq = (u.x - w.x) ** 2 + (u.y - w.y) ** 2;
    const wvSq = (w.x - v.x) ** 2 + (w.y - v.y) ** 2;
    if (uwSq <= 1e-16 || wvSq <= 1e-16) continue;
    if (uwSq + wvSq <= distSq + 1e-8) return false;
  }
  return true;
}

function isContiguousSelection(targets, selectedSet) {
  if (selectedSet.size <= 1 || selectedSet.size === targets.length) return true;
  const selected = targets.filter(t => selectedSet.has(t.id));
  const visited = new Set([selected[0].id]);
  const queue = [selected[0]];
  while (queue.length) {
    const current = queue.shift();
    for (const next of selected) {
      if (visited.has(next.id)) continue;
      if (areAdjacentInCluster(current, next, targets)) {
        visited.add(next.id);
        queue.push(next);
      }
    }
  }
  return visited.size === selected.length;
}

export function validateCasualtySelection(targets, hitCount, selectedIds, {chooser = "defender", contested = false} = {}) {
  const cluster = validateSweepCluster(targets);
  finite(hitCount, "Sweep hit count", {min: 0, max: cluster.length, integer: true});
  choice(chooser, ["defender", "attacker"], "casualty chooser");
  if (!Array.isArray(selectedIds)) throw new Error("Provide the selected casualty identifiers.");
  const owners = new Set(cluster.map(t => t.ownerId));
  const multiOwner = owners.size > 1;
  if (contested && !multiOwner) {
    throw new Error("Attacker casualty selection applies only when multiple players' pedestrians cannot agree.");
  }
  if (contested && chooser !== "attacker") {
    throw new Error("When multiple owners cannot agree, the attacker chooses the victims.");
  }
  if (!contested && chooser !== "defender") {
    throw new Error("The defender chooses which adjacent pedestrians are hit.");
  }
  const unique = new Set(selectedIds);
  if (unique.size !== selectedIds.length || selectedIds.length !== hitCount) {
    throw new Error(`Select exactly ${hitCount} unique casualty target${hitCount === 1 ? "" : "s"}.`);
  }
  const validIds = new Set(cluster.map(t => t.id));
  for (const id of unique) {
    if (!validIds.has(id)) throw new Error("Select casualties only from the swept pedestrian group.");
  }
  if (!isContiguousSelection(cluster, unique)) {
    throw new Error("Selected area-sweep casualties must stand next to each other.");
  }
  return [...unique];
}
