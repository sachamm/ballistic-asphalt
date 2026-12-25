// SPDX-License-Identifier: GPL-3.0-only
import {test} from "node:test";
import assert from "node:assert/strict";
import {INSTALLABLE_PRESETS, searchEquipment} from "../module/data/equipment.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {SUPPORTED_LAUNCHER_GRENADES} from "../module/rules/grenade-launcher.mjs";
import {
  BLOCKED_STATUS_GRENADES,
  CLASSIC_EQUIPMENT_GATES,
  equipmentGateFor,
  isSpecialActionAllowed,
  assertSpecialActionAllowed,
  isGrenadePayloadExposed,
  auditEquipmentPresets,
  searchReadyEquipment
} from "../module/rules/equipment-gating.mjs";

test("auditEquipmentPresets verifies all Classic installable presets are classified and no blocked status grenades are exposed", () => {
  const report = auditEquipmentPresets();
  assert.equal(report.ok, true, report.errors.join("; "));
  assert.equal(report.totalPresets, Object.keys(INSTALLABLE_PRESETS).length);
  assert.deepEqual(report.unclassifiedPresets, []);
  assert.deepEqual(report.exposedBlockedGrenades, []);
  assert.deepEqual(report.invalidGateEntries, []);
  assert.deepEqual(report.partiallyGatedPresets, ["vehicleComputer"]);
  assert.equal(report.readyOnlyCount, report.totalPresets - 1);
  assert.equal(Object.keys(CLASSIC_EQUIPMENT_GATES).length, Object.keys(INSTALLABLE_PRESETS).length);
});

test("special-action readiness allows implemented equipment actions and fails closed on gated or mismatched actions", () => {
  for (const [presetId, actionId] of [
    ["gun", "standardFire"],
    ["infraredHeavyLaser", "standardFire"],
    ["flame", "standardFire"],
    ["improvedMine", "dropHazard"],
    ["remoteMine", "detonateMines"],
    ["dualImprovedMine", "detonateMines"],
    ["spikeProjector", "projectSpikes"],
    ["grenadeLauncher", "loadGrenadeLauncher"],
    ["grenadeLauncher", "fireGrenadeLauncher"],
    ["popup2", "toggleConcealedTurret"],
    ["wheelguard", "configureWheelguard"],
    ["guardActuator", "toggleWheelguardPair"],
    ["vehicleComputer", "assignAiming"],
    ["smartLink", "configureLink"],
    ["safetySeat", "configureSeat"],
    ["jettisonJoining", "jettisonSidecar"],
    ["rollCage", "passive"],
    ["cycleBlades", "passive"]
  ]) {
    const verdict = isSpecialActionAllowed(presetId, actionId);
    assert.equal(verdict.allowed, true, `${presetId}:${actionId}`);
    assert.equal(verdict.blocker, null);
    assert.equal(assertSpecialActionAllowed(presetId, actionId).allowed, true);
  }

  // Partially gated presets fail closed on unimplemented special actions with explicit blockers
  // The launcher's status-payload gate went away with foam (#19 slice 4); the
  // retired action name is now unknown and still fails closed.
  const launcherStatus = isSpecialActionAllowed("grenadeLauncher", "statusGrenadePayload");
  assert.equal(launcherStatus.allowed, false);
  assert.throws(() => assertSpecialActionAllowed("grenadeLauncher", "statusGrenadePayload"));

  for (const actionId of ["utilityComputerAutopilot", "communications"]) {
    const verdict = isSpecialActionAllowed("vehicleComputer", actionId);
    assert.equal(verdict.allowed, false);
    // Classic has no rule for these, so no issue is waiting to build them.
    assert.equal(verdict.blocker, null);
    assert.match(verdict.reason, /^Classic /);
    assert.throws(() => assertSpecialActionAllowed("vehicleComputer", actionId), /^Error: Classic /);
  }

  // Non-concealed turret cannot use toggleConcealedTurret; direct weapon cannot drop hazards
  assert.equal(isSpecialActionAllowed("turret1", "toggleConcealedTurret").allowed, false);
  assert.equal(isSpecialActionAllowed("gun", "dropHazard").allowed, false);

  // Unknown presets, prototype properties, and invalid action identifiers fail closed
  assert.equal(equipmentGateFor("constructor"), null);
  assert.equal(equipmentGateFor("unimplementedRadio"), null);
  assert.equal(isSpecialActionAllowed("unimplementedRadio", "communications").allowed, false);
  assert.equal(isSpecialActionAllowed("constructor", "passive").allowed, false);
  assert.equal(isSpecialActionAllowed("gun", "").allowed, false);
  assert.equal(isSpecialActionAllowed("gun", null).allowed, false);
  assert.equal(isSpecialActionAllowed("gun", "ejectionSeat").allowed, false);
});

test("grenade payload exposure permits the twelve supported payloads (concussion, flash, tear gas and foam included) and refuses unknown ones", () => {
  const supported = Object.keys(SUPPORTED_LAUNCHER_GRENADES);
  assert.equal(supported.length, 12);
  assert.ok(["concussion","flash","irritant","foam"].every(payload=>supported.includes(payload)));
  for (const payload of supported) {
    assert.equal(isGrenadePayloadExposed(payload, {context: "launcher"}).exposed, true, `launcher:${payload}`);
    assert.equal(isGrenadePayloadExposed(payload, {context: "personal"}).exposed, true, `personal:${payload}`);
  }

  assert.deepEqual(BLOCKED_STATUS_GRENADES, []);
  for (const context of ["launcher", "personal"]) {
    assert.equal(isGrenadePayloadExposed("napalm", {context}).exposed, false, `${context}:napalm`);
  }

  assert.equal(isGrenadePayloadExposed("unknownPayload").exposed, false);
  assert.equal(isGrenadePayloadExposed("").exposed, false);
  assert.throws(() => isGrenadePayloadExposed("smoke", {context: "invalid"}), /grenade payload context/);
});

test("auditEquipmentPresets catches unclassified accessories, missing source pages, and exposed blocked grenades", () => {
  const withUnclassified = {
    ...INSTALLABLE_PRESETS,
    radioTransceiver: {
      name: "Long-range transceiver",
      type: "component",
      flags: {"ballistic-asphalt": {source: {publication: "classic-2014", page: 58}}},
      system: {kind: "communications", cost: 500, weight: 10, spaces: 0, durability: {value: 1, max: 1}}
    }
  };
  const unclassifiedAudit = auditEquipmentPresets(withUnclassified, PERSONAL_PRESETS);
  assert.equal(unclassifiedAudit.ok, false);
  assert.deepEqual(unclassifiedAudit.unclassifiedPresets, ["radioTransceiver"]);

  const withMissingSource = {
    ...INSTALLABLE_PRESETS,
    rollCage: {name: "Integral roll frame", type: "component", system: {kind: "rollCage", durability: {value: 1, max: 1}}}
  };
  const sourceAudit = auditEquipmentPresets(withMissingSource, PERSONAL_PRESETS);
  assert.equal(sourceAudit.ok, false);
  assert.deepEqual(sourceAudit.invalidGateEntries, ["rollCage"]);

  const withBlockedGrenade = {
    ...PERSONAL_PRESETS,
    napalmGrenade: {
      name: "Unbuilt charge",
      type: "component",
      system: {personal: true, kind: "personalGrenade", grenadeType: "napalm", charges: {value: 1, max: 1}, durability: {value: 1, max: 1}}
    }
  };
  const grenadeAudit = auditEquipmentPresets(INSTALLABLE_PRESETS, withBlockedGrenade);
  assert.equal(grenadeAudit.ok, false);
  assert.deepEqual(grenadeAudit.exposedBlockedGrenades, ["personal:napalmGrenade"]);
  assert.equal(auditEquipmentPresets(INSTALLABLE_PRESETS, PERSONAL_PRESETS).ok, true, "the concussion, flash, tear gas and foam presets are exposed with their effects");
});

test("searchReadyEquipment filters installable equipment by ready special actions and never exposes gated actions", () => {
  assert.equal(searchReadyEquipment().length, searchEquipment().length);
  assert.deepEqual(
    searchReadyEquipment("", "component", {action: "toggleConcealedTurret"}).map(entry => entry.value).sort(),
    ["popup1", "popup2", "popup3", "universalPopup1", "universalPopup2", "universalPopup3"]
  );
  assert.deepEqual(
    searchReadyEquipment("", "component", {action: "jettisonSidecar"}).map(entry => entry.value),
    ["jettisonJoining"]
  );
  assert.deepEqual(
    searchReadyEquipment("", "weapon", {action: "loadGrenadeLauncher"}).map(entry => entry.value),
    ["grenadeLauncher"]
  );
  assert.deepEqual(searchReadyEquipment("", "", {action: "communications"}), []);
  assert.deepEqual(searchReadyEquipment("", "", {action: "statusGrenadePayload"}), []);
  assert.deepEqual(searchReadyEquipment("", "", {action: "utilityComputerAutopilot"}), []);
});
