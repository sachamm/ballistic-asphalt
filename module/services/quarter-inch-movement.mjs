// SPDX-License-Identifier: GPL-3.0-only
import {QUARTER_INCH_GRID_STYLE} from "./quarter-inch-grid.mjs";

const tacticalTokenClasses = new WeakSet();
export const isSupportedTokenClass = (ctor, Token) => Boolean(Token && (ctor === Token ||
  (tacticalTokenClasses.has(ctor) && Object.getPrototypeOf(ctor) === Token)));

function tactical(grid) {
  return grid?.isSquare && grid.style === QUARTER_INCH_GRID_STYLE;
}

// Keep the exact vertex for rulers and TokenDocument path measurement. Foundry
// rounds only the stored position (e.g. 12.5 -> 13 on a 50 px grid).
function vertex(grid, x, y) {
  const step = grid.size / 4;
  return {x: Math.round(x / step) * step, y: Math.round(y / step) * step};
}

export function registerQuarterInchMovement(systemId, config = CONFIG, bindings = game.keybindings) {
  if (!config.Token?.documentClass || !config.Token.objectClass || !config.Canvas?.rulerClass) return;

  config.Token.documentClass = class TacticalTokenDocument extends config.Token.documentClass {
    getSnappedPosition(data = {}) {
      const position = super.getSnappedPosition(data);
      const grid = this.parent?.grid;
      if (!tactical(grid)) return position;
      return {...position, ...vertex(grid, data.x ?? this.x, data.y ?? this.y)};
    }
  };

  config.Token.objectClass = class TacticalToken extends config.Token.objectClass {
    _getShiftedPosition(dx, dy, dz) {
      const target = super._getShiftedPosition(dx, dy, dz);
      const grid = this.scene.grid;
      if (!tactical(grid) || (!dx && !dy)) return target;

      // Foundry handles elevation and whether an off-grid token first moves
      // onto the nearest line. Shorten each full-cell move to one subdivision.
      const {x, y} = this.document._source;
      const origin = vertex(grid, x, y);
      for (const axis of ["x", "y"]) {
        const cells = Math.round((target[axis] - origin[axis]) / grid.size);
        target[axis] = Math.round(origin[axis] + cells * grid.size / 4);
      }
      return target;
    }
  };

  tacticalTokenClasses.add(config.Token.objectClass);

  config.Canvas.rulerClass = class TacticalRuler extends config.Canvas.rulerClass {
    static getSnappedPoint(point) {
      const grid = canvas.grid;
      return tactical(grid) ? vertex(grid, point.x, point.y) : super.getSnappedPoint(point);
    }
  };

  // v14 binds arrows to pan and WASD to move. Leave panning available
  // unless the active token layer has a selection to move.
  for (const [direction, dx, dy] of [["Left", -1, 0], ["Right", 1, 0], ["Up", 0, -1], ["Down", 0, 1]]) {
    let lastMove = 0;
    bindings.register(systemId, `quarterStep${direction}`, {
      name: `Move selected counters ${direction.toLowerCase()} by a quarter inch`,
      editable: [{key: `Arrow${direction}`}],
      precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
      repeat: true,
      onDown(context) {
        if (!canvas.ready || !tactical(canvas.grid) || canvas.activeLayer !== canvas.tokens
          || !canvas.tokens.controlled.length || canvas.tokens._draggedToken
          || canvas.controls.ruler.active || foundry.nue.Tour.tourInProgress) return false;
        const now = Date.now();
        if (!context.repeat || now - lastMove >= 100) {
          lastMove = now;
          canvas.tokens.moveMany({dx, dy});
        }
        return true;
      }
    });
  }
}
