// SPDX-License-Identifier: GPL-3.0-only
// Service handlers for Dueltrack (1986) p. 12 metal armor salvage, reuse,
// conversion and scrap patching.
import {DUELTRACK_METAL_SOURCE,availableScrapWeight,consumeScrapMetal,metalPatchPlan,metalPlateInstallPlan,salvageMetalPlatePlan} from "../rules/dueltrack-metal.mjs";
import {assertBuiltArmor} from "../rules/armor-removal.mjs";
import {armorRecordWith} from "../rules/record-locks.mjs";
import {characterSkill} from "../rules/characters.mjs";
import {maintenanceAttempt} from "../rules/maintenance.mjs";
import {fundsBalance} from "../rules/funds-ledger.mjs";
import {applyFundsTransaction} from "./funds.mjs";
import {requireAllowedSource} from "../rules/publications.mjs";
import {worldPublications} from "./publications.mjs";
import {lowTechCampaignOn} from "./low-tech-campaign.mjs";
import {gmNotice,failureText} from "./gm-notice.mjs";

const newId = () => foundry.utils.randomID();

export async function salvageMetalPlate(actor, payload, person, roll, recalculate) {
  requireAllowedSource("Dueltrack metal armor salvage", DUELTRACK_METAL_SOURCE, worldPublications());
  assertBuiltArmor(actor.system);
  const plan = salvageMetalPlatePlan({
    system: actor.system,
    section: payload.section || "body",
    facing: payload.facing,
    inventoryId: newId(),
    lowTech: lowTechCampaignOn()
  });
  const attempt = maintenanceAttempt({
    skill: characterSkill(person.system, "mechanic"),
    difficulty: plan.difficulty,
    tools: payload.tools,
    dice: (await roll("2d6")).total,
    wounded: person.system.health.value === 2
  });
  const service = foundry.utils.deepClone(actor.system.service ?? {minutes: 0, log: [], salvaged: [], armorStock: []});
  service.salvaged ??= [];
  service.minutes += attempt.minutes;
  service.log.push({
    operation: "salvageMetalPlate",
    target: `${plan.facing} metal armor`,
    mechanicId: person.id,
    ...payload.work,
    tools: payload.tools,
    cost: 0,
    ...attempt
  });
  const changes = {
    "system.service.minutes": service.minutes,
    "system.service.log": service.log
  };
  if (attempt.success) {
    if (plan.entry) {
      service.salvaged.push(plan.entry);
      changes["system.service.salvaged"] = service.salvaged;
    }
    changes[`system.${plan.field}.${plan.facing}.metal`] = 0;
    changes[`system.${plan.field}.${plan.facing}.metalMax`] = 0;
    changes["system.installedArmor"] = armorRecordWith(actor.system, [[plan.section, plan.facing, "metal", 0]]);
  }
  await applyFundsTransaction(actor, {
    delta: 0,
    kind: "service",
    label: `Salvage ${plan.facing} metal armor`
  }, changes);
  if (attempt.success && recalculate) {
    try { await recalculate(actor); } catch (error) { gmNotice(`${actor.name}: refresh after metal salvage failed (${failureText(error)}).`); }
  }
  if (!attempt.success) {
    return `${actor.name}: ${person.name} failed to salvage ${plan.facing} metal armor (${attempt.total} vs ${attempt.threshold}; ${attempt.minutes} min).`;
  }
  return `${actor.name}: ${person.name} salvaged ${plan.facing} metal armor (${attempt.total} vs ${attempt.threshold}; 1 point lost, ${plan.usable} usable point${plan.usable === 1 ? "" : "s"}, ${plan.weight} lbs stored).`;
}

export async function installMetalPlate(actor, payload, person, roll, designFor, recalculate) {
  requireAllowedSource("Dueltrack metal armor reuse", DUELTRACK_METAL_SOURCE, worldPublications());
  assertBuiltArmor(actor.system);
  const service = foundry.utils.deepClone(actor.system.service ?? {minutes: 0, log: [], salvaged: [], armorStock: []});
  service.salvaged ??= [];
  const stockId = String(payload.target ?? "").replace(/^stock:/, "");
  const index = service.salvaged.findIndex(item => item.inventoryId === stockId);
  if (index < 0) throw new Error("Choose a salvaged metal armor plate from this vehicle's inventory.");
  const entry = service.salvaged[index];
  const plan = metalPlateInstallPlan({
    entry,
    system: actor.system,
    targetSection: payload.section || "body",
    targetFacing: payload.facing,
    lowTech: lowTechCampaignOn()
  });
  if (plan.points <= 0) {
    throw new Error(`This salvaged plate (${plan.usableWeight} lbs usable after 10% conversion loss) is not enough for 1 point of ${plan.facing} metal armor (${plan.targetUnit.weight} lbs/pt).`);
  }
  const addedWeight = plan.points * plan.targetUnit.weight;
  if (designFor) {
    const stats = designFor();
    if (stats.weight + addedWeight > stats.maxLoad + 1e-6) {
      throw new Error(`Installing ${plan.points} metal armor point${plan.points === 1 ? "" : "s"} (${addedWeight} lbs) exceeds the vehicle's maximum load.`);
    }
    const nextArmor = {armor: foundry.utils.deepClone(actor.system.armor), sidecarArmor: foundry.utils.deepClone(actor.system.sidecarArmor), bedBoxArmor: foundry.utils.deepClone(actor.system.bedBoxArmor)};
    nextArmor[plan.field][plan.facing].metalMax = (Number(nextArmor[plan.field][plan.facing].metalMax) || 0) + plan.points;
    nextArmor[plan.field][plan.facing].metal = (Number(nextArmor[plan.field][plan.facing].metal) || 0) + plan.points;
    const currentErrors = new Set(stats.errors ?? []);
    const addedErrors = (designFor(undefined, nextArmor).errors ?? []).filter(error => !currentErrors.has(error));
    if (addedErrors.length) throw new Error(addedErrors.join(" "));
  }
  const attempt = maintenanceAttempt({
    skill: characterSkill(person.system, "mechanic"),
    difficulty: plan.difficulty,
    tools: payload.tools,
    dice: (await roll("2d6")).total,
    wounded: person.system.health.value === 2
  });
  service.minutes += attempt.minutes;
  service.log.push({
    operation: "installMetalPlate",
    target: `${plan.facing} metal armor (${plan.mode})`,
    mechanicId: person.id,
    ...payload.work,
    tools: payload.tools,
    cost: 0,
    ...attempt
  });
  const changes = {
    "system.service.minutes": service.minutes,
    "system.service.log": service.log
  };
  if (attempt.success) {
    service.salvaged.splice(index, 1);
    if (plan.scrapWeight > 0) {
      service.salvaged.push({
        inventoryId: newId(),
        name: `Scrap metal (${plan.scrapWeight} lbs)`,
        type: "component",
        scrapMetal: {weight: plan.scrapWeight},
        system: {kind: "scrapMetal", cost: 0, weight: plan.scrapWeight, spaces: 0, durability: {value: 1, max: 1}, location: "cargo"}
      });
    }
    changes["system.service.salvaged"] = service.salvaged;
    const cell = actor.system[plan.field][plan.facing];
    const nextMetal = (Number(cell.metal) || 0) + plan.points;
    const nextMax = (Number(cell.metalMax) || 0) + plan.points;
    changes[`system.${plan.field}.${plan.facing}.metal`] = nextMetal;
    changes[`system.${plan.field}.${plan.facing}.metalMax`] = nextMax;
    changes["system.installedArmor"] = armorRecordWith(actor.system, [[plan.section, plan.facing, "metal", nextMax]]);
  }
  await applyFundsTransaction(actor, {
    delta: 0,
    kind: "service",
    label: `Install salvaged ${plan.facing} metal armor`
  }, changes);
  if (attempt.success && recalculate) {
    try { await recalculate(actor); } catch (error) { gmNotice(`${actor.name}: refresh after metal install failed (${failureText(error)}).`); }
  }
  if (!attempt.success) {
    return `${actor.name}: ${person.name} failed to ${plan.mode === "convert" ? "convert and fit" : "fit"} salvaged metal armor on ${plan.facing} (${attempt.total} vs ${attempt.threshold}; ${attempt.minutes} min).`;
  }
  const scrapNote = plan.scrapWeight > 0 ? ` (${plan.wasteWeight} lbs lost in conversion, ${plan.scrapWeight} lbs scrap saved)` : "";
  return `${actor.name}: ${person.name} fitted ${plan.points} point${plan.points === 1 ? "" : "s"} of salvaged metal armor on ${plan.facing} (${attempt.total} vs ${attempt.threshold})${scrapNote}.`;
}

export async function patchMetalArmor(actor, payload, person, roll, recalculate) {
  requireAllowedSource("Dueltrack metal armor patching", DUELTRACK_METAL_SOURCE, worldPublications());
  assertBuiltArmor(actor.system);
  const service = foundry.utils.deepClone(actor.system.service ?? {minutes: 0, log: [], salvaged: []});
  service.salvaged ??= [];
  const scrapAvailable = availableScrapWeight(service.salvaged);
  const plan = metalPatchPlan({
    system: actor.system,
    section: payload.section || "body",
    facing: payload.facing,
    availableScrapWeight: scrapAvailable,
    lowTech: lowTechCampaignOn()
  });
  const funds = fundsBalance(actor.system.service);
  if (funds < plan.cost) {
    throw new Error(`Patching 1 point of ${plan.facing} metal armor requires $${plan.cost} from service funds.`);
  }
  const attempt = maintenanceAttempt({
    skill: characterSkill(person.system, "mechanic"),
    difficulty: plan.difficulty,
    tools: payload.tools,
    dice: (await roll("2d6")).total,
    wounded: person.system.health.value === 2
  });
  service.minutes += attempt.minutes;
  service.log.push({
    operation: "patchMetalArmor",
    target: `${plan.facing} metal armor`,
    mechanicId: person.id,
    ...payload.work,
    tools: payload.tools,
    cost: attempt.success ? plan.cost : 0,
    scrapRequired: plan.scrapRequired,
    ...attempt
  });
  const changes = {
    "system.service.minutes": service.minutes,
    "system.service.log": service.log
  };
  if (attempt.success) {
    service.salvaged = consumeScrapMetal(service.salvaged, plan.scrapRequired);
    changes["system.service.salvaged"] = service.salvaged;
    changes[`system.${plan.field}.${plan.facing}.metal`] = plan.nextValue;
  }
  await applyFundsTransaction(actor, {
    delta: attempt.success ? -plan.cost : 0,
    kind: "service",
    label: `Patch ${plan.facing} metal armor`
  }, changes);
  if (attempt.success && recalculate) {
    try { await recalculate(actor); } catch (error) { gmNotice(`${actor.name}: refresh after metal patch failed (${failureText(error)}).`); }
  }
  if (!attempt.success) {
    return `${actor.name}: ${person.name} failed to patch ${plan.facing} metal armor (${attempt.total} vs ${attempt.threshold}; ${attempt.minutes} min).`;
  }
  return `${actor.name}: ${person.name} patched 1 point of ${plan.facing} metal armor to ${plan.nextValue}/${plan.max} (${attempt.total} vs ${attempt.threshold}; $${plan.cost}, ${plan.scrapRequired} lbs scrap metal used).`;
}
