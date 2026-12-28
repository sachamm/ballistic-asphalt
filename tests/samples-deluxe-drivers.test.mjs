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
import {carriedGE} from "../module/rules/personal-equipment.mjs";
import {personalCarryLimit} from "../module/rules/personal-armor.mjs";
import {grenadeItemRefusal} from "../module/rules/grenade-readiness.mjs";
import {personalLauncherRounds} from "../module/rules/personal-grenade-launcher.mjs";
import {characterSkill} from "../module/rules/characters.mjs";
import {fundsBalance} from "../module/rules/funds-ledger.mjs";
import {isCarTrailer} from "../module/rules/car-trailers.mjs";
import {isSemiTrailer} from "../module/rules/big-rigs.mjs";
import {DELUXE_SKILLS, verifyDeluxeDriver} from "./support/deluxe-1985-verifier.mjs";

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
      assert(!gear.storedIn, `${driver.key} personalGear "${gear.preset}" must not use storedIn`);
      if (gear.quantity !== undefined) {
        assert(Number.isInteger(gear.quantity) && gear.quantity >= 1, `${driver.key} invalid quantity for ${gear.preset}`);
      }
      const preset = PERSONAL_PRESETS[gear.preset];
      assert(preset, `${driver.key} missing PERSONAL_PRESETS entry "${gear.preset}"`);
      if (["personalGrenade", "personalLimpetMine", "personalArmor"].includes(preset.system?.kind)) {
        assert.equal(gear.quantity ?? 1, 1, `${driver.key} ${gear.preset} must be tracked individually (quantity 1)`);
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

test("all 25 drivers round-trip through buildDriverActorData and importSampleDriver with runtime rules validation", async () => {
  const prevActor = globalThis.Actor;
  const prevGame = globalThis.game;
  const created = [];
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
        id: `a-${created.length}`,
        name: data.name,
        type: data.type,
        img: "systems/ballistic-asphalt/assets/pedestrian.svg",
        prototypeToken: {
          ...structuredClone(data.prototypeToken),
          texture: { src: "systems/ballistic-asphalt/assets/pedestrian.svg" }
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
          const createdDocs = docs.map((d, i) => ({ id: `i-${i}`, ...structuredClone(d) }));
          embedded.push(...createdDocs);
          return createdDocs;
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
          quantity: gear.quantity ?? 1
        }
      };
    };

    const resolveVehicle = key => {
      const meta = VEHICLE_META[key];
      return meta ? { sample: { key: meta.key, name: meta.name, design: { body: meta.body } }, items: [] } : null;
    };

    let totalVehicleImports = 0;
    let trailerGunnersVerified = 0;
    let driverCount = 0;

    for (const driver of DELUXE_DRIVERS) {
      const verified = verifyDeluxeDriver(driver, { knownVehicleKeys: new Set(DELUXE_VEHICLE_KEYS) });
      const payload = buildDriverActorData(driver);
      assert.equal(payload.img, driver.portrait);
      assert.equal(payload.system.bodyArmorType, driver.bodyArmorType);
      assert.equal(payload.system.wornArmor, "");
      const result = await importSampleDriver(driver, {
        user: { isGM: true },
        includeVehicles: true,
        resolvePersonalItem,
        resolveVehicle
      });
      driverCount++;
      const actor = result.actor;
      assert.equal(result.vehicles.length, driver.carInventory.length, `${driver.key} imported vehicle count`);
      totalVehicleImports += result.vehicles.length;
      driver.carInventory.forEach((inv, idx) => {
        const body = VEHICLE_META[inv.vehicleKey].body;
        const isTrailer = isCarTrailer(body) || isSemiTrailer(body);
        const importedCrew = result.vehicles[idx].system.crew;
        if (isTrailer && inv.role === "driver") {
          assert.deepEqual(importedCrew, [], `${driver.key}/${inv.vehicleKey} trailer must not receive a driver seat`);
        } else {
          assert.deepEqual(importedCrew, [{ actorId: actor.id, role: inv.role }], `${driver.key}/${inv.vehicleKey} crew mismatch`);
          if (isTrailer && inv.role === "gunner") trailerGunnersVerified++;
        }
      });
      assert.equal(actor.embedded.length, driver.personalGear.length, `${driver.key} personal gear count`);
      assert.equal(actor.img, driver.portrait, `${driver.key} portrait was not restored after preCreateActor`);
      assert(
        actor.updates.some(patch => patch.img === driver.portrait),
        `${driver.key} portrait update was not recorded after preCreateActor`
      );

      // Campaign data, skills, funds ledger, and flags
      assert.equal(fundsBalance(actor.system.campaign), driver.campaign.funds, `${driver.key} fundsBalance`);
      assert.equal(actor.system.campaign.prestige, driver.campaign.prestige, `${driver.key} prestige`);
      assert.equal(actor.system.campaign.months, driver.campaign.months, `${driver.key} months`);
      assert.equal(actor.system.campaign.general, driver.campaign.general, `${driver.key} general SP`);
      assert.deepEqual(actor.system.campaign.log, driver.campaign.log, `${driver.key} campaign.log`);
      assert.deepEqual(actor.system.campaign.skillPoints, driver.campaign.skillPoints, `${driver.key} skillPoints`);
      for (const skillKey of DELUXE_SKILLS) {
        assert.equal(
          characterSkill(actor.system, skillKey),
          verified.levels[skillKey] ?? -1,
          `${driver.key} skill "${skillKey}" mismatch`
        );
      }
      assert.equal(actor.flags["ballistic-asphalt"].sampleKey, driver.key);
      assert.equal(actor.flags["ballistic-asphalt"].sampleRuleset, driver.ruleset);
      assert.equal(actor.flags["ballistic-asphalt"].sampleTier, driver.tier);
      assert.deepEqual(actor.flags["ballistic-asphalt"].carInventory, driver.carInventory);
      assert.deepEqual(actor.flags["ballistic-asphalt"].vehicleGear, driver.vehicleGear ?? []);

      // Armor wornArmor association
      const armorItems = actor.embedded.filter(item => item.system?.kind === "personalArmor");
      if (driver.bodyArmor.max > 0) {
        assert(actor.system.wornArmor, `${driver.key} armored import must link system.wornArmor`);
        const worn = actor.embedded.find(item => item.id === actor.system.wornArmor);
        assert(worn, `${driver.key} wornArmor ID "${actor.system.wornArmor}" not found in embedded items`);
        assert.equal(worn.system.personal, true, `${driver.key} worn armor must be personal`);
        assert.equal(worn.system.kind, "personalArmor", `${driver.key} worn armor kind`);
        assert.equal(worn.system.armorProtection, driver.bodyArmorType, `${driver.key} worn armorProtection`);
        assert.equal(worn.system.quantity ?? 1, 1, `${driver.key} worn armor quantity`);
        assert.equal(worn.system.durability.value, driver.bodyArmor.value, `${driver.key} worn armor durability.value`);
        assert.equal(worn.system.durability.max, driver.bodyArmor.max, `${driver.key} worn armor durability.max`);
      } else {
        assert.equal(actor.system.wornArmor, "", `${driver.key} unarmored import must leave wornArmor empty`);
        assert.equal(armorItems.length, 0, `${driver.key} unarmored import must not embed personalArmor items`);
      }

      // Real runtime carriedGE, grenade readiness, and grenade launcher load validation
      const carryLimit = personalCarryLimit(actor.system);
      const load = carriedGE(actor.embedded, carryLimit);
      assert.equal(load, verified.totalGE, `${driver.key} runtime carriedGE mismatch`);
      assert(load <= carryLimit + 1e-9, `${driver.key} carriedGE ${load} exceeds limit ${carryLimit}`);
      for (const item of actor.embedded) {
        if (["personalGrenade", "personalLimpetMine"].includes(item.system?.kind)) {
          assert.equal(grenadeItemRefusal(item), null, `${driver.key} grenade "${item.name}" refused`);
        }
        if (item.system?.kind === "personalGrenadeLauncher") {
          assert.doesNotThrow(() => personalLauncherRounds(item.system), `${driver.key} launcher load invalid`);
        }
      }
    }
    assert.equal(driverCount, 25);
    assert.equal(totalVehicleImports, 60);
    assert.equal(trailerGunnersVerified, 2, "expected both carTrailer and semiTrailer gunner crew assignments preserved");
    assert.equal(created.length, 85);
  } finally {
    globalThis.Actor = prevActor;
    globalThis.game = prevGame;
  }
});
