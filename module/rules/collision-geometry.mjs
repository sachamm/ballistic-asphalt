// SPDX-License-Identifier: GPL-3.0-only
import { counterCorners, normalizeAngle } from "./geometry.mjs";
import { finite, nonnegative, choice } from "./validation.mjs";

const EPSILON = 1e-9;
const CLIP_TOLERANCE = 1e-7;
const COLLISION_TYPES = ["head-on", "rear-end", "t-bone", "sideswipe"];

const radians = degrees => degrees * Math.PI / 180;
const forwardVector = heading => ({ x: Math.sin(radians(heading)), y: -Math.cos(radians(heading)) });
const rightVector = heading => ({ x: Math.cos(radians(heading)), y: Math.sin(radians(heading)) });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (v, factor) => ({ x: v.x * factor, y: v.y * factor });

function normalizeCounter(input, label = "Counter") {
  if (!input || typeof input !== "object") throw new TypeError(`${label} must be an object.`);
  const source = input.pose && typeof input.pose === "object" ? input.pose : input;
  const x = finite(source.x, `${label} x`);
  const y = finite(source.y, `${label} y`);
  const rotation = normalizeAngle(finite(source.rotation, `${label} rotation`));
  const length = finite(input.length ?? 1, `${label} length`, { min: Number.EPSILON });
  const width = finite(input.width ?? 0.5, `${label} width`, { min: Number.EPSILON });
  return { pose: { x, y, rotation }, length, width };
}

function interpolatePose(start, end, t) {
  const delta = normalizeAngle(end.rotation - start.rotation + 180) - 180;
  return {
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
    rotation: normalizeAngle(start.rotation + delta * t)
  };
}

function clipConvexPolygons(subject, clip, tolerance = CLIP_TOLERANCE) {
  let output = subject.map(point => ({ x: point.x, y: point.y }));
  for (let i = 0; i < clip.length && output.length > 0; i++) {
    const edgeStart = clip[i];
    const edgeEnd = clip[(i + 1) % clip.length];
    const edge = sub(edgeEnd, edgeStart);
    const input = output;
    output = [];
    // counterCorners uses screen y-down winding where interior points satisfy cross(edge, p - edgeStart) <= 0.
    const inside = point => cross(edge, sub(point, edgeStart)) <= tolerance;
    const intersect = (p1, p2) => {
      const seg = sub(p2, p1);
      const denom = cross(edge, seg);
      if (Math.abs(denom) < EPSILON) return { x: p2.x, y: p2.y };
      const t = cross(sub(edgeStart, p1), edge) / (-denom);
      return add(p1, scale(seg, Math.max(0, Math.min(1, t))));
    };
    let prev = input[input.length - 1];
    let prevInside = inside(prev);
    for (const curr of input) {
      const currInside = inside(curr);
      if (currInside) {
        if (!prevInside) output.push(intersect(prev, curr));
        output.push(curr);
      } else if (prevInside) {
        output.push(intersect(prev, curr));
      }
      prev = curr;
      prevInside = currInside;
    }
  }
  const unique = [];
  for (const point of output) {
    if (!unique.some(existing => Math.hypot(existing.x - point.x, existing.y - point.y) <= 1e-12)) {
      unique.push(point);
    }
  }
  return unique;
}

function closestPointOnCounter(counter, point) {
  const f = forwardVector(counter.pose.rotation);
  const r = rightVector(counter.pose.rotation);
  const offset = sub(point, counter.pose);
  const clampedF = Math.max(-counter.length / 2, Math.min(counter.length / 2, dot(offset, f)));
  const clampedR = Math.max(-counter.width / 2, Math.min(counter.width / 2, dot(offset, r)));
  return add(counter.pose, add(scale(f, clampedF), scale(r, clampedR)));
}

function polygonMean(points) {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function estimateContactPoint(first, second) {
  const polyA = counterCorners(first.pose, first.length, first.width);
  const polyB = counterCorners(second.pose, second.length, second.width);
  const clippedAB = clipConvexPolygons(polyA, polyB);
  const clippedBA = clipConvexPolygons(polyB, polyA);
  if (clippedAB.length > 0 && clippedBA.length > 0) {
    const meanAB = polygonMean(clippedAB);
    const meanBA = polygonMean(clippedBA);
    return { x: (meanAB.x + meanBA.x) / 2, y: (meanAB.y + meanBA.y) / 2 };
  }
  if (clippedAB.length > 0) return polygonMean(clippedAB);
  if (clippedBA.length > 0) return polygonMean(clippedBA);
  const onA = closestPointOnCounter(first, second.pose);
  const onB = closestPointOnCounter(second, first.pose);
  return { x: (onA.x + onB.x) / 2, y: (onA.y + onB.y) / 2 };
}

function canonicalAxis(axis) {
  return axis.x > 1e-12 || (Math.abs(axis.x) <= 1e-12 && axis.y >= 0)
    ? { x: axis.x, y: axis.y }
    : { x: -axis.x, y: -axis.y };
}

function axisBefore(a, b) {
  if (Math.abs(a.x - b.x) > 1e-12) return a.x < b.x;
  return a.y < b.y - 1e-12;
}

/**
 * Oriented bounding-box contact test using the Separating Axis Theorem.
 * Returns contact status, penetration depth, unit normal (from first toward second),
 * minimum translation vector, and contact point in tabletop inches.
 */
export function obbContact(firstInput, secondInput, { epsilon = EPSILON } = {}) {
  nonnegative(epsilon, "Contact epsilon");
  const first = normalizeCounter(firstInput, "First counter");
  const second = normalizeCounter(secondInput, "Second counter");
  const fA = forwardVector(first.pose.rotation);
  const rA = rightVector(first.pose.rotation);
  const fB = forwardVector(second.pose.rotation);
  const rB = rightVector(second.pose.rotation);
  const centerDelta = sub(second.pose, first.pose);

  let minOverlap = Infinity;
  let bestCanon = null;
  let bestAxis = null;

  for (const rawAxis of [fA, rA, fB, rB]) {
    const canon = canonicalAxis(rawAxis);
    const extentA = (first.length / 2) * Math.abs(dot(canon, fA)) + (first.width / 2) * Math.abs(dot(canon, rA));
    const extentB = (second.length / 2) * Math.abs(dot(canon, fB)) + (second.width / 2) * Math.abs(dot(canon, rB));
    const signedDist = dot(centerDelta, canon);
    const overlap = extentA + extentB - Math.abs(signedDist);
    if (overlap < -epsilon) {
      return {
        contact: false,
        touching: false,
        overlapping: false,
        penetration: 0,
        normal: null,
        mtv: null,
        contactPoint: null
      };
    }
    if (
      overlap < minOverlap - 1e-12 ||
      (Math.abs(overlap - minOverlap) <= 1e-12 && (!bestCanon || axisBefore(canon, bestCanon)))
    ) {
      minOverlap = overlap;
      bestCanon = canon;
      bestAxis = signedDist < -1e-12 ? scale(canon, -1) : canon;
    }
  }

  const penetration = Math.max(0, minOverlap);
  const touching = penetration <= epsilon;
  const overlapping = penetration > epsilon;
  const normal = { x: bestAxis.x, y: bestAxis.y };
  const mtv = scale(normal, penetration);
  const contactPoint = estimateContactPoint(first, second);
  return { contact: true, touching, overlapping, penetration, normal, mtv, contactPoint };
}

function closestPointOnSegment(point, segStart, segEnd) {
  const seg = sub(segEnd, segStart);
  const lenSq = dot(seg, seg);
  if (lenSq <= EPSILON) return { x: segStart.x, y: segStart.y };
  const t = Math.max(0, Math.min(1, dot(sub(point, segStart), seg) / lenSq));
  return add(segStart, scale(seg, t));
}

function obbClosestPair(first, second) {
  const polyA = counterCorners(first.pose, first.length, first.width);
  const polyB = counterCorners(second.pose, second.length, second.width);
  let bestDistance = Infinity;
  let bestA = polyA[0];
  let bestB = polyB[0];

  for (let i = 0; i < 4; i++) {
    const aStart = polyA[i], aEnd = polyA[(i + 1) % 4];
    const bStart = polyB[i], bEnd = polyB[(i + 1) % 4];
    for (let j = 0; j < 4; j++) {
      const onB = closestPointOnSegment(polyA[j], bStart, bEnd);
      const distAB = Math.hypot(onB.x - polyA[j].x, onB.y - polyA[j].y);
      if (distAB < bestDistance) {
        bestDistance = distAB;
        bestA = polyA[j];
        bestB = onB;
      }
      const onA = closestPointOnSegment(polyB[j], aStart, aEnd);
      const distBA = Math.hypot(polyB[j].x - onA.x, polyB[j].y - onA.y);
      if (distBA < bestDistance) {
        bestDistance = distBA;
        bestA = onA;
        bestB = polyB[j];
      }
    }
  }
  return { distance: bestDistance, pointA: bestA, pointB: bestB };
}

function continuousNonRotatingSat(a0, a1, b0, b1) {
  const fA = forwardVector(a0.pose.rotation);
  const rA = rightVector(a0.pose.rotation);
  const fB = forwardVector(b0.pose.rotation);
  const rB = rightVector(b0.pose.rotation);
  const d0 = sub(b0.pose, a0.pose);
  const vRel = sub(sub(b1.pose, b0.pose), sub(a1.pose, a0.pose));

  let tEnter = 0;
  let tExit = 1;

  for (const axis of [fA, rA, fB, rB]) {
    const extentA = (a0.length / 2) * Math.abs(dot(axis, fA)) + (a0.width / 2) * Math.abs(dot(axis, rA));
    const extentB = (b0.length / 2) * Math.abs(dot(axis, fB)) + (b0.width / 2) * Math.abs(dot(axis, rB));
    const radius = extentA + extentB + EPSILON;
    const p0 = dot(d0, axis);
    const pv = dot(vRel, axis);

    if (Math.abs(pv) <= EPSILON) {
      if (Math.abs(p0) > radius) return null;
      continue;
    }

    const t1 = (-radius - p0) / pv;
    const t2 = (radius - p0) / pv;
    const lo = Math.min(t1, t2);
    const hi = Math.max(t1, t2);
    tEnter = Math.max(tEnter, lo);
    tExit = Math.min(tExit, hi);
    if (tEnter > tExit) return null;
  }

  return { tEnter: Math.max(0, Math.min(1, tEnter)), tExit: Math.max(0, Math.min(1, tExit)) };
}

function refineContactBracket(a0, a1, b0, b1, lo, hi, hitPoseA, hitPoseB, hitContact, iterations) {
  let low = lo;
  let high = hi;
  let poseA = hitPoseA;
  let poseB = hitPoseB;
  let contact = hitContact;
  for (let iter = 0; iter < iterations; iter++) {
    const mid = (low + high) / 2;
    const midA = interpolatePose(a0.pose, a1.pose, mid);
    const midB = interpolatePose(b0.pose, b1.pose, mid);
    const midContact = obbContact(
      { pose: midA, length: a0.length, width: a0.width },
      { pose: midB, length: b0.length, width: b0.width }
    );
    if (midContact.contact) {
      high = mid;
      poseA = midA;
      poseB = midB;
      contact = midContact;
    } else {
      low = mid;
    }
  }
  return { t: high, poseA, poseB, contact };
}

/**
 * Detect earliest swept OBB contact between two counters moving linearly/rotationally
 * from start to end over t in [0, 1]. Target end pose defaults to target start pose.
 * Uses exact continuous SAT for non-rotating paths and conservative interval advancement
 * for rotating paths so contacts occurring between coarse samples are never missed.
 */
export function detectSweptContact({
  startA,
  endA,
  lengthA = 1,
  widthA = 0.5,
  startB,
  endB = startB,
  lengthB = 1,
  widthB = 0.5,
  step = 0.05,
  iterations = 16
}) {
  finite(step, "Sweep step", { min: Number.EPSILON });
  finite(iterations, "Sweep iterations", { min: 1, max: 64, integer: true });
  const a0 = normalizeCounter({ pose: startA, length: lengthA, width: widthA }, "Start A");
  const a1 = normalizeCounter({ pose: endA, length: lengthA, width: widthA }, "End A");
  const b0 = normalizeCounter({ pose: startB, length: lengthB, width: widthB }, "Start B");
  const b1 = normalizeCounter({ pose: endB, length: lengthB, width: widthB }, "End B");

  const initial = obbContact(a0, b0);
  if (initial.contact) {
    return {
      hit: true,
      t: 0,
      initialOverlap: true,
      poseA: a0.pose,
      poseB: b0.pose,
      contact: initial
    };
  }

  const rotA = Math.abs(normalizeAngle(a1.pose.rotation - a0.pose.rotation + 180) - 180);
  const rotB = Math.abs(normalizeAngle(b1.pose.rotation - b0.pose.rotation + 180) - 180);

  // Exact continuous SAT when neither counter rotates.
  if (rotA <= EPSILON && rotB <= EPSILON) {
    const interval = continuousNonRotatingSat(a0, a1, b0, b1);
    if (!interval) {
      return {
        hit: false,
        t: null,
        initialOverlap: false,
        poseA: a1.pose,
        poseB: b1.pose,
        contact: null
      };
    }
    let t = interval.tEnter;
    let poseA = interpolatePose(a0.pose, a1.pose, t);
    let poseB = interpolatePose(b0.pose, b1.pose, t);
    let contact = obbContact(
      { pose: poseA, length: a0.length, width: a0.width },
      { pose: poseB, length: b0.length, width: b0.width }
    );
    if (!contact.contact) {
      // Handle boundary floating-point rounding by nudging inside [tEnter, tExit].
      t = Math.min(interval.tExit, (interval.tEnter + interval.tExit) / 2);
      poseA = interpolatePose(a0.pose, a1.pose, t);
      poseB = interpolatePose(b0.pose, b1.pose, t);
      contact = obbContact(
        { pose: poseA, length: a0.length, width: a0.width },
        { pose: poseB, length: b0.length, width: b0.width }
      );
      if (contact.contact) {
        const refined = refineContactBracket(a0, a1, b0, b1, interval.tEnter, t, poseA, poseB, contact, iterations);
        return { hit: true, t: refined.t, initialOverlap: false, poseA: refined.poseA, poseB: refined.poseB, contact: refined.contact };
      }
      return {
        hit: false,
        t: null,
        initialOverlap: false,
        poseA: a1.pose,
        poseB: b1.pose,
        contact: null
      };
    }
    return { hit: true, t, initialOverlap: false, poseA, poseB, contact };
  }

  // Directional conservative interval advancement for rotating paths using relative translation.
  const vRel = sub(sub(b1.pose, b0.pose), sub(a1.pose, a0.pose));
  const relDist = Math.hypot(vRel.x, vRel.y);
  const radA = Math.hypot(a0.length / 2, a0.width / 2);
  const radB = Math.hypot(b0.length / 2, b0.width / 2);
  const rotSpeedBound = radians(rotA) * radA + radians(rotB) * radB;
  const maxClosingSpeed = relDist + rotSpeedBound;
  if (maxClosingSpeed <= EPSILON) {
    return {
      hit: false,
      t: null,
      initialOverlap: false,
      poseA: a1.pose,
      poseB: b1.pose,
      contact: null
    };
  }

  const minAdvance = 1e-6;
  const maxSteps = 4096;
  let t = 0;
  let prevT = 0;
  let reachedEnd = false;

  for (let count = 0; count < maxSteps; count++) {
    const poseA = interpolatePose(a0.pose, a1.pose, t);
    const poseB = interpolatePose(b0.pose, b1.pose, t);
    const boxA = { pose: poseA, length: a0.length, width: a0.width };
    const boxB = { pose: poseB, length: b0.length, width: b0.width };
    const probe = obbContact(boxA, boxB);
    if (probe.contact) {
      if (t > prevT) {
        const refined = refineContactBracket(a0, a1, b0, b1, prevT, t, poseA, poseB, probe, iterations);
        return { hit: true, t: refined.t, initialOverlap: false, poseA: refined.poseA, poseB: refined.poseB, contact: refined.contact };
      }
      return { hit: true, t, initialOverlap: false, poseA, poseB, contact: probe };
    }
    if (t >= 1) {
      reachedEnd = true;
      break;
    }
    const { distance, pointA, pointB } = obbClosestPair(boxA, boxB);
    let directionalSpeed = maxClosingSpeed;
    if (distance > EPSILON) {
      const dir = { x: (pointB.x - pointA.x) / distance, y: (pointB.y - pointA.y) / distance };
      directionalSpeed = Math.max(0, -dot(vRel, dir)) + rotSpeedBound;
    }
    const dt = directionalSpeed <= EPSILON ? 1 - t : Math.max(distance / directionalSpeed, minAdvance);
    prevT = t;
    t = Math.min(1, t + dt);
  }

  // Fallback: if the advancement budget was exhausted before t = 1, resolve the remaining
  // interval (prevT, 1] via dense sampling + binary refinement instead of reporting a false miss.
  if (!reachedEnd) {
    const remaining = Math.max(0, 1 - prevT);
    const tailSamples = Math.max(
      1,
      Math.ceil((relDist * remaining) / step),
      Math.ceil(((rotA + rotB) * remaining) / 5),
      16
    );
    let tailPrev = prevT;
    for (let i = 1; i <= tailSamples; i++) {
      const tailT = i === tailSamples ? 1 : prevT + (remaining * i) / tailSamples;
      const poseA = interpolatePose(a0.pose, a1.pose, tailT);
      const poseB = interpolatePose(b0.pose, b1.pose, tailT);
      const probe = obbContact(
        { pose: poseA, length: a0.length, width: a0.width },
        { pose: poseB, length: b0.length, width: b0.width }
      );
      if (probe.contact) {
        const refined = refineContactBracket(a0, a1, b0, b1, tailPrev, tailT, poseA, poseB, probe, iterations);
        return { hit: true, t: refined.t, initialOverlap: false, poseA: refined.poseA, poseB: refined.poseB, contact: refined.contact };
      }
      tailPrev = tailT;
    }
  }

  return {
    hit: false,
    t: null,
    initialOverlap: false,
    poseA: a1.pose,
    poseB: b1.pose,
    contact: null
  };
}

/**
 * Determine the physical counter facing ("front" | "right" | "rear" | "left")
 * struck at a given tabletop contact point, breaking exact corner ties via outwardNormal.
 */
export function classifyImpactFace(counterInput, contactPoint, outwardNormal = null) {
  const counter = normalizeCounter(counterInput, "Counter");
  finite(contactPoint?.x, "Contact point x");
  finite(contactPoint?.y, "Contact point y");
  const f = forwardVector(counter.pose.rotation);
  const r = rightVector(counter.pose.rotation);
  const offset = sub(contactPoint, counter.pose);
  const uF = dot(offset, f) / (counter.length / 2);
  const uR = dot(offset, r) / (counter.width / 2);

  if (Math.abs(uF) > Math.abs(uR) + 1e-6) return uF >= 0 ? "front" : "rear";
  if (Math.abs(uR) > Math.abs(uF) + 1e-6) return uR >= 0 ? "right" : "left";

  if (outwardNormal !== null && outwardNormal !== undefined) {
    const normalX = finite(outwardNormal?.x, "Outward normal x");
    const normalY = finite(outwardNormal?.y, "Outward normal y");
    const validNormal = { x: normalX, y: normalY };
    const nF = dot(validNormal, f);
    const nR = dot(validNormal, r);
    if (Math.abs(nF) >= Math.abs(nR)) return nF >= 0 ? "front" : "rear";
    return nR >= 0 ? "right" : "left";
  }
  return uF >= 0 ? "front" : "rear";
}

/** The heading a counter travels along: its facing, or the reverse when backing up. */
export function travelHeadingOf(pose, speed) {
  return resolveTravelHeading(pose, speed, null);
}

function resolveTravelHeading(pose, speed, explicitHeading) {
  if (explicitHeading !== undefined && explicitHeading !== null) {
    return normalizeAngle(finite(explicitHeading, "Travel heading"));
  }
  return speed < 0 ? normalizeAngle(pose.rotation + 180) : pose.rotation;
}

function leadingEndFace(pose, travelHeading) {
  const alignment = dot(forwardVector(pose.rotation), forwardVector(travelHeading));
  return alignment < -1e-6 ? "rear" : "front";
}

/**
 * Classify collision type ("head-on" | "rear-end" | "t-bone" | "sideswipe"),
 * physical impact faces, relative travel angle, opposite-direction flag, and rammer.
 */
export function classifyCollision(firstInput, secondInput, {
  speedA = 0,
  speedB = 0,
  travelHeadingA = null,
  travelHeadingB = null
} = {}) {
  finite(speedA, "Speed A");
  finite(speedB, "Speed B");
  const first = normalizeCounter(firstInput, "First counter");
  const second = normalizeCounter(secondInput, "Second counter");
  const contact = obbContact(first, second);
  if (!contact.contact) {
    throw new RangeError("Counters must be in contact to classify a collision.");
  }

  const faceA = classifyImpactFace(first, contact.contactPoint, contact.normal);
  const faceB = classifyImpactFace(second, contact.contactPoint, scale(contact.normal, -1));
  const headingA = resolveTravelHeading(first.pose, speedA, travelHeadingA);
  const headingB = resolveTravelHeading(second.pose, speedB, travelHeadingB);
  const relativeHeading = Math.abs(normalizeAngle(headingB - headingA + 180) - 180);
  const opposite = relativeHeading > 90 + 1e-6;

  const isSide = face => face === "left" || face === "right";
  const leadingA = leadingEndFace(first.pose, headingA);
  const trailingA = leadingA === "front" ? "rear" : "front";
  const leadingB = leadingEndFace(second.pose, headingB);
  const trailingB = leadingB === "front" ? "rear" : "front";

  let type;
  let rammer = null;

  if (isSide(faceA) && isSide(faceB)) {
    type = "sideswipe";
  } else if (!isSide(faceA) && isSide(faceB)) {
    type = "t-bone";
    rammer = "A";
  } else if (isSide(faceA) && !isSide(faceB)) {
    type = "t-bone";
    rammer = "B";
  } else if (faceA === leadingA && faceB === leadingB) {
    type = "head-on";
  } else if (faceA === leadingA && faceB === trailingB) {
    type = "rear-end";
    rammer = "A";
  } else if (faceB === leadingB && faceA === trailingA) {
    type = "rear-end";
    rammer = "B";
  } else {
    type = opposite ? "head-on" : "rear-end";
    if (type === "rear-end") {
      const toB = sub(second.pose, first.pose);
      const projA = dot(forwardVector(headingA), toB);
      const projB = dot(forwardVector(headingB), scale(toB, -1));
      if (projA > projB + 1e-6) {
        rammer = "A";
      } else if (projB > projA + 1e-6) {
        rammer = "B";
      } else if (Math.abs(speedA) > Math.abs(speedB) + 1e-6) {
        rammer = "A";
      } else if (Math.abs(speedB) > Math.abs(speedA) + 1e-6) {
        rammer = "B";
      } else {
        rammer = null;
      }
    }
  }

  const headingAngleToNormal = (heading, normalVec) => {
    const clamped = Math.max(-1, Math.min(1, Math.abs(dot(forwardVector(heading), normalVec))));
    return Math.acos(clamped) * 180 / Math.PI;
  };
  const impactAngle = rammer === "A"
    ? headingAngleToNormal(headingA, contact.normal)
    : rammer === "B"
    ? headingAngleToNormal(headingB, scale(contact.normal, -1))
    : (headingAngleToNormal(headingA, contact.normal) + headingAngleToNormal(headingB, scale(contact.normal, -1))) / 2;

  return {
    type,
    faceA,
    faceB,
    rammer,
    opposite,
    relativeHeading,
    impactAngle,
    travelHeadingA: headingA,
    travelHeadingB: headingB,
    contact
  };
}

/**
 * Separate two overlapping (or touching) counters along the SAT minimum translation vector.
 * shareA in [0, 1] controls how much of the separation is applied to first (remainder to second).
 */
export function separateCounters(firstInput, secondInput, { shareA = 0.5, clearance = 0 } = {}) {
  finite(shareA, "Separation share A", { min: 0, max: 1 });
  nonnegative(clearance, "Separation clearance");
  const first = normalizeCounter(firstInput, "First counter");
  const second = normalizeCounter(secondInput, "Second counter");
  const contact = obbContact(first, second);

  if (!contact.contact) {
    return {
      poseA: { ...first.pose },
      poseB: { ...second.pose },
      distance: 0,
      dxA: 0,
      dyA: 0,
      dxB: 0,
      dyB: 0,
      normal: null
    };
  }

  const distance = contact.penetration + clearance;
  const shareB = 1 - shareA;
  const dxA = (-contact.normal.x * distance * shareA) || 0;
  const dyA = (-contact.normal.y * distance * shareA) || 0;
  const dxB = (contact.normal.x * distance * shareB) || 0;
  const dyB = (contact.normal.y * distance * shareB) || 0;

  return {
    poseA: { x: first.pose.x + dxA, y: first.pose.y + dyA, rotation: first.pose.rotation },
    poseB: { x: second.pose.x + dxB, y: second.pose.y + dyB, rotation: second.pose.rotation },
    distance,
    dxA,
    dyA,
    dxB,
    dyB,
    normal: contact.normal
  };
}

/**
 * Compute post-collision conforming separation and deflection poses for two counters in contact.
 * Guarantees non-overlapping output poses (penetration <= 1e-7).
 */
export function conformCollisionPoses(firstInput, secondInput, {
  speedA = 0,
  speedB = 0,
  finalSpeedA = null,
  finalSpeedB = null,
  travelHeadingA = null,
  travelHeadingB = null,
  type = null,
  pushDistance = 0,
  clearance = 0,
  shareA = null,
  followThrough = false,
  deflectionAngle = 0
} = {}) {
  nonnegative(pushDistance, "Push distance");
  nonnegative(clearance, "Clearance");
  finite(deflectionAngle, "Deflection angle", { min: -180, max: 180 });
  if (finalSpeedA !== null) nonnegative(finalSpeedA, "Final speed A");
  if (finalSpeedB !== null) nonnegative(finalSpeedB, "Final speed B");

  const first = normalizeCounter(firstInput, "First counter");
  const second = normalizeCounter(secondInput, "Second counter");
  const classified = classifyCollision(first, second, { speedA, speedB, travelHeadingA, travelHeadingB });
  const collisionType = type !== null ? choice(type, COLLISION_TYPES, "collision type") : classified.type;

  const effectiveShareA = shareA !== null
    ? finite(shareA, "Separation share A", { min: 0, max: 1 })
    : (speedA === 0 && speedB !== 0) ? 0
    : (speedB === 0 && speedA !== 0) ? 1
    : 0.5;

  const separated = separateCounters(first, second, { shareA: effectiveShareA, clearance });
  let poseA = { ...separated.poseA };
  let poseB = { ...separated.poseB };

  const postSpeedA = finalSpeedA ?? Math.abs(speedA);
  const postSpeedB = finalSpeedB ?? Math.abs(speedB);
  const normal = classified.contact.normal;

  let pushed = "none";
  let pushAxis = { x: normal.x, y: normal.y };
  let leverArm = 0;
  let yawDirection = 0;

  if (collisionType === "t-bone") {
    const rammer = classified.rammer ?? (Math.abs(speedA) >= Math.abs(speedB) ? "A" : "B");
    pushed = rammer === "A" ? "B" : "A";
    const ramHeading = rammer === "A" ? classified.travelHeadingA : classified.travelHeadingB;
    pushAxis = forwardVector(ramHeading);
    const pushNormal = pushed === "B" ? normal : scale(normal, -1);
    if (dot(pushAxis, pushNormal) < 0) pushAxis = scale(pushAxis, -1);

    const struckPose = pushed === "B" ? second.pose : first.pose;
    const armOffset = sub(classified.contact.contactPoint, struckPose);
    leverArm = dot(armOffset, forwardVector(struckPose.rotation));
    const torque = cross(armOffset, pushAxis);
    yawDirection = Math.abs(torque) <= 1e-6 ? 0 : Math.sign(torque);
  } else if (collisionType === "rear-end") {
    const rammer = classified.rammer ?? (Math.abs(speedA) >= Math.abs(speedB) ? "A" : "B");
    pushed = rammer === "A" ? "B" : "A";
    const ramHeading = rammer === "A" ? classified.travelHeadingA : classified.travelHeadingB;
    pushAxis = forwardVector(ramHeading);
    const pushNormal = pushed === "B" ? normal : scale(normal, -1);
    if (dot(pushAxis, pushNormal) < 0) pushAxis = scale(pushAxis, -1);
  } else if (collisionType === "head-on") {
    if (postSpeedA > postSpeedB + 1e-6) {
      pushed = "B";
      pushAxis = forwardVector(classified.travelHeadingA);
      if (dot(pushAxis, normal) < 0) pushAxis = scale(pushAxis, -1);
    } else if (postSpeedB > postSpeedA + 1e-6) {
      pushed = "A";
      pushAxis = forwardVector(classified.travelHeadingB);
      if (dot(pushAxis, scale(normal, -1)) < 0) pushAxis = scale(pushAxis, -1);
    } else if (pushDistance > 0) {
      pushed = "both";
      pushAxis = { x: normal.x, y: normal.y };
    }
  } else if (collisionType === "sideswipe") {
    if (pushDistance > 0) {
      pushed = "both";
      pushAxis = { x: normal.x, y: normal.y };
    }
  }

  if (pushDistance > 0) {
    if (pushed === "B") {
      poseB = { ...poseB, x: poseB.x + pushAxis.x * pushDistance, y: poseB.y + pushAxis.y * pushDistance };
      if (followThrough) {
        poseA = { ...poseA, x: poseA.x + pushAxis.x * pushDistance, y: poseA.y + pushAxis.y * pushDistance };
      }
    } else if (pushed === "A") {
      poseA = { ...poseA, x: poseA.x + pushAxis.x * pushDistance, y: poseA.y + pushAxis.y * pushDistance };
      if (followThrough) {
        poseB = { ...poseB, x: poseB.x + pushAxis.x * pushDistance, y: poseB.y + pushAxis.y * pushDistance };
      }
    } else if (pushed === "both") {
      const half = pushDistance / 2;
      poseA = { ...poseA, x: poseA.x - pushAxis.x * half, y: poseA.y - pushAxis.y * half };
      poseB = { ...poseB, x: poseB.x + pushAxis.x * half, y: poseB.y + pushAxis.y * half };
    }
  }

  if (deflectionAngle !== 0) {
    if (pushed === "B") {
      poseB = { ...poseB, rotation: normalizeAngle(poseB.rotation + deflectionAngle) };
    } else if (pushed === "A") {
      poseA = { ...poseA, rotation: normalizeAngle(poseA.rotation + deflectionAngle) };
    } else {
      poseA = { ...poseA, rotation: normalizeAngle(poseA.rotation - deflectionAngle / 2) };
      poseB = { ...poseB, rotation: normalizeAngle(poseB.rotation + deflectionAngle / 2) };
    }
  }

  // Final guard: guarantee zero interior overlap after any displacement or deflection rotation.
  const postCheck = obbContact(
    { pose: poseA, length: first.length, width: first.width },
    { pose: poseB, length: second.length, width: second.width }
  );
  if (postCheck.overlapping || (clearance > 0 && postCheck.contact)) {
    const finalShareA = pushed === "B" ? 0 : pushed === "A" ? 1 : 0.5;
    const resolved = separateCounters(
      { pose: poseA, length: first.length, width: first.width },
      { pose: poseB, length: second.length, width: second.width },
      { shareA: finalShareA, clearance }
    );
    poseA = resolved.poseA;
    poseB = resolved.poseB;
  }

  const finalContact = obbContact(
    { pose: poseA, length: first.length, width: first.width },
    { pose: poseB, length: second.length, width: second.width }
  );

  return {
    type: collisionType,
    faceA: classified.faceA,
    faceB: classified.faceB,
    rammer: classified.rammer,
    opposite: classified.opposite,
    relativeHeading: classified.relativeHeading,
    impactAngle: classified.impactAngle,
    poseA,
    poseB,
    separation: {
      distance: separated.distance,
      dxA: separated.dxA,
      dyA: separated.dyA,
      dxB: separated.dxB,
      dyB: separated.dyB
    },
    deflection: {
      axis: pushAxis,
      pushDistance,
      pushed,
      leverArm,
      yawDirection,
      deflectionAngle
    },
    contact: finalContact
  };
}

/**
 * End-to-end deterministic collision geometry pipeline:
 * swept contact detection -> impact face & type classification -> conforming post-collision poses.
 */
export function resolveCollisionGeometry({
  startA,
  endA,
  lengthA = 1,
  widthA = 0.5,
  startB,
  endB = startB,
  lengthB = 1,
  widthB = 0.5,
  speedA = 0,
  speedB = 0,
  finalSpeedA = null,
  finalSpeedB = null,
  travelHeadingA = null,
  travelHeadingB = null,
  pushDistance = 0,
  clearance = 0,
  shareA = null,
  followThrough = false,
  deflectionAngle = 0,
  step = 0.05,
  iterations = 16
}) {
  const sweep = detectSweptContact({
    startA,
    endA,
    lengthA,
    widthA,
    startB,
    endB,
    lengthB,
    widthB,
    step,
    iterations
  });

  if (!sweep.hit) {
    return {
      hit: false,
      t: null,
      initialOverlap: false,
      contactPoseA: null,
      contactPoseB: null,
      poseA: sweep.poseA,
      poseB: sweep.poseB,
      classification: null,
      conforming: null
    };
  }

  const conformed = conformCollisionPoses(
    { pose: sweep.poseA, length: lengthA, width: widthA },
    { pose: sweep.poseB, length: lengthB, width: widthB },
    {
      speedA,
      speedB,
      finalSpeedA,
      finalSpeedB,
      travelHeadingA,
      travelHeadingB,
      pushDistance,
      clearance,
      shareA,
      followThrough,
      deflectionAngle
    }
  );

  return {
    hit: true,
    t: sweep.t,
    initialOverlap: sweep.initialOverlap,
    contactPoseA: sweep.poseA,
    contactPoseB: sweep.poseB,
    poseA: conformed.poseA,
    poseB: conformed.poseB,
    classification: {
      type: conformed.type,
      faceA: conformed.faceA,
      faceB: conformed.faceB,
      rammer: conformed.rammer,
      opposite: conformed.opposite,
      relativeHeading: conformed.relativeHeading,
      impactAngle: conformed.impactAngle
    },
    conforming: {
      separation: conformed.separation,
      deflection: conformed.deflection,
      contact: conformed.contact
    }
  };
}
