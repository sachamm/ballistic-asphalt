// SPDX-License-Identifier: GPL-3.0-only
// Original numeric oracle cases for Deluxe 1985 combat, targeting, dropped
// weapons, guided missiles, blades, tripods, concussion, grenades, and campaign.

export const DELUXE_COMBAT_ORACLE = Object.freeze({
  id: "deluxe-1985.combat.1",
  profile: "deluxe-1985",
  printedPages: Object.freeze([14, 17, 20, 21, 26, 27, 28, 31, 32, 33, 34, 35, 56])
});

// [targetSpeed, expectedPenalty] — full target speed always, no arc halving.
export const TARGET_SPEED_CASES = Object.freeze([
  [0, 0],
  [25, 0],
  [27.5, 0],
  [30, -1],
  [37.5, -1],
  [40, -2],
  [47.5, -2],
  [50, -3],
  [57.5, -3],
  [60, -4],
  [67.5, -4],
  [70, -5],
  [77.5, -5],
  [80, -6],
  [100, -6],
  [180, -6]
].map(Object.freeze));

// [input, expectedTotal] for night + weather stacking and cloud counters.
export const VISIBILITY_CASES = Object.freeze([
  [{ night: false, weather: "clear", cloudCounters: 0 }, { night: 0, weather: 0, clouds: 0, total: 0 }],
  [{ night: true, weather: "clear", cloudCounters: 0 }, { night: -3, weather: 0, clouds: 0, total: -3 }],
  [{ night: false, weather: "rain", cloudCounters: 0 }, { night: 0, weather: -2, clouds: 0, total: -2 }],
  [{ night: false, weather: "heavyRain", cloudCounters: 0 }, { night: 0, weather: -3, clouds: 0, total: -3 }],
  [{ night: false, weather: "fog", cloudCounters: 0 }, { night: 0, weather: -3, clouds: 0, total: -3 }],
  [{ night: true, weather: "rain", cloudCounters: 0 }, { night: -3, weather: -2, clouds: 0, total: -5 }],
  [{ night: true, weather: "heavyRain", cloudCounters: 0 }, { night: -3, weather: -3, clouds: 0, total: -6 }],
  [{ night: true, weather: "fog", cloudCounters: 2 }, { night: -3, weather: -3, clouds: -4, total: -10 }]
].map(Object.freeze));

export const TARGET_LOCATION_CASES = Object.freeze([
  ["body", 0],
  ["ground", 0],
  ["tire", -3],
  ["turret", -2],
  ["pedestrian", -3],
  ["sidecar", -2],
  ["missileTarget", -6],
  ["missileOther", -10],
  ["hitchUnattached", -5],
  ["hitchAttached", -7]
].map(Object.freeze));

export const BLADE_SPEED_CASES = Object.freeze([
  [5, 1],
  [10, 1],
  [20, 1],
  [25, 2],
  [30, 2],
  [35, 3],
  [40, 3],
  [50, 4],
  [60, 5],
  [85, 8],
  [100, 9]
].map(Object.freeze));

export const VLAW_BURST_CASES = Object.freeze([
  [1, 1],
  [2, 1],
  [3, 2],
  [4, 2],
  [5, 3],
  [6, 3]
].map(Object.freeze));

export const CONCUSSION_EFFECT_CASES = Object.freeze([
  [{ roll: 1, bonus: 0 }, { unconscious: 6000, stunned: 0 }],
  [{ roll: 2, bonus: 0 }, { unconscious: 6000, stunned: 0 }],
  [{ roll: 3, bonus: 0 }, { unconscious: 600, stunned: 1800 }],
  [{ roll: 4, bonus: 0 }, { unconscious: 100, stunned: 1300 }],
  [{ roll: 5, bonus: 0 }, { unconscious: 0, stunned: 300 }],
  [{ roll: 6, bonus: 0 }, { unconscious: 0, stunned: 100 }],
  [{ roll: 1, bonus: 3 }, { unconscious: 100, stunned: 1300 }],
  [{ roll: 3, bonus: 3 }, { unconscious: 0, stunned: 100 }],
  [{ roll: 4, bonus: 3 }, { unconscious: 0, stunned: 0 }],
  [{ roll: 1, bonus: 5 }, { unconscious: 0, stunned: 100 }],
  [{ roll: 2, bonus: 5 }, { unconscious: 0, stunned: 0 }]
].map(Object.freeze));

export const GRENADE_SCHEDULE_CASES = Object.freeze([
  // Turn 1, Phase 1 (stamp 0), delay 0 -> detonates Turn 1 Phase 10 (stamp 9)
  [{ state: { turn: 1, phase: 1 }, options: { delay: 0, fuse: "timer" } }, { activatedAt: 0, landsAt: 10, detonatesAt: 9 }],
  // Turn 1, Phase 1 (stamp 0), delay 1 -> detonates Turn 2 Phase 10 (stamp 19)
  [{ state: { turn: 1, phase: 1 }, options: { delay: 1, fuse: "timer" } }, { activatedAt: 0, landsAt: 10, detonatesAt: 19 }],
  // Turn 1, Phase 6 (stamp 5), delay 5 -> detonates Turn 6 Phase 10 (stamp 59)
  [{ state: { turn: 1, phase: 6 }, options: { delay: 5, fuse: "timer" } }, { activatedAt: 5, landsAt: 15, detonatesAt: 59 }],
  // Placed with delay 0 -> lands immediately (stamp 5), detonates end of Turn 1 (stamp 9)
  [{ state: { turn: 1, phase: 6 }, options: { delay: 0, fuse: "timer", placed: true } }, { activatedAt: 5, landsAt: 5, detonatesAt: 9 }],
  // Impact fuse -> detonates on landing
  [{ state: { turn: 2, phase: 3 }, options: { delay: 1, fuse: "impact" } }, { activatedAt: 12, landsAt: 22, detonatesAt: 22 }],
  // Radio fuse -> no automatic detonation stamp
  [{ state: { turn: 2, phase: 3 }, options: { delay: 1, fuse: "radio" } }, { activatedAt: 12, landsAt: 22, detonatesAt: null }]
].map(Object.freeze));

export const FAMOUS_FOE_CASES = Object.freeze([
  [0, 0],
  [14, 0],
  [15, 0],
  [16, 1],
  [20, 1],
  [21, 2],
  [35, 2]
].map(Object.freeze));

export const UNTRAINED_TRUCKER_CASES = Object.freeze([
  [{ truckerLevel: 2, drivingLevel: -1 }, 2],
  [{ truckerLevel: 0, drivingLevel: -1 }, 0],
  [{ truckerLevel: -1, drivingLevel: 0 }, -2],
  [{ truckerLevel: -1, drivingLevel: 3 }, -2],
  [{ truckerLevel: -1, drivingLevel: -1 }, -4]
].map(Object.freeze));
