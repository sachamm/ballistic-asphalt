// SPDX-License-Identifier: GPL-3.0-only
// Automatic, idempotent world seeding of the sample library into Foundry VTT v14
// sidebar folders (#973): Sample Characters (Actors), Sample Cars (Actors with
// price-category Division sub-folders), and Sample Maps (Scenes).
import {DIVISION_ORDER, MAP_SIZE_ORDER, MAP_SIZE_TIERS} from "../data/samples/deluxe/catalog-roster.mjs";
import {PERSONAL_PRESETS} from "../data/personal-equipment.mjs";
import {isTruckBody} from "../rules/armor-locations.mjs";
import {builtArmorTypes} from "../rules/armor-type-change.mjs";
import {isSemiFlatbed, isSemiTrailer} from "../rules/big-rigs.mjs";
import {isWaterBody} from "../rules/boats.mjs";
import {TRAILER_HITCHES, isCarTrailer, isFlatbedTrailer, trailerTongueDP} from "../rules/car-trailers.mjs";
import {FACINGS, construction, originalConstruction} from "../rules/construction.mjs";
import {SIDECAR_FRAMES} from "../rules/cycles-trikes.mjs";
import {dragsterEnginePosition, isDragster} from "../rules/drag-racing.mjs";
import {equipmentHandling, installedWorking} from "../rules/equipment.mjs";
import {originalGear} from "../rules/gear-refit.mjs";
import {isHelicopterBody} from "../rules/helicopters.mjs";
import {isHoverBody} from "../rules/hovercraft.mjs";
import {
  accessoryPlan,
  armorPlan,
  bedBoxArmorPlan,
  magazinePlan,
  sidecarArmorPlan,
  weaponPlan
} from "../rules/purchases.mjs";
import {builtArmor, installedArmorView} from "../rules/record-locks.mjs";
import {DELUXE_RULESET, resolveRuleset, rulesetLabel} from "../rules/ruleset.mjs";
import {builtTires} from "../rules/tire-change.mjs";
import {wheelPositions} from "../rules/vehicles.mjs";
import {SYSTEM_VEHICLE_ART} from "./counters.mjs";
import {DEFAULT_SCENE_GRID_APPEARANCE, QUARTER_INCH_GRID_STYLE} from "./quarter-inch-grid.mjs";
import {rigTowInit} from "./rig-tow.mjs";
import {worldRuleset} from "./ruleset.mjs";
import {buildDriverActorData, buildSceneData, buildVehicleActorData} from "./sample-library.mjs";

const SYSTEM_ID = "ballistic-asphalt";
const CREATE_BATCH_SIZE = 25;
const SORT_STEP = 10000;
const DEFAULT_CONDITIONS = Object.freeze({surface: "paved", weather: "dry", bank: "flat"});

export const SAMPLES_SEEDED_SETTING = "samplesSeeded";
const SKIPPED_EXISTING_MARKER = "skipped-existing";
const STARTER_BACKGROUND = "nue/defaultscene/fvtt-background.webp";
const DEFAULT_ACTOR_ART = new Set([
  "systems/ballistic-asphalt/assets/pedestrian.svg",
  "icons/svg/mystery-man.svg",
  ...SYSTEM_VEHICLE_ART
]);
// Match VehicleData.defineSchema().design non-empty initials so locks recorded
// before Foundry persistence agree with the cleaned Actor document.
const PERSISTED_DESIGN_DEFAULTS = Object.freeze({
  body: "midsize",
  chassis: "standard",
  suspension: "heavy",
  plant: "car3",
  tire: "resistant",
  armorType: "plastic",
  metalFinish: "plain",
  wheels: 4,
  higherTurret: "turret",
  enginePosition: "rear",
  kingpin: "standard",
  boatTop: "none",
  thrustFans: 3,
  skirtType: "standard",
  fanArmorType: "plastic",
  sidecarSide: "right",
  sidecarSuspension: "light",
  sidecarArmorType: "plastic",
  sidecarMetalFinish: "plain"
});

function normalizePersistedDesign(design) {
  const out = clone(design ?? {});
  for (const [key, value] of Object.entries(PERSISTED_DESIGN_DEFAULTS)) {
    if (out[key] === undefined) out[key] = value;
  }
  return out;
}

export const SAMPLE_FOLDERS = Object.freeze({
  characters: "Sample Characters",
  cars: "Sample Cars",
  maps: "Sample Maps"
});

export const DIVISION_FOLDER_LABELS = Object.freeze({
  div5: "Division 5 ($5,000)",
  div10: "Division 10 ($10,000)",
  div15: "Division 15 ($15,000)",
  div20: "Division 20 ($20,000)",
  div25: "Division 25 ($25,000)",
  div30: "Division 30 ($30,000)",
  div40: "Division 40 ($40,000)",
  div60: "Division 60 ($60,000)",
  div80: "Division 80 ($80,000)",
  div100: "Division 100 ($100,000)",
  unlimited: "Unlimited ($100,000+)"
});

export const MAP_SIZE_FOLDER_LABELS = Object.freeze(
  Object.fromEntries(MAP_SIZE_ORDER.map(key => [key, MAP_SIZE_TIERS[key].label]))
);

const clone = value => structuredClone(value);

let seedingPromise = null;

export function divisionFolderName(division) {
  if (typeof division === "string" && Object.hasOwn(DIVISION_FOLDER_LABELS, division)) {
    return DIVISION_FOLDER_LABELS[division];
  }
  return "Other";
}

export function mapSizeFolderName(sizeTier) {
  if (typeof sizeTier === "string" && Object.hasOwn(MAP_SIZE_FOLDER_LABELS, sizeTier)) {
    return MAP_SIZE_FOLDER_LABELS[sizeTier];
  }
  return MAP_SIZE_FOLDER_LABELS.standard;
}

function sampleIdentity(doc, fallbackRuleset = "") {
  const flags = doc?.flags?.[SYSTEM_ID];
  const key = flags?.sampleKey;
  if (typeof key !== "string" || !key) return null;
  const ruleset = typeof flags?.sampleRuleset === "string" && flags.sampleRuleset
    ? flags.sampleRuleset
    : fallbackRuleset;
  return `${ruleset}:${key}`;
}

function collectionCount(value) {
  if (!value) return 0;
  if (typeof value.size === "number") return value.size;
  if (Array.isArray(value)) return value.length;
  return 0;
}

function isStarterBackground(src) {
  return src == null || src === "" || src === STARTER_BACKGROUND || src === `/${STARTER_BACKGROUND}`;
}

function isDefaultStarterScene(scene) {
  if (scene?.name !== "Foundry Virtual Tabletop") return false;
  if (collectionCount(scene.tokens) > 0 || collectionCount(scene.regions) > 0 || collectionCount(scene.walls) > 0) {
    return false;
  }
  const levels = scene.levels?.contents ?? (Array.isArray(scene.levels) ? scene.levels : []);
  if (levels.length > 0) return levels.every(level => isStarterBackground(level?.background?.src));
  return isStarterBackground(scene._source?.background?.src ?? scene.background?.src);
}

function isFreshWorld(actorList, sceneList, fallbackRuleset) {
  return actorList.every(doc => Boolean(sampleIdentity(doc, fallbackRuleset)))
    && sceneList.every(doc => Boolean(sampleIdentity(doc, fallbackRuleset)) || isDefaultStarterScene(doc));
}

function parentFolderId(folderDoc) {
  const parent = folderDoc?.folder;
  if (!parent) return null;
  return typeof parent === "string" ? parent : (parent.id ?? null);
}

function findFolder(folders, {type, name, parentId = null}) {
  const list = Array.isArray(folders) ? folders : (folders?.contents ?? [...(folders ?? [])]);
  return list.find(doc =>
    doc?.type === type
    && doc?.name === name
    && parentFolderId(doc) === parentId
  ) ?? null;
}

function readSeededSetting() {
  const get = globalThis.game?.settings?.get;
  if (typeof get !== "function") return "";
  try {
    const value = get.call(globalThis.game.settings, SYSTEM_ID, SAMPLES_SEEDED_SETTING);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

function isPrimaryGM() {
  const game = globalThis.game;
  const activeGM = game?.users?.activeGM;
  return activeGM ? activeGM.id === game.user?.id : game?.user?.isGM === true;
}

// Scene identity and optional publication requirements belong to the map, not the world.
async function loadSampleMaps() {
  const [{DELUXE_MAPS}, {CLASSIC_MAPS}] = await Promise.all([
    import("../data/samples/deluxe/maps.mjs"),
    import("../data/samples/classic/maps.mjs")
  ]);
  return [...DELUXE_MAPS, ...CLASSIC_MAPS];
}

export async function loadSampleCatalog(ruleset) {
  const resolved = resolveRuleset(ruleset);
  if (resolved === DELUXE_RULESET) {
    const [{DELUXE_DRIVERS}, {DELUXE_LIGHT_VEHICLES, resolveLightVehicleItem}, {DELUXE_HEAVY_VEHICLES}, maps] = await Promise.all([
      import("../data/samples/deluxe/drivers.mjs"),
      import("../data/samples/deluxe/vehicles-light.mjs"),
      import("../data/samples/deluxe/vehicles-heavy.mjs"),
      loadSampleMaps()
    ]);
    return {
      ruleset: resolved,
      drivers: DELUXE_DRIVERS,
      vehicles: [...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES],
      maps,
      resolveVehicleItem: resolveLightVehicleItem
    };
  }
  const [{CLASSIC_DRIVERS}, {CLASSIC_VEHICLES}, {resolveClassicVehicleItem}, maps] = await Promise.all([
    import("../data/samples/classic/drivers.mjs"),
    import("../data/samples/classic/vehicles.mjs"),
    import("../data/samples/classic/vehicle-items.mjs"),
    loadSampleMaps()
  ]);
  return {
    ruleset: resolved,
    drivers: CLASSIC_DRIVERS,
    vehicles: CLASSIC_VEHICLES,
    maps,
    resolveVehicleItem: resolveClassicVehicleItem
  };
}

// --- Pure Payload Builders (Zero Foundry Globals) ---

export function resolveSamplePersonalItem(gear) {
  const presetKey = gear?.preset;
  if (typeof presetKey !== "string" || !Object.hasOwn(PERSONAL_PRESETS, presetKey)) {
    throw new Error(`Unknown sample personal gear preset "${String(presetKey ?? "unknown")}".`);
  }
  const item = clone(PERSONAL_PRESETS[presetKey]);
  item.system.quantity = gear.quantity ?? 1;
  return item;
}

export function buildSeededDriverData(sample, {folder = null, sort = 0} = {}) {
  const actorData = buildDriverActorData(sample, {folder});
  const items = (sample.personalGear ?? []).map(resolveSamplePersonalItem);
  return {...actorData, sort, items};
}

export function buildInitializedVehicleData(sample, {resolveVehicleItem, ruleset, folder = null, sort = 0} = {}) {
  if (typeof resolveVehicleItem !== "function") {
    throw new TypeError("buildInitializedVehicleData requires a resolveVehicleItem function.");
  }
  const effectiveRuleset = resolveRuleset(ruleset ?? sample?.ruleset);
  const equipmentItems = (sample.items ?? []).map(resolveVehicleItem);
  const base = buildVehicleActorData(sample, {items: equipmentItems, folder});
  const rawDesign = normalizePersistedDesign(base.system.design);
  const body = rawDesign.body;
  const trailerBody = isCarTrailer(body);
  const semiBody = isSemiTrailer(body);
  const hasSidecar = Boolean(rawDesign.sidecar);
  const hasBox = Boolean(rawDesign.bedBox);

  const armor = Object.fromEntries(Object.entries(base.system.armor).map(([face, pool]) => [face, pool.max ?? 0]));
  const metal = Object.fromEntries(Object.entries(base.system.armor).map(([face, pool]) => [face, pool.metalMax ?? 0]));
  const sidecarArmor = hasSidecar ? Object.fromEntries(FACINGS.map(face => [face, base.system.sidecarArmor?.[face]?.max ?? 0])) : {};
  const sidecarMetal = hasSidecar ? Object.fromEntries(FACINGS.map(face => [face, base.system.sidecarArmor?.[face]?.metalMax ?? 0])) : {};
  const bedBoxArmor = hasBox ? Object.fromEntries(FACINGS.map(face => [face, base.system.bedBoxArmor?.[face]?.max ?? 0])) : {};
  const bedBoxMetal = hasBox ? Object.fromEntries(FACINGS.map(face => [face, base.system.bedBoxArmor?.[face]?.metalMax ?? 0])) : {};

  const stats = construction({
    ...rawDesign,
    ruleset: effectiveRuleset,
    items: equipmentItems,
    crew: (sample.crew ?? 0) + (sample.gunners ?? 0),
    gunners: sample.gunners ?? 0,
    passengers: sample.passengers ?? 0,
    armor,
    metal,
    sidecarArmor,
    sidecarMetal,
    bedBoxArmor,
    bedBoxMetal,
    sidecarAttached: hasSidecar
  });
  if (!stats.valid) {
    throw new Error(`Sample vehicle "${sample.key}" failed construction validation: ${stats.errors.join(" ")}`);
  }

  const origConstruction = originalConstruction(rawDesign, {}, false);
  const design = origConstruction.driverSide ? rawDesign : {...rawDesign, driverSide: ""};
  const installedPlant = design.plant || "";
  const armorTypes = builtArmorTypes(design, {});
  const installedTires = builtTires(design, {});
  const installedArmor = builtArmor(installedArmorView({...base.system, design}), {});
  const corners = wheelPositions(design, stats.wheels);
  const tires = corners.map((corner, i) => ({
    label: `Tire ${i + 1}`,
    corner,
    value: stats.wheelProfiles[i].dp,
    max: stats.wheelProfiles[i].dp,
    missing: false,
    wheelLost: false,
    burning: false
  }));
  const powerCapacity = Math.max(0, Math.round(stats.powerCapacity ?? 0));
  const handlingClass = Math.round(stats.handlingClass ?? 0);
  const sidecar = hasSidecar ? {
    attached: true,
    detachedSpeed: 0,
    frame: design.sidecar,
    side: design.sidecarSide ?? "right",
    spaces: SIDECAR_FRAMES[design.sidecar]?.spaces ?? 2
  } : {attached: false};
  const tow = rigTowInit(design)?.["system.tow"]
    ?? (trailerBody
      ? {tongueDP: trailerTongueDP(body, design.chassis), tongueMax: trailerTongueDP(body, design.chassis)}
      : design.hitch
        ? {
          hitchDP: TRAILER_HITCHES[design.hitch][3],
          hitchMax: TRAILER_HITCHES[design.hitch][3],
          hitchArmor: design.hitchArmor ?? 0,
          hitchArmorMax: design.hitchArmor ?? 0
        }
        : {});

  const plantItem = trailerBody || semiBody ? null : (() => {
    const gasRecord = stats.engine ? {engine: installedPlant, mods: [...stats.engine.mods]} : null;
    const plantLocation = (isWaterBody(body) || isHoverBody(body) || isHelicopterBody(body)
      || (isDragster(body) && dragsterEnginePosition(design) === "rear")) ? "rearPlant" : "frontPlant";
    return {
      name: gasRecord ? "Engine" : "Power unit",
      type: "component",
      system: {
        kind: "plant",
        location: plantLocation,
        weight: 0,
        cost: 0,
        spaces: 0,
        durability: {value: stats.plantDP, max: stats.plantDP},
        ...(gasRecord ? {gas: gasRecord} : {capacitor: {fitted: stats.capacitors}})
      }
    };
  })();
  const allItems = plantItem ? [...equipmentItems, plantItem] : [...equipmentItems];
  const needsBedBoxPlan = ((isTruckBody(body) && design.bed === "open") || isFlatbedTrailer(body) || isSemiFlatbed(body)) && hasBox;

  return {
    ...base,
    sort,
    system: {
      ...base.system,
      initialized: true,
      crew: [],
      design,
      acceleration: stats.acceleration,
      topSpeed: stats.topSpeed,
      handlingClass,
      handling: handlingClass,
      power: {value: powerCapacity, max: powerCapacity},
      tires,
      installedPlant,
      originalPlant: installedPlant,
      armorTypes,
      installedTires,
      installedArmor,
      originalConstruction: origConstruction,
      originalGear: originalGear(equipmentItems, {}),
      originalWeapons: weaponPlan(equipmentItems, {legacy: false}),
      originalMagazines: magazinePlan(equipmentItems, {legacy: false}),
      originalAccessories: accessoryPlan(equipmentItems, {legacy: false, design}),
      originalArmor: armorPlan(design, base.system.armor, {legacy: false}),
      ...(hasSidecar ? {originalSidecarArmor: sidecarArmorPlan(design, base.system.sidecarArmor, {legacy: false})} : {}),
      ...(needsBedBoxPlan ? {originalBedBoxArmor: bedBoxArmorPlan(design, base.system.bedBoxArmor, {legacy: false})} : {}),
      equipmentHandling: equipmentHandling(allItems, DEFAULT_CONDITIONS, 0, design, {ruleset: effectiveRuleset}),
      activeSuspension: installedWorking(allItems, "activeSuspension"),
      sidecar,
      tow
    },
    items: allItems
  };
}

export function buildSeededMapData(sample, {folder = null, sort = 0} = {}) {
  const scene = buildSceneData(sample, {folder});
  return {
    ...scene,
    sort,
    flags: {
      ...scene.flags,
      [SYSTEM_ID]: {
        ...scene.flags?.[SYSTEM_ID],
        quarterInchGridMigrated: true
      }
    }
  };
}

// --- Settings Registration & Idempotent Seeding Runtime ---

export function registerSampleWorldSettings() {
  const register = globalThis.game?.settings?.register;
  if (typeof register !== "function") return;
  register.call(globalThis.game.settings, SYSTEM_ID, SAMPLES_SEEDED_SETTING, {
    name: "World samples seeded",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });
}

async function createInBatches(docClass, payloads, label) {
  const created = [];
  for (let i = 0; i < payloads.length; i += CREATE_BATCH_SIZE) {
    const chunk = payloads.slice(i, i + CREATE_BATCH_SIZE);
    const docs = await docClass.createDocuments(chunk);
    if (!Array.isArray(docs) || docs.length !== chunk.length) {
      throw new Error(`Incomplete ${label} creation: expected ${chunk.length}, got ${Array.isArray(docs) ? docs.length : 0}.`);
    }
    created.push(...docs);
  }
  return created;
}

function buildActorRestorePatch(createdDoc, desiredData, {recoveryOnly = false} = {}) {
  const patch = {_id: createdDoc.id};
  let changed = false;
  const imgIsDefault = !createdDoc.img || DEFAULT_ACTOR_ART.has(createdDoc.img);
  if (desiredData.img && createdDoc.img !== desiredData.img && (!recoveryOnly || imgIsDefault)) {
    patch.img = desiredData.img;
    changed = true;
  }
  const desiredToken = desiredData.prototypeToken?.texture?.src;
  const currentToken = createdDoc.prototypeToken?.texture?.src;
  const tokenIsDefault = !currentToken || DEFAULT_ACTOR_ART.has(currentToken);
  const tokenArtUpdated = Boolean(desiredToken && currentToken !== desiredToken && (!recoveryOnly || tokenIsDefault));
  if (tokenArtUpdated) {
    patch["prototypeToken.texture.src"] = desiredToken;
    patch["prototypeToken.texture.fit"] = desiredData.prototypeToken?.texture?.fit ?? "contain";
    changed = true;
  }
  const desiredWidth = desiredData.prototypeToken?.width;
  const desiredHeight = desiredData.prototypeToken?.height;
  const currentWidth = createdDoc.prototypeToken?.width;
  const currentHeight = createdDoc.prototypeToken?.height;
  const shouldSyncSize = !recoveryOnly || tokenArtUpdated;
  if (Number.isFinite(desiredWidth) && (!Number.isFinite(currentWidth) || (shouldSyncSize && Math.abs(currentWidth - desiredWidth) > 1e-4))) {
    patch["prototypeToken.width"] = desiredWidth;
    changed = true;
  }
  if (Number.isFinite(desiredHeight) && (!Number.isFinite(currentHeight) || (shouldSyncSize && Math.abs(currentHeight - desiredHeight) > 1e-4))) {
    patch["prototypeToken.height"] = desiredHeight;
    changed = true;
  }
  if (desiredData.type === "driver") {
    const armorType = desiredData.system?.bodyArmorType;
    const armorMax = desiredData.system?.bodyArmor?.max ?? 0;
    if (armorMax > 0 && armorType && armorType !== "legacy") {
      const needsArmorLink = !recoveryOnly || !createdDoc.system?.wornArmor;
      if (needsArmorLink) {
        const items = createdDoc.items?.contents ?? (Array.isArray(createdDoc.items) ? createdDoc.items : [...(createdDoc.items ?? [])]);
        const armorItem = items.find(item =>
          item?.id
          && item?.system?.personal
          && item.system?.kind === "personalArmor"
          && item.system?.armorProtection === armorType
          && (item.system?.quantity ?? 1) === 1
        );
        if (armorItem && createdDoc.system?.wornArmor !== armorItem.id) {
          patch["system.wornArmor"] = armorItem.id;
          changed = true;
        }
      }
    }
  }
  return changed ? patch : null;
}

async function applyActorPatches(docs, patches) {
  if (!patches.length) return;
  if (typeof Actor.updateDocuments === "function") {
    for (let i = 0; i < patches.length; i += CREATE_BATCH_SIZE) {
      await Actor.updateDocuments(patches.slice(i, i + CREATE_BATCH_SIZE));
    }
    return;
  }
  const byId = new Map(docs.map(doc => [doc.id, doc]));
  for (const patch of patches) {
    const {_id, ...fields} = patch;
    const doc = byId.get(_id);
    if (doc && typeof doc.update === "function") await doc.update(fields);
  }
}

async function createAndRestoreActors(payloads, label, desiredByIdentity, fallbackRuleset) {
  const created = [];
  for (let i = 0; i < payloads.length; i += CREATE_BATCH_SIZE) {
    const chunk = payloads.slice(i, i + CREATE_BATCH_SIZE);
    const docs = await Actor.createDocuments(chunk);
    if (!Array.isArray(docs) || docs.length !== chunk.length) {
      throw new Error(`Incomplete ${label} creation: expected ${chunk.length}, got ${Array.isArray(docs) ? docs.length : 0}.`);
    }
    const patches = [];
    for (const actorDoc of docs) {
      const desired = desiredByIdentity.get(sampleIdentity(actorDoc, fallbackRuleset));
      if (!desired) continue;
      const patch = buildActorRestorePatch(actorDoc, desired);
      if (patch) patches.push(patch);
    }
    await applyActorPatches(docs, patches);
    created.push(...docs);
  }
  return created;
}

async function runSeedWorldSamples({ruleset, force = false, getEncounter = null} = {}) {
  if (!isPrimaryGM()) return {skipped: "not-gm"};
  if (!globalThis.Folder || !globalThis.Actor || !globalThis.Scene || !globalThis.game?.folders || !globalThis.game?.actors || !globalThis.game?.scenes) {
    return {skipped: "unavailable"};
  }
  if (typeof getEncounter === "function" && getEncounter()?.active === true) {
    return {skipped: "encounter-active"};
  }
  const already = readSeededSetting();
  if (!force && already) return {skipped: "already-seeded", ruleset: already};

  const resolvedRuleset = resolveRuleset(ruleset ?? worldRuleset());
  const actorList = globalThis.game.actors?.contents ?? [...(globalThis.game.actors ?? [])];
  const sceneList = globalThis.game.scenes?.contents ?? [...(globalThis.game.scenes ?? [])];

  // Never dump sample documents uninvited into an existing world with user content.
  if (!force && !isFreshWorld(actorList, sceneList, resolvedRuleset)) {
    if (typeof globalThis.game?.settings?.set === "function") {
      await globalThis.game.settings.set(SYSTEM_ID, SAMPLES_SEEDED_SETTING, SKIPPED_EXISTING_MARKER);
    }
    return {skipped: "existing-world"};
  }

  const catalog = await loadSampleCatalog(resolvedRuleset);
  let foldersCreated = 0;

  // Top-level sidebar folders (reused if already present).
  const topSpecs = [
    {key: "characters", type: "Actor", name: SAMPLE_FOLDERS.characters, folder: null, sorting: "m", sort: SORT_STEP},
    {key: "cars", type: "Actor", name: SAMPLE_FOLDERS.cars, folder: null, sorting: "m", sort: SORT_STEP * 2},
    {key: "maps", type: "Scene", name: SAMPLE_FOLDERS.maps, folder: null, sorting: "m", sort: SORT_STEP}
  ];
  const topFolders = new Map();
  const missingTop = [];
  for (const spec of topSpecs) {
    const existing = findFolder(globalThis.game.folders, {type: spec.type, name: spec.name, parentId: null});
    if (existing) topFolders.set(spec.key, existing);
    else missingTop.push(spec);
  }
  if (missingTop.length) {
    const createdTop = (await Folder.createDocuments(missingTop.map(({type, name, folder, sorting, sort}) => ({type, name, folder, sorting, sort})))) ?? [];
    foldersCreated += createdTop.length;
    for (const [index, spec] of missingTop.entries()) {
      const folderDoc = createdTop[index] ?? findFolder(globalThis.game.folders, {type: spec.type, name: spec.name, parentId: null});
      if (!folderDoc?.id) throw new Error(`Failed to create folder "${spec.name}".`);
      topFolders.set(spec.key, folderDoc);
    }
  }
  const charactersFolder = topFolders.get("characters");
  const carsFolder = topFolders.get("cars");
  const mapsFolder = topFolders.get("maps");

  // Division sub-folders under Sample Cars in ascending price order.
  const presentDivisions = new Set(catalog.vehicles.map(vehicle => vehicle.division));
  const divisionSpecs = DIVISION_ORDER
    .filter(division => presentDivisions.has(division))
    .map((division, idx) => ({division, type: "Actor", name: divisionFolderName(division), folder: carsFolder.id, sorting: "a", sort: (idx + 1) * SORT_STEP}));
  const divisionFolders = new Map();
  const missingDivisions = [];
  for (const spec of divisionSpecs) {
    const existing = findFolder(globalThis.game.folders, {type: "Actor", name: spec.name, parentId: carsFolder.id});
    if (existing) divisionFolders.set(spec.division, existing);
    else missingDivisions.push(spec);
  }
  if (missingDivisions.length) {
    const createdDivs = (await Folder.createDocuments(missingDivisions.map(({type, name, folder, sorting, sort}) => ({type, name, folder, sorting, sort})))) ?? [];
    foldersCreated += createdDivs.length;
    for (const [index, spec] of missingDivisions.entries()) {
      const folderDoc = createdDivs[index] ?? findFolder(globalThis.game.folders, {type: "Actor", name: spec.name, parentId: carsFolder.id});
      if (!folderDoc?.id) throw new Error(`Failed to create folder "${spec.name}".`);
      divisionFolders.set(spec.division, folderDoc);
    }
  }

  // Deduplicate against existing world Actors and Scenes before creating size sub-folders,
  // so refreshing an existing world does not create empty folders for already-seeded tiers.
  const existingActorsByIdentity = new Map();
  for (const doc of actorList) {
    const id = sampleIdentity(doc, resolvedRuleset);
    if (id) existingActorsByIdentity.set(id, doc);
  }
  const existingSceneIds = new Set(sceneList.map(doc => sampleIdentity(doc, resolvedRuleset)).filter(Boolean));
  const missingMapEntries = catalog.maps
    .map((sample, idx) => ({sample, idx}))
    .filter(({sample}) => !existingSceneIds.has(`${sample.ruleset ?? resolvedRuleset}:${sample.key}`));

  // Size-tier sub-folders under Sample Maps in ascending map-size order (only for tiers with scenes to add).
  const missingMapSizesSet = new Set(missingMapEntries.map(({sample}) => sample.sizeTier ?? "standard"));
  const mapSizeSpecs = MAP_SIZE_ORDER
    .filter(tier => missingMapSizesSet.has(tier))
    .map(tier => ({tier, type: "Scene", name: mapSizeFolderName(tier), folder: mapsFolder.id, sorting: "a", sort: (MAP_SIZE_ORDER.indexOf(tier) + 1) * SORT_STEP}));
  const mapSizeFolders = new Map();
  const missingMapSizes = [];
  for (const spec of mapSizeSpecs) {
    const existing = findFolder(globalThis.game.folders, {type: "Scene", name: spec.name, parentId: mapsFolder.id});
    if (existing) mapSizeFolders.set(spec.tier, existing);
    else missingMapSizes.push(spec);
  }
  if (missingMapSizes.length) {
    const createdSizes = (await Folder.createDocuments(missingMapSizes.map(({type, name, folder, sorting, sort}) => ({type, name, folder, sorting, sort})))) ?? [];
    foldersCreated += createdSizes.length;
    for (const [index, spec] of missingMapSizes.entries()) {
      const folderDoc = createdSizes[index] ?? findFolder(globalThis.game.folders, {type: "Scene", name: spec.name, parentId: mapsFolder.id});
      if (!folderDoc?.id) throw new Error(`Failed to create folder "${spec.name}".`);
      mapSizeFolders.set(spec.tier, folderDoc);
    }
  }

  const allDriverPayloads = catalog.drivers.map((sample, idx) => ({
    id: `${sample.ruleset ?? resolvedRuleset}:${sample.key}`,
    data: buildSeededDriverData(sample, {folder: charactersFolder.id, sort: (idx + 1) * SORT_STEP})
  }));
  const allVehiclePayloads = catalog.vehicles.map((sample, idx) => ({
    id: `${sample.ruleset ?? resolvedRuleset}:${sample.key}`,
    data: buildInitializedVehicleData(sample, {
      resolveVehicleItem: catalog.resolveVehicleItem,
      ruleset: resolvedRuleset,
      folder: divisionFolders.get(sample.division)?.id ?? carsFolder.id,
      sort: (idx + 1) * SORT_STEP
    })
  }));

  const missingDrivers = allDriverPayloads.filter(entry => !existingActorsByIdentity.has(entry.id)).map(entry => entry.data);
  const missingVehicles = allVehiclePayloads.filter(entry => !existingActorsByIdentity.has(entry.id)).map(entry => entry.data);
  const missingMaps = missingMapEntries.map(({sample, idx}) => buildSeededMapData(sample, {
    folder: mapSizeFolders.get(sample.sizeTier ?? "standard")?.id ?? mapsFolder.id,
    sort: (idx + 1) * SORT_STEP
  }));

  const desiredByIdentity = new Map();
  for (const entry of [...allDriverPayloads, ...allVehiclePayloads]) {
    desiredByIdentity.set(entry.id, entry.data);
  }

  // During recovery or manual refresh, repair/upgrade seeded actors still on default art, blank wornArmor, or mismatched token dimensions,
  // and upgrade seeded sample scenes still using Foundry's default solidLines grid style.
  let actorsUpgraded = 0;
  let scenesUpgraded = 0;
  if (force || !already || already === SKIPPED_EXISTING_MARKER || already !== resolvedRuleset) {
    const recoveryDocs = [];
    const recoveryPatches = [];
    for (const [id, existingDoc] of existingActorsByIdentity.entries()) {
      const desired = desiredByIdentity.get(id);
      if (!desired) continue;
      const patch = buildActorRestorePatch(existingDoc, desired, {recoveryOnly: true});
      if (patch) {
        recoveryDocs.push(existingDoc);
        recoveryPatches.push(patch);
      }
    }
    await applyActorPatches(recoveryDocs, recoveryPatches);
    actorsUpgraded = recoveryPatches.length;

    const catalogSceneIds = new Set(catalog.maps.map(sample => `${sample.ruleset ?? resolvedRuleset}:${sample.key}`));
    const sceneDocs = [];
    const scenePatches = [];
    for (const doc of sceneList) {
      const id = sampleIdentity(doc, resolvedRuleset);
      if (!id || !catalogSceneIds.has(id)) continue;
      if (doc?.flags?.[SYSTEM_ID]?.quarterInchGridMigrated === true) continue;
      const g = doc?.grid ?? {};
      if ((g.type ?? 1) !== 1) continue;
      const isDefaultStyle = !g.style || g.style === "solidLines";
      if (!isDefaultStyle) continue;
      const patch = {
        _id: doc.id,
        "grid.style": QUARTER_INCH_GRID_STYLE,
        "flags.ballistic-asphalt.quarterInchGridMigrated": true
      };
      const isDefaultColor = !g.color || String(g.color).toLowerCase() === "#000000";
      if (isDefaultColor) patch["grid.color"] = DEFAULT_SCENE_GRID_APPEARANCE.color;
      if (g.alpha === undefined || g.alpha === null || Number(g.alpha) === 0.2) {
        patch["grid.alpha"] = DEFAULT_SCENE_GRID_APPEARANCE.alpha;
      }
      if (g.thickness === undefined || g.thickness === null || Number(g.thickness) === 1) {
        patch["grid.thickness"] = DEFAULT_SCENE_GRID_APPEARANCE.thickness;
      }
      sceneDocs.push(doc);
      scenePatches.push(patch);
    }
    if (scenePatches.length) {
      if (typeof Scene.updateDocuments === "function") {
        for (let i = 0; i < scenePatches.length; i += CREATE_BATCH_SIZE) {
          await Scene.updateDocuments(scenePatches.slice(i, i + CREATE_BATCH_SIZE));
        }
      } else {
        const byId = new Map(sceneDocs.map(doc => [doc.id, doc]));
        for (const patch of scenePatches) {
          const {_id, ...fields} = patch;
          const doc = byId.get(_id);
          if (doc && typeof doc.update === "function") await doc.update(fields);
        }
      }
      scenesUpgraded = scenePatches.length;
    }
  }

  const createdDrivers = missingDrivers.length
    ? await createAndRestoreActors(missingDrivers, "driver Actor", desiredByIdentity, resolvedRuleset)
    : [];
  const createdVehicles = missingVehicles.length
    ? await createAndRestoreActors(missingVehicles, "vehicle Actor", desiredByIdentity, resolvedRuleset)
    : [];
  const createdMaps = missingMaps.length ? await createInBatches(Scene, missingMaps, "map Scene") : [];

  if ((!already || already === SKIPPED_EXISTING_MARKER) && typeof globalThis.game?.settings?.set === "function") {
    await globalThis.game.settings.set(SYSTEM_ID, SAMPLES_SEEDED_SETTING, resolvedRuleset);
  }

  return {
    seeded: true,
    ruleset: resolvedRuleset,
    driversCreated: createdDrivers.length,
    vehiclesCreated: createdVehicles.length,
    mapsCreated: createdMaps.length,
    foldersCreated,
    actorsUpgraded,
    scenesUpgraded
  };
}

export async function runSampleLibraryMenu({getEncounter = null} = {}) {
  const result = await seedWorldSamples({force: true, getEncounter});
  const notify = globalThis.ui?.notifications;
  if (result.skipped === "encounter-active") {
    notify?.warn?.("End the encounter before adding sample folders to this world.");
  } else if (result.skipped === "not-gm") {
    notify?.warn?.("Only the active GM can add sample folders to this world.");
  } else if (result.seeded) {
    const total = result.driversCreated + result.vehiclesCreated + result.mapsCreated;
    const upgraded = (result.actorsUpgraded ?? 0) + (result.scenesUpgraded ?? 0);
    const label = rulesetLabel(result.ruleset);
    if (total === 0 && upgraded === 0) {
      notify?.info?.(`All sample characters, cars, and maps for ${label} are already in this world.`);
    } else if (total === 0) {
      notify?.info?.(`Refreshed ${result.actorsUpgraded ?? 0} sample token(s) and ${result.scenesUpgraded ?? 0} sample map grid(s) for ${label}.`);
    } else if (upgraded > 0) {
      notify?.info?.(`Added ${result.driversCreated} sample characters, ${result.vehiclesCreated} sample cars, and ${result.mapsCreated} sample maps for ${label} (refreshed ${result.actorsUpgraded ?? 0} sample token(s) and ${result.scenesUpgraded ?? 0} sample map grid(s)).`);
    } else {
      notify?.info?.(`Added ${result.driversCreated} sample characters, ${result.vehiclesCreated} sample cars, and ${result.mapsCreated} sample maps for ${label}.`);
    }
  }
  return result;
}

export function seedWorldSamples(options = {}) {
  const run = (seedingPromise ?? Promise.resolve())
    .catch(() => {})
    .then(() => runSeedWorldSamples(options));
  seedingPromise = run.finally(() => {
    if (seedingPromise === run) seedingPromise = null;
  });
  return run;
}
