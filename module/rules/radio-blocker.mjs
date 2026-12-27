// SPDX-License-Identifier: GPL-3.0-only
// The radio blocker (Compendium 1990 pp. 87-88; issue #27): a device that drowns out radio and radar around it, its
// own vehicle's included. Pure helpers only; our readings are in docs/rules-sources.md.
import {FEET_PER_INCH} from "./jumping.mjs";

export const BLOCKER_SOURCE=Object.freeze({publication:"compendium-2e-1990",page:87});
export const BLOCKER_KIND="radioBlocker";
// Within three miles no radio is received, no limpet beacon is heard and no radar set or radar sensor works; within
// one mile a radar-guided missile or a vehicle driven by radio goes out of control.
export const BLOCKER_MILES=3;
export const BLOCKER_CONTROL_MILES=1;
// Power units a minute.
export const BLOCKER_DRAIN=2;
const INCHES_PER_MILE=5280/FEET_PER_INCH;
export const withinMiles=(from,to,miles)=>Math.hypot(to.x-from.x,to.y-from.y)<=miles*INCHES_PER_MILE;
