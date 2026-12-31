// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {DIVISION_ORDER, MAP_SIZE_ORDER} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {builtArmorTypes} from "../module/rules/armor-type-change.mjs";
import {isSemiTrailer} from "../module/rules/big-rigs.mjs";
import {isCarTrailer} from "../module/rules/car-trailers.mjs";
import {installedPlantType, originalConstruction} from "../module/rules/construction.mjs";
import {builtArmor, installedArmorView} from "../module/rules/record-locks.mjs";
import {builtTires} from "../module/rules/tire-change.mjs";
import {
  DIVISION_FOLDER_LABELS,
  MAP_SIZE_FOLDER_LABELS,
  SAMPLES_SEEDED_SETTING,
  SAMPLE_FOLDERS,
  buildInitializedVehicleData,
  buildSeededDriverData,
  divisionFolderName,
  loadSampleCatalog,
  mapSizeFolderName,
  registerSampleWorldSettings,
  runSampleLibraryMenu,
  seedWorldSamples
} from "../module/services/world-samples.mjs";

function applyDotPatch(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (key === "_id") continue;
    const parts = key.split(".");
    let cursor = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
      cursor[parts[i]] ??= {};
      cursor = cursor[parts[i]];
    }
    cursor[parts.at(-1)] = structuredClone(value);
  }
}

function createFoundryMock({user = {id: "gm-1", isGM: true}, activeGM = {id: "gm-1", isGM: true}, initialSeeded = "", worldRuleset = "deluxe-1985"} = {}) {
  let seq = 0;
  const nextId = prefix => `${prefix}-${++seq}`;
  const folders = [];
  const actors = [];
  const scenes = [];
  const settings = new Map([
    ["ballistic-asphalt.ruleset", worldRuleset],
    [`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`, initialSeeded]
  ]);
  const registeredSettings = new Map();
  let activatedScenes = 0;

  const prev = {
    game: globalThis.game,
    Folder: globalThis.Folder,
    Actor: globalThis.Actor,
    Scene: globalThis.Scene
  };

  globalThis.game = {
    user,
    users: {activeGM},
    folders,
    actors,
    scenes,
    settings: {
      register(scope, key, config) {
        registeredSettings.set(`${scope}.${key}`, config);
      },
      get(scope, key) {
        return settings.get(`${scope}.${key}`);
      },
      async set(scope, key, value) {
        settings.set(`${scope}.${key}`, value);
      }
    }
  };

  globalThis.Folder = {
    async createDocuments(payloads) {
      const docs = payloads.map(data => {
        const doc = {
          id: nextId("folder"),
          type: data.type,
          name: data.name,
          folder: data.folder ? folders.find(f => f.id === data.folder) ?? {id: data.folder} : null,
          sorting: data.sorting,
          sort: data.sort
        };
        folders.push(doc);
        return doc;
      });
      return docs;
    }
  };

  globalThis.Actor = {
    async createDocuments(payloads) {
      return payloads.map(raw => {
        const data = structuredClone(raw);
        const items = (data.items ?? []).map((item, idx) => ({
          id: `${data.flags?.["ballistic-asphalt"]?.sampleKey ?? "a"}-item-${idx + 1}`,
          ...item
        }));
        // Simulate preCreateActor initializeActorCounter overwriting custom artwork.
        const defaultSvg = data.type === "driver"
          ? "systems/ballistic-asphalt/assets/pedestrian.svg"
          : "systems/ballistic-asphalt/assets/vehicle.svg";
        const doc = {
          id: nextId("actor"),
          name: data.name,
          type: data.type,
          folder: data.folder ?? null,
          sort: data.sort ?? 0,
          img: defaultSvg,
          prototypeToken: {
            ...data.prototypeToken,
            texture: {src: defaultSvg}
          },
          flags: data.flags,
          system: data.system,
          items,
          async update(patch) {
            applyDotPatch(this, patch);
          }
        };
        actors.push(doc);
        return doc;
      });
    },
    async updateDocuments(patches) {
      for (const patch of patches) {
        const doc = actors.find(a => a.id === patch._id);
        if (doc) applyDotPatch(doc, patch);
      }
    }
  };

  globalThis.Scene = {
    async createDocuments(payloads) {
      return payloads.map(raw => {
        const data = structuredClone(raw);
        const doc = {
          id: nextId("scene"),
          ...data,
          async update(patch) {
            applyDotPatch(this, patch);
          },
          async activate() {
            activatedScenes += 1;
          }
        };
        scenes.push(doc);
        return doc;
      });
    }
  };

  return {
    folders,
    actors,
    scenes,
    settings,
    registeredSettings,
    activatedScenes: () => activatedScenes,
    restore() {
      for (const [key, value] of Object.entries(prev)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      }
    }
  };
}

test("divisionFolderName and mapSizeFolderName map every key cleanly in order", () => {
  assert.equal(DIVISION_ORDER.length, 11);
  for (const key of DIVISION_ORDER) {
    assert.ok(DIVISION_FOLDER_LABELS[key], `missing label for ${key}`);
    assert.equal(divisionFolderName(key), DIVISION_FOLDER_LABELS[key]);
  }
  assert.equal(divisionFolderName("unknown"), "Other");
  assert.equal(MAP_SIZE_ORDER.length, 8);
  for (const key of MAP_SIZE_ORDER) {
    assert.ok(MAP_SIZE_FOLDER_LABELS[key], `missing map size label for ${key}`);
    assert.equal(mapSizeFolderName(key), MAP_SIZE_FOLDER_LABELS[key]);
  }
  assert.equal(mapSizeFolderName("unknown"), MAP_SIZE_FOLDER_LABELS.standard);
});

test("all 49 Deluxe and 56 Classic sample vehicles build initialized and encounter-ready", async () => {
  for (const [ruleset, expectedCount] of [["deluxe-1985", 49], ["classic-2014", 56]]) {
    const catalog = await loadSampleCatalog(ruleset);
    assert.equal(catalog.vehicles.length, expectedCount);
    for (const sample of catalog.vehicles) {
      const data = buildInitializedVehicleData(sample, {
        resolveVehicleItem: catalog.resolveVehicleItem,
        ruleset
      });
      const isTrailer = isCarTrailer(data.system.design.body) || isSemiTrailer(data.system.design.body);
      assert.equal(data.system.initialized, true, sample.key);
      assert.deepEqual(data.system.crew, [], sample.key);
      assert.equal(data.system.tires.length, data.system.design.wheels, sample.key);
      assert.equal(data.system.installedArmor.recorded, true, sample.key);
      assert.ok(data.system.design.chassis && data.system.design.suspension, `${sample.key} must normalize chassis and suspension defaults`);
      assert.equal(data.system.originalConstruction.chassis, data.system.design.chassis, sample.key);
      assert.equal(data.system.originalArmor.recorded, true, sample.key);
      assert.doesNotThrow(() => originalConstruction(data.system.design, data.system.originalConstruction, true), `${sample.key} originalConstruction lock`);
      assert.doesNotThrow(() => installedPlantType(data.system.design, data.system.installedPlant), `${sample.key} installedPlant lock`);
      assert.doesNotThrow(() => builtArmorTypes(data.system.design, data.system.armorTypes), `${sample.key} armorTypes lock`);
      assert.doesNotThrow(() => builtTires(data.system.design, data.system.installedTires), `${sample.key} installedTires lock`);
      assert.doesNotThrow(() => builtArmor(installedArmorView(data.system), data.system.installedArmor), `${sample.key} installedArmor lock`);
      assert.ok(data.system.power.max >= 0 && data.system.power.value === data.system.power.max, sample.key);
      assert.match(data.img, /\.jpg$/i, sample.key);
      assert.match(data.prototypeToken.texture.src, /\.png$/i, sample.key);
      assert.equal(data.prototypeToken.texture.fit, "contain", sample.key);
      const plants = data.items.filter(item => item.system?.kind === "plant");
      if (isTrailer) {
        assert.equal(plants.length, 0, `${sample.key} trailer must not have a plant`);
      } else {
        assert.equal(plants.length, 1, `${sample.key} must have one plant`);
        assert.ok(plants[0].system.durability.max > 0 && plants[0].system.durability.value === plants[0].system.durability.max, sample.key);
      }
    }
  }
});

test("all 25 Deluxe and 25 Classic sample drivers build with portraits and resolved personal gear", async () => {
  for (const ruleset of ["deluxe-1985", "classic-2014"]) {
    const catalog = await loadSampleCatalog(ruleset);
    assert.equal(catalog.drivers.length, 25);
    for (const sample of catalog.drivers) {
      const data = buildSeededDriverData(sample);
      assert.match(data.img, /\.jpg$/i, sample.key);
      assert.match(data.prototypeToken.texture.src, /\.png$/i, sample.key);
      assert.equal(data.prototypeToken.texture.fit, "contain", sample.key);
      assert.equal(data.items.length, (sample.personalGear ?? []).length, sample.key);
    }
  }
});

test("seedWorldSamples populates folders, restores portraits and wornArmor, prevents respawning, and recovers partial runs", async () => {
  const mock = createFoundryMock({worldRuleset: "deluxe-1985"});
  try {
    registerSampleWorldSettings();
    const settingDef = mock.registeredSettings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`);
    assert.equal(settingDef.scope, "world");
    assert.equal(settingDef.config, false);
    assert.equal(settingDef.default, "");

    const first = await seedWorldSamples();
    assert.deepEqual(first, {
      seeded: true,
      ruleset: "deluxe-1985",
      driversCreated: 25,
      vehiclesCreated: 49,
      mapsCreated: 70,
      foldersCreated: 22,
      actorsUpgraded: 0,
      scenesUpgraded: 0
    });
    assert.equal(mock.activatedScenes(), 0);
    assert.equal(mock.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "deluxe-1985");

    const charFolder = mock.folders.find(f => f.type === "Actor" && f.name === SAMPLE_FOLDERS.characters && f.folder === null);
    const carsFolder = mock.folders.find(f => f.type === "Actor" && f.name === SAMPLE_FOLDERS.cars && f.folder === null);
    const mapsFolder = mock.folders.find(f => f.type === "Scene" && f.name === SAMPLE_FOLDERS.maps && f.folder === null);
    assert.ok(charFolder && carsFolder && mapsFolder);

    const divFolders = mock.folders
      .filter(f => f.type === "Actor" && f.folder?.id === carsFolder.id)
      .sort((a, b) => a.sort - b.sort);
    assert.deepEqual(divFolders.map(f => f.name), DIVISION_ORDER.map(divisionFolderName));

    const sizeFolders = mock.folders
      .filter(f => f.type === "Scene" && f.folder?.id === mapsFolder.id)
      .sort((a, b) => a.sort - b.sort);
    assert.deepEqual(sizeFolders.map(f => f.name), MAP_SIZE_ORDER.map(mapSizeFolderName));

    const drivers = mock.actors.filter(a => a.type === "driver");
    const vehicles = mock.actors.filter(a => a.type === "vehicle");
    assert.equal(drivers.length, 25);
    assert.equal(vehicles.length, 49);
    assert.equal(mock.scenes.length, 70);
    assert.ok(drivers.every(d => d.folder === charFolder.id && /\.jpg$/i.test(d.img)));
    assert.ok(vehicles.every(v => divFolders.some(f => f.id === v.folder) && /\.jpg$/i.test(v.img) && /\.png$/i.test(v.prototypeToken.texture.src) && v.system.initialized === true));
    assert.ok(drivers.every(d => /\.png$/i.test(d.prototypeToken.texture.src)));
    assert.ok(mock.scenes.every(s => sizeFolders.some(f => f.id === s.folder) && s.grid?.style === "quarterInch"));
    const bySizeFolder = name => {
      const folder = sizeFolders.find(f => f.name === name);
      return mock.scenes.filter(s => s.folder === folder.id).length;
    };
    assert.equal(bySizeFolder(mapSizeFolderName("standard")), 32);
    for (const tier of ["large", "panoramic", "grandSquare", "colossal"]) {
      assert.equal(bySizeFolder(mapSizeFolderName(tier)), 5, tier);
    }
    for (const tier of ["mega", "grandCorridor", "titan"]) {
      assert.equal(bySizeFolder(mapSizeFolderName(tier)), 6, tier);
    }

    for (const driver of drivers) {
      if ((driver.system.bodyArmor?.max ?? 0) > 0 && driver.system.bodyArmorType !== "legacy") {
        assert.ok(driver.system.wornArmor, `${driver.name} should have wornArmor linked`);
        assert.ok(driver.items.some(item => item.id === driver.system.wornArmor), `${driver.name} wornArmor must match an embedded Item`);
      }
    }

    // Re-running after seeding is a complete no-op.
    const second = await seedWorldSamples();
    assert.deepEqual(second, {skipped: "already-seeded", ruleset: "deluxe-1985"});

    // Deleting a driver, vehicle, and map does not cause them to respawn on reload.
    mock.actors.splice(mock.actors.findIndex(a => a.type === "driver"), 1);
    mock.actors.splice(mock.actors.findIndex(a => a.type === "vehicle"), 1);
    mock.scenes.pop();
    const afterDelete = await seedWorldSamples();
    assert.deepEqual(afterDelete, {skipped: "already-seeded", ruleset: "deluxe-1985"});
    assert.equal(mock.actors.filter(a => a.type === "driver").length, 24);
    assert.equal(mock.actors.filter(a => a.type === "vehicle").length, 48);
    assert.equal(mock.scenes.length, 69);

    // Partial-interruption recovery when samplesSeeded is still blank recreates only missing entries and reuses folders.
    await mock.settings.set(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`, "");
    const recovered = await seedWorldSamples();
    assert.deepEqual(recovered, {
      seeded: true,
      ruleset: "deluxe-1985",
      driversCreated: 1,
      vehiclesCreated: 1,
      mapsCreated: 1,
      foldersCreated: 0,
      actorsUpgraded: 0,
      scenesUpgraded: 0
    });
    assert.equal(mock.actors.filter(a => a.type === "driver").length, 25);
    assert.equal(mock.actors.filter(a => a.type === "vehicle").length, 49);
    assert.equal(mock.scenes.length, 70);
    assert.equal(mock.folders.length, 22);

    // Explicit Classic seeding adds Classic records cleanly and deduplicates all 70 shared maps.
    const classic = await seedWorldSamples({ruleset: "classic-2014", force: true});
    assert.deepEqual(classic, {
      seeded: true,
      ruleset: "classic-2014",
      driversCreated: 25,
      vehiclesCreated: 56,
      mapsCreated: 0,
      foldersCreated: 0,
      actorsUpgraded: 0,
      scenesUpgraded: 0
    });
    assert.equal(mock.actors.filter(a => a.type === "driver").length, 50);
    assert.equal(mock.actors.filter(a => a.type === "vehicle").length, 105);
    assert.equal(mock.scenes.length, 70);
  } finally {
    mock.restore();
  }
});

test("seedWorldSamples skips non-GM users, secondary GMs, and active encounters", async () => {
  const nonGm = createFoundryMock({user: {id: "p1", isGM: false}, activeGM: {id: "gm-1", isGM: true}});
  try {
    assert.deepEqual(await seedWorldSamples(), {skipped: "not-gm"});
    assert.equal(nonGm.folders.length + nonGm.actors.length + nonGm.scenes.length, 0);
  } finally {
    nonGm.restore();
  }

  const secondaryGm = createFoundryMock({user: {id: "gm-2", isGM: true}, activeGM: {id: "gm-1", isGM: true}});
  try {
    assert.deepEqual(await seedWorldSamples(), {skipped: "not-gm"});
    assert.equal(secondaryGm.folders.length + secondaryGm.actors.length + secondaryGm.scenes.length, 0);
  } finally {
    secondaryGm.restore();
  }

  const active = createFoundryMock();
  try {
    assert.deepEqual(await seedWorldSamples({getEncounter: () => ({active: true})}), {skipped: "encounter-active"});
    assert.equal(active.folders.length + active.actors.length + active.scenes.length, 0);
  } finally {
    active.restore();
  }
});

test("seedWorldSamples fails closed on incomplete batches and serializes concurrent calls", async () => {
  const partial = createFoundryMock({worldRuleset: "deluxe-1985"});
  try {
    const origCreate = globalThis.Actor.createDocuments;
    let dropOnce = true;
    globalThis.Actor.createDocuments = async payloads => {
      if (dropOnce && payloads.some(p => p.type === "vehicle")) {
        dropOnce = false;
        return (await origCreate(payloads.slice(0, 1)));
      }
      return origCreate(payloads);
    };
    await assert.rejects(() => seedWorldSamples(), /Incomplete vehicle Actor creation/);
    assert.equal(partial.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "");
    // Drivers committed before the vehicle batch failed must already have portraits and wornArmor restored.
    const driversMidRun = partial.actors.filter(a => a.type === "driver");
    assert.equal(driversMidRun.length, 25);
    assert.ok(driversMidRun.every(d => /\.jpg$/i.test(d.img)));
    for (const driver of driversMidRun) {
      if ((driver.system.bodyArmor?.max ?? 0) > 0 && driver.system.bodyArmorType !== "legacy") {
        assert.ok(driver.system.wornArmor, `${driver.name} missing wornArmor after driver batch`);
        assert.ok(driver.items.some(item => item.id === driver.system.wornArmor));
      }
    }
    // Simulate a hard mid-chunk interruption where one driver and one vehicle were left on default SVGs and blank wornArmor.
    const damagedDriver = driversMidRun.find(d => (d.system.bodyArmor?.max ?? 0) > 0 && d.system.bodyArmorType !== "legacy");
    const damagedVehicle = partial.actors.find(a => a.type === "vehicle");
    damagedDriver.img = "systems/ballistic-asphalt/assets/pedestrian.svg";
    damagedDriver.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/pedestrian.svg";
    damagedDriver.system.wornArmor = "";
    damagedVehicle.img = "systems/ballistic-asphalt/assets/vehicle.svg";
    damagedVehicle.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/vehicle.svg";

    const recovered = await seedWorldSamples();
    assert.equal(recovered.seeded, true);
    assert.equal(partial.actors.filter(a => a.type === "driver").length, 25);
    assert.equal(partial.actors.filter(a => a.type === "vehicle").length, 49);
    assert.equal(partial.scenes.length, 70);
    assert.match(damagedDriver.img, /\.jpg$/i);
    assert.match(damagedDriver.prototypeToken.texture.src, /\.png$/i);
    assert.ok(damagedDriver.system.wornArmor);
    assert.ok(damagedDriver.items.some(item => item.id === damagedDriver.system.wornArmor));
    assert.match(damagedVehicle.img, /\.jpg$/i);
    assert.match(damagedVehicle.prototypeToken.texture.src, /\.png$/i);
    assert.equal(partial.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "deluxe-1985");
  } finally {
    partial.restore();
  }

  const queued = createFoundryMock({worldRuleset: "deluxe-1985"});
  try {
    const [first, second, third] = await Promise.all([
      seedWorldSamples(),
      seedWorldSamples(),
      seedWorldSamples({ruleset: "classic-2014", force: true})
    ]);
    assert.equal(first.seeded, true);
    assert.equal(first.ruleset, "deluxe-1985");
    assert.deepEqual(second, {skipped: "already-seeded", ruleset: "deluxe-1985"});
    assert.equal(third.seeded, true);
    assert.equal(third.ruleset, "classic-2014");
    assert.equal(queued.actors.filter(a => a.type === "driver").length, 50);
    assert.equal(queued.actors.filter(a => a.type === "vehicle").length, 105);
    assert.equal(queued.scenes.length, 70);
    assert.equal(queued.folders.length, 22);
  } finally {
    queued.restore();
  }
});

const starterBackground = "nue/defaultscene/fvtt-background.webp";
for (const [worldRuleset, src] of [
  ["deluxe-1985", starterBackground],
  ["classic-2014", starterBackground],
  ["deluxe-1985", `/${starterBackground}`],
  ["deluxe-1985", ""]
]) {
  test(`seedWorldSamples seeds ${worldRuleset} on first launch with starter background "${src}"`, async t => {
    const mock = createFoundryMock({worldRuleset});
    t.after(mock.restore);
    mock.scenes.push({
      name: "Foundry Virtual Tabletop",
      levels: [{background: {src}}],
      get background() { throw new Error("Deprecated Scene#background accessed"); }
    });

    const result = await seedWorldSamples();
    const catalog = await loadSampleCatalog(worldRuleset);
    assert.equal(result.seeded, true);
    assert.equal(result.driversCreated, catalog.drivers.length);
    assert.equal(result.vehiclesCreated, catalog.vehicles.length);
    assert.equal(result.mapsCreated, 70);
    const flags = mock.scenes.slice(1).map(scene => scene.flags["ballistic-asphalt"]);
    assert.equal(new Set(flags.map(f => f.sampleKey)).size, 70);
    assert.equal(flags.filter(f => f.sampleRuleset === "classic-2014").length, 16);
    assert.equal(flags.filter(f => f.sampleRuleset === "deluxe-1985").length, 54);
    assert.deepEqual(flags.find(f => f.sampleKey === "cm-road-gravity-run").requiredPublications, ["dueltrack-1986"]);
    assert.equal(mock.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), worldRuleset);
  });
}

test("seedWorldSamples protects a starter scene with a custom background", async () => {
  const background = {src: "worlds/my-world/arena.webp"};
  for (const scene of [
    {levels: [{background}]},
    {levels: {contents: [{background: {src: starterBackground}}, {background}]}},
    {levels: [], _source: {background}},
    {background}
  ]) {
    const mock = createFoundryMock();
    try {
      mock.scenes.push({name: "Foundry Virtual Tabletop", ...scene});
      assert.deepEqual(await seedWorldSamples(), {skipped: "existing-world"});
      assert.equal(mock.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "skipped-existing");
      assert.equal(mock.folders.length + mock.actors.length, 0);
      assert.equal(mock.scenes.length, 1);
    } finally {
      mock.restore();
    }
  }
});

test("seedWorldSamples protects existing worlds, seeds fresh worlds with starter scene, handles menu opt-in, and deduplicates missing sampleRuleset", async () => {
  // Existing world with a user actor skips auto-seeding until GM explicitly opts in.
  const existingActorWorld = createFoundryMock({worldRuleset: "deluxe-1985"});
  const prevUi = globalThis.ui;
  const notices = {info: [], warn: []};
  globalThis.ui = {notifications: {info: msg => notices.info.push(msg), warn: msg => notices.warn.push(msg)}};
  try {
    existingActorWorld.actors.push({id: "user-1", name: "My Custom Car", type: "vehicle", flags: {}});
    assert.deepEqual(await seedWorldSamples(), {skipped: "existing-world"});
    assert.equal(existingActorWorld.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "skipped-existing");
    assert.equal(existingActorWorld.folders.length, 0);
    assert.equal(existingActorWorld.actors.length, 1);
    assert.deepEqual(await seedWorldSamples(), {skipped: "already-seeded", ruleset: "skipped-existing"});

    const menuResult = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(menuResult.seeded, true);
    assert.equal(existingActorWorld.actors.length, 75);
    assert.equal(existingActorWorld.scenes.length, 70);
    assert.equal(existingActorWorld.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "deluxe-1985");
    assert.match(notices.info.at(-1), /Added 25 sample characters, 49 sample cars, and 70 sample maps/);
  } finally {
    globalThis.ui = prevUi;
    existingActorWorld.restore();
  }

  // Interrupted manual opt-in seed on an existing world (samplesSeeded === "skipped-existing") heals stuck actors on retry.
  const interruptedManual = createFoundryMock({worldRuleset: "deluxe-1985"});
  const prevUiManual = globalThis.ui;
  globalThis.ui = {notifications: {info: () => {}, warn: () => {}}};
  try {
    interruptedManual.actors.push({id: "user-2", name: "My Custom Car", type: "vehicle", flags: {}});
    assert.deepEqual(await seedWorldSamples(), {skipped: "existing-world"});
    assert.equal(interruptedManual.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "skipped-existing");
    const origCreate = globalThis.Actor.createDocuments;
    let failOnce = true;
    globalThis.Actor.createDocuments = async payloads => {
      if (failOnce && payloads.some(p => p.type === "driver")) {
        failOnce = false;
        const armoredIdx = payloads.findIndex(p => (p.system?.bodyArmor?.max ?? 0) > 0 && p.system?.bodyArmorType !== "legacy");
        return origCreate([payloads[armoredIdx >= 0 ? armoredIdx : 0]]);
      }
      return origCreate(payloads);
    };
    await assert.rejects(() => runSampleLibraryMenu({getEncounter: () => ({active: false})}), /Incomplete driver Actor creation/);
    assert.equal(interruptedManual.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "skipped-existing");
    const stuckDriver = interruptedManual.actors.find(a => a.type === "driver");
    assert.ok(stuckDriver);
    assert.equal(stuckDriver.img, "systems/ballistic-asphalt/assets/pedestrian.svg");
    assert.equal(stuckDriver.system.wornArmor, "");

    const retry = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(retry.seeded, true);
    assert.match(stuckDriver.img, /\.jpg$/i);
    assert.ok(stuckDriver.system.wornArmor);
    assert.ok(stuckDriver.items.some(item => item.id === stuckDriver.system.wornArmor));
    assert.equal(interruptedManual.actors.filter(a => a.type === "driver").length, 25);
    assert.equal(interruptedManual.actors.filter(a => a.type === "vehicle").length, 50);
    assert.equal(interruptedManual.actors.filter(a => a.type === "vehicle" && a.flags?.["ballistic-asphalt"]?.sampleKey).length, 49);
    assert.equal(interruptedManual.scenes.length, 70);
    assert.equal(interruptedManual.settings.get(`ballistic-asphalt.${SAMPLES_SEEDED_SETTING}`), "deluxe-1985");
  } finally {
    globalThis.ui = prevUiManual;
    interruptedManual.restore();
  }

  // Existing world with a custom scene also skips auto-seeding.
  const existingSceneWorld = createFoundryMock({worldRuleset: "deluxe-1985"});
  try {
    existingSceneWorld.scenes.push({id: "sc-1", name: "My Arena", tokens: [], regions: [], walls: [], flags: {}});
    assert.deepEqual(await seedWorldSamples(), {skipped: "existing-world"});
    assert.equal(existingSceneWorld.folders.length, 0);
  } finally {
    existingSceneWorld.restore();
  }

  // Fresh world with Foundry's empty default starter scene auto-seeds cleanly and deduplicates missing sampleRuleset.
  const freshWorld = createFoundryMock({worldRuleset: "deluxe-1985"});
  try {
    freshWorld.scenes.push({id: "sc-default", name: "Foundry Virtual Tabletop", tokens: {size: 0}, regions: {size: 0}, walls: {size: 0}, background: {src: null}, levels: [], flags: {}});
    const catalog = await loadSampleCatalog("deluxe-1985");
    const sampleDriver = catalog.drivers[0];
    freshWorld.actors.push({
      id: "pre-1",
      name: sampleDriver.name,
      type: "driver",
      img: sampleDriver.portrait,
      prototypeToken: {texture: {src: "systems/ballistic-asphalt/assets/pedestrian.svg"}},
      system: {bodyArmorType: sampleDriver.bodyArmorType, bodyArmor: {max: 0}, wornArmor: ""},
      items: [],
      flags: {"ballistic-asphalt": {sampleKey: sampleDriver.key}}
    });
    const res = await seedWorldSamples();
    assert.equal(res.seeded, true);
    assert.equal(res.driversCreated, 24);
    assert.equal(freshWorld.actors.filter(a => a.type === "driver").length, 25);
    assert.equal(freshWorld.scenes.length, 71);
  } finally {
    freshWorld.restore();
  }
});

test("runSampleLibraryMenu upgrades default-SVG sample tokens and unmigrated solidLines sample grids once while preserving custom art, sizes, and styles", async () => {
  const mock = createFoundryMock({worldRuleset: "deluxe-1985"});
  const prevUi = globalThis.ui;
  const notices = {info: [], warn: []};
  globalThis.ui = {notifications: {info: msg => notices.info.push(msg), warn: msg => notices.warn.push(msg)}};
  try {
    await seedWorldSamples();
    const firstDriver = mock.actors.find(a => a.type === "driver");
    const customDriver = mock.actors.filter(a => a.type === "driver")[1];
    const resizedSampleDriver = mock.actors.filter(a => a.type === "driver")[2];
    const firstVehicle = mock.actors.find(a => a.type === "vehicle");
    const defaultGridScene = mock.scenes[0];
    const customGridScene = mock.scenes[1];
    const revertedGridScene = mock.scenes[3];

    firstDriver.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/pedestrian.svg";
    firstDriver.prototypeToken.width = 0.75;
    firstDriver.prototypeToken.height = 0.75;
    // Floating-point serialization drift within 1e-4 (e.g. 40/15) must not trigger repeated upgrades even when art updates.
    const busVehicle = mock.actors.find(a => a.type === "vehicle" && a.system?.design?.body === "bus40");
    if (busVehicle) {
      busVehicle.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/vehicle.svg";
      busVehicle.prototypeToken.height = 2.66667;
    }
    // Custom art + custom size must both survive a forced menu refresh.
    customDriver.prototypeToken.texture.src = "worlds/my-world/custom-driver.webp";
    customDriver.prototypeToken.width = 0.5;
    customDriver.prototypeToken.height = 0.5;
    // Default bespoke .png art with a GM-adjusted size must also keep its custom size.
    resizedSampleDriver.prototypeToken.width = 0.75;
    resizedSampleDriver.prototypeToken.height = 0.75;
    firstVehicle.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/vehicle.svg";
    // Pre-migration scene (no quarterInchGridMigrated flag) still on Foundry defaults gets migrated once.
    delete defaultGridScene.flags["ballistic-asphalt"].quarterInchGridMigrated;
    defaultGridScene.grid = {type: 1, size: 100, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1};
    delete customGridScene.flags["ballistic-asphalt"].quarterInchGridMigrated;
    customGridScene.grid = {type: 1, size: 100, distance: 15, units: "ft", style: "dashedLines", color: "#123456", alpha: 0.5, thickness: 3};
    // Already-migrated scene switched back to solidLines intentionally must stay solidLines.
    revertedGridScene.grid = {type: 1, size: 100, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1};
    const hexSampleScene = mock.scenes[2];
    delete hexSampleScene.flags["ballistic-asphalt"].quarterInchGridMigrated;
    hexSampleScene.grid = {type: 2, size: 100, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1};
    const otherRulesetScene = {id: "classic-other", name: "Classic Other", flags: {"ballistic-asphalt": {sampleKey: "cm-other", sampleRuleset: "classic-2014"}}, grid: {type: 1, size: 100, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1}};
    mock.scenes.push(otherRulesetScene);

    const expectedActorsUpgraded = busVehicle ? 3 : 2;
    const res = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(res.driversCreated, 0);
    assert.equal(res.vehiclesCreated, 0);
    assert.equal(res.mapsCreated, 0);
    assert.equal(res.actorsUpgraded, expectedActorsUpgraded);
    assert.equal(res.scenesUpgraded, 1);
    assert.match(firstDriver.prototypeToken.texture.src, /\.png$/i);
    assert.equal(firstDriver.prototypeToken.width, 0.25);
    assert.equal(firstDriver.prototypeToken.height, 0.25);
    if (busVehicle) {
      assert.match(busVehicle.prototypeToken.texture.src, /\.png$/i);
      assert.equal(busVehicle.prototypeToken.height, 2.66667);
    }
    assert.equal(customDriver.prototypeToken.texture.src, "worlds/my-world/custom-driver.webp");
    assert.equal(customDriver.prototypeToken.width, 0.5);
    assert.equal(customDriver.prototypeToken.height, 0.5);
    assert.equal(resizedSampleDriver.prototypeToken.width, 0.75);
    assert.equal(resizedSampleDriver.prototypeToken.height, 0.75);
    assert.match(firstVehicle.prototypeToken.texture.src, /\.png$/i);
    assert.equal(defaultGridScene.grid.style, "quarterInch");
    assert.equal(defaultGridScene.grid.color, "#dbe6f2");
    assert.equal(defaultGridScene.grid.alpha, 0.32);
    assert.equal(defaultGridScene.grid.thickness, 2);
    assert.equal(defaultGridScene.flags["ballistic-asphalt"].quarterInchGridMigrated, true);
    assert.equal(customGridScene.grid.style, "dashedLines");
    assert.equal(customGridScene.grid.color, "#123456");
    assert.equal(revertedGridScene.grid.style, "solidLines");
    assert.equal(hexSampleScene.grid.style, "solidLines");
    assert.equal(otherRulesetScene.grid.style, "solidLines");
    assert.match(notices.info.at(-1), new RegExp(`Refreshed ${expectedActorsUpgraded} sample token\\(s\\) and 1 sample map grid\\(s\\)`));

    // Switching the migrated scene back to solidLines after migration sticks across future refreshes.
    defaultGridScene.grid = {type: 1, size: 100, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1};
    const afterRevert = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(afterRevert.scenesUpgraded, 0);
    assert.equal(defaultGridScene.grid.style, "solidLines");

    // Combined create + refresh run includes both added and refreshed counts in the notification.
    const removedIdx = mock.scenes.findIndex(s => s.id === customGridScene.id);
    mock.scenes.splice(removedIdx, 1);
    firstDriver.prototypeToken.texture.src = "systems/ballistic-asphalt/assets/pedestrian.svg";
    const mixed = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(mixed.mapsCreated, 1);
    assert.equal(mixed.actorsUpgraded, 1);
    assert.match(notices.info.at(-1), /Added 0 sample characters, 0 sample cars, and 1 sample maps.*refreshed 1 sample token\(s\) and 0 sample map grid\(s\)/i);
  } finally {
    globalThis.ui = prevUi;
    mock.restore();
  }
});

for (const worldRuleset of ["classic-2014", "deluxe-1985"]) {
  test(`refreshing a prior 54-map ${worldRuleset} world adds only the other 16 standard maps`, async t => {
    const mock = createFoundryMock({worldRuleset});
    t.after(mock.restore);
    await seedWorldSamples();
    const standard = mock.folders.find(f => f.name === mapSizeFolderName("standard"));
    const retained = mock.scenes.filter(scene => {
      const flags = scene.flags["ballistic-asphalt"];
      return flags.sampleRuleset === worldRuleset || scene.folder !== standard.id;
    });
    assert.equal(retained.length, 54);
    mock.scenes.splice(0, mock.scenes.length, ...retained);
    retained[0].name = "GM custom name";
    const result = await seedWorldSamples({force: true});
    assert.equal(result.mapsCreated, 16);
    assert.equal(retained[0].name, "GM custom name");
    assert.equal(new Set(mock.scenes.map(s => s.flags["ballistic-asphalt"].sampleKey)).size, 70);
    assert.equal((await seedWorldSamples({force: true})).mapsCreated, 0);
  });
}

test("refreshing an existing world creates size sub-folders for new expanded maps without moving user-placed standard scenes", async () => {
  const mock = createFoundryMock({worldRuleset: "deluxe-1985", initialSeeded: "deluxe-1985"});
  const prevUi = globalThis.ui;
  globalThis.ui = {notifications: {info: () => {}, warn: () => {}}};
  try {
    const mapsFolder = (await globalThis.Folder.createDocuments([{type: "Scene", name: SAMPLE_FOLDERS.maps, folder: null, sorting: "m", sort: 10000}]))[0];
    const catalog = await loadSampleCatalog("deluxe-1985");
    const stdMaps = catalog.maps.filter(m => !m.sizeTier);
    assert.equal(stdMaps.length, 32);
    for (const [idx, m] of stdMaps.entries()) {
      mock.scenes.push({
        id: `old-${idx}`, name: m.name, folder: mapsFolder.id,
        flags: {"ballistic-asphalt": {sampleKey: m.key, sampleRuleset: m.ruleset, quarterInchGridMigrated: true}},
        grid: {type: 1, size: 100, distance: 15, units: "ft", style: "quarterInch", color: "#dbe6f2", alpha: 0.32, thickness: 2}
      });
    }
    const res = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(res.mapsCreated, 38);
    assert.equal(mock.scenes.length, 70);
    assert.ok(mock.scenes.slice(0, 32).every(s => s.folder === mapsFolder.id), "existing standard scenes must not be moved");
    const subFolders = mock.folders.filter(f => f.type === "Scene" && f.folder?.id === mapsFolder.id);
    assert.equal(subFolders.length, 7, "must not create an empty Standard sub-folder when all standard scenes already exist");
    assert.equal(subFolders.some(f => f.name === mapSizeFolderName("standard")), false);
    assert.ok(mock.scenes.slice(32).every(s => subFolders.some(f => f.id === s.folder)), "new expanded scenes must land in size sub-folders");
    const sorted = [...subFolders].sort((a, b) => a.sort - b.sort);
    assert.deepEqual(sorted.map(f => f.sort), [20000, 30000, 40000, 50000, 60000, 70000, 80000]);
  } finally {
    globalThis.ui = prevUi;
    mock.restore();
  }
});

test("incremental world refresh assigns canonical MAP_SIZE_ORDER sort keys for newly added ultra-large tiers", async () => {
  const mock = createFoundryMock({worldRuleset: "deluxe-1985", initialSeeded: "deluxe-1985"});
  const prevUi = globalThis.ui;
  globalThis.ui = {notifications: {info: () => {}, warn: () => {}}};
  try {
    const mapsFolder = (await globalThis.Folder.createDocuments([{type: "Scene", name: SAMPLE_FOLDERS.maps, folder: null, sorting: "m", sort: 10000}]))[0];
    const priorTiers = ["standard", "large", "panoramic", "grandSquare", "colossal"];
    const priorFolders = await globalThis.Folder.createDocuments(
      priorTiers.map((tier, idx) => ({type: "Scene", name: mapSizeFolderName(tier), folder: mapsFolder.id, sorting: "a", sort: (idx + 1) * 10000}))
    );
    const catalog = await loadSampleCatalog("deluxe-1985");
    const priorMaps = catalog.maps.filter(m => !["mega", "grandCorridor", "titan"].includes(m.sizeTier));
    assert.equal(priorMaps.length, 52);
    for (const [idx, m] of priorMaps.entries()) {
      const tier = m.sizeTier ?? "standard";
      const folderDoc = priorFolders[priorTiers.indexOf(tier)];
      mock.scenes.push({
        id: `prior-${idx}`, name: m.name, folder: folderDoc.id,
        flags: {"ballistic-asphalt": {sampleKey: m.key, sampleRuleset: m.ruleset, quarterInchGridMigrated: true}},
        grid: {type: 1, size: 100, distance: 15, units: "ft", style: "quarterInch", color: "#dbe6f2", alpha: 0.32, thickness: 2}
      });
    }
    const res = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(res.mapsCreated, 18);
    assert.equal(mock.scenes.length, 70);
    const allSizeFolders = mock.folders
      .filter(f => f.type === "Scene" && f.folder?.id === mapsFolder.id)
      .sort((a, b) => a.sort - b.sort);
    assert.deepEqual(allSizeFolders.map(f => f.name), MAP_SIZE_ORDER.map(mapSizeFolderName));
    assert.deepEqual(allSizeFolders.map(f => f.sort), [10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000]);
    const megaScene = mock.scenes.find(s => s.flags?.["ballistic-asphalt"]?.sampleKey === "m-off-timber-gorge");
    assert.ok(megaScene, "mega scene must be seeded");
    assert.equal(megaScene.grid.size, 50);
    assert.equal(megaScene.grid.style, "quarterInch");
    delete megaScene.flags["ballistic-asphalt"].quarterInchGridMigrated;
    megaScene.grid = {type: 1, size: 50, distance: 15, units: "ft", style: "solidLines", color: "#000000", alpha: 0.2, thickness: 1};
    const migrated = await runSampleLibraryMenu({getEncounter: () => ({active: false})});
    assert.equal(migrated.scenesUpgraded, 1);
    assert.equal(megaScene.grid.size, 50);
    assert.equal(megaScene.grid.style, "quarterInch");
    assert.equal(megaScene.flags["ballistic-asphalt"].quarterInchGridMigrated, true);
  } finally {
    globalThis.ui = prevUi;
    mock.restore();
  }
});
