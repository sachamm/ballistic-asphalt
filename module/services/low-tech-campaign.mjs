// SPDX-License-Identifier: GPL-3.0-only
// Opt-in Dueltrack (1986) pp. 14-17 low-tech campaign setting and ring-mount rotation service.
import {LOW_TECH_SETTING,LOW_TECH_SOURCE,RING_MOUNT_FACINGS,ringMountCanRotate} from "../rules/low-tech-campaign.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {choice} from "../rules/validation.mjs";
import {worldPublications} from "./publications.mjs";
import {assertSupportedRecord} from "./rule-admission.mjs";

const ID = "ballistic-asphalt";
const DUELTRACK = "dueltrack-1986";

export function registerLowTechCampaign(onChange) {
  game.settings.register(ID, LOW_TECH_SETTING, {
    name: "Low-tech campaign rules (Dueltrack, optional)",
    hint: "When on (and Dueltrack is allowed), enables Dueltrack pp. 14-17 low-tech rules: weak bodywork skin, interior pass-through roll (1-2 on 1d6), and interior burst damage to all crew when damage reaches the crew compartment.",
    scope: "world",
    config: worldPublications().has(DUELTRACK),
    type: Boolean,
    default: false,
    onChange
  });
}

export function lowTechCampaignOn() {
  try {
    return worldPublications().has(DUELTRACK) && game.settings.get(ID, LOW_TECH_SETTING) === true;
  } catch {
    return false;
  }
}

// Links an installed weapon to an installed articulated or ring mount between encounters (Dueltrack p. 14).
export async function configureLowTechMount(actor, payload, state, user, {allowed = true, designFor = null, refresh = null} = {}) {
  if (!user?.isGM && !actor.testUserPermission?.(user, "OWNER")) {
    throw new Error("You must own this vehicle to configure its weapon mount.");
  }
  assertSupportedRecord(actor);
  if (actor.type !== "vehicle") throw new Error("Choose a vehicle with an articulated or ring mount.");
  if (state?.active) throw new Error("Configure weapon mounts between encounters.");
  if (!allowed) throw new Error("After the first build, only the GM can change weapon mounts.");
  requireAllowedSource("Low-tech weapon mount", LOW_TECH_SOURCE, worldPublications());
  const mount = actor.items.get(payload.itemId);
  if (!mount || !["articulatedMount", "ringMount"].includes(mount.system.kind) || mount.system.location === "cargo") {
    throw new Error("Choose an installed articulated or ring mount.");
  }
  const weaponId = payload.weaponId ? String(payload.weaponId) : "";
  const updates = [{_id: mount.id, "system.linkMembers": weaponId ? [weaponId] : []}];
  let weaponFacing = null;
  if (weaponId) {
    const weapon = actor.items.get(weaponId);
    if (!weapon || weapon.type !== "weapon" || weapon.system.location === "cargo") {
      throw new Error("Choose an installed weapon to mount.");
    }
    const existing = actor.items.contents.find(item =>
      item.id !== mount.id && ["articulatedMount", "ringMount"].includes(item.system.kind) &&
      item.system.location !== "cargo" && item.system.linkMembers?.includes(weaponId)
    );
    if (existing) throw new Error(`${weapon.name} is already linked to another low-tech mount.`);
    if (mount.system.kind === "ringMount") {
      weaponFacing = RING_MOUNT_FACINGS.includes(mount.system.mount) ? mount.system.mount : "front";
      updates.push({_id: weapon.id, "system.mount": weaponFacing});
    } else if (weapon.system.personal) {
      weaponFacing = RING_MOUNT_FACINGS.includes(payload.facing)
        ? payload.facing
        : RING_MOUNT_FACINGS.includes(weapon.system.mount)
          ? weapon.system.mount
          : "front";
      updates.push({_id: weapon.id, "system.mount": weaponFacing});
    }
  }
  if (designFor) {
    const currentErrors = new Set(designFor().errors ?? []);
    const proposed = actor.items.contents.map(item => {
      const copy = typeof item.toObject === "function" ? item.toObject() : structuredClone(item);
      if (item.id === mount.id) copy.system.linkMembers = weaponId ? [weaponId] : [];
      if (weaponId && item.id === weaponId && weaponFacing) copy.system.mount = weaponFacing;
      return copy;
    });
    const addedErrors = (designFor(proposed).errors ?? []).filter(error => !currentErrors.has(error));
    if (addedErrors.length) throw new Error(addedErrors.join(" "));
  }
  const saved = await actor.update({items: updates});
  if (!saved) throw new Error(`${actor.name}: the mount configuration was not saved.`);
  if (actor.system.initialized && refresh) await refresh();
  return weaponId
    ? `${actor.name}: linked ${actor.items.get(weaponId)?.name ?? "weapon"} to ${mount.name}.`
    : `${actor.name}: cleared ${mount.name}.`;
}

// Swings an installed ring mount up to 90 degrees once per turn during an encounter,
// or sets its starting facing between encounters (Dueltrack p. 14).
export async function rotateRingMount(actor, payload, state, user) {
  if (!user?.isGM && !actor.testUserPermission?.(user, "OWNER")) {
    throw new Error("You must own this vehicle to turn its ring mount.");
  }
  assertSupportedRecord(actor);
  if (actor.type !== "vehicle") throw new Error("Choose a vehicle with a ring mount.");
  requireAllowedSource("Ring mount", LOW_TECH_SOURCE, worldPublications());
  const item = actor.items.get(payload.itemId);
  if (!item || item.system.kind !== "ringMount" || item.system.location === "cargo") {
    throw new Error("Choose an installed ring mount.");
  }
  if (item.system.durability.value <= 0) throw new Error("The ring mount is destroyed.");
  const targetFacing = choice(payload.facing, RING_MOUNT_FACINGS, "ring-mount facing");
  const currentFacing = RING_MOUNT_FACINGS.includes(item.system.mount) ? item.system.mount : "front";
  const key = state?.active ? `${state.id}:${state.turn}` : "";
  if (state?.active) {
    if (actor.system.destroyed) throw new Error("Resolve escape from the destroyed vehicle first.");
    const rotatedThisTurn = actor.system.turnState?.ringMountTurn === key;
    if (!ringMountCanRotate(currentFacing, targetFacing, {rotatedThisTurn})) {
      if (rotatedThisTurn) throw new Error("The ring mount has already been rotated this turn.");
      throw new Error(`A ring mount may swing at most 90 degrees per turn (cannot rotate from ${currentFacing} directly to ${targetFacing}).`);
    }
  }
  const itemUpdates = [{_id: item.id, "system.mount": targetFacing}];
  for (const weaponId of item.system.linkMembers ?? []) {
    const weapon = actor.items.get(weaponId);
    if (weapon && weapon.type === "weapon" && weapon.system.location !== "cargo") {
      itemUpdates.push({_id: weapon.id, "system.mount": targetFacing});
    }
  }
  const update = {items: itemUpdates};
  if (state?.active && targetFacing !== currentFacing) {
    update["system.turnState.ringMountTurn"] = key;
  }
  const saved = await actor.update(update);
  if (!saved) throw new Error(`${actor.name}: the ring mount rotation was not saved.`);
  return `${actor.name}: ring mount turned to face ${targetFacing}.`;
}
