// SPDX-License-Identifier: GPL-3.0-only
// Non-destructive ruleset compatibility audit for actors and world records.
// Independent of Foundry globals.
import { DELUXE_RULESET, resolveRuleset } from "./ruleset.mjs";
import { isGasEngine } from "./gasoline.mjs";

const DELUXE_DISALLOWED_BODIES = new Set([
  "sedan", "camper", "semiDualFlatbed",
  "formulaOne", "canAm", "sprint"
]);

const DELUXE_DISALLOWED_PLANTS = new Set(["car5"]);

const DELUXE_DISALLOWED_ARMOR_TYPES = new Set([
  "metal", "radarproof", "fireproofRadarproof"
]);

// Persisted item.system.kind values from module/data/equipment.mjs not available in Deluxe 1985.
const DELUXE_DISALLOWED_ITEM_KINDS = new Set([
  "smartLink",
  "singleComputer",
  "vehicleComputer",
  "rollCage",
  "safetySeat",
  "brakeControl",
  "activeSuspension",
  "decoyRamplate",
  "bumperSpikes"
]);

const DELUXE_DISALLOWED_DESIGN_FLAGS = [
  ["streamlined", "Streamlining"],
  ["sloped", "Sloped armor"],
  ["lightFrame", "Light frame"],
  ["windShell", "Wind shell"],
  ["highOutputCells", "High-output power cells"],
  ["extraCells", "Extra power cells"],
  ["emergencyPlate", "Emergency plate"],
  ["windjammer", "Cab air deflector"]
];

const DELUXE_DISALLOWED_DESIGN_COUNTS = [
  ["cabExtension", "Cab extension"],
  ["windShellArmor", "Wind shell armor"],
  ["fifthWheelGuard", "Fifth-wheel guard"],
  ["windjammerArmor", "Air deflector armor"],
  ["hitchArmor", "Hitch armor"]
];

const DELUXE_DISALLOWED_TIRE_FLAGS = [
  ["steelbelt", "Steelbelted tires"],
  ["tireFireproof", "Fireproof tires"],
  ["slick", "Racing slicks"],
  ["snowTire", "Snow tires"]
];

const DELUXE_DISALLOWED_TRAILER_CONVERSIONS = new Set(["tanker", "dumper"]);

function hasMetalArmor(system) {
  if (!system || typeof system !== "object") return false;
  if (system.design?.armorType === "metal" || system.design?.sidecarArmorType === "metal" || Number(system.design?.metal) > 0) return true;
  for (const group of [system.armor, system.sidecarArmor, system.bedBoxArmor]) {
    if (!group || typeof group !== "object") continue;
    for (const facing of Object.values(group)) {
      if (Number(facing?.metal) > 0 || Number(facing?.metalMax) > 0) return true;
    }
  }
  return false;
}

function isArmoredSearchlight(item) {
  return item?.system?.kind === "searchlight" && (
    Number(item.system?.durability?.max) > 1 || Number(item.system?.durability?.value) > 1
  );
}

function auditTireOptions(source, prefix, issues) {
  if (!source || typeof source !== "object") return;
  if (source.tire === "plasticCore") {
    issues.push({
      code: "disallowed-design-option",
      severity: "error",
      field: `${prefix}.tire`,
      value: "plasticCore",
      message: `Tire type "plasticCore" (${prefix}) is not available in Original (Deluxe 1985).`
    });
  }
  for (const [key, label] of DELUXE_DISALLOWED_TIRE_FLAGS) {
    if (source[key] === true) {
      issues.push({
        code: "disallowed-design-option",
        severity: "error",
        field: `${prefix}.${key}`,
        value: true,
        message: `${label} (${prefix}.${key}) are not available in Original (Deluxe 1985).`
      });
    }
  }
}

function auditDeluxeDesignOptions(design, issues) {
  for (const [key, label] of DELUXE_DISALLOWED_DESIGN_FLAGS) {
    if (design[key] === true) {
      issues.push({
        code: "disallowed-design-option",
        severity: "error",
        field: `design.${key}`,
        value: true,
        message: `${label} (design.${key}) is not available in Original (Deluxe 1985).`
      });
    }
  }

  for (const [key, label] of DELUXE_DISALLOWED_DESIGN_COUNTS) {
    const value = Number(design[key]);
    if (Number.isFinite(value) && value > 0) {
      issues.push({
        code: "disallowed-design-option",
        severity: "error",
        field: `design.${key}`,
        value,
        message: `${label} (design.${key}=${value}) is not available in Original (Deluxe 1985).`
      });
    }
  }

  if (typeof design.trailerConversion === "string" && DELUXE_DISALLOWED_TRAILER_CONVERSIONS.has(design.trailerConversion)) {
    issues.push({
      code: "disallowed-design-option",
      severity: "error",
      field: "design.trailerConversion",
      value: design.trailerConversion,
      message: `Trailer conversion "${design.trailerConversion}" is not available in Original (Deluxe 1985).`
    });
  }

  auditTireOptions(design, "design", issues);
  if (design.rearTires && typeof design.rearTires === "object") {
    auditTireOptions(design.rearTires, "design.rearTires", issues);
  }
  if (Array.isArray(design.wheelTires)) {
    design.wheelTires.forEach((wheel, index) => auditTireOptions(wheel, `design.wheelTires[${index}]`, issues));
  }
}

function auditDeluxeVehicle(system, itemList, issues) {
  const design = system?.design;
  if (design && typeof design === "object") {
    if (typeof design.body === "string" && DELUXE_DISALLOWED_BODIES.has(design.body)) {
      issues.push({
        code: "disallowed-body",
        severity: "error",
        field: "design.body",
        value: design.body,
        message: `Body "${design.body}" is not available in Original (Deluxe 1985).`
      });
    }
    if (typeof design.plant === "string" && (DELUXE_DISALLOWED_PLANTS.has(design.plant) || isGasEngine(design.plant))) {
      issues.push({
        code: "disallowed-plant",
        severity: "error",
        field: "design.plant",
        value: design.plant,
        message: `Power plant "${design.plant}" is not available in Original (Deluxe 1985).`
      });
    }
    for (const armorField of ["armorType", "sidecarArmorType"]) {
      const armorType = design[armorField];
      if (typeof armorType === "string" && armorType !== "metal" && DELUXE_DISALLOWED_ARMOR_TYPES.has(armorType)) {
        issues.push({
          code: "disallowed-armor",
          severity: "error",
          field: `design.${armorField}`,
          value: armorType,
          message: `Armor type "${armorType}" is not available in Original (Deluxe 1985).`
        });
      }
    }
    auditDeluxeDesignOptions(design, issues);
  }
  if (hasMetalArmor(system)) {
    issues.push({
      code: "disallowed-armor",
      severity: "error",
      field: "armor",
      value: "metal",
      message: "Metal armor is not available in Original (Deluxe 1985)."
    });
  }
  for (const item of itemList) {
    const kind = item?.system?.kind;
    if (typeof kind === "string" && DELUXE_DISALLOWED_ITEM_KINDS.has(kind)) {
      issues.push({
        code: "disallowed-item",
        severity: "error",
        field: "items",
        itemId: item?.id ?? item?._id ?? "",
        itemName: item?.name ?? "",
        value: kind,
        message: `Equipment kind "${kind}" is not available in Original (Deluxe 1985).`
      });
    } else if (isArmoredSearchlight(item)) {
      issues.push({
        code: "disallowed-item",
        severity: "error",
        field: "items",
        itemId: item?.id ?? item?._id ?? "",
        itemName: item?.name ?? "",
        value: "armoredSearchlight",
        message: "Armored searchlight is not available in Original (Deluxe 1985)."
      });
    }
  }
}

function auditDerivedDrift(system, evaluated, issues) {
  if (!evaluated || typeof evaluated !== "object") return;
  if (Array.isArray(evaluated.errors)) {
    for (const error of evaluated.errors) {
      issues.push({
        code: "design-error",
        severity: "error",
        field: "design",
        message: String(error)
      });
    }
  }
  const checks = [
    ["topSpeed", system?.topSpeed, evaluated.topSpeed],
    ["acceleration", system?.acceleration, evaluated.acceleration],
    ["handlingClass", system?.handlingClass, evaluated.handlingClass],
    ["power.max", system?.power?.max, evaluated.powerCapacity ?? evaluated.power]
  ];
  for (const [field, current, expected] of checks) {
    if (Number.isFinite(current) && Number.isFinite(expected) && current !== expected) {
      issues.push({
        code: "derived-stat-drift",
        severity: "warning",
        field,
        current,
        expected,
        message: `Derived ${field} differs under target ruleset (${current} vs ${expected}).`
      });
    }
  }
}

function auditPhaseCounters(system, itemList, issues) {
  if (system?.personalEffects && typeof system.personalEffects === "object") {
    for (const [effect, count] of Object.entries(system.personalEffects)) {
      if (Number.isFinite(count) && count > 0) {
        issues.push({
          code: "phase-counter",
          severity: "warning",
          field: `personalEffects.${effect}`,
          value: count,
          message: `Persisted phase counter personalEffects.${effect} is nonzero (${count}).`
        });
      }
    }
  }

  const sprintPhases = system?.pedestrian?.sprintPhases ?? system?.sprintPhases;
  if (Number.isFinite(sprintPhases) && sprintPhases > 0) {
    issues.push({
      code: "phase-counter",
      severity: "warning",
      field: "sprintPhases",
      value: sprintPhases,
      message: `Persisted phase counter sprintPhases is nonzero (${sprintPhases}).`
    });
  }

  const restPhases = system?.pedestrian?.restPhases ?? system?.restPhases;
  if (Number.isFinite(restPhases) && restPhases > 0) {
    issues.push({
      code: "phase-counter",
      severity: "warning",
      field: "restPhases",
      value: restPhases,
      message: `Persisted phase counter restPhases is nonzero (${restPhases}).`
    });
  }

  const breathElapsed = system?.waterExposure?.breathElapsed ?? system?.breathElapsed;
  if (Number.isFinite(breathElapsed) && breathElapsed > 0) {
    issues.push({
      code: "phase-counter",
      severity: "warning",
      field: "breathElapsed",
      value: breathElapsed,
      message: `Persisted phase counter breathElapsed is nonzero (${breathElapsed}).`
    });
  }

  for (const item of itemList) {
    const airPhases = item?.system?.airPhases;
    if (Number.isFinite(airPhases) && airPhases > 0) {
      issues.push({
        code: "phase-counter",
        severity: "warning",
        field: "airPhases",
        itemId: item?.id ?? item?._id ?? "",
        itemName: item?.name ?? "",
        value: airPhases,
        message: `Persisted phase counter airPhases on "${item?.name ?? item?.id ?? "item"}" is nonzero (${airPhases}).`
      });
    }
  }
}

export function rulesetCompatibilityReport(actor, items, targetRuleset, { designFor } = {}) {
  const ruleset = resolveRuleset(targetRuleset);
  const itemList = [...(items ?? actor?.items ?? [])];
  const system = actor?.system ?? {};
  const issues = [];

  if (ruleset === DELUXE_RULESET && actor?.type === "vehicle") {
    auditDeluxeVehicle(system, itemList, issues);
  }

  if (typeof designFor === "function" && actor?.type === "vehicle") {
    const evaluated = designFor(actor, itemList, ruleset);
    auditDerivedDrift(system, evaluated, issues);
  }

  auditPhaseCounters(system, itemList, issues);

  return {
    actorId: actor?.id ?? actor?._id ?? "",
    actorName: actor?.name ?? "",
    actorType: actor?.type ?? "",
    targetRuleset: ruleset,
    compatible: issues.length === 0,
    issues
  };
}

export function worldRulesetCompatibility(actors, targetRuleset, deps = {}) {
  const ruleset = resolveRuleset(targetRuleset);
  const reports = [...(actors ?? [])].map(actor => rulesetCompatibilityReport(actor, actor?.items, ruleset, deps));
  return {
    targetRuleset: ruleset,
    compatible: reports.every(report => report.compatible),
    issueCount: reports.reduce((sum, report) => sum + report.issues.length, 0),
    affectedActors: reports.filter(report => !report.compatible),
    reports
  };
}
