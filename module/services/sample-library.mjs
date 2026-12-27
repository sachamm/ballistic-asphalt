// SPDX-License-Identifier: GPL-3.0-only
// GM-facing Foundry v14 sample-asset lookup and import service (#837).
// Pure payload builders are testable without Foundry globals; import helpers
// require an active GM user and Foundry Actor/Scene/JournalEntry constructors.
import {bodyFacings} from "../rules/armor-locations.mjs";
import {FACINGS} from "../rules/construction.mjs";
import {counterSize} from "../rules/vehicles.mjs";
import {pedestrianSize} from "../rules/pedestrians.mjs";
import {FUNDS_LEDGER_VERSION} from "../rules/funds-ledger.mjs";
import {artwork} from "./counters.mjs";

const clone = value => structuredClone(value);

const escapeHtml = value => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

function requireGM(user) {
  if (!user?.isGM) throw new Error("Only the GM can import sample assets.");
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
      const hay = `${entry.name} ${entry.marketing?.tagline ?? ""} ${entry.roleSummary ?? ""} ${entry.design?.body ?? ""}`.toLowerCase();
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
  const portrait = sample.portrait || "systems/ballistic-asphalt/assets/pedestrian.svg";
  const tokenArt = "systems/ballistic-asphalt/assets/pedestrian.svg";
  const funds = Number(sample.campaign?.funds ?? 0);
  const campaign = {
    general: Number(sample.campaign?.general ?? 0),
    fundsBase: Number.isFinite(funds) && funds >= 0 ? funds : 0,
    ledger: {},
    ledgerVersion: FUNDS_LEDGER_VERSION,
    prestige: Number(sample.campaign?.prestige ?? 0),
    months: Number(sample.campaign?.months ?? 0),
    skillPoints: clone(sample.campaign?.skillPoints ?? []),
    skills: clone(sample.campaign?.skills ?? []),
    log: clone(sample.campaign?.log ?? [])
  };
  const inventoryLines = (sample.carInventory ?? []).map(item =>
    `- ${item.nickname ? `${item.nickname} (${item.vehicleKey})` : item.vehicleKey}${item.condition ? ` [${item.condition}]` : ""}${item.notes ? `: ${item.notes}` : ""}`
  );
  const notesParts = [
    sample.handle ? `Handle: ${sample.handle}` : "",
    sample.role ? `Role: ${sample.role}` : "",
    sample.backstory ?? "",
    inventoryLines.length ? `Vehicle Inventory:\n${inventoryLines.join("\n")}` : ""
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
        carInventory: clone(sample.carInventory ?? [])
      }
    },
    prototypeToken: {
      name: sample.name,
      actorLink: true,
      ...pedestrianSize(),
      texture: { src: tokenArt }
    },
    system: {
      driving: Number(sample.driving ?? 0),
      gunnery: Number(sample.gunnery ?? 0),
      mechanic: Number(sample.mechanic ?? -1),
      health: { value: Number(sample.health?.value ?? 3), max: Number(sample.health?.max ?? 3) },
      onFoot: sample.onFoot !== false,
      bodyArmor: { value: Number(sample.bodyArmor?.value ?? 0), max: Number(sample.bodyArmor?.max ?? 0) },
      bodyArmorType: sample.bodyArmorType ?? "legacy",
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
      texture: { src: tokenArt }
    },
    system: {
      initialized: Boolean(stats),
      acceleration: Number(stats?.acceleration ?? 0),
      topSpeed: Number(stats?.topSpeed ?? 0),
      handlingClass: Number(stats?.handlingClass ?? 0),
      handling: Number(stats?.handlingClass ?? 0),
      power: {
        value: Number(stats?.powerUnits ?? 0),
        max: Number(stats?.powerUnits ?? 0)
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
  const m = sample.marketing ?? {};
  const specs = stats
    ? `<ul><li><strong>Price:</strong> $${Number(stats.cost).toLocaleString("en-US")}</li>` +
      `<li><strong>Weight:</strong> ${Number(stats.weight).toLocaleString("en-US")} / ${Number(stats.maxLoad).toLocaleString("en-US")} lb</li>` +
      `<li><strong>Top speed / Acceleration:</strong> ${stats.topSpeed} mph / ${stats.acceleration} mph per turn</li>` +
      `<li><strong>Handling class:</strong> ${stats.handlingClass}</li></ul>`
    : "";
  const features = Array.isArray(m.highlights) && m.highlights.length
    ? `<ul>${m.highlights.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
    : "";
  const content = [
    sample.image ? `<figure><img src="${escapeHtml(sample.image)}" alt="${escapeHtml(sample.name)}"></figure>` : "",
    m.tagline ? `<p><em>${escapeHtml(m.tagline)}</em></p>` : "",
    manufacturerName ? `<p><strong>Manufacturer:</strong> ${escapeHtml(manufacturerName)}${m.modelYear ? ` · ${escapeHtml(m.modelYear)}` : ""}</p>` : "",
    m.brochureCopy ? `<p>${escapeHtml(m.brochureCopy)}</p>` : "",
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
  const width = Number(sample.width ?? 2400);
  const height = Number(sample.height ?? 1600);
  const distance = Number(sample.grid?.distance ?? 15);
  const size = Number(sample.grid?.size ?? 100);
  const background = sample.background ? { src: sample.background } : undefined;
  return {
    name: sample.name,
    width,
    height,
    padding: Number(sample.padding ?? 0.05),
    backgroundColor: sample.backgroundColor ?? "#26313b",
    ...(background ? { background } : {}),
    grid: { type: Number(sample.grid?.type ?? 1), size, distance, units: sample.grid?.units ?? "ft" },
    tokenVision: Boolean(sample.tokenVision ?? false),
    ...(folder ? { folder } : {}),
    flags: {
      "ballistic-asphalt": {
        sampleKey: sample.key,
        sampleRuleset: sample.ruleset ?? "deluxe-1985",
        sampleCategory: sample.category ?? "",
        unmarkedGround: sample.unmarkedGround ?? "road",
        spawns: clone(sample.spawns ?? []),
        requiredPublications: clone(sample.requiredPublications ?? [])
      }
    },
    regions: clone(sample.regions ?? []),
    walls: clone(sample.walls ?? [])
  };
}

export function buildScenarioJournalData(sample) {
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
  const actor = await Actor.create(actorData);
  if (embeddedItems.length && typeof actor?.createEmbeddedDocuments === "function") {
    await actor.createEmbeddedDocuments("Item", embeddedItems);
  }
  let journal = null;
  if (createBrochure && typeof JournalEntry?.create === "function") {
    journal = await JournalEntry.create(buildBrochureJournalData(sample, { stats, manufacturerName }));
  }
  return { actor, journal };
}

export async function importSampleDriver(sample, { user, personalItems = [], vehicleCatalog = null, resolveVehicle = null, includeVehicles = false, folder = null } = {}) {
  requireGM(user);
  const actor = await Actor.create(buildDriverActorData(sample, { folder }));
  if (personalItems.length && typeof actor?.createEmbeddedDocuments === "function") {
    await actor.createEmbeddedDocuments("Item", clone(personalItems));
  }
  const vehicles = [];
  if (includeVehicles && (vehicleCatalog || resolveVehicle)) {
    for (const inv of sample.carInventory ?? []) {
      const spec = resolveVehicle ? resolveVehicle(inv.vehicleKey) : vehicleCatalog?.[inv.vehicleKey];
      if (!spec) continue;
      const crew = [{ actorId: actor.id, role: "driver" }];
      const created = await importSampleVehicle(spec.sample ?? spec, {
        user,
        items: spec.items ?? [],
        stats: spec.stats ?? null,
        crew,
        folder
      });
      vehicles.push(created.actor);
    }
  }
  return { actor, vehicles };
}

export async function importSampleMap(sample, { user, folder = null, createScenarioJournal = false, activate = false } = {}) {
  requireGM(user);
  const data = buildSceneData(sample, { folder });
  const { regions, walls, ...sceneData } = data;
  const scene = await Scene.create(sceneData);
  if (regions.length && typeof scene?.createEmbeddedDocuments === "function") {
    await scene.createEmbeddedDocuments("Region", regions);
  }
  if (walls.length && typeof scene?.createEmbeddedDocuments === "function") {
    await scene.createEmbeddedDocuments("Wall", walls);
  }
  if (activate && typeof scene?.activate === "function") await scene.activate();
  let journal = null;
  if (createScenarioJournal && typeof JournalEntry?.create === "function") {
    journal = await JournalEntry.create(buildScenarioJournalData(sample));
  }
  return { scene, journal };
}
