// SPDX-License-Identifier: GPL-3.0-only
// Automatic, idempotent world seeding of the sample library into Foundry VTT v14
// sidebar folders (#973): Sample Characters (Actors), Sample Cars (Actors with
// price-category Division sub-folders), and Sample Maps (Scenes).
import {DIVISION_ORDER} from "../data/samples/deluxe/catalog-roster.mjs";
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
import {DELUXE_RULESET, resolveRuleset} from "../rules/ruleset.mjs";
import {builtTires} from "../rules/tire-change.mjs";
import {wheelPositions} from "../rules/vehicles.mjs";
import {rigTowInit} from "./rig-tow.mjs";
import {worldRuleset} from "./ruleset.mjs";
import {buildDriverActorData, buildSceneData, buildVehicleActorData} from "./sample-library.mjs";

const SYSTEM_ID = "ballistic-asphalt";
const CREATE_BATCH_SIZE = 25;
const SORT_STEP = 10000;
const DEFAULT_CONDITIONS = Object.freeze({surface: "paved", weather: "dry", bank: "flat"});

export const SAMPLES_SEEDED_SETTING = "samplesSeeded";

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

const clone = value => structuredClone(value);

let seedingPromise = null;

export function divisionFolderName(division) {
  if (typeof division === "string" && Object.hasOwn(DIVISION_FOLDER_LABELS, division)) {
    return DIVISION_FOLDER_LABELS[division];
  }
  return "Other";
}

function sampleIdentity(doc) {
  const flags = doc?.flags?.[SYSTEM_ID];
  const key = flags?.sampleKey;
  if (typeof key !== "string" || !key) return null;
  const ruleset = typeof flags?.sampleRuleset === "string" ? flags.sampleRuleset : "";
  return `${ruleset}:${key}`;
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

export async function loadSampleCatalog(ruleset) {
  const resolved = resolveRuleset(ruleset);
  if (resolved === DELUXE_RULESET) {
    const [{DELUXE_DRIVERS}, {DELUXE_LIGHT_VEHICLES, resolveLightVehicleItem}, {DELUXE_HEAVY_VEHICLES}, {DELUXE_MAPS}] = await Promise.all([
      import("../data/samples/deluxe/drivers.mjs"),
      import("../data/samples/deluxe/vehicles-light.mjs"),
      import("../data/samples/deluxe/vehicles-heavy.mjs"),
      import("../data/samples/deluxe/maps.mjs")
    ]);
    return {
      ruleset: resolved,
      drivers: DELUXE_DRIVERS,
      vehicles: [...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES],
      maps: DELUXE_MAPS,
      resolveVehicleItem: resolveLightVehicleItem
    };
  }
  const [{CLASSIC_DRIVERS}, {CLASSIC_VEHICLES}, {resolveClassicVehicleItem}, {CLASSIC_MAPS}] = await Promise.all([
    import("../data/samples/classic/drivers.mjs"),
    import("../data/samples/classic/vehicles.mjs"),
    import("../data/samples/classic/vehicle-items.mjs"),
    import("../data/samples/classic/maps.mjs")
  ]);
  return {
    ruleset: resolved,
    drivers: CLASSIC_DRIVERS,
    vehicles: CLASSIC_VEHICLES,
    maps: CLASSIC_MAPS,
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
  const rawDesign = clone(base.system.design);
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
  const installedArmor = builtArmor(installedArmorView(base.system), {});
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
  return {...buildSceneData(sample, {folder}), sort};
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

function buildActorRestorePatch(createdDoc, desiredData) {
  const patch = {_id: createdDoc.id};
  let changed = false;
  if (desiredData.img && createdDoc.img !== desiredData.img) {
    patch.img = desiredData.img;
    changed = true;
  }
  const desiredToken = desiredData.prototypeToken?.texture?.src;
  if (desiredToken && createdDoc.prototypeToken?.texture?.src !== desiredToken) {
    patch["prototypeToken.texture.src"] = desiredToken;
    changed = true;
  }
  if (desiredData.type === "driver") {
    const armorType = desiredData.system?.bodyArmorType;
    const armorMax = desiredData.system?.bodyArmor?.max ?? 0;
    if (armorMax > 0 && armorType && armorType !== "legacy") {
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
  return changed ? patch : null;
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

  // Deduplicate against existing world Actors and Scenes.
  const actorList = globalThis.game.actors?.contents ?? [...(globalThis.game.actors ?? [])];
  const sceneList = globalThis.game.scenes?.contents ?? [...(globalThis.game.scenes ?? [])];
  const existingActorIds = new Set(actorList.map(sampleIdentity).filter(Boolean));
  const existingSceneIds = new Set(sceneList.map(sampleIdentity).filter(Boolean));

  const missingDrivers = catalog.drivers
    .map((sample, idx) => ({sample, idx}))
    .filter(({sample}) => !existingActorIds.has(`${sample.ruleset ?? resolvedRuleset}:${sample.key}`))
    .map(({sample, idx}) => buildSeededDriverData(sample, {folder: charactersFolder.id, sort: (idx + 1) * SORT_STEP}));

  const missingVehicles = catalog.vehicles
    .map((sample, idx) => ({sample, idx}))
    .filter(({sample}) => !existingActorIds.has(`${sample.ruleset ?? resolvedRuleset}:${sample.key}`))
    .map(({sample, idx}) => buildInitializedVehicleData(sample, {
      resolveVehicleItem: catalog.resolveVehicleItem,
      ruleset: resolvedRuleset,
      folder: divisionFolders.get(sample.division)?.id ?? carsFolder.id,
      sort: (idx + 1) * SORT_STEP
    }));

  const missingMaps = catalog.maps
    .map((sample, idx) => ({sample, idx}))
    .filter(({sample}) => !existingSceneIds.has(`${sample.ruleset ?? resolvedRuleset}:${sample.key}`))
    .map(({sample, idx}) => buildSeededMapData(sample, {folder: mapsFolder.id, sort: (idx + 1) * SORT_STEP}));

  const desiredByIdentity = new Map();
  for (const data of [...missingDrivers, ...missingVehicles]) {
    const id = sampleIdentity(data);
    if (id) desiredByIdentity.set(id, data);
  }

  const createdDrivers = missingDrivers.length ? await createInBatches(Actor, missingDrivers, "driver Actor") : [];
  const createdVehicles = missingVehicles.length ? await createInBatches(Actor, missingVehicles, "vehicle Actor") : [];

  const updatePatches = [];
  for (const actorDoc of [...createdDrivers, ...createdVehicles]) {
    const desired = desiredByIdentity.get(sampleIdentity(actorDoc));
    if (!desired) continue;
    const patch = buildActorRestorePatch(actorDoc, desired);
    if (patch) updatePatches.push(patch);
  }
  if (updatePatches.length && typeof Actor.updateDocuments === "function") {
    for (let i = 0; i < updatePatches.length; i += CREATE_BATCH_SIZE) {
      await Actor.updateDocuments(updatePatches.slice(i, i + CREATE_BATCH_SIZE));
    }
  } else if (updatePatches.length) {
    for (const actorDoc of [...createdDrivers, ...createdVehicles]) {
      const desired = desiredByIdentity.get(sampleIdentity(actorDoc));
      const patch = desired ? buildActorRestorePatch(actorDoc, desired) : null;
      if (patch && typeof actorDoc.update === "function") {
        const {_id, ...fields} = patch;
        await actorDoc.update(fields);
      }
    }
  }

  const createdMaps = missingMaps.length ? await createInBatches(Scene, missingMaps, "map Scene") : [];

  if (!already && typeof globalThis.game?.settings?.set === "function") {
    await globalThis.game.settings.set(SYSTEM_ID, SAMPLES_SEEDED_SETTING, resolvedRuleset);
  }

  return {
    seeded: true,
    ruleset: resolvedRuleset,
    driversCreated: createdDrivers.length,
    vehiclesCreated: createdVehicles.length,
    mapsCreated: createdMaps.length,
    foldersCreated
  };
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
