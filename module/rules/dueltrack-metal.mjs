// SPDX-License-Identifier: GPL-3.0-only
// Metal armor salvage, reuse, conversion and scrap patching (Dueltrack 1986 p. 12).
// Pure deterministic rules with no Foundry globals.
import {FACINGS} from "./construction.mjs";
import {bodyFacings} from "./armor-locations.mjs";
import {isTruckCab} from "./oversized.mjs";
import {isFlatbedTrailer} from "./car-trailers.mjs";
import {isSemiFlatbed} from "./big-rigs.mjs";
import {metalUnit,STORED_ARMOR_KIND} from "./armor-type-change.mjs";
import {sectionMetalFinish} from "./metal-finish.mjs";
import {choice,finite} from "./validation.mjs";

export const DUELTRACK_METAL_SOURCE = Object.freeze({publication: "dueltrack-1986", page: 12});
export const METAL_SALVAGE_LOSS = 1;
export const METAL_CONVERSION_WASTE = 0.1;
export const METAL_PATCH_COST_MULTIPLIER = 1.5;
export const METAL_PATCH_WEIGHT_MULTIPLIER = 1.5;
export const METAL_PLATE_KIND = "metalArmorPlate";

const FIELDS = Object.freeze({body: "armor", sidecar: "sidecarArmor", bedBox: "bedBoxArmor"});
const roundCurrency = value => Math.round(value * 100) / 100;
const roundWeight = value => Math.round(value * 1000) / 1000;

const facingsOf = (design, section) => section === "body" && String(design?.body ?? "").startsWith("cycle")
  ? ["front", "rear"]
  : section === "body"
    ? bodyFacings(design?.body)
    : FACINGS;

function assertMetalSection(system, section) {
  if (section === "sidecar" && (!system?.design?.sidecar || system?.sidecar?.attached === false)) {
    throw new Error("This vehicle has no attached sidecar.");
  }
  const hasBox = Boolean(system?.design?.bedBox) && (
    (isTruckCab(system?.design?.body) && system?.design?.bed === "open") ||
    isFlatbedTrailer(system?.design?.body) ||
    isSemiFlatbed(system?.design?.body)
  );
  if (section === "bedBox" && !hasBox) {
    throw new Error("This vehicle has no armored cargo box.");
  }
}

const scaleLowTechMetal = (unit, lowTech) => lowTech
  ? {cost: roundCurrency(unit.cost * 2), weight: roundWeight(unit.weight * 2)}
  : unit;

// Dueltrack p. 12: salvaging metal armor from a wreck is an Easy job and
// automatically destroys 1 point of metal armor during removal.
export function salvageMetalPlatePlan({system, section = "body", facing, inventoryId = "", lowTech = false}) {
  section = choice(section || "body", ["body", "sidecar", "bedBox"], "armor section");
  assertMetalSection(system, section);
  facing = choice(facing, facingsOf(system.design, section), "armor facing");
  const field = FIELDS[section];
  const cell = system?.[field]?.[facing] ?? {};
  const max = Math.max(0, Math.floor(cell.metalMax ?? 0));
  const intact = Math.max(0, Math.min(max, Math.floor(cell.metal ?? 0)));
  if (intact <= 0) throw new Error(`The ${facing} facing has no intact metal armor to salvage.`);
  const materialSection = section === "sidecar" ? "sidecar" : "body";
  const finish = sectionMetalFinish(system.design, materialSection);
  const unit = scaleLowTechMetal(metalUnit(system.design, section, finish, facing), lowTech);
  const destroyed = METAL_SALVAGE_LOSS;
  const usable = Math.max(0, intact - destroyed);
  const weight = roundWeight(usable * unit.weight);
  const cost = roundCurrency(usable * unit.cost);
  const body = section === "sidecar" ? "" : String(system.design?.body ?? "");
  const frame = section === "sidecar" ? String(system.design?.sidecar ?? "") : "";
  const entry = usable > 0 ? {
    inventoryId,
    name: `Salvaged ${facing} metal armor (${usable} point${usable === 1 ? "" : "s"})`,
    type: "component",
    metalPlate: {section, facing, body, frame, metalFinish: finish, points: usable, weight, unitWeight: unit.weight, unitCost: unit.cost},
    system: {kind: METAL_PLATE_KIND, cost, weight, spaces: 0, durability: {value: usable, max: usable}, location: "cargo"}
  } : null;
  return {
    difficulty: "easy",
    section,
    facing,
    field,
    intact,
    max,
    destroyed,
    usable,
    weight,
    cost,
    unit,
    entry
  };
}

// Dueltrack p. 12: placing salvaged metal armor on the same vehicle make/model
// (body/frame) and matching facing is an Easy job. Converting it to a different
// vehicle body/frame or a different facing is a Very Hard job that loses 10% of
// the metal's weight and divides the remaining weight by the target weight per
// point, rounding down; leftover weight stays as scrap metal.
export function metalPlateInstallPlan({entry, system, targetSection = "body", targetFacing, lowTech = false}) {
  const plate = entry?.metalPlate ?? (entry?.system?.kind === STORED_ARMOR_KIND && entry?.storedArmor?.layer === "metal"
    ? {
      section: entry.storedArmor.section ?? "body",
      facing: entry.storedArmor.facing,
      body: entry.storedArmor.body ?? "",
      frame: entry.storedArmor.frame ?? "",
      metalFinish: entry.storedArmor.metalFinish ?? "plain",
      points: Math.max(0, Math.min(Math.floor(entry.storedArmor.points ?? 0), Math.floor(entry.system?.durability?.value ?? 0))),
      weight: roundWeight(
        Math.max(0, Math.min(Math.floor(entry.storedArmor.points ?? 0), Math.floor(entry.system?.durability?.value ?? 0))) *
        (entry.storedArmor.unitWeight ?? (entry.system?.weight && entry.storedArmor.points ? entry.system.weight / entry.storedArmor.points : 0))
      )
    }
    : null);
  if (!plate || !Number.isSafeInteger(plate.points) || plate.points <= 0) {
    throw new Error("Choose a salvaged metal armor plate with intact points.");
  }
  targetSection = choice(targetSection || "body", ["body", "sidecar", "bedBox"], "armor section");
  assertMetalSection(system, targetSection);
  targetFacing = choice(targetFacing, facingsOf(system.design, targetSection), "armor facing");
  const materialSection = targetSection === "sidecar" ? "sidecar" : "body";
  const targetFinish = sectionMetalFinish(system.design, materialSection);
  if ((plate.metalFinish ?? "plain") !== targetFinish) {
    throw new Error(`This salvaged plate has a ${plate.metalFinish ?? "plain"} finish, which does not match the vehicle's ${targetFinish} metal finish.`);
  }
  const targetUnit = scaleLowTechMetal(metalUnit(system.design, targetSection, targetFinish, targetFacing), lowTech);
  const sameVehicle = targetSection === plate.section && (
    targetSection === "sidecar"
      ? Boolean(plate.frame) && plate.frame === system.design?.sidecar
      : Boolean(plate.body) && plate.body === system.design?.body
  );
  const sameFacing = sameVehicle && plate.facing === targetFacing;
  const totalWeight = finite(plate.weight, "Salvaged metal weight", {min: Number.EPSILON});
  if (sameFacing) {
    return {
      mode: "direct",
      difficulty: "easy",
      section: targetSection,
      facing: targetFacing,
      field: FIELDS[targetSection],
      points: plate.points,
      totalWeight,
      wasteWeight: 0,
      usableWeight: totalWeight,
      scrapWeight: 0,
      targetUnit
    };
  }
  const wasteWeight = roundWeight(totalWeight * METAL_CONVERSION_WASTE);
  const usableWeight = roundWeight(totalWeight - wasteWeight);
  const points = Math.floor(usableWeight / targetUnit.weight + 1e-9);
  const scrapWeight = roundWeight(Math.max(0, usableWeight - points * targetUnit.weight));
  return {
    mode: "convert",
    difficulty: "veryHard",
    section: targetSection,
    facing: targetFacing,
    field: FIELDS[targetSection],
    points,
    totalWeight,
    wasteWeight,
    usableWeight,
    scrapWeight,
    targetUnit
  };
}

// Reworking leftover scrap metal loses another 10% of its weight (Dueltrack p. 12).
export function reworkScrapMetal({scrapWeight, targetUnitWeight}) {
  finite(scrapWeight, "Scrap metal weight", {min: Number.EPSILON});
  finite(targetUnitWeight, "Target armor weight per point", {min: Number.EPSILON});
  const wasteWeight = roundWeight(scrapWeight * METAL_CONVERSION_WASTE);
  const usableWeight = roundWeight(scrapWeight - wasteWeight);
  const points = Math.floor(usableWeight / targetUnitWeight + 1e-9);
  const remainingScrap = roundWeight(Math.max(0, usableWeight - points * targetUnitWeight));
  return {wasteWeight, usableWeight, points, remainingScrap};
}

// Sum of available scrap metal weight stored in a vehicle's salvaged inventory.
export function availableScrapWeight(salvaged = []) {
  const total = (salvaged ?? []).reduce((sum, entry) => {
    const w = Number(entry?.scrapMetal?.weight ?? 0);
    return sum + (Number.isFinite(w) && w > 0 ? w : 0);
  }, 0);
  return roundWeight(total);
}

// Deducts `requiredWeight` lbs of scrap metal from `salvaged` entries, returning
// the updated inventory array (dropping depleted entries, reducing partial ones).
export function consumeScrapMetal(salvaged = [], requiredWeight) {
  finite(requiredWeight, "Required scrap metal weight", {min: Number.EPSILON});
  const avail = availableScrapWeight(salvaged);
  if (avail + 1e-9 < requiredWeight) {
    throw new Error(`Requires ${requiredWeight} lbs of scrap metal (${avail} lbs available).`);
  }
  let remaining = requiredWeight;
  const next = [];
  for (const entry of salvaged ?? []) {
    const w = Number(entry?.scrapMetal?.weight ?? 0);
    if (!(Number.isFinite(w) && w > 0) || remaining <= 1e-9) {
      next.push(entry);
      continue;
    }
    if (w <= remaining + 1e-9) {
      remaining = roundWeight(Math.max(0, remaining - w));
      continue;
    }
    const left = roundWeight(w - remaining);
    remaining = 0;
    next.push({
      ...structuredClone(entry),
      name: `Scrap metal (${left} lbs)`,
      scrapMetal: {...structuredClone(entry.scrapMetal), weight: left},
      system: {...structuredClone(entry.system), weight: left}
    });
  }
  return next;
}

// Dueltrack p. 12: patching metal armor without salvage is a Hard mechanic job
// restoring 1 point per successful roll, at 1.5x original cost and 1.5x original
// weight of scrap metal per point (the extra 0.5x weight is lost in working).
export function metalPatchPlan({system, section = "body", facing, availableScrapWeight: availableScrap = null, lowTech = false}) {
  section = choice(section || "body", ["body", "sidecar", "bedBox"], "armor section");
  assertMetalSection(system, section);
  facing = choice(facing, facingsOf(system.design, section), "armor facing");
  const field = FIELDS[section];
  const cell = system?.[field]?.[facing] ?? {};
  const max = Math.max(0, Math.floor(cell.metalMax ?? 0));
  const current = Math.max(0, Math.min(max, Math.floor(cell.metal ?? 0)));
  if (max <= 0) throw new Error(`The ${facing} facing has no metal armor to patch.`);
  if (current >= max) throw new Error(`The ${facing} metal armor is already intact.`);
  const materialSection = section === "sidecar" ? "sidecar" : "body";
  const finish = sectionMetalFinish(system.design, materialSection);
  const unit = scaleLowTechMetal(metalUnit(system.design, section, finish, facing), lowTech);
  const cost = roundCurrency(unit.cost * METAL_PATCH_COST_MULTIPLIER);
  const scrapRequired = roundWeight(unit.weight * METAL_PATCH_WEIGHT_MULTIPLIER);
  const scrapLost = roundWeight(scrapRequired - unit.weight);
  if (availableScrap !== null) {
    finite(availableScrap, "Available scrap metal", {min: 0});
    if (availableScrap + 1e-9 < scrapRequired) {
      throw new Error(`Patching 1 point of ${facing} metal armor requires ${scrapRequired} lbs of scrap metal (${availableScrap} lbs available).`);
    }
  }
  return {
    difficulty: "hard",
    section,
    facing,
    field,
    current,
    max,
    restored: 1,
    nextValue: current + 1,
    cost,
    scrapRequired,
    scrapLost,
    unit
  };
}
