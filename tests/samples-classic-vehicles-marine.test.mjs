// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PERSONAL_PRESETS } from "../module/data/personal-equipment.mjs";
import { itemWeightLbs } from "../module/rules/weight-encumbrance.mjs";
import { CLASSIC_DRIVERS } from "../module/data/samples/classic/drivers.mjs";
import { CLASSIC_VEHICLE_ROSTER } from "../module/data/samples/classic/catalog-roster.mjs";
import { resolveClassicVehicleItem } from "../module/data/samples/classic/vehicle-items.mjs";
import { CLASSIC_VEHICLES, CLASSIC_VEHICLE_BY_KEY } from "../module/data/samples/classic/vehicles.mjs";
import { divisionForCost } from "../module/data/samples/deluxe/catalog-roster.mjs";
import { requireAllowedStockDesign } from "../module/data/stock-designs.mjs";
import { vehicleSkill, vehicleFamily } from "../module/rules/vehicles.mjs";
import { characterSkill } from "../module/rules/characters.mjs";
import { aimingBonus } from "../module/rules/equipment.mjs";
import { construction } from "../module/rules/construction.mjs";
import { filterSampleVehicles, importSampleVehicle } from "../module/services/sample-library.mjs";
import { afloat } from "../module/rules/amphibious.mjs";
import { boatEndTurn } from "../module/services/boats.mjs";
import { hoverStateOf } from "../module/services/hovercraft.mjs";
import { designFor } from "../module/services/gameplay.mjs";
import { resetGameplay, driver, vehicle, command, phases, token, scene } from "./support/gameplay-fixture.mjs";

const families = { boat: "boat", pwc: "watercraft", amphibian: "car", hovercraft: "hovercraft" };
const marine = CLASSIC_VEHICLES.filter(v => Object.hasOwn(families, v.family));
const allowed = new Set(["classic-2014", "compendium-2e-1990"]);

test("Classic catalog resolves every assigned vehicle in all eleven divisions", () => {
  assert.equal(Object.keys(CLASSIC_VEHICLE_BY_KEY).length, 56);
  assert.deepEqual(CLASSIC_VEHICLES.map(v => v.key), CLASSIC_VEHICLE_ROSTER.map(v => v.key));
  assert.equal(new Set(CLASSIC_VEHICLES.map(v => v.division)).size, 11);
  assert.equal(marine.length, 15);
  for (const plan of CLASSIC_VEHICLE_ROSTER) {
    const v = CLASSIC_VEHICLE_BY_KEY[plan.key];
    for (const field of ["key", "name", "family", "role", "division", "ruleset"]) {
      assert.equal(v[field], plan[field], plan.key + " " + field);
    }
    assert.ok(filterSampleVehicles(CLASSIC_VEHICLES, plan).includes(v), v.key);
    const owner = CLASSIC_DRIVERS.find(d => d.carInventory.some(i => i.vehicleKey === v.key));
    for (const skill of plan.requiredSkills) assert.ok(characterSkill(owner, skill) >= 0, v.key + " " + skill);
  }
});

test("Classic marine designs import with occupants and initialize at brochure specifications", async t => {
  const originals = { Actor: globalThis.Actor, JournalEntry: globalThis.JournalEntry };
  t.after(() => {
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  for (const v of marine) {
    resetGameplay({ ruleset: "classic-2014" });
    canvas.scene = scene;
    const get = game.settings.get;
    game.settings.get = (scope, key) => key.startsWith("publication-")
      ? allowed.has(key.slice("publication-".length)) : get(scope, key);
    globalThis.Actor = { async create(data) {
      const actor = vehicle(data.name, { id: "unassigned" });
      Object.assign(actor.system, data.system);
      actor.img = data.img;
      actor.items.splice(0);
      game.actors.push(actor);
      return actor;
    } };
    globalThis.JournalEntry = { async create(data) { return data; } };
    const plan = CLASSIC_VEHICLE_ROSTER.find(p => p.key === v.key);
    assert.equal(vehicleFamily(v.design.body), families[v.family], v.key);
    assert.ok(plan.requiredSkills.includes(vehicleSkill(v.design)), v.key);
    assert.ok(Object.isFrozen(v.design) && Object.isFrozen(v.marketing.highlights));
    requireAllowedStockDesign(v, allowed, { ruleset: v.ruleset });
    const items = v.items.map(resolveClassicVehicleItem);
    assert.equal(items.some(i => i.system.kind === "amphibiousMod"), v.family === "amphibian", v.key);
    assert.equal(v.crew, 1);
    const roles = ["driver", ...Array(v.gunners).fill("gunner"), ...Array(v.passengers).fill("passenger")];
    const crew = roles.map(role => {
      const person = driver(role);
      // Use qualified, unmodified pilots when checking published handling classes.
      if (role === "driver") person.system.campaign = {
        skills: plan.requiredSkills.map(key => ({ key, level: 0 }))
      };
      game.actors.push(person);
      return { role, actorId: person.id };
    });
    const stats = construction({ ...v.design, ruleset: v.ruleset, armor: v.armor, metal: v.metal,
      crew: v.crew + v.gunners, passengers: v.passengers, gunners: v.gunners, items });
    assert.ok(stats.valid, v.key + " " + stats.errors.join(", "));
    assert.equal(divisionForCost(stats.cost), v.division, v.key);
    const { actor, journal } = await importSampleVehicle(v, {
      user: { isGM: true }, items, stats, crew, manufacturerName: v.name.split(" ")[0], createBrochure: true
    });
    assert.equal(actor.img, v.image);
    await command("build", actor);
    assert.equal(actor.system.initialized, true, v.key);
    if (["cv-ebb", "cv-firn", "cv-surge"].includes(v.key)) {
      const weapon = actor.items.find(i => i.type === "weapon");
      assert.ok(weapon, v.key);
      const seats = actor.system.crew;
      const personId = seats.find(member => member.role === "driver").actorId;
      assert.equal(aimingBonus({ items: actor.items, crew: seats, personId, weapon }), 2, v.key);
    }
    if (v.family === "hovercraft") {
      const [fans, endDP, sideDP = endDP] = {
        "cv-skim": [2, 24], "cv-shoe": [3, 36], "cv-firn": [2, 30],
        "cv-flake": [3, 35, 28], "cv-surge": [4, 30]
      }[v.key];
      const hover = hoverStateOf(actor);
      assert.equal(hover.thrustFansAlive, fans, v.key);
      assert.ok(hover.liftFanAlive && !hover.plenumCollapsed, v.key);
      assert.equal(actor.system.power.value, 200, v.key);
      assert.equal(Object.keys(hover.skirts).length, v.key === "cv-flake" ? 6 : 4);
      for (const [face, pool] of Object.entries(hover.skirts)) {
        const dp = ["front", "rear"].includes(face) ? endDP : sideDP;
        assert.deepEqual(pool, { value: dp, max: dp }, v.key + " " + face);
      }
    }
    const actual = designFor(actor);
    assert.ok(actual.valid, v.key + " " + actual.errors.join(", "));
    for (const field of ["cost", "weight", "acceleration", "topSpeed", "handlingClass"]) {
      assert.equal(actual[field], stats[field], v.key + " " + field);
    }
    if (v.family === "amphibian") {
      const [road, water, hc] = v.key === "cv-weir" ? [110, 72.5, 2] : [127.5, 85, 4];
      token(actor, 100, 100, 0);
      await command("start");
      await command("changeHull", actor);
      await phases(4);
      assert.equal(afloat(actor.system), false);
      await phases(1);
      assert.equal(afloat(actor.system), true);
      assert.deepEqual([actor.system.topSpeed, actor.system.handlingClass], [water, 1]);
      await command("changeHull", actor);
      await phases(5);
      assert.equal(afloat(actor.system), false);
      assert.deepEqual([actor.system.topSpeed, actor.system.handlingClass], [road, hc]);
    }
    if (v.key === "cv-skeg") {
      for (const [speed, top, hc] of [[35, 142.5, 3], [32.5, 122.5, 2]]) {
        const update = { "system.speed": speed };
        await boatEndTurn(actor, { ruleset: v.ruleset }, update, { designFor });
        assert.equal(update["system.topSpeed"], top);
        assert.equal(update["system.handlingClass"], hc);
        await actor.update(update);
      }
    }
    const html = journal.pages[0].text.content;
    for (const value of [v.image, v.name, v.marketing.modelYear, "$" + stats.cost.toLocaleString("en-US")]) {
      assert.ok(html.includes(value), v.key + " " + value);
    }
    if (v.key === "cv-oar") {
      assert.ok(html.includes("Weight / jet drive limit:</strong> 23,150 / 28,000 lb"));
      assert.ok(html.includes("Hull limit:</strong> 40,000 lb"));
    }
    assert.doesNotMatch(html, /\b(?:NaN|undefined)\b/);
  }
});

test("Classic marine illustrations have distinct hashes and matching credits", () => {
  const sources = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split(/\r?\n/);
  const hashes = new Set();
  for (const v of marine) {
    const path = "assets/samples/classic/vehicles/" + v.key + ".jpg";
    assert.equal(v.image, "systems/ballistic-asphalt/" + path);
    const bytes = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const rows = sources.filter(line => line.includes(path));
    assert.equal(rows.length, 1, path);
    assert.equal(rows[0].split("|").at(-2).trim(), "`" + hash + "`", path);
    hashes.add(hash);
  }
  assert.equal(hashes.size, marine.length);
});

test("Sounding boats meet their advertised payloads and reject one additional pound", () => {
  for (const [key, payload, spaces, limit, speed] of [
    ["cv-plover", 1380, 9, 7000, 62.5],
    ["cv-gimbal", 3950, 9, 15000, 60],
    ["cv-oar", 4850, 12, 28000, 100]
  ]) {
    const v = CLASSIC_VEHICLE_BY_KEY[key];
    for (const extra of [0, 1]) {
      const freight = { type: "component", name: "Test equipment",
        system: { location: "cargo", weight: payload + extra, spaces, quantity: 1 } };
      const stats = construction({ ...v.design, ruleset: v.ruleset, armor: v.armor,
        crew: v.crew + v.gunners, gunners: v.gunners, passengers: v.passengers,
        items: [...v.items.map(resolveClassicVehicleItem), freight] });
      assert.equal(stats.weight, limit + extra, key);
      assert.equal(stats.valid, extra === 0, key + " " + stats.errors.join(", "));
      if (!extra) assert.equal(stats.topSpeed, speed, key);
      else if (v.design.jetDrive) {
        // The power-to-weight requirement binds before the hull limit.
        assert.equal(stats.maxLoad, 40000);
        assert.equal(stats.topSpeed, 0);
        assert.equal(stats.acceleration, 0);
        assert.ok(stats.errors.some(message => message.includes("jet drive")));
      } else assert.ok(stats.errors.includes("Maximum boat load exceeded."), key);
    }
  }
});

test("Loaded tenders slow down for the final 500 lb and reject excess freight", () => {
  for (const [key, payload, spaces] of [["cv-shoe", 1985, 7], ["cv-flake", 5275, 14]]) {
    const v = CLASSIC_VEHICLE_BY_KEY[key];
    for (const offset of [-500, -499, 0, 1]) {
      const freight = { type: "component", name: "Crates",
        system: { location: "cargo", weight: payload + offset, spaces, quantity: 1 } };
      const stats = construction({ ...v.design, ruleset: v.ruleset, armor: v.armor,
        crew: v.crew, items: [...v.items.map(resolveClassicVehicleItem), freight] });
      assert.equal(stats.weight - stats.maxLoad, offset, key);
      assert.equal(stats.cargoUsed, stats.cargoSpaces, key);
      assert.equal(stats.valid, offset <= 0, key + " " + stats.errors.join(", "));
      if (stats.valid) assert.equal(stats.acceleration, offset === -500 ? 5 : 2.5, key);
    }
  }
});

test("Single-rider craft leave room for controls and the assigned riders' gear", () => {
  // Personal gear is separate from the published vehicle weight. Awl also carries
  // the rescue kit. Skeg's owner stores his kit on Oar instead.
  for (const [key, gear, loaded, stockSpeed, loadedSpeed, acceleration] of [
    ["cv-teal", 15.5, 348.5, 77.5, 77.5, 10],
    ["cv-awl", 36, 854, 90, 87.5, 10],
    ["cv-skeg", 11, 898, 122.5, 122.5, 20]
  ]) {
    const v = CLASSIC_VEHICLE_BY_KEY[key];
    assert.equal(v.passengers + v.gunners, 0);
    const stats = construction({ ...v.design, ruleset: v.ruleset, armor: v.armor,
      crew: 1, items: v.items.map(resolveClassicVehicleItem) });
    assert.ok(stats.spaces - stats.usedSpaces >= 2, key);
    const owner = CLASSIC_DRIVERS.find(d => d.carInventory.some(i => i.vehicleKey === key));
    const equipment = [...owner.personalGear];
    if (key === "cv-awl") equipment.push(owner.vehicleGear.find(i => i.preset === "portableMedikit"));
    const carried = equipment.reduce((sum, { preset, quantity = 1 }) =>
      sum + itemWeightLbs({ system: { ...PERSONAL_PRESETS[preset].system, quantity } }), 0);
    assert.equal(carried, gear, key);
    assert.equal(stats.weight + carried, loaded, key);
    assert.ok(loaded <= stats.maxLoad, key);
    assert.equal(stats.topSpeed, stockSpeed, key);
    const baggage = { type: "component", name: "Rider equipment",
      system: { location: "cargo", weight: carried, spaces: 0, quantity: 1 } };
    const underway = construction({ ...v.design, ruleset: v.ruleset, armor: v.armor,
      crew: 1, items: [...v.items.map(resolveClassicVehicleItem), baggage] });
    assert.ok(underway.valid, key + " " + underway.errors.join(", "));
    assert.equal(underway.weight, Math.ceil(loaded), key);
    assert.equal(underway.topSpeed, loadedSpeed, key);
    assert.equal(underway.acceleration, acceleration, key);
  }
});
