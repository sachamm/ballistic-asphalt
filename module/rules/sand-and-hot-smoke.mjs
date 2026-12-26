// SPDX-License-Identifier: GPL-3.0-only
// Sand rounds and hot smoke (Catalog from Hell, 1992, pp. 19, 38; issue #27).
// Sand ammo (p. 38) is loaded in an oil gun or paint gun at $10 and 5 lb a shot. Each hit on the ground places a
// 1/2" by 1/2" sand counter; a direct hit on a vehicle has no effect. Sand negates oil or ice over the part it
// covers and extinguishes burning oil over the part it covers.
// Hot smoke (pp. 19, 38) is bought for any smoke weapon at 1.5x shot cost (same weight). It behaves as ordinary
// smoke and also blocks infrared lasers, infrared sights and infrared goggles along any line that crosses it.
// Pure helpers only.
import { counterPoint } from "./geometry.mjs";
import { zoneDistance } from "./hazards.mjs";

export const SAND_SOURCE = Object.freeze({ publication: "catalog-from-hell-1992", page: 38 });
export const HOT_SMOKE_SOURCE = Object.freeze({ publication: "catalog-from-hell-1992", page: 38 });
export const SAND_KIND = "sand";
export const SAND_ROUND_SIZE = 0.5;
export const HOT_SMOKE_LOAD = "hotSmoke";
export const SAND_NEGATED_KINDS = Object.freeze(["oil", "burningOil", "ice"]);

export const isHotSmokeField = data => data?.kind === "smoke" && data?.load === HOT_SMOKE_LOAD;
export const isHotSmokeWeapon = data => data?.fieldLoad === HOT_SMOKE_LOAD;
// Any positive distance through hot smoke blocks infrared lasers and infrared vision (pp. 19, 38).
export const hotSmokeBlocksIr = (distance = 0) => Number.isFinite(distance) && distance > 1e-9;

// Whether `point` ({x, y} in inches) lies inside `zone` ({pose, length, width}).
export const pointInZone = (point, zone) => zoneDistance(point, zone) <= 1e-9;

// Whether any sand counter in `sandZones` covers `point`.
export const sandNegatesPoint = (point, sandZones = []) =>
  Array.isArray(sandZones) && sandZones.some(sand => pointInZone(point, sand));

// Splits `zone` (or its existing `dry` cells) into a fine grid in the zone's own local coordinates and returns
// `{changed, dry}` where `dry` lists the sub-cells whose centres are not covered by any zone in `sandZones`, and
// `changed` is true only when at least one sub-cell was covered.
export function trimFieldBySand(zone, sandZones = [], step = 0.125) {
  const baseCells = Array.isArray(zone.dry ?? zone.data?.dry)
    ? (zone.dry ?? zone.data?.dry)
    : [{ forward: 0, right: 0, length: zone.length, width: zone.width }];
  if (!Array.isArray(sandZones) || !sandZones.length || !baseCells.length) return { changed: false, dry: baseCells };
  const kept = [];
  let total = 0;
  for (const cell of baseCells) {
    const rows = Math.max(1, Math.round(cell.length / step));
    const cols = Math.max(1, Math.round(cell.width / step));
    const cellLength = cell.length / rows;
    const cellWidth = cell.width / cols;
    for (let r = 0; r < rows; r++) {
      const forward = cell.forward - cell.length / 2 + (r + 0.5) * cellLength;
      for (let c = 0; c < cols; c++) {
        total++;
        const right = cell.right - cell.width / 2 + (c + 0.5) * cellWidth;
        const world = counterPoint(zone.pose, forward, right);
        if (!sandNegatesPoint(world, sandZones)) {
          kept.push({ forward, right, length: cellLength, width: cellWidth });
        }
      }
    }
  }
  return kept.length === total ? { changed: false, dry: baseCells } : { changed: true, dry: kept };
}

export const uncoveredFieldCells = (zone, sandZones = [], step = 0.125) => trimFieldBySand(zone, sandZones, step).dry;
