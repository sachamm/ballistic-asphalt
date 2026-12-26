// SPDX-License-Identifier: GPL-3.0-only
// Napalm mines (Compendium, second edition, 1990, p. 81; issue #27). Pure helpers only.
import {fieldLoad,zonePolygons,zoneDistance} from "./hazards.mjs";
import {overlaps} from "./geometry.mjs";
import {FLAME_CLOUD} from "./flame-clouds.mjs";

export const NAPALM_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:81});
// The fire a napalm mine leaves on the vehicle over it (p. 81).
export const NAPALM_FIRE=Object.freeze({modifier:4,duration:3});
// Fields that set napalm mines off when they lie over them at the end of a phase: oil and flame clouds that are burning now.
export const NAPALM_LIGHTERS=Object.freeze(["burningOil",FLAME_CLOUD]);
export const isNapalmField=data=>["mine","improvedMine","heavyMine"].includes(data?.kind)&&fieldLoad(data.kind,data.load)==="napalm";
// Whether one of `zones` ({pose, length, width, kind, dry?}) is a burning field lying over the mine field. Fields
// that only share an edge do not overlap.
export function underFire(mine,zones) {
  const own=zonePolygons(mine,-1e-6);
  return zones.some(zone=>zone!==mine&&NAPALM_LIGHTERS.includes(zone.kind)&&zonePolygons(zone).some(fire=>own.some(patch=>overlaps(patch,fire))));
}
// The ice patches among `zones` within `radius` inches of the mine counter's centre: the blast melts them (p. 79).
export const iceInBlast=(mine,zones,radius)=>zones.filter(zone=>zone.kind==="ice"&&zoneDistance(mine.pose,zone)<=radius+1e-9);
