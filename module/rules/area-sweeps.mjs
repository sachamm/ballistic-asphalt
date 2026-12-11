// SPDX-License-Identifier: GPL-3.0-only
import {PRESETS} from "../data/equipment.mjs";
import {weaponType} from "./equipment.mjs";
import {choice,finite} from "./validation.mjs";

export const AREA_SWEEP_MAX_SPAN = 1;
export const MINE_BURST_RADIUS = 1;

export function areaEffectWeapon(data) {
  if (!data) return false;
  if (data.areaEffect === true) return true;
  return Object.values(PRESETS).some(preset => preset.system.areaEffect === true && weaponType(preset.system) === weaponType(data));
}

export function areaSweepDamage(rolledDamage, {flamethrower = false} = {}) {
  finite(rolledDamage, "Rolled sweep damage", {min: 0, integer: true});
  if (rolledDamage === 0) return 0;
  return flamethrower ? rolledDamage : Math.ceil(rolledDamage / 2);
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

function isContiguousSelection(targets, selectedSet) {
  if (selectedSet.size <= 1 || selectedSet.size === targets.length) return true;
  // Find the principal axis (farthest pair in the cluster).
  let a = targets[0], b = targets[1], maxDist = -1;
  for (let i = 0; i < targets.length; i++) {
    for (let j = i + 1; j < targets.length; j++) {
      const d = Math.hypot(targets[i].x - targets[j].x, targets[i].y - targets[j].y);
      if (d > maxDist) { maxDist = d; a = targets[i]; b = targets[j]; }
    }
  }
  if (maxDist <= 1e-8) return true;
  const ux = (b.x - a.x) / maxDist, uy = (b.y - a.y) / maxDist;
  const projections = targets.map(t => ({
    id: t.id,
    along: (t.x - a.x) * ux + (t.y - a.y) * uy,
    across: Math.abs(-(t.x - a.x) * uy + (t.y - a.y) * ux)
  }));
  const maxAcross = Math.max(...projections.map(p => p.across));
  if (maxAcross <= 0.25 + 1e-8) {
    // Collinear/line cluster (e.g. Classic p. 28 example): selected victims must form a contiguous slice.
    projections.sort((p1, p2) => p1.along - p2.along);
    const indices = projections.map((p, idx) => selectedSet.has(p.id) ? idx : -1).filter(idx => idx >= 0);
    return indices.at(-1) - indices[0] + 1 === indices.length;
  }
  // 2D cluster: selected victims must be connected without skipping over closer unselected victims.
  const selected = targets.filter(t => selectedSet.has(t.id));
  const visited = new Set([selected[0].id]);
  const queue = [selected[0]];
  // Adjacent threshold is the maximum nearest-neighbor distance within the whole cluster.
  let maxNearest = 0;
  for (const t of targets) {
    let nearest = Infinity;
    for (const other of targets) {
      if (other.id === t.id) continue;
      nearest = Math.min(nearest, Math.hypot(t.x - other.x, t.y - other.y));
    }
    if (Number.isFinite(nearest)) maxNearest = Math.max(maxNearest, nearest);
  }
  const threshold = Math.max(0.5, maxNearest) + 1e-8;
  while (queue.length) {
    const current = queue.shift();
    for (const next of selected) {
      if (visited.has(next.id)) continue;
      if (Math.hypot(current.x - next.x, current.y - next.y) <= threshold) {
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
