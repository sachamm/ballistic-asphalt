// SPDX-License-Identifier: GPL-3.0-only
// GM-facing Foundry v14 sample-asset lookup and import service (#837).
// Pure payload builders are testable without Foundry globals; import helpers
// require an active GM user and Foundry Actor/Scene/JournalEntry constructors.
import {bodyFacings, isTruckBody} from "../rules/armor-locations.mjs";
import {FACINGS} from "../rules/construction.mjs";
import {counterSize, isRacingBody} from "../rules/vehicles.mjs";
import {pedestrianSize} from "../rules/pedestrians.mjs";
import {FUNDS_LEDGER_VERSION} from "../rules/funds-ledger.mjs";
import {isBusBody, OVERSIZED_WHEELS} from "../rules/oversized.mjs";
import {isCarTrailer, trailerWheels} from "../rules/car-trailers.mjs";
import {isTractorBody, isSemiTrailer, semiTrailerWheels} from "../rules/big-rigs.mjs";
import {isCycleBody, isTrikeBody} from "../rules/cycles-trikes.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {isWaterBody, JET_DRIVE} from "../rules/boats.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {artwork} from "./counters.mjs";
import {DEFAULT_SCENE_GRID_APPEARANCE, QUARTER_INCH_GRID_STYLE} from "./quarter-inch-grid.mjs";

const clone = value => structuredClone(value);

const escapeHtml = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

const BODY_ARMOR_DEFAULT_DP = Object.freeze({
  standard: 3,
  blended: 3,
  improved: 6,
  impact: 6,
  blendedImproved: 6,
  legacy: 0,
  none: 0,
  "": 0
});

const TOP_LEVEL_DRIVER_SKILLS = new Set(["driving", "gunnery", "mechanic"]);
const VALID_FOUNDRY_ID = /^[A-Za-z0-9]{16}$/;

function normalizeTireSpec(target) {
  if (!target || typeof target !== "object") return;
  if (target.tire === "radial") {
    target.tire = "resistant";
    target.radial = true;
  } else if (target.tire === "offroadSolid") {
    target.tire = "solid";
    target.offroad = true;
  }
}

function defaultWheelsForBody(body, design) {
  if (isCycleBody(body)) return 2;
  if (isTrikeBody(body)) return 3;
  if (isTruckBody(body) || isBusBody(body) || isTractorBody(body)) return OVERSIZED_WHEELS;
  if (isCarTrailer(body)) return trailerWheels(body);
  if (isSemiTrailer(body)) return semiTrailerWheels(design.trailerFrontWheels ?? 0);
  if (isWaterBody(body) || isHoverBody(body)) return 0;
  if (isHelicopterBody(body)) return design.retractableLandingGear ? 3 : 0;
  return 4;
}

function sanitizeEmbeddedDoc(doc) {
  const copy = clone(doc);
  if (copy && typeof copy === "object" && "_id" in copy) {
    if (typeof copy._id !== "string" || !VALID_FOUNDRY_ID.test(copy._id)) {
      delete copy._id;
    }
  }
  return copy;
}

function sanitizeWall(doc) {
  const copy = sanitizeEmbeddedDoc(doc);
  const edge = copy?.flags?.["ballistic-asphalt"]?.edge;
  if (edge !== undefined && edge !== null) {
    for (const field of ["move", "sight", "light", "sound"]) {
      if (copy[field] === undefined) copy[field] = 0;
    }
  }
  return copy;
}

function assertEmbeddedCreated(result, expected, label) {
  if (Array.isArray(result) ? result.length < expected : !result) {
    throw new Error(`Incomplete ${label} creation: expected ${expected} document(s).`);
  }
}

async function restoreActorArtwork(actor, actorData) {
  if (typeof actor?.update !== "function") return;
  const patch = {};
  if (actorData.img && actor.img !== actorData.img) patch.img = actorData.img;
  const desiredToken = actorData.prototypeToken?.texture?.src;
  if (desiredToken && actor.prototypeToken?.texture?.src !== desiredToken) {
    patch["prototypeToken.texture.src"] = desiredToken;
  }
  if (Object.keys(patch).length) await actor.update(patch);
}

async function cleanupCreated(docs) {
  for (let i = docs.length - 1; i >= 0; i -= 1) {
    const doc = docs[i];
    if (typeof doc?.delete === "function") {
      try { await doc.delete(); } catch { /* best-effort rollback */ }
    }
  }
}

function requireGM(user) {
  const live = globalThis.game?.user;
  const effective = live ?? user;
  if (!effective?.isGM || (user && !user.isGM)) {
    throw new Error("Only the GM can import sample assets.");
  }
}

// --- Pure Query & Filter Helpers ---

export function filterSampleDrivers(drivers, { tier = "", ruleset = "", primarySkill = "", query = "" } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  return drivers.filter(entry => {
    if (tier && entry.tier !== tier) return false;
    if (ruleset && entry.ruleset !== ruleset) return false;
    if (primarySkill && entry.primarySkill !== primarySkill) return false;
    if (q) {
      const hay = `${entry.name} ${entry.handle ?? ""} ${entry.role ?? ""} ${entry.backstory ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterSampleVehicles(vehicles, { family = "", division = "", role = "", manufacturer = "", ruleset = "", query = "" } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  return vehicles.filter(entry => {
    if (family && entry.family !== family) return false;
    if (division && entry.division !== division) return false;
    if (role && entry.role !== role) return false;
    if (manufacturer && entry.manufacturer !== manufacturer) return false;
    if (ruleset && entry.ruleset !== ruleset) return false;
    if (q) {
      const hay = `${entry.name} ${entry.marketing?.tagline ?? ""} ${entry.roleSummary ?? ""} ${entry.design?.body ?? entry.body ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterSampleMaps(maps, { category = "", ruleset = "", query = "" } = {}) {
  const q = String(query ?? "").trim().toLowerCase();
  return maps.filter(entry => {
    if (category && entry.category !== category) return false;
    if (ruleset && entry.ruleset !== ruleset) return false;
    if (q) {
      const hay = `${entry.name} ${entry.summary ?? ""} ${entry.scenario?.brief ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// --- Pure Foundry v14 Document Payload Builders ---

export function buildDriverActorData(sample, { folder = null } = {}) {
  if (!sample || !sample.key || !sample.name) throw new RangeError("Sample driver requires key and name.");
  const campaignSkills = clone(sample.campaign?.skills ?? []);
  const seenSkills = new Set();
  for (const row of campaignSkills) {
    if (!row || typeof row.key !== "string" || !row.key) {
      throw new RangeError("Driver campaign.skills entries require a non-empty string key.");
    }
    if (TOP_LEVEL_DRIVER_SKILLS.has(row.key)) {
      throw new RangeError(`Skill "${row.key}" must be set on the top-level driver record, not in campaign.skills.`);
    }
    if (seenSkills.has(row.key)) {
      throw new RangeError(`Duplicate skill "${row.key}" in campaign.skills.`);
    }
    seenSkills.add(row.key);
  }
  const portrait = sample.portrait || "systems/ballistic-asphalt/assets/pedestrian.svg";
  const tokenArt = sample.tokenImage || "systems/ballistic-asphalt/assets/pedestrian.svg";
  const fundsRaw = Number(sample.campaign?.funds ?? sample.campaign?.fundsBase ?? 0);
  const rawArmorType = sample.bodyArmorType ?? "legacy";
  const bodyArmorType = rawArmorType === "" || rawArmorType === "none" ? "legacy" : rawArmorType;
  const defaultArmorDp = BODY_ARMOR_DEFAULT_DP[rawArmorType] ?? 0;
  const campaign = {
    general: Number(sample.campaign?.general ?? 0),
    fundsBase: Number.isFinite(fundsRaw) && fundsRaw >= 0 ? fundsRaw : 0,
    ledger: {},
    ledgerVersion: FUNDS_LEDGER_VERSION,
    prestige: Number(sample.campaign?.prestige ?? 0),
    months: Number(sample.campaign?.months ?? 0),
    skillPoints: clone(sample.campaign?.skillPoints ?? []),
    skills: campaignSkills,
    log: clone(sample.campaign?.log ?? [])
  };
  const inventoryLines = (sample.carInventory ?? []).map(item =>
    `- ${item.nickname ? `${item.nickname} (${item.vehicleKey})` : item.vehicleKey}${item.condition ? ` [${item.condition}]` : ""}${item.notes ? `: ${item.notes}` : ""}`
  );
  const vehicleGearLines = (sample.vehicleGear ?? []).map(item =>
    `- ${item.preset}${item.quantity && item.quantity !== 1 ? ` x${item.quantity}` : ""}${item.notes ? `: ${item.notes}` : ""}`
  );
  const notesParts = [
    sample.handle ? `Handle: ${sample.handle}` : "",
    sample.role ? `Role: ${sample.role}` : "",
    sample.backstory ?? "",
    inventoryLines.length ? `Vehicle Inventory:\n${inventoryLines.join("\n")}` : "",
    vehicleGearLines.length ? `Vehicle-Stowed Equipment:\n${vehicleGearLines.join("\n")}` : ""
  ].filter(Boolean);

  return {
    name: sample.name,
    type: "driver",
    img: portrait,
    ...(folder ? { folder } : {}),
    flags: {
      "ballistic-asphalt": {
        sampleKey: sample.key,
        sampleRuleset: sample.ruleset ?? "deluxe-1985",
        sampleTier: sample.tier ?? "",
        carInventory: clone(sample.carInventory ?? []),
        vehicleGear: clone(sample.vehicleGear ?? [])
      }
    },
    prototypeToken: {
      name: sample.name,
      actorLink: true,
      ...pedestrianSize(),
      texture: { src: tokenArt, fit: "contain" }
    },
    system: {
      driving: Number(sample.driving ?? -1),
      gunnery: Number(sample.gunnery ?? -1),
      mechanic: Number(sample.mechanic ?? -1),
      health: { value: Number(sample.health?.value ?? 3), max: Number(sample.health?.max ?? 3) },
      onFoot: sample.onFoot !== false,
      bodyArmor: {
        value: Number(sample.bodyArmor?.value ?? defaultArmorDp),
        max: Number(sample.bodyArmor?.max ?? defaultArmorDp)
      },
      bodyArmorType,
      wornArmor: "",
      campaign,
      notes: notesParts.join("\n\n")
    }
  };
}

export function buildVehicleActorData(sample, { items = [], stats = null, crew = [], folder = null } = {}) {
  if (!sample || !sample.key || !sample.name || !sample.design?.body) {
    throw new RangeError("Sample vehicle requires key, name, and design.body.");
  }
  const design = clone(sample.design);
  const body = design.body;
  const isWaterOrAir = isHelicopterBody(body) || isWaterBody(body) || isHoverBody(body);
  const isOversizedOrTrailer = isTruckBody(body) || isBusBody(body) || isTractorBody(body) || isSemiTrailer(body) || isCarTrailer(body);
  if (isCycleBody(body)) design.driverSide = "";
  if (!isWaterOrAir && design.suspension === undefined) {
    design.suspension = isOversizedOrTrailer || isRacingBody(body) ? "heavy" : "light";
  }
  if (!isWaterOrAir && design.tire === undefined) {
    design.tire = "standard";
  }
  normalizeTireSpec(design);
  if (design.rearTires?.tire) normalizeTireSpec(design.rearTires);
  if (design.grasshopper && design.grasshopperPlant && !design.plant) {
    design.plant = design.grasshopperPlant;
  }
  delete design.grasshopperPlant;
  if (design.wheels === undefined) {
    design.wheels = defaultWheelsForBody(body, design);
  }
  const img = sample.image || artwork(body);
  const tokenArt = sample.tokenImage || artwork(body);
  const armorFaces = bodyFacings(body);
  const armor = Object.fromEntries(armorFaces.map(face => {
    const max = Number(sample.armor?.[face] ?? 0);
    const metalMax = Number(sample.metal?.[face] ?? 0);
    return [face, { value: max, max, metal: metalMax, metalMax }];
  }));
  const sidecarArmor = Object.fromEntries(FACINGS.map(face => {
    const max = Number(sample.sidecarArmor?.[face] ?? 0);
    const metalMax = Number(sample.sidecarMetal?.[face] ?? 0);
    return [face, { value: max, max, metal: metalMax, metalMax }];
  }));
  const bedBoxArmor = Object.fromEntries(FACINGS.map(face => {
    const max = Number(sample.bedBoxArmor?.[face] ?? 0);
    const metalMax = Number(sample.bedBoxMetal?.[face] ?? 0);
    return [face, { value: max, max, metal: metalMax, metalMax }];
  }));
  const sidecar = design.sidecar
    ? { attached: true, frame: design.sidecar, side: design.sidecarSide ?? "right" }
    : { attached: false };
  const notesLines = [
    sample.marketing?.headline ? `${sample.marketing.headline}` : "",
    sample.marketing?.tagline ? `"${sample.marketing.tagline}"` : "",
    sample.roleSummary ?? "",
    sample.marketing?.brochureCopy ?? ""
  ].filter(Boolean);
  const powerMax = Number(stats?.powerUnits ?? stats?.powerCapacity ?? 0);
  const needsTires = Number(design.wheels ?? 0) > 0;
  const initialized = Boolean(sample.initialized && (!needsTires || (Array.isArray(sample.tires) && sample.tires.length > 0)));

  return {
    name: sample.name,
    type: "vehicle",
    img,
    ...(folder ? { folder } : {}),
    flags: {
      "ballistic-asphalt": {
        sampleKey: sample.key,
        sampleRuleset: sample.ruleset ?? "deluxe-1985",
        sampleDivision: sample.division ?? "",
        sampleManufacturer: sample.manufacturer ?? "",
        sampleRole: sample.role ?? "",
        marketing: clone(sample.marketing ?? {})
      }
    },
    prototypeToken: {
      name: sample.name,
      actorLink: true,
      ...counterSize(body),
      texture: { src: tokenArt, fit: "contain" }
    },
    system: {
      initialized,
      ...(initialized ? { tires: needsTires ? clone(sample.tires) : [] } : {}),
      acceleration: Number(stats?.acceleration ?? 0),
      topSpeed: Number(stats?.topSpeed ?? 0),
      handlingClass: Number(stats?.handlingClass ?? 0),
      handling: Number(stats?.handlingClass ?? 0),
      power: {
        value: Number.isFinite(powerMax) && powerMax >= 0 ? powerMax : 0,
        max: Number.isFinite(powerMax) && powerMax >= 0 ? powerMax : 0
      },
      design,
      armor,
      sidecarArmor,
      bedBoxArmor,
      sidecar,
      crew: clone(crew),
      notes: notesLines.join("\n\n")
    },
    items: clone(items)
  };
}

export function buildBrochureJournalData(sample, { stats = null, manufacturerName = "" } = {}) {
  if (!sample || !sample.key || !sample.name) throw new RangeError("Sample vehicle requires key and name.");
  const m = sample.marketing ?? {};
  const formatNum = value => typeof value === "number" && Number.isFinite(value) ? escapeHtml(value.toLocaleString("en-US")) : "—";
  const formatStat = value => typeof value === "number" && Number.isFinite(value) ? escapeHtml(value) : "—";
  const weightLine = (label, weight, limit) =>
    `<li><strong>${label}:</strong> ${formatNum(weight)}${Number.isFinite(limit) ? " / " + formatNum(limit) : ""} lb</li>`;
  const semi = isSemiTrailer(sample.design?.body);
  const weights = () => {
    if (semi) {
      const occupied = sample.crew || sample.gunners || sample.passengers;
      return weightLine(occupied ? "Weight before freight" : "Empty weight", stats.weight) +
        "<li>The tractor power plant limits the combined weight of tractor, trailer and freight.</li>";
    }
    if (stats.jetDrive && Number.isFinite(stats.power) && Number.isFinite(stats.maxLoad)) {
      const poweredLimit = Math.floor(stats.power / JET_DRIVE.minPowerWeightRatio);
      if (poweredLimit < stats.maxLoad) {
        return weightLine("Weight / jet drive limit", stats.weight, poweredLimit) +
          weightLine("Hull limit", stats.maxLoad);
      }
    }
    if (!sample.design?.sidecar) return weightLine("Weight", stats.weight, stats.maxLoad);
    const sidecarWeight = stats.sidecarWeight ?? stats.sidecar?.weight;
    if (!Number.isFinite(stats.cycleWeight) || !Number.isFinite(sidecarWeight)) {
      return weightLine("Combined weight", stats.weight);
    }
    return weightLine("Motorcycle", stats.cycleWeight, stats.maxLoad) +
      weightLine("Sidecar", sidecarWeight, stats.sidecarMaxLoad ?? stats.sidecar?.maxLoad);
  };
  const specs = stats
    ? `<ul><li><strong>Price:</strong> ${typeof stats.cost === "number" && Number.isFinite(stats.cost) ? `$${formatNum(stats.cost)}` : "—"}</li>` +
      weights() +
      (semi ? "<li>Speed, acceleration and handling depend on the coupled tractor and load.</li>" :
        `<li><strong>Top speed / Acceleration:</strong> ${formatStat(stats.topSpeed)} mph / ${formatStat(stats.acceleration)} mph per turn</li>` +
        `<li><strong>Handling class:</strong> ${formatStat(stats.handlingClass)}</li>`) + "</ul>"
    : "";
  const features = Array.isArray(m.highlights) && m.highlights.length
    ? `<ul>${m.highlights.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
    : "";
  const paragraphs = String(m.brochureCopy ?? "")
    .split(/\r?\n\s*\r?\n/)
    .map(text => text.trim())
    .filter(Boolean)
    .map(text => `<p>${escapeHtml(text)}</p>`);
  const content = [
    sample.image ? `<figure><img src="${escapeHtml(sample.image)}" alt="${escapeHtml(sample.name)}"></figure>` : "",
    m.tagline ? `<p><em>${escapeHtml(m.tagline)}</em></p>` : "",
    manufacturerName ? `<p><strong>Manufacturer:</strong> ${escapeHtml(manufacturerName)}${m.modelYear ? ` · ${escapeHtml(m.modelYear)}` : ""}</p>` : "",
    ...paragraphs,
    features,
    specs
  ].filter(Boolean).join("\n");

  return {
    name: `${sample.name} — Dealer Brochure`,
    pages: [{ name: sample.name, type: "text", text: { content, format: 1 } }],
    flags: { "ballistic-asphalt": { sampleKey: sample.key, sampleKind: "brochure" } }
  };
}

export function buildSceneData(sample, { folder = null } = {}) {
  if (!sample || !sample.key || !sample.name) throw new RangeError("Sample map requires key and name.");
  const unmarkedGround = sample.unmarkedGround ?? "road";
  if (!["road", "offroad"].includes(unmarkedGround)) {
    throw new RangeError(`unmarkedGround must be "road" or "offroad"; received "${String(unmarkedGround)}".`);
  }
  const width = Number(sample.width ?? 2400);
  const height = Number(sample.height ?? 1600);
  const distance = Number(sample.grid?.distance ?? 15);
  const size = Number(sample.grid?.size ?? 100);
  const background = {
    color: sample.backgroundColor ?? "#26313b",
    ...(sample.background ? { src: sample.background } : {})
  };
  return {
    name: sample.name,
    width,
    height,
    padding: Number(sample.padding ?? 0.05),
    initialLevel: "defaultLevel0000",
    levels: [{
      _id: "defaultLevel0000",
      name: sample.levelName ?? "Ground",
      background
    }],
    grid: {
      type: Number(sample.grid?.type ?? 1),
      size,
      distance,
      units: sample.grid?.units ?? "ft",
      style: sample.grid?.style ?? QUARTER_INCH_GRID_STYLE,
      color: sample.grid?.color ?? DEFAULT_SCENE_GRID_APPEARANCE.color,
      alpha: Number(sample.grid?.alpha ?? DEFAULT_SCENE_GRID_APPEARANCE.alpha),
      thickness: Number(sample.grid?.thickness ?? DEFAULT_SCENE_GRID_APPEARANCE.thickness)
    },
    tokenVision: Boolean(sample.tokenVision ?? false),
    ...(folder ? { folder } : {}),
    flags: {
      "ballistic-asphalt": {
        sampleKey: sample.key,
        sampleRuleset: sample.ruleset ?? "deluxe-1985",
        sampleCategory: sample.category ?? "",
        unmarkedGround,
        spawns: clone(sample.spawns ?? []),
        requiredPublications: clone(sample.requiredPublications ?? [])
      }
    },
    regions: (sample.regions ?? []).map(sanitizeEmbeddedDoc),
    walls: (sample.walls ?? []).map(sanitizeWall)
  };
}

export function buildScenarioJournalData(sample) {
  if (!sample || !sample.key || !sample.name) throw new RangeError("Sample map requires key and name.");
  const s = sample.scenario ?? {};
  const objectives = Array.isArray(s.objectives) && s.objectives.length
    ? `<h3>Objectives</h3><ul>${s.objectives.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
    : "";
  const hazards = Array.isArray(s.tacticalNotes) && s.tacticalNotes.length
    ? `<h3>Tactical Notes</h3><ul>${s.tacticalNotes.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
    : "";
  const content = [
    sample.background ? `<figure><img src="${escapeHtml(sample.background)}" alt="${escapeHtml(sample.name)}"></figure>` : "",
    sample.summary ? `<p>${escapeHtml(sample.summary)}</p>` : "",
    s.brief ? `<h3>Scenario Brief</h3><p>${escapeHtml(s.brief)}</p>` : "",
    objectives,
    hazards
  ].filter(Boolean).join("\n");
  return {
    name: `${sample.name} — Scenario Guide`,
    pages: [{ name: sample.name, type: "text", text: { content, format: 1 } }],
    flags: { "ballistic-asphalt": { sampleKey: sample.key, sampleKind: "scenario" } }
  };
}

// --- Foundry v14 GM Import Helpers ---

export async function importSampleVehicle(sample, { user, items = [], stats = null, crew = [], folder = null, createBrochure = false, manufacturerName = "" } = {}) {
  requireGM(user);
  const payload = buildVehicleActorData(sample, { items, stats, crew, folder });
  const { items: embeddedItems, ...actorData } = payload;
  const created = [];
  const actor = await Actor.create(actorData);
  if (!actor) throw new Error(`Failed to create sample vehicle actor "${sample.name}".`);
  created.push(actor);
  try {
    await restoreActorArtwork(actor, actorData);
    if (embeddedItems.length && typeof actor?.createEmbeddedDocuments === "function") {
      const createdItems = await actor.createEmbeddedDocuments("Item", embeddedItems);
      assertEmbeddedCreated(createdItems, embeddedItems.length, "vehicle Item");
    }
    let journal = null;
    if (createBrochure && typeof JournalEntry?.create === "function") {
      journal = await JournalEntry.create(buildBrochureJournalData(sample, { stats, manufacturerName }));
      if (!journal) throw new Error(`Failed to create brochure journal for "${sample.name}".`);
      created.push(journal);
    }
    return { actor, journal };
  } catch (err) {
    await cleanupCreated(created);
    throw err;
  }
}

export async function importSampleDriver(sample, { user, personalItems = [], resolvePersonalItem = null, vehicleCatalog = null, resolveVehicle = null, includeVehicles = false, folder = null } = {}) {
  requireGM(user);
  const actorData = buildDriverActorData(sample, { folder });
  const created = [];
  const actor = await Actor.create(actorData);
  if (!actor) throw new Error(`Failed to create sample driver actor "${sample.name}".`);
  created.push(actor);
  try {
    await restoreActorArtwork(actor, actorData);
    let itemsToCreate = [];
    if (personalItems.length) {
      itemsToCreate = clone(personalItems);
    } else if (typeof resolvePersonalItem === "function" && Array.isArray(sample.personalGear)) {
      for (const gear of sample.personalGear) {
        const resolved = resolvePersonalItem(gear);
        if (!resolved) {
          throw new Error(`Unresolved personal gear "${gear?.preset ?? "unknown"}" for driver "${sample.name}".`);
        }
        itemsToCreate.push(clone(resolved));
      }
    }
    if (itemsToCreate.length && typeof actor?.createEmbeddedDocuments === "function") {
      const createdItems = await actor.createEmbeddedDocuments("Item", itemsToCreate);
      assertEmbeddedCreated(createdItems, itemsToCreate.length, "driver Item");
      const armorType = actorData.system.bodyArmorType;
      const armorMax = actorData.system.bodyArmor?.max ?? 0;
      if (armorMax > 0 && armorType && armorType !== "legacy") {
        const matchesArmor = item => item?.system?.personal && item.system?.kind === "personalArmor"
          && item.system?.armorProtection === armorType && (item.system?.quantity ?? 1) === 1;
        const createdMatch = createdItems.find(item => item?.id && matchesArmor(item));
        const fallbackIdx = !createdMatch ? itemsToCreate.findIndex(matchesArmor) : -1;
        const wornArmorId = createdMatch?.id ?? (fallbackIdx >= 0 ? createdItems[fallbackIdx]?.id : null);
        if (wornArmorId && typeof actor?.update === "function") {
          await actor.update({ "system.wornArmor": wornArmorId });
        }
      }
    }
    const vehicles = [];
    if (includeVehicles && (vehicleCatalog || resolveVehicle)) {
      for (const inv of sample.carInventory ?? []) {
        const spec = resolveVehicle
          ? resolveVehicle(inv.vehicleKey)
          : vehicleCatalog && Object.hasOwn(vehicleCatalog, inv.vehicleKey)
            ? vehicleCatalog[inv.vehicleKey]
            : null;
        if (!spec) {
          throw new Error(`Unresolved vehicleKey "${inv?.vehicleKey ?? "unknown"}" in carInventory for driver "${sample.name}".`);
        }
        const vSample = spec.sample ?? spec;
        const vBody = vSample.design?.body ?? "";
        const isTrailer = isCarTrailer(vBody) || isSemiTrailer(vBody);
        const role = inv.role ?? "driver";
        const crew = isTrailer && role === "driver"
          ? []
          : [{ actorId: actor.id, role }];
        const res = await importSampleVehicle(vSample, {
          user,
          items: spec.items ?? [],
          stats: spec.stats ?? null,
          crew,
          folder
        });
        vehicles.push(res.actor);
        created.push(res.actor);
      }
    }
    return { actor, vehicles };
  } catch (err) {
    await cleanupCreated(created);
    throw err;
  }
}

export async function importSampleMap(sample, { user, folder = null, createScenarioJournal = false, activate = false } = {}) {
  requireGM(user);
  const data = buildSceneData(sample, { folder });
  const { regions, walls, ...sceneData } = data;
  const created = [];
  const scene = await Scene.create(sceneData);
  if (!scene) throw new Error(`Failed to create sample map scene "${sample.name}".`);
  created.push(scene);
  try {
    if (regions.length && typeof scene?.createEmbeddedDocuments === "function") {
      const createdRegions = await scene.createEmbeddedDocuments("Region", regions);
      assertEmbeddedCreated(createdRegions, regions.length, "Region");
    }
    if (walls.length && typeof scene?.createEmbeddedDocuments === "function") {
      const createdWalls = await scene.createEmbeddedDocuments("Wall", walls);
      assertEmbeddedCreated(createdWalls, walls.length, "Wall");
    }
    let journal = null;
    if (createScenarioJournal && typeof JournalEntry?.create === "function") {
      journal = await JournalEntry.create(buildScenarioJournalData(sample));
      if (!journal) throw new Error(`Failed to create scenario journal for "${sample.name}".`);
      created.push(journal);
    }
    if (activate && typeof scene?.activate === "function") await scene.activate();
    return { scene, journal };
  } catch (err) {
    await cleanupCreated(created);
    throw err;
  }
}
