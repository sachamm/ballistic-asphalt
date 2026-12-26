// SPDX-License-Identifier: GPL-3.0-only
import { counterCorners, normalizeAngle, sweptPoses } from "./geometry.mjs";
import { choice, die, finite, nonnegative } from "./validation.mjs";
import { RECORD_FACINGS, facingSurface } from "./armor-locations.mjs";

const EPSILON = 1e-9;

export const TERRAIN_REGION_KINDS = [
  "paved",
  // #583 (Classic p. 6): road shoulder surface that adds D1 to maneuvers only, not hazards.
  "shoulder",
  "gravel",
  "offroad",
  "water",
  "ditch",
  "debris",
  "obstacle",
  "rubble",
  "fixedObstacle",
  "ramp",
  "bunker",
  // #12: a curb (a D3 hazard to cross), an unbreakable crash barrier and a banked-turn marker.
  "curb",
  "crashBarrier",
  "banked",
  // #28: a steep road that changes speed each turn (Dueltrack 1986 p. 35).
  "slope",
  // #15: something to climb that has no other terrain effect; it only holds a climb grade (Classic p. 40).
  "climb",
  // #311: optional road-atlas terrain (off by default behind the Road Atlases world setting):
  // dense wet woods (Atlas 3 p. 46), light brush (Atlas 6 p. 46), road hole (Atlas 1 p. 25),
  // pool/pit edge (Atlas 4 p. 50), and shootable ceiling (Atlas 3 p. 48).
  "woods",
  "brush",
  "hole",
  "pit",
  "ceiling"
];

export const HIT_LOCATIONS = ["front", "rear", "left", "right", "top", "underbody"];
export const SUSPENSION_KINDS = ["light", "standard", "heavy", "offroad"];
export const WATER_DROPPED_WEAPONS = ["oil", "burningOil", "spikes", "mine", "improvedMine", "heavyMine"];

function validPoint(point, label = "Point") {
  if (!point || typeof point !== "object") throw new RangeError(`${label} must be an object with finite x and y.`);
  finite(point.x, `${label} x`);
  finite(point.y, `${label} y`);
  return { x: point.x, y: point.y };
}

function validPose(pose, label = "Pose") {
  if (!pose || typeof pose !== "object") throw new RangeError(`${label} must be an object with finite x, y and rotation.`);
  finite(pose.x, `${label} x`);
  finite(pose.y, `${label} y`);
  finite(pose.rotation, `${label} rotation`);
  return { x: pose.x, y: pose.y, rotation: pose.rotation };
}

export function regionPolygon(region) {
  if (!region || typeof region !== "object") throw new RangeError("Terrain region must be an object.");
  if (Array.isArray(region.points)) {
    if (region.points.length < 3) throw new RangeError("Polygon region requires at least 3 points.");
    return region.points.map((point, index) => validPoint(point, `Polygon point ${index}`));
  }
  if (region.pose) {
    const pose = validPose(region.pose, "Region pose");
    finite(region.length, "Region length", { min: Number.EPSILON });
    finite(region.width, "Region width", { min: Number.EPSILON });
    return counterCorners(pose, region.length, region.width).map(({ x, y }) => ({ x, y }));
  }
  if ("x" in region && "y" in region && "width" in region && "height" in region) {
    finite(region.x, "Region x");
    finite(region.y, "Region y");
    finite(region.width, "Region width", { min: Number.EPSILON });
    finite(region.height, "Region height", { min: Number.EPSILON });
    const { x, y, width, height } = region;
    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height }
    ];
  }
  throw new RangeError("Terrain region requires points, a pose/length/width box, or x/y/width/height rectangle.");
}

function cross(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointOnSegment(point, a, b) {
  if (Math.abs(cross(a, b, point)) > EPSILON) return false;
  return (
    point.x >= Math.min(a.x, b.x) - EPSILON &&
    point.x <= Math.max(a.x, b.x) + EPSILON &&
    point.y >= Math.min(a.y, b.y) - EPSILON &&
    point.y <= Math.max(a.y, b.y) + EPSILON
  );
}

function segmentsIntersect(a, b, c, d) {
  const o1 = cross(a, b, c);
  const o2 = cross(a, b, d);
  const o3 = cross(c, d, a);
  const o4 = cross(c, d, b);
  if (((o1 > EPSILON && o2 < -EPSILON) || (o1 < -EPSILON && o2 > EPSILON)) &&
      ((o3 > EPSILON && o4 < -EPSILON) || (o3 < -EPSILON && o4 > EPSILON))) {
    return true;
  }
  if (Math.abs(o1) <= EPSILON && pointOnSegment(c, a, b)) return true;
  if (Math.abs(o2) <= EPSILON && pointOnSegment(d, a, b)) return true;
  if (Math.abs(o3) <= EPSILON && pointOnSegment(a, c, d)) return true;
  if (Math.abs(o4) <= EPSILON && pointOnSegment(b, c, d)) return true;
  return false;
}

export function pointInPolygon(point, polygon) {
  validPoint(point);
  if (!Array.isArray(polygon) || polygon.length < 3) throw new RangeError("Polygon requires at least 3 points.");
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (pointOnSegment(point, a, b)) return true;
    if ((a.y > point.y) !== (b.y > point.y)) {
      const intersectX = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y);
      if (point.x < intersectX) inside = !inside;
    }
  }
  return inside;
}

function boundingBox(polygon) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of polygon) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

function segmentsProperlyCross(a, b, c, d) {
  const o1 = cross(a, b, c);
  const o2 = cross(a, b, d);
  const o3 = cross(c, d, a);
  const o4 = cross(c, d, b);
  return (
    ((o1 > EPSILON && o2 < -EPSILON) || (o1 < -EPSILON && o2 > EPSILON)) &&
    ((o3 > EPSILON && o4 < -EPSILON) || (o3 < -EPSILON && o4 > EPSILON))
  );
}

function pointStrictlyInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (pointOnSegment(point, a, b)) return false;
    if ((a.y > point.y) !== (b.y > point.y)) {
      const intersectX = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y);
      if (point.x < intersectX) inside = !inside;
    }
  }
  return inside;
}

function edgeMidpointsStrictlyInside(source, target) {
  for (let i = 0; i < source.length; i++) {
    const a = source[i];
    const b = source[(i + 1) % source.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    if (lengthSq <= EPSILON * EPSILON) continue;
    const splits = [0, 1];
    for (const vertex of target) {
      if (pointOnSegment(vertex, a, b)) {
        const t = ((vertex.x - a.x) * dx + (vertex.y - a.y) * dy) / lengthSq;
        if (t > EPSILON && t < 1 - EPSILON) splits.push(t);
      }
    }
    splits.sort((u, v) => u - v);
    for (let k = 1; k < splits.length; k++) {
      if (splits[k] - splits[k - 1] <= EPSILON) continue;
      const midT = (splits[k - 1] + splits[k]) / 2;
      if (pointStrictlyInPolygon({ x: a.x + dx * midT, y: a.y + dy * midT }, target)) return true;
    }
  }
  return false;
}

function earCentroidShared(source, target) {
  for (let i = 0; i < source.length; i++) {
    const prev = source[(i + source.length - 1) % source.length];
    const curr = source[i];
    const next = source[(i + 1) % source.length];
    const centroid = { x: (prev.x + curr.x + next.x) / 3, y: (prev.y + curr.y + next.y) / 3 };
    if (pointStrictlyInPolygon(centroid, source) && pointStrictlyInPolygon(centroid, target)) return true;
  }
  return false;
}

// Positive-area (strict interior) polygon overlap: ignores zero-area tangent edges and corners.
export function polygonsOverlapInterior(first, second) {
  if (!Array.isArray(first) || first.length < 3 || !Array.isArray(second) || second.length < 3) {
    throw new RangeError("Polygons require at least 3 points.");
  }
  const boxA = boundingBox(first);
  const boxB = boundingBox(second);
  if (boxA.maxX <= boxB.minX + EPSILON || boxB.maxX <= boxA.minX + EPSILON ||
      boxA.maxY <= boxB.minY + EPSILON || boxB.maxY <= boxA.minY + EPSILON) {
    return false;
  }
  for (let i = 0; i < first.length; i++) {
    const a = first[i];
    const b = first[(i + 1) % first.length];
    for (let j = 0; j < second.length; j++) {
      const c = second[j];
      const d = second[(j + 1) % second.length];
      if (segmentsProperlyCross(a, b, c, d)) return true;
    }
  }
  for (const point of first) {
    if (pointStrictlyInPolygon(point, second)) return true;
  }
  for (const point of second) {
    if (pointStrictlyInPolygon(point, first)) return true;
  }
  if (edgeMidpointsStrictlyInside(first, second) || edgeMidpointsStrictlyInside(second, first)) {
    return true;
  }
  return earCentroidShared(first, second) || earCentroidShared(second, first);
}

// Exact simple-polygon overlap test supporting both convex and concave terrain regions.
export function polygonsIntersect(first, second) {
  if (!Array.isArray(first) || first.length < 3 || !Array.isArray(second) || second.length < 3) {
    throw new RangeError("Polygons require at least 3 points.");
  }
  const boxA = boundingBox(first);
  const boxB = boundingBox(second);
  if (boxA.maxX < boxB.minX - EPSILON || boxB.maxX < boxA.minX - EPSILON ||
      boxA.maxY < boxB.minY - EPSILON || boxB.maxY < boxA.minY - EPSILON) {
    return false;
  }
  for (let i = 0; i < first.length; i++) {
    const a = first[i];
    const b = first[(i + 1) % first.length];
    for (let j = 0; j < second.length; j++) {
      const c = second[j];
      const d = second[(j + 1) % second.length];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return pointInPolygon(first[0], second) || pointInPolygon(second[0], first);
}

function convexHull(points) {
  const sorted = points
    .map(({ x, y }) => ({ x, y }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const unique = [];
  for (const point of sorted) {
    const prev = unique[unique.length - 1];
    if (!prev || Math.abs(point.x - prev.x) > EPSILON || Math.abs(point.y - prev.y) > EPSILON) {
      unique.push(point);
    }
  }
  if (unique.length <= 2) return unique;
  const lower = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= EPSILON) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper = [];
  for (let index = unique.length - 1; index >= 0; index--) {
    const point = unique[index];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= EPSILON) {
      upper.pop();
    }
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function pointToSegmentDistance(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq <= EPSILON * EPSILON) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function polygonsWithinDistance(first, second, maxDistance) {
  const boxA = boundingBox(first);
  const boxB = boundingBox(second);
  const pad = maxDistance + EPSILON;
  if (boxA.maxX < boxB.minX - pad || boxB.maxX < boxA.minX - pad ||
      boxA.maxY < boxB.minY - pad || boxB.maxY < boxA.minY - pad) {
    return false;
  }
  if (polygonsIntersect(first, second)) return true;
  for (const point of first) {
    for (let j = 0; j < second.length; j++) {
      if (pointToSegmentDistance(point, second[j], second[(j + 1) % second.length]) <= pad) return true;
    }
  }
  for (const point of second) {
    for (let i = 0; i < first.length; i++) {
      if (pointToSegmentDistance(point, first[i], first[(i + 1) % first.length]) <= pad) return true;
    }
  }
  return false;
}

function interpolatePose(start, end, t) {
  const delta = normalizeAngle(end.rotation - start.rotation + 180) - 180;
  return {
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
    rotation: normalizeAngle(start.rotation + delta * t)
  };
}

// Finds the earliest contact fraction t in [0, 1] along start -> end for a moving/rotating
// counter against polygon. Uses convex hull expanded by the exact rotational arc sagitta
// r * (1 - cos(alpha / 2)) as a conservative culling bound, subdividing left-first.
function findEarliestContact(start, end, length, width, polygon) {
  const deltaDeg = normalizeAngle(end.rotation - start.rotation + 180) - 180;
  const deltaRad = Math.abs(deltaDeg) * Math.PI / 180;
  const radius = Math.hypot(length / 2, width / 2);
  const travel = Math.hypot(end.x - start.x, end.y - start.y) + radius * deltaRad;

  function mayContact(t0, t1, foot0, foot1) {
    const hull = convexHull([...foot0, ...foot1]);
    const alpha = deltaRad * (t1 - t0);
    if (hull.length < 3) {
      const sagitta = alpha <= EPSILON ? 0 : radius * (1 - Math.cos(alpha / 2));
      return sagitta <= EPSILON
        ? polygonsOverlapInterior(foot0, polygon) || polygonsOverlapInterior(foot1, polygon)
        : polygonsWithinDistance(foot0, polygon, sagitta) || polygonsWithinDistance(foot1, polygon, sagitta);
    }
    if (alpha <= EPSILON) return polygonsOverlapInterior(hull, polygon);
    const sagitta = radius * (1 - Math.cos(alpha / 2));
    return polygonsWithinDistance(hull, polygon, sagitta);
  }

  function search(t0, t1, foot0, foot1, depth) {
    if (!mayContact(t0, t1, foot0, foot1)) return null;
    const span = t1 - t0;
    const alpha = deltaRad * span;
    const sagitta = alpha <= EPSILON ? 0 : radius * (1 - Math.cos(alpha / 2));
    if (depth >= 18 || (travel * span <= 1e-4 && sagitta <= 1e-7)) {
      if (polygonsOverlapInterior(foot0, polygon)) return t0;
      const mid = (t0 + t1) / 2;
      const footMid = counterCorners(interpolatePose(start, end, mid), length, width);
      if (polygonsOverlapInterior(footMid, polygon)) return mid;
      if (polygonsOverlapInterior(foot1, polygon)) return t1;
      if (alpha <= EPSILON) return mid;
      return null;
    }
    const mid = (t0 + t1) / 2;
    const footMid = counterCorners(interpolatePose(start, end, mid), length, width);
    const left = search(t0, mid, foot0, footMid, depth + 1);
    if (left !== null) return left;
    return search(mid, t1, footMid, foot1, depth + 1);
  }

  const footStart = counterCorners(start, length, width);
  if (polygonsOverlapInterior(footStart, polygon)) return 0;
  const footEnd = counterCorners(end, length, width);
  return search(0, 1, footStart, footEnd, 0);
}

// Contacts for a counter arriving from the air (a jump landing): every Region
// under the landing footprint is a fresh entry at the landing pose, not a
// region the counter was already inside, so its entry effects apply.
export function arrivalContacts(contacts) {
  return contacts.map(contact => contact.startedInside ? {
    ...contact, startedInside: false, persistedFromStart: false, entered: true,
    entries: Math.max(1, contact.entries ?? 0),
    entryPoints: [{ index: 0, pose: contact.firstContactPose }, ...(contact.entryPoints ?? [])],
    firstContactIndex: 0
  } : contact);
}

export function detectTerrainRegions(path, { length = 1, width = 0.5, step = 0.05 } = {}, regions = []) {
  if (!Array.isArray(path) || path.length === 0) throw new RangeError("Movement path requires at least one pose.");
  if (!Array.isArray(regions)) throw new RangeError("Regions must be an array.");
  finite(length, "Length", { min: Number.EPSILON });
  finite(width, "Width", { min: Number.EPSILON });
  finite(step, "Sample step", { min: Number.EPSILON });

  const poses = path.map((pose, index) => validPose(pose, `Path pose ${index}`));
  const samples = [poses[0]];
  for (let index = 1; index < poses.length; index++) {
    samples.push(...sweptPoses(poses[index - 1], poses[index], step).slice(1));
  }
  const footprints = samples.map(pose => counterCorners(pose, length, width));

  const contacts = [];
  for (let regionIndex = 0; regionIndex < regions.length; regionIndex++) {
    const region = regions[regionIndex];
    if (!region || typeof region !== "object") throw new RangeError(`Terrain region ${regionIndex} must be an object.`);
    const kind = choice(region.kind, TERRAIN_REGION_KINDS, "terrain region kind");
    const polygon = regionPolygon(region);

    const startHit = polygonsOverlapInterior(footprints[0], polygon);
    const startedInside = startHit;
    let endedInside = startHit;
    let contactAfterStart = false;
    // Still in contact at the first sample after the start (it did not leave first).
    let persistedFromStart = false;
    let firstContactIndex = startHit ? 0 : -1;
    let firstContactPose = startHit ? samples[0] : null;
    let entries = 0;
    // Every entry from outside, at its earliest-contact position along the
    // sampled path (fractional sample index), including later re-entries.
    const entryPoints = [];
    let previousHit = startHit;

    for (let sampleIndex = 1; sampleIndex < footprints.length; sampleIndex++) {
      const endHit = polygonsOverlapInterior(footprints[sampleIndex], polygon);
      if (endHit) contactAfterStart = true;
      if (sampleIndex === 1 && startHit && endHit) persistedFromStart = true;
      if (sampleIndex === footprints.length - 1) endedInside = endHit;
      if (!previousHit) {
        const earliestT = findEarliestContact(samples[sampleIndex - 1], samples[sampleIndex], length, width, polygon);
        if (earliestT !== null) {
          contactAfterStart = true;
          entries++;
          entryPoints.push({ index: (sampleIndex - 1) + earliestT, pose: interpolatePose(samples[sampleIndex - 1], samples[sampleIndex], earliestT) });
          if (firstContactIndex === -1) {
            firstContactIndex = (sampleIndex - 1) + earliestT;
            firstContactPose = interpolatePose(samples[sampleIndex - 1], samples[sampleIndex], earliestT);
          }
        }
      } else if (!endHit && !contactAfterStart) {
        const afterStart = interpolatePose(samples[sampleIndex - 1], samples[sampleIndex], 1e-4);
        if (findEarliestContact(afterStart, samples[sampleIndex], length, width, polygon) !== null) {
          contactAfterStart = true;
        }
      }
      previousHit = endHit;
    }

    if (firstContactIndex !== -1) {
      contacts.push({
        id: region.id ?? `region-${regionIndex}`,
        kind,
        region,
        regionIndex,
        startedInside,
        endedInside,
        contactAfterStart,
        persistedFromStart,
        entered: entries > 0,
        entries,
        entryPoints,
        firstContactIndex,
        firstContactPose
      });
    }
  }

  contacts.sort((a, b) => a.firstContactIndex - b.firstContactIndex || a.regionIndex - b.regionIndex);
  return contacts.map(({ regionIndex, ...contact }) => contact);
}

// Classic p. 22: debris and obstacles inflict 1d6 - 3 per tire (1-3 => 0 damage).
export function debrisTireDamage(roll) {
  die(roll);
  return Math.max(0, roll - 3);
}

// Classic p. 22: once-per-phase debris contact; starting a phase on debris does not re-trigger.
export function debrisContactResult({ tireRolls = [], startedOnDebris = false, alreadyTriggeredThisPhase = false } = {}) {
  if (!Array.isArray(tireRolls)) throw new RangeError("Tire rolls must be an array.");
  if (startedOnDebris || alreadyTriggeredThisPhase) {
    return { triggered: false, hazard: 0, tireDamage: [] };
  }
  return {
    triggered: true,
    hazard: 1,
    tireDamage: tireRolls.map(debrisTireDamage)
  };
}

// Classic p. 23: obstacles use debris-style tire damage with a D3 hazard and allow multiple obstacles per phase.
export function obstacleContactResult({ tireRolls = [], startedOnObstacle = false } = {}) {
  if (!Array.isArray(tireRolls)) throw new RangeError("Tire rolls must be an array.");
  if (startedOnObstacle) {
    return { triggered: false, hazard: 0, tireDamage: [] };
  }
  return {
    triggered: true,
    hazard: 3,
    tireDamage: tireRolls.map(debrisTireDamage)
  };
}

// The damage a vehicle took during one phase, compared between two records
// of its damage points (see vehicleDamageRecord in the service). Classic
// pp. 22-23 count the points a car takes in a phase. Interpretation: armor
// (plastic and metal, sidecar armor included), component DP and tire DP all
// count, and only decreases do, value by value: a part added or a value
// raised during the phase does not offset damage elsewhere (a value damaged
// and raised again in the same phase shows only its net loss). Occupant
// injuries are not vehicle damage. The point hit is the side whose armor
// (sidecar armor included) and tires lost the most (top and underbody count
// as behind, as their debris goes behind); component damage has no side. With no armor or
// tire loss, or a tie between sides, the point is unclear (`located: false`)
// and the counter goes behind the vehicle for the GM to move.
const DAMAGE_PLACEMENTS = ["front", "rear", "left", "right"];
const loss = (before, after) => Math.max(0, (Number(before) || 0) - (Number(after) || 0));
const tirePlacement = corner => {
  const text = String(corner ?? "");
  return text.includes("left") ? "left" : text.includes("right") ? "right" : text.includes("front") ? "front" : "rear";
};
export function phaseDamageTaken(before, after) {
  for (const [record, label] of [[before, "Earlier damage record"], [after, "Current damage record"]]) {
    if (!record || typeof record !== "object" || !record.armor || typeof record.armor !== "object") throw new RangeError(`${label} must list armor.`);
  }
  const bySide = Object.fromEntries(DAMAGE_PLACEMENTS.map(side => [side, 0]));
  let phaseDamage = 0, metalArmorLost = 0, wholeWheelLost = false;
  for (const key of ["armor", "sidecarArmor", "bedBoxArmor"]) {
    // A long body's back halves are part of the same sides (module/rules/armor-locations.mjs).
    for (const place of RECORD_FACINGS) {
      // A truck's cab back faces backward and its bed front forward.
      const side = place === "cabBack" ? "rear" : place === "bedFront" ? "front" : facingSurface(place), was = before[key]?.[place], now = after[key]?.[place];
      if (!was || !now) continue;
      const plastic = loss(was.plastic, now.plastic), metal = loss(was.metal, now.metal);
      phaseDamage += plastic + metal; metalArmorLost += metal;
      // A sidecar faces the same way as its cycle, so its sides are the vehicle's.
      bySide[side === "top" || side === "underbody" ? "rear" : side] += plastic + metal;
    }
  }
  for (const [id, dp] of Object.entries(before.components ?? {})) {
    if (Object.hasOwn(after.components ?? {}, id)) phaseDamage += loss(dp, after.components[id]);
  }
  // Wheelguard armor counts as armor (metal included) at its wheel's side.
  for (const [id, was] of Object.entries(before.wheelguards ?? {})) {
    const now = after.wheelguards?.[id];
    if (!was || !now) continue;
    const plastic = loss(was.plastic, now.plastic), metal = loss(was.metal, now.metal);
    phaseDamage += plastic + metal; metalArmorLost += metal;
    bySide[tirePlacement(now.corner)] += plastic + metal;
  }
  // Tires (an array or an object keyed by index) are matched by position when
  // the corner there is unchanged, otherwise by a corner that only one tire
  // has in each record, so a reordered list neither adds nor hides damage.
  const tireList = tires => Object.entries(tires ?? {}).filter(([, tire]) => tire).map(([index, tire]) => ({ index, tire, corner: String(tire.corner ?? "") }));
  const earlierTires = tireList(before.tires), laterTires = tireList(after.tires), lostWheelSides = new Set();
  const single = (list, corner) => { const found = list.filter(entry => entry.corner === corner); return found.length === 1 ? found[0] : null; };
  for (const { index, tire: was, corner } of earlierTires) {
    const same = laterTires.find(entry => entry.index === index && entry.corner === corner);
    const now = (same ?? (single(earlierTires, corner) && single(laterTires, corner)))?.tire;
    if (!now) continue;
    const tireLoss = loss(was.value, now.value);
    phaseDamage += tireLoss;
    bySide[tirePlacement(now.corner)] += tireLoss;
    if (!was.wheelLost && now.wheelLost) { wholeWheelLost = true; lostWheelSides.add(tirePlacement(now.corner)); }
  }
  const most = Math.max(...Object.values(bySide));
  const sides = DAMAGE_PLACEMENTS.filter(side => bySide[side] === most);
  // With no armor or tire loss on any side (a wheel lost whose tire was
  // already at 0 DP), the lost wheel's side is the point hit.
  if (most <= 0 && lostWheelSides.size === 1) { const [side] = lostWheelSides; return { phaseDamage, metalArmorLost, wholeWheelLost, hitLocation: side, located: true }; }
  const located = most > 0 && sides.length === 1;
  return { phaseDamage, metalArmorLost, wholeWheelLost, hitLocation: located ? sides[0] : "rear", located };
}

// Where a produced debris or obstacle counter goes: touching the middle of the
// vehicle's side, its long edge along that side. Pose and sizes in inches;
// returns the counter's corners in inches.
// Produced counter sizes in inches (Sacha, 2026-12-24, #13): debris 1/4 x 1/2
// (Classic p. 22), an obstacle 1/2 x 1/2.
export const PRODUCED_COUNTER = Object.freeze({ debris: Object.freeze({ long: 0.5, short: 0.25 }), obstacle: Object.freeze({ long: 0.5, short: 0.5 }) });
export function producedCounterCorners(pose, placement, { length = 1, width = 0.5, kind = "debris" } = {}) {
  const at = validPose(pose, "Vehicle pose");
  choice(placement, DAMAGE_PLACEMENTS, "counter placement");
  finite(length, "Length", { min: Number.EPSILON }); finite(width, "Width", { min: Number.EPSILON });
  const { long, short } = PRODUCED_COUNTER[choice(kind, Object.keys(PRODUCED_COUNTER), "counter kind")];
  const forward = placement === "front" ? 1 : placement === "rear" ? -1 : 0, right = placement === "right" ? 1 : placement === "left" ? -1 : 0;
  const angle = at.rotation * Math.PI / 180;
  const ahead = { x: Math.sin(angle), y: -Math.cos(angle) }, aside = { x: Math.cos(angle), y: Math.sin(angle) };
  const reach = forward ? length / 2 + short / 2 : width / 2 + short / 2;
  const center = { x: at.x + ahead.x * forward * reach + aside.x * right * reach, y: at.y + ahead.y * forward * reach + aside.y * right * reach, rotation: at.rotation };
  // Across the car at the front or rear, along it at the sides.
  return forward ? counterCorners(center, short, long) : counterCorners(center, long, short);
}

// Classic pp. 22-23: debris (10+ phase damage) vs obstacle (20+ damage, whole wheel lost, or metal armor lost).
export function debrisOrObstacleGenerated({ phaseDamage = 0, wholeWheelLost = false, metalArmorLost = 0, hitLocation = "rear" } = {}) {
  nonnegative(phaseDamage, "Phase damage");
  nonnegative(metalArmorLost, "Metal armor lost");
  choice(hitLocation, HIT_LOCATIONS, "hit location");

  const placement = hitLocation === "top" || hitLocation === "underbody" ? "rear" : hitLocation;
  const obstacleTriggers = [];
  if (wholeWheelLost) obstacleTriggers.push("whole-wheel-lost");
  if (phaseDamage >= 20) obstacleTriggers.push("damage-20+");
  if (metalArmorLost >= 1) obstacleTriggers.push("metal-armor-lost");

  if (obstacleTriggers.length > 0) {
    return { kind: "obstacle", placement, triggers: obstacleTriggers };
  }
  if (phaseDamage >= 10) {
    return { kind: "debris", placement, triggers: ["damage-10+"] };
  }
  return { kind: null, placement: null, triggers: [] };
}

// Printed Temporary Speed Table damage modifiers (Classic p. 21), as labels.
export const OBSTACLE_DMS = Object.freeze(["1/3", "2/3", ...Array.from({ length: 20 }, (_, index) => String(index + 1))]);
// A fixed object's DM when its Region sets none (Sacha's ruling, 2026-12-25).
export const DEFAULT_OBSTACLE_DM = "1";
/** The printed label for a DM given as a label or the matching number. */
export function obstacleDmLabel(value) {
  const label = typeof value === "number" ? (value === 1 / 3 ? "1/3" : value === 2 / 3 ? "2/3" : String(value)) : value;
  if (!OBSTACLE_DMS.includes(label)) throw new RangeError("Obstacle damage modifier must be a printed value: 1/3, 2/3 or 1–20.");
  return label;
}

// Classic p. 22: fixed objects inflict damage equal to damage taken, capped at remaining DP.
export function fixedObstacleImpact({ collisionType, incomingDamage, objectDp, postBreachSpeed = null }) {
  choice(collisionType, ["head-on", "sideswipe"], "fixed-obstacle collision type");
  nonnegative(incomingDamage, "Incoming damage");
  finite(objectDp, "Object DP", { min: 1 });
  if (postBreachSpeed !== null) nonnegative(postBreachSpeed, "Post-breach speed");

  const objectDamage = Math.min(incomingDamage, objectDp);
  const destroyed = incomingDamage >= objectDp;
  const remainingDp = Math.max(0, objectDp - objectDamage);
  const stopped = collisionType === "head-on" && !destroyed;
  const newSpeed = stopped ? 0 : collisionType === "head-on" ? postBreachSpeed : null;
  return {
    collisionType,
    vehicleDamage: objectDamage,
    objectDamage,
    remainingDp,
    destroyed,
    stopped,
    newSpeed
  };
}

// Classic p. 24: ditch crossing by width and speed, with Sacha's ruling of
// 2026-12-24 (#13) for the cases the page leaves open. Under 2 ft: crossed,
// D3 at 20 mph or less, otherwise D1. 2 to 4 ft: under 25 mph the vehicle
// falls in; from 25 mph to under 45 mph it crosses with a D3 hazard; at 45 mph
// or more, D1. Over 4 ft: with a ramp the crossing is a jump; without one the
// vehicle falls in.
export function ditchCrossingResult({ widthFeet, speed, hasRamp = false }) {
  finite(widthFeet, "Ditch width", { min: Number.EPSILON });
  nonnegative(speed, "Speed");
  const fall = { outcome: "fall-in", hazard: 0, impactSpeed: speed, stopped: true };
  if (widthFeet > 4) return hasRamp ? { outcome: "jump-required", hazard: 0, impactSpeed: 0, stopped: false } : fall;
  if (widthFeet < 2) return { outcome: "cross", hazard: speed <= 20 ? 3 : 1, impactSpeed: 0, stopped: false };
  if (speed < 25) return fall;
  return { outcome: "cross", hazard: speed < 45 ? 3 : 1, impactSpeed: 0, stopped: false };
}

// Classic p. 24: water depth limits, deceleration, standing-water hazard, and maneuver difficulty cap.
// Only whole half feet of depth count towards the speed loss (Sacha's ruling, 2026-12-24): 1.2 ft is two half
// feet. With off-road suspension the whole half feet of depth above 1.5 ft count. A small tolerance keeps an exact
// half foot (1.5 ft) at its full count despite floating-point error.
export function waterTravelResult({ depthFeet, suspension = "standard" }) {
  nonnegative(depthFeet, "Water depth");
  choice(suspension, SUSPENSION_KINDS, "suspension");

  const maxDepthFeet = suspension === "offroad" ? 3 : 1.5;
  const stalled = depthFeet > maxDepthFeet;
  const effectiveDepthFeet = suspension === "offroad" ? Math.max(0, depthFeet - 1.5) : depthFeet;
  const halfFeet = Math.floor(effectiveDepthFeet * 2 + EPSILON);
  const speedLossPerTurn = halfFeet * 5;
  return {
    depthFeet,
    maxDepthFeet,
    stalled,
    plantDamaged: false,
    hazard: depthFeet > 0.5 ? 2 : 0,
    speedLossPerTurn,
    maxManeuverDifficulty: depthFeet > 0 ? 3 : Infinity,
    maneuverDifficultyModifier: 0
  };
}

export function waterManeuverAllowed(baseDifficulty, depthFeet) {
  nonnegative(baseDifficulty, "Maneuver difficulty");
  nonnegative(depthFeet, "Water depth");
  return depthFeet <= 0 || baseDifficulty <= 3;
}

// Classic p. 24: tires deeper than 1 ft cannot be targeted; above 0.5 ft take -2 to hit.
export function submergedTireTargeting(depthFeet) {
  nonnegative(depthFeet, "Water depth");
  if (depthFeet > 1) return { targetable: false, toHitModifier: null };
  if (depthFeet > 0.5) return { targetable: true, toHitModifier: -2 };
  return { targetable: true, toHitModifier: 0 };
}

// Classic p. 24: the refusal for a tire target in over a foot of water.
export function submergedTireRefusal(names, depthFeet) {
  return `Tires in over a foot of water cannot be targeted (${names.join(", ")}: ${depthFeet} ft).`;
}

// Classic p. 24: each use of a dropped weapon in water rolls 1d; on 1 or 2
// water backs up through the open port and the weapon takes 1d-3 damage.
export const WATER_PORT_DAMAGE = "1d6-3";
export function waterPortFlooded(die) {
  finite(die, "Port roll", { min: 1, max: 6, integer: true });
  return die <= 2;
}

// Classic p. 24: a roll off-road does 1d-2 to each side that hits the ground,
// and to the tires, instead of 1d.
export function offroadRollDamage(damage, offroad) {
  return offroad && damage === "1d6" ? "1d6-2" : damage;
}

// Classic p. 24: oil/burning oil ineffective in water; mines and spikes remain active and hidden.
// Sacha's ruling (2026-12-24): a dropped weapon is affected only where its
// result touches water, so the field's own area decides, not the vehicle's.
// `touches`: some of the field is in water; `covered`: all of it is.
// Readings (the coordinator's, 2026-12-24): oil and burning oil do nothing in
// water, so a field wholly in water has no effect (burning oil disperses) and a
// partly wet one is still placed; mines and spikes are hidden only when the
// whole field is in water.
export function waterDroppedWeaponEffect(kind, { touches = false, covered = false } = {}) {
  choice(kind, WATER_DROPPED_WEAPONS, "dropped weapon");
  if (!touches) return { inWater: false, partial: false, effective: true, hidden: false, dispersed: false };
  const whole = Boolean(covered);
  if (kind === "oil") return { inWater: true, partial: !whole, effective: !whole, hidden: false, dispersed: false };
  if (kind === "burningOil") return { inWater: true, partial: !whole, effective: !whole, hidden: false, dispersed: whole };
  return { inWater: true, partial: !whole, effective: true, hidden: whole, dispersed: false };
}

// Sacha's ruling (2026-12-24): smoke and paint work normally in drivable water.
// Reading (the coordinator's): water past the vehicle's depth limit (1.5 ft, or
// 3 ft with off-road suspension) is not drivable, so the drop is refused there.
export const DRIVABLE_WATER_DROPS = ["smoke", "paint"];
export function deepWaterDropRefusal(kind, depthFeet, suspension = "standard", name = kind) {
  if (!DRIVABLE_WATER_DROPS.includes(kind)) return null;
  nonnegative(depthFeet, "Water depth");
  if (depthFeet <= 0) return null;
  const { stalled, maxDepthFeet } = waterTravelResult({ depthFeet, suspension });
  return stalled ? `${name[0].toUpperCase()}${name.slice(1)} works only in water the vehicle can drive in; this vehicle is in ${depthFeet} ft of water (its limit is ${maxDepthFeet} ft).` : null;
}

export function evaluateTerrainContacts(contacts, { speed = 0, suspension = "standard", debrisTriggeredThisPhase = false } = {}) {
  if (!Array.isArray(contacts)) throw new RangeError("Contacts must be an array.");
  nonnegative(speed, "Speed");
  choice(suspension, SUSPENSION_KINDS, "suspension");

  const enteredNewDebris = contacts.some(
    contact => contact.kind === "debris" && contact.entered && !contact.startedInside
  );
  const debrisTriggered = !debrisTriggeredThisPhase && enteredNewDebris;

  const obstaclesEntered = contacts.filter(contact => contact.kind === "obstacle" && contact.entered);
  // #12 (Sacha's ruling of 2026-12-24): entering a curb is a D3 hazard, with no tire damage.
  const curbsEntered = contacts.filter(contact => contact.kind === "curb" && contact.entered);
  const waterContacts = contacts
    .filter(contact => contact.kind === "water" && (contact.entered || contact.contactAfterStart || contact.endedInside))
    .map(contact => ({
      id: contact.id,
      entered: contact.entered,
      endedInside: contact.endedInside,
      effect: waterTravelResult({ depthFeet: contact.region?.depthFeet ?? 0, suspension })
    }));
  const ditchContacts = contacts
    .filter(contact => contact.kind === "ditch" && contact.entered)
    .map(contact => ({
      id: contact.id,
      effect: ditchCrossingResult({
        widthFeet: contact.region?.widthFeet,
        speed,
        hasRamp: Boolean(contact.region?.hasRamp)
      })
    }));
  const rubbleBlocked = contacts.some(
    contact => contact.kind === "rubble" && (contact.entered || contact.contactAfterStart || contact.endedInside)
  );
  const fixedObstaclesContacted = contacts.filter(
    contact => ["fixedObstacle", "crashBarrier"].includes(contact.kind) && (contact.entered || contact.contactAfterStart)
  );
  const endingSurfaces = contacts.filter(
    contact => ["paved", "shoulder", "gravel", "offroad"].includes(contact.kind) && contact.endedInside
  );

  return {
    debrisTriggered,
    debrisHazard: debrisTriggered ? 1 : 0,
    obstaclesEntered: obstaclesEntered.map(contact => ({ id: contact.id, hazard: 3, entries: contact.entries })),
    curbsEntered: curbsEntered.map(contact => ({ id: contact.id, hazard: 3, entries: contact.entries })),
    waterContacts,
    ditchContacts,
    rubbleBlocked,
    fixedObstaclesContacted: fixedObstaclesContacted.map(contact => ({
      id: contact.id,
      dp: contact.region?.dp ?? null,
      entered: contact.entered,
      startedInside: contact.startedInside,
      endedInside: contact.endedInside
    })),
    endingSurface: endingSurfaces.length > 0 ? endingSurfaces[endingSurfaces.length - 1].kind : null
  };
}
