// SPDX-License-Identifier: GPL-3.0-only
import { finite, nonnegative } from "./validation.mjs";

export const normalizeAngle = angle => ((angle % 360) + 360) % 360;
const radians = angle => angle * Math.PI / 180;
const vector = heading => ({ x: Math.sin(radians(heading)), y: -Math.cos(radians(heading)) });
const translate = (pose, forward, right = 0) => {
  const f = vector(pose.rotation), r = vector(pose.rotation + 90);
  return { ...pose, x: pose.x + f.x * forward + r.x * right, y: pose.y + f.y * forward + r.y * right };
};

// A point `forward` inches ahead of the counter centre and `right` inches to its right.
export const counterPoint = (pose, forward, right = 0) => { const { x, y } = translate(pose, forward, right); return { x, y }; };

// Pose uses the counter center, north at zero degrees, clockwise-positive rotation.
export function turnAtCorner(pose, angle, length = 1, width = 0.5, front = false) {
  finite(angle, "Turn angle");
  const pivot = translate(pose, (front ? 1 : -1) * length / 2, Math.sign(angle) * width / 2);
  const a = radians(angle), dx = pose.x - pivot.x, dy = pose.y - pivot.y;
  return { ...pose, x: pivot.x + dx * Math.cos(a) - dy * Math.sin(a), y: pivot.y + dx * Math.sin(a) + dy * Math.cos(a), rotation: normalizeAngle(pose.rotation + angle) };
}

// A counter longer than a car's one inch maneuvers as its front inch does (Compendium 1990 p. 18: the maneuver
// pictures show the front inch of an oversized vehicle). `move` is applied to a one-inch counter laid over the front
// inch, and the long counter is put back with its front inch where that counter ends.
export const CAR_LENGTH = 1;
// The one test of "longer than a car", shared by everything that hands a move to `byFrontInch`.
export const isLongCounter = length => length > CAR_LENGTH + 1e-9;
export function byFrontInch(pose, length, move) {
  if (!isLongCounter(length)) return move(pose, length);
  const lead = (length - CAR_LENGTH) / 2;
  return translate(move(translate(pose, lead), CAR_LENGTH), -lead);
}

export function movementPreview(pose, { kind = "straight", distance = 1, angle = 0, drift = 0.25, reverse = false, length = 1, width = 0.5 }) {
  for (const value of [pose.x, pose.y, pose.rotation, angle, drift]) finite(value, "Geometry value");
  nonnegative(distance, "Distance");
  finite(length, "Length", { min: Number.EPSILON }); finite(width, "Width", { min: Number.EPSILON });
  if (isLongCounter(length)) return byFrontInch(pose, length, (front, inch) => movementPreview(front, { kind, distance, angle, drift, reverse, length: inch, width }));
  let result = translate(pose, (reverse ? -1 : 1) * distance, kind === "drift" ? drift : ["swerve","controlledSwerve"].includes(kind) ? -Math.sign(angle) * 0.25 : 0);
  if (["bend", "swerve", "pivot", "controlledSkid", "controlledSwerve"].includes(kind)) result = turnAtCorner(result, angle, length, width, reverse);
  return result;
}

export function counterCorners(pose, length = 1, width = 0.5) {
  return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([f,r]) => translate(pose, f * length / 2, r * width / 2));
}

export function overlaps(first, second) {
  for (const polygon of [first, second]) for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const axis = { x: a.y - b.y, y: b.x - a.x };
    const project = points => points.map(point => point.x * axis.x + point.y * axis.y);
    const p = project(first), q = project(second);
    if (Math.max(...p) < Math.min(...q) || Math.max(...q) < Math.min(...p)) return false;
  }
  return true;
}

export function targetBearing(source, target) {
  return normalizeAngle(Math.atan2(target.x - source.x, source.y - target.y) * 180 / Math.PI - source.rotation);
}

// Corner-to-corner diagonal arc half-width in degrees for a rectangular counter of `length` by `width`
// (Deluxe 1985 p. 14; Classic 1990 p. 25; Compendium 2e 1990 pp. 28, 64; Classic 2014 p. 25).
// Front and rear span ±atan2(width, length); left and right span ±atan2(length, width).
export function arcHalfWidth(mount, length, width) {
  finite(length, "Counter length", { min: Number.EPSILON });
  finite(width, "Counter width", { min: Number.EPSILON });
  if (mount === "front" || mount === "rear") return Math.atan2(width, length) * 180 / Math.PI;
  if (mount === "left" || mount === "right") return Math.atan2(length, width) * 180 / Math.PI;
  return 0;
}

// Which of a rectangular counter's four diagonal arcs holds `target` (defaults to ±45° when no dimensions are given).
// Exact diagonal ties within 1e-8° consistently resolve to front/rear rather than flipping under rotation rounding.
export function arcFacing(source, target, dimensions) {
  const angle = targetBearing(source, target);
  const front = dimensions?.length !== undefined || dimensions?.width !== undefined
    ? arcHalfWidth("front", dimensions.length, dimensions.width)
    : 45;
  return angle <= front + 1e-8 || angle >= 360 - front - 1e-8 ? "front"
    : angle < 180 - front - 1e-8 ? "right"
    : angle <= 180 + front + 1e-8 ? "rear"
    : "left";
}

export function inArc(source, target, mount, halfWidth = 45) {
  // Either of a bus's two turrets (module/rules/turrets.mjs).
  if (mount === "turret" || mount === "turretBack") return true;
  const heading = { front: 0, right: 90, rear: 180, left: 270 }[mount];
  if (heading === undefined) return false;
  let limit;
  if (halfWidth && typeof halfWidth === "object") {
    if (halfWidth.halfWidth !== undefined) limit = finite(halfWidth.halfWidth, "Arc half-width", { min: 0 });
    else if (halfWidth.length !== undefined || halfWidth.width !== undefined) limit = arcHalfWidth(mount, halfWidth.length, halfWidth.width);
    else limit = 45;
  } else {
    limit = finite(halfWidth, "Arc half-width", { min: 0 });
  }
  const angle = normalizeAngle(targetBearing(source, target) - heading + 180) - 180;
  return Math.abs(angle) <= limit + 1e-8;
}

export function sweptPoses(start,end,step=0.05) {
  const delta=normalizeAngle(end.rotation-start.rotation+180)-180;
  const count=Math.max(1,Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/step),Math.ceil(Math.abs(delta)/5));
  return Array.from({length:count+1},(_,index)=>{const t=index/count;return{x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t,rotation:normalizeAngle(start.rotation+delta*t)};});
}

export function rayIntersection(origin, polygon) {
  const direction=vector(origin.rotation),cross=(a,b)=>a.x*b.y-a.y*b.x;
  let nearest=Infinity;
  for(let index=0;index<polygon.length;index++) {
    const a=polygon[index],b=polygon[(index+1)%polygon.length],edge={x:b.x-a.x,y:b.y-a.y},offset={x:a.x-origin.x,y:a.y-origin.y};
    const denominator=cross(direction,edge);if(Math.abs(denominator)<1e-10)continue;
    const distance=cross(offset,edge)/denominator,along=cross(offset,direction)/denominator;
    if(distance>=0&&along>=0&&along<=1)nearest=Math.min(nearest,distance);
  }
  return nearest;
}
