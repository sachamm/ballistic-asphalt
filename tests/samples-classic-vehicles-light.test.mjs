// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { CLASSIC_VEHICLE_ROSTER } from "../module/data/samples/classic/catalog-roster.mjs";
import { CLASSIC_DRIVERS } from "../module/data/samples/classic/drivers.mjs";
import { CLASSIC_LIGHT_VEHICLES as fleet, CLASSIC_LIGHT_VEHICLE_BY_KEY as byKey } from "../module/data/samples/classic/vehicles-light.mjs";
import { resolveClassicVehicleItem as resolveItem } from "../module/data/samples/classic/vehicle-items.mjs";
import { divisionForCost } from "../module/data/samples/deluxe/catalog-roster.mjs";
import { requireAllowedStockDesign } from "../module/data/stock-designs.mjs";
import { PUBLICATIONS } from "../module/rules/publications.mjs";
import { aimingBonus, planAimingAssignment } from "../module/rules/equipment.mjs";
import { barredPassenger } from "../module/rules/substitute-driver.mjs";
import { construction } from "../module/rules/construction.mjs";
import { isGasEngine } from "../module/rules/gasoline.mjs";
import { vehicleSkill, isRacingBody, vehicleFamily } from "../module/rules/vehicles.mjs";
import { characterSkill } from "../module/rules/characters.mjs";
import { buildVehicleActorData, filterSampleVehicles, importSampleVehicle } from "../module/services/sample-library.mjs";

const families = new Set(["subcompact", "compact", "sedan", "car5", "van", "pickup", "camper",
  "luxury", "racing", "cycle", "trike"]);
const plans = CLASSIC_VEHICLE_ROSTER.filter(v => families.has(v.family));

test("Classic light fleet fulfills the 26 assigned road, racing and cycle designs", () => {
  assert.equal(plans.length, 26);
  assert.deepEqual(fleet.map(v => v.key), plans.map(p => p.key));
  for (const plan of plans) {
    const v = byKey[plan.key];
    assert.ok(Object.isFrozen(v.design) && Object.isFrozen(v.marketing.highlights), v.key);
    for (const field of ["key", "name", "family", "role", "division", "ruleset"]) {
      assert.equal(v[field], plan[field], v.key + " " + field);
    }
    assert.equal(v.manufacturer, v.name.split(" ")[0].toLowerCase());
    const { body, plant } = v.design;
    if (v.family === "car5") assert.equal(plant, "car5", v.key);
    else if (v.family === "racing") assert.ok(isRacingBody(body), v.key);
    else if (["cycle", "trike"].includes(v.family)) assert.equal(vehicleFamily(body), v.family);
    else assert.equal(body, v.family, v.key);
    const driver = CLASSIC_DRIVERS.find(d => d.carInventory.some(i => i.vehicleKey === v.key));
    assert.ok(characterSkill(driver, vehicleSkill(v.design)) >= 0, v.key);
    if (["cv-wick", "cv-haze"].includes(v.key)) assert.ok(isGasEngine(plant), v.key);
    if (["cv-umbra", "cv-inlay"].includes(v.key)) {
      assert.ok(Object.values(v.metal ?? {}).some(points => points > 0), v.key);
    }
  }
  for (const family of families) {
    assert.deepEqual(filterSampleVehicles(fleet, { family, ruleset: "classic-2014" }),
      fleet.filter(v => v.family === family));
  }
  assert.deepEqual(filterSampleVehicles(fleet, { ruleset: "deluxe-1985" }), []);
});

function faces(map, field) {
  return Object.fromEntries(Object.entries(map).map(([face, value]) => [face, value[field]]));
}

function evaluate(v, system, items) {
  return construction({
    ...system.design, ruleset: v.ruleset, items,
    armor: faces(system.armor, "max"), metal: faces(system.armor, "metalMax"),
    sidecarArmor: faces(system.sidecarArmor, "max"), sidecarMetal: faces(system.sidecarArmor, "metalMax"),
    bedBoxArmor: faces(system.bedBoxArmor, "max"), bedBoxMetal: faces(system.bedBoxArmor, "metalMax"),
    crew: v.crew + v.gunners, gunners: v.gunners, passengers: v.passengers
  });
}

test("Classic light designs need only Classic, Compendium and the Catalogs", () => {
  const allowed = new Set(["classic-2014", "compendium-2e-1990",
    ...Object.keys(PUBLICATIONS).filter(id => id.startsWith("catalog-"))]);
  for (const v of fleet) {
    assert.doesNotThrow(() => requireAllowedStockDesign(v, allowed, { ruleset: v.ruleset }), v.key);
  }
});

test("Advertised freight and towing limits include propulsion constraints", () => {
  for (const [key, limit, towing] of [
    ["cv-spool", 15, false], ["cv-scree", 589, false],
    ["cv-mantle", 1359, true], ["cv-cleat", 3645, true]
  ]) {
    const v = byKey[key];
    assert.ok(v.marketing.highlights.some(line => line.includes(limit.toLocaleString("en-US") + " lb")), key);
    for (const weight of [limit, limit + 1]) {
      const items = v.items.map(resolveItem);
      const { system } = buildVehicleActorData(v, { items });
      if (towing) system.design.towedWeight = weight;
      else items.push({ type: "component", system: { kind: "equipment", weight, cost: 0, spaces: 0 } });
      const stats = evaluate(v, system, items);
      assert.equal(stats.valid, weight === limit, key + " at " + weight);
      if (weight === limit) assert.ok(stats.acceleration > 0, key);
    }
  }
});

test("Pace car and field brochures identify the crew who can use the equipment", () => {
  const pace = byKey["cv-metronome"];
  const crew = [{ actorId: "pilot", role: "driver" }, { actorId: "observer", role: "passenger" }];
  assert.equal(barredPassenger({ crew }, "observer"), true);
  assert.equal(barredPassenger({ crew }, "pilot"), false);
  assert.match(pace.marketing.brochureCopy, /night inspection.*driver sweeps the apron with the searchlight/);
  for (const key of ["cv-scree", "cv-gorge"]) {
    const items = byKey[key].items.map(resolveItem);
    // Foundry adds the working plant component when the vehicle is initialized.
    items.push({ type: "component", system: { kind: "plant", durability: { value: 1 } } });
    const crew = [{ actorId: "pilot", role: "driver" }, { actorId: "second", role: "gunner" }];
    const weapon = items.find(i => i.type === "weapon" && i.system.mount === "turret");
    assert.ok(weapon, key);
    assert.equal(aimingBonus({ items, crew, weapon, personId: "pilot" }), 2, key);
    assert.equal(aimingBonus({ items, crew, weapon, personId: "second" }), 0, key);
    const aid = items.find(item => item.system.aimingPosition === "driver");
    aid.id = "targeting";
    const { update } = planAimingAssignment(items, crew, { itemId: aid.id, person: "second" });
    for (const [path, value] of Object.entries(update)) aid.system[path.slice("system.".length)] = value;
    assert.equal(aimingBonus({ items, crew, weapon, personId: "second" }), 2, key);
    assert.equal(aimingBonus({ items, crew, weapon, personId: "pilot" }), 0, key);
    const dispenser = items.find(item => item.system.mount === "rear");
    assert.ok(dispenser, key);
    assert.equal(aimingBonus({ items, crew, weapon: dispenser, personId: "second" }), 0, key);
  }
});

test("Classic light designs rebuild at the advertised division with independent equipment", () => {
  assert.throws(() => resolveItem({ preset: "unknownSamplePart" }), /Unknown Classic/);
  for (const v of fleet) {
    const items = v.items.map(resolveItem);
    assert.equal(v.crew, 1, v.key);
    for (const count of [v.gunners, v.passengers]) assert.ok(Number.isInteger(count) && count >= 0, v.key);
    items.forEach((item, i) => assert.notEqual(item.system, resolveItem(v.items[i]).system));
    const { system } = buildVehicleActorData(v, { items });
    const stats = evaluate(v, system, items);
    assert.ok(stats.valid, v.key + " " + stats.errors.join(", "));
    if (v.key === "cv-scree") assert.equal(stats.cost, 46740);
    assert.equal(divisionForCost(stats.cost), v.division, v.key + " $" + stats.cost);
    assert.ok(stats.weight <= stats.maxLoad && stats.acceleration > 0 && stats.topSpeed > 0, v.key);
    if (isGasEngine(system.design.plant)) {
      assert.ok(items.some(i => i.system.kind === "fuelTank" && i.system.gas.fuel > 0), v.key);
    }
  }
});

test("GM imports preserve installed parts, art and priced Classic brochures", async t => {
  const originals = { Actor: globalThis.Actor, JournalEntry: globalThis.JournalEntry };
  t.after(() => {
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  globalThis.Actor = {
    async create(data) {
      return {
        ...structuredClone(data), items: [],
        async createEmbeddedDocuments(kind, docs) {
          assert.equal(kind, "Item");
          this.items = structuredClone(docs);
          return this.items;
        }
      };
    }
  };
  globalThis.JournalEntry = { async create(data) { return structuredClone(data); } };
  const taglines = new Set();
  for (const v of fleet) {
    const items = v.items.map(resolveItem);
    const stats = evaluate(v, buildVehicleActorData(v, { items }).system, items);
    const manufacturerName = v.name.split(" ")[0];
    const crew = [
      { actorId: "pilot", role: "driver" },
      ...Array.from({ length: v.gunners }, (_, i) => ({ actorId: "gunner-" + i, role: "gunner" })),
      ...Array.from({ length: v.passengers }, (_, i) => ({ actorId: "rider-" + i, role: "passenger" }))
    ];
    const { actor, journal } = await importSampleVehicle(v, {
      user: { isGM: true }, items, stats, crew, manufacturerName, createBrochure: true
    });
    assert.deepEqual(actor.items, items, v.key);
    assert.equal(actor.img, v.image);
    assert.equal(actor.flags["ballistic-asphalt"].sampleRuleset, "classic-2014");
    assert.deepEqual(actor.system.crew, crew, v.key);
    const count = role => actor.system.crew.filter(member => member.role === role).length;
    const loaded = evaluate({
      ruleset: v.ruleset, crew: count("driver"), gunners: count("gunner"), passengers: count("passenger")
    }, actor.system, actor.items);
    assert.ok(loaded.valid, v.key);
    for (const field of ["cost", "weight", "usedSpaces", "acceleration", "topSpeed", "handlingClass"]) {
      assert.equal(loaded[field], stats[field], v.key + " " + field);
    }
    assert.equal(actor.system.topSpeed, stats.topSpeed);
    assert.equal(actor.system.handlingClass, stats.handlingClass);
    const m = v.marketing;
    assert.equal(String(m.modelYear), "2034");
    assert.ok(m.headline.trim() && m.tagline.trim() && m.brochureCopy.trim() && m.highlights.length, v.key);
    taglines.add(m.tagline.trim().toLowerCase());
    assert.ok(actor.system.notes.includes(m.brochureCopy));
    const html = journal.pages[0].text.content;
    for (const value of [v.name, v.image, "$" + stats.cost.toLocaleString("en-US"), "2034"]) {
      assert.ok(html.includes(value), v.key + " " + value);
    }
    assert.doesNotMatch(html, /\b(?:NaN|undefined)\b/);
  }
  assert.equal(taglines.size, fleet.length);
});

test("Classic light brochure art is unique and credited with the shipped digest", () => {
  const sources = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split(/\r?\n/);
  const hashes = new Set();
  for (const v of fleet) {
    const path = "assets/samples/classic/vehicles/" + v.key + ".jpg";
    assert.equal(v.image, "systems/ballistic-asphalt/" + path);
    const bytes = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9);
    const hash = createHash("sha256").update(bytes).digest("hex");
    hashes.add(hash);
    const rows = sources.filter(line => line.includes(path));
    assert.equal(rows.length, 1, path);
    assert.equal(rows[0].split("|").at(-2).trim(), "`" + hash + "`", path);
  }
  assert.equal(hashes.size, fleet.length);
});
