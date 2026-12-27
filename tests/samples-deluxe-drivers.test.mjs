// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {DELUXE_DRIVER_ROSTER, DELUXE_VEHICLE_KEYS, DELUXE_VEHICLE_ROSTER} from "../module/data/samples/deluxe/catalog-roster.mjs";
import {DELUXE_DRIVERS, DELUXE_DRIVER_BY_KEY, DELUXE_DRIVERS_BY_TIER} from "../module/data/samples/deluxe/drivers.mjs";
import {PERSONAL_PRESETS} from "../module/data/personal-equipment.mjs";
import {buildDriverActorData, importSampleDriver} from "../module/services/sample-library.mjs";
import {verifyDeluxeDriver} from "./support/deluxe-1985-verifier.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const VEHICLE_META = Object.fromEntries(DELUXE_VEHICLE_ROSTER.map(v => [v.key, v]));

function requiredDrivingSkills(vehicleKey, driver) {
  const v = VEHICLE_META[vehicleKey];
  assert(v, `Unknown vehicleKey in roster: ${vehicleKey}`);
  if (vehicleKey === "v-trk-rev-d15" || vehicleKey === "v-trk-xl-d25") return ["driving"];
  if (vehicleKey === "v-ghp-lux-d60") return ["driving", "helicopterPilot"];
  if (vehicleKey === "v-trl-mini-d5") {
    const towsCycle = driver.carInventory.some(inv => VEHICLE_META[inv.vehicleKey]?.family === "cycle");
    return towsCycle ? ["cyclist"] : ["driving"];
  }
  if (v.family === "car" || v.family === "carTrailer") return ["driving"];
  if (v.family === "cycle" || v.family === "trike") return ["cyclist"];
  if (v.family === "truck" || v.family === "bus" || v.family === "tractor" || v.family === "semiTrailer") return ["trucker"];
  if (v.family === "helicopter") return ["helicopterPilot"];
  throw new Error(`Unhandled vehicle family "${v.family}" for ${vehicleKey}`);
}

test("DELUXE_DRIVERS matches canonical 25-driver roster with unique handles and nicknames", () => {
  assert.equal(DELUXE_DRIVERS.length, 25);
  assert.equal(DELUXE_DRIVER_ROSTER.length, 25);
  assert.deepEqual(
    Object.keys(DELUXE_DRIVERS_BY_TIER),
    ["rookie", "regular", "pro", "veteran", "ace"]
  );
  for (const tier of Object.keys(DELUXE_DRIVERS_BY_TIER)) {
    assert.equal(DELUXE_DRIVERS_BY_TIER[tier].length, 5, `tier ${tier} should have 5 drivers`);
  }

  const handles = new Set();
  const nicknames = new Set();
  DELUXE_DRIVERS.forEach((driver, index) => {
    const expected = DELUXE_DRIVER_ROSTER[index];
    assert.equal(driver.key, expected.key);
    assert.equal(driver.name, expected.name);
    assert.equal(driver.tier, expected.tier);
    assert.equal(driver.primarySkill, expected.primarySkill);
    assert.equal(driver.ruleset, "deluxe-1985");
    assert.equal(DELUXE_DRIVER_BY_KEY[driver.key], driver);
    assert(typeof driver.handle === "string" && driver.handle.trim().length > 0);
    const hKey = driver.handle.toLowerCase();
    assert(!handles.has(hKey), `duplicate handle "${driver.handle}" on ${driver.key}`);
    handles.add(hKey);
    assert(!("portraitPrompt" in driver), `${driver.key} must not ship scratch portraitPrompt`);
    assert(driver.campaign.skills.some(s => s.key === "running"), `${driver.key} should list explicit running skill`);
    assert.equal(driver.health.value, 3, `${driver.key} health.value`);
    assert.equal(driver.health.max, 3, `${driver.key} health.max`);
    assert(Array.isArray(driver.campaign.log) && driver.campaign.log.length > 0, `${driver.key} missing campaign.log`);
    for (const logEntry of driver.campaign.log) {
      assert(logEntry && typeof logEntry === "object" && !Array.isArray(logEntry), `${driver.key} campaign.log entry must be a plain object`);
      assert(Number.isInteger(logEntry.month) && logEntry.month >= 1 && logEntry.month <= driver.campaign.months, `${driver.key} invalid log month ${logEntry.month}`);
      assert(typeof logEntry.note === "string" && logEntry.note.trim().length > 0, `${driver.key} campaign.log entry missing non-empty note`);
      assert(!("summary" in logEntry), `${driver.key} campaign.log must use note, not summary`);
    }
    for (const gear of driver.personalGear) {
      if (gear.quantity !== undefined) {
        assert(Number.isInteger(gear.quantity) && gear.quantity >= 1, `${driver.key} invalid quantity for ${gear.preset}`);
      }
    }
    if (driver.personalGear.some(g => g.preset === "grenadeLauncher")) {
      const legalGrenades = new Set(["blastGrenade", "irritantGrenade", "smokeGrenade", "concussionGrenade", "paintGrenade"]);
      assert(driver.personalGear.some(g => legalGrenades.has(g.preset)), `${driver.key} grenadeLauncher requires paired legal grenade`);
    }
    for (const inv of driver.carInventory) {
      assert(["driver", "gunner"].includes(inv.role), `${driver.key}/${inv.vehicleKey} invalid role "${inv.role}"`);
      assert(typeof inv.nickname === "string" && inv.nickname.trim().length > 0, `${driver.key}/${inv.vehicleKey} missing nickname`);
      const nKey = inv.nickname.toLowerCase();
      assert(!nicknames.has(nKey), `duplicate vehicle nickname "${inv.nickname}" on ${driver.key}/${inv.vehicleKey}`);
      nicknames.add(nKey);
    }
  });
});

test("all 25 Deluxe drivers pass verifyDeluxeDriver, armor consistency, skill alignment, and cover all 49 vehicles", () => {
  const known = new Set(DELUXE_VEHICLE_KEYS);
  const covered = new Set();

  for (const driver of DELUXE_DRIVERS) {
    const res = verifyDeluxeDriver(driver, { knownVehicleKeys: known });
    assert.equal(res.valid, true, `${driver.key}: ${res.errors.join("; ")}`);

    // Armor consistency between bodyArmorType, DP, and personalGear items
    const hasStd = driver.personalGear.some(g => g.preset === "bodyArmor");
    const hasImp = driver.personalGear.some(g => g.preset === "improvedArmor");
    if (driver.bodyArmorType === "legacy") {
      assert.equal(driver.bodyArmor.max, 0, `${driver.key} legacy armor max`);
      assert.equal(driver.bodyArmor.value, 0, `${driver.key} legacy armor value`);
      assert(!hasStd && !hasImp, `${driver.key} legacy armor should not include armor gear`);
      assert(res.totalGE <= 6, `${driver.key} GE ${res.totalGE} > 6`);
    } else if (driver.bodyArmorType === "standard") {
      assert.equal(driver.bodyArmor.max, 3, `${driver.key} standard armor max`);
      assert.equal(driver.bodyArmor.value, 3, `${driver.key} standard armor value`);
      assert(hasStd && !hasImp, `${driver.key} standard armor item mismatch`);
      assert(res.totalGE <= 6, `${driver.key} GE ${res.totalGE} > 6`);
    } else if (driver.bodyArmorType === "improved") {
      assert.equal(driver.bodyArmor.max, 6, `${driver.key} improved armor max`);
      assert.equal(driver.bodyArmor.value, 6, `${driver.key} improved armor value`);
      assert(hasImp && !hasStd, `${driver.key} improved armor item mismatch`);
      assert(res.totalGE <= 5, `${driver.key} improved armor GE ${res.totalGE} > 5`);
    } else {
      assert.fail(`${driver.key} unexpected bodyArmorType ${driver.bodyArmorType}`);
    }

    // Vehicle-skill alignment for every carInventory assignment
    for (const inv of driver.carInventory) {
      covered.add(inv.vehicleKey);
      if (inv.role === "driver") {
        for (const skillKey of requiredDrivingSkills(inv.vehicleKey, driver)) {
          assert(
            (res.levels[skillKey] ?? -1) >= 0,
            `${driver.key} drives ${inv.vehicleKey} requiring ${skillKey} >= 0, found ${res.levels[skillKey]}`
          );
        }
      } else if (inv.role === "gunner") {
        assert((res.levels.gunnery ?? -1) >= 0, `${driver.key} gunns ${inv.vehicleKey} without gunnery >= 0`);
      }
    }
  }

  const missingVehicles = DELUXE_VEHICLE_KEYS.filter(key => !covered.has(key));
  assert.deepEqual(missingVehicles, [], `uncovered vehicles: ${missingVehicles.join(", ")}`);
  assert.equal(covered.size, 49);
});

test("all 25 driver portrait JPEGs exist on disk and match driver.portrait", () => {
  for (const driver of DELUXE_DRIVERS) {
    const expectedPath = `systems/ballistic-asphalt/assets/samples/deluxe/drivers/${driver.key}.jpg`;
    assert.equal(driver.portrait, expectedPath, `${driver.key} portrait path mismatch`);
    const diskPath = path.join(root, "assets/samples/deluxe/drivers", `${driver.key}.jpg`);
    assert(fs.existsSync(diskPath), `missing portrait file: ${diskPath}`);
    const bytes = fs.readFileSync(diskPath);
    assert(bytes.length > 4096, `portrait unexpectedly small: ${diskPath} (${bytes.length} bytes)`);
    assert.equal(bytes[0], 0xff, `${driver.key} missing JPEG SOI byte 0`);
    assert.equal(bytes[1], 0xd8, `${driver.key} missing JPEG SOI byte 1`);
  }
});

test("all 25 drivers round-trip through buildDriverActorData and importSampleDriver with artwork restoration", async () => {
  const prevActor = globalThis.Actor;
  const prevGame = globalThis.game;
  const created = [];
  globalThis.game = { user: { isGM: true } };
  globalThis.Actor = {
    async create(data) {
      const updates = [];
      const embedded = [];
      const actor = {
        id: `a-${created.length}`,
        name: data.name,
        img: "systems/ballistic-asphalt/assets/pedestrian.svg",
        prototypeToken: { texture: { src: "systems/ballistic-asphalt/assets/pedestrian.svg" } },
        updates,
        embedded,
        async update(patch) { updates.push(patch); Object.assign(this, patch); },
        async createEmbeddedDocuments(type, docs) {
          assert.equal(type, "Item");
          embedded.push(...docs);
          return docs.map((d, i) => ({ id: `i-${i}`, ...d }));
        },
        async delete() {}
      };
      created.push({ actor, data });
      return actor;
    }
  };

  try {
    const resolvePersonalItem = gear => {
      const base = PERSONAL_PRESETS[gear.preset];
      if (!base) return null;
      return {
        ...structuredClone(base),
        system: {
          ...structuredClone(base.system),
          quantity: gear.quantity ?? 1,
          ...(gear.storedIn ? { storedIn: gear.storedIn } : {})
        }
      };
    };

    for (const driver of DELUXE_DRIVERS) {
      const payload = buildDriverActorData(driver);
      assert.equal(payload.img, driver.portrait);
      assert.equal(payload.system.bodyArmorType, driver.bodyArmorType);
      const result = await importSampleDriver(driver, {
        user: { isGM: true },
        resolvePersonalItem
      });
      assert.equal(result.actor.embedded.length, driver.personalGear.length, `${driver.key} personal gear count`);
      assert(
        result.actor.updates.some(patch => patch.img === driver.portrait),
        `${driver.key} portrait was not restored after preCreateActor`
      );
    }
    assert.equal(created.length, 25);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.game = prevGame;
  }
});
