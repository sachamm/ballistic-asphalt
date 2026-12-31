// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {registerQuarterInchMovement} from "../module/services/quarter-inch-movement.mjs";

function fixture(size, overrides = {}) {
  const grid = {size, distance: 15, style: "quarterInch", isSquare: true, ...overrides};
  const moves = [], keys = {};
  const tokens = {controlled: [{}], moveMany: move => moves.push(move)};
  globalThis.canvas = {grid, tokens, activeLayer: tokens, ready: true, controls: {ruler: {active: false}}};
  globalThis.foundry = {nue: {Tour: {tourInProgress: false}}};
  globalThis.CONST = {KEYBINDING_PRECEDENCE: {PRIORITY: 0}};
  const config = {
    Token: {
      documentClass: class {
        parent = {grid};
        _source = {x: 0, y: 0};
        getSnappedPosition() { return {x: 100, y: 200, elevation: 15}; }
      },
      objectClass: class {
        scene = {grid};
        document = new config.Token.documentClass();
        _getShiftedPosition(dx, dy, dz = 0) {
          const {x, y} = this.document.getSnappedPosition(this.document._source);
          return {x: Math.round(x + dx * size), y: Math.round(y + dy * size), elevation: dz * 15};
        }
      }
    },
    Canvas: {rulerClass: class { static getSnappedPoint() { return {x: 1, y: 2}; } }}
  };
  registerQuarterInchMovement("ballistic-asphalt", config, {
    register(id, action, spec) { keys[spec.editable[0].key] = spec.onDown; }
  });
  return {token: new config.Token.objectClass(), ruler: config.Canvas.rulerClass, keys, moves, grid};
}

for (const size of [100, 50]) {
  test(`drag and ruler preserve exact quarter vertices at ${size} px`, () => {
    const {token, ruler, grid} = fixture(size);
    const step = size / 4;
    const point = {x: step * 2.5, y: step / 2 - 0.01};
    const end = ruler.getSnappedPoint(point);
    assert.deepEqual(end, {x: 3 * step, y: 0});
    const start = ruler.getSnappedPoint({x: 2 * step, y: 1});
    assert.equal((end.x - start.x) / size * grid.distance, 3.75);
    for (const width of [0.25, 0.5, 1]) {
      assert.deepEqual(token.document.getSnappedPosition({...point, width}), {...end, elevation: 15});
    }
  });

  test(`keyboard steps round only at storage and reverse without drift at ${size} px`, () => {
    const {token, keys, moves} = fixture(size);
    for (const direction of [1, -1]) {
      for (let n = 1; n <= 4; n++) {
        const target = token._getShiftedPosition(direction, -direction, 1);
        const x = (direction === 1 ? n : 4 - n) * size / 4;
        assert.deepEqual(target, {x: Math.round(x), y: Math.round(-x || 0), elevation: 15});
        token.document._source = target;
      }
    }
    assert.equal(keys.ArrowRight({}), true);
    assert.deepEqual(moves, [{dx: 1, dy: 0}]);
    canvas.tokens.controlled = [];
    assert.equal(keys.ArrowLeft({}), false);
    assert.equal(moves.length, 1);
  });
}

test("other square styles and hex scenes retain native movement, ruler and pan", () => {
  for (const overrides of [{style: "solidLines"}, {isSquare: false}]) {
    const {token, ruler, keys} = fixture(50, overrides);
    assert.deepEqual(token.document.getSnappedPosition(), {x: 100, y: 200, elevation: 15});
    assert.deepEqual(token._getShiftedPosition(1, 0), {x: 150, y: 200, elevation: 0});
    assert.deepEqual(ruler.getSnappedPoint({x: 30, y: 20}), {x: 1, y: 2});
    assert.equal(keys.ArrowUp({}), false);
  }
});
