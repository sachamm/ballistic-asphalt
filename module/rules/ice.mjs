// SPDX-License-Identifier: GPL-3.0-only
// Ice patches laid by ice dispensers (Compendium 1990, p. 79; the ice road condition, p. 9; issue #27).
// Pure helpers only.
import {zonePolygons} from "./hazards.mjs";
import {overlaps} from "./geometry.mjs";

// Driving onto an ice patch is a hazard of this difficulty (p. 79).
export const ICE_HAZARD=2;
// What ice under the vehicle adds to a maneuver (p. 79) or to another hazard met there (p. 9).
export const ICE_DIFFICULTY=4;
// Road fields that melt ice lying under them (p. 79): oil that is burning now.
export const ICE_MELTING_KINDS=Object.freeze(["burningOil"]);

// The ice patches among `zones` ({pose, length, width, kind}) that a burning field overlaps. Fields that only
// share an edge do not overlap.
export function meltedIce(zones) {
  const burning=zones.filter(zone=>ICE_MELTING_KINDS.includes(zone.kind)).flatMap(zone=>zonePolygons(zone));
  return zones.filter(zone=>zone.kind==="ice"&&zonePolygons(zone,-1e-6).some(patch=>burning.some(fire=>overlaps(patch,fire))));
}
