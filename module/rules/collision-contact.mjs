// SPDX-License-Identifier: GPL-3.0-only
// Connects the collision command to counter geometry. Classic pp. 18-21: every
// collision is one of four types, the defender settles border cases, and later
// phases in which the same vehicles remain in contact are not new collisions.
import { obbContact, classifyCollision } from "./collision-geometry.mjs";
import { choice } from "./validation.mjs";
import { PUSH_PIVOTS } from "./vehicle-impact.mjs";
import { RECORD_FACINGS, longCounterOffset, contactPlace, contactPlaces } from "./armor-locations.mjs";

export const AUTOMATIC = "auto";
export const COLLISION_TYPES = ["head-on", "rear-end", "t-bone", "sideswipe"];
// Bounds a saved list that is pruned at each phase end. A full list rejects
// a new pair before any dice rather than evicting a contact that may be active.
export const MAX_CONTACTS = 64;

/** The one contact predicate shared by admission, classification and pruning. */
export const countersTouch = (first, second) => obbContact(first, second).contact;

// The two back halves of a long vehicle's sides, which a collision can strike (Compendium 1990 p. 63).
export const LONG_SIDE_BACKS = ["leftBack", "rightBack"];
/**
 * The armor place a collision strikes on a long vehicle (issue #22). Compendium
 * 1990 p. 19 sends oversized vehicles through the car collision rules, and
 * p. 63 splits each long side into a front and a back half. Our reading: the
 * half is the one the point of contact lies on, and contact exactly at the
 * middle counts as the front half. The front and the back have no halves.
 * `counter` is {pose,length,width} and `point` a tabletop position. `layout` is the counter's layout
 * (counterLayout in armor-locations.mjs) for a truck, whose sides divide where its cab ends; without one the
 * counter divides at its middle.
 */
export function longCollisionPlace(face, counter, point, layout = null) {
  return contactPlace(face, longCounterOffset(counter.pose, point).forward, layout ?? { length: counter.length, width: counter.width });
}
// The places a collision on a long vehicle may be given by name, besides the four faces.
const namedPlaces = long => contactPlaces(long);

/**
 * Classify two counters ({pose,length,width}, tabletop inches) from their
 * saved positions and signed speeds. Returns null when the counters do not
 * touch, so callers can fall back to explicit GM selection. `longA` and
 * `longB` mark a vehicle armored in ten places or more: its side is then named
 * by the half the contact lies on. Each is true, or the counter's layout for a
 * truck.
 */
export function counterCollisionGeometry(first, second, { speedA = 0, speedB = 0, longA = false, longB = false } = {}) {
  if (!countersTouch(first, second)) return null;
  const result = classifyCollision(first, second, { speedA, speedB }), point = result.contact.contactPoint;
  const place = (long, face, counter) => long && point ? longCollisionPlace(face, counter, point, long === true ? null : long) : face;
  return { ...(result.border?{border:true}:{}), type: result.type, faceA: place(longA, result.faceA, first), faceB: place(longB, result.faceB, second), rammer: result.rammer, opposite: result.opposite };
}

const automatic = value => value === AUTOMATIC;

/**
 * Combine the GM's collision selection with counter geometry. An explicit
 * value always wins: the GM records the defender's choice on a border case.
 * "auto" takes the geometric value. Omitted facings keep the legacy "front"
 * default; an omitted sideswipe direction follows geometry when available.
 */
export function selectCollision({ type, sideA, sideB, opposite, rammerConfirmed = false } = {}, geometry = null, { longA = false, longB = false } = {}) {
  if(geometry?.border&&automatic(type))throw new Error("The approach is exactly on a collision arc boundary. Ask the defender which type applies and select it.");
  const derived = [];
  const take = (field, value, fallback, values, name) => {
    if (automatic(value)) {
      if (!geometry) throw new Error("Counter geometry cannot classify this contact. Select the collision type and facings explicitly.");
      derived.push(field);
      return geometry[fallback];
    }
    return choice(value, values, name);
  };
  const selected = {
    type: take("type", type, "type", COLLISION_TYPES, "collision type"),
    // On a long vehicle "left" and "right" are the front halves, and the back halves may be named too.
    sideA: take("sideA", sideA ?? "front", "faceA", namedPlaces(longA), "First collision facing"),
    sideB: take("sideB", sideB ?? "front", "faceB", namedPlaces(longB), "Second collision facing")
  };
  if (opposite === undefined || opposite === null || automatic(opposite)) {
    if (geometry) { selected.opposite = geometry.opposite; derived.push("opposite"); }
    else if (automatic(opposite)) throw new Error("Counter geometry cannot establish the sideswipe direction. Select it explicitly.");
    else selected.opposite = false;
  } else if (typeof opposite === "boolean") selected.opposite = opposite;
  else throw new RangeError("Sideswipe direction must be true, false or automatic.");
  // collisionResult treats the first vehicle as V1 (the rammer) in Rear-End
  // and T-Bone collisions. Whether the type came from geometry or the GM,
  // a geometric ram by the second vehicle cannot silently swap those roles.
  // On a border case the GM may confirm that the first vehicle rammed.
  const reversed = ["rear-end", "t-bone"].includes(selected.type) && geometry?.rammer === "B" && rammerConfirmed !== true;
  const compared = [["type", "type"], ["sideA", "faceA"], ["sideB", "faceB"], ...(selected.type === "sideswipe" ? [["opposite", "opposite"]] : [])];
  const differences = geometry ? compared
    .filter(([field, key]) => !derived.includes(field) && selected[field] !== geometry[key])
    .map(([field, key]) => ({ field, selected: selected[field], geometry: geometry[key] })) : [];
  // A confirmed border-case rammer reverses the geometric roles used for
  // damage and speed, so it is always reported as a GM override.
  if (["rear-end", "t-bone"].includes(selected.type) && geometry?.rammer === "B" && rammerConfirmed === true)
    differences.push({ field: "rammer", selected: "A", geometry: "B" });
  return { ...selected, derived, differences, reversed };
}

export const contactKey = (a, b) => [a, b].sort().join("|");
// "applying" is saved before a collision's first effect and becomes "applied"
// only after every effect has been saved, or at a later phase end.
export const CONTACT_STATUSES = ["applying", "applied"];
// A vehicle touching a fixed-obstacle Region (Classic p. 22) shares the list.
// Its second actor and token entry is the Region reference, and `region`
// is the Region id on the record's scene.
export const FIXED_OBSTACLE_CONTACT = "fixedObstacle";
export const regionReference = (sceneId, regionId) => `Scene.${sceneId}.Region.${regionId}`;

const validShape=shape=>Number.isFinite(shape?.length)&&shape.length>0&&Number.isFinite(shape.width)&&shape.width>0
  &&[shape.pose?.x,shape.pose?.y,shape.pose?.rotation].every(Number.isFinite);
const validImpact=impact=>impact&&Array.isArray(impact.shapes)&&impact.shapes.length===2&&impact.shapes.every(validShape)
  &&COLLISION_TYPES.includes(impact.type)&&["A","B"].includes(impact.mover)&&[null,"A","B"].includes(impact.over)
  &&typeof impact.push==="boolean"&&typeof impact.finish==="boolean"&&(!impact.push||impact.finish)
  &&[impact.sideA,impact.sideB].every(side=>RECORD_FACINGS.includes(side))
  // The corner a pushed vehicle turns about (Classic pp. 19-20). Absent on records saved before it could be chosen.
  &&(impact.pivot===undefined||PUSH_PIVOTS.includes(impact.pivot));

/** Validate the saved list. A malformed record stops mutation for GM review. */
export function readContacts(records) {
  if (records === undefined || records === null) return [];
  if (!Array.isArray(records) || records.length > MAX_CONTACTS) throw new Error("Invalid saved collision contact list; GM review is required.");
  const keys = new Set();
  for (const record of records) {
    const valid = record && typeof record === "object" && typeof record.key === "string"
      && Array.isArray(record.actors) && record.actors.length === 2 && record.actors.every(value => typeof value === "string")
      && Array.isArray(record.tokens) && record.tokens.length === 2 && record.tokens.every(value => typeof value === "string")
      && record.key === contactKey(...record.actors)
      && Number.isInteger(record.turn) && Number.isInteger(record.phase)
      && CONTACT_STATUSES.includes(record.status)
      && (record.impact===undefined||record.kind===undefined&&validImpact(record.impact))
      && (record.operation === undefined || (typeof record.operation === "string" && record.operation.length > 0))
      && (record.kind === undefined ? record.region === undefined : (record.kind === FIXED_OBSTACLE_CONTACT && typeof record.region === "string" && record.region.length > 0
        && typeof record.scene === "string" && record.scene.length > 0
        && record.actors[1] === record.tokens[1] && record.actors[1] === regionReference(record.scene, record.region)));
    if (!valid) throw new Error("Invalid saved collision contact record; GM review is required.");
    if (keys.has(record.key)) throw new Error("Duplicate saved collision contact record; GM review is required.");
    keys.add(record.key);
  }
  return records.map(record => ({ ...record, actors: [...record.actors], tokens: [...record.tokens] }));
}

export function findContact(records, a, b) {
  const key = contactKey(a, b);
  return readContacts(records).find(record => record.key === key) ?? null;
}

/** Reject a new pair when the saved list is full; an existing pair is replaced. */
export function assertContactCapacity(records, a, b) {
  const current = readContacts(records), key = contactKey(a, b);
  if (current.length >= MAX_CONTACTS && !current.some(record => record.key === key))
    throw new Error(`${MAX_CONTACTS} vehicle pairs are already recorded in contact. Advance the phase so separated pairs are cleared, then resolve this collision.`);
}

/**
 * Classic p. 20: while a recorded pair stays in contact, a later contact is
 * continued contact, not a new collision. Separation or a new blow ends
 * the record. An interrupted collision ("applying") is reported as such, so
 * the GM adjudicates its remaining effects instead of repeating it.
 */
export function contactAdmission(prior) {
  if (!prior) return "new";
  return prior.status === "applying" ? "interrupted" : "continued";
}

/** Replace any record for the same pair with the newly resolved collision. */
export function recordContact(records, { actors, tokens, scene = "", turn, phase, kind, region, operation }) {
  const current = readContacts(records), key = contactKey(...actors);
  const entry = { key, actors: [...actors], tokens: [...tokens], scene, turn, phase, status: "applying", ...(kind === undefined ? {} : { kind, region }), ...(operation === undefined ? {} : { operation }) };
  readContacts([entry]);
  assertContactCapacity(records, ...actors);
  return [...current.filter(record => record.key !== key), entry];
}

/** Mark a pair's collision as fully applied. */
export function markContactApplied(records, a, b) {
  const key = contactKey(a, b);
  return readContacts(records).map(record => record.key === key ? { ...record, status: "applied" } : record);
}

/**
 * Keep only records whose counters still touch, as reported by the caller.
 * A phase has ended since any interrupted collision, so its GM adjudication
 * is complete; a pair still touching is plain continued contact.
 */
export async function pruneContacts(records, stillTouching) {
  const kept = [];
  for (const record of readContacts(records)) if (await stillTouching(record)) kept.push({ ...record, status: "applied" });
  return kept;
}
