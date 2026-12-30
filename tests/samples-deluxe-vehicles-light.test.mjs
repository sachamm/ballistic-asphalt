// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {DELUXE_MANUFACTURERS, DELUXE_VEHICLE_ROSTER, divisionForCost} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {DELUXE_DRIVERS} from "../module/data/samples/deluxe/drivers.mjs";
import {DELUXE_LIGHT_VEHICLES, DELUXE_LIGHT_VEHICLE_BY_KEY, resolveLightVehicleItem as resolveItem} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {INSTALLABLE_PRESETS} from "../module/data/equipment.mjs";
import {aimingBonus, linkedWeapons} from "../module/rules/equipment.mjs";
import {fireLinkBlocker} from "../module/rules/link-readiness.mjs";
import {construction} from "../module/rules/construction.mjs";
import {wheelPositions} from "../module/rules/vehicles.mjs";
import {buildBrochureJournalData, buildVehicleActorData, importSampleVehicle} from "../module/services/sample-library.mjs";
import {verifyDeluxeVehicle, deluxeLightAcceleration, DELUXE_CAR_PLANTS, DELUXE_CYCLE_PLANTS} from "./support/deluxe-1985-verifier.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const MFR_NAME = Object.fromEntries(Object.values(DELUXE_MANUFACTURERS).map(m => [m.key, m.name]));
const LIGHT_ROSTER = DELUXE_VEHICLE_ROSTER.slice(0, 24);
const LIGHT_KEYS = new Set(LIGHT_ROSTER.map(v => v.key));

function flatArmor(map) {
  return Object.fromEntries(Object.entries(map ?? {}).map(([k, v]) => [k, v?.max ?? 0]));
}

function readJpegDimensions(buffer) {
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buffer[offset + 1];
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const len = buffer.readUInt16BE(offset + 2);
    if (marker === 0xc0 || marker === 0xc2) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += 2 + len;
  }
  return null;
}

test("DELUXE_LIGHT_VEHICLES matches canonical 24-vehicle roster with unique marketing and driver cross-links", () => {
  assert.equal(DELUXE_LIGHT_VEHICLES.length, 24);
  assert.equal(Object.isFrozen(DELUXE_LIGHT_VEHICLES), true);
  assert.equal(Object.isFrozen(DELUXE_LIGHT_VEHICLE_BY_KEY), true);

  const headlines = new Set();
  const taglines = new Set();

  DELUXE_LIGHT_VEHICLES.forEach((vehicle, index) => {
    const expected = LIGHT_ROSTER[index];
    assert.equal(vehicle.key, expected.key);
    assert.equal(vehicle.name, expected.name);
    assert.equal(vehicle.design.body, expected.body);
    assert.equal(vehicle.family, expected.family);
    assert.equal(vehicle.division, expected.division);
    assert.equal(vehicle.role, expected.role);
    assert.equal(vehicle.manufacturer, expected.manufacturer);
    assert.equal(vehicle.ruleset, "deluxe-1985");
    assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY[vehicle.key], vehicle);
    assert.equal(Object.isFrozen(vehicle), true);
    assert.equal(Object.isFrozen(vehicle.marketing), true);
    assert(!("illustrationPrompt" in vehicle), `${vehicle.key} must not ship scratch illustrationPrompt`);

    assert(vehicle.roleSummary.length >= 80 && vehicle.roleSummary.length <= 160, `${vehicle.key} roleSummary length ${vehicle.roleSummary.length}`);
    const paragraphs = vehicle.marketing.brochureCopy.split("\n\n").filter(p => p.trim().length > 0);
    assert.equal(paragraphs.length, 2, `${vehicle.key} brochureCopy must have 2 paragraphs`);
    assert(Array.isArray(vehicle.marketing.highlights) && vehicle.marketing.highlights.length === 4, `${vehicle.key} needs 4 highlights`);
    for (const bullet of vehicle.marketing.highlights) {
      assert(typeof bullet === "string" && bullet.trim().length > 10, `${vehicle.key} empty highlight`);
    }
    assert(!/203[5689]/.test(String(vehicle.marketing.modelYear ?? "")), `${vehicle.key} modelYear must not reference catalog years`);

    const hKey = vehicle.marketing.headline.toLowerCase();
    const tKey = vehicle.marketing.tagline.toLowerCase();
    assert(!headlines.has(hKey), `duplicate headline on ${vehicle.key}`);
    assert(!taglines.has(tKey), `duplicate tagline on ${vehicle.key}`);
    headlines.add(hKey);
    taglines.add(tKey);
  });

  // Cross-check every light-vehicle key assigned in DELUXE_DRIVERS resolves here
  const assignedLight = new Set();
  for (const driver of DELUXE_DRIVERS) {
    for (const inv of driver.carInventory) {
      if (LIGHT_KEYS.has(inv.vehicleKey)) {
        assert(DELUXE_LIGHT_VEHICLE_BY_KEY[inv.vehicleKey], `missing light vehicle ${inv.vehicleKey} referenced by ${driver.key}`);
        assignedLight.add(inv.vehicleKey);
      }
    }
  }
  assert.equal(assignedLight.size, 24, "all 24 light vehicles must be assigned across DELUXE_DRIVERS");
});

test("all 24 light vehicles pass verifyDeluxeVehicle, core construction parity, and mandatory equipment contracts", () => {
  for (const vehicle of DELUXE_LIGHT_VEHICLES) {
    const stats = verifyDeluxeVehicle(vehicle);
    assert.equal(stats.valid, true, `${vehicle.key}: ${stats.errors.join("; ")}`);
    assert.equal(divisionForCost(stats.cost), vehicle.division, `${vehicle.key} cost $${stats.cost} outside ${vehicle.division}`);

    const items = vehicle.items.map(resolveItem);
    const payload = buildVehicleActorData(vehicle, { items, stats });
    const positions = new Set(wheelPositions(payload.system.design, payload.system.design.wheels));
    const vehicleArmorType = vehicle.design.armorType || "plastic";

    for (const spec of vehicle.items) {
      if (spec.preset === "wheelguard") {
        assert(positions.has(spec.guardCorner), `${vehicle.key} wheelguard corner "${spec.guardCorner}" not in [${[...positions].join(", ")}]`);
        assert.equal(spec.armorType || "plastic", vehicleArmorType, `${vehicle.key} wheelguard armorType must match vehicle armorType`);
      }
    }

    const core = construction({
      ...payload.system.design,
      armor: flatArmor(payload.system.armor),
      sidecarArmor: flatArmor(payload.system.sidecarArmor),
      bedBoxArmor: flatArmor(payload.system.bedBoxArmor),
      items,
      crew: (vehicle.crew ?? 1) + (vehicle.gunners ?? 0),
      gunners: vehicle.gunners ?? 0,
      passengers: vehicle.passengers ?? 0
    });
    assert.equal(core.valid, true, `${vehicle.key} core construction: ${core.errors.join("; ")}`);
    assert.equal(divisionForCost(core.cost), vehicle.division, vehicle.key);
    for (const field of ["maxLoad", "spaces", "usedSpaces", "cargoSpaces", "cargoUsed", "acceleration"]) {
      assert.equal(core[field], stats[field], vehicle.key + " " + field);
    }

    // Deluxe charges $500 and 100 lb per plastic aero part. The general
    // engine prices these midsize parts at 25 cost and 10 weight units
    // of body armor ($400 and 80 lb). Only these two builds fit them.
    const aeroCount = vehicle.key === "v-mid-pursuit-d20" ? 2 : vehicle.key === "v-mid-recon-d25" ? 1 : 0;
    assert.equal(core.cost + 100 * aeroCount, stats.cost, vehicle.key + " cost");
    assert.equal(core.weight + 20 * aeroCount, stats.weight, vehicle.key + " weight");

    // Core adds a subcompact handling bonus and computes speed from
    // power and weight. Deluxe uses the plant's fixed speed rating.
    const bonus = vehicle.design.body === "subcompact" ? 1 : 0;
    assert.equal(core.handlingClass, stats.handlingClass + bonus, vehicle.key + " handling");
  }

  // Mandatory cross-wave hitch, sidecar, reversed trike, and medical van contracts
  assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY["v-cyc-courier-d5"].design.hitch, "light");
  assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY["v-wgn-utility-d15"].design.hitch, "standard");
  assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY["v-lux-escort-d30"].design.hitch, "heavy");

  const pickup = DELUXE_LIGHT_VEHICLE_BY_KEY["v-pkp-farm-d15"];
  assert.equal(pickup.design.hitch, "heavy");
  assert.equal(pickup.design.chassis, "extraHeavy");
  assert.equal(pickup.design.wheels, 6);

  const sidecarLt = DELUXE_LIGHT_VEHICLE_BY_KEY["v-cyc-sidecar-d10"];
  assert.equal(sidecarLt.design.sidecar, "lightSidecar");
  assert(!sidecarLt.sidecarArmor?.top, "v-cyc-sidecar-d10 must not carry sidecar top armor");

  const sidecarHvy = DELUXE_LIGHT_VEHICLE_BY_KEY["v-cyc-heavy-d15"];
  assert.equal(sidecarHvy.design.sidecar, "heavySidecar");
  assert(!sidecarHvy.sidecarArmor?.top, "v-cyc-heavy-d15 must not carry sidecar top armor");

  assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY["v-trk-rev-d15"].design.reversed, true);
  assert.equal(DELUXE_LIGHT_VEHICLE_BY_KEY["v-trk-xl-d25"].design.reversed, true);

  const medVan = DELUXE_LIGHT_VEHICLE_BY_KEY["v-van-med-d20"];
  assert(medVan.passengers >= 2, "v-van-med-d20 must carry at least 2 passengers");
  assert(medVan.items.some(i => i.preset === "cargoDoorRight"), "v-van-med-d20 must include cargoDoorRight");
  const allowedMedKinds = new Set(["smoke", "paint", "cargoDoor", "extinguisher", "searchlight", "radar", "wheelguard"]);
  for (const spec of medVan.items) {
    const kind = INSTALLABLE_PRESETS[spec.preset]?.system?.kind;
    assert(allowedMedKinds.has(kind), `v-van-med-d20 must not carry lethal item "${spec.preset}" (kind "${kind}")`);
  }
});

test("light vehicle brochures respect the loaded acceleration and propulsion limits", () => {
  for (const [key, allowance, acceleration] of [
    ["v-sub-commuter-d5", 85, 5],
    ["v-lux-escort-d30", 1270, 5],
    ["v-wgn-utility-d15", 2635, 5],
    ["v-pkp-farm-d15", 1473, 5],
    ["v-cmp-courier-d5", 4, 10],
    ["v-mid-commuter-d10", 5, 10],
    ["v-mid-recon-d25", 95, 10],
    ["v-cyc-heavy-d15", 3, 10]
  ]) {
    const vehicle = DELUXE_LIGHT_VEHICLE_BY_KEY[key];
    const plant = vehicle.design.plant;
    const power = (DELUXE_CAR_PLANTS[plant] ?? DELUXE_CYCLE_PLANTS[plant])[4];
    const stats = verifyDeluxeVehicle(vehicle);
    const weight = stats.weight + allowance;
    assert.equal(deluxeLightAcceleration(power, weight), acceleration, key);
    assert.equal(deluxeLightAcceleration(power, weight + 1), acceleration - 5, key);
    const html = buildBrochureJournalData(vehicle, { stats }).pages[0].text.content;
    assert(html.includes(allowance.toLocaleString("en-US") + " lb"), key);
  }
  const commuter = DELUXE_LIGHT_VEHICLE_BY_KEY["v-sub-commuter-d5"];
  const overloaded = verifyDeluxeVehicle({ ...commuter, items: [...commuter.items, { preset: "gun", mount: "front" }] });
  assert.equal(overloaded.acceleration, 0);
  assert(overloaded.errors.some(error => error.includes("underpowered")));
});

test("sidecar brochures compare each frame against its own weight limit", () => {
  for (const [key, cycle, sidecar] of [
    ["v-cyc-sidecar-d10", "1,095 / 1,100", "250 / 400"],
    ["v-cyc-heavy-d15", "1,263 / 1,300", "734 / 750"]
  ]) {
    const vehicle = DELUXE_LIGHT_VEHICLE_BY_KEY[key];
    const stats = verifyDeluxeVehicle(vehicle);
    const html = buildBrochureJournalData(vehicle, { stats }).pages[0].text.content;
    assert(html.includes("Motorcycle:</strong> " + cycle + " lb"));
    assert(html.includes("Sidecar:</strong> " + sidecar + " lb"));
    const { weight, maxLoad } = stats;
    const fallback = buildBrochureJournalData(vehicle, { stats: { weight, maxLoad } }).pages[0].text.content;
    assert(fallback.includes("Combined weight:</strong> " + weight.toLocaleString("en-US") + " lb"));
  }
});

test("Dusthound has tool storage and the Wedge is the only light design with a legal linked salvo", () => {
  const recon = verifyDeluxeVehicle(DELUXE_LIGHT_VEHICLE_BY_KEY["v-mid-recon-d25"]);
  assert.equal(recon.spaces - recon.usedSpaces, 1);
  assert.equal(recon.maxLoad - recon.weight, 655);

  const links = DELUXE_LIGHT_VEHICLES.filter(v => v.items.some(i => i.preset === "weaponLink"));
  assert.deepEqual(links.map(v => v.key), ["v-trk-rev-d15"]);
  const [vehicle] = links;
  // Simulate the GM assigning the two front weapons after embedding gives them IDs.
  const items = vehicle.items.map((spec, i) => ({ ...resolveItem(spec), id: "item-" + i }));
  const link = items.find(i => i.system.kind === "weaponLink");
  link.system.linkMembers = items.filter(i => i.type === "weapon" && i.system.mount === "front").map(i => i.id);
  assert.equal(link.system.linkMembers.length, 2);
  const payload = buildVehicleActorData(vehicle, { items, stats: verifyDeluxeVehicle(vehicle) });
  for (const id of link.system.linkMembers) {
    link.system.linkAimedWeapon = id;
    const group = linkedWeapons(items, link.id, { trike: true, operational: true });
    assert.equal(group.aimedWeaponId, id);
    assert.equal(group.unaimed.length, 1);
    assert.equal(fireLinkBlocker({ link, items, vehicle: payload, state: {}, trike: true }), null);
  }
});

test("all 24 brochure JPEG illustrations are 768x512 and match their provenance hashes", () => {
  const sources = fs.readFileSync(path.join(root, "assets/SOURCES.md"), "utf8").split(/\r?\n/);
  for (const vehicle of DELUXE_LIGHT_VEHICLES) {
    const file = `assets/samples/deluxe/vehicles/${vehicle.key}.jpg`;
    assert.equal(vehicle.image, `systems/ballistic-asphalt/${file}`, `${vehicle.key} image path mismatch`);
    const diskPath = path.join(root, file);
    assert(fs.existsSync(diskPath), `missing vehicle illustration: ${diskPath}`);
    const bytes = fs.readFileSync(diskPath);
    assert(bytes.length >= 8000 && bytes.length <= 250000, `${vehicle.key} JPEG size ${bytes.length} out of bounds`);
    assert.equal(bytes[0], 0xff, `${vehicle.key} missing JPEG SOI byte 0`);
    assert.equal(bytes[1], 0xd8, `${vehicle.key} missing JPEG SOI byte 1`);
    const dims = readJpegDimensions(bytes);
    assert.deepEqual(dims, { width: 768, height: 512 }, `${vehicle.key} expected 768x512, got ${JSON.stringify(dims)}`);
    const rows = sources.filter(line => line.includes(file));
    assert.equal(rows.length, 1, file);
    const hash = createHash("sha256").update(bytes).digest("hex");
    assert.equal(rows[0].split("|").at(-2).trim(), "`" + hash + "`", file);
  }
});

test("all 24 light vehicles round-trip through buildVehicleActorData, buildBrochureJournalData, and importSampleVehicle", async () => {
  const prevActor = globalThis.Actor;
  const prevJournal = globalThis.JournalEntry;
  const prevGame = globalThis.game;
  const createdActors = [];
  const createdJournals = [];

  const applyPatch = (target, patch) => {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.split(".");
      let cursor = target;
      for (let i = 0; i < parts.length - 1; i++) {
        cursor[parts[i]] ??= {};
        cursor = cursor[parts[i]];
      }
      cursor[parts.at(-1)] = structuredClone(value);
    }
  };

  globalThis.game = { user: { isGM: true } };
  globalThis.Actor = {
    async create(data) {
      const updates = [];
      const embedded = [];
      const actor = {
        id: `v-${createdActors.length}`,
        name: data.name,
        type: data.type,
        img: "systems/ballistic-asphalt/assets/vehicle.svg",
        prototypeToken: {
          ...structuredClone(data.prototypeToken),
          texture: { src: "systems/ballistic-asphalt/assets/vehicle.svg" }
        },
        flags: structuredClone(data.flags),
        system: structuredClone(data.system),
        updates,
        embedded,
        async update(patch) {
          updates.push(structuredClone(patch));
          applyPatch(this, patch);
        },
        async createEmbeddedDocuments(type, docs) {
          assert.equal(type, "Item");
          const created = docs.map((d, i) => ({ id: `i-${i}`, ...structuredClone(d) }));
          embedded.push(...created);
          return created;
        },
        async delete() {}
      };
      createdActors.push(actor);
      return actor;
    }
  };
  globalThis.JournalEntry = {
    async create(data) {
      const doc = { id: `j-${createdJournals.length}`, ...structuredClone(data), async delete() {} };
      createdJournals.push(doc);
      return doc;
    }
  };

  try {
    for (const vehicle of DELUXE_LIGHT_VEHICLES) {
      const stats = verifyDeluxeVehicle(vehicle);
      const items = vehicle.items.map(resolveItem);
      const manufacturerName = MFR_NAME[vehicle.manufacturer];
      const payload = buildVehicleActorData(vehicle, { items, stats });
      assert.equal(payload.img, vehicle.image);
      assert.equal(payload.flags["ballistic-asphalt"].sampleKey, vehicle.key);
      assert.equal(payload.flags["ballistic-asphalt"].sampleRuleset, "deluxe-1985");
      assert.equal(payload.flags["ballistic-asphalt"].sampleDivision, vehicle.division);
      assert.equal(payload.flags["ballistic-asphalt"].sampleManufacturer, vehicle.manufacturer);
      assert.equal(payload.flags["ballistic-asphalt"].sampleRole, vehicle.role);

      const brochure = buildBrochureJournalData(vehicle, { stats, manufacturerName });
      const html = brochure.pages[0].text.content;
      assert(html.includes(vehicle.name.replaceAll("&", "&amp;")), `${vehicle.key} brochure missing name`);
      assert(html.includes(manufacturerName.replaceAll("&", "&amp;")), `${vehicle.key} brochure missing manufacturer`);
      assert(html.includes(vehicle.marketing.tagline.replaceAll("&", "&amp;").replaceAll("'", "&#39;")), `${vehicle.key} brochure missing tagline`);
      assert(!/\bNaN\b/.test(html), `${vehicle.key} brochure contains NaN`);
      assert(!/\bundefined\b/.test(html), `${vehicle.key} brochure contains undefined`);

      const res = await importSampleVehicle(vehicle, {
        user: { isGM: true },
        items,
        stats,
        createBrochure: true,
        manufacturerName
      });
      assert.equal(res.actor.embedded.length, items.length, `${vehicle.key} embedded item count`);
      const installed = [...res.actor.embedded, { type: "component", system: { kind: "plant", durability: { value: 1 } } }];
      for (const [index, spec] of vehicle.items.entries()) {
        const data = res.actor.embedded[index].system;
        if (spec.preset === "wheelguard") {
          assert.equal(data.guardConfigured, true, vehicle.key);
          assert.equal(data.guardCorner, spec.guardCorner);
          assert.deepEqual(data.guardArmor, spec.guardArmor);
        }
        if (["aimComputer", "precisionAimComputer"].includes(spec.preset)) {
          const crew = [{ role: "driver", actorId: "pilot" }, { role: "gunner", actorId: "second" }];
          const weapon = installed.find(item => item.type === "weapon");
          const bonus = personId => aimingBonus({ items: installed, crew, personId, weapon });
          assert.equal(bonus("pilot"), spec.preset === "aimComputer" ? 1 : 2, vehicle.key);
          assert.equal(bonus("second"), 0, vehicle.key);
        }
      }
      if (vehicle.key === "v-trk-rev-d15") {
        const link = res.actor.embedded.find(item => item.system.kind === "weaponLink");
        assert.deepEqual(link.system.linkMembers ?? [], []);
        assert.match(res.actor.system.notes, /After import, the GM must assign/);
        assert.match(res.journal.pages[0].text.content, /After import, the GM must add/);
      }
      assert.equal(res.actor.img, vehicle.image, `${vehicle.key} artwork not restored`);
      assert.equal(res.actor.system.sidecar.attached, Boolean(vehicle.design.sidecar), `${vehicle.key} sidecar attached flag`);
      assert(res.journal, `${vehicle.key} brochure journal not created`);
    }
    assert.equal(createdActors.length, 24);
    assert.equal(createdJournals.length, 24);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.JournalEntry = prevJournal;
    globalThis.game = prevGame;
  }
});
