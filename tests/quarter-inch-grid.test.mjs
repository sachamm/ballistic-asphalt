// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  DEFAULT_SCENE_GRID_APPEARANCE,
  QUARTER_INCH_FRAGMENT_SHADER,
  QUARTER_INCH_GRID_STYLE,
  applyDefaultSceneGrid,
  registerQuarterInchGridStyle
} from "../module/services/quarter-inch-grid.mjs";

test("system.json declares Car Wars 1-inch = 15 ft square grid defaults", () => {
  const manifest = JSON.parse(readFileSync(new URL("../system.json", import.meta.url), "utf8"));
  assert.deepEqual(manifest.grid, {type: 1, distance: 15, units: "ft"});
});

test("registerQuarterInchGridStyle installs a GridShader subclass rendering 1-inch major and 1/4-inch minor lines", () => {
  class FakeGridShader {}
  const gridStyles = {};
  const ShaderClass = registerQuarterInchGridStyle({BaseGridShader: FakeGridShader, gridStyles});
  assert.equal(typeof ShaderClass, "function");
  assert.equal(Object.getPrototypeOf(ShaderClass), FakeGridShader);
  assert.equal(ShaderClass._fragmentShader, QUARTER_INCH_FRAGMENT_SHADER);
  assert.deepEqual(gridStyles[QUARTER_INCH_GRID_STYLE], {
    label: "BA.GridStyle.QuarterInch",
    shaderClass: ShaderClass,
    shaderOptions: {style: 0}
  });
  assert.match(QUARTER_INCH_FRAGMENT_SHADER, /TYPE_IS_SQUARE/);
  assert.match(QUARTER_INCH_FRAGMENT_SHADER, /vGridCoord \* 4\.0/);
  assert.match(QUARTER_INCH_FRAGMENT_SHADER, /\* 0\.25/);
  assert.match(QUARTER_INCH_FRAGMENT_SHADER, /minorFade/);
  assert.match(QUARTER_INCH_FRAGMENT_SHADER, /max\(major, minor\)/);
  assert.equal(registerQuarterInchGridStyle({BaseGridShader: null, gridStyles: null}), null);
});

test("applyDefaultSceneGrid fills omitted square-grid appearance fields without overriding explicit choices", () => {
  let updated = null;
  const scene = {grid: {type: 1}, updateSource: patch => { updated = patch; }};
  const patch = applyDefaultSceneGrid(scene, {});
  assert.deepEqual(patch, DEFAULT_SCENE_GRID_APPEARANCE);
  assert.deepEqual(updated, {grid: DEFAULT_SCENE_GRID_APPEARANCE});

  // Explicit GM overrides survive untouched.
  updated = null;
  const partial = applyDefaultSceneGrid(scene, {grid: {style: "dashedLines", color: "#ff0000"}});
  assert.deepEqual(partial, {alpha: DEFAULT_SCENE_GRID_APPEARANCE.alpha, thickness: DEFAULT_SCENE_GRID_APPEARANCE.thickness});
  assert.deepEqual(updated, {grid: partial});

  // All fields explicitly provided -> no write.
  updated = null;
  assert.equal(applyDefaultSceneGrid(scene, {grid: {...DEFAULT_SCENE_GRID_APPEARANCE}}), null);
  assert.equal(updated, null);

  // Hex or gridless scenes are left alone.
  updated = null;
  assert.equal(applyDefaultSceneGrid({grid: {type: 0}, updateSource: () => { updated = true; }}, {grid: {type: 0}}), null);
  assert.equal(updated, null);
});
