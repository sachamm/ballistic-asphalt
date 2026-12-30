// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { CLASSIC_ASSIGNMENTS, CLASSIC_VEHICLE_ROSTER } from "../module/data/samples/classic/catalog-roster.mjs";
import { CLASSIC_DRIVERS, CLASSIC_DRIVERS_BY_TIER, CLASSIC_DRIVER_BY_KEY } from "../module/data/samples/classic/drivers.mjs";
import { DELUXE_DRIVERS } from "../module/data/samples/deluxe/drivers.mjs";
import { DIVISIONS } from "../module/data/samples/deluxe/catalog-roster.mjs";
import { PERSONAL_PRESETS } from "../module/data/personal-equipment.mjs";
import { OPTIONAL_SKILLS, SKILLS, characterSkill, startingSkills } from "../module/rules/characters.mjs";
import { fundsBalance } from "../module/rules/funds-ledger.mjs";
import { carriedGE } from "../module/rules/personal-equipment.mjs";
import { personalCarryLimit } from "../module/rules/personal-armor.mjs";
import { grenadeItemRefusal } from "../module/rules/grenade-readiness.mjs";
import { filterSampleDrivers, importSampleDriver } from "../module/services/sample-library.mjs";

import { wornJacket } from "../module/rules/aquatic-gear.mjs";
import { WATERCRAFT_FRAMES } from "../module/rules/boats.mjs";
import { vehicleSkill } from "../module/rules/vehicles.mjs";
import { waterEncumbranceGE, swimStatus } from "../module/rules/compendium-skills.mjs";

const tiers = ["rookie", "regular", "pro", "veteran", "ace"];
const aquaticKeys = new Set(CLASSIC_VEHICLE_ROSTER
  .filter(v => ["boat", "pwc", "amphibian", "hovercraft"].includes(v.family))
  .map(v => v.key));
const both = [...DELUXE_DRIVERS, ...CLASSIC_DRIVERS];

test("Classic identities and tier filters are independent of Deluxe", () => {
  assert.equal(CLASSIC_DRIVERS.length, 25);
  for (const field of ["name", "handle", "key"]) {
    assert.equal(new Set(both.map(d => d[field].trim().toLowerCase())).size, both.length, field);
  }
  for (const tier of tiers) {
    const roster = CLASSIC_DRIVERS_BY_TIER[tier];
    assert.equal(roster.length, 5);
    assert.deepEqual(filterSampleDrivers(both, { ruleset: "classic-2014", tier }), roster);
    for (const d of roster) {
      assert.equal(CLASSIC_DRIVER_BY_KEY[d.key], d);
      assert.ok(d.key.startsWith("c-" + tier + "-"));
      assert.ok(Object.isFrozen(d.campaign.skills) && Object.isFrozen(d.carInventory[0]));
      assert.ok(d.role.trim() && d.handle.trim() && d.backstory.trim().length >= 400, d.key);
      assert.ok(d.campaign.log.length >= 2, d.key);
      // Log dates index past events. Only unspent downtime goes into campaign.months.
      assert.equal(d.campaign.months, 0, d.key);
      let previousMonth = 0;
      for (const { month, note } of d.campaign.log) {
        assert.ok(Number.isInteger(month) && month > 0 && month >= previousMonth && note.trim(), d.key);
        previousMonth = month;
      }
    }
  }
});

test("Classic drivers have the skills for all 56 reserved inventory entries", () => {
  assert.equal(CLASSIC_VEHICLE_ROSTER.length, 56);
  assert.equal(new Set(CLASSIC_VEHICLE_ROSTER.map(v => v.key)).size, 56);
  assert.deepEqual(new Set(CLASSIC_VEHICLE_ROSTER.map(v => v.division)), new Set(Object.keys(DIVISIONS)));
  const nicknames = new Set();
  for (const [level, tier] of tiers.entries()) {
    for (const [index, d] of CLASSIC_DRIVERS_BY_TIER[tier].entries()) {
      const plan = CLASSIC_ASSIGNMENTS[tier][index];
      assert.equal(d.primarySkill, plan.primarySkill, d.key);
      const primary = characterSkill(d, d.primarySkill);
      assert.equal(Math.min(primary, 4), level, d.key);
      assert.ok(d.mechanic <= 3, d.key);
      assert.ok(plan.vehicles.some(v => v.requiredSkills.includes(d.primarySkill)), d.key);
      for (const key of ["driving", "gunnery", "mechanic"]) assert.ok(Number.isInteger(d[key]) && d[key] >= -1 && d[key] <= 6, d.key);
      for (const row of d.campaign.skills) {
        assert.ok(Object.hasOwn(SKILLS, row.key), row.key);
        assert.ok(Number.isInteger(row.level) && row.level >= 0 && row.level <= 6, d.key);
        const prerequisite = OPTIONAL_SKILLS[row.key]?.requires;
        if (prerequisite) assert.ok(characterSkill(d, prerequisite) >= 0, d.key);
      }
      assert.deepEqual(d.carInventory.map(i => i.vehicleKey).sort(), plan.vehicles.map(v => v.key).sort(), d.key);
      for (const inv of d.carInventory) {
        const vehicle = plan.vehicles.find(v => v.key === inv.vehicleKey);
        assert.equal(inv.role, "driver");
        assert.ok(inv.notes.trim() && inv.condition.trim() && inv.nickname.trim(), d.key);
        assert.ok(!nicknames.has(inv.nickname.trim().toLowerCase()), inv.nickname);
        nicknames.add(inv.nickname.trim().toLowerCase());
        for (const skill of vehicle.requiredSkills) assert.ok(characterSkill(d, skill) >= 0, d.key + "/" + skill);
      }
    }
  }
});

test("Personal watercraft assignments match the runtime skill for every frame", () => {
  const craft = CLASSIC_VEHICLE_ROSTER.filter(v => v.family === "pwc");
  assert.equal(craft.length, 3);
  assert.ok(Object.keys(WATERCRAFT_FRAMES).length);
  for (const body of Object.keys(WATERCRAFT_FRAMES)) {
    const skill = vehicleSkill({ body });
    for (const v of craft) {
      assert.deepEqual(v.requiredSkills, [skill], v.key);
      const driver = CLASSIC_DRIVERS.find(d => d.carInventory.some(i => i.vehicleKey === v.key));
      assert.ok(characterSkill(driver, skill) >= 0, driver.key);
    }
  }
});

test("Classic rookies can be created with the starting skill budget", () => {
  // Classic uses the Compendium supplement for Boat Pilot, Swimming and Trucker.
  const allowed = new Set(["compendium-2e-1990"]);
  for (const d of CLASSIC_DRIVERS_BY_TIER.rookie) {
    const choices = Object.fromEntries(d.campaign.skills.map(({ key, level }) => [key, level]));
    const { driving, gunnery, mechanic } = d;
    const { spent } = startingSkills({ ...choices, driving, gunnery, mechanic }, { allowed, ruleset: d.ruleset });
    assert.equal(spent, 30, d.key);
  }
});

test("Classic portraits have unique JPEGs and matching provenance", () => {
  const sources = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split(/\r?\n/);
  const hashes = new Set();
  for (const d of CLASSIC_DRIVERS) {
    const path = "assets/samples/classic/drivers/" + d.key + ".jpg";
    assert.equal(d.portrait, "systems/ballistic-asphalt/" + path);
    const bytes = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9);
    const hash = createHash("sha256").update(bytes).digest("hex");
    hashes.add(hash);
    const rows = sources.filter(line => line.trim().startsWith("| `" + path + "` |"));
    assert.equal(rows.length, 1, path);
    assert.equal(rows[0].split("|").at(-2).trim(), "`" + hash + "`", path);
  }
  assert.equal(hashes.size, 25);
});

test("Classic GM imports preserve campaigns, equipment, portraits and inventory without vehicle builds", async t => {
  const previous = globalThis.Actor;
  t.after(() => {
    if (previous === undefined) delete globalThis.Actor;
    else globalThis.Actor = previous;
  });
  globalThis.Actor = {
    async create(data) {
      return {
        ...structuredClone(data),
        async createEmbeddedDocuments(type, docs) {
          assert.equal(type, "Item");
          this.items = docs.map((doc, index) => ({ ...doc, id: "item-" + index }));
          return this.items;
        },
        async update(patch) {
          if ("system.wornArmor" in patch) this.system.wornArmor = patch["system.wornArmor"];
        }
      };
    }
  };
  const resolvePersonalItem = ({ preset, quantity = 1, storedIn }) => {
    assert.ok(!storedIn && Number.isInteger(quantity) && quantity > 0, preset);
    const item = structuredClone(PERSONAL_PRESETS[preset]);
    assert.ok(item, preset);
    item.system.quantity = quantity;
    return item;
  };
  for (const d of CLASSIC_DRIVERS) {
    const { actor, vehicles } = await importSampleDriver(d, { user: { isGM: true }, resolvePersonalItem });
    assert.deepEqual(vehicles, []);
    assert.equal(actor.img, d.portrait);
    const flags = actor.flags["ballistic-asphalt"];
    assert.equal(flags.sampleRuleset, "classic-2014");
    assert.deepEqual(flags.carInventory, d.carInventory);
    const { system, items } = actor;
    assert.deepEqual(system.health, { value: 3, max: 3 });
    assert.equal(fundsBalance(system.campaign), d.campaign.funds, d.key);
    assert.deepEqual(system.campaign.log, d.campaign.log);
    assert.deepEqual(system.campaign.skills, d.campaign.skills);
    assert.deepEqual(items.map(({ id, ...item }) => item), d.personalGear.map(resolvePersonalItem), d.key);
    assert.equal(system.campaign.months, 0);
    assert.deepEqual(flags.vehicleGear, d.vehicleGear ?? []);
    for (const gear of d.vehicleGear ?? []) {
      assert.ok(PERSONAL_PRESETS[gear.preset] && system.notes.includes(gear.notes), d.key);
    }
    const jacket = items.find(i => i.system.kind === "personalLifeJacket");
    if (!jacket && d.carInventory.some(i => aquaticKeys.has(i.vehicleKey))) {
      const ge = waterEncumbranceGE(system, items);
      const level = characterSkill(system, "swimming");
      assert.ok(swimStatus({ level, ge }).speed > 0, d.key);
    }
    if (jacket) {
      // Jackets import carried. Simulate putting one on before boarding.
      assert.equal(wornJacket(items, system), undefined);
      const worn = structuredClone(jacket);
      worn.system.wearMode = "worn";
      assert.equal(wornJacket([worn], system), worn);
      assert.match(system.notes, /Wear the life jacket before/);
    }
    const limit = personalCarryLimit(system);
    assert.ok(carriedGE(items, limit) <= limit, d.key);
    const armor = items.filter(item => item.system.kind === "personalArmor");
    const dp = { standard: 3, improved: 6, legacy: 0 }[d.bodyArmorType];
    assert.deepEqual(system.bodyArmor, { value: dp, max: dp });
    assert.equal(armor.length, dp ? 1 : 0, d.key);
    if (dp) {
      assert.equal(system.wornArmor, armor[0].id);
      assert.equal(armor[0].system.armorProtection, d.bodyArmorType);
      assert.equal(armor[0].system.quantity, 1);
    }
    for (const item of items) {
      if (["personalGrenade", "personalLimpetMine"].includes(item.system.kind)) {
        assert.equal(grenadeItemRefusal(item), null, d.key);
      }
    }
  }
});
