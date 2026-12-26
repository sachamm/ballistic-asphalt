// SPDX-License-Identifier: GPL-3.0-only
// Classic p. 22: a vehicle colliding with a fixed object that has a damage
// point (DP) rating. Pure rules; callers pass counters in tabletop inches and
// the obstacle polygon from terrain-scene's Region conversion.
import { counterCorners } from "./geometry.mjs";
import { polygonsOverlapInterior, fixedObstacleImpact, ditchCrossingResult, OBSTACLE_DMS, DEFAULT_OBSTACLE_DM, obstacleDmLabel } from "./terrain.mjs";
import { ramDice, temporarySpeed, damageModifier } from "./collision.mjs";
import { choice, finite, nonnegative } from "./validation.mjs";
import { sceneTerrainRegions } from "./terrain-scene.mjs";
import { arenaWallCrash, ARENA_WALL_LABELS } from "./arena-walls.mjs";

export const FIXED_OBSTACLE_TYPES = ["head-on", "sideswipe"];
export const AUTOMATIC = "auto";
export { OBSTACLE_DMS, DEFAULT_OBSTACLE_DM };
// Counters stopped by movement rest at the boundary found by bisection; a gap
// this small (tabletop inches) still counts as touching.
export const TOUCH_TOLERANCE = 1e-6;

/**
 * The contact tolerance for a counter read from its saved scene position.
 * Foundry v14 saves a Token's x and y as whole pixels, so a counter stopped
 * exactly at an obstacle can be saved up to half a pixel away on each axis:
 * at most √½ pixel in all. That gap, in tabletop inches at the scene's pixels
 * per inch, still counts as touching. It is far below the ¼-inch movement
 * step (25 px on a 100 px-per-inch scene), so a counter one step short never
 * counts. Terrain zones (#106) test overlap of the same saved poses with no
 * tolerance; an obstacle's boundary is where a stopped counter rests, so only
 * this one rounding gap is allowed. TOUCH_TOLERANCE is added as a margin, so a
 * gap of exactly √½ pixel is not lost to floating-point error.
 */
export function savedPositionTolerance(pixelsPerInch) {
  finite(pixelsPerInch, "Pixels per inch", { min: Number.MIN_VALUE });
  return Math.SQRT1_2 / pixelsPerInch + TOUCH_TOLERANCE;
}

// Shared refusal texts: the record sheet explains its disabled control with
// exactly the message the command would give.
export const NO_FIXED_OBSTACLE = "No fixed-obstacle Region is on this counter's scene and level. Tag a Region as a fixed obstacle with its DP first.";
// Sacha's ruling of 2026-12-25: the DM is the obstacle's own, saved on its Region (1 when none is set), so a
// collision no longer takes one. A command that still sends a different DM is told where it now lives.
export const obstacleDmMismatch = (sent, saved) => `This collision was sent obstacle DM ${sent}, but the obstacle's DM is ${saved}, set on its Region (1 when none is set). A collision no longer takes a DM: change it on the Region's terrain form, or leave it out.`;
export const SIDESWIPE_SIDE_REQUIRED = "Select the side (left or right) that scrapes the obstacle.";
export const UNSUPPORTED_OBSTACLES = "The fixed-obstacle Regions on this counter's scene and level cannot be used as drawn. Redraw each as one rectangle or polygon (see the listed reasons).";
export const CHOOSE_OBSTACLE = "Choose a fixed-obstacle Region on this counter's scene and level.";
export const STATIONARY_VEHICLE = "A stationary vehicle does not collide with a fixed obstacle; there is no collision speed.";
// Sacha's ruling of 2026-12-25 makes a ramplate work against fixed objects; it names no ditch wall or rubble,
// so a ramplate impact with those stays with the GM.
export const RAMPLATE_NOT_AUTOMATED = "A ram plate works against vehicles (Classic p. 57) and, by Sacha's ruling of 2026-12-25, fixed objects. A ram plate impact with a ditch wall or rubble is not covered, so it is not automated. The GM adjudicates it with the damage tools.";

// The Region kinds the fixed-obstacle collision resolves: a DP-rated fixed obstacle, and a crash barrier (#12).
export const FIXED_OBSTACLE_KINDS = Object.freeze(["fixedObstacle", "crashBarrier"]);

/**
 * Fixed-obstacle choices among saved Region sources ({id,name,terrain}) on a
 * counter's scene and level. The command and the record sheet share it, so
 * the sheet's unavailable state carries the command's own refusal.
 */
export function fixedObstacleChoices(sources) {
  const tagged = (Array.isArray(sources) ? sources : []).filter(source => FIXED_OBSTACLE_KINDS.includes(source?.terrain?.kind));
  // An obstacle whose shape or data cannot be converted is listed with the
  // reason the command would give, not offered for selection.
  const unsupported = [], options = [];
  for (const source of tagged) {
    const {regions,unsupported:[problem]} = sceneTerrainRegions([source], 1);
    if (!problem && !regions.length) continue;
    if (problem) unsupported.push(`${problem.name}: ${problem.reason}`);
    else options.push({ value: source.id, label: `${source.name || source.id} (${source.terrain.kind === "crashBarrier" ? "crash barrier, does not break" : `${source.terrain.wall ? `${ARENA_WALL_LABELS[source.terrain.wall]}, ` : ""}${source.terrain.dp} DP${source.terrain.dm ? `, DM ${source.terrain.dm}` : ""}`})`, ...(source.terrain.kind === "crashBarrier" ? { unbreakable: true } : {}) });
  }
  if (!options.length && unsupported.length) return { options, unsupported, tagged: true, available: false, status: UNSUPPORTED_OBSTACLES };
  // Same name and DP would be indistinguishable: add the Region id to those labels.
  const counts = options.reduce((map, option) => map.set(option.label, (map.get(option.label) ?? 0) + 1), new Map());
  for (const option of options) if (counts.get(option.label) > 1) option.label = `${option.label} · ${option.value}`;
  return { options, unsupported, tagged: tagged.length > 0, available: options.length > 0, status: options.length ? `${options.length} fixed obstacle${options.length === 1 ? "" : "s"} on this counter's scene and level.` : NO_FIXED_OBSTACLE };
}

/** Parse a printed DM label ("1/3", "2/3", "1"–"20") or the matching number. */
export function obstacleDm(value) {
  const label = obstacleDmLabel(value);
  return label === "1/3" ? 1 / 3 : label === "2/3" ? 2 / 3 : Number(label);
}

function segmentDistance(a, b, c, d) {
  const point = (p, s, e) => {
    const dx = e.x - s.x, dy = e.y - s.y, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / length)) : 0;
    return Math.hypot(p.x - (s.x + t * dx), p.y - (s.y + t * dy));
  };
  const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(point(a, c, d), point(b, c, d), point(c, a, b), point(d, a, b));
}

// Sacha's ruling of 2026-12-25 (issue #22): a vehicle that meets a fixed object's face at 45 degrees or steeper hits
// it head-on; at a shallower angle it scrapes along it.
export const GLANCING_BELOW = 45;
/**
 * How a moving counter ({pose,length,width}) meets an obstacle polygon, from where it stands at contact and the
 * heading it travels along (degrees, north zero, clockwise). The face met is among those within `tolerance` of
 * the nearest: one the counter is driving at from outside if there is one, and the squarest to its travel. A counter stopped at contact may
 * stand a hair inside the outline, where the nearest edge alone would be a side wall it is passing. Returns the collision `type`; the `angle` between the travel and the
 * face (0 along it, 90 square to it); for a scrape the counter `side` the face lies on; `along`, the heading along
 * the face nearest the travel; and the face's nearest `point` to the counter's centre with the unit `normal`
 * from it toward the counter.
 */
export const FACE_TOLERANCE = 0.05;
export function obstacleImpact(counter, travelHeading, polygon, { tolerance = FACE_TOLERANCE } = {}) {
  finite(travelHeading, "Travel heading");
  if (!Array.isArray(polygon) || polygon.length < 3) throw new RangeError("An obstacle needs an outline of three or more points.");
  const corners = counterCorners(counter.pose, counter.length, counter.width), radians = travelHeading * Math.PI / 180;
  const travel = { x: Math.sin(radians), y: -Math.cos(radians) };
  // Twice the outline's signed area: its sign tells which side of an edge is outside.
  const turn = Math.sign(polygon.reduce((sum, a, index) => { const b = polygon[(index + 1) % polygon.length]; return sum + a.x * b.y - b.x * a.y; }, 0)) || 1;
  const faces = [];
  polygon.forEach((a, index) => {
    const b = polygon[(index + 1) % polygon.length], dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (!length) return;
    const gap = Math.min(...corners.map((corner, at) => segmentDistance(corner, corners[(at + 1) % corners.length], a, b)));
    const angle = Math.acos(Math.min(1, Math.abs(dx * travel.x + dy * travel.y) / length)) * 180 / Math.PI;
    // The edge's outward normal is (dy, -dx) for a counter-clockwise outline in these axes, reversed otherwise.
    const approached = (dy * travel.x - dx * travel.y) * turn / length < -1e-9;
    faces.push({ gap, angle, approached, a, dx: dx / length, dy: dy / length, length });
  });
  if (!faces.length) throw new RangeError("An obstacle needs an outline with a length.");
  // Only faces as near as the nearest count; among those, the ones driven at come first.
  const nearest = Math.min(...faces.map(face => face.gap)), close = faces.filter(face => face.gap <= nearest + tolerance);
  const pool = close.some(face => face.approached) ? close.filter(face => face.approached) : close;
  const best = pool.reduce((first, face) => face.angle > first.angle + 1e-9 || (Math.abs(face.angle - first.angle) <= 1e-9 && face.gap < first.gap) ? face : first);
  const centre = counter.pose, reach = Math.max(0, Math.min(best.length, (centre.x - best.a.x) * best.dx + (centre.y - best.a.y) * best.dy));
  const point = { x: best.a.x + best.dx * reach, y: best.a.y + best.dy * reach };
  // The face's own normal on the counter's side, so a counter standing beyond the face's end still lies along it.
  // A centre on the face's own line takes the outline's outward side.
  const across = (centre.x - best.a.x) * -best.dy + (centre.y - best.a.y) * best.dx;
  const normal = Math.abs(across) <= 1e-9 ? { x: best.dy * turn, y: -best.dx * turn } : { x: -best.dy * Math.sign(across), y: best.dx * Math.sign(across) };
  const forward = best.dx * travel.x + best.dy * travel.y >= 0 ? 1 : -1;
  const along = ((Math.atan2(best.dx * forward, -best.dy * forward) * 180 / Math.PI) % 360 + 360) % 360;
  const facing = counter.pose.rotation * Math.PI / 180, right = (point.x - centre.x) * Math.cos(facing) + (point.y - centre.y) * Math.sin(facing);
  const type = best.angle >= GLANCING_BELOW - 1e-9 ? "head-on" : "sideswipe";
  return { type, angle: best.angle, side: type === "sideswipe" ? (right >= 0 ? "right" : "left") : null, along, point, normal };
}
/**
 * Where a counter lies after a scrape turns it along the face (Sacha's ruling of 2026-12-25): flush beside the
 * face, `clearance` away, heading `along` (reversed for a vehicle backing up), then `distance` further along
 * it. Returns the two poses.
 */
export function slideAlongFace(counter, impact, distance, { clearance = 0, reversing = false } = {}) {
  nonnegative(distance, "Slide distance"); nonnegative(clearance, "Slide clearance");
  const off = counter.width / 2 + clearance, radians = impact.along * Math.PI / 180, step = { x: Math.sin(radians), y: -Math.cos(radians) };
  // The centre's own place along the face is kept; only its distance from the face changes.
  const centre = counter.pose, back = (centre.x - impact.point.x) * step.x + (centre.y - impact.point.y) * step.y;
  const rotation = (impact.along + (reversing ? 180 : 0)) % 360;
  const start = { x: impact.point.x + step.x * back + impact.normal.x * off, y: impact.point.y + step.y * back + impact.normal.y * off, rotation };
  return [start, { x: start.x + step.x * distance, y: start.y + step.y * distance, rotation }];
}

/**
 * The half of a long counter's side that meets an obstacle polygon (issue #22;
 * Compendium 1990 p. 63 splits each long side in two). Our reading: the half
 * whose edge lies nearer the obstacle, and the front half when neither is.
 * `side` is "left" or "right"; returns "front" or "back". `frontShare` is
 * how much of the side the front place takes: half, or a truck's cab.
 */
export function longSideHalf(counter, side, polygon, frontShare = 0.5) {
  choice(side, ["left", "right"], "counter side");
  // Corners run front-right, front-left, rear-left, rear-right.
  const corners = counterCorners(counter.pose, counter.length, counter.width);
  const [front, back] = side === "left" ? [corners[1], corners[2]] : [corners[0], corners[3]];
  const middle = { x: front.x + (back.x - front.x) * frontShare, y: front.y + (back.y - front.y) * frontShare };
  // A half with an end inside the obstacle touches it, however far its outline is.
  const inside = point => polygon.reduce((within, a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    return (a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x ? !within : within;
  }, false);
  const reach = (a, b) => inside(a) || inside(b) ? 0 : Math.min(...polygon.map((point, index) => segmentDistance(a, b, point, polygon[(index + 1) % polygon.length])));
  return reach(middle, back) < reach(front, middle) - 1e-9 ? "back" : "front";
}

/**
 * A counter ({pose,length,width}) touches an obstacle polygon when their
 * interiors overlap or their outlines meet within the tolerance.
 */
export function counterTouchesPolygon(counter, polygon, { tolerance = TOUCH_TOLERANCE } = {}) {
  nonnegative(tolerance, "Contact tolerance");
  if (!Array.isArray(polygon) || polygon.length < 3) throw new RangeError("Obstacle polygon requires at least 3 points.");
  const corners = counterCorners(counter.pose, counter.length, counter.width);
  if (polygonsOverlapInterior(corners, polygon)) return true;
  for (let i = 0; i < corners.length; i++)
    for (let j = 0; j < polygon.length; j++)
      if (segmentDistance(corners[i], corners[(i + 1) % corners.length], polygon[j], polygon[(j + 1) % polygon.length]) <= tolerance) return true;
  return false;
}

/**
 * Validate the GM's selection before any dice. A Head-On strikes with the
 * leading face (front, or rear while reversing; "auto" picks it); a Sideswipe
 * scrapes a side the GM names. `dm` is the obstacle's own DM from its Region
 * (1 when it saves none); the selection carries none.
 */
export function selectFixedObstacleCollision({ type, side = AUTOMATIC, obstacleDm: sent } = {}, { speed, wall = null, unbreakable = false, dm: saved = null }) {
  const dm = obstacleDmLabel(saved === undefined || saved === null || saved === "" ? DEFAULT_OBSTACLE_DM : saved);
  finite(speed, "Vehicle speed");
  const selected = choice(type, FIXED_OBSTACLE_TYPES, "fixed-obstacle collision type");
  if (speed === 0) throw new Error(STATIONARY_VEHICLE);
  const leading = speed < 0 ? "rear" : "front";
  let facing;
  if (selected === "head-on") {
    facing = side === AUTOMATIC ? leading : choice(side, ["front", "rear"], "head-on facing");
  } else {
    if (side === AUTOMATIC || side === undefined) throw new Error(SIDESWIPE_SIDE_REQUIRED);
    facing = choice(side, ["left", "right"], "sideswipe side");
  }
  // The wall DM sets temporary speed on a double breach. A barrier never breaks.
  const used = selected === "head-on" && !unbreakable;
  if (used && sent !== undefined && sent !== null && sent !== "" && obstacleDmLabel(sent) !== dm) throw new Error(obstacleDmMismatch(obstacleDmLabel(sent), dm));
  const value = used ? obstacleDm(dm) : null;
  return { type: selected, side: facing, derived: side === AUTOMATIC ? ["side"] : [], obstacleDm: value, obstacleDmLabel: value === null ? null : value === 1 / 3 ? "1/3" : value === 2 / 3 ? "2/3" : String(value) };
}

/**
 * Classic p. 22 with the p. 20–21 procedures it points to. Collision speed is
 * the vehicle's speed for a Head-On and its Swipe-Speed (a quarter, rounded up
 * to 5 mph) for a Sideswipe. The vehicle gives its rolled ram damage times its
 * DM (bumper spikes add their die to the signed modified roll, and the sum
 * is floored at zero); the object returns exactly the
 * damage it takes, which stops at its remaining DP. An unbroken Head-On stops
 * the vehicle; a destroyed obstacle leaves it at its Temporary Speed. A
 * Sideswipe never changes speed; an unbroken obstacle is slid along.
 *
 * `ramplate` (Classic p. 57; Sacha's ruling of 2026-12-25): a working front
 * ramplate in a front Head-On. Normal damage is worked out first. The object
 * then takes twice the ram damage, up to its remaining DP, and that doubled
 * figure decides whether it breaks (or, for an arena wall, is breached). The
 * vehicle takes half of what it would have taken with no ramplate, rounded
 * down as in a vehicle collision. A Sideswipe has no ramplate effect.
 */
export function fixedObstacleCollision({ type, speed, weight, dp, obstacleDm: dm = null, damageRoll = 0, spike = 0, wall = null, ramplate = false }) {
  choice(type, FIXED_OBSTACLE_TYPES, "fixed-obstacle collision type");
  nonnegative(speed, "Vehicle speed");
  if (speed === 0) throw new Error(STATIONARY_VEHICLE);
  finite(dp, "Obstacle DP", { min: 1, integer: true });
  finite(damageRoll, "Modified ram roll", { integer: true });
  nonnegative(spike, "Bumper-spike die");
  const dmVehicle = damageModifier(weight);
  const collisionSpeed = type === "head-on" ? speed : Math.ceil(speed / 20) * 5;
  const combinedRoll = Math.max(0, damageRoll + spike);
  const given = Math.floor(combinedRoll * dmVehicle);
  const ram = ramplate === true && type === "head-on";
  // One rounding of the whole product, as collisionResult rounds a ramplate's factor.
  const objectGiven = ram ? Math.floor(combinedRoll * dmVehicle * 2) : given;
  const share = taken => ram ? Math.floor(taken / 2) : taken;
  // An arena wall (Classic pp. 5, 22, 36; #12): its DP is not lowered. The
  // vehicle takes what it gives, up to the wall's DP. Only a head-on ram
  // that opens two breaches carries on through the wall.
  if (wall) {
    // The doubled damage decides the breach; the vehicle halves its normal share.
    const crash = arenaWallCrash({ damageGiven: objectGiven, dp }), headOn = type === "head-on";
    const breakThrough = headOn && crash.breakThrough;
    const finalSpeed = breakThrough ? temporarySpeed(speed, dmVehicle, dm ?? obstacleDm(DEFAULT_OBSTACLE_DM)) : headOn ? 0 : speed;
    return {
      type, collisionSpeed, dice: ramDice(collisionSpeed), dm: dmVehicle, combinedRoll, damageGiven: objectGiven, ...(ram ? { ramplate: true, normalDamage: given } : {}),
      vehicleDamage: share(arenaWallCrash({ damageGiven: given, dp }).vehicleDamage), objectDamage: 0, remainingDp: dp, destroyed: false,
      stopped: headOn && !breakThrough, slides: !headOn, finalSpeed,
      hazard: Math.max(1, Math.ceil((headOn ? speed - finalSpeed : collisionSpeed) / 10)),
      wall, breach: crash.breach, breakThrough
    };
  }
  // No DM given means the default, DM 1 (Sacha's ruling, 2026-12-25).
  const impact = fixedObstacleImpact({ collisionType: type, incomingDamage: objectGiven, objectDp: dp, postBreachSpeed: type === "head-on" ? temporarySpeed(speed, dmVehicle, dm ?? obstacleDm(DEFAULT_OBSTACLE_DM)) : null });
  const { objectDamage, destroyed } = impact, finalSpeed = type === "head-on" ? impact.newSpeed : speed;
  const hazard = Math.max(1, Math.ceil((type === "head-on" ? speed - finalSpeed : collisionSpeed) / 10));
  return {
    type, collisionSpeed, dice: ramDice(collisionSpeed), dm: dmVehicle, combinedRoll, damageGiven: objectGiven, ...(ram ? { ramplate: true, normalDamage: given } : {}),
    // With no ramplate the vehicle takes what the object takes; with one, half of what it would have taken.
    vehicleDamage: ram ? share(Math.min(given, dp)) : objectDamage, objectDamage, remainingDp: dp - objectDamage, destroyed,
    stopped: type === "head-on" && !destroyed, slides: type === "sideswipe" && !destroyed,
    finalSpeed, hazard
  };
}

/**
 * Sacha's ruling of 2026-12-24 (#12, Classic pp. 5, 22): a crash barrier can't be broken and stops the car. The
 * car takes half its normal crash damage, rounded down. A Head-On stops it dead, as the wall of a ditch does; a
 * Sideswipe (at Swipe-Speed) keeps its speed and slides along the barrier, as with any fixed object. The
 * coordinator's reading: the damage is halved after the vehicle's damage modifier and before armor. The barrier
 * takes none.
 */
export function crashBarrierCollision({ type, speed, weight, damageRoll = 0, ramplate = false }) {
  choice(type, FIXED_OBSTACLE_TYPES, "fixed-obstacle collision type");
  nonnegative(speed, "Vehicle speed");
  if (speed === 0) throw new Error(STATIONARY_VEHICLE);
  finite(damageRoll, "Modified ram roll", { integer: true });
  const dm = damageModifier(weight), headOn = type === "head-on", collisionSpeed = headOn ? speed : Math.ceil(speed / 20) * 5;
  const combinedRoll = Math.max(0, damageRoll), full = Math.floor(combinedRoll * dm);
  // A working front ramplate in a front Head-On (Sacha's ruling, 2026-12-25) halves the vehicle's damage again.
  // The barrier takes none either way, so doubling changes nothing.
  const ram = ramplate === true && headOn;
  return {
    type, collisionSpeed, dice: ramDice(collisionSpeed), dm, combinedRoll, damageGiven: full, ...(ram ? { ramplate: true } : {}),
    vehicleDamage: Math.floor(full / (ram ? 4 : 2)), objectDamage: 0, remainingDp: null, destroyed: false, stopped: headOn, slides: !headOn,
    finalSpeed: headOn ? 0 : speed, hazard: Math.max(1, Math.ceil(collisionSpeed / 10))
  };
}

// Classic p. 24 with Sacha's ruling of 2026-12-24 (#13): a vehicle under
// 25 mph that tries to cross a 2-4 ft ditch, or any vehicle that tries to
// cross one over 4 ft without a ramp, falls in and strikes the opposite side without
// losing speed first, and the impact damage is not reduced. The far wall is treated as a fixed object (p. 22) that does
// not break: it has no DP to stop the damage, so the vehicle takes all the
// ram damage it gives and stops.
export const NO_DITCH = "No ditch Region is on this counter's scene and level. Tag a Region as a ditch with its width first.";
export const CHOOSE_DITCH = "Choose a ditch Region on this counter's scene and level.";
export const STATIONARY_DITCH = "A stationary vehicle does not fall into a ditch; there is no collision speed.";
export const UNSUPPORTED_DITCHES = "The ditch Regions on this counter's scene and level cannot be used as drawn. Redraw each as one rectangle or polygon (see the listed reasons).";
const CROSSING_TEXT = {
  cross: "it is crossed, with a hazard, not fallen into",
  "jump-required": "it has a ramp, so the crossing is a jump"
};

/** Ditch Regions a counter may fall into, listed like fixed obstacles. */
export function ditchFallChoices(sources) {
  const tagged = (Array.isArray(sources) ? sources : []).filter(source => source?.terrain?.kind === "ditch");
  const unsupported = [], options = [];
  for (const source of tagged) {
    const [problem] = sceneTerrainRegions([source], 1).unsupported;
    if (problem) unsupported.push(`${problem.name}: ${problem.reason}`);
    else options.push({ value: source.id, label: `${source.name || source.id} (${source.terrain.widthFeet} ft${source.terrain.hasRamp ? ", ramp" : ""})` });
  }
  if (!options.length && unsupported.length) return { options, unsupported, tagged: true, available: false, status: UNSUPPORTED_DITCHES };
  const counts = options.reduce((map, option) => map.set(option.label, (map.get(option.label) ?? 0) + 1), new Map());
  for (const option of options) if (counts.get(option.label) > 1) option.label = `${option.label} · ${option.value}`;
  return { options, unsupported, tagged: tagged.length > 0, available: options.length > 0, status: options.length ? `${options.length} ditch${options.length === 1 ? "" : "es"} on this counter's scene and level.` : NO_DITCH };
}

/**
 * The fall into a ditch: a Head-On with the far wall at the vehicle's speed.
 * Refused unless the ditch crossing rule gives a fall. damageRoll is the
 * modified ram roll; the wall gives back all of it times the vehicle's DM.
 */
/** Refuses, with the crossing rule's reason, a speed and ditch that make no fall. */
export function assertDitchFall({ speed, widthFeet, hasRamp = false }) {
  nonnegative(speed, "Vehicle speed");
  if (speed === 0) throw new Error(STATIONARY_DITCH);
  const crossing = ditchCrossingResult({ widthFeet, speed, hasRamp });
  if (crossing.outcome !== "fall-in") throw new Error(`A vehicle falls into a ditch only when it is under 25 mph at a 2–4 ft ditch, or at a ditch over 4 ft without a ramp (Classic p. 24, Sacha's ruling of 2026-12-24). At ${speed} mph this ${widthFeet} ft ditch is not a fall: ${CROSSING_TEXT[crossing.outcome] ?? "the crossing rule gives no fall"}.`);
}

export function ditchFallCollision({ speed, weight, widthFeet, hasRamp = false, damageRoll = 0 }) {
  assertDitchFall({ speed, widthFeet, hasRamp });
  finite(damageRoll, "Modified ram roll", { integer: true });
  const dm = damageModifier(weight), combinedRoll = Math.max(0, damageRoll), damage = Math.floor(combinedRoll * dm);
  return {
    type: "head-on", collisionSpeed: speed, dice: ramDice(speed), dm, combinedRoll, damageGiven: damage,
    vehicleDamage: damage, objectDamage: 0, remainingDp: null, destroyed: false, stopped: true, slides: false,
    finalSpeed: 0, hazard: Math.max(1, Math.ceil(speed / 10))
  };
}
