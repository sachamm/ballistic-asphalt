// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {DELUXE_LIGHT_VEHICLES} from "../module/data/samples/deluxe/vehicles-light.mjs";
import {DELUXE_HEAVY_VEHICLES} from "../module/data/samples/deluxe/vehicles-heavy.mjs";
import {DELUXE_DRIVERS} from "../module/data/samples/deluxe/drivers.mjs";
import {CLASSIC_VEHICLES} from "../module/data/samples/classic/vehicles.mjs";
import {CLASSIC_DRIVERS} from "../module/data/samples/classic/drivers.mjs";
import {counterSize} from "../module/rules/vehicles.mjs";
import {pedestrianSize} from "../module/rules/pedestrians.mjs";
import {buildDriverActorData, buildVehicleActorData} from "../module/services/sample-library.mjs";

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngSize(buf, rel) {
  assert(buf.length > 24 && buf.subarray(0, 8).equals(PNG_SIG), `${rel}: invalid PNG signature`);
  assert.equal(buf.toString("ascii", 12, 16), "IHDR", `${rel}: missing IHDR chunk`);
  return {width: buf.readUInt32BE(16), height: buf.readUInt32BE(20)};
}

test("all 105 sample vehicles and 50 sample drivers have verified aspect-locked PNG tokens and SOURCES.md rows", () => {
  const ledger = readFileSync(new URL("../assets/SOURCES.md", import.meta.url), "utf8").split(/\r?\n/);
  const seenHashes = new Set();

  const vehicleGroups = [
    ["deluxe", [...DELUXE_LIGHT_VEHICLES, ...DELUXE_HEAVY_VEHICLES]],
    ["classic", CLASSIC_VEHICLES]
  ];
  let vehicleCount = 0;
  for (const [edition, list] of vehicleGroups) {
    for (const sample of list) {
      vehicleCount += 1;
      const rel = `assets/samples/${edition}/tokens/vehicles/${sample.key}.png`;
      assert.equal(sample.tokenImage, `systems/ballistic-asphalt/${rel}`, sample.key);
      const buf = readFileSync(new URL(`../${rel}`, import.meta.url));
      const {width, height} = readPngSize(buf, rel);
      const sz = counterSize(sample.design.body);
      const expectedRatio = sz.width / sz.height;
      const actualRatio = width / height;
      const relError = Math.abs(actualRatio - expectedRatio) / expectedRatio;
      assert(relError <= 0.015, `${sample.key}: PNG ratio ${actualRatio.toFixed(4)} differs from counterSize ${expectedRatio.toFixed(4)} (${(relError * 100).toFixed(2)}%)`);

      const actorData = buildVehicleActorData(sample);
      assert.equal(actorData.prototypeToken.texture.src, sample.tokenImage, sample.key);
      assert.equal(actorData.prototypeToken.texture.fit, "contain", sample.key);
      assert.equal(actorData.prototypeToken.width, sz.width, sample.key);
      assert.equal(actorData.prototypeToken.height, sz.height, sample.key);

      const hash = createHash("sha256").update(buf).digest("hex");
      assert(!seenHashes.has(hash), `${rel}: duplicate token hash`);
      seenHashes.add(hash);
      const rows = ledger.filter(line => line.trim().startsWith(`| \`${rel}\` |`));
      assert.equal(rows.length, 1, `${rel}: expected exactly 1 SOURCES.md row`);
      assert(rows[0].includes(hash) && rows[0].includes("GPL-3.0-only"), `${rel}: invalid SOURCES.md row`);
    }
  }
  assert.equal(vehicleCount, 105);

  const driverGroups = [
    ["deluxe", DELUXE_DRIVERS],
    ["classic", CLASSIC_DRIVERS]
  ];
  const pedSize = pedestrianSize();
  let driverCount = 0;
  for (const [edition, list] of driverGroups) {
    for (const sample of list) {
      driverCount += 1;
      const rel = `assets/samples/${edition}/tokens/drivers/${sample.key}.png`;
      assert.equal(sample.tokenImage, `systems/ballistic-asphalt/${rel}`, sample.key);
      const buf = readFileSync(new URL(`../${rel}`, import.meta.url));
      const {width, height} = readPngSize(buf, rel);
      assert.equal(width, 256, sample.key);
      assert.equal(height, 256, sample.key);

      const actorData = buildDriverActorData(sample);
      assert.equal(actorData.prototypeToken.texture.src, sample.tokenImage, sample.key);
      assert.equal(actorData.prototypeToken.texture.fit, "contain", sample.key);
      assert.equal(actorData.prototypeToken.width, pedSize.width, sample.key);
      assert.equal(actorData.prototypeToken.height, pedSize.height, sample.key);

      const hash = createHash("sha256").update(buf).digest("hex");
      assert(!seenHashes.has(hash), `${rel}: duplicate token hash`);
      seenHashes.add(hash);
      const rows = ledger.filter(line => line.trim().startsWith(`| \`${rel}\` |`));
      assert.equal(rows.length, 1, `${rel}: expected exactly 1 SOURCES.md row`);
      assert(rows[0].includes(hash) && rows[0].includes("GPL-3.0-only"), `${rel}: invalid SOURCES.md row`);
    }
  }
  assert.equal(driverCount, 50);
});
