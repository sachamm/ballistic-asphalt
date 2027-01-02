// SPDX-License-Identifier: GPL-3.0-only
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  DELUXE_RULESET,
  CLASSIC_RULESET,
  DEFAULT_RULESET,
  RULESETS,
  RULESET_LABELS,
  RULESET_PHASES,
  RULESET_SETTING,
  RULESET_CONFIGURED_SETTING,
  DELUXE_FIRE_TABLE_SETTING,
  resolveRuleset,
  isDeluxeRuleset,
  phasesPerTurn,
  rulesetLabel,
  isLastPhase,
  stampToTurnPhase,
  secondsToPhases,
  phasesToSeconds,
  scalePhases
} from "../module/rules/ruleset.mjs";
import {
  rulesetCompatibilityReport,
  worldRulesetCompatibility
} from "../module/rules/ruleset-compatibility.mjs";
import {
  legacyRules,
  validateRulesContext,
  encounterRules,
  validateEncounterRules,
  encounterRuleset
} from "../module/rules/profiles.mjs";
import {
  worldRuleset,
  isRulesetConfigured,
  deluxeFireTableOn,
  activeRuleset,
  checkRulesetSettingChange,
  registerRulesetSettings,
  applyWorldRuleset
} from "../module/services/ruleset.mjs";
import {
  readEncounter,
  saveEncounter,
  mutateEncounter
} from "../module/services/encounter-store.mjs";
import { PRESETS } from "../module/data/equipment.mjs";
import {
  resetGameplay,
  saved,
  hooks,
  setRuleset,
  setRulesetConfigured,
  setDeluxeFireTable
} from "./support/gameplay-fixture.mjs";

beforeEach(() => resetGameplay());

test("ruleset constants and frozen metadata match contract", () => {
  assert.equal(DELUXE_RULESET, "deluxe-1985");
  assert.equal(CLASSIC_RULESET, "classic-2014");
  assert.equal(DEFAULT_RULESET, "deluxe-1985");
  assert.deepEqual(RULESETS, ["deluxe-1985", "classic-2014"]);
  assert.equal(Object.isFrozen(RULESETS), true);
  assert.deepEqual(RULESET_LABELS, {
    "deluxe-1985": "Original (Deluxe 1985)",
    "classic-2014": "Classic (2014)"
  });
  assert.equal(Object.isFrozen(RULESET_LABELS), true);
  assert.deepEqual(RULESET_PHASES, { "deluxe-1985": 10, "classic-2014": 5 });
  assert.equal(Object.isFrozen(RULESET_PHASES), true);
  assert.equal(RULESET_SETTING, "ruleset");
  assert.equal(RULESET_CONFIGURED_SETTING, "rulesetConfigured");
  assert.equal(DELUXE_FIRE_TABLE_SETTING, "deluxeFireTable");
});

test("resolveRuleset defaults empty values to deluxe-1985 and rejects invalid values", () => {
  for (const empty of [undefined, null, ""]) {
    assert.equal(resolveRuleset(empty), "deluxe-1985");
  }
  assert.equal(resolveRuleset("deluxe-1985"), "deluxe-1985");
  assert.equal(resolveRuleset("classic-2014"), "classic-2014");
  for (const invalid of ["unknown", "deluxe", "classic", 0, 1, false, true, {}, []]) {
    assert.throws(() => resolveRuleset(invalid), RangeError);
  }
});

test("ruleset query and phase-clock helpers compute exact Deluxe and Classic values", () => {
  assert.equal(isDeluxeRuleset(undefined), true);
  assert.equal(isDeluxeRuleset("deluxe-1985"), true);
  assert.equal(isDeluxeRuleset("classic-2014"), false);

  assert.equal(phasesPerTurn(undefined), 10);
  assert.equal(phasesPerTurn("deluxe-1985"), 10);
  assert.equal(phasesPerTurn("classic-2014"), 5);

  assert.equal(rulesetLabel("deluxe-1985"), "Original (Deluxe 1985)");
  assert.equal(rulesetLabel("classic-2014"), "Classic (2014)");

  assert.equal(isLastPhase({ phase: 10 }, "deluxe-1985"), true);
  assert.equal(isLastPhase({ phase: 5 }, "deluxe-1985"), false);
  assert.equal(isLastPhase({ phase: 5 }, "classic-2014"), true);
  assert.equal(isLastPhase({ phase: 5, rules: { ruleset: "classic-2014" } }), true);
  assert.equal(isLastPhase({ phase: 10, rules: {} }), true);
  assert.equal(isLastPhase(null, "deluxe-1985"), false);

  assert.deepEqual(stampToTurnPhase(0, "deluxe-1985"), { turn: 1, phase: 1 });
  assert.deepEqual(stampToTurnPhase(9, "deluxe-1985"), { turn: 1, phase: 10 });
  assert.deepEqual(stampToTurnPhase(10, "deluxe-1985"), { turn: 2, phase: 1 });
  assert.deepEqual(stampToTurnPhase(4, "classic-2014"), { turn: 1, phase: 5 });
  assert.deepEqual(stampToTurnPhase(5, "classic-2014"), { turn: 2, phase: 1 });
  for (const bad of [-1, 1.5, NaN, "0", null]) {
    assert.throws(() => stampToTurnPhase(bad, "deluxe-1985"), RangeError);
  }

  assert.equal(secondsToPhases(0, "deluxe-1985"), 0);
  assert.equal(secondsToPhases(1, "deluxe-1985"), 10);
  assert.equal(secondsToPhases(0.3, "deluxe-1985"), 3);
  assert.equal(secondsToPhases(1, "classic-2014"), 5);
  assert.equal(secondsToPhases(60, "deluxe-1985"), 600);
  assert.throws(() => secondsToPhases(-1, "deluxe-1985"), RangeError);
  assert.throws(() => secondsToPhases(Infinity, "deluxe-1985"), RangeError);

  assert.equal(phasesToSeconds(10, "deluxe-1985"), 1);
  assert.equal(phasesToSeconds(5, "classic-2014"), 1);
  assert.equal(phasesToSeconds(3, "deluxe-1985"), 0.3);
  assert.throws(() => phasesToSeconds(-2, "classic-2014"), RangeError);

  assert.equal(scalePhases(5, "deluxe-1985"), 10);
  assert.equal(scalePhases(5, "classic-2014"), 5);
  assert.equal(scalePhases(50, "deluxe-1985"), 100);
  assert.throws(() => scalePhases(-1, "deluxe-1985"), RangeError);
});

test("rulesetCompatibilityReport audits disallowed parts, stat drift, and phase counters without mutating inputs", () => {
  const car = {
    id: "v1",
    name: "Test Sedan",
    type: "vehicle",
    system: {
      design: { body: "sedan", plant: "car5", armorType: "metal", metal: 5 },
      topSpeed: 110,
      acceleration: 10,
      handlingClass: 4,
      power: { value: 250, max: 250 },
      armor: { front: { value: 10, max: 10, metal: 2, metalMax: 2 } }
    },
    items: [
      { id: "i1", name: "Smart Link", type: "component", system: { kind: "smartLink" } },
      { id: "i2", name: "Roll Cage", type: "component", system: { kind: "rollCage" } },
      { id: "i3", name: "Diving Tank", type: "component", system: { kind: "divingSet", airPhases: 300 } }
    ]
  };
  const before = structuredClone(car);

  const report = rulesetCompatibilityReport(car, car.items, "deluxe-1985", {
    designFor: () => ({
      topSpeed: 100,
      acceleration: 5,
      handlingClass: 3,
      powerCapacity: 200,
      errors: ["Custom design check failure"]
    })
  });

  assert.deepEqual(car, before, "audit must never mutate inputs");
  assert.equal(report.compatible, false);
  assert.equal(report.targetRuleset, "deluxe-1985");
  const codes = report.issues.map(issue => issue.code);
  assert.ok(codes.includes("disallowed-body"));
  assert.ok(codes.includes("disallowed-plant"));
  assert.ok(codes.includes("disallowed-armor"));
  assert.ok(codes.includes("disallowed-item"));
  assert.ok(codes.includes("design-error"));
  assert.ok(codes.includes("derived-stat-drift"));
  assert.ok(codes.includes("phase-counter"));

  const driftFields = report.issues.filter(i => i.code === "derived-stat-drift").map(i => i.field);
  assert.deepEqual(driftFields.sort(), ["acceleration", "handlingClass", "power.max", "topSpeed"]);
});

test("rulesetCompatibilityReport and worldRulesetCompatibility detect driver phase counters and clean records", () => {
  const person = {
    id: "d1",
    name: "Runner",
    type: "driver",
    system: {
      personalEffects: { stunned: 2, blind: 0, gasMild: 5 },
      pedestrian: { sprintPhases: 12, restPhases: 3 },
      waterExposure: { breathElapsed: 4 }
    },
    items: [{ id: "tank", name: "Air Tank", type: "component", system: { airPhases: 60 } }]
  };
  const cleanCar = {
    id: "v2",
    name: "Clean Midsize",
    type: "vehicle",
    system: {
      design: { body: "midsize", plant: "car3", armorType: "plastic" },
      topSpeed: 100,
      acceleration: 5,
      handlingClass: 3,
      power: { value: 200, max: 200 }
    },
    items: []
  };

  const world = worldRulesetCompatibility([person, cleanCar], "deluxe-1985");
  assert.equal(world.compatible, false);
  assert.equal(world.reports.length, 2);
  assert.equal(world.affectedActors.length, 1);
  assert.equal(world.affectedActors[0].actorId, "d1");
  const fields = world.affectedActors[0].issues.map(i => i.field);
  assert.deepEqual(fields.sort(), [
    "airPhases",
    "breathElapsed",
    "personalEffects.gasMild",
    "personalEffects.stunned",
    "restPhases",
    "sprintPhases"
  ]);

  const cleanWorld = worldRulesetCompatibility([cleanCar], "deluxe-1985");
  assert.equal(cleanWorld.compatible, true);
  assert.equal(cleanWorld.issueCount, 0);
  assert.deepEqual(cleanWorld.affectedActors, []);
});

test("rulesetCompatibilityReport flags real disallowed PRESETS and allows Deluxe equivalents", () => {
  const disallowedKeys = [
    "smartLink",
    "singleComputer",
    "precisionSingleComputer",
    "vehicleComputer",
    "rollCage",
    "safetySeat",
    "brakeControl",
    "activeSuspension",
    "decoyRamplate",
    "bumperSpikesFront",
    "bumperSpikesRear",
    "armoredSearchlight"
  ];
  for (const key of disallowedKeys) {
    assert.ok(PRESETS[key], `expected PRESETS.${key} to exist`);
    const item = { id: `item-${key}`, ...structuredClone(PRESETS[key]) };
    const car = {
      id: "v-preset",
      name: "Preset Probe",
      type: "vehicle",
      system: { design: { body: "midsize", plant: "car3", armorType: "plastic" } },
      items: [item]
    };
    const report = rulesetCompatibilityReport(car, car.items, "deluxe-1985");
    assert.equal(report.compatible, false, `PRESETS.${key} should be flagged under deluxe-1985`);
    assert.ok(report.issues.some(issue => issue.code === "disallowed-item"), `PRESETS.${key} should emit disallowed-item`);
  }

  // Allowed Deluxe presets (including ordinary searchlight, targeting computers, weaponLink) pass cleanly.
  const allowedKeys = ["searchlight", "aimComputer", "precisionAimComputer", "weaponLink"];
  const allowedItems = allowedKeys.map(key => {
    assert.ok(PRESETS[key], `expected PRESETS.${key} to exist`);
    return { id: `ok-${key}`, ...structuredClone(PRESETS[key]) };
  });
  const allowedCar = {
    id: "v-ok",
    name: "Deluxe Legal Car",
    type: "vehicle",
    system: { design: { body: "midsize", plant: "car3", armorType: "plastic" } },
    items: allowedItems
  };
  const allowedReport = rulesetCompatibilityReport(allowedCar, allowedCar.items, "deluxe-1985");
  assert.equal(allowedReport.compatible, true);
  assert.deepEqual(allowedReport.issues, []);
});

test("rulesetCompatibilityReport audits VehicleData system.design options and accepts clean Deluxe builds", () => {
  const flaggedCases = [
    ["fifthWheelGuard", { fifthWheelGuard: 5 }, "disallowed-design-option"],
    ["emergencyPlate", { emergencyPlate: true }, "disallowed-design-option"],
    ["windjammer", { windjammer: true }, "disallowed-design-option"],
    ["windjammerArmor", { windjammerArmor: 4 }, "disallowed-design-option"],
    ["hitchArmor", { hitchArmor: 6 }, "disallowed-design-option"],
    ["tanker trailer", { trailerConversion: "tanker" }, "disallowed-design-option"],
    ["dumper trailer", { trailerConversion: "dumper" }, "disallowed-design-option"],
    ["steelbelt", { steelbelt: true }, "disallowed-design-option"],
    ["tireFireproof", { tireFireproof: true }, "disallowed-design-option"],
    ["plasticCore", { tire: "plasticCore" }, "disallowed-design-option"],
    ["slick", { slick: true }, "disallowed-design-option"],
    ["snowTire", { snowTire: true }, "disallowed-design-option"],
    ["rearTires steelbelt", { rearTires: { tire: "resistant", steelbelt: true } }, "disallowed-design-option"],
    ["wheelTires slick", { wheelTires: [{ tire: "resistant", slick: true }] }, "disallowed-design-option"],
    ["streamlined", { streamlined: true }, "disallowed-design-option"],
    ["sloped", { sloped: true }, "disallowed-design-option"],
    ["lightFrame", { lightFrame: true }, "disallowed-design-option"],
    ["highOutputCells", { highOutputCells: true }, "disallowed-design-option"],
    ["extraCells", { extraCells: true }, "disallowed-design-option"],
    ["windShell", { windShell: true }, "disallowed-design-option"],
    ["cabExtension", { cabExtension: 2 }, "disallowed-design-option"],
    ["gas engine", { plant: "gas100" }, "disallowed-plant"],
    ["radarproof armor", { armorType: "radarproof" }, "disallowed-armor"],
    ["metal sidecar armor", { sidecarArmorType: "metal" }, "disallowed-armor"]
  ];

  for (const [label, patch, expectedCode] of flaggedCases) {
    const vehicle = {
      id: "v-design",
      name: `Design ${label}`,
      type: "vehicle",
      system: {
        design: {
          body: "midsize",
          chassis: "standard",
          suspension: "heavy",
          plant: "car3",
          tire: "resistant",
          armorType: "plastic",
          ...patch
        }
      },
      items: []
    };
    const report = rulesetCompatibilityReport(vehicle, vehicle.items, "deluxe-1985");
    assert.equal(report.compatible, false, `${label} should be flagged under deluxe-1985`);
    for (const issue of report.issues) assert.doesNotMatch(issue.message, /windjammer|grasshopper|stowaway/i);
    assert.ok(report.issues.some(issue => issue.code === expectedCode), `${label} should emit ${expectedCode}`);
  }

  // Clean Deluxe build with allowed radial, offroad, and reefer conversion options passes.
  const cleanDeluxe = {
    id: "v-clean-deluxe",
    name: "Clean Deluxe Rig",
    type: "vehicle",
    system: {
      design: {
        body: "van",
        chassis: "heavy",
        suspension: "heavy",
        plant: "car4",
        tire: "resistant",
        radial: true,
        rearTires: { tire: "solid", offroad: true },
        armorType: "reflectiveFireproof",
        trailerConversion: "reefer",
        fifthWheelGuard: 0,
        emergencyPlate: false,
        windjammer: false,
        hitchArmor: 0
      }
    },
    items: []
  };
  const cleanReport = rulesetCompatibilityReport(cleanDeluxe, cleanDeluxe.items, "deluxe-1985");
  assert.equal(cleanReport.compatible, true);
  assert.deepEqual(cleanReport.issues, []);
});

test("profiles.mjs preserves legacyRules/validateRulesContext and adds encounter ruleset contract", () => {
  assert.deepEqual(legacyRules(), {
    schemaVersion: 1,
    profileId: "legacy-alpha",
    profileVersion: 1,
    conformance: "unverified",
    equipmentVersion: 0
  });
  assert.deepEqual(validateRulesContext(), legacyRules());

  const defaultEncounter = encounterRules([{}]);
  assert.equal(defaultEncounter.ruleset, "deluxe-1985");
  assert.deepEqual(validateEncounterRules(defaultEncounter), defaultEncounter);

  const classicEncounter = encounterRules([{}], { ruleset: "classic-2014" });
  assert.equal(classicEncounter.ruleset, "classic-2014");
  assert.deepEqual(validateEncounterRules(classicEncounter), classicEncounter);

  // Legacy saved encounter without ruleset resolves to DEFAULT_RULESET.
  const withoutRuleset = { ...legacyRules(), options: {}, informationMode: "public" };
  assert.equal(validateEncounterRules(withoutRuleset).ruleset, "deluxe-1985");
  assert.equal(validateEncounterRules(undefined).ruleset, "deluxe-1985");

  // Unknown or non-string ruleset rejects.
  assert.throws(() => encounterRules([{}], { ruleset: "bogus" }), RangeError);
  assert.throws(() => validateEncounterRules({ ...withoutRuleset, ruleset: "bogus" }), RangeError);
  assert.throws(() => validateEncounterRules({ ...withoutRuleset, ruleset: 99 }), RangeError);

  // encounterRuleset respects explicit fallback when missing/empty, throws on invalid stored value.
  assert.equal(encounterRuleset({}), "deluxe-1985");
  assert.equal(encounterRuleset({}, "classic-2014"), "classic-2014");
  assert.equal(encounterRuleset({ rules: { ruleset: "" } }, "classic-2014"), "classic-2014");
  assert.equal(encounterRuleset({ rules: { ruleset: null } }, "classic-2014"), "classic-2014");
  assert.equal(encounterRuleset({ rules: { ruleset: "deluxe-1985" } }, "classic-2014"), "deluxe-1985");
  assert.throws(() => encounterRuleset({ rules: { ruleset: "corrupt" } }, "classic-2014"), RangeError);
  assert.throws(() => encounterRuleset({}, "corrupt"), RangeError);
});

test("encounter-store epoch tracks ruleset changes and stays null-safe without rules", async () => {
  // Raw state without rules must not throw during rebase.
  await mutateEncounter(state => {
    delete state.rules;
    state.id = "raw-1";
    state.active = true;
    state.turn = 1;
    state.phase = 1;
  });
  const first = readEncounter(), second = readEncounter();
  first.nightCombat = true;
  await saveEncounter(first);
  second.weather = "rain";
  await saveEncounter(second);
  assert.equal(readEncounter().weather, "rain");

  // Switching ruleset on the encounter changes the epoch and refuses stale snapshots.
  const stale = readEncounter(), switcher = readEncounter();
  switcher.rules = { ...legacyRules(), options: {}, informationMode: "public", ruleset: "deluxe-1985" };
  await saveEncounter(switcher);
  stale.nightCombat = false;
  await assert.rejects(saveEncounter(stale), /moved to another phase, ended or been replaced/);

  // Legacy active encounter whose rules object omits ruleset saves cleanly across repeated reads/saves.
  await mutateEncounter(state => {
    state.id = "legacy-active-1";
    state.active = true;
    state.turn = 2;
    state.phase = 3;
    state.rules = { ...legacyRules(), options: {}, informationMode: "public" };
  });
  const legacyOne = readEncounter();
  legacyOne.nightCombat = true;
  await saveEncounter(legacyOne);
  const legacyTwo = readEncounter();
  legacyTwo.weather = "fog";
  await saveEncounter(legacyTwo);
  const persisted = readEncounter();
  assert.equal(persisted.nightCombat, true);
  assert.equal(persisted.weather, "fog");
  assert.equal(persisted.rules.ruleset, undefined);
});

test("worldRuleset, isRulesetConfigured, deluxeFireTableOn, and activeRuleset handle missing, mock, and corrupt values", () => {
  // Fixture defaults to classic-2014, configured=true, deluxeFireTable=false.
  assert.equal(worldRuleset(), "classic-2014");
  assert.equal(isRulesetConfigured(), true);
  assert.equal(deluxeFireTableOn(), false);

  setRuleset("deluxe-1985");
  setRulesetConfigured(false);
  setDeluxeFireTable(true);
  assert.equal(worldRuleset(), "deluxe-1985");
  assert.equal(isRulesetConfigured(), false);
  assert.equal(deluxeFireTableOn(), true);

  // activeRuleset prefers encounter state ruleset over world setting.
  assert.equal(activeRuleset({ rules: { ruleset: "classic-2014" } }), "classic-2014");
  assert.equal(activeRuleset({ rules: {} }), "deluxe-1985");
  assert.equal(activeRuleset(null), "deluxe-1985");
  assert.throws(() => activeRuleset({ rules: { ruleset: "invalid" } }), RangeError);

  // Empty string falls back to default; corrupt string throws RangeError.
  setRuleset("");
  assert.equal(worldRuleset(), "deluxe-1985");
  setRuleset("corrupt-value");
  assert.throws(() => worldRuleset(), RangeError);

  // Non-string mock object (minimal stub returning encounter object) falls back safely.
  const originalGame = globalThis.game;
  try {
    globalThis.game = { settings: { get: () => ({ active: false }) } };
    assert.equal(worldRuleset(), "deluxe-1985");
    assert.equal(isRulesetConfigured(), false);
    assert.equal(deluxeFireTableOn(), false);

    // Unregistered setting throwing error falls back safely.
    globalThis.game = { settings: { get: () => { throw new Error("not registered"); } } };
    assert.equal(worldRuleset(), "deluxe-1985");
    assert.equal(isRulesetConfigured(), false);
    assert.equal(deluxeFireTableOn(), false);

    // Absent game global falls back safely.
    globalThis.game = undefined;
    assert.equal(worldRuleset(), "deluxe-1985");
  } finally {
    globalThis.game = originalGame;
  }
});

test("checkRulesetSettingChange blocks mid-encounter switches and allows inactive or unrelated updates", () => {
  const errors = [];
  ui.notifications.error = message => errors.push(message);

  let state = { active: false, rules: { ruleset: "deluxe-1985" } };
  const encounter = () => state;

  // Inactive encounter allows switch.
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "classic-2014" }, { encounter }),
    true
  );
  assert.equal(errors.length, 0);

  // Active encounter ignores unrelated setting keys.
  state = { active: true, rules: { ruleset: "deluxe-1985" } };
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.deluxeFireTable", value: false }, { value: true }, { encounter }),
    true
  );

  // Active encounter allows no-op update to the same ruleset.
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "deluxe-1985" }, { encounter }),
    true
  );

  // Active encounter blocks switching to another ruleset (raw or JSON-quoted string).
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "classic-2014" }, { encounter }),
    false
  );
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "\"classic-2014\"" }, { encounter }),
    false
  );
  // Active encounter blocks setting.value fallback when changes omits value (compared against worldRuleset).
  setRuleset("deluxe-1985");
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "classic-2014" }, {}, { encounter }),
    false
  );
  assert.equal(errors.length, 3);

  // When world setting (classic-2014) differs from active encounter ruleset (deluxe-1985):
  // genuine world change (classic -> deluxe) MUST be blocked, while unchanged world setting (classic -> classic) is allowed.
  setRuleset("classic-2014");
  state = { active: true, rules: { ruleset: "deluxe-1985" } };
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "classic-2014" }, { value: "deluxe-1985" }, { encounter }),
    false
  );
  assert.equal(
    checkRulesetSettingChange({ key: "ballistic-asphalt.ruleset", value: "classic-2014" }, { value: "classic-2014" }, { encounter }),
    true
  );
  assert.equal(errors.length, 4);
});

test("registerRulesetSettings registers all 3 settings, refreshes deluxeFireTable config, and binds hooks once", () => {
  const registered = new Map();
  const hookCounts = { preCreateSetting: 0, preUpdateSetting: 0, preDeleteSetting: 0 };
  game.settings.settings = registered;
  game.settings.register = (scope, key, config) => { registered.set(`${scope}.${key}`, config); };
  globalThis.Hooks = {
    on: (name, fn) => {
      hookCounts[name] = (hookCounts[name] ?? 0) + 1;
      hooks[name] = fn;
    }
  };

  let currentEncounter = { active: false, rules: { ruleset: "classic-2014" } };
  const changed = [];
  registerRulesetSettings({ onChange: value => changed.push(value), encounter: () => currentEncounter });

  assert.equal(registered.get("ballistic-asphalt.ruleset").default, "deluxe-1985");
  assert.equal(registered.get("ballistic-asphalt.ruleset").config, true);
  assert.deepEqual(registered.get("ballistic-asphalt.ruleset").choices, RULESET_LABELS);
  assert.equal(registered.get("ballistic-asphalt.rulesetConfigured").config, false);
  assert.equal(registered.get("ballistic-asphalt.deluxeFireTable").config, false, "hidden under classic-2014");

  // Re-registering after switching to deluxe-1985 refreshes config without duplicating hooks.
  setRuleset("deluxe-1985");
  let updatedEncounter = { active: true, rules: { ruleset: "deluxe-1985" } };
  registerRulesetSettings({ onChange: value => changed.push(value), encounter: () => updatedEncounter });

  assert.equal(registered.get("ballistic-asphalt.deluxeFireTable").config, true, "visible under deluxe-1985");
  assert.equal(hookCounts.preCreateSetting, 1);
  assert.equal(hookCounts.preUpdateSetting, 1);
  assert.equal(hookCounts.preDeleteSetting, 1);

  // Bound hooks use the latest encounter getter.
  assert.equal(
    hooks.preUpdateSetting({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "classic-2014" }),
    false
  );
  assert.equal(
    hooks.preCreateSetting({ key: "ballistic-asphalt.ruleset", value: "deluxe-1985" }, { value: "deluxe-1985" }),
    false
  );
  // Deleting a classic-2014 setting mid-encounter would revert to deluxe-1985 and must be blocked.
  assert.equal(
    hooks.preDeleteSetting({ key: "ballistic-asphalt.ruleset", value: "classic-2014" }),
    false
  );

  // onChange updates deluxeFireTable config live and marks rulesetConfigured for the active GM.
  setRulesetConfigured(false);
  registered.get("ballistic-asphalt.ruleset").onChange("classic-2014");
  assert.equal(registered.get("ballistic-asphalt.deluxeFireTable").config, false);
  assert.equal(isRulesetConfigured(), true);
  assert.deepEqual(changed, ["classic-2014"]);

  // A corrupt stored ruleset string must not abort registerRulesetSettings or prevent recovery via checkRulesetSettingChange.
  setRuleset("corrupt-stored-value");
  assert.doesNotThrow(() => registerRulesetSettings({ encounter: () => ({ active: true }) }));
  assert.equal(registered.get("ballistic-asphalt.deluxeFireTable").config, true);
  assert.equal(
    checkRulesetSettingChange(
      { key: "ballistic-asphalt.ruleset", value: "corrupt-stored-value" },
      { value: "deluxe-1985" },
      { encounter: () => ({ active: true }) }
    ),
    true
  );
});

test("applyWorldRuleset validates, refuses mid-encounter, and persists ruleset + configured flag", async () => {
  setRulesetConfigured(false);
  await assert.rejects(applyWorldRuleset("unknown"), RangeError);
  await assert.rejects(
    applyWorldRuleset("deluxe-1985", { encounter: () => ({ active: true, rules: { ruleset: "classic-2014" } }) }),
    /Cannot change the world ruleset/
  );
  assert.equal(worldRuleset(), "classic-2014");
  assert.equal(isRulesetConfigured(), false);

  const applied = await applyWorldRuleset("deluxe-1985", { encounter: () => ({ active: false }) });
  assert.equal(applied, "deluxe-1985");
  assert.equal(worldRuleset(), "deluxe-1985");
  assert.equal(isRulesetConfigured(), true);

  // When settings.set invokes the registered onChange callback, rulesetConfigured is written only once.
  setRulesetConfigured(false);
  const registered = new Map();
  game.settings.settings = registered;
  game.settings.register = (scope, key, config) => { registered.set(`${scope}.${key}`, config); };
  registerRulesetSettings({ encounter: () => ({ active: false }) });
  const baseSet = game.settings.set;
  const writes = [];
  game.settings.set = async (scope, key, value) => {
    writes.push([key, value]);
    await baseSet(scope, key, value);
    registered.get(`${scope}.${key}`)?.onChange?.(value);
  };
  try {
    await applyWorldRuleset("classic-2014", { encounter: () => ({ active: false }) });
  } finally {
    game.settings.set = baseSet;
  }
  assert.deepEqual(writes, [[RULESET_SETTING, "classic-2014"], [RULESET_CONFIGURED_SETTING, true]]);
});

test("gameplay-fixture isolates ruleset settings from saved encounter state", async () => {
  // Default resetGameplay seeds Classic for existing tests.
  assert.equal(game.settings.get("ballistic-asphalt", RULESET_SETTING), "classic-2014");
  assert.equal(game.settings.get("ballistic-asphalt", RULESET_CONFIGURED_SETTING), true);
  assert.equal(game.settings.get("ballistic-asphalt", DELUXE_FIRE_TABLE_SETTING), false);
  assert.equal(saved.rules.ruleset, "classic-2014");

  // Writing ruleset settings does not overwrite saved encounter.
  await game.settings.set("ballistic-asphalt", RULESET_SETTING, "deluxe-1985");
  await game.settings.set("ballistic-asphalt", DELUXE_FIRE_TABLE_SETTING, true);
  assert.equal(saved.active, false);
  assert.equal(saved.rules.ruleset, "classic-2014");
  assert.equal(game.settings.get("ballistic-asphalt", RULESET_SETTING), "deluxe-1985");
  assert.equal(game.settings.get("ballistic-asphalt", DELUXE_FIRE_TABLE_SETTING), true);

  // Explicit Deluxe reset and undefined-ruleset reset.
  resetGameplay({ ruleset: "deluxe-1985", rulesetConfigured: false, deluxeFireTable: true });
  assert.equal(saved.rules.ruleset, "deluxe-1985");
  assert.equal(worldRuleset(), "deluxe-1985");
  assert.equal(isRulesetConfigured(), false);
  assert.equal(deluxeFireTableOn(), true);

  resetGameplay({ ruleset: undefined });
  assert.equal(saved.rules, undefined);
  assert.equal(worldRuleset(), "deluxe-1985");
});
